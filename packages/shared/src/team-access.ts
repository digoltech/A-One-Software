export const standardRoleNames: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Administrator",
  AGENCY_ADMIN: "Administrator",
  BRANCH_ADMIN: "Branch Manager",
  AGENT: "Employee",
};

export const standardRoleDescriptions: Record<string, string> = {
  ADMIN:
    "Full operational and system administration over the company, all branches, and staff.",
  AGENCY_ADMIN:
    "Full operational and system administration over the company, all branches, and staff.",
  BRANCH_ADMIN:
    "Runs this branch and manages its employees.",
  AGENT:
    "Works with bookings, customers, finance, trips, and fleet in this branch. Cannot manage staff or company settings.",
};

const operations = [
  "agency:read",
  "branch:read",
  "bus:read",
  "bus:create",
  "bus:update",
  "bus:delete",
  "driver:read",
  "driver:create",
  "driver:update",
  "driver:delete",
  "route:read",
  "stop:read",
  "boarding_point:read",
  "trip:read",
  "trip:create",
  "trip:update",
  "trip:delete",
  "trip:cancel",
  "booking:read",
  "booking:create",
  "finance:read",
  "finance:payment",
  "finance:refund",
  "finance:cancel",
];

export const standardRolePermissions: Record<string, readonly string[]> = {
  AGENT: operations,
  BRANCH_ADMIN: [
    ...operations,
    "finance:settlement",
    "agent:read",
    "agent:create",
    "agent:update",
    "agent:delete",
  ],
  ADMIN: [
    ...operations,
    "finance:settlement",
    "agency:update",
    "branch:create",
    "branch:update",
    "branch:delete",
    "agent:read",
    "agent:create",
    "agent:update",
    "agent:delete",
    "route:create",
    "route:update",
    "route:delete",
    "stop:create",
    "stop:update",
    "stop:delete",
    "boarding_point:create",
    "boarding_point:update",
    "boarding_point:delete",
    "finance:settings",
  ],
  AGENCY_ADMIN: [
    ...operations,
    "finance:settlement",
    "agency:update",
    "branch:create",
    "branch:update",
    "branch:delete",
    "agent:read",
    "agent:create",
    "agent:update",
    "agent:delete",
    "route:create",
    "route:update",
    "route:delete",
    "stop:create",
    "stop:update",
    "stop:delete",
    "boarding_point:create",
    "boarding_point:update",
    "boarding_point:delete",
    "finance:settings",
  ],
};

export function isAgencyOwner(role: string | undefined) {
  return role === "ADMIN" || role === "AGENCY_ADMIN" || role === "SUPER_ADMIN";
}

export function canManageTeam(role: string | undefined) {
  return isAgencyOwner(role) || role === "BRANCH_ADMIN";
}
