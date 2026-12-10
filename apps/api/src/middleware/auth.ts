import type { NextFunction, Request, Response } from "express";
import {
  verifySession,
  toAuthContext,
  accountIsActive,
} from "../services/auth.service.js";
import { AUTH_COOKIE, ADMIN_COOKIE, readCookie } from "../utils/cookies.js";
import { sendError } from "../utils/api-response.js";
import { canAccessTenant } from "./tenant-policy.js";

export async function authenticate(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  // Routers may overlap (for example booking payments). Authenticate once per request,
  // while retaining a fresh database session/permission check on every new request.
  if (request.auth) return next();
  try {
    const adminToken = readCookie(request, ADMIN_COOKIE);
    const customerToken =
      readCookie(request, AUTH_COOKIE) ?? readBearerToken(request);
    const adminRoute =
      /^\/api\/(super-admin|admin|platform)(\/|$)/.test(request.originalUrl) ||
      request.get("X-Auth-Realm") === "ADMIN";
    const token = adminRoute ? adminToken : (customerToken ?? adminToken);
    const realm =
      token && token === adminToken && (adminRoute || !customerToken)
        ? "ADMIN"
        : "CUSTOMER";
    if (!token)
      return sendError(
        response,
        401,
        "UNAUTHENTICATED",
        "Authentication is required",
      );
    const user = await verifySession(token, realm);
    if (!user || !accountIsActive(user))
      return sendError(
        response,
        401,
        "INVALID_SESSION",
        "Authentication is invalid or expired",
      );
    request.auth = toAuthContext(user);
    if (
      !request.auth.emailVerified &&
      !["/me", "/verify-email/resend"].includes(request.path)
    )
      return sendError(
        response,
        403,
        "EMAIL_VERIFICATION_REQUIRED",
        "Verify your email address to continue",
      );
    return next();
  } catch {
    return sendError(
      response,
      401,
      "INVALID_SESSION",
      "Authentication is invalid or expired",
    );
  }
}

const platformMutationAllowlist = [
  ["POST", /^\/api\/super-admin\/auth\//],
  ["DELETE", /^\/api\/super-admin\/auth\/sessions\//],
  ["PATCH", /^\/api\/super-admin\/auth\/profile$/],
  ["POST", /^\/api\/notifications\/push\/(subscriptions|test)$/],
  ["DELETE", /^\/api\/notifications\/push\/subscriptions$/],
  ["POST", /^\/api\/admin\/billing\/(plans|prices)$/],
  ["POST", /^\/api\/auth\/(logout|verify-email\/resend)$/],
  ["PATCH", /^\/api\/auth\/profile$/],
  ["POST", /^\/api\/agencies$/],
  ["PATCH", /^\/api\/agencies\/[^/]+$/],
  ["DELETE", /^\/api\/agencies\/[^/]+$/],
  ["POST", /^\/api\/agencies\/[^/]+\/restore$/],
  ["PUT", /^\/api\/admin\/agencies\/[^/]+\/subscription$/],
  ["POST", /^\/api\/subscription\/invoices$/],
  ["POST", /^\/api\/subscription\/invoices\/[^/]+\/paid$/],
  ["POST", /^\/api\/privacy\/requests\/[^/]+\/review$/],
  ["PUT", /^\/api\/notifications\/preferences$/],
  ["POST", /^\/api\/notifications\/[^/]+\/(read|unread)$/],
  ["DELETE", /^\/api\/notifications\/[^/]+$/],
] as const;

export function billingRecoveryRoute(url: string) {
  const path = url.split("?")[0];
  return /^\/api\/(billing(?:\/|$)|notifications(?:\/|$)|auth\/(?:me|logout|profile(?:\/|$)|verify-email(?:\/|$)|forgot-password(?:\/|$)))/.test(
    path,
  );
}

export function isPlatformMutationAllowed(method: string, path: string) {
  const normalizedMethod = method.toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(normalizedMethod)) return true;
  const normalizedPath = path.split("?")[0].replace(/\/$/, "");
  return platformMutationAllowlist.some(
    ([allowedMethod, pattern]) =>
      allowedMethod === normalizedMethod && pattern.test(normalizedPath),
  );
}

function readBearerToken(request: Request) {
  const value = request.headers.authorization;
  return value?.startsWith("Bearer ") ? value.slice(7) : undefined;
}

export function requireRole(...roles: string[]) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (!request.auth)
      return sendError(
        response,
        401,
        "UNAUTHENTICATED",
        "Authentication is required",
      );
    if (!roles.includes(request.auth.role))
      return sendError(
        response,
        403,
        "FORBIDDEN",
        "You do not have access to this resource",
      );
    return next();
  };
}

export function requirePermission(permission: string) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (!request.auth)
      return sendError(
        response,
        401,
        "UNAUTHENTICATED",
        "Authentication is required",
      );
    if (
      request.auth.role !== "SUPER_ADMIN" &&
      !request.auth.permissions.includes(permission)
    )
      return sendError(
        response,
        403,
        "FORBIDDEN",
        "You do not have permission to perform this action",
      );
    return next();
  };
}

export function requireAnyPermission(...permissions: string[]) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (!request.auth)
      return sendError(
        response,
        401,
        "UNAUTHENTICATED",
        "Authentication is required",
      );
    if (
      request.auth.role !== "SUPER_ADMIN" &&
      !permissions.some((permission) =>
        request.auth!.permissions.includes(permission),
      )
    )
      return sendError(
        response,
        403,
        "FORBIDDEN",
        "You do not have permission to perform this action",
      );
    return next();
  };
}

export function requireTenantAccess(
  getTarget: (request: Request) => { agencyId?: string; branchId?: string },
) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (!request.auth)
      return sendError(
        response,
        401,
        "UNAUTHENTICATED",
        "Authentication is required",
      );
    const target = getTarget(request);
    if (!canAccessTenant(request.auth, target.agencyId, target.branchId))
      return sendError(
        response,
        403,
        "FORBIDDEN",
        "You do not have access to this resource or branch",
      );
    return next();
  };
}
