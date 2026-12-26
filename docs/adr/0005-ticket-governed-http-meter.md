# ADR 0005 - Ticket-governed adaptive HTTP meter on own endpoints

- Status: Accepted for local implementation; hosted enablement requires owner approval
- Date: 2026-12-26
- Decision owner: engineering, with product safety constraints

## Context

Phase 1's loopback probe (`http-loopback-v1`) was fixed-size, single-sample and unauthenticated. It could not enforce adaptive profile budgets or accumulate reliable per-session evidence for later before/after comparison. No third-party measurement provider or hosted endpoint is authorized. Research in [`docs/MEASUREMENT_INFRASTRUCTURE.md`](../MEASUREMENT_INFRASTRUCTURE.md) compared own Cloudflare endpoints, LibreSpeed, `@cloudflare/speedtest`, M-Lab and Ookla.

## Decision

1. Add **`http-meter-v2`** (`http-meter-2.0.0`), an adaptive browser HTTP meter, on our own Worker endpoints. No third-party SDK or endpoint is installed or contacted.
2. Define eight versioned profiles in `packages/measurement/src/profiles.ts` covering the master-spec table: quick, free, advanced, full 5G, home Wi-Fi, 4G/5G broadband, gaming latency and short stability. Large profiles require `explicitConsent: true` on ticket issuance.
3. Issue **one-use capability tickets** per profile via `POST /api/v1/diagnostic-sessions/:id/measurement-tickets`. A ticket stores only a SHA-256 token hash, hard byte/request/timeout limits, scope, provider, expiry and counters. The token is returned once.
4. Enforce accounting server-side with conditional atomic D1 updates. Ping reserves a fixed allowance; download reserves requested bytes before serving; upload reserves declared bytes before reading and charges rejected/truncated attempts. Completed tickets refuse further meter requests with `409 ticket_already_used`.
5. Store results through ticket-governed `test-results`. The server validates ticket ownership, profile/version/budget/scope, revisits the ledger, recomputes confidence and quality flags, always stores `packetLossPercent: null`, and always sets `provenance: 'browser_reported'`. A separate server observation snapshot is stored; it is not presented as independent endpoint measurement.
6. Local development keeps the existing dual gate: tickets and meter routes work only with loopback host and `LOCAL_MEASUREMENTS=true`. Local results keep `local-development` scope and forced labels, and deterministic rules still ignore them for internet findings and payment eligibility.
7. Internet runtime stays disabled by default. A deployed environment can enable it only with three explicit settings and an exact HTTPS origin match (`MEASUREMENT_INTERNET_ENABLED=true`, valid `MEASUREMENT_PROVIDER_ID`, bare `MEASUREMENT_ENDPOINT_ORIGIN` equal to the request origin). No hosted environment is configured or approved. Enabling staging is a deliberate owner decision with privacy and cost review.
8. The legacy `http-loopback-v1` routes, schemas and tests remain for compatibility. The local UI begins using `http-meter-v2` on `mobile_quick_health`; larger profiles are not exposed in the UI yet.

## Consequences

- Budgets, retries, replay protection and confidence labels are enforceable and testable before any paid resource or real internet traffic exists.
- Real internet measurement still requires an owner-approved staging deployment, updated privacy notice and validation against controlled connections. Code presence is not validation.
- The meter measures browser-to-edge HTTP performance, not full line capacity, in-game ping, Wi-Fi signal or packet loss. Confidence and flags communicate those limits.
- If hosted validation fails, the engine can be replaced or compared with `@cloudflare/speedtest` against our own targets without changing the ticket/profile boundary.
