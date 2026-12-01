/**
 * Tier 3 Cross-Feature Combination: Seat Hold Expiration & Cash Desk Reallocation
 *
 * Requirements: ORIGINAL_REQUEST § R4; PROJECT.md § Feature 32, 36
 *
 * Test cases:
 * - T3.3.1: Temporary seat hold locks seat and returns 10-minute expiration window
 * - T3.3.2: Expired seat hold is automatically invalidated allowing immediate reallocation
 * - T3.3.3: Seat hold explicit release and subsequent successful booking by competing counter clerk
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

describe("Tier 3 Cross-Feature: Seat Hold Expiration & Cash Desk Reallocation", () => {
  let server: EphemeralServer;
  let client1: TestClient;
  let client2: TestClient;
  let db: MockDatabase;

  beforeAll(async () => {
    db = new MockDatabase();
    const app = createStandaloneApp(db);
    server = await startTestServer(app);

    client1 = new TestClient(server.baseUrl);
    client2 = new TestClient(server.baseUrl);
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(async () => {
    db.reset();
    client1.clearCookies();
    client2.clearCookies();

    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.branch.push({ ...hqBranchFixture }, { ...counterBranchFixture });
    db.tables.trip.push({ ...tripFixture });

    const token1 = await createTestSessionToken({
      userId: "clerk-1",
      email: "clerk1@a-one.com",
      role: "AGENT",
      roleScope: "BRANCH",
      branchId: hqBranchFixture.id,
    });
    client1.setCookie("aone_session", token1);

    const token2 = await createTestSessionToken({
      userId: "clerk-2",
      email: "clerk2@a-one.com",
      role: "AGENT",
      roleScope: "BRANCH",
      branchId: counterBranchFixture.id,
    });
    client2.setCookie("aone_session", token2);
  });

  test("T3.3.1: Temporary seat hold locks seat and returns 10-minute expiration window", async () => {
    const startTime = Date.now();

    // 1. Clerk 1 holds seats 05A and 05B
    const holdRes1 = await client1.post("/api/bookings/holds", {
      tripId: tripFixture.id,
      seats: ["05A", "05B"],
    });
    expect(holdRes1.status).toBe(200);
    const hold1 = await holdRes1.json();
    expect(hold1.success).toBe(true);
    expect(hold1.holdId).toBeDefined();

    // Verify 10-minute expiry window
    const expiresAt = new Date(hold1.expiresAt).getTime();
    expect(expiresAt).toBeGreaterThanOrEqual(startTime + 9.9 * 60 * 1000);
    expect(expiresAt).toBeLessThanOrEqual(startTime + 10.1 * 60 * 1000);

    // 2. Clerk 2 attempts to hold overlapping seat 05A -> 409 SEAT_HELD
    const holdRes2 = await client2.post("/api/bookings/holds", {
      tripId: tripFixture.id,
      seats: ["05A", "05C"],
    });
    expect(holdRes2.status).toBe(409);
    const holdErr2 = await holdRes2.json();
    expect(holdErr2.error).toBe("SEAT_HELD");

    // 3. Clerk 2 attempts direct counter booking without hold -> 409 SEAT_HELD
    const bookRes2 = await client2.post("/api/bookings", {
      tripId: tripFixture.id,
      seats: ["05B"],
      passengers: [{ name: "Blocked Passenger", age: 30 }],
      payment: { method: "CASH", mode: "FULL", paidAmount: 600 },
    });
    expect(bookRes2.status).toBe(409);
    const bookErr2 = await bookRes2.json();
    expect(bookErr2.error).toBe("SEAT_HELD");
  });

  test("T3.3.2: Expired seat hold is automatically invalidated allowing immediate reallocation", async () => {
    // 1. Inject an expired seat hold on seat 06C (expired 2 minutes ago)
    const expiredTimestamp = new Date(Date.now() - 2 * 60 * 1000);
    db.tables.seatHold.push({
      id: "hold_old_06C",
      holdId: "hold_old",
      tripId: tripFixture.id,
      seat: "06C",
      expiresAt: expiredTimestamp,
      createdAt: new Date(Date.now() - 12 * 60 * 1000),
    });

    // 2. Clerk 2 requests a hold on the expired seat 06C -> Must succeed as old hold expired
    const newHoldRes = await client2.post("/api/bookings/holds", {
      tripId: tripFixture.id,
      seats: ["06C"],
    });
    expect(newHoldRes.status).toBe(200);
    const newHold = await newHoldRes.json();
    expect(newHold.success).toBe(true);
    expect(newHold.holdId).not.toBe("hold_old");

    // 3. Verify in mock-db: old hold is pruned and new hold is active
    expect(db.tables.seatHold.some((h) => h.holdId === "hold_old")).toBe(false);
    const activeHold = db.tables.seatHold.find((h) => h.seat === "06C");
    expect(activeHold).toBeDefined();
    expect(new Date(activeHold!.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  test("T3.3.3: Seat hold explicit release and subsequent successful booking by competing counter clerk", async () => {
    // 1. Clerk 1 holds seat 07D
    const holdRes = await client1.post("/api/bookings/holds", {
      tripId: tripFixture.id,
      seats: ["07D"],
    });
    expect(holdRes.status).toBe(200);
    const holdData = await holdRes.json();
    const holdId = holdData.holdId;

    // 2. Customer changes mind; Clerk 1 explicitly releases the hold
    const releaseRes = await client1.delete(`/api/bookings/holds/${holdId}`);
    expect(releaseRes.status).toBe(200);
    const releaseData = await releaseRes.json();
    expect(releaseData.success).toBe(true);
    expect(releaseData.released).toBeGreaterThan(0);

    // 3. Clerk 2 at second counter immediately books seat 07D with cash
    const bookRes = await client2.post("/api/bookings", {
      tripId: tripFixture.id,
      seats: ["07D"],
      passengers: [{ name: "Pooja Hegde", age: 27, gender: "FEMALE", phone: "+919876543299" }],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 600,
        reference: "DRAWER-COUNTER-07D",
      },
    });
    expect(bookRes.status).toBe(201);
    const bookData = await bookRes.json();
    expect(bookData.success).toBe(true);
    expect(bookData.pnr).toMatch(/^A1-\d{4}-\d{4}$/);
    expect(bookData.booking.status).toBe("CONFIRMED");
    expect(bookData.booking.seats).toContain("07D");
    expect(bookData.paymentRecord.method).toBe("CASH");

    // 4. Verify seat is now permanently booked: another hold attempt should return SEAT_BOOKED
    const subsequentHold = await client1.post("/api/bookings/holds", {
      tripId: tripFixture.id,
      seats: ["07D"],
    });
    expect(subsequentHold.status).toBe(409);
    const err = await subsequentHold.json();
    expect(err.error).toBe("SEAT_BOOKED");
  });
});
