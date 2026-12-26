# NetFix MY

NetFix MY is a Malaysian internet diagnostic web app. It gives a **free, evidence-based check** for mobile, home Wi-Fi and mobile broadband connections, and explains what the available evidence can and cannot prove.

> **Status: Phase 0 foundation + Phase 1 local vertical slice. Not a production service.**
> Checkout is closed, real internet measurement is disabled, and no paid or production Cloudflare resource exists.
> See [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) for the verified milestone record.

## What works today

- **Bilingual, mobile-first UI** (English / Bahasa Melayu) with a clear statement of prices, limits and data use.
- **Three products with fixed, tax-inclusive prices** shown in integer sen:
  - Mobile: **RM9.90** for six calendar months per licensed device.
  - Home Wi-Fi: **RM19.90** for six calendar months per licensed device.
  - Mobile broadband: **RM19.90** for six calendar months per licensed device.
  - Renewal is manual only. Prices are shown for information: **nothing is on sale yet**.
- **Free diagnostic wizard**: connection type, main symptom, provider/plan (an edge estimate is never auto-confirmed), optional device model/firmware, then explicit versioned consent.
- **Anonymous session** stored in local D1; the browser receives a one-time bearer token and keeps it in `sessionStorage` only.
- **Free guidance without any test**, or an optional **local development loopback probe** that is always labelled as *not internet performance*.
- **Deterministic, versioned rule engine** (`rules-1.0.0`) with honest missing-evidence states and a server-side payment eligibility gate that fails closed.
- **Hono edge API** on Cloudflare Workers with Zod validation, rate limits, body caps, same-origin checks and a fail-closed checkout kill switch.
- **Terraform skeleton** for D1/R2 with pinned provider `cloudflare/cloudflare 5.30.0`, separate development/staging/production roots and no resources enabled by default.
- **CI workflow** for type checks, knowledge validation, secret scan, unit/integration tests, build, browser E2E, dependency audit and Terraform format/validate. It never deploys.

## What is deliberately not available

| Area | Current state |
|---|---|
| Real internet speed/latency measurement | **Disabled.** No independently verified, authorized measurement endpoint exists. The API always rejects `authorized-internet` submissions. |
| Local development probe | Loopback only (`127.0.0.1`/`localhost`/`::1`) and only when `.dev.vars` sets `LOCAL_MEASUREMENTS=true`. Values describe only the path to the local dev server. |
| Payments / checkout | **Closed.** `/api/*` checkout, pay, payment and billing paths return `403 checkout_disabled`. Checkout cannot be enabled by an environment variable alone. |
| Accounts, verified email/phone, licensing, renewal | Not implemented (Phase 3). |
| Verified fixes / router automation / credential collection | Not implemented. `knowledge/fixes.json` is empty. NetFix never asks for a router password. |
| Photo OCR, automatic router detection, Workers AI | Not implemented. Device identity is manual/self-reported only. |
| PWA / offline mode | Not implemented. |
| Staging or production deployment | Not performed. No Cloudflare account, domain or paid resource has been created. |
| Go companion/service | Not started. No measurable need yet (see ADR 0001). |

## Quickstart

Prerequisites:

- Node.js **>= 22.19** (verified locally with Node 24.13.1) and npm (verified with npm 11.15.0).
- No Cloudflare account, API token or payment credentials are needed for local development.

```sh
npm ci
npm run dev
```

`npm run dev`:

1. creates `.dev.vars` from `.dev.vars.example` if missing (loopback-only local measurement enabled; checkout disabled),
2. applies D1 migrations locally with `cf d1 migrations apply 00000000-0000-4000-8000-000000000000 --local` (state under `.cloudflare/state`),
3. starts Vite + the Cloudflare Vite plugin on **http://127.0.0.1:5173**.

Open http://127.0.0.1:5173. The server binds to loopback only, so a phone on your LAN cannot reach it. Stop with `Ctrl+C`.

Then select **Free check** and follow the four steps. To read results without running a test, choose **Skip test and get guidance** (or **Get free guidance** when local measurements are disabled).

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Local Vite + Worker dev server on `127.0.0.1:5173` with local D1. |
| `npm run build` | Typecheck all workspaces, validate knowledge, scan for secrets, run unit + Worker tests, then production `vite build`. |
| `npm run build:app` | Production `vite build` only (outputs to `.cloudflare/output/`). |
| `npm run typecheck` | TypeScript checks for web, Worker and tooling configs. |
| `npm run validate:knowledge` | Validate `knowledge/*.json` against versioned Zod schemas. |
| `npm run scan:secrets` | High-signal secret scan over committed text files. |
| `npm run test:unit` | 5 Vitest files: pricing, Malaysian dates, tax placeholders, rules/eligibility, schemas, knowledge/security, probe math and adapters. |
| `npm run test:workers` | Worker integration tests in workerd with real local D1 migrations (24 tests). |
| `npm run test:e2e` | Playwright Chromium E2E on desktop and mobile viewports against the local dev server. |
| `npm run db:migrate:local` | Apply pending D1 migrations to local `.cloudflare/state`. |
| `npm run db:reset:local -- --yes` | Delete local `.cloudflare/state` and legacy `.wrangler/state` (never remote). |
| `npm run verify` | `npm run build` followed by `npm run test:e2e`. |

Playwright needs a matching browser once: `npx playwright install chromium`.

## Architecture

```
Browser (React 19 + TypeScript + Vite + Tailwind CSS v4)
   │  same-origin /api/v1/*  (bearer token in memory/sessionStorage)
   ▼
Cloudflare Worker (Hono 4) ── apps/edge-api
   ├─ validation (Zod schemas in packages/shared)
   ├─ deterministic rules + payment eligibility (packages/diagnostic-rules)
   ├─ measurement adapter contract (packages/measurement)
   ├─ D1: sessions, measurements, runs, rate-limit buckets
   └─ static assets built from apps/web
```

| Path | Contents |
|---|---|
| `apps/web` | React UI: home, 4-step wizard, test stage, results/report, EN/BM messages, styles. |
| `apps/edge-api` | Hono Worker API, security helpers, D1 persistence, catalogs, network-context heuristics. |
| `packages/shared` | Constants, products/prices in sen, tax placeholder math, Malaysia calendar-month dates, Zod schemas, knowledge schemas. |
| `packages/diagnostic-rules` | Pure deterministic rules and fail-closed eligibility. |
| `packages/measurement` | Budgets, HTTP probe implementation, dormant authorized-internet adapter descriptor, synthetic test fixtures. |
| `knowledge/` | Versioned provider/device seeds (all `unverified`) and an empty fix library. |
| `migrations/` | Append-only D1 SQL migrations. |
| `tests/` | Unit, Worker integration and Playwright browser tests. |
| `infrastructure/` | Terraform modules and environment roots (see `infrastructure/README.md`). |
| `scripts/` | Local env/migration helpers, knowledge validation, secret scan. |
| `docs/` | Master spec, status tracker, architecture/ADRs, API, measurement protocol, security, test matrix, legal drafts. |

### Configuration

`cloudflare.config.ts` is the single Cloudflare project configuration used by `@cloudflare/vite-plugin` 2.2, the `cf` CLI and the Vitest plugin. It replaces the starter's `wrangler.jsonc`; `wrangler` is no longer a dependency. See [ADR 0002](docs/adr/0002-cloudflare-config-and-cf-cli.md).

- Committed bindings: `CHECKOUT_ENABLED="false"`, `MEASUREMENT_MODE="disabled"`, `LOCAL_MEASUREMENTS` as a secret, `DB` as a D1 binding with a **synthetic local-only** UUID.
- `.dev.vars` (gitignored, generated from `.dev.vars.example`) supplies `LOCAL_MEASUREMENTS=true` for loopback development only.
- `.env.example` documents names/placeholders only; it is not read by the Worker.
- No secrets belong in the repo, config files, tests or frontend bundle.

## Testing and verification

Verified on 2026-12-26 on Windows (Node 24.13.1, npm 11.15.0):

- `npm run build` — exit 0: typecheck, knowledge validation, secret scan (115 files), **73/73 unit tests**, **24/24 Worker integration tests**, production build.
- Playwright Chromium — **10/10 E2E tests** against the local dev server: 5 on desktop (1366×900) and 5 on mobile emulation (Pixel 7).
- `npx playwright install chromium` — installed Chromium Headless Shell 161 to the user cache (not committed).
- `terraform fmt -check -recursive` and `terraform validate` — valid for development, staging and production roots with Terraform 1.17.3 and provider 5.30.0. Development plan created no resources (only an output value). **No `terraform apply` was run.**
- `npm audit --audit-level=high` — 0 vulnerabilities at the recorded run.

Exact commands, timings and gaps are in [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) and [`docs/TEST_MATRIX.md`](docs/TEST_MATRIX.md). Remote CI has not run in GitHub because this directory is not a Git repository yet.

## Measurement honesty

- The local probe performs real HTTP round trips, a 1 MiB download and a 1 MiB upload to the **local dev server**. It is labelled `local-development`, provenance `browser_reported`, with flags `local_host_only` and `not_internet_performance`. It is never treated as ISP performance.
- The rules engine ignores loopback and synthetic fixture numbers when deciding whether there is an actionable internet finding.
- The authorized-internet adapter in `packages/measurement` is dormant test-covered code. The API has no route that accepts authorized internet evidence; every such submission is rejected with `403 authorized_internet_measurement_unavailable` until an approved endpoint is implemented and verified.
- See [`docs/MEASUREMENT_PROTOCOL.md`](docs/MEASUREMENT_PROTOCOL.md) for units, budgets, quality flags and the approval checklist.

## Deployment (owner approval required; not performed)

Nothing in this repository should be deployed automatically. CI is verification-only. Before any staging or production deployment the owner must approve resources, accounts, domain, credentials and data-processing terms.

High-level owner steps:

1. Create/approve separate Cloudflare accounts or isolated environments for development, staging and production.
2. Provision remote encrypted Terraform state with locking and run reviewed Terraform plans. Only then enable `create_d1` (and optionally `create_r2`) in the environment root with `TF_VAR_cloudflare_account_id` and `CLOUDFLARE_API_TOKEN` supplied from a secure local environment. No resource is created by default.
3. Replace the synthetic `DB.id` in the deployment configuration with the real D1 UUID from Terraform output, and keep `CHECKOUT_ENABLED=false` and `MEASUREMENT_MODE=disabled`. **Never** set `LOCAL_MEASUREMENTS` in a deployed environment.
4. Build, dry-run/review the cf deployment against the approved staging account, run migrations with a reviewed procedure, and verify the health endpoint reports local probes and checkout as disabled.
5. Only after the Phase 1 gate is accepted: complete the authorized measurement provider agreement and adapter, then legal/security review, then later phases.

No deployment command has been verified in this milestone; `cf` deploy and migration commands for remote resources are intentionally not scripted.

## Documentation

- [`docs/MASTER_SPEC.md`](docs/MASTER_SPEC.md) — product source of truth (provided, unchanged).
- [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) — phases, verified results, blockers, next steps.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — components, data flow, trust boundaries, state machine, ownership.
- [`docs/API.md`](docs/API.md) — endpoints, payloads, gates and error codes.
- [`docs/MEASUREMENT_PROTOCOL.md`](docs/MEASUREMENT_PROTOCOL.md) — probe protocol, budgets, provenance and enabling conditions.
- [`docs/SECURITY.md`](docs/SECURITY.md) — threat model, data inventory, retention and release checklist.
- [`docs/TEST_MATRIX.md`](docs/TEST_MATRIX.md) — what is tested, how, and what remains unverified.
- [`docs/LEGAL_DRAFTS.md`](docs/LEGAL_DRAFTS.md) — **draft** customer notices and legal review checklist; not published terms.
- [`docs/adr/`](docs/adr/) — architecture decision records.
- [`infrastructure/README.md`](infrastructure/README.md) — Terraform layout, ownership and validation commands.

## Safety rules for contributors

- Never invent speed results, router access, device detection, verified fixes or payment success.
- Never collect router admin passwords or ask users to disable security controls.
- Keep prices/date logic intact: 990/1990/1990 sen, tax-inclusive final prices, six calendar months per licensed device, Asia/Kuching month-end clamp, manual renewal.
- Keep checkout, real internet measurement, real SMS, paid infrastructure and production deployment disabled unless the owner explicitly approves and the relevant gates pass.
- Tests may use synthetic fixtures only when clearly labelled synthetic. Local loopback measurements must never be presented as internet performance.
