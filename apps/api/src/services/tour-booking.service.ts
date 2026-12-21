import { isTransactionConflict } from "../utils/database-conflict.js";
import { Prisma, type DiscountType } from "@prisma/client";
import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "../config/prisma.js";
import { canAccessTenant } from "../middleware/tenant-policy.js";
import type { AuthContext } from "../types/auth.js";
import {
  calculateCommission,
  calculateTax,
  money,
} from "./finance-calculations.js";
import { queueNotificationEvent } from "./notification-events.js";

type ServiceError = Error & { statusCode?: number; code?: string };
function fail(statusCode: number, code: string, message: string): never {
  const error = new Error(message) as ServiceError;
  error.statusCode = statusCode;
  error.code = code;
  throw error;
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
  const [availablePlaces, settings, company, bookedRows] = await Promise.all([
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
  const bookingBranchId = context.branchId ?? trip.branchId;
  if (!input.passengers.length)
    fail(400, "INVALID_REQUEST", "Add at least one traveller");
  const seatPassengers = input.passengers.filter((p) => p.age >= 5);
  if (!seatPassengers.length)
    fail(
      400,
      "INVALID_REQUEST",
      "Add at least one traveller aged 5 years or older",
    );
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
  const passengerFares = passengerCategories.map((category, index) =>
    input.passengers[index].age < 5 ? 0 : Number(category?.amount ?? trip.fare),
  );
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
  const adultFares = passengerFares.filter(
    (_, index) => input.passengers[index].age > 12,
  );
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
          ? passengerFares.filter(
              (_, index) =>
                input.passengers[index].age >= 5 &&
                input.passengers[index].age <= 12,
            )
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
  const taxRate = input.applyGst ? Number(settings?.gstRate ?? 0) : 0;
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
        const created = await tx.booking.create({
          data: {
            pnr: `A1${randomBytes(5).toString("hex").toUpperCase()}`,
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
