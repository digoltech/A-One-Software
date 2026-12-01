/**
 * Tier 1 Feature Coverage: Internal Branch Scoping
 *
 * Requirements: ORIGINAL_REQUEST § R3, PROJECT.md § Feature 7, 12, 57
 *
 * Test cases:
 * - T1.3.1: Provisioning of multiple physical depots and ticket counters.
 * - T1.3.2: Master ADMIN accesses cross-branch operations company-wide.
 * - T1.3.3: BRANCH_ADMIN is strictly scoped to assigned terminal operations.
 * - T1.3.4: AGENT counter bookings automatically inherit assigned branch ID.
 * - T1.3.5: Unauthorized cross-branch mutation attempts return HTTP 403 FORBIDDEN.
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
} from "../harness/test-fixtures.js";
import { createTestSessionToken } from "../harness/test-env.js";

describe("Tier 1 Feature: Internal Branch Scoping", () => {
  let server: EphemeralServer;
  let client: TestClient;
  let db: MockDatabase;

  let adminToken: string;
  let branchAdminToken: string;
  let counterAgentToken: string;
  let branchBToken: string;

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

    branchAdminToken = await createTestSessionToken({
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

    branchBToken = await createTestSessionToken({
      userId: "usr-agent-branch-b",
      email: "agent.b@a-one.com",
      role: "AGENT",
      roleScope: "BRANCH",
      branchId: "branch-b-counter",
      branchIds: ["branch-b-counter"],
    });
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(() => {
    db.reset();
    client.clearCookies();

    // Baseline setup
    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.branch.push({ ...hqBranchFixture }, { ...counterBranchFixture });
    db.tables.user.push(
      { ...adminUserFixture },
      { ...branchAdminUserFixture },
      { ...counterAgentUserFixture },
    );
  });

  test("T1.3.1: Provisioning of multiple physical depots and ticket counters", async () => {
    client.setCookie("aone_session", adminToken);

    const newBranch = {
      name: "Vadodara Highway Express Depot",
      code: "BR-VAD-01",
      address: "NH 48 Bypass, Vadodara",
      phone: "+919876543333",
    };

    const res = await client.post("/api/branches", newBranch);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.name).toBe("Vadodara Highway Express Depot");
    expect(body.data.code).toBe("BR-VAD-01");

    // Total branches now 3
    expect(db.tables.branch.length).toBe(3);
  });

  test("T1.3.2: Master ADMIN accesses cross-branch operations company-wide", async () => {
    client.setCookie("aone_session", adminToken);

    const res = await client.get("/api/branches");
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.success).toBe(true);
    // Master admin sees all branches (both HQ and Counter)
    expect(body.data.length).toBe(2);
    const codes = body.data.map((b: any) => b.code);
    expect(codes).toContain("HQ-01");
    expect(codes).toContain("ST-01");
  });

  test("T1.3.3: BRANCH_ADMIN is strictly scoped to assigned terminal operations", async () => {
    client.setCookie("aone_session", branchAdminToken);

    const res = await client.get("/api/branches");
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.success).toBe(true);
    // Scoped BRANCH_ADMIN only receives assigned branch
    expect(body.data.length).toBe(1);
    expect(body.data[0].id).toBe(hqBranchFixture.id);
    expect(body.data[0].code).toBe("HQ-01");
  });

  test("T1.3.4: AGENT counter bookings automatically inherit assigned branch ID", async () => {
    client.setCookie("aone_session", counterAgentToken);

    const bookingPayload = {
      tripId: "trip-1",
      seats: ["12A"],
      passengers: [{ name: "Pooja Patel", age: 28, gender: "FEMALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
        reference: "DRAWER-COUNTER-01",
      },
    };

    const res = await client.post("/api/bookings", bookingPayload);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.success).toBe(true);
    // Booking branchId automatically matches the logged-in agent's branchId
    expect(body.booking.branchId).toBe(counterBranchFixture.id);
    expect(body.ledgerEntry.branchId).toBe(counterBranchFixture.id);
  });

  test("T1.3.5: Unauthorized cross-branch mutation attempts return HTTP 403 FORBIDDEN", async () => {
    // 1. Create a booking belonging to Branch A (counterBranchFixture)
    const bookingBranchA = {
      id: "booking-branch-a-101",
      pnr: "A1-2026-9999",
      tripId: "trip-1",
      branchId: counterBranchFixture.id,
      seats: ["15B"],
      totalAmount: 500,
      paidAmount: 500,
      status: "CONFIRMED",
      bookedById: counterAgentUserFixture.id,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    db.tables.booking.push(bookingBranchA);

    // 2. Agent from Branch B attempts to cancel Branch A's booking
    client.setCookie("aone_session", branchBToken);

    const cancelRes = await client.post(`/api/bookings/${bookingBranchA.id}/cancel`);
    expect(cancelRes.status).toBe(403);

    const body = await cancelRes.json();
    expect(body.error).toBe("FORBIDDEN");

    // Booking status remains CONFIRMED
    const stored = db.tables.booking.find((b) => b.id === bookingBranchA.id);
    expect(stored?.status).toBe("CONFIRMED");
  });
});
