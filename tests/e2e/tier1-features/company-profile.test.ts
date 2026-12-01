/**
 * Tier 1 Feature Coverage: Singleton CompanyProfile & Tenancy Elimination
 *
 * Requirements: ORIGINAL_REQUEST § R3, PROJECT.md § Feature 3, 4, 5, 11, 21, 22
 *
 * Test cases:
 * - T1.2.1: GET /api/management/company fetches the singleton company record (id = "default").
 * - T1.2.2: PUT /api/management/company updates global enterprise profile settings.
 * - T1.2.3: Resource queries function without tenant header or agency ID discriminator.
 * - T1.2.4: Absence of tenant-switcher / agency-switcher UI components in workspace.
 * - T1.2.5: Natural unique constraint enforcement on bus registrations and route codes.
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { startTestServer, type EphemeralServer, createStandaloneApp } from "../harness/test-server.js";
import { TestClient } from "../harness/test-client.js";
import { MockDatabase } from "../harness/mock-db.js";
import { companyProfileFixture, adminUserFixture, hqBranchFixture } from "../harness/test-fixtures.js";
import { createTestSessionToken } from "../harness/test-env.js";

describe("Tier 1 Feature: Singleton CompanyProfile & Tenancy Elimination", () => {
  let server: EphemeralServer;
  let client: TestClient;
  let db: MockDatabase;
  let adminToken: string;

  beforeAll(async () => {
    db = new MockDatabase();
    const app = createStandaloneApp(db);
    server = await startTestServer(app);
    client = new TestClient(server.baseUrl);

    adminToken = await createTestSessionToken({
      userId: adminUserFixture.id,
      email: adminUserFixture.email,
      role: "ADMIN",
      roleScope: "GLOBAL",
    });
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(() => {
    db.reset();
    client.clearCookies();
    // Seed initial company profile
    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.branch.push({ ...hqBranchFixture });
    db.tables.user.push({ ...adminUserFixture });
  });

  test("T1.2.1: GET /api/management/company fetches the singleton company record (id = 'default')", async () => {
    client.setCookie("aone_session", adminToken);

    const res = await client.get("/api/management/company");
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data).toBeDefined();
    expect(body.data.id).toBe("default");
    expect(body.data.tradeName).toBe("A-One");
    expect(body.data.legalName).toBe("A-One Transport & Tours Ltd");
    expect(body.data.currency).toBe("INR");
  });

  test("T1.2.2: PUT /api/management/company updates global enterprise profile settings", async () => {
    client.setCookie("aone_session", adminToken);

    const updatePayload = {
      tradeName: "A-One Premier Lines",
      legalName: "A-One Transport Solutions Private Limited",
      gstNumber: "24BBBBB1111B2Z9",
      brandColor: "#B71C1C",
      phone: "+919876500000",
    };

    const res = await client.put("/api/management/company", updatePayload);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.tradeName).toBe("A-One Premier Lines");
    expect(body.data.legalName).toBe("A-One Transport Solutions Private Limited");
    expect(body.data.gstNumber).toBe("24BBBBB1111B2Z9");
    expect(body.data.brandColor).toBe("#B71C1C");
    expect(body.data.phone).toBe("+919876500000");

    // In-memory verification: exactly 1 companyProfile exists with updated values
    expect(db.tables.companyProfile.length).toBe(1);
    const stored = db.tables.companyProfile.find((c) => c.id === "default");
    expect(stored?.tradeName).toBe("A-One Premier Lines");
  });

  test("T1.2.3: Resource queries function without tenant header or agency ID discriminator", async () => {
    client.setCookie("aone_session", adminToken);

    // Queries to branches and fleet must NOT require any x-tenant-id or agencyId parameter
    const branchRes = await client.get("/api/branches");
    expect(branchRes.status).toBe(200);
    const branchBody = await branchRes.json();
    expect(branchBody.success).toBe(true);
    expect(Array.isArray(branchBody.data)).toBe(true);
    expect(branchBody.data[0].code).toBe("HQ-01");

    // Bus creation operates cleanly without agencyId foreign key
    const busRes = await client.post("/api/transport/buses", {
      busNumber: "A1-202",
      registrationNumber: "GJ-01-XX-9999",
      make: "Scania",
      totalSeats: 45,
      branchId: "branch-hq",
    });
    expect(busRes.status).toBe(201);
    const busBody = await busRes.json();
    expect(busBody.data.registrationNumber).toBe("GJ-01-XX-9999");
    expect(busBody.data.agencyId).toBeUndefined();
  });

  test("T1.2.4: Absence of tenant-switcher / agency-switcher UI components in workspace", async () => {
    // Read workspace navigation definitions
    const navFile = await Bun.file("apps/web/src/ui/workspace-navigation.ts").text();

    // Verify workspace navigation contains no agency switching items
    expect(navFile).not.toContain("agency-switcher");
    expect(navFile).not.toContain("tenant-switcher");
    expect(navFile).not.toContain("/agencies/switch");
  });

  test("T1.2.5: Natural unique constraint enforcement on bus registrations and route codes", async () => {
    client.setCookie("aone_session", adminToken);

    // 1. Create initial bus
    const firstBusRes = await client.post("/api/transport/buses", {
      busNumber: "A1-301",
      registrationNumber: "GJ-01-ZZ-5555",
      make: "BharatBenz",
      totalSeats: 40,
    });
    expect(firstBusRes.status).toBe(201);

    // 2. Duplicate registration number must be rejected with 409 DUPLICATE_REGISTRATION
    const duplicateBusRes = await client.post("/api/transport/buses", {
      busNumber: "A1-302",
      registrationNumber: "GJ-01-ZZ-5555", // Same registration
      make: "Tata",
      totalSeats: 36,
    });
    expect(duplicateBusRes.status).toBe(409);
    const dupBusBody = await duplicateBusRes.json();
    expect(dupBusBody.error).toBe("DUPLICATE_REGISTRATION");

    // 3. Create initial route
    const firstRouteRes = await client.post("/api/transport/routes", {
      code: "ROUTE-DEL-JAI",
      source: "Delhi",
      destination: "Jaipur",
    });
    expect(firstRouteRes.status).toBe(201);

    // 4. Duplicate route code must be rejected with 409 DUPLICATE_ROUTE_CODE
    const duplicateRouteRes = await client.post("/api/transport/routes", {
      code: "ROUTE-DEL-JAI", // Same code
      source: "Delhi Kashmere Gate",
      destination: "Jaipur Sindhi Camp",
    });
    expect(duplicateRouteRes.status).toBe(409);
    const dupRouteBody = await duplicateRouteRes.json();
    expect(dupRouteBody.error).toBe("DUPLICATE_ROUTE_CODE");
  });
});
