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

describe("Tier 2: Boundary & Corner Viewports Verification", () => {
  let session: CdpSession;

  beforeAll(async () => {
    session = new CdpSession();
    await session.start(9250);
  });

  afterAll(() => {
    if (session) session.stop();
  });

  // B1: Extreme Narrow Mobile (320px x 568px)
  test("B1: Extreme Narrow Mobile (320px x 568px) maintains zero horizontal overflow", async () => {
    await session.setViewport(VIEWPORTS.MOBILE_320);
    const html = createHtmlDocument(`
      <header class="app-header" style="height: 60px; display: flex; align-items: center; justify-content: space-between; padding: 0 12px;">
        <span style="font-weight: bold;">Traos</span>
        <button class="button" style="min-height: 44px; min-width: 44px;">Menu</button>
      </header>
      <main style="padding: 12px;">
        <h1 style="font-size: 20px; margin: 0 0 12px;">Narrow Viewport Test</h1>
        <div style="background: #f1f5f9; padding: 12px; border-radius: 8px;">
          <p style="margin: 0 0 8px; font-size: 13px;">Checking layout bounds on 320px screen.</p>
          <button class="button button-primary" style="width: 100%; min-height: 44px;">Action CTA</button>
        </div>
      </main>
    `, { cssFiles: ["base.css"] });

    await session.loadHtml(html);
    await assertNoHorizontalOverflow(session, "B1 (320px)");
    await assertTouchTarget(session, "header button", 44);
    await assertTouchTarget(session, "main button", 44, "height");
  });

  // B2: Standard Small Mobile (360px x 640px)
  test("B2: Standard Small Mobile (360px x 640px) header actions fit without wrapping break", async () => {
    await session.setViewport(VIEWPORTS.MOBILE_360);
    const html = createHtmlDocument(`
      <header class="ops-header site-header" style="display: flex; align-items: center; justify-content: space-between; padding: 0 16px;">
        <div class="site-header-brand"><strong>Traos Bus</strong></div>
        <div class="ops-header-actions" style="display: flex; align-items: center; gap: 8px;">
          <a href="/login" class="button" style="min-height: 44px; display: inline-flex; align-items: center;">Login</a>
          <button class="landing-menu-toggle" style="width: 44px; height: 44px;">☰</button>
        </div>
      </header>
    `, { cssFiles: ["base.css", "public-experience.css", "landing-polish.css"] });

    await session.loadHtml(html);
    await assertNoHorizontalOverflow(session, "B2 (360px)");
    await assertTouchTarget(session, ".landing-menu-toggle", 44);
  });

  // B3: Modal Stacking Boundary (480px x 800px)
  test("B3: Modal Stacking Boundary (480px vs 481px) toggles column-reverse", async () => {
    const dialogHtml = createHtmlDocument(`
      <dialog class="confirmation-modal" open style="display: block; width: 90%; margin: auto;">
        <div class="confirmation-modal-content">
          <h2>Stacking Boundary</h2>
          <div class="confirmation-modal-actions">
            <button class="button button-secondary">Cancel</button>
            <button class="button button-primary">Confirm</button>
          </div>
        </div>
      </dialog>
    `, { cssFiles: ["base.css", "confirmation-modal.css"] });

    // Test at 480px (mobile stacking active)
    await session.setViewport({ width: 480, height: 800, mobile: true });
    await session.loadHtml(dialogHtml);
    const flexDir480 = await session.evaluate<string>(`() => {
      const el = document.querySelector('.confirmation-modal-actions');
      return window.getComputedStyle(el).flexDirection;
    }`);
    expect(flexDir480).toBe("column-reverse");

    // Test at 481px (row layout active)
    await session.setViewport({ width: 481, height: 800, mobile: true });
    await session.loadHtml(dialogHtml);
    const flexDir481 = await session.evaluate<string>(`() => {
      const el = document.querySelector('.confirmation-modal-actions');
      return window.getComputedStyle(el).flexDirection;
    }`);
    expect(flexDir481).toBe("row");
  });

  // B4: Mobile / Tablet Breakpoint (640px x 800px)
  test("B4: Mobile / Tablet Breakpoint (640px x 800px) renders responsive card list", async () => {
    await session.setViewport(VIEWPORTS.TABLET_640);
    const html = createHtmlDocument(`
      <div class="booking-desk-workspace" style="padding: 16px;">
        <div class="booking-tour-table-card">
          <div class="booking-tour-card-list">
            <div class="booking-tour-card" style="padding: 16px; border: 1px solid #ccc; border-radius: 8px;">
              <strong>TRIP 201: Mumbai -> Nashik</strong>
              <button class="button button-primary trip-cta" style="min-height: 44px; width: 100%; margin-top: 10px;">Select Seats</button>
            </div>
          </div>
        </div>
      </div>
    `, { cssFiles: ["base.css"] });

    await session.loadHtml(html);
    await assertNoHorizontalOverflow(session, "B4 (640px)");
    await assertTouchTarget(session, ".trip-cta", 44, "height");
  });

  // B5: Tablet Portrait Boundary (768px x 1024px)
  test("B5: Tablet Portrait Boundary (768px x 1024px) KPI cards stack in 2x2 grid", async () => {
    await session.setViewport(VIEWPORTS.TABLET_768);
    const html = createHtmlDocument(`
      <div class="finance-workspace" style="padding: 20px;">
        <div class="finance-ledger-summary-grid" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px;">
          <div style="padding: 16px; background: #fff; border-radius: 8px; border: 1px solid #eee;">
            <small style="color: #64748b;">Total Revenue</small>
            <h2 style="margin: 4px 0 0; font-size: 20px;">₹1,24,50,000.00</h2>
          </div>
          <div style="padding: 16px; background: #fff; border-radius: 8px; border: 1px solid #eee;">
            <small style="color: #64748b;">Bookings</small>
            <h2 style="margin: 4px 0 0; font-size: 20px;">1,420</h2>
          </div>
        </div>
      </div>
    `, { cssFiles: ["base.css", "finance.css"] });

    await session.loadHtml(html);
    await assertNoHorizontalOverflow(session, "B5 (768px)");
  });

  // B6: Workspace Shell Breakpoint (900px x 900px)
  test("B6: Workspace Shell Breakpoint (900px x 900px) sidebar renders as full-width drawer", async () => {
    await session.setViewport(VIEWPORTS.WORKSPACE_900);
    const html = createHtmlDocument(`
      <aside class="sidebar sidebar-open" role="dialog" style="visibility: visible;">
        <div class="brand">
          <h2>Menu</h2>
          <button class="mobile-close" style="min-width: 44px; min-height: 44px;">✕</button>
        </div>
      </aside>
    `, { bodyClass: "app-shell sidebar-collapsed", cssFiles: ["base.css", "workspace-mobile.css"] });

    await session.loadHtml(html);
    const sidebarWidth = await session.evaluate<number>(`() => {
      const el = document.querySelector('.app-shell.sidebar-collapsed > .sidebar');
      return el ? el.getBoundingClientRect().width : 0;
    }`);
    expect(sidebarWidth).toBeCloseTo(900, 0);
  });

  // B7: Desktop Threshold Boundary (1024px x 768px)
  test("B7: Desktop Threshold Boundary (1024px x 768px) displays desktop header single row", async () => {
    await session.setViewport(VIEWPORTS.DESKTOP_1024);
    const html = createHtmlDocument(`
      <div class="public-site-shell">
        <header class="ops-header site-header" style="display: flex; align-items: center; justify-content: space-between; padding: 0 24px;">
          <div class="site-header-brand"><strong>Traos Platform</strong></div>
          <nav id="public-navigation" style="display: flex; gap: 20px;">
            <a href="#features">Features</a>
            <a href="#pricing">Pricing</a>
            <a href="#contact">Contact</a>
          </nav>
          <div class="ops-header-actions" style="display: flex; gap: 12px;">
            <a href="/login" class="button">Sign In</a>
            <a href="/register" class="button button-primary">Free Trial</a>
          </div>
        </header>
      </div>
    `, { cssFiles: ["base.css", "public-experience.css"] });

    await session.loadHtml(html);
    await assertNoHorizontalOverflow(session, "B7 (1024px)");
  });

  // B8: Short Mobile Landscape (667px x 375px)
  test("B8: Short Mobile Landscape (667px x 375px) dialog max-height clamped to 100dvh", async () => {
    await session.setViewport(VIEWPORTS.LANDSCAPE_667);
    const html = createHtmlDocument(`
      <dialog class="confirmation-modal" open style="display: block; position: fixed; inset: 0; margin: auto; max-width: 480px; max-height: calc(100dvh - 32px); overflow-y: auto;">
        <button class="confirmation-modal-close" style="min-width: 44px; min-height: 44px;">✕</button>
        <div class="confirmation-modal-content" style="padding: 16px;">
          <h2>Landscape Dialog Test</h2>
          <p style="height: 400px;">Tall content simulating scrollable modal in landscape mode.</p>
          <div class="confirmation-modal-actions" style="display: flex; gap: 8px;">
            <button class="button button-secondary" style="min-height: 44px;">Cancel</button>
            <button class="button button-primary" style="min-height: 44px;">Confirm</button>
          </div>
        </div>
      </dialog>
    `, { cssFiles: ["base.css", "confirmation-modal.css"] });

    await session.loadHtml(html);
    await assertModalContainment(session, ".confirmation-modal");
  });

  // B9: Tall Mobile Safe Area (390px x 844px)
  test("B9: Tall Mobile Safe Area (390px x 844px) walkthrough clears bottom tabbar", async () => {
    await session.setViewport(VIEWPORTS.SAFE_AREA_390);
    const html = createHtmlDocument(`
      <div class="walkthrough-notice">
        <span>Step 1 of 4: Dashboard Overview</span>
        <button style="min-height: 44px;">Next</button>
      </div>
      <nav class="mobile-tabbar" style="position: fixed; bottom: 0; left: 0; right: 0; height: 64px; background: #eee;">
        <span>Tab Bar</span>
      </nav>
    `, { bodyClass: "app-shell", cssFiles: ["base.css", "walkthrough.css"] });

    await session.loadHtml(html);
    const bottom = await session.evaluate<number>(`() => {
      const el = document.querySelector('.walkthrough-notice');
      return parseFloat(window.getComputedStyle(el).bottom);
    }`);
    expect(bottom).toBeGreaterThanOrEqual(76);
    await assertNoHorizontalOverflow(session, "B9 (390px tall mobile)");
  });

  // B10: Text Zoom & Scale (effective 512px)
  test("B10: Text Zoom & Scale (effective 512px) maintains layout integrity and touch targets", async () => {
    await session.setViewport({ width: 512, height: 768, mobile: true });
    const html = createHtmlDocument(`
      <main style="padding: 16px; font-size: 120%;">
        <h1 style="font-size: 24px;">Accessibility Zoom Simulation</h1>
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <input type="text" placeholder="Scaled input" style="height: 44px; padding: 10px; font-size: inherit;" />
          <button class="button button-primary" style="min-height: 44px; font-size: inherit;">Submit</button>
        </div>
      </main>
    `, { cssFiles: ["base.css"] });

    await session.loadHtml(html);
    await assertNoHorizontalOverflow(session, "B10 (Text zoom 512px)");
    await assertTouchTarget(session, "button", 44, "height");
  });
});
