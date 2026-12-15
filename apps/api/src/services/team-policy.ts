import { Prisma } from "@prisma/client";
import { canManageTeam, isAgencyOwner } from "@traos/shared/team-access";
import { prisma } from "../config/prisma.js";
import type { AuthContext } from "../types/auth.js";

export function teamError(message: string, statusCode = 403): never {
  throw Object.assign(new Error(message), {
    statusCode,
    code: statusCode === 400 ? "INVALID_REQUEST" : "FORBIDDEN",
  });
}

export function assertTeamManager(context: AuthContext) {
  if (!canManageTeam(context.role))
    teamError("Only administrators and branch managers can manage employees");
}

export function assertManagedMember(
  context: AuthContext,
  member: {
    id: string;
    branchId: string | null;
    branchIds?: string[];
    role: { code: string };
  },
  write = true,
) {
  assertTeamManager(context);
  if (member.role.code === "SUPER_ADMIN")
    teamError("Platform administrators cannot be managed here");
  if (write && member.id === context.userId)
    teamError(
      "Use your profile to edit your own account; you cannot change your own access",
      400,
    );
  if (
    context.role === "BRANCH_ADMIN" &&
    (!(
      context.branchIds?.length
        ? context.branchIds
        : context.branchId
          ? [context.branchId]
          : []
    ).some((id) => member.branchId === id || member.branchIds?.includes(id)) ||
      member.role.code !== "AGENT")
  )
    teamError("Branch managers can manage only employees in their own branch");
}

export function assertAssignableRole(
  context: AuthContext,
  role: { code: string; isSystem: boolean },
  _agencyId?: string,
) {
  void _agencyId;
  assertTeamManager(context);
  if (role.code === "SUPER_ADMIN") teamError("Role is not available", 400);
  if (!isAgencyOwner(context.role) && role.code !== "AGENT")
    teamError("Only administrators can appoint admins or assign custom roles");
}

export async function assertActiveBranch(
  _agencyId: string,
  branchId: string | null | undefined,
) {
  if (!branchId) teamError("Select an active branch for this team member", 400);
  const branch = await prisma.branch.findFirst({
    where: { id: branchId, status: "ACTIVE", deletedAt: null },
  });
  if (!branch) teamError("The selected branch must be active", 400);
  return branch;
}

export async function protectLastOwner(
  tx: Prisma.TransactionClient,
  _agencyId: string,
  memberId: string,
  next: { roleCode?: string; status?: string },
) {
  const current = await tx.user.findUnique({
    where: { id: memberId },
    include: { role: true },
  });
  if (
    !["ADMIN", "AGENCY_ADMIN"].includes(current?.role.code || "") ||
    current?.status !== "ACTIVE"
  )
    return;
  if (
    ["ADMIN", "AGENCY_ADMIN"].includes(next.roleCode ?? current.role.code) &&
    (next.status ?? current.status) === "ACTIVE"
  )
    return;
  if (
    (await tx.user.count({
      where: {
        status: "ACTIVE",
        deletedAt: null,
        role: { code: { in: ["ADMIN", "AGENCY_ADMIN"] } },
      },
    })) <= 1
  )
    teamError(
      "The application must retain at least one active administrator",
      400,
    );
}
