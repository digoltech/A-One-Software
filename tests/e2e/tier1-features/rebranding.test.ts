/**
 * Tier 1 Feature Coverage: Comprehensive Rebranding to "A-One"
 *
 * Requirements: ORIGINAL_REQUEST § R2, PROJECT.md § Feature 17, 21, 27
 *
 * Test cases:
 * - T1.6.1: Page title and metadata formatting contract reflects A-One branding.
 * - T1.6.2: Brand component specifications render A-One trade name and brand labels.
 * - T1.6.3: Session cookie is named aone_session (aliasing traos_session).
 * - T1.6.4: Print receipts and ticket templates format company trade name as A-One.
 * - T1.6.5: Static configuration inspection ensures .env.example contains 0 "Traos".
 */

import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { startTestServer, type EphemeralServer, createStandaloneApp } from "../harness/test-server.js";
import { TestClient } from "../harness/test-client.js";
import { MockDatabase } from "../harness/mock-db.js";
import { companyProfileFixture } from "../harness/test-fixtures.js";
import { createTestSessionToken } from "../harness/test-env.js";

describe("Tier 1 Feature: Comprehensive Rebranding to A-One", () => {
  let server: EphemeralServer;
  let client: TestClient;
  let db: MockDatabase;

  beforeAll(async () => {
    db = new MockDatabase();
    const app = createStandaloneApp(db);
    server = await startTestServer(app);
    client = new TestClient(server.baseUrl);

    db.tables.companyProfile.push({ ...companyProfileFixture });
  });

  afterAll(async () => {
    await server.close();
  });

  test("T1.6.1: Root layout metadata and SEO configuration reflect A-One branding", async () => {
    // Inspect actual Next.js root layout metadata and SEO configuration
    const layoutContent = await Bun.file("apps/web/app/layout.tsx").text();
    const seoContent = await Bun.file("apps/web/src/lib/seo.ts").text();

    // 1. Root layout title must reflect A-One branding
    expect(layoutContent).toContain("A-One");
    expect(layoutContent).not.toMatch(/Traos by DigolTech/i);
    expect(layoutContent).not.toMatch(/Traos/i);
    expect(layoutContent).not.toMatch(/DigolTech/i);

    // 2. SEO siteName and descriptions must reflect A-One
    expect(seoContent).toContain("A-One");
    expect(seoContent).not.toMatch(/siteName\s*=\s*["']Traos/i);
    expect(seoContent).not.toMatch(/DigolTech/i);
  });

  test("T1.6.2: Brand UI component renders A-One trade name and aria labels", async () => {
    // Inspect actual Brand.tsx UI component source
    const brandContent = await Bun.file("apps/web/src/ui/Brand.tsx").text();

    // Brand component must render A-One trade name
    expect(brandContent).toContain("A-One");
    expect(brandContent).not.toMatch(/Traos/i);
    expect(brandContent).not.toMatch(/DigolTech/i);

    // Verify accessible aria-label and bold trade name mark
    expect(brandContent).toMatch(/aria-label=\{.*A-One/);
    expect(brandContent).toContain("<strong>A-One</strong>");
  });

  test("T1.6.3: Session cookie is named aone_session (aliasing traos_session)", async () => {
    // 1. Initialize setup to trigger session cookie issuance
    db.reset();
    const setupRes = await client.post("/api/setup/initialize", {
      company: { legalName: "A-One Travels", tradeName: "A-One" },
      admin: { email: "admin@a-one.com", password: "Password123!" },
      branch: { name: "Central Terminal", code: "HQ-01" },
    });
    expect(setupRes.status).toBe(201);

    // Verify aone_session cookie was issued
    const aoneCookie = client.getCookie("aone_session");
    expect(aoneCookie).toBeDefined();

    // Verify test client can authenticate with aone_session
    const companyRes = await client.get("/api/management/company");
    expect(companyRes.status).toBe(200);

    // Verify backward compatibility alias traos_session is also accepted
    client.clearCookies();
    const token = await createTestSessionToken({
      userId: "test-user-1",
      email: "test@a-one.com",
      role: "ADMIN",
    });
    client.setCookie("traos_session", token);

    const aliasRes = await client.get("/api/management/company");
    expect(aliasRes.status).toBe(200);
  });

  test("T1.6.4: Print receipts and ticket templates format company trade name as A-One", async () => {
    // Import authentic ticket generation and formatting logic from packages/shared/src/ticket.ts
    const { createTicketDocument, renderTicketMarkup, renderTicketText } = await import(
      "../../../packages/shared/src/ticket.js"
    );

    const ticketDoc = createTicketDocument({
      pnr: "A1-2026-TEST",
      status: "CONFIRMED",
      currency: "INR",
      baseFare: 750,
      discountAmount: 0,
      totalAmount: 750,
      agency: {
        name: "A-One Transport",
        phone: "+919876543210",
      },
      passengers: [{ firstName: "Rahul", lastName: "Sharma", seatName: "1A" }],
      trip: {
        tripCode: "TRIP-001",
        travelDate: new Date(),
        route: { source: "Ahmedabad", destination: "Surat" },
        bus: { busNumber: "GJ-01-AB-1234" },
      },
    });

    // 1. Verify text rendering of ticket
    const ticketText = renderTicketText(ticketDoc);
    expect(ticketText).toContain("A-One Transport");
    expect(ticketText).not.toContain("Traos");
    expect(ticketText).not.toContain("DigolTech");

    // 2. Verify thermal receipt markup output
    const thermalMarkup = renderTicketMarkup(ticketDoc, "thermal");
    expect(thermalMarkup).toContain("A-One Transport");
    expect(thermalMarkup).not.toContain("Traos by DigolTech");

    // 3. Verify static template code in packages/shared/src/ticket.ts contains 0 "Traos by DigolTech"
    const ticketSource = await Bun.file("packages/shared/src/ticket.ts").text();
    expect(ticketSource).not.toContain("Traos by DigolTech");
  });

  test("T1.6.5: Static configuration inspection ensures .env.example contains 0 'Traos'", async () => {
    const envContent = await Bun.file(".env.example").text();

    // Verify .env.example header and settings use A-One and contain 0 occurrences of "Traos"
    expect(envContent).toContain("A-ONE STANDALONE TRANSPORT OPERATING SYSTEM");
    expect(envContent).toContain("A-One");

    // Case-insensitive check on .env.example: 0 occurrences of Traos
    const match = envContent.match(/traos/i);
    expect(match).toBeNull();
  });
});
