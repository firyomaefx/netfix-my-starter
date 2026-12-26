# Measurement protocol (Phase 1)

Status: **local loopback probe implemented and tested; authorized internet measurement disabled.** Nothing in this document is a claim of ISP or internet performance.

Related: [ADR 0003](adr/0003-measurement-gating-and-loopback-probes.md), [`API.md`](API.md), [`SECURITY.md`](SECURITY.md), [master spec section 5](MASTER_SPEC.md).

## 1. Principles

1. **No invented numbers.** Metrics come from real HTTP transactions or remain `null`. Failures, cancellation and timeouts produce incomplete results with honest flags.
2. **Scope and provenance are explicit.** Every stored result has `scope`, `provenance`, `method`, `adapterVersion` and `quality.flags`.
3. **The server labels evidence, not the browser.** The client cannot submit `provenance`: Zod strips the unknown key before validation, and stored provenance comes from server logic. The server forces local scope and adds local-only flags.
4. **Local loopback is never internet performance.** It is a development smoke path only. The deterministic rules ignore it for internet findings and payment eligibility.
5. **No silent third-party traffic.** There is no speedtest SDK, public endpoint, analytics or telemetry call. The web app talks only to its own origin.

## 2. Scopes, methods and provenance

| Scope | Method | Adapter version | Status | What it measures |
|---|---|---|---|---|
| `local-development` | `http-loopback-v1` | `http-probe-1.0.0` | Active, loopback only | HTTP round trips and a small transfer **between the browser and the local dev server on the same computer**. |
| `authorized-internet` | `http-authorized-v1` (dormant contract) | `http-probe-1.0.0` | **Disabled in API** | Intended future measurement against an independently verified, authorized internet endpoint. No endpoint exists. |

| Provenance | Meaning |
|---|---|
| `browser_reported` | Figures were computed in the customer's browser and reported to the server. Applies to all Phase 1 results, local or future authorized. Not independently observed by a server. |
| `measurement_endpoint_observed` | Reserved for results a verified endpoint itself observes and reports. Not produced in Phase 1. |

A browser-only identity or self-reported measurement is **not proof** of a physical device, link quality or internet performance.

## 3. Active local probe (`http-loopback-v1`)

Code: `packages/measurement/src/{budgets.ts,http-probe.ts}`; UI caller in `apps/web/src/pages/TestPage.tsx`.

### 3.1 Sequence

| Step | Request | Notes |
|---|---|---|
| 1. Idle HTTP round trips | `GET /api/measure/ping?n=<1..5>&nonce=<random>` × 5 | Each sample is the full fetch + body read time from the browser using `performance.now()`. |
| 2. Download | `GET /api/measure/download?bytes=1048576&nonce=<random>` | 1,048,576 bytes (1 MiB) of cryptographically random bytes. Response must have exactly that length. `Cache-Control: no-store`. |
| 3. Upload | `POST /api/measure/upload` | 1,048,576 bytes (1 MiB) of cryptographically random bytes with `Content-Type: application/octet-stream`. Server must echo `bytes`. |

- Requests use `cache: 'no-store'`.
- `AbortController` enforces a 30,000 ms overall timeout; the caller's `AbortSignal` supports user cancellation.
- Progress callbacks use i18n keys, never hard-coded prose.
- Total local budget: `1,048,576 + 1,048,576 + 65,536 = 2,162,688` bytes (download + upload + overhead allowance). `PING` JSON bodies and HTTP headers are negligible.

### 3.2 Units and formulas

- Throughput: **decimal Mbps** = `bytes × 8 / elapsedMs / 1000`, rounded to 2 decimals. Not mebibytes/s, not megabits using 1024.
  - Download: `downloadBytes / elapsedMs` for the single download sample.
  - Upload: `uploadBytes / elapsedMs` for the single upload sample.
- HTTP RTT: median of the 5 round-trip times in milliseconds, rounded to 2 decimals.
- HTTP variation: median of the absolute successive differences between RTT samples, in milliseconds, rounded to 2 decimals. This is a simple HTTP-level variation summary, **not** ICMP ping, jitter or packet loss.
- Sample counts: `idleRttSampleCount`, `downloadSampleCount` (0 or 1), `uploadSampleCount` (0 or 1).
- `loadedRttMs`: always `null` in this probe. Loaded latency / bufferbloat is not measured.
- `clientStartedAt` / `clientFinishedAt`: browser wall-clock ISO timestamps. `receivedAt`: server time.

These formulas are only latency and single-sample throughput of the local HTTP path. On loopback the figures are typically very high and round-trip times very low; they say nothing about any ISP, Wi-Fi, cellular or internet path.

### 3.3 Quality flags

Server-forced flags come first; client-proposed flags are appended afterwards and duplicates are removed. Always present on stored local results:

- `local_host_only` — server-added.
- `not_internet_performance` — server-added.

Possible client flags from `runHttpProbe`:

- `incomplete` — server-added when not complete.
- `timed_out`, `cancelled` — set on timeout/abort.
- `request_failed` — network or fetch error.
- `ping_http_<status>`, `download_http_<status>`, `upload_http_<status>` — non-2xx response.
- `download_incomplete`, `upload_incomplete` — byte count mismatch.
- Adapter-configured flags from `LOCAL_DEVELOPMENT_PROBE.flags` / `AUTHORIZED_PROBE_DEFAULTS.flags` (for example single-sample throughput and no packet-loss or loaded-latency measurement).

Stored flags are capped at 12, with the forced flags placed first so a client cannot crowd them out. If a required step fails after a metric was already recorded, the incomplete metric is cleared (`null`) rather than reported as a measurement.

### 3.4 Dual gate

The probe routes and local result submission work only when **both** are true:

1. `env.LOCAL_MEASUREMENTS === 'true'` (secret binding; supplied locally by gitignored `.dev.vars`, never by committed project config), and
2. Request URL hostname is loopback: `127.0.0.1`, `localhost`, `::1` or `[::1]`.

Otherwise `/api/measure/*` and local `test-results` return `403 local_measurements_disabled`. A deployed Worker with the variable mis-set still refuses non-loopback hosts. `/api/v1/health` reports `localDevelopmentEnabled` only when both hold.

### 3.5 Server-side acceptance for local `test-results`

`POST /api/v1/diagnostic-sessions/:id/test-results` validates with `submitTestResultSchema` (16 KiB JSON body cap):

- `scope` must be `local-development`. `authorized-internet` → `403 authorized_internet_measurement_unavailable`.
- Gate above must pass.
- `method` must be `http-loopback-v1` and `adapterVersion` must equal `http-probe-1.0.0`; otherwise `400 unsupported_adapter`.
- Cannot be complete while `cancelled` or `timedOut` (`400 invalid_quality`).
- A complete result needs non-null download, upload and HTTP RTT and at least one sample of each kind (`400 invalid_metrics`). Values must be finite and non-negative within schema bounds; absurd values are rejected.
- `bytesDownloaded + bytesUploaded` must not exceed `budgetBytes + 65536` (`400 budget_exceeded`); `budgetBytes` must not exceed `33,554,432` bytes (32 MiB) (`400 invalid_budget`).
- Server stores `scope = local-development`, `provenance = browser_reported`, `method`, `adapterVersion`, normalized metrics, flags plus forced flags.

## 4. Engineering data budgets (planned profiles)

From `DATA_BUDGETS` in `packages/measurement/src/budgets.ts`. These mirror master-spec section 5.2 as **tunable engineering targets**, using decimal MB (1,000,000 bytes). Only the local loopback profile above is implemented; the larger profiles belong to the disabled authorized adapter and future verification work.

| Profile | Min | Target | Max | Consent |
|---|---|---|---|---|
| `mobile-quick` | 2 MB | 3 MB | 5 MB | standard |
| `mobile-free` | 10 MB | 12 MB | 20 MB | standard |
| `mobile-advanced` | 50 MB | 60 MB | 100 MB | explicit |
| `mobile-full-5g` | 100 MB | 100 MB | 300 MB | explicit |
| `home-router` | 50 MB | 60 MB | 200 MB | explicit |
| `stability-light` | 1 MB | 2 MB | 5 MB | standard |

The Phase 1 API hard-caps any single measurement submission at 32 MiB and local probes at 2 MiB total payload. Larger profiles would require raising the server cap deliberately, with owner approval and cost review.

## 5. How rules treat evidence

Implemented in `packages/diagnostic-rules/src/engine.ts` and covered by `tests/unit/rules.test.ts`:

- **No measurement** → outcome `no_measurement`, finding `MEAS-001` (insufficient evidence), asks for an authorized internet test, payment ineligible.
- **Local-development measurement** → outcome `local_development_only`, measurement-quality findings only, never actionable internet faults, never payment-eligible.
- **Synthetic fixture** (`synthetic_fixture_test_only` flag) → treated as non-evidence even if labelled `authorized-internet`; eligibility reason `fixture_not_evidence`.
- **Incomplete authorized** → outcome `internet_incomplete`, no invented fault findings.
- **Complete, non-fixture authorized with real metrics** → threshold rules may produce `possible_issue` findings. Such data cannot currently enter the system through the API; this path is exercised only by pure unit tests with synthetic numbers in the rule-test context.

Payment eligibility is fail-closed regardless. In Phase 1, `checkoutEnabled` is hard-coded `false` in the API and `knowledge/fixes.json` contains no fixes, so eligibility always includes `no_verified_fix_available` and `checkout_not_enabled`.

## 6. Why real internet measurement is disabled

- No commercial or self-hosted measurement endpoint has been approved, funded or configured.
- Public speedtest services have usage terms; open-source client licences do not grant unlimited use of hosted endpoints.
- Sending customer traffic to a third party requires disclosure and, where applicable, consent.
- A browser-only probe to the app's own Worker would measure the Worker/edge path under quotas and would still be `browser_reported`, not an independently observed internet performance test. No such route exists.

`MEASUREMENT_MODE` in configuration is informational only. No environment variable can enable internet measurement; the API has no accepting code path.

## 7. Requirements before enabling authorized internet measurement

Owner approval and all items below are required. Enabling is a code change, not a flag flip.

1. **Commercial and authorization review.** Choose a licensed provider, dedicated endpoint or self-hosted LibreSpeed-compatible infrastructure. Verify current terms, endpoint usage rights, rate limits, quotas, hosting/bandwidth cost, data processing location and telemetry behavior. Record the decision in an ADR.
2. **Privacy review.** Document what the endpoint observes (IP address, timestamps, bytes, user agent), retention, cross-border transfer and consent text. Update notice/consent versions and EN/BM copy. Avoid silent third-party telemetry.
3. **Independent verification.** Confirm the endpoint is reachable, not spoofed, rate-limited per client and measured under known conditions. Validate units, multi-sample summaries, cold-start handling and adaptive sizes for high-speed links. Never claim multi-gigabit accuracy from tiny transfers.
4. **Server-side provenance.** Assign `measurement_endpoint_observed` only to data the endpoint actually reports. Browser-submitted figures stay `browser_reported` even in authorized scope. Do not let the client choose provenance.
5. **Budgets and consent.** Enforce per-profile byte budgets and sample counts server-side. Explicit consent for profiles above standard budgets. Respect cancellation and timeouts. Keep costs bounded.
6. **API and D1 changes.** Add a reviewed migration if new fields/tables are needed; update Zod schemas, tests and `docs/API.md`. Keep local-development scope loopback-only and separate.
7. **Tests.** Unit tests for math and quality states, Worker integration tests for gating/validation/abuse (wrong units, replayed results, forged scope, oversized payloads), and end-to-end tests on the approved staging environment. Update health flags only when the endpoint and client are verified.
8. **Owner-approved deployment.** Enable on staging first under owner approval. Production remains off until the Phase 6 gates pass.

## 8. Before/after comparison and the seven-day guarantee

Not implemented in Phase 1. Planned policy (master spec section 5.4 and 12):

- Define baseline and post-change metrics against the original symptom **before** any paid checkout.
- Use a versioned metric policy with conservative thresholds validated in beta, not hard-coded marketing numbers.
- Prefer at least three comparable valid trials where data and time allow; summarize robustly (median, variation, sample count).
- Outcomes are `improved`, `no_meaningful_improvement`, `inconclusive`, `regressed`, `external_issue`. Record user-reported symptom resolution separately.
- Low-data plans must not be forced into expensive retests. Missing or inconclusive evidence triggers review, not automatic denial.
- No speed, uptime, coverage or game-ping guarantees are promised.

## 9. Verified vs unverified

| Item | Status |
|---|---|
| Loopback probe sequence, budgets, cancellation, timeout, error handling | Verified by unit tests with a real local HTTP server and Worker tests against workerd |
| Server gating and forced labels | Verified by Worker integration tests |
| Browser local probe and label | Verified by Playwright E2E on loopback (Chromium desktop + mobile emulation) |
| Real internet measurement accuracy | **Not verified; disabled.** No authorized endpoint exists |
| Real-device performance (Wi-Fi, LTE/5G, router, ISP) | Not tested; no real beta exists |
| Measurement from a phone on LAN | Not possible by design: dev server binds to `127.0.0.1`, and probe gating requires loopback host |
