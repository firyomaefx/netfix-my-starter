# Test matrix and evidence (Phase 0/1)

Milestones 13-20 final local verification snapshot: build passed; 110 unit, 45 Worker and 24 E2E passed across Chromium/Pixel/Firefox/WebKit; Terraform 3/3 valid; npm audit 0; real providers/payments/physical validation remain external. 110 unit and 45 Worker tests; 24 four-browser E2E tests. Real authentication providers, payments, refunds, physical devices and production deployment remain external. Milestones 9-12 local verification snapshot: 92 unit, 42 Worker and 24 E2E passed across Chromium/Pixel/Firefox/WebKit; Terraform development/staging/production validation passed; no cloud deploy or real internet endpoint. Milestone 8 local verification snapshot: 88 unit, 40 Worker and 10 E2E tests passed; migration `0003_measurement_hardening.sql` applied to local D1. Milestone 7 local verification snapshot: `npm run build` passed with 85 unit tests and 35 Worker tests; `npm run test:e2e` passed 10/10 across desktop and Pixel 7 emulation; `npm audit --audit-level=high` found 0 vulnerabilities. Local migration `0002_measurement_tickets.sql` was applied with `npm run db:migrate:local` before E2E. Real internet measurement remains disabled and unvalidated.

Last verified locally: 2026-12-26 on Windows (Node 24.13.1, npm 11.15.0). This file records what was actually run, what it proves and what remains unverified. It is not a production release certificate.

## 1. Commands executed and observed results

| Command | Result | Notes |
|---|---|---|
| `npm run build` | **Pass, exit 0** | Typecheck (web, worker, node configs), knowledge validation, secret scan, unit tests, Worker integration tests, production Vite build. Final run after the forced-flag fix. |
| `npm run test:unit` | **73 passed / 73** | 5 Vitest files, pure Node environment, no network. |
| `npm run test:workers` | **24 passed / 24** | Real Hono app in workerd using `@cloudflare/vitest-plugin`, migrations applied to a real local D1 via `applyD1Migrations`. No remote Cloudflare call. |
| `npm run validate:knowledge` | **Pass** | `Knowledge validation passed: 8 providers, 8 devices, 0 fixes (all catalog seeds unverified).` |
| `npm run scan:secrets` | **Pass** | `115 text files scanned, no high-signal secrets found` at the final recorded run (includes the new documentation). |
| `npm audit --audit-level=high` | **Pass** | `found 0 vulnerabilities` at the recorded run. Advisory data changes over time. |
| `npm run dev` | **Ready** | `cf d1 migrations apply … --local`, Vite on `http://127.0.0.1:5173/`, `.dev.vars` created from example. |
| HTTP smoke (live local dev server) | **Pass** | `/`, `/diagnose`, `/diagnose/test`, `/diagnose/results` → 200 HTML. `/api/v1/health` → honest flags. `/api/v1/network-context` → low-confidence Maxis hint from local runtime edge metadata. `/api/v1/catalog/providers?q=maxis` → 200. |
| `npx playwright install chromium` | **Pass** | Downloaded Chromium Headless Shell 161 (not committed). |
| `npx playwright test --project=desktop-chromium --reporter=line` | **5 passed / 5** | 1366×900 viewport. |
| `npx playwright test --project=mobile-chromium --reporter=line` | **5 passed / 5** | Pixel 7 device emulation. |
| `npx playwright test --reporter=line` (final run) | **10 passed / 10** in 35.2 s | Both projects sequentially (5 desktop + 5 mobile). |
| `terraform fmt -check -recursive infrastructure` | **Pass, exit 0** | Temporary downloaded Terraform 1.17.3 binary; not on PATH. |
| `terraform init -backend=false` + `validate` × 3 env roots | **Pass** | `Success! The configuration is valid.` for development, staging, production. Provider `cloudflare/cloudflare 5.30.0`. |
| `terraform -chdir=infrastructure/environments/development plan -input=false -lock=false` | **Pass, no resources** | Only an `environment` output value; no infrastructure changes; no credentials. |
| `terraform apply` | **Not run** | Forbidden without owner approval; no account/backend configured. |
| Remote GitHub Actions run | **Not run** | Workspace is not a Git repository yet; workflow file was authored but not exercised on GitHub. |

One Worker regression test was added during final review: 12 client-supplied flags cannot displace server-enforced `local_host_only` / `not_internet_performance`. The last `npm run build` ran after this fix and reported 73 unit and 24 Worker tests passing. The last E2E run reported 10 passing.

## 2. Unit tests (5 files)

| File | Tests | What is covered |
|---|---|---|
| `tests/unit/pricing-dates.test.ts` | 14 | Exact prices in sen (mobile 990, home_wifi 1990, mobile_broadband 1990); money formatting without floats; unknown product rejection; unregistered zero-rate tax placeholder; 8% inclusive split in integer sen (illustrative: 990 → 917 + 73, 1990 → 1843 + 147); invalid tax inputs; six calendar months including leap year and month-end clamp; UTC+8 Asia/Kuching boundary; no February→March drift on renewal chains; invalid dates rejected; half-open validity interval; MYT date formatting. |
| `tests/unit/rules.test.ts` | 24 | Determinism and version; honest no-evidence output; loopback never treated as internet performance even with perfect numbers; synthetic fixtures never evidence even if relabelled authorized; incomplete authorized results produce no invented findings; download-below-plan rule and exact thresholds; unknown plan asks instead of guessing; weak room signal only with comparisons; loaded-latency rule only when loaded RTT measured; Wi-Fi vs upstream distinction; safe home Wi-Fi guidance; vague mobile symptom guidance; coverage comparison; mobile loaded latency; weak mobile evidence labelled possible external factor; mobile broadband never uses home Wi-Fi plan rules; healthy confirmation only for tested metrics; unknown device marked missing; Phase 1 never unlocks payment; eligibility requires verified matching fix + actionable authorized evidence + checkout enabled; wrong product/symptom/rule/class, disabled or expired fixes rejected; strict context/evidence validation; direct helper calls cannot mutate eligibility. |
| `tests/unit/schemas.test.ts` | 11 | Valid payload defaults; unknown product/symptom rejected; explicit consent required; oversized/malformed free text rejected; plan bounds; identity sources restricted; non-empty context update; user confirmation required for identification; bounded local result accepted; fixture scope, negative or absurd metrics and oversized payloads rejected; client provenance is not retained. |
| `tests/unit/measurement.test.ts` | 13 | Budget ordering and decimal MB values; local probe small and labelled; median (odd/even); variation; byte/ms to Mbps conversion; real bounded probe through adapter contract against a local HTTP server with labels; cancellation honest (no fabricated throughput); mid-run AbortSignal; timeout marked incomplete; HTTP/protocol failure without invented values; valid HTTPS authorized descriptor runs documented protocol (test-only local server); insecure/credentialed/oversized/unauthorized descriptors rejected; fixtures always flagged synthetic and incomplete as evidence. |
| `tests/unit/knowledge-security.test.ts` | 11 | All committed knowledge files parse; duplicate IDs and invalid statuses rejected; only verified, reviewed, current, evidence-backed fixes count as paid-eligible; 256-bit opaque token prefix; SHA-256 known vector and comparison; strict bearer parsing; coarse rate-limit key; network-context hints only for known ASNs with low confidence and required confirmation; unknown ASNs get no guess; missing edge metadata (local) → unavailable; malformed metadata handled defensively. |

All measurement fixtures in these tests are **synthetic test doubles** and labelled as such. The probe tests use a throwaway local HTTP server; they do not contact the internet.

## 3. Worker integration tests (24)

File: `tests/workers/api.test.ts`. Runtime: `@cloudflare/vitest-plugin` with `config: './cloudflare.config.ts'`; local D1 migrations from `migrations/0001_initial.sql`.

| Area | Tests |
|---|---|
| Health, catalogs, context | Versioned health with measurement/checkout disabled by default; env vars alone cannot enable checkout or internet measurement; every checkout/payment path rejected fail-closed; unverified catalogs with search and validation; conservative network-context estimate; JSON 404 for unknown API routes; cross-origin rejection including `Origin: null`. |
| Sessions and ownership | Create session with only token hash stored and token returned once; unconfirmed provider/device normalized to `none`/`unknown`; invalid, incomplete, unconsented and oversized creation rejected; token required for every read/write (IDOR and unauthenticated → 404); expired and tampered/stale tokens rejected; PATCH context invalidates prior analysis; identify records manual identity and rejects automatic methods; free no-measurement analysis persists report; creation rate limit enforced. |
| Measurement gating | Measurement routes disabled in default deployment-like config; probes require **both** local enablement and loopback host (deployed-like config, local-enabled non-loopback, wrong token); bounded local download and upload with real bytes; local result stored with server-assigned provenance and never unlocks payment; 12 client flags cannot displace forced local labels; authorized-internet submissions rejected even under local-enabled loopback and under default config; local submissions rejected when disabled; server-side validation of quality, adapter, budget and oversized body. |

Not covered by automated tests yet: scheduled retention/cleanup, rate-limit edge bursts, foreign-key cascade under load, D1 concurrent writes beyond the tested paths, backup/restore, real Cloudflare edge behavior.

## 4. Browser E2E (Playwright)

Config: `playwright.config.ts`; tests start or reuse the local dev server (`npm run dev`), `baseURL http://127.0.0.1:5173`. `reuseExistingServer` is false in CI. Two projects:

| Project | Emulation | Tests | Result |
|---|---|---|---|
| `desktop-chromium` | Desktop Chrome, viewport 1366×900 | `tests/e2e/home.spec.ts` (2), `tests/e2e/diagnose-flow.spec.ts` (3) | **5/5 pass** |
| `mobile-chromium` | Pixel 7 device profile | Same 5 tests | **5/5 pass** |

Scenarios:

1. **Homepage honesty and bilingual copy** — prices 990/1990 sen shown as RM9.90/RM19.90, tax-inclusive statement, manual renewal, free-first/no-charge message, "not on sale" status, switching to Bahasa Melayu and persisting the choice.
2. **No horizontal overflow** at the tested viewport.
3. **Wizard → consent → no-measurement guidance → payment closed** — context entry, explicit versioned consent required, skip test, honest insufficient-evidence results, payment closed.
4. **Local development probe** — runs only against loopback and is labelled as not internet performance in the UI.
5. **Invalid/expired session** — honest recoverable state with a path to start again.

Screenshots were captured manually to `C:\Users\User\AppData\Local\Temp\opencode\netfix-shots\` (outside the repository) for desktop home, mobile home, wizard, provider, consent, test and results pages. Inspected screenshots showed no raw i18n keys and no page errors. These are local loopback screenshots, not production visuals.

Not verified in browsers: Firefox, WebKit/Safari, real iOS Safari on an iPhone, real Android Chrome on a physical phone, tablets, screen readers (NVDA/VoiceOver/TalkBack), keyboard-only manual walkthrough, 200% zoom/reflow audits, colour-contrast tooling audit. The UI is built with semantic landmarks, labels, focus styles and non-colour cues, but WCAG 2.2 AA conformance is **not certified**.

## 5. Knowledge, security and operations checks

| Check | Result |
|---|---|
| `npm run validate:knowledge` | Pass: 8 providers, 8 devices, 0 fixes; all seeds `unverified`. |
| `npm run scan:secrets` | Pass on recorded run; pattern-based, not exhaustive. |
| `npm audit --audit-level=high` | 0 vulnerabilities on recorded run. |
| CI workflow | Authored at `.github/workflows/ci.yml`; pinned action SHAs; verification-only. YAML syntax parsed successfully with Python PyYAML (jobs `app` and `infrastructure`); not executed remotely. Linux `cf` migration behavior and Playwright install with system dependencies are unverified until it runs on GitHub. |
| Terraform | Format, init without backend, validate (3 envs), default plan (no resources). No apply, no remote state, no cost. |

## 6. Supported platform matrix

| Platform / item | Status | Evidence |
|---|---|---|
| Node.js 24.13.1 on Windows | Verified | All local commands above |
| Node.js 24 on Ubuntu (CI) | Configured, not executed | `.github/workflows/ci.yml` |
| Chromium (Playwright desktop) | Verified local | 5 E2E tests |
| Chromium with Pixel 7 emulation | Verified local | 5 E2E tests; this is device emulation, not a physical phone |
| Firefox, Safari/WebKit, real iPhone/Android | Not tested | No support claim yet |
| Real router models/firmware (Unifi, Maxis, TIME, etc.) | Not tested | Catalog seeds only |
| Real 4G/5G SIM routers | Not tested | — |
| Real internet measurement endpoints | None authorized | Disabled by code |
| Lab-verified fixes | None | `knowledge/fixes.json` is empty; payment ineligible |
| SMS / email / payments / accounts | Not implemented | No credentials or provider integrations exist |
| Staging/production Cloudflare environments | Not created | Requires owner approval |
| PWA / offline | Not implemented | — |

## 7. Release gates (master spec section 17.3) status

| Gate | Status |
|---|---|
| Free diagnostics work honestly on target browsers with budgets | **Partial.** Wizard, consent, deterministic guidance, local loopback probe, D1 sessions and E2E pass on Chromium desktop/mobile emulation. No real internet measurement; no real-device browser testing yet. |
| Commercial measurement endpoint permission, cost, capacity, privacy | **Blocked.** Not selected or approved. |
| Initial lab-verified paid fix classes with recovery | **Not started.** No fixes. |
| Auth, entitlement, six-month logic, payments, refunds, renewals tested in sandbox | **Not started** (only pure date/price logic exists). |
| Owner legal details and approved policies | **Not provided.** Only drafts exist. |
| Merchant channels, fees, budgets, production credentials | **Not started.** |
| Security review, retention jobs, restore drill, runbooks | **Incomplete.** Threat model and local tests exist; no deployed security review or scheduled retention. |
| Pilot economics and outcome/refund evidence | **Not started.** |
| Explicit owner authorization to enable checkout/deploy | **Not given.** Checkout is closed. |

Conclusion: Phase 0 is implemented and locally verified. Phase 1 is a working local slice with honest gaps. The product is not ready for public traffic, real payments or production claims.
