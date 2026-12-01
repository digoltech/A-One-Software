/**
 * Tier 2 Boundary & Corner Cases: Seat Inventory, Concurrency & Trip Boundaries
 *
 * Requirements: ORIGINAL_REQUEST § R4, PROJECT.md § Feature 31, 32, 42, 45
 *
 * Test cases:
 * - T2.5.1: Double booking race condition returns HTTP 409 SEAT_ALREADY_BOOKED
 * - T2.5.2: Expired seat hold auto-release allows reallocation to another booking
 * - T2.5.3: Bus layout capacity overflow returns HTTP 400 INVALID_SEAT
 * - T2.5.4: Gender-reserved seat restriction returns HTTP 400 SEAT_RESTRICTION_MISMATCH
 * - T2.5.5: Post-departure cancellation attempt returns HTTP 400 TRIP_ALREADY_DEPARTED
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

describe("Tier 2 Boundary: Seat Inventory & Trip State", () => {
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

    // Baseline setup: company, branch, agent, bus (36 seats), trip (scheduled tomorrow)
    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.branch.push({ ...counterBranchFixture });
    db.tables.user.push({ ...counterAgentUserFixture });
    db.tables.bus.push({ ...busFixture, totalSeats: 36 });
    db.tables.trip.push({
      ...tripFixture,
      departureTime: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
      status: "SCHEDULED",
    });
  });

  test("T2.5.1: Double booking race condition returns HTTP 409 SEAT_ALREADY_BOOKED", async () => {
    const bookingA = {
      tripId: tripFixture.id,
      seats: ["04A"],
      passengers: [{ name: "First Passenger", gender: "MALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
      },
    };

    // 1. First booking succeeds
    const resA = await client.post("/api/bookings", bookingA);
    expect(resA.status).toBe(201);
    const bodyA = await resA.json();
    expect(bodyA.success).toBe(true);
    expect(bodyA.pnr).toBeDefined();

    // 2. Second concurrent/competing booking attempting the same seat "04A"
    const bookingB = {
      tripId: tripFixture.id,
      seats: ["04A"],
      passengers: [{ name: "Second Competing Passenger", gender: "FEMALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
      },
    };

    const resB = await client.post("/api/bookings", bookingB);
    expect(resB.status).toBe(409);

    const bodyB = await resB.json();
    expect(bodyB.error).toBe("SEAT_ALREADY_BOOKED");
    expect(bodyB.message).toContain("already booked");

    // Only 1 confirmed booking exists in database for this seat
    const confirmedForSeat = db.tables.booking.filter(
      (b) => b.tripId === tripFixture.id && b.status === "CONFIRMED" && b.seats.includes("04A"),
    );
    expect(confirmedForSeat.length).toBe(1);
    expect(confirmedForSeat[0].pnr).toBe(bodyA.pnr);
  });

  test("T2.5.2: Expired seat hold auto-release allows reallocation to another booking", async () => {
    // 1. Simulate an old expired seat hold created 15 minutes ago (hold window is 10 min)
    const expiredTime = new Date(Date.now() - 5 * 60 * 1000); // 5 min in past
    db.tables.seatHold.push({
      id: "hold_old_05A",
      holdId: "hold_old",
      tripId: tripFixture.id,
      seat: "05A",
      expiresAt: expiredTime,
      createdAt: new Date(Date.now() - 15 * 60 * 1000),
    });

    expect(db.tables.seatHold.length).toBe(1);

    // 2. New booking for seat "05A" must succeed without being blocked by expired hold
    const newBookingPayload = {
      tripId: tripFixture.id,
      seats: ["05A"],
      passengers: [{ name: "Rani Mukherjee", gender: "FEMALE" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
      },
    };

    const res = await client.post("/api/bookings", newBookingPayload);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.booking.seats).toContain("05A");
    expect(body.booking.status).toBe("CONFIRMED");

    // The expired hold was automatically purged
    const activeHolds = db.tables.seatHold.filter((h) => h.seat === "05A");
    expect(activeHolds.length).toBe(0);
  });

  test("T2.5.3: Bus layout capacity overflow returns HTTP 400 INVALID_SEAT", async () => {
    // Bus totalSeats = 36. Test out-of-bounds and illegal seat identifiers.
    const invalidSeats = [
      ["99Z"], // seat 99 > 36
      ["40A"], // seat 40 > 36
      ["00"],  // seat 0 is invalid
      ["SEAT-UNKNOWN"], // non-numeric
    ];

    for (const seats of invalidSeats) {
      const payload = {
        tripId: tripFixture.id,
        seats,
        passengers: [{ name: "Overflow Pax", gender: "MALE" }],
        payment: {
          method: "CASH",
          mode: "FULL",
          paidAmount: 600,
        },
      };

      const res = await client.post("/api/bookings", payload);
      expect(res.status).toBe(400);

      const body = await res.json();
      expect(body.error).toBe("INVALID_SEAT");
      expect(body.message).toContain("capacity");
    }

    // Zero bookings created in database
    expect(db.tables.booking.length).toBe(0);
  });

  test("T2.5.4: Gender-reserved seat restriction returns HTTP 400 SEAT_RESTRICTION_MISMATCH", async () => {
    // Configure seat 01A with FEMALE_ONLY restriction in tripSeat inventory
    db.tables.tripSeat.push({
      id: "trip-seat-01A",
      tripId: tripFixture.id,
      seat: "01A",
      restriction: "FEMALE_ONLY",
      status: "AVAILABLE",
    });

    // 1. Male passenger attempting to book female-reserved seat -> rejected
    const maleBookingPayload = {
      tripId: tripFixture.id,
      seats: ["01A"],
      passengers: [{ name: "Rajesh Kumar", gender: "MALE", seat: "01A" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
      },
    };

    const maleRes = await client.post("/api/bookings", maleBookingPayload);
    expect(maleRes.status).toBe(400);

    const maleBody = await maleRes.json();
    expect(maleBody.error).toBe("SEAT_RESTRICTION_MISMATCH");
    expect(maleBody.message).toContain("female");

    // 2. Female passenger booking the female-reserved seat -> accepted
    const femaleBookingPayload = {
      tripId: tripFixture.id,
      seats: ["01A"],
      passengers: [{ name: "Pooja Patel", gender: "FEMALE", seat: "01A" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
      },
    };

    const femaleRes = await client.post("/api/bookings", femaleBookingPayload);
    expect(femaleRes.status).toBe(201);

    const femaleBody = await femaleRes.json();
    expect(femaleBody.success).toBe(true);
    expect(femaleBody.booking.status).toBe("CONFIRMED");
    expect(femaleBody.booking.seats).toContain("01A");
  });

  test("T2.5.5: Post-departure cancellation attempt returns HTTP 400 TRIP_ALREADY_DEPARTED", async () => {
    // 1. Create a trip that has ALREADY departed in the past (e.g. 2 hours ago)
    const departedTripId = "trip-departed-001";
    db.tables.trip.push({
      id: departedTripId,
      tripCode: "TR-2026-PAST",
      routeId: "route-1",
      busId: "bus-1",
      branchId: counterBranchFixture.id,
      departureTime: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
      arrivalTime: new Date(Date.now() + 3 * 60 * 60 * 1000),
      baseFare: 600,
      status: "DEPARTED",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // 2. Existing confirmed booking on this departed trip
    const bookingOnDepartedTrip = {
      id: "book-departed-001",
      pnr: "A1-2026-9999",
      tripId: departedTripId,
      branchId: counterBranchFixture.id,
      seats: ["03A"],
      totalAmount: 600,
      paidAmount: 600,
      status: "CONFIRMED",
      paymentStatus: "PAID",
      bookedById: counterAgentUserFixture.id,
      createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      updatedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    };
    db.tables.booking.push(bookingOnDepartedTrip);

    // 3. Attempting cancellation after departure time must be rejected
    const cancelRes = await client.post(`/api/bookings/${bookingOnDepartedTrip.id}/cancel`, {
      reason: "Customer was late",
    });

    expect(cancelRes.status).toBe(400);

    const cancelBody = await cancelRes.json();
    expect(cancelBody.error).toBe("TRIP_ALREADY_DEPARTED");
    expect(cancelBody.message).toContain("departure");

    // 4. Booking status in database must remain CONFIRMED, zero refunds issued
    const storedBooking = db.tables.booking.find((b) => b.id === bookingOnDepartedTrip.id);
    expect(storedBooking?.status).toBe("CONFIRMED");
    expect(db.tables.refundRecord.length).toBe(0);
  });
});
