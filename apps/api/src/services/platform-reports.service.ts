import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";

export const reportSections = [
  "bookings",
  "revenue",
  "occupancy",
  "buses",
  "routes",
  "branches",
  "agents",
] as const;

export type ReportSection = (typeof reportSections)[number];

export function csvCell(value: unknown): string {
  if (value == null) return '""';
  const text = String(value);
  const sanitized = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${sanitized.replace(/"/g, '""')}"`;
}

export type ReportFilters = {
  section: ReportSection;
  from: string;
  to: string;
  timezone: string;
  agencyId?: string;
  branchId?: string;
  tripType?: "TRANSPORT" | "TOUR";
  page: number;
  limit: number;
  sort?: string;
  direction?: "asc" | "desc";
};

type CurrencyTotal = {
  currency: string;
  grossBooked: number;
  payments: number;
  refunds: number;
  netCollections: number;
};
type RawCurrency = {
  currency: string;
  grossBooked: string | number;
  payments: string | number;
  refunds: string | number;
};
type RawRow = {
  id: string;
  name: string;
  agencyName: string | null;
  branchName: string | null;
  status: string;
  bookings: number;
  confirmed: number;
  cancellations: number;
  trips: number;
  sold: number;
  capacity: number;
  currencies: RawCurrency[];
  total: bigint;
};
type RawSummary = {
  bookings: number;
  confirmed: number;
  cancellations: number;
  trips: number;
  sold: number;
  capacity: number;
  active: number;
  inactive: number;
  currencies: RawCurrency[];
};
type RawTrend = {
  day: string;
  currency: string;
  bookings: number;
  payments: string | number;
  refunds: string | number;
  sold: number;
  capacity: number;
};

const entitySql: Record<ReportSection, Prisma.Sql> = {
  bookings: Prisma.sql`SELECT c.id, c.name, 'ACTIVE'::text AS status, c.id AS "agencyId", NULL::text AS "branchId", c.name AS "agencyName", NULL::text AS "branchName" FROM "CompanyProfile" c`,
  revenue: Prisma.sql`SELECT c.id, c.name, 'ACTIVE'::text AS status, c.id AS "agencyId", NULL::text AS "branchId", c.name AS "agencyName", NULL::text AS "branchName" FROM "CompanyProfile" c`,
  occupancy: Prisma.sql`SELECT c.id, c.name, 'ACTIVE'::text AS status, c.id AS "agencyId", NULL::text AS "branchId", c.name AS "agencyName", NULL::text AS "branchName" FROM "CompanyProfile" c`,
  buses: Prisma.sql`SELECT b.id, b."busNumber" || ' · ' || COALESCE(b."registrationNumber", '') AS name, b.status::text AS status, 'default' AS "agencyId", b."branchId", 'A-One' AS "agencyName", br.name AS "branchName" FROM "Bus" b JOIN "Branch" br ON br.id = b."branchId"`,
  routes: Prisma.sql`SELECT r.id, r.name || ' · ' || r.source || ' → ' || r.destination AS name, r.status::text AS status, 'default' AS "agencyId", NULL::text AS "branchId", 'A-One' AS "agencyName", NULL::text AS "branchName" FROM "Route" r`,
  branches: Prisma.sql`SELECT br.id, br.name, br.status::text AS status, 'default' AS "agencyId", br.id AS "branchId", 'A-One' AS "agencyName", NULL::text AS "branchName" FROM "Branch" br`,
  agents: Prisma.sql`SELECT u.id, u."firstName" || ' ' || u."lastName" AS name, u.status::text AS status, 'default' AS "agencyId", u."branchId", 'A-One' AS "agencyName", br.name AS "branchName" FROM "User" u LEFT JOIN "Branch" br ON br.id = u."branchId" JOIN "Role" role ON role.id = u."roleId" WHERE role.code = 'AGENT'`,
};

const bookingKey: Record<ReportSection, Prisma.Sql> = {
  bookings: Prisma.sql`'default'`,
  revenue: Prisma.sql`'default'`,
  occupancy: Prisma.sql`'default'`,
  buses: Prisma.sql`t."busId"`,
  routes: Prisma.sql`t."routeId"`,
  branches: Prisma.sql`b."branchId"`,
  agents: Prisma.sql`b."bookedById"`,
};
const tripKey: Record<ReportSection, Prisma.Sql> = {
  bookings: Prisma.sql`'default'`,
  revenue: Prisma.sql`'default'`,
  occupancy: Prisma.sql`'default'`,
  buses: Prisma.sql`t."busId"`,
  routes: Prisma.sql`t."routeId"`,
  branches: Prisma.sql`t."branchId"`,
  agents: Prisma.sql`NULL::text`,
};

export function occupancyPercent(sold: number, capacity: number) {
  return capacity > 0 ? Math.round((sold / capacity) * 10000) / 100 : null;
}

function normalizedCurrencies(input: RawCurrency[] | null): CurrencyTotal[] {
  return (input ?? [])
    .map((item) => {
      const payments = Number(item.payments);
      const refunds = Number(item.refunds);
      return {
        currency: item.currency,
        grossBooked: Number(item.grossBooked),
        payments,
        refunds,
        netCollections: payments - refunds,
      };
    })
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

function bounds(filters: ReportFilters) {
  return {
    start: Prisma.sql`((${filters.from}::date::timestamp AT TIME ZONE ${filters.timezone}) AT TIME ZONE 'UTC')`,
    end: Prisma.sql`(((${filters.to}::date + INTERVAL '1 day') AT TIME ZONE ${filters.timezone}) AT TIME ZONE 'UTC')`,
  };
}

function entityScope(filters: ReportFilters) {
  const conditions = [Prisma.sql`TRUE`];
  if (filters.branchId) {
    if (["bookings", "revenue", "occupancy"].includes(filters.section))
      conditions.push(
        Prisma.sql`EXISTS (SELECT 1 FROM "Branch" scoped WHERE scoped.id = ${filters.branchId})`,
      );
    else if (filters.section === "routes")
      conditions.push(
        Prisma.sql`EXISTS (SELECT 1 FROM "Trip" scoped WHERE scoped."routeId" = e.id AND scoped."branchId" = ${filters.branchId})`,
      );
    else conditions.push(Prisma.sql`e."branchId" = ${filters.branchId}`);
  }
  return Prisma.join(conditions, " AND ");
}

function factScope(filters: ReportFilters, alias: "b" | "t") {
  const conditions = [Prisma.sql`TRUE`];
  if (filters.branchId)
    conditions.push(
      alias === "b"
        ? Prisma.sql`b."branchId" = ${filters.branchId}`
        : Prisma.sql`t."branchId" = ${filters.branchId}`,
    );
  if (filters.tripType)
    conditions.push(Prisma.sql`t.type = ${filters.tripType}::"TripType"`);
  return Prisma.join(conditions, " AND ");
}

function facts(filters: ReportFilters) {
  const { start, end } = bounds(filters);
  const key = bookingKey[filters.section];
  const scope = factScope(filters, "b");
  return Prisma.sql`
    SELECT ${key} AS "entityId", b.currency, b."createdAt" AS "eventAt", 1::int AS bookings,
      (CASE WHEN b.status = 'CONFIRMED' THEN 1 ELSE 0 END)::int AS confirmed,
      (CASE WHEN b.status = 'CANCELLED' THEN 1 ELSE 0 END)::int AS cancellations,
      (CASE WHEN b.status = 'CONFIRMED' THEN b."totalAmount" ELSE 0 END)::numeric AS "grossBooked",
      0::numeric AS payments, 0::numeric AS refunds
    FROM "Booking" b JOIN "Trip" t ON t.id = b."tripId"
    WHERE ${scope} AND b."createdAt" >= ${start} AND b."createdAt" < ${end}
    UNION ALL
    SELECT ${key}, b.currency, p."receivedAt", 0, 0, 0, 0, p.amount, 0
    FROM "PaymentRecord" p JOIN "Booking" b ON b.id = p."bookingId" JOIN "Trip" t ON t.id = b."tripId"
    WHERE ${scope} AND p."receivedAt" >= ${start} AND p."receivedAt" < ${end}
    UNION ALL
    SELECT ${key}, b.currency, r."refundedAt", 0, 0, 0, 0, 0, r.amount
    FROM "RefundRecord" r JOIN "Booking" b ON b.id = r."bookingId" JOIN "Trip" t ON t.id = b."tripId"
    WHERE ${scope} AND r."refundedAt" >= ${start} AND r."refundedAt" < ${end}`;
}

function tripFacts(filters: ReportFilters) {
  return Prisma.sql`
    WITH filtered_trips AS (
      SELECT t.*, bus."totalSeats" AS "busTotalSeats", layout."disabledSeats"
      FROM "Trip" t LEFT JOIN "Bus" bus ON bus.id = t."busId"
        LEFT JOIN "BusSeatLayout" layout ON layout."busId" = bus.id
      WHERE ${factScope(filters, "t")} AND t.status <> 'CANCELLED'
        AND t."travelDate" >= (${filters.from}::date) AND t."travelDate" <= (${filters.to}::date)
    ), transport_sold AS (
      SELECT s."tripId", COUNT(*)::int AS sold
      FROM "TripSeat" s JOIN "Booking" b ON b.id = s."bookingId"
        JOIN filtered_trips t ON t.id = s."tripId" AND t.type <> 'TOUR'
      WHERE s.status = 'BOOKED' AND b.status = 'CONFIRMED'
      GROUP BY s."tripId"
    ), tour_sold AS (
      SELECT b."tripId", COUNT(*)::int AS sold
      FROM "BookingPassenger" bp JOIN "Booking" b ON b.id = bp."bookingId"
        JOIN filtered_trips t ON t.id = b."tripId" AND t.type = 'TOUR'
      WHERE b.status = 'CONFIRMED'
      GROUP BY b."tripId"
    )
    SELECT ${tripKey[filters.section]} AS "entityId", t."travelDate" AS "eventAt", 1::int AS trips,
      (CASE WHEN t.type = 'TOUR' THEN COALESCE(tour_sold.sold, 0)
        ELSE COALESCE(transport_sold.sold, 0) END)::int AS sold,
      (CASE WHEN t.type = 'TOUR' THEN COALESCE(t.capacity, 0)
        ELSE GREATEST(0, COALESCE(t."busTotalSeats", 0) - COALESCE(cardinality(t."disabledSeats"), 0)) END)::int AS capacity
    FROM filtered_trips t
      LEFT JOIN transport_sold ON transport_sold."tripId" = t.id
      LEFT JOIN tour_sold ON tour_sold."tripId" = t.id`;
}

export async function validateReportScope(filters: ReportFilters) {
  if (filters.branchId) {
    const branch = await prisma.branch.findUnique({
      where: { id: filters.branchId },
      select: { id: true },
    });
    if (!branch)
      throw Object.assign(
        new Error("Branch not found"),
        { statusCode: 404, code: "NOT_FOUND" },
      );
  }
}

function entityRows(rows: RawRow[]) {
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    agencyName: row.agencyName,
    branchName: row.branchName,
    status: row.status,
    bookings: Number(row.bookings),
    confirmed: Number(row.confirmed),
    cancellations: Number(row.cancellations),
    trips: Number(row.trips),
    sold: Number(row.sold),
    capacity: Number(row.capacity),
    occupancyPercent: occupancyPercent(Number(row.sold), Number(row.capacity)),
    currencies: normalizedCurrencies(row.currencies),
  }));
}

export async function getReportRows(filters: ReportFilters) {
  const direction = filters.direction === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  const sortMap: Record<string, Prisma.Sql> = {
    name: Prisma.sql`e.name`,
    agencyName: Prisma.sql`e."agencyName"`,
    branchName: Prisma.sql`e."branchName"`,
    status: Prisma.sql`e.status`,
    bookings: Prisma.sql`COALESCE(b.bookings, 0)`,
    confirmed: Prisma.sql`COALESCE(b.confirmed, 0)`,
    cancellations: Prisma.sql`COALESCE(b.cancellations, 0)`,
    trips: Prisma.sql`COALESCE(t.trips, 0)`,
    sold: Prisma.sql`COALESCE(t.sold, 0)`,
    capacity: Prisma.sql`COALESCE(t.capacity, 0)`,
    occupancyPercent: Prisma.sql`CASE WHEN COALESCE(t.capacity, 0) > 0 THEN (COALESCE(t.sold, 0)::numeric / t.capacity::numeric) ELSE 0 END`,
  };
  const order = (filters.sort && sortMap[filters.sort]) ?? sortMap.bookings;
  const offset = (filters.page - 1) * filters.limit;

  const rows = await prisma.$queryRaw<RawRow[]>(Prisma.sql`
    WITH entities AS (
      SELECT * FROM (${entitySql[filters.section]}) base WHERE ${entityScope(filters)}
    ), fact_stream AS (${facts(filters)}),
    booking_currencies AS (
      SELECT "entityId", currency, SUM("grossBooked") AS "grossBooked",
        SUM(payments) AS payments, SUM(refunds) AS refunds
      FROM fact_stream GROUP BY "entityId", currency
    ), booking_totals AS (
      SELECT "entityId", SUM(bookings)::int AS bookings,
        SUM(confirmed)::int AS confirmed, SUM(cancellations)::int AS cancellations,
        jsonb_agg(jsonb_build_object(
          'currency', currency,
          'grossBooked', "grossBooked",
          'payments', payments,
          'refunds', refunds
        )) AS currencies
      FROM booking_currencies GROUP BY "entityId"
    ), trip_totals AS (
      SELECT "entityId", SUM(trips)::int AS trips, SUM(sold)::int AS sold, SUM(capacity)::int AS capacity
      FROM (${tripFacts(filters)}) tf GROUP BY "entityId"
    )
    SELECT e.id, e.name, e."agencyName", e."branchName", e.status,
      COALESCE(b.bookings, 0)::int AS bookings,
      COALESCE(b.confirmed, 0)::int AS confirmed,
      COALESCE(b.cancellations, 0)::int AS cancellations,
      COALESCE(t.trips, 0)::int AS trips,
      COALESCE(t.sold, 0)::int AS sold,
      COALESCE(t.capacity, 0)::int AS capacity,
      b.currencies, COUNT(*) OVER() AS total
    FROM entities e
      LEFT JOIN booking_totals b ON b."entityId" = e.id
      LEFT JOIN trip_totals t ON t."entityId" = e.id
    ORDER BY ${order} ${direction}, e.id ASC
    LIMIT ${filters.limit} OFFSET ${offset}`);

  return {
    rows: entityRows(rows),
    total: Number(rows[0]?.total ?? 0),
  };
}

export async function getPlatformReportRows(
  filters: ReportFilters,
  options?: { validatedScope?: boolean; knownTotal?: number },
) {
  if (!options?.validatedScope) {
    await validateReportScope(filters);
  }
  const { rows, total } = await getReportRows(filters);
  return {
    rows,
    meta: {
      total: options?.knownTotal ?? total,
      page: filters.page,
      limit: filters.limit,
    },
  };
}

export async function getPlatformReport(filters: ReportFilters) {
  await validateReportScope(filters);
  const [summary, trends, { rows, total }] = await Promise.all([
    getReportSummary(filters),
    getReportTrends(filters),
    getReportRows(filters),
  ]);
  return {
    summary,
    trends,
    rows,
    meta: {
      total,
      page: filters.page,
      limit: filters.limit,
    },
  };
}

export async function getReportSummary(filters: ReportFilters) {
  const rows = await prisma.$queryRaw<RawSummary[]>(Prisma.sql`
    WITH entities AS (
      SELECT * FROM (${entitySql[filters.section]}) base WHERE ${entityScope(filters)}
    ), fact_stream AS (${facts(filters)}),
    filtered_facts AS (
      SELECT f.* FROM fact_stream f JOIN entities e ON e.id = f."entityId"
    ), currencies AS (
      SELECT currency, SUM("grossBooked") AS "grossBooked",
        SUM(payments) AS payments, SUM(refunds) AS refunds
      FROM filtered_facts GROUP BY currency
    ), booking_totals AS (
      SELECT SUM(bookings)::int AS bookings,
        SUM(confirmed)::int AS confirmed,
        SUM(cancellations)::int AS cancellations
      FROM filtered_facts
    ), trip_totals AS (
      SELECT SUM(tf.trips)::int AS trips, SUM(tf.sold)::int AS sold, SUM(tf.capacity)::int AS capacity
      FROM (${tripFacts(filters)}) tf JOIN entities e ON e.id = tf."entityId"
    ), status_totals AS (
      SELECT COUNT(*) FILTER (WHERE status = 'ACTIVE')::int AS active,
        COUNT(*) FILTER (WHERE status <> 'ACTIVE')::int AS inactive
      FROM entities
    )
    SELECT COALESCE(b.bookings, 0)::int AS bookings,
      COALESCE(b.confirmed, 0)::int AS confirmed,
      COALESCE(b.cancellations, 0)::int AS cancellations,
      COALESCE(t.trips, 0)::int AS trips,
      COALESCE(t.sold, 0)::int AS sold,
      COALESCE(t.capacity, 0)::int AS capacity,
      COALESCE(s.active, 0)::int AS active,
      COALESCE(s.inactive, 0)::int AS inactive,
      COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'currency', currency,
        'grossBooked', "grossBooked",
        'payments', payments,
        'refunds', refunds
      )) FROM currencies), '[]'::jsonb) AS currencies
    FROM status_totals s
      LEFT JOIN booking_totals b ON TRUE
      LEFT JOIN trip_totals t ON TRUE`);

  const summary = rows[0] ?? {
    bookings: 0,
    confirmed: 0,
    cancellations: 0,
    trips: 0,
    sold: 0,
    capacity: 0,
    active: 0,
    inactive: 0,
    currencies: [],
  };

  return {
    bookings: Number(summary.bookings),
    confirmed: Number(summary.confirmed),
    cancellations: Number(summary.cancellations),
    trips: Number(summary.trips),
    sold: Number(summary.sold),
    capacity: Number(summary.capacity),
    active: Number(summary.active),
    inactive: Number(summary.inactive),
    occupancyPercent: occupancyPercent(
      Number(summary.sold),
      Number(summary.capacity),
    ),
    currencies: normalizedCurrencies(summary.currencies),
  };
}

export async function getReportTrends(filters: ReportFilters) {
  const rows = await prisma.$queryRaw<RawTrend[]>(Prisma.sql`
    WITH entities AS (
      SELECT * FROM (${entitySql[filters.section]}) base WHERE ${entityScope(filters)}
    ), fact_stream AS (${facts(filters)}),
    filtered_facts AS (
      SELECT f.* FROM fact_stream f JOIN entities e ON e.id = f."entityId"
    ), days AS (
      SELECT to_char(f."eventAt" AT TIME ZONE ${filters.timezone}, 'YYYY-MM-DD') AS day,
        f.currency, SUM(f.bookings)::int AS bookings,
        SUM(f.payments) AS payments, SUM(f.refunds) AS refunds
      FROM filtered_facts f
      GROUP BY day, f.currency
    ), trips AS (
      SELECT to_char(tf."eventAt" AT TIME ZONE ${filters.timezone}, 'YYYY-MM-DD') AS day,
        SUM(tf.sold)::int AS sold, SUM(tf.capacity)::int AS capacity
      FROM (${tripFacts(filters)}) tf JOIN entities e ON e.id = tf."entityId"
      GROUP BY day
    )
    SELECT d.day, d.currency, d.bookings, d.payments, d.refunds,
      COALESCE(t.sold, 0)::int AS sold, COALESCE(t.capacity, 0)::int AS capacity
    FROM days d LEFT JOIN trips t ON t.day = d.day
    ORDER BY d.day ASC, d.currency ASC`);

  return rows.map((row) => ({
    day: row.day,
    currency: row.currency,
    bookings: Number(row.bookings),
    payments: Number(row.payments),
    refunds: Number(row.refunds),
    netCollections: Number(row.payments) - Number(row.refunds),
    sold: Number(row.sold),
    capacity: Number(row.capacity),
    occupancyPercent: occupancyPercent(Number(row.sold), Number(row.capacity)),
  }));
}

export async function getReportEntityCount(filters: ReportFilters) {
  const rows = await prisma.$queryRaw<{ total: bigint }[]>(
    Prisma.sql`SELECT COUNT(*)::bigint AS total FROM (${entitySql[filters.section]}) e WHERE ${entityScope(filters)}`,
  );
  return Number(rows[0]?.total ?? 0);
}

export async function getReportOptions(_agencyId?: string) {
  const [profile, branches] = await Promise.all([
    prisma.companyProfile.findUnique({
      where: { id: "default" },
      select: { id: true, name: true },
    }),
    prisma.branch.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  return { agencies: profile ? [profile] : [], branches };
}
