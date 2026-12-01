/**
 * Tier 3 Cross-Feature Combination: Full Operational Lifecycle
 *
 * Requirements: ORIGINAL_REQUEST § R1, R3, R4; PROJECT.md § Milestones & Features
 *
 * Flow:
 * Setup Wizard -> Branch provisioning -> Bus/Route/Stop setup ->
 * Trip scheduling -> Counter Booking with cash -> Manifest generation & Check-in ->
 * Cancellation & Refund Ledger balancing.
 *
 * Test cases:
 * - T3.1.1: Complete First-Run Setup Wizard followed by multi-branch provisioning
 * - T3.1.2: Fleet bus registration, route network configuration with stops, and departure scheduling
 * - T3.1.3: Counter cash booking, passenger manifest generation, boarding check-in, and tiered cancellation balancing
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { startTestServer, type EphemeralServer, createStandaloneApp } from "../harness/test-server.js";
import { TestClient } from "../harness/test-client.js";
import { MockDatabase } from "../harness/mock-db.js";
import { createTestSessionToken } from "../harness/test-env.js";

describe("Tier 3 Cross-Feature: Full Operational Lifecycle", () => {
  let server: EphemeralServer;
  let client: TestClient;
  let db: MockDatabase;

  beforeAll(async () => {
    db = new MockDatabase();
    const app = createStandaloneApp(db);
    server = await startTestServer(app);
    client = new TestClient(server.baseUrl);
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(() => {
    db.reset();
    client.clearCookies();
  });

  test("T3.1.1: Complete First-Run Setup Wizard followed by multi-branch provisioning", async () => {
    // 1. Initial system state: uninitialized
    const statusRes1 = await client.get("/api/setup/status");
    expect(statusRes1.status).toBe(200);
    const status1 = await statusRes1.json();
    expect(status1.initialized).toBe(false);
    expect(status1.needsSetup).toBe(true);

    // 2. Execute First-Run Setup Wizard
    const setupPayload = {
      company: {
        legalName: "A-One Superfast Transport Pvt Ltd",
        tradeName: "A-One",
        gstNumber: "24AAAAA0000A1Z5",
        currency: "INR",
        address: "Central Terminal Hub, Ahmedabad",
        phone: "+919876543210",
        email: "operations@a-one.com",
        brandColor: "#D32F2F",
      },
      admin: {
        fullName: "System Administrator",
        email: "admin@a-one.com",
        password: "MasterSecurePassword123!",
      },
      branch: {
        name: "Ahmedabad Central Depot",
        code: "AMD-HQ",
        address: "Platform 1, Gita Mandir, Ahmedabad",
        phone: "+919876543210",
      },
    };

    const initRes = await client.post("/api/setup/initialize", setupPayload);
    expect(initRes.status).toBe(201);
    const initData = await initRes.json();
    expect(initData.success).toBe(true);
    expect(initData.company.id).toBe("default");
    expect(initData.company.tradeName).toBe("A-One");
    expect(initData.branch.code).toBe("AMD-HQ");
    expect(initData.user.role).toBe("ADMIN");

    // Session cookie aone_session automatically captured by TestClient
    expect(client.getCookie("aone_session")).toBeDefined();

    // 3. Verify setup is locked
    const statusRes2 = await client.get("/api/setup/status");
    const status2 = await statusRes2.json();
    expect(status2.initialized).toBe(true);
    expect(status2.needsSetup).toBe(false);

    // 4. Provision secondary branch counter (Surat Terminal) as master admin
    const branchRes = await client.post("/api/branches", {
      name: "Surat City Station Counter",
      code: "SRT-01",
      address: "Counter 3, Railway Station Bus Stand, Surat",
      phone: "+919876543220",
    });
    expect(branchRes.status).toBe(201);
    const branchData = await branchRes.json();
    expect(branchData.success).toBe(true);
    expect(branchData.data.code).toBe("SRT-01");

    // Verify both branches present in database
    const branchesListRes = await client.get("/api/branches");
    expect(branchesListRes.status).toBe(200);
    const branchesList = await branchesListRes.json();
    expect(branchesList.data.length).toBe(2);
    expect(branchesList.data.map((b: any) => b.code)).toContain("AMD-HQ");
    expect(branchesList.data.map((b: any) => b.code)).toContain("SRT-01");
  });

  test("T3.1.2: Fleet bus registration, route network configuration with stops, and departure scheduling", async () => {
    // 1. Authorize as Master Admin
    const adminToken = await createTestSessionToken({
      userId: "usr-admin",
      email: "admin@a-one.com",
      role: "ADMIN",
      roleScope: "GLOBAL",
    });
    client.setCookie("aone_session", adminToken);

    // 2. Register Fleet Bus
    const busRes = await client.post("/api/transport/buses", {
      busNumber: "A1-LUX-501",
      registrationNumber: "GJ-01-XX-9901",
      make: "Volvo B11R Multi-Axle",
      totalSeats: 40,
      branchId: "branch-hq",
    });
    expect(busRes.status).toBe(201);
    const busData = await busRes.json();
    expect(busData.data.registrationNumber).toBe("GJ-01-XX-9901");
    const busId = busData.data.id;

    // 3. Configure Route
    const routeRes = await client.post("/api/transport/routes", {
      code: "AMD-BOM-EXP",
      name: "Ahmedabad to Mumbai Express",
      source: "Ahmedabad",
      destination: "Mumbai",
      distanceKm: 530,
    });
    expect(routeRes.status).toBe(201);
    const routeData = await routeRes.json();
    expect(routeData.data.code).toBe("AMD-BOM-EXP");
    const routeId = routeData.data.id;

    // 4. Configure Intermediate Route Stops
    const stop1 = await client.post(`/api/transport/routes/${routeId}/stops`, {
      name: "Ahmedabad Central Terminal",
      city: "Ahmedabad",
      category: "BOARDING",
      sequence: 1,
    });
    expect(stop1.status).toBe(201);

    const stop2 = await client.post(`/api/transport/routes/${routeId}/stops`, {
      name: "Vadodara Golden Chowkdi",
      city: "Vadodara",
      category: "TRANSIT",
      sequence: 2,
    });
    expect(stop2.status).toBe(201);

    const stop3 = await client.post(`/api/transport/routes/${routeId}/stops`, {
      name: "Borivali West Terminal",
      city: "Mumbai",
      category: "DROP_OFF",
      sequence: 3,
    });
    expect(stop3.status).toBe(201);

    // 5. Schedule Trip Departure
    const tripRes = await client.post("/api/trips", {
      tripCode: "TR-2026-MUMBAI-01",
      routeId,
      busId,
      branchId: "branch-hq",
      departureTime: new Date(Date.now() + 12 * 3600000).toISOString(),
      arrivalTime: new Date(Date.now() + 22 * 3600000).toISOString(),
      baseFare: 1200,
      availableSeats: 40,
    });
    expect(tripRes.status).toBe(201);
    const tripData = await tripRes.json();
    expect(tripData.data.tripCode).toBe("TR-2026-MUMBAI-01");
    expect(tripData.data.baseFare).toBe(1200);
    expect(tripData.data.status).toBe("SCHEDULED");
  });

  test("T3.1.3: Counter cash booking, passenger manifest generation, boarding check-in, and tiered cancellation balancing", async () => {
    // 1. Setup baseline company and branch
    db.tables.companyProfile.push({
      id: "default",
      tradeName: "A-One",
      legalName: "A-One Transport",
    });
    const branch = { id: "br-counter-1", name: "Ahmedabad Counter", code: "AMD-C1" };
    db.tables.branch.push(branch);

    const agentToken = await createTestSessionToken({
      userId: "agent-01",
      email: "counter1@a-one.com",
      role: "AGENT",
      roleScope: "BRANCH",
      branchId: branch.id,
      branchIds: [branch.id],
    });
    client.setCookie("aone_session", agentToken);

    // Setup Trip
    const trip = {
      id: "trip-lifecycle-100",
      tripCode: "TR-2026-EXP-100",
      routeId: "rt-100",
      busId: "bus-100",
      branchId: branch.id,
      baseFare: 800,
      availableSeats: 36,
      status: "SCHEDULED",
    };
    db.tables.trip.push(trip);
    db.tables.bus.push({ id: "bus-100", busNumber: "A1-301", registrationNumber: "GJ-01-ZZ-1234", totalSeats: 36 });
    db.tables.route.push({ id: "rt-100", code: "AMD-ST-100", name: "Ahmedabad - Surat Fast" });

    // 2. Perform Counter Cash Booking for 2 passengers
    const bookingRes = await client.post("/api/bookings", {
      tripId: trip.id,
      branchId: branch.id,
      seats: ["12A", "12B"],
      passengers: [
        { name: "Vikram Rathore", age: 38, gender: "MALE", phone: "+919876500001", seat: "12A" },
        { name: "Sunita Rathore", age: 34, gender: "FEMALE", phone: "+919876500002", seat: "12B" },
      ],
      payment: {
        method: "CASH",
        mode: "FULL",
        paidAmount: 1600,
        reference: "DRAWER-SHIFT-MORNING-01",
      },
    });
    expect(bookingRes.status).toBe(201);
    const bookingData = await bookingRes.json();
    expect(bookingData.success).toBe(true);
    expect(bookingData.pnr).toMatch(/^A1-\d{4}-\d{4}$/);
    expect(bookingData.booking.status).toBe("CONFIRMED");
    expect(bookingData.paymentRecord.method).toBe("CASH");
    expect(bookingData.ledgerEntry.direction).toBe("CREDIT");
    expect(bookingData.ledgerEntry.amount).toBe(1600);

    const bookingId = bookingData.booking.id;

    // 3. Manifest Generation
    const manifestRes = await client.get(`/api/trips/${trip.id}/manifest`);
    expect(manifestRes.status).toBe(200);
    const manifestData = await manifestRes.json();
    expect(manifestData.manifest.bookedSeatsCount).toBe(2);
    expect(manifestData.manifest.passengers.length).toBe(2);
    expect(manifestData.manifest.passengers[0].seat).toBe("12A");
    expect(manifestData.manifest.passengers[1].seat).toBe("12B");
    expect(manifestData.manifest.checkedInCount).toBe(0);

    // 4. Passenger Boarding Check-In
    const checkinRes = await client.post(`/api/trips/${trip.id}/manifest/checkin`, {
      passengerId: manifestData.manifest.passengers[0].passengerId,
    });
    expect(checkinRes.status).toBe(200);
    const checkinData = await checkinRes.json();
    expect(checkinData.success).toBe(true);
    expect(checkinData.passenger.checkedIn).toBe(true);

    // Verify manifest reflects check-in
    const updatedManifestRes = await client.get(`/api/trips/${trip.id}/manifest`);
    const updatedManifest = await updatedManifestRes.json();
    expect(updatedManifest.manifest.checkedInCount).toBe(1);

    // 5. Booking Cancellation with Tiered 80% Cash Refund (e.g. cancelled 4h before departure)
    const cancelRes = await client.post(`/api/bookings/${bookingId}/cancel`, {
      refundPercent: 80,
      reason: "PASSENGER_REQUEST_FAMILY_EMERGENCY",
      reference: "DRAWER-SHIFT-MORNING-01",
    });
    expect(cancelRes.status).toBe(200);
    const cancelData = await cancelRes.json();
    expect(cancelData.success).toBe(true);
    expect(cancelData.booking.status).toBe("CANCELLED");
    expect(cancelData.refundRecord).toBeDefined();
    expect(cancelData.refundRecord.amount).toBe(1280); // 80% of 1600 = 1280
    expect(cancelData.ledgerEntry.direction).toBe("DEBIT");
    expect(cancelData.ledgerEntry.amount).toBe(1280);

    // 6. Verify Finance Ledger balance: Credit 1600 - Debit 1280 = Net 320 (cancellation fee retained)
    const ledgerRes = await client.get("/api/finance/ledger?reference=DRAWER-SHIFT-MORNING-01");
    expect(ledgerRes.status).toBe(200);
    const ledgerData = await ledgerRes.json();
    expect(ledgerData.summary.totalCredit).toBe(1600);
    expect(ledgerData.summary.totalDebit).toBe(1280);
    expect(ledgerData.summary.netBalance).toBe(320);
  });
});
