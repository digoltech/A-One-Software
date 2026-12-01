/**
 * Tier 4 Real-World Application Scenario: Passenger Rescheduling & In-Flight Seat Swap
 *
 * Requirements: PROJECT.md § Feature 31, 36, 40, 54
 *
 * Scenario:
 * Real-time passenger seat swap preserving PNR, ticketing history, and audit trail.
 * Prevents swapping into occupied or held seats, updates passenger records, and releases old seat.
 *
 * Test cases:
 * - T4.2.1: In-flight passenger seat change preserves PNR, ticketing history, and releases original seat
 * - T4.2.2: Seat swap conflict prevention and financial/operational audit trail verification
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

describe("Tier 4 Scenario: Passenger Rescheduling & In-Flight Seat Swap", () => {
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
      userId: "agent-seat-swap",
      email: "agent@a-one.com",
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
    client.setCookie("aone_session", agentToken);

    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.branch.push({ ...hqBranchFixture });
    db.tables.trip.push({ ...tripFixture });
  });

  test("T4.2.1: In-flight passenger seat change preserves PNR, ticketing history, and releases original seat", async () => {
    // 1. Initial counter cash booking for seat 09A
    const initialBookingRes = await client.post("/api/bookings", {
      tripId: tripFixture.id,
      branchId: hqBranchFixture.id,
      seats: ["09A"],
      passengers: [{ name: "Kunal Shah", age: 33, gender: "MALE", phone: "+919876599999", seat: "09A" }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 600, reference: "DRAWER-SWAP-01" },
    });
    expect(initialBookingRes.status).toBe(201);
    const initialData = await initialBookingRes.json();
    const originalPnr = initialData.pnr;
    const bookingId = initialData.booking.id;

    // 2. Perform Seat Swap from 09A to 09B
    const swapRes = await client.post(`/api/bookings/${bookingId}/swap-seat`, {
      oldSeat: "09A",
      newSeat: "09B",
      reason: "PASSENGER_REQUEST_WINDOW_SEAT",
    });
    expect(swapRes.status).toBe(200);
    const swapData = await swapRes.json();
    expect(swapData.success).toBe(true);
    expect(swapData.pnr).toBe(originalPnr); // PNR strictly preserved
    expect(swapData.oldSeat).toBe("09A");
    expect(swapData.newSeat).toBe("09B");
    expect(swapData.booking.seats).toEqual(["09B"]);

    // Verify in database: passenger record seat is updated
    const paxInDb = db.tables.bookingPassenger.find((p) => p.bookingId === bookingId);
    expect(paxInDb?.seat).toBe("09B");

    // Verify booking status and payments unchanged
    const bookingInDb = db.tables.booking.find((b) => b.id === bookingId);
    expect(bookingInDb?.status).toBe("CONFIRMED");
    expect(bookingInDb?.paymentStatus).toBe("PAID");
    expect(bookingInDb?.totalAmount).toBe(600);

    // 3. Verify original seat 09A is now released: another passenger can book 09A
    const newPassengerRes = await client.post("/api/bookings", {
      tripId: tripFixture.id,
      branchId: hqBranchFixture.id,
      seats: ["09A"],
      passengers: [{ name: "Ananya Roy", age: 24, gender: "FEMALE", seat: "09A" }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 600, reference: "DRAWER-SWAP-01" },
    });
    expect(newPassengerRes.status).toBe(201);
    const newPaxData = await newPassengerRes.json();
    expect(newPaxData.success).toBe(true);
    expect(newPaxData.pnr).not.toBe(originalPnr);
    expect(newPaxData.booking.seats).toContain("09A");
  });

  test("T4.2.2: Seat swap conflict prevention and financial/operational audit trail verification", async () => {
    // 1. Book seat 11A for Passenger 1
    const p1Res = await client.post("/api/bookings", {
      tripId: tripFixture.id,
      branchId: hqBranchFixture.id,
      seats: ["11A"],
      passengers: [{ name: "Passenger One", seat: "11A" }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 600 },
    });
    const booking1 = (await p1Res.json()).booking;

    // 2. Book seat 11B for Passenger 2
    await client.post("/api/bookings", {
      tripId: tripFixture.id,
      branchId: hqBranchFixture.id,
      seats: ["11B"],
      passengers: [{ name: "Passenger Two", seat: "11B" }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 600 },
    });

    // 3. Attempt to swap Passenger 1 to 11B (already occupied) -> 409 SEAT_OCCUPIED
    const conflictRes = await client.post(`/api/bookings/${booking1.id}/swap-seat`, {
      oldSeat: "11A",
      newSeat: "11B",
    });
    expect(conflictRes.status).toBe(409);
    const conflictErr = await conflictRes.json();
    expect(conflictErr.error).toBe("SEAT_OCCUPIED");

    // 4. Place a temporary hold on seat 11C
    await client.post("/api/bookings/holds", {
      tripId: tripFixture.id,
      seats: ["11C"],
    });

    // Attempt to swap Passenger 1 to held seat 11C -> 409 SEAT_HELD
    const heldRes = await client.post(`/api/bookings/${booking1.id}/swap-seat`, {
      oldSeat: "11A",
      newSeat: "11C",
    });
    expect(heldRes.status).toBe(409);
    const heldErr = await heldRes.json();
    expect(heldErr.error).toBe("SEAT_HELD");

    // 5. Swap Passenger 1 to available seat 11D -> Succeeds
    const validSwap = await client.post(`/api/bookings/${booking1.id}/swap-seat`, {
      oldSeat: "11A",
      newSeat: "11D",
      reason: "AC_VENT_PREFERENCE",
    });
    expect(validSwap.status).toBe(200);

    // 6. Verify audit log entry
    const auditLogs = db.tables.auditLog.filter((a) => a.action === "SEAT_SWAP");
    expect(auditLogs.length).toBe(1);
    const log = auditLogs[0];
    expect(log.entityType).toBe("BOOKING");
    expect(log.entityId).toBe(booking1.id);
    expect(log.oldSeat).toBe("11A");
    expect(log.newSeat).toBe("11D");
    expect(log.reason).toBe("AC_VENT_PREFERENCE");
    expect(log.performedById).toBe("agent-seat-swap");
  });
});
