import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import type { AuthContext } from "../types/auth.js";
import {
  createEmailVerificationToken,
  verifyPassword,
} from "./auth.service.js";
import { sendEmailChangeConfirmation } from "./email.service.js";
import { environment } from "../config/env.js";
import { standardRoleNames } from "@traos/shared/team-access";

function fail(statusCode: number, code: string, message: string): never {
  throw Object.assign(new Error(message), { statusCode, code });
}

const AVATAR_ROOT = path.resolve(process.cwd(), "uploads", "avatars");
const AVATAR_EXTS = ["jpg", "png", "webp"] as const;
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

function safeAvatarBase(userId: string) {
  return userId.replace(/[^a-zA-Z0-9_-]/g, "");
}

export async function findProfileAvatar(
  userId: string,
): Promise<{ filePath: string; mtimeMs: number } | null> {
  const safeId = safeAvatarBase(userId);
  if (!safeId) return null;
  for (const ext of AVATAR_EXTS) {
    const filePath = path.join(AVATAR_ROOT, `${safeId}.${ext}`);
    try {
      const info = await stat(filePath);
      if (info.isFile()) return { filePath, mtimeMs: Math.round(info.mtimeMs) };
    } catch {
      // Not found for this extension
    }
  }
  return null;
}

export async function saveProfileAvatar(
  userId: string,
  contentType: string,
  body: unknown,
) {
  if (
    !Buffer.isBuffer(body) ||
    body.length === 0 ||
    body.length > MAX_AVATAR_BYTES
  )
    fail(400, "INVALID_REQUEST", "Choose an image up to 5 MB.");
  const signatures: {
    mime: string;
    ext: (typeof AVATAR_EXTS)[number];
    matches: (buffer: Buffer) => boolean;
  }[] = [
    {
      mime: "image/jpeg",
      ext: "jpg",
      matches: (b) =>
        b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
    },
    {
      mime: "image/png",
      ext: "png",
      matches: (b) =>
        b.length >= 8 &&
        b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    },
    {
      mime: "image/webp",
      ext: "webp",
      matches: (b) =>
        b.length >= 12 &&
        b.toString("ascii", 0, 4) === "RIFF" &&
        b.toString("ascii", 8, 12) === "WEBP",
    },
  ];
  const image = signatures.find(
    (signature) => signature.mime === contentType && signature.matches(body),
  );
  if (!image)
    fail(
      415,
      "INVALID_REQUEST",
      "Only valid JPEG, PNG, and WebP images are accepted.",
    );
  const safeId = safeAvatarBase(userId);
  await mkdir(AVATAR_ROOT, { recursive: true, mode: 0o750 });
  await Promise.all(
    AVATAR_EXTS.map((ext) =>
      unlink(path.join(AVATAR_ROOT, `${safeId}.${ext}`)).catch(() => undefined),
    ),
  );
  await writeFile(path.join(AVATAR_ROOT, `${safeId}.${image.ext}`), body, {
    mode: 0o640,
  });
  return {
    avatarUrl: `/api/auth/profile/avatar/${encodeURIComponent(safeId)}?v=${Date.now()}`,
  };
}

export async function getProfile(context: AuthContext) {
  const [user, companyProfile] = await Promise.all([
    prisma.user.findUnique({
      where: { id: context.userId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        emailVerifiedAt: true,
        createdAt: true,
        branch: { select: { name: true } },
        role: { select: { name: true, code: true } },
        emailVerificationTokens: {
          where: {
            pendingEmail: { not: null },
            usedAt: null,
            expiresAt: { gt: new Date() },
          },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { pendingEmail: true },
        },
      },
    }),
    prisma.companyProfile.findUnique({
      where: { id: "default" },
      select: {
        name: true,
        email: true,
        phone: true,
        address: true,
        city: true,
        state: true,
        country: true,
      },
    }),
  ]);
  if (!user) fail(404, "NOT_FOUND", "Account not found");
  const avatar = await findProfileAvatar(user.id);
  const { emailVerificationTokens, ...details } = user;
  return {
    ...details,
    avatarUrl: avatar
      ? `/api/auth/profile/avatar/${encodeURIComponent(safeAvatarBase(user.id))}?v=${avatar.mtimeMs}`
      : null,
    agency: companyProfile,
    role: { name: standardRoleNames[user.role.code] ?? user.role.name },
    pendingEmail: emailVerificationTokens[0]?.pendingEmail ?? null,
  };
}

export async function updateProfile(
  context: AuthContext,
  input: {
    firstName?: string;
    lastName?: string;
    phone?: string | null;
    agency?: {
      name: string;
      email?: string | null;
      phone?: string | null;
      address?: string | null;
      city?: string | null;
      state?: string | null;
      country?: string | null;
    };
  },
) {
  if (
    input.agency &&
    (!["ADMIN", "AGENCY_ADMIN"].includes(context.role) ||
      !context.permissions.includes("agency:update"))
  )
    fail(403, "FORBIDDEN", "Only administrators can edit company details");
  await prisma.$transaction(async (tx) => {
    if (
      input.firstName !== undefined ||
      input.lastName !== undefined ||
      input.phone !== undefined
    )
      await tx.user.update({
        where: { id: context.userId },
        data: {
          firstName: input.firstName,
          lastName: input.lastName,
          phone: input.phone,
        },
      });
    if (input.agency)
      await tx.companyProfile.upsert({
        where: { id: "default" },
        update: input.agency,
        create: { id: "default", ...input.agency },
      });
  });
  return getProfile(context);
}

export async function requestEmailChange(
  context: AuthContext,
  email: string,
  password: string,
  webUrl?: string,
) {
  const normalized = email.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { id: context.userId },
    select: { passwordHash: true, email: true, firstName: true },
  });
  if (!user) fail(404, "NOT_FOUND", "Account not found");
  if (!(await verifyPassword(password, user.passwordHash)))
    fail(401, "INVALID_CREDENTIALS", "Current password is incorrect");
  if (normalized === user.email)
    fail(400, "INVALID_REQUEST", "Enter a different email address");
  if (
    await prisma.user.findUnique({
      where: { email: normalized },
      select: { id: true },
    })
  )
    fail(409, "CONFLICT", "This email address is already in use");
  const token = await createEmailVerificationToken(context.userId, normalized);
  const baseUrl = (webUrl || environment.WEB_URL).replace(/\/$/, "");
  try {
    await sendEmailChangeConfirmation({
      email: normalized,
      firstName: user.firstName,
      verificationUrl: `${baseUrl}/auth/verify-email?token=${encodeURIComponent(token)}`,
    });
  } catch (error) {
    await prisma.emailVerificationToken.deleteMany({
      where: { userId: context.userId, pendingEmail: normalized, usedAt: null },
    });
    throw error;
  }
  return { pendingEmail: normalized };
}

export function isEmailConflict(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}
