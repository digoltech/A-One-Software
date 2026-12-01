# A-One Standalone E2E Test Suite

Comprehensive End-to-End (E2E) automated test harness and multi-tier verification suite for the **A-One Standalone Transport Operating System**.

---

## 1. Test Architecture

The test harness provides **zero-external-dependency**, high-speed, opaque-box integration and E2E verification:

- **Runner**: Bun native test runner (`bun test`).
- **Network Isolation**: Ephemeral OS port binding (`app.listen(0, '127.0.0.1')`) allocating unused random ports for each test run to eliminate port conflicts and firewall restrictions.
- **Opaque-Box HTTP Client (`TestClient`)**: Wraps native `fetch()`, preserving session cookies across requests (`aone_session` and legacy `traos_session`).
- **Dual-Mode Persistence (`MockDatabase`)**: High-fidelity in-memory Prisma store implementing query methods (`findUnique`, `findFirst`, `findMany`, `create`, `update`, `delete`, `upsert`, `count`, `$transaction`) for isolated, deterministic offline test runs, while supporting live PostgreSQL when `DATABASE_URL` is configured.

---

## 2. Directory Layout

```
tests/e2e/
├── harness/
│   ├── test-server.ts             # Ephemeral Express server runner (port 0) & standalone route mounting
│   ├── test-client.ts             # Cookie-preserving HTTP client (wraps native fetch)
│   ├── mock-db.ts                 # High-fidelity in-memory Prisma query store
│   ├── test-fixtures.ts           # Standard test fixtures (company, branch, staff, fleet, route, trip)
│   └── test-env.ts                # Environment hooks & JWT auth token generator
├── tier1-features/                # Core Feature Coverage (37 Tests across 7 features)
│   ├── setup-wizard.test.ts       # 6 tests: /api/setup status, init, locking, proxy gate
│   ├── company-profile.test.ts    # 5 tests: singleton CompanyProfile, de-tenancy
│   ├── branch-scoping.test.ts     # 5 tests: ADMIN vs BRANCH_ADMIN vs AGENT visibility
│   ├── cash-ticketing.test.ts     # 6 tests: counter cash, drawer receipts, ledger entries
│   ├── saas-removal.test.ts       # 5 tests: 404 on billing routes, no Razorpay, no gate
│   ├── rebranding.test.ts         # 5 tests: A-One branding across UI, cookies, 0 Traos
│   └── legal-policies.test.ts     # 5 tests: privacy policy, terms, .env.example
├── tier2-boundary/                # Boundary & Corner Cases (25 Tests)
├── tier3-cross-feature/           # Integrated Lifecycle Combinations (12 Tests)
├── tier4-scenarios/               # Operational Workflows & Scenarios (8 Tests)
└── README.md                      # Architecture and execution guide
```

---

## 3. Test Tier Inventory

### Tier 1: Feature Coverage (37 Tests)
1. **Setup Wizard (`setup-wizard.test.ts`)** [6 tests]: Validates `/api/setup/status` on clean DB, atomic first-run initialization via `POST /api/setup/initialize`, session cookie issuance, initialized status reflection, subsequent setup lockout (HTTP 403 `ALREADY_INITIALIZED`), and edge proxy redirection.
2. **Singleton CompanyProfile (`company-profile.test.ts`)** [5 tests]: Validates singleton company settings retrieval (`GET /api/management/company`), global profile updates, absence of multi-tenant `agencyId` scoping, absence of tenant switcher UI, and natural unique constraint enforcement.
3. **Internal Branch Scoping (`branch-scoping.test.ts`)** [5 tests]: Validates multi-branch provisioning, Master `ADMIN` global company visibility, `BRANCH_ADMIN` terminal scoping, `AGENT` counter attribution, and cross-branch mutation denial (HTTP 403).
4. **Cash Ticketing Desk (`cash-ticketing.test.ts`)** [6 tests]: Validates counter cash booking commit and unique PNR generation (`A1-YYYY-XXXX`), `PaymentRecord` creation with method `CASH`, `FinanceLedger` double-entry balancing, counter drawer voucher reference persistence, zero external gateway dependencies, and 10-minute temporary seat hold locking.
5. **Removal of SaaS Billing & Razorpay (`saas-removal.test.ts`)** [5 tests]: Validates HTTP 404 on all `/billing/*` and `/api/billing/*` routes, HTTP 404 on Razorpay webhook (`/api/webhooks/razorpay`), zero HTTP 402 billing gates on operational endpoints, absence of billing secrets in `.env.example`, and removal of SaaS subscription models from schema.
6. **Comprehensive Rebranding to A-One (`rebranding.test.ts`)** [5 tests]: Validates A-One page titles and HTML metadata, `Brand` UI component, `aone_session` cookie name, thermal ticket receipts header, and 0 customer-facing "Traos" occurrences.
7. **Legal Policies & Environment (`legal-policies.test.ts`)** [5 tests]: Validates tailored data controller Privacy Policy without SaaS telemetry, transport carriage Terms & Conditions without subscription clauses, complete standalone `.env.example` template, absence of SaaS keys, and presence of functional navigation links.

---

## 4. Execution Commands

```bash
# Run the complete Tier 1 feature suite
bun test tests/e2e/tier1-features

# Run a specific Tier 1 test file
bun test tests/e2e/tier1-features/setup-wizard.test.ts
bun test tests/e2e/tier1-features/company-profile.test.ts
bun test tests/e2e/tier1-features/branch-scoping.test.ts
bun test tests/e2e/tier1-features/cash-ticketing.test.ts
bun test tests/e2e/tier1-features/saas-removal.test.ts
bun test tests/e2e/tier1-features/rebranding.test.ts
bun test tests/e2e/tier1-features/legal-policies.test.ts

# Run the complete E2E test suite across all tiers
bun test tests/e2e
```
