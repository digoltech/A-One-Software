import { isTransactionConflict } from "../utils/database-conflict.js";
import { Prisma, type DiscountType } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "../config/prisma.js";
import { canAccessTenant } from "../middleware/tenant-policy.js";
import type { AuthContext } from "../types/auth.js";
import {
  calculateCommission,
  calculateTax,
  money,
} from "./finance-calculations.js";
import { getChildFareRates } from "./finance.service.js";
import { queueNotificationEvent } from "./notification-events.js";

type ServiceError = Error & { statusCode?: number; code?: string };
function fail(statusCode: number, code: string, message: string): never {
  const error = new Error(message) as ServiceError;
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}
function branchPnrPrefix(
  branch?: { code?: string | null; name?: string | null } | null,
): string {
  const fromCode = (branch?.code ?? "").replace(/[^A-Za-z]/g, "").toUpperCase();
  if (fromCode.length >= 3) return fromCode.slice(0, 3);
  const fromName = (branch?.name ?? "").replace(/[^A-Za-z]/g, "").toUpperCase();
  if (fromName.length >= 3) return fromName.slice(0, 3);
  return (fromCode || fromName || "BRN").padEnd(3, "X").slice(0, 3);
}

async function generateBranchPnr(
  tx: Prisma.TransactionClient,
  branchId: string,
): Promise<string> {
  const branch = tx.branch?.findUnique
    ? await tx.branch.findUnique({
        where: { id: branchId },
        select: { code: true, name: true },
      })
    : null;
  const prefix = branchPnrPrefix(branch);
  const latest = tx.booking?.findMany
    ? await tx.booking.findMany({
        where: { pnr: { startsWith: prefix } },
        orderBy: { pnr: "desc" },
        select: { pnr: true },
        take: 50,
      })
    : [];
  const pattern = new RegExp(`^${prefix}(\\d{9})$`);
  let nextSeq = 1;
  for (const row of latest) {
    const match = row.pnr.match(pattern);
    if (match) {
      nextSeq = Number.parseInt(match[1], 10) + 1;
      break;
    }
  }
  return `${prefix}${String(nextSeq).padStart(9, "0")}`;
}

async function tour(context: AuthContext, tripId: string) {
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      route: true,
      itinerary: { orderBy: { sequence: "asc" } },
      prices: { orderBy: { sequence: "asc" } },
      branch: true,
      bus: true,
    },
  });
  if (!trip || trip.deletedAt || trip.route.deletedAt)
    fail(404, "NOT_FOUND", "Tour package not found");
  if (
    trip.status !== "SCHEDULED" ||
    trip.travelDate <
      new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`) ||
    trip.branch.status !== "ACTIVE" ||
    trip.branch.deletedAt
  )
    fail(
      409,
      "TRIP_UNAVAILABLE",
      "This tour package is not available for booking",
    );
  return trip;
}
async function remaining(
  tx: Prisma.TransactionClient,
  tripId: string,
  capacity: number | null,
  excludeToken?: string,
) {
  if (capacity == null) return null;
  const [booked, held] = await Promise.all([
    tx.bookingPassenger.count({
      where: { age: { gte: 5 }, booking: { tripId, status: "CONFIRMED" } },
    }),
    tx.tourHold.aggregate({
      where: {
        tripId,
        expiresAt: { gt: new Date() },
        ...(excludeToken ? { token: { not: excludeToken } } : {}),
      },
      _sum: { quantity: true },
    }),
  ]);
  return capacity - booked - (held._sum.quantity ?? 0);
}
export async function availability(context: AuthContext, tripId: string) {
  const trip = await tour(context, tripId);
  const [availablePlaces, settings, company, bookedRows, childFareRates] =
    await Promise.all([
      prisma.$transaction((tx) => remaining(tx, tripId, trip.capacity)),
      prisma.financeSettings.findUnique({ where: { id: "default" } }),
      prisma.companyProfile.findUnique({ where: { id: "default" } }),
      prisma.bookingPassenger.findMany({
        where: {
          seatName: { not: null },
          booking: { tripId, status: "CONFIRMED" },
        },
        select: { seatName: true },
      }),
      getChildFareRates(),
    ]);
  const bookedSeats = bookedRows
    .map((r) => r.seatName)
    .filter((s): s is string => Boolean(s));
  return {
    trip,
    bookedSeats,
    availablePlaces:
      availablePlaces == null ? null : Math.max(0, availablePlaces),
    pricing: {
      taxRate: Number(settings?.gstRate ?? 0),
      gstAfterDiscount: settings?.gstAfterDiscount !== false,
      childWithSeatRatePercent: childFareRates.childWithSeatRatePercent,
      childWithoutSeatRatePercent: childFareRates.childWithoutSeatRatePercent,
    },
    discountCap: {
      type: company?.maxDiscountType ?? "PERCENTAGE",
      value: Number(company?.maxDiscountValue ?? 0),
      enabled: company?.discountEnabled ?? false,
    },
  };
}
export async function hold(
  context: AuthContext,
  input: { tripId: string; quantity: number; holdToken?: string },
) {
  const trip = await tour(context, input.tripId);
  if (!Number.isInteger(input.quantity) || input.quantity < 1)
    fail(400, "INVALID_REQUEST", "Choose at least one traveller");
  const token = input.holdToken ?? randomUUID();
  const expiresAt = new Date(Date.now() + 10 * 60_000);
  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Trip" WHERE id = ${trip.id} FOR UPDATE`;
        const current = await tx.trip.findUnique({
          where: { id: trip.id },
          select: { status: true, travelDate: true, capacity: true },
        });
        if (
          !current ||
          current.status !== "SCHEDULED" ||
          current.travelDate <
            new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`)
        )
          fail(
            409,
            "TRIP_UNAVAILABLE",
            "This tour package is no longer available",
          );
        const existing = await tx.tourHold.findUnique({ where: { token } });
        if (
          existing &&
          (existing.tripId !== trip.id || existing.heldById !== context.userId)
        )
          fail(403, "FORBIDDEN", "Hold belongs to another booking");
        if (
          current.capacity != null &&
          (await remaining(tx, trip.id, current.capacity, existing?.token))! <
            input.quantity
        )
          fail(
            409,
            "PLACES_UNAVAILABLE",
            "Not enough tour package places remain",
          );
        await tx.tourHold.upsert({
          where: { token },
          create: {
            tripId: trip.id,
            heldById: context.userId,
            token,
            quantity: input.quantity,
            expiresAt,
          },
          update: { quantity: input.quantity, expiresAt },
        });
        return { holdToken: token, expiresAt };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 10_000,
        timeout: 25_000,
      },
    );
  } catch (error) {
    if (isTransactionConflict(error))
      fail(
        409,
        "PLACES_UNAVAILABLE",
        "Places changed; refresh availability and try again",
      );
    throw error;
  }
}
export async function release(context: AuthContext, token: string) {
  await prisma.tourHold.deleteMany({
    where: { token, heldById: context.userId },
  });
  return { released: true };
}
export type TourBookingInput = {
  tripId: string;
  holdToken: string;
  idempotencyKey: string;
  categoryPriceId?: string;
  applyGst?: boolean;
  customerName?: string;
  customerPhone?: string;
  alternatePhone?: string;
  discountType?: DiscountType;
  discountValue?: number;
  applyCoupleDiscount?: boolean;
  couponCode?: string;
  initialPayment?: {
    mode: "FULL" | "PARTIAL";
    amount?: number;
    method: "CASH" | "BANK_TRANSFER" | "CARD" | "UPI" | "OTHER";
    reference?: string;
  };
  passengers: {
    firstName: string;
    lastName: string;
    age: number;
    gender: string;
    phone: string;
    email?: string;
    documentType?: string;
    documentReference?: string;
    seatName?: string;
    seatType?: "ADULT" | "CHILD_WITH_SEAT" | "CHILD_WITHOUT_SEAT";
    categoryPriceId?: string;
  }[];
};
export async function confirm(context: AuthContext, input: TourBookingInput) {
  const existing = await prisma.booking.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: {
      payments: { orderBy: { receivedAt: "asc" } },
      passengers: true,
      trip: { include: { route: true, itinerary: true, bus: true } },
    },
  });
  if (existing) {
    if (
      existing.tripId !== input.tripId ||
      !canAccessTenant(context, undefined, existing.branchId)
    )
      fail(403, "FORBIDDEN", "You cannot access this booking");
    return existing;
  }
  const trip = await tour(context, input.tripId);
  const company = await prisma.companyProfile.findUnique({
    where: { id: "default" },
  });
  if (input.alternatePhone) {
    const primaryDigits = (input.customerPhone ?? "")
      .replace(/\D/g, "")
      .slice(-10);
    const altDigits = input.alternatePhone.replace(/\D/g, "");
    if (altDigits.length < 10 || altDigits.length > 15) {
      fail(
        400,
        "INVALID_REQUEST",
        "Enter a valid second (alternate) phone number",
      );
    }
    if (primaryDigits && altDigits.slice(-10) === primaryDigits) {
      fail(
        400,
        "INVALID_REQUEST",
        "The second phone number must be different from the primary phone number",
      );
    }
  }
  const childFareRates = await getChildFareRates();
  const bookingBranchId = context.branchId ?? trip.branchId;
  if (!input.passengers.length)
    fail(400, "INVALID_REQUEST", "Add at least one traveller");
  const seatPassengers = input.passengers.filter((p) =>
    p.seatType ? p.seatType !== "CHILD_WITHOUT_SEAT" : p.age >= 5,
  );
  if (!seatPassengers.length)
    fail(400, "INVALID_REQUEST", "Add at least one Adult or Child with seat");
  const categories = (trip.prices ?? []).filter(
    (price) => price.kind === "PRICE" && price.busType && price.seatType,
  );
  const passengerCategories = input.passengers.map(
    (passenger) =>
      categories.find(
        (price) =>
          price.id === (passenger.categoryPriceId ?? input.categoryPriceId),
      ) ?? null,
  );
  if (categories.length && passengerCategories.some((category) => !category))
    fail(
      400,
      "INVALID_TOUR_CATEGORY",
      "Choose an available tour package category",
    );
  const passengerFares = passengerCategories.map((category, index) => {
    const passenger = input.passengers[index];
    const adultFare = Number(category?.amount ?? trip.fare);
    if (passenger.seatType === "CHILD_WITHOUT_SEAT") {
      return money(
        (adultFare * childFareRates.childWithoutSeatRatePercent) / 100,
      );
    }
    if (passenger.seatType === "CHILD_WITH_SEAT") {
      return money((adultFare * childFareRates.childWithSeatRatePercent) / 100);
    }
    if (passenger.seatType === "ADULT") {
      return adultFare;
    }
    return passenger.age < 5 ? 0 : adultFare;
  });
  const baseFare = money(passengerFares.reduce((sum, fare) => sum + fare, 0));
  const normalizedCoupon = input.couponCode?.trim().toLowerCase() ?? "";
  const customDiscounts = (trip.prices ?? []).filter(
    (price) => price.kind === "DISCOUNT" && price.audience === "CUSTOM",
  );
  const matchedCoupon = normalizedCoupon
    ? customDiscounts.find(
        (price) => price.label?.trim().toLowerCase() === normalizedCoupon,
      )
    : undefined;
  if (normalizedCoupon && !matchedCoupon) {
    fail(400, "INVALID_COUPON", "Invalid coupon code");
  }
  const activeDiscounts = matchedCoupon
    ? [matchedCoupon]
    : (trip.prices ?? []).filter(
        (price) =>
          price.kind === "DISCOUNT" &&
          (price.audience === "CHILD" ||
            (input.applyCoupleDiscount && price.audience === "COUPLE")),
      );
  const adultFares = passengerFares.filter((_, index) => {
    const p = input.passengers[index];
    return p.seatType ? p.seatType === "ADULT" : p.age > 12;
  });
  const couplePairs: number[] = [];
  for (let i = 0; i + 1 < adultFares.length; i += 2) {
    couplePairs.push(adultFares[i] + adultFares[i + 1]);
  }
  const configuredDiscount = activeDiscounts.reduce((sum, price) => {
    const eligibleFares =
      price.audience === "COUPLE"
        ? baseFare > 0
          ? couplePairs
          : []
        : price.audience === "CHILD"
          ? passengerFares.filter((_, index) => {
              const p = input.passengers[index];
              if (p.seatType) return false;
              return p.age >= 5 && p.age <= 12;
            })
          : price.audience === "CUSTOM"
            ? baseFare > 0
              ? [baseFare]
              : []
            : [];
    return (
      sum +
      eligibleFares.reduce(
        (discount, fare) =>
          discount +
          (price.amountType === "PERCENTAGE"
            ? (fare * Number(price.amount)) / 100
            : Number(price.amount)),
        0,
      )
    );
  }, 0);
  const tourDiscountAmount = Math.min(baseFare, money(configuredDiscount));
  const discountValue = input.discountValue ?? 0;
  if (
    discountValue < 0 ||
    (input.discountType === "PERCENTAGE" && discountValue > 100)
  )
    fail(400, "INVALID_DISCOUNT", "Discount is invalid");
  if (matchedCoupon && input.discountType && discountValue > 0)
    fail(
      400,
      "INVALID_DISCOUNT",
      "Only one coupon or discount can be applied to a booking",
    );
  const remainingAfterTourDiscount = Math.max(
    0,
    money(baseFare - tourDiscountAmount),
  );
  const operatorDiscount = matchedCoupon
    ? 0
    : input.discountType === "PERCENTAGE"
      ? Math.min(
          remainingAfterTourDiscount,
          money((remainingAfterTourDiscount * discountValue) / 100),
        )
      : input.discountType === "FIXED"
        ? discountValue
        : 0;
  const maxAllowedOperatorDiscount = !company?.discountEnabled
    ? 0
    : company.maxDiscountType === "PERCENTAGE"
      ? money(
          (remainingAfterTourDiscount * Number(company.maxDiscountValue)) / 100,
        )
      : Number(company.maxDiscountValue);
  if (
    input.discountType &&
    discountValue > 0 &&
    (!company?.discountEnabled ||
      operatorDiscount > maxAllowedOperatorDiscount + 0.01)
  )
    fail(
      400,
      "DISCOUNT_CAP_EXCEEDED",
      "Discount is disabled or exceeds the limit",
    );
  if (operatorDiscount > baseFare - tourDiscountAmount)
    fail(400, "INVALID_DISCOUNT", "Discount exceeds fare");
  const discountAmount = money(tourDiscountAmount + operatorDiscount);
  const settings = await prisma.financeSettings.findUnique({
    where: { id: "default" },
  });
  const taxRate = Number(settings?.gstRate ?? 0);
  const taxAmount = calculateTax(
    baseFare,
    discountAmount,
    taxRate,
    settings?.gstAfterDiscount !== false,
  );
  const commissionType = settings?.commissionType ?? "PERCENTAGE";
  const commissionRate = Number(settings?.commissionValue ?? 0);
  const commissionAmount = calculateCommission(
    baseFare,
    discountAmount,
    seatPassengers.length,
    commissionType,
    commissionRate,
  );
  const totalAmount = money(baseFare - discountAmount + taxAmount);
  const paymentAmount =
    input.initialPayment?.mode === "FULL"
      ? totalAmount
      : (input.initialPayment?.amount ?? 0);
  if (input.initialPayment) {
    if (
      context.role !== "SUPER_ADMIN" &&
      !context.permissions.includes("finance:payment")
    )
      fail(403, "FORBIDDEN", "You cannot record payments");
    if (
      !Number.isFinite(paymentAmount) ||
      paymentAmount <= 0 ||
      paymentAmount > totalAmount
    )
      fail(400, "INVALID_REQUEST", "Payment must be within the booking total");
  }
  try {
    const booking = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Trip" WHERE id = ${trip.id} FOR UPDATE`;
        const current = await tx.trip.findUnique({
          where: { id: trip.id },
          select: { status: true, travelDate: true, capacity: true },
        });
        if (
          !current ||
          current.status !== "SCHEDULED" ||
          current.travelDate <
            new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`)
        )
          fail(
            409,
            "TRIP_UNAVAILABLE",
            "This tour package is no longer available",
          );
        const held = await tx.tourHold.findUnique({
          where: { token: input.holdToken },
        });
        if (
          !held ||
          held.tripId !== trip.id ||
          held.heldById !== context.userId ||
          held.expiresAt <= new Date() ||
          held.quantity !== seatPassengers.length
        )
          fail(
            409,
            "HOLD_EXPIRED",
            "Tour package place hold expired or changed",
          );
        if (
          current.capacity != null &&
          (await remaining(tx, trip.id, current.capacity, held.token))! <
            held.quantity
        )
          fail(
            409,
            "PLACES_UNAVAILABLE",
            "Tour places are no longer available",
          );
        const requestedSeats = input.passengers
          .map((p) => p.seatName?.trim())
          .filter((s): s is string => Boolean(s));
        if (requestedSeats.length) {
          if (new Set(requestedSeats).size !== requestedSeats.length)
            fail(400, "INVALID_REQUEST", "Duplicate seats cannot be selected");
          const taken = await tx.bookingPassenger.findMany({
            where: {
              seatName: { in: requestedSeats },
              booking: { tripId: trip.id, status: "CONFIRMED" },
            },
            select: { seatName: true },
          });
          if (taken.length)
            fail(
              409,
              "SEATS_UNAVAILABLE",
              `Seat(s) ${taken.map((t) => t.seatName).join(", ")} are already booked`,
            );
        }
        const pnr = await generateBranchPnr(tx, bookingBranchId);
        const created = await tx.booking.create({
          data: {
            pnr,
            idempotencyKey: input.idempotencyKey,
            holdToken: input.holdToken,
            branchId: bookingBranchId,
            tripId: trip.id,
            bookedById: context.userId,
            baseFare,
            tourCategoryLabel: passengerCategories.every(
              (category) => category?.id === passengerCategories[0]?.id,
            )
              ? (passengerCategories[0]?.label ?? null)
              : "Mixed categories",
            tourCategoryFare:
              passengerCategories[0] &&
              passengerCategories.every(
                (category) => category?.id === passengerCategories[0]?.id,
              )
                ? Number(passengerCategories[0].amount)
                : null,
            tourDiscountAmount,
            discountType: input.discountType,
            discountValue,
            discountAmount,
            totalAmount,
            taxRate,
            taxAmount,
            commissionType,
            commissionRate,
            commissionAmount,
            passengers: {
              create: input.passengers.map((p, index) => ({
                firstName: p.firstName.trim(),
                lastName: p.lastName.trim(),
                age: p.age,
                gender: p.gender,
                phone: p.phone.replace(/[ ()-]/g, ""),
                email: p.email || null,
                documentType: p.documentType || null,
                documentReference: p.documentReference || null,
                seatName: p.seatName?.trim() || null,
                tourCategoryLabel:
                  p.age < 5
                    ? "Below 5 yrs (Free)"
                    : (passengerCategories[index]?.label ?? null),
                tourCategoryFare:
                  p.age < 5
                    ? 0
                    : passengerCategories[index]
                      ? passengerFares[index]
                      : null,
              })),
            },
          },
          include: {
            passengers: true,
            trip: { include: { route: true, itinerary: true, bus: true } },
          },
        });
        await tx.tourHold.delete({ where: { token: held.token } });
        const rawCustPhone = (
          input.customerPhone?.trim() ||
          input.passengers[0]?.phone ||
          ""
        ).replace(/[ ()-]/g, "");
        const rawCustName = (
          input.customerName?.trim() ||
          `${input.passengers[0]?.firstName ?? ""} ${input.passengers[0]?.lastName ?? ""}`.trim()
        ).trim();
        if (rawCustPhone && rawCustName) {
          const existingCust = await tx.customer.findFirst({
            where: { phone: rawCustPhone, deletedAt: null },
            select: { id: true },
          });
          if (!existingCust) {
            const parts = rawCustName.split(/\s+/).filter(Boolean);
            const firstName = (parts[0] ?? rawCustName).slice(0, 80);
            const lastName = parts.slice(1).join(" ").slice(0, 80);
            const createdCust = await tx.customer.upsert({
              where: {
                firstName_lastName_phone: {
                  firstName,
                  lastName,
                  phone: rawCustPhone,
                },
              },
              update: {
                deletedAt: null,
                email: input.passengers[0]?.email || undefined,
                branchId: bookingBranchId,
                tripId: trip.id,
              },
              create: {
                firstName,
                lastName,
                phone: rawCustPhone,
                email: input.passengers[0]?.email || null,
                leadSource: "BOOKING",
                branchId: bookingBranchId,
                tripId: trip.id,
              },
            });
            await tx.auditLog.create({
              data: {
                branchId: bookingBranchId,
                actorId: context.userId,
                action: "CUSTOMER_CREATED",
                entityType: "Customer",
                entityId: createdCust.id,
              },
            });
          }
        }
        if (input.initialPayment) {
          await tx.paymentRecord.create({
            data: {
              bookingId: created.id,
              recordedById: context.userId,
              amount: paymentAmount,
              method: input.initialPayment.method,
              reference: input.initialPayment.reference || null,
            },
          });
          await tx.financeLedger.create({
            data: {
              branchId: bookingBranchId,
              bookingId: created.id,
              type: "PAYMENT",
              amount: paymentAmount,
              description: `Payment received for booking ${created.pnr}`,
            },
          });
          await tx.auditLog.create({
            data: {
              branchId: bookingBranchId,
              actorId: context.userId,
              action: "PAYMENT_RECORDED",
              entityType: "Booking",
              entityId: created.id,
              details: {
                amount: paymentAmount,
                method: input.initialPayment.method,
              },
            },
          });
        }
        await tx.agentCommission.create({
          data: {
            bookingId: created.id,
            agentId: context.userId,
            amount: commissionAmount,
          },
        });
        await tx.financeLedger.create({
          data: {
            branchId: bookingBranchId,
            bookingId: created.id,
            type: "COMMISSION",
            party: "AGENT",
            partyId: context.userId,
            amount: commissionAmount,
            description: `Commission earned for booking ${created.pnr}`,
          },
        });
        await tx.financeLedger.create({
          data: {
            branchId: bookingBranchId,
            bookingId: created.id,
            type: "OPERATOR_PAYABLE",
            party: "OPERATOR",
            partyId: "A-One",
            amount: Math.max(0, totalAmount - taxAmount - commissionAmount),
            description: `Operator payable accrued for booking ${created.pnr}`,
          },
        });
        await tx.auditLog.create({
          data: {
            branchId: bookingBranchId,
            actorId: context.userId,
            action: "BOOKING_CONFIRMED",
            entityType: "Booking",
            entityId: created.id,
            details: { pnr: created.pnr },
          },
        });
        await queueNotificationEvent(tx, `booking-confirmed:${created.id}`, {
          type: "BOOKING_CONFIRMED",
          bookingId: created.id,
        });
        const withPayments = await tx.booking.findUnique({
          where: { id: created.id },
          include: {
            payments: { orderBy: { receivedAt: "asc" } },
            passengers: true,
            trip: { include: { route: true, itinerary: true, bus: true } },
          },
        });
        return withPayments ?? created;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 10_000,
        timeout: 25_000,
      },
    );
    return booking;
  } catch (error) {
    if (isTransactionConflict(error))
      fail(
        409,
        "BOOKING_CONFLICT",
        "Places changed; refresh availability and try again",
      );
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const retried = await prisma.booking.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: {
          payments: { orderBy: { receivedAt: "asc" } },
          passengers: true,
          trip: { include: { route: true, itinerary: true, bus: true } },
        },
      });
      if (retried) {
        if (
          retried.tripId !== input.tripId ||
          !canAccessTenant(context, undefined, retried.branchId)
        )
          fail(403, "FORBIDDEN", "You cannot access this booking");
        return retried;
      }
    }
    throw error;
  }
}
