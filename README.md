# NetFix MY

**Evidence-based Malaysian internet diagnostics — built for local-first diagnosis, safe guidance and honest measurement limits.**

NetFix MY helps customers investigate slow internet, poor coverage, unstable connections and mobile connectivity problems. It combines a bilingual React interface, a deterministic diagnostic engine, ticket-governed HTTP measurement, device identification helpers and a versioned knowledge library.

> **Current status:** Locally functional foundation. Not a deployed or commercially verified service.
>
> **Real internet measurement, physical-device validation, payment processing and production deployment remain disabled or externally blocked.**

[![Platform](https://img.shields.io/badge/platform-Cloudflare%20Workers-F38020)](https://developers.cloudflare.com/workers/)
[![Frontend](https://img.shields.io/badge/frontend-React%20%2B%20Vite-61DAFB)](https://react.dev/)
[![Language](https://img.shields.io/badge/language-TypeScript-3178C6)](https://www.typescriptlang.org/)
[![Database](https://img.shields.io/badge/database-D1-F38020)](https://developers.cloudflare.com/d1/)

---

## What it supports

### Free diagnostics

- Bilingual English / Bahasa Melayu interface
- Mobile, home Wi-Fi and 4G/5G broadband workflows
- Provider and plan confirmation
- Manual router, smartphone and firmware model entry
- Device catalog search
- Browser-local photo preprocessing and metadata removal
- Deterministic diagnostic rules
- Local loopback measurement
- Ticket-governed adaptive HTTP measurement engine
- Server-side transfer budgets and replay protection
- Anonymous diagnostic sessions
- Honest incomplete, cancelled and inconclusive states

### Safety and commercial boundaries

- RM9.90 per smartphone for six calendar months
- RM19.90 per router for six calendar months
- Final prices include applicable taxes
- Free diagnosis before payment
- No automatic renewal or live checkout
- Seven-day measurable-improvement guarantee is planned, not active
- No password collection or unauthorized router access
- No invented speed, coverage or fix results
- No real internet measurement until an authorized endpoint is configured

---

## Current implementation status

| Area | Status |
|---|---|
| React/TypeScript/Vite UI | Implemented locally |
| Hono Worker API | Implemented locally |
| Cloudflare D1 migrations | Implemented locally |
| Deterministic rules | Implemented and tested |
| Loopback measurement | Implemented and verified locally |
| Authorized Internet measurement | Code prepared; endpoint approval and real validation pending |
| Device catalog/search | Implemented with unverified seed entries |
| Browser photo preprocessing | Implemented; no raw image upload |
| Browser OCR | Candidate helpers prepared; real OCR engine not enabled |
| Workers AI | Disabled; deterministic fallback implemented |
| Development authentication | Loopback-only fixture adapter implemented |
| Independent licensing | Schema and calendar/tax foundations implemented |
| Sandbox payments | Fixture adapter only; no external provider calls |
| Refunds and accounting | Foundation implemented; no real payout |
| Staging deployment | Locally prepared; not deployed |
| Physical devices | Not physically validated |

See [`docs/MASTER_ROADMAP.md`](docs/MASTER_ROADMAP.md) for the complete milestone plan.

---

## Technology

```text
Browser
  React 19 + TypeScript + Vite + Tailwind CSS

Edge API
  Hono on Cloudflare Workers

Data
  Cloudflare D1

Measurement
  Ticket-governed http-meter-v2

Shared domain
  Zod schemas, pricing, licensing and rule packages

Infrastructure
  Terraform + pinned Cloudflare provider

Testing
  Vitest + Cloudflare Vitest plugin + Playwright
```

Monorepo layout:

```text
apps/web                 Customer and admin UI
apps/edge-api            Hono Worker API
packages/shared          Shared types and schemas
packages/diagnostic-rules Deterministic evidence engine
packages/measurement     Profiles and measurement adapters
knowledge/               Versioned provider/device/fix catalog
migrations/              Append-only D1 migrations
infrastructure/          Development, staging and production Terraform
tests/                   Unit, Worker and browser E2E tests
docs/                    Architecture, security and operational documentation
```

---

## Quick start

### Requirements

- Node.js 22.19 or newer
- npm 11 or newer
- No Cloudflare account is required for local development

### Run locally

```powershell
npm ci
npm run dev
```

The local site runs at:

```text
http://127.0.0.1:5173
```

The dev command creates `.dev.vars` when missing, applies local D1 migrations and starts Vite plus the Cloudflare Worker.

Local measurement requires:

- `LOCAL_MEASUREMENTS=true`
- a loopback request hostname

Do not set local measurement variables in staging or production.

---

## Verification commands

```powershell
npm run typecheck
npm run validate:knowledge
npm run scan:secrets
npm run test:unit
npm run test:workers
npm run test:e2e
npm run build
npm audit --audit-level=high
```

Terraform validation:

```powershell
C:\Users\User\AppData\Local\Temp\opencode\tf-1.17.3\terraform.exe fmt -check -recursive infrastructure
C:\Users\User\AppData\Local\Temp\opencode\tf-1.17.3\terraform.exe -chdir=infrastructure/environments/development validate -no-color
C:\Users\User\AppData\Local\Temp\opencode\tf-1.17.3\terraform.exe -chdir=infrastructure/environments/staging validate -no-color
C:\Users\User\AppData\Local\Temp\opencode\tf-1.17.3\terraform.exe -chdir=infrastructure/environments/production validate -no-color
```

No `terraform apply` or cloud deployment is executed by these commands.

---

## Measurement honesty

- `http-loopback-v1` is local development only.
- `http-meter-v2` is ticket-governed and supports local or authorized origins.
- `browser_reported` means the browser computed the timing.
- `server_observation` means the server observed transferred bytes, requests and timestamps.
- Packet loss remains `null/not_measured` unless a separately validated WebRTC/TURN protocol exists.
- HTTP failures are never reported as packet loss.
- Loaded HTTP latency is not game-server latency.
- A 5 MB quick test is screening, not guaranteed maximum-speed validation.

The app will not promote loopback results to real internet performance.

---

## Device and privacy design

- Model identification requires user confirmation.
- Browser-only identity is not physical-device proof.
- Photos are processed locally before OCR or storage.
- EXIF metadata is removed through canvas redraw.
- Temporary images must be redacted and discarded.
- Raw router passwords, Wi-Fi keys, QR credentials, IMEI, SIM identifiers and unrelated personal data are not intentionally retained.

---

## What is not enabled

| Capability | State |
|---|---|
| Public staging | Not deployed |
| Production checkout | Disabled |
| Real Billplz account | Not configured |
| Real SMS/email | Not configured |
| Workers AI paid calls | Disabled |
| Authorized real measurement | No endpoint approved |
| Physical router testing | No evidence collected |
| Physical iPhone/Android testing | No evidence collected |
| Lab/pilot verified commercial fixes | None |
| Real production deployment | Blocked |

Nothing should be treated as commercially ready merely because an adapter or UI exists.

---

## Documentation

- [`docs/MASTER_SPEC.md`](docs/MASTER_SPEC.md) — authoritative product specification
- [`docs/MASTER_ROADMAP.md`](docs/MASTER_ROADMAP.md) — milestone 0–20 roadmap
- [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) — verified implementation status
- [`docs/REQUIREMENT_TRACEABILITY.md`](docs/REQUIREMENT_TRACEABILITY.md) — requirement-to-code/test matrix
- [`docs/MEASUREMENT_PROTOCOL.md`](docs/MEASUREMENT_PROTOCOL.md) — measurement units and protocol
- [`docs/MEASUREMENT_INFRASTRUCTURE.md`](docs/MEASUREMENT_INFRASTRUCTURE.md) — provider research and recommendation
- [`docs/PHYSICAL_DEVICE_TESTING_GUIDE.md`](docs/PHYSICAL_DEVICE_TESTING_GUIDE.md) — owner physical test kit
- [`docs/STAGING_DEPLOYMENT_RUNBOOK.md`](docs/STAGING_DEPLOYMENT_RUNBOOK.md) — staging preparation
- [`docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md`](docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md) — owner-approved production process
- [`docs/OWNER_LAUNCH_GUIDE.md`](docs/OWNER_LAUNCH_GUIDE.md) — consolidated owner checklist
- [`docs/SECURITY.md`](docs/SECURITY.md) — threat model and security controls
- [`docs/PAYMENTS_AND_REFUNDS.md`](docs/PAYMENTS_AND_REFUNDS.md) — sandbox/payment/refund design
- [`docs/adr/`](docs/adr/) — architecture decisions

---

## Security and contribution rules

- Never fabricate measurements or fix verification.
- Never commit secrets or environment files.
- Never collect router or Wi-Fi passwords.
- Never enable public checkout or production resources without owner approval.
- Tests may use synthetic fixtures only when clearly labelled.
- Loopback results must never be presented as internet performance.
- Keep the approved RM9.90/RM19.90 tax-inclusive prices and six-calendar-month terms intact.

---

## License

License details have not been formally selected or published. Do not reuse this repository as an open-source distribution until the owner approves a license and a source review.
