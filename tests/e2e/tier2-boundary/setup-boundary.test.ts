/**
 * Tier 2 Boundary & Corner Cases: First-Run Setup Wizard
 *
 * Requirements: ORIGINAL_REQUEST § R3, PROJECT.md § Feature 8, 9, 10, 19, 20
 *
 * Test cases:
 * - T2.1.1: Uninitialized system redirects incoming requests to /setup (HTTP 307)
 * - T2.1.2: Initialized system redirects away from /setup to /dashboard/home (HTTP 307)
 * - T2.1.3: Raw POST injection against /api/setup/initialize on initialized system returns HTTP 403 ALREADY_INITIALIZED
 * - T2.1.4: Invalid setup payload returns HTTP 400 with validation failure details / Zod errors
 * - T2.1.5: Transactional rollback on partial failure guarantees zero orphaned records in database
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { startTestServer, type EphemeralServer, createStandaloneApp } from "../harness/test-server.js";
import { TestClient } from "../harness/test-client.js";
import { MockDatabase } from "../harness/mock-db.js";
import { companyProfileFixture, adminUserFixture, hqBranchFixture } from "../harness/test-fixtures.js";

describe("Tier 2 Boundary: Setup Wizard", () => {
  let server: EphemeralServer;
  let client: TestClient;
  let db: MockDatabase;

  beforeAll(async () => {
    db = new MockDatabase();
    const app = createStandaloneApp(db);
    server = await startTestServer(app);
    client = new TestClient(server.baseUrl);
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(() => {
    db.reset();
    client.clearCookies();
  });

  test("T2.1.1: Uninitialized system redirects incoming requests to /setup (HTTP 307)", async () => {
    // Database has 0 company profiles (uninitialized state)
    expect(db.tables.companyProfile.length).toBe(0);

    // Request protected application path with redirect: manual
    const res = await client.request("/dashboard/home", {
      method: "GET",
      redirect: "manual",
    });

    expect(res.status).toBe(307);
    const location = res.headers.get("location");
    expect(location).toBeDefined();
    expect(location).toContain("/setup");

    // GET /setup itself returns 200 without redirect loop
    const setupRes = await client.get("/setup");
    expect(setupRes.status).toBe(200);
    const body = await setupRes.json();
    expect(body.page).toBe("setup");
    expect(body.initialized).toBe(false);
  });

  test("T2.1.2: Initialized system redirects away from /setup to /dashboard/home (HTTP 307)", async () => {
    // Seed initialized system state
    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.branch.push({ ...hqBranchFixture });
    db.tables.user.push({ ...adminUserFixture });

    expect(db.tables.companyProfile.length).toBe(1);

    // Request /setup on initialized system with redirect: manual
    const res = await client.request("/setup", {
      method: "GET",
      redirect: "manual",
    });

    expect(res.status).toBe(307);
    const location = res.headers.get("location");
    expect(location).toBeDefined();
    expect(location).toContain("/dashboard/home");

    // Request /dashboard/home succeeds with HTTP 200
    const dashRes = await client.get("/dashboard/home");
    expect(dashRes.status).toBe(200);
    const body = await dashRes.json();
    expect(body.page).toBe("dashboard");
    expect(body.initialized).toBe(true);
  });

  test("T2.1.3: Raw POST injection against /api/setup/initialize on initialized system returns HTTP 403 ALREADY_INITIALIZED", async () => {
    // 1. Initialize system legitimately
    const initPayload = {
      company: {
        legalName: "A-One Transport & Tours Ltd",
        tradeName: "A-One",
        gstNumber: "24AAAAA0000A1Z5",
        currency: "INR",
        phone: "+919876543210",
        email: "admin@a-one.com",
      },
      admin: {
        fullName: "Master Administrator",
        email: "admin@a-one.com",
        password: "MasterSecurePassword123!",
      },
      branch: {
        name: "Central Terminal Depot",
        code: "HQ-01",
      },
    };

    const firstRes = await client.post("/api/setup/initialize", initPayload);
    expect(firstRes.status).toBe(201);
    expect(db.tables.companyProfile.length).toBe(1);

    // 2. Malicious second setup attempt (raw POST injection)
    const attackerPayload = {
      company: {
        legalName: "Hostile Hijackers LLC",
        tradeName: "Hijack",
      },
      admin: {
        fullName: "Attacker",
        email: "attacker@malicious.com",
        password: "AttackerPassword123!",
      },
      branch: {
        name: "Rogue Depot",
        code: "ROGUE-01",
      },
    };

    const hijackRes = await client.post("/api/setup/initialize", attackerPayload);
    expect(hijackRes.status).toBe(403);

    const hijackBody = await hijackRes.json();
    expect(hijackBody.error).toBe("ALREADY_INITIALIZED");

    // 3. Verify original company and user records were NOT modified or overwritten
    const company = db.tables.companyProfile.find((c) => c.id === "default");
    expect(company?.legalName).toBe("A-One Transport & Tours Ltd");
    expect(company?.tradeName).toBe("A-One");

    const admin = db.tables.user.find((u) => u.role === "ADMIN");
    expect(admin?.email).toBe("admin@a-one.com");
    expect(admin?.fullName).toBe("Master Administrator");

    // No secondary company or rogue branch added
    expect(db.tables.companyProfile.length).toBe(1);
    expect(db.tables.branch.length).toBe(1);
  });

  test("T2.1.4: Invalid setup payload returns HTTP 400 with validation failure details / Zod errors", async () => {
    // Subtest A: Empty payload
    const emptyRes = await client.post("/api/setup/initialize", {});
    expect(emptyRes.status).toBe(400);
    const emptyBody = await emptyRes.json();
    expect(emptyBody.error).toBe("VALIDATION_FAILED");
    expect(Array.isArray(emptyBody.errors)).toBe(true);
    expect(emptyBody.errors.length).toBeGreaterThan(0);

    // Subtest B: Missing branch code
    const missingBranchCode = {
      company: { legalName: "A-One Transport", tradeName: "A-One" },
      admin: { email: "admin@a-one.com", password: "Password123!" },
      branch: { name: "Central Station" }, // missing code
    };
    const resB = await client.post("/api/setup/initialize", missingBranchCode);
    expect(resB.status).toBe(400);
    const bodyB = await resB.json();
    expect(bodyB.error).toBe("VALIDATION_FAILED");

    // Subtest C: Invalid email format
    const invalidEmail = {
      company: { legalName: "A-One Transport", tradeName: "A-One" },
      admin: { email: "not-an-email", password: "Password123!" },
      branch: { name: "Central Station", code: "HQ-01" },
    };
    const resC = await client.post("/api/setup/initialize", invalidEmail);
    expect(resC.status).toBe(400);

    // Subtest D: Weak password (< 8 chars)
    const weakPass = {
      company: { legalName: "A-One Transport", tradeName: "A-One" },
      admin: { email: "admin@a-one.com", password: "123" },
      branch: { name: "Central Station", code: "HQ-01" },
    };
    const resD = await client.post("/api/setup/initialize", weakPass);
    expect(resD.status).toBe(400);
    const bodyD = await resD.json();
    expect(bodyD.error).toBe("WEAK_PASSWORD");

    // Ensure database remained clean through all invalid attempts
    expect(db.tables.companyProfile.length).toBe(0);
    expect(db.tables.branch.length).toBe(0);
    expect(db.tables.user.length).toBe(0);
  });

  test("T2.1.5: Transactional rollback on partial failure guarantees zero orphaned records in database", async () => {
    expect(db.tables.companyProfile.length).toBe(0);
    expect(db.tables.branch.length).toBe(0);
    expect(db.tables.user.length).toBe(0);

    const payloadWithSimulatedFailure = {
      company: {
        legalName: "Rollback Test Transport Ltd",
        tradeName: "RollbackTest",
      },
      admin: {
        fullName: "Admin Failed",
        email: "failadmin@a-one.com",
        password: "Password123!",
      },
      branch: {
        name: "Fail Depot",
        code: "FAIL-01",
      },
      simulateFailure: true,
    };

    const res = await client.post("/api/setup/initialize", payloadWithSimulatedFailure);
    expect(res.status).toBe(500);

    const body = await res.json();
    expect(body.error).toBe("TRANSACTION_FAILED");

    // Crucial rollback verification: No orphaned records in any table
    expect(db.tables.companyProfile.length).toBe(0);
    expect(db.tables.branch.length).toBe(0);
    expect(db.tables.user.length).toBe(0);

    // Subsequent valid setup must now succeed cleanly without collision
    const validPayload = {
      company: {
        legalName: "A-One Clean Recovered Ltd",
        tradeName: "A-One",
      },
      admin: {
        fullName: "Clean Admin",
        email: "clean@a-one.com",
        password: "Password123!",
      },
      branch: {
        name: "Recovered Depot",
        code: "REC-01",
      },
    };

    const retryRes = await client.post("/api/setup/initialize", validPayload);
    expect(retryRes.status).toBe(201);
    expect(db.tables.companyProfile.length).toBe(1);
    expect(db.tables.branch.length).toBe(1);
    expect(db.tables.user.length).toBe(1);
  });
});
