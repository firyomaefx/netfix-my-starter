# Infrastructure (Terraform skeleton)

This directory holds the Terraform skeleton for NetFix MY's supported Cloudflare infrastructure. It is **not provisioned**: every resource is disabled by default and no Cloudflare account, token, state backend or real resource ID exists in this repository.

## Pinned tooling

| Tool | Version | Source / verification |
|---|---|---|
| Terraform | `>= 1.9.0, < 2.0.0` (verified with `1.17.3`) | Official release zip checked against HashiCorp `SHA256SUMS`. Not installed globally on the build machine; validation used a temporary local binary. |
| `cloudflare/cloudflare` provider | `= 5.30.0` | Registry latest at time of writing. Lock files record `zh:` and `h1:` hashes for `windows_amd64`, `linux_amd64`, `darwin_amd64`, `darwin_arm64`. |
| Resource docs checked | `cloudflare_d1_database`, `cloudflare_r2_bucket` | Provider v5.30.0 docs in `cloudflare/terraform-provider-cloudflare`. |

`.terraform.lock.hcl` is committed in each environment root and is identical across them. Do not hand-edit it.

## Layout

```
infrastructure/
├── modules/
│   └── cloudflare-foundation/     # reusable, opt-in resources for one environment
│       ├── versions.tf            # required_version + provider pin
│       ├── variables.tf
│       ├── main.tf
│       └── outputs.tf
└── environments/
    ├── development/               # isolated root: state, variables, outputs
    ├── staging/                   # isolated root: state, variables, outputs
    └── production/                # isolated root: state, variables, outputs
```

Each environment root contains `main.tf`, `variables.tf`, `outputs.tf`, `terraform.tfvars.example` and `backend.tf.example`. Local `.terraform/` directories and any `terraform.tfstate*`, `*.tfplan`, `*.tfvars` and `backend.tf` files are gitignored.

## Ownership map

| Resource | Owner | Notes |
|---|---|---|
| Cloudflare account selection and API token | Owner / secure secret store | Supplied as `TF_VAR_cloudflare_account_id` and `CLOUDFLARE_API_TOKEN` only when an approved plan/apply runs. Never committed. |
| D1 database | **Terraform** (`cloudflare_d1_database.primary`, optional) | Created only when `create_d1 = true`. Pass its `d1_database_id` output to the approved deployment's `DB` binding. |
| Private evidence R2 bucket | **Terraform** (`cloudflare_r2_bucket.evidence`, optional) | Created only when `create_r2 = true` with a globally unique `r2_bucket_name`. `prevent_destroy = true`. Billable on Cloudflare's paid offering: requires explicit owner approval. |
| Worker code, static assets and `cloudflare.config.ts` | Application release tooling (`cf` / Vite) | Terraform never deploys code and does not manage Worker settings. |
| D1 schema and migrations | Application migration process (`migrations/*.sql`) | Terraform creates the empty database only; it never applies SQL. |
| Future DNS/domain, Turnstile, Access, WAF | Not defined yet | Must be added only after owner approval and review of the pinned provider schema. Not part of Phase 0/1 skeleton. |
| Remote state backend | Owner (to be bootstrapped) | Not configured in this skeleton. |

No resource is managed twice: Terraform owns only the optional D1 database and R2 bucket; the app tooling owns Worker code and bindings.

## Safety defaults

- `create_d1 = false` and `create_r2 = false` in every environment. With defaults, `terraform plan` shows **no resource changes** (only an `environment` output value on first run).
- Preconditions block enabling a resource without a valid 32-character lowercase hexadecimal `account_id`; R2 also requires a non-empty globally unique bucket name.
- `cloudflare_r2_bucket.evidence` has `prevent_destroy = true`.
- No `terraform apply` and no `terraform plan -out` have been run. No Cloudflare credentials were used.
- No D1/R2, DNS record, zone, container, paid plan or domain was created. Actual cost so far: **RM0**.

## Commands and verified results

Run from the repository root with Terraform 1.17.3 available as `terraform`.

```sh
terraform fmt -recursive infrastructure
terraform fmt -check -recursive infrastructure
```

Result: `fmt -check` exit 0.

Validate without credentials or remote state (safe for CI and local checks):

```sh
terraform -chdir=infrastructure/environments/development init -backend=false -input=false -lockfile=readonly
terraform -chdir=infrastructure/environments/development validate
terraform -chdir=infrastructure/environments/staging init -backend=false -input=false -lockfile=readonly
terraform -chdir=infrastructure/environments/staging validate
terraform -chdir=infrastructure/environments/production init -backend=false -input=false -lockfile=readonly
terraform -chdir=infrastructure/environments/production validate
```

Observed on 2026-12-26:

- `init -backend=false` installed `cloudflare/cloudflare v5.30.0` and succeeded for all three roots (staging/production used a shared temporary plugin cache).
- `validate` printed `Success! The configuration is valid.` for development, staging and production.
- `terraform -chdir=infrastructure/environments/development plan -input=false -lock=false` with default variables produced only output `environment = "development"` and **no infrastructure changes**. It was a local plan with no credentials.
- `terraform -chdir=infrastructure/environments/development providers lock -platform=linux_amd64 -platform=windows_amd64 -platform=darwin_arm64 -platform=darwin_amd64` populated multi-platform hashes in the lock file; it was copied to staging and production.
- Terraform is not installed on this machine's PATH. The verified binary lived in the session temp directory and is not part of the repository.

Not run: `terraform apply`, plans with any resource enabled, remote state initialization, remote backend checks, policy-as-code scans. Known limitation: Terraform 1.17.3 was downloaded and checksum-verified by the agent; CI pins 1.17.3 via `hashicorp/setup-terraform` but the workflow itself has not run in GitHub yet.

## Remote state (required before any real apply)

Local state is acceptable only for the no-resource validation above. Before any approved apply:

1. Create an encrypted, access-controlled remote state store (for example an owner-approved S3-compatible store) in a separate bootstrap step, with locking, backups, versioning and least-privilege credentials.
2. Copy `backend.tf.example` to `backend.tf` inside each environment root and configure it with `terraform init -backend-config=...`. Keep credentials out of files and state.
3. Treat each environment root as its own state with separate credentials and accounts. Never copy production state or customer data into lower environments.
4. Review `terraform plan` output and cost implications before apply. Production changes need explicit owner approval.

See `docs/SECURITY.md` for secret handling and `docs/IMPLEMENTATION_STATUS.md` for the phase tracker.
