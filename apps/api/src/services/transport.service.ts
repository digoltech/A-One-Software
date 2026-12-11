import {
  BusType,
  BusClimate,
  Prisma,
  RecordStatus,
  TripStatus,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "../config/prisma.js";
import type { AuthContext } from "../types/auth.js";
import { isBranchScoped } from "../middleware/tenant-policy.js";
import { audit } from "./stage4.service.js";
import { isAgencyOwner } from "@traos/shared/team-access";
import { notifyAgencyActivity } from "./activity-notifications.service.js";
import {
  deletionData,
  restoreData,
  visibilityWhere,
  type Visibility,
} from "./soft-delete.service.js";
import { recordAttribution } from "./record-attribution.service.js";

export type ListQuery = {
  visibility?: Visibility;
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  branchId?: string;
  busType?: string;
  climate?: string;
  routeId?: string;
  busId?: string;
  operatorId?: string;
  agencyId?: string;
  driverId?: string;
  travelDate?: string;
  period?: "week" | "month" | "upcoming";
  departureAfter?: string;
  type?: string;
  busModel?: string;
  licenseStatus?: "EXPIRING" | "VALID";
  city?: string;
  sortBy?: string;
  sortDirection?: "asc" | "desc";
  employee?: string;
};

async function employeeEntityIds(entityType: string, employee?: string) {
  if (!employee?.trim()) return null;
  const term = employee.trim();
  const audits = prisma.auditLog?.findMany
    ? await prisma.auditLog.findMany({
        where: {
          entityType,
          action: `${entityType.toUpperCase()}_CREATED`,
          actor: {
            OR: [
              { firstName: { contains: term, mode: "insensitive" } },
              { lastName: { contains: term, mode: "insensitive" } },
              { id: term },
            ],
          },
        },
        select: { entityId: true },
      })
    : [];
  return audits
    .map((a) => a.entityId)
    .filter((id): id is string => Boolean(id));
}

type ServiceError = Error & { statusCode?: number; code?: string };
function fail(statusCode: number, code: string, message: string): never {
  const error = new Error(message) as ServiceError;
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}
function validOperatorPhone(value: string) {
  return /^[+()\d\s.-]+$/.test(value) && value.replace(/\D/g, "").length >= 7;
}
function pageResult<T>(data: T[], page: number, limit: number, total: number) {
  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
function paging(query: ListQuery) {
  const page = Math.max(1, Number(query.page ?? 1));
  const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20)));
  return { page, limit };
}
function canAgency(
  context: AuthContext,
  _agencyId?: string,
  branchId?: string,
) {
  if (["SUPER_ADMIN", "ADMIN", "AGENCY_ADMIN"].includes(context.role))
    return true;
  return (
    !isBranchScoped(context) ||
    context.branchId === branchId ||
    Boolean(branchId && context.branchIds?.includes(branchId))
  );
}
function canAccessAssignedBranches(
  context: AuthContext,
  _agencyId: string | undefined,
  branchId: string,
  branchIds: string[],
) {
  if (["SUPER_ADMIN", "ADMIN", "AGENCY_ADMIN"].includes(context.role))
    return true;
  return (
    !isBranchScoped(context) ||
    (context.branchIds?.length
      ? context.branchIds
      : context.branchId
        ? [context.branchId]
        : []
    ).some((id) => branchId === id || branchIds.includes(id))
  );
}
function canAccessTrip(
  context: AuthContext,
  trip: { branchId: string; branchIds: string[] },
) {
  if (["SUPER_ADMIN", "ADMIN", "AGENCY_ADMIN"].includes(context.role))
    return true;
  return (
    !isBranchScoped(context) ||
    (context.branchIds?.length
      ? context.branchIds
      : context.branchId
        ? [context.branchId]
        : []
    ).some((id) => trip.branchId === id || trip.branchIds.includes(id))
  );
}
async function validatedTripBranches(
  context: AuthContext,
  _agencyId: string | undefined,
  branchId: string,
  requested?: string[],
) {
  const ids = [...new Set(requested ?? [branchId])];
  if (!ids.length || !ids.includes(branchId))
    fail(
      400,
      "INVALID_REQUEST",
      "Include the primary branch in the selected branches",
    );
  await Promise.all(ids.map((id) => branchInAgency(context, "default", id)));
  return ids;
}
export function scopedListBranch(context: AuthContext, requested?: string) {
  if (!isBranchScoped(context)) return requested;
  if (
    requested &&
    requested !== context.branchId &&
    !context.branchIds?.includes(requested)
  )
    fail(403, "FORBIDDEN", "You do not have access to this branch");
  return requested ?? context.branchId ?? "__missing__";
}
function scopedListBranchIds(context: AuthContext, requested?: string) {
  const selected = scopedListBranch(context, requested);
  if (requested || !isBranchScoped(context)) return selected ? [selected] : [];
  return context.branchIds?.length
    ? context.branchIds
    : selected
      ? [selected]
      : [];
}
async function branchInAgency(
  context: AuthContext,
  _agencyId: string,
  branchId: string,
) {
  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (
    !branch ||
    branch.deletedAt ||
    branch.status !== "ACTIVE" ||
    !canAgency(context, undefined, branchId)
  )
    fail(403, "FORBIDDEN", "You do not have access to this branch");
  return branch;
}
function status(value?: string) {
  return value === "ACTIVE" || value === "INACTIVE"
    ? (value as RecordStatus)
    : undefined;
}
function tripStatus(value?: string) {
  return value && Object.values(TripStatus).includes(value as TripStatus)
    ? (value as TripStatus)
    : undefined;
}
function handleUnique(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2003"
  )
    fail(
      409,
      "RELATED_RECORD_CONFLICT",
      "This change conflicts with linked records. Check their agency and branch assignments.",
    );
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  )
    fail(409, "CONFLICT", "A record with the same identifier already exists");
  throw error;
}

export async function listBuses(context: AuthContext, query: ListQuery) {
  const { page, limit } = paging(query);
  const branchIds = scopedListBranchIds(context, query.branchId);
  const where: Prisma.BusWhereInput = {
    ...visibilityWhere(query.visibility),
    ...(status(query.status) ? { status: status(query.status) } : {}),
    ...(query.busType &&
    Object.values(BusType).includes(query.busType as BusType)
      ? { busType: query.busType as BusType }
      : {}),
    ...(query.busModel?.trim()
      ? {
          OR: [
            { model: { contains: query.busModel.trim(), mode: "insensitive" } },
            ...(query.busModel.trim().toUpperCase() === "SLEEPER"
              ? [{ busType: BusType.SLEEPER }]
              : query.busModel.trim().toUpperCase() === "SEATER"
                ? [{ busType: BusType.SEATER }]
                : []),
          ],
        }
      : {}),
    ...(query.climate &&
    Object.values(BusClimate).includes(query.climate as BusClimate)
      ? { climate: query.climate as BusClimate }
      : {}),
    ...(branchIds.length
      ? {
          AND: [
            {
              OR: [
                { branchId: { in: branchIds } },
                { branchIds: { hasSome: branchIds } },
              ],
            },
          ],
        }
      : {}),
    ...(query.operatorId
      ? { operatorId: query.operatorId === "self" ? null : query.operatorId }
      : {}),
    ...(query.search
      ? {
          OR: [
            {
              registrationNumber: {
                contains: query.search,
                mode: "insensitive",
              },
            },
            { busNumber: { contains: query.search, mode: "insensitive" } },
            { operatorName: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const empIds = await employeeEntityIds("Bus", query.employee);
  if (empIds) where.id = { in: empIds };
  const busDir: Prisma.SortOrder =
    query.sortDirection === "asc" ? "asc" : "desc";
  const busOrderBy: Prisma.BusOrderByWithRelationInput[] =
    query.sortBy === "busNumber"
      ? [{ busNumber: busDir }]
      : query.sortBy === "busType"
        ? [{ busType: busDir }, { totalSeats: busDir }]
        : query.sortBy === "totalSeats"
          ? [{ totalSeats: busDir }]
          : query.sortBy === "status"
            ? [{ status: busDir }, { busNumber: "asc" }]
            : [{ updatedAt: "desc" }];
  const [total, rawData] = await Promise.all([
    prisma.bus.count({ where }),
    prisma.bus.findMany({
      where,
      include: {
        branch: { select: { id: true, name: true, code: true } },
        operator: true,
        trips: {
          where: { deletedAt: null, driverId: { not: null } },
          orderBy: { travelDate: "desc" },
          take: 1,
          select: {
            driver: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
        },
      },
      orderBy: busOrderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  const data = rawData.map((row) => {
    const { trips, ...bus } = row as typeof row & {
      trips?: {
        driver?: { id: string; firstName: string; lastName: string } | null;
      }[];
    };
    const driver = trips?.[0]?.driver ?? null;
    return {
      ...bus,
      assignedDriver: driver
        ? {
            id: driver.id,
            name: `${driver.firstName} ${driver.lastName}`.trim(),
          }
        : null,
    };
  });
  return pageResult(await recordAttribution("Bus", data), page, limit, total);
}
export async function getBus(context: AuthContext, id: string) {
  const data = await prisma.bus.findUnique({
    where: { id },
    include: { branch: true, operator: true },
  });
  if (!data || data.deletedAt) fail(404, "NOT_FOUND", "Bus not found");
  if (
    !canAccessAssignedBranches(
      context,
      undefined,
      data.branchId,
      data.branchIds,
    )
  )
    fail(403, "FORBIDDEN", "You do not have access to this bus");
  return data;
}
export async function createBus(
  context: AuthContext,
  input: {
    agencyId?: string;
    branchId: string;
    branchIds?: string[];
    registrationNumber?: string | null;
    busNumber: string;
    operatorName?: string;
    operatorId?: string | null;
    busType: "SEATER" | "SLEEPER" | "SEATER_SLEEPER";
    climate?: "AC" | "NON_AC";
    totalSeats: number;
    make?: string | null;
    model?: string | null;
    year?: number | null;
    color?: string | null;
    description?: string | null;
    amenities?: string[];
    photos?: string[];
  },
) {
  const branchIds = await validatedTripBranches(
    context,
    undefined,
    input.branchId,
    input.branchIds,
  );
  if (input.operatorId !== undefined && input.operatorName?.trim())
    fail(
      400,
      "INVALID_REQUEST",
      "Choose either an operator or Self; do not send an operator name with an operator selection",
    );
  let operator = input.operatorId
    ? await prisma.operator.findFirst({
        where: { id: input.operatorId, deletedAt: null },
      })
    : null;
  if (
    !input.operatorId &&
    input.operatorName?.trim() &&
    input.operatorName.trim().toLowerCase() !== "self"
  ) {
    const name = input.operatorName.trim();
    operator = await prisma.operator.findFirst({
      where: { name: { equals: name, mode: "insensitive" } },
    });
    if (operator?.deletedAt)
      fail(
        409,
        "CONFLICT",
        "Restore the deleted operator or choose another name",
      );
    if (!operator)
      fail(
        400,
        "INVALID_REQUEST",
        "Create this operator with a required contact phone before assigning it to a bus",
      );
  }
  if (input.operatorId && !operator)
    fail(400, "INVALID_REQUEST", "Select an active operator");
  try {
    const created = await prisma.bus.create({
      data: {
        ...input,
        branchIds,
        climate: input.climate ?? "AC",
        registrationNumber:
          input.registrationNumber?.trim().toUpperCase() || null,
        busNumber: input.busNumber.trim(),
        operatorId: operator?.id ?? null,
        operatorName: operator?.name ?? null,
      },
    });
    await audit(context, "default", "BUS_CREATED", "Bus", created.id, {
      branchId: created.branchId,
      busNumber: created.busNumber,
    });
    await notifyAgencyActivity({
      branchId: created.branchId,
      entityType: "bus",
      entityId: created.id,
      label: created.busNumber,
      path: `/dashboard/buses/${created.id}`,
    });
    return created;
  } catch (error) {
    return handleUnique(error);
  }
}
export async function updateBus(
  context: AuthContext,
  id: string,
  input: Partial<{
    branchId: string;
    branchIds: string[];
    registrationNumber?: string | null;
    busNumber: string;
    operatorName: string | null;
    operatorId: string | null;
    busType: "SEATER" | "SLEEPER" | "SEATER_SLEEPER";
    climate: "AC" | "NON_AC";
    totalSeats: number;
    status: RecordStatus;
    make: string | null;
    model: string | null;
    year: number | null;
    color: string | null;
    description: string | null;
    amenities: string[];
    photos: string[];
  }>,
) {
  const current = await getBus(context, id);
  if (input.operatorId !== undefined && input.operatorName?.trim())
    fail(
      400,
      "INVALID_REQUEST",
      "Choose either an operator or Self; do not send an operator name with an operator selection",
    );
  const branchId = input.branchId ?? current.branchId;
  const branchIds =
    input.branchId !== undefined || input.branchIds !== undefined
      ? await validatedTripBranches(
          context,
          undefined,
          branchId,
          input.branchIds ??
            (input.branchId && input.branchId !== current.branchId
              ? [input.branchId]
              : current.branchIds),
        )
      : current.branchIds;
  let operator =
    input.operatorId === undefined
      ? undefined
      : input.operatorId
        ? await prisma.operator.findFirst({
            where: { id: input.operatorId, deletedAt: null },
          })
        : null;
  if (input.operatorId === undefined && input.operatorName !== undefined) {
    const name = input.operatorName?.trim();
    if (!name || name.toLowerCase() === "self") operator = null;
    else {
      operator = await prisma.operator.findFirst({
        where: { name: { equals: name, mode: "insensitive" } },
      });
      if (operator?.deletedAt)
        fail(
          409,
          "CONFLICT",
          "Restore the deleted operator or choose another name",
        );
      if (!operator)
        fail(
          400,
          "INVALID_REQUEST",
          "Create this operator with a required contact phone before assigning it to a bus",
        );
    }
  }
  if (input.operatorId && !operator)
    fail(400, "INVALID_REQUEST", "Select an active operator");
  try {
    const updated = await prisma.bus.update({
      where: { id },
      data: {
        ...input,
        branchIds,
        registrationNumber:
          input.registrationNumber === undefined
            ? undefined
            : input.registrationNumber?.trim().toUpperCase() || null,
        busNumber: input.busNumber?.trim(),
        operatorId: operator === undefined ? undefined : (operator?.id ?? null),
        operatorName:
          operator === undefined ? undefined : (operator?.name ?? null),
      },
    });
    await audit(context, "default", "BUS_UPDATED", "Bus", updated.id, {
      branchId: updated.branchId,
      busNumber: updated.busNumber,
    });
    return updated;
  } catch (error) {
    return handleUnique(error);
  }
}
export async function deactivateBus(context: AuthContext, id: string) {
  const current = await getBus(context, id);
  const updated = await prisma.bus.update({
    where: { id },
    data: { status: "INACTIVE" },
  });
  await audit(context, "default", "BUS_DEACTIVATED", "Bus", id, {
    branchId: current.branchId,
    busNumber: current.busNumber,
  });
  return updated;
}

export async function listOperators(context: AuthContext, query: ListQuery) {
  const { page, limit } = paging(query);
  const branchIds = scopedListBranchIds(context, query.branchId);
  const branchScope = branchIds.length
    ? {
        OR: [
          { branchId: { in: branchIds } },
          { branchIds: { hasSome: branchIds } },
        ],
      }
    : {};
  const where: Prisma.OperatorWhereInput = {
    ...visibilityWhere(query.visibility),
    ...(branchIds.length
      ? {
          AND: [
            {
              OR: [
                { buses: { some: { deletedAt: null, ...branchScope } } },
                { drivers: { some: { deletedAt: null, ...branchScope } } },
                ...branchIds.map((bid) => ({
                  notes: {
                    contains: `[BR:${bid}]`,
                    mode: "insensitive" as const,
                  },
                })),
              ],
            },
          ],
        }
      : {}),
    ...(query.city?.trim()
      ? { address: { contains: query.city.trim(), mode: "insensitive" } }
      : {}),
    ...(query.status === "PAUSED"
      ? { notes: { contains: "[STATUS:PAUSED]", mode: "insensitive" } }
      : query.status === "ACTIVE"
        ? {
            NOT: {
              notes: { contains: "[STATUS:PAUSED]", mode: "insensitive" },
            },
          }
        : {}),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: "insensitive" } },
            { contactPhone: { contains: query.search, mode: "insensitive" } },
            { address: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const empIds = await employeeEntityIds("Operator", query.employee);
  if (empIds) where.id = { in: empIds };
  const dir: Prisma.SortOrder = query.sortDirection === "desc" ? "desc" : "asc";
  const orderBy: Prisma.OperatorOrderByWithRelationInput[] =
    query.sortBy === "phone"
      ? [{ contactPhone: dir }, { name: "asc" }]
      : query.sortBy === "buses"
        ? [{ buses: { _count: dir } }, { name: "asc" }]
        : [{ name: dir }];
  const [total, operators] = await Promise.all([
    prisma.operator.count({ where }),
    prisma.operator.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  const busStats = operators.length
    ? await prisma.bus.groupBy({
        by: ["operatorId"],
        where: {
          operatorId: { in: operators.map((operator) => operator.id) },
          deletedAt: null,
          ...branchScope,
        },
        _count: { _all: true },
        _sum: { totalSeats: true },
      })
    : [];
  const activeStats = operators.length
    ? await prisma.bus.groupBy({
        by: ["operatorId"],
        where: {
          operatorId: { in: operators.map((operator) => operator.id) },
          status: "ACTIVE",
          deletedAt: null,
          ...branchScope,
        },
        _count: { _all: true },
      })
    : [];
  const driverStats = operators.length
    ? await prisma.driver.groupBy({
        by: ["operatorId"],
        where: {
          operatorId: { in: operators.map((operator) => operator.id) },
          deletedAt: null,
          ...branchScope,
        },
        _count: { _all: true },
      })
    : [];
  const stats = new Map(busStats.map((item) => [item.operatorId, item]));
  const activeCounts = new Map(
    activeStats.map((item) => [item.operatorId, item._count._all]),
  );
  const driverCounts = new Map(
    driverStats.map((item) => [item.operatorId, item._count._all]),
  );
  const data = operators.map((operator) => {
    const item = stats.get(operator.id);
    return {
      ...operator,
      _count: {
        buses: item?._count._all ?? 0,
        drivers: driverCounts.get(operator.id) ?? 0,
      },
      activeVehicles: activeCounts.get(operator.id) ?? 0,
      totalSeats: item?._sum.totalSeats ?? 0,
    };
  });
  return pageResult(
    await recordAttribution("Operator", data),
    page,
    limit,
    total,
  );
}

export async function getOperator(_context: AuthContext, id: string) {
  const operator = await prisma.operator.findUnique({ where: { id } });
  if (!operator || operator.deletedAt)
    fail(404, "NOT_FOUND", "Operator not found");
  return operator;
}

export async function createOperator(
  context: AuthContext,
  input: {
    agencyId?: string;
    name: string;
    contactPhone: string;
    contactPerson?: string;
    alternatePhone?: string;
    email?: string;
    address?: string;
    gstin?: string;
    pan?: string;
    website?: string;
    notes?: string;
  },
) {
  const name = input.name.trim();
  if (!name) fail(400, "INVALID_REQUEST", "Operator name is required");
  if (!validOperatorPhone(input.contactPhone.trim()))
    fail(400, "INVALID_REQUEST", "A valid operator contact phone is required");
  if (input.alternatePhone && !validOperatorPhone(input.alternatePhone.trim()))
    fail(400, "INVALID_REQUEST", "Enter a valid alternate phone number");
  if (name.toLowerCase() === "self")
    fail(400, "INVALID_REQUEST", "Self is reserved for the agency's own fleet");
  const duplicate = await prisma.operator.findFirst({
    where: { name: { equals: name, mode: "insensitive" } },
  });
  if (duplicate) fail(409, "CONFLICT", "This operator already exists");
  try {
    const operator = await prisma.operator.create({
      data: {
        name,
        contactPhone: input.contactPhone.trim(),
        contactPerson: input.contactPerson?.trim() || null,
        alternatePhone: input.alternatePhone?.trim() || null,
        email: input.email || null,
        address: input.address || null,
        gstin: input.gstin?.trim().toUpperCase() || null,
        pan: input.pan?.trim().toUpperCase() || null,
        website: input.website?.trim() || null,
        notes: input.notes?.trim() || null,
      },
    });
    await audit(
      context,
      "default",
      "OPERATOR_CREATED",
      "Operator",
      operator.id,
      { name, branchId: context.branchId },
    );
    return operator;
  } catch (error) {
    return handleUnique(error);
  }
}

export async function updateOperator(
  context: AuthContext,
  id: string,
  input: {
    name?: string;
    contactPhone?: string;
    contactPerson?: string;
    alternatePhone?: string;
    email?: string;
    address?: string;
    gstin?: string;
    pan?: string;
    website?: string;
    notes?: string;
  },
) {
  if (!isAgencyOwner(context.role))
    fail(403, "FORBIDDEN", "Only agency owners can edit shared operators");
  const current = await getOperator(context, id);
  const contactPhone =
    input.contactPhone?.trim() || current.contactPhone?.trim() || "";
  if (!validOperatorPhone(contactPhone))
    fail(400, "INVALID_REQUEST", "A valid operator contact phone is required");
  if (
    input.alternatePhone?.trim() &&
    !validOperatorPhone(input.alternatePhone.trim())
  )
    fail(400, "INVALID_REQUEST", "Enter a valid alternate phone number");
  const name = input.name?.trim();
  if (input.name !== undefined && !name)
    fail(400, "INVALID_REQUEST", "Operator name is required");
  if (name?.toLowerCase() === "self" && name !== current.name)
    fail(400, "INVALID_REQUEST", "Self is reserved for the agency's own fleet");
  if (name) {
    const duplicate = await prisma.operator.findFirst({
      where: { id: { not: id }, name: { equals: name, mode: "insensitive" } },
    });
    if (duplicate) fail(409, "CONFLICT", "This operator already exists");
  }
  try {
    const operator = await prisma.operator.update({
      where: { id },
      data: {
        ...(name
          ? {
              name,
              buses: {
                updateMany: { where: {}, data: { operatorName: name } },
              },
            }
          : {}),
        ...(input.contactPhone !== undefined || !current.contactPhone
          ? { contactPhone }
          : {}),
        ...(input.contactPerson !== undefined
          ? { contactPerson: input.contactPerson || null }
          : {}),
        ...(input.alternatePhone !== undefined
          ? { alternatePhone: input.alternatePhone || null }
          : {}),
        ...(input.email !== undefined ? { email: input.email || null } : {}),
        ...(input.address !== undefined
          ? { address: input.address || null }
          : {}),
        ...(input.gstin !== undefined
          ? { gstin: input.gstin?.trim().toUpperCase() || null }
          : {}),
        ...(input.pan !== undefined
          ? { pan: input.pan?.trim().toUpperCase() || null }
          : {}),
        ...(input.website !== undefined
          ? { website: input.website || null }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
      },
    });
    await audit(context, "default", "OPERATOR_UPDATED", "Operator", id, {
      name: operator.name,
    });
    return operator;
  } catch (error) {
    return handleUnique(error);
  }
}

export async function listDrivers(context: AuthContext, query: ListQuery) {
  const { page, limit } = paging(query);
  const branchIds = scopedListBranchIds(context, query.branchId);
  const expiryCutoff = new Date(Date.now() + 90 * 86_400_000);
  const andConditions: Prisma.DriverWhereInput[] = [];
  if (branchIds.length) {
    andConditions.push({
      OR: [
        { branchId: { in: branchIds } },
        { branchIds: { hasSome: branchIds } },
      ],
    });
  }
  if (query.licenseStatus === "EXPIRING") {
    andConditions.push({
      licenseExpiryDate: { not: null, lte: expiryCutoff },
    });
  } else if (query.licenseStatus === "VALID") {
    andConditions.push({
      OR: [
        { licenseExpiryDate: null },
        { licenseExpiryDate: { gt: expiryCutoff } },
      ],
    });
  }
  const where: Prisma.DriverWhereInput = {
    ...visibilityWhere(query.visibility),
    ...(status(query.status) ? { status: status(query.status) } : {}),
    ...(query.operatorId
      ? { operatorId: query.operatorId === "self" ? null : query.operatorId }
      : {}),
    ...(andConditions.length ? { AND: andConditions } : {}),
    ...(query.search
      ? {
          OR: [
            { firstName: { contains: query.search, mode: "insensitive" } },
            { lastName: { contains: query.search, mode: "insensitive" } },
            { phone: { contains: query.search, mode: "insensitive" } },
            { email: { contains: query.search, mode: "insensitive" } },
            { licenseNumber: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const empIds = await employeeEntityIds("Driver", query.employee);
  if (empIds) where.id = { in: empIds };
  const driverDir: Prisma.SortOrder =
    query.sortDirection === "asc" ? "asc" : "desc";
  const driverOrderBy: Prisma.DriverOrderByWithRelationInput[] =
    query.sortBy === "name"
      ? [{ firstName: driverDir }, { lastName: driverDir }]
      : query.sortBy === "phone"
        ? [{ phone: driverDir }]
        : query.sortBy === "license"
          ? [{ licenseExpiryDate: driverDir }]
          : query.sortBy === "status"
            ? [{ status: driverDir }, { firstName: "asc" }]
            : [{ updatedAt: "desc" }];
  const [total, rawData] = await Promise.all([
    prisma.driver.count({ where }),
    prisma.driver.findMany({
      where,
      include: {
        branch: { select: { id: true, name: true, code: true } },
        operator: { select: { id: true, name: true } },
        trips: {
          where: { deletedAt: null, busId: { not: null } },
          orderBy: { travelDate: "desc" },
          take: 1,
          select: {
            bus: { select: { id: true, busNumber: true } },
          },
        },
      },
      orderBy: driverOrderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  const data = rawData.map((row) => {
    const { trips, ...driver } = row as typeof row & {
      trips?: { bus?: { id: string; busNumber: string } | null }[];
    };
    const bus = trips?.[0]?.bus ?? null;
    return {
      ...driver,
      assignedBus: bus ? { id: bus.id, busNumber: bus.busNumber } : null,
    };
  });
  return pageResult(
    await recordAttribution("Driver", data),
    page,
    limit,
    total,
  );
}
export async function getDriver(context: AuthContext, id: string) {
  const data = await prisma.driver.findUnique({
    where: { id },
    include: { branch: true, operator: { select: { id: true, name: true } } },
  });
  if (!data || data.deletedAt) fail(404, "NOT_FOUND", "Driver not found");
  if (
    !canAccessAssignedBranches(
      context,
      undefined,
      data.branchId,
      data.branchIds,
    )
  )
    fail(403, "FORBIDDEN", "You do not have access to this driver");
  return data;
}
export async function createDriver(
  context: AuthContext,
  input: {
    agencyId?: string;
    operatorId?: string | null;
    branchId: string;
    branchIds?: string[];
    firstName: string;
    lastName: string;
    phone: string;
    email?: string;
    licenseNumber: string;
    licenseExpiryDate?: string | null;
  },
) {
  const branchIds = await validatedTripBranches(
    context,
    undefined,
    input.branchId,
    input.branchIds,
  );
  if (
    input.operatorId &&
    !(await prisma.operator.findFirst({
      where: { id: input.operatorId, deletedAt: null },
    }))
  )
    fail(400, "INVALID_REQUEST", "Select an active operator");
  const normalizedExpiry = input.licenseExpiryDate?.trim()
    ? new Date(
        input.licenseExpiryDate.trim().length === 10
          ? `${input.licenseExpiryDate.trim()}T00:00:00.000Z`
          : input.licenseExpiryDate.trim(),
      )
    : null;
  try {
    const created = await prisma.driver.create({
      data: {
        ...input,
        branchIds,
        email: input.email?.trim() || null,
        licenseExpiryDate: normalizedExpiry,
      },
    });
    await audit(context, "default", "DRIVER_CREATED", "Driver", created.id, {
      branchId: created.branchId,
      licenseNumber: created.licenseNumber,
    });
    return created;
  } catch (error) {
    return handleUnique(error);
  }
}
export async function updateDriver(
  context: AuthContext,
  id: string,
  input: Partial<{
    branchId: string;
    branchIds: string[];
    operatorId: string | null;
    firstName: string;
    lastName: string;
    phone: string;
    email: string | null;
    licenseNumber: string;
    licenseExpiryDate: string | null;
    status: RecordStatus;
  }>,
) {
  const current = await getDriver(context, id);
  const branchId = input.branchId ?? current.branchId;
  const branchIds =
    input.branchId !== undefined || input.branchIds !== undefined
      ? await validatedTripBranches(
          context,
          undefined,
          branchId,
          input.branchIds ??
            (input.branchId && input.branchId !== current.branchId
              ? [input.branchId]
              : current.branchIds),
        )
      : current.branchIds;
  if (
    input.operatorId &&
    !(await prisma.operator.findFirst({
      where: { id: input.operatorId, deletedAt: null },
    }))
  )
    fail(400, "INVALID_REQUEST", "Select an active operator");
  try {
    const updated = await prisma.driver.update({
      where: { id },
      data: {
        ...input,
        branchIds,
        licenseExpiryDate:
          input.licenseExpiryDate === null || input.licenseExpiryDate === ""
            ? null
            : input.licenseExpiryDate
              ? new Date(
                  input.licenseExpiryDate.trim().length === 10
                    ? `${input.licenseExpiryDate.trim()}T00:00:00.000Z`
                    : input.licenseExpiryDate.trim(),
                )
              : undefined,
      },
    });
    await audit(context, "default", "DRIVER_UPDATED", "Driver", updated.id, {
      branchId: updated.branchId,
      licenseNumber: updated.licenseNumber,
    });
    return updated;
  } catch (error) {
    return handleUnique(error);
  }
}
export async function deactivateDriver(context: AuthContext, id: string) {
  const current = await getDriver(context, id);
  const updated = await prisma.driver.update({
    where: { id },
    data: { status: "INACTIVE" },
  });
  await audit(context, "default", "DRIVER_DEACTIVATED", "Driver", id, {
    branchId: current.branchId,
    licenseNumber: current.licenseNumber,
  });
  return updated;
}

export async function listRoutes(context: AuthContext, query: ListQuery) {
  const { page, limit } = paging(query);
  const andConditions: Prisma.RouteWhereInput[] = [];
  if (query.branchId?.trim()) {
    const branchId = query.branchId.trim();
    andConditions.push({
      OR: [
        {
          trips: {
            some: {
              deletedAt: null,
              OR: [{ branchId }, { branchIds: { has: branchId } }],
            },
          },
        },
        { description: { contains: `[BR:${branchId}]`, mode: "insensitive" } },
      ],
    });
  }
  const where: Prisma.RouteWhereInput = {
    ...visibilityWhere(query.visibility),
    ...(status(query.status) ? { status: status(query.status) } : {}),
    ...(andConditions.length ? { AND: andConditions } : {}),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: "insensitive" } },
            { code: { contains: query.search, mode: "insensitive" } },
            { source: { contains: query.search, mode: "insensitive" } },
            { destination: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const empIds = await employeeEntityIds("Route", query.employee);
  if (empIds) where.id = { in: empIds };
  const routeDir: Prisma.SortOrder =
    query.sortDirection === "asc" ? "asc" : "desc";
  const routeOrderBy: Prisma.RouteOrderByWithRelationInput[] =
    query.sortBy === "route"
      ? [{ source: routeDir }, { destination: routeDir }]
      : query.sortBy === "stops"
        ? [{ stops: { _count: routeDir } }]
        : query.sortBy === "status"
          ? [{ status: routeDir }, { source: "asc" }]
          : [{ updatedAt: "desc" }];
  const [total, data] = await Promise.all([
    prisma.route.count({ where }),
    prisma.route.findMany({
      where,
      include: {
        _count: { select: { stops: { where: { deletedAt: null } } } },
      },
      orderBy: routeOrderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  return pageResult(await recordAttribution("Route", data), page, limit, total);
}
export async function getRoute(_context: AuthContext, id: string) {
  const data = await prisma.route.findUnique({
    where: { id },
    include: {
      stops: { where: { deletedAt: null }, orderBy: { sequence: "asc" } },
    },
  });
  if (!data || data.deletedAt) fail(404, "NOT_FOUND", "Route not found");
  return data;
}
export async function createRoute(
  context: AuthContext,
  input: {
    agencyId?: string;
    name: string;
    code: string;
    source: string;
    destination: string;
    description?: string;
    stops?: {
      name: string;
      category?: "STOP" | "HOTEL" | "REST_STOP";
      city?: string;
      estimatedMinutesFromOrigin?: number | null;
      estimatedMinutesToDestination?: number | null;
    }[];
  },
) {
  if (!isAgencyOwner(context.role))
    fail(
      403,
      "FORBIDDEN",
      "Only agency owners can manage shared routes and stops",
    );
  try {
    const created = await prisma.route.create({
      data: {
        ...input,
        code: input.code.trim().toUpperCase(),
        description: input.description?.trim() || null,
        stops: !input.stops?.length
          ? undefined
          : {
              create: input.stops.map((stop, index) => ({
                name: stop.name.trim(),
                category: stop.category ?? "STOP",
                city: stop.city?.trim() || null,
                sequence: index + 1,
                estimatedMinutesFromOrigin:
                  stop.estimatedMinutesFromOrigin ?? null,
                estimatedMinutesToDestination:
                  stop.estimatedMinutesToDestination ?? null,
              })),
            },
      },
    });
    await audit(context, "default", "ROUTE_CREATED", "Route", created.id, {
      code: created.code,
    });
    return created;
  } catch (error) {
    return handleUnique(error);
  }
}
export async function updateRoute(
  context: AuthContext,
  id: string,
  input: Partial<{
    name: string;
    code: string;
    source: string;
    destination: string;
    description: string | null;
    status: RecordStatus;
  }>,
) {
  if (!isAgencyOwner(context.role))
    fail(
      403,
      "FORBIDDEN",
      "Only agency owners can manage shared routes and stops",
    );
  await getRoute(context, id);
  try {
    const updated = await prisma.route.update({
      where: { id },
      data: { ...input, code: input.code?.trim().toUpperCase() },
    });
    await audit(context, "default", "ROUTE_UPDATED", "Route", updated.id, {
      code: updated.code,
    });
    return updated;
  } catch (error) {
    return handleUnique(error);
  }
}
export async function deactivateRoute(context: AuthContext, id: string) {
  if (!isAgencyOwner(context.role))
    fail(
      403,
      "FORBIDDEN",
      "Only agency owners can manage shared routes and stops",
    );
  const current = await getRoute(context, id);
  const updated = await prisma.route.update({
    where: { id },
    data: { status: "INACTIVE" },
  });
  await audit(context, "default", "ROUTE_DEACTIVATED", "Route", id, {
    code: current.code,
  });
  return updated;
}

async function ownedStop(_context: AuthContext, id: string) {
  const stop = await prisma.stop.findUnique({
    where: { id },
    include: { route: true },
  });
  if (!stop || stop.deletedAt || stop.route.deletedAt)
    fail(404, "NOT_FOUND", "Stop not found");
  return stop;
}
export async function listStops(
  context: AuthContext,
  routeId: string,
  visibility: Visibility = "active",
) {
  await getRoute(context, routeId);
  const stops = await prisma.stop.findMany({
    where: { routeId, ...visibilityWhere(visibility) },
    orderBy: { sequence: "asc" },
  });
  return recordAttribution("Stop", stops);
}
export async function createStop(
  context: AuthContext,
  routeId: string,
  input: {
    name: string;
    category?: "STOP" | "HOTEL" | "REST_STOP";
    address?: string;
    city: string;
    sequence?: number;
    estimatedMinutesFromOrigin?: number | null;
    estimatedMinutesToDestination?: number | null;
  },
) {
  if (!isAgencyOwner(context.role))
    fail(
      403,
      "FORBIDDEN",
      "Only agency owners can manage shared routes and stops",
    );
  await getRoute(context, routeId);
  try {
    const sequence =
      input.sequence ??
      ((
        await prisma.stop.aggregate({
          where: { routeId },
          _max: { sequence: true },
        })
      )._max.sequence ?? 0) + 1;
    const created = await prisma.stop.create({
      data: {
        ...input,
        sequence,
        routeId,
        address: input.address?.trim() || null,
        city: input.city?.trim() || null,
      },
    });
    await audit(context, "default", "STOP_CREATED", "Stop", created.id, {
      routeId,
      sequence: created.sequence,
    });
    return created;
  } catch (error) {
    return handleUnique(error);
  }
}
export async function updateStop(
  context: AuthContext,
  id: string,
  input: Partial<{
    name: string;
    category: "STOP" | "HOTEL" | "REST_STOP";
    address: string | null;
    city: string | null;
    sequence: number;
    estimatedMinutesFromOrigin: number | null;
    estimatedMinutesToDestination: number | null;
    status: RecordStatus;
  }>,
) {
  if (!isAgencyOwner(context.role))
    fail(
      403,
      "FORBIDDEN",
      "Only agency owners can manage shared routes and stops",
    );
  const current = await ownedStop(context, id);
  try {
    const updated = await prisma.stop.update({ where: { id }, data: input });
    await audit(context, "default", "STOP_UPDATED", "Stop", id, {
      routeId: current.routeId,
      sequence: updated.sequence,
    });
    return updated;
  } catch (error) {
    return handleUnique(error);
  }
}
export async function reorderStops(
  context: AuthContext,
  routeId: string,
  stopIds: string[],
) {
  if (!isAgencyOwner(context.role))
    fail(
      403,
      "FORBIDDEN",
      "Only agency owners can manage shared routes and stops",
    );
  await getRoute(context, routeId);
  const current = await prisma.stop.findMany({
    where: { routeId },
    select: { id: true, sequence: true },
  });
  const validIds = new Set(current.map((stop) => stop.id));
  if (
    stopIds.length !== current.length ||
    new Set(stopIds).size !== stopIds.length ||
    stopIds.some((id) => !validIds.has(id))
  )
    fail(
      400,
      "INVALID_REQUEST",
      "Include every stop on this route exactly once",
    );
  if (current.length === 0) return [];
  const firstTemporarySequence =
    Math.max(...current.map((stop) => stop.sequence)) + 1;
  await prisma.$transaction(async (tx) => {
    for (const [index, id] of stopIds.entries())
      await tx.stop.update({
        where: { id },
        data: { sequence: firstTemporarySequence + index },
      });
    for (const [index, id] of stopIds.entries())
      await tx.stop.update({ where: { id }, data: { sequence: index + 1 } });
  });
  await audit(context, "default", "STOPS_REORDERED", "Route", routeId, {
    stopIds,
  });
  return prisma.stop.findMany({
    where: { routeId },
    orderBy: { sequence: "asc" },
  });
}
export async function deactivateStop(context: AuthContext, id: string) {
  if (!isAgencyOwner(context.role))
    fail(
      403,
      "FORBIDDEN",
      "Only agency owners can manage shared routes and stops",
    );
  const current = await ownedStop(context, id);
  const updated = await prisma.stop.update({
    where: { id },
    data: { status: "INACTIVE" },
  });
  await audit(context, "default", "STOP_DEACTIVATED", "Stop", id, {
    routeId: current.routeId,
    sequence: current.sequence,
  });
  return updated;
}
export async function getStop(context: AuthContext, id: string) {
  return ownedStop(context, id);
}

async function ownedTrip(context: AuthContext, id: string) {
  const trip = await prisma.trip.findUnique({
    where: { id },
    include: {
      route: {
        include: {
          stops: { orderBy: { sequence: "asc" } },
        },
      },
      bus: true,
      driver: true,
      branch: true,
      itinerary: { orderBy: { sequence: "asc" } },
      prices: { orderBy: { sequence: "asc" } },
      _count: { select: { bookings: true } },
    },
  });
  if (!trip || trip.deletedAt) fail(404, "NOT_FOUND", "Trip not found");
  if (!canAccessTrip(context, trip))
    fail(403, "FORBIDDEN", "You do not have access to this trip");
  return trip;
}
async function validateTripResources(
  context: AuthContext,
  input: {
    agencyId?: string;
    branchId: string;
    routeId?: string;
    busId?: string | null;
    driverId?: string | null;
    capacity?: number | null;
    departureTime?: string | null;
    arrivalTime?: string | null;
    fare?: number;
  },
  excludeId?: string,
) {
  const [branch, route, bus, driver] = await Promise.all([
    prisma.branch.findUnique({ where: { id: input.branchId } }),
    input.routeId
      ? prisma.route.findUnique({ where: { id: input.routeId } })
      : null,
    input.busId ? prisma.bus.findUnique({ where: { id: input.busId } }) : null,
    input.driverId
      ? prisma.driver.findUnique({ where: { id: input.driverId } })
      : null,
  ]);
  if (
    !branch ||
    branch.deletedAt ||
    branch.status !== "ACTIVE" ||
    !canAgency(context, "default", input.branchId)
  )
    fail(403, "FORBIDDEN", "Branch is outside your branch scope");
  if (input.routeId && (!route || route.deletedAt))
    fail(403, "FORBIDDEN", "Route not found");
  if (route && route.status !== "ACTIVE" && !excludeId)
    fail(400, "INVALID_REQUEST", "Select an active route");
  if (
    input.capacity != null &&
    (!Number.isInteger(input.capacity) || (input.capacity ?? 0) < 1)
  )
    fail(400, "INVALID_REQUEST", "Tour capacity must be positive");
  if (input.busId && (!bus || bus.deletedAt || bus.status !== "ACTIVE"))
    fail(400, "INVALID_REQUEST", "Bus must be active");
  if (input.busId && bus && bus.totalSeats < 1)
    fail(
      400,
      "INVALID_REQUEST",
      "Add seats to this bus before assigning it to a trip",
    );
  if (
    input.driverId &&
    (!driver || driver.deletedAt || driver.status !== "ACTIVE")
  )
    fail(400, "INVALID_REQUEST", "Driver must be active");
  const departure = input.departureTime ? new Date(input.departureTime) : null;
  const arrival = input.arrivalTime ? new Date(input.arrivalTime) : null;
  if (departure && !Number.isFinite(departure.getTime()))
    fail(400, "INVALID_REQUEST", "Departure time is invalid");
  if (
    arrival &&
    (!Number.isFinite(arrival.getTime()) || !departure || departure >= arrival)
  )
    fail(
      400,
      "INVALID_REQUEST",
      "Arrival time needs a valid, earlier departure time",
    );
  const overlap = departure
    ? {
        ...(arrival ? { departureTime: { lt: arrival } } : {}),
        OR: [{ arrivalTime: { gt: departure } }, { arrivalTime: null }],
      }
    : null;
  const [busConflict, driverConflict] = await Promise.all([
    input.busId && overlap
      ? prisma.trip.findFirst({
          where: {
            busId: input.busId,
            status: { notIn: ["CANCELLED", "COMPLETED"] },
            ...overlap,
            ...(excludeId ? { id: { not: excludeId } } : {}),
          },
        })
      : null,
    input.driverId && overlap
      ? prisma.trip.findFirst({
          where: {
            driverId: input.driverId,
            status: { notIn: ["CANCELLED", "COMPLETED"] },
            ...overlap,
            ...(excludeId ? { id: { not: excludeId } } : {}),
          },
        })
      : null,
  ]);
  if (busConflict)
    fail(409, "CONFLICT", "The bus is already assigned to an overlapping trip");
  if (driverConflict)
    fail(
      409,
      "CONFLICT",
      "The driver is already assigned to an overlapping trip",
    );
  return { agencyId: "default", departure, arrival };
}
export function tripPageSlices(
  offset: number,
  limit: number,
  upcomingCount: number,
) {
  const upcomingTake = Math.min(limit, Math.max(0, upcomingCount - offset));
  return {
    upcomingTake,
    pastTake: limit - upcomingTake,
    pastSkip: Math.max(0, offset - upcomingCount),
  };
}
function addUtcDays(dateIso: string, days: number) {
  const value = new Date(`${dateIso}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value;
}

function periodTravelDateWhere(
  period: ListQuery["period"],
  todayIST: string,
): Prisma.TripWhereInput | undefined {
  if (!period) return undefined;
  const startToday = new Date(`${todayIST}T00:00:00.000Z`);
  if (period === "upcoming") {
    return { travelDate: { gte: startToday } };
  }
  if (period === "week") {
    return { travelDate: { gte: startToday, lte: addUtcDays(todayIST, 7) } };
  }
  if (period === "month") {
    const [year, month] = todayIST.split("-").map(Number);
    const monthStart = new Date(Date.UTC(year, month - 1, 1));
    const nextMonthStart = new Date(Date.UTC(year, month, 1));
    return { travelDate: { gte: monthStart, lt: nextMonthStart } };
  }
  return undefined;
}

async function attachTripSeats<
  T extends {
    id: string;
    capacity?: number | null;
    bus?: { totalSeats?: number | null } | null;
  },
>(
  rows: T[],
): Promise<
  (T & { totalSeats: number | null; availableSeats: number | null })[]
> {
  if (!rows.length) return [];
  const bookedByTrip = new Map<string, number>();
  const heldByTrip = new Map<string, number>();
  const tripIds = rows.map((row) => row.id);
  if (prisma.booking?.findMany) {
    const bookings = await prisma.booking.findMany({
      where: { tripId: { in: tripIds }, status: "CONFIRMED" },
      select: {
        tripId: true,
        _count: {
          select: { passengers: { where: { age: { gte: 5 } } } },
        },
      },
    });
    for (const booking of bookings) {
      if (!booking.tripId) continue;
      bookedByTrip.set(
        booking.tripId,
        (bookedByTrip.get(booking.tripId) ?? 0) + booking._count.passengers,
      );
    }
  }
  if (prisma.tourHold?.groupBy) {
    const holds = await prisma.tourHold.groupBy({
      by: ["tripId"],
      where: { tripId: { in: tripIds }, expiresAt: { gt: new Date() } },
      _sum: { quantity: true },
    });
    for (const hold of holds) {
      heldByTrip.set(hold.tripId, hold._sum.quantity ?? 0);
    }
  }
  return rows.map((row) => {
    const totalSeats = row.capacity ?? row.bus?.totalSeats ?? null;
    const usedSeats =
      (bookedByTrip.get(row.id) ?? 0) + (heldByTrip.get(row.id) ?? 0);
    const availableSeats =
      totalSeats != null ? Math.max(0, totalSeats - usedSeats) : null;
    return { ...row, totalSeats, availableSeats };
  });
}

export async function listTrips(context: AuthContext, query: ListQuery) {
  const { page, limit } = paging(query);
  const branchIds = scopedListBranchIds(context, query.branchId);
  const now = new Date();
  const todayIST = new Date(now.getTime() + 330 * 60000)
    .toISOString()
    .slice(0, 10);
  const availabilityMode =
    query.status === "ACTIVE" || query.status === "FULL"
      ? query.status
      : undefined;
  const dbStatus = tripStatus(query.status);
  const periodFilter = periodTravelDateWhere(query.period, todayIST);
  const andClauses: Prisma.TripWhereInput[] = [];
  if (branchIds.length) {
    andClauses.push({
      OR: [
        { branchId: { in: branchIds } },
        { branchIds: { hasSome: branchIds } },
      ],
    });
  }
  if (periodFilter) {
    andClauses.push(periodFilter);
  }
  const where: Prisma.TripWhereInput = {
    ...visibilityWhere(query.visibility),
    ...(availabilityMode
      ? { status: { in: ["SCHEDULED", "IN_PROGRESS"] } }
      : dbStatus
        ? { status: dbStatus }
        : {}),
    ...(query.routeId ? { routeId: query.routeId } : {}),
    ...(query.busId ? { busId: query.busId } : {}),
    ...(query.driverId ? { driverId: query.driverId } : {}),
    ...(andClauses.length ? { AND: andClauses } : {}),
    ...(query.travelDate ? { travelDate: new Date(query.travelDate) } : {}),
    ...(query.departureAfter
      ? { departureTime: { gte: new Date(query.departureAfter) } }
      : {}),
    ...(query.search
      ? {
          OR: [
            { tripCode: { contains: query.search, mode: "insensitive" } },
            {
              route: { name: { contains: query.search, mode: "insensitive" } },
            },
            {
              route: {
                source: { contains: query.search, mode: "insensitive" },
              },
            },
            {
              route: {
                destination: { contains: query.search, mode: "insensitive" },
              },
            },
          ],
        }
      : {}),
  };
  const empIds = await employeeEntityIds("Trip", query.employee);
  if (empIds) where.id = { in: empIds };
  // Split before pagination so past records cannot fill the first pages.
  const active: Prisma.TripWhereInput = {
    status: { notIn: ["COMPLETED", "CANCELLED"] },
    OR: [
      { arrivalTime: { gt: now } },
      {
        arrivalTime: null,
        travelDate: { gte: new Date(`${todayIST}T00:00:00Z`) },
      },
    ],
  };
  const upcomingWhere: Prisma.TripWhereInput = { AND: [where, active] };
  const pastWhere: Prisma.TripWhereInput = {
    AND: [
      where,
      {
        OR: [
          { status: { in: ["COMPLETED", "CANCELLED"] } },
          { arrivalTime: { lte: now } },
          {
            arrivalTime: null,
            travelDate: { lt: new Date(`${todayIST}T00:00:00Z`) },
          },
        ],
      },
    ],
  };
  const include = {
    route: true,
    bus: true,
    driver: true,
    branch: true,
  } satisfies Prisma.TripInclude;
  if (availabilityMode) {
    const [upcomingAll, pastAll] = await Promise.all([
      prisma.trip.findMany({
        where: upcomingWhere,
        include,
        orderBy: [
          { travelDate: "asc" },
          { departureTime: "asc" },
          { id: "asc" },
        ],
      }),
      prisma.trip.findMany({
        where: pastWhere,
        include,
        orderBy: [{ departureTime: "desc" }, { id: "asc" }],
      }),
    ]);
    const enriched = await attachTripSeats([...upcomingAll, ...pastAll]);
    const filtered = enriched.filter((row) =>
      availabilityMode === "FULL"
        ? row.totalSeats != null && row.availableSeats === 0
        : row.totalSeats == null || (row.availableSeats ?? 0) > 0,
    );
    const slice = filtered.slice((page - 1) * limit, page * limit);
    return pageResult(
      await recordAttribution("Trip", slice),
      page,
      limit,
      filtered.length,
    );
  }
  const [total, upcomingCount] = await Promise.all([
    prisma.trip.count({ where }),
    prisma.trip.count({ where: upcomingWhere }),
  ]);
  const { upcomingTake, pastTake, pastSkip } = tripPageSlices(
    (page - 1) * limit,
    limit,
    upcomingCount,
  );
  const [upcoming, past] = await Promise.all([
    upcomingTake
      ? prisma.trip.findMany({
          where: upcomingWhere,
          include,
          orderBy: [
            { travelDate: "asc" },
            { departureTime: "asc" },
            { id: "asc" },
          ],
          skip: (page - 1) * limit,
          take: upcomingTake,
        })
      : [],
    pastTake
      ? prisma.trip.findMany({
          where: pastWhere,
          include,
          orderBy: [{ departureTime: "desc" }, { id: "asc" }],
          skip: pastSkip,
          take: pastTake,
        })
      : [],
  ]);
  const data = await attachTripSeats([...upcoming, ...past]);
  return pageResult(await recordAttribution("Trip", data), page, limit, total);
}
export async function getTrip(context: AuthContext, id: string) {
  const trip = await ownedTrip(context, id);
  const [withSeats] = await attachTripSeats([trip]);
  return withSeats;
}
export async function tripSeries(context: AuthContext, id: string) {
  const current = await ownedTrip(context, id);
  const suffix = current.tripCode.match(/^(.*)-(\d{8})$/);
  const prefix = suffix?.[1];
  const rows = current.seriesId
    ? await prisma.trip.findMany({
        where: { seriesId: current.seriesId, deletedAt: null },
        orderBy: [{ travelDate: "asc" }, { id: "asc" }],
      })
    : prefix
      ? await prisma.trip.findMany({
          where: {
            routeId: current.routeId,
            tripCode: { startsWith: `${prefix}-` },
            deletedAt: null,
          },
          orderBy: [{ travelDate: "asc" }, { id: "asc" }],
        })
      : [];
  const matches = (
    current.seriesId
      ? rows
      : rows.filter((row) => {
          const codeDate = row.tripCode.match(/-(\d{8})$/)?.[1];
          return (
            codeDate ===
              row.travelDate.toISOString().slice(0, 10).replaceAll("-", "") &&
            row.tripCode === `${prefix}-${codeDate}`
          );
        })
  ).filter((row) => canAccessTrip(context, row));
  return (matches.length > 1 ? matches : []).map((row) => ({
    id: row.id,
    tripCode: row.tripCode,
    travelDate: row.travelDate,
    status: row.status,
  }));
}
export async function cancelTripSeries(
  context: AuthContext,
  id: string,
  fromDate: string,
) {
  const current = await ownedTrip(context, id);
  const date = new Date(`${fromDate}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(fromDate) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== fromDate
  )
    fail(400, "INVALID_REQUEST", "Choose a valid stop date");
  const occurrences = await tripSeries(context, id);
  if (!occurrences.length)
    fail(400, "INVALID_REQUEST", "This trip has no repetition to cancel");
  const ids = occurrences
    .filter((row) => row.travelDate >= date && row.status === "SCHEDULED")
    .map((row) => row.id);
  const result = await prisma.trip.updateMany({
    where: { id: { in: ids }, status: "SCHEDULED" },
    data: { status: "CANCELLED" },
  });
  await audit(context, "default", "TRIP_SERIES_CANCELLED", "Trip", id, {
    fromDate,
    count: result.count,
    branchId: current.branchId,
  });
  return { cancelled: result.count };
}

export async function deleteTrip(context: AuthContext, id: string) {
  const current = await ownedTrip(context, id);
  if (current.status === "IN_PROGRESS") {
    fail(409, "DELETION_BLOCKED", "Trip is currently in progress.");
  }
  const deletion = deletionData();
  await prisma.trip.update({
    where: { id: current.id },
    data: { status: "CANCELLED", ...deletion },
  });
  await audit(context, "default", "TRIP_DELETED", "Trip", id, {
    branchId: current.branchId,
  });
  return { deleted: true };
}

export async function deleteTripSeries(
  context: AuthContext,
  id: string,
  fromDate: string,
) {
  const current = await ownedTrip(context, id);
  const date = new Date(`${fromDate}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(fromDate) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== fromDate
  )
    fail(400, "INVALID_REQUEST", "Choose a valid stop date");
  let occurrences = await tripSeries(context, id);
  if (!occurrences.length) {
    if (current.travelDate >= date && current.deletedAt === null) {
      occurrences = [
        {
          id: current.id,
          tripCode: current.tripCode,
          travelDate: current.travelDate,
          status: current.status,
        },
      ];
    } else {
      return { deleted: 0 };
    }
  }
  const targetOccurrences = occurrences.filter((row) => row.travelDate >= date);
  const ids = targetOccurrences.map((row) => row.id);
  if (!ids.length) return { deleted: 0 };

  if (targetOccurrences.some((t) => t.status === "IN_PROGRESS")) {
    fail(409, "DELETION_BLOCKED", "A linked trip is currently in progress.");
  }

  const deletion = deletionData();
  const result = await prisma.trip.updateMany({
    where: { id: { in: ids }, deletedAt: null },
    data: { status: "CANCELLED", ...deletion },
  });
  await audit(context, "default", "TRIP_SERIES_DELETED", "Trip", id, {
    fromDate,
    count: result.count,
    branchId: current.branchId,
  });
  return { deleted: result.count };
}
type ItineraryInput = {
  kind?: string;
  city?: string | null;
  place?: string | null;
  title?: string | null;
  dayNumber?: number | null;
  visitDate?: string | null;
  arrivalTime?: string | null;
  departureTime?: string | null;
  overnight?: string | null;
  notes?: string | null;
};
export function itineraryRows(
  rows: ItineraryInput[] | undefined,
  durationDays?: number | null | string | Date,
) {
  return (rows ?? []).map((row, index) => {
    const duration = typeof durationDays === "number" ? durationDays : null;
    if (row.dayNumber && duration && row.dayNumber > duration)
      fail(
        400,
        "INVALID_REQUEST",
        `Schedule entry ${index + 1} exceeds the tour duration`,
      );
    const start = row.arrivalTime ? new Date(row.arrivalTime) : null;
    const end = row.departureTime ? new Date(row.departureTime) : null;
    return {
      sequence: index + 1,
      kind: row.kind || "STOP",
      city: row.city?.trim() || null,
      place: row.place?.trim() || null,
      title: row.title?.trim() || null,
      dayNumber: row.dayNumber ?? null,
      visitDate: row.visitDate
        ? new Date(`${row.visitDate}T00:00:00.000Z`)
        : null,
      arrivalTime: start,
      departureTime: end,
      overnight: row.overnight?.trim() || null,
      notes: row.notes?.trim() || null,
    };
  });
}
function invalidTripDiscount(price: {
  audience?: string | null;
  label: string;
  amount: number;
  amountType?: string;
}) {
  return (
    !["COUPLE", "CHILD", "CUSTOM"].includes(price.audience ?? "") ||
    (price.audience === "CUSTOM" && !price.label.trim()) ||
    price.amount <= 0 ||
    (price.amountType === "PERCENTAGE" && price.amount > 100)
  );
}

export async function createTrip(
  context: AuthContext,
  input: {
    agencyId?: string;
    branchId: string;
    branchIds?: string[];
    routeId?: string;
    newRoute?: {
      name: string;
      code: string;
      source: string;
      destination?: string;
      description?: string;
    };
    busId?: string | null;
    driverId?: string | null;
    capacity?: number | null;
    itinerary?: ItineraryInput[];
    prices?: {
      kind: string;
      label: string;
      amount: number;
      amountType?: string;
      basis?: string;
      audience?: string | null;
      details?: string | null;
      busType?: string | null;
      seatType?: string | null;
      berthType?: string | null;
      isDefault?: boolean;
    }[];
    tripCode: string;
    seriesId?: string | null;
    travelDate: string;
    returnDate?: string | null;
    durationDays?: number | null;
    departureTime?: string | null;
    arrivalTime?: string | null;
    fare?: number;
    status?: TripStatus;
  },
) {
  if (Boolean(input.routeId) === Boolean(input.newRoute))
    fail(400, "INVALID_REQUEST", "Select a route or create a new one");
  if (input.newRoute && !isAgencyOwner(context.role))
    fail(403, "FORBIDDEN", "Only agency owners can create shared routes");
  const categories =
    input.prices?.filter((price) => price.kind === "PRICE") ?? [];
  if (
    !categories.length ||
    categories.some(
      (price) =>
        !price.busType ||
        !["SLEEPER", "SEATER"].includes(price.seatType ?? "") ||
        (price.berthType &&
          (!["UPPER", "LOWER"].includes(price.berthType) ||
            price.seatType !== "SLEEPER")) ||
        price.amount <= 0 ||
        price.amountType !== "FIXED",
    ) ||
    categories.filter((price) => price.isDefault).length !== 1
  )
    fail(
      400,
      "INVALID_TOUR_PRICING",
      "Add positive category fares and choose one default category",
    );
  if (
    new Set(
      categories.map(
        (price) =>
          `${price.busType}:${price.seatType}:${price.berthType ?? ""}`,
      ),
    ).size !== categories.length
  )
    fail(
      400,
      "INVALID_TOUR_PRICING",
      "Each bus, seat and berth combination needs one fare",
    );
  if (
    input.prices?.some(
      (price) => price.kind === "DISCOUNT" && invalidTripDiscount(price),
    )
  )
    fail(
      400,
      "INVALID_TOUR_PRICING",
      "Tour discounts must have a valid audience and value",
    );
  const discounts =
    input.prices?.filter((price) => price.kind === "DISCOUNT") ?? [];
  if (
    new Set(discounts.map((price) => price.audience)).size !== discounts.length
  )
    fail(400, "INVALID_TOUR_PRICING", "Add each tour discount only once");
  const resources = await validateTripResources(context, input);
  const branchIds = await validatedTripBranches(
    context,
    undefined,
    input.branchId,
    input.branchIds,
  );
  const itinerary = itineraryRows(input.itinerary, input.durationDays);
  try {
    const created = await prisma.$transaction(async (tx) => {
      const routeId =
        input.routeId ??
        (
          await tx.route.create({
            data: {
              name: input.newRoute!.name.trim(),
              source: input.newRoute!.source.trim(),
              description: input.newRoute!.description?.trim() || null,
              destination: input.newRoute!.destination?.trim() ?? "",
              code: input.newRoute!.code.trim().toUpperCase(),
            },
          })
        ).id;
      return tx.trip.create({
        data: {
          branchId: input.branchId,
          branchIds,
          routeId,
          busId: input.busId ?? null,
          driverId: input.driverId ?? null,
          tripCode: input.tripCode,
          seriesId: input.seriesId ?? null,
          capacity: input.capacity,
          travelDate: new Date(input.travelDate),
          returnDate: input.returnDate
            ? new Date(`${input.returnDate}T00:00:00.000Z`)
            : null,
          durationDays: input.durationDays ?? null,
          departureTime: resources.departure,
          arrivalTime: resources.arrival,
          status: input.status ?? "SCHEDULED",
          fare:
            input.prices?.find(
              (price) => price.kind === "PRICE" && price.isDefault,
            )?.amount ?? 0,
          itinerary: { create: itinerary },
          prices: input.prices?.length
            ? {
                create: input.prices.map((price, sequence) => ({
                  ...price,
                  amountType: price.amountType ?? "FIXED",
                  basis: price.basis ?? "PERSON",
                  sequence,
                })),
              }
            : undefined,
        },
        include: { itinerary: true },
      });
    });
    await audit(context, "default", "TRIP_CREATED", "Trip", created.id, {
      branchId: created.branchId,
      tripCode: created.tripCode,
      travelDate: created.travelDate.toISOString(),
    });
    await notifyAgencyActivity({
      branchId: created.branchId,
      entityType: "tour",
      entityId: created.id,
      label: created.tripCode,
      path: `/dashboard/trips/${created.id}`,
    });
    return created;
  } catch (error) {
    return handleUnique(error);
  }
}

export type RecurringTripInput = {
  agencyId?: string;
  branchId: string;
  branchIds?: string[];
  routeId: string;
  busId?: string | null;
  driverId?: string | null;
  tripCode: string;
  startDate: string;
  endDate?: string;
  weekdays: number[];
  dates?: string[];
  departureTime: string;
  arrivalTime?: string | null;
  dayTimings?: {
    weekday: number;
    departureTime?: string;
    arrivalTime?: string;
  }[];
  dateTimings?: {
    date: string;
    departureTime?: string;
    arrivalTime?: string;
  }[];
  fare?: number;
  prices?: {
    kind: string;
    label: string;
    amount: number;
    amountType?: string;
    basis?: string;
    audience?: string | null;
    details?: string | null;
    busType?: string | null;
    seatType?: string | null;
    berthType?: string | null;
    isDefault?: boolean;
  }[];
};

export function recurrenceDates(
  startDate: string,
  endDate: string,
  weekdays: number[],
) {
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    start > end
  )
    fail(400, "INVALID_REQUEST", "The recurrence date range is invalid");
  const span = Math.floor((end.getTime() - start.getTime()) / 86400000);
  if (span > 365)
    fail(
      400,
      "INVALID_REQUEST",
      "Generate no more than one year of trips at a time",
    );
  if (
    !weekdays.length ||
    weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
  )
    fail(400, "INVALID_REQUEST", "Choose at least one valid weekday");
  const selected = new Set(weekdays);
  const dates = Array.from(
    { length: span + 1 },
    (_, offset) => new Date(start.getTime() + offset * 86400000),
  ).filter((date) => selected.has(date.getUTCDay()));
  if (dates.length === 0)
    fail(
      400,
      "INVALID_REQUEST",
      "No selected weekdays fall inside this date range",
    );
  return dates;
}

export function weeklyOccurrences(input: RecurringTripInput) {
  const start = new Date(`${input.startDate}T00:00:00.000Z`);
  if (!Number.isFinite(start.getTime()))
    fail(400, "INVALID_REQUEST", "The start date is invalid");
  const defaultEnd = new Date(start.getTime() + 27 * 86400000);
  const dates = input.dates
    ? (() => {
        if (
          !input.dates!.length ||
          new Set(input.dates).size !== input.dates!.length
        )
          fail(400, "INVALID_REQUEST", "Choose one or more unique trip dates");
        const max = new Date(start.getTime() + 365 * 86400000);
        const explicit = input
          .dates!.map((value) => new Date(`${value}T00:00:00.000Z`))
          .sort((a, b) => a.getTime() - b.getTime());
        if (
          explicit.some(
            (date) =>
              !Number.isFinite(date.getTime()) || date < start || date > max,
          )
        )
          fail(
            400,
            "INVALID_REQUEST",
            "Trip dates must be on or after the start date and within one year",
          );
        return explicit;
      })()
    : recurrenceDates(
        input.startDate,
        input.endDate ?? defaultEnd.toISOString().slice(0, 10),
        input.weekdays,
      );
  const baseDeparture = new Date(input.departureTime);
  const baseArrival = input.arrivalTime ? new Date(input.arrivalTime) : null;
  if (
    !Number.isFinite(baseDeparture.getTime()) ||
    (baseArrival &&
      (!Number.isFinite(baseArrival.getTime()) || baseArrival <= baseDeparture))
  )
    fail(400, "INVALID_REQUEST", "Departure and arrival times are invalid");
  return dates.map((date) => {
    const day = date.toISOString().slice(0, 10);
    const delta = date.getTime() - start.getTime();
    const departureTime = new Date(baseDeparture.getTime() + delta);
    let arrivalTime = baseArrival
      ? new Date(baseArrival.getTime() + delta)
      : null;
    const timing =
      input.dateTimings?.find((row) => row.date === day) ??
      input.dayTimings?.find((row) => row.weekday === date.getUTCDay());
    if (timing?.departureTime)
      departureTime.setTime(
        new Date(`${day}T${timing.departureTime}:00+05:30`).getTime(),
      );
    if (timing?.arrivalTime)
      arrivalTime = new Date(`${day}T${timing.arrivalTime}:00+05:30`);
    if (arrivalTime && arrivalTime <= departureTime)
      arrivalTime = new Date(arrivalTime.getTime() + 86400000);
    return {
      date: day,
      tripCode: `${input.tripCode.trim()}-${day.replaceAll("-", "")}`,
      departureTime,
      arrivalTime,
    };
  });
}

async function recurringCandidates(
  context: AuthContext,
  input: RecurringTripInput,
) {
  const candidates: (ReturnType<typeof weeklyOccurrences>[number] & {
    create: boolean;
    reason?: string;
  })[] = [];
  const planned: { departureTime: Date; arrivalTime: Date | null }[] = [];
  for (const occurrence of weeklyOccurrences(input)) {
    const { date: day, tripCode, departureTime, arrivalTime } = occurrence;
    const candidate = {
      date: day,
      tripCode,
      departureTime,
      arrivalTime,
      create: true,
    } as {
      date: string;
      tripCode: string;
      departureTime: Date;
      arrivalTime: Date | null;
      create: boolean;
      reason?: string;
    };
    try {
      if (
        (input.busId || input.driverId) &&
        planned.some(
          (trip) =>
            (!arrivalTime || trip.departureTime < arrivalTime) &&
            (!trip.arrivalTime || trip.arrivalTime > departureTime),
        )
      )
        throw new Error("Overlaps another generated trip in this series");
      const duplicate = await prisma.trip.findFirst({
        where: { tripCode },
      });
      if (duplicate) throw new Error("Generated trip code already exists");
      await validateTripResources(context, {
        ...input,
        departureTime: departureTime.toISOString(),
        arrivalTime: arrivalTime?.toISOString() ?? null,
      });
      planned.push({ departureTime, arrivalTime });
    } catch (error) {
      candidate.create = false;
      candidate.reason =
        error instanceof Error
          ? error.message
          : "Trip conflicts with an existing assignment";
    }
    candidates.push(candidate);
  }
  return { candidates };
}

export async function previewRecurringTrips(
  context: AuthContext,
  input: RecurringTripInput,
) {
  const { candidates } = await recurringCandidates(context, input);
  return candidates.map(
    ({ date, tripCode, departureTime, arrivalTime, create, reason }) => ({
      date,
      tripCode,
      departureTime: departureTime.toISOString(),
      arrivalTime: arrivalTime?.toISOString() ?? null,
      create,
      reason,
    }),
  );
}

export async function createRecurringTrips(
  context: AuthContext,
  input: RecurringTripInput,
) {
  const { candidates } = await recurringCandidates(context, input);
  const created = [];
  const seriesId = randomUUID();
  const skipped = [] as { date: string; tripCode: string; reason: string }[];
  for (const candidate of candidates) {
    if (!candidate.create) {
      skipped.push({
        date: candidate.date,
        tripCode: candidate.tripCode,
        reason: candidate.reason ?? "Conflict",
      });
      continue;
    }
    try {
      created.push(
        await createTrip(context, {
          ...input,
          tripCode: candidate.tripCode,
          seriesId,
          travelDate: `${candidate.date}T00:00:00.000Z`,
          departureTime: candidate.departureTime.toISOString(),
          arrivalTime: candidate.arrivalTime?.toISOString() ?? null,
          status: "SCHEDULED",
        }),
      );
    } catch (error) {
      skipped.push({
        date: candidate.date,
        tripCode: candidate.tripCode,
        reason:
          error instanceof Error ? error.message : "Unable to create trip",
      });
    }
  }
  await audit(
    context,
    "default",
    "RECURRING_TRIPS_GENERATED",
    "TripSeries",
    undefined,
    {
      branchId: input.branchId,
      created: created.length,
      skipped: skipped.length,
      startDate: input.startDate,
      endDate: input.endDate,
    },
  );
  return { created, skipped };
}
export async function updateTrip(
  context: AuthContext,
  id: string,
  input: Partial<{
    branchId: string;
    branchIds: string[];
    routeId: string;
    busId: string | null;
    driverId: string | null;
    capacity: number | null;
    itinerary: ItineraryInput[];
    prices: {
      kind: string;
      label: string;
      amount: number;
      amountType?: string;
      basis?: string;
      audience?: string | null;
      details?: string | null;
      busType?: string | null;
      seatType?: string | null;
      berthType?: string | null;
      isDefault?: boolean;
    }[];
    tripCode: string;
    travelDate: string;
    returnDate: string | null;
    durationDays: number | null;
    departureTime: string | null;
    arrivalTime: string | null;
    fare: number;
    status: TripStatus;
  }>,
) {
  const current = await ownedTrip(context, id);
  if (input.prices) {
    const categories = input.prices.filter((price) => price.kind === "PRICE");
    const discounts = input.prices.filter((price) => price.kind === "DISCOUNT");
    if (
      !categories.length ||
      categories.filter((price) => price.isDefault).length !== 1 ||
      categories.some(
        (price) =>
          !price.busType ||
          !["SLEEPER", "SEATER"].includes(price.seatType ?? "") ||
          (price.berthType &&
            (!["UPPER", "LOWER"].includes(price.berthType) ||
              price.seatType !== "SLEEPER")) ||
          price.amount <= 0 ||
          price.amountType === "PERCENTAGE",
      ) ||
      new Set(
        categories.map(
          (price) =>
            `${price.busType}:${price.seatType}:${price.berthType ?? ""}`,
        ),
      ).size !== categories.length ||
      discounts.some(invalidTripDiscount) ||
      new Set(discounts.map((price) => price.audience)).size !==
        discounts.length
    )
      fail(
        400,
        "INVALID_TOUR_PRICING",
        "Choose valid category fares, one default, and valid discounts",
      );
  }
  const merged = {
    branchId: input.branchId ?? current.branchId,
    routeId: input.routeId ?? current.routeId,
    busId: input.busId === undefined ? current.busId : input.busId,
    driverId: input.driverId === undefined ? current.driverId : input.driverId,
    capacity: input.capacity === undefined ? current.capacity : input.capacity,
    departureTime:
      input.departureTime === undefined
        ? (current.departureTime?.toISOString() ?? null)
        : input.departureTime,
    arrivalTime:
      input.arrivalTime === undefined
        ? (current.arrivalTime?.toISOString() ?? null)
        : input.arrivalTime,
    fare: input.fare ?? Number(current.fare),
  };
  const resources = await validateTripResources(context, merged, id);
  const branchIds = await validatedTripBranches(
    context,
    undefined,
    merged.branchId,
    input.branchIds ??
      (input.branchId && input.branchId !== current.branchId
        ? [input.branchId]
        : current.branchIds),
  );
  itineraryRows(
    input.itinerary ??
      current.itinerary.map((row) => ({
        ...row,
        arrivalTime: row.arrivalTime?.toISOString() ?? null,
        departureTime: row.departureTime?.toISOString() ?? null,
        visitDate: row.visitDate?.toISOString().slice(0, 10) ?? null,
      })),
    input.durationDays ?? current.durationDays,
  );
  const itinerary =
    input.itinerary === undefined
      ? undefined
      : itineraryRows(
          input.itinerary,
          input.durationDays ?? current.durationDays,
        );
  {
    const [booked, held] = await Promise.all([
      prisma.bookingPassenger.count({
        where: { booking: { tripId: id, status: "CONFIRMED" } },
      }),
      prisma.tourHold.aggregate({
        where: { tripId: id, expiresAt: { gt: new Date() } },
        _sum: { quantity: true },
      }),
    ]);
    if (
      merged.capacity != null &&
      booked + (held._sum.quantity ?? 0) > merged.capacity
    )
      fail(
        409,
        "CONFLICT",
        "Capacity cannot be lower than booked or held places",
      );
  }
  try {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Trip" WHERE id = ${id} FOR UPDATE`;
      const [booked, held] = await Promise.all([
        tx.bookingPassenger.count({
          where: { booking: { tripId: id, status: "CONFIRMED" } },
        }),
        tx.tourHold.aggregate({
          where: { tripId: id, expiresAt: { gt: new Date() } },
          _sum: { quantity: true },
        }),
      ]);
      if (
        merged.capacity != null &&
        booked + (held._sum.quantity ?? 0) > merged.capacity
      )
        fail(
          409,
          "CONFLICT",
          "Capacity cannot be lower than booked or held places",
        );
      if (itinerary)
        await tx.tripItineraryStop.deleteMany({ where: { tripId: id } });
      if (input.prices)
        await tx.tripPrice.deleteMany({ where: { tripId: id } });
      return tx.trip.update({
        where: { id },
        data: {
          branchId: input.branchId,
          branchIds,
          routeId: input.routeId,
          busId: input.busId,
          driverId: input.driverId,
          tripCode: input.tripCode,
          capacity: input.capacity,
          status: input.status,
          fare: input.fare,
          travelDate: input.travelDate ? new Date(input.travelDate) : undefined,
          returnDate:
            input.returnDate === undefined
              ? undefined
              : input.returnDate
                ? new Date(`${input.returnDate}T00:00:00.000Z`)
                : null,
          durationDays: input.durationDays,
          departureTime: resources.departure,
          arrivalTime: resources.arrival,
          ...(itinerary ? { itinerary: { create: itinerary } } : {}),
          ...(input.prices
            ? {
                prices: {
                  create: input.prices.map((price, sequence) => ({
                    ...price,
                    amountType: price.amountType ?? "FIXED",
                    basis: price.basis ?? "PERSON",
                    sequence,
                  })),
                },
              }
            : {}),
          ...(input.prices
            ? {
                fare:
                  input.prices.find(
                    (price) => price.kind === "PRICE" && price.isDefault,
                  )?.amount ??
                  input.fare ??
                  input.prices.find((price) => price.kind === "PRICE")
                    ?.amount ??
                  0,
              }
            : {}),
        },
        include: {
          itinerary: { orderBy: { sequence: "asc" } },
          prices: { orderBy: { sequence: "asc" } },
        },
      });
    });
    await audit(context, "default", "TRIP_UPDATED", "Trip", updated.id, {
      branchId: updated.branchId,
      tripCode: updated.tripCode,
    });
    return updated;
  } catch (error) {
    return handleUnique(error);
  }
}
export async function cancelTrip(context: AuthContext, id: string) {
  const current = await ownedTrip(context, id);
  const updated = await prisma.trip.update({
    where: { id },
    data: { status: "CANCELLED" },
  });
  await audit(context, "default", "TRIP_CANCELLED", "Trip", id, {
    branchId: current.branchId,
    tripCode: current.tripCode,
  });
  return updated;
}

export async function listTripDrafts(
  context: AuthContext,
  visibility: Visibility = "active",
) {
  return prisma.tripDraft.findMany({
    where: {
      ...visibilityWhere(visibility),
      ...(isAgencyOwner(context.role) ||
      context.role === "SUPER_ADMIN" ||
      context.role === "ADMIN"
        ? {}
        : { createdById: context.userId }),
    },
    orderBy: { updatedAt: "desc" },
  });
}
export async function getTripDraft(context: AuthContext, id: string) {
  const draft = await prisma.tripDraft.findUnique({ where: { id } });
  if (!draft || draft.deletedAt) fail(404, "NOT_FOUND", "Trip draft not found");
  const draftData = draft.data as { draft?: { branchId?: string } };
  const branchAccess =
    !isBranchScoped(context) ||
    (draft.createdById === context.userId &&
      (!draftData.draft?.branchId ||
        draftData.draft.branchId === context.branchId));
  if (
    !branchAccess ||
    (!isAgencyOwner(context.role) &&
      context.role !== "SUPER_ADMIN" &&
      context.role !== "ADMIN" &&
      draft.createdById !== context.userId)
  )
    fail(403, "FORBIDDEN", "You do not have access to this trip draft");
  return draft;
}
export async function saveTripDraft(
  context: AuthContext,
  input: { agencyId?: string; tripCode: string; data: Record<string, unknown> },
  id?: string,
) {
  if (id) {
    const draft = await getTripDraft(context, id);
    return prisma.tripDraft.update({
      where: { id: draft.id },
      data: {
        tripCode: input.tripCode,
        data: input.data as Prisma.InputJsonValue,
      },
    });
  }
  return prisma.tripDraft.create({
    data: {
      createdById: context.userId,
      tripCode: input.tripCode,
      data: input.data as Prisma.InputJsonValue,
    },
  });
}
export async function deleteTripDraft(context: AuthContext, id: string) {
  const draft = await getTripDraft(context, id);
  await prisma.tripDraft.update({
    where: { id: draft.id },
    data: deletionData(),
  });
  return { deleted: true };
}
export async function completeTripDraft(
  context: AuthContext,
  id: string,
  tripId: string,
) {
  await getTripDraft(context, id);
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, deletedAt: null },
  });
  if (!trip)
    fail(409, "TRIP_NOT_FOUND", "Save the trip before clearing its draft");
  await prisma.tripDraft.delete({ where: { id } });
  return { completed: true };
}
export async function restoreTripDraft(context: AuthContext, id: string) {
  const draft = await prisma.tripDraft.findFirst({
    where: {
      id,
      deletedAt: { not: null },
      purgedAt: null,
      purgeAt: { gt: new Date() },
      ...(isAgencyOwner(context.role) ||
      context.role === "SUPER_ADMIN" ||
      context.role === "ADMIN"
        ? {}
        : { createdById: context.userId }),
    },
  });
  if (!draft) fail(404, "NOT_FOUND", "Deleted draft is unavailable");
  return prisma.tripDraft.update({ where: { id }, data: restoreData() });
}
