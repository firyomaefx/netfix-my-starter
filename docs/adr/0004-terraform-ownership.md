# ADR 0004 - Terraform owns optional D1/R2 infrastructure; app tooling owns Worker code and migrations

- Status: Accepted
- Date: 2026-12-26
- Decision owner: engineering (infrastructure)

## Context

The master spec requires Terraform from day one for supported infrastructure, separate environments, pinned providers, secure remote state and explicit resource ownership. It also forbids creating paid resources or deploying without owner approval. The application uses Cloudflare Workers with D1 and a static asset bundle.

## Decision

- Use Terraform with the official `cloudflare/cloudflare` provider pinned at `5.30.0`, requiring Terraform `>= 1.9.0, < 2.0.0`.
- One reusable module `infrastructure/modules/cloudflare-foundation` with opt-in resources:
  - `cloudflare_d1_database.primary` when `create_d1 = true` (name `netfix-my-<env>-d1`, location hint `apac`, read replication disabled).
  - `cloudflare_r2_bucket.evidence` when `create_r2 = true` (owner-supplied globally unique name, location `apac`, `prevent_destroy = true`).
- Three separate root modules: `development`, `staging`, `production`. Each has its own state, variables and lock file; provider authentication comes from `CLOUDFLARE_API_TOKEN` and the account ID from `TF_VAR_cloudflare_account_id`.
- Defaults are `create_d1 = false` and `create_r2 = false`, so validation and default plans create nothing.
- Ownership boundary:
  - Terraform: database/bucket resource creation only.
  - Application tooling: Worker code, assets, `cloudflare.config.ts` bindings and deployment.
  - Migration process: D1 SQL migrations. Terraform never applies SQL.
- Terraform outputs `d1_database_id` and `r2_bucket_name` for the owner-approved deployment configuration. They are not wired into committed config because no real resource exists.
- Remote state backend is intentionally left as an owner bootstrap step (`backend.tf.example`); local state is for no-resource validation only.

## Consequences

- No billable resource is created accidentally by plan/apply with defaults.
- CI can run `terraform fmt -check` and `validate` without secrets.
- No DNS, custom domain, Turnstile, WAF or Access resources are defined yet; each must be added after approval with schema checks against the pinned provider.
- Multi-platform provider checksums are committed so Linux CI and developer machines (Windows/macOS) resolve the same provider version.
- Verified status: formatting and validation passed with Terraform 1.17.3; development no-resource plan succeeded. Apply and remote backend operations remain unverified by design.
