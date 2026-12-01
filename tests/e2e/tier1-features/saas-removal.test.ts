/**
 * Tier 1 Feature Coverage: Removal of SaaS Billing & Online Payment Gateways
 *
 * Requirements: ORIGINAL_REQUEST § R4, PROJECT.md § Feature 6, 13, 24
 *
 * Test cases:
 * - T1.5.1: Deprecated billing routes (/billing/*, /api/billing/*) return HTTP 404.
 * - T1.5.2: Razorpay webhook route (/api/webhooks/razorpay) returns HTTP 404.
 * - T1.5.3: Operational endpoints never return HTTP 402 or billing gates.
 * - T1.5.4: Configuration template contains zero Razorpay/SaaS secrets.
 * - T1.5.5: Standalone database store contains zero subscription or billing models.
 */

import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { startTestServer, type EphemeralServer, createStandaloneApp } from "../harness/test-server.js";
import { TestClient } from "../harness/test-client.js";
import { MockDatabase } from "../harness/mock-db.js";
import {
  companyProfileFixture,
  adminUserFixture,
  hqBranchFixture,
} from "../harness/test-fixtures.js";
import { createTestSessionToken } from "../harness/test-env.js";

describe("Tier 1 Feature: Removal of SaaS Billing & Online Gateways", () => {
  let server: EphemeralServer;
  let client: TestClient;
  let db: MockDatabase;
  let adminToken: string;

  beforeAll(async () => {
    db = new MockDatabase();
    const app = createStandaloneApp(db);
    server = await startTestServer(app);
    client = new TestClient(server.baseUrl);

    // Seed baseline
    db.tables.companyProfile.push({ ...companyProfileFixture });
    db.tables.branch.push({ ...hqBranchFixture });
    db.tables.user.push({ ...adminUserFixture });

    adminToken = await createTestSessionToken({
      userId: adminUserFixture.id,
      email: adminUserFixture.email,
      role: "ADMIN",
      roleScope: "GLOBAL",
    });
    client.setCookie("aone_session", adminToken);
  });

  afterAll(async () => {
    await server.close();
  });

  test("T1.5.1: Deprecated billing routes (/billing/*, /api/billing/*) return HTTP 404", async () => {
    // Attempt accessing plans
    const plansRes = await client.get("/api/billing/plans");
    expect(plansRes.status).toBe(404);

    // Attempt accessing checkout
    const checkoutRes = await client.post("/api/billing/checkout", { planId: "pro_monthly" });
    expect(checkoutRes.status).toBe(404);

    // Attempt accessing reconciliation
    const reconcileRes = await client.post("/api/billing/reconcile");
    expect(reconcileRes.status).toBe(404);
  });

  test("T1.5.2: Razorpay webhook route (/api/webhooks/razorpay) returns HTTP 404", async () => {
    const webhookRes = await client.post("/api/webhooks/razorpay", {
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_test123" } } },
    });

    expect(webhookRes.status).toBe(404);
    const body = await webhookRes.json();
    expect(body.error).toBe("NOT_FOUND");
  });

  test("T1.5.3: Operational endpoints never return HTTP 402 or billing gates", async () => {
    // Normal company, branch, and booking requests must proceed without HTTP 402 PAYMENT_REQUIRED
    const companyRes = await client.get("/api/management/company");
    expect(companyRes.status).not.toBe(402);
    expect(companyRes.status).toBe(200);

    const branchesRes = await client.get("/api/branches");
    expect(branchesRes.status).not.toBe(402);
    expect(branchesRes.status).toBe(200);
  });

  test("T1.5.4: Configuration template contains zero Razorpay/SaaS secrets", async () => {
    const envExample = await Bun.file(".env.example").text();

    // Verify active configuration variables do not contain Razorpay keys
    expect(envExample).not.toMatch(/^RAZORPAY_KEY_ID=/m);
    expect(envExample).not.toMatch(/^RAZORPAY_KEY_SECRET=/m);
    expect(envExample).not.toMatch(/^RAZORPAY_WEBHOOK_SECRET=/m);
    expect(envExample).not.toMatch(/^STRIPE_/m);
    expect(envExample).not.toMatch(/^SUPER_ADMIN_/m);

    // Must explicitly document SaaS removal
    expect(envExample).toContain("NOTE ON SAAS BILLING & PAYMENT GATEWAYS");
    expect(envExample).toContain("No RAZORPAY_* variables are required or recognized");
  });

  test("T1.5.5: Database schema contains zero subscription or billing models", async () => {
    // Inspect actual prisma/schema.prisma file
    const schemaContent = await Bun.file("prisma/schema.prisma").text();

    // 1. Strict absence of all 7 SaaS billing and subscription models
    expect(schemaContent).not.toMatch(/model\s+Subscription\b/);
    expect(schemaContent).not.toMatch(/model\s+SubscriptionInvoice\b/);
    expect(schemaContent).not.toMatch(/model\s+BillingPlan\b/);
    expect(schemaContent).not.toMatch(/model\s+BillingPrice\b/);
    expect(schemaContent).not.toMatch(/model\s+BillingAttempt\b/);
    expect(schemaContent).not.toMatch(/model\s+BillingWebhookEvent\b/);
    expect(schemaContent).not.toMatch(/model\s+BillingJob\b/);

    // 2. Absence of SubscriptionStatus enum
    expect(schemaContent).not.toMatch(/enum\s+SubscriptionStatus\b/);

    // 3. Absence of SaaS foreign key relations on company/agency model
    expect(schemaContent).not.toMatch(/subscription\s+Subscription/);
    expect(schemaContent).not.toMatch(/billingAttempts\s+BillingAttempt/);
    expect(schemaContent).not.toMatch(/invoices\s+SubscriptionInvoice/);
  });
});
