import { queueNotificationEvent } from "./notification-events.js";
import { financeBookingSummary } from "./finance-report-summary.js";
import { financeLedgerWhere } from "./finance-ledger-filter.js";
import { Prisma, type BookingStatus } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { actorAndBranchNames } from "./record-attribution.service.js";
import {
  calculateCancellation,
  calculateCancellationSettlement,
} from "./finance-calculations.js";
import type { AuthContext } from "../types/auth.js";
import {
  activeBranchScope,
  canAccessTenant,
  isBranchScoped,
} from "../middleware/tenant-policy.js";
import { setConfiguredRetentionDays } from "./soft-delete.service.js";

type FinanceMethod = "CASH" | "BANK_TRANSFER" | "CARD" | "UPI" | "OTHER";
type Party = "AGENT" | "OPERATOR";
type ErrorWithStatus = Error & { statusCode?: number; code?: string };
function fail(statusCode: number, code: string, message: string): never {
  const error = new Error(message) as ErrorWithStatus;
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}
function assertAgency(
  context: AuthContext,
  _agencyId?: string,
  branchId?: string,
) {
  if (!canAccessTenant(context, _agencyId, branchId))
    fail(403, "FORBIDDEN", "You do not have access to this finance record");
}
async function loadBooking(context: AuthContext, bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { payments: true, refunds: true, trip: true },
  });
  if (!booking) fail(404, "NOT_FOUND", "Booking not found");
  assertAgency(context, undefined, booking.branchId);
  return booking;
}
export async function getBookingFinanceByPnr(
  context: AuthContext,
  pnr: string,
) {
  const booking = await prisma.booking.findUnique({
    where: { pnr: pnr.toUpperCase() },
    include: { payments: true, refunds: true, cancellation: true },
  });
  if (!booking) fail(404, "NOT_FOUND", "Booking not found");
  assertAgency(context, undefined, booking.branchId);
  const selfOnlyCommission =
    context.role === "AGENT" ||
    (context.roleScope === "BRANCH" &&
      context.role !== "BRANCH_ADMIN" &&
      !context.permissions.includes("agent:read"));
  return selfOnlyCommission && booking.bookedById !== context.userId
    ? { ...booking, commissionAmount: null }
    : booking;
}
type CancellationCharge = { mode: "NONE" | "FIXED"; amount?: number };
function assertValidCharge(charge: CancellationCharge) {
  if (
    charge.mode === "FIXED" &&
    (!Number.isFinite(charge.amount) || (charge.amount ?? 0) < 0)
  )
    fail(400, "INVALID_REQUEST", "Enter a non-negative cancellation charge");
}
export async function getCancellationQuote(
  context: AuthContext,
  bookingId: string,
  charge: CancellationCharge = { mode: "NONE" },
) {
  assertValidCharge(charge);
  const booking = await loadBooking(context, bookingId);
  if (booking.status !== "CONFIRMED")
    fail(409, "BOOKING_CLOSED", "Booking is already cancelled");
  const tiers = await prisma.cancellationTier.findMany({
    orderBy: { hoursBeforeDeparture: "desc" },
  });
  return cancellationQuote(
    booking,
    charge,
    tiers.map((tier) => ({
      hoursBeforeDeparture: Number(tier.hoursBeforeDeparture),
      feePercent: Number(tier.feePercent),
    })),
  );
}
function cancellationQuote(
  booking: Awaited<ReturnType<typeof loadBooking>>,
  charge: CancellationCharge,
  tiers: { hoursBeforeDeparture: number; feePercent: number }[] = [],
) {
  const totalAmount = Number(booking.totalAmount);
  const paidAmount =
    Math.round(
      booking.payments.reduce(
        (sum, payment) => sum + Number(payment.amount),
        0,
      ) * 100,
    ) / 100;
  const scheduledDeparture =
    booking.trip.departureTime ??
    new Date(booking.trip.travelDate.getTime() + 24 * 60 * 60 * 1000);
  const hoursBeforeDeparture =
    (scheduledDeparture.getTime() - Date.now()) / 3600000;
  const policyCharge = calculateCancellation(
    totalAmount,
    hoursBeforeDeparture,
    tiers,
  );
  const feeAmount =
    charge.mode === "FIXED"
      ? Math.min(totalAmount, charge.amount ?? 0)
      : policyCharge.feeAmount;
  const eligibleRefund =
    Math.round(Math.max(0, paidAmount - feeAmount) * 100) / 100;
  const feePercent = totalAmount
    ? Math.round((feeAmount / totalAmount) * 10000) / 100
    : 0;
  return {
    bookingId: booking.id,
    totalAmount,
    paidAmount,
    pendingPayment: Math.max(
      0,
      Math.round((totalAmount - paidAmount) * 100) / 100,
    ),
    hoursBeforeDeparture,
    chargeMode: charge.mode,
    feePercent,
    feeAmount,
    eligibleRefund,
    refundableNow: eligibleRefund,
  };
}
export const DEFAULT_CHILD_WITH_SEAT_RATE = 100;
export const DEFAULT_CHILD_WITHOUT_SEAT_RATE = 50;

export async function getChildFareRates(): Promise<{
  childWithSeatRatePercent: number;
  childWithoutSeatRatePercent: number;
}> {
  const log = prisma.auditLog?.findFirst
    ? await prisma.auditLog.findFirst({
        where: {
          entityType: "FinanceSettings",
          entityId: "default",
          action: "CHILD_FARE_SETTINGS_UPDATED",
        },
        orderBy: { createdAt: "desc" },
        select: { details: true },
      })
    : null;
  const details = log?.details as
    | {
        childWithSeatRatePercent?: unknown;
        childWithoutSeatRatePercent?: unknown;
      }
    | null
    | undefined;
  const withSeat =
    typeof details?.childWithSeatRatePercent === "number" &&
    Number.isFinite(details.childWithSeatRatePercent) &&
    details.childWithSeatRatePercent >= 0 &&
    details.childWithSeatRatePercent <= 100
      ? details.childWithSeatRatePercent
      : DEFAULT_CHILD_WITH_SEAT_RATE;
  const withoutSeat =
    typeof details?.childWithoutSeatRatePercent === "number" &&
    Number.isFinite(details.childWithoutSeatRatePercent) &&
    details.childWithoutSeatRatePercent >= 0 &&
    details.childWithoutSeatRatePercent <= 100
      ? details.childWithoutSeatRatePercent
      : DEFAULT_CHILD_WITHOUT_SEAT_RATE;
  return {
    childWithSeatRatePercent: withSeat,
    childWithoutSeatRatePercent: withoutSeat,
  };
}

export async function saveSettings(
  context: AuthContext,
  input: {
    gstRate: number;
    gstAfterDiscount: boolean;
    commissionType: "FIXED" | "PERCENTAGE";
    commissionValue: number;
    softDeleteRetentionDays?: number;
    childWithSeatRatePercent?: number;
    childWithoutSeatRatePercent?: number;
    tiers: { hoursBeforeDeparture: number; feePercent: number }[];
  },
) {
  if (!["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"].includes(context.role))
    fail(403, "FORBIDDEN", "Only administrators can change finance settings");
  if (
    input.gstRate < 0 ||
    input.gstRate > 100 ||
    input.commissionValue < 0 ||
    (input.commissionType === "PERCENTAGE" && input.commissionValue > 100)
  )
    fail(
      400,
      "INVALID_REQUEST",
      "Tax or commission rate is outside the supported range",
    );
  const seen = new Set<number>();
  for (const tier of input.tiers) {
    if (
      tier.hoursBeforeDeparture < 0 ||
      tier.feePercent < 0 ||
      tier.feePercent > 100 ||
      seen.has(tier.hoursBeforeDeparture)
    )
      fail(
        400,
        "INVALID_REQUEST",
        "Cancellation tiers must have unique non-negative hours and fee percentages from 0 to 100",
      );
    seen.add(tier.hoursBeforeDeparture);
  }
  return prisma.$transaction(async (tx) => {
    const settings = await tx.financeSettings.upsert({
      where: { id: "default" },
      update: {
        gstRate: input.gstRate,
        gstAfterDiscount: input.gstAfterDiscount,
        commissionType: input.commissionType,
        commissionValue: input.commissionValue,
      },
      create: {
        id: "default",
        gstRate: input.gstRate,
        gstAfterDiscount: input.gstAfterDiscount,
        commissionType: input.commissionType,
        commissionValue: input.commissionValue,
      },
    });
    await tx.cancellationTier.deleteMany({});
    if (input.tiers.length)
      await tx.cancellationTier.createMany({
        data: input.tiers.map((t) => ({
          hoursBeforeDeparture: t.hoursBeforeDeparture,
          feePercent: t.feePercent,
        })),
      });
    await tx.auditLog.create({
      data: {
        actorId: context.userId,
        action: "FINANCE_SETTINGS_UPDATED",
        entityType: "FinanceSettings",
        entityId: "default",
      },
    });
    if (typeof input.softDeleteRetentionDays === "number") {
      await tx.auditLog.create({
        data: {
          actorId: context.userId,
          action: "SOFT_DELETE_RETENTION_UPDATED",
          entityType: "FinanceSettings",
          entityId: "default",
          details: { retentionDays: input.softDeleteRetentionDays },
        },
      });
      setConfiguredRetentionDays(input.softDeleteRetentionDays);
    }
    const hasChildRates =
      typeof input.childWithSeatRatePercent === "number" ||
      typeof input.childWithoutSeatRatePercent === "number";
    const childWithSeatRatePercent =
      typeof input.childWithSeatRatePercent === "number"
        ? input.childWithSeatRatePercent
        : DEFAULT_CHILD_WITH_SEAT_RATE;
    const childWithoutSeatRatePercent =
      typeof input.childWithoutSeatRatePercent === "number"
        ? input.childWithoutSeatRatePercent
        : DEFAULT_CHILD_WITHOUT_SEAT_RATE;
    if (hasChildRates) {
      await tx.auditLog.create({
        data: {
          actorId: context.userId,
          action: "CHILD_FARE_SETTINGS_UPDATED",
          entityType: "FinanceSettings",
          entityId: "default",
          details: {
            childWithSeatRatePercent,
            childWithoutSeatRatePercent,
          },
        },
      });
    }
    return {
      ...settings,
      ...(typeof input.softDeleteRetentionDays === "number"
        ? { softDeleteRetentionDays: input.softDeleteRetentionDays }
        : {}),
      ...(hasChildRates
        ? { childWithSeatRatePercent, childWithoutSeatRatePercent }
        : {}),
      tiers: input.tiers,
    };
  });
}
export async function getSettings(
  _context: AuthContext,
  _requestedAgencyId?: string,
) {
  void _context;
  void _requestedAgencyId;
  const [settings, tiers, retentionLog, childFareRates] = await Promise.all([
    prisma.financeSettings.findUnique({ where: { id: "default" } }),
    prisma.cancellationTier.findMany({
      orderBy: { hoursBeforeDeparture: "desc" },
    }),
    prisma.auditLog.findFirst({
      where: {
        entityType: "FinanceSettings",
        entityId: "default",
        action: "SOFT_DELETE_RETENTION_UPDATED",
      },
      orderBy: { createdAt: "desc" },
      select: { details: true },
    }),
    getChildFareRates(),
  ]);
  const rawRetention = (
    retentionLog?.details as { retentionDays?: unknown } | null | undefined
  )?.retentionDays;
  const softDeleteRetentionDays =
    typeof rawRetention === "number" && Number.isFinite(rawRetention)
      ? rawRetention
      : 180;
  setConfiguredRetentionDays(softDeleteRetentionDays);
  return {
    settings: settings
      ? {
          ...settings,
          softDeleteRetentionDays,
          childWithSeatRatePercent: childFareRates.childWithSeatRatePercent,
          childWithoutSeatRatePercent:
            childFareRates.childWithoutSeatRatePercent,
        }
      : {
          id: "default",
          gstRate: 0,
          gstAfterDiscount: true,
          commissionType: "PERCENTAGE" as const,
          commissionValue: 0,
          softDeleteRetentionDays,
          childWithSeatRatePercent: childFareRates.childWithSeatRatePercent,
          childWithoutSeatRatePercent:
            childFareRates.childWithoutSeatRatePercent,
        },
    tiers,
  };
}
export async function recordPayment(
  context: AuthContext,
  bookingId: string,
  input: { amount: number; method: FinanceMethod; reference?: string },
) {
  const booking = await loadBooking(context, bookingId);
  if (booking.status !== "CONFIRMED")
    fail(
      409,
      "BOOKING_CLOSED",
      "Payments cannot be added to a cancelled booking",
    );
  if (!Number.isFinite(input.amount) || input.amount <= 0)
    fail(400, "INVALID_REQUEST", "Payment amount must be positive");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${bookingId} FOR UPDATE`;
    const current = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: { payments: true },
    });
    if (current.status !== "CONFIRMED")
      fail(
        409,
        "BOOKING_CLOSED",
        "Payments cannot be added to a cancelled booking",
      );
    const paid = current.payments.reduce((sum, p) => sum + Number(p.amount), 0);
    if (paid + input.amount > Number(current.totalAmount) + 0.001)
      fail(409, "OVERPAYMENT", "Payment exceeds the remaining booking balance");
    const payment = await tx.paymentRecord.create({
      data: {
        bookingId,
        amount: input.amount,
        method: input.method,
        reference: input.reference || null,
        recordedById: context.userId,
      },
    });
    await tx.financeLedger.create({
      data: {
        branchId: booking.branchId,
        bookingId,
        type: "PAYMENT",
        amount: input.amount,
        description: `Payment received for booking ${booking.pnr}`,
      },
    });
    await tx.auditLog.create({
      data: {
        branchId: booking.branchId,
        actorId: context.userId,
        action: "PAYMENT_RECORDED",
        entityType: "Booking",
        entityId: bookingId,
        details: { amount: input.amount, method: input.method },
      },
    });
    return payment;
  });
}
export async function cancelBooking(
  context: AuthContext,
  bookingId: string,
  reason?: string,
  charge: CancellationCharge = { mode: "NONE" },
  review?: { requestId: string; note?: string },
  refundSettlement?: { method: FinanceMethod; reference?: string },
) {
  assertValidCharge(charge);
  const booking = await loadBooking(context, bookingId);
  if (booking.status !== "CONFIRMED")
    fail(409, "BOOKING_CLOSED", "Booking is already cancelled");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${bookingId} FOR UPDATE`;
    const current = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: { payments: true, refunds: true, trip: true },
    });
    if (current.status !== "CONFIRMED")
      fail(409, "BOOKING_CLOSED", "Booking has already been cancelled");
    const departure =
      current.trip.departureTime ??
      new Date(current.trip.travelDate.getTime() + 24 * 60 * 60 * 1000);
    if (departure.getTime() <= Date.now())
      fail(
        409,
        "DEPARTURE_PASSED",
        "This booking can no longer be cancelled after departure",
      );
    const tiers = await tx.cancellationTier.findMany({
      orderBy: { hoursBeforeDeparture: "desc" },
    });
    const quote = cancellationQuote(
      current,
      charge,
      tiers.map((tier) => ({
        hoursBeforeDeparture: Number(tier.hoursBeforeDeparture),
        feePercent: Number(tier.feePercent),
      })),
    );
    const { feeAmount, eligibleRefund } = quote;
    const { reverseRatio } = calculateCancellationSettlement(
      quote.totalAmount,
      quote.paidAmount,
      feeAmount,
    );
    const updated = await tx.booking.updateMany({
      where: { id: bookingId, status: "CONFIRMED" },
      data: { status: "CANCELLED", cancellationFee: feeAmount },
    });
    if (updated.count !== 1)
      fail(409, "BOOKING_CLOSED", "Booking has already been cancelled");
    await tx.bookingCancellation.create({
      data: {
        bookingId,
        feeAmount,
        eligibleRefund,
        cancelledById: context.userId,
        reason: reason || null,
      },
    });
    if (eligibleRefund > 0) {
      await tx.refundRecord.create({
        data: {
          bookingId,
          amount: eligibleRefund,
          method: refundSettlement?.method ?? "OTHER",
          reference:
            refundSettlement?.reference?.trim() ||
            (refundSettlement ? null : "AUTO-CANCELLATION-RECORD"),
          recordedById: context.userId,
        },
      });
      await tx.financeLedger.create({
        data: {
          branchId: booking.branchId,
          bookingId,
          type: "REFUND",
          amount: -eligibleRefund,
          description: `Refund recorded for cancelled booking ${booking.pnr}`,
        },
      });
      await tx.auditLog.create({
        data: {
          branchId: booking.branchId,
          actorId: context.userId,
          action: "REFUND_RECORDED",
          entityType: "Booking",
          entityId: bookingId,
          details: {
            amount: eligibleRefund,
            method: refundSettlement?.method ?? "OTHER",
            transferInitiated: false,
          },
        },
      });
    }
    await tx.auditLog.create({
      data: {
        branchId: booking.branchId,
        actorId: context.userId,
        action: "BOOKING_CANCELLED",
        entityType: "Booking",
        entityId: bookingId,
        details: { feeAmount, eligibleRefund },
      },
    });
    await tx.financeLedger.create({
      data: {
        branchId: booking.branchId,
        bookingId,
        type: "OPERATOR_PAYABLE",
        party: "OPERATOR",
        partyId: "default",
        amount:
          -Math.round(
            (Number(booking.totalAmount) -
              Number(booking.taxAmount) -
              Number(booking.commissionAmount)) *
              reverseRatio *
              100,
          ) / 100,
        description: `Operator payable reversed for cancelled booking ${booking.pnr}`,
      },
    });
    const commission = await tx.agentCommission.findUnique({
      where: { bookingId },
    });
    if (commission) {
      const reversedAmount =
        Math.round(Number(commission.amount) * reverseRatio * 100) / 100;
      await tx.agentCommission.update({
        where: { bookingId },
        data: { reversedAmount },
      });
      await tx.financeLedger.create({
        data: {
          branchId: booking.branchId,
          bookingId,
          type: "COMMISSION_REVERSAL",
          party: "AGENT",
          partyId: commission.agentId,
          amount: -reversedAmount,
          description: `Commission reversal for cancelled booking ${booking.pnr}`,
        },
      });
    }
    if (review) {
      const reviewed = await tx.cancellationRequest.updateMany({
        where: { id: review.requestId, bookingId, status: "PENDING" },
        data: {
          status: "APPROVED",
          reviewedBy: context.userId,
          reviewNote: review.note?.trim() || null,
          reviewedAt: new Date(),
        },
      });
      if (reviewed.count !== 1)
        fail(409, "REQUEST_CLOSED", "This request has already been reviewed");
    } else {
      await tx.cancellationRequest.updateMany({
        where: { bookingId, status: "PENDING" },
        data: {
          status: "APPROVED",
          reviewedBy: context.userId,
          reviewedAt: new Date(),
        },
      });
    }
    const noticeRequest = await tx.cancellationRequest.findUnique({
      where: { bookingId },
    });
    await queueNotificationEvent(tx, `booking-cancelled:${bookingId}`, {
      type: "BOOKING_CANCELLED",
      bookingId,
      ...(noticeRequest?.requestedBy
        ? { requesterId: noticeRequest.requestedBy }
        : {}),
    });
    return {
      ...quote,
      refundRecorded: eligibleRefund,
      seatsReleased: true,
    };
  });
}
export async function recordRefund(
  context: AuthContext,
  bookingId: string,
  input: { amount: number; method: FinanceMethod; reference?: string },
) {
  const booking = await loadBooking(context, bookingId);
  if (booking.status !== "CANCELLED")
    fail(
      409,
      "BOOKING_NOT_CANCELLED",
      "Refunds can only be recorded after cancellation",
    );
  if (input.amount <= 0)
    fail(400, "INVALID_REQUEST", "Refund amount must be positive");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${bookingId} FOR UPDATE`;
    const current = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: { payments: true, refunds: true, cancellation: true },
    });
    const paid = current.payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const refunded = current.refunds.reduce(
      (sum, r) => sum + Number(r.amount),
      0,
    );
    const cap = Math.max(
      0,
      Math.min(
        paid - Number(current.cancellation?.feeAmount ?? 0),
        Number(current.cancellation?.eligibleRefund ?? 0),
      ),
    );
    if (current.status !== "CANCELLED" || refunded + input.amount > cap + 0.001)
      fail(
        409,
        "REFUND_LIMIT",
        "Refund exceeds the eligible amount paid for this booking",
      );
    const refund = await tx.refundRecord.create({
      data: {
        bookingId,
        amount: input.amount,
        method: input.method,
        reference: input.reference || null,
        recordedById: context.userId,
      },
    });
    await tx.financeLedger.create({
      data: {
        branchId: booking.branchId,
        bookingId,
        type: "REFUND",
        amount: -input.amount,
        description: `Refund recorded for booking ${booking.pnr}`,
      },
    });
    await tx.auditLog.create({
      data: {
        branchId: booking.branchId,
        actorId: context.userId,
        action: "REFUND_RECORDED",
        entityType: "Booking",
        entityId: bookingId,
        details: { amount: input.amount, method: input.method },
      },
    });
    return refund;
  });
}
export async function postSettlement(
  context: AuthContext,
  input: {
    party: Party;
    partyId: string;
    amount: number;
    method: FinanceMethod;
    reference?: string;
  },
) {
  if (!["ADMIN", "AGENCY_ADMIN", "BRANCH_ADMIN"].includes(context.role))
    fail(403, "FORBIDDEN", "Only finance admins can post settlements");
  if (input.amount <= 0)
    fail(400, "INVALID_REQUEST", "Settlement amount must be positive");
  if (input.party === "AGENT")
    fail(
      400,
      "USE_COMMISSION_SETTLEMENT",
      "Employee payouts must use the booking-linked commission settlement workflow",
    );
  if (input.party === "OPERATOR" && input.partyId !== "default")
    fail(
      403,
      "FORBIDDEN",
      "Operator settlements must target the default company",
    );
  if (isBranchScoped(context) && !context.branchId)
    fail(403, "FORBIDDEN", "Assign your account to a branch first");
  const branchId = isBranchScoped(context) ? context.branchId : null;
  return prisma.$transaction(async (tx) => {
    const balance = await tx.financeLedger.aggregate({
      where: {
        party: input.party,
        partyId: input.partyId,
        ...(branchId ? { branchId } : {}),
      },
      _sum: { amount: true },
    });
    const overallBalance = branchId
      ? await tx.financeLedger.aggregate({
          where: { party: input.party, partyId: input.partyId },
          _sum: { amount: true },
        })
      : balance;
    const available = Math.min(
      Number(balance._sum.amount ?? 0),
      Number(overallBalance._sum.amount ?? 0),
    );
    if (input.amount > available + 0.001)
      fail(
        409,
        "SETTLEMENT_LIMIT",
        "Settlement exceeds the available party balance",
      );
    const settlement = await tx.settlement.create({
      data: {
        branchId,
        ...input,
        reference: input.reference || null,
        recordedById: context.userId,
      },
    });
    await tx.financeLedger.create({
      data: {
        branchId,
        type: "SETTLEMENT",
        settlementId: settlement.id,
        party: input.party,
        partyId: input.partyId,
        amount: -input.amount,
        description: `${input.party.toLowerCase()} settlement posted`,
      },
    });
    await tx.auditLog.create({
      data: {
        branchId,
        actorId: context.userId,
        action: "SETTLEMENT_POSTED",
        entityType: "Settlement",
        entityId: settlement.id,
        details: {
          amount: input.amount,
          party: input.party,
          partyId: input.partyId,
        },
      },
    });
    return settlement;
  });
}
export async function listLedger(
  context: AuthContext,
  from?: string,
  to?: string,
  filters: {
    agencyId?: string;
    branchId?: string;
    agentId?: string;
    tripId?: string;
  } = {},
) {
  const entries = await prisma.financeLedger.findMany({
    where: financeLedgerWhere(context, from, to, filters),
    include: {
      booking: {
        select: {
          pnr: true,
          branchId: true,
          bookedById: true,
          passengers: {
            select: { firstName: true, lastName: true },
            orderBy: { id: "asc" },
            take: 1,
          },
        },
      },
      branch: { select: { id: true, name: true } },
      settlement: {
        select: {
          id: true,
          party: true,
          partyId: true,
          method: true,
          reference: true,
          periodFrom: true,
          periodTo: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  const actorIds = entries
    .flatMap((entry) => [
      entry.booking?.bookedById,
      entry.party === "AGENT" ? entry.partyId : null,
      entry.settlement?.party === "AGENT" ? entry.settlement.partyId : null,
    ])
    .filter((id): id is string => Boolean(id));

  const branchIds = entries
    .flatMap((entry) => [entry.branchId, entry.booking?.branchId])
    .filter((id): id is string => Boolean(id));

  const names = await actorAndBranchNames(actorIds, branchIds);

  return entries.map((entry) => {
    const resolvedBranchId = entry.branchId ?? entry.booking?.branchId ?? null;
    const resolvedBranchName =
      entry.branch?.name ??
      (resolvedBranchId ? names.branches.get(resolvedBranchId) : null) ??
      "Main Agency";
    const resolvedEmployeeId =
      entry.booking?.bookedById ??
      (entry.party === "AGENT" ? entry.partyId : null);
    const resolvedEmployeeName = resolvedEmployeeId
      ? (names.actors.get(resolvedEmployeeId) ?? "Assigned Staff")
      : "System / Direct";
    const firstPax = entry.booking?.passengers[0];
    const customerName = firstPax
      ? `${firstPax.firstName} ${firstPax.lastName}`.trim()
      : null;
    const partyName =
      entry.party === "AGENT" && entry.partyId
        ? (names.actors.get(entry.partyId) ?? resolvedEmployeeName)
        : entry.party === "OPERATOR"
          ? "Operator"
          : null;

    return {
      ...entry,
      branchId: resolvedBranchId,
      branchName: resolvedBranchName,
      employeeId: resolvedEmployeeId,
      employeeName: resolvedEmployeeName,
      customerName,
      partyName,
    };
  });
}
export async function getLedgerEntry(context: AuthContext, id: string) {
  const entry = await prisma.financeLedger.findUnique({
    where: { id },
    include: {
      booking: { select: { pnr: true, branchId: true, bookedById: true } },
      branch: { select: { id: true, name: true } },
    },
  });
  if (!entry) fail(404, "NOT_FOUND", "Ledger entry not found");
  const ownCommission =
    entry.party === "AGENT" && entry.partyId === context.userId;
  const branchId = entry.branchId ?? entry.booking?.branchId ?? null;
  if (
    isBranchScoped(context) &&
    !ownCommission &&
    (!branchId ||
      !(
        context.branchIds?.length
          ? context.branchIds
          : [context.branchId ?? "__missing__"]
      ).includes(branchId))
  )
    fail(404, "NOT_FOUND", "Ledger entry not found");
  const selfOnlyCommission =
    context.role === "AGENT" ||
    (context.roleScope === "BRANCH" &&
      context.role !== "BRANCH_ADMIN" &&
      !context.permissions.includes("agent:read"));
  if (
    selfOnlyCommission &&
    [
      "COMMISSION",
      "COMMISSION_REVERSAL",
      "COMMISSION_ADJUSTMENT",
      "OPERATOR_PAYABLE",
      "SETTLEMENT",
    ].includes(entry.type) &&
    !ownCommission
  )
    fail(404, "NOT_FOUND", "Ledger entry not found");
  const employeeId =
    entry.booking?.bookedById ??
    (entry.party === "AGENT" ? entry.partyId : null);
  const resolved = await actorAndBranchNames(
    employeeId ? [employeeId] : [],
    branchId ? [branchId] : [],
  );
  return {
    ...entry,
    branchId,
    branchName:
      entry.branch?.name ??
      (branchId ? resolved.branches.get(branchId) : null) ??
      "Main Agency",
    employeeId,
    employeeName: employeeId
      ? (resolved.actors.get(employeeId) ?? "Assigned Staff")
      : "System / Direct",
  };
}
export async function listFinancePeople(
  context: AuthContext,
  _requestedAgencyId?: string,
) {
  void _requestedAgencyId;
  return prisma.user.findMany({
    where: {
      status: "ACTIVE",
      deletedAt: null,
      ...(isBranchScoped(context)
        ? {
            OR: [
              {
                branchId: {
                  in: context.branchIds?.length
                    ? context.branchIds
                    : [context.branchId ?? "__missing__"],
                },
              },
              {
                branchIds: {
                  hasSome: context.branchIds?.length
                    ? context.branchIds
                    : [context.branchId ?? "__missing__"],
                },
              },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      branchId: true,
      branchIds: true,
    },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
  });
}
export async function getCancellationActivity(
  context: AuthContext,
  from?: string,
  to?: string,
  filters: {
    branchId?: string;
    agentId?: string;
    tripId?: string;
  } = {},
) {
  if (
    isBranchScoped(context) &&
    filters.branchId &&
    filters.branchId !== context.branchId
  )
    fail(403, "FORBIDDEN", "You can only report on your assigned branch");
  const branchId = activeBranchScope(context) ?? filters.branchId;
  const booking = {
    ...(branchId ? { branchId } : {}),
    ...(filters.agentId ? { bookedById: filters.agentId } : {}),
    ...(filters.tripId ? { tripId: filters.tripId } : {}),
  };
  const eventDate = {
    ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
    ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
  };
  const activityBookingSelect = {
    pnr: true,
    branchId: true,
    totalAmount: true,
    currency: true,
    status: true,
    createdAt: true,
    bookedById: true,
    trip: {
      select: {
        id: true,
        tripCode: true,
        travelDate: true,
        departureTime: true,
        route: { select: { name: true, source: true, destination: true } },
      },
    },
    passengers: {
      select: {
        id: true,
        firstName: true,
        lastName: true,
        age: true,
        gender: true,
        phone: true,
        email: true,
        seatName: true,
      },
    },
    cancellationRequest: {
      select: {
        reason: true,
        status: true,
        requestedBy: true,
        reviewedBy: true,
        reviewNote: true,
        createdAt: true,
        reviewedAt: true,
      },
    },
    cancellation: {
      select: {
        reason: true,
        feeAmount: true,
        eligibleRefund: true,
        cancelledAt: true,
      },
    },
  } satisfies Prisma.BookingSelect;
  const [cancellations, refunds] = await Promise.all([
    prisma.bookingCancellation.findMany({
      where: { booking, ...(from || to ? { cancelledAt: eventDate } : {}) },
      include: {
        booking: { select: activityBookingSelect },
      },
      orderBy: { cancelledAt: "desc" },
    }),
    prisma.refundRecord.findMany({
      where: { booking, ...(from || to ? { refundedAt: eventDate } : {}) },
      include: {
        booking: { select: activityBookingSelect },
      },
      orderBy: { refundedAt: "desc" },
    }),
  ]);
  const names = await actorAndBranchNames(
    [
      ...cancellations.map((item) => item.cancelledById),
      ...refunds.map((item) => item.recordedById),
      ...[...cancellations, ...refunds].flatMap((item) =>
        [
          item.booking.bookedById,
          item.booking.cancellationRequest?.requestedBy,
          item.booking.cancellationRequest?.reviewedBy,
        ].filter((id): id is string => Boolean(id)),
      ),
    ],
    [
      ...cancellations.map((item) => item.booking.branchId),
      ...refunds.map((item) => item.booking.branchId),
    ],
  );
  return [
    ...cancellations.map((item) => ({
      id: `cancel-${item.bookingId}`,
      type: "CANCELLATION" as const,
      date: item.cancelledAt,
      bookingId: item.bookingId,
      pnr: item.booking.pnr,
      branchId: item.booking.branchId,
      branchName:
        names.branches.get(item.booking.branchId) ?? item.booking.branchId,
      recordedByName: names.actors.get(item.cancelledById) ?? null,
      bookedByName: names.actors.get(item.booking.bookedById) ?? null,
      requestedByName: item.booking.cancellationRequest?.requestedBy
        ? (names.actors.get(item.booking.cancellationRequest.requestedBy) ??
          null)
        : null,
      reviewedByName: item.booking.cancellationRequest?.reviewedBy
        ? (names.actors.get(item.booking.cancellationRequest.reviewedBy) ??
          null)
        : null,
      bookingStatus: item.booking.status,
      bookingCreatedAt: item.booking.createdAt,
      trip: item.booking.trip,
      passengers: item.booking.passengers,
      request: item.booking.cancellationRequest,
      cancellation: item.booking.cancellation,
      currency: item.booking.currency,
      bookingTotal: item.booking.totalAmount,
      feeAmount: item.feeAmount,
      eligibleRefund: item.eligibleRefund,
      reason: item.reason,
      amount: item.feeAmount,
      method: null,
      reference: null,
    })),
    ...refunds.map((item) => ({
      id: `refund-${item.id}`,
      type: "REFUND" as const,
      date: item.refundedAt,
      bookingId: item.bookingId,
      pnr: item.booking.pnr,
      branchId: item.booking.branchId,
      branchName:
        names.branches.get(item.booking.branchId) ?? item.booking.branchId,
      recordedByName: names.actors.get(item.recordedById) ?? null,
      bookedByName: names.actors.get(item.booking.bookedById) ?? null,
      requestedByName: item.booking.cancellationRequest?.requestedBy
        ? (names.actors.get(item.booking.cancellationRequest.requestedBy) ??
          null)
        : null,
      reviewedByName: item.booking.cancellationRequest?.reviewedBy
        ? (names.actors.get(item.booking.cancellationRequest.reviewedBy) ??
          null)
        : null,
      bookingStatus: item.booking.status,
      bookingCreatedAt: item.booking.createdAt,
      trip: item.booking.trip,
      passengers: item.booking.passengers,
      request: item.booking.cancellationRequest,
      cancellation: item.booking.cancellation,
      currency: item.booking.currency,
      bookingTotal: item.booking.totalAmount,
      feeAmount: null,
      eligibleRefund: null,
      reason: item.booking.cancellation?.reason ?? null,
      amount: item.amount,
      method: item.method,
      reference: item.reference,
    })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());
}
export async function getReports(
  context: AuthContext,
  from?: string,
  to?: string,
  filters: {
    branchId?: string;
    agentId?: string;
    tripId?: string;
  } = {},
  options: {
    page?: number;
    limit?: number;
    allBookings?: boolean;
    timezone?: string;
    search?: string;
    status?: BookingStatus;
  } = {},
) {
  if (
    isBranchScoped(context) &&
    filters.branchId &&
    filters.branchId !== context.branchId
  )
    fail(403, "FORBIDDEN", "You can only report on your assigned branch");
  const branchId = activeBranchScope(context) ?? filters.branchId;
  const selfOnlyCommission =
    context.role === "AGENT" ||
    (context.roleScope === "BRANCH" &&
      context.role !== "BRANCH_ADMIN" &&
      !context.permissions.includes("agent:read"));
  if (
    selfOnlyCommission &&
    filters.agentId &&
    filters.agentId !== context.userId
  )
    fail(403, "FORBIDDEN", "Employees can only view their own finance report");
  const agentId = selfOnlyCommission ? context.userId : filters.agentId;
  const scope = {
    ...(branchId ? { branchId } : {}),
    ...(agentId ? { bookedById: agentId } : {}),
    ...(filters.tripId ? { tripId: filters.tripId } : {}),
  };
  const tripScope = {
    ...(branchId ? { branchId } : {}),
    ...(filters.tripId ? { id: filters.tripId } : {}),
  };
  const createdAt = {
    ...(from ? { gte: new Date(from) } : {}),
    ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
  };
  const travelDate = {
    ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
    ...(to ? { lte: new Date(`${to}T00:00:00.000Z`) } : {}),
  };
  const tripPeriod = { ...tripScope, ...(from || to ? { travelDate } : {}) };
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 20));
  const bookingWhere = {
    ...scope,
    createdAt,
    ...(options.search
      ? { pnr: { contains: options.search, mode: "insensitive" as const } }
      : {}),
    ...(options.status ? { status: options.status } : {}),
  };
  const [
    bookings,
    payments,
    refunds,
    seats,
    capacityRows,
    ledger,
    commissions,
    summary,
    filteredTotal,
  ] = await Promise.all([
    prisma.booking.findMany({
      where: bookingWhere,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(options.allBookings ? {} : { skip: (page - 1) * limit, take: limit }),
      select: {
        id: true,
        pnr: true,
        branchId: true,
        bookedById: true,
        status: true,
        totalAmount: true,
        taxAmount: true,
        commissionAmount: true,
        createdAt: true,
        refunds: { select: { amount: true } },
        cancellation: { select: { eligibleRefund: true, feeAmount: true } },
      },
    }),
    prisma.paymentRecord.aggregate({
      where: {
        receivedAt: createdAt,
        booking: scope,
      },
      _sum: { amount: true },
    }),
    prisma.refundRecord.aggregate({
      where: {
        refundedAt: createdAt,
        booking: scope,
      },
      _sum: { amount: true },
    }),
    prisma.bookingPassenger.count({
      where: { booking: { status: "CONFIRMED", trip: tripPeriod } },
    }),
    prisma.$queryRaw<{ capacity: bigint }[]>(Prisma.sql`
        SELECT COALESCE(SUM(COALESCE(t."capacity", 0)), 0)::bigint AS capacity
        FROM "Trip" t
        WHERE ${Prisma.join(
          [
            Prisma.sql`TRUE`,
            ...(branchId ? [Prisma.sql`t."branchId" = ${branchId}`] : []),
            ...(filters.tripId ? [Prisma.sql`t.id = ${filters.tripId}`] : []),
            ...(from
              ? [
                  Prisma.sql`t."travelDate" >= ${new Date(`${from}T00:00:00.000Z`)}`,
                ]
              : []),
            ...(to
              ? [
                  Prisma.sql`t."travelDate" <= ${new Date(`${to}T00:00:00.000Z`)}`,
                ]
              : []),
          ],
          " AND ",
        )}`),
    listLedger(context, from, to, filters),
    prisma.agentCommission.aggregate({
      where: {
        booking: { ...scope, createdAt },
      },
      _sum: { amount: true, reversedAmount: true },
    }),
    financeBookingSummary(scope, from, to, options.timezone),
    options.search || options.status
      ? prisma.booking.count({ where: bookingWhere })
      : Promise.resolve(null),
  ]);
  const sold = seats;
  const capacity = Number(capacityRows[0]?.capacity ?? 0);
  // The branch summary covers the same booking scope when the page has no
  // search or status filter, so a separate COUNT would repeat that scan.
  const summaryBookings = summary.branches.reduce(
    (sum, branch) => sum + branch.count,
    0,
  );
  const total = filteredTotal ?? summaryBookings;

  const bookingActorIds = bookings
    .map((b) => b.bookedById)
    .filter((id): id is string => Boolean(id));
  const bookingBranchIds = bookings
    .map((b) => b.branchId)
    .filter((id): id is string => Boolean(id));
  const bookingAttributions = await actorAndBranchNames(
    bookingActorIds,
    bookingBranchIds,
  );

  const enrichedBookings = bookings.map((b) => ({
    ...b,
    branchName: bookingAttributions.branches.get(b.branchId) ?? b.branchId,
    bookedByName:
      (b.bookedById ? bookingAttributions.actors.get(b.bookedById) : null) ??
      null,
  }));

  return {
    totals: {
      bookings: summaryBookings,
      revenue: payments._sum.amount ?? 0,
      refunds: refunds._sum.amount ?? 0,
      cancellations: summary.branches.reduce(
        (sum, branch) => sum + branch.cancellations,
        0,
      ),
      commission:
        Number(commissions._sum.amount ?? 0) -
        Number(commissions._sum.reversedAmount ?? 0),
      occupancyPercent: capacity
        ? Math.round((sold / capacity) * 10000) / 100
        : 0,
    },
    bookings: enrichedBookings,
    ledger,
    ...summary,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

function zonedDayRange(timezone = "Asia/Kolkata", daysOffset = 0) {
  const safeTz = timezone || "Asia/Kolkata";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date())
      .map((part) => [part.type, part.value]),
  );
  const baseDate = new Date(
    Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)),
  );
  baseDate.setUTCDate(baseDate.getUTCDate() + daysOffset);
  const isoDate = baseDate.toISOString().slice(0, 10);
  // Calculate timezone offset in ms relative to UTC for this zone
  const test = new Date(`${isoDate}T00:00:00.000Z`);
  const utcParts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(test)
      .map((part) => [part.type, part.value]),
  );
  const tzParts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: safeTz,
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(test)
      .map((part) => [part.type, part.value]),
  );
  const utcMs = Date.UTC(
    Number(utcParts.year),
    Number(utcParts.month) - 1,
    Number(utcParts.day),
    Number(utcParts.hour === "24" ? 0 : utcParts.hour),
    Number(utcParts.minute),
  );
  const tzMs = Date.UTC(
    Number(tzParts.year),
    Number(tzParts.month) - 1,
    Number(tzParts.day),
    Number(tzParts.hour === "24" ? 0 : tzParts.hour),
    Number(tzParts.minute),
  );
  const offsetMs = tzMs - utcMs;
  const start = new Date(test.getTime() - offsetMs);
  const end = new Date(start.getTime() + 86_400_000 - 1);
  return { start, end };
}

function visibleScopeFilter(context: AuthContext, requestedBranchId?: string) {
  if (
    isBranchScoped(context) &&
    requestedBranchId &&
    requestedBranchId !== context.branchId
  ) {
    fail(403, "FORBIDDEN", "You can only report on your assigned branch");
  }
  const branchId = activeBranchScope(context) ?? requestedBranchId;
  const selfOnly =
    context.role === "AGENT" ||
    (context.roleScope === "BRANCH" &&
      context.role !== "BRANCH_ADMIN" &&
      !context.permissions.includes("agent:read"));
  return {
    branchId,
    selfOnly,
    bookingScope: {
      ...(branchId ? { branchId } : {}),
      ...(selfOnly ? { bookedById: context.userId } : {}),
    },
  };
}

export async function getOverview(
  context: AuthContext,
  options: { branchId?: string; timezone?: string } = {},
) {
  const { bookingScope } = visibleScopeFilter(context, options.branchId);
  const { start: todayStart, end: todayEnd } = zonedDayRange(
    options.timezone || "Asia/Kolkata",
  );
  const [
    todayPaymentsAgg,
    todayBookingIds,
    confirmedBookings,
    pendingRequests,
    cancelledBookings,
  ] = await Promise.all([
    prisma.paymentRecord.aggregate({
      where: {
        receivedAt: { gte: todayStart, lte: todayEnd },
        booking: bookingScope,
      },
      _sum: { amount: true },
    }),
    prisma.paymentRecord.findMany({
      where: {
        receivedAt: { gte: todayStart, lte: todayEnd },
        booking: bookingScope,
      },
      select: { bookingId: true },
      distinct: ["bookingId"],
    }),
    prisma.booking.findMany({
      where: { ...bookingScope, status: "CONFIRMED" },
      select: {
        totalAmount: true,
        createdAt: true,
        payments: { select: { amount: true } },
      },
    }),
    prisma.cancellationRequest.findMany({
      where: { status: "PENDING", booking: bookingScope },
      select: {
        booking: {
          select: {
            payments: { select: { amount: true } },
          },
        },
      },
    }),
    prisma.bookingCancellation.findMany({
      where: { booking: { ...bookingScope, status: "CANCELLED" } },
      select: {
        eligibleRefund: true,
        booking: {
          select: {
            refunds: { select: { amount: true } },
          },
        },
      },
    }),
  ]);

  let pendingCollectionsAmount = 0;
  let pendingCollectionsCount = 0;
  let oldestPendingAt: number | null = null;
  for (const row of confirmedBookings) {
    const paid = row.payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const due = Number(row.totalAmount) - paid;
    if (due > 0.01) {
      pendingCollectionsAmount += due;
      pendingCollectionsCount += 1;
      const createdMs = row.createdAt.getTime();
      if (oldestPendingAt === null || createdMs < oldestPendingAt) {
        oldestPendingAt = createdMs;
      }
    }
  }

  let pendingRefundsAmount = 0;
  let pendingRefundsCount = 0;
  for (const reqRow of pendingRequests) {
    const paid = reqRow.booking.payments.reduce(
      (sum, p) => sum + Number(p.amount),
      0,
    );
    pendingRefundsAmount += Math.max(0, paid);
    pendingRefundsCount += 1;
  }
  for (const cancelRow of cancelledBookings) {
    const refunded = cancelRow.booking.refunds.reduce(
      (sum, r) => sum + Number(r.amount),
      0,
    );
    const remaining = Number(cancelRow.eligibleRefund) - refunded;
    if (remaining > 0.01) {
      pendingRefundsAmount += remaining;
      pendingRefundsCount += 1;
    }
  }

  return {
    todayPaymentsAmount:
      Math.round(Number(todayPaymentsAgg._sum.amount ?? 0) * 100) / 100,
    todayPaymentsCount: todayBookingIds.length,
    pendingCollectionsAmount: Math.round(pendingCollectionsAmount * 100) / 100,
    pendingCollectionsCount,
    pendingCollectionsSince:
      oldestPendingAt !== null ? new Date(oldestPendingAt).toISOString() : null,
    pendingRefundsAmount: Math.round(pendingRefundsAmount * 100) / 100,
    pendingRefundsCount,
  };
}

export async function listBookingPayments(
  context: AuthContext,
  query: {
    page?: number;
    limit?: number;
    search?: string;
    period?: "today" | "week" | "month";
    dueStatus?: "due" | "paid";
    method?: FinanceMethod;
    branchId?: string;
    from?: string;
    to?: string;
    timezone?: string;
  } = {},
) {
  const { bookingScope } = visibleScopeFilter(context, query.branchId);
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? 20));
  const tz = query.timezone || "Asia/Kolkata";
  let dateRange: { gte?: Date; lte?: Date } | undefined;
  if (query.from || query.to) {
    dateRange = {
      ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
      ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
    };
  } else if (query.period === "today") {
    const { start, end } = zonedDayRange(tz, 0);
    dateRange = { gte: start, lte: end };
  } else if (query.period === "week") {
    const { start } = zonedDayRange(tz, -6);
    const { end } = zonedDayRange(tz, 0);
    dateRange = { gte: start, lte: end };
  } else if (query.period === "month") {
    const { start } = zonedDayRange(tz, -29);
    const { end } = zonedDayRange(tz, 0);
    dateRange = { gte: start, lte: end };
  }

  const trimmedSearch = query.search?.trim();
  const where: Prisma.BookingWhereInput = {
    ...bookingScope,
    status: "CONFIRMED",
    ...(dateRange ? { createdAt: dateRange } : {}),
    ...(query.method ? { payments: { some: { method: query.method } } } : {}),
    ...(trimmedSearch
      ? {
          OR: [
            { pnr: { contains: trimmedSearch, mode: "insensitive" } },
            {
              passengers: {
                some: {
                  OR: [
                    {
                      firstName: {
                        contains: trimmedSearch,
                        mode: "insensitive",
                      },
                    },
                    {
                      lastName: {
                        contains: trimmedSearch,
                        mode: "insensitive",
                      },
                    },
                    {
                      phone: {
                        contains:
                          trimmedSearch.replace(/\D/g, "").slice(-10) ||
                          trimmedSearch,
                        mode: "insensitive",
                      },
                    },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };

  const bookings = await prisma.booking.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      passengers: {
        select: { firstName: true, lastName: true, phone: true },
        orderBy: { id: "asc" },
      },
      trip: {
        select: {
          tripCode: true,
          route: { select: { name: true, source: true, destination: true } },
        },
      },
      payments: {
        orderBy: { receivedAt: "desc" },
        select: {
          id: true,
          amount: true,
          method: true,
          reference: true,
          receivedAt: true,
        },
      },
    },
  });

  const branchNames = await actorAndBranchNames(
    bookings.map((b) => b.bookedById),
    [...new Set(bookings.map((b) => b.branchId))],
  );

  const normalized = bookings
    .map((b) => {
      const totalAmount = Math.round(Number(b.totalAmount) * 100) / 100;
      const paidAmount =
        Math.round(
          b.payments.reduce((sum, p) => sum + Number(p.amount), 0) * 100,
        ) / 100;
      const balance = Math.max(
        0,
        Math.round((totalAmount - paidAmount) * 100) / 100,
      );
      const firstPassenger = b.passengers[0];
      const customerName = firstPassenger
        ? `${firstPassenger.firstName} ${firstPassenger.lastName}`.trim()
        : b.pnr;
      const packageName =
        b.trip.route.name?.trim() ||
        `${b.trip.route.source} → ${b.trip.route.destination || "Multiple"}`;
      return {
        bookingId: b.id,
        pnr: b.pnr,
        status: b.status,
        customerName,
        customerPhone: firstPassenger?.phone ?? "",
        packageName,
        tripCode: b.trip.tripCode,
        branchId: b.branchId,
        branchName: branchNames.branches.get(b.branchId) ?? b.branchId,
        addedBy: branchNames.actors.get(b.bookedById) ?? null,
        createdAt: b.createdAt.toISOString(),
        totalAmount,
        paidAmount,
        balance,
        latestPayment: b.payments[0]
          ? {
              id: b.payments[0].id,
              amount: Number(b.payments[0].amount),
              method: b.payments[0].method,
              reference: b.payments[0].reference,
              receivedAt: b.payments[0].receivedAt.toISOString(),
            }
          : null,
        payments: b.payments.map((p) => ({
          id: p.id,
          amount: Number(p.amount),
          method: p.method,
          reference: p.reference,
          receivedAt: p.receivedAt.toISOString(),
        })),
      };
    })
    .filter((row) => {
      if (query.dueStatus === "due") return row.balance > 0.01;
      if (query.dueStatus === "paid") return row.balance <= 0.01;
      return true;
    });

  const total = normalized.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const data = normalized.slice((safePage - 1) * limit, safePage * limit);

  return {
    data,
    meta: { page: safePage, limit, total, totalPages },
  };
}

export async function getVoucher(context: AuthContext, id: string) {
  const selfOnlyCommission =
    context.role === "AGENT" ||
    (context.roleScope === "BRANCH" &&
      context.role !== "BRANCH_ADMIN" &&
      !context.permissions.includes("agent:read"));

  const formatAgency = (
    agency?: {
      name: string;
      phone?: string | null;
      email?: string | null;
      address?: string | null;
      logoUrl?: string | null;
    } | null,
  ) => ({
    name: agency?.name ?? "A-One Tourism",
    phone: agency?.phone ?? null,
    email: agency?.email ?? null,
    address: agency?.address ?? null,
    logoUrl: agency?.logoUrl ?? null,
  });

  const companyProfile = await prisma.companyProfile
    .findUnique({
      where: { id: "default" },
      select: {
        name: true,
        phone: true,
        email: true,
        address: true,
        logoUrl: true,
      },
    })
    .catch(() => null);

  const agencySummary = formatAgency(companyProfile);

  const ledgerEntry = await prisma.financeLedger.findUnique({
    where: { id },
    include: {
      booking: {
        include: {
          passengers: {
            select: { firstName: true, lastName: true, phone: true },
            orderBy: { id: "asc" },
          },
          trip: {
            select: {
              tripCode: true,
              route: {
                select: { name: true, source: true, destination: true },
              },
            },
          },
          payments: { orderBy: { receivedAt: "desc" } },
          refunds: { orderBy: { refundedAt: "desc" } },
        },
      },
      branch: { select: { id: true, name: true } },
      settlement: true,
    },
  });

  if (ledgerEntry) {
    const branchId =
      ledgerEntry.branchId ?? ledgerEntry.booking?.branchId ?? null;
    const ownCommission =
      ledgerEntry.party === "AGENT" && ledgerEntry.partyId === context.userId;
    if (
      isBranchScoped(context) &&
      !ownCommission &&
      (!branchId ||
        !(
          context.branchIds?.length
            ? context.branchIds
            : [context.branchId ?? "__missing__"]
        ).includes(branchId))
    ) {
      fail(404, "NOT_FOUND", "Voucher not found");
    }
    if (
      selfOnlyCommission &&
      [
        "COMMISSION",
        "COMMISSION_REVERSAL",
        "COMMISSION_ADJUSTMENT",
        "OPERATOR_PAYABLE",
        "SETTLEMENT",
      ].includes(ledgerEntry.type) &&
      !ownCommission
    ) {
      fail(404, "NOT_FOUND", "Voucher not found");
    }

    const partyActorId =
      ledgerEntry.party === "AGENT"
        ? ledgerEntry.partyId
        : (ledgerEntry.booking?.bookedById ?? null);
    const resolved = await actorAndBranchNames(
      partyActorId ? [partyActorId] : [],
      branchId ? [branchId] : [],
    );

    const amountAbs = Math.abs(Number(ledgerEntry.amount));
    const matchingPayment =
      ledgerEntry.type === "PAYMENT"
        ? (ledgerEntry.booking?.payments.find(
            (p) => Math.abs(Number(p.amount) - amountAbs) < 0.01,
          ) ?? ledgerEntry.booking?.payments[0])
        : null;
    const matchingRefund =
      ledgerEntry.type === "REFUND"
        ? (ledgerEntry.booking?.refunds.find(
            (r) => Math.abs(Number(r.amount) - amountAbs) < 0.01,
          ) ?? ledgerEntry.booking?.refunds[0])
        : null;
    const firstPax = ledgerEntry.booking?.passengers[0];
    const customerName = firstPax
      ? `${firstPax.firstName} ${firstPax.lastName}`.trim()
      : partyActorId
        ? (resolved.actors.get(partyActorId) ?? "Partner / Agent")
        : "System";
    const packageName = ledgerEntry.booking?.trip.route
      ? ledgerEntry.booking.trip.route.name?.trim() ||
        `${ledgerEntry.booking.trip.route.source} → ${ledgerEntry.booking.trip.route.destination}`
      : ledgerEntry.description;

    const prefix =
      ledgerEntry.type === "PAYMENT"
        ? "RV"
        : ledgerEntry.type === "REFUND"
          ? "RF"
          : "SV";

    return {
      id: ledgerEntry.id,
      ledgerId: ledgerEntry.id,
      voucherCode: `${prefix}-${ledgerEntry.id.slice(-4).toUpperCase()}`,
      kind: ledgerEntry.type,
      bookingId: ledgerEntry.bookingId,
      pnr: ledgerEntry.booking?.pnr ?? null,
      customerName,
      customerPhone: firstPax?.phone ?? "",
      packageName,
      branchName:
        ledgerEntry.branch?.name ??
        (branchId ? resolved.branches.get(branchId) : null) ??
        "Main Agency",
      agency: agencySummary,
      date: ledgerEntry.createdAt.toISOString(),
      method:
        matchingPayment?.method ??
        matchingRefund?.method ??
        ledgerEntry.settlement?.method ??
        "—",
      reference:
        matchingPayment?.reference ??
        matchingRefund?.reference ??
        ledgerEntry.settlement?.reference ??
        ledgerEntry.booking?.pnr ??
        null,
      amount: amountAbs,
      description: ledgerEntry.description,
    };
  }

  const payment = await prisma.paymentRecord.findUnique({
    where: { id },
    include: {
      booking: {
        include: {
          passengers: {
            select: { firstName: true, lastName: true, phone: true },
            orderBy: { id: "asc" },
          },
          trip: {
            select: {
              tripCode: true,
              route: {
                select: { name: true, source: true, destination: true },
              },
            },
          },
          branch: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (payment) {
    assertAgency(context, undefined, payment.booking.branchId);
    const firstPax = payment.booking.passengers[0];
    return {
      id: payment.id,
      ledgerId: null,
      voucherCode: `RV-${payment.id.slice(-4).toUpperCase()}`,
      kind: "PAYMENT" as const,
      bookingId: payment.bookingId,
      pnr: payment.booking.pnr,
      customerName: firstPax
        ? `${firstPax.firstName} ${firstPax.lastName}`.trim()
        : payment.booking.pnr,
      customerPhone: firstPax?.phone ?? "",
      packageName:
        payment.booking.trip.route.name?.trim() ||
        `${payment.booking.trip.route.source} → ${payment.booking.trip.route.destination}`,
      branchName: payment.booking.branch.name,
      agency: agencySummary,
      date: payment.receivedAt.toISOString(),
      method: payment.method,
      reference: payment.reference ?? payment.booking.pnr,
      amount: Number(payment.amount),
      description: `Payment received for booking ${payment.booking.pnr}`,
    };
  }

  const refund = await prisma.refundRecord.findUnique({
    where: { id },
    include: {
      booking: {
        include: {
          passengers: {
            select: { firstName: true, lastName: true, phone: true },
            orderBy: { id: "asc" },
          },
          trip: {
            select: {
              tripCode: true,
              route: {
                select: { name: true, source: true, destination: true },
              },
            },
          },
          branch: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (refund) {
    assertAgency(context, undefined, refund.booking.branchId);
    const firstPax = refund.booking.passengers[0];
    return {
      id: refund.id,
      ledgerId: null,
      voucherCode: `RF-${refund.id.slice(-4).toUpperCase()}`,
      kind: "REFUND" as const,
      bookingId: refund.bookingId,
      pnr: refund.booking.pnr,
      customerName: firstPax
        ? `${firstPax.firstName} ${firstPax.lastName}`.trim()
        : refund.booking.pnr,
      customerPhone: firstPax?.phone ?? "",
      packageName:
        refund.booking.trip.route.name?.trim() ||
        `${refund.booking.trip.route.source} → ${refund.booking.trip.route.destination}`,
      branchName: refund.booking.branch.name,
      agency: agencySummary,
      date: refund.refundedAt.toISOString(),
      method: refund.method,
      reference: refund.reference ?? refund.booking.pnr,
      amount: Number(refund.amount),
      description: `Refund recorded for booking ${refund.booking.pnr}`,
    };
  }

  fail(404, "NOT_FOUND", "Voucher not found");
}
