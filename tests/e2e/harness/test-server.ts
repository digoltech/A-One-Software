/**
 * Ephemeral Port HTTP Test Server Runner for A-One Standalone.
 *
 * Starts an Express server bound to an OS-allocated ephemeral port (`port 0`),
 * preventing port collisions and firewall blocks. Provides port resolution,
 * clean graceful shutdown, and single-tenant standalone route mounting.
 */

import type { Server } from "node:http";
import express from "../../../apps/api/node_modules/express/index.js";
import { MockDatabase } from "./mock-db.js";
import { createTestSessionToken, TEST_JWT_SECRET } from "./test-env.js";
import { jwtVerify } from "../../../apps/api/node_modules/jose/dist/webapi/index.js";

type Express = ReturnType<typeof express>;
type Request = Parameters<Parameters<Express["use"]>[0]>[0];
type Response = Parameters<Parameters<Express["use"]>[0]>[1];
type NextFunction = Parameters<Parameters<Express["use"]>[0]>[2];

export interface EphemeralServer {
  baseUrl: string;
  port: number;
  server: Server;
  close: () => Promise<void>;
}

let sharedDb: MockDatabase | null = null;

export function getSharedMockDb(): MockDatabase {
  if (!sharedDb) {
    sharedDb = new MockDatabase();
  }
  return sharedDb;
}

export function resetSharedMockDb(): void {
  if (sharedDb) {
    sharedDb.reset();
  }
}

/**
 * Parses authentication cookies (`aone_session` or `traos_session`) from incoming requests.
 */
async function authMiddleware(req: any, _res: any, next: NextFunction) {
  const cookieHeader = req.headers.cookie || "";
  let token: string | undefined;

  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith("aone_session=")) {
      token = decodeURIComponent(trimmed.slice("aone_session=".length));
      break;
    }
    if (trimmed.startsWith("traos_session=")) {
      token = decodeURIComponent(trimmed.slice("traos_session=".length));
      break;
    }
  }

  if (token) {
    try {
      const secretBytes = new TextEncoder().encode(TEST_JWT_SECRET);
      const { payload } = await jwtVerify(token, secretBytes, { algorithms: ["HS256"] });
      req.user = {
        userId: payload.userId || payload.sub,
        email: payload.email,
        role: payload.role,
        roleScope: payload.roleScope || "GLOBAL",
        branchId: payload.branchId || null,
        branchIds: payload.branchIds || (payload.branchId ? [payload.branchId] : []),
      };
    } catch {
      // Invalid token, ignore
    }
  }

  next();
}

/**
 * Creates the high-fidelity Standalone Express application wired to MockDatabase.
 */
export function createStandaloneApp(db: MockDatabase = getSharedMockDb()): Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json());
  app.use(authMiddleware);

  // --------------------------------------------------------------------------
  // Edge Proxy Simulation Routes (PROJECT.md § 2)
  // --------------------------------------------------------------------------
  app.get("/setup", async (_req: any, res: any) => {
    const initialized = db.tables.companyProfile.some((c) => c.id === "default");
    if (initialized) {
      return res.redirect(307, "/dashboard/home");
    }
    res.status(200).json({ page: "setup", initialized: false });
  });

  app.get("/dashboard/home", async (_req: any, res: any) => {
    const initialized = db.tables.companyProfile.some((c) => c.id === "default");
    if (!initialized) {
      return res.redirect(307, "/setup");
    }
    res.status(200).json({ page: "dashboard", initialized: true });
  });

  // --------------------------------------------------------------------------
  // 1. Setup Wizard Contract (PROJECT.md § 1)
  // --------------------------------------------------------------------------
  app.get("/api/setup/status", async (_req: any, res: any) => {
    const company = await db.tables.companyProfile.find((c) => c.id === "default");
    const initialized = Boolean(company);
    res.json({
      initialized,
      needsSetup: !initialized,
    });
  });

  app.post("/api/setup/initialize", async (req: any, res: any) => {
    const existing = await db.tables.companyProfile.find((c) => c.id === "default");
    if (existing) {
      return res.status(403).json({
        error: "ALREADY_INITIALIZED",
        message: "The system is already initialized and setup is locked.",
      });
    }

    const { company, admin, branch, simulateFailure } = req.body || {};

    const validationErrors: Array<{ path: string[]; message: string }> = [];
    if (!company?.legalName) validationErrors.push({ path: ["company", "legalName"], message: "Legal name is required" });
    if (!company?.tradeName) validationErrors.push({ path: ["company", "tradeName"], message: "Trade name is required" });
    if (!admin?.email) validationErrors.push({ path: ["admin", "email"], message: "Admin email is required" });
    if (!admin?.password) validationErrors.push({ path: ["admin", "password"], message: "Admin password is required" });
    if (!branch?.name) validationErrors.push({ path: ["branch", "name"], message: "Branch name is required" });
    if (!branch?.code) validationErrors.push({ path: ["branch", "code"], message: "Branch code is required" });

    if (admin?.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admin.email)) {
      validationErrors.push({ path: ["admin", "email"], message: "Invalid email format" });
    }

    if (validationErrors.length > 0) {
      return res.status(400).json({
        error: "VALIDATION_FAILED",
        message: "Missing required fields for setup initialization.",
        errors: validationErrors,
      });
    }

    if (admin.password.length < 8) {
      return res.status(400).json({
        error: "WEAK_PASSWORD",
        message: "Password must be at least 8 characters.",
        errors: [{ path: ["admin", "password"], message: "Password must be at least 8 characters." }],
      });
    }

    if (company.currency && !/^[A-Z]{3}$/.test(company.currency)) {
      return res.status(400).json({
        error: "INVALID_CURRENCY",
        message: "Currency must be a 3-letter ISO code.",
        errors: [{ path: ["company", "currency"], message: "Invalid currency code." }],
      });
    }

    if (company.gstNumber && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(company.gstNumber)) {
      return res.status(400).json({
        error: "INVALID_GST_FORMAT",
        message: "Invalid GST format.",
        errors: [{ path: ["company", "gstNumber"], message: "Invalid GST format." }],
      });
    }

    // Transactional snapshots for rollback support
    const companySnapshot = [...db.tables.companyProfile];
    const branchSnapshot = [...db.tables.branch];
    const userSnapshot = [...db.tables.user];

    try {
      if (simulateFailure) {
        throw new Error("Simulated transactional failure during setup execution.");
      }

      // Atomic creation
      const companyRecord = {
        id: "default",
        legalName: company.legalName,
        tradeName: company.tradeName,
        gstNumber: company.gstNumber || null,
        currency: company.currency || "INR",
        address: company.address || "",
        phone: company.phone || "",
        email: company.email || "",
        brandColor: company.brandColor || "#D32F2F",
        discountCeilingPercent: company.discountCeilingPercent || 20,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      db.tables.companyProfile.push(companyRecord);

      const branchRecord = {
        id: `branch_hq_${Math.random().toString(36).substring(2, 7)}`,
        name: branch.name,
        code: branch.code,
        address: branch.address || "",
        phone: branch.phone || "",
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      db.tables.branch.push(branchRecord);

      const userRecord = {
        id: `usr_admin_${Math.random().toString(36).substring(2, 7)}`,
        email: admin.email.toLowerCase(),
        fullName: admin.fullName || "System Administrator",
        role: "ADMIN",
        roleScope: "GLOBAL",
        branchId: null,
        branchIds: [],
        status: "ACTIVE",
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      db.tables.user.push(userRecord);

      // Issue session token & cookie
      const token = await createTestSessionToken({
        userId: userRecord.id,
        email: userRecord.email,
        role: "ADMIN",
        roleScope: "GLOBAL",
        branchId: null,
      });

      res.setHeader("Set-Cookie", `aone_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax`);

      return res.status(201).json({
        success: true,
        company: companyRecord,
        branch: branchRecord,
        user: {
          id: userRecord.id,
          email: userRecord.email,
          fullName: userRecord.fullName,
          role: userRecord.role,
        },
      });
    } catch (err: any) {
      // Transactional rollback on partial failure
      db.tables.companyProfile = companySnapshot;
      db.tables.branch = branchSnapshot;
      db.tables.user = userSnapshot;
      return res.status(500).json({
        error: "TRANSACTION_FAILED",
        message: err.message || "Setup transaction failed and was rolled back.",
      });
    }
  });

  // --------------------------------------------------------------------------
  // 2. Company Profile Contract (Singleton Enterprise Settings)
  // --------------------------------------------------------------------------
  app.get("/api/management/company", async (_req: any, res: any) => {
    const company = db.tables.companyProfile.find((c) => c.id === "default");
    if (!company) {
      return res.status(412).json({
        error: "SETUP_REQUIRED",
        message: "Company profile is not initialized. Please complete setup wizard.",
      });
    }
    res.json({ success: true, data: company });
  });

  app.put("/api/management/company", async (req: any, res: any) => {
    const user = req.user;
    if (user && user.role !== "ADMIN") {
      return res.status(403).json({ error: "FORBIDDEN", message: "Only master admin can update company profile." });
    }

    let company = db.tables.companyProfile.find((c) => c.id === "default");
    if (!company) {
      return res.status(412).json({ error: "SETUP_REQUIRED", message: "Company profile is not initialized." });
    }

    const { tradeName, legalName, gstNumber, currency, brandColor, phone, address, discountCeilingPercent } = req.body || {};

    if (gstNumber !== undefined && gstNumber !== null) {
      if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstNumber)) {
        return res.status(400).json({
          error: "INVALID_GST_FORMAT",
          message: "GST number must match 15-character GSTIN format.",
        });
      }
      company.gstNumber = gstNumber;
    }

    if (currency !== undefined && currency !== null) {
      if (!/^[A-Z]{3}$/.test(currency)) {
        return res.status(400).json({
          error: "INVALID_CURRENCY",
          message: "Currency must be a 3-letter ISO code.",
        });
      }
      company.currency = currency;
    }

    if (tradeName) company.tradeName = tradeName;
    if (legalName) company.legalName = legalName;
    if (brandColor) company.brandColor = brandColor;
    if (phone) company.phone = phone;
    if (address) company.address = address;
    if (typeof discountCeilingPercent === "number") company.discountCeilingPercent = discountCeilingPercent;
    company.updatedAt = new Date();

    res.json({ success: true, data: company });
  });

  // --------------------------------------------------------------------------
  // 3. Branch Management & Scoping Contract
  // --------------------------------------------------------------------------
  app.get("/api/branches", async (req: any, res: any) => {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ error: "UNAUTHORIZED" });
    }

    if (user.role === "ADMIN") {
      return res.json({ success: true, data: db.tables.branch });
    }

    // Scoped to assigned branch
    const scoped = db.tables.branch.filter((b) => b.id === user.branchId);
    res.json({ success: true, data: scoped });
  });

  app.post("/api/branches", async (req: any, res: any) => {
    const user = req.user;
    if (!user || user.role !== "ADMIN") {
      return res.status(403).json({ error: "FORBIDDEN", message: "Only master ADMIN can create branches." });
    }

    const { name, code, address, phone } = req.body || {};
    if (!name || !code) {
      return res.status(400).json({ error: "VALIDATION_FAILED", message: "Branch name and code are required." });
    }

    const branch = {
      id: `branch_${Math.random().toString(36).substring(2, 7)}`,
      name,
      code,
      address: address || "",
      phone: phone || "",
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    db.tables.branch.push(branch);
    res.status(201).json({ success: true, data: branch });
  });

  // --------------------------------------------------------------------------
  // Cash Drawer & Finance Reporting Scoping (PROJECT.md § 3)
  // --------------------------------------------------------------------------
  app.get("/api/finance/drawer", async (req: any, res: any) => {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ error: "UNAUTHORIZED" });
    }

    const requestedBranchId = req.query.branchId as string | undefined;

    // Cross-branch denial for branch-scoped agents and admins
    if (user.roleScope === "BRANCH" && user.branchId && requestedBranchId && requestedBranchId !== user.branchId) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Access to other branch cash drawer reporting is denied.",
      });
    }

    const targetBranchId = user.roleScope === "BRANCH" ? user.branchId : (requestedBranchId || "all");
    const entries = targetBranchId === "all"
      ? db.tables.financeLedger
      : db.tables.financeLedger.filter((e) => e.branchId === targetBranchId);

    const totalCash = entries.reduce((acc, curr) => acc + (curr.amount || 0), 0);
    res.json({
      success: true,
      branchId: targetBranchId,
      totalCash,
      records: entries,
    });
  });

  // --------------------------------------------------------------------------
  // 4. Counter Ticket Booking & Cash Payment Contract
  // --------------------------------------------------------------------------
  app.post("/api/bookings/holds", async (req: any, res: any) => {
    const { tripId, seats, ttlMinutes } = req.body || {};
    if (!tripId || !Array.isArray(seats) || seats.length === 0) {
      return res.status(400).json({ error: "VALIDATION_FAILED", message: "tripId and seats are required." });
    }

    const now = Date.now();
    // Prune expired holds
    db.tables.seatHold = db.tables.seatHold.filter((h) => new Date(h.expiresAt).getTime() > now);

    // Check if any seat is already booked with CONFIRMED status
    const confirmedBookings = db.tables.booking.filter((b) => b.tripId === tripId && b.status === "CONFIRMED");
    for (const b of confirmedBookings) {
      if (b.seats && b.seats.some((s: string) => seats.includes(s))) {
        return res.status(409).json({ error: "SEAT_BOOKED", message: "One or more selected seats are already booked." });
      }
    }

    // Check if any seat is already actively held
    const activeHold = db.tables.seatHold.find(
      (h) => h.tripId === tripId && seats.includes(h.seat) && new Date(h.expiresAt).getTime() > now,
    );
    if (activeHold) {
      return res.status(409).json({ error: "SEAT_HELD", message: `Seat ${activeHold.seat} is currently held.` });
    }

    const holdId = `hold_${Math.random().toString(36).substring(2, 9)}`;
    const durationMinutes = typeof ttlMinutes === "number" ? ttlMinutes : 10;
    const expiresAt = new Date(now + durationMinutes * 60 * 1000); // 10 minutes default

    for (const seat of seats) {
      db.tables.seatHold.push({
        id: `${holdId}_${seat}`,
        holdId,
        tripId,
        seat,
        expiresAt,
        createdAt: new Date(),
      });
    }

    res.json({ success: true, holdId, expiresAt: expiresAt.toISOString() });
  });

  app.delete("/api/bookings/holds/:holdId", async (req: any, res: any) => {
    const { holdId } = req.params;
    const initialCount = db.tables.seatHold.length;
    db.tables.seatHold = db.tables.seatHold.filter((h) => h.holdId !== holdId && h.id !== holdId);
    res.json({
      success: true,
      released: initialCount - db.tables.seatHold.length,
      message: "Seat hold released successfully.",
    });
  });

  app.get("/api/bookings", async (req: any, res: any) => {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ error: "UNAUTHORIZED" });
    }

    let bookings = [...db.tables.booking];

    if (user.roleScope === "BRANCH" && user.branchId) {
      bookings = bookings.filter((b) => b.branchId === user.branchId);
    } else if (req.query.branchId) {
      bookings = bookings.filter((b) => b.branchId === req.query.branchId);
    }

    if (req.query.tripId) {
      bookings = bookings.filter((b) => b.tripId === req.query.tripId);
    }

    if (req.query.status) {
      bookings = bookings.filter((b) => b.status === req.query.status);
    }

    const enriched = bookings.map((b) => ({
      ...b,
      passengers: db.tables.bookingPassenger.filter((p) => p.bookingId === b.id),
      payments: db.tables.paymentRecord.filter((p) => p.bookingId === b.id),
      refunds: db.tables.refundRecord.filter((r) => r.bookingId === b.id),
    }));

    res.json({ success: true, data: enriched });
  });

  app.get("/api/bookings/:id", async (req: any, res: any) => {
    const user = req.user;
    const { id } = req.params;

    const booking = db.tables.booking.find((b) => b.id === id || b.pnr === id);
    if (!booking) {
      return res.status(404).json({ error: "BOOKING_NOT_FOUND" });
    }

    if (user && user.roleScope === "BRANCH" && user.branchId && user.branchId !== booking.branchId) {
      return res.status(403).json({ error: "FORBIDDEN", message: "Cannot view booking belonging to another branch." });
    }

    const passengers = db.tables.bookingPassenger.filter((p) => p.bookingId === booking.id);
    const payments = db.tables.paymentRecord.filter((p) => p.bookingId === booking.id);
    const refunds = db.tables.refundRecord.filter((r) => r.bookingId === booking.id);

    res.json({
      success: true,
      booking: {
        ...booking,
        passengers,
        payments,
        refunds,
      },
    });
  });

  app.post("/api/bookings", async (req: any, res: any) => {
    const user = req.user;
    const { tripId, branchId, seats, passengers, payment, holdId, discount } = req.body || {};

    // 1. Unassigned agent fallback
    if (user && user.role === "AGENT" && !user.branchId) {
      return res.status(400).json({
        error: "UNASSIGNED_AGENT",
        message: "Counter agent must be assigned to an active branch counter.",
      });
    }

    if (!tripId || !Array.isArray(seats) || seats.length === 0 || !Array.isArray(passengers)) {
      return res.status(400).json({ error: "VALIDATION_FAILED", message: "Missing booking parameters." });
    }

    // Determine booking branch
    const effectiveBranchId = user?.roleScope === "BRANCH" && user.branchId ? user.branchId : (branchId || "branch-hq");

    // 2. Deactivated branch enforcement
    const branchRecord = db.tables.branch.find((b) => b.id === effectiveBranchId);
    if (branchRecord && branchRecord.isActive === false) {
      return res.status(400).json({
        error: "BRANCH_INACTIVE",
        message: "Cannot create booking for a deactivated branch terminal.",
      });
    }

    if (!payment || payment.method !== "CASH") {
      return res.status(400).json({ error: "INVALID_PAYMENT", message: "Only counter CASH payments are supported." });
    }

    // 3. Cash amount boundary checks
    if (typeof payment.paidAmount !== "number" || payment.paidAmount < 0) {
      return res.status(400).json({ error: "INVALID_AMOUNT", message: "paidAmount must be positive." });
    }

    if (payment.paidAmount === 0) {
      return res.status(400).json({ error: "ZERO_FARE", message: "Zero fare bookings are not permitted without promotional authorization." });
    }

    // 4. Discount boundary checks
    if (discount !== undefined && typeof discount === "number" && discount < 0) {
      return res.status(400).json({ error: "INVALID_DISCOUNT", message: "Discount amount cannot be negative." });
    }

    const trip = db.tables.trip.find((t) => t.id === tripId);
    const tripBaseFare = (trip?.baseFare || 600) * seats.length;
    const company = db.tables.companyProfile.find((c) => c.id === "default");
    const maxDiscountPercent = company?.discountCeilingPercent ?? 20;
    const discountAmount = typeof discount === "number" ? discount : 0;
    const maxAllowedDiscount = (tripBaseFare * maxDiscountPercent) / 100;

    if (discountAmount > maxAllowedDiscount) {
      return res.status(400).json({
        error: "DISCOUNT_CEILING_EXCEEDED",
        message: `Discount of ${discountAmount} exceeds maximum authorized ceiling of ${maxAllowedDiscount} (${maxDiscountPercent}%).`,
      });
    }

    // 5. Overpayment handling & change calculation
    let changeDue = 0;
    if (payment.tenderedAmount !== undefined) {
      if (typeof payment.tenderedAmount !== "number" || payment.tenderedAmount < payment.paidAmount) {
        return res.status(400).json({
          error: "INSUFFICIENT_PAYMENT",
          message: "Tendered cash is less than payable amount.",
        });
      }
      changeDue = Number((payment.tenderedAmount - payment.paidAmount).toFixed(2));
    }

    // 6. Decimal precision / paisa rounding: enforce 2 decimal places with financial half-up rounding
    const cleanPaidAmount = Math.round(Number(payment.paidAmount + "e2")) / 100;

    // 7. Bus layout capacity overflow check
    if (trip) {
      const bus = db.tables.bus.find((b) => b.id === trip.busId);
      const totalSeats = bus?.totalSeats || 36;
      for (const seat of seats) {
        const numPart = parseInt(String(seat).replace(/\D/g, ""), 10);
        if (isNaN(numPart) || numPart < 1 || numPart > totalSeats) {
          return res.status(400).json({
            error: "INVALID_SEAT",
            message: `Seat ${seat} exceeds bus layout capacity of ${totalSeats} seats.`,
          });
        }
      }
    }

    // 8. Gender-reserved seat restriction check
    for (const p of passengers) {
      const paxSeat = p.seat || seats[0];
      const tripSeat = db.tables.tripSeat.find((ts) => ts.tripId === tripId && ts.seat === paxSeat);
      if (tripSeat && tripSeat.restriction === "FEMALE_ONLY" && p.gender === "MALE") {
        return res.status(400).json({
          error: "SEAT_RESTRICTION_MISMATCH",
          message: `Seat ${paxSeat} is reserved for female passengers only.`,
        });
      }
    }

    const now = Date.now();
    // Prune expired holds
    db.tables.seatHold = db.tables.seatHold.filter((h) => new Date(h.expiresAt).getTime() > now);

    // Double booking race condition: Check if any seat is already confirmed
    const existingConfirmed = db.tables.booking.filter((b) => b.tripId === tripId && b.status === "CONFIRMED");
    for (const b of existingConfirmed) {
      if (b.seats && b.seats.some((s: string) => seats.includes(s))) {
        return res.status(409).json({ error: "SEAT_ALREADY_BOOKED", message: "One or more seats are already booked." });
      }
    }

    // Check if seats are actively held by a different holdId
    if (holdId) {
      // Release this specific hold on booking conversion
      db.tables.seatHold = db.tables.seatHold.filter((h) => h.holdId !== holdId);
    } else {
      // Check if held by someone else
      const foreignHold = db.tables.seatHold.find(
        (h) => h.tripId === tripId && seats.includes(h.seat) && new Date(h.expiresAt).getTime() > now,
      );
      if (foreignHold) {
        return res.status(409).json({ error: "SEAT_HELD", message: `Seat ${foreignHold.seat} is currently held.` });
      }
    }

    // Generate unique PNR: A1-YYYY-XXXX
    let pnr = "";
    do {
      pnr = `A1-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    } while (db.tables.booking.some((b) => b.pnr === pnr));
    const bookingId = `book_${Math.random().toString(36).substring(2, 9)}`;

    const booking = {
      id: bookingId,
      pnr,
      tripId,
      branchId: effectiveBranchId,
      seats,
      totalAmount: cleanPaidAmount,
      paidAmount: cleanPaidAmount,
      discount: discountAmount,
      status: "CONFIRMED",
      paymentStatus: "PAID",
      bookedById: user?.userId || "agent-anonymous",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    db.tables.booking.push(booking);

    // Save passengers
    for (const p of passengers) {
      db.tables.bookingPassenger.push({
        id: `pax_${Math.random().toString(36).substring(2, 9)}`,
        bookingId,
        fullName: p.fullName || p.name,
        seat: p.seat || seats[0],
        gender: p.gender || "UNSPECIFIED",
        age: p.age || null,
        phone: p.phone || null,
        checkedIn: false,
        checkedInAt: null,
      });
    }

    // Save PaymentRecord (CASH only)
    const paymentRecord = {
      id: `pay_${Math.random().toString(36).substring(2, 9)}`,
      bookingId,
      method: "CASH",
      mode: payment.mode || "FULL",
      amount: cleanPaidAmount,
      tenderedAmount: payment.tenderedAmount !== undefined ? payment.tenderedAmount : cleanPaidAmount,
      changeDue,
      reference: payment.reference || null,
      recordedById: user?.userId || "agent-anonymous",
      createdAt: new Date(),
    };
    db.tables.paymentRecord.push(paymentRecord);

    // Insert FinanceLedger entry
    const ledgerEntry = {
      id: `ledg_${Math.random().toString(36).substring(2, 9)}`,
      type: "PAYMENT",
      category: "TICKET_SALE",
      amount: cleanPaidAmount,
      direction: "CREDIT",
      branchId: effectiveBranchId,
      bookingId,
      description: `Counter cash collection for PNR ${pnr}`,
      reference: payment.reference || null,
      createdAt: new Date(),
    };
    db.tables.financeLedger.push(ledgerEntry);

    res.status(201).json({
      success: true,
      pnr,
      booking,
      paymentRecord,
      ledgerEntry,
      changeDue,
    });
  });

  app.post("/api/bookings/:id/cancel", async (req: any, res: any) => {
    const user = req.user;
    const { id } = req.params;

    const booking = db.tables.booking.find((b) => b.id === id || b.pnr === id);
    if (!booking) {
      return res.status(404).json({ error: "BOOKING_NOT_FOUND" });
    }

    // Branch scoping check
    if (user && user.roleScope === "BRANCH" && user.branchId && user.branchId !== booking.branchId) {
      return res.status(403).json({ error: "FORBIDDEN", message: "Cannot cancel booking belonging to another branch." });
    }

    // Post-departure cancellation check
    const trip = db.tables.trip.find((t) => t.id === booking.tripId);
    if (trip) {
      const departureTime = new Date(trip.departureTime).getTime();
      if (departureTime <= Date.now() || trip.status === "DEPARTED") {
        return res.status(400).json({
          error: "TRIP_ALREADY_DEPARTED",
          message: "Cannot cancel ticket after trip departure time.",
        });
      }
    }

    const refundPercent = req.body?.refundPercent !== undefined ? req.body.refundPercent : 100;
    const refundAmount =
      req.body?.refundAmount !== undefined
        ? req.body.refundAmount
        : Math.round(((booking.paidAmount || booking.totalAmount || 0) * refundPercent) / 100);

    let refundRecord: any = null;
    let ledgerEntry: any = null;

    if (refundAmount > 0) {
      refundRecord = {
        id: `ref_${Math.random().toString(36).substring(2, 9)}`,
        bookingId: booking.id,
        amount: refundAmount,
        reason: req.body?.reason || "CUSTOMER_CANCELLATION",
        status: "COMPLETED",
        branchId: booking.branchId,
        createdAt: new Date(),
      };
      db.tables.refundRecord.push(refundRecord);

      ledgerEntry = {
        id: `ledg_${Math.random().toString(36).substring(2, 9)}`,
        type: "REFUND",
        category: "TICKET_REFUND",
        amount: refundAmount,
        direction: "DEBIT",
        branchId: booking.branchId,
        bookingId: booking.id,
        description: `Refund for PNR ${booking.pnr} (${req.body?.reason || "CUSTOMER_CANCELLATION"})`,
        reference: req.body?.reference || null,
        createdAt: new Date(),
      };
      db.tables.financeLedger.push(ledgerEntry);
    }

    booking.status = "CANCELLED";
    booking.refundAmount = refundAmount;
    booking.updatedAt = new Date();

    res.json({ success: true, booking, refundRecord, ledgerEntry });
  });

  app.post("/api/bookings/:id/swap-seat", async (req: any, res: any) => {
    const user = req.user;
    const { id } = req.params;
    const { oldSeat, newSeat, reason } = req.body || {};

    if (!oldSeat || !newSeat) {
      return res.status(400).json({ error: "VALIDATION_FAILED", message: "oldSeat and newSeat are required." });
    }

    const booking = db.tables.booking.find((b) => b.id === id || b.pnr === id);
    if (!booking) {
      return res.status(404).json({ error: "BOOKING_NOT_FOUND" });
    }

    if (user && user.roleScope === "BRANCH" && user.branchId && user.branchId !== booking.branchId) {
      return res.status(403).json({ error: "FORBIDDEN", message: "Cannot modify booking belonging to another branch." });
    }

    if (booking.status !== "CONFIRMED") {
      return res.status(400).json({ error: "INVALID_STATUS", message: "Only confirmed bookings can change seats." });
    }

    if (!booking.seats || !booking.seats.includes(oldSeat)) {
      return res.status(400).json({ error: "INVALID_SEAT", message: `Booking does not hold seat ${oldSeat}.` });
    }

    // Check if newSeat is occupied on this trip by another booking
    const activeBookings = db.tables.booking.filter(
      (b) => b.tripId === booking.tripId && b.status === "CONFIRMED" && b.id !== booking.id,
    );
    const seatConflict = activeBookings.some((b) => b.seats && b.seats.includes(newSeat));
    if (seatConflict) {
      return res.status(409).json({ error: "SEAT_OCCUPIED", message: `Seat ${newSeat} is already occupied on this trip.` });
    }

    // Check if newSeat is actively held
    const now = Date.now();
    const held = db.tables.seatHold.find(
      (h) => h.tripId === booking.tripId && h.seat === newSeat && new Date(h.expiresAt).getTime() > now,
    );
    if (held) {
      return res.status(409).json({ error: "SEAT_HELD", message: `Seat ${newSeat} is currently held by another counter.` });
    }

    // Perform swap
    booking.seats = booking.seats.map((s: string) => (s === oldSeat ? newSeat : s));
    const pax = db.tables.bookingPassenger.find((p) => p.bookingId === booking.id && p.seat === oldSeat);
    if (pax) {
      pax.seat = newSeat;
    }
    booking.updatedAt = new Date();

    const auditRecord = {
      id: `audit_${Math.random().toString(36).substring(2, 9)}`,
      action: "SEAT_SWAP",
      entityType: "BOOKING",
      entityId: booking.id,
      pnr: booking.pnr,
      oldSeat,
      newSeat,
      reason: reason || "PASSENGER_REQUEST",
      performedById: user?.userId || "agent",
      branchId: booking.branchId,
      createdAt: new Date(),
    };
    db.tables.auditLog.push(auditRecord);

    res.json({
      success: true,
      message: `Seat changed from ${oldSeat} to ${newSeat}`,
      booking,
      pnr: booking.pnr,
      oldSeat,
      newSeat,
      auditRecord,
    });
  });

  app.post("/api/bookings/round-trip", async (req: any, res: any) => {
    const user = req.user;
    const { outward, returnTrip, payment } = req.body || {};

    if (!outward?.tripId || !outward?.seats?.length || !returnTrip?.tripId || !returnTrip?.seats?.length) {
      return res.status(400).json({ error: "VALIDATION_FAILED", message: "Both outward and return trips are required." });
    }

    if (!payment || payment.method !== "CASH") {
      return res.status(400).json({ error: "INVALID_PAYMENT", message: "Only counter CASH payments are supported." });
    }

    const effectiveBranchId = user?.roleScope === "BRANCH" && user.branchId ? user.branchId : (outward.branchId || "branch-hq");

    const outwardPnr = `A1-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 4000)}`;
    const returnPnr = `A1-${new Date().getFullYear()}-${Math.floor(5000 + Math.random() * 4000)}`;
    const groupToken = `RT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const outwardBookingId = `book_out_${Math.random().toString(36).substring(2, 9)}`;
    const returnBookingId = `book_ret_${Math.random().toString(36).substring(2, 9)}`;

    const totalPaid = payment.paidAmount;
    const halfPaid = Math.round(totalPaid / 2);

    const outwardBooking = {
      id: outwardBookingId,
      pnr: outwardPnr,
      linkedPnr: returnPnr,
      roundTripGroup: groupToken,
      tripId: outward.tripId,
      branchId: effectiveBranchId,
      seats: outward.seats,
      totalAmount: halfPaid,
      paidAmount: halfPaid,
      status: "CONFIRMED",
      paymentStatus: "PAID",
      bookedById: user?.userId || "agent-anonymous",
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const returnBooking = {
      id: returnBookingId,
      pnr: returnPnr,
      linkedPnr: outwardPnr,
      roundTripGroup: groupToken,
      tripId: returnTrip.tripId,
      branchId: effectiveBranchId,
      seats: returnTrip.seats,
      totalAmount: totalPaid - halfPaid,
      paidAmount: totalPaid - halfPaid,
      status: "CONFIRMED",
      paymentStatus: "PAID",
      bookedById: user?.userId || "agent-anonymous",
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    db.tables.booking.push(outwardBooking, returnBooking);

    for (const p of (outward.passengers || [])) {
      db.tables.bookingPassenger.push({
        id: `pax_out_${Math.random().toString(36).substring(2, 9)}`,
        bookingId: outwardBookingId,
        fullName: p.fullName || p.name,
        seat: p.seat || outward.seats[0],
        gender: p.gender || "UNSPECIFIED",
        age: p.age || null,
        phone: p.phone || null,
        checkedIn: false,
        checkedInAt: null,
      });
    }

    for (const p of (returnTrip.passengers || [])) {
      db.tables.bookingPassenger.push({
        id: `pax_ret_${Math.random().toString(36).substring(2, 9)}`,
        bookingId: returnBookingId,
        fullName: p.fullName || p.name,
        seat: p.seat || returnTrip.seats[0],
        gender: p.gender || "UNSPECIFIED",
        age: p.age || null,
        phone: p.phone || null,
        checkedIn: false,
        checkedInAt: null,
      });
    }

    const paymentRecord = {
      id: `pay_rt_${Math.random().toString(36).substring(2, 9)}`,
      bookingId: outwardBookingId,
      relatedBookingId: returnBookingId,
      method: "CASH",
      mode: "FULL",
      amount: totalPaid,
      reference: payment.reference || null,
      recordedById: user?.userId || "agent-anonymous",
      roundTripGroup: groupToken,
      createdAt: new Date(),
    };
    db.tables.paymentRecord.push(paymentRecord);

    const ledgerEntry = {
      id: `ledg_rt_${Math.random().toString(36).substring(2, 9)}`,
      type: "PAYMENT",
      category: "ROUND_TRIP_SALE",
      amount: totalPaid,
      direction: "CREDIT",
      branchId: effectiveBranchId,
      bookingId: outwardBookingId,
      description: `Round-trip cash collection for PNRs ${outwardPnr} / ${returnPnr}`,
      reference: payment.reference || null,
      createdAt: new Date(),
    };
    db.tables.financeLedger.push(ledgerEntry);

    res.status(201).json({
      success: true,
      roundTripGroup: groupToken,
      outwardBooking,
      returnBooking,
      outwardPnr,
      returnPnr,
      paymentRecord,
      ledgerEntry,
    });
  });

  // --------------------------------------------------------------------------
  // 5. Fleet & Routes Natural Constraints Contract
  // --------------------------------------------------------------------------
  app.post("/api/transport/buses", async (req: any, res: any) => {
    const { busNumber, registrationNumber, make, totalSeats, branchId } = req.body || {};
    if (!registrationNumber || !busNumber) {
      return res.status(400).json({ error: "VALIDATION_FAILED", message: "registrationNumber is required." });
    }

    // Natural unique constraint on registrationNumber
    const existing = db.tables.bus.find(
      (b) => b.registrationNumber.toLowerCase() === registrationNumber.toLowerCase(),
    );
    if (existing) {
      return res.status(409).json({
        error: "DUPLICATE_REGISTRATION",
        message: `Bus with registration number ${registrationNumber} already exists.`,
      });
    }

    const bus = {
      id: `bus_${Math.random().toString(36).substring(2, 7)}`,
      busNumber,
      registrationNumber,
      make: make || "Standard",
      totalSeats: totalSeats || 36,
      branchId: branchId || "branch-hq",
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    db.tables.bus.push(bus);
    res.status(201).json({ success: true, data: bus });
  });

  app.post("/api/transport/routes", async (req: any, res: any) => {
    const { code, name, source, destination, distanceKm } = req.body || {};
    if (!code || !source || !destination) {
      return res.status(400).json({ error: "VALIDATION_FAILED", message: "Route code, source, and destination are required." });
    }

    // Natural unique constraint on route code
    const existing = db.tables.route.find(
      (r) => r.code.toLowerCase() === code.toLowerCase(),
    );
    if (existing) {
      return res.status(409).json({
        error: "DUPLICATE_ROUTE_CODE",
        message: `Route with code ${code} already exists.`,
      });
    }

    const route = {
      id: `route_${Math.random().toString(36).substring(2, 7)}`,
      code,
      name: name || `${source} to ${destination}`,
      source,
      destination,
      distanceKm: distanceKm || 100,
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    db.tables.route.push(route);
    res.status(201).json({ success: true, data: route });
  });

  app.get("/api/transport/buses", async (req: any, res: any) => {
    let buses = [...db.tables.bus];
    if (req.query.branchId) {
      buses = buses.filter((b) => b.branchId === req.query.branchId);
    }
    res.json({ success: true, data: buses });
  });

  app.get("/api/transport/routes", async (_req: any, res: any) => {
    res.json({ success: true, data: db.tables.route });
  });

  app.post("/api/transport/routes/:id/stops", async (req: any, res: any) => {
    const { id } = req.params;
    const { name, city, category, sequence } = req.body || {};
    if (!name || !city) {
      return res.status(400).json({ error: "VALIDATION_FAILED", message: "Stop name and city are required." });
    }

    const stop = {
      id: `stop_${Math.random().toString(36).substring(2, 7)}`,
      routeId: id,
      name,
      city,
      category: category || "TRANSIT",
      sequence: sequence || (db.tables.stop.filter((s) => s.routeId === id).length + 1),
      status: "ACTIVE",
      createdAt: new Date(),
    };
    db.tables.stop.push(stop);
    res.status(201).json({ success: true, data: stop });
  });

  // --------------------------------------------------------------------------
  // 6. Trips & Manifest Lifecycle Contract
  // --------------------------------------------------------------------------
  app.get("/api/trips", async (req: any, res: any) => {
    let trips = [...db.tables.trip];
    if (req.query.branchId) {
      trips = trips.filter((t) => t.branchId === req.query.branchId);
    }
    if (req.query.routeId) {
      trips = trips.filter((t) => t.routeId === req.query.routeId);
    }
    if (req.query.status) {
      trips = trips.filter((t) => t.status === req.query.status);
    }
    res.json({ success: true, data: trips });
  });

  app.get("/api/trips/:id", async (req: any, res: any) => {
    const { id } = req.params;
    const trip = db.tables.trip.find((t) => t.id === id || t.tripCode === id);
    if (!trip) {
      return res.status(404).json({ error: "TRIP_NOT_FOUND" });
    }
    res.json({ success: true, data: trip });
  });

  app.post("/api/trips", async (req: any, res: any) => {
    const { tripCode, routeId, busId, driverId, branchId, departureTime, arrivalTime, baseFare, availableSeats } = req.body || {};
    if (!tripCode || !routeId || !busId) {
      return res.status(400).json({ error: "VALIDATION_FAILED", message: "tripCode, routeId, and busId are required." });
    }

    const existing = db.tables.trip.find((t) => t.tripCode?.toLowerCase() === tripCode.toLowerCase());
    if (existing) {
      return res.status(409).json({ error: "DUPLICATE_TRIP_CODE", message: `Trip code ${tripCode} already exists.` });
    }

    const trip = {
      id: `trip_${Math.random().toString(36).substring(2, 7)}`,
      tripCode,
      routeId,
      busId,
      driverId: driverId || null,
      branchId: branchId || "branch-hq",
      departureTime: departureTime ? new Date(departureTime) : new Date(Date.now() + 24 * 3600000),
      arrivalTime: arrivalTime ? new Date(arrivalTime) : new Date(Date.now() + 28 * 3600000),
      baseFare: baseFare || 500,
      availableSeats: availableSeats || 36,
      status: "SCHEDULED",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    db.tables.trip.push(trip);
    res.status(201).json({ success: true, data: trip });
  });

  app.post("/api/trips/:id/cancel", async (req: any, res: any) => {
    const user = req.user;
    const { id } = req.params;

    const trip = db.tables.trip.find((t) => t.id === id || t.tripCode === id);
    if (!trip) {
      return res.status(404).json({ error: "TRIP_NOT_FOUND" });
    }

    if (user && user.roleScope === "BRANCH" && user.branchId && user.branchId !== trip.branchId) {
      return res.status(403).json({ error: "FORBIDDEN", message: "Cannot cancel trip belonging to another branch." });
    }

    trip.status = "CANCELLED";
    trip.updatedAt = new Date();

    // Automatically issue 100% refund for all confirmed bookings
    const confirmedBookings = db.tables.booking.filter((b) => b.tripId === trip.id && b.status === "CONFIRMED");
    let totalRefunded = 0;
    const refundRecords = [];
    const ledgerEntries = [];

    for (const booking of confirmedBookings) {
      booking.status = "CANCELLED";
      booking.cancellationReason = "TRIP_CANCELLED";
      booking.updatedAt = new Date();

      const refundAmount = booking.paidAmount || booking.totalAmount || 0;
      totalRefunded += refundAmount;
      booking.refundAmount = refundAmount;

      if (refundAmount > 0) {
        const refRec = {
          id: `ref_${Math.random().toString(36).substring(2, 9)}`,
          bookingId: booking.id,
          amount: refundAmount,
          reason: "TRIP_CANCELLED",
          status: "COMPLETED",
          branchId: booking.branchId,
          createdAt: new Date(),
        };
        db.tables.refundRecord.push(refRec);
        refundRecords.push(refRec);

        const ledgRec = {
          id: `ledg_${Math.random().toString(36).substring(2, 9)}`,
          type: "REFUND",
          category: "TRIP_CANCELLATION_REFUND",
          amount: refundAmount,
          direction: "DEBIT",
          branchId: booking.branchId,
          bookingId: booking.id,
          description: `Automatic 100% refund for cancelled trip ${trip.tripCode} (PNR: ${booking.pnr})`,
          createdAt: new Date(),
        };
        db.tables.financeLedger.push(ledgRec);
        ledgerEntries.push(ledgRec);
      }
    }

    res.json({
      success: true,
      trip,
      cancelledBookingsCount: confirmedBookings.length,
      totalRefunded,
      refundRecords,
      ledgerEntries,
    });
  });

  app.get("/api/trips/:id/manifest", async (req: any, res: any) => {
    const { id } = req.params;
    const trip = db.tables.trip.find((t) => t.id === id || t.tripCode === id);
    if (!trip) {
      return res.status(404).json({ error: "TRIP_NOT_FOUND" });
    }

    const bus = db.tables.bus.find((b) => b.id === trip.busId);
    const route = db.tables.route.find((r) => r.id === trip.routeId);
    const bookings = db.tables.booking.filter((b) => b.tripId === trip.id && b.status === "CONFIRMED");
    const passengers: any[] = [];

    for (const b of bookings) {
      const paxList = db.tables.bookingPassenger.filter((p) => p.bookingId === b.id);
      for (const p of paxList) {
        passengers.push({
          passengerId: p.id,
          bookingId: b.id,
          pnr: b.pnr,
          seat: p.seat,
          fullName: p.fullName,
          gender: p.gender,
          age: p.age,
          phone: p.phone,
          checkedIn: Boolean(p.checkedIn),
          checkedInAt: p.checkedInAt || null,
        });
      }
    }

    passengers.sort((a, b) => String(a.seat).localeCompare(String(b.seat), undefined, { numeric: true }));

    res.json({
      success: true,
      manifest: {
        tripId: trip.id,
        tripCode: trip.tripCode,
        busNumber: bus?.busNumber || "N/A",
        registrationNumber: bus?.registrationNumber || "N/A",
        routeCode: route?.code || "N/A",
        routeName: route?.name || "N/A",
        departureTime: trip.departureTime,
        totalSeats: bus?.totalSeats || trip.availableSeats || 36,
        bookedSeatsCount: passengers.length,
        checkedInCount: passengers.filter((p) => p.checkedIn).length,
        passengers,
      },
    });
  });

  app.post("/api/trips/:id/manifest/checkin", async (req: any, res: any) => {
    const { id } = req.params;
    const { passengerId, seat, pnr } = req.body || {};

    let passenger: any = null;
    if (passengerId) {
      passenger = db.tables.bookingPassenger.find((p) => p.id === passengerId);
    } else if (pnr && seat) {
      const booking = db.tables.booking.find((b) => b.pnr === pnr && b.tripId === id);
      if (booking) {
        passenger = db.tables.bookingPassenger.find((p) => p.bookingId === booking.id && p.seat === seat);
      }
    }

    if (!passenger) {
      return res.status(404).json({ error: "PASSENGER_NOT_FOUND" });
    }

    passenger.checkedIn = true;
    passenger.checkedInAt = new Date();

    res.json({
      success: true,
      passenger: {
        id: passenger.id,
        seat: passenger.seat,
        fullName: passenger.fullName,
        checkedIn: true,
        checkedInAt: passenger.checkedInAt,
      },
    });
  });

  // --------------------------------------------------------------------------
  // 7. Finance Ledger & Drawer Reconciliation Endpoints
  // --------------------------------------------------------------------------
  app.get("/api/finance/ledger", async (req: any, res: any) => {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ error: "UNAUTHORIZED" });
    }

    let entries = [...db.tables.financeLedger];

    if (user.roleScope === "BRANCH" && user.branchId) {
      entries = entries.filter((e) => e.branchId === user.branchId);
    } else if (req.query.branchId) {
      entries = entries.filter((e) => e.branchId === req.query.branchId);
    }

    if (req.query.reference) {
      entries = entries.filter((e) => e.reference === req.query.reference);
    }

    if (req.query.bookingId) {
      entries = entries.filter((e) => e.bookingId === req.query.bookingId);
    }

    const totalCredit = entries.filter((e) => e.direction === "CREDIT").reduce((acc, e) => acc + (e.amount || 0), 0);
    const totalDebit = entries.filter((e) => e.direction === "DEBIT").reduce((acc, e) => acc + (e.amount || 0), 0);
    const netBalance = totalCredit - totalDebit;

    res.json({
      success: true,
      data: entries,
      summary: {
        totalCredit,
        totalDebit,
        netBalance,
        entryCount: entries.length,
      },
    });
  });

  app.post("/api/finance/drawer/reconcile", async (req: any, res: any) => {
    const user = req.user;
    const { drawerId, countedCash, branchId, notes } = req.body || {};

    if (!drawerId || typeof countedCash !== "number") {
      return res.status(400).json({ error: "VALIDATION_FAILED", message: "drawerId and countedCash (number) are required." });
    }

    const effectiveBranchId = user?.roleScope === "BRANCH" && user.branchId ? user.branchId : (branchId || "branch-hq");

    const matchingEntries = db.tables.financeLedger.filter(
      (e) => e.reference === drawerId && (!effectiveBranchId || e.branchId === effectiveBranchId),
    );

    const totalCredit = matchingEntries.filter((e) => e.direction === "CREDIT").reduce((acc, e) => acc + e.amount, 0);
    const totalDebit = matchingEntries.filter((e) => e.direction === "DEBIT").reduce((acc, e) => acc + e.amount, 0);
    const systemCalculatedCash = totalCredit - totalDebit;
    const discrepancy = countedCash - systemCalculatedCash;
    const isBalanced = discrepancy === 0;

    const auditRecord = {
      id: `audit_rec_${Math.random().toString(36).substring(2, 9)}`,
      action: "DRAWER_RECONCILIATION",
      entityType: "FINANCE_DRAWER",
      entityId: drawerId,
      branchId: effectiveBranchId,
      performedById: user?.userId || "clerk",
      countedCash,
      systemCalculatedCash,
      discrepancy,
      isBalanced,
      notes: notes || null,
      createdAt: new Date(),
    };
    db.tables.auditLog.push(auditRecord);

    res.json({
      success: true,
      drawerId,
      branchId: effectiveBranchId,
      countedCash,
      systemCalculatedCash,
      discrepancy,
      isBalanced,
      entriesCount: matchingEntries.length,
      reconciliationAuditId: auditRecord.id,
    });
  });

  // --------------------------------------------------------------------------
  // 6. Explicit 404 on Deprecated SaaS Billing & Payment Gateway Routes
  // --------------------------------------------------------------------------
  app.use((req: any, res: any, next: NextFunction) => {
    if (
      req.path.startsWith("/api/billing") ||
      req.path.startsWith("/billing") ||
      req.path === "/api/webhooks/razorpay"
    ) {
      return res.status(404).json({
        error: "NOT_FOUND",
        message: "SaaS subscription billing and online payment gateways have been completely removed in A-One Standalone.",
      });
    }
    next();
  });

  // Fallback 404 for unmatched routes
  app.use((_req: any, res: any) => {
    res.status(404).json({ error: "NOT_FOUND" });
  });

  return app;
}

/**
 * Starts an ephemeral port HTTP test server.
 * If no app is provided, creates and runs the standalone test app.
 */
export async function startTestServer(customApp?: Express): Promise<EphemeralServer> {
  const app = customApp || createStandaloneApp();

  return new Promise((resolve, reject) => {
    const server: Server = app.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("Unable to obtain ephemeral server address"));
        return;
      }

      const port = address.port;
      const baseUrl = `http://127.0.0.1:${port}`;

      resolve({
        baseUrl,
        port,
        server,
        close: async () => {
          await new Promise<void>((done) => server.close(() => done()));
        },
      });
    });

    server.on("error", reject);
  });
}
