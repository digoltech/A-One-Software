/**
 * Tier 1 Feature Coverage: First-Run Setup Wizard (`/setup`, `/api/setup`)
 *
 * Requirements: ORIGINAL_REQUEST § R3, PROJECT.md § Feature 8, 9, 10, 19, 20
 *
 * Test cases:
 * - T1.1.1: GET /api/setup/status returns uninitialized state when no CompanyProfile exists.
 * - T1.1.2: POST /api/setup/initialize atomically provisions CompanyProfile, master ADMIN, and Branch.
 * - T1.1.3: POST /api/setup/initialize sets session cookie and returns success response.
 * - T1.1.4: GET /api/setup/status reports initialized immediately following setup.
 * - T1.1.5: POST /api/setup/initialize returns HTTP 403 on subsequent invocations.
 * - T1.1.6: Edge proxy gate redirects uninitialized requests to /setup and initialized to /dashboard/home.
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { startTestServer, type EphemeralServer } from "../harness/test-server.js";
import { TestClient } from "../harness/test-client.js";
import { MockDatabase } from "../harness/mock-db.js";
import { createStandaloneApp } from "../harness/test-server.js";
import { companyProfileFixture } from "../harness/test-fixtures.js";

describe("Tier 1 Feature: First-Run Setup Wizard", () => {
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

  test("T1.1.1: GET /api/setup/status returns uninitialized state when no CompanyProfile exists", async () => {
    const res = await client.get("/api/setup/status");
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.initialized).toBe(false);
    expect(body.needsSetup).toBe(true);
  });

  test("T1.1.2: POST /api/setup/initialize atomically provisions CompanyProfile, master ADMIN, and Branch", async () => {
    const payload = {
      company: {
        legalName: "A-One Transport & Tours Ltd",
        tradeName: "A-One",
        gstNumber: "24AAAAA0000A1Z5",
        currency: "INR",
        address: "123 Central Terminal Way",
        phone: "+919876543210",
        email: "contact@a-one.com",
        brandColor: "#D32F2F",
      },
      admin: {
        fullName: "System Administrator",
        email: "admin@a-one.com",
        password: "MasterSecurePassword123!",
      },
      branch: {
        name: "Central Depot & Terminal",
        code: "HQ-01",
        address: "Platform 1, Central Bus Station",
        phone: "+919876543210",
      },
    };

    const res = await client.post("/api/setup/initialize", payload);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.company.id).toBe("default");
    expect(body.company.tradeName).toBe("A-One");
    expect(body.company.legalName).toBe("A-One Transport & Tours Ltd");
    expect(body.branch.code).toBe("HQ-01");
    expect(body.user.email).toBe("admin@a-one.com");
    expect(body.user.role).toBe("ADMIN");

    // Verify stored records in mock store
    expect(db.tables.companyProfile.length).toBe(1);
    expect(db.tables.branch.length).toBe(1);
    expect(db.tables.user.length).toBe(1);
  });

  test("T1.1.3: POST /api/setup/initialize sets session cookie and returns success response", async () => {
    const payload = {
      company: {
        legalName: "A-One Transport",
        tradeName: "A-One",
      },
      admin: {
        fullName: "Admin",
        email: "admin@a-one.com",
        password: "MasterPassword123",
      },
      branch: {
        name: "Main Depot",
        code: "DEPOT-01",
      },
    };

    const res = await client.post("/api/setup/initialize", payload);
    expect(res.status).toBe(201);

    // Verify session cookie was captured in client jar
    const sessionCookie = client.getCookie("aone_session") || client.getCookie("traos_session");
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie!.length).toBeGreaterThan(20);
  });

  test("T1.1.4: GET /api/setup/status reports initialized immediately following setup", async () => {
    // 1. Initial check: uninitialized
    let res = await client.get("/api/setup/status");
    let body = await res.json();
    expect(body.initialized).toBe(false);

    // 2. Perform initialization
    await client.post("/api/setup/initialize", {
      company: { legalName: "A-One Travels", tradeName: "A-One" },
      admin: { email: "admin@a-one.com", password: "Password123!" },
      branch: { name: "Central Depot", code: "CD-01" },
    });

    // 3. Status check: now initialized
    res = await client.get("/api/setup/status");
    body = await res.json();
    expect(body.initialized).toBe(true);
    expect(body.needsSetup).toBe(false);
  });

  test("T1.1.5: POST /api/setup/initialize returns HTTP 403 on subsequent invocations", async () => {
    const setupData = {
      company: { legalName: "A-One Travels", tradeName: "A-One" },
      admin: { email: "admin@a-one.com", password: "Password123!" },
      branch: { name: "Central Depot", code: "CD-01" },
    };

    // First setup attempt -> 201
    const firstRes = await client.post("/api/setup/initialize", setupData);
    expect(firstRes.status).toBe(201);

    // Second setup attempt -> 403 ALREADY_INITIALIZED
    const secondRes = await client.post("/api/setup/initialize", {
      company: { legalName: "Hacker Transport", tradeName: "Hijack" },
      admin: { email: "attacker@bad.com", password: "Password123!" },
      branch: { name: "Rogue Branch", code: "RG-01" },
    });

    expect(secondRes.status).toBe(403);
    const body = await secondRes.json();
    expect(body.error).toBe("ALREADY_INITIALIZED");

    // Company profile must remain unchanged
    const company = db.tables.companyProfile.find((c) => c.id === "default");
    expect(company?.legalName).toBe("A-One Travels");
  });

  test("T1.1.6: Edge proxy gate redirects uninitialized requests to /setup and initialized to /dashboard/home", async () => {
    // -------------------------------------------------------------------------
    // Part 1: Uninitialized State
    // -------------------------------------------------------------------------
    db.reset();
    expect(db.tables.companyProfile.length).toBe(0);

    // 1. Uninitialized request to protected route redirects to /setup (HTTP 307)
    const uninitRes = await client.request("/dashboard/home", {
      method: "GET",
      redirect: "manual",
    });
    expect(uninitRes.status).toBe(307);
    const uninitLocation = uninitRes.headers.get("location");
    expect(uninitLocation).toBeDefined();
    expect(uninitLocation).toContain("/setup");

    // 2. Uninitialized request to /setup itself succeeds without redirect (HTTP 200)
    const setupRes = await client.get("/setup");
    expect(setupRes.status).toBe(200);
    const setupBody = await setupRes.json();
    expect(setupBody.page).toBe("setup");
    expect(setupBody.initialized).toBe(false);

    // -------------------------------------------------------------------------
    // Part 2: Initialized State
    // -------------------------------------------------------------------------
    db.tables.companyProfile.push({ ...companyProfileFixture });
    expect(db.tables.companyProfile.length).toBe(1);

    // 3. Initialized request to /setup redirects away to /dashboard/home (HTTP 307)
    const initRes = await client.request("/setup", {
      method: "GET",
      redirect: "manual",
    });
    expect(initRes.status).toBe(307);
    const initLocation = initRes.headers.get("location");
    expect(initLocation).toBeDefined();
    expect(initLocation).toContain("/dashboard/home");

    // 4. Initialized request to /dashboard/home succeeds with HTTP 200
    const dashRes = await client.get("/dashboard/home");
    expect(dashRes.status).toBe(200);
    const dashBody = await dashRes.json();
    expect(dashBody.page).toBe("dashboard");
    expect(dashBody.initialized).toBe(true);
  });
});
