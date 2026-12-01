import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import { CdpSession } from "./harness/chrome-cdp";
import {
  assertNoHorizontalOverflow,
  assertTouchTarget,
  assertModalContainment,
} from "./harness/assertions";
import {
  VIEWPORTS,
  createHtmlDocument,
} from "./harness/fixtures";

describe("Tier 4: Real-World Operational User Journeys (5 Scenarios)", () => {
  let session: CdpSession;

  beforeAll(async () => {
    session = new CdpSession();
    await session.start(9260);
  });

  afterAll(() => {
    if (session) session.stop();
  });

  // Scenario 1: Complete Mobile Bus Booking Journey (360px x 740px)
  test("Scenario 1: Complete Mobile Bus Booking Journey", async () => {
    await session.setViewport({ width: 360, height: 740, mobile: true });

    // Step 1: Trips List with responsive cards
    const step1Html = createHtmlDocument(`
      <div class="booking-desk-workspace" style="padding: 16px;">
        <header style="margin-bottom: 16px;">
          <h2>Upcoming Bus Trips</h2>
        </header>
        <div class="booking-tour-card-list" style="display: flex; flex-direction: column; gap: 12px;">
          <div class="booking-tour-card" style="padding: 16px; border: 1px solid #e2e8f0; border-radius: 12px; background: #fff;">
            <div style="display: flex; justify-content: space-between;">
              <strong>TRIP #102: Pune -> Mumbai</strong>
              <span>₹650</span>
            </div>
            <p style="margin: 6px 0 12px; font-size: 13px; color: #64748b;">Departure: 08:30 AM | Express AC</p>
            <button class="button button-primary select-trip-cta" style="min-height: 44px; width: 100%;">Select Seats</button>
          </div>
        </div>
      </div>
    `, { cssFiles: ["base.css"] });

    await session.loadHtml(step1Html);
    await assertNoHorizontalOverflow(session, "Scenario 1 (Trips List)");
    await assertTouchTarget(session, ".select-trip-cta", 44, "height");

    // Step 2: Bus Seat Layout Modal
    const step2Html = createHtmlDocument(`
      <dialog class="bus-seat-modal" open style="display: block; position: fixed; inset: 0; margin: auto; width: calc(100vw - 20px); max-height: calc(100dvh - 32px); overflow-y: auto; background: #fff; padding: 16px; border-radius: 12px;">
        <header style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
          <h3>Choose Your Seats</h3>
          <button class="modal-close-btn" style="min-width: 44px; min-height: 44px;">✕</button>
        </header>
        <div class="deck-switchers" style="display: flex; gap: 8px; margin-bottom: 12px;">
          <button class="button deck-btn" style="min-height: 44px;">Lower Deck</button>
          <button class="button deck-btn" style="min-height: 44px;">Upper Deck</button>
        </div>
        <div class="bus-map-decks seat-map-scroll">
          <div style="min-width: 320px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px;">
            ${Array.from({ length: 8 }).map((_, i) => `
              <button class="seat-btn" style="min-width: 44px; min-height: 44px;">L${i + 1}</button>
            `).join("")}
          </div>
        </div>
        <div style="margin-top: 16px;">
          <button class="button button-primary proceed-btn" style="width: 100%; min-height: 44px;">Proceed to Passenger Details</button>
        </div>
      </dialog>
    `, { bodyClass: "app-shell", cssFiles: ["base.css", "workspace-mobile.css", "seat-map.css"] });

    await session.loadHtml(step2Html);
    await assertModalContainment(session, ".bus-seat-modal");
    await assertTouchTarget(session, ".modal-close-btn", 44);
    await assertTouchTarget(session, ".seat-btn", 44);
    await assertTouchTarget(session, ".proceed-btn", 44, "height");
    await assertNoHorizontalOverflow(session, "Scenario 1 (Seat Selection Modal)");

    // Step 3: Passenger Details & Confirmation
    const step3Html = createHtmlDocument(`
      <div style="padding: 16px;">
        <div class="booking-steps" style="display: flex; gap: 8px; margin-bottom: 16px;">
          <div class="booking-step" style="flex: 1; text-align: center;"><span style="display: inline-block; width: 28px; height: 28px; border-radius: 50%; background: #0d9488; color: #fff; line-height: 28px;">1</span></div>
          <div class="booking-step" style="flex: 1; text-align: center;"><span style="display: inline-block; width: 28px; height: 28px; border-radius: 50%; background: #0d9488; color: #fff; line-height: 28px;">2</span></div>
          <div class="booking-step" style="flex: 1; text-align: center;"><span style="display: inline-block; width: 28px; height: 28px; border-radius: 50%; background: #0d9488; color: #fff; line-height: 28px;">3</span></div>
        </div>
        <form style="display: flex; flex-direction: column; gap: 12px;">
          <input type="text" placeholder="Passenger Full Name" style="height: 44px; padding: 10px; width: 100%; border: 1px solid #ccc; border-radius: 8px;" />
          <input type="tel" placeholder="Mobile Number (+91)" style="height: 44px; padding: 10px; width: 100%; border: 1px solid #ccc; border-radius: 8px;" />
          <button class="button button-primary" style="min-height: 44px; width: 100%;">Confirm & Pay ₹650</button>
        </form>
      </div>
    `, { cssFiles: ["base.css", "booking-flow.css"] });

    await session.loadHtml(step3Html);
    await assertNoHorizontalOverflow(session, "Scenario 1 (Passenger Details)");
  });

  // Scenario 2: Setup Wizard Installation on 320px Narrow Mobile (320px x 568px)
  test("Scenario 2: Setup Wizard Installation on 320px Narrow Mobile", async () => {
    await session.setViewport(VIEWPORTS.MOBILE_320);

    const wizardPageHtml = createHtmlDocument(`
      <main style="padding: 12px;">
        <div class="bg-slate-900" style="padding: 16px; border-radius: 14px; background: #0f172a; color: #fff;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px;">
            <div style="width: 28px; height: 28px; border-radius: 50%; background: #2563eb; display: grid; place-items: center; font-size: 12px;">1</div>
            <div style="flex: 1; height: 2px; background: #334155; margin: 0 6px;"></div>
            <div style="width: 28px; height: 28px; border-radius: 50%; background: #2563eb; display: grid; place-items: center; font-size: 12px;">2</div>
            <div style="flex: 1; height: 2px; background: #334155; margin: 0 6px;"></div>
            <div style="width: 28px; height: 28px; border-radius: 50%; background: #334155; display: grid; place-items: center; font-size: 12px;">3</div>
          </div>
          <h2 style="font-size: 17px; margin: 0 0 12px;">Terminal Configuration</h2>
          <form style="display: flex; flex-direction: column; gap: 12px;">
            <input type="text" placeholder="Terminal ID" style="height: 44px; padding: 10px; width: 100%; border-radius: 6px; border: 1px solid #334155; background: #1e293b; color: #fff;" />
            <div class="wizard-actions" style="display: flex; flex-direction: column-reverse; gap: 10px; margin-top: 12px;">
              <button class="button" style="width: 100%; min-height: 44px; background: #334155; color: #fff; border: 0; border-radius: 8px;">Back</button>
              <button class="button button-primary" style="width: 100%; min-height: 44px; background: #2563eb; color: #fff; border: 0; border-radius: 8px;">Complete Installation</button>
            </div>
          </form>
        </div>
      </main>
    `, { cssFiles: ["base.css"] });

    await session.loadHtml(wizardPageHtml);
    await assertNoHorizontalOverflow(session, "Scenario 2 (Setup Wizard on 320px)");
    await assertTouchTarget(session, ".wizard-actions .button-primary", 44, "height");
  });

  // Scenario 3: Fleet Management & Bus Layout Builder on Tablet (768px x 1024px)
  test("Scenario 3: Fleet Management & Bus Layout Builder on Tablet", async () => {
    await session.setViewport(VIEWPORTS.TABLET_768);

    const busBuilderHtml = createHtmlDocument(`
      <div class="bus-form-workspace" data-standalone="true" style="padding: 20px;">
        <header style="margin-bottom: 20px;">
          <h2>Fleet Configuration — Multi-Deck Sleeper</h2>
        </header>
        <div class="bus-coach-grid">
          <div class="bus-map-panel" style="padding: 16px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px;">
            <div class="bus-map-decks seat-map-scroll">
              <div style="display: grid; grid-template-columns: repeat(6, 1fr); gap: 12px; min-width: 480px;">
                ${Array.from({ length: 12 }).map((_, i) => `
                  <button class="seat-cell" style="min-width: 44px; min-height: 44px; border: 1px solid #ccc; border-radius: 6px; background: #f8fafc;">
                    S${i + 1}
                  </button>
                `).join("")}
              </div>
            </div>
          </div>
          <div class="bus-coach-controls" style="padding: 16px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px;">
            <h3>Layout Options</h3>
            <div style="display: flex; flex-direction: column; gap: 12px; margin-top: 12px;">
              <button class="button" style="min-height: 44px;">Add Row</button>
              <button class="button" style="min-height: 44px;">Toggle Deck</button>
              <button class="button button-primary bus-save-cta" style="min-height: 44px;">Save Configuration</button>
            </div>
          </div>
        </div>
      </div>
    `, { cssFiles: ["base.css", "bus-wizard.css", "workspace-mobile.css"] });

    await session.loadHtml(busBuilderHtml);
    await assertNoHorizontalOverflow(session, "Scenario 3 (Fleet Layout Builder on Tablet)");
    await assertTouchTarget(session, ".bus-save-cta", 44, "height");
    await assertTouchTarget(session, ".seat-cell", 44);
  });

  // Scenario 4: Schedule Creation & Route Stops Editing on Mobile (375px x 667px)
  test("Scenario 4: Schedule Creation & Route Stops Editing on Mobile", async () => {
    await session.setViewport({ width: 375, height: 667, mobile: true });

    const routeStopsHtml = createHtmlDocument(`
      <main style="padding: 16px;">
        <ol class="trip-wizard-steps" style="display: flex; gap: 6px; overflow-x: auto; margin-bottom: 20px; padding: 0; list-style: none;">
          <li style="flex: 1; font-size: 11px; white-space: nowrap;">1. Route</li>
          <li style="flex: 1; font-size: 11px; white-space: nowrap; font-weight: bold; color: #0d9488;">2. Stops</li>
          <li style="flex: 1; font-size: 11px; white-space: nowrap;">3. Bus</li>
          <li style="flex: 1; font-size: 11px; white-space: nowrap;">4. Price</li>
        </ol>
        <div class="route-stops-table-wrap" style="overflow-x: auto; margin-bottom: 16px;">
          <table style="width: 100%; border-collapse: collapse;">
            <thead><tr><th>Stop</th><th>Time</th><th>Action</th></tr></thead>
            <tbody>
              <tr>
                <td>Kalyani Nagar</td>
                <td>09:00 AM</td>
                <td><button class="button edit-stop-btn" style="min-height: 44px; min-width: 44px;">Edit</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <button class="button button-primary" style="width: 100%; min-height: 44px;">Continue to Bus Assignment</button>
      </main>
    `, { cssFiles: ["base.css", "trip-wizard.css", "route-stops.css"] });

    await session.loadHtml(routeStopsHtml);
    await assertNoHorizontalOverflow(session, "Scenario 4 (Route Stops on Mobile)");
    await assertTouchTarget(session, ".edit-stop-btn", 44);
  });

  // Scenario 5: Public Landing Page Onboarding to Registration (360px x 740px)
  test("Scenario 5: Public Landing Page Onboarding to Registration", async () => {
    await session.setViewport({ width: 360, height: 740, mobile: true });

    const landingHtml = createHtmlDocument(`
      <div class="public-site-shell">
        <header class="ops-header site-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px 16px;">
          <strong>Traos</strong>
          <a href="/register" class="button button-primary get-started-cta" style="min-height: 44px; display: inline-flex; align-items: center;">Get Started</a>
        </header>
        <section class="branch-cta" style="padding: 24px 16px; text-align: center;">
          <h1 style="font-size: 26px;">Run Your Agency Fleet with Traos</h1>
          <div class="branch-cta-sculpture" style="width: 100%; height: 220px; overflow: hidden; margin: 16px 0;">
            <p>Interactive 3D Engine Preview</p>
          </div>
          <a href="/register" class="button button-primary trial-cta" style="min-height: 44px; display: block; width: 100%;">Start Free 30-Day Trial</a>
        </section>
        <footer class="public-footer" style="padding: 16px; text-align: center;">
          <p class="footer-new-bottom" style="font-size: 11px;">© 2026 DigolTech. All rights reserved.</p>
        </footer>
      </div>
    `, { cssFiles: ["base.css", "public-experience.css", "landing-polish.css"] });

    await session.loadHtml(landingHtml);
    await assertNoHorizontalOverflow(session, "Scenario 5 (Public Landing)");
    await assertTouchTarget(session, ".get-started-cta", 44, "height");
    await assertTouchTarget(session, ".trial-cta", 44, "height");
  });
});
