/**
 * Tier 4 Real-World Application Scenario: End-of-Day Counter Cash Reconciliation
 *
 * Requirements: ORIGINAL_REQUEST § R4; PROJECT.md § Architecture, Feature 14, 35
 *
 * Scenario:
 * Shift close and counter cash drawer handover comparing physical drawer cash against
 * FinanceLedger summation with zero-discrepancy verification.
 *
 * Test cases:
 * - T4.3.1: Multi-transaction counter cash shift with 15 ticket bookings and 3 partial cancellations
 * - T4.3.2: Shift close & drawer reconciliation: zero discrepancy on exact physical count and discrepancy flag on cash mismatch
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { startTestServer, type EphemeralServer, createStandaloneApp } from "../harness/test-server.js";
import { TestClient } from "../harness/test-client.js";
import { MockDatabase } from "../harness/mock-db.js";
import {
  companyProfileFixture,
  hqBranchFixture,
  tripFixture,
} from "../harness/test-fixtures.js";
import { createTestSessionToken } from "../harness/test-env.js";

describe("Tier 4 Scenario: End-of-Day Counter Cash Reconciliation", () => {
  let server: EphemeralServer;
  let client: TestClient;
  let db: MockDatabase;
  let cashierToken: string;

  const drawerId = "DRAWER-SHIFT-AM-20261123";

  beforeAll(async () => {
    db = new MockDatabase();
    const app = createStandaloneApp(db);
    server = await startTestServer(app);
    client = new TestClient(server.baseUrl);

    cashierToken = await createTestSessionToken({
      userId: "cashier-dev",
      email: "cashier@a-one.com",
      role: "AGENT",
      roleScope: "BRANCH",
      branchId: hqBranchFixture.id,
    });
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(async () => {
    db.reset();
    client.clearCookies();
    client.setCookie("aone_session", cashierToken);

    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.branch.push({ ...hqBranchFixture });
    db.tables.trip.push({ ...tripFixture });
  });

  test("T4.3.1: Multi-transaction counter cash shift with 15 ticket bookings and 3 partial cancellations", async () => {
    const createdBookings: any[] = [];
    let expectedTotalSales = 0;

    // 1. Process 15 cash bookings throughout the shift
    for (let i = 1; i <= 15; i++) {
      const fare = 400 + (i % 3) * 100; // 400, 500, or 600
      expectedTotalSales += fare;

      const res = await client.post("/api/bookings", {
        tripId: tripFixture.id,
        branchId: hqBranchFixture.id,
        seats: [`S${i.toString().padStart(2, "0")}`],
        passengers: [{ name: `Customer ${i}`, phone: `+91987000${i.toString().padStart(4, "0")}` }],
        payment: {
          method: "CASH",
          mode: "FULL",
          paidAmount: fare,
          reference: drawerId,
        },
      });
      expect(res.status).toBe(201);
      const data = await res.json();
      createdBookings.push(data.booking);
    }

    expect(createdBookings.length).toBe(15);

    // 2. Process 3 cancellations with refunds
    // Cancellation 1: 100% refund on Booking 1
    const cancel1 = await client.post(`/api/bookings/${createdBookings[0].id}/cancel`, {
      refundPercent: 100,
      reason: "CHANGE_OF_PLANS",
      reference: drawerId,
    });
    expect(cancel1.status).toBe(200);
    const refund1Amount = (await cancel1.json()).refundRecord.amount;

    // Cancellation 2: 75% refund on Booking 2
    const cancel2 = await client.post(`/api/bookings/${createdBookings[1].id}/cancel`, {
      refundPercent: 75,
      reason: "MEDICAL_EMERGENCY",
      reference: drawerId,
    });
    expect(cancel2.status).toBe(200);
    const refund2Amount = (await cancel2.json()).refundRecord.amount;

    // Cancellation 3: 50% refund on Booking 3
    const cancel3 = await client.post(`/api/bookings/${createdBookings[2].id}/cancel`, {
      refundPercent: 50,
      reason: "TRAFFIC_DELAY",
      reference: drawerId,
    });
    expect(cancel3.status).toBe(200);
    const refund3Amount = (await cancel3.json()).refundRecord.amount;

    const expectedTotalRefunds = refund1Amount + refund2Amount + refund3Amount;
    const expectedNetCash = expectedTotalSales - expectedTotalRefunds;

    // 3. Query FinanceLedger summary for this drawer
    const ledgerRes = await client.get(`/api/finance/ledger?reference=${drawerId}`);
    expect(ledgerRes.status).toBe(200);
    const ledger = await ledgerRes.json();

    expect(ledger.summary.totalCredit).toBe(expectedTotalSales);
    expect(ledger.summary.totalDebit).toBe(expectedTotalRefunds);
    expect(ledger.summary.netBalance).toBe(expectedNetCash);
    expect(ledger.summary.entryCount).toBe(18); // 15 credits + 3 debits
  });

  test("T4.3.2: Shift close & drawer reconciliation: zero discrepancy on exact physical count and discrepancy flag on cash mismatch", async () => {
    // 1. Seed shift transactions: 3 bookings of 500 INR each (1500) and 1 refund of 200 INR -> Net 1300 INR
    await client.post("/api/bookings", {
      tripId: tripFixture.id,
      branchId: hqBranchFixture.id,
      seats: ["A1"],
      passengers: [{ name: "P1" }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 500, reference: drawerId },
    });
    await client.post("/api/bookings", {
      tripId: tripFixture.id,
      branchId: hqBranchFixture.id,
      seats: ["A2"],
      passengers: [{ name: "P2" }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 500, reference: drawerId },
    });
    const b3 = await client.post("/api/bookings", {
      tripId: tripFixture.id,
      branchId: hqBranchFixture.id,
      seats: ["A3"],
      passengers: [{ name: "P3" }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 500, reference: drawerId },
    });
    const booking3Id = (await b3.json()).booking.id;

    await client.post(`/api/bookings/${booking3Id}/cancel`, {
      refundAmount: 200,
      reason: "PARTIAL_REFUND",
      reference: drawerId,
    });

    const netSystemCash = 1500 - 200; // 1300 INR

    // 2. Reconcile with EXACT counted physical cash (1300 INR) -> Balanced (Discrepancy: 0)
    const exactReconcileRes = await client.post("/api/finance/drawer/reconcile", {
      drawerId,
      countedCash: 1300,
      notes: "Shift handover: Physical count matches ledger exactly.",
    });
    expect(exactReconcileRes.status).toBe(200);
    const exactData = await exactReconcileRes.json();
    expect(exactData.success).toBe(true);
    expect(exactData.countedCash).toBe(1300);
    expect(exactData.systemCalculatedCash).toBe(1300);
    expect(exactData.discrepancy).toBe(0);
    expect(exactData.isBalanced).toBe(true);

    // 3. Reconcile with SHORTAGE: Cashier counted 1250 INR (50 INR shortage)
    const shortReconcileRes = await client.post("/api/finance/drawer/reconcile", {
      drawerId,
      countedCash: 1250,
      notes: "Shortage test.",
    });
    expect(shortReconcileRes.status).toBe(200);
    const shortData = await shortReconcileRes.json();
    expect(shortData.isBalanced).toBe(false);
    expect(shortData.discrepancy).toBe(-50);

    // 4. Reconcile with SURPLUS: Cashier counted 1320 INR (20 INR excess)
    const surplusReconcileRes = await client.post("/api/finance/drawer/reconcile", {
      drawerId,
      countedCash: 1320,
      notes: "Surplus test.",
    });
    expect(surplusReconcileRes.status).toBe(200);
    const surplusData = await surplusReconcileRes.json();
    expect(surplusData.isBalanced).toBe(false);
    expect(surplusData.discrepancy).toBe(20);

    // 5. Audit logs recorded
    const auditLogs = db.tables.auditLog.filter((a) => a.action === "DRAWER_RECONCILIATION");
    expect(auditLogs.length).toBe(3);
  });
});
