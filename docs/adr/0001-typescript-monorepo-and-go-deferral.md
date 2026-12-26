# ADR 0001 - TypeScript-first npm-workspaces monorepo; Go deferred

- Status: Accepted
- Date: 2026-12-26
- Decision owner: engineering (foundation)

## Context

NetFix MY needs a browser UI, a Worker API, shared pricing/date/schema code and pure diagnostic rules. The starter used dependency-free JavaScript modules. The master spec requires React + TypeScript + Vite + Hono on Cloudflare Workers, allows Go only where measurable value justifies it, and forbids adding Go containers just to complete Phase 1.

## Decision

- Use npm workspaces with explicit packages:
  - `apps/web` - React 19, TypeScript, Vite 8, Tailwind CSS v4.
  - `apps/edge-api` - Hono 4 on Cloudflare Workers.
  - `packages/shared` - constants, product/price data, tax placeholder math, Malaysia calendar-month dates, Zod schemas, knowledge schemas.
  - `packages/diagnostic-rules` - pure deterministic engine and fail-closed eligibility.
  - `packages/measurement` - budgets, HTTP probe, dormant authorized adapter contract, test-only fixtures.
- Pin exact dependency versions and commit `package-lock.json`.
- No Go service, companion or container in Phase 0/1. Re-evaluate only if a later phase shows a concrete measurement, cost or safety benefit that TypeScript on Workers or an approved measurement endpoint cannot provide.

## Consequences

- Shared types and schemas are imported by both UI and Worker; casing and validation drift is reduced.
- npm workspaces avoid extra package-manager or build-orchestrator tooling.
- Pure packages are unit-testable without a browser or Cloudflare account.
- The measurement probe logic in `packages/measurement` runs in browsers; it is not a substitute for an independently operated measurement endpoint.
- Any future Go component needs its own ADR, cost analysis and tests (`gofmt`, `go vet`, `go test`).
