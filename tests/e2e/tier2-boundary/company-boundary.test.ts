/**
 * Tier 2 Boundary & Corner Cases: Singleton CompanyProfile & Enterprise Settings
 *
 * Requirements: ORIGINAL_REQUEST § R3, PROJECT.md § Feature 3, 4, 10
 *
 * Test cases:
 * - T2.2.1: Duplicate setup attempt rejected (subsequent setup returns HTTP 403 ALREADY_INITIALIZED)
 * - T2.2.2: Invalid GST format rejected (non-compliant GST format returns HTTP 400 INVALID_GST_FORMAT)
 * - T2.2.3: Singleton count <= 1 invariant strictly enforced (table count never exceeds 1)
 * - T2.2.4: Uninitialized company access handled gracefully with HTTP 412 SETUP_REQUIRED
 * - T2.2.5: Invalid currency code rejected (non-3-letter ISO code returns HTTP 400 INVALID_CURRENCY)
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { startTestServer, type EphemeralServer, createStandaloneApp } from "../harness/test-server.js";
import { TestClient } from "../harness/test-client.js";
import { MockDatabase } from "../harness/mock-db.js";
import { companyProfileFixture, adminUserFixture, hqBranchFixture } from "../harness/test-fixtures.js";
import { createTestSessionToken } from "../harness/test-env.js";

describe("Tier 2 Boundary: CompanyProfile", () => {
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
  });

  test("T2.2.1: Duplicate setup attempt rejected (subsequent setup returns HTTP 403 ALREADY_INITIALIZED)", async () => {
    // 1. Initial setup
    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.branch.push({ ...hqBranchFixture });
    db.tables.user.push({ ...adminUserFixture });

    // 2. Duplicate attempt
    const duplicateRes = await client.post("/api/setup/initialize", {
      company: {
        legalName: "Second Company Ltd",
        tradeName: "Company 2",
      },
      admin: {
        fullName: "Another Admin",
        email: "second.admin@a-one.com",
        password: "Password123!",
      },
      branch: {
        name: "Second Depot",
        code: "DEP-02",
      },
    });

    expect(duplicateRes.status).toBe(403);
    const body = await duplicateRes.json();
    expect(body.error).toBe("ALREADY_INITIALIZED");
    expect(body.message).toContain("already initialized");

    // Company table count must strictly remain 1
    expect(db.tables.companyProfile.length).toBe(1);
    expect(db.tables.companyProfile[0].id).toBe("default");
    expect(db.tables.companyProfile[0].tradeName).toBe("A-One");
  });

  test("T2.2.2: Invalid GST format rejected (non-compliant GST format returns HTTP 400 INVALID_GST_FORMAT)", async () => {
    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.user.push({ ...adminUserFixture });
    client.setCookie("aone_session", adminToken);

    // Test invalid GST patterns (Standard Indian GSTIN is 15 alphanumeric characters: 2 state + 5 PAN chars + 4 digits + 1 entity + 1 char + Z + 1 check digit)
    const invalidGstInputs = [
      "INVALID_GST",
      "12345",
      "24AAAAA0000A1Z!", // invalid special character
      "24AAAAA0000A1Z5EXTRA", // too long (>15)
      "24AAAAA0000A1", // too short (<15)
    ];

    for (const invalidGst of invalidGstInputs) {
      const res = await client.put("/api/management/company", { gstNumber: invalidGst });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("INVALID_GST_FORMAT");
    }

    // Valid 15-character GST format must be accepted
    const validGst = "24BBBBB1111B2Z9";
    const validRes = await client.put("/api/management/company", { gstNumber: validGst });
    expect(validRes.status).toBe(200);
    const validBody = await validRes.json();
    expect(validBody.success).toBe(true);
    expect(validBody.data.gstNumber).toBe(validGst);
  });

  test("T2.2.3: Singleton count <= 1 invariant strictly enforced (table count never exceeds 1)", async () => {
    const prisma = db.createClient();

    // Verify initial count is 0
    const count0 = await prisma.companyProfile.count();
    expect(count0).toBe(0);

    // Create the first company profile
    await prisma.companyProfile.create({
      data: {
        id: "default",
        tradeName: "A-One",
        legalName: "A-One Transport & Tours Ltd",
        currency: "INR",
      },
    });

    const count1 = await prisma.companyProfile.count();
    expect(count1).toBe(1);

    // Attempting to create a second company record must violate singleton invariant
    let thrownError: Error | null = null;
    try {
      await prisma.companyProfile.create({
        data: {
          id: "second-company",
          tradeName: "Illegal Second Agency",
          legalName: "Illegal Agency LLC",
        },
      });
    } catch (err: any) {
      thrownError = err;
    }

    expect(thrownError).not.toBeNull();
    expect(thrownError?.message).toContain("SINGLETON_VIOLATION");

    // Invariant check: Table count must remain exactly 1
    const finalCount = await prisma.companyProfile.count();
    expect(finalCount).toBe(1);
    expect(db.tables.companyProfile.length).toBe(1);
  });

  test("T2.2.4: Uninitialized company access handled gracefully with HTTP 412 SETUP_REQUIRED", async () => {
    // Database has 0 company profiles
    expect(db.tables.companyProfile.length).toBe(0);

    // Requesting company settings before setup must return graceful HTTP 412
    const res = await client.get("/api/management/company");
    expect(res.status).toBe(412);

    const body = await res.json();
    expect(body.error).toBe("SETUP_REQUIRED");
    expect(body.message).toContain("initialized");

    // Updating company settings before setup must also return graceful HTTP 412
    client.setCookie("aone_session", adminToken);
    const putRes = await client.put("/api/management/company", { tradeName: "New Name" });
    expect(putRes.status).toBe(412);
    const putBody = await putRes.json();
    expect(putBody.error).toBe("SETUP_REQUIRED");
  });

  test("T2.2.5: Invalid currency code rejected (non-3-letter ISO code returns HTTP 400 INVALID_CURRENCY)", async () => {
    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.user.push({ ...adminUserFixture });
    client.setCookie("aone_session", adminToken);

    // Test non-compliant currency inputs (ISO 4217 specifies 3 uppercase alpha characters)
    const invalidCurrencies = ["TOOLONG", "us", "12", "$$$", "inr_rupee", ""];

    for (const cur of invalidCurrencies) {
      const res = await client.put("/api/management/company", { currency: cur });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("INVALID_CURRENCY");
    }

    // Valid 3-letter currency codes must be accepted
    const validCurrencies = ["INR", "USD", "EUR", "AED"];
    for (const validCur of validCurrencies) {
      const res = await client.put("/api/management/company", { currency: validCur });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.currency).toBe(validCur);
    }
  });
});
