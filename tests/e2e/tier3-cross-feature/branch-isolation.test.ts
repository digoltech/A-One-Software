/**
 * Tier 3 Cross-Feature Combination: Multi-Branch Operational Isolation
 *
 * Requirements: ORIGINAL_REQUEST § R3; PROJECT.md § Architecture, Feature 7, 12, 14
 *
 * Test cases:
 * - T3.2.1: Multi-branch concurrent counter ticketing automatically tags correct branchId and clerk attribution
 * - T3.2.2: Counter booking visibility filtering: Clerk only sees own branch bookings while master ADMIN sees company-wide
 * - T3.2.3: Cross-branch cancellation blocking & branch-level ledger separation
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { startTestServer, type EphemeralServer, createStandaloneApp } from "../harness/test-server.js";
import { TestClient } from "../harness/test-client.js";
import { MockDatabase } from "../harness/mock-db.js";
import {
  companyProfileFixture,
  hqBranchFixture,
  counterBranchFixture,
  tripFixture,
} from "../harness/test-fixtures.js";
import { createTestSessionToken } from "../harness/test-env.js";

describe("Tier 3 Cross-Feature: Multi-Branch Operational Isolation", () => {
  let server: EphemeralServer;
  let clientA: TestClient;
  let clientB: TestClient;
  let clientAdmin: TestClient;
  let db: MockDatabase;

  const branchA = hqBranchFixture; // branch-hq
  const branchB = counterBranchFixture; // branch-counter-1

  beforeAll(async () => {
    db = new MockDatabase();
    const app = createStandaloneApp(db);
    server = await startTestServer(app);

    clientA = new TestClient(server.baseUrl);
    clientB = new TestClient(server.baseUrl);
    clientAdmin = new TestClient(server.baseUrl);
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(async () => {
    db.reset();
    clientA.clearCookies();
    clientB.clearCookies();
    clientAdmin.clearCookies();

    // Baseline setup
    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.branch.push({ ...branchA }, { ...branchB });
    db.tables.trip.push({ ...tripFixture });

    // Session token for Agent A (Branch HQ)
    const tokenA = await createTestSessionToken({
      userId: "usr-agent-a",
      email: "agent-a@a-one.com",
      role: "AGENT",
      roleScope: "BRANCH",
      branchId: branchA.id,
      branchIds: [branchA.id],
    });
    clientA.setCookie("aone_session", tokenA);

    // Session token for Agent B (Branch Counter 1)
    const tokenB = await createTestSessionToken({
      userId: "usr-agent-b",
      email: "agent-b@a-one.com",
      role: "AGENT",
      roleScope: "BRANCH",
      branchId: branchB.id,
      branchIds: [branchB.id],
    });
    clientB.setCookie("aone_session", tokenB);

    // Session token for Master ADMIN (Global)
    const tokenAdmin = await createTestSessionToken({
      userId: "usr-admin-master",
      email: "admin@a-one.com",
      role: "ADMIN",
      roleScope: "GLOBAL",
      branchId: null,
      branchIds: [],
    });
    clientAdmin.setCookie("aone_session", tokenAdmin);
  });

  test("T3.2.1: Multi-branch concurrent counter ticketing automatically tags correct branchId and clerk attribution", async () => {
    // 1. Agent A books seat 01A
    const resA = await clientA.post("/api/bookings", {
      tripId: tripFixture.id,
      seats: ["01A"],
      passengers: [{ name: "Passenger Branch A", age: 30, gender: "MALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
        reference: "DRAWER-A-01",
      },
    });
    expect(resA.status).toBe(201);
    const dataA = await resA.json();
    expect(dataA.booking.branchId).toBe(branchA.id);
    expect(dataA.booking.bookedById).toBe("usr-agent-a");
    expect(dataA.paymentRecord.recordedById).toBe("usr-agent-a");
    expect(dataA.ledgerEntry.branchId).toBe(branchA.id);

    // 2. Agent B books seat 01B on the same trip
    const resB = await clientB.post("/api/bookings", {
      tripId: tripFixture.id,
      seats: ["01B"],
      passengers: [{ name: "Passenger Branch B", age: 26, gender: "FEMALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
        reference: "DRAWER-B-01",
      },
    });
    expect(resB.status).toBe(201);
    const dataB = await resB.json();
    expect(dataB.booking.branchId).toBe(branchB.id);
    expect(dataB.booking.bookedById).toBe("usr-agent-b");
    expect(dataB.paymentRecord.recordedById).toBe("usr-agent-b");
    expect(dataB.ledgerEntry.branchId).toBe(branchB.id);

    // 3. Verify in mock-db tables
    const storedA = db.tables.booking.find((b) => b.id === dataA.booking.id);
    const storedB = db.tables.booking.find((b) => b.id === dataB.booking.id);
    expect(storedA?.branchId).toBe(branchA.id);
    expect(storedB?.branchId).toBe(branchB.id);
    expect(storedA?.branchId).not.toBe(storedB?.branchId);
  });

  test("T3.2.2: Counter booking visibility filtering: Clerk only sees own branch bookings while master ADMIN sees company-wide", async () => {
    // Seed one booking for Branch A and two bookings for Branch B
    await clientA.post("/api/bookings", {
      tripId: tripFixture.id,
      seats: ["02A"],
      passengers: [{ name: "Alex A", age: 25 }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 600 },
    });

    const resB1 = await clientB.post("/api/bookings", {
      tripId: tripFixture.id,
      seats: ["02B"],
      passengers: [{ name: "Bob B1", age: 28 }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 600 },
    });
    const dataB1 = await resB1.json();

    await clientB.post("/api/bookings", {
      tripId: tripFixture.id,
      seats: ["02C"],
      passengers: [{ name: "Bella B2", age: 29 }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 600 },
    });

    // 1. Agent A queries bookings: must only see 1 booking (Branch A)
    const listResA = await clientA.get("/api/bookings");
    expect(listResA.status).toBe(200);
    const listA = await listResA.json();
    expect(listA.data.length).toBe(1);
    expect(listA.data[0].branchId).toBe(branchA.id);

    // 2. Agent B queries bookings: must only see 2 bookings (Branch B)
    const listResB = await clientB.get("/api/bookings");
    expect(listResB.status).toBe(200);
    const listB = await listResB.json();
    expect(listB.data.length).toBe(2);
    expect(listB.data.every((b: any) => b.branchId === branchB.id)).toBe(true);

    // 3. Master Admin queries bookings: sees all 3 bookings company-wide
    const listResAdmin = await clientAdmin.get("/api/bookings");
    expect(listResAdmin.status).toBe(200);
    const listAdmin = await listResAdmin.json();
    expect(listAdmin.data.length).toBe(3);

    // 4. Cross-branch direct lookup: Agent A tries to fetch Branch B's booking by ID -> HTTP 403 FORBIDDEN
    const crossFetchRes = await clientA.get(`/api/bookings/${dataB1.booking.id}`);
    expect(crossFetchRes.status).toBe(403);
    const crossFetchErr = await crossFetchRes.json();
    expect(crossFetchErr.error).toBe("FORBIDDEN");
  });

  test("T3.2.3: Cross-branch cancellation blocking & branch-level ledger separation", async () => {
    // 1. Create booking under Branch A
    const resA = await clientA.post("/api/bookings", {
      tripId: tripFixture.id,
      seats: ["03A"],
      passengers: [{ name: "Charley A", age: 45 }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 600, reference: "DRAWER-A-03" },
    });
    const bookingA = (await resA.json()).booking;

    // 2. Create booking under Branch B
    const resB = await clientB.post("/api/bookings", {
      tripId: tripFixture.id,
      seats: ["03B"],
      passengers: [{ name: "Daisy B", age: 42 }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 600, reference: "DRAWER-B-03" },
    });
    const bookingB = (await resB.json()).booking;

    // 3. Agent B attempts to cancel Branch A's booking -> Rejected HTTP 403 FORBIDDEN
    const crossCancelRes = await clientB.post(`/api/bookings/${bookingA.id}/cancel`, {
      reason: "UNAUTHORIZED_ATTEMPT",
    });
    expect(crossCancelRes.status).toBe(403);
    const crossCancelData = await crossCancelRes.json();
    expect(crossCancelData.error).toBe("FORBIDDEN");

    // 4. Agent A cancels own Branch A booking -> Succeeds HTTP 200 with 100% refund
    const cancelResA = await clientA.post(`/api/bookings/${bookingA.id}/cancel`, {
      refundPercent: 100,
      reason: "PASSENGER_REQUEST",
    });
    expect(cancelResA.status).toBe(200);
    const cancelDataA = await cancelResA.json();
    expect(cancelDataA.booking.status).toBe("CANCELLED");
    expect(cancelDataA.refundRecord.branchId).toBe(branchA.id);
    expect(cancelDataA.ledgerEntry.branchId).toBe(branchA.id);

    // 5. Branch A ledger check: 1 credit (600) and 1 debit (600) -> Net 0
    const ledgerA = await clientA.get("/api/finance/ledger");
    expect(ledgerA.status).toBe(200);
    const dataLedgerA = await ledgerA.json();
    expect(dataLedgerA.data.length).toBe(2);
    expect(dataLedgerA.data.every((e: any) => e.branchId === branchA.id)).toBe(true);
    expect(dataLedgerA.summary.totalCredit).toBe(600);
    expect(dataLedgerA.summary.totalDebit).toBe(600);
    expect(dataLedgerA.summary.netBalance).toBe(0);

    // 6. Branch B ledger check: 1 credit (600) and 0 debit -> Net 600
    const ledgerB = await clientB.get("/api/finance/ledger");
    expect(ledgerB.status).toBe(200);
    const dataLedgerB = await ledgerB.json();
    expect(dataLedgerB.data.length).toBe(1);
    expect(dataLedgerB.data[0].branchId).toBe(branchB.id);
    expect(dataLedgerB.summary.totalCredit).toBe(600);
    expect(dataLedgerB.summary.totalDebit).toBe(0);
    expect(dataLedgerB.summary.netBalance).toBe(600);

    // 7. Master Admin ledger check: Company total Credit 1200, Debit 600, Net 600
    const ledgerAdmin = await clientAdmin.get("/api/finance/ledger");
    expect(ledgerAdmin.status).toBe(200);
    const dataLedgerAdmin = await ledgerAdmin.json();
    expect(dataLedgerAdmin.data.length).toBe(3);
    expect(dataLedgerAdmin.summary.totalCredit).toBe(1200);
    expect(dataLedgerAdmin.summary.totalDebit).toBe(600);
    expect(dataLedgerAdmin.summary.netBalance).toBe(600);
  });
});
