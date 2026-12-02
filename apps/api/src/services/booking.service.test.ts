import { beforeEach, describe, expect, mock, test } from "bun:test";

const state: {
  seats: Array<Record<string, unknown>>;
  bookings: Array<Record<string, unknown>>;
  payments: Array<Record<string, unknown>>;
  ledger: Array<Record<string, unknown>>;
  serial: Promise<void>;
  gstRate: number;
} = {
  seats: [],
  bookings: [],
  payments: [],
  ledger: [],
  serial: Promise.resolve(),
  gstRate: 0,
};
const future = new Date("2099-06-01T12:00:00.000Z");
const stops = [
  {
    id: "stop-origin",
    name: "Origin",
    sequence: 1,
    status: "ACTIVE",
    points: [{ pointType: "BOARDING", status: "ACTIVE" }],
  },
  {
    id: "stop-destination",
    name: "Destination",
    sequence: 2,
    status: "ACTIVE",
    points: [{ pointType: "DROP_OFF", status: "ACTIVE" }],
  },
];
const trip = {
  id: "trip-1",
  agencyId: "agency-1",
  branchId: "branch-1",
  branchIds: ["branch-1", "branch-2"],
  status: "SCHEDULED",
  fare: 100,
  travelDate: new Date("2099-06-01T00:00:00.000Z"),
  departureTime: future,
  route: { id: "route-1", source: "Origin", destination: "Destination", stops },
  bus: {
    id: "bus-1",
    totalSeats: 2,
    status: "ACTIVE",
    seatLayout: { columns: 2, rows: 1, disabledSeats: [] as string[] },
  },
  branch: { id: "branch-1", status: "ACTIVE" },
  agency: {
    id: "agency-1",
    status: "ACTIVE",
    maxDiscountType: "PERCENTAGE",
    maxDiscountValue: 20,
  },
};
const matches = (
  row: Record<string, unknown>,
  where: Record<string, unknown>,
) =>
  Object.entries(where).every(([key, value]) => {
    if (typeof value === "object" && value !== null) {
      const filter = value as {
        in?: unknown[];
        lte?: Date;
        gt?: Date;
        gte?: Date;
        lt?: Date;
      };
      if (filter.gte && filter.lt)
        return (
          new Date(String(row[key])) >= filter.gte &&
          new Date(String(row[key])) < filter.lt
        );
      if (filter.in) return filter.in.includes(row[key]);
      if (filter.lte)
        return new Date(String(row[key])).getTime() <= filter.lte.getTime();
      if (filter.gt)
        return new Date(String(row[key])).getTime() > filter.gt.getTime();
    }
    return row[key] === value;
  });

const tx = {
  billingJob: { upsert: async (input: unknown) => input },
  $queryRaw: async () => [],
  agentCommission: { create: async () => ({}) },
  financeLedger: {
    create: async ({ data }: { data: Record<string, unknown> }) => {
      state.ledger.push(data);
      return data;
    },
  },
  paymentRecord: {
    create: async ({ data }: { data: Record<string, unknown> }) => {
      state.payments.push(data);
      return data;
    },
  },
  auditLog: { create: async () => ({}) },
  tripSeat: {
    createMany: async ({
      data,
    }: {
      data: Array<{ tripId: string; seatName: string }>;
    }) => {
      for (const item of data)
        if (
          !state.seats.some(
            (seat) =>
              seat.tripId === item.tripId && seat.seatName === item.seatName,
          )
        )
          state.seats.push({
            ...item,
            id: "seat-" + item.seatName,
            status: "AVAILABLE",
            holdToken: null,
            heldById: null,
            holdExpiresAt: null,
            bookingId: null,
          });
      return { count: data.length };
    },
    findMany: async ({ where }: { where: Record<string, unknown> }) =>
      state.seats.filter((seat) => matches(seat, where)),
    count: async ({ where }: { where: Record<string, unknown> }) =>
      state.seats.filter((seat) => matches(seat, where)).length,
    updateMany: async ({
      where,
      data,
    }: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => {
      const rows = state.seats.filter((seat) => matches(seat, where));
      rows.forEach((seat) => Object.assign(seat, data));
      return { count: rows.length };
    },
  },
  booking: {
    create: async ({ data }: { data: Record<string, unknown> }) => {
      const passengerData = data.passengers as { create: unknown[] };
      const record = {
        ...data,
        id: "booking-" + (state.bookings.length + 1),
        passengers: passengerData.create,
        trip: { ...trip, route: { ...trip.route, stops: undefined } },
        boardingStop: stops.find((stop) => stop.id === data.boardingStopId),
        dropOffStop: stops.find((stop) => stop.id === data.dropOffStopId),
      };
      state.bookings.push(record);
      return record;
    },
  },
};
const prisma = {
  tourHold: { findMany: async () => [] },
  financeSettings: {
    findUnique: async () => ({
      gstRate: state.gstRate,
      gstAfterDiscount: true,
    }),
  },
  trip: {
    findUnique: async () => trip,
    findMany: mock(async (query: unknown) => {
      void query;
      return [
        trip,
        { ...trip, id: "trip-2", bus: { ...trip.bus, totalSeats: 5 } },
      ];
    }),
    count: mock(async (query: unknown) => {
      void query;
      return 1;
    }),
  },
  bus: {
    count: mock(async (query: unknown) => {
      void query;
      return 2;
    }),
  },
  tripSeat: {
    groupBy: mock(async ({ where }: { where: Record<string, unknown> }) => {
      const counts = new Map<string, number>();
      for (const seat of state.seats.filter((row) => matches(row, where))) {
        const id = String(seat.tripId);
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      return [...counts].map(([tripId, count]) => ({
        tripId,
        _count: { _all: count },
      }));
    }),
    updateMany: tx.tripSeat.updateMany,
    findMany: async ({ where }: { where: Record<string, unknown> }) =>
      state.seats.filter((seat) => matches(seat, where)),
  },
  booking: {
    findUnique: async ({ where }: { where: Record<string, string> }) =>
      state.bookings.find(
        (booking) =>
          (where.idempotencyKey &&
            booking.idempotencyKey === where.idempotencyKey) ||
          (where.pnr && booking.pnr === where.pnr),
      ) ?? null,
    count: async ({ where }: { where?: Record<string, unknown> } = {}) =>
      where
        ? state.bookings.filter((row) => matches(row, where)).length
        : state.bookings.length,
    aggregate: async ({ where }: { where: Record<string, unknown> }) => ({
      _sum: {
        totalAmount: state.bookings
          .filter((row) => matches(row, where))
          .reduce((sum, row) => sum + Number(row.totalAmount), 0),
      },
    }),
    findMany: mock(async (query: unknown) => {
      void query;
      return state.bookings;
    }),
  },
  $transaction: async (work: (client: typeof tx) => Promise<unknown>) => {
    let unlock!: () => void;
    const gate = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    const previous = state.serial;
    state.serial = previous.then(() => gate);
    await previous;
    try {
      return await work(tx);
    } finally {
      unlock();
    }
  },
};
mock.module("../config/prisma.js", () => ({ prisma }));
const { getBookingDashboardSummary, listBookings, searchTrips } =
  await import("./booking.service.js");

const agent = {
  userId: "agent-1",
  email: "agent@example.com",
  firstName: "Agent",
  lastName: "One",
  role: "AGENT" as const,
  agencyId: "agency-1",
  branchId: "branch-1",
  permissions: ["booking:read", "booking:create"],
};

beforeEach(() => {
  state.seats = [];
  state.bookings = [];
  state.payments = [];
  state.ledger = [];
  state.serial = Promise.resolve();
  state.gstRate = 0;
});
describe("booking service", () => {
  test("whole tour browsing spans future dates and preserves branch scope", async () => {
    prisma.trip.findMany.mockClear();
    const tour = {
      ...trip,
      type: "TOUR",
      capacity: null,
      itinerary: [],
      bus: null,
    };
    prisma.trip.findMany.mockImplementationOnce(
      async () =>
        [
          tour,
          {
            ...tour,
            id: "tour-later",
            travelDate: new Date("2099-07-01T00:00:00Z"),
          },
        ] as unknown as (typeof trip)[],
    );
    const result = await searchTrips(agent, {});
    expect(result).toHaveLength(2);
    expect(result.every((row) => row.availableSeats == null)).toBe(true);
    const query = prisma.trip.findMany.mock.calls[0][0] as {
      where: Record<string, unknown>;
    };
    expect(query.where.AND).toEqual([
      {
        OR: [
          { branchId: agent.branchId },
          { branchIds: { has: agent.branchId } },
        ],
      },
    ]);
    expect(query.where.status).toBe("SCHEDULED");
  });
  test("booking search matches passenger names and normalized phone inside branch scope", async () => {
    await listBookings(agent, {
      page: 1,
      limit: 20,
      search: "+91 (98000) 02002",
    });
    const call = prisma.booking.findMany.mock.calls.at(-1)?.[0] as {
      where: Record<string, unknown>;
    };
    expect(call.where).toMatchObject({
      agencyId: "agency-1",
      branchId: "branch-1",
    });
    expect(call.where.OR).toEqual([
      { pnr: { contains: "+91 (98000) 02002", mode: "insensitive" } },
      {
        passengers: {
          some: {
            AND: [
              {
                OR: [
                  { firstName: { contains: "+91", mode: "insensitive" } },
                  { lastName: { contains: "+91", mode: "insensitive" } },
                ],
              },
              {
                OR: [
                  { firstName: { contains: "(98000)", mode: "insensitive" } },
                  { lastName: { contains: "(98000)", mode: "insensitive" } },
                ],
              },
              {
                OR: [
                  { firstName: { contains: "02002", mode: "insensitive" } },
                  { lastName: { contains: "02002", mode: "insensitive" } },
                ],
              },
            ],
          },
        },
      },
      {
        passengers: {
          some: {
            email: { contains: "+91 (98000) 02002", mode: "insensitive" },
          },
        },
      },
      {
        passengers: {
          some: { phone: { contains: "9800002002", mode: "insensitive" } },
        },
      },
    ]);
    await listBookings(agent, { page: 1, limit: 20, search: "Rahul Vohra" });
    const nameWhere = (
      prisma.booking.findMany.mock.calls.at(-1)?.[0] as {
        where: { OR: Array<{ passengers?: { some?: { AND?: unknown[] } } }> };
      }
    ).where;
    expect(nameWhere.OR[1]?.passengers?.some?.AND).toEqual([
      {
        OR: [
          { firstName: { contains: "Rahul", mode: "insensitive" } },
          { lastName: { contains: "Rahul", mode: "insensitive" } },
        ],
      },
      {
        OR: [
          { firstName: { contains: "Vohra", mode: "insensitive" } },
          { lastName: { contains: "Vohra", mode: "insensitive" } },
        ],
      },
    ]);
  });
  test("booking history is paginated", async () => {
    state.bookings = [
      {
        id: "booking-1",
        agencyId: agent.agencyId,
        branchId: agent.branchId,
        passengers: [],
      },
    ];
    const result = await listBookings(agent, { page: 1, limit: 10 });
    expect(result.meta).toMatchObject({
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });
  });
  test("ticket lookup applies status and travel-date sorting before pagination", async () => {
    prisma.booking.findMany.mockClear();
    await listBookings(agent, {
      page: 2,
      limit: 50,
      search: "rider@example.com",
      status: "CONFIRMED",
      sortBy: "travelDate",
      sortOrder: "asc",
    });
    const query = prisma.booking.findMany.mock.calls[0][0] as {
      where: { status: string };
      orderBy: unknown;
      skip: number;
      take: number;
    };
    expect(query.where.status).toBe("CONFIRMED");
    expect(query.orderBy).toEqual({ trip: { travelDate: "asc" } });
    expect(query.skip).toBe(50);
    expect(query.take).toBe(50);
  });
});

describe("dashboard totals", () => {
  test("exclude cancelled bookings and count colleagues only within the employee's branch", async () => {
    const common = {
      createdAt: new Date(),
      status: "CONFIRMED",
      agencyId: "agency-1",
      agentId: "colleague",
    };
    state.bookings = [
      { ...common, branchId: "branch-1", totalAmount: 200 },
      {
        ...common,
        branchId: "branch-1",
        status: "CANCELLED",
        totalAmount: 900,
      },
      { ...common, branchId: "branch-2", totalAmount: 300 },
      {
        ...common,
        agencyId: "agency-2",
        branchId: "branch-3",
        totalAmount: 500,
      },
    ];
    const employee = await getBookingDashboardSummary(agent as never);
    expect(employee.todayBookings).toBe(1);
    expect(employee.todaySales).toBe(200);
    expect(prisma.bus.count.mock.lastCall?.[0]).toMatchObject({
      where: { agencyId: "agency-1", branchId: "branch-1", status: "ACTIVE" },
    });
    expect(prisma.trip.count.mock.lastCall?.[0]).toMatchObject({
      where: {
        agencyId: "agency-1",
        branchId: "branch-1",
        status: "SCHEDULED",
      },
    });
    const owner = await getBookingDashboardSummary({
      ...agent,
      role: "AGENCY_ADMIN",
      roleScope: "AGENCY",
    } as never);
    expect(owner.todayBookings).toBe(2);
    expect(owner.todaySales).toBe(500);
    expect(prisma.bus.count.mock.lastCall?.[0]).toMatchObject({
      where: { agencyId: "agency-1", status: "ACTIVE" },
    });
    expect(
      (prisma.bus.count.mock.lastCall?.[0] as { where: { branchId?: string } })
        .where.branchId,
    ).toBeUndefined();
    state.bookings = [];
  });
});
