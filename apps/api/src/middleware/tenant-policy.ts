import type { AuthContext } from "../types/auth.js";

export function canAccessTenant(
  context: AuthContext,
  _agencyId?: string,
  branchId?: string,
) {
  if (["SUPER_ADMIN", "ADMIN", "AGENCY_ADMIN"].includes(context.role)) return true;
  if (
    isBranchScoped(context) &&
    branchId !== undefined &&
    branchId !== context.branchId && !context.branchIds?.includes(branchId)
  )
    return false;
  return true;
}

export function isBranchScoped(context: AuthContext) {
  return (
    !["SUPER_ADMIN", "ADMIN", "AGENCY_ADMIN"].includes(context.role) &&
    (context.roleScope === "BRANCH" ||
      context.role === "BRANCH_ADMIN" ||
      context.role === "AGENT")
  );
}
