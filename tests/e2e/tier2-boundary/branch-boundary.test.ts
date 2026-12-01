/**
 * Tier 2 Boundary & Corner Cases: Internal Branch Scoping & Role Boundaries
 *
 * Requirements: ORIGINAL_REQUEST § R3, PROJECT.md § Feature 7, 12, 57
 *
 * Test cases:
 * - T2.3.1: Cross-branch booking mutation (cancellation/modification) returns HTTP 403 FORBIDDEN
 * - T2.3.2: Cross-branch cash drawer reporting denial returns HTTP 403 FORBIDDEN
 * - T2.3.3: Deactivated branch returns HTTP 400 BRANCH_INACTIVE
 * - T2.3.4: Unassigned agent fallback returns HTTP 400 UNASSIGNED_AGENT
 * - T2.3.5: Multi-branch boundary enforcement (ADMIN accesses all branches; scoped roles only access assigned branch)
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { startTestServer, type EphemeralServer, createStandaloneApp } from "../harness/test-server.js";
import { TestClient } from "../harness/test-client.js";
import { MockDatabase } from "../harness/mock-db.js";
import {
  companyProfileFixture,
  adminUserFixture,
  branchAdminUserFixture,
  counterAgentUserFixture,
  hqBranchFixture,
  counterBranchFixture,
  tripFixture,
} from "../harness/test-fixtures.js";
import { createTestSessionToken } from "../harness/test-env.js";

describe("Tier 2 Boundary: Branch Scoping & Boundaries", () => {
  let server: EphemeralServer;
  let client: TestClient;
  let db: MockDatabase;

  let adminToken: string;
  let hqManagerToken: string;
  let counterAgentToken: string;
  let unassignedAgentToken: string;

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

    hqManagerToken = await createTestSessionToken({
      userId: branchAdminUserFixture.id,
      email: branchAdminUserFixture.email,
      role: "BRANCH_ADMIN",
      roleScope: "BRANCH",
      branchId: hqBranchFixture.id,
      branchIds: [hqBranchFixture.id],
    });

    counterAgentToken = await createTestSessionToken({
      userId: counterAgentUserFixture.id,
      email: counterAgentUserFixture.email,
      role: "AGENT",
      roleScope: "BRANCH",
      branchId: counterBranchFixture.id,
      branchIds: [counterBranchFixture.id],
    });

    unassignedAgentToken = await createTestSessionToken({
      userId: "usr-unassigned-agent",
      email: "floating.clerk@a-one.com",
      role: "AGENT",
      roleScope: "BRANCH",
      branchId: null,
      branchIds: [],
    });
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(() => {
    db.reset();
    client.clearCookies();

    // Baseline setup: company, 2 branches, trip
    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.branch.push({ ...hqBranchFixture }, { ...counterBranchFixture });
    db.tables.user.push(
      { ...adminUserFixture },
      { ...branchAdminUserFixture },
      { ...counterAgentUserFixture },
    );
    db.tables.trip.push({ ...tripFixture });
  });

  test("T2.3.1: Cross-branch booking mutation (cancellation/modification) returns HTTP 403 FORBIDDEN", async () => {
    // 1. Create a confirmed booking belonging to Central HQ branch
    const hqBooking = {
      id: "book-hq-001",
      pnr: "A1-2026-1001",
      tripId: tripFixture.id,
      branchId: hqBranchFixture.id,
      seats: ["02A"],
      totalAmount: 600,
      paidAmount: 600,
      status: "CONFIRMED",
      paymentStatus: "PAID",
      bookedById: branchAdminUserFixture.id,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    db.tables.booking.push(hqBooking);

    // 2. Log in as counter agent assigned to Surat Station Counter
    client.setCookie("aone_session", counterAgentToken);

    // 3. Attempting to view or mutate HQ booking from Surat counter must return HTTP 403
    const viewRes = await client.get(`/api/bookings/${hqBooking.id}`);
    expect(viewRes.status).toBe(403);
    const viewBody = await viewRes.json();
    expect(viewBody.error).toBe("FORBIDDEN");

    const cancelRes = await client.post(`/api/bookings/${hqBooking.id}/cancel`, {
      reason: "Unauthorized attempt",
    });
    expect(cancelRes.status).toBe(403);
    const cancelBody = await cancelRes.json();
    expect(cancelBody.error).toBe("FORBIDDEN");

    // 4. Booking status must remain unchanged in database
    const bookingInDb = db.tables.booking.find((b) => b.id === hqBooking.id);
    expect(bookingInDb?.status).toBe("CONFIRMED");
  });

  test("T2.3.2: Cross-branch cash drawer reporting denial returns HTTP 403 FORBIDDEN", async () => {
    // Seed cash drawer transactions across both branches
    db.tables.financeLedger.push(
      {
        id: "ledg-hq-1",
        type: "PAYMENT",
        category: "TICKET_SALE",
        amount: 1200,
        direction: "CREDIT",
        branchId: hqBranchFixture.id,
        createdAt: new Date(),
      },
      {
        id: "ledg-counter-1",
        type: "PAYMENT",
        category: "TICKET_SALE",
        amount: 600,
        direction: "CREDIT",
        branchId: counterBranchFixture.id,
        createdAt: new Date(),
      },
    );

    // 1. Counter agent attempts to query cash drawer of HQ branch
    client.setCookie("aone_session", counterAgentToken);
    const crossBranchRes = await client.get(`/api/finance/drawer?branchId=${hqBranchFixture.id}`);
    expect(crossBranchRes.status).toBe(403);
    const crossBody = await crossBranchRes.json();
    expect(crossBody.error).toBe("FORBIDDEN");

    // 2. Counter agent querying their own branch cash drawer succeeds
    const ownBranchRes = await client.get(`/api/finance/drawer?branchId=${counterBranchFixture.id}`);
    expect(ownBranchRes.status).toBe(200);
    const ownBody = await ownBranchRes.json();
    expect(ownBody.success).toBe(true);
    expect(ownBody.totalCash).toBe(600);
    expect(ownBody.branchId).toBe(counterBranchFixture.id);

    // 3. Master ADMIN querying cash drawer can access any branch
    client.setCookie("aone_session", adminToken);
    const adminHqRes = await client.get(`/api/finance/drawer?branchId=${hqBranchFixture.id}`);
    expect(adminHqRes.status).toBe(200);
    const adminHqBody = await adminHqRes.json();
    expect(adminHqBody.totalCash).toBe(1200);
  });

  test("T2.3.3: Deactivated branch returns HTTP 400 BRANCH_INACTIVE", async () => {
    // Mark the counter branch as deactivated (e.g. branch temporarily closed)
    const deactivatedBranch = db.tables.branch.find((b) => b.id === counterBranchFixture.id);
    if (deactivatedBranch) {
      deactivatedBranch.isActive = false;
    }

    client.setCookie("aone_session", counterAgentToken);

    const bookingPayload = {
      tripId: tripFixture.id,
      seats: ["08A"],
      passengers: [{ name: "Kunal Shah", gender: "MALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
      },
    };

    const res = await client.post("/api/bookings", bookingPayload);
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error).toBe("BRANCH_INACTIVE");
    expect(body.message).toContain("deactivated");

    // No booking or ledger entry created
    expect(db.tables.booking.length).toBe(0);
    expect(db.tables.paymentRecord.length).toBe(0);
  });

  test("T2.3.4: Unassigned agent fallback returns HTTP 400 UNASSIGNED_AGENT", async () => {
    // Agent without an assigned branchId
    client.setCookie("aone_session", unassignedAgentToken);

    const bookingPayload = {
      tripId: tripFixture.id,
      seats: ["09B"],
      passengers: [{ name: "Priya Nair", gender: "FEMALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
      },
    };

    const res = await client.post("/api/bookings", bookingPayload);
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error).toBe("UNASSIGNED_AGENT");
    expect(body.message).toContain("branch");

    // Ensure state untouched
    expect(db.tables.booking.length).toBe(0);
  });

  test("T2.3.5: Multi-branch boundary enforcement (ADMIN accesses all branches; scoped roles only access assigned branch)", async () => {
    // Add a 3rd branch (Airport Terminal)
    db.tables.branch.push({
      id: "branch-airport-3",
      name: "Airport Shuttle Counter",
      code: "AIR-01",
      address: "Terminal 2, International Airport",
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect(db.tables.branch.length).toBe(3);

    // 1. Master ADMIN sees all 3 branches
    client.setCookie("aone_session", adminToken);
    const adminRes = await client.get("/api/branches");
    expect(adminRes.status).toBe(200);
    const adminData = await adminRes.json();
    expect(adminData.data.length).toBe(3);

    // 2. HQ Depot Manager sees only HQ branch
    client.setCookie("aone_session", hqManagerToken);
    const managerRes = await client.get("/api/branches");
    expect(managerRes.status).toBe(200);
    const managerData = await managerRes.json();
    expect(managerData.data.length).toBe(1);
    expect(managerData.data[0].id).toBe(hqBranchFixture.id);

    // 3. Counter Agent sees only Surat counter branch
    client.setCookie("aone_session", counterAgentToken);
    const agentRes = await client.get("/api/branches");
    expect(agentRes.status).toBe(200);
    const agentData = await agentRes.json();
    expect(agentData.data.length).toBe(1);
    expect(agentData.data[0].id).toBe(counterBranchFixture.id);

    // 4. Branch manager attempting to create a branch is blocked with HTTP 403
    client.setCookie("aone_session", hqManagerToken);
    const createRes = await client.post("/api/branches", {
      name: "Unauthorized Depot",
      code: "UNAUTH-01",
    });
    expect(createRes.status).toBe(403);
    const createBody = await createRes.json();
    expect(createBody.error).toBe("FORBIDDEN");
  });
});
