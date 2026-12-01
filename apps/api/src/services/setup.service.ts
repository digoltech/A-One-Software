import { prisma } from "../config/prisma.js";
import { hashPassword } from "./auth.service.js";

export async function getSetupStatus() {
  const profile = await prisma.companyProfile.findUnique({
    where: { id: "default" },
  });
  const adminCount = await prisma.user.count({
    where: {
      role: {
        code: { in: ["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"] },
      },
      deletedAt: null,
    },
  });
  return {
    isInitialized: Boolean(profile?.isInitialized && adminCount > 0),
    companyName: profile?.name ?? "A-One",
    brandColor: profile?.brandColor ?? "#D32F2F",
    currency: profile?.currency ?? "INR",
  };
}

export interface SetupInitInput {
  companyName: string;
  legalName?: string;
  gstNumber?: string;
  phone?: string;
  email?: string;
  currency?: string;
  address?: string;
  city?: string;
  state?: string;
  adminFirstName: string;
  adminLastName: string;
  adminEmail: string;
  adminPassword: string;
  branchName: string;
  branchCode: string;
}

export async function initializeSetup(input: SetupInitInput) {
  const status = await getSetupStatus();
  if (status.isInitialized) {
    const error = new Error("Application is already initialized");
    Object.assign(error, { statusCode: 400, code: "ALREADY_INITIALIZED" });
    throw error;
  }

  return await prisma.$transaction(async (tx) => {
    // 1. Upsert singleton CompanyProfile
    const profile = await tx.companyProfile.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        isInitialized: true,
        name: input.companyName.trim() || "A-One",
        legalName: input.legalName?.trim() || null,
        gstNumber: input.gstNumber?.trim() || null,
        phone: input.phone?.trim() || null,
        email: input.email?.trim() || null,
        currency: input.currency?.trim() || "INR",
        address: input.address?.trim() || null,
        city: input.city?.trim() || null,
        state: input.state?.trim() || null,
        brandColor: "#D32F2F",
      },
      update: {
        isInitialized: true,
        name: input.companyName.trim() || "A-One",
        legalName: input.legalName?.trim() || null,
        gstNumber: input.gstNumber?.trim() || null,
        phone: input.phone?.trim() || null,
        email: input.email?.trim() || null,
        currency: input.currency?.trim() || "INR",
        address: input.address?.trim() || null,
        city: input.city?.trim() || null,
        state: input.state?.trim() || null,
      },
    });

    // 2. Find or create master ADMIN role
    let adminRole = await tx.role.findFirst({
      where: { code: { in: ["ADMIN", "AGENCY_ADMIN"] } },
    });
    if (!adminRole) {
      adminRole = await tx.role.create({
        data: {
          code: "ADMIN",
          name: "Administrator",
          scope: "GLOBAL",
          isSystem: true,
        },
      });
    }

    // 3. Create primary Branch
    const branchCode = (input.branchCode?.trim() || "MAIN").toUpperCase();
    const branch = await tx.branch.upsert({
      where: { code: branchCode },
      create: {
        name: input.branchName.trim() || "Central Terminal",
        code: branchCode,
        address: input.address?.trim() || null,
        city: input.city?.trim() || null,
        state: input.state?.trim() || null,
        status: "ACTIVE",
      },
      update: {
        name: input.branchName.trim() || "Central Terminal",
        address: input.address?.trim() || null,
        city: input.city?.trim() || null,
        state: input.state?.trim() || null,
        status: "ACTIVE",
      },
    });

    // 4. Create Master Administrator User
    const passwordHash = await hashPassword(input.adminPassword);
    const adminUser = await tx.user.create({
      data: {
        firstName: input.adminFirstName.trim(),
        lastName: input.adminLastName.trim(),
        email: input.adminEmail.toLowerCase().trim(),
        passwordHash,
        roleId: adminRole.id,
        branchId: branch.id,
        status: "ACTIVE",
        onboardingCompleted: true,
        emailVerifiedAt: new Date(),
      },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
        branch: true,
      },
    });

    return { profile, branch, adminUser };
  });
}
