import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import type { AuthContext } from "../types/auth.js";
import { isBranchScoped } from "../middleware/tenant-policy.js";
import { notifyAgencyActivity } from "./activity-notifications.service.js";
import { actorAndBranchNames } from "./record-attribution.service.js";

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
};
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
        const [phone, firstName, lastName] = parts;
        targetPassengerScope = Prisma.sql`AND p.phone = ${phone} AND p."firstName" = ${firstName} AND p."lastName" = ${lastName}`;
        targetProfileScope = Prisma.sql`AND c.phone = ${phone} AND c."firstName" = ${firstName} AND c."lastName" = ${lastName}`;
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
          deletedAt: null,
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
      targetPassengerScope = Prisma.sql`AND p.phone = ${profile.phone} AND p."firstName" = ${profile.firstName} AND p."lastName" = ${profile.lastName}`;
      targetProfileScope = Prisma.sql`AND c.id = ${query.id}`;
    }
  }

  const bookingScope = isBranchScoped(context)
    ? Prisma.sql`b."branchId" = ${context.branchId ?? "__missing__"}`
    : Prisma.sql`TRUE`;
  const customerScope = isBranchScoped(context)
    ? Prisma.sql`c."branchId" = ${context.branchId ?? "__missing__"}`
    : Prisma.sql`TRUE`;

  const cte = Prisma.sql`WITH payment_totals AS (
    SELECT pr."bookingId", COALESCE(SUM(pr.amount), 0) AS paid
    FROM "PaymentRecord" pr
    GROUP BY pr."bookingId"
  ), distinct_passenger_bookings AS (
    SELECT DISTINCT ON (b.id, p."firstName", p."lastName", p.phone)
      p."firstName", p."lastName", p.phone,
      b.id AS "bookingId", b.status, b."totalAmount",
      COALESCE(pt.paid, 0) AS paid,
      b."createdAt"
    FROM "BookingPassenger" p
    JOIN "Booking" b ON b.id = p."bookingId"
    LEFT JOIN payment_totals pt ON pt."bookingId" = b.id
    WHERE ${bookingScope} ${targetPassengerScope}
  ), passenger_amounts AS (
    SELECT dpb."firstName", dpb."lastName", dpb.phone,
      COALESCE(SUM(CASE WHEN dpb.status <> 'CANCELLED' THEN dpb."totalAmount" ELSE 0 END), 0)::double precision AS "totalSpent",
      COALESCE(SUM(CASE WHEN dpb.status <> 'CANCELLED' THEN GREATEST(0, dpb."totalAmount" - dpb.paid) ELSE 0 END), 0)::double precision AS "dueAmount",
      MIN(dpb."createdAt") AS "firstBookingAt"
    FROM distinct_passenger_bookings dpb
    GROUP BY dpb."firstName", dpb."lastName", dpb.phone
  ), passengers AS (
    SELECT p."firstName", p."lastName", p.phone, COUNT(*)::int AS bookings,
      (array_agg(p.email ORDER BY b."createdAt" DESC, b.id DESC, p.id DESC))[1] AS email,
      (jsonb_agg(jsonb_build_object('pnr', b.pnr, 'status', b.status, 'createdAt', b."createdAt", 'route', r.source || ' → ' || r.destination, 'branchName', booking_branch.name, 'addedBy', NULLIF(trim(booker."firstName" || ' ' || booker."lastName"), '')) ORDER BY b."createdAt" DESC, b.id DESC, p.id DESC))->0 AS "latestBooking",
      pa."totalSpent", pa."dueAmount", pa."firstBookingAt"
    FROM "BookingPassenger" p JOIN "Booking" b ON b.id = p."bookingId"
    JOIN "Trip" t ON t.id = b."tripId" JOIN "Route" r ON r.id = t."routeId"
    LEFT JOIN "Branch" booking_branch ON booking_branch.id = b."branchId"
    LEFT JOIN "User" booker ON booker.id = b."bookedById"
    LEFT JOIN passenger_amounts pa ON pa."firstName" = p."firstName" AND pa."lastName" = p."lastName" AND pa.phone = p.phone
    WHERE ${bookingScope} ${targetPassengerScope} GROUP BY p."firstName", p."lastName", p.phone, pa."totalSpent", pa."dueAmount", pa."firstBookingAt"
  ), profiles AS (
    SELECT c.*, customer_branch.name AS "branchName", creator.name AS "addedBy", CASE WHEN t.id IS NULL THEN NULL ELSE jsonb_build_object('id',t.id,'tripCode',t."tripCode",'route',r.source || ' → ' || r.destination,'travelDate',t."travelDate") END AS trip
    FROM "Customer" c LEFT JOIN "Trip" t ON t.id = c."tripId" LEFT JOIN "Route" r ON r.id = t."routeId"
    LEFT JOIN "Branch" customer_branch ON customer_branch.id = c."branchId"
    LEFT JOIN LATERAL (SELECT NULLIF(trim(u."firstName" || ' ' || u."lastName"), '') AS name FROM "AuditLog" a JOIN "User" u ON u.id = a."actorId" WHERE a."entityType" = 'Customer' AND a.action = 'CUSTOMER_CREATED' AND a."entityId" = c.id ORDER BY a."createdAt" ASC LIMIT 1) creator ON TRUE
    WHERE ${customerScope} AND c."deletedAt" IS NULL ${targetProfileScope}
  ), combined AS (
    SELECT c.id, c.id AS "profileId", c."firstName", c."lastName", c.phone, COALESCE(c.email,p.email) AS email, c."leadSource", c."leadDetails", c.address, c.notes, COALESCE(p.bookings,0)::int AS bookings, COALESCE(p."totalSpent",0)::double precision AS "totalSpent", COALESCE(p."dueAmount",0)::double precision AS "dueAmount", COALESCE(c."createdAt", p."firstBookingAt") AS "createdAt", p."latestBooking", c.trip, COALESCE(c."branchName", p."latestBooking"->>'branchName') AS "branchName", COALESCE(c."addedBy", p."latestBooking"->>'addedBy') AS "addedBy", COALESCE(NULLIF(trim(c.address), ''), c."branchName", p."latestBooking"->>'branchName') AS city
    FROM profiles c LEFT JOIN passengers p ON p."firstName"=c."firstName" AND p."lastName"=c."lastName" AND p.phone=c.phone
    UNION ALL
    SELECT p.phone || ':' || p."firstName" || ':' || p."lastName" AS id, NULL AS "profileId", p."firstName", p."lastName", p.phone, p.email, 'BOOKING' AS "leadSource", NULL, NULL, NULL, p.bookings, COALESCE(p."totalSpent",0)::double precision AS "totalSpent", COALESCE(p."dueAmount",0)::double precision AS "dueAmount", p."firstBookingAt" AS "createdAt", p."latestBooking", NULL, p."latestBooking"->>'branchName', p."latestBooking"->>'addedBy', (p."latestBooking"->>'branchName') AS city
    FROM passengers p WHERE NOT EXISTS(SELECT 1 FROM "Customer" c WHERE c."firstName"=p."firstName" AND c."lastName"=p."lastName" AND c.phone=p.phone)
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
      where: customerRecordScope(context, normalizedId),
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
          phone: profile.phone,
          firstName: profile.firstName,
          lastName: profile.lastName,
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
              phone: profile.phone,
              firstName: profile.firstName,
              lastName: profile.lastName,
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
    passengers: { some: { phone, firstName, lastName } },
  };
  const [booking, count, financials] = await Promise.all([
    prisma.booking.findFirst({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        passengers: { where: { phone, firstName, lastName } },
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
            firstName: existing.firstName,
            lastName: existing.lastName,
            phone: existing.phone,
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
      const deleted = await tx.customer.create({
        data: {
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
        firstName: customer.firstName,
        lastName: customer.lastName,
        phone: customer.phone,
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
