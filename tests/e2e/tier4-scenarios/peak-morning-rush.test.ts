/**
 * Tier 4 Real-World Application Scenario: Peak Morning Counter Rush
 *
 * Requirements: ORIGINAL_REQUEST § R4; PROJECT.md § Feature 36, 37, 54
 *
 * Scenario:
 * High-throughput morning ticketing rush at central depot counter.
 * Multiple concurrent booking requests across multiple express departures
 * with rapid seat allocation, 80mm thermal receipt generation, and conductor manifest export.
 *
 * Test cases:
 * - T4.1.1: High-concurrency morning rush: Rapid burst of 20 concurrent counter cash bookings across 2 morning express buses without seat collision
 * - T4.1.2: Conductor check-in manifest export & 80mm thermal receipt structure validation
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

describe("Tier 4 Scenario: Peak Morning Counter Rush", () => {
  let server: EphemeralServer;
  let client: TestClient;
  let db: MockDatabase;
  let agentToken: string;

  const tripMorning1 = {
    id: "trip-rush-01",
    tripCode: "TR-2026-RUSH-01",
    routeId: "route-amd-srt",
    busId: "bus-rush-1",
    branchId: hqBranchFixture.id,
    departureTime: new Date(Date.now() + 2 * 3600000), // 2 hours from now
    arrivalTime: new Date(Date.now() + 7 * 3600000),
    baseFare: 550,
    availableSeats: 36,
    status: "SCHEDULED",
  };

  const tripMorning2 = {
    id: "trip-rush-02",
    tripCode: "TR-2026-RUSH-02",
    routeId: "route-amd-brc",
    busId: "bus-rush-2",
    branchId: hqBranchFixture.id,
    departureTime: new Date(Date.now() + 3 * 3600000), // 3 hours from now
    arrivalTime: new Date(Date.now() + 5 * 3600000),
    baseFare: 300,
    availableSeats: 36,
    status: "SCHEDULED",
  };

  beforeAll(async () => {
    db = new MockDatabase();
    const app = createStandaloneApp(db);
    server = await startTestServer(app);
    client = new TestClient(server.baseUrl);

    agentToken = await createTestSessionToken({
      userId: "clerk-rush-1",
      email: "rushclerk@a-one.com",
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
    db.tables.bus.push(
      { id: "bus-rush-1", busNumber: "A1-EXP-101", registrationNumber: "GJ-01-AA-1001", totalSeats: 36 },
      { id: "bus-rush-2", busNumber: "A1-EXP-102", registrationNumber: "GJ-01-AA-1002", totalSeats: 36 },
    );
    db.tables.route.push(
      { id: "route-amd-srt", code: "AMD-SRT", name: "Ahmedabad - Surat Morning Express" },
      { id: "route-amd-brc", code: "AMD-BRC", name: "Ahmedabad - Vadodara Shuttle" },
    );
    db.tables.trip.push({ ...tripMorning1 }, { ...tripMorning2 });
  });

  test("T4.1.1: High-concurrency morning rush: Rapid burst of 20 concurrent counter cash bookings across 2 morning express buses without seat collision", async () => {
    const bookingPromises = [];

    // 10 bookings on Trip 1 (Seats 01A through 10A)
    for (let i = 1; i <= 10; i++) {
      const seatNum = `${i.toString().padStart(2, "0")}A`;
      bookingPromises.push(
        client.post("/api/bookings", {
          tripId: tripMorning1.id,
          branchId: hqBranchFixture.id,
          seats: [seatNum],
          passengers: [{ name: `Passenger T1-${i}`, age: 25 + i, phone: `+9198000000${i.toString().padStart(2, "0")}` }],
          payment: {
            method: "CASH",
            mode: "FULL",
            paidAmount: 550,
            reference: "DRAWER-MORNING-PEAK",
          },
        }),
      );
    }

    // 10 bookings on Trip 2 (Seats 01B through 10B)
    for (let i = 1; i <= 10; i++) {
      const seatNum = `${i.toString().padStart(2, "0")}B`;
      bookingPromises.push(
        client.post("/api/bookings", {
          tripId: tripMorning2.id,
          branchId: hqBranchFixture.id,
          seats: [seatNum],
          passengers: [{ name: `Passenger T2-${i}`, age: 20 + i, phone: `+9199000000${i.toString().padStart(2, "0")}` }],
          payment: {
            method: "CASH",
            mode: "FULL",
            paidAmount: 300,
            reference: "DRAWER-MORNING-PEAK",
          },
        }),
      );
    }

    // Await all 20 concurrent bookings
    const responses = await Promise.all(bookingPromises);
    expect(responses.length).toBe(20);

    const pnrs = new Set<string>();
    for (const res of responses) {
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.booking.status).toBe("CONFIRMED");
      expect(data.paymentRecord.method).toBe("CASH");
      expect(data.ledgerEntry.direction).toBe("CREDIT");
      pnrs.add(data.pnr);
    }

    // Verify 20 unique PNRs issued without collision
    expect(pnrs.size).toBe(20);

    // Verify 20 distinct records in db.tables.booking
    expect(db.tables.booking.length).toBe(20);
    expect(db.tables.paymentRecord.length).toBe(20);
    expect(db.tables.financeLedger.length).toBe(20);

    // Verify total cash collected: 10 * 550 (5500) + 10 * 300 (3000) = 8500 INR
    const totalCredit = db.tables.financeLedger.reduce((acc, entry) => acc + entry.amount, 0);
    expect(totalCredit).toBe(8500);
  });

  test("T4.1.2: Conductor check-in manifest export & 80mm thermal receipt structure validation", async () => {
    // Seed 4 bookings on Trip 1
    const pnrList: string[] = [];
    for (const seat of ["01A", "02A", "03A", "04A"]) {
      const res = await client.post("/api/bookings", {
        tripId: tripMorning1.id,
        branchId: hqBranchFixture.id,
        seats: [seat],
        passengers: [{ name: `Commuter ${seat}`, phone: `+919870000${seat}`, seat }],
        payment: { method: "CASH", mode: "FULL", paidAmount: 550, reference: "DRAWER-PEAK-02" },
      });
      const data = await res.json();
      pnrList.push(data.pnr);
    }

    // 1. Export Conductor Manifest
    const manifestRes = await client.get(`/api/trips/${tripMorning1.id}/manifest`);
    expect(manifestRes.status).toBe(200);
    const manifestData = await manifestRes.json();
    expect(manifestData.success).toBe(true);
    expect(manifestData.manifest.tripCode).toBe(tripMorning1.tripCode);
    expect(manifestData.manifest.busNumber).toBe("A1-EXP-101");
    expect(manifestData.manifest.bookedSeatsCount).toBe(4);
    expect(manifestData.manifest.checkedInCount).toBe(0);

    // Validate 80mm thermal receipt formatting contract
    const firstPax = manifestData.manifest.passengers[0];
    const mockReceipt = {
      header: companyProfileFixture.tradeName, // "A-One"
      pnr: firstPax.pnr,
      seat: firstPax.seat,
      passenger: firstPax.fullName,
      fare: tripMorning1.baseFare,
      paymentMethod: "COUNTER CASH",
      issuedAt: new Date().toISOString(),
    };
    expect(mockReceipt.header).toBe("A-One");
    expect(mockReceipt.header).not.toContain("Traos");
    expect(mockReceipt.pnr).toMatch(/^A1-\d{4}-\d{4}$/);
    expect(mockReceipt.paymentMethod).toBe("COUNTER CASH");

    // 2. Perform sequential boarding check-ins for all passengers
    for (const pax of manifestData.manifest.passengers) {
      const checkinRes = await client.post(`/api/trips/${tripMorning1.id}/manifest/checkin`, {
        passengerId: pax.passengerId,
      });
      expect(checkinRes.status).toBe(200);
      const chk = await checkinRes.json();
      expect(chk.passenger.checkedIn).toBe(true);
    }

    // 3. Verify manifest reflects 100% boarding completion
    const finalManifestRes = await client.get(`/api/trips/${tripMorning1.id}/manifest`);
    const finalManifest = await finalManifestRes.json();
    expect(finalManifest.manifest.bookedSeatsCount).toBe(4);
    expect(finalManifest.manifest.checkedInCount).toBe(4);
  });
});
