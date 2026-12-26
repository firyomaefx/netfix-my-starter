# Measurement infrastructure research and decision

Last reviewed: **2026-12-26**. Status: **local implementation only; no hosted measurement endpoint is authorized, funded or enabled.** Prices, limits and terms are a snapshot of public documentation on that date. They can change and are not legal advice.

Related: [ADR 0005](adr/0005-ticket-governed-http-meter.md), [`MEASUREMENT_PROTOCOL.md`](MEASUREMENT_PROTOCOL.md), [`API.md`](API.md), [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md), master spec sections 5.1-5.2 and 8.

## 1. What the product needs

The measurement layer must produce real, bounded browser measurements without inventing numbers or shipping customer traffic to an unapproved service.

| Requirement | Engineering consequence |
|---|---|
| Seven named profiles with different data envelopes (master spec 5.2) | Server-versioned profile table, not free-form client parameters. |
| Explicit consent for large profiles | Server refuses those profiles unless `explicitConsent: true`; UI must show cost first. |
| Hard data and request limits | One-use ticket with per-direction bytes, request counts, per-request maxima and expiry, enforced atomically in D1. |
| Idle and loaded latency, variation, sample counts | HTTP round trips before and during download/upload load; separate loaded medians per direction. |
| Packet loss only when actually measured | HTTP timing always stores `packetLossPercent: null` with `packet_loss_not_measured`. A truthful loss test would need WebRTC/TURN or similar, which is not implemented. |
| No fake maximum-speed claims | Small or partial transfers are labelled `throughput_estimate_not_max_speed` and low confidence. Only full adaptive runs can claim high confidence. |
| Cancellation, timeouts, retries, recovery | Client aborts promptly; failed attempts consume budget; incomplete runs keep only honestly measured values. |
| Stability without background drain | Bounded foreground probes, visibility checks, inconclusive when hidden; never scheduled in the background. |
| Before/after comparability | Versioned profiles, endpoint ID, method/adapter version, timestamps, quality flags and server observation are stored for later comparison. |
| No third-party lock-in or silent telemetry | Own-origin endpoints are the default design; third-party services require explicit review and approval. |

## 2. Options evaluated

### A. Own Cloudflare Worker measurement endpoints (recommended)

A same-origin Hono/Worker service on the same Cloudflare account as the app and D1. The new `http-meter-v2` engine (`http-meter-2.0.0`) already implements the browser half against `/api/measure/v1/*`.

- **Licence / permission:** our own code; Cloudflare Workers and D1 are used under Cloudflare's customer terms. No third-party speed-test endpoint is contacted.
- **Metrics:** download/upload throughput estimates, idle HTTP RTT and variation, loaded HTTP RTT (median per direction), sample counts, interruption count, confidence and flags. Packet loss is not measured unless a separate TURN design is approved and built.
- **Malaysia reach:** Cloudflare's official network page lists data-center locations in **Kuala Lumpur, MY** and **Kuching, MY** (accessed 2026-12-26). Anycast usually routes a user to a nearby location, but the actual `request.cf.colo` can vary and must be recorded rather than assumed. This measures browser-to-Cloudflare-edge, not to an arbitrary game server or the ISP's internal network.
- **Infrastructure feasibility:** Cloudflare Workers has no fixed wall-clock limit for ordinary HTTP request handling; billing is requests and CPU time while waiting on I/O does not consume CPU. D1 enforces the ticket ledger. Responses can stream bytes.
- **Practical limits:**
  - Incoming request bodies on a Free/Pro zone are capped at **100 MB** (Business 200 MB, Enterprise higher by config). Our largest single upload sample is **30 MB**, inside the Free/Pro limit, but this must be rechecked before enabling.
  - Workers Free permits 100,000 requests/day and 10 ms CPU/invocation; paid plans raise CPU and remove the daily request cap. Streaming random bytes can be CPU-sensitive and must be load-tested before any capacity claim.
  - Workers pricing lists no per-GB charge for ordinary Worker responses. Do not treat that as a contractual bandwidth guarantee; confirm with Cloudflare before high-volume use.
  - Our upload endpoint reads and discards bytes without buffering the full body, and uploads are charged before reading. This bounds memory, not ISP data cost to the user.
- **Cost shape (verified 2026-12-26):** Workers Paid starts at **$5/month** with 10 million requests included, then **$0.30 per million** requests; 30 million CPU ms included, then **$0.02 per million CPU ms**. D1 Free allows 5 million rows read/day and 100,000 rows written/day; Paid includes 25 billion reads and 50 million writes per month. Exact cost depends on actual request counts and CPU per request; no paid plan or resource has been purchased. Example from Cloudflare's own pricing page: 15 million requests at 7 ms average CPU would be **$8.00/month** (subscription + overage).
- **Strengths:** one deploy boundary, no third-party data flow, server owns limits and evidence labels, profiles are versioned in our repository, D1 gives auditable per-ticket accounting.
- **Weaknesses / open work:** still `browser_reported` for throughput numbers (the server observes bytes reserved/served, not client-side elapsed timing); needs real load/latency validation; no packet-loss measurement; no independent third-party reference; Cloudflare dependency.

### B. Self-hosted LibreSpeed (separate server, not chosen now)

LibreSpeed is an open-source speed-test project with a browser frontend and server backends (PHP, Go, Rust, Node.js listed in its README). Its licence is **LGPLv3** for the repository code.

- **Permission:** self-hosting avoids a hosted third-party endpoint, but LGPL obligations for modified/distributed code need legal review; hosting a server in Malaysia or nearby would be a new paid resource.
- **Malaysia reach:** depends entirely on where we rent the VPS; no existing Malaysian footprint owned by this project.
- **Cost:** VPS/monthly bandwidth charges are unknown until a provider is selected and quoted. Data transfer for 100-300 MB tests is material on metered VPS plans.
- **Fit:** useful later as an independent comparison target or separate backend. Integrating its protocol would duplicate the ticket/budget ledger we already built, and the LGPL backend would add a non-Worker runtime. Not selected for the first authorized endpoint.

### C. Cloudflare `@cloudflare/speedtest` SDK or hosted `speed.cloudflare.com`

- **SDK licence:** npm `@cloudflare/speedtest` latest is **1.17.0**, licence **MIT**. It supports configurable `measurementTargets`, download/upload paths, scheduled measurements and optional TURN-based packet loss.
- **Hosted endpoint:** the README describes it as the engine behind `https://speed.cloudflare.com`. An MIT client licence does **not** grant a commercial right to send customer traffic to Cloudflare's hosted speed-test service. No such permission or terms review exists.
- **Metrics:** mature multi-sample throughput, latency and optional TURN packet-loss testing. Packet loss requires a configured TURN server; default endpoints are `speed.cloudflare.com`.
- **Malaysia reach:** Cloudflare edge is well placed in Malaysia (see A), but the hosted speedtest service's capacity, rate limits and commercial terms are not documented for our use.
- **Cost:** client SDK is free; hosted use, TURN and capacity are separate questions. Cloudflare Realtime TURN documentation lists **$0.05 per real-time GB outbound** when not used with the Realtime SFU (accessed 2026-12-26). TURN is not configured or enabled here.
- **Decision:** keep as a reference implementation to learn from and a possible future option only if Cloudflare confirms written permission for the hosted endpoint. We did not install the SDK; our engine is smaller and built around the server-side ticket ledger.

### D. M-Lab (NDT and other hosted tests)

- **Permission:** the M-Lab Acceptable Use Policy (last updated 15 July 2025) requires compliance with its platform policies. It states that integration developers with commercial applications must contribute through financial sponsorship or in-kind contributions, and that offering compensation or incentives to run a test is prohibited. Commercial use is therefore not automatic and requires contacting M-Lab.
- **Data/privacy:** M-Lab publishes raw measurement data including client IP addresses as part of its open-data model. That conflicts with data-minimisation goals unless separately assessed and disclosed.
- **Malaysia reach:** depends on M-Lab's measurement sites and routing; no guarantee of a Malaysian site near a given user. Not verified for this product.
- **Cost:** no advertised per-test fee, but commercial sponsorship/contribution is a business commitment; engineering integration (WebSocket/NDT protocol) is additional.
- **Decision:** rejected for now. Not suitable for a commercial diagnostic product without a sponsorship/capacity agreement and privacy review.

### E. Ookla Speedtest (commercial)

- **Permission:** proprietary commercial service; public consumer pages do not grant API or embedded use. Commercial terms require contacting Ookla.
- **Fit / cost:** unknown until quoted; vendor lock-in and third-party traffic disclosure. No public self-serve developer licence was verified on 2026-12-26.
- **Decision:** rejected for now; revisit only with a commercial agreement approved by the owner.

### F. Generic public speedtest servers (testmy.net, ISP-hosted tests, etc.)

No licence or API terms were verified. Many public endpoints prohibit automated or embedded use. Not evaluated further and not used.

## 3. Comparison matrix

| Option | Client/server licence | Commercial permission | Malaysian endpoint | Expected cost | Metrics available | Verdict |
|---|---|---|---|---|---|---|
| Own Cloudflare Worker + D1 tickets | Our code; Cloudflare customer terms | Under our Cloudflare account (not purchased yet) | Cloudflare lists Kuala Lumpur and Kuching locations | Workers Paid from $5/mo + overage; D1 free tier exists | HTTP throughput estimate, idle/loaded RTT, variation; no packet loss | **Recommended**, disabled until owner approves hosting |
| Self-hosted LibreSpeed | LGPLv3 code | Own infrastructure; legal review for LGPL | Only if we rent a Malaysian server | VPS + bandwidth, unknown | Throughput, latency, jitter; browser-based | Not first; possible comparison target |
| `@cloudflare/speedtest` SDK with own targets | MIT SDK | Own targets under our control | Same Cloudflare edge as A | Same as A if own endpoints | Mature throughput/latency; optional TURN loss | Alternative engine if our engine fails validation |
| Hosted `speed.cloudflare.com` | MIT client, hosted service separate | **Not granted** | Cloudflare edge | Not quoted | As implemented by Cloudflare | Rejected without written permission |
| M-Lab | Open data/platform AUP | Commercial apps must sponsor/contribute; contact required | Not guaranteed | Sponsorship/in-kind | NDT throughput, latency, loss indicators | Rejected for now |
| Ookla Speedtest | Proprietary | Contact sales only | Likely via provider network, not verified | Unknown | Commercial suite | Rejected for now |

## 4. Why the own-Worker design fits this codebase

1. **No second data processor.** Measurement traffic stays between the user's browser and the app's own origin. No third-party analytics, SDK or speedtest endpoint receives customer IP addresses or usage data.
2. **The server already holds the truth for budgets.** The atomic D1 ledger prevents a client from overspending its ticket. Client-supplied `budgetBytes`, profile or scope must match the issued ticket exactly, and reported bytes cannot exceed what the endpoint actually served or reserved.
3. **Evidence honesty is enforced server-side.** Confidence, local-only labels, packet-loss nulls and estimate warnings are recomputed by the Worker. Provenance stays `browser_reported` even in authorized scope because timing happens in the browser; server observation is stored as a separate snapshot (`serverObservation`), not mislabelled as independent endpoint observation.
4. **Incremental adoption.** The legacy `http-loopback-v1` probe remains for compatibility; the new local UI path uses `http-meter-v2` on the quick profile. Nothing about the hosted deployment is enabled by this work.
5. **Predictable future cost control.** Tickets, per-session 24-ticket cap, 500 MB cumulative session ceiling and per-client 12-per-10-minutes issuance limit exist before any real endpoint is exposed. Those limits will need review against real pilot data, but they are a concrete starting point.

## 5. Decision and staged enablement

**Decision (see ADR 0005):** implement a ticket-governed adaptive HTTP meter on our own Cloudflare Worker endpoints. Keep real internet measurement disabled until the owner approves the staging endpoint and its costs. Do not adopt a third-party hosted endpoint at this time.

### Stage 0 - done locally (2026-12-26)

- `http-meter-v2` / `http-meter-2.0.0` engine and eight versioned profiles.
- D1 migration `0002_measurement_tickets.sql`.
- Ticket issuance, atomic reservation, ticket-authenticated ping/download/upload routes and ticket-governed result submission.
- Local loopback UI uses the quick profile through a ticket. Internet remains disabled.
- Synthetic unit tests and in-process Worker integration tests only. **No real internet measurement has been taken.**

### Stage 1 - owner-approved staging endpoint (not started)

Owner must approve any paid Cloudflare plan, account usage, domain and data-processing terms first. Engineering then:

1. Deploy the same Worker to an owner-approved staging hostname and real D1 database through a reviewed deployment process.
2. Configure the three-part gate only on that environment:
   - `MEASUREMENT_INTERNET_ENABLED=true` (secret/encrypted environment value, never in committed config),
   - `MEASUREMENT_PROVIDER_ID` matching `^[a-z0-9][a-z0-9._-]{1,59}$`, e.g. `netfix-my-staging-edge`,
   - `MEASUREMENT_ENDPOINT_ORIGIN` set to the exact bare HTTPS origin of the deployed API, with no path, query or credentials.
3. Keep `MEASUREMENT_MODE` informational. Runtime enablement also requires the request's own origin to equal `MEASUREMENT_ENDPOINT_ORIGIN`.
4. Update consent/notice text and versions for real measurement, including what the server observes (IP in normal request logs, timestamps, byte counts, ticket IDs) and retention.
5. Run authorized staging tests on owned devices before exposing anything publicly.

### Stage 2 - validation before any performance claim (not started)

- Verify all eight profiles' actual byte use against the ticket ledger with browser network tooling.
- Measure at known low, medium and high bandwidths and with added latency/loss in a controlled lab; test Wi-Fi, 4G/5G router and mobile access on owned connections.
- Load-test the Worker: large concurrent downloads/uploads, CPU per byte streamed, request body limits, timeout behavior, rate limits and D1 contention.
- Confirm cancellation, hidden-tab stability, retry accounting and expiry on a real edge runtime.
- Compare against an authorized reference tool where available; record limitations and confidence calibration.
- Only after these results may docs state that real internet measurement is implemented and validated. Phase 1 remains partial until then.

### Stage 3 - production (explicit approval only)

Production enablement needs Phase 6 gates, privacy/legal approval, cost ceiling and an owner decision. It is not implied by this document or the code.

## 6. Cost and capacity controls

A fuller planning table is in [`MEASUREMENT_COST_MODEL.md`](MEASUREMENT_COST_MODEL.md). It includes 100/1,000/10,000/100,000-session estimates, the 3 MB quick-profile assumption and 100 MB full-profile sensitivity. Those estimates are not invoices or measured Cloudflare bills.


- No paid resource, Cloudflare account, hosted AI, domain or deployment was created for this milestone.
- Terraform still creates nothing by default. Any staging D1/Worker plan needs an owner-approved cost ceiling.
- Application-level limits already in code:
  - Ticket issuance: 12 per 10 minutes per coarse client key.
  - Session: 24 tickets maximum; cumulative issued ticket budgets (max download + max upload) at most 500,000,000 bytes.
  - Per ticket: profile-specific `downloadBytes`, `uploadBytes`, `budgetBytes`, request counts, per-request maximum and expiry (3 to 10 minutes).
  - Per upload: declared bytes must equal received bytes, must fit the per-request maximum and are charged before the body is read. Rejected/truncated attempts still consume their reservation.
  - Results: one-use completion, server-side byte and quality validation, replay returns `409 ticket_already_used`.
- Not yet present: account-level cost kill switch for Workers billing, global daily/monthly byte budget across sessions, anomaly alerting, IP-based tunnel abuse protection, load-shedding. These must be designed before public exposure. Cloudflare's own spending limits/spend management should also be configured at account level with owner approval.

## 7. Risks and limitations

| Risk | Current mitigation | Remaining work |
|---|---|---|
| Inflated or forged speed numbers from a modified client | Server caps accepted bytes by ledger, recomputes confidence, labels estimates; results remain `browser_reported` | No browser measurement can be fully trusted against a modified client; treat as user-reported evidence and never use as sole proof for payment. |
| User burns mobile data | Profile ranges, explicit consent flag server-side, pre-test budget display for local quick path | Explicit-consent UI for larger profiles, low-data warnings and operator guidance for real mobile users. |
| Abuse / DDoS / bandwidth cost | Tickets required, byte/request limits, rate limit, loopback-only local mode | Edge WAF/rate limiting, account-level spend caps, monitoring and incident runbook before public use. |
| Packet loss misreported | Field forced to `null`, flag always added | If loss is needed, design a separately consented WebRTC/TURN test; TURN may cost money. |
| High-speed links under-measured | Adaptive sample sizing up to profile maxima; confidence never claims maximum speed; estimate warning | Validate on >1 Gbps links; 5 MB quick profile is screening only. |
| Low-speed links look "failed" | Partial results allowed with low confidence and incomplete flags | Tune timeouts per profile using pilot data. |
| Stability misread as continuous monitoring | 120 s bounded foreground probe; hidden tab inconclusive; flags say brief/foreground | Longer studies are a separate feature with explicit consent and larger budget. |
| Cloudflare location varies | Record `endpointOrigin`, `providerId`, server observation timestamps; can also record `request.cf.colo` in future | Add colo/city to ticket/observation if approved; do not assume Kuala Lumpur. |
| Cross-border data transfer | Own Cloudflare account; same origin as app | Legal/privacy review before enabling any hosted environment. |
| D1 contention | Conditional atomic UPDATE for reservations and completion | Load-test concurrent runs; D1 writes per test are currently small but not benchmarked at scale. |

## 8. Cost scenarios and recommendation

The detailed 100/500/1,000/5,000/10,000/100,000-session model is in [`MEASUREMENT_COST_MODEL.md`](MEASUREMENT_COST_MODEL.md). It uses a 3 MB quick-profile target and 100 MB full-profile sensitivity. Those values are engineering assumptions, not invoices.

Primary recommendation: own Cloudflare Worker + D1 with `http-meter-v2` and authorized exact-origin configuration.

Fallback recommendation: an approved dedicated LibreSpeed-compatible or commercial endpoint that can provide separately verifiable server observations. It is not enabled until terms, cost and Malaysian routing are reviewed.

No self-hosted server, cloud endpoint or hosted SDK is enabled by this repository.

## 9. Sources (accessed 2026-12-26)

1. Cloudflare Workers pricing - https://developers.cloudflare.com/workers/platform/pricing/
2. Cloudflare Workers limits (CPU, subrequests, request body sizes) - https://developers.cloudflare.com/workers/platform/limits/
3. Cloudflare D1 pricing - https://developers.cloudflare.com/d1/platform/pricing/
4. Cloudflare D1 limits - https://developers.cloudflare.com/d1/platform/limits/
5. Cloudflare Durable Objects pricing - https://developers.cloudflare.com/durable-objects/platform/pricing/
6. Cloudflare R2 pricing (free tier, egress free) - https://developers.cloudflare.com/r2/pricing/
7. Cloudflare global network locations page (lists Kuala Lumpur, MY and Kuching, MY) - https://www.cloudflare.com/network/
8. Cloudflare Workers AI pricing (future optional AI; not enabled) - https://developers.cloudflare.com/workers-ai/platform/pricing/
9. Cloudflare Realtime TURN service documentation (pricing and TURN endpoints) - https://developers.cloudflare.com/realtime/turn/
10. `@cloudflare/speedtest` npm registry metadata (version 1.17.0, MIT) - https://registry.npmjs.org/@cloudflare/speedtest/latest
11. `@cloudflare/speedtest` README (targets, TURN packet-loss opt-in) - https://github.com/cloudflare/speedtest
12. LibreSpeed repository and README (LGPLv3, backends) - https://github.com/librespeed/speedtest
13. M-Lab Acceptable Use Policy (last updated 2025-07-15) - https://www.measurementlab.net/aup/
14. Ookla Speedtest About page (commercial service; no public developer licence terms verified) - https://www.speedtest.net/about

Prices are in USD as published by Cloudflare and exclude taxes. No quote, contract or spend commitment exists.
