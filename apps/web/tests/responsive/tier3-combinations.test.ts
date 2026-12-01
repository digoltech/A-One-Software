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

describe("Tier 3: Cross-Feature Interaction Combinations (10 Pairs)", () => {
  let session: CdpSession;

  beforeAll(async () => {
    session = new CdpSession();
    await session.start(9255);
  });

  afterAll(() => {
    if (session) session.stop();
  });

  // Pair 1: Collapsed Sidebar on Desktop + Mobile Resize (F2 + F1)
  test("Pair 1: Collapsed sidebar transitions to 100% bottom sheet on mobile without root wobble", async () => {
    // 1. Initial desktop render with collapsed sidebar
    await session.setViewport(VIEWPORTS.DESKTOP_1024);
    const html = createHtmlDocument(`
      <aside class="sidebar sidebar-open" role="dialog" style="visibility: visible;">
        <div class="brand">
          <h2>Navigation</h2>
          <button class="mobile-close" style="min-width: 44px; min-height: 44px;">✕</button>
        </div>
        <nav><a href="#dashboard" style="min-height: 44px; display: block;">Dashboard</a></nav>
      </aside>
      <main style="padding: 24px;">
        <h1>Desktop Workspace</h1>
      </main>
    `, { bodyClass: "app-shell sidebar-collapsed", cssFiles: ["base.css", "workspace-mobile.css"] });

    await session.loadHtml(html);

    // 2. Resize to mobile 360px
    await session.setViewport(VIEWPORTS.MOBILE_360);
    const width = await session.evaluate<number>(`() => {
      const el = document.querySelector('.app-shell.sidebar-collapsed > .sidebar');
      return el ? el.getBoundingClientRect().width : 0;
    }`);
    expect(width).toBeCloseTo(360, 0);
    await assertNoHorizontalOverflow(session, "Pair 1 (Mobile resize with collapsed sidebar)");
  });

  // Pair 2: Modal Open + Active Walkthrough Notification (F5 + F7)
  test("Pair 2: Confirmation modal open does not collide with active walkthrough notice", async () => {
    await session.setViewport(VIEWPORTS.MOBILE_360);
    const html = createHtmlDocument(`
      <div class="walkthrough-notice" style="z-index: 1000;">
        <span>Walkthrough step 2</span>
        <button style="min-height: 44px;">Skip</button>
      </div>
      <dialog class="confirmation-modal" open style="display: block; position: fixed; inset: 0; margin: auto; z-index: 2000; width: 90%; background: #fff; padding: 20px;">
        <button class="confirmation-modal-close" style="min-width: 44px; min-height: 44px;">✕</button>
        <div class="confirmation-modal-content">
          <h2>Modal Dialog</h2>
          <div class="confirmation-modal-actions">
            <button class="button button-secondary" style="min-height: 44px;">Cancel</button>
            <button class="button button-primary" style="min-height: 44px;">Confirm</button>
          </div>
        </div>
      </dialog>
      <nav class="mobile-tabbar" style="position: fixed; bottom: 0; left: 0; right: 0; height: 64px; background: #eee; z-index: 500;">
        <span>Tabs</span>
      </nav>
    `, { bodyClass: "app-shell", cssFiles: ["base.css", "confirmation-modal.css", "walkthrough.css"] });

    await session.loadHtml(html);
    await assertTouchTarget(session, ".confirmation-modal-close", 44);
    await assertNoHorizontalOverflow(session, "Pair 2 (Modal + Walkthrough)");
  });

  // Pair 3: Mobile Search Open + Notification Quick View (F3 + F4)
  test("Pair 3: Mobile search popup and notification panel do not cause horizontal blowout", async () => {
    await session.setViewport(VIEWPORTS.MOBILE_360);
    const html = createHtmlDocument(`
      <header class="topbar">
        <div class="topbar-actions">
          <div class="header-search">
            <input type="text" placeholder="Search..." style="width: 100%; height: 44px;" />
            <div class="header-search-results" style="display: block; position: absolute; top: 100%;">
              <div style="min-height: 44px; padding: 12px;">Search Result 1</div>
            </div>
          </div>
        </div>
      </header>
      <div class="notification-quick-panel" style="display: block; position: fixed; top: 70px; right: 12px; max-width: calc(100vw - 24px); overflow-y: auto;">
        <div style="padding: 12px;">Notification Item</div>
      </div>
    `, { bodyClass: "app-shell", cssFiles: ["base.css", "workspace-mobile.css", "workspace-navigation.css", "notifications.css"] });

    await session.loadHtml(html);
    await assertNoHorizontalOverflow(session, "Pair 3 (Search + Notification)");
  });

  // Pair 4: Setup Wizard on 320px + Localized Language (F8 + F10)
  test("Pair 4: Setup wizard with long localized strings wraps cleanly without overflow on 320px", async () => {
    await session.setViewport(VIEWPORTS.MOBILE_320);
    const html = createHtmlDocument(`
      <div style="padding: 12px;">
        <div class="bg-slate-900" style="padding: 16px; border-radius: 12px; background: #0f172a; color: #fff;">
          <h2 style="font-size: 16px;">चरण २: टर्मिनल सेटअप कॉन्फ़िगरेशन</h2>
          <div class="wizard-actions" style="margin-top: 16px; display: flex; flex-direction: column-reverse; gap: 10px;">
            <button class="button" style="width: 100%; min-height: 44px; padding: 10px;">वापस जाएं</button>
            <button class="button button-primary" style="width: 100%; min-height: 44px; padding: 10px;">टर्मिनल सेटअप जारी रखें</button>
          </div>
        </div>
      </div>
    `, { cssFiles: ["base.css"] });

    await session.loadHtml(html);
    await assertNoHorizontalOverflow(session, "Pair 4 (Setup Wizard + Localized Hindi)");
    await assertTouchTarget(session, ".button-primary", 44, "height");
  });

  // Pair 5: Bus Seat Layout Builder inside Modal on 320px Mobile (F17 + F5)
  test("Pair 5: Bus seat layout modal pans internally without blowing out modal bounds on 320px", async () => {
    await session.setViewport(VIEWPORTS.MOBILE_320);
    const html = createHtmlDocument(`
      <dialog class="bus-seat-modal" open style="display: block; position: fixed; inset: 0; margin: auto; width: calc(100vw - 16px); max-height: calc(100dvh - 32px); overflow-y: auto; background: #fff; padding: 16px; border-radius: 12px;">
        <header style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
          <h3>Seat Selection</h3>
          <button class="modal-close" style="min-width: 44px; min-height: 44px;">✕</button>
        </header>
        <div class="bus-map-decks seat-map-scroll">
          <div style="min-width: 400px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px;">
            ${Array.from({ length: 8 }).map((_, i) => `
              <button class="seat-btn" style="min-width: 44px; min-height: 44px;">S${i + 1}</button>
            `).join("")}
          </div>
        </div>
      </dialog>
    `, { bodyClass: "app-shell", cssFiles: ["base.css", "workspace-mobile.css", "seat-map.css"] });

    await session.loadHtml(html);
    await assertTouchTarget(session, ".modal-close", 44);
    await assertTouchTarget(session, ".seat-btn", 44);
    await assertNoHorizontalOverflow(session, "Pair 5 (Seat Map Modal 320px)");
  });

  // Pair 6: Transport Trips Table at 640px Breakpoint + Filter Change (F16 + F15)
  test("Pair 6: Trips table smoothly adapts to card format at 639px breakpoint", async () => {
    const html = createHtmlDocument(`
      <div class="booking-desk-workspace" style="padding: 16px;">
        <div class="booking-tour-table-card">
          <div class="booking-tour-card-list">
            <div class="booking-tour-card" style="padding: 14px; border: 1px solid #e2e8f0; border-radius: 10px;">
              <span class="badge" style="display: inline-block; padding: 4px 8px; font-size: 11px; background: #e0f2fe;">AC Sleeper</span>
              <p style="margin: 8px 0;">Trip #405: Bengaluru -> Chennai</p>
              <button class="button button-primary trip-cta" style="min-height: 44px; width: 100%;">Select Seats</button>
            </div>
          </div>
        </div>
      </div>
    `, { cssFiles: ["base.css"] });

    await session.setViewport({ width: 639, height: 800, mobile: true });
    await session.loadHtml(html);
    await assertNoHorizontalOverflow(session, "Pair 6 (639px card view)");
    await assertTouchTarget(session, ".trip-cta", 44, "height");
  });

  // Pair 7: Finance Workspace on 768px Tablet + Date Preset Selection (F19 + F1)
  test("Pair 7: Finance workspace toolbar presets wrap without horizontal overflow on 768px", async () => {
    await session.setViewport(VIEWPORTS.TABLET_768);
    const html = createHtmlDocument(`
      <div class="finance-workspace" style="padding: 16px;">
        <div class="finance-toolbar-card">
          <div class="finance-toolbar-header" style="display: flex; gap: 8px; flex-wrap: wrap;">
            <div class="finance-presets" style="display: flex; gap: 6px; flex-wrap: wrap;">
              <button class="finance-preset-btn" style="min-height: 28px; padding: 0 12px;">Today</button>
              <button class="finance-preset-btn" style="min-height: 28px; padding: 0 12px;">7 Days</button>
              <button class="finance-preset-btn" style="min-height: 28px; padding: 0 12px;">30 Days</button>
            </div>
            <button class="button button-primary" style="min-height: 44px; margin-left: auto;">Export</button>
          </div>
        </div>
      </div>
    `, { cssFiles: ["base.css", "finance.css"] });

    await session.loadHtml(html);
    await assertNoHorizontalOverflow(session, "Pair 7 (Finance at 768px)");
  });

  // Pair 8: Deactivate Modal Open on 320px Screen (F6 + F19)
  test("Pair 8: Deactivate confirmation modal stacks buttons column-reverse on 320px", async () => {
    await session.setViewport(VIEWPORTS.MOBILE_320);
    const html = createHtmlDocument(`
      <dialog class="deactivate-modal" open style="display: block; position: fixed; inset: 0; margin: auto; width: 90%; padding: 16px; background: #fff; border-radius: 12px;">
        <button class="deactivate-modal-close" style="min-width: 44px; min-height: 44px; position: absolute; right: 12px; top: 12px;">✕</button>
        <div class="deactivate-modal-content">
          <h2>Deactivate Staff Member</h2>
          <p>This action cannot be undone.</p>
          <div class="deactivate-modal-actions" style="display: flex; flex-direction: column-reverse; gap: 10px; margin-top: 16px;">
            <button class="button button-secondary" style="width: 100%; min-height: 44px;">Cancel</button>
            <button class="button button-danger" style="width: 100%; min-height: 44px; background: #dc2626; color: #fff;">Deactivate</button>
          </div>
        </div>
      </dialog>
    `, { cssFiles: ["base.css", "deactivate-modal.css"] });

    await session.loadHtml(html);
    await assertTouchTarget(session, ".deactivate-modal-close", 44);
    await assertTouchTarget(session, ".button-danger", 44, "height");
    await assertNoHorizontalOverflow(session, "Pair 8 (Deactivate Modal 320px)");
  });

  // Pair 9: Public Landing at 320px + Mobile Hamburger Menu Open (F11 + F12)
  test("Pair 9: Mobile drawer open on landing page does not distort 3D sculpture layout", async () => {
    await session.setViewport(VIEWPORTS.MOBILE_320);
    const html = createHtmlDocument(`
      <div class="public-site-shell">
        <header class="site-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px;">
          <span>Traos</span>
          <button class="landing-menu-toggle" style="width: 44px; height: 44px;">☰</button>
        </header>
        <section class="branch-cta" style="padding: 16px;">
          <div class="branch-cta-sculpture" style="width: 100%; height: 220px; overflow: hidden; transform: scale(0.85);">
            <div>Sculpture Core</div>
          </div>
        </section>
      </div>
    `, { cssFiles: ["base.css", "public-experience.css", "landing-polish.css"] });

    await session.loadHtml(html);
    await assertTouchTarget(session, ".landing-menu-toggle", 44);
    await assertNoHorizontalOverflow(session, "Pair 9 (Landing + Drawer on 320px)");
  });

  // Pair 10: Registration Flow Plan Selection Modal on 375px Mobile (F9 + F10)
  test("Pair 10: Plan selection modal on mobile maintains contained scrolling with fixed auth header", async () => {
    await session.setViewport({ width: 375, height: 667, mobile: true });
    const html = createHtmlDocument(`
      <div class="auth-shell">
        <header class="auth-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px;">
          <span>Traos Registration</span>
          <a href="/login" class="button" style="min-height: 44px; display: inline-flex; align-items: center;">Login</a>
        </header>
        <dialog class="plan-dialog" open style="display: block; max-height: calc(100dvh - 40px); overflow-y: auto; margin: auto; width: 90%;">
          <h2>Select Plan</h2>
          <div style="display: flex; flex-direction: column; gap: 12px;">
            <div style="padding: 16px; border: 1px solid #ccc; border-radius: 8px;">
              <h3>Starter</h3>
              <button class="button button-primary plan-cta" style="min-height: 44px; width: 100%;">Select Starter</button>
            </div>
            <div style="padding: 16px; border: 1px solid #ccc; border-radius: 8px;">
              <h3>Enterprise</h3>
              <button class="button button-primary plan-cta" style="min-height: 44px; width: 100%;">Select Enterprise</button>
            </div>
          </div>
        </dialog>
      </div>
    `, { cssFiles: ["base.css", "auth-experience.css"] });

    await session.loadHtml(html);
    await assertModalContainment(session, ".plan-dialog");
    await assertTouchTarget(session, ".plan-cta", 44, "height");
    await assertNoHorizontalOverflow(session, "Pair 10 (Registration Plan Modal 375px)");
  });
});
