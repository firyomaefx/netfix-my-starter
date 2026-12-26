# ADR 0003 - Fail-closed measurement: separated local loopback probe and dormant authorized adapter

- Status: Accepted
- Date: 2026-12-26
- Decision owner: engineering + product safety

## Context

The product must never invent speed results or present loopback figures as internet performance. Phase 1 asks for real browser measurement when an authorized endpoint exists, and a clearly labelled local/fixture path otherwise. No commercial measurement endpoint permission, cost or capacity agreement exists.

## Decision

1. **Two explicit scopes.** A measurement is either `local-development` or `authorized-internet`. Provenance is assigned by the server: local browser uploads are stored as `browser_reported`; the client cannot send a provenance field.
2. **Local probe requires two independent conditions.** The Worker serves `/api/measure/*` and accepts local result submissions only when the `LOCAL_MEASUREMENTS` binding is exactly `"true"` **and** the request hostname is `127.0.0.1`, `localhost`, `::1` or `[::1]`. A deployed host with the flag set is still refused.
3. **Local evidence is always labelled.** Stored results get server-added flags `local_host_only` and `not_internet_performance`; scope is forced to `local-development`. The UI shows "Local development probe only" / "Local loopback - not internet performance" and warns that values depend on this computer.
4. **Rules do not use non-internet evidence for findings.** Loopback results, fixtures and incomplete authorized results produce only measurement-quality findings (`MEAS-001`..`MEAS-004`) and never unlock payment eligibility.
5. **Authorized internet measurement is disabled.** The API rejects `authorized-internet` submissions with `403 authorized_internet_measurement_unavailable`. Health reports `internetMeasurementEnabled: false`, `authorizedEndpointConfigured: false`, `scope: "disabled"` or `"local-development"`. `MEASUREMENT_MODE` is informational and cannot enable it.
6. **Synthetic fixtures are test-only.** `packages/measurement/src/fixtures.ts` marks fixture results synthetic; the rules engine treats them as `local_development_only` even if relabelled authorized. Fixtures are never served by production routes.
7. **Dormant adapter contract.** `packages/measurement` contains descriptor validation and a test-covered `http-authorized-v1` adapter contract. It is not wired to any route or UI and is not evidence of a real endpoint.

## Consequences

- Owner, tester and reviewer can run the complete vertical slice with zero external dependencies and zero false performance claims.
- Enabling real internet measurement requires code changes (server-side adapter integration, route/config, provenance assignment, updated schemas/tests, UI labels) and owner approval of an authorized endpoint. It is not a flag flip.
- A future authorized adapter must pass the checklist in `docs/MEASUREMENT_PROTOCOL.md`; local probes remain loopback-only and can never be promoted to internet evidence.
