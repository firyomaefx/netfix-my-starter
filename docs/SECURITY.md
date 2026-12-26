# Security, privacy and data handling (Phase 1)

Status: preliminary implementation for a local, non-production vertical slice. This document is an engineering record, not a legal compliance certificate.

## 1. Scope and assets

Phase 1 stores only anonymous diagnostic cases in D1: self-reported context, versioned consent references, synthetic or loopback measurement results (local only), deterministic analysis snapshots and coarse rate-limit counters. There are no accounts, payments, emails, phone numbers, SMS, photos, router credentials or precise location data.

Assets to protect:

- Anonymous session bearer tokens and the diagnostic content they unlock.
- Integrity of diagnostic results and payment eligibility decisions.
- Cloudflare credentials, Terraform state and any future customer data.
- Repository and build artifacts (no secrets).

## 2. Trust boundaries and threat model

| Threat | Example | Mitigation in Phase 1 | Residual risk / owner action |
|---|---|---|---|
| Session hijacking / IDOR | Guessing another session UUID or reading a report without its token | 256-bit random token returned once; only SHA-256 hash stored; every session route loads by `id` **and** matching `token_hash`; missing, wrong, expired and unknown all return `404 session_not_found`; timing-safe hash comparison helper | Bearer token in `sessionStorage` is readable by same-origin XSS; CSP is the main control. No rate-limit per token beyond write limits. |
| Token leakage | Token in URL, logs or localStorage | Token only in `Authorization` header and `sessionStorage`; never placed in URLs; API logs omit headers and bodies | Browser extensions or a compromised device can read page storage; out of scope |
| XSS / injection | Malicious provider name or device model | React escapes text; no `dangerouslySetInnerHTML`; strict CSP in `public/_headers`; server never returns raw HTML from input; Zod length/type limits | `style-src 'unsafe-inline'` is allowed for styling; scripts are self-only. CSP meta/headers should be re-verified on real staging. |
| CSRF / cross-origin calls | Other site posting to local API | If `Origin` is present it must equal the Worker origin. Bearer token is not a cookie and is not attached automatically by browsers | Requests without `Origin` (e.g. curl) are allowed by design for same-origin GETs and non-browser clients; they still need the bearer token for session routes |
| SQL injection | Crafted query params | Parameterized D1 prepared statements; regex-validated integer query params | None identified |
| Resource exhaustion | Huge bodies or probe amplification | JSON caps 32 KiB / 16 KiB; probe upload/download cap 1 MiB per request; local measurements loopback-only; fixed-window rate limits in D1; probe timeout 30 s | D1 rate limits are coarse and may penalize shared NAT/CGNAT; Turnstile and per-route cost budgets are not implemented yet |
| Evidence spoofing | Client submits perfect "internet" metrics | Client provenance is stripped by the schema and never stored; `authorized-internet` is always rejected; local gating requires secret flag **and** loopback host; server forces scope/flags and places them before client flags; rules ignore local and synthetic fixtures for eligibility | A future authorized adapter must be designed so funded or high-stakes decisions never rest on unverified client claims alone |
| Enumeration | Distinguishing existing vs non-existing sessions | Uniform 404; UUIDv4 and 256-bit tokens are unguessable | Timing differences in D1 lookup are not measured |
| Expired case access | Reusing an old link/token | `expires_at` (24 h) checked on every load; expired rows deleted opportunistically on new session creation | No scheduled cleanup job yet |
| Secret leakage | Committing tokens or `.dev.vars` | `.gitignore` covers `.env*`, `.dev.vars*`, state, plans and Terraform state; `.env.example`/`.dev.vars.example` contain placeholders only; `npm run scan:secrets` scans tracked-type text files for high-signal patterns | Pattern scanner is not a substitute for GitHub secret scanning or full history review |
| Supply chain | Typo-squatted or compromised package | Exact pinned versions and `package-lock.json`; `npm ci` in CI; `npm audit --audit-level=high` in CI; CI actions pinned to full commit SHAs | No SBOM, signing or provenance attestation yet |
| Misconfigured deployment flags | Deploying with local measurements on | Code requires loopback hostname as well as `LOCAL_MEASUREMENTS=true`; committed config has false/disabled; health exposes flags | Staging/production deployment and header behavior are unverified |
| Abuse of human trust | Fake speed results, router password requests, unsafe advice | No speed results are invented; copy says internet measurement is unavailable; no router login or credential fields exist; rules emit i18n keys with uncertainty; fixes catalog empty | Future phases need lab review, phishing-resistant support processes and content governance |

Out of scope for Phase 1: account takeover, credential stuffing, OTP/SMS abuse, payment fraud and callback forgery (no accounts or payments exist), prompt injection and image upload abuse (no AI or uploads exist), admin RBAC (no admin exists), LAN/router access (no cloud-to-LAN path exists).

## 3. Controls implemented

### 3.1 Authentication and ownership

- Token format: `nfx_anon_` + base64url of 32 random bytes (256 bits) from `crypto.getRandomValues`. Prefix is recognisable for accidental-leak detection.
- Stored value: SHA-256 hex digest only. Raw token is returned once in the `POST /api/v1/diagnostic-sessions` response.
- `loadOwnedSession` requires a valid-format bearer token, looks up by session ID, compares hashes, and checks expiry. Failures return `404 session_not_found` with no detail.
- Session and measurement IDs are `crypto.randomUUID()`.

### 3.2 Input validation and limits

- Zod schemas in `packages/shared/src/schemas.ts` validate locale, product, symptom, provider, device, plan speed, context patches, identity confirmation and measurement submissions.
- Free text is trimmed and length-limited: provider ≤ 80, model ≤ 100, firmware/OS ≤ 60. Plan speed 1–100,000 Mbps or null.
- Provider source in stored sessions is only `none` or `user_confirmed`. `estimated_from_edge` is rejected on input; the network-context endpoint only returns a hint.
- Device identity is only `unknown` or `self_reported`. `automatic_router` and `browser_agent` identify methods are rejected with `422 identity_method_not_supported`.
- Consent must be `accepted === true` with the exact current `CONSENT_VERSION`.
- Body caps: 32 KiB for JSON routes, 16 KiB for measurement submission, 16 KiB upload schema (actual binary upload is capped by route limit `maxProbeChunkBytes` = 1 MiB).
- Context update requires at least one field. Zod strips unrecognized keys by default, so a client-supplied `provenance` is dropped before validation and never reaches storage; the server assigns provenance itself.

### 3.3 Rate limiting

D1 table `rate_limit_buckets`, fixed 10-minute window, atomic upsert with increment and expiry. Key scope (`session-create` or `session-write`) + coarse client key (`cf-connecting-ip`, else first `x-forwarded-for` value, else `local`). Limits: 30 creations and 90 writes per client per window. Exceeded → `429 rate_limited` with `Retry-After` and `details.retryAfterSeconds`.

Limitations: fixed window allows bursts at edges; header-derived keys can be spoofed only when not behind Cloudflare; shared NAT/CGNAT users may share a bucket; no per-account quotas (no accounts yet); no Turnstile. Revisit in Phase 3/5.

### 3.4 HTTP headers and origin policy

`public/_headers` (static assets):

```
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'
```

API middleware sets `X-Request-Id`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` and `Cache-Control: no-store` by default. `Origin`, if present, must equal the request URL origin exactly; `Origin: null` is rejected with `403 cross_origin_rejected`.

No CORS headers are emitted. The app is same-origin only. No external fonts, scripts, images, analytics or telemetry are loaded.

### 3.5 Error and log hygiene

- Error bodies contain `code`, a safe `message`, `requestId` and optional validation `details`. No stack traces or SQL.
- Unhandled errors log only `{ level, event: 'unhandled_api_error', requestId, name }`.
- Request bodies, tokens and diagnostic content are not logged by the Worker.
- No debug endpoints exist.

### 3.6 Fail-closed commerce and measurement gates

- Checkout kill switch middleware matches path segments `checkout`, `pay`, `payment(s)`, `billing` under `/api/*` and returns `403 checkout_disabled` before routing. It covers future-looking paths such as `/api/v1/checkout`, `/api/v1/payments/billplz/callback`, `/api/billing/portal` and any HTTP method.
- Analysis hard-codes `checkoutEnabled = false`; environment variables cannot open it.
- Authorized internet measurement always returns `403 authorized_internet_measurement_unavailable`.
- Local measurement routes require secret flag **and** loopback host.

### 3.7 Secrets and configuration

- `.dev.vars.example`: `LOCAL_MEASUREMENTS=true`, `CHECKOUT_ENABLED=false`, `MEASUREMENT_MODE=disabled`. `.dev.vars` is generated locally and gitignored.
- `.env.example`: names and placeholders only, including future deployment variables (`CLOUDFLARE_API_TOKEN`, `TF_VAR_cloudflare_account_id`, `PUBLIC_APP_ORIGIN`, Playwright base URL) and **reserved, unused** Billplz placeholders marked not enabled. The Worker does not read `.env`.
- `cloudflare.config.ts` commits only safe text bindings (`false`, `disabled`) and a synthetic local D1 UUID. `LOCAL_MEASUREMENTS` is declared as a secret binding.
- Terraform reads credentials only from environment variables. No `*.tfvars`, state, plans or backend files are committed.
- CI requests `contents: read` only and receives no Cloudflare, payment or Terraform credentials.

## 4. Data inventory and retention (current vs required)

| Data | Where | Current behaviour | Target policy before production |
|---|---|---|---|
| Session ID, token hash, timestamps, expiry | D1 `diagnostic_sessions` | Created; expires 24 h; expired rows deleted opportunistically on next session creation; no scheduled purge | Scheduled cleanup job, documented retention, monitoring |
| Self-reported context: product, symptom, provider name, plan speed, device model/firmware | D1 `diagnostic_sessions` | Kept until row expires and is swept | Retain only as disclosed; correct/delete on request once accounts exist |
| Locale, consent version, notice version, identify method | D1 `diagnostic_sessions` | Kept with session | Keep consent references as required for compliance evidence |
| Measurement metrics, quality flags, bytes, timestamps | D1 `measurement_results` | Kept with session; local loopback data only in Phase 1 | Detailed evidence ~90 days (configurable) after legal/service review; summarized history as disclosed |
| Analysis snapshots (findings, eligibility, rules version) | D1 `diagnostic_runs` | Kept with session | Same as above; preserve records under documented hold if a dispute exists |
| Rate-limit key and count | D1 `rate_limit_buckets` | Expiry 10 minutes; purged opportunistically | Keep short; avoid raw IP storage if possible |
| Bearer token | Browser `sessionStorage` only | Cleared when tab closes; lost token cannot be recovered (session unrecoverable by design) | Same or stronger tab-scoped mechanism |
| Worker logs | Hosting platform (not in repo) | Unhandled API error name + requestId only in code | Structured redacted events, retention limits, monitoring; verify platform log behavior on staging |
| Dev server local state | `.cloudflare/state` (gitignored) | Local only; `npm run db:reset:local -- --yes` deletes it | Never copy to deployed environments |

No raw IP addresses, user agents, browsing data, credentials, photos, payment data, email addresses or phone numbers are intentionally stored in Phase 1. Cloudflare's own edge/platform logs are outside application control and must be reviewed in the owner's Cloudflare account before production.

Retention timers, scheduled deletion, privacy-request workflows, backups and restore drills are **not implemented**. See master spec sections 12.3 and Phase 5.

## 5. Incident, backup and restore (Phase 1 reality)

- No deployed environment exists, so there is no live incident surface or backup to restore.
- Local state can be discarded with `npm run db:reset:local -- --yes` and recreated from migrations.
- If a secret is suspected to have entered the repository: rotate it at the provider, remove it from history, and record the incident. Local `.dev.vars` contains no real credentials today.
- Before production: define an incident response owner and contact, Cloudflare log/alert monitoring, D1 backup and time-travel/export procedure, documented restore drill results, key rotation and revocation steps, and a breach assessment process compatible with PDPA duties.

## 6. Release checklist before any deployment or real payment

Do not enable live checkout, real internet measurement, SMS, paid Cloudflare resources or production deployment without explicit owner approval and all applicable gates.

- [ ] Owner approval recorded for the exact environment, resources, cost and data processing.
- [ ] Real Cloudflare account, scoped token and remote encrypted Terraform state with locking configured outside the repo.
- [ ] `DB` binding uses the real D1 UUID from Terraform output; committed config is not used unchanged for deployment.
- [ ] `LOCAL_MEASUREMENTS` absent in deployed environment; `/api/v1/health` reports `internetMeasurementEnabled: false`, `localDevelopmentEnabled: false`, `checkoutEnabled: false`, `paymentsKillSwitch: "closed"` as applicable to the release.
- [ ] CSP and security headers verified on the real host (static asset header delivery must be confirmed on Cloudflare).
- [ ] HTTPS only; secure cookie/session strategy if cookies are introduced; no wildcard CORS with credentials.
- [ ] Rate limits reviewed for real traffic; Turnstile or equivalent considered for expensive endpoints.
- [ ] Secret scan, dependency audit, tests and build green in CI on the release commit.
- [ ] Logs reviewed for sensitive data; retention/monitoring configured.
- [ ] Legal drafts reviewed by qualified Malaysian counsel/tax adviser; approved privacy notice, terms, refund policy and business contact published.
- [ ] For authorized measurement: endpoint authorization, cost, privacy and verification completed per `docs/MEASUREMENT_PROTOCOL.md`.
- [ ] For payments (later phase): sandbox tests for signatures, amounts, currency, idempotency, replay, refunds and reconciliation; merchant approval; kill switch tested; no test shortcuts in production.
- [ ] Backup/restore drill and incident runbook completed.

## 7. Verified vs unverified

Verified locally: schema rejection, token handling, ownership 404s, expiry, cross-origin rejection, checkout/payment path blocking, authorized measurement rejection, dual gate for local probes, budget and quality validation, rate limiting for session creation (23 Worker tests). Not verified: behavior behind a real Cloudflare zone/CDN, real header delivery from `public/_headers`, log retention on Cloudflare, WAF/Turnstile, penetration testing, backups, legal compliance.
