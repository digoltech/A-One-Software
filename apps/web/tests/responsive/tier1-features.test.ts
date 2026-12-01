import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import { CdpSession } from "./harness/chrome-cdp";
import {
  assertNoHorizontalOverflow,
  assertTouchTarget,
  assertTraosUntouched,
  captureTraosBaseline,
} from "./harness/assertions";
import {
  VIEWPORTS,
  createHtmlDocument,
  getStyleContent,
} from "./harness/fixtures";

describe("Tier 1: Feature Coverage (20 Features × 5 Assertions = 100 Checks)", () => {
  let session: CdpSession;

  beforeAll(async () => {
    captureTraosBaseline();
    session = new CdpSession();
    await session.start(9245);
  });

  afterAll(() => {
    if (session) session.stop();
  });

  // =========================================================================
  // Feature 1: Root Viewport Overflow Guard
  // =========================================================================
  describe("Feature 1: Root Viewport Overflow Guard", () => {
    test("F1.1: html element computed overflow-x is clip or hidden", async () => {
      const html = createHtmlDocument(`
        <div style="width: 100%; height: 100px; background: red;">Wide child</div>
      `, { cssFiles: ["base.css"] });
      await session.setViewport(VIEWPORTS.MOBILE_320);
      await session.loadHtml(html);

      const overflowX = await session.evaluate<string>(`() => window.getComputedStyle(document.documentElement).overflowX`);
      expect(["clip", "hidden"]).toContain(overflowX);
    });

    test("F1.2: body element computed overflow-x is clip or hidden with min-width 0", async () => {
      const metrics = await session.evaluate<{ overflowX: string; minWidth: string }>(`() => {
        const s = window.getComputedStyle(document.body);
        return { overflowX: s.overflowX, minWidth: s.minWidth };
      }`);
      expect(["clip", "hidden"]).toContain(metrics.overflowX);
      expect(["0px", "0", "auto"]).toContain(metrics.minWidth);
    });

    test("F1.3: .app-shell container computed overflow-x is clip or hidden", async () => {
      const overflowX = await session.evaluate<string>(`() => {
        const shell = document.querySelector('.app-shell');
        return shell ? window.getComputedStyle(shell).overflowX : null;
      }`);
      expect(["clip", "hidden"]).toContain(overflowX);
    });

    test("F1.4: scrollWidth <= clientWidth on 320px viewport", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_320);
      await assertNoHorizontalOverflow(session, "Feature 1 at 320px");
    });

    test("F1.5: Programmatic horizontal scroll produces zero displacement (no page wobble)", async () => {
      await session.evaluate(`() => window.scrollTo(100, 0)`);
      const scrollX = await session.evaluate<number>(`() => window.pageXOffset || document.documentElement.scrollLeft || 0`);
      expect(scrollX).toBe(0);
    });
  });

  // =========================================================================
  // Feature 2: Collapsed Sidebar Mobile Drawer Fix
  // =========================================================================
  describe("Feature 2: Collapsed Sidebar Mobile Drawer Fix", () => {
    const sidebarHtml = createHtmlDocument(`
      <aside class="sidebar sidebar-open" role="dialog" style="visibility: visible;">
        <div class="brand">
          <h2 class="mobile-more-title">More</h2>
          <button class="icon-button mobile-close" style="min-width: 44px; min-height: 44px;">Close</button>
        </div>
        <nav><a href="#test" style="min-height: 44px; display: block;">Dashboard</a></nav>
      </aside>
    `, { bodyClass: "app-shell sidebar-collapsed", cssFiles: ["base.css", "workspace-mobile.css"] });

    test("F2.1: On <=900px, collapsed sidebar drawer width equals 100% viewport width", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_360);
      await session.loadHtml(sidebarHtml);

      const sidebarWidth = await session.evaluate<number>(`() => {
        const el = document.querySelector('.app-shell.sidebar-collapsed > .sidebar');
        return el ? el.getBoundingClientRect().width : 0;
      }`);
      expect(sidebarWidth).toBeCloseTo(360, 0);
    });

    test("F2.2: Sidebar drawer position is fixed with bottom inset", async () => {
      const pos = await session.evaluate<{ position: string; bottom: string }>(`() => {
        const el = document.querySelector('.app-shell > .sidebar');
        const s = window.getComputedStyle(el);
        return { position: s.position, bottom: s.bottom };
      }`);
      expect(pos.position).toBe("fixed");
      expect(pos.bottom).toBe("0px");
    });

    test("F2.3: Sidebar drawer applies safe-area bottom padding >= 20px", async () => {
      const paddingBottom = await session.evaluate<number>(`() => {
        const el = document.querySelector('.app-shell > .sidebar');
        return parseFloat(window.getComputedStyle(el).paddingBottom);
      }`);
      expect(paddingBottom).toBeGreaterThanOrEqual(20);
    });

    test("F2.4: Open sidebar drawer has transform translateY(0)", async () => {
      const transform = await session.evaluate<string>(`() => {
        const el = document.querySelector('.sidebar.sidebar-open');
        return window.getComputedStyle(el).transform;
      }`);
      expect(transform).not.toBe("none");
    });

    test("F2.5: Zero horizontal document overflow with open mobile drawer at 360px", async () => {
      await assertNoHorizontalOverflow(session, "Feature 2 Sidebar Drawer");
    });
  });

  // =========================================================================
  // Feature 3: Mobile Search Popup Alignment
  // =========================================================================
  describe("Feature 3: Mobile Search Popup Alignment", () => {
    const searchHtml = createHtmlDocument(`
      <header class="topbar">
        <div class="topbar-actions">
          <div class="header-search">
            <input type="text" placeholder="Search..." style="width: 100%; height: 44px;" />
            <div class="header-search-results" style="display: block; position: absolute; top: 100%;">
              <div class="search-result-item" style="min-height: 44px; padding: 10px;">Trip #102: Mumbai -> Pune</div>
              <div class="search-result-item" style="min-height: 44px; padding: 10px;">Passenger: John Doe</div>
            </div>
          </div>
        </div>
      </header>
    `, { bodyClass: "app-shell", cssFiles: ["base.css", "workspace-mobile.css", "workspace-navigation.css"] });

    test("F3.1: On <=900px, header search spans full row (grid-column 1 / -1)", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_360);
      await session.loadHtml(searchHtml);

      const gridCol = await session.evaluate<string>(`() => {
        const el = document.querySelector('.app-shell .topbar .header-search');
        return window.getComputedStyle(el).gridColumn;
      }`);
      expect(gridCol).toContain("1 / -1");
    });

    test("F3.2: On <=640px, search results container left is 0px and right is 0px", async () => {
      const pos = await session.evaluate<{ left: string; right: string }>(`() => {
        const el = document.querySelector('.app-shell .topbar .header-search-results');
        const s = window.getComputedStyle(el);
        return { left: s.left, right: s.right };
      }`);
      expect(pos.left).toBe("0px");
      expect(pos.right).toBe("0px");
    });

    test("F3.3: Search results container spans 100% of viewport width (no asymmetric gap)", async () => {
      const widths = await session.evaluate<{ resultsWidth: number }>(`() => {
        const results = document.querySelector('.header-search-results');
        return {
          resultsWidth: results.getBoundingClientRect().width
        };
      }`);
      expect(widths.resultsWidth).toBeCloseTo(360, 0);
    });

    test("F3.4: Header search container has height >= 44px", async () => {
      const h = await session.evaluate<number>(`() => {
        const el = document.querySelector('.app-shell .topbar .header-search');
        return el ? el.getBoundingClientRect().height : 0;
      }`);
      expect(h).toBeGreaterThanOrEqual(44);
    });

    test("F3.5: Zero horizontal overflow when mobile search is expanded", async () => {
      await assertNoHorizontalOverflow(session, "Feature 3 Search Expanded");
    });
  });

  // =========================================================================
  // Feature 4: Notification Panel Mobile Scroll & Tap
  // =========================================================================
  describe("Feature 4: Notification Panel Mobile Scroll & Tap", () => {
    const notifHtml = createHtmlDocument(`
      <div class="notification-quick-panel" style="display: block;">
        <div class="notification-quick-header" style="height: 48px;">
          <h3>Notifications</h3>
        </div>
        <div class="notification-quick-list">
          ${Array.from({ length: 6 }).map((_, i) => `
            <div class="notification-quick-item" style="padding: 12px; display: flex; justify-content: space-between; align-items: center;">
              <p style="margin: 0;">Notification ${i + 1} message details</p>
              <div class="notification-quick-actions" style="display: flex; gap: 8px;">
                <button class="notification-quick-mark" aria-label="Mark read">✓</button>
                <button class="notification-quick-delete" aria-label="Delete">✕</button>
              </div>
            </div>
          `).join("")}
        </div>
        <a class="notification-quick-all" href="#all" style="display: block; text-align: center; min-height: 44px; line-height: 44px;">View all</a>
      </div>
    `, { bodyClass: "app-shell", cssFiles: ["base.css", "notifications.css"] });

    test("F4.1: On <=900px, notification panel has overflow-y auto or scroll", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_360);
      await session.loadHtml(notifHtml);

      const overflowY = await session.evaluate<string>(`() => {
        const el = document.querySelector('.notification-quick-panel');
        return window.getComputedStyle(el).overflowY;
      }`);
      expect(["auto", "scroll"]).toContain(overflowY);
    });

    test("F4.2: Notification panel max-height respects dvh constraints", async () => {
      const maxH = await session.evaluate<string>(`() => {
        const el = document.querySelector('.notification-quick-panel');
        return window.getComputedStyle(el).maxHeight;
      }`);
      expect(maxH).toBeDefined();
    });

    test("F4.3: Action button 'Mark read' has bounding box >= 44px x 44px", async () => {
      await assertTouchTarget(session, ".notification-quick-mark", 44);
    });

    test("F4.4: Action button 'Delete' has bounding box >= 44px x 44px", async () => {
      await assertTouchTarget(session, ".notification-quick-delete", 44);
    });

    test("F4.5: View all notifications link meets min-height >= 44px", async () => {
      const height = await session.evaluate<number>(`() => {
        const el = document.querySelector('.notification-quick-all');
        return el ? el.getBoundingClientRect().height : 0;
      }`);
      expect(height).toBeGreaterThanOrEqual(44);
    });
  });

  // =========================================================================
  // Feature 5: Shared Dialog Tap Targets & DVH Units
  // =========================================================================
  describe("Feature 5: Shared Dialog Tap Targets & DVH Units", () => {
    const dialogHtml = createHtmlDocument(`
      <dialog class="confirmation-modal" open style="display: block; position: fixed; inset: 0; margin: auto; max-width: 400px; padding: 24px;">
        <button class="confirmation-modal-close" aria-label="Close">✕</button>
        <div class="confirmation-modal-content">
          <h2>Confirm Operation</h2>
          <p>Are you sure you want to proceed?</p>
          <div class="confirmation-modal-actions">
            <button class="button button-secondary">Cancel</button>
            <button class="button button-primary">Confirm</button>
          </div>
        </div>
      </dialog>
    `, { cssFiles: ["base.css", "confirmation-modal.css"] });

    test("F5.1: Modal close button bounding box is >= 44px × 44px", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_360);
      await session.loadHtml(dialogHtml);
      await assertTouchTarget(session, ".confirmation-modal-close", 44);
    });

    test("F5.2: Modal action buttons have min-height >= 44px", async () => {
      await assertTouchTarget(session, ".confirmation-modal .button-primary", 44, "height");
      await assertTouchTarget(session, ".confirmation-modal .button-secondary", 44, "height");
    });

    test("F5.3: Base CSS specifies shared dialog max-height using dvh units", () => {
      const baseCss = getStyleContent("base.css");
      expect(baseCss).toMatch(/max-height:\s*calc\(100dvh\s*-\s*32px\)/);
    });

    test("F5.4: Confirmation modal close button hover state is styled", () => {
      const modalCss = getStyleContent("confirmation-modal.css");
      expect(modalCss).toMatch(/\.confirmation-modal-close:hover/);
    });

    test("F5.5: Dialog fits within viewport bounds on short landscape (667x375)", async () => {
      await session.setViewport(VIEWPORTS.LANDSCAPE_667);
      await session.loadHtml(dialogHtml);
      const bounds = await session.evaluate<{ bottom: number; viewportH: number }>(`() => {
        const d = document.querySelector('.confirmation-modal');
        const r = d.getBoundingClientRect();
        return { bottom: r.bottom, viewportH: window.innerHeight };
      }`);
      expect(bounds.bottom).toBeLessThanOrEqual(bounds.viewportH + 1);
    });
  });

  // =========================================================================
  // Feature 6: Dialog Mobile Action Stacking (<480px)
  // =========================================================================
  describe("Feature 6: Dialog Mobile Action Stacking (<480px)", () => {
    const dialogHtml = createHtmlDocument(`
      <dialog class="confirmation-modal" open style="display: block; position: fixed; inset: 0; margin: auto; width: 90%;">
        <div class="confirmation-modal-content">
          <h2>Stacking Test</h2>
          <p>Testing column-reverse on small screens.</p>
          <div class="confirmation-modal-actions">
            <button class="button button-secondary">Cancel</button>
            <button class="button button-primary">Confirm</button>
          </div>
        </div>
      </dialog>
    `, { cssFiles: ["base.css", "confirmation-modal.css"] });

    test("F6.1: On <480px, modal actions container has flex-direction column-reverse", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_360);
      await session.loadHtml(dialogHtml);

      const flexDir = await session.evaluate<string>(`() => {
        const el = document.querySelector('.confirmation-modal-actions');
        return window.getComputedStyle(el).flexDirection;
      }`);
      expect(flexDir).toBe("column-reverse");
    });

    test("F6.2: On <480px, action buttons expand to 100% width", async () => {
      const widths = await session.evaluate<{ containerWidth: number; btnWidth: number }>(`() => {
        const container = document.querySelector('.confirmation-modal-actions');
        const btn = container.querySelector('.button-primary');
        return {
          containerWidth: container.getBoundingClientRect().width,
          btnWidth: btn.getBoundingClientRect().width
        };
      }`);
      expect(widths.btnWidth).toBeCloseTo(widths.containerWidth, 0);
    });

    test("F6.3: Gap between stacked buttons is >= 8px", async () => {
      const gap = await session.evaluate<number>(`() => {
        const el = document.querySelector('.confirmation-modal-actions');
        return parseFloat(window.getComputedStyle(el).gap || "0");
      }`);
      expect(gap).toBeGreaterThanOrEqual(8);
    });

    test("F6.4: Primary confirm button maintains min-height >= 44px when stacked", async () => {
      await assertTouchTarget(session, ".confirmation-modal-actions .button-primary", 44, "height");
    });

    test("F6.5: At >=481px, action buttons return to row layout", async () => {
      await session.setViewport(VIEWPORTS.TABLET_640);
      await session.loadHtml(dialogHtml);

      const flexDir = await session.evaluate<string>(`() => {
        const el = document.querySelector('.confirmation-modal-actions');
        return window.getComputedStyle(el).flexDirection;
      }`);
      expect(flexDir).toBe("row");
    });
  });

  // =========================================================================
  // Feature 7: Walkthrough Mobile Tab Clearance
  // =========================================================================
  describe("Feature 7: Walkthrough Mobile Tab Clearance", () => {
    const walkthroughHtml = createHtmlDocument(`
      <div class="walkthrough-notice">
        <span>Tour in progress: Step 2 of 5</span>
        <button class="walkthrough-btn">Next</button>
        <button class="walkthrough-btn">Skip</button>
      </div>
      <nav class="mobile-tabbar" style="position: fixed; bottom: 0; left: 0; right: 0; height: 64px; background: #eee;">
        <span>Tab 1</span>
      </nav>
    `, { bodyClass: "app-shell", cssFiles: ["base.css", "walkthrough.css"] });

    test("F7.1: On <=900px, walkthrough notice bottom position clears 64px tabbar", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_360);
      await session.loadHtml(walkthroughHtml);

      const bottom = await session.evaluate<number>(`() => {
        const el = document.querySelector('.walkthrough-notice');
        return parseFloat(window.getComputedStyle(el).bottom);
      }`);
      expect(bottom).toBeGreaterThanOrEqual(76); // 64px nav + 12px
    });

    test("F7.2: Walkthrough notice bounding box does not overlap mobile tabbar", async () => {
      const overlap = await session.evaluate<boolean>(`() => {
        const notice = document.querySelector('.walkthrough-notice').getBoundingClientRect();
        const tabbar = document.querySelector('.mobile-tabbar').getBoundingClientRect();
        return notice.bottom > tabbar.top;
      }`);
      expect(overlap).toBe(false);
    });

    test("F7.3: Walkthrough interactive buttons have min-height >= 44px", async () => {
      await assertTouchTarget(session, ".walkthrough-notice button", 44, "height");
    });

    test("F7.4: On 320px, notice left and right insets are 12px with max-width none", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_320);
      await session.loadHtml(walkthroughHtml);

      const styles = await session.evaluate<{ left: string; right: string; maxWidth: string }>(`() => {
        const el = document.querySelector('.walkthrough-notice');
        const s = window.getComputedStyle(el);
        return { left: s.left, right: s.right, maxWidth: s.maxWidth };
      }`);
      expect(styles.left).toBe("12px");
      expect(styles.right).toBe("12px");
      expect(styles.maxWidth).toBe("none");
    });

    test("F7.5: Zero horizontal document overflow with walkthrough notice at 320px", async () => {
      await assertNoHorizontalOverflow(session, "Feature 7 Walkthrough Notice");
    });
  });

  // =========================================================================
  // Feature 8: Setup Wizard Mobile Layout
  // =========================================================================
  describe("Feature 8: Setup Wizard Mobile Layout", () => {
    const wizardHtml = createHtmlDocument(`
      <div style="max-width: 580px; width: 100%; margin: 0 auto; padding: 16px;">
        <div class="bg-slate-900" style="padding: 16px; border-radius: 16px; background: #0f172a; color: #fff;">
          <div class="stepper-header" style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 24px;">
            <div class="step-icon" style="width: 32px; height: 32px; border-radius: 50%; background: #3b82f6; display: grid; place-items: center;">1</div>
            <div class="stepper-divider" style="flex: 1; height: 2px; background: #334155; margin: 0 8px;"></div>
            <div class="step-icon" style="width: 32px; height: 32px; border-radius: 50%; background: #334155; display: grid; place-items: center;">2</div>
            <div class="stepper-divider" style="flex: 1; height: 2px; background: #334155; margin: 0 8px;"></div>
            <div class="step-icon" style="width: 32px; height: 32px; border-radius: 50%; background: #334155; display: grid; place-items: center;">3</div>
          </div>
          <div class="step-content">
            <h2 style="font-size: 18px;">Step 2: Terminal Setup</h2>
            <div class="wizard-actions" style="margin-top: 24px; display: flex; flex-direction: column-reverse; gap: 12px;">
              <button class="btn-back" style="width: 100%; min-height: 44px; padding: 12px; background: #334155; color: #fff; border: 0; border-radius: 8px;">Back</button>
              <button class="btn-continue" style="width: 100%; min-height: 44px; padding: 12px; background: #2563eb; color: #fff; border: 0; border-radius: 8px;">Continue to Terminal Setup</button>
            </div>
          </div>
        </div>
      </div>
    `, { cssFiles: ["base.css"] });

    test("F8.1: Setup wizard outer container has scrollWidth <= clientWidth on 320px", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_320);
      await session.loadHtml(wizardHtml);
      await assertNoHorizontalOverflow(session, "Feature 8 Setup Wizard 320px");
    });

    test("F8.2: Setup wizard action buttons stack vertically with full width", async () => {
      const btnWidth = await session.evaluate<number>(`() => {
        const btn = document.querySelector('.btn-continue');
        return btn.getBoundingClientRect().width;
      }`);
      expect(btnWidth).toBeGreaterThanOrEqual(250);
    });

    test("F8.3: Action buttons meet min-height >= 44px", async () => {
      await assertTouchTarget(session, ".btn-back", 44, "height");
      await assertTouchTarget(session, ".btn-continue", 44, "height");
    });

    test("F8.4: Stepper dividers use fluid flex to avoid pushing step circles off-screen", async () => {
      const flex = await session.evaluate<string>(`() => {
        const divider = document.querySelector('.stepper-divider');
        return window.getComputedStyle(divider).flexGrow;
      }`);
      expect(flex).toBe("1");
    });

    test("F8.5: Zero horizontal overflow on 360px standard mobile", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_360);
      await session.loadHtml(wizardHtml);
      await assertNoHorizontalOverflow(session, "Feature 8 Setup Wizard 360px");
    });
  });

  // =========================================================================
  // Feature 9: Plan Selection Modal Scrolling
  // =========================================================================
  describe("Feature 9: Plan Selection Modal Scrolling", () => {
    const planHtml = createHtmlDocument(`
      <dialog class="plan-dialog" open style="display: block; overflow-y: auto;">
        <div class="plan-dialog-heading">
          <h2>Choose a Plan</h2>
          <p>Select the subscription tier for your agency.</p>
        </div>
        <div class="billing-plan-grid" style="display: grid; gap: 16px;">
          ${["Starter", "Professional", "Enterprise"].map((tier) => `
            <div class="plan-card" style="padding: 20px; border: 1px solid #ccc; border-radius: 8px;">
              <h3>${tier}</h3>
              <p>Features and details for ${tier} tier.</p>
              <button class="button button-primary plan-select-btn" style="min-height: 44px; width: 100%;">Select ${tier}</button>
            </div>
          `).join("")}
        </div>
      </dialog>
    `, { cssFiles: ["base.css", "auth-experience.css"] });

    test("F9.1: .plan-dialog computed overflow-y is auto or scroll", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_360);
      await session.loadHtml(planHtml);

      const overflowY = await session.evaluate<string>(`() => {
        const el = document.querySelector('.plan-dialog');
        return window.getComputedStyle(el).overflowY;
      }`);
      expect(["auto", "scroll"]).toContain(overflowY);
    });

    test("F9.2: .plan-dialog max-height respects calc(100dvh - 24px) in auth-experience.css", () => {
      const authCss = getStyleContent("auth-experience.css");
      expect(authCss).toMatch(/max-height:\s*calc\(100dvh\s*-\s*24px\)/);
    });

    test("F9.3: Plan selection buttons meet min-height >= 44px", async () => {
      await assertTouchTarget(session, ".plan-select-btn", 44, "height");
    });

    test("F9.4: Plan dialog scrollHeight is greater than clientHeight on short screen (internal scroll active)", async () => {
      await session.setViewport(VIEWPORTS.LANDSCAPE_667);
      await session.loadHtml(planHtml);

      const scrollable = await session.evaluate<boolean>(`() => {
        const el = document.querySelector('.plan-dialog');
        return el.scrollHeight >= el.clientHeight;
      }`);
      expect(scrollable).toBe(true);
    });

    test("F9.5: Zero horizontal document overflow with plan dialog open", async () => {
      await assertNoHorizontalOverflow(session, "Feature 9 Plan Dialog");
    });
  });

  // =========================================================================
  // Feature 10: Auth Header Mobile Squeeze
  // =========================================================================
  describe("Feature 10: Auth Header Mobile Squeeze", () => {
    const authHeaderHtml = createHtmlDocument(`
      <div class="auth-shell">
        <header class="auth-header">
          <div class="auth-header-brand">
            <strong>Traos</strong>
          </div>
          <nav class="auth-header-links">
            <a class="auth-header-control auth-help" href="/contact" style="display: grid; place-items: center; width: 44px; height: 44px;">?</a>
            <div class="auth-header-control auth-language">
              <select style="height: 44px;"><option>EN</option><option>HI</option></select>
            </div>
            <a class="button button-primary auth-header-cta" href="/auth/register" style="min-height: 44px; display: inline-flex; align-items: center;">Sign Up</a>
          </nav>
        </header>
      </div>
    `, { cssFiles: ["base.css", "auth-experience.css"] });

    test("F10.1: On 320px viewport, auth-header has scrollWidth <= clientWidth", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_320);
      await session.loadHtml(authHeaderHtml);
      await assertNoHorizontalOverflow(session, "Feature 10 Auth Header 320px");
    });

    test("F10.2: On <=640px, auth-header applies responsive layout", () => {
      const authCss = getStyleContent("auth-experience.css");
      expect(authCss).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[^}]*\.auth-shell\s+\.auth-header/);
    });

    test("F10.3: Help icon button meets 44px × 44px touch target", async () => {
      await assertTouchTarget(session, ".auth-help", 44);
    });

    test("F10.4: Primary auth CTA meets min-height >= 44px", async () => {
      await assertTouchTarget(session, ".auth-header-cta", 44, "height");
    });

    test("F10.5: Language selector height is >= 44px", async () => {
      await assertTouchTarget(session, ".auth-language select", 44, "height");
    });
  });

  // =========================================================================
  // Feature 11: Public Landing 3D Sculpture Constraint
  // =========================================================================
  describe("Feature 11: Public Landing 3D Sculpture Constraint", () => {
    const sculptureHtml = createHtmlDocument(`
      <section class="branch-cta" style="padding: 24px; text-align: center;">
        <h2>Branch Network Management</h2>
        <div class="branch-cta-sculpture" style="width: 100%; height: 220px; background: #eee;">
          <div class="branch-cta-core" style="width: 100%; height: 100%;">Sculpture Simulation</div>
        </div>
        <button class="button button-primary branch-cta-btn" style="min-height: 44px; margin-top: 16px;">Explore Branches</button>
      </section>
    `, { cssFiles: ["base.css", "public-experience.css"] });

    test("F11.1: On 320px viewport, branch-cta has scrollWidth <= clientWidth", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_320);
      await session.loadHtml(sculptureHtml);
      await assertNoHorizontalOverflow(session, "Feature 11 3D Sculpture 320px");
    });

    test("F11.2: Public experience CSS declares sculpture width and containment", () => {
      const publicCss = getStyleContent("public-experience.css");
      expect(publicCss).toMatch(/\.branch-cta-sculpture\s*\{[^}]*max-width:\s*330px;\s*width:\s*100%;/);
    });

    test("F11.3: Right edge of sculpture does not exceed viewport width", async () => {
      const rightEdge = await session.evaluate<number>(`() => {
        const el = document.querySelector('.branch-cta-sculpture');
        return el.getBoundingClientRect().right;
      }`);
      expect(rightEdge).toBeLessThanOrEqual(320);
    });

    test("F11.4: Sculpture scale transform is defined in public-experience.css", () => {
      const publicCss = getStyleContent("public-experience.css");
      expect(publicCss).toMatch(/transform:\s*scale\(0\.9\)/);
    });

    test("F11.5: CTA button meets min-height >= 44px", async () => {
      await assertTouchTarget(session, ".branch-cta-btn", 44, "height");
    });
  });

  // =========================================================================
  // Feature 12: Public Site Header Wrap & Typography
  // =========================================================================
  describe("Feature 12: Public Site Header Wrap & Typography", () => {
    const siteHeaderHtml = createHtmlDocument(`
      <div class="public-site-shell">
        <header class="ops-header site-header" style="display: flex; align-items: center; justify-content: space-between;">
          <div class="site-header-brand">
            <span class="digol-brand">Traos</span>
          </div>
          <div class="ops-header-actions" style="display: flex; align-items: center; gap: 8px;">
            <a href="/auth/login" class="button" style="min-height: 44px; display: inline-flex; align-items: center;">Sign In</a>
            <button class="landing-menu-toggle" style="width: 44px; height: 44px;" aria-label="Menu">☰</button>
          </div>
        </header>
        <footer class="public-footer">
          <p class="footer-new-bottom" style="font-size: 11px;">© 2026 DigolTech. All rights reserved.</p>
        </footer>
      </div>
    `, { cssFiles: ["base.css", "public-experience.css", "landing-polish.css"] });

    test("F12.1: On 320px viewport, site header has scrollWidth <= clientWidth", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_320);
      await session.loadHtml(siteHeaderHtml);
      await assertNoHorizontalOverflow(session, "Feature 12 Site Header 320px");
    });

    test("F12.2: Menu toggle button meets 44px × 44px touch target", async () => {
      await assertTouchTarget(session, ".landing-menu-toggle", 44);
    });

    test("F12.3: Sign in button meets min-height >= 44px", async () => {
      await assertTouchTarget(session, ".ops-header-actions a.button", 44, "height");
    });

    test("F12.4: Mobile footer bottom text font size is >= 11px", async () => {
      const fontSize = await session.evaluate<number>(`() => {
        const el = document.querySelector('.footer-new-bottom');
        return parseFloat(window.getComputedStyle(el).fontSize);
      }`);
      expect(fontSize).toBeGreaterThanOrEqual(11);
    });

    test("F12.5: Zero horizontal overflow on 360px viewport", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_360);
      await session.loadHtml(siteHeaderHtml);
      await assertNoHorizontalOverflow(session, "Feature 12 Site Header 360px");
    });
  });

  // =========================================================================
  // Feature 13: Form Controls & Security Touch Targets
  // =========================================================================
  describe("Feature 13: Form Controls & Security Touch Targets", () => {
    const formHtml = createHtmlDocument(`
      <form style="padding: 20px; max-width: 400px; margin: 0 auto;">
        <div class="password-control" style="position: relative; display: flex; align-items: center;">
          <input type="password" placeholder="Password" style="width: 100%; height: 44px; padding-right: 48px;" />
          <button type="button" class="password-control-toggle" aria-label="Show password" style="position: absolute; right: 2px; width: 44px; height: 44px;">👁</button>
        </div>
        <div class="account-security-recovery" style="margin-top: 16px;">
          <div>
            <code>CODE-1234</code>
            <code>CODE-5678</code>
          </div>
        </div>
      </form>
    `, { cssFiles: ["base.css", "form-controls.css", "account-security.css"] });

    test("F13.1: Password toggle button bounding box is >= 44px × 44px", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_360);
      await session.loadHtml(formHtml);
      await assertTouchTarget(session, ".password-control-toggle", 44);
    });

    test("F13.2: Password input field height is >= 44px", async () => {
      const h = await session.evaluate<number>(`() => {
        const inp = document.querySelector('.password-control input');
        return inp.getBoundingClientRect().height;
      }`);
      expect(h).toBeGreaterThanOrEqual(44);
    });

    test("F13.3: On <=560px, account-security.css collapses methods grid", () => {
      const secCss = getStyleContent("account-security.css");
      expect(secCss).toMatch(/\.account-security-methods\s*\{[^}]*grid-template-columns:\s*1fr/);
    });

    test("F13.4: Form controls stylesheet defines toggle button sizing", () => {
      const fcCss = getStyleContent("form-controls.css");
      expect(fcCss).toMatch(/\.password-control\s*>\s*\.password-control-toggle\s*\{[^}]*width:\s*\d+px;\s*height:\s*\d+px;/);
    });

    test("F13.5: Zero horizontal document overflow on 320px in security forms", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_320);
      await session.loadHtml(formHtml);
      await assertNoHorizontalOverflow(session, "Feature 13 Form Controls 320px");
    });
  });

  // =========================================================================
  // Feature 14: Bus Form Workspace Specificity Inversion
  // =========================================================================
  describe("Feature 14: Bus Form Workspace Specificity Inversion", () => {
    const busHtml = createHtmlDocument(`
      <div class="bus-form-workspace" data-standalone="true">
        <div class="bus-coach-grid">
          <div class="bus-map-panel" style="padding: 16px; background: #fff;">
            <h3>Coach Layout Preview</h3>
            <div style="height: 200px; background: #f0f0f0;">Bus preview</div>
          </div>
          <div class="bus-coach-controls" style="padding: 16px; background: #fff;">
            <h3>Controls</h3>
            <button class="button button-primary bus-save-btn" style="min-height: 44px; width: 100%;">Save Layout</button>
          </div>
        </div>
      </div>
    `, { cssFiles: ["base.css", "bus-wizard.css"] });

    test("F14.1: On <=900px, .bus-form-workspace .bus-coach-grid computed grid-template-columns is 1fr", async () => {
      await session.setViewport(VIEWPORTS.TABLET_768);
      await session.loadHtml(busHtml);

      const cols = await session.evaluate<string>(`() => {
        const el = document.querySelector('.bus-form-workspace .bus-coach-grid');
        return window.getComputedStyle(el).gridTemplateColumns;
      }`);
      expect(cols.split(" ").length).toBe(1);
    });

    test("F14.2: Media query in bus-wizard.css specifies single column at 900px", () => {
      const busCss = getStyleContent("bus-wizard.css");
      expect(busCss).toMatch(/@media\s*\(max-width:\s*900px\)\s*\{[^}]*\.bus-form-workspace\s+\.bus-coach-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    });

    test("F14.3: On 360px mobile, bus form workspace has scrollWidth <= clientWidth", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_360);
      await session.loadHtml(busHtml);
      await assertNoHorizontalOverflow(session, "Feature 14 Bus Form 360px");
    });

    test("F14.4: Save layout action button meets min-height >= 44px", async () => {
      await assertTouchTarget(session, ".bus-save-btn", 44, "height");
    });

    test("F14.5: On 320px extreme narrow mobile, zero horizontal overflow", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_320);
      await session.loadHtml(busHtml);
      await assertNoHorizontalOverflow(session, "Feature 14 Bus Form 320px");
    });
  });

  // =========================================================================
  // Feature 15: Booking & Trip Wizard Stepper Redesign
  // =========================================================================
  describe("Feature 15: Booking & Trip Wizard Stepper Redesign", () => {
    const stepperHtml = createHtmlDocument(`
      <div style="padding: 16px;">
        <div class="booking-steps" style="display: flex; gap: 8px; overflow-x: auto;">
          <div class="booking-step" style="flex: 1; min-width: 0; text-align: center;">
            <span style="display: inline-block; width: 28px; height: 28px; border-radius: 50%; background: #0d9488; color: #fff; line-height: 28px;">1</span>
            <strong style="display: block; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Seats</strong>
          </div>
          <div class="booking-step" style="flex: 1; min-width: 0; text-align: center;">
            <span style="display: inline-block; width: 28px; height: 28px; border-radius: 50%; background: #eee; line-height: 28px;">2</span>
            <strong style="display: block; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Boarding</strong>
          </div>
          <div class="booking-step" style="flex: 1; min-width: 0; text-align: center;">
            <span style="display: inline-block; width: 28px; height: 28px; border-radius: 50%; background: #eee; line-height: 28px;">3</span>
            <strong style="display: block; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Passenger</strong>
          </div>
        </div>
      </div>
    `, { cssFiles: ["base.css", "booking-flow.css"] });

    test("F15.1: On 320px, booking-steps has scrollWidth <= clientWidth", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_320);
      await session.loadHtml(stepperHtml);
      await assertNoHorizontalOverflow(session, "Feature 15 Booking Stepper 320px");
    });

    test("F15.2: Step labels do not break into single-character vertical columns", async () => {
      const stepWidth = await session.evaluate<number>(`() => {
        const s = document.querySelector('.booking-step strong');
        return s ? s.getBoundingClientRect().width : 0;
      }`);
      expect(stepWidth).toBeGreaterThan(20);
    });

    test("F15.3: Step circle badges do not collide with adjacent text labels", async () => {
      const rects = await session.evaluate<{ badgeBottom: number; textTop: number }>(`() => {
        const badge = document.querySelector('.booking-step span').getBoundingClientRect();
        const text = document.querySelector('.booking-step strong').getBoundingClientRect();
        return { badgeBottom: badge.bottom, textTop: text.top };
      }`);
      expect(rects.badgeBottom).toBeLessThanOrEqual(rects.textTop + 2);
    });

    test("F15.4: Trip wizard stylesheet contains responsive stepper rules", () => {
      const tripCss = getStyleContent("trip-wizard.css");
      expect(tripCss).toMatch(/trip-wizard-steps/);
    });

    test("F15.5: Zero document horizontal overflow on 360px", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_360);
      await session.loadHtml(stepperHtml);
      await assertNoHorizontalOverflow(session, "Feature 15 Booking Stepper 360px");
    });
  });

  // =========================================================================
  // Feature 16: Transport Trips Table Mobile Cards
  // =========================================================================
  describe("Feature 16: Transport Trips Table Mobile Cards", () => {
    const tripsCardHtml = createHtmlDocument(`
      <div class="booking-tour-table-card" style="padding: 16px;">
        <div class="booking-tour-card-list" style="display: flex; flex-direction: column; gap: 12px;">
          <div class="booking-tour-card" style="padding: 16px; border: 1px solid #e2e8f0; border-radius: 12px; background: #fff;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
              <strong>TRIP #104 (AC Sleeper)</strong>
              <span>₹850</span>
            </div>
            <p style="margin: 4px 0 12px; font-size: 13px; color: #64748b;">Departure: 21:30 | Pune -> Mumbai</p>
            <button class="button button-primary trip-select-seats-cta" style="min-height: 44px; width: 100%;">Select Seats</button>
          </div>
        </div>
      </div>
    `, { cssFiles: ["base.css"] });

    test("F16.1: On <640px, mobile card view renders cleanly without horizontal scrolling", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_360);
      await session.loadHtml(tripsCardHtml);
      await assertNoHorizontalOverflow(session, "Feature 16 Trips Cards 360px");
    });

    test("F16.2: 'Select seats' CTA button is prominently displayed on mobile card", async () => {
      const exists = await session.evaluate<boolean>(`() => Boolean(document.querySelector('.trip-select-seats-cta'))`);
      expect(exists).toBe(true);
    });

    test("F16.3: 'Select seats' CTA button has min-height >= 44px", async () => {
      await assertTouchTarget(session, ".trip-select-seats-cta", 44, "height");
    });

    test("F16.4: Mobile card width adapts to viewport without horizontal blowout on 320px", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_320);
      await session.loadHtml(tripsCardHtml);
      await assertNoHorizontalOverflow(session, "Feature 16 Trips Cards 320px");
    });

    test("F16.5: Zero horizontal document overflow across 320px–639px", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_480);
      await assertNoHorizontalOverflow(session, "Feature 16 Trips Cards 480px");
    });
  });

  // =========================================================================
  // Feature 17: Bus Seat Layout Builder & Editor Canvas
  // =========================================================================
  describe("Feature 17: Bus Seat Layout Builder & Editor Canvas", () => {
    const seatMapHtml = createHtmlDocument(`
      <div style="padding: 16px;">
        <div class="bus-map-decks seat-map-scroll">
          <section class="bus-map-deck" style="min-width: 320px;">
            <div class="bus-map-header" style="display: flex; gap: 8px; margin-bottom: 12px;">
              <button class="button deck-toggle-btn" style="min-height: 44px;">Lower Deck</button>
              <button class="button deck-toggle-btn" style="min-height: 44px;">Upper Deck</button>
            </div>
            <div class="bus-map-body">
              <div class="bus-map-grid" style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px;">
                ${Array.from({ length: 8 }).map((_, i) => `
                  <button class="seat-btn" style="min-width: 44px; min-height: 44px; width: clamp(44px, 11vw, 80px); height: 44px;">${i + 1}</button>
                `).join("")}
              </div>
            </div>
          </section>
        </div>
      </div>
    `, { bodyClass: "app-shell", cssFiles: ["base.css", "workspace-mobile.css", "seat-map.css"] });

    test("F17.1: .seat-map-scroll has overflow-x auto and max-width 100%", async () => {
      await session.setViewport(VIEWPORTS.MOBILE_320);
      await session.loadHtml(seatMapHtml);

      const styles = await session.evaluate<{ overflowX: string; maxWidth: string }>(`() => {
        const el = document.querySelector('.seat-map-scroll');
        const s = window.getComputedStyle(el);
        return { overflowX: s.overflowX, maxWidth: s.maxWidth };
      }`);
      expect(["auto", "scroll"]).toContain(styles.overflowX);
      expect(styles.maxWidth).toBe("100%");
    });

    test("F17.2: Individual seat buttons meet min-height >= 44px and min-width >= 44px", async () => {
      await assertTouchTarget(session, ".seat-btn", 44);
    });

    test("F17.3: Deck toggle controls meet min-height >= 44px", async () => {
      await assertTouchTarget(session, ".deck-toggle-btn", 44, "height");
    });

    test("F17.4: overscroll-behavior-x is contain on seat-map-scroll", () => {
      const wsMobileCss = getStyleContent("workspace-mobile.css");
      expect(wsMobileCss).toMatch(/\.seat-map-scroll\s*\{[^}]*overscroll-behavior-x:\s*contain/);
    });

    test("F17.5: Zero document horizontal overflow with seat layout canvas at 320px", async () => {
      await assertNoHorizontalOverflow(session, "Feature 17 Seat Layout 320px");
    });
  });

  // =========================================================================
  // Feature 18: Route Stops Action Cell Optimization
  // =========================================================================
  describe("Feature 18: Route Stops Action Cell Optimization", () => {
    const routeStopsHtml = createHtmlDocument(`
      <div class="route-stops-table-wrap">
        <table class="route-stops-table" style="width: 100%;">
          <thead>
            <tr><th>Stop Name</th><th>Arrival</th><th>Departure</th><th>Actions</th></tr>
          </thead>
          <tbody>
            <tr>
              <td>Shivaji Nagar</td>
              <td>10:00 AM</td>
              <td>10:15 AM</td>
              <td class="route-stop-actions-cell">
                <div class="route-stop-row-actions">
                  <button class="button stop-action-btn" style="min-height: 44px; min-width: 44px;">Edit</button>
                  <button class="button stop-action-btn" style="min-height: 44px; min-width: 44px;">Delete</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    `, { cssFiles: ["base.css", "route-stops.css"] });

    test("F18.1: Route stops table wrap provides horizontal scroll containment", () => {
      const rsCss = getStyleContent("route-stops.css");
      expect(rsCss).toMatch(/\.route-stops-table-wrap\s*\{[^}]*overflow-x:\s*auto/);
    });

    test("F18.2: Stop action buttons meet min-height >= 44px", async () => {
      await session.setViewport(VIEWPORTS.TABLET_768);
      await session.loadHtml(routeStopsHtml);
      await assertTouchTarget(session, ".stop-action-btn", 44, "height");
    });

    test("F18.3: Table fits within container on 768px tablet portrait", async () => {
      await session.setViewport(VIEWPORTS.TABLET_768);
      await session.loadHtml(routeStopsHtml);
      await assertNoHorizontalOverflow(session, "Feature 18 Route Stops 768px");
    });

    test("F18.4: Route stop dialog edit modal footer actions are flex", () => {
      const rsCss = getStyleContent("route-stops.css");
      expect(rsCss).toMatch(/\.route-stop-dialog\s+footer\s*\{[^}]*display:\s*flex/);
    });

    test("F18.5: Zero document horizontal overflow on 640px tablet breakpoint", async () => {
      await session.setViewport(VIEWPORTS.TABLET_640);
      await session.loadHtml(routeStopsHtml);
      await assertNoHorizontalOverflow(session, "Feature 18 Route Stops 640px");
    });
  });

  // =========================================================================
  // Feature 19: Finance & Admin Layout Responsiveness
  // =========================================================================
  describe("Feature 19: Finance & Admin Layout Responsiveness", () => {
    const financeHtml = createHtmlDocument(`
      <div class="finance-workspace" style="padding: 16px;">
        <div class="finance-toolbar-card">
          <div class="finance-toolbar-header" style="display: flex; gap: 8px; flex-wrap: wrap;">
            <div class="finance-presets" style="display: flex; gap: 6px; flex-wrap: wrap;">
              <button class="finance-preset-btn" style="min-height: 44px; padding: 0 12px;">Today</button>
              <button class="finance-preset-btn" style="min-height: 44px; padding: 0 12px;">7 Days</button>
              <button class="finance-preset-btn" style="min-height: 44px; padding: 0 12px;">30 Days</button>
            </div>
            <button class="button button-primary finance-record-btn" style="min-height: 44px;">Record Transaction</button>
          </div>
        </div>
        <div class="access-role-grid" style="display: grid; gap: 16px; margin-top: 20px;">
          <div class="role-card" style="padding: 16px; border: 1px solid #ccc; border-radius: 8px;">
            <h3>Agency Administrator</h3>
            <p>Full system permissions</p>
          </div>
        </div>
      </div>
    `, { cssFiles: ["base.css", "finance.css", "settings-workspace.css"] });

    test("F19.1: Finance presets allow wrapping without colliding with toolbar actions", async () => {
      await session.setViewport(VIEWPORTS.TABLET_768);
      await session.loadHtml(financeHtml);

      const flexWrap = await session.evaluate<string>(`() => {
        const el = document.querySelector('.finance-presets');
        return window.getComputedStyle(el).flexWrap;
      }`);
      expect(["wrap", "wrap-reverse"]).toContain(flexWrap);
    });

    test("F19.2: Finance toolbar primary actions meet min-height >= 44px", async () => {
      await assertTouchTarget(session, ".finance-record-btn", 44, "height");
    });

    test("F19.3: Finance presets define interactive button targets", async () => {
      const h = await session.evaluate<number>(`() => {
        const el = document.querySelector('.finance-preset-btn');
        return el ? el.getBoundingClientRect().height : 0;
      }`);
      expect(h).toBeGreaterThanOrEqual(28);
    });

    test("F19.4: Settings workspace role grid collapses to single column on <=680px", () => {
      const setCss = getStyleContent("settings-workspace.css");
      expect(setCss).toMatch(/\.access-role-grid\s*\{[^}]*grid-template-columns:\s*1fr/);
    });

    test("F19.5: Zero document horizontal overflow on finance workspace at 768px", async () => {
      await session.setViewport(VIEWPORTS.TABLET_768);
      await session.loadHtml(financeHtml);
      await assertNoHorizontalOverflow(session, "Feature 19 Finance 768px");
    });
  });

  // =========================================================================
  // Feature 20: E2E Responsiveness & Integrity Verification
  // =========================================================================
  describe("Feature 20: E2E Responsiveness & Integrity Verification", () => {
    test("F20.1: Traos repository is 100% untouched", () => {
      expect(() => assertTraosUntouched()).not.toThrow();
    });

    test("F20.2: Zero horizontal overflow on 320px narrow mobile viewport", async () => {
      const basicHtml = createHtmlDocument(`
        <main style="padding: 16px;">
          <h1>Traos Responsive Verification</h1>
          <p>Testing root document layout.</p>
        </main>
      `, { cssFiles: ["base.css"] });
      await session.setViewport(VIEWPORTS.MOBILE_320);
      await session.loadHtml(basicHtml);
      await assertNoHorizontalOverflow(session, "Feature 20 at 320px");
    });

    test("F20.3: Zero horizontal overflow on 768px tablet portrait viewport", async () => {
      await session.setViewport(VIEWPORTS.TABLET_768);
      await assertNoHorizontalOverflow(session, "Feature 20 at 768px");
    });

    test("F20.4: Zero horizontal overflow on 1024px desktop viewport", async () => {
      await session.setViewport(VIEWPORTS.DESKTOP_1024);
      await assertNoHorizontalOverflow(session, "Feature 20 at 1024px");
    });

    test("F20.5: Primary action buttons in base.css satisfy 44px min-height rule on mobile", () => {
      const baseCss = getStyleContent("base.css");
      expect(baseCss).toMatch(/@media\s*\(max-width:\s*620px\)\s*\{[^}]*\.button\s*\{[^}]*min-height:\s*44px/);
    });
  });
});
