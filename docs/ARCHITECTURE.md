# Architecture

Status: Phase 0 foundation + Phase 1 local vertical slice (non-production). Related ADRs: [0001](adr/0001-typescript-monorepo-and-go-deferral.md), [0002](adr/0002-cloudflare-config-and-cf-cli.md), [0003](adr/0003-measurement-gating-and-loopback-probes.md), [0004](adr/0004-terraform-ownership.md).

## 1. System context

```mermaid
flowchart LR
  U[Customer browser<br/>React SPA] -->|same-origin HTTPS /api/v1/*| W[Cloudflare Worker<br/>Hono edge API]
  W --> D[(D1<br/>sessions, measurements, runs, rate limits)]
  W --> K[Validated knowledge<br/>bundled JSON seeds]
  W --> R[Pure rule engine<br/>versioned]
  U -. optional local dev only .-> L[Loopback probe endpoints<br/>/api/measure/*]
  CF[Cloudflare edge metadata<br/>request.cf] -. heuristic only .-> W
  T[Terraform<br/>owner-approved, optional] -. provisions only .-> D
  T -. provisions only .-> B[(Private R2 bucket<br/>future evidence, disabled)]
```

- One deployable unit: a Cloudflare Worker (`apps/edge-api`) serving the SPA static assets and the API. `cloudflare.config.ts` sets `assets.notFoundHandling = "single-page-application"` and `runWorkerFirst: ["/api/*"]`.
- No router, modem, LAN or customer device is accessed. There is no cloud-to-LAN path.
- No account, payment, AI, SMS, email or analytics provider is integrated.

## 2. Components

| Component | Responsibility | Key files |
|---|---|---|
| Web app | Bilingual pages, wizard, test stage, report rendering, sessionStorage recovery | `apps/web/src/{App.tsx,router.tsx,api.ts,storage.ts}`, `pages/`, `i18n/`, `components/` |
| Edge API | HTTP routing, security middleware, validation, persistence, gating | `apps/edge-api/src/{app.ts,http.ts,security.ts,db.ts,env.ts}` |
| Catalogs | Validate bundled provider/device/fix seeds; expose public unverified views; derive approved fix scopes | `apps/edge-api/src/knowledge.ts`, `knowledge/*.json` |
| Network context | Conservative ASN hint for ASN 4788 (Unifi) and 9534 (Maxis) only; always low confidence and user-confirmed | `apps/edge-api/src/network-context.ts` |
| Shared domain | Prices in sen, tax placeholder math, `Asia/Kuching` calendar months, schemas, constants | `packages/shared/src/` |
| Diagnostic rules | Pure deterministic findings, next tests, limitations, payment eligibility | `packages/diagnostic-rules/src/engine.ts` |
| Measurement | Budget profiles, `http-loopback-v1` probe, dormant `http-authorized-v1` descriptor/adapter, synthetic fixtures | `packages/measurement/src/` |
| Schema | Append-only D1 migration | `migrations/0001_initial.sql` |
| Infrastructure | Terraform skeleton (no resources created) | `infrastructure/` |
| CI | Verification only, no deploy, no secrets | `.github/workflows/ci.yml` |

## 3. Data flow (free diagnosis)

1. **Wizard context** (`apps/web/src/pages/DiagnosePage.tsx`): user selects product and symptom, confirms/corrects provider and optionally plan speed, optionally enters device brand/model and firmware/OS. Edge estimates are suggestions only and are never auto-confirmed.
2. **Consent**: user ticks the versioned notice; the submit button stays disabled until accepted. The client sends `consent: { accepted: true, version }`.
3. **Session creation**: `POST /api/v1/diagnostic-sessions`. Server validates with Zod, requires the current `consent.version`, rate-limits, creates a UUID session and a random 256-bit `nfx_anon_…` bearer token, stores only the SHA-256 hash, returns the raw token once. Client keeps `{id, token}` in `sessionStorage`.
4. **Context edits / identity** (optional): `PATCH …/context` or `POST …/identify`. Any change invalidates the current analysis (`diagnostic_runs.is_current = 0`) and sets status to `measured` or `created`. Automatic router/browser-agent identity is rejected (`422`).
5. **Test (optional)**:
   - Real internet measurement is not offered. UI shows "Internet measurement is not available yet".
   - Local development probe (only if `/api/v1/health` reports `localDevelopmentEnabled: true`): `runLocalHttpProbe` calls bounded `/api/measure/*` endpoints; result is submitted to `POST …/test-results`; server re-validates, forces local scope/provenance/flags and stores it.
   - User may skip the test and continue with guidance.
6. **Analysis**: `POST …/analyze` loads the owned session, latest measurement and approved fixes (empty in Phase 1), runs `diagnose()`, marks previous runs non-current, stores a new `diagnostic_runs` snapshot (`result_json`, `rules_version`), sets session `analyzed`. Checkout is hard-coded `false`.
7. **Report**: `GET …/report` returns the current run plus snapshot measurement. Refreshing after analysis restores from the persisted run; before analysis it returns `409`. Results UI always shows payment closed in Phase 1.

Sequence (no-measurement path):

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Hono Worker
  participant D as D1
  B->>A: POST /api/v1/diagnostic-sessions (context + consent)
  A->>D: INSERT diagnostic_sessions (token_hash only)
  A-->>B: 201 { session, token } (token shown once)
  B->>A: POST /api/v1/diagnostic-sessions/:id/analyze (Bearer)
  A->>D: load session, latest measurement, fixes
  Note over A: diagnose() -> outcome no_measurement,<br/>eligible=false, reasons...
  A->>D: INSERT diagnostic_runs (is_current=1), UPDATE status
  A-->>B: 201 { report }
  B->>A: GET /api/v1/diagnostic-sessions/:id/report (Bearer)
  A-->>B: 200 { report } (current snapshot)
```

## 4. Session state machine

```mermaid
stateDiagram-v2
  [*] --> created: POST session (consent)
  created --> measured: local test result stored
  measured --> measured: new test / context change
  created --> analyzed: POST analyze (no measurement)
  measured --> analyzed: POST analyze
  analyzed --> measured: context change or new test (invalidates run)
  analyzed --> created: context change with no measurement rows (invalidates run)
  created --> [*]: expires (24h) or cleaned opportunistically
  measured --> [*]: expires (24h)
  analyzed --> [*]: expires (24h)
```

`status` reflects the latest server action; `diagnostic_runs.is_current` is the source of truth for whether a current report exists. Context updates or a new measurement set prior runs `is_current = 0`. Expiry is 24 hours after creation; `loadOwnedSession` rejects expired sessions with `404 session_not_found`. Expired sessions are deleted opportunistically at the start of the next successful session creation (FK cascade removes their measurements and runs). There is no scheduled cleanup job yet.

## 5. Trust boundaries and security posture

| Boundary | Untrusted input | Controls |
|---|---|---|
| Browser → API | All JSON bodies, query params, headers (`Origin`, `Authorization`) | Zod schemas, hard byte caps, same-origin check when `Origin` present, bearer-token ownership check (uniform 404), fixed-window D1 rate limits |
| Browser storage | Token in `sessionStorage` | Tab-scoped, cleared on tab close, never in URLs/localStorage/logs; XSS mitigation via CSP |
| Edge metadata → provider hint | `request.cf` ASN/org/country/colo | Low-confidence whitelist of two ASNs; never auto-confirms; UI requires user confirmation |
| Client → local measurement evidence | Self-reported metrics/quality | Server forces scope/provenance/flags; validates ranges, completeness, byte budget, adapter version; only available on loopback + explicit dev flag; ignored by internet rules |
| Deployed environment | Mis-set flags | Internet measurement has no API path; checkout hard-coded closed; local probes also require loopback host; committed config uses false/disabled |
| Worker → D1 | SQL | Parameterized prepared statements only; schema constraints; token hashes not raw tokens |

Details and threat model: [`SECURITY.md`](SECURITY.md).

## 6. Storage model (D1 migration `0001_initial.sql`)

| Table | Purpose | Key constraints |
|---|---|---|
| `diagnostic_sessions` | Anonymous case, context, consent/notice versions, status, 24h expiry, `token_hash` | Enums for locale/product/symptom/provider source/device source/status; plan bounds; index on `expires_at` |
| `measurement_results` | Immutable measurement submissions linked to a session | Scope/provenance enums; non-negative byte counts; `ON DELETE CASCADE`; index `(session_id, received_at)` |
| `diagnostic_runs` | Versioned analysis snapshots | `is_current` 0/1; `measurement_id` FK `ON DELETE SET NULL`; outcome enum; index `(session_id, is_current)` |
| `rate_limit_buckets` | Privacy-light fixed-window counters | Key = scope + coarse client key + window index; TTL cleanup; no diagnostic content |

No payment, account, identity, licence, refund or financial tables exist in Phase 1. Foreign keys are declared with `ON DELETE CASCADE` / `SET NULL`; cleanup of dependent rows relies on D1 enforcing them and has not been separately load-tested. Money remains integer sen; timestamps are UTC ISO-8601 strings.

## 7. Configuration and tooling decisions

- npm workspaces monorepo; exact pinned versions; `package-lock.json` committed. Node `>=22.19`.
- `cloudflare.config.ts` is read by `@cloudflare/vite-plugin` 2.2.3, `@cloudflare/vitest-plugin` 1.13.2 (`config` option) and `cf@1.4.0`. `wrangler.jsonc` and `wrangler` dependency were removed. See ADR 0002.
- Worker integration tests run the real Hono app in workerd, apply migrations to a real local D1 through `applyD1Migrations`, and never call remote Cloudflare APIs.
- Tailwind v4 uses the official Vite plugin and `@theme` design tokens. No external fonts or CDN assets; CSP is self-only.
- The measurement package's `authorized-internet` adapter is not referenced by the API. `MEASUREMENT_MODE` cannot enable it.

## 8. Deployment topology (planned, not provisioned)

| Environment | Purpose | State / data | Status |
|---|---|---|---|
| Local | Developer loopback: Vite + Worker + local D1 (`.cloudflare/state`) | Synthetic/local only; no real users | Works |
| Development | Optional isolated Cloudflare account/resources for engineering | Fake/synthetic fixtures only | Terraform root validated; not provisioned |
| Staging | Owner-accessible pre-production (`workers.dev` first) | Separate D1, secrets, future endpoints; no production data | Not provisioned; requires owner approval |
| Production | Live service after all phase gates | Isolated data, secrets, backups | Not started |

Owner approval gates deployment, resources, domain, credentials, real measurement endpoint and any later payment integration. Rollback plan at this stage is local: code is in the workspace; no deployment exists. Future deployment runbooks must cover code rollback and forward-compatible DB migrations.

## 9. Deliberate omissions and tradeoffs

- **No real internet probe server/client wiring**: without an authorized endpoint, adding one would invite fabricated or unauthorized tests. Architecture isolates the adapter so a verified implementation can be added behind a server-enforced gate.
- **No queue/Durable Object/Workers AI**: not needed for the deterministic Phase 1 slice; adding them would increase cost and attack surface.
- **No Go**: no measurement service exists yet to justify a separate runtime (ADR 0001).
- **PWA/offline**: not implemented; adding a service worker without careful cache/versioning could serve stale consent or results.
- **Opportunistic cleanup only**: adequate for local volume; Phase 5 requires scheduled retention jobs, backups and restore drills.
- **No admin console/knowledge CMS**: knowledge is validated JSON in git in Phase 1; publishing workflow comes later.
