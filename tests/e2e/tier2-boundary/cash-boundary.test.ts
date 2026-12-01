/**
 * Tier 2 Boundary & Corner Cases: Cash Desk & Payment Boundaries
 *
 * Requirements: ORIGINAL_REQUEST § R4, PROJECT.md § Feature 14, 34, 35
 *
 * Test cases:
 * - T2.4.1: Negative cash amount returns HTTP 400 INVALID_AMOUNT
 * - T2.4.2: Zero fare and overpayment change calculation handling
 * - T2.4.3: Negative discount returns HTTP 400 INVALID_DISCOUNT
 * - T2.4.4: Discount ceiling breach returns HTTP 400 DISCOUNT_CEILING_EXCEEDED
 * - T2.4.5: Decimal precision and paisa rounding stored accurately in PaymentRecord and FinanceLedger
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
  busFixture,
} from "../harness/test-fixtures.js";
import { createTestSessionToken } from "../harness/test-env.js";

describe("Tier 2 Boundary: Cash Desk & Payments", () => {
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

    // Baseline setup: company (20% discount ceiling), branch, user, bus, trip (baseFare: 600)
    db.tables.companyProfile.push({
      ...companyProfileFixture,
      discountCeilingPercent: 20,
    });
    db.tables.branch.push({ ...counterBranchFixture });
    db.tables.user.push({ ...counterAgentUserFixture });
    db.tables.bus.push({ ...busFixture });
    db.tables.trip.push({ ...tripFixture, baseFare: 600 });
  });

  test("T2.4.1: Negative cash amount returns HTTP 400 INVALID_AMOUNT", async () => {
    const invalidNegativePayload = {
      tripId: tripFixture.id,
      seats: ["04A"],
      passengers: [{ name: "Ramesh Patel", gender: "MALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: -600,
      },
    };

    const res = await client.post("/api/bookings", invalidNegativePayload);
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error).toBe("INVALID_AMOUNT");
    expect(body.message).toContain("positive");

    // Zero records created in database
    expect(db.tables.booking.length).toBe(0);
    expect(db.tables.paymentRecord.length).toBe(0);
    expect(db.tables.financeLedger.length).toBe(0);
  });

  test("T2.4.2: Zero fare and overpayment change calculation handling", async () => {
    // 1. Zero fare booking attempt without promotional clearance -> rejected
    const zeroFarePayload = {
      tripId: tripFixture.id,
      seats: ["04A"],
      passengers: [{ name: "Zero Fare Pax", gender: "MALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 0,
      },
    };

    const zeroRes = await client.post("/api/bookings", zeroFarePayload);
    expect(zeroRes.status).toBe(400);
    const zeroBody = await zeroRes.json();
    expect(zeroBody.error).toBe("ZERO_FARE");

    // 2. Overpayment handling: Customer ticket is 600, tenders 1000 cash at counter desk
    const overpaymentPayload = {
      tripId: tripFixture.id,
      seats: ["04A"],
      passengers: [{ name: "Anand Joshi", gender: "MALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
        tenderedAmount: 1000,
      },
    };

    const overRes = await client.post("/api/bookings", overpaymentPayload);
    expect(overRes.status).toBe(201);
    const overBody = await overRes.json();
    expect(overBody.success).toBe(true);

    // Verify change calculation: 1000 - 600 = 400 change due
    expect(overBody.changeDue).toBe(400);
    expect(overBody.paymentRecord.amount).toBe(600);
    expect(overBody.paymentRecord.tenderedAmount).toBe(1000);
    expect(overBody.paymentRecord.changeDue).toBe(400);

    // Verify FinanceLedger credit only reflects the net ticket revenue (600), NOT 1000
    expect(overBody.ledgerEntry.amount).toBe(600);
    expect(overBody.ledgerEntry.direction).toBe("CREDIT");

    // 3. Insufficient payment handling: Tendered amount less than required fare -> rejected
    const underpaymentPayload = {
      tripId: tripFixture.id,
      seats: ["05B"],
      passengers: [{ name: "Short Cash Pax", gender: "MALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
        tenderedAmount: 500, // less than 600
      },
    };

    const underRes = await client.post("/api/bookings", underpaymentPayload);
    expect(underRes.status).toBe(400);
    const underBody = await underRes.json();
    expect(underBody.error).toBe("INSUFFICIENT_PAYMENT");
  });

  test("T2.4.3: Negative discount returns HTTP 400 INVALID_DISCOUNT", async () => {
    const negativeDiscountPayload = {
      tripId: tripFixture.id,
      seats: ["06A"],
      passengers: [{ name: "Negative Discount Pax", gender: "MALE" }],
      discount: -50,
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 650,
      },
    };

    const res = await client.post("/api/bookings", negativeDiscountPayload);
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error).toBe("INVALID_DISCOUNT");
    expect(body.message).toContain("negative");
  });

  test("T2.4.4: Discount ceiling breach returns HTTP 400 DISCOUNT_CEILING_EXCEEDED", async () => {
    // Trip fare = 600, company ceiling = 20% => maximum allowed discount = 120 INR
    const ceilingExceededPayload = {
      tripId: tripFixture.id,
      seats: ["07A"],
      passengers: [{ name: "Deepak Mehta", gender: "MALE" }],
      discount: 150, // 150 > 120 (breaches 20% ceiling)
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 450,
      },
    };

    const breachRes = await client.post("/api/bookings", ceilingExceededPayload);
    expect(breachRes.status).toBe(400);

    const breachBody = await breachRes.json();
    expect(breachBody.error).toBe("DISCOUNT_CEILING_EXCEEDED");
    expect(breachBody.message).toContain("ceiling");

    // Legitimate discount within ceiling (100 <= 120) -> accepted
    const allowedDiscountPayload = {
      tripId: tripFixture.id,
      seats: ["07A"],
      passengers: [{ name: "Deepak Mehta", gender: "MALE" }],
      discount: 100, // 100 <= 120 (valid)
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 500,
      },
    };

    const validRes = await client.post("/api/bookings", allowedDiscountPayload);
    expect(validRes.status).toBe(201);
    const validBody = await validRes.json();
    expect(validBody.success).toBe(true);
    expect(validBody.booking.discount).toBe(100);
    expect(validBody.booking.paidAmount).toBe(500);
  });

  test("T2.4.5: Decimal precision and paisa rounding stored accurately in PaymentRecord and FinanceLedger", async () => {
    // 1. Fractional sub-paisa input (600.555) must be rounded to exactly 2 decimal places (600.56)
    const fractionalPaisaPayload = {
      tripId: tripFixture.id,
      seats: ["10A"],
      passengers: [{ name: "Paisa Pax", gender: "FEMALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600.555,
      },
    };

    const res = await client.post("/api/bookings", fractionalPaisaPayload);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.paymentRecord.amount).toBe(600.56);
    expect(body.ledgerEntry.amount).toBe(600.56);
    expect(body.booking.paidAmount).toBe(600.56);

    // Verify stored records in mock database have exact 2-decimal numbers, avoiding IEEE 754 precision artifacts
    const storedPayment = db.tables.paymentRecord.find((p) => p.bookingId === body.booking.id);
    const storedLedger = db.tables.financeLedger.find((l) => l.bookingId === body.booking.id);

    expect(storedPayment?.amount).toBe(600.56);
    expect(storedLedger?.amount).toBe(600.56);
    expect(String(storedPayment?.amount)).toBe("600.56");
    expect(String(storedLedger?.amount)).toBe("600.56");

    // 2. Exact paisa transaction (450.25)
    const exactPaisaPayload = {
      tripId: tripFixture.id,
      seats: ["11B"],
      passengers: [{ name: "Exact Paisa Pax", gender: "MALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 450.25,
      },
    };

    const exactRes = await client.post("/api/bookings", exactPaisaPayload);
    expect(exactRes.status).toBe(201);
    const exactBody = await exactRes.json();
    expect(exactBody.paymentRecord.amount).toBe(450.25);
    expect(exactBody.ledgerEntry.amount).toBe(450.25);
  });
});
