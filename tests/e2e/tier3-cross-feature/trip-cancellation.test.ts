/**
 * Tier 3 Cross-Feature Combination: Trip Cancellation & Refund Balancing
 *
 * Requirements: ORIGINAL_REQUEST § R4; PROJECT.md § Feature 43, 55
 *
 * Test cases:
 * - T3.4.1: Scheduled trip departure cancellation cascades CANCELLED status across all passenger bookings
 * - T3.4.2: 100% automated RefundRecord creation for all affected ticket holders
 * - T3.4.3: Zero-balance finance ledger reconciliation for cancelled departure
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

describe("Tier 3 Cross-Feature: Trip Cancellation & Refund Balancing", () => {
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
      userId: "usr-admin",
      email: "admin@a-one.com",
      role: "ADMIN",
      roleScope: "GLOBAL",
    });
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(async () => {
    db.reset();
    client.clearCookies();
    client.setCookie("aone_session", adminToken);

    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.branch.push({ ...hqBranchFixture });
  });

  test("T3.4.1: Scheduled trip departure cancellation cascades CANCELLED status across all passenger bookings", async () => {
    // 1. Create a trip scheduled for tomorrow
    const trip = {
      id: "trip-cancel-01",
      tripCode: "TR-2026-CANCEL-01",
      routeId: "route-1",
      busId: "bus-1",
      branchId: hqBranchFixture.id,
      baseFare: 500,
      availableSeats: 36,
      status: "SCHEDULED",
    };
    db.tables.trip.push(trip);

    // 2. Create 3 bookings for this trip
    const b1 = await client.post("/api/bookings", {
      tripId: trip.id,
      branchId: hqBranchFixture.id,
      seats: ["01A", "01B"],
      passengers: [{ name: "Pax One", age: 30 }, { name: "Pax Two", age: 28 }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 1000 },
    });
    const booking1 = (await b1.json()).booking;

    const b2 = await client.post("/api/bookings", {
      tripId: trip.id,
      branchId: hqBranchFixture.id,
      seats: ["02A"],
      passengers: [{ name: "Pax Three", age: 45 }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 500 },
    });
    const booking2 = (await b2.json()).booking;

    const b3 = await client.post("/api/bookings", {
      tripId: trip.id,
      branchId: hqBranchFixture.id,
      seats: ["03A", "03B"],
      passengers: [{ name: "Pax Four", age: 50 }, { name: "Pax Five", age: 48 }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 1000 },
    });
    const booking3 = (await b3.json()).booking;

    // Verify initial state: all 3 confirmed
    expect(db.tables.booking.filter((b) => b.tripId === trip.id && b.status === "CONFIRMED").length).toBe(3);

    // 3. Dispatch Trip Cancellation
    const cancelRes = await client.post(`/api/trips/${trip.id}/cancel`);
    expect(cancelRes.status).toBe(200);
    const cancelData = await cancelRes.json();
    expect(cancelData.success).toBe(true);
    expect(cancelData.trip.status).toBe("CANCELLED");
    expect(cancelData.cancelledBookingsCount).toBe(3);

    // 4. Verify cascade: each booking in database is now CANCELLED
    const updated1 = db.tables.booking.find((b) => b.id === booking1.id);
    const updated2 = db.tables.booking.find((b) => b.id === booking2.id);
    const updated3 = db.tables.booking.find((b) => b.id === booking3.id);

    expect(updated1?.status).toBe("CANCELLED");
    expect(updated2?.status).toBe("CANCELLED");
    expect(updated3?.status).toBe("CANCELLED");
    expect(updated1?.cancellationReason).toBe("TRIP_CANCELLED");
  });

  test("T3.4.2: 100% automated RefundRecord creation for all affected ticket holders", async () => {
    const trip = {
      id: "trip-cancel-02",
      tripCode: "TR-2026-CANCEL-02",
      routeId: "route-1",
      busId: "bus-1",
      branchId: hqBranchFixture.id,
      baseFare: 750,
      availableSeats: 36,
      status: "SCHEDULED",
    };
    db.tables.trip.push(trip);

    // Booking 1: 1500 INR
    await client.post("/api/bookings", {
      tripId: trip.id,
      seats: ["04A", "04B"],
      passengers: [{ name: "User A1" }, { name: "User A2" }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 1500 },
    });

    // Booking 2: 750 INR
    await client.post("/api/bookings", {
      tripId: trip.id,
      seats: ["05A"],
      passengers: [{ name: "User B1" }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 750 },
    });

    // Initial refund records count
    expect(db.tables.refundRecord.length).toBe(0);

    // Cancel trip
    const cancelRes = await client.post(`/api/trips/${trip.id}/cancel`);
    expect(cancelRes.status).toBe(200);
    const cancelData = await cancelRes.json();
    expect(cancelData.totalRefunded).toBe(2250); // 1500 + 750
    expect(cancelData.refundRecords.length).toBe(2);

    // Stored in mock database
    expect(db.tables.refundRecord.length).toBe(2);
    expect(db.tables.refundRecord[0].amount).toBe(1500);
    expect(db.tables.refundRecord[0].reason).toBe("TRIP_CANCELLED");
    expect(db.tables.refundRecord[0].status).toBe("COMPLETED");
    expect(db.tables.refundRecord[1].amount).toBe(750);
    expect(db.tables.refundRecord[1].reason).toBe("TRIP_CANCELLED");
  });

  test("T3.4.3: Zero-balance finance ledger reconciliation for cancelled departure", async () => {
    const trip = {
      id: "trip-cancel-03",
      tripCode: "TR-2026-CANCEL-03",
      routeId: "route-1",
      busId: "bus-1",
      branchId: hqBranchFixture.id,
      baseFare: 400,
      availableSeats: 36,
      status: "SCHEDULED",
    };
    db.tables.trip.push(trip);

    // Booking 1: 400
    await client.post("/api/bookings", {
      tripId: trip.id,
      seats: ["08A"],
      passengers: [{ name: "Passenger 1" }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 400 },
    });

    // Booking 2: 800
    await client.post("/api/bookings", {
      tripId: trip.id,
      seats: ["09A", "09B"],
      passengers: [{ name: "Passenger 2" }, { name: "Passenger 3" }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 800 },
    });

    // Before cancellation: Ledger has 2 credits totaling 1200 INR
    const preLedger = await client.get("/api/finance/ledger");
    const preData = await preLedger.json();
    expect(preData.summary.totalCredit).toBe(1200);
    expect(preData.summary.totalDebit).toBe(0);
    expect(preData.summary.netBalance).toBe(1200);

    // Cancel trip
    const cancelRes = await client.post(`/api/trips/${trip.id}/cancel`);
    expect(cancelRes.status).toBe(200);

    // After cancellation: Ledger must have 2 debits totaling 1200 INR -> Net Balance 0!
    const postLedger = await client.get("/api/finance/ledger");
    const postData = await postLedger.json();
    expect(postData.summary.totalCredit).toBe(1200);
    expect(postData.summary.totalDebit).toBe(1200);
    expect(postData.summary.netBalance).toBe(0); // Perfect zero-balance reconciliation!
    expect(postData.data.length).toBe(4); // 2 CREDIT entries + 2 DEBIT entries
  });
});
