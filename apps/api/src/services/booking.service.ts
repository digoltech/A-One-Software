import { Prisma, type DiscountType } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { appCache } from "../utils/in-memory-cache.js";
import {
  actorAndBranchNames,
  recordAttribution,
} from "./record-attribution.service.js";
import type { AuthContext } from "../types/auth.js";
import {
  canAccessTenant,
  isBranchScoped,
} from "../middleware/tenant-policy.js";
import {
  deletionData,
  restoreData,
  visibilityWhere,
  type Visibility,
} from "./soft-delete.service.js";
import { City, State } from "country-state-city";

type Err = Error & { statusCode?: number; code?: string };
function fail(statusCode: number, code: string, message: string): never {
  const error = new Error(message) as Err;
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}
function assertAccess(
  context: AuthContext,
  _agencyId?: string,
  branchId?: string,
) {
  if (!canAccessTenant(context, _agencyId, branchId))
    fail(403, "FORBIDDEN", "You do not have access to this booking");
}

const normalizeLocation = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const stateIndex = new Map<string, string>();
const cityStateIndex = new Map<string, Set<string>>();
const stateAliases: Record<string, string[]> = {
  Odisha: ["Orissa"],
  Uttarakhand: ["Uttaranchal"],
  Puducherry: ["Pondicherry"],
  Delhi: ["NCT of Delhi", "National Capital Territory of Delhi"],
};
for (const state of State.getStatesOfCountry("IN")) {
  for (const term of [
    state.name,
    state.isoCode,
    ...(stateAliases[state.name] ?? []),
  ])
    stateIndex.set(normalizeLocation(term), state.name);
  for (const city of City.getCitiesOfState("IN", state.isoCode)) {
    const key = normalizeLocation(city.name);
    const states = cityStateIndex.get(key) ?? new Set<string>();
    states.add(state.name);
    cityStateIndex.set(key, states);
  }
}
function locationMatcher(value?: string) {
  const normalized = value ? normalizeLocation(value.trim()) : "";
  return { normalized, stateName: stateIndex.get(normalized) };
}

export async function searchTrips(
  context: AuthContext,
  query: {
    source?: string;
    destination?: string;
    date?: string;
  },
) {
  const date = query.date ? new Date(`${query.date}T00:00:00.000Z`) : null;
  if (date && !Number.isFinite(date.getTime()))
    fail(400, "INVALID_REQUEST", "Travel date is invalid");
  const nextDate = date ? new Date(date) : null;
  nextDate?.setUTCDate(nextDate.getUTCDate() + 1);
  const sourceMatcher = locationMatcher(query.source);
  const destinationMatcher = locationMatcher(query.destination);
  const where: Prisma.TripWhereInput = {
    status: "SCHEDULED",
    travelDate:
      date && nextDate
        ? { gte: date, lt: nextDate }
        : {
            gte: new Date(
              `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`,
            ),
          },
    deletedAt: null,
    branch: { status: "ACTIVE", deletedAt: null },
    ...(isBranchScoped(context)
      ? {
          AND: [
            {
              OR: context.branchIds?.length
                ? [
                    { branchId: { in: context.branchIds } },
                    { branchIds: { hasSome: context.branchIds } },
                  ]
                : [
                    { branchId: context.branchId ?? "__missing__" },
                    { branchIds: { has: context.branchId ?? "__missing__" } },
                  ],
            },
          ],
        }
      : {}),
    route: { status: "ACTIVE", deletedAt: null },
  };
  const include = {
    route: {
      include: {
        stops: {
          where: { status: "ACTIVE" },
          orderBy: { sequence: "asc" },
        },
      },
    },
    itinerary: { orderBy: { sequence: "asc" } },
    bus: true,
    prices: { orderBy: { sequence: "asc" } },
    branch: true,
  } satisfies Prisma.TripInclude;
  const orderBy = [
    { travelDate: "asc" as const },
    { departureTime: "asc" as const },
  ];
  const filterLocations = Boolean(
    sourceMatcher.normalized || destinationMatcher.normalized,
  );
  const candidates = filterLocations
    ? await prisma.trip.findMany({
        where,
        select: {
          id: true,
          route: {
            select: {
              source: true,
              destination: true,
            },
          },
          itinerary: { select: { place: true } },
        },
        orderBy,
      })
    : await prisma.trip.findMany({ where, include, orderBy });
  const matches = (
    value: string | null | undefined,
    needle: ReturnType<typeof locationMatcher>,
  ) => {
    if (!value || !needle.normalized) return false;
    const normalized = normalizeLocation(value.trim());
    if (needle.stateName)
      return cityStateIndex.get(normalized)?.has(needle.stateName) ?? false;
    return normalized.includes(needle.normalized);
  };
  const matchingCandidates = candidates.filter(
    (trip) =>
      (!sourceMatcher.normalized ||
        matches(trip.route.source, sourceMatcher)) &&
      (!destinationMatcher.normalized ||
        matches(trip.route.destination, destinationMatcher) ||
        trip.itinerary.some((stop) => matches(stop.place, destinationMatcher))),
  );
  if (!matchingCandidates.length) return [];
  const availableTrips = filterLocations
    ? await prisma.trip.findMany({
        where: {
          ...where,
          id: { in: matchingCandidates.map((trip) => trip.id) },
        },
        include,
        orderBy,
      })
    : (matchingCandidates as Awaited<
        ReturnType<
          typeof prisma.trip.findMany<{
            where: typeof where;
            include: typeof include;
            orderBy: typeof orderBy;
          }>
        >
      >);
  if (!availableTrips.length) return [];
  const tripIds = availableTrips.map((trip) => trip.id);
  const [tourBookings, tourHeld] = await Promise.all([
    prisma.booking.findMany({
      where: { tripId: { in: tripIds }, status: "CONFIRMED", deletedAt: null },
      select: { tripId: true, _count: { select: { passengers: true } } },
    }),
    prisma.tourHold.findMany({
      where: { tripId: { in: tripIds }, expiresAt: { gt: new Date() } },
      select: { tripId: true, quantity: true },
    }),
  ]);
  const tourCounts = new Map<string, number>();
  for (const booking of tourBookings)
    tourCounts.set(
      booking.tripId,
      (tourCounts.get(booking.tripId) ?? 0) + booking._count.passengers,
    );
  const tourHoldCounts = new Map<string, number>();
  for (const hold of tourHeld)
    tourHoldCounts.set(
      hold.tripId,
      (tourHoldCounts.get(hold.tripId) ?? 0) + hold.quantity,
    );
  const available = availableTrips.map((trip) => ({
    ...trip,
    availableSeats:
      trip.capacity == null
        ? null
        : Math.max(
            0,
            trip.capacity -
              (tourCounts.get(trip.id) ?? 0) -
              (tourHoldCounts.get(trip.id) ?? 0),
          ),
  }));
  return recordAttribution("Trip", available);
}

export async function getDiscountCap(_context: AuthContext) {
  void _context;
  const profile = await prisma.companyProfile.findUnique({
    where: { id: "default" },
    select: {
      maxDiscountType: true,
      maxDiscountValue: true,
      discountEnabled: true,
    },
  });
  return {
    type: profile?.maxDiscountType ?? "PERCENTAGE",
    value: Number(profile?.maxDiscountValue ?? 0),
    enabled: profile?.discountEnabled ?? false,
  };
}

export async function updateDiscountCap(
  context: AuthContext,
  input: { type: DiscountType; value: number; enabled: boolean },
) {
  if (!["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"].includes(context.role))
    fail(403, "FORBIDDEN", "Only administrators can change the discount cap");
  const profile = await prisma.companyProfile.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      maxDiscountType: input.type,
      maxDiscountValue: input.value,
      discountEnabled: input.enabled,
    },
    update: {
      maxDiscountType: input.type,
      maxDiscountValue: input.value,
      discountEnabled: input.enabled,
    },
    select: {
      maxDiscountType: true,
      maxDiscountValue: true,
      discountEnabled: true,
    },
  });
  return {
    type: profile.maxDiscountType,
    value: Number(profile.maxDiscountValue),
    enabled: profile.discountEnabled,
  };
}

export async function getBookingByPnr(context: AuthContext, pnr: string) {
  const [booking, companyProfile] = await Promise.all([
    prisma.booking.findFirst({
      where: { pnr: pnr.toUpperCase(), deletedAt: null },
      include: {
        payments: {
          select: {
            id: true,
            amount: true,
            method: true,
            reference: true,
            receivedAt: true,
            recordedById: true,
          },
          orderBy: { receivedAt: "asc" },
        },
        refunds: {
          select: {
            id: true,
            amount: true,
            method: true,
            reference: true,
            refundedAt: true,
            recordedById: true,
          },
          orderBy: { refundedAt: "asc" },
        },
        passengers: true,
        trip: {
          include: {
            route: true,
            prices: { orderBy: { sequence: "asc" } },
            bus: true,
            branch: true,
            itinerary: { orderBy: { sequence: "asc" } },
          },
        },
        cancellationRequest: true,
        cancellation: true,
      },
    }),
    prisma.companyProfile?.findUnique({
      where: { id: "default" },
      select: {
        name: true,
        email: true,
        phone: true,
        address: true,
        city: true,
        state: true,
        logoUrl: true,
        brandColor: true,
      },
    }) ?? Promise.resolve(null),
  ]);
  if (!booking) fail(404, "NOT_FOUND", "Booking not found");
  assertAccess(context, undefined, booking.branchId);
  const actorIds = [
    booking.bookedById,
    booking.cancellation?.cancelledById,
    booking.cancellationRequest?.requestedBy,
    booking.cancellationRequest?.reviewedBy,
    ...(booking.payments ?? []).map((payment) => payment.recordedById),
    ...(booking.refunds ?? []).map((refund) => refund.recordedById),
  ].filter((id): id is string => Boolean(id));
  const names = await actorAndBranchNames(actorIds, [booking.branchId]);
  return {
    ...booking,
    agency: companyProfile ?? undefined,
    branchName: names.branches.get(booking.branchId) ?? booking.branchId,
    bookedByName: names.actors.get(booking.bookedById) ?? null,
    cancelledByName: booking.cancellation
      ? (names.actors.get(booking.cancellation.cancelledById) ?? null)
      : null,
    requestedByName: booking.cancellationRequest
      ? (names.actors.get(booking.cancellationRequest.requestedBy) ?? null)
      : null,
    reviewedByName: booking.cancellationRequest?.reviewedBy
      ? (names.actors.get(booking.cancellationRequest.reviewedBy) ?? null)
      : null,
    payments: (booking.payments ?? []).map((payment) => ({
      ...payment,
      recordedByName: names.actors.get(payment.recordedById) ?? null,
    })),
    refunds: (booking.refunds ?? []).map((refund) => ({
      ...refund,
      recordedByName: names.actors.get(refund.recordedById) ?? null,
    })),
  };
}

export async function listBookingDrafts(context: AuthContext) {
  const scopeBranch = isBranchScoped(context)
    ? { branchId: context.branchId ?? "__missing__" }
    : {};
  const holds = prisma.tourHold?.findMany
    ? await prisma.tourHold.findMany({
        where: {
          expiresAt: { gt: new Date() },
          trip: { deletedAt: null, ...scopeBranch },
          ...(isBranchScoped(context) ? { heldById: context.userId } : {}),
        },
        include: {
          trip: {
            include: {
              route: {
                select: { name: true, source: true, destination: true },
              },
            },
          },
        },
        orderBy: [{ expiresAt: "desc" }],
        take: 25,
      })
    : [];

  return holds.map((hold) => {
    const routeName = hold.trip?.route?.name?.trim();
    const fallbackName =
      hold.trip?.route?.source && hold.trip?.route?.destination
        ? `${hold.trip.route.source} → ${hold.trip.route.destination}`
        : (hold.trip?.tripCode ?? "Tour package");
    return {
      id: hold.id,
      tripId: hold.tripId,
      token: hold.token,
      quantity: hold.quantity,
      expiresAt: new Date(hold.expiresAt).toISOString(),
      tripCode: hold.trip?.tripCode ?? "",
      packageName: routeName || fallbackName,
      travelDate: hold.trip?.travelDate
        ? new Date(hold.trip.travelDate).toISOString()
        : null,
    };
  });
}

function bookingPeriodRange(period: "today" | "yesterday" | "week" | "month"): {
  gte: Date;
  lt: Date;
} {
  const istOffsetMs = 330 * 60_000;
  const nowIst = new Date(Date.now() + istOffsetMs);
  const year = nowIst.getUTCFullYear();
  const month = nowIst.getUTCMonth();
  const day = nowIst.getUTCDate();
  const todayStart = new Date(Date.UTC(year, month, day) - istOffsetMs);
  const tomorrowStart = new Date(todayStart.getTime() + 86_400_000);

  if (period === "today") return { gte: todayStart, lt: tomorrowStart };
  if (period === "yesterday") {
    return {
      gte: new Date(todayStart.getTime() - 86_400_000),
      lt: todayStart,
    };
  }
  if (period === "week") {
    const weekday = nowIst.getUTCDay();
    const daysSinceMonday = (weekday + 6) % 7;
    return {
      gte: new Date(todayStart.getTime() - daysSinceMonday * 86_400_000),
      lt: tomorrowStart,
    };
  }
  const monthStart = new Date(Date.UTC(year, month, 1) - istOffsetMs);
  return { gte: monthStart, lt: tomorrowStart };
}

export async function listBookings(
  context: AuthContext,
  query: {
    page: number;
    limit: number;
    pnr?: string;
    search?: string;
    tripCode?: string;
    tripId?: string;
    date?: string;
    period?: "today" | "yesterday" | "week" | "month";
    status?:
      | "CONFIRMED"
      | "CANCELLED"
      | "PAST"
      | "DELAYED"
      | "PAYMENT_DUE"
      | "CANCELLATION_REQUEST";
    sortBy?: "createdAt" | "pnr" | "totalAmount" | "status" | "travelDate";
    sortOrder?: "asc" | "desc";
    branchId?: string;
    employee?: string;
    visibility?: Visibility;
  },
) {
  const page = Math.max(1, query.page);
  const limit = Math.min(100, Math.max(1, query.limit));
  let travelDate: { gte: Date; lt: Date } | { lt: Date } | undefined;
  if (query.date) {
    const start = new Date(`${query.date}T00:00:00.000Z`);
    if (!Number.isFinite(start.getTime()))
      fail(400, "INVALID_REQUEST", "Travel date is invalid");
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    travelDate = { gte: start, lt: end };
  } else if (query.status === "PAST") {
    travelDate = { lt: new Date() };
  }

  const tripWhere: Prisma.TripWhereInput = {
    ...(query.tripCode
      ? { tripCode: { contains: query.tripCode.trim(), mode: "insensitive" } }
      : {}),
    ...(travelDate ? { travelDate } : {}),
    ...(query.status === "DELAYED"
      ? {
          status: "SCHEDULED",
          OR: [
            { departureTime: { lt: new Date() } },
            { departureTime: null, travelDate: { lt: new Date() } },
          ],
        }
      : {}),
  };

  const baseScope: Prisma.BookingWhereInput = {
    ...visibilityWhere(query.visibility),
    ...(isBranchScoped(context)
      ? { branchId: context.branchId ?? "__missing__" }
      : {}),
  };
  const createdRange = query.period
    ? bookingPeriodRange(query.period)
    : undefined;
  const where: Prisma.BookingWhereInput = {
    ...baseScope,
    ...(query.tripId ? { tripId: query.tripId } : {}),
    ...(createdRange ? { createdAt: createdRange } : {}),
    ...(query.status === "CONFIRMED" ||
    query.status === "DELAYED" ||
    query.status === "PAYMENT_DUE"
      ? {
          status: "CONFIRMED",
          trip: { is: { status: { not: "CANCELLED" } } },
          NOT: { cancellationRequest: { is: { status: "PENDING" } } },
        }
      : query.status === "CANCELLATION_REQUEST"
        ? {
            status: "CONFIRMED",
            cancellationRequest: { is: { status: "PENDING" } },
          }
        : query.status === "CANCELLED"
          ? {
              OR: [
                { status: "CANCELLED" },
                { trip: { is: { status: "CANCELLED" } } },
              ],
            }
          : {}),
    ...(query.search
      ? {
          OR: [
            { pnr: { contains: query.search, mode: "insensitive" as const } },
            {
              passengers: {
                some: {
                  AND: query.search
                    .trim()
                    .split(/\s+/)
                    .map((part) => ({
                      OR: [
                        {
                          firstName: {
                            contains: part,
                            mode: "insensitive" as const,
                          },
                        },
                        {
                          lastName: {
                            contains: part,
                            mode: "insensitive" as const,
                          },
                        },
                      ],
                    })),
                },
              },
            },
            {
              passengers: {
                some: {
                  email: {
                    contains: query.search,
                    mode: "insensitive" as const,
                  },
                },
              },
            },
            {
              passengers: {
                some: {
                  phone: {
                    contains:
                      query.search.replace(/\D/g, "").slice(-10) ||
                      query.search,
                    mode: "insensitive" as const,
                  },
                },
              },
            },
          ],
        }
      : {}),
    ...(query.pnr
      ? { pnr: { contains: query.pnr.trim(), mode: "insensitive" } }
      : {}),
    ...(Object.keys(tripWhere).length > 0 ? { trip: tripWhere } : {}),
  };
  if (query.branchId?.trim() && !isBranchScoped(context)) {
    const bTerm = query.branchId.trim();
    const matchedBranches = await (prisma.branch?.findMany
      ? prisma.branch.findMany({
          where: {
            OR: [
              { id: bTerm },
              { name: { equals: bTerm, mode: "insensitive" } },
            ],
          },
          select: { id: true },
        })
      : []);
    const bIds = matchedBranches.map((b) => b.id);
    where.branchId = bIds.length ? { in: bIds } : bTerm;
  }
  if (query.employee?.trim()) {
    const empTerm = query.employee.trim();
    const matchedUsers = await (prisma.user?.findMany
      ? prisma.user.findMany({
          where: {
            OR: [
              { firstName: { contains: empTerm, mode: "insensitive" } },
              { lastName: { contains: empTerm, mode: "insensitive" } },
              { id: empTerm },
            ],
          },
          select: { id: true },
        })
      : []);
    where.bookedById = { in: matchedUsers.map((u) => u.id) };
  }
  const order = query.sortOrder ?? "desc";
  const orderBy: Prisma.BookingOrderByWithRelationInput =
    query.sortBy === "travelDate"
      ? { trip: { travelDate: order } }
      : { [query.sortBy ?? "createdAt"]: order };
  const includeConfig = {
    passengers: true,
    trip: {
      include: {
        route: true,
        bus: true,
        branch: true,
      },
    },
    cancellationRequest: true,
    payments: { select: { amount: true, method: true } },
  } satisfies Prisma.BookingInclude;

  const isDueFilter = query.status === "PAYMENT_DUE";
  const isConfirmedPaidFilter = query.status === "CONFIRMED";
  const needsInMemoryDueFilter = isDueFilter || isConfirmedPaidFilter;
  const todayRange = bookingPeriodRange("today");

  const [
    rawTotal,
    rawData,
    todayCount,
    totalAllCount,
    draftCount,
    packageTrips,
  ] = await Promise.all([
    needsInMemoryDueFilter
      ? Promise.resolve(0)
      : prisma.booking.count({ where }),
    prisma.booking.findMany({
      where,
      include: includeConfig,
      orderBy,
      ...(needsInMemoryDueFilter
        ? {}
        : { skip: (page - 1) * limit, take: limit }),
    }),
    prisma.booking.count({
      where: { ...baseScope, status: "CONFIRMED", createdAt: todayRange },
    }),
    prisma.booking.count({ where: baseScope }),
    prisma.tourHold?.count
      ? prisma.tourHold.count({
          where: {
            expiresAt: { gt: new Date() },
            trip: {
              deletedAt: null,
              ...(isBranchScoped(context)
                ? { branchId: context.branchId ?? "__missing__" }
                : {}),
            },
            ...(isBranchScoped(context) ? { heldById: context.userId } : {}),
          },
        })
      : Promise.resolve(0),
    prisma.trip?.findMany
      ? prisma.trip.findMany({
          where: {
            deletedAt: null,
            status: "SCHEDULED",
            ...(isBranchScoped(context)
              ? { branchId: context.branchId ?? "__missing__" }
              : {}),
            bookings: { some: baseScope },
          },
          orderBy: [{ travelDate: "asc" }],
          take: 6,
          select: {
            id: true,
            tripCode: true,
            route: { select: { name: true, source: true, destination: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const computeWithDue = (booking: (typeof rawData)[number]) => {
    const payments = (booking as { payments?: { amount: unknown }[] }).payments;
    const paidAmount = Array.isArray(payments)
      ? payments.reduce((sum, p) => sum + Number(p.amount ?? 0), 0)
      : Number(booking.totalAmount ?? 0);
    const dueAmount = Math.max(
      0,
      Math.round((Number(booking.totalAmount ?? 0) - paidAmount) * 100) / 100,
    );
    return { booking, paidAmount, dueAmount };
  };

  const mappedAll = rawData.map(computeWithDue);
  const filteredByDue = isDueFilter
    ? mappedAll.filter((entry) => entry.dueAmount > 0.01)
    : isConfirmedPaidFilter
      ? mappedAll.filter((entry) => entry.dueAmount <= 0.01)
      : mappedAll;
  const total = needsInMemoryDueFilter ? filteredByDue.length : rawTotal;
  const pagedEntries = needsInMemoryDueFilter
    ? filteredByDue.slice((page - 1) * limit, page * limit)
    : filteredByDue;
  const data = pagedEntries.map((entry) => entry.booking);
  const dueByBookingId = new Map(
    pagedEntries.map((entry) => [
      entry.booking.id,
      { paidAmount: entry.paidAmount, dueAmount: entry.dueAmount },
    ]),
  );
  const passengerPhones = [
    ...new Set(
      data.flatMap((booking) =>
        booking.passengers.map((passenger) => passenger.phone).filter(Boolean),
      ),
    ),
  ];
  const customerMatches = passengerPhones.length
    ? await prisma.customer.findMany({
        where: { phone: { in: passengerPhones } },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
        },
      })
    : [];
  const customerKey = (phone: string, firstName: string, lastName: string) =>
    JSON.stringify([
      phone.replace(/[ ()-]/g, ""),
      firstName.trim().toLocaleLowerCase(),
      lastName.trim().toLocaleLowerCase(),
    ]);
  const customersByIdentity = new Map(
    customerMatches.map((customer) => [
      customerKey(customer.phone, customer.firstName, customer.lastName),
      customer.id,
    ]),
  );
  const branchIds = [...new Set(data.map((booking) => booking.branchId))];
  const uncachedBranchIds = branchIds.filter(
    (id) => !appCache.get<string>(`branch:${id}`),
  );
  const [agents, freshBranches] = await Promise.all([
    data.length && prisma.user?.findMany
      ? prisma.user.findMany({
          where: {
            id: { in: [...new Set(data.map((booking) => booking.bookedById))] },
          },
          select: { id: true, firstName: true, lastName: true },
        })
      : [],
    uncachedBranchIds.length && prisma.branch?.findMany
      ? prisma.branch.findMany({
          where: { id: { in: uncachedBranchIds } },
          select: { id: true, name: true },
        })
      : [],
  ]);
  for (const b of freshBranches) {
    appCache.set(`branch:${b.id}`, b.name, 120);
  }
  const agentNames = new Map(
    agents.map((agent) => [
      agent.id,
      `${agent.firstName} ${agent.lastName}`.trim(),
    ]),
  );
  const bookingBranchNames = new Map(
    branchIds.map((id) => [id, appCache.get<string>(`branch:${id}`) ?? id]),
  );
  const dataWithCustomerIds = data.map((booking) => ({
    ...booking,
    paidAmount: dueByBookingId.get(booking.id)?.paidAmount ?? 0,
    dueAmount: dueByBookingId.get(booking.id)?.dueAmount ?? 0,
    addedBy: agentNames.get(booking.bookedById) ?? null,
    branchNames: [bookingBranchNames.get(booking.branchId) ?? booking.branchId],
    passengers: booking.passengers.map((passenger) => {
      return {
        ...passenger,
        customerId:
          customersByIdentity.get(
            customerKey(
              passenger.phone,
              passenger.firstName,
              passenger.lastName,
            ),
          ) ?? null,
      };
    }),
  }));
  const packageOptions = (Array.isArray(packageTrips) ? packageTrips : []).map(
    (trip) => ({
      id: trip.id,
      tripCode: trip.tripCode,
      name:
        trip.route?.name?.trim() ||
        (trip.route?.source && trip.route?.destination
          ? `${trip.route.source} → ${trip.route.destination}`
          : trip.tripCode),
    }),
  );

  return {
    data: dataWithCustomerIds,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      todayCount,
      totalAllCount,
      draftCount,
      packageOptions,
    },
  };
}

export async function getBookingDashboardSummary(context: AuthContext) {
  const now = new Date();
  const startOfDay = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const endOfDay = new Date(startOfDay);
  endOfDay.setUTCDate(endOfDay.getUTCDate() + 1);
  const scope: Prisma.BookingWhereInput = {
    deletedAt: null,
    ...(isBranchScoped(context)
      ? { branchId: context.branchId ?? "__missing__" }
      : {}),
  };
  const todayWhere: Prisma.BookingWhereInput = {
    ...scope,
    createdAt: { gte: startOfDay, lt: endOfDay },
    status: "CONFIRMED",
  };
  const tripScope: Prisma.TripWhereInput = isBranchScoped(context)
    ? { branchId: context.branchId ?? "__missing__" }
    : {};
  const upcomingTripWhere: Prisma.TripWhereInput = {
    ...tripScope,
    status: "SCHEDULED",
    OR: [
      { departureTime: { gt: now } },
      {
        departureTime: null,
        travelDate: {
          gte: new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`),
        },
      },
    ],
    branch: { status: "ACTIVE" },
    bus: { status: "ACTIVE" },
  };

  const [
    todayBookings,
    sales,
    upcomingTrips,
    activeBuses,
    pendingCancellations,
    confirmedBookings,
    upcomingTripRows,
    activeBranch,
  ] = await Promise.all([
    prisma.booking.count({ where: todayWhere }),
    prisma.booking.aggregate({
      where: todayWhere,
      _sum: { totalAmount: true },
    }),
    prisma.trip.count({ where: upcomingTripWhere }),
    prisma.bus.count({
      where: {
        ...(isBranchScoped(context)
          ? { branchId: context.branchId ?? "__missing__" }
          : {}),
        status: "ACTIVE",
        branch: { status: "ACTIVE" },
      },
    }),
    prisma.cancellationRequest?.count
      ? prisma.cancellationRequest.count({
          where: { status: "PENDING", booking: scope },
        })
      : Promise.resolve(0),
    prisma.booking.findMany({
      where: { ...scope, status: "CONFIRMED" },
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        pnr: true,
        tripId: true,
        totalAmount: true,
        currency: true,
        createdAt: true,
        payments: { select: { amount: true } },
        passengers: {
          orderBy: { id: "asc" },
          select: { firstName: true, lastName: true, phone: true },
        },
      },
    }),
    prisma.trip.findMany({
      where: { ...upcomingTripWhere, deletedAt: null },
      orderBy: [{ travelDate: "asc" }, { departureTime: "asc" }],
      take: 5,
      select: {
        id: true,
        tripCode: true,
        capacity: true,
        travelDate: true,
        route: { select: { name: true, source: true, destination: true } },
        bus: { select: { totalSeats: true } },
      },
    }),
    context.branchId && prisma.branch?.findFirst
      ? prisma.branch.findFirst({
          where: { id: context.branchId, deletedAt: null },
          select: { name: true },
        })
      : Promise.resolve(null),
  ]);

  let pendingCollection = 0;
  let oldestPendingAt: number | null = null;
  const pendingCustomers = new Set<string>();
  const bookedByTrip = new Map<string, number>();
  const recentTodayBookings: {
    id: string;
    pnr: string;
    customerName: string;
    totalAmount: number;
    currency: string;
    createdAt: string;
  }[] = [];

  for (const row of confirmedBookings) {
    const passengerCount = Array.isArray(row.passengers)
      ? row.passengers.length
      : 0;
    if (row.tripId) {
      bookedByTrip.set(
        row.tripId,
        (bookedByTrip.get(row.tripId) ?? 0) + Math.max(passengerCount, 1),
      );
    }

    if (Array.isArray(row.payments)) {
      const paid = row.payments.reduce(
        (sum, payment) => sum + Number(payment.amount ?? 0),
        0,
      );
      const due = Math.max(0, Number(row.totalAmount ?? 0) - paid);
      if (due > 0.01) {
        pendingCollection += due;
        const phone = row.passengers?.[0]?.phone?.trim();
        pendingCustomers.add(phone || row.id);
        if (row.createdAt) {
          const createdMs = new Date(row.createdAt).getTime();
          if (
            !Number.isNaN(createdMs) &&
            (oldestPendingAt === null || createdMs < oldestPendingAt)
          ) {
            oldestPendingAt = createdMs;
          }
        }
      }
    }

    if (row.createdAt) {
      const createdTime = new Date(row.createdAt).getTime();
      if (
        createdTime >= startOfDay.getTime() &&
        createdTime < endOfDay.getTime() &&
        recentTodayBookings.length < 5
      ) {
        const firstPassenger = row.passengers?.[0];
        const customerName = firstPassenger
          ? `${firstPassenger.firstName ?? ""} ${firstPassenger.lastName ?? ""}`.trim()
          : "";
        recentTodayBookings.push({
          id: row.id,
          pnr: row.pnr,
          customerName: customerName || "Customer",
          totalAmount: Number(row.totalAmount ?? 0),
          currency: row.currency ?? "INR",
          createdAt: new Date(row.createdAt).toISOString(),
        });
      }
    }
  }

  const upcomingPackages = upcomingTripRows.map((trip) => {
    const totalSeats = trip.capacity ?? trip.bus?.totalSeats ?? null;
    const usedSeats = bookedByTrip.get(trip.id) ?? 0;
    const availableSeats =
      totalSeats != null ? Math.max(0, totalSeats - usedSeats) : null;
    const routeName = trip.route?.name?.trim();
    const fallbackName =
      trip.route?.source && trip.route?.destination
        ? `${trip.route.source} → ${trip.route.destination}`
        : trip.tripCode;
    return {
      id: trip.id,
      tripCode: trip.tripCode,
      name: routeName || fallbackName,
      source: trip.route?.source ?? "",
      destination: trip.route?.destination ?? "",
      travelDate: new Date(trip.travelDate).toISOString(),
      totalSeats,
      availableSeats,
    };
  });

  return {
    activeBuses,
    todayBookings,
    todaySales: Number(sales._sum.totalAmount ?? 0),
    upcomingTrips,
    activeBranchName: activeBranch?.name ?? null,
    pendingCollection: Math.round(pendingCollection),
    pendingCollectionCustomers: pendingCustomers.size,
    pendingCollectionSince:
      oldestPendingAt !== null ? new Date(oldestPendingAt).toISOString() : null,
    pendingCancellations,
    recentTodayBookings,
    upcomingPackages,
  };
}

export async function deleteBooking(context: AuthContext, bookingId: string) {
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, deletedAt: null },
    select: {
      id: true,
      pnr: true,
      status: true,
      branchId: true,
    },
  });
  if (!booking) fail(404, "NOT_FOUND", "Booking not found");
  assertAccess(context, undefined, booking.branchId);

  await prisma.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: bookingId },
      data: deletionData(),
    });
    await tx.auditLog.create({
      data: {
        branchId: booking.branchId,
        actorId: context.userId,
        action: "BOOKING_DELETED",
        entityType: "Booking",
        entityId: bookingId,
        details: { pnr: booking.pnr, previousStatus: booking.status },
      },
    });
  });

  return { id: booking.id, pnr: booking.pnr, deleted: true };
}

export async function restoreBooking(context: AuthContext, bookingId: string) {
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, deletedAt: { not: null } },
    select: {
      id: true,
      pnr: true,
      status: true,
      branchId: true,
    },
  });
  if (!booking) fail(404, "NOT_FOUND", "Deleted booking not found");
  assertAccess(context, undefined, booking.branchId);

  await prisma.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: bookingId },
      data: restoreData(),
    });
    await tx.auditLog.create({
      data: {
        branchId: booking.branchId,
        actorId: context.userId,
        action: "BOOKING_RESTORED",
        entityType: "Booking",
        entityId: bookingId,
        details: { pnr: booking.pnr, status: booking.status },
      },
    });
  });

  return { restored: true, id: bookingId };
}
