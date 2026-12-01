/**
 * Tier 4 Real-World Application Scenario: Inter-City Round-Trip Booking
 *
 * Requirements: ORIGINAL_REQUEST § R4; PROJECT.md § Feature 36, 40, 54
 *
 * Scenario:
 * Split linked counter cash reservations for onward and return journeys under a single
 * customer payment transaction. Demonstrates cross-linked PNRs, independent passenger manifests,
 * and isolated leg cancellation without affecting the counter leg.
 *
 * Test cases:
 * - T4.4.1: Inter-city linked round-trip counter cash booking creates separate outward and return PNRs under single customer payment
 * - T4.4.2: Independent journey lifecycle: Outward completion followed by return leg cancellation & proportional refund
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { startTestServer, type EphemeralServer, createStandaloneApp } from "../harness/test-server.js";
import { TestClient } from "../harness/test-client.js";
import { MockDatabase } from "../harness/mock-db.js";
import {
  companyProfileFixture,
  hqBranchFixture,
} from "../harness/test-fixtures.js";
import { createTestSessionToken } from "../harness/test-env.js";

describe("Tier 4 Scenario: Inter-City Round-Trip Booking", () => {
  let server: EphemeralServer;
  let client: TestClient;
  let db: MockDatabase;
  let agentToken: string;

  const outwardTrip = {
    id: "trip-outward-1",
    tripCode: "TR-2026-OUT-01",
    routeId: "rt-amd-mum",
    busId: "bus-1",
    branchId: hqBranchFixture.id,
    departureTime: new Date(Date.now() + 24 * 3600000), // Tomorrow
    arrivalTime: new Date(Date.now() + 32 * 3600000),
    baseFare: 1200,
    availableSeats: 36,
    status: "SCHEDULED",
  };

  const returnTrip = {
    id: "trip-return-1",
    tripCode: "TR-2026-RET-01",
    routeId: "rt-mum-amd",
    busId: "bus-2",
    branchId: hqBranchFixture.id,
    departureTime: new Date(Date.now() + 96 * 3600000), // 4 days later
    arrivalTime: new Date(Date.now() + 104 * 3600000),
    baseFare: 1200,
    availableSeats: 36,
    status: "SCHEDULED",
  };

  beforeAll(async () => {
    db = new MockDatabase();
    const app = createStandaloneApp(db);
    server = await startTestServer(app);
    client = new TestClient(server.baseUrl);

    agentToken = await createTestSessionToken({
      userId: "agent-round-trip",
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
    db.tables.trip.push({ ...outwardTrip }, { ...returnTrip });
    db.tables.bus.push(
      { id: "bus-1", busNumber: "A1-101", totalSeats: 36 },
      { id: "bus-2", busNumber: "A1-102", totalSeats: 36 },
    );
    db.tables.route.push(
      { id: "rt-amd-mum", code: "AMD-BOM", name: "Ahmedabad to Mumbai" },
      { id: "rt-mum-amd", code: "BOM-AMD", name: "Mumbai to Ahmedabad" },
    );
  });

  test("T4.4.1: Inter-city linked round-trip counter cash booking creates separate outward and return PNRs under single customer payment", async () => {
    const roundTripPayload = {
      outward: {
        tripId: outwardTrip.id,
        seats: ["03A", "03B"],
        passengers: [
          { name: "Harish Trivedi", age: 44, gender: "MALE", phone: "+919876540001", seat: "03A" },
          { name: "Meena Trivedi", age: 41, gender: "FEMALE", phone: "+919876540002", seat: "03B" },
        ],
      },
      returnTrip: {
        tripId: returnTrip.id,
        seats: ["04A", "04B"],
        passengers: [
          { name: "Harish Trivedi", age: 44, gender: "MALE", phone: "+919876540001", seat: "04A" },
          { name: "Meena Trivedi", age: 41, gender: "FEMALE", phone: "+919876540002", seat: "04B" },
        ],
      },
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 2400, // 1200 + 1200
        reference: "DRAWER-ROUND-TRIP-99",
      },
    };

    const res = await client.post("/api/bookings/round-trip", roundTripPayload);
    expect(res.status).toBe(201);
    const data = await res.json();

    expect(data.success).toBe(true);
    expect(data.roundTripGroup).toMatch(/^RT-[A-Z0-9]+$/);
    expect(data.outwardPnr).toMatch(/^A1-\d{4}-\d{4}$/);
    expect(data.returnPnr).toMatch(/^A1-\d{4}-\d{4}$/);
    expect(data.outwardPnr).not.toBe(data.returnPnr);

    // Cross-link verification
    expect(data.outwardBooking.linkedPnr).toBe(data.returnPnr);
    expect(data.returnBooking.linkedPnr).toBe(data.outwardPnr);
    expect(data.outwardBooking.roundTripGroup).toBe(data.roundTripGroup);
    expect(data.returnBooking.roundTripGroup).toBe(data.roundTripGroup);

    // Single unified cash payment
    expect(data.paymentRecord.method).toBe("CASH");
    expect(data.paymentRecord.amount).toBe(2400);
    expect(data.ledgerEntry.direction).toBe("CREDIT");
    expect(data.ledgerEntry.amount).toBe(2400);

    // Stored records verification
    expect(db.tables.booking.length).toBe(2);
    expect(db.tables.bookingPassenger.length).toBe(4); // 2 passengers each leg
    expect(db.tables.paymentRecord.length).toBe(1);
    expect(db.tables.financeLedger.length).toBe(1);
  });

  test("T4.4.2: Independent journey lifecycle: Outward completion followed by return leg cancellation & proportional refund", async () => {
    // 1. Book round-trip
    const res = await client.post("/api/bookings/round-trip", {
      outward: {
        tripId: outwardTrip.id,
        seats: ["07A"],
        passengers: [{ name: "Rohit Sharma", seat: "07A" }],
      },
      returnTrip: {
        tripId: returnTrip.id,
        seats: ["08A"],
        passengers: [{ name: "Rohit Sharma", seat: "08A" }],
      },
      payment: { method: "CASH", mode: "FULL", paidAmount: 2400, reference: "DRAWER-RT-02" },
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    const outwardBookingId = data.outwardBooking.id;
    const returnBookingId = data.returnBooking.id;

    // 2. Outward manifest check-in
    const manifestRes = await client.get(`/api/trips/${outwardTrip.id}/manifest`);
    const manifest = await manifestRes.json();
    expect(manifest.manifest.passengers.length).toBe(1);
    const outwardPax = manifest.manifest.passengers[0];

    const checkinRes = await client.post(`/api/trips/${outwardTrip.id}/manifest/checkin`, {
      passengerId: outwardPax.passengerId,
    });
    expect(checkinRes.status).toBe(200);

    // Verify outward leg passenger is checked in
    const outwardInDb = db.tables.booking.find((b) => b.id === outwardBookingId);
    expect(outwardInDb?.status).toBe("CONFIRMED");

    // 3. Customer decides to cancel ONLY return leg: 100% refund of return leg (1200 INR)
    const cancelReturnRes = await client.post(`/api/bookings/${returnBookingId}/cancel`, {
      refundPercent: 100,
      reason: "RETURN_LEG_CANCELLED_BY_CUSTOMER",
      reference: "DRAWER-RT-02",
    });
    expect(cancelReturnRes.status).toBe(200);
    const cancelData = await cancelReturnRes.json();

    expect(cancelData.booking.status).toBe("CANCELLED");
    expect(cancelData.refundRecord.amount).toBe(1200);
    expect(cancelData.ledgerEntry.direction).toBe("DEBIT");
    expect(cancelData.ledgerEntry.amount).toBe(1200);

    // 4. Verify outward booking remains strictly CONFIRMED and untouched
    const recheckOutward = db.tables.booking.find((b) => b.id === outwardBookingId);
    expect(recheckOutward?.status).toBe("CONFIRMED");
    expect(recheckOutward?.refundAmount).toBeUndefined();

    // 5. Verify finance ledger: Initial credit 2400 - Return refund debit 1200 = Net 1200 (retaining outward fare)
    const ledgerRes = await client.get("/api/finance/ledger?reference=DRAWER-RT-02");
    const ledger = await ledgerRes.json();
    expect(ledger.summary.totalCredit).toBe(2400);
    expect(ledger.summary.totalDebit).toBe(1200);
    expect(ledger.summary.netBalance).toBe(1200);
  });
});
