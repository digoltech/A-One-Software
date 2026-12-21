import { createHash, randomBytes } from "node:crypto";
import { Prisma, RecordStatus } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { hashPassword } from "./auth.service.js";
import type { AuthContext } from "../types/auth.js";
import { environment } from "../config/env.js";
import { isBranchScoped } from "../middleware/tenant-policy.js";
import { sendTeamInvitation, sendTeamWelcome } from "./email.service.js";
import { standardRoleNames } from "@traos/shared/team-access";
import {
  assertTeamManager,
  assertManagedMember,
  assertAssignableRole,
  assertActiveBranch,
  protectLastOwner,
  teamError,
} from "./team-policy.js";
import {
  deletionData,
  restoreData,
  visibilityWhere,
  type Visibility,
} from "./soft-delete.service.js";
import { recordAttribution } from "./record-attribution.service.js";
import { appCache } from "../utils/in-memory-cache.js";
import { queueUserNotice } from "./notifications.service.js";

export type AgencyQuery = {
  visibility?: Visibility;
  page?: number;
  limit?: number;
  search?: string;
  status?: RecordStatus | "ALL";
  sortBy?: "name" | "createdAt" | "updatedAt";
  sortOrder?: "asc" | "desc";
};

export function normalizeStatus(
  value: string | undefined,
): RecordStatus | "ALL" | undefined {
  if (!value || value === "ALL") return value === "ALL" ? "ALL" : undefined;
  if (value === "ACTIVE" || value === "INACTIVE") return value as RecordStatus;
  return undefined;
}

export function canManageAgency(
  context: AuthContext,
  _agencyId?: string | null,
) {
  void _agencyId;
  return ["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"].includes(context.role);
}

export function canManageBranch(
  context: AuthContext,
  _agencyId: string | null,
  branchId: string | null,
) {
  void _agencyId;
  if (["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"].includes(context.role))
    return true;
  if (!isBranchScoped(context)) return true;
  if (!branchId) return false;
  return (
    context.branchId === branchId ||
    Boolean(context.branchIds?.includes(branchId))
  );
}

function ensureAgencyAccess(context: AuthContext, agencyId?: string | null) {
  if (!canManageAgency(context, agencyId)) {
    const error = new Error(
      "You do not have administrative access",
    ) as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }
}

function ensureBranchAccess(
  context: AuthContext,
  agencyId: string | null,
  branchId: string | null,
  branchIds: string[] = [],
) {
  if (
    !canManageBranch(context, agencyId, branchId) &&
    !branchIds.some((id) => canManageBranch(context, agencyId, id))
  ) {
    const error = new Error(
      "You do not have access to this branch",
    ) as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }
}

function recordManagementAudit(
  context: AuthContext,
  _agencyId: string,
  action: string,
  entityType: string,
  entityId: string,
  details: Prisma.InputJsonValue = {},
  branchId?: string | null,
) {
  return prisma.auditLog.create({
    data: {
      actorId: context.userId,
      branchId: branchId ?? undefined,
      action,
      entityType,
      entityId,
      details,
    },
  });
}

function parseListResponse<T>(
  items: T[],
  page: number,
  limit: number,
  total: number,
) {
  return {
    data: items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getDashboardSummary(_context: AuthContext) {
  void _context;
  const [
    totalBranches,
    totalAgents,
    totalBuses,
    totalDrivers,
    totalRoutes,
    totalTrips,
  ] = await Promise.all([
    prisma.branch.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { role: { code: "AGENT" }, deletedAt: null } }),
    prisma.bus.count({ where: { deletedAt: null } }),
    prisma.driver.count({ where: { deletedAt: null } }),
    prisma.route.count({ where: { deletedAt: null } }),
    prisma.trip.count({ where: { deletedAt: null } }),
  ]);

  return {
    success: true,
    data: {
      totalAgencies: 1,
      activeAgencies: 1,
      totalBranches,
      totalAgents,
      totalBuses,
      totalDrivers,
      totalRoutes,
      totalTrips,
    },
  };
}

export async function listAgencies(context: AuthContext, query: AgencyQuery) {
  ensureAgencyAccess(context);
  const [profile, branchCount, agentCount] = await Promise.all([
    prisma.companyProfile.findUnique({ where: { id: "default" } }),
    prisma.branch.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { deletedAt: null } }),
  ]);

  const p = profile ?? {
    id: "default",
    name: "A-One",
    email: null,
    phone: null,
    address: null,
    city: null,
    state: null,
    country: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const agencyItem = {
    id: p.id,
    name: p.name,
    slug: "a-one",
    email: p.email,
    phone: p.phone,
    address: p.address,
    city: p.city,
    state: p.state,
    country: p.country,
    status: RecordStatus.ACTIVE,
    deletedAt: null,
    purgeAt: null,
    branchCount,
    agentCount,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };

  return parseListResponse([agencyItem], query.page ?? 1, query.limit ?? 20, 1);
}

export async function getAgency(context: AuthContext, _agencyId: string) {
  void _agencyId;
  ensureAgencyAccess(context);
  const [profile, branchCount, agentCount] = await Promise.all([
    prisma.companyProfile.findUnique({ where: { id: "default" } }),
    prisma.branch.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { deletedAt: null } }),
  ]);
  const p = profile ?? {
    id: "default",
    name: "A-One",
    email: null,
    phone: null,
    address: null,
    city: null,
    state: null,
    country: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  return {
    ...p,
    slug: "a-one",
    status: RecordStatus.ACTIVE,
    agentCount,
    branchCount,
  };
}

export async function createAgency(
  context: AuthContext,
  data: {
    name: string;
    slug?: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
    status?: RecordStatus;
  },
) {
  ensureAgencyAccess(context);
  return prisma.companyProfile.upsert({
    where: { id: "default" },
    update: {
      name: data.name?.trim() || "A-One",
      email: data.email?.trim() || null,
      phone: data.phone?.trim() || null,
      address: data.address?.trim() || null,
      city: data.city?.trim() || null,
      state: data.state?.trim() || null,
      country: data.country?.trim() || null,
    },
    create: {
      id: "default",
      name: data.name?.trim() || "A-One",
      email: data.email?.trim() || null,
      phone: data.phone?.trim() || null,
      address: data.address?.trim() || null,
      city: data.city?.trim() || null,
      state: data.state?.trim() || null,
      country: data.country?.trim() || null,
    },
  });
}

export async function updateAgency(
  context: AuthContext,
  _agencyId: string,
  data: Partial<{
    name: string;
    slug: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    status: RecordStatus;
  }>,
) {
  ensureAgencyAccess(context);
  return prisma.companyProfile.upsert({
    where: { id: "default" },
    update: {
      ...(data.name !== undefined ? { name: data.name.trim() } : {}),
      ...(data.email !== undefined
        ? { email: data.email?.trim() || null }
        : {}),
      ...(data.phone !== undefined
        ? { phone: data.phone?.trim() || null }
        : {}),
      ...(data.address !== undefined
        ? { address: data.address?.trim() || null }
        : {}),
      ...(data.city !== undefined ? { city: data.city?.trim() || null } : {}),
      ...(data.state !== undefined
        ? { state: data.state?.trim() || null }
        : {}),
      ...(data.country !== undefined
        ? { country: data.country?.trim() || null }
        : {}),
    },
    create: {
      id: "default",
      name: data.name?.trim() || "A-One",
      email: data.email?.trim() || null,
      phone: data.phone?.trim() || null,
      address: data.address?.trim() || null,
      city: data.city?.trim() || null,
      state: data.state?.trim() || null,
      country: data.country?.trim() || null,
    },
  });
}

export async function deactivateAgency(
  _context: AuthContext,
  _agencyId: string,
) {
  void _context;
  void _agencyId;
  teamError(
    "Cannot deactivate the master company profile in standalone mode",
    400,
  );
}

export async function listBranches(
  context: AuthContext,
  _agencyId: string,
  query: {
    visibility?: Visibility;
    page?: number;
    limit?: number;
    search?: string;
    city?: string;
    sortBy?: string;
    sortDirection?: "asc" | "desc";
    branchStatus?: RecordStatus | "ALL";
    status?: RecordStatus | "ALL";
  },
) {
  void _agencyId;
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 20);
  const search = (query.search ?? "").trim();
  const status = normalizeStatus(
    (query.branchStatus ?? query.status) as string | undefined,
  );
  const searchClause: Prisma.BranchWhereInput = search
    ? {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { code: { contains: search, mode: "insensitive" } },
          { city: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
        ],
      }
    : {};

  const where: Prisma.BranchWhereInput = {
    ...visibilityWhere(query.visibility),
    ...(isBranchScoped(context)
      ? {
          id: {
            in: context.branchIds?.length
              ? context.branchIds
              : [context.branchId ?? "__missing__"],
          },
        }
      : {}),
    ...(status && status !== "ALL" ? { status } : {}),
    ...(query.city?.trim()
      ? { city: { contains: query.city.trim(), mode: "insensitive" } }
      : {}),
    ...searchClause,
  };

  const dir: Prisma.SortOrder = query.sortDirection === "asc" ? "asc" : "desc";
  const orderBy: Prisma.BranchOrderByWithRelationInput[] =
    query.sortBy === "name"
      ? [{ name: dir }]
      : query.sortBy === "code"
        ? [{ code: dir }]
        : query.sortBy === "city"
          ? [{ city: dir }, { name: "asc" }]
          : query.sortBy === "team"
            ? [{ users: { _count: dir } }, { name: "asc" }]
            : query.sortBy === "status"
              ? [{ status: dir }, { name: "asc" }]
              : [{ updatedAt: "desc" }];

  const [total, branches] = await Promise.all([
    prisma.branch.count({ where }),
    prisma.branch.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy,
      include: {
        _count: { select: { users: true } },
        users: {
          where: { status: "ACTIVE", role: { code: "BRANCH_ADMIN" } },
          select: { id: true, firstName: true, lastName: true },
        },
      },
    }),
  ]);

  const attributedBranches = await recordAttribution(
    "Branch",
    branches.map((branch) => ({
      ...branch,
      branchId: branch.id,
      agentCount: branch._count.users,
      branchAdmins: branch.users,
    })),
  );

  return parseListResponse(attributedBranches, page, limit, total);
}

export async function getBranch(context: AuthContext, branchId: string) {
  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
    include: {
      _count: { select: { users: true } },
      users: {
        where: { status: "ACTIVE", role: { code: "BRANCH_ADMIN" } },
        select: { id: true, firstName: true, lastName: true },
      },
    },
  });
  if (!branch) {
    const error = new Error("Branch not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  ensureBranchAccess(context, "default", branch.id);
  return branch;
}

export async function createBranch(
  context: AuthContext,
  _agencyId: string,
  data: {
    name: string;
    code: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
    status?: RecordStatus;
  },
) {
  if (!["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"].includes(context.role))
    teamError("Only administrators can manage branches");
  if (isBranchScoped(context)) {
    const error = new Error(
      "Branch-scoped users cannot create branches",
    ) as Error & { statusCode?: number; code?: string };
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }

  const name = data.name?.trim();
  const code = data.code?.trim();
  if (!name || !code) {
    const error = new Error("Branch name and code are required") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 400;
    error.code = "INVALID_REQUEST";
    throw error;
  }

  try {
    const created = await prisma.branch.create({
      data: {
        name,
        code: code.toUpperCase(),
        email: data.email?.trim() || null,
        phone: data.phone?.trim() || null,
        address: data.address?.trim() || null,
        city: data.city?.trim() || null,
        state: data.state?.trim() || null,
        country: data.country?.trim() || null,
        status: data.status ?? RecordStatus.ACTIVE,
      },
    });
    await recordManagementAudit(
      context,
      "default",
      "BRANCH_CREATED",
      "Branch",
      created.id,
      { code: created.code, name: created.name },
    );
    try {
      const admins = await prisma.user.findMany({
        where: {
          status: RecordStatus.ACTIVE,
          deletedAt: null,
          role: {
            code: { in: ["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"] },
            deletedAt: null,
          },
        },
        select: { id: true },
      });
      const actorName =
        [context.firstName, context.lastName]
          .filter(Boolean)
          .join(" ")
          .trim() || context.email;
      const location = [created.city, created.state].filter(Boolean).join(", ");
      const message = `Branch "${created.name}" (${created.code}) was created${location ? ` in ${location}` : ""} by ${actorName}.`;
      for (const admin of admins) {
        await queueUserNotice(prisma, {
          key: `branch-created:${created.id}`,
          userId: admin.id,
          branchId: created.id,
          category: "team",
          subject: `New branch created: ${created.name}`,
          message,
          targetPath: `/dashboard/branches/${created.id}`,
        });
      }
    } catch (notifyError) {
      console.error("Failed to notify admins of new branch", notifyError);
    }
    return created;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const duplicate = new Error("Branch code already exists") as Error & {
        statusCode?: number;
        code?: string;
      };
      duplicate.statusCode = 409;
      duplicate.code = "CONFLICT";
      throw duplicate;
    }
    throw error;
  }
}

export async function updateBranch(
  context: AuthContext,
  branchId: string,
  data: Partial<{
    name: string;
    code: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    status: RecordStatus;
  }>,
) {
  if (!["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"].includes(context.role))
    teamError("Only administrators can manage branches");
  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!branch) {
    const error = new Error("Branch not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  ensureBranchAccess(context, "default", branch.id);

  const nextData: Prisma.BranchUpdateInput = {};
  if (data.name !== undefined) nextData.name = data.name.trim();
  if (data.code !== undefined) nextData.code = data.code.trim().toUpperCase();
  if (data.email !== undefined) nextData.email = data.email ?? null;
  if (data.phone !== undefined) nextData.phone = data.phone ?? null;
  if (data.address !== undefined) nextData.address = data.address ?? null;
  if (data.city !== undefined) nextData.city = data.city ?? null;
  if (data.state !== undefined) nextData.state = data.state ?? null;
  if (data.country !== undefined) nextData.country = data.country ?? null;
  if (data.status !== undefined) nextData.status = data.status;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (data.status === RecordStatus.INACTIVE)
        await reassignOrGuardActiveOwners(tx, branchId);
      const result = await tx.branch.update({
        where: { id: branchId },
        data: nextData,
      });
      if (data.status === RecordStatus.INACTIVE)
        await tx.session.updateMany({
          where: { user: { branchId }, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      return result;
    });
    appCache.delete(`branch:${branchId}`);
    await recordManagementAudit(
      context,
      "default",
      "BRANCH_UPDATED",
      "Branch",
      branchId,
      { changedFields: Object.keys(data) },
      branchId,
    );
    return updated;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const duplicate = new Error("Branch code already exists") as Error & {
        statusCode?: number;
        code?: string;
      };
      duplicate.statusCode = 409;
      duplicate.code = "CONFLICT";
      throw duplicate;
    }
    throw error;
  }
}

export async function deactivateBranch(context: AuthContext, branchId: string) {
  if (!["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"].includes(context.role))
    teamError("Only administrators can manage branches");
  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!branch) {
    const error = new Error("Branch not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  ensureBranchAccess(context, "default", branch.id);
  const updated = await prisma.$transaction(async (tx) => {
    await reassignOrGuardActiveOwners(tx, branchId);
    const result = await tx.branch.update({
      where: { id: branchId },
      data: { status: RecordStatus.INACTIVE },
    });
    await tx.session.updateMany({
      where: { user: { branchId }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result;
  });
  appCache.delete(`branch:${branchId}`);
  await recordManagementAudit(
    context,
    "default",
    "BRANCH_DEACTIVATED",
    "Branch",
    branchId,
    {},
    branchId,
  );
  return updated;
}

export async function listAgents(
  context: AuthContext,
  _agencyId: string,
  query: {
    visibility?: Visibility;
    page?: number;
    limit?: number;
    search?: string;
    branchId?: string;
    roleId?: string;
    inviteStatus?: "ACTIVE" | "INVITED" | "INACTIVE";
    sortBy?: string;
    sortDirection?: "asc" | "desc";
    status?: RecordStatus | "ALL";
  },
) {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 20);
  const searchTokens = (query.search ?? "").trim().split(/\s+/).filter(Boolean);
  const status = normalizeStatus(query.status as string | undefined);
  const branchId = query.branchId?.trim() || undefined;
  const roleId = query.roleId?.trim() || undefined;

  const allowedBranchIds = isBranchScoped(context)
    ? context.branchIds?.length
      ? context.branchIds
      : context.branchId
        ? [context.branchId]
        : []
    : [];

  if (
    isBranchScoped(context) &&
    branchId &&
    !allowedBranchIds.includes(branchId)
  ) {
    const error = new Error(
      "You do not have permission to view members of this branch",
    ) as Error & { statusCode?: number; code?: string };
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }

  const where: Prisma.UserWhereInput = {
    ...visibilityWhere(query.visibility),
    role:
      context.role === "BRANCH_ADMIN"
        ? { code: "AGENT" }
        : {
            OR: [
              {
                code: {
                  in: ["AGENT", "BRANCH_ADMIN", "ADMIN", "AGENCY_ADMIN"],
                },
              },
              { isSystem: false },
            ],
          },
    ...(status && status !== "ALL" ? { status } : {}),
    ...(query.inviteStatus === "INACTIVE"
      ? { status: RecordStatus.INACTIVE }
      : query.inviteStatus === "INVITED"
        ? {
            status: RecordStatus.ACTIVE,
            receivedInvitation: { is: { acceptedAt: null } },
          }
        : query.inviteStatus === "ACTIVE"
          ? {
              status: RecordStatus.ACTIVE,
              OR: [
                { receivedInvitation: { is: null } },
                { receivedInvitation: { is: { acceptedAt: { not: null } } } },
              ],
            }
          : {}),
    ...(roleId ? { roleId } : {}),
    ...(branchId
      ? { AND: [{ OR: [{ branchId }, { branchIds: { has: branchId } }] }] }
      : isBranchScoped(context)
        ? {
            AND: [
              {
                OR: [
                  { branchId: { in: allowedBranchIds } },
                  { branchIds: { hasSome: allowedBranchIds } },
                ],
              },
            ],
          }
        : {}),
    ...(searchTokens.length
      ? {
          AND: searchTokens.map((token) => ({
            OR: [
              { firstName: { contains: token, mode: "insensitive" as const } },
              { lastName: { contains: token, mode: "insensitive" as const } },
              { email: { contains: token, mode: "insensitive" as const } },
              { phone: { contains: token, mode: "insensitive" as const } },
            ],
          })),
        }
      : {}),
  };

  const dir: Prisma.SortOrder = query.sortDirection === "asc" ? "asc" : "desc";
  const orderBy: Prisma.UserOrderByWithRelationInput[] =
    query.sortBy === "name"
      ? [{ firstName: dir }, { lastName: dir }]
      : query.sortBy === "role"
        ? [{ role: { name: dir } }, { firstName: "asc" }]
        : query.sortBy === "branch"
          ? [{ branch: { name: dir } }, { firstName: "asc" }]
          : query.sortBy === "status"
            ? [{ status: dir }, { firstName: "asc" }]
            : [{ updatedAt: "desc" }];

  const [total, agents, allBranches] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy,
      include: {
        branch: true,
        role: true,
        receivedInvitation: { select: { acceptedAt: true } },
      },
    }),
    prisma.branch.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true },
    }),
  ]);
  const branchNameById = new Map(allBranches.map((b) => [b.id, b.name]));

  const mapped = agents.map((agent) => {
    const resolvedBranchNames = [
      ...new Set(
        (agent.branchIds?.length
          ? agent.branchIds
          : agent.branchId
            ? [agent.branchId]
            : []
        )
          .map((id) => branchNameById.get(id))
          .filter((name): name is string => Boolean(name)),
      ),
    ];
    return {
      id: agent.id,
      firstName: agent.firstName,
      lastName: agent.lastName,
      email: agent.email,
      phone: agent.phone,
      status: agent.status,
      invited: Boolean(
        agent.status === "ACTIVE" &&
        agent.receivedInvitation &&
        !agent.receivedInvitation.acceptedAt,
      ),
      deletedAt: agent.deletedAt,
      purgeAt: agent.purgeAt,
      agencyId: "default",
      branchId: agent.branchId,
      branchIds: agent.branchIds,
      branchName: agent.branch?.name ?? null,
      branchNames: resolvedBranchNames,
      agencyName: "A-One",
      createdAt: agent.createdAt,
      updatedAt: agent.updatedAt,
      roleId: agent.roleId,
      roleName: standardRoleNames[agent.role.code] ?? agent.role.name,
      roleCode: agent.role.code,
    };
  });
  const rows = await recordAttribution("User", mapped);

  return parseListResponse(rows, page, limit, total);
}

export async function getAgent(context: AuthContext, agentId: string) {
  const agent = await prisma.user.findUnique({
    where: { id: agentId },
    include: {
      branch: true,
      personalDetails: true,
      role: { include: { permissions: { include: { permission: true } } } },
      receivedInvitation: { select: { acceptedAt: true } },
      sessions: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
  });
  if (!agent) {
    const error = new Error("Agent not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  ensureBranchAccess(context, "default", agent.branchId, agent.branchIds);
  assertManagedMember(context, agent, false);
  const { sessions, receivedInvitation, ...cleanAgent } = agent;
  return {
    ...cleanAgent,
    agencyId: "default",
    passwordHash: undefined,
    lastLoginAt: sessions?.[0]?.createdAt ?? null,
    invited: Boolean(
      agent.status === "ACTIVE" &&
      receivedInvitation &&
      !receivedInvitation.acceptedAt,
    ),
    role: {
      ...agent.role,
      name: standardRoleNames[agent.role.code] ?? agent.role.name,
    },
  };
}

export async function getAgentPerformance(
  context: AuthContext,
  agentId: string,
) {
  assertTeamManager(context);
  const agent = await prisma.user.findUnique({
    where: { id: agentId },
    select: { id: true, branchId: true, branchIds: true },
  });
  if (!agent) {
    const error = new Error("Agent not found") as Error & {
      statusCode?: number;
    };
    error.statusCode = 404;
    throw error;
  }
  if (isBranchScoped(context)) {
    const allowed = context.branchIds?.length
      ? context.branchIds
      : context.branchId
        ? [context.branchId]
        : [];
    if (agent.branchId && !allowed.includes(agent.branchId)) {
      const error = new Error("Forbidden") as Error & { statusCode?: number };
      error.statusCode = 403;
      throw error;
    }
  }

  const bookings = await prisma.booking.findMany({
    where: {
      bookedById: agentId,
    },
    select: {
      id: true,
      pnr: true,
      status: true,
      totalAmount: true,
      commissionAmount: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const totalBookings = bookings.length;
  const confirmedBookings = bookings.filter((b) => b.status === "CONFIRMED");
  const cancelledBookings = bookings.filter((b) => b.status === "CANCELLED");

  const totalBookingValue = confirmedBookings.reduce(
    (sum, b) => sum + Number(b.totalAmount || 0),
    0,
  );
  const totalCommission = confirmedBookings.reduce(
    (sum, b) => sum + Number(b.commissionAmount || 0),
    0,
  );
  const cancellationRate =
    totalBookings > 0 ? (cancelledBookings.length / totalBookings) * 100 : 0;
  const averageBookingValue =
    confirmedBookings.length > 0
      ? totalBookingValue / confirmedBookings.length
      : 0;

  const monthlyMap = new Map<
    string,
    { month: string; bookings: number; value: number; commission: number }
  >();
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1),
    );
    const key = d.toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    monthlyMap.set(key, { month: key, bookings: 0, value: 0, commission: 0 });
  }

  for (const b of confirmedBookings) {
    const date = new Date(b.createdAt);
    const key = date.toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    if (monthlyMap.has(key)) {
      const item = monthlyMap.get(key)!;
      item.bookings += 1;
      item.value += Number(b.totalAmount || 0);
      item.commission += Number(b.commissionAmount || 0);
    }
  }

  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );
  const thisMonthConfirmed = confirmedBookings.filter(
    (b) => new Date(b.createdAt) >= monthStart,
  );
  const thisMonthBookings = bookings.filter(
    (b) => new Date(b.createdAt) >= monthStart,
  ).length;
  const thisMonthSales = thisMonthConfirmed.reduce(
    (sum, b) => sum + Number(b.totalAmount || 0),
    0,
  );
  const cancelRequestsSent = prisma.cancellationRequest?.count
    ? await prisma.cancellationRequest.count({
        where: {
          requestedBy: agentId,
          createdAt: { gte: monthStart },
        },
      })
    : 0;

  return {
    totalBookings,
    confirmedBookings: confirmedBookings.length,
    cancelledBookings: cancelledBookings.length,
    totalBookingValue,
    totalCommission,
    cancellationRate,
    averageBookingValue,
    thisMonthBookings,
    thisMonthSales,
    cancelRequestsSent,
    monthly: Array.from(monthlyMap.values()),
  };
}

export async function createAgent(
  context: AuthContext,
  _agencyId: string,
  data: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string | null;
    branchId?: string | null;
    branchIds?: string[];
    password?: string;
    status?: RecordStatus;
    roleId?: string;
  },
) {
  assertTeamManager(context);
  if (!data.firstName?.trim() || !data.email?.trim()) {
    const error = new Error("Employee name and email are required") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 400;
    error.code = "INVALID_REQUEST";
    throw error;
  }

  if (isBranchScoped(context)) {
    const allowedBranchIds = context.branchIds?.length
      ? context.branchIds
      : context.branchId
        ? [context.branchId]
        : [];
    if (!allowedBranchIds.length) {
      const error = new Error(
        "Your account is not assigned to a branch",
      ) as Error & { statusCode?: number; code?: string };
      error.statusCode = 403;
      error.code = "FORBIDDEN";
      throw error;
    }
    if (data.branchId && !allowedBranchIds.includes(data.branchId)) {
      const error = new Error(
        "You can only assign agents to your branches",
      ) as Error & { statusCode?: number; code?: string };
      error.statusCode = 403;
      error.code = "FORBIDDEN";
      throw error;
    }
    if (
      data.branchIds?.some((branchId) => !allowedBranchIds.includes(branchId))
    )
      teamError("You can only assign agents to your branches", 403);
    data.branchId = data.branchId ?? context.branchId;
    data.branchIds = data.branchIds ?? (data.branchId ? [data.branchId] : []);
  }
  const branchIds = [
    ...new Set(data.branchIds ?? (data.branchId ? [data.branchId] : [])),
  ];
  if (data.branchId && !branchIds.includes(data.branchId))
    teamError("Include the primary branch in the selected branches", 400);
  await Promise.all(
    branchIds.map((branchId) => assertActiveBranch("default", branchId)),
  );

  const role = data.roleId
    ? await prisma.role.findFirst({
        where: {
          id: data.roleId,
          deletedAt: null,
          OR: [
            {
              code: { in: ["AGENT", "BRANCH_ADMIN", "ADMIN", "AGENCY_ADMIN"] },
            },
            { isSystem: false },
          ],
        },
      })
    : await prisma.role.findUnique({ where: { code: "AGENT" } });
  if (!role) {
    const error = new Error("Employee role is not configured") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 500;
    error.code = "INTERNAL_SERVER_ERROR";
    throw error;
  }
  assertAssignableRole(context, role, "default");
  await assertActiveBranch("default", data.branchId);

  const email = data.email.trim().toLowerCase();
  const hasExplicitPassword = Boolean(data.password?.trim());
  const password = data.password?.trim() || randomBytes(24).toString("hex");
  const passwordHash = await hashPassword(password);

  try {
    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true, deletedAt: true },
    });
    if (existingUser && existingUser.deletedAt) {
      await prisma.user.update({
        where: { id: existingUser.id },
        data: { email: `${email}.deleted.${existingUser.id}` },
      });
    }
    const user = await prisma.user.create({
      data: {
        branchId: data.branchId ?? null,
        branchIds,
        roleId: role.id,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        email,
        phone: data.phone?.trim() || null,
        passwordHash,
        onboardingCompleted: true,
        status: data.status ?? RecordStatus.ACTIVE,
      },
      include: { role: true, branch: true },
    });
    await recordManagementAudit(
      context,
      "default",
      "USER_CREATED",
      "User",
      user.id,
      { roleId: role.id },
      user.branchId,
    );
    if (!hasExplicitPassword) {
      const token = randomBytes(32).toString("hex");
      await prisma.invitation.create({
        data: {
          userId: user.id,
          branchId: data.branchId ?? null,
          roleId: role.id,
          invitedById: context.userId,
          email,
          firstName: user.firstName,
          lastName: user.lastName,
          tokenHash: createHash("sha256").update(token).digest("hex"),
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });
      void sendTeamInvitation({
        email,
        firstName: user.firstName,
        inviterName: `${context.firstName} ${context.lastName}`,
        agencyName: "A-One",
        invitationUrl: `${environment.WEB_URL}/auth/invite/${encodeURIComponent(token)}`,
      }).catch((error) => console.error("Team invitation email failed", error));
    } else {
      void sendTeamWelcome({
        email,
        firstName: user.firstName,
        inviterName: `${context.firstName} ${context.lastName}`,
        agencyName: "A-One",
        loginUrl: `${environment.WEB_URL}/auth/login`,
      }).catch((error) => console.error("Team welcome email failed", error));
    }
    return {
      ...user,
      agencyId: "default",
      agency: { name: "A-One" },
      passwordHash: undefined,
      invitationSent: !hasExplicitPassword,
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const duplicate = new Error("This team email already exists") as Error & {
        statusCode?: number;
        code?: string;
      };
      duplicate.statusCode = 409;
      duplicate.code = "CONFLICT";
      throw duplicate;
    }
    throw error;
  }
}

export async function updateAgent(
  context: AuthContext,
  agentId: string,
  data: Partial<{
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    branchId: string | null;
    branchIds: string[];
    status: RecordStatus;
    roleId: string;
  }>,
) {
  const agent = await prisma.user.findUnique({
    where: { id: agentId },
    include: { branch: true, role: true },
  });
  if (!agent) {
    const error = new Error("Agent not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  ensureBranchAccess(context, "default", agent.branchId, agent.branchIds);
  assertManagedMember(context, agent);

  if (data.email && data.email.trim().toLowerCase() !== agent.email) {
    const existing = await prisma.user.findUnique({
      where: { email: data.email.trim().toLowerCase() },
      select: { id: true },
    });
    if (existing && existing.id !== agentId) {
      const error = new Error(
        "This email address is already in use",
      ) as Error & { statusCode?: number; code?: string };
      error.statusCode = 409;
      error.code = "CONFLICT";
      throw error;
    }
  }

  if (isBranchScoped(context)) {
    const allowedBranchIds = context.branchIds?.length
      ? context.branchIds
      : context.branchId
        ? [context.branchId]
        : [];
    if (
      data.branchId !== undefined &&
      data.branchId !== null &&
      !allowedBranchIds.includes(data.branchId)
    )
      teamError("You can only assign agents to your branches", 403);
    if (
      data.branchIds?.some((branchId) => !allowedBranchIds.includes(branchId))
    )
      teamError("You can only assign agents to your branches", 403);
    if (
      (data.branchId !== undefined || data.branchIds !== undefined) &&
      agent.branchIds.some((branchId) => !allowedBranchIds.includes(branchId))
    )
      teamError(
        "An administrator must change this member's branch assignment",
        403,
      );
  }

  let roleId: string | undefined;
  if (data.roleId) {
    const role = await prisma.role.findFirst({
      where: {
        id: data.roleId,
        deletedAt: null,
        OR: [
          { code: { in: ["AGENT", "BRANCH_ADMIN", "ADMIN", "AGENCY_ADMIN"] } },
          { isSystem: false },
        ],
      },
    });
    if (!role) {
      const error = new Error(
        "Role does not belong to this system",
      ) as Error & { statusCode?: number; code?: string };
      error.statusCode = 400;
      error.code = "INVALID_REQUEST";
      throw error;
    }
    assertAssignableRole(context, role, "default");
    roleId = role.id;
  }

  const nextRole = roleId
    ? await prisma.role.findUniqueOrThrow({ where: { id: roleId } })
    : agent.role;
  if (nextRole.deletedAt)
    teamError("Restore the role before assigning it", 409);
  const nextBranchId =
    data.branchId !== undefined ? data.branchId : agent.branchId;
  const branchIds = [
    ...new Set(
      data.branchIds ??
        (data.branchId !== undefined
          ? nextBranchId
            ? [nextBranchId]
            : []
          : agent.branchIds),
    ),
  ];
  if (nextBranchId && !branchIds.includes(nextBranchId))
    teamError("Include the primary branch in the selected branches", 400);
  if (data.branchId !== undefined || data.branchIds !== undefined)
    await Promise.all(
      branchIds.map((branchId) => assertActiveBranch("default", branchId)),
    );
  if (
    nextRole.isSystem ||
    nextRole.scope === "BRANCH" ||
    data.branchId !== undefined
  )
    await assertActiveBranch(
      "default",
      data.branchId !== undefined ? data.branchId : agent.branchId,
    );

  const updated = await prisma.$transaction(async (tx) => {
    const liveMember = await tx.user.findUniqueOrThrow({
      where: { id: agentId },
      include: { role: true },
    });
    assertManagedMember(context, liveMember);
    await protectLastOwner(tx, "default", agentId, {
      roleCode: nextRole.code,
      status: data.status,
    });
    const result = await tx.user.update({
      where: { id: agentId },
      data: {
        ...(data.firstName !== undefined
          ? { firstName: data.firstName.trim() }
          : {}),
        ...(data.lastName !== undefined
          ? { lastName: data.lastName.trim() }
          : {}),
        ...(data.email !== undefined &&
        data.email.trim().toLowerCase() !== agent.email
          ? { email: data.email.trim().toLowerCase(), emailVerifiedAt: null }
          : {}),
        ...(data.phone !== undefined
          ? { phone: data.phone?.trim() || null }
          : {}),
        ...(data.branchId !== undefined
          ? { branchId: data.branchId ?? null }
          : {}),
        ...(data.branchIds !== undefined || data.branchId !== undefined
          ? { branchIds }
          : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(roleId ? { roleId } : {}),
      },
      include: { branch: true, role: true },
    });
    if (
      roleId ||
      data.branchId !== undefined ||
      data.branchIds !== undefined ||
      data.status !== undefined ||
      (data.email !== undefined &&
        data.email.trim().toLowerCase() !== agent.email)
    ) {
      await tx.session.updateMany({
        where: { userId: agentId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.invitation.updateMany({
        where: { userId: agentId, acceptedAt: null },
        data: { roleId: result.roleId, branchId: result.branchId },
      });
    }
    return result;
  });
  if (roleId) {
    await recordManagementAudit(
      context,
      "default",
      "USER_ROLE_ASSIGNED",
      "User",
      updated.id,
      { roleId },
      updated.branchId,
    );
  }
  const changedFields = Object.keys(data).filter((key) => key !== "roleId");
  if (changedFields.length)
    await recordManagementAudit(
      context,
      "default",
      "USER_UPDATED",
      "User",
      updated.id,
      { changedFields },
      updated.branchId,
    );
  return {
    ...updated,
    agencyId: "default",
    agency: { name: "A-One" },
    passwordHash: undefined,
  };
}

export async function deactivateAgent(context: AuthContext, agentId: string) {
  const agent = await prisma.user.findUnique({
    where: { id: agentId },
    include: { role: true },
  });
  if (!agent) {
    const error = new Error("Agent not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  ensureBranchAccess(context, "default", agent.branchId, agent.branchIds);
  assertManagedMember(context, agent);
  const updated = await prisma.$transaction(async (tx) => {
    const liveMember = await tx.user.findUniqueOrThrow({
      where: { id: agentId },
      include: { role: true },
    });
    assertManagedMember(context, liveMember);
    await protectLastOwner(tx, "default", agentId, {
      status: "INACTIVE",
    });
    const result = await tx.user.update({
      where: { id: agentId },
      data: { status: RecordStatus.INACTIVE },
    });
    await tx.session.updateMany({
      where: { userId: agentId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result;
  });
  await recordManagementAudit(
    context,
    "default",
    "USER_DEACTIVATED",
    "User",
    agentId,
    {},
    agent.branchId,
  );
  return {
    ...updated,
    agencyId: "default",
    agency: { name: "A-One" },
    passwordHash: undefined,
  };
}

export const agencyListSchema = { page: 1, limit: 20 } as const;

export type ManagementDeletionResource = "agencies" | "branches" | "agents";

export async function deleteManagementRecord(
  context: AuthContext,
  resource: ManagementDeletionResource,
  id: string,
) {
  const result = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const deletion = deletionData(now);
    if (resource === "agencies") {
      teamError(
        "The master company profile cannot be deleted in standalone mode",
        400,
      );
    }
    const branch =
      resource === "branches"
        ? await tx.branch.findFirst({ where: { id, deletedAt: null } })
        : null;
    const member =
      resource === "agents"
        ? await tx.user.findFirst({
            where: { id, deletedAt: null },
            include: { role: true },
          })
        : null;
    if (!branch && !member) teamError("Record not found", 404);
    if (
      resource === "branches" &&
      !["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"].includes(context.role)
    )
      teamError("Only administrators can delete a branch", 403);
    if (branch) {
      ensureBranchAccess(context, "default", branch.id);
      await assertBranchCanDelete(tx, branch.id, now);
      await reassignOrGuardActiveOwners(tx, branch.id);
    }
    if (member) {
      ensureBranchAccess(context, "default", member.branchId);
      assertManagedMember(context, member);
      await protectLastOwner(tx, "default", id, { status: "INACTIVE" });
    }
    if (branch) {
      const members = await tx.user.findMany({
        where: {
          branchId: id,
          deletedAt: null,
          role: { code: { notIn: [...GLOBAL_ADMIN_ROLES] } },
        },
        select: { id: true },
      });
      const memberIds = members.map((item) => item.id);
      if (memberIds.length) {
        await tx.userDocument.updateMany({
          where: { userId: { in: memberIds }, deletedAt: null },
          data: deletion,
        });
        await tx.user.updateMany({
          where: { id: { in: memberIds }, deletedAt: null },
          data: deletion,
        });
      }
      await tx.notification.updateMany({
        where: { branchId: id, deletedAt: null },
        data: deletion,
      });
      await tx.bus.updateMany({
        where: { branchId: id, deletedAt: null },
        data: deletion,
      });
      await tx.driver.updateMany({
        where: { branchId: id, deletedAt: null },
        data: deletion,
      });
      await tx.trip.updateMany({
        where: { branchId: id, deletedAt: null },
        data: deletion,
      });
      await tx.branch.update({ where: { id }, data: deletion });
      if (memberIds.length) {
        await tx.session.updateMany({
          where: { userId: { in: memberIds }, revokedAt: null },
          data: { revokedAt: now },
        });
      }
    }
    if (member) {
      await tx.userDocument.updateMany({
        where: { userId: id, deletedAt: null },
        data: deletion,
      });
      await tx.notification.updateMany({
        where: { userId: id, deletedAt: null },
        data: deletion,
      });
      await tx.user.update({ where: { id }, data: deletion });
      await tx.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now },
      });
    }
    await tx.auditLog.create({
      data: {
        actorId: context.userId,
        action: `${resource.toUpperCase()}_DELETED`,
        entityType: resource,
        entityId: id,
        details: { deletionGroupId: deletion.deletionGroupId },
      },
    });
    return {
      deleted: true,
      deletedAt: deletion.deletedAt,
      purgeAt: deletion.purgeAt,
    };
  });
  if (resource === "branches") appCache.delete(`branch:${id}`);
  return result;
}

export async function restoreManagementRecord(
  context: AuthContext,
  resource: ManagementDeletionResource,
  id: string,
) {
  return prisma.$transaction(async (tx) => {
    const restorable = {
      deletedAt: { not: null },
      purgedAt: null,
      purgeAt: { gt: new Date() },
    };
    if (resource === "agencies") {
      teamError("Company profile cannot be deleted or restored", 400);
    }
    const branch =
      resource === "branches"
        ? await tx.branch.findFirst({ where: { id, ...restorable } })
        : null;
    const member =
      resource === "agents"
        ? await tx.user.findFirst({
            where: { id, ...restorable },
            include: { role: true },
          })
        : null;
    if (!branch && !member) teamError("Deleted record is unavailable", 404);
    if (branch) ensureBranchAccess(context, "default", branch.id);
    if (member) {
      ensureBranchAccess(context, "default", member.branchId);
      assertManagedMember(context, member);
    }
    if (
      member?.branchId &&
      (await tx.branch.findUnique({ where: { id: member.branchId } }))
        ?.deletedAt
    )
      teamError("Restore the branch first", 409);
    if (
      member?.role.deletedAt &&
      member.role.deletionGroupId !== member.deletionGroupId
    )
      teamError("Restore the member role first", 409);
    const group = (branch ?? member)!.deletionGroupId;
    if (branch) {
      await tx.branch.updateMany({
        where: { branchId: id, deletionGroupId: group, purgedAt: null },
        data: restoreData(),
      });
      await tx.bus.updateMany({
        where: { branchId: id, deletionGroupId: group, purgedAt: null },
        data: restoreData(),
      });
      await tx.driver.updateMany({
        where: { branchId: id, deletionGroupId: group, purgedAt: null },
        data: restoreData(),
      });
      await tx.trip.updateMany({
        where: { branchId: id, deletionGroupId: group, purgedAt: null },
        data: restoreData(),
      });
      await tx.notification.updateMany({
        where: { branchId: id, deletionGroupId: group, purgedAt: null },
        data: restoreData(),
      });
      await tx.user.updateMany({
        where: { branchId: id, deletionGroupId: group, purgedAt: null },
        data: restoreData(),
      });
      await tx.branch.update({ where: { id }, data: restoreData() });
    }
    if (member) {
      await tx.userDocument.updateMany({
        where: { userId: id, deletionGroupId: group, purgedAt: null },
        data: restoreData(),
      });
      await tx.notification.updateMany({
        where: { userId: id, deletionGroupId: group, purgedAt: null },
        data: restoreData(),
      });
      await tx.user.update({ where: { id }, data: restoreData() });
    }
    await tx.auditLog.create({
      data: {
        actorId: context.userId,
        action: `${resource.toUpperCase()}_RESTORED`,
        entityType: resource,
        entityId: id,
      },
    });
    return { restored: true };
  });
}

const GLOBAL_ADMIN_ROLES = ["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"] as const;

/** Blocks branch deletion only for in-progress trips, active holds, or today/upcoming scheduled trips with confirmed bookings. */
export async function assertBranchCanDelete(
  tx: Pick<Prisma.TransactionClient, "trip" | "tourHold">,
  branchId: string,
  now = new Date(),
) {
  const todayUtcStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const activeTrips = await tx.trip.findMany({
    where: { branchId, deletedAt: null, status: "IN_PROGRESS" },
    select: { tripCode: true },
  });
  const activeHolds = await tx.tourHold.count({
    where: { trip: { branchId, deletedAt: null }, expiresAt: { gt: now } },
  });
  const upcomingBookedTrips = await tx.trip.findMany({
    where: {
      branchId,
      deletedAt: null,
      status: "SCHEDULED",
      OR: [
        { travelDate: { gte: todayUtcStart } },
        { returnDate: { gte: todayUtcStart } },
      ],
      bookings: { some: { status: "CONFIRMED" } },
    },
    select: {
      tripCode: true,
      travelDate: true,
      _count: {
        select: { bookings: { where: { status: "CONFIRMED" } } },
      },
    },
    orderBy: { travelDate: "asc" },
  });

  if (!activeTrips.length && !activeHolds && !upcomingBookedTrips.length) {
    return;
  }

  const reasons: string[] = [];
  if (activeTrips.length) {
    const codes = activeTrips
      .slice(0, 3)
      .map((trip) => trip.tripCode)
      .join(", ");
    reasons.push(
      `${activeTrips.length} in-progress ${activeTrips.length === 1 ? "journey" : "journeys"} (${codes}${activeTrips.length > 3 ? "…" : ""})`,
    );
  }
  if (activeHolds) {
    reasons.push(
      `${activeHolds} active seat ${activeHolds === 1 ? "hold" : "holds"}`,
    );
  }
  if (upcomingBookedTrips.length) {
    const totalConfirmed = upcomingBookedTrips.reduce(
      (sum, trip) => sum + trip._count.bookings,
      0,
    );
    const codes = upcomingBookedTrips
      .slice(0, 3)
      .map(
        (trip) =>
          `${trip.tripCode} (${trip.travelDate.toISOString().slice(0, 10)})`,
      )
      .join(", ");
    reasons.push(
      `${totalConfirmed} confirmed ${totalConfirmed === 1 ? "booking" : "bookings"} on ${upcomingBookedTrips.length} upcoming ${upcomingBookedTrips.length === 1 ? "journey" : "journeys"} (${codes}${upcomingBookedTrips.length > 3 ? "…" : ""})`,
    );
  }

  teamError(
    `Resolve active journeys and reservations before deleting: ${reasons.join("; ")}`,
    409,
  );
}

/** Reassigns global admin workspace selections to another active branch, blocking only if no other active branch exists. */
async function reassignOrGuardActiveOwners(
  tx: Prisma.TransactionClient,
  branchId: string,
) {
  const ownerFilter: Prisma.UserWhereInput = {
    branchId,
    deletedAt: null,
    role: { code: { in: [...GLOBAL_ADMIN_ROLES] } },
  };
  const activeOwners = await tx.user.count({
    where: { ...ownerFilter, status: RecordStatus.ACTIVE },
  });
  const totalOwners =
    activeOwners || (await tx.user.count({ where: ownerFilter }));
  if (!totalOwners) return null;

  const fallbackBranch = await tx.branch.findFirst({
    where: {
      id: { not: branchId },
      status: RecordStatus.ACTIVE,
      deletedAt: null,
    },
    orderBy: [{ createdAt: "asc" }],
    select: { id: true },
  });

  if (activeOwners && !fallbackBranch) {
    teamError(
      "Move the administrator to an active branch before deactivating this branch",
      400,
    );
  }

  await tx.user.updateMany({
    where: ownerFilter,
    data: { branchId: fallbackBranch?.id ?? null },
  });
  return fallbackBranch?.id ?? null;
}
