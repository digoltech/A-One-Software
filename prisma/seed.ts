import { PrismaClient, RecordStatus, RoleScope } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { config as loadEnv } from "dotenv";

loadEnv({ path: [".env", "apps/api/.env"] });

const databaseUrl = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL or DIRECT_URL is required to seed");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

const defaultPassword =
  process.env.SEED_DEFAULT_PASSWORD ||
  process.env.DEVELOPMENT_PASSWORD ||
  "AOneAdmin2026!";

const permissions = [
  "company:read",
  "company:update",
  "branch:read",
  "branch:create",
  "branch:update",
  "branch:delete",
  "agent:read",
  "agent:create",
  "agent:update",
  "agent:delete",
  "bus:read",
  "bus:create",
  "bus:update",
  "bus:delete",
  "driver:read",
  "driver:create",
  "driver:update",
  "driver:delete",
  "route:read",
  "route:create",
  "route:update",
  "route:delete",
  "stop:read",
  "stop:create",
  "stop:update",
  "stop:delete",
  "boarding_point:read",
  "boarding_point:create",
  "boarding_point:update",
  "boarding_point:delete",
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
  "finance:settlement",
  "finance:settings",
];

const agentPermissions = [
  "company:read",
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

const branchAdminPermissions = [
  ...agentPermissions,
  "company:update",
  "branch:create",
  "branch:update",
  "branch:delete",
  "route:create",
  "route:update",
  "route:delete",
  "stop:create",
  "stop:update",
  "stop:delete",
  "boarding_point:create",
  "boarding_point:update",
  "boarding_point:delete",
  "finance:settlement",
  "finance:settings",
  "agent:read",
  "agent:create",
  "agent:update",
  "agent:delete",
];

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Development seed cannot run in production");
  }

  const passwordHash = await Bun.password.hash(defaultPassword, {
    algorithm: "argon2id",
  });

  // 1. Seed CompanyProfile Singleton
  const company = await prisma.companyProfile.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      legalName: "A-One Transport & Tours",
      tradeName: "A-One",
      name: "A-One",
      gstNumber: "24AAAAA0000A1Z5",
      currency: "INR",
      address: "123 Central Terminal Way",
      city: "Ahmedabad",
      state: "Gujarat",
      country: "India",
      phone: "+919876543210",
      email: "contact@a-one.com",
      brandColor: "#D32F2F",
      isInitialized: true,
    },
  });

  // 2. Seed Permissions
  const permissionRecords = new Map<string, { id: string }>();
  for (const code of permissions) {
    const record = await prisma.permission.upsert({
      where: { code },
      update: {},
      create: {
        code,
        description: `Permission to ${code.replace(":", " ")}`,
      },
    });
    permissionRecords.set(code, record);
  }

  // 3. Seed Single-Tenant Roles
  const roles = {
    ADMIN: await prisma.role.upsert({
      where: { code: "ADMIN" },
      update: {
        name: "Administrator",
        scope: RoleScope.GLOBAL,
        isSystem: true,
      },
      create: {
        code: "ADMIN",
        name: "Administrator",
        scope: RoleScope.GLOBAL,
        isSystem: true,
      },
    }),
    BRANCH_ADMIN: await prisma.role.upsert({
      where: { code: "BRANCH_ADMIN" },
      update: {
        name: "Branch Manager",
        scope: RoleScope.BRANCH,
        isSystem: true,
      },
      create: {
        code: "BRANCH_ADMIN",
        name: "Branch Manager",
        scope: RoleScope.BRANCH,
        isSystem: true,
      },
    }),
    AGENT: await prisma.role.upsert({
      where: { code: "AGENT" },
      update: {
        name: "Employee",
        scope: RoleScope.BRANCH,
        isSystem: true,
      },
      create: {
        code: "AGENT",
        name: "Employee",
        scope: RoleScope.BRANCH,
        isSystem: true,
      },
    }),
  };

  // Link permissions to roles
  const rolePermissionAssignments: [string, string[]][] = [
    [roles.ADMIN.id, permissions],
    [roles.BRANCH_ADMIN.id, branchAdminPermissions],
    [roles.AGENT.id, agentPermissions],
  ];

  for (const [roleId, rolePerms] of rolePermissionAssignments) {
    await prisma.rolePermission.deleteMany({ where: { roleId } });
    await prisma.rolePermission.createMany({
      data: rolePerms.map((code) => ({
        roleId,
        permissionId: permissionRecords.get(code)!.id,
      })),
      skipDuplicates: true,
    });
  }

  // 4. Seed Primary Branch
  const primaryBranch = await prisma.branch.upsert({
    where: { code: "HQ-01" },
    update: {},
    create: {
      name: "Central Depot & Terminal",
      code: "HQ-01",
      city: "Ahmedabad",
      state: "Gujarat",
      country: "India",
      address: "Platform 1, Central Bus Station",
      phone: "+919876543210",
      status: RecordStatus.ACTIVE,
    },
  });

  // 5. Seed Users
  const adminUser = await prisma.user.upsert({
    where: { email: "admin@a-one.local" },
    update: {},
    create: {
      email: "admin@a-one.local",
      firstName: "System",
      lastName: "Administrator",
      passwordHash,
      roleId: roles.ADMIN.id,
      branchId: null,
      branchIds: [],
      status: RecordStatus.ACTIVE,
      onboardingCompleted: true,
      emailVerifiedAt: new Date(),
    },
  });

  const branchAdminUser = await prisma.user.upsert({
    where: { email: "branch.admin@a-one.local" },
    update: {},
    create: {
      email: "branch.admin@a-one.local",
      firstName: "Branch",
      lastName: "Administrator",
      passwordHash,
      roleId: roles.BRANCH_ADMIN.id,
      branchId: primaryBranch.id,
      branchIds: [primaryBranch.id],
      status: RecordStatus.ACTIVE,
      onboardingCompleted: true,
      emailVerifiedAt: new Date(),
    },
  });

  const agentUser = await prisma.user.upsert({
    where: { email: "agent@a-one.local" },
    update: {},
    create: {
      email: "agent@a-one.local",
      firstName: "Counter",
      lastName: "Agent",
      passwordHash,
      roleId: roles.AGENT.id,
      branchId: primaryBranch.id,
      branchIds: [primaryBranch.id],
      status: RecordStatus.ACTIVE,
      onboardingCompleted: true,
      emailVerifiedAt: new Date(),
    },
  });

  console.info(
    `Successfully seeded single-tenant A-One database with company '${company.tradeName}', branch '${primaryBranch.name}' (${primaryBranch.code}), and users:`,
  );
  console.info(`- Master Admin: ${adminUser.email}`);
  console.info(`- Branch Admin: ${branchAdminUser.email}`);
  console.info(`- Counter Agent: ${agentUser.email}`);
  console.info(`Default password: ${defaultPassword}`);
}

main()
  .catch((e) => {
    console.error("Seed execution failed:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
