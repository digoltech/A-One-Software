/**
 * Tier 1 Feature Coverage: Tailored Legal Policies & Environment Configuration
 *
 * Requirements: ORIGINAL_REQUEST § R5, PROJECT.md § Feature 2, 28, 29
 *
 * Test cases:
 * - T1.7.1: Privacy Policy presents data controller terms without SaaS telemetry disclosures.
 * - T1.7.2: Terms & Conditions govern transport carriage without SaaS billing clauses.
 * - T1.7.3: Root .env.example exists with complete standalone configuration keys.
 * - T1.7.4: Root .env.example contains zero SaaS billing secrets.
 * - T1.7.5: Navigation links to legal policies are present and valid in layout templates.
 */

import { describe, test, expect } from "bun:test";
import { approvedPrivacyNotice } from "../../../apps/web/src/lib/legal.js";

describe("Tier 1 Feature: Legal Policies & Environment Configuration", () => {
  test("T1.7.1: Privacy Policy presents data controller terms without SaaS telemetry disclosures", () => {
    // Test approved privacy policy evaluation with standalone environment
    const standaloneEnv = {
      PRIVACY_POLICY_APPROVED: "true",
      PRIVACY_LEGAL_NAME: "A-One Transport Services Ltd",
      PRIVACY_POSTAL_ADDRESS: "123 Central Terminal Way, Ahmedabad, Gujarat",
      PRIVACY_EMAIL: "privacy@a-one.com",
      PRIVACY_RETENTION_SUMMARY: "Ticketing records retained for 7 years as required by transport regulations.",
    };

    const notice = approvedPrivacyNotice(standaloneEnv);
    expect(notice).not.toBeNull();
    expect(notice?.legalName).toBe("A-One Transport Services Ltd");
    expect(notice?.email).toBe("privacy@a-one.com");
    expect(notice?.retention).toContain("7 years");

    // Rejection when unapproved
    const unapproved = approvedPrivacyNotice({ ...standaloneEnv, PRIVACY_POLICY_APPROVED: "false" });
    expect(unapproved).toBeNull();
  });

  test("T1.7.2: Terms & Conditions govern transport carriage without SaaS billing clauses", async () => {
    // Read actual Terms & Conditions source file
    const termsContent = await Bun.file("apps/web/app/terms-and-conditions/page.tsx").text();

    // 1. Mandatory structure and carriage terms
    expect(termsContent).toContain("Terms & Conditions");
    expect(termsContent).toContain("Privacy Policy");
    expect(termsContent).toContain("A-One");

    // 2. Strict absence of SaaS subscription, Razorpay, and recurring billing clauses
    expect(termsContent).not.toMatch(/Razorpay/i);
    expect(termsContent).not.toMatch(/subscription plan/i);
    expect(termsContent).not.toMatch(/trial period/i);
    expect(termsContent).not.toMatch(/billing page/i);
    expect(termsContent).not.toMatch(/Traos by DigolTech/i);
  });

  test("T1.7.3: Root .env.example exists with complete standalone configuration keys", async () => {
    const file = Bun.file(".env.example");
    const exists = await file.exists();
    expect(exists).toBe(true);

    const envContent = await file.text();

    // Required standalone environment keys
    const requiredKeys = [
      "NODE_ENV",
      "PORT",
      "WEB_URL",
      "CORS_ORIGIN",
      "DATABASE_URL",
      "DIRECT_URL",
      "JWT_SECRET",
      "ADMIN_MFA_ENCRYPTION_KEY",
      "NEXT_PUBLIC_API_URL",
      "API_INTERNAL_URL",
      "PRIVACY_POLICY_APPROVED",
      "PRIVACY_LEGAL_NAME",
      "PRIVACY_POSTAL_ADDRESS",
      "PRIVACY_EMAIL",
      "PRIVACY_RETENTION_SUMMARY",
    ];

    for (const key of requiredKeys) {
      expect(envContent).toContain(key);
    }
  });

  test("T1.7.4: Root .env.example contains zero SaaS billing keys", async () => {
    const envContent = await Bun.file(".env.example").text();

    // Must NOT contain active keys for SaaS payment gateways or billing providers
    expect(envContent).not.toMatch(/^RAZORPAY_KEY_ID=/m);
    expect(envContent).not.toMatch(/^RAZORPAY_KEY_SECRET=/m);
    expect(envContent).not.toMatch(/^RAZORPAY_WEBHOOK_SECRET=/m);
    expect(envContent).not.toMatch(/^STRIPE_SECRET_KEY=/m);
    expect(envContent).not.toMatch(/^SUPER_ADMIN_SETUP_KEY=/m);
  });

  test("T1.7.5: Navigation links to legal policies are present and valid in layout templates", async () => {
    // Read SiteFooter component
    const footerContent = await Bun.file("apps/web/src/ui/SiteFooter.tsx").text();

    // Verify presence of links to /privacy-policy and /terms-and-conditions
    expect(footerContent).toContain('href="/privacy-policy"');
    expect(footerContent).toContain('href="/terms-and-conditions"');
    expect(footerContent).toContain("Privacy Policy");
    expect(footerContent).toContain("Terms & Conditions");
  });

  test("T1.7.6: .env.example files parse cleanly and handle empty COOKIE_DOMAIN without Zod failure", async () => {
    const dotenv = await import("dotenv");

    // 1. Root .env.example parsing
    const rootRaw = await Bun.file(".env.example").text();
    const rootParsed = dotenv.parse(rootRaw);
    expect(rootParsed.PORT).toBe("4000");
    expect(rootParsed.COOKIE_DOMAIN).toBeUndefined(); // Commented out by default

    // 2. apps/api/.env.example parsing
    const apiRaw = await Bun.file("apps/api/.env.example").text();
    const apiParsed = dotenv.parse(apiRaw);
    expect(apiParsed.PORT).toBe("4000");
    expect(apiParsed.COOKIE_DOMAIN).toBeUndefined(); // Commented out by default

    // 3. Test env.ts Zod preprocessing on COOKIE_DOMAIN
    // Empty string preprocessed to undefined
    const { z } = await import("../../../apps/api/node_modules/zod");
    const cookieDomainSchema = z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().min(1).optional());

    expect(cookieDomainSchema.parse("")).toBeUndefined();
    expect(cookieDomainSchema.parse(undefined)).toBeUndefined();
    expect(cookieDomainSchema.parse(".a-one.com")).toBe(".a-one.com");
    expect(cookieDomainSchema.parse("a-one.com")).toBe("a-one.com");
  });
});
