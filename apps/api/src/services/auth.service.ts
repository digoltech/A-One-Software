import { SignJWT, jwtVerify } from "jose";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { Prisma, type User } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { environment } from "../config/env.js";
import type { AuthContext, SafeUser } from "../types/auth.js";
import { sendPasswordResetOtp } from "./email.service.js";
import {
  standardRoleNames,
  standardRolePermissions,
  stripAdminOnlyTransportPermissions,
} from "@traos/shared/team-access";
import {
  assertAssignableRole,
  assertActiveBranch,
  assertManagedMember,
} from "./team-policy.js";

const secret = new TextEncoder().encode(environment.JWT_SECRET);

export type UserWithAccess = User & {
  sessionId?: string;
  role: {
    code: string;
    name: string;
    scope: "GLOBAL" | "BRANCH" | "PLATFORM" | "AGENCY";
    deletedAt?: Date | null;
    permissions: { permission: { code: string } }[];
  };
  branch?: {
    code?: string | null;
    status: string;
    deletedAt?: Date | null;
  } | null;
};

export function accountIsActive(user: UserWithAccess) {
  const needsBranch =
    ["BRANCH_ADMIN", "AGENT"].includes(user.role.code) ||
    user.role.scope === "BRANCH";
  return (
    user.status === "ACTIVE" &&
    !user.deletedAt &&
    !user.role.deletedAt &&
    !user.branch?.deletedAt &&
    user.branch?.status !== "INACTIVE" &&
    (!needsBranch || Boolean(user.branchId))
  );
}

export function toAuthContext(user: UserWithAccess): AuthContext {
  return {
    userId: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role.code,
    roleName: standardRoleNames[user.role.code] ?? user.role.name,
    roleScope: ["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"].includes(user.role.code)
      ? "GLOBAL"
      : ["AGENT", "BRANCH_ADMIN"].includes(user.role.code)
        ? "BRANCH"
        : user.role.scope,
    agencyId: null,
    agencyName: "A-One",
    branchId: user.branchId,
    branchCode: user.branch?.code ?? null,
    branchIds: user.branchIds?.length
      ? user.branchIds
      : user.branchId
        ? [user.branchId]
        : [],
    permissions: stripAdminOnlyTransportPermissions(
      user.role.code,
      standardRolePermissions[user.role.code] ??
        user.role.permissions.map(({ permission }) => permission.code),
    ),
    onboardingCompleted: user.onboardingCompleted === true,
    walkthroughVersion: user.walkthroughVersion,
    walkthroughOutcome: user.walkthroughOutcome as
      "COMPLETED" | "SKIPPED" | null,
    emailVerified: user.emailVerifiedAt !== null,
    sessionId: user.sessionId,
    billingAccess: "PAID",
    billingPreviewEndsAt: null,
  };
}

export function toSafeUser(context: AuthContext): SafeUser {
  return {
    id: context.userId,
    email: context.email,
    firstName: context.firstName,
    lastName: context.lastName,
    role: context.role,
    roleName: context.roleName,
    roleScope: context.roleScope,
    agencyId: context.agencyId,
    agencyName: context.agencyName ?? null,
    branchId: context.branchId,
    branchCode: context.branchCode ?? null,
    branchIds:
      context.branchIds ?? (context.branchId ? [context.branchId] : []),
    permissions: context.permissions,
    onboardingCompleted: context.onboardingCompleted !== false,
    walkthroughVersion: context.walkthroughVersion ?? 0,
    walkthroughOutcome: context.walkthroughOutcome ?? null,
    emailVerified: context.emailVerified === true,
    billingAccess: context.billingAccess,
    billingPreviewEndsAt: context.billingPreviewEndsAt,
  };
}

export async function findUserByLoginIdentifier(identifier: string) {
  const trimmed = identifier.trim();
  if (trimmed.includes("@")) return findUserByEmail(trimmed);
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const lastTen = digits.slice(-10);
  const candidates = await prisma.user.findMany({
    where: {
      deletedAt: null,
      OR: [
        { phone: trimmed },
        { phone: `+${digits}` },
        { phone: `+91${lastTen}` },
        { phone: lastTen },
      ],
    },
    take: 2,
    include: {
      role: { include: { permissions: { include: { permission: true } } } },
      branch: { select: { code: true, status: true } },
    },
  });
  return candidates.length === 1 ? candidates[0] : null;
}

export async function findUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    include: {
      role: { include: { permissions: { include: { permission: true } } } },
      branch: { select: { code: true, status: true } },
    },
  });
}

export async function findUserById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    include: {
      role: { include: { permissions: { include: { permission: true } } } },
      branch: { select: { code: true, status: true } },
    },
  });
}

export async function createSession(
  user: AuthContext,
  adminSession = false,
  recentPassword = true,
  client: Pick<Prisma.TransactionClient, "session"> = prisma,
  verifiedPasswordAt = new Date(),
  customerMfa = false,
) {
  if (
    !customerMfa &&
    (await prisma.accountMfa.findUnique({ where: { userId: user.userId } }))
  )
    throw new Error("Two-factor verification is required");
  const sessionId = randomBytes(32).toString("hex");
  const ttlSeconds = 24 * 3600;
  await client.session.create({
    data: {
      userId: user.userId,
      tokenHash: hashToken(sessionId),
      realm: adminSession ? "ADMIN" : "CUSTOMER",
      mfaVerifiedAt: customerMfa ? new Date() : null,
      reauthenticatedAt: recentPassword ? verifiedPasswordAt : null,
      expiresAt: new Date(Date.now() + ttlSeconds * 1000),
    },
  });
  return new SignJWT({
    type: "session",
    realm: adminSession ? "ADMIN" : "CUSTOMER",
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience("A-One")
    .setSubject(user.userId)
    .setJti(sessionId)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(secret);
}

const sessionCache = new Map<
  string,
  { expiresAt: number; userId: string; value: Record<string, unknown> }
>();
const SESSION_CACHE_TTL_MS = 30_000;

export function invalidateSessionCache(userId?: string) {
  if (!userId) {
    sessionCache.clear();
    return;
  }
  for (const [key, entry] of sessionCache) {
    if (entry.userId === userId) sessionCache.delete(key);
  }
}

export async function verifySession(
  token: string,
  realm: "CUSTOMER" | "ADMIN" = "CUSTOMER",
) {
  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
    });
    payload = verified.payload;
  } catch {
    return null;
  }
  if (
    payload.type !== "session" ||
    typeof payload.sub !== "string" ||
    typeof payload.jti !== "string"
  )
    return null;
  const tokenHash = hashToken(payload.jti);
  const cacheKey = `${realm}:${tokenHash}`;
  if (realm === "CUSTOMER") {
    const cached = sessionCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value as never;
    }
    if (cached) sessionCache.delete(cacheKey);
  }
  const session = await prisma.session.findUnique({
    where: {
      tokenHash,
      userId: payload.sub,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: {
      id: true,
      userId: true,
      mfaVerifiedAt: true,
      revokedAt: true,
      expiresAt: true,
      user: {
        include: {
          role: {
            select: { code: true, name: true, scope: true, deletedAt: true },
          },
          branch: { select: { code: true, status: true, deletedAt: true } },
        },
      },
    },
  });
  if (!sessionIsActive(session, payload.sub)) return null;
  const user = session!.user;
  if (
    realm === "CUSTOMER" &&
    (await prisma.accountMfa.findUnique({ where: { userId: user.id } })) &&
    !session!.mfaVerifiedAt
  )
    return null;
  if ((realm === "ADMIN") !== (user.role.code === "SUPER_ADMIN")) return null;
  if (realm === "ADMIN" && (!user.emailVerifiedAt || user.status !== "ACTIVE"))
    return null;
  if (realm === "ADMIN") {
    const touched = await prisma.session.updateMany({
      where: {
        id: session!.id,
        realm,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        lastSeenAt: { gt: new Date(Date.now() - 15 * 60 * 1000) },
      },
      data: { lastSeenAt: new Date() },
    });
    if (touched.count !== 1) return null;
  }
  // Standard-role permissions come from the shared contract. Custom roles still
  // read their current assignments from Postgres on each request.
  const permissions = standardRolePermissions[user.role.code]
    ? []
    : await prisma.rolePermission.findMany({
        where: { roleId: user.roleId },
        select: { permission: { select: { code: true } } },
      });
  const result = {
    ...user,
    sessionId: session!.id,
    role: { ...user.role, permissions },
  };
  if (realm === "CUSTOMER") {
    sessionCache.set(cacheKey, {
      expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
      userId: user.id,
      value: result,
    });
  }
  return result;
}

export function sessionIsActive(
  session: { userId: string; revokedAt: Date | null; expiresAt: Date } | null,
  userId: string,
  now = new Date(),
) {
  return Boolean(
    session &&
    session.userId === userId &&
    !session.revokedAt &&
    session.expiresAt > now,
  );
}

export async function revokeSession(token: string) {
  let sessionId: string | undefined;
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
    });
    sessionId = typeof payload.jti === "string" ? payload.jti : undefined;
  } catch {
    return;
  }
  if (sessionId) {
    const hash = hashToken(sessionId);
    sessionCache.delete(`CUSTOMER:${hash}`);
    sessionCache.delete(`ADMIN:${hash}`);
    await prisma.session.updateMany({
      where: { tokenHash: hash },
      data: { revokedAt: new Date() },
    });
    await prisma.browserPushSubscription.deleteMany({
      where: { session: { tokenHash: hash } },
    });
  }
}

export async function revokeAllSessions(userId: string) {
  invalidateSessionCache(userId);
  await prisma.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await prisma.browserPushSubscription.deleteMany({ where: { userId } });
}

export async function verifyPassword(password: string, passwordHash: string) {
  return Bun.password.verify(password, passwordHash);
}

export async function hashPassword(password: string) {
  return Bun.password.hash(password, { algorithm: "argon2id" });
}

export async function registerUser(input: {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  password: string;
  planSlug?: string;
  interval?: "monthly" | "yearly";
}) {
  const email = input.email.toLowerCase().trim();
  const phone = input.phone?.trim() || null;
  let role = await prisma.role.findFirst({
    where: { code: { in: ["ADMIN", "AGENCY_ADMIN"] } },
  });
  if (!role) {
    role = await prisma.role.create({
      data: {
        code: "ADMIN",
        name: "Administrator",
        scope: "GLOBAL",
        isSystem: true,
      },
    });
  }
  const passwordHash = await hashPassword(input.password);
  try {
    return await prisma.$transaction(async (transaction) => {
      const existingUser = await transaction.user.findUnique({
        where: { email },
        select: { id: true, deletedAt: true },
      });
      if (existingUser && existingUser.deletedAt) {
        await transaction.user.update({
          where: { id: existingUser.id },
          data: { email: `${email}.deleted.${existingUser.id}` },
        });
      }
      let branch = await transaction.branch.findFirst({
        where: { code: { in: ["HQ-01", "MAIN"] }, deletedAt: null },
      });
      if (!branch) {
        branch = await transaction.branch.create({
          data: {
            name: "Central Terminal",
            code: "MAIN",
            status: "ACTIVE",
          },
        });
      }
      return transaction.user.create({
        data: {
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email,
          phone,
          passwordHash,
          roleId: role.id,
          branchId: branch.id,
          branchIds: [branch.id],
          onboardingCompleted: false,
        },
        include: {
          role: { include: { permissions: { include: { permission: true } } } },
          branch: true,
        },
      });
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const conflict = new Error(
        "An account with this email already exists",
      ) as Error & { statusCode?: number; code?: string };
      conflict.statusCode = 409;
      conflict.code = "CONFLICT";
      throw conflict;
    }
    throw error;
  }
}

export async function completeOnboarding(
  userId: string,
  input: {
    agencyName: string;
    gstNumber?: string;
    agencyCity?: string;
    agencyState?: string;
    agencyAddress?: string;
    logoUrl?: string;
    branchName: string;
    branchCode?: string;
    city?: string;
    state?: string;
    address?: string;
    phone?: string;
    email?: string;
  },
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { role: true },
  });
  if (!user) throw new Error("Onboarding account is invalid");
  const normalizedCode = input.branchCode?.trim().toUpperCase();
  const branchData = {
    name: input.branchName.trim(),
    ...(normalizedCode ? { code: normalizedCode } : {}),
    ...(input.city?.trim() ? { city: input.city.trim() } : {}),
    ...(input.state?.trim() ? { state: input.state.trim() } : {}),
    ...(input.address?.trim() ? { address: input.address.trim() } : {}),
    ...(input.phone?.trim() ? { phone: input.phone.trim() } : {}),
    ...(input.email?.trim() ? { email: input.email.trim().toLowerCase() } : {}),
  };
  const companyDetails = {
    name: input.agencyName.trim() || "A-One",
    isInitialized: true,
    ...(input.gstNumber?.trim()
      ? { gstNumber: input.gstNumber.trim().toUpperCase() }
      : {}),
    ...(input.agencyCity?.trim() ? { city: input.agencyCity.trim() } : {}),
    ...(input.agencyState?.trim() ? { state: input.agencyState.trim() } : {}),
    ...(input.agencyAddress?.trim()
      ? { address: input.agencyAddress.trim() }
      : {}),
    ...(input.logoUrl?.trim() ? { logoUrl: input.logoUrl.trim() } : {}),
    ...(input.phone?.trim() ? { phone: input.phone.trim() } : {}),
  };

  await prisma.$transaction(async (tx) => {
    await tx.companyProfile.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        ...companyDetails,
      },
      update: companyDetails,
    });

    let targetBranchId = user.branchId;
    if (normalizedCode) {
      const existingByCode = await tx.branch.findUnique({
        where: { code: normalizedCode },
      });
      if (existingByCode && existingByCode.id !== user.branchId) {
        throw new Error(`Branch code ${normalizedCode} is already in use`);
      }
      if (!existingByCode) {
        const created = await tx.branch.create({
          data: {
            ...branchData,
            code: normalizedCode,
            status: "ACTIVE",
          },
        });
        targetBranchId = created.id;
      } else {
        await tx.branch.update({
          where: { id: existingByCode.id },
          data: branchData,
        });
        targetBranchId = existingByCode.id;
      }
    } else if (user.branchId) {
      await tx.branch.update({
        where: { id: user.branchId },
        data: branchData,
      });
    }

    await tx.user.update({
      where: { id: userId },
      data: {
        ...(targetBranchId
          ? { branchId: targetBranchId, branchIds: [targetBranchId] }
          : {}),
        phone: input.phone?.trim() || undefined,
        onboardingCompleted: true,
      },
    });
  });
  const updated = await findUserById(userId);
  if (!updated) throw new Error("Unable to reload account");
  return toAuthContext(updated);
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createEmailVerificationToken(
  userId: string,
  pendingEmail?: string,
) {
  const token = randomBytes(32).toString("hex");
  await prisma.emailVerificationToken.deleteMany({
    where: { userId, usedAt: null },
  });
  await prisma.emailVerificationToken.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      pendingEmail,
    },
  });
  return token;
}

export async function verifyEmail(token: string) {
  const record = await prisma.emailVerificationToken.findUnique({
    where: { tokenHash: hashToken(token) },
  });
  if (!record || record.usedAt || record.expiresAt <= new Date())
    throw new Error("This email confirmation link is invalid or expired");
  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: record.pendingEmail
        ? { email: record.pendingEmail, emailVerifiedAt: new Date() }
        : { emailVerifiedAt: new Date() },
    }),
    prisma.emailVerificationToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    ...(record.pendingEmail
      ? [
          prisma.session.updateMany({
            where: { userId: record.userId, revokedAt: null },
            data: { revokedAt: new Date() },
          }),
        ]
      : []),
  ]);
  return { emailChanged: Boolean(record.pendingEmail) };
}

export async function resendEmailVerification(userId: string) {
  const user = await findUserById(userId);
  if (!user || user.emailVerifiedAt) return null;
  return { token: await createEmailVerificationToken(userId), user };
}

export async function acceptInvitation(token: string, password: string) {
  const invitation = await prisma.invitation.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        include: {
          role: { include: { permissions: { include: { permission: true } } } },
          branch: true,
        },
      },
      invitedBy: {
        include: {
          role: { include: { permissions: { include: { permission: true } } } },
          branch: true,
        },
      },
    },
  });
  if (
    !invitation ||
    invitation.acceptedAt ||
    invitation.expiresAt <= new Date()
  )
    throw new Error("This invitation is invalid or expired");
  if (
    !accountIsActive(invitation.user) ||
    !accountIsActive(invitation.invitedBy)
  )
    throw new Error("This invitation is no longer available");
  const inviter = toAuthContext(invitation.invitedBy);
  assertAssignableRole(inviter, invitation.user.role);
  assertManagedMember(inviter, invitation.user);
  if (
    ["AGENCY_ADMIN", "ADMIN", "BRANCH_ADMIN", "AGENT"].includes(
      invitation.user.role.code,
    ) ||
    invitation.user.role.scope === "BRANCH"
  )
    await assertActiveBranch("", invitation.user.branchId);
  const passwordHash = await hashPassword(password);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: invitation.userId },
      data: {
        passwordHash,
        emailVerifiedAt: new Date(),
        onboardingCompleted: true,
      },
    }),
    prisma.invitation.update({
      where: { id: invitation.id },
      data: { acceptedAt: new Date() },
    }),
  ]);
  const user = await findUserById(invitation.userId);
  if (!user) throw new Error("Unable to load invited account");
  return toAuthContext(user);
}

function randomOtp() {
  return String(randomInt(100000, 1000000));
}

export async function requestPasswordReset(
  email: string,
  purpose = "CUSTOMER",
) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: { role: true },
  });
  if (
    !user ||
    user.status !== "ACTIVE" ||
    (user.role.code === "SUPER_ADMIN") !== (purpose === "ADMIN")
  )
    return;
  await prisma.passwordResetOtp.deleteMany({
    where: { userId: user.id, usedAt: null },
  });
  const otp = randomOtp();
  const record = await prisma.passwordResetOtp.create({
    data: {
      userId: user.id,
      email: normalizedEmail,
      purpose,
      codeHash: await hashPassword(otp),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });
  try {
    await sendPasswordResetOtp(normalizedEmail, otp, purpose === "ADMIN");
  } catch (error) {
    await prisma.passwordResetOtp.delete({ where: { id: record.id } });
    throw error;
  }
}

export async function verifyPasswordResetOtp(
  email: string,
  otp: string,
  purpose = "CUSTOMER",
) {
  const record = await prisma.passwordResetOtp.findFirst({
    where: {
      email: email.toLowerCase().trim(),
      purpose,
      user: {
        status: "ACTIVE",
        role: {
          code: purpose === "ADMIN" ? "SUPER_ADMIN" : { not: "SUPER_ADMIN" },
        },
      },
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });
  if (
    !record ||
    record.attempts >= 5 ||
    !(await verifyPassword(otp, record.codeHash))
  ) {
    if (record)
      await prisma.passwordResetOtp.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
    const error = new Error("The reset code is invalid or expired") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 400;
    error.code = "INVALID_OTP";
    throw error;
  }
  await prisma.passwordResetOtp.update({
    where: { id: record.id },
    data: { verifiedAt: new Date() },
  });
}

export async function resetPassword(
  email: string,
  otp: string,
  password: string,
  purpose = "CUSTOMER",
) {
  const normalizedEmail = email.toLowerCase().trim();
  const record = await prisma.passwordResetOtp.findFirst({
    where: {
      email: normalizedEmail,
      purpose,
      user: {
        status: "ACTIVE",
        role: {
          code: purpose === "ADMIN" ? "SUPER_ADMIN" : { not: "SUPER_ADMIN" },
        },
      },
      usedAt: null,
      verifiedAt: { not: null },
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });
  if (
    !record ||
    record.attempts >= 5 ||
    !(await verifyPassword(otp, record.codeHash))
  ) {
    if (record)
      await prisma.passwordResetOtp.updateMany({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
    const error = new Error(
      "Verify the reset code before choosing a new password",
    ) as Error & { statusCode?: number; code?: string };
    error.statusCode = 400;
    error.code = "RESET_NOT_VERIFIED";
    throw error;
  }
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetOtp.updateMany({
      where: {
        id: record.id,
        usedAt: null,
        verifiedAt: { not: null },
        attempts: { lt: 5 },
        expiresAt: { gt: new Date() },
      },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1)
      throw Object.assign(new Error("Reset code is invalid or expired"), {
        statusCode: 400,
        code: "INVALID_OTP",
      });
    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    });
    await tx.session.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}

export async function listAccessibleBranches(context: AuthContext) {
  const isGlobal =
    ["SUPER_ADMIN", "ADMIN", "AGENCY_ADMIN"].includes(context.role) ||
    context.roleScope === "GLOBAL";
  const allowedIds = context.branchIds?.length
    ? context.branchIds
    : context.branchId
      ? [context.branchId]
      : [];

  return prisma.branch.findMany({
    where: {
      deletedAt: null,
      status: "ACTIVE",
      ...(!isGlobal ? { id: { in: allowedIds } } : {}),
    },
    orderBy: [{ name: "asc" }],
    select: {
      id: true,
      name: true,
      code: true,
      city: true,
      state: true,
    },
  });
}

export async function selectActiveBranch(
  context: AuthContext,
  branchId: string,
) {
  const isGlobal =
    ["SUPER_ADMIN", "ADMIN", "AGENCY_ADMIN"].includes(context.role) ||
    context.roleScope === "GLOBAL";

  if (!isGlobal) {
    const forbidden = new Error(
      "Only administrators can switch branches",
    ) as Error & { statusCode?: number; code?: string };
    forbidden.statusCode = 403;
    forbidden.code = "FORBIDDEN";
    throw forbidden;
  }

  const branch = await prisma.branch.findFirst({
    where: { id: branchId, deletedAt: null, status: "ACTIVE" },
    select: { id: true, name: true, code: true },
  });
  if (!branch) {
    const notFound = new Error("Branch not found or inactive") as Error & {
      statusCode?: number;
      code?: string;
    };
    notFound.statusCode = 404;
    notFound.code = "NOT_FOUND";
    throw notFound;
  }

  await prisma.user.update({
    where: { id: context.userId },
    data: { branchId: branch.id },
  });
  invalidateSessionCache(context.userId);
  const updated = await findUserById(context.userId);
  if (!updated) throw new Error("Unable to reload account");
  return toAuthContext(updated);
}
