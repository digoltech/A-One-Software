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
    "Runs this branch and manages its employees. Can view tours, fleet, and routes and create ticket bookings.",
  AGENT:
    "Can view tours, fleet, and routes, create ticket bookings, and manage branch customers and finance. Cannot create or edit tours, buses, drivers, routes, operators, staff, or company settings.",
};

const branchOperations = [
  "agency:read",
  "branch:read",
  "bus:read",
  "driver:read",
  "route:read",
  "stop:read",
  "boarding_point:read",
  "trip:read",
  "booking:read",
  "booking:create",
  "finance:read",
  "finance:payment",
  "finance:refund",
  "finance:cancel",
];

export const adminOnlyTransportPermissions = [
  "bus:create",
  "bus:update",
  "bus:delete",
  "driver:create",
  "driver:update",
  "driver:delete",
  "route:create",
  "route:update",
  "route:delete",
  "stop:create",
  "stop:update",
  "stop:delete",
  "boarding_point:create",
  "boarding_point:update",
  "boarding_point:delete",
  "trip:create",
  "trip:update",
  "trip:delete",
  "trip:cancel",
] as const;

const adminOnlyTransportPermissionSet = new Set<string>(
  adminOnlyTransportPermissions,
);

const adminOperations = [...branchOperations, ...adminOnlyTransportPermissions];

export function stripAdminOnlyTransportPermissions(
  roleCode: string | undefined,
  permissions: readonly string[],
): string[] {
  if (isAgencyOwner(roleCode)) return [...permissions];
  return permissions.filter(
    (code) => !adminOnlyTransportPermissionSet.has(code),
  );
}

export const standardRolePermissions: Record<string, readonly string[]> = {
  AGENT: branchOperations,
  BRANCH_ADMIN: [
    ...branchOperations,
    "agent:read",
    "agent:create",
    "agent:update",
    "agent:delete",
  ],
  ADMIN: [
    ...adminOperations,
    "finance:settlement",
    "agency:update",
    "branch:create",
    "branch:update",
    "branch:delete",
    "agent:read",
    "agent:create",
    "agent:update",
    "agent:delete",
    "finance:settings",
  ],
  AGENCY_ADMIN: [
    ...adminOperations,
    "finance:settlement",
    "agency:update",
    "branch:create",
    "branch:update",
    "branch:delete",
    "agent:read",
    "agent:create",
    "agent:update",
    "agent:delete",
    "finance:settings",
  ],
};

export function isAgencyOwner(role: string | undefined) {
  return role === "ADMIN" || role === "AGENCY_ADMIN" || role === "SUPER_ADMIN";
}

export function canManageTeam(role: string | undefined) {
  return isAgencyOwner(role) || role === "BRANCH_ADMIN";
}
