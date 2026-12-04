import { describe, expect, test } from "bun:test";
import type { NextFunction, Request, Response } from "express";
import { register } from "../controllers/auth.controller.js";
import { AUTH_COOKIE, authCookieValue } from "../utils/cookies.js";
import { requireSameOrigin } from "../middleware/csrf.js";
import {
  requirePermission,
  requireRole,
  requireTenantAccess,
} from "../middleware/auth.js";
import { canAccessTenant } from "../middleware/tenant-policy.js";
import { environment } from "../config/env.js";
import type { AuthContext } from "../types/auth.js";

function mockResponse() {
  const headers: Record<string, string> = {};
  const state = {
    code: 200,
    body: null as { error?: { code?: string } } | null,
    headers,
  };
  const res = {
    setHeader: (key: string, value: string) => {
      headers[key] = value;
    },
    status: (code: number) => {
      state.code = code;
      return res;
    },
    json: (body: { error?: { code?: string } } | null) => {
      state.body = body;
      return res;
    },
  };
  return { state, res: res as unknown as Response };
}

describe("A-One Security Hardening Controls", () => {
  test("Public registration rejects incomplete payloads with 400 INVALID_REQUEST", async () => {
    const { state, res } = mockResponse();
    const req = {
      body: {
        firstName: "Test",
        lastName: "User",
        email: "not-an-email",
        password: "Password123!",
      },
    } as Request;

    await register(req, res);
    expect(state.code).toBe(400);
    expect(state.body?.error?.code).toBe("INVALID_REQUEST");
  });

  test("Session cookies use aone_session with strict HttpOnly and SameSite=Lax flags", () => {
    expect(AUTH_COOKIE).toBe("aone_session");
    const prodCookie = authCookieValue("sample-jwt", "ADMIN", true);
    expect(prodCookie).toContain("aone_session=sample-jwt");
    expect(prodCookie).toContain("HttpOnly");
    expect(prodCookie).toContain("SameSite=Lax");
    expect(prodCookie).toContain("Secure");

    const devCookie = authCookieValue("sample-jwt", "AGENT", false);
    expect(devCookie).toContain("aone_session=sample-jwt");
    expect(devCookie).not.toContain("Secure");
  });

  test("CSRF protection rejects missing or mismatched origins for aone_session cookie writes", () => {
    for (const origin of [
      undefined,
      "https://evil.example.com",
      "http://localhost:9999",
    ]) {
      const { state, res } = mockResponse();
      let calledNext = false;
      const req = {
        method: "POST",
        headers: { cookie: "aone_session=valid-token" },
        get: (header: string) =>
          header.toLowerCase() === "origin" ? origin : undefined,
      } as unknown as Request;

      requireSameOrigin(req, res, (() => {
        calledNext = true;
      }) as NextFunction);

      expect(state.code).toBe(403);
      expect(calledNext).toBe(false);
    }

    const { res } = mockResponse();
    let calledNext = false;
    const req = {
      method: "POST",
      headers: { cookie: "aone_session=valid-token" },
      get: (header: string) =>
        header.toLowerCase() === "origin"
          ? new URL(environment.CORS_ORIGIN ?? environment.WEB_URL).origin
          : undefined,
    } as unknown as Request;

    requireSameOrigin(req, res, (() => {
      calledNext = true;
    }) as NextFunction);
    expect(calledNext).toBe(true);
  });

  test("Branch isolation enforces scoped access for AGENT and full access for ADMIN", () => {
    const adminAuth: AuthContext = {
      userId: "u-admin",
      agencyId: null,
      email: "admin@aone.local",
      firstName: "Admin",
      lastName: "User",
      role: "ADMIN",
      roleScope: "GLOBAL",
      permissions: [],
      branchId: "branch-1",
      branchIds: ["branch-1"],
      emailVerified: true,
      onboardingCompleted: true,
    };

    const agentAuth: AuthContext = {
      userId: "u-agent",
      agencyId: null,
      email: "agent@aone.local",
      firstName: "Branch",
      lastName: "Agent",
      role: "AGENT",
      roleScope: "BRANCH",
      permissions: ["booking:read"],
      branchId: "branch-1",
      branchIds: ["branch-1"],
      emailVerified: true,
      onboardingCompleted: true,
    };

    expect(canAccessTenant(adminAuth, undefined, "branch-2")).toBe(true);
    expect(canAccessTenant(agentAuth, undefined, "branch-1")).toBe(true);
    expect(canAccessTenant(agentAuth, undefined, "branch-2")).toBe(false);

    // Verify middleware enforcement
    const { state, res } = mockResponse();
    let passed = false;
    const middleware = requireTenantAccess(() => ({ branchId: "branch-2" }));
    middleware({ auth: agentAuth } as unknown as Request, res, (() => {
      passed = true;
    }) as NextFunction);

    expect(state.code).toBe(403);
    expect(passed).toBe(false);
  });

  test("RBAC middleware rejects unauthenticated and unauthorized roles/permissions", () => {
    const agentAuth: AuthContext = {
      userId: "u-agent",
      agencyId: null,
      email: "agent@aone.local",
      firstName: "Branch",
      lastName: "Agent",
      role: "AGENT",
      roleScope: "BRANCH",
      permissions: ["booking:read"],
      branchId: "branch-1",
      branchIds: ["branch-1"],
      emailVerified: true,
      onboardingCompleted: true,
    };

    const roleGate = requireRole("ADMIN");
    const { state: s1, res: r1 } = mockResponse();
    roleGate({} as Request, r1, (() => {}) as NextFunction);
    expect(s1.code).toBe(401);

    const { state: s2, res: r2 } = mockResponse();
    roleGate(
      { auth: agentAuth } as unknown as Request,
      r2,
      (() => {}) as NextFunction,
    );
    expect(s2.code).toBe(403);

    const permGate = requirePermission("finance:settlement");
    const { state: s3, res: r3 } = mockResponse();
    permGate(
      { auth: agentAuth } as unknown as Request,
      r3,
      (() => {}) as NextFunction,
    );
    expect(s3.code).toBe(403);
  });
});
