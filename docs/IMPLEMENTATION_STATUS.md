# Implementation status

Last updated: 2026-12-26 (Milestones 13-20 locally implemented and verified: 110 unit, 45 Worker, 24 E2E; Terraform 3/3; audit 0 vulnerabilities)
Repository: `netfix-my-starter` - local Git repository active; baseline commit `178cb12` is retained. Milestone 7 changes are currently uncommitted; nothing is deployed or pushed.
Master source of truth: [`docs/MASTER_SPEC.md`](MASTER_SPEC.md).

## 1. Plain-language status

**Phase 0 is implemented and verified locally. Phase 1 is a working local slice, not a complete or production service.**

What a user can do right now on their own computer:

1. Open the local site at `http://127.0.0.1:5173`.
2. Read the bilingual (English / Bahasa Melayu) homepage with exact prices, free-first promise, privacy summary and honest "not on sale" status.
3. Complete a free diagnostic wizard: choose connection type and symptom, confirm or correct provider and optionally plan speed, optionally type a device model and firmware/OS, read the data notice and give explicit versioned consent.
4. Get a free deterministic guidance report with **no test at all**, or optionally run a small **local loopback** probe. The probe is clearly labelled as local-only and never presented as internet performance.
5. Refresh results from the stored anonymous session; the browser keeps the bearer token in tab-scoped `sessionStorage`. Changing context invalidates the old report and requires re-analysis.
6. See that payment is closed and no charge applies.

What is deliberately absent: real internet measurement, payments/checkout, accounts/verified identity, licences/renewals, verified fixes, automatic router detection, photo OCR, AI, SMS/email, PWA/offline, deployment. Details in section 6.

## 2. Phase tracker

| Phase | Status | Evidence and limits |
|---|---|---|
| **Phase 0 — Foundation and decisions** | **Implemented and locally verified.** Gate met locally. Staging deploy was not requested or authorized and was not performed. | ADRs 0001–0004; npm workspaces monorepo; shared constants/prices/dates/schemas; Hono API health + network-context; bilingual mobile-first UI shell/home; Terraform pinned skeleton with three environments; CI workflow; README, docs, `.env.example`, `.gitignore`; local app/API run and tests pass; no secrets found by pattern scan; no paid resource. |
| **Phase 1 - Real free diagnostics vertical slice** | **Partial - local vertical slice complete; real internet measurement blocked.** | Done: wizard/context/consent, manual model input, D1 migrations, anonymous hashed-token sessions, deterministic rules, free guidance, legacy loopback probe, ticket-governed `http-meter-v2` profiles, atomic D1 byte/request accounting, replay protection, cancellation/error/confidence labels, report persistence and fail-closed checkout. Not done: real authorized internet measurement (no endpoint/provider approved), real-device/real-connection validation, lab-verified fixes and a real staging site. The Phase 1 gate's "real test on an authorized connection" is **not met**. |
| Phase 2 — Device intelligence and safe fix library | **Not started beyond seed catalogs.** | 8 unverified provider listings, 8 unverified device listings, empty fix catalog. No automatic identification, photo OCR, AI adapter or verified guides. |
| Phase 3 — Accounts, licensing and sandbox commerce | **Not started.** | No auth/OTP, licensing, entitlements, offers, Billplz sandbox, webhooks, receipts or renewals. Price/date/tax pure functions exist and are tested. |
| Phase 4 — Guided optimization, verification and guarantee | **Not started.** | No walkthroughs, before/after trials, evidence export, refund queue or retention tooling. |
| Phase 5 — Administration, budget, finance and operations | **Not started.** | No admin console, scheduled jobs, finance model, backups or monitoring. |
| Phase 6 — Pilot, production readiness and launch | **Not started.** | No staging/production environment, pilot, legal approval or live checkout. |
| Phase 7 — Optional expansion | **Not started.** | No Go component, companion app, coverage or gaming features. |

## 3. Milestone record (commands actually run and observed results)

Environment: Windows, PowerShell, Node **v24.13.1**, npm **11.15.0**, working directory the repository root. Network access was available for npm, Terraform registry/releases and GitHub API. Dates: 2026-12-26.

### Milestone 0 — Baseline inspection

- Read `AGENTS.md`, `docs/MASTER_SPEC.md` (all 21 sections) and starter files.
- Starter was a dependency-free JavaScript scaffold with `public/` files, `worker/index.mjs`, `wrangler.jsonc` and 10 baseline tests. Recorded baseline before replacement: starter tests passed 10/10 under its old script.
- Ran starter `npm run build` and `npm run dev` as instructed; then replaced the scaffold. Old starter artifacts (`public/app.mjs`, `diagnostics.mjs`, `index.html`, `rules.mjs`, `style.css`, `worker/`, `scripts/dev.mjs`, `tests/core.test.mjs`, `wrangler.jsonc`) were removed. `public/_headers` and `public/favicon.svg` were kept/updated.

### Milestone 1 — Monorepo and shared domain

- Created npm workspaces: `apps/web`, `apps/edge-api`, `packages/shared`, `packages/diagnostic-rules`, `packages/measurement`. Installed pinned exact versions; `package-lock.json` present.
- Key pins: React 19.3.1, Vite 8.4.6, `@vitejs/plugin-react` 6.4.0, `@cloudflare/vite-plugin` 2.2.3, `@cloudflare/vitest-plugin` 1.13.2, Vitest 5.1.2, TypeScript 5.9.3, Tailwind CSS 4.3.5 + `@tailwindcss/vite` 4.3.5, Hono 4.13.28, Zod 4.6.7, tsx 4.23.16, `@playwright/test` 1.66.1, `cf` 1.4.0, `@cloudflare/workers-types` 5.20261223.1. `wrangler` was removed as a direct dependency (10 packages removed, 0 vulnerabilities at that time).
- Implemented and unit-tested:
  - Product prices in integer sen: mobile **990**, `home_wifi` **1990**, `mobile_broadband` **1990**; final prices tax-inclusive; six calendar months per licensed device; manual renewal only.
  - Calendar-month arithmetic in Asia/Kuching (UTC+8) with month-end clamp and leap-year handling; no day-count assumptions; no drift on renewal chains.
  - Tax placeholder: unregistered, zero-rate active configuration; illustrative inclusive 8% split tested in integer sen (not a legal conclusion).
  - Zod schemas for session creation, context update, identity, measurement results.
  - Knowledge schemas requiring verified/reviewed/current/evidence-backed fixes for paid eligibility; seeds all `unverified`.
  - Deterministic rule engine (`rules-1.0.0`) and fail-closed `evaluatePaymentEligibility`.
  - Measurement budgets, probe math, HTTP probe with cancellation/timeout/failure honesty, dormant authorized adapter descriptor validation, synthetic fixture adapter.
  - Security helpers: 256-bit prefixed tokens, SHA-256 hashing, strict bearer parsing, network-context heuristics.
- Fixed a rule title-key bug: default finding title keys strip separators so `GEN-DROP-001` maps to `finding.gendrop001.title`.

### Milestone 2 — Cloudflare tooling migration

- `@cloudflare/vite-plugin` 2.2.3 refused `wrangler.jsonc` and requires `cloudflare.config.ts`. Migrated to `cloudflare.config.ts` using `defineConfig`/`bindings` from `cf/config`; deleted `wrangler.jsonc`; updated `vitest.workers.config.ts` to `config: './cloudflare.config.ts'`. See [ADR 0002](adr/0002-cloudflare-config-and-cf-cli.md).
- Committed bindings in config: `CHECKOUT_ENABLED="false"`, `MEASUREMENT_MODE="disabled"`, `LOCAL_MEASUREMENTS` as a secret binding, `DB` D1 binding with **synthetic local-only UUID** `00000000-0000-4000-8000-000000000000` (all-zero UUID rejected by cf validator). `assets.notFoundHandling = "single-page-application"`, `runWorkerFirst: ["/api/*"]`.
- Added `.dev.vars.example` (`LOCAL_MEASUREMENTS=true`, `CHECKOUT_ENABLED=false`, `MEASUREMENT_MODE=disabled`), `scripts/ensure-dev-vars.mjs` (copies if missing), `scripts/reset-local-db.mjs` (requires `--yes`; removes `.cloudflare/state` and legacy `.wrangler/state`).
- Root scripts: `dev` (ensure vars → local migrate → Vite on `127.0.0.1`), `build` (typecheck → knowledge validation → secret scan → tests → Vite build), `build:app`, `typecheck`, `validate:knowledge`, `scan:secrets`, `test`, `test:unit`, `test:workers`, `test:e2e`, `db:migrate:local`, `db:reset:local`, `verify` (`build` then E2E). A `deploy:dry` idea was dropped because no safe cf dry-run was verified; there is no deploy script.
- `cf` quirks observed: local migration command needs the database UUID, not the binding name; persistence defaults to `.cloudflare/state`; successful commands exit 0 even though the Windows binary sometimes prints a libuv assertion after output.

### Milestone 3 — Phase 0 app/API foundation

- Implemented Hono API (`apps/edge-api/src/app.ts`) with:
  - `/api/v1/health` (alias `/api/health`): version, rules/consent/notice versions, measurement flags, checkout closed, catalog counts.
  - `/api/v1/network-context`: conservative edge-metadata hint; only ASN 4788 → Unifi and 9534 → Maxis; always low confidence, heuristic, requires user confirmation; unavailable without edge metadata.
  - `/api/v1/catalog/providers` and `/api/v1/catalog/devices` (query validation) serving unverified seeds.
  - Security middleware: request ID, safe headers, `Cache-Control: no-store`, same-origin `Origin` check, checkout/payment path kill switch (403), JSON body caps, uniform error shape, JSON 404 and safe 500.
- Implemented React UI: bilingual EN/BM locale files (405 keys each, parity checked; all finding keys present), router with pushState, in-app 404, homepage, 4-step wizard, test stage, results page; Tailwind v4 `@theme` tokens; mobile-first layout; semantic headings, form labels, focus styling, status messages with non-colour text cues; no external fonts/CDNs; `public/_headers` CSP.
- Added `scripts/check-secrets.mjs` and wired `scan:secrets` into `build`.

### Milestone 4 — Phase 1 local vertical slice

- `migrations/0001_initial.sql`: `diagnostic_sessions`, `measurement_results`, `diagnostic_runs`, `rate_limit_buckets` with CHECK constraints, indexes, foreign keys and cascade rules. No payment/account/identity tables.
- Anonymous sessions: 24 h TTL, 256-bit `nfx_anon_…` token returned once, only SHA-256 hash stored; all reads/writes require matching token hash; failures uniformly `404 session_not_found`; expired rows cleaned opportunistically at session creation.
- Context normalization: provider stored only as `none` or `user_confirmed`; estimated-from-edge rejected; device stored only `unknown` or `self_reported`; `automatic_router` and `browser_agent` methods rejected `422 identity_method_not_supported`; identity requires `confirmedByUser: true`; context changes invalidate prior analysis.
- Rate limits in D1 (fixed 10-minute window): 30 session creations and 90 session writes per coarse client key; 429 with `Retry-After`.
- Local probe: `http-loopback-v1` — 5 ping round trips, 1 MiB random download, 1 MiB random upload, 30 s timeout, cancellation; 2,162,688-byte total budget including 64 KiB overhead. Server requires `LOCAL_MEASUREMENTS=true` **and** loopback host; forces `local-development`, `browser_reported`, flags `local_host_only` and `not_internet_performance`; validates adapter, quality, sample counts, budget and 32 MiB hard cap. Server-enforced flags are placed before client flags so 12 client flags cannot crowd them out (regression test).
- Authorized internet measurement: no accepting path; `scope: "authorized-internet"` → `403 authorized_internet_measurement_unavailable`; health always reports disabled; `MEASUREMENT_MODE` is informational only.
- Analysis: deterministic `diagnose()` persisted as versioned snapshot with `is_current`; report reload; `409 analysis_not_run` when no current report; corrupt snapshot → `500 report_corrupt`.
- Checkout always hard-coded closed; `knowledge/fixes.json` empty; payment eligibility always false with explicit reasons.
- UI: `DiagnosePage`, `TestPage`, `ResultsPage`, `Shell`, `Icons`, `translate.tsx`, `storage.ts`, `api.ts`; all states real: loading, empty, invalid/expired session recovery, local probe incomplete/cancelled/timeout, payment closed, honest "internet measurement not available yet".

### Milestone 5 — Tests, browser verification and infrastructure skeleton

- **Final `npm run build` — PASS, exit 0** (after last code/test edits):
  - `tsc` for web, worker and node configs: pass.
  - Knowledge validation: `8 providers, 8 devices, 0 fixes (all catalog seeds unverified)`.
  - Secret scan: `115 text files scanned, no high-signal secrets found`.
  - Unit tests: **5 files, 73 passed (73)** — `pricing-dates` 14, `rules` 24, `schemas` 11, `measurement` 13, `knowledge-security` 11.
  - Worker tests: **1 file, 24 passed (24)** in workerd with local D1 migrations.
  - Vite build: SSR bundle `.cloudflare/output/v1/workers/default/bundle/index.js` 311.95 kB (gzip 73.34 kB); client `index.html` 1.21 kB, CSS 71.84 kB (gzip 12.15 kB), JS 481.82 kB (gzip 137.77 kB).
- **`npm audit --audit-level=high`** — `found 0 vulnerabilities` at final recorded run.
- **`npm run dev` — running** on `http://127.0.0.1:5173/` (background process from this session; PID 29392 when started). Live smoke observed:
  - `GET /`, `/diagnose`, `/diagnose/test`, `/diagnose/results` → 200 HTML SPA.
  - `GET /api/v1/health` → 200 JSON: `localDevelopmentEnabled: true`, `scope: "local-development"`, `internetMeasurementEnabled: false`, `authorizedEndpointConfigured: false`, `checkoutEnabled: false`, `paymentsKillSwitch: "closed"`, catalog `{providers:8, devices:8, fixes:0, verifiedFixes:0}`.
  - `GET /api/v1/network-context` → 200 with low-confidence Maxis hint, `heuristic: true`, `userConfirmationRequired: true`. This is an edge estimate from the dev runtime, not verified provider truth.
  - `GET /api/v1/catalog/providers?q=maxis` → 200 with unverified seed entry.
- Playwright installed as devDependency; `npx playwright install chromium` downloaded headless Chromium 161. `playwright.config.ts` projects: `desktop-chromium` (1366×900), `mobile-chromium` (Pixel 7 emulation); `reuseExistingServer: !process.env.CI`.
- **Final `npx playwright test --reporter=line` — 10 passed (10) in 35.2 s**: 5 tests on desktop + 5 on mobile project. Individual project runs earlier also passed 5/5 each. Tests: homepage honesty/bilingual/persistence/no overflow; wizard → consent → no-measurement guidance → payment closed; local probe labelled not internet performance; invalid/expired session recoverable.
- Screenshots captured to `C:\Users\User\AppData\Local\Temp\opencode\netfix-shots\` (outside repo) for desktop/mobile home, wizard, provider, consent, test, results. Inspected: no raw i18n keys or console/page errors seen. These are loopback dev visuals, not production evidence.
- Terraform skeleton:
  - Official `cloudflare/cloudflare` provider pinned `5.30.0`; Terraform `>= 1.9.0, < 2.0.0`; verified with downloaded Terraform **1.17.3** binary in temp (SHA256 matched HashiCorp `SHA256SUMS` `21755094fca331f6e29c07f8cb43fbf2827416ed35798eea32fcf6dade10b1b9`). Terraform is not on the machine PATH.
  - Module `infrastructure/modules/cloudflare-foundation`: opt-in `cloudflare_d1_database` (`create_d1`, default false) and `cloudflare_r2_bucket` (`create_r2`, default false, `prevent_destroy = true`), preconditions for valid account ID and bucket name.
  - Roots `infrastructure/environments/{development,staging,production}` each with own state config, variables, outputs, `terraform.tfvars.example`, `backend.tf.example`; identical multi-platform `.terraform.lock.hcl` (h1 + zh hashes for Windows/Linux/macOS).
  - `terraform fmt -check -recursive infrastructure` → exit 0. `init -backend=false` + `validate` → `Success! The configuration is valid.` for all three roots. `plan -input=false -lock=false` in development with defaults → only output `environment = "development"`, **no infrastructure changes**. No `apply`, no credentials used, no state backend.
- CI workflow `.github/workflows/ci.yml`: two jobs (`app`, `infrastructure`), triggers push to main and pull requests, `permissions: contents: read`, `CI: true`, pinned actions by full SHA (checkout v7.0.1, setup-node v7.2.0, setup-terraform v4.0.1), Node 24, Terraform 1.17.3. App job: `npm ci`, `npm audit --audit-level=high`, `npm run build`, `npm run db:migrate:local`, Playwright install + `npm run test:e2e`. Infrastructure job: `terraform fmt -check -recursive`, then per-env `init -backend=false -lockfile=readonly` and `validate`. No secrets, no deploy, no apply. YAML parsed successfully with Python PyYAML; **not executed on GitHub** yet.

### Milestones 13-20 — account, licensing, refund, admin and launch readiness

- **Milestone 13 — locally prepared:** forward migration `0005` defines private physical validation cases and immutable status history. Real physical evidence is still unavailable.
- **Milestone 14 — locally implemented:** development-only registration/login/logout, customer sessions, device CRUD, ownership checks and anonymous-session claim schema/routes. Real email/phone providers remain disabled.
- **Milestone 15 — locally prepared:** migration `0006`, calendar-month licensing helpers, RM tax snapshots and disabled/sandbox Billplz fixtures. Checkout remains fail-closed.
- **Milestone 16 — locally prepared:** optimization session migration `0007`, guided step foundation and before/after outcome classification. No automatic router write or physical fix claim exists.
- **Milestone 17 — locally prepared:** seven-day refund helper, entitlement recalculation, refund evidence migration and sandbox payout refusal. Real refunds remain disabled.
- **Milestone 18 — locally prepared:** least-privilege admin RBAC and integer-sen financial projection foundation. No production data or real finance operations exist.
- **Milestone 19 — locally prepared:** security/incident/backup/recovery/physical guides and four-browser E2E matrix. Penetration, real legal, real screen-reader and real beta evidence remain pending.
- **Milestone 20 — locally launch-prepared:** production and owner launch runbooks plus post-launch roadmap. No deployment, merchant activation or physical measurement is enabled.

### Milestones 9-12 — measurement, device, intelligence and staging readiness

- **Milestone 9 — locally completed:** retained the ticket-governed adaptive meter and added migration `0004_measurement_usage_control.sql` plus a global/session/client usage ledger helper for future transfer-cost limits. Real authorized internet validation remains externally blocked.
- **Milestone 10 — locally completed:** added browser-local photo preprocessing, privacy guidance and a manual-fallback E2E flow. Expanded the Playwright matrix to Chromium, Pixel emulation, Firefox and WebKit. Real OCR/Tesseract and physical iPhone/router detection remain unperformed.
- **Milestone 11 — locally completed:** added a reusable safe guided-workflow foundation, a MCMC/JENDELA catalog seed and existing deterministic rules/disabled AI fallback. No fix is physically verified or payment-eligible.
- **Milestone 12 — locally staging-ready:** declared AI, measurement, Turnstile and staging safety bindings; added staging runbook, physical testing guide, four-browser CI matrix and emergency-disable placeholders. No cloud deployment or infrastructure apply was performed.

### Milestone 8 - Measurement hardening, device identification and AI guardrails

- Added a D1-backed session reservation table and atomic conditional session ticket reservation; concurrent issuance is capped across count and 500 MB cumulative budget.
- Added local photo preprocessing for JPEG/PNG/WebP, real signature checks, 10 MB input limit, 1 MB compressed target, 40 MP decoded limit and EXIF stripping through canvas redraw.
- Added conservative local OCR candidate interpretation with `low`/`medium` uncertainty and `local_ocr_unverified` source. No OCR library or AI vision call is enabled yet.
- Expanded device catalog with Apple iPhone, Samsung Galaxy, Xiaomi/Redmi, OPPO and vivo families. Entries remain unverified; no physical capability claim is made.
- Added a physical-device testing checklist and an immutable fix-authoring structure. No fix is lab-verified or pilot-verified.
- Added a disabled Cloudflare Workers AI adapter, sanitized structured input, deterministic fallback, token estimates and global/per-device planning budgets. No external paid AI API or Cloudflare AI binding is used.
- Added Billplz official sandbox/callback research and a staged measurement cost model. No sandbox credentials or external payment resources are configured.

### Milestone 7 - Ticket-governed adaptive meter and provider research

- Added eight versioned `http-meter-v2` profiles and the adaptive meter engine. Quick, free, advanced, full 5G, home Wi-Fi, 4G/5G, gaming latency and stability budgets are frozen and server-validated.
- Added migration `0002_measurement_tickets.sql`; tickets store only token hashes and maintain server-observed download, upload, ping and request counters.
- Added ticket issuance, ticket-authenticated ping/download/upload routes, atomic per-ticket reservations, session and client rate budgets, replay protection and server-observed result snapshots.
- Updated the local UI to issue a server ticket and run the quick profile through `http-meter-v2` loopback. The UI still labels every result as local-only and never unlocks payment.
- Added 12 unit tests for profiles and the synthetic meter plus 11 Worker meter integration tests. In-process authorized-origin tests do not contact a real endpoint.
- Added `docs/MEASUREMENT_INFRASTRUCTURE.md` and ADR 0005. Research compared own Cloudflare endpoints, LibreSpeed, the Cloudflare speedtest SDK/hosted service, M-Lab and Ookla. Own Cloudflare endpoints are the current engineering recommendation, but no provider, account, deployment or paid resource is enabled.
- Real internet measurement is still blocked by owner approval, endpoint validation and privacy/cost review.

### Milestone 6 - Documentation and final hardening

- Rewrote `README.md`, `infrastructure/README.md`.
- Added `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/MEASUREMENT_PROTOCOL.md`, `docs/SECURITY.md`, `docs/TEST_MATRIX.md`, `docs/LEGAL_DRAFTS.md` and ADRs 0001–0004.
- Updated this tracker.
- Small hardening found during doc review: server-forced local measurement flags are now ordered before client flags; added Worker regression test (suite 23 → 24). Docs corrected to say client-supplied `provenance` is stripped by Zod, not rejected.
- Final reruns after these edits: `npm run build` pass (73 unit + 24 Worker), `npx playwright test` 10/10 pass, `npm audit --audit-level=high` 0 vulnerabilities, secret scan 115 files pass.

## 4. Requirements trace (business invariants)

| Invariant | Implementation | Test evidence |
|---|---|---|
| Mobile RM9.90; both router products RM19.90; final prices tax-inclusive | `packages/shared/src/products.ts`, `tax.ts` | `pricing-dates.test.ts`; homepage E2E |
| Six calendar months per licensed device, manual renewal only | `dates.ts` (Asia/Kuching, clamp), `PRODUCTS.validityMonths = 6`, renewal `'manual'` | `pricing-dates.test.ts`; homepage copy |
| Free diagnosis before payment; no charge if no compatible verified evidence-supported fix | Wizard and analysis need no payment; eligibility requires verified matching fix + actionable authorized evidence + checkout enabled | `rules.test.ts`; Worker analysis tests |
| Seven-day fair guarantee | Displayed as *planned* only; no sales exist | Copy review; legal draft only |
| Retain only relevant evidence | D1 stores only context, consent refs, measurement, analysis, coarse rate limit; 24 h session expiry | Migration schema; Worker tests |
| No invented speed results | Probe metrics only from real HTTP transactions; incomplete clears bogus values; rules ignore local/fixtures for internet findings | `measurement.test.ts`, `rules.test.ts` |
| No fake router access or password collection | No router integration, no password fields, no credential storage; automatic identity methods rejected | Worker identify tests; UI copy |
| Browser-only identity is not physical-device proof | Device source only `unknown`/`self_reported`; copy says manual/self-reported | Schema tests; Worker tests |
| Local loopback never presented as internet performance | Dual gate, forced labels, rules ignore for internet findings, UI explicit warning | Worker tests; E2E local probe test |
| No live payments, SMS, paid resources or production deploy | Checkout hard-coded false + path kill switch; no SMS provider; Terraform defaults create nothing; no deploy script | Worker checkout tests; Terraform default plan |
| Secrets not in repo; pins and lockfile | `.gitignore`, example files with placeholders, `npm run scan:secrets`, `package-lock.json`, Terraform lock files | Secret scan pass; manual review of tracked files |
| Versioned bilingual copy | `apps/web/src/i18n/{en,ms}.ts` with versioned notice/consent constants | E2E language switch; key parity check recorded earlier |
| Honest limitations visible | Homepage, wizard, test stage, results and report footers say measurement unavailable/local only/not a guarantee/payment closed | E2E assertions; screenshot inspection |

## 5. Decisions made

- [ADR 0001](adr/0001-typescript-monorepo-and-go-deferral.md): TypeScript-first npm-workspaces monorepo; Go deferred until measurable need.
- [ADR 0002](adr/0002-cloudflare-config-and-cf-cli.md): `cloudflare.config.ts` + `cf@1.4.0` replace Wrangler config; local D1 via `cf d1 migrations apply <uuid> --local`.
- [ADR 0003](adr/0003-measurement-gating-and-loopback-probes.md): loopback probe only when explicitly enabled; authorized adapter dormant; provenance server-assigned; local evidence excluded from internet rules.
- [ADR 0004](adr/0004-terraform-ownership.md): Terraform owns optional D1/R2 only; app tooling owns Worker code/bindings; migrations own schema; no resource enabled by default.
- No Go container added in Phase 1.
- No third-party measurement SDK, AI, analytics or payment library installed.
- No commit history exists because the workspace is not a Git repository; initialization/commit was not requested.

## 6. What is not built or not verified (honest gaps)

### Product capabilities absent in this release

- **Real internet measurement** of any kind. Health says disabled; API refuses it. No speed, latency, jitter, packet-loss or loaded-latency figures about the internet exist.
- **Payments/checkout**: no orders, Billplz integration, webhooks, receipts, tax invoices, refunds or reconciliation. All payment-like API paths return 403.
- **Accounts/identity**: no sign-up, verified email/phone, OTP/SMS, login, sessions across devices, account recovery.
- **Licensing**: no licensed-device records, entitlement periods, activation, manual renewal workflow, expiry/grace handling or multi-device dashboard.
- **Verified fixes/guides**: `knowledge/fixes.json` empty; catalog seeds are unverified listing names only; no lab or pilot verification; no before/after verification; no seven-day guarantee workflow.
- **Device intelligence**: no catalog UI picker beyond typed input (API exists), no photo upload/OCR, no automatic router/phone detection, no OS/telco context.
- **AI**: no Workers AI or other model adapter, no prompt/input controls, no AI budget enforcement.
- **Operations**: no admin console, no knowledge publishing workflow, no scheduled retention/cleanup job, no backups/restore drill, no monitoring/alerts, no feature-flag service.
- **PWA/offline**, report sharing/PDF export beyond the browser print dialog, Turnstile, email/push notifications.
- **Deployment**: no staging or production host. The site cannot be tested from a phone on the LAN because the dev server binds to `127.0.0.1` and local probes require a loopback hostname.

### Verification gaps

- Browsers: only Playwright Chromium (desktop + Pixel 7 emulation). No Firefox, WebKit/Safari, real iPhone/Android, tablets, screen readers or formal WCAG 2.2 AA audit.
- CI workflow has not run on GitHub; Linux behavior of `cf` local migrations and Playwright `--with-deps` is unverified.
- Real Cloudflare static asset header delivery (`public/_headers`), edge metadata quality, D1 behavior on a remote account and `cf` deploy path are unverified.
- Terraform apply, remote encrypted state backend, resource replacement/destruction, drift, policy scans and cost estimates are unverified. Only format, init without backend, validate and a default no-resource plan were run.
- No load/performance testing, penetration test, dependency licence audit or SBOM.
- No legal/tax review; `docs/LEGAL_DRAFTS.md` is a draft only.
- Secret scan is pattern-based and limited to text files; it is not a full history or binary scan.

## 7. Blockers and owner decisions required

| Blocker | Why it blocks | What the owner must decide or provide |
|---|---|---|
| No authorized internet measurement endpoint | Phase 1 gate asks for a real test on an authorized connection; no endpoint, commercial terms, budget approval or privacy review exists. | Approve a provider/dedicated endpoint or defer; provide commercial terms/cost ceiling; approve privacy/consent text; then engineering implements adapter per `MEASUREMENT_PROTOCOL.md` section 7. |
| No verified fixes | Paid eligibility requires a current approved compatible fix; catalog empty; no lab evidence. | Decide scope for Phase 2 lab validation with owned devices; approve review process; never approve invented results. |
| No Cloudflare account/resources/credentials/domain | Needed for staging, remote D1, real headers, phone testing. | Approve accounts/environments, domain (if any), cost ceiling, and provide credentials via secure local configuration only. Paid R2 and any billable resources need explicit approval. |
| No legal entity/contact/tax decisions | Privacy notice, terms, guarantee, receipts and tax cannot be finalized without qualified review. | Engage Malaysian legal/privacy/tax adviser; provide business details and approved contacts. |
| No Git repository/remote CI run | History, review and hosted CI not active. | Decide whether to initialize git and create a private remote; then push and observe CI results. |
| Phase 1 gate not fully met | Honest gap: local verification only. | Accept local milestone or authorize staging to continue gate testing. |

## 8. Exact next steps (in order)

1. **Owner review of this milestone.** Open the local site at `http://127.0.0.1:5173` (or run `npm run dev`) and read `README.md`, `docs/MEASUREMENT_PROTOCOL.md`, `docs/SECURITY.md`, `docs/LEGAL_DRAFTS.md`. Report any UI/copy or behaviour gaps.
2. **Decide the measurement path.** Review `docs/MEASUREMENT_INFRASTRUCTURE.md` and ADR 0005. To enable real measurement, approve an authorized own-Worker staging endpoint and cost/privacy terms; configure the three runtime variables only in that reviewed environment; then perform real-device and controlled-network validation. Do not fake results or use loopback data as internet evidence.
3. **Optional: initialize Git and run CI.** Create a private repository, commit, push, confirm both CI jobs pass on Linux. Fix any Linux-only `cf`/Playwright issues revealed.
4. **Phase 2 preparation (no payment):**
   - Expand provider/device catalog with sourced, reviewed entries where feasible; keep unverified seeds labelled.
   - Draft bilingual, source-backed guides for safe universal steps already reflected in rules; mark them as documented advice, not lab-verified fixes.
   - Design a lab validation protocol for the owner's authorized routers/phones, including recovery and outcome criteria. Only after evidence, add fixes to `knowledge/fixes.json` with review dates and required fields.
   - Consider safe manual catalog picker and device identity confirmation UX; still no automatic router access or raw credential collection.
5. **Before any staging deploy:** owner approval; remote Terraform state bootstrap; reviewed plan with `create_d1 = true` only if approved; real D1 UUID into deployment config; confirm health flags and headers; run smoke + E2E against staging. Keep checkout closed.
6. **Later phases only after gates:** Phase 3 accounts/licensing/Billplz sandbox; Phase 4 fix walkthroughs and guarantee; Phase 5 admin/retention/backups; Phase 6 pilot and owner-approved launch.

## 9. Runbook (local only)

```sh
npm ci                         # install locked dependencies
npm run dev                    # http://127.0.0.1:5173 (creates .dev.vars if missing, migrates local D1)
npm run build                  # typecheck + knowledge + secrets + unit + Worker + production build
npx playwright install chromium   # once, for E2E
npm run verify                 # build + E2E
npm run db:reset:local -- --yes   # wipe local-only state if needed
```

Stop the dev server with `Ctrl+C`. If a background server is left running, stop the process listening on port 5173. `.dev.vars`, `.cloudflare/state`, `test-results/` and `playwright-report/` are local/gitignored and safe to delete.

No secrets are required for local work. No deployment, payment or paid resource is enabled.
