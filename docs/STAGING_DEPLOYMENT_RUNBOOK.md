# Staging deployment runbook

Status: **locally staging-ready; no staging cloud deployment performed.** This runbook uses the repository's existing `cf`/Vite/Cloudflare configuration and Terraform skeleton. It does not deploy or provision anything.

## 1. Owner prerequisites

- A Cloudflare account and account ID, with approved staging access.
- A scoped API token in the owner's secure local environment. Never paste it into chat or Git.
- Owner approval of Workers/D1/R2, Workers AI and Turnstile spend limits.
- A staging hostname or workers.dev address. Do not buy a domain unless approved.
- A real D1 database UUID if owner-approved staging is created.
- An authorized HTTPS measurement origin and provider ID, if real measurement is approved.
- Billplz sandbox credentials only in a later milestone; keep checkout disabled now.

## 2. Local preflight (executed successfully)

```sh
npm ci
npm run build
npm run test:e2e
npm run db:migrate:local
npm audit --audit-level=high
```

The local build applies migrations and tests D1. It must remain loopback-only.

## 3. Cloudflare configuration review

`cloudflare.config.ts` owns Worker code/bindings. It contains:

- `CHECKOUT_ENABLED=false`
- `MEASUREMENT_MODE=disabled`
- `LOCAL_MEASUREMENTS` secret
- measurement internet/provider/origin secret bindings
- AI and Turnstile secret bindings
- local synthetic D1 UUID

Never set `LOCAL_MEASUREMENTS=true` in staging or production.

External measurement requires all of:

- `MEASUREMENT_INTERNET_ENABLED=true`
- valid `MEASUREMENT_PROVIDER_ID`
- exact bare HTTPS `MEASUREMENT_ENDPOINT_ORIGIN`
- exact request origin match

`MEASUREMENT_MODE` cannot enable measurement.

## 4. Terraform preparation

From repository root, with the temporary approved Terraform binary:

```powershell
C:\Users\User\AppData\Local\Temp\opencode\tf-1.17.3\terraform.exe fmt -check -recursive infrastructure
C:\Users\User\AppData\Local\Temp\opencode\tf-1.17.3\terraform.exe -chdir=infrastructure/environments/staging init -backend=false -input=false
C:\Users\User\AppData\Local\Temp\opencode\tf-1.17.3\terraform.exe -chdir=infrastructure/environments/staging validate -no-color
C:\Users\User\AppData\Local\Temp\opencode\tf-1.17.3\terraform.exe -chdir=infrastructure/environments/staging plan -input=false -lock=false
```

Do not run `apply`. Default `create_d1=false` and `create_r2=false`. Remote state is not configured.

## 5. Staging deployment workflow

No manual deployment command is run by this repository. After owner approval:

1. Create staging D1 and apply migrations through the approved Cloudflare tooling.
2. Configure secrets with `.dev.vars` only locally or Cloudflare Secret bindings in staging.
3. Set an exact staging measurement origin only after the owner approves a measurement provider.
4. Keep AI and Turnstile disabled until credentials/budgets are approved.
5. Deploy static assets and Worker through the existing project tooling.
6. Verify `/api/v1/health` reports the staging scope and closed checkout.
7. Verify `/api/measure/v1/*` only after the ticket gate is configured and origin matches.
8. Test desktop/mobile browser flows with approved synthetic accounts only.

## 6. Health and emergency controls

Verify:

- `checkoutEnabled=false`
- `internetMeasurementEnabled=false` until owner approval
- `localDevelopmentEnabled=false` on staging
- `ai.enabled=false`
- no measurement endpoint endpoint origin mismatch

Emergency disable by removing or setting false:

- `MEASUREMENT_INTERNET_ENABLED=false`
- `AI_ASSISTANCE_ENABLED=false`
- `TURNSTILE_ENABLED=false`
- `CHECKOUT_ENABLED=false`

## 7. Cost monitoring

Configure Cloudflare account spending alerts and a hard spending limit before enabling paid services. Export D1/Worker/AI usage daily. Reconcile actual invoice, not estimated tokens or sample bytes.

## 8. Rollback and cleanup

- Revert the Worker release to the last known-good commit.
- Set measurement/AI/checkout to disabled first.
- Do not delete D1 or R2 before export/retention review.
- `terraform destroy` is prohibited without a separate owner decision and backup verification.

## 9. Commands prepared but not executed

- Staging cloud deployment
- Terraform apply
- D1 production creation
- R2 creation
- Workers AI binding activation
- Turnstile activation
- Real measurement configuration
- Any live payment setup
