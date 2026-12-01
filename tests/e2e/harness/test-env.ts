/**
 * Test Environment Setup & Teardown Hooks for A-One Standalone.
 *
 * Configures test environment variables and provides auth token creation helpers.
 */

import { SignJWT } from "../../../apps/api/node_modules/jose/dist/webapi/index.js";

export const TEST_JWT_SECRET = "aone-test-secret-must-be-at-least-32-chars-long";
const secretBytes = new TextEncoder().encode(TEST_JWT_SECRET);

export interface TestAuthPayload {
  userId: string;
  email: string;
  role: "ADMIN" | "BRANCH_ADMIN" | "AGENT" | string;
  roleScope?: "GLOBAL" | "BRANCH" | string;
  branchId?: string | null;
  branchIds?: string[];
  firstName?: string;
  lastName?: string;
}

/**
 * Initializes test environment variables.
 */
export function setupTestEnvironment() {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = TEST_JWT_SECRET;
  process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://unused:unused@127.0.0.1:5432/unused_test";
  process.env.DIRECT_URL = process.env.DIRECT_URL || process.env.DATABASE_URL;
  process.env.WEB_URL = "http://localhost:3000";
  process.env.CORS_ORIGIN = "http://localhost:3000";
  process.env.AUTH_DEBUG = "0";
}

/**
 * Tears down test environment hooks.
 */
export function teardownTestEnvironment() {
  // Reset any transient test flags if needed
}

/**
 * Creates a signed JWT session token for testing different staff roles.
 */
export async function createTestSessionToken(
  payload: TestAuthPayload,
  expiresIn = "24h",
): Promise<string> {
  const sessionId = `test_sess_${Math.random().toString(36).substring(2, 9)}`;

  return new SignJWT({
    type: "session",
    realm: payload.role === "SUPER_ADMIN" ? "ADMIN" : "CUSTOMER",
    userId: payload.userId,
    email: payload.email,
    role: payload.role,
    roleScope: payload.roleScope || (payload.role === "ADMIN" ? "GLOBAL" : "BRANCH"),
    branchId: payload.branchId ?? null,
    branchIds: payload.branchIds || (payload.branchId ? [payload.branchId] : []),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience("A-One-Session")
    .setSubject(payload.userId)
    .setJti(sessionId)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(secretBytes);
}

// Automatically initialize test environment when imported
setupTestEnvironment();
