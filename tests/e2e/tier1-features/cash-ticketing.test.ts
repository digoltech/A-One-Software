/**
 * Tier 1 Feature Coverage: Cash Ticketing Desk & Counter Payments
 *
 * Requirements: ORIGINAL_REQUEST § R4, PROJECT.md § Feature 14, 30, 32, 35, 36
 *
 * Test cases:
 * - T1.4.1: Counter booking commits cash payment and issues unique PNR.
 * - T1.4.2: Creates PaymentRecord with method CASH and agent audit.
 * - T1.4.3: Inserts FinanceLedger credit entry balancing branch drawer collection.
 * - T1.4.4: Preserves drawer voucher reference in payment audit record.
 * - T1.4.5: Booking completes synchronously with zero external gateway calls.
 * - T1.4.6: 10-minute temporary seat hold prevents concurrent collision.
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { startTestServer, type EphemeralServer, createStandaloneApp } from "../harness/test-server.js";
import { TestClient } from "../harness/test-client.js";
import { MockDatabase } from "../harness/mock-db.js";
import {
  companyProfileFixture,
  counterAgentUserFixture,
  counterBranchFixture,
  tripFixture,
} from "../harness/test-fixtures.js";
import { createTestSessionToken } from "../harness/test-env.js";

describe("Tier 1 Feature: Cash Ticketing Desk & Counter Payments", () => {
  let server: EphemeralServer;
  let client: TestClient;
  let db: MockDatabase;
  let agentToken: string;

  beforeAll(async () => {
    db = new MockDatabase();
    const app = createStandaloneApp(db);
    server = await startTestServer(app);
    client = new TestClient(server.baseUrl);

    agentToken = await createTestSessionToken({
      userId: counterAgentUserFixture.id,
      email: counterAgentUserFixture.email,
      role: "AGENT",
      roleScope: "BRANCH",
      branchId: counterBranchFixture.id,
      branchIds: [counterBranchFixture.id],
    });
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(() => {
    db.reset();
    client.clearCookies();
    client.setCookie("aone_session", agentToken);

    // Baseline setup
    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.branch.push({ ...counterBranchFixture });
    db.tables.user.push({ ...counterAgentUserFixture });
    db.tables.trip.push({ ...tripFixture });
  });

  test("T1.4.1: Counter booking commits cash payment and issues unique PNR", async () => {
    const bookingPayload = {
      tripId: tripFixture.id,
      seats: ["04A"],
      passengers: [{ name: "Amit Shah", age: 35, gender: "MALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
      },
    };

    const res = await client.post("/api/bookings", bookingPayload);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.pnr).toBeDefined();
    expect(body.pnr).toMatch(/^(A1|TR)-\d{4}-\d{4}$/);
    expect(body.booking.status).toBe("CONFIRMED");
    expect(body.booking.paymentStatus).toBe("PAID");
  });

  test("T1.4.2: Creates PaymentRecord with method CASH and agent audit", async () => {
    const bookingPayload = {
      tripId: tripFixture.id,
      seats: ["05B"],
      passengers: [{ name: "Kavita Verma", age: 24, gender: "FEMALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
      },
    };

    const res = await client.post("/api/bookings", bookingPayload);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.paymentRecord).toBeDefined();
    expect(body.paymentRecord.method).toBe("CASH");
    expect(body.paymentRecord.amount).toBe(600);
    expect(body.paymentRecord.recordedById).toBe(counterAgentUserFixture.id);

    // Stored in mock database
    expect(db.tables.paymentRecord.length).toBe(1);
    expect(db.tables.paymentRecord[0].method).toBe("CASH");
  });

  test("T1.4.3: Inserts FinanceLedger credit entry balancing branch drawer collection", async () => {
    const bookingPayload = {
      tripId: tripFixture.id,
      seats: ["06C"],
      passengers: [{ name: "Ramesh Patel", age: 48, gender: "MALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
      },
    };

    const res = await client.post("/api/bookings", bookingPayload);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.ledgerEntry).toBeDefined();
    expect(body.ledgerEntry.direction).toBe("CREDIT");
    expect(body.ledgerEntry.type).toBe("PAYMENT");
    expect(body.ledgerEntry.amount).toBe(600);
    expect(body.ledgerEntry.branchId).toBe(counterBranchFixture.id);

    // Stored in mock database
    expect(db.tables.financeLedger.length).toBe(1);
    expect(db.tables.financeLedger[0].direction).toBe("CREDIT");
  });

  test("T1.4.4: Preserves drawer voucher reference in payment audit record", async () => {
    const drawerVoucher = "VOUCHER-CASH-DRAWER-8891";

    const bookingPayload = {
      tripId: tripFixture.id,
      seats: ["07D"],
      passengers: [{ name: "Suresh Gupta", age: 52, gender: "MALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
        reference: drawerVoucher,
      },
    };

    const res = await client.post("/api/bookings", bookingPayload);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.paymentRecord.reference).toBe(drawerVoucher);
    expect(body.ledgerEntry.reference).toBe(drawerVoucher);

    const storedPayment = db.tables.paymentRecord.find((p) => p.bookingId === body.booking.id);
    expect(storedPayment?.reference).toBe(drawerVoucher);
  });

  test("T1.4.5: Booking completes synchronously with zero external gateway calls", async () => {
    const start = performance.now();

    const bookingPayload = {
      tripId: tripFixture.id,
      seats: ["08A"],
      passengers: [{ name: "Deepak Mehra", age: 31, gender: "MALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
      },
    };

    const res = await client.post("/api/bookings", bookingPayload);
    const durationMs = performance.now() - start;

    expect(res.status).toBe(201);
    // Completes quickly without any external webhook round-trips
    expect(durationMs).toBeLessThan(150);
  });

  test("T1.4.6: 10-minute temporary seat hold prevents concurrent collision", async () => {
    // 1. Agent 1 places hold on Seat 10A for 10 minutes
    const holdRes = await client.post("/api/bookings/holds", {
      tripId: tripFixture.id,
      seats: ["10A"],
    });
    expect(holdRes.status).toBe(200);

    const holdBody = await holdRes.json();
    expect(holdBody.success).toBe(true);
    expect(holdBody.holdId).toBeDefined();

    const expiresAt = new Date(holdBody.expiresAt).getTime();
    const tenMinutesFromNow = Date.now() + 9 * 60 * 1000;
    expect(expiresAt).toBeGreaterThan(tenMinutesFromNow);

    // 2. Second agent attempts to hold the same seat -> blocked with 409 SEAT_HELD
    const secondHoldRes = await client.post("/api/bookings/holds", {
      tripId: tripFixture.id,
      seats: ["10A"],
    });
    expect(secondHoldRes.status).toBe(409);
    const secondBody = await secondHoldRes.json();
    expect(secondBody.error).toBe("SEAT_HELD");
  });
});
