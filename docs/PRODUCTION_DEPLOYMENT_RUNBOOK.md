# Production deployment runbook

Status: **not authorized and not executed**. This document prepares the owner-approved process only.

## Preconditions

- Section 17 production launch blockers closed.
- Owner approves Cloudflare, authentication, measurement, tax, payments and legal scope.
- A real Billplz merchant account is separately configured.
- Real fixes have lab/pilot evidence.
- Staging is restricted and tested.
- Remote Terraform state and database backups exist.

## Configuration

Keep these values false until separate approvals exist:

```text
CHECKOUT_ENABLED=false
MEASUREMENT_INTERNET_ENABLED=false
LOCAL_MEASUREMENTS=false
AI_ASSISTANCE_ENABLED=false
TURNSTILE_ENABLED=false
```

Production secrets must be Worker bindings or a secure vault. Never commit them.

## Release sequence

1. Run `npm ci` and `npm run build`.
2. Run unit, Worker and four-browser E2E tests.
3. Run `npm audit --audit-level=high`.
4. Validate Terraform for development, staging and production.
5. Apply reviewed migrations to the approved production database.
6. Deploy static assets and Worker through the protected manual workflow.
7. Verify `/api/v1/health` and closed safety gates.
8. Enable services only by separate approved configuration changes.
9. Run post-deployment smoke tests.
10. Monitor costs and request errors.

## Database and rollback

- Forward migrations only.
- Export and validate backup before migration.
- Roll back application code without destroying data.
- Re-run migration compatibility checks.
- Do not silently retry a payment callback or entitlement activation.

## Deploy commands

```sh
npm ci
npm run build
npx playwright install --with-deps chromium firefox webkit
npm run test:e2e
npm audit --audit-level=high
```

The actual Cloudflare deployment command is intentionally omitted until owner-approved tooling/account setup is verified. No deployment is run by this repository now.
