import type { AuthContext } from "../types/auth.js";

export function canAccessTenant(
  context: AuthContext,
  _agencyId?: string,
  branchId?: string,
) {
  if (["SUPER_ADMIN", "ADMIN", "AGENCY_ADMIN"].includes(context.role))
    return true;
  if (
    isBranchScoped(context) &&
    branchId !== undefined &&
    branchId !== context.branchId &&
    !context.branchIds?.includes(branchId)
  )
    return false;
  return true;
}

export function isGlobalAdmin(context: AuthContext) {
  return ["SUPER_ADMIN", "ADMIN", "AGENCY_ADMIN"].includes(context.role);
}

export function isBranchScoped(context: AuthContext) {
  return (
    !isGlobalAdmin(context) &&
    (context.roleScope === "BRANCH" ||
      context.role === "BRANCH_ADMIN" ||
      context.role === "AGENT")
  );
}

/**
 * Returns the branchId that operational data views (bookings, customers,
 * finance, dashboard, commissions, activity logs) should be scoped to:
 * - Global admin on the MAIN branch (or no branch) -> null (all branches)
 * - Global admin switched into any other branch -> that active branchId
 * - Branch-scoped user (BRANCH_ADMIN / AGENT) -> their assigned branchId
 */
export function activeBranchScope(context: AuthContext): string | null {
  if (isGlobalAdmin(context)) {
    const code = (context.branchCode ?? "").trim().toUpperCase();
    if (!context.branchId || code === "MAIN") return null;
    return context.branchId;
  }
  return isBranchScoped(context) ? (context.branchId ?? "__missing__") : null;
}
