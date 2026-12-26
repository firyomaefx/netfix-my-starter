# Measurement protocol (Phase 1)

Status: **local loopback measurement implemented with two methods; authorized internet measurement remains disabled and unvalidated.** No number produced by the local path is a claim of ISP or internet performance.

Related: [ADR 0003](adr/0003-measurement-gating-and-loopback-probes.md), [ADR 0005](adr/0005-ticket-governed-http-meter.md), [`MEASUREMENT_INFRASTRUCTURE.md`](MEASUREMENT_INFRASTRUCTURE.md), [`API.md`](API.md), [`SECURITY.md`](SECURITY.md), master spec sections 5.1-5.2.

## 1. Principles

1. **No invented numbers.** Metrics come from real HTTP transactions or remain `null`. Failures, cancellation, timeouts and hidden tabs produce incomplete or inconclusive results with honest labels.
2. **Scope and provenance are explicit.** Every stored result has `scope`, `provenance`, `method`, `adapterVersion` and `quality.flags`.
3. **The server labels evidence, not the browser.** The client cannot set `provenance`; Zod strips it, and storage uses server logic. The server also recomputes throughput confidence, forces local-only labels and can only downgrade what the profile permits.
4. **Local loopback is never internet performance.** It is a development smoke path only. Deterministic rules ignore it for internet findings and payment eligibility.
5. **No silent third-party traffic.** There is no speedtest SDK, public endpoint, analytics or telemetry. The web app talks only to its own origin.
6. **Budgets are server-enforced.** For `http-meter-v2` the browser receives a one-use ticket with hard byte, request and time limits. The server ledger is authoritative.

## 2. Scopes, methods and provenance

| Scope | Method | Adapter version | Status | What it measures |
|---|---|---|---|---|
| `local-development` | `http-loopback-v1` | `http-probe-1.0.0` | Legacy, loopback only; API/tests retained | Five round trips and 1 MiB down/up between browser and local dev server on the same computer. |
| `local-development` | `http-meter-v2` | `http-meter-2.0.0` | Active locally; used by local UI quick profile | Ticket-governed adaptive samples between browser and local Worker on the same computer. |
| `authorized-internet` | `http-meter-v2` | `http-meter-2.0.0` | **Disabled unless owner configures an approved endpoint; not validated** | Intended same protocol against the configured HTTPS origin. No hosted endpoint exists. |
| `authorized-internet` | `http-authorized-v1` | `http-probe-1.0.0` | Dormant descriptor contract only | Not wired or accepted by the API. |

| Provenance | Meaning |
|---|---|
| `browser_reported` | Figures were computed in the customer's browser and reported to the server. Applies to every accepted result today, including ticket-governed ones. Not independent server timing. |
| `measurement_endpoint_observed` | Reserved for results an independent endpoint itself measures and reports. Not produced by this code. Ticket `serverObservation` records what our own endpoint served/reserved, not an independently observed speed. |

`serverObservation` is stored alongside a ticket-governed result. It records ticket ID, profile/version, provider, endpoint origin, download/upload bytes and request counts from the D1 ledger, ping count, first/last request timestamps and completion time. It is evidence of what our endpoint observed, not proof that the browser's timing is accurate.

A browser-only identity or self-reported measurement is **not proof** of a physical device, link quality or internet performance.

## 3. Legacy active local probe (`http-loopback-v1`)

Code: `packages/measurement/src/{budgets.ts,http-probe.ts}`; routes `/api/measure/{ping,download,upload}`. Retained for compatibility and regression tests; the local UI now uses `http-meter-v2`.

- Five `GET /api/measure/ping` round trips, one 1 MiB random download (`GET /api/measure/download?bytes=1048576`) and one 1 MiB random upload (`POST /api/measure/upload`), all `no-store`.
- 30,000 ms timeout, caller cancellation, fixed total budget 2,162,688 bytes including a 65,536-byte overhead allowance.
- Median idle HTTP RTT and median absolute successive difference; download/upload Mbps from the single sample; loaded latency `null`; packet loss not measured.
- Server-forced flags `local_host_only`, `not_internet_performance` come first. Client flags are appended and capped at 12 total.
- Local result submission is JSON `test-results` without ticket fields. The server checks the 16 KiB body cap, dual gate, adapter, quality and 32 MiB ceiling.

## 4. Ticket-governed adaptive meter (`http-meter-v2`)

Code: `packages/measurement/src/{profiles.ts,meter.ts}`, `apps/edge-api/src/{meter.ts,app.ts,http.ts}`, migration `migrations/0002_measurement_tickets.sql`.

### 4.1 Versioned profiles

All byte sizes are decimal (1 MB = 1,000,000 bytes). Profiles are frozen in `MEASUREMENT_PROFILES` and snapshot limits are hard-coded into each ticket. Master-spec ranges are engineering envelopes; the ticket's `budgetBytes` is the amount shown to the user and never exceeds the profile maximum.

| Profile ID | Mode | Spec range (MB) | Ticket budget (bytes) | Download payload + ping reserve (bytes) | Upload payload (bytes) | Ping / down / up requests | Max single down / up (bytes) | Ticket TTL | Consent | Max confidence |
|---|---|---|---|---|---|---|---|---|---|---|
| `mobile_quick_health` | throughput | 2-5 | 4,251,280 | 3,001,280 | 1,250,000 | 5 / 5 / 5 | 2,000,000 / 1,000,000 | 180 s | standard | low |
| `mobile_free_diagnosis` | throughput | 10-20 | 18,005,120 | 11,005,120 | 7,000,000 | 20 / 9 / 9 | 5,000,000 / 3,500,000 | 180 s | standard | medium |
| `mobile_advanced_diagnosis` | throughput | 50-100 | 90,006,656 | 55,006,656 | 35,000,000 | 26 / 13 / 13 | 20,000,000 /12,000,000 | 180 s | **explicit** | high |
| `mobile_full_5g` | throughput | 100-300 | 280,008,192 | 180,008,192 | 100,000,000 | 32 / 17 / 17 | 60,000,000 / 30,000,000 | 240 s | **explicit** | high |
| `home_wifi` | throughput | 50-200 | 160,006,656 | 100,006,656 | 60,000,000 | 26 / 13 / 13 | 30,000,000 / 15,000,000 | 210 s | **explicit** | high |
| `broadband_4g5g` | throughput | 50-200 | 150,006,656 | 100,006,656 | 50,000,000 | 26 / 13 / 13 | 25,000,000 / 12,000,000 | 210 s | **explicit** | high |
| `gaming_latency` | gaming | not in table; 8-15 MB design | 12,008,192 | 8,008,192 | 4,000,000 | 32 / 7 / 5 | 4,000,000 / 2,000,000 | 180 s | standard | medium |
| `stability_short` | stability | 1-5 | 1,000,000 | 30,720 | 0 | 120 / 0 / 0 | 0 / 0 | 240 s | standard | none |

Notes:

- Download allowance includes a fixed **256 bytes per ping request** reserve; actual ping JSON responses are smaller (roughly 50-110 bytes). Requests are counted separately from bytes.
- Request allowances include planned samples, retry allowance and one extra request; the ledger still stops at whatever limit is reached first.
- `stability_short` reserves only 120 tiny ping responses (~30 KB worst case) but its ticket budget is floored at the spec-range minimum of 1 MB for a truthful conservative display. Reported bytes used are far lower.
- `gaming_latency` labels results `gaming_endpoint_latency_proxy_only` and `not_in_game_latency`; it does not measure in-game ping.
- `mobile_full_5g` is capped at 300 MB by the spec ceiling; do not describe it as unlimited or multi-gigabit validated.
- Explicit-consent profiles are refused with `400 explicit_consent_required` unless the ticket request carries `explicitConsent: true`. The UI must show the data cost before sending that flag. No UI for these profiles exists yet.

### 4.2 Ticket issuance and ledger

`POST /api/v1/diagnostic-sessions/:id/measurement-tickets` with Bearer session token and body `{ "profileId": "...", "explicitConsent": false }`.

- Rate limit: 12 ticket requests per 10 minutes per coarse client key. Session writes keep their own limits.
- Session cap: at most **24 tickets**. Cumulative issued budgets (`max_download_bytes + max_upload_bytes`) must stay within **500,000,000 bytes**. These are abuse/budget guards, not billing.
- Token: `nfx_tkt_` plus 43 base64url characters of CSPRNG output. Returned once in the 201 response. D1 stores only its SHA-256 hex hash. Treat it as a one-use capability credential; do not log it.
- Ticket fields include `id`, `scope`, `providerId`, `profileId`, `profileVersion`, `method`, `adapterVersion`, `issuedAt`, `expiresAt`, `limits` and `endpoints` derived from the current origin.
- Scope/provider come from `resolveMeasurementRuntime`: local mode requires `LOCAL_MEASUREMENTS=true` and a loopback request; internet mode requires all three explicit internet settings and an exact HTTPS origin match. `MEASUREMENT_MODE` is informational only.
- Status transitions: `active` → `completed` on accepted result; `active` → `expired` when an expired ticket is presented or opportunistically at issuance; `cancelled` is reserved in schema but no cancel endpoint exists yet. A ticket whose run is cancelled client-side remains active until expiry but cannot be reused after a result is accepted.

### 4.3 Ticket-authenticated endpoints

All three require header `x-netfix-ticket: nfx_tkt_...` and return `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-NetFix-Scope`. Missing/malformed header → `401 ticket_required`; unknown/wrong hash → `403 ticket_invalid`; expired → `403 ticket_expired`; completed → `409 ticket_already_used`; counters exceeded → `403 ticket_allowance_exhausted`.

| Endpoint | Server behavior |
|---|---|
| `GET /api/measure/v1/ping?n=<id>&nonce=<nonce>` | Atomically reserves one ping request and 256 bytes of download allowance. Returns small JSON `{ ok: true, n, t }`. |
| `GET /api/measure/v1/download?bytes=N` | Validates `N` positive integer within ticket's per-request max. Atomically reserves `N` download bytes and one request, then streams `N` CSPRNG random bytes with `application/octet-stream`, exact `Content-Length`. |
| `POST /api/measure/v1/upload?bytes=N` | Requires `Content-Type: application/octet-stream`; validates `N` against per-request max. Reserves `N` upload bytes and one request **before** reading. Streams through a capped counter: more than `N` received → `413 payload_too_large`; fewer → `400 upload_incomplete` with declared/received counts; exact → `200 { ok, bytes, scope }`. Reservations on failed attempts remain consumed. |

Reservation is one conditional SQL `UPDATE` guarded by `status = 'active'`, `expires_at > now`, and all count/byte checks. Concurrent requests that together would exceed an allowance cannot both succeed. Upload bodies are never buffered whole by our handler.

### 4.4 Client algorithm (`runHttpMeter`)

1. Start a profile-timeout `AbortController` (45-180 s by profile) linked to the caller's signal. Abort immediately when already cancelled.
2. **Idle latency:** sequential pings up to `latency.idleSamples` (5-12 depending on profile; zero for stability).
3. **Download samples** then **upload samples** (throughput/gaming profiles):
   - Initial size and adaptive growth toward `targetSampleMs`, bounded by initial/min/max sample bytes and remaining budget.
   - Before each sample, reserve enough budget for the minimum size of every later planned sample, so early growth cannot starve later samples.
   - Retry at most once (`maxRetriesPerSample = 1`) only for retryable transport/read failures and only if a second allocation fits; retries increment interruption count and set `retry_used`. Budget is charged per attempt.
   - While a sample transfers, run up to the allotted number of loaded pings concurrently, spaced by `loadedProbeIntervalMs` (25 ms). Loaded pings count toward ping requests and ping reserve.
   - Throughput for a direction = total successful payload bytes ÷ total elapsed time of successful samples × 8 / 1000, converted to **decimal Mbps**, rounded to 2 decimals. Failed attempts do not contribute bytes or elapsed time to the rate. This is an aggregate estimate, not a per-sample average or a guaranteed maximum.
   - A direction stops early when remaining payload budget is below minimum sample size or request cap is reached; flags include `budget_exhausted_before_planned_samples` and/or `request_limit_reached`.
4. **Stability mode:** bounded foreground loop up to `maxProbes` (120) at ~1,000 ms spacing, deadline 120,000 ms. Hidden tab or visibility unknown? Only explicit `hidden` is treated as inconclusive; default visibility is `visible`. Three consecutive failures stop the run. Hidden tab sets `background_or_tab_hidden_inconclusive`, `inconclusive: true`, and does not blame the network.
5. Final result always includes `method/http-meter-v2`, `adapterVersion/http-meter-2.0.0`, ticket/profile identifiers, timestamps, elapsed ms, bytes attempted/observed locally, `packetLossPercent: null` and stable error codes (never response bodies or tokens).

Completion requires all planned idle pings, all planned download and upload samples, no budget limit, and at least one loaded RTT per direction when loaded probing is planned. Otherwise `complete: false` with the relevant flags. A run with no successful throughput sample reports `null`, never zero or an estimate.

### 4.5 Metrics, formulas and labels

- **Idle HTTP RTT:** median of idle ping round-trip times (ms), 2 decimals.
- **HTTP variation:** median of absolute successive differences of idle RTT samples (ms), 2 decimals. This is a simple jitter proxy, not ICMP jitter.
- **Loaded RTT:** median of pings during download and upload load combined (`loadedRttMs`), plus separate medians `loadedDownloadRttMs`, `loadedUploadRttMs`, and `loadedRttSampleCount`.
- **Packet loss:** always `null`; flag `packet_loss_not_measured` always added. HTTP failures are never reported as packet loss.
- **Throughput confidence** (`none`/`low`/`medium`/`high`) is recomputed on the server from the profile cap, completeness, sample counts, reported bytes and budget flags:
  - incomplete or only one direction → at most `low`;
  - a direction is `low` if under 2 samples, under 1 MB, or budget-limited; `high` needs at least 3 samples and at least 8 MB and no budget limit; otherwise `medium`;
  - final confidence = lowest of both directions and the profile's `maxConfidence`. The client's claimed confidence is ignored.
- **Server quality flags:** local scope adds `local_host_only` and `not_internet_performance`; incomplete adds `incomplete`; hidden-tab adds `inconclusive`; profile flags are always added; a throughput value below high confidence adds `throughput_estimate_not_max_speed`; then de-duplicated client/profile flags, capped at 12.
- **Server observation:** ledger byte totals, request counts, first/last request time and completion time as described in section 2.

### 4.6 Result acceptance (`POST .../test-results` with `method: http-meter-v2`)

The Worker's `submitMeterResult` requires `ticketId`, `profileId`, `profileVersion`; adapter must be `http-meter-2.0.0`. It verifies in order: ticket exists, belongs to the session; runtime is available and matches ticket scope/provider; ticket active/unexpired; scope, profile/version, adapter and budget snapshot match the ticket; profile snapshot still matches server table; quality is internally consistent; complete results have the required metrics/samples (stability needs ≥3 latency samples and no throughput); reported bytes do not exceed ledger and sum within budget; throughput values require observed bytes; loaded latency count and value agree; stability forbids throughput; client timestamps are within plausible bounds (finished ≥ started, duration ≤ 15 min, not far in future/past). Failures return 400/403 with a specific code and **do not burn the ticket**. An honest incomplete/cancelled/timed-out result is accepted once and stored with low confidence and incomplete flags.

Completion uses a conditional update (`status = 'active'` → `completed`) so only one of two concurrent submissions wins; the loser receives `409 ticket_already_used`. The result insert and ticket completion run together; the stored snapshot is re-read after the claim to include any concurrent reservation.

## 5. How rules treat evidence

Implemented in `packages/diagnostic-rules/src/engine.ts`:

- **No measurement** → `no_measurement`, finding `MEAS-001`, payment ineligible.
- **Local-development measurement** (either method) → `local_development_only`, measurement-quality findings only, never payment-eligible.
- **Synthetic fixture** → non-evidence even if relabelled authorized.
- **Incomplete authorized** → `internet_incomplete`, no invented faults.
- **Complete non-fixture authorized with real metrics** → threshold rules may run. No authorized measurement can currently be submitted through the live API.

Payment eligibility stays fail-closed regardless: checkout is hard-coded closed and `knowledge/fixes.json` is empty.

## 6. Why authorized internet measurement is still disabled

- No endpoint has been approved, funded or deployed; no commercial hosted service terms were accepted.
- The engine and runtime gate are implemented and unit/Worker tested, but only synthetic doubles and loopback were exercised. There has been no real internet measurement, no controlled-bandwidth validation and no mobile network test.
- Enabling requires owner approval of hosting/staging costs, privacy notice update and real validation. Step-by-step gates are in [`MEASUREMENT_INFRASTRUCTURE.md`](MEASUREMENT_INFRASTRUCTURE.md) section 5.

## 7. Before/after comparison and seven-day guarantee

Not implemented. Planned policy (master spec 5.4 and 12) will require comparable endpoint, device, location, connection, mode and method; versioned profile IDs; robust summaries (median and variation, not single samples); and confounder detection for time, network changes, Wi-Fi/Ethernet changes and incomplete runs. Outcomes will distinguish `improved`, `no_meaningful_improvement`, `inconclusive`, `regressed` and `external_issue`. Missing or inconclusive evidence triggers review, not automatic denial. No speed or uptime guarantee is promised.

## 8. Verified vs unverified

| Item | Status |
|---|---|
| Profile table consistency, budget envelopes, consent flags | Verified by `tests/unit/meter.test.ts` |
| Meter algorithm with synthetic network doubles (quick, free loaded latency, partial budget, cancellation, timeout, retry, stability hidden/visible 120 probes) | Verified by unit tests |
| Ticket issuance, gate combinations, hashing, rate/session/cumulative limits | Verified by `tests/workers/meter.test.ts` in workerd + D1 |
| Ticket endpoint byte/request accounting, concurrency, expiry, replay, concurrent submission, tampered submissions | Verified by Worker tests |
| Local UI quick profile over loopback | Verified by Playwright E2E on Chromium desktop + Pixel 7 emulation (emulation is not a physical phone) |
| Authorized HTTPS origin plumbing in-process | Verified by Worker test only (no network contacted) |
| Real internet measurement accuracy, capacity, cost, Malaysia routing | **Not verified; disabled** |
| Real-device Wi-Fi / 4G / 5G / router tests | Not performed |
| Stability on a real browser tab, background throttling on real phones | Unit-tested with fake clock/visibility only |
| Packet loss measurement | Not implemented; field forced `null` |
