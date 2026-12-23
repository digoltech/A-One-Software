import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import type { AuthContext } from "../types/auth.js";
import {
  activeBranchScope,
  isBranchScoped,
} from "../middleware/tenant-policy.js";
import { notifyAgencyActivity } from "./activity-notifications.service.js";
import { actorAndBranchNames } from "./record-attribution.service.js";
import { type Visibility } from "./soft-delete.service.js";

export const customerInput = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().max(80).default(""),
  phone: z
    .string()
    .trim()
    .regex(/^[+0-9() .-]{7,25}$/)
    .refine((value) => value.replace(/\D/g, "").length >= 7),
  email: z.union([z.email(), z.literal("")]).optional(),
  leadSource: z.enum([
    "WEBSITE",
    "REFERRAL",
    "WALK_IN",
    "PHONE",
    "SOCIAL_MEDIA",
    "OTHER",
  ]),
  customerType: z.enum(["INDIVIDUAL", "COMPANY"]).optional(),
  gstNumber: z.string().trim().max(30).optional(),
  leadDetails: z.string().trim().max(250).optional(),
  address: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(2000).optional(),
  tripId: z.string().trim().min(1).optional(),
});

function extractCustomerMeta(leadDetails?: string | null) {
  const raw = leadDetails ?? "";
  const isCompany =
    /\[TYPE:COMPANY\]/i.test(raw) || /\[GST:[^\]]+\]/i.test(raw);
  const gstMatch = raw.match(/\[GST:([^\]]+)\]/i);
  const cleanLeadDetails = raw
    .replace(/\[TYPE:(?:COMPANY|INDIVIDUAL)\]/gi, "")
    .replace(/\[GST:[^\]]+\]/gi, "")
    .trim();
  return {
    customerType: isCompany ? ("COMPANY" as const) : ("INDIVIDUAL" as const),
    gstNumber: gstMatch?.[1]?.trim() || null,
    cleanLeadDetails: cleanLeadDetails || null,
  };
}

function packCustomerLeadDetails(
  leadDetails?: string,
  customerType?: "INDIVIDUAL" | "COMPANY",
  gstNumber?: string,
) {
  const cleaned = (leadDetails ?? "")
    .replace(/\[TYPE:(?:COMPANY|INDIVIDUAL)\]/gi, "")
    .replace(/\[GST:[^\]]+\]/gi, "")
    .trim();
  const normalizedGst = gstNumber?.trim().toUpperCase();
  const parts: string[] = [];
  if (customerType === "COMPANY") parts.push("[TYPE:COMPANY]");
  if (normalizedGst) parts.push(`[GST:${normalizedGst}]`);
  if (cleaned) parts.push(cleaned);
  return parts.join(" ").slice(0, 250);
}
function fail(statusCode: number, message: string): never {
  throw Object.assign(new Error(message), {
    statusCode,
    code: statusCode === 409 ? "CONFLICT" : "INVALID_REQUEST",
  });
}
export async function createCustomer(context: AuthContext, body: unknown) {
  const input = customerInput.parse(body);
  const {
    customerType,
    gstNumber,
    leadDetails: rawLeadDetails,
    ...customerFields
  } = input;
  const packedLeadDetails = packCustomerLeadDetails(
    rawLeadDetails,
    customerType,
    gstNumber,
  );
  if (isBranchScoped(context) && !context.branchId)
    fail(403, "A valid branch scope is required to add customers");
  let branchId = context.branchId;
  if (input.tripId) {
    if (!context.permissions.includes("trip:read"))
      fail(403, "You do not have permission to link a trip");
    const trip = await prisma.trip.findFirst({
      where: {
        id: input.tripId,
        deletedAt: null,
        ...(isBranchScoped(context)
          ? {
              OR: [
                { branchId: context.branchId! },
                { branchIds: { has: context.branchId! } },
              ],
            }
          : {}),
      },
      select: { branchId: true },
    });
    if (!trip)
      fail(404, "The selected trip is not available in your workspace");
    branchId = isBranchScoped(context) ? context.branchId! : trip.branchId;
  }
  try {
    const customer = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.create({
        data: {
          ...customerFields,
          ...(packedLeadDetails || rawLeadDetails !== undefined
            ? { leadDetails: packedLeadDetails || null }
            : {}),
          email: input.email || null,
          tripId: input.tripId || null,
          branchId,
        },
      });
      await tx.auditLog.create({
        data: {
          branchId,
          actorId: context.userId,
          action: "CUSTOMER_CREATED",
          entityType: "Customer",
          entityId: customer.id,
        },
      });
      return customer;
    });
    await notifyAgencyActivity({
      agencyId: "default",
      branchId,
      entityType: "customer",
      entityId: customer.id,
      label: `${customer.firstName} ${customer.lastName}`.trim(),
      path: `/dashboard/customers/${customer.id}`,
    });
    return customer;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      fail(409, "A customer with this name and phone number already exists");
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    )
      fail(
        409,
        "The selected trip or branch is no longer available. Refresh and try again.",
      );
    throw error;
  }
}

type CustomerRow = {
  id: string;
  profileId: string | null;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  leadSource: string;
  leadDetails: string | null;
  customerType?: "INDIVIDUAL" | "COMPANY";
  gstNumber?: string | null;
  address: string | null;
  city?: string | null;
  notes: string | null;
  bookings: number;
  totalSpent?: number;
  dueAmount?: number;
  createdAt?: string | null;
  branchName: string | null;
  addedBy: string | null;
  latestBooking: {
    pnr: string;
    status: string;
    createdAt: string;
    route: string;
  } | null;
  trip: {
    id: string;
    tripCode: string;
    route: string;
    travelDate: string;
  } | null;
};
export type CustomerQuery = {
  search?: string;
  page?: number;
  limit?: number;
  id?: string;
  sortBy?: string;
  sortDirection?: "asc" | "desc";
  type?: "INDIVIDUAL" | "COMPANY";
  city?: string;
  leadStatus?: "NEW" | "BOOKED";
  branch?: string;
  employee?: string;
  visibility?: Visibility;
};
function phoneMatchVariants(phone: string): string[] {
  const raw = phone.trim();
  const stripped = raw.replace(/[ ()-]/g, "");
  const digits = raw.replace(/\D/g, "");
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  return [
    ...new Set(
      [
        raw,
        stripped,
        digits,
        last10,
        last10 ? `+91${last10}` : "",
        last10 ? `91${last10}` : "",
      ].filter(Boolean),
    ),
  ];
}

function phoneKeySql(column: Prisma.Sql) {
  return Prisma.sql`NULLIF(right(regexp_replace(${column}, '[^0-9]', '', 'g'), 10), '')`;
}

export async function listCustomers(
  context: AuthContext,
  query: CustomerQuery,
  db: Pick<Prisma.TransactionClient, "$queryRaw"> = prisma,
) {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(50, Math.max(1, query.limit ?? 20));

  let targetPassengerScope = Prisma.empty;
  let targetProfileScope = Prisma.empty;

  if (query.id) {
    if (query.id.includes(":")) {
      const parts = query.id.split(":");
      if (parts.length === 3) {
        const [phone] = parts;
        const phoneDigits = phone.replace(/\D/g, "");
        const last10 =
          phoneDigits.length >= 10 ? phoneDigits.slice(-10) : phoneDigits;
        targetPassengerScope = last10
          ? Prisma.sql`AND ${phoneKeySql(Prisma.sql`p.phone`)} = ${last10}`
          : Prisma.sql`AND p.phone = ${phone}`;
        targetProfileScope = Prisma.sql`AND FALSE`;
      } else {
        return {
          data: [],
          meta: { page, limit, total: 0, totalPages: 1 },
        };
      }
    } else {
      const profile = await prisma.customer.findFirst({
        where: {
          id: query.id,
          ...(isBranchScoped(context)
            ? { branchId: context.branchId ?? "__missing__" }
            : {}),
        },
        select: { firstName: true, lastName: true, phone: true },
      });
      if (!profile) {
        return {
          data: [],
          meta: { page, limit, total: 0, totalPages: 1 },
        };
      }
      const phoneDigits = profile.phone.replace(/\D/g, "");
      const last10 =
        phoneDigits.length >= 10 ? phoneDigits.slice(-10) : phoneDigits;
      targetPassengerScope = last10
        ? Prisma.sql`AND ${phoneKeySql(Prisma.sql`p.phone`)} = ${last10}`
        : Prisma.sql`AND p.phone = ${profile.phone}`;
      targetProfileScope = Prisma.sql`AND c.id = ${query.id}`;
    }
  }

  const viewBranchId = activeBranchScope(context);
  const bookingScope = viewBranchId
    ? Prisma.sql`b."branchId" = ${viewBranchId}`
    : Prisma.sql`TRUE`;
  const customerScope = viewBranchId
    ? Prisma.sql`c."branchId" = ${viewBranchId}`
    : Prisma.sql`TRUE`;

  const visibility = query.visibility ?? "active";
  const profileDeletedFilter =
    visibility === "deleted"
      ? Prisma.sql`AND c."deletedAt" IS NOT NULL`
      : visibility === "all"
        ? Prisma.empty
        : Prisma.sql`AND c."deletedAt" IS NULL`;
  const includeLegacyFilter =
    visibility === "deleted" ? Prisma.sql`AND FALSE` : Prisma.empty;

  const cte = Prisma.sql`WITH payment_totals AS (
    SELECT pr."bookingId", COALESCE(SUM(pr.amount), 0) AS paid
    FROM "PaymentRecord" pr
    GROUP BY pr."bookingId"
  ), booking_phone_keys AS (
    SELECT DISTINCT
      b.id AS "bookingId",
      b.status,
      b."totalAmount",
      COALESCE(pt.paid, 0) AS paid,
      b."createdAt",
      b.pnr,
      r.source || ' → ' || r.destination AS route,
      booking_branch.name AS "branchName",
      NULLIF(trim(booker."firstName" || ' ' || booker."lastName"), '') AS "addedBy",
      ${phoneKeySql(Prisma.sql`p.phone`)} AS "phoneKey"
    FROM "BookingPassenger" p
    JOIN "Booking" b ON b.id = p."bookingId"
    JOIN "Trip" t ON t.id = b."tripId"
    JOIN "Route" r ON r.id = t."routeId"
    LEFT JOIN payment_totals pt ON pt."bookingId" = b.id
    LEFT JOIN "Branch" booking_branch ON booking_branch.id = b."branchId"
    LEFT JOIN "User" booker ON booker.id = b."bookedById"
    WHERE ${bookingScope} ${targetPassengerScope}
  ), phone_stats AS (
    SELECT
      bpk."phoneKey",
      COUNT(*)::int AS bookings,
      COALESCE(SUM(CASE WHEN bpk.status <> 'CANCELLED' THEN bpk."totalAmount" ELSE 0 END), 0)::double precision AS "totalSpent",
      COALESCE(SUM(CASE WHEN bpk.status <> 'CANCELLED' THEN GREATEST(0, bpk."totalAmount" - bpk.paid) ELSE 0 END), 0)::double precision AS "dueAmount",
      MIN(bpk."createdAt") AS "firstBookingAt",
      (jsonb_agg(jsonb_build_object(
        'pnr', bpk.pnr,
        'status', bpk.status,
        'createdAt', bpk."createdAt",
        'route', bpk.route,
        'branchName', bpk."branchName",
        'addedBy', bpk."addedBy"
      ) ORDER BY bpk."createdAt" DESC, bpk."bookingId" DESC))->0 AS "latestBooking"
    FROM booking_phone_keys bpk
    WHERE bpk."phoneKey" IS NOT NULL
    GROUP BY bpk."phoneKey"
  ), legacy_passengers AS (
    SELECT DISTINCT ON (${phoneKeySql(Prisma.sql`p.phone`)})
      p."firstName",
      p."lastName",
      p.phone,
      p.email,
      ${phoneKeySql(Prisma.sql`p.phone`)} AS "phoneKey"
    FROM "BookingPassenger" p
    JOIN "Booking" b ON b.id = p."bookingId"
    WHERE ${bookingScope} ${targetPassengerScope} ${includeLegacyFilter}
      AND ${phoneKeySql(Prisma.sql`p.phone`)} IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM "Customer" c
        WHERE ${phoneKeySql(Prisma.sql`c.phone`)} = ${phoneKeySql(Prisma.sql`p.phone`)}
      )
    ORDER BY ${phoneKeySql(Prisma.sql`p.phone`)}, b."createdAt" ASC, p.id ASC
  ), profiles AS (
    SELECT c.*, ${phoneKeySql(Prisma.sql`c.phone`)} AS "phoneKey", customer_branch.name AS "branchName", creator.name AS "addedBy", CASE WHEN t.id IS NULL THEN NULL ELSE jsonb_build_object('id',t.id,'tripCode',t."tripCode",'route',r.source || ' → ' || r.destination,'travelDate',t."travelDate") END AS trip
    FROM "Customer" c LEFT JOIN "Trip" t ON t.id = c."tripId" LEFT JOIN "Route" r ON r.id = t."routeId"
    LEFT JOIN "Branch" customer_branch ON customer_branch.id = c."branchId"
    LEFT JOIN LATERAL (SELECT NULLIF(trim(u."firstName" || ' ' || u."lastName"), '') AS name FROM "AuditLog" a JOIN "User" u ON u.id = a."actorId" WHERE a."entityType" = 'Customer' AND a.action = 'CUSTOMER_CREATED' AND a."entityId" = c.id ORDER BY a."createdAt" ASC LIMIT 1) creator ON TRUE
    WHERE ${customerScope} ${profileDeletedFilter} ${targetProfileScope}
  ), combined AS (
    SELECT c.id, c.id AS "profileId", c."firstName", c."lastName", c.phone, c.email, c."leadSource", c."leadDetails", c.address, c.notes, c."deletedAt", COALESCE(ps.bookings,0)::int AS bookings, COALESCE(ps."totalSpent",0)::double precision AS "totalSpent", COALESCE(ps."dueAmount",0)::double precision AS "dueAmount", COALESCE(c."createdAt", ps."firstBookingAt") AS "createdAt", ps."latestBooking", c.trip, COALESCE(c."branchName", ps."latestBooking"->>'branchName') AS "branchName", COALESCE(c."addedBy", ps."latestBooking"->>'addedBy') AS "addedBy", COALESCE(NULLIF(trim(c.address), ''), c."branchName", ps."latestBooking"->>'branchName') AS city
    FROM profiles c LEFT JOIN phone_stats ps ON ps."phoneKey" = c."phoneKey"
    UNION ALL
    SELECT lp.phone || ':' || lp."firstName" || ':' || lp."lastName" AS id, NULL AS "profileId", lp."firstName", lp."lastName", lp.phone, lp.email, 'BOOKING' AS "leadSource", NULL, NULL, NULL, NULL::timestamp AS "deletedAt", COALESCE(ps.bookings,0)::int AS bookings, COALESCE(ps."totalSpent",0)::double precision AS "totalSpent", COALESCE(ps."dueAmount",0)::double precision AS "dueAmount", ps."firstBookingAt" AS "createdAt", ps."latestBooking", NULL, ps."latestBooking"->>'branchName', ps."latestBooking"->>'addedBy', (ps."latestBooking"->>'branchName') AS city
    FROM legacy_passengers lp LEFT JOIN phone_stats ps ON ps."phoneKey" = lp."phoneKey"
  )`;
  const conditions = [Prisma.sql`TRUE`];
  if (query.id) conditions.push(Prisma.sql`c.id = ${query.id}`);
  if (query.type === "COMPANY") {
    conditions.push(
      Prisma.sql`(c."leadDetails" ILIKE '%[TYPE:COMPANY]%' OR c."leadDetails" ILIKE '%[GST:%')`,
    );
  } else if (query.type === "INDIVIDUAL") {
    conditions.push(
      Prisma.sql`(c."leadDetails" IS NULL OR (c."leadDetails" NOT ILIKE '%[TYPE:COMPANY]%' AND c."leadDetails" NOT ILIKE '%[GST:%'))`,
    );
  }
  if (query.city?.trim()) {
    const cityTerm = `%${query.city.trim().replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(Prisma.sql`c.city ILIKE ${cityTerm}`);
  }
  if (query.leadStatus === "NEW") {
    conditions.push(Prisma.sql`c.bookings = 0`);
  } else if (query.leadStatus === "BOOKED") {
    conditions.push(Prisma.sql`c.bookings > 0`);
  }
  if (query.branch?.trim()) {
    const bTerm = `%${query.branch.trim().replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(Prisma.sql`c."branchName" ILIKE ${bTerm}`);
  }
  if (query.employee?.trim()) {
    const eTerm = `%${query.employee.trim().replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(Prisma.sql`c."addedBy" ILIKE ${eTerm}`);
  }
  if (query.search?.trim()) {
    const tokens = [
      ...new Set(query.search.trim().split(/\s+/).filter(Boolean)),
    ].slice(0, 8);
    const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");
    const tokenConditions = tokens.map((token) => {
      const pattern = `%${escapeLike(token)}%`;
      const digits = token.replace(/\D/g, "");
      const phoneMatch =
        digits.length >= 7
          ? Prisma.sql`(c.phone ILIKE ${`%${digits}%`} OR regexp_replace(c.phone, '[^0-9]', '', 'g') LIKE ${`%${digits}%`})`
          : Prisma.sql`c.phone ILIKE ${pattern}`;
      return Prisma.sql`(c."firstName" ILIKE ${pattern} OR c."lastName" ILIKE ${pattern} OR (c."firstName" || ' ' || c."lastName") ILIKE ${`%${escapeLike(query.search!.trim())}%`} OR ${phoneMatch} OR c.email ILIKE ${pattern})`;
    });
    conditions.push(Prisma.join(tokenConditions, " AND "));
  }
  const whereSql = Prisma.join(conditions, " AND ");

  const orderDirection =
    query.sortDirection === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  let sortSql: Prisma.Sql;
  switch (query.sortBy) {
    case "name":
      sortSql = Prisma.sql`ORDER BY lower(c."firstName") ${orderDirection}, lower(c."lastName") ${orderDirection}, c.id ${orderDirection}`;
      break;
    case "phone":
      sortSql = Prisma.sql`ORDER BY c.phone ${orderDirection}, c.id ${orderDirection}`;
      break;
    case "email":
      sortSql = Prisma.sql`ORDER BY lower(COALESCE(c.email, '')) ${orderDirection}, c.id ${orderDirection}`;
      break;
    case "city":
      sortSql = Prisma.sql`ORDER BY lower(COALESCE(c.city, '')) ${orderDirection}, c.id ${orderDirection}`;
      break;
    case "bookings":
      sortSql = Prisma.sql`ORDER BY c.bookings ${orderDirection}, c.id ${orderDirection}`;
      break;
    case "totalSpent":
      sortSql = Prisma.sql`ORDER BY c."totalSpent" ${orderDirection}, c.id ${orderDirection}`;
      break;
    case "leadSource":
      sortSql = Prisma.sql`ORDER BY c."leadSource" ${orderDirection}, c.id ${orderDirection}`;
      break;
    case "branch":
      sortSql = Prisma.sql`ORDER BY c."branchName" ${orderDirection} NULLS LAST, c.id ${orderDirection}`;
      break;
    case "employee":
      sortSql = Prisma.sql`ORDER BY c."addedBy" ${orderDirection} NULLS LAST, c.id ${orderDirection}`;
      break;
    case "latest":
    case "createdAt":
    default:
      sortSql = Prisma.sql`ORDER BY COALESCE((c."latestBooking"->>'createdAt')::timestamptz, c."createdAt") ${orderDirection} NULLS LAST, c.id ${orderDirection}`;
      break;
  }

  const offset = (page - 1) * limit;
  const [totalRows, data] = await Promise.all([
    db.$queryRaw<{ count: number }[]>(
      Prisma.sql`${cte} SELECT COUNT(*)::int AS count FROM combined c WHERE ${whereSql}`,
    ),
    db.$queryRaw<CustomerRow[]>(
      Prisma.sql`${cte} SELECT * FROM combined c WHERE ${whereSql} ${sortSql} LIMIT ${limit} OFFSET ${offset}`,
    ),
  ]);

  const total = totalRows[0]?.count ?? 0;
  return {
    data: data.map((row) => {
      const meta = extractCustomerMeta(row.leadDetails);
      return {
        ...row,
        customerType: meta.customerType,
        gstNumber: meta.gstNumber,
        leadDetails: meta.cleanLeadDetails,
        totalSpent: Number(row.totalSpent ?? 0),
        dueAmount: Number(row.dueAmount ?? 0),
      };
    }),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function customerFinancialSummary(where: Prisma.BookingWhereInput) {
  const bookings = await prisma.booking.findMany({
    where,
    select: {
      status: true,
      totalAmount: true,
      createdAt: true,
      payments: { select: { amount: true } },
    },
  });
  let totalSpent = 0;
  let dueAmount = 0;
  let earliestAt: Date | null = null;
  for (const row of bookings) {
    if (
      row.createdAt instanceof Date &&
      (!earliestAt || row.createdAt < earliestAt)
    ) {
      earliestAt = row.createdAt;
    }
    if (row.status === "CANCELLED") continue;
    const total = Number(row.totalAmount ?? 0);
    const paid = Array.isArray(row.payments)
      ? row.payments.reduce((sum, p) => sum + Number(p.amount ?? 0), 0)
      : 0;
    totalSpent += total;
    dueAmount += Math.max(0, total - paid);
  }
  return {
    totalSpent,
    dueAmount,
    earliestBookingAt: earliestAt ? earliestAt.toISOString() : null,
  };
}

export async function getCustomer(context: AuthContext, id: string) {
  const normalizedId = id.trim();
  if (!normalizedId.includes(":")) {
    const profile = await prisma.customer.findFirst({
      where: {
        id: normalizedId,
        ...(isBranchScoped(context)
          ? { branchId: context.branchId ?? "__missing__" }
          : {}),
      },
      include: {
        trip: { include: { route: true } },
      },
    });
    if (!profile) fail(404, "Customer not found");
    const where = {
      ...(isBranchScoped(context)
        ? { branchId: context.branchId ?? "__missing__" }
        : {}),
      passengers: {
        some: {
          phone: { in: phoneMatchVariants(profile.phone) },
        },
      },
    };
    const [booking, count, financials] = await Promise.all([
      prisma.booking.findFirst({
        where,
        orderBy: { createdAt: "desc" },
        include: {
          passengers: {
            where: {
              phone: { in: phoneMatchVariants(profile.phone) },
            },
          },
          trip: { include: { route: true } },
        },
      }),
      prisma.booking.count({ where }),
      customerFinancialSummary(where),
    ]);
    const names = await actorAndBranchNames(
      [booking?.bookedById].filter((id): id is string => Boolean(id)),
      [profile.branchId ?? booking?.branchId].filter((id): id is string =>
        Boolean(id),
      ),
    );
    const meta = extractCustomerMeta(profile.leadDetails);
    const branchName =
      (profile.branchId ? names.branches.get(profile.branchId) : null) ??
      (booking?.branchId ? names.branches.get(booking.branchId) : null) ??
      null;
    const createdAtValue =
      profile.createdAt instanceof Date
        ? profile.createdAt.toISOString()
        : financials.earliestBookingAt;
    return {
      id: profile.id,
      profileId: profile.id,
      firstName: profile.firstName,
      lastName: profile.lastName,
      phone: profile.phone,
      email: profile.email ?? booking?.passengers[0]?.email ?? null,
      leadSource: profile.leadSource,
      leadDetails: meta.cleanLeadDetails,
      customerType: meta.customerType,
      gstNumber: meta.gstNumber,
      address: profile.address,
      city: profile.address?.trim() || branchName,
      notes: profile.notes,
      deletedAt: profile.deletedAt,
      bookings: count,
      totalSpent: financials.totalSpent,
      dueAmount: financials.dueAmount,
      createdAt: createdAtValue,
      branchName,
      addedBy: booking?.bookedById
        ? (names.actors.get(booking.bookedById) ?? null)
        : null,
      latestBooking: booking
        ? {
            pnr: booking.pnr,
            status: booking.status,
            createdAt: booking.createdAt,
            route: `${booking.trip.route.source} → ${booking.trip.route.destination}`,
          }
        : null,
      trip: profile.trip
        ? {
            id: profile.trip.id,
            tripCode: profile.trip.tripCode,
            route: `${profile.trip.route.source} → ${profile.trip.route.destination}`,
            travelDate: profile.trip.travelDate.toISOString(),
          }
        : null,
    };
  }
  const parts = normalizedId.split(":");
  if (parts.length !== 3) fail(400, "Invalid customer identifier");
  const [phone, firstName, lastName] = parts;
  const tombstone = await prisma.customer.findFirst({
    where: {
      phone,
      firstName,
      lastName,
      deletedAt: { not: null },
      ...(isBranchScoped(context)
        ? { branchId: context.branchId ?? "__missing__" }
        : {}),
    },
    select: { id: true },
  });
  if (tombstone) fail(404, "Customer not found");
  const where = {
    ...(isBranchScoped(context)
      ? { branchId: context.branchId ?? "__missing__" }
      : {}),
    passengers: { some: { phone: { in: phoneMatchVariants(phone) } } },
  };
  const [booking, count, financials] = await Promise.all([
    prisma.booking.findFirst({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        passengers: { where: { phone: { in: phoneMatchVariants(phone) } } },
        trip: { include: { route: true } },
      },
    }),
    prisma.booking.count({ where }),
    customerFinancialSummary(where),
  ]);
  if (!booking) fail(404, "Customer not found");
  const names = await actorAndBranchNames(
    [booking.bookedById],
    [booking.branchId],
  );
  const branchName = names.branches.get(booking.branchId) ?? null;
  return {
    id: normalizedId,
    profileId: null,
    firstName,
    lastName,
    phone,
    email: booking.passengers[0]?.email ?? null,
    leadSource: "BOOKING",
    leadDetails: null,
    customerType: "INDIVIDUAL" as const,
    gstNumber: null,
    address: null,
    city: branchName,
    notes: null,
    bookings: count,
    totalSpent: financials.totalSpent,
    dueAmount: financials.dueAmount,
    createdAt: financials.earliestBookingAt,
    branchName,
    addedBy: names.actors.get(booking.bookedById) ?? null,
    latestBooking: {
      pnr: booking.pnr,
      status: booking.status,
      createdAt: booking.createdAt,
      route: `${booking.trip.route.source} → ${booking.trip.route.destination}`,
    },
    trip: null,
  };
}

function customerRecordScope(context: AuthContext, id: string) {
  return {
    id,
    deletedAt: null,
    ...(isBranchScoped(context)
      ? { branchId: context.branchId ?? "__missing__" }
      : {}),
  };
}

export async function updateCustomer(
  context: AuthContext,
  id: string,
  body: unknown,
) {
  const input = customerInput
    .partial()
    .refine((value) => Object.keys(value).length > 0)
    .parse(body);
  const existing = await prisma.customer.findFirst({
    where: customerRecordScope(context, id),
  });
  if (!existing) {
    const passenger = await getCustomer(context, id);
    if (passenger.profileId) fail(404, "Customer profile not found");
    if (
      (input.firstName !== undefined &&
        input.firstName !== passenger.firstName) ||
      (input.lastName !== undefined && input.lastName !== passenger.lastName) ||
      (input.phone !== undefined && input.phone !== passenger.phone)
    )
      fail(409, "Name and phone cannot change after bookings exist");
    return createCustomer(context, {
      firstName: input.firstName ?? passenger.firstName,
      lastName: input.lastName ?? passenger.lastName,
      phone: input.phone ?? passenger.phone,
      email: input.email ?? passenger.email ?? "",
      leadSource: input.leadSource ?? "OTHER",
      customerType: input.customerType,
      gstNumber: input.gstNumber,
      leadDetails: input.leadDetails ?? "",
      address: input.address ?? "",
      notes: input.notes ?? "",
      ...(input.tripId ? { tripId: input.tripId } : {}),
    });
  }
  if (
    (input.firstName !== undefined && input.firstName !== existing.firstName) ||
    (input.lastName !== undefined && input.lastName !== existing.lastName) ||
    (input.phone !== undefined && input.phone !== existing.phone)
  ) {
    const historicalBookings = await prisma.booking.count({
      where: {
        passengers: {
          some: {
            phone: { in: phoneMatchVariants(existing.phone) },
          },
        },
      },
    });
    if (historicalBookings)
      fail(409, "Name and phone cannot change after bookings exist");
  }
  if (input.tripId) {
    if (!context.permissions.includes("trip:read"))
      fail(403, "You do not have permission to link a trip");
    const trip = await prisma.trip.findFirst({
      where: {
        id: input.tripId,
        deletedAt: null,
        ...(isBranchScoped(context)
          ? {
              OR: [
                { branchId: context.branchId! },
                { branchIds: { has: context.branchId! } },
              ],
            }
          : {}),
      },
      select: { id: true },
    });
    if (!trip)
      fail(404, "The selected trip is not available in your workspace");
  }
  const {
    customerType,
    gstNumber,
    leadDetails: rawLeadDetails,
    ...updateFields
  } = input;
  const shouldUpdateLeadDetails =
    customerType !== undefined ||
    gstNumber !== undefined ||
    rawLeadDetails !== undefined;
  const currentMeta = extractCustomerMeta(existing.leadDetails);
  const packedLeadDetails = shouldUpdateLeadDetails
    ? packCustomerLeadDetails(
        rawLeadDetails !== undefined
          ? rawLeadDetails
          : (currentMeta.cleanLeadDetails ?? ""),
        customerType ?? currentMeta.customerType,
        gstNumber !== undefined
          ? gstNumber
          : (currentMeta.gstNumber ?? undefined),
      )
    : undefined;
  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.customer.update({
        where: { id },
        data: {
          ...updateFields,
          ...(shouldUpdateLeadDetails
            ? { leadDetails: packedLeadDetails || null }
            : {}),
          ...(input.email !== undefined ? { email: input.email || null } : {}),
          ...(input.tripId !== undefined
            ? { tripId: input.tripId || null }
            : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          branchId: existing.branchId,
          actorId: context.userId,
          action: "CUSTOMER_UPDATED",
          entityType: "Customer",
          entityId: id,
        },
      });
      return updated;
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      fail(409, "A customer with this name and phone number already exists");
    throw error;
  }
}

export async function deleteCustomer(context: AuthContext, id: string) {
  const existing = await prisma.customer.findFirst({
    where: customerRecordScope(context, id),
  });
  if (!existing) {
    const passenger = await getCustomer(context, id);
    const source = await prisma.booking.findFirst({
      where: {
        ...(isBranchScoped(context)
          ? { branchId: context.branchId ?? "__missing__" }
          : {}),
        passengers: {
          some: {
            firstName: passenger.firstName,
            lastName: passenger.lastName,
            phone: passenger.phone,
          },
        },
      },
      select: { branchId: true },
    });
    if (!source) fail(404, "Customer not found");
    await prisma.$transaction(async (tx) => {
      const deleted = await tx.customer.upsert({
        where: {
          firstName_lastName_phone: {
            firstName: passenger.firstName,
            lastName: passenger.lastName,
            phone: passenger.phone,
          },
        },
        update: {
          deletedAt: new Date(),
        },
        create: {
          branchId: source.branchId,
          firstName: passenger.firstName,
          lastName: passenger.lastName,
          phone: passenger.phone,
          email: passenger.email,
          leadSource: "BOOKING",
          deletedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          branchId: source.branchId,
          actorId: context.userId,
          action: "CUSTOMER_DELETED",
          entityType: "Customer",
          entityId: deleted.id,
        },
      });
    });
    return { deleted: true };
  }
  await prisma.$transaction(async (tx) => {
    await tx.customer.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        branchId: existing.branchId,
        actorId: context.userId,
        action: "CUSTOMER_DELETED",
        entityType: "Customer",
        entityId: id,
      },
    });
  });
  return { deleted: true };
}

export async function restoreCustomer(context: AuthContext, id: string) {
  const existing = await prisma.customer.findFirst({
    where: {
      id,
      deletedAt: { not: null },
      ...(isBranchScoped(context)
        ? { branchId: context.branchId ?? "__missing__" }
        : {}),
    },
  });
  if (!existing) fail(404, "Deleted customer not found");
  await prisma.$transaction(async (tx) => {
    await tx.customer.update({
      where: { id },
      data: { deletedAt: null },
    });
    await tx.auditLog.create({
      data: {
        branchId: existing.branchId,
        actorId: context.userId,
        action: "CUSTOMER_RESTORED",
        entityType: "Customer",
        entityId: id,
      },
    });
  });
  return { restored: true, id };
}

async function customerBookingWhere(
  context: AuthContext,
  id: string,
): Promise<Prisma.BookingWhereInput> {
  const customer = await getCustomer(context, id);
  return {
    ...(isBranchScoped(context)
      ? { branchId: context.branchId ?? "__missing__" }
      : {}),
    passengers: {
      some: {
        phone: { in: phoneMatchVariants(customer.phone) },
      },
    },
  };
}

export async function getCustomerBookings(
  context: AuthContext,
  id: string,
  query: {
    page: number;
    limit: number;
    search?: string;
    status?: "CONFIRMED" | "CANCELLED";
    date?: string;
  },
) {
  const page = Math.max(1, query.page);
  const limit = Math.min(50, Math.max(1, query.limit));
  const identity = await customerBookingWhere(context, id);
  const search = query.search?.trim();
  const where: Prisma.BookingWhereInput = {
    ...identity,
    ...(query.status ? { status: query.status } : {}),
    ...(query.date
      ? {
          trip: {
            travelDate: {
              gte: new Date(`${query.date}T00:00:00.000Z`),
              lt: new Date(
                new Date(`${query.date}T00:00:00.000Z`).getTime() + 86_400_000,
              ),
            },
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { pnr: { contains: search, mode: "insensitive" } },
            { trip: { tripCode: { contains: search, mode: "insensitive" } } },
            {
              trip: {
                route: {
                  OR: [
                    { source: { contains: search, mode: "insensitive" } },
                    { destination: { contains: search, mode: "insensitive" } },
                  ],
                },
              },
            },
            {
              passengers: {
                some: {
                  OR: [
                    { firstName: { contains: search, mode: "insensitive" } },
                    { lastName: { contains: search, mode: "insensitive" } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };
  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        pnr: true,
        status: true,
        currency: true,
        totalAmount: true,
        createdAt: true,
        branchId: true,
        bookedById: true,
        passengers: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            age: true,
            gender: true,
            phone: true,
            seatName: true,
          },
        },
        trip: {
          select: {
            id: true,
            tripCode: true,
            travelDate: true,
            route: { select: { source: true, destination: true } },
          },
        },
      },
    }),
    prisma.booking.count({ where }),
  ]);
  const names = await actorAndBranchNames(
    bookings.map((row) => row.bookedById),
    bookings.map((row) => row.branchId),
  );
  return {
    data: bookings.map((row) => ({
      ...row,
      branchName: names.branches.get(row.branchId) ?? row.branchId,
      addedBy: names.actors.get(row.bookedById) ?? null,
    })),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getCustomerStats(context: AuthContext, id: string) {
  const where = await customerBookingWhere(context, id);
  const bookings = await prisma.booking.findMany({
    where,
    select: { status: true, totalAmount: true, createdAt: true },
  });
  const months = new Map<
    string,
    { month: string; bookings: number; value: number }
  >();
  const status = { confirmed: 0, cancelled: 0 };
  const type = { transport: 0, tour: 0 };
  let totalValue = 0;
  for (const booking of bookings) {
    const month = booking.createdAt.toISOString().slice(0, 7);
    const bucket = months.get(month) ?? { month, bookings: 0, value: 0 };
    bucket.bookings += 1;
    bucket.value += Number(booking.totalAmount);
    months.set(month, bucket);
    totalValue += Number(booking.totalAmount);
    if (booking.status === "CANCELLED") status.cancelled += 1;
    else status.confirmed += 1;
    type.tour += 1;
  }
  return {
    totalBookings: bookings.length,
    totalValue,
    averageValue: bookings.length ? totalValue / bookings.length : 0,
    status,
    type,
    monthly: [...months.values()].sort((a, b) =>
      a.month.localeCompare(b.month),
    ),
  };
}
