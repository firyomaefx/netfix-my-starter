# NetFix MY — 20-milestone master roadmap

Source: `docs/MASTER_SPEC.md`, owner authorization 2026-12-26. Checkpoints remain recoverable and external milestones stay gated.

| Milestone | Scope | Status | Verified checkpoint |
|---|---|---|---|
| 0 | Repository, AGENTS/spec, baseline | Complete and verified | Pre-baseline |
| 1 | Monorepo, shared types, pricing/dates | Complete and verified | `178cb12` |
| 2 | Cloudflare config and local tooling | Complete and verified | `178cb12` |
| 3 | Free app/API vertical slice | Complete and verified locally | `178cb12` |
| 4 | Legacy loopback measurement | Complete and verified locally | `178cb12` |
| 5 | Tests, browser verification and Terraform skeleton | Complete and verified locally | `178cb12` |
| 6 | Documentation and hardening | Complete and verified locally | `178cb12` |
| 7 | Ticket-governed adaptive meter | Complete and verified locally | `537324f` |
| 8 | Session hardening, catalog/photo/AI foundations | Complete and verified locally | `03ebd6f` |
| 9 | Real authorized measurement infrastructure | Locally prepared; external validation pending | This cycle |
| 10 | Complete customer-facing device identification | Locally implemented; physical validation pending | This cycle |
| 11 | Malaysian intelligence and guided AI foundations | Locally implemented; fixes remain unverified | This cycle |
| 12 | Staging and deployment readiness | Locally staging-ready; cloud deployment pending | This cycle |
| 13 | Physical router and smartphone beta | Not started; owner participation required | - |
| 14 | Lab/pilot fix validation | Not started; physical evidence required | - |
| 15 | Authentication and account linking | Not started | - |
| 16 | Devices and six-month licensing | Not started | - |
| 17 | Billplz sandbox and refund/reconciliation | Not started | - |
| 18 | Before/after reporting and guarantee workflow | Not started | - |
| 19 | Admin, finance, operations and cost controls | Not started | - |
| 20 | Production readiness and controlled launch | Blocked by all external gates | - |

## Continuous safety gates

- Real internet measurement stays disabled without explicit owner approval and exact origin configuration.
- Cloudflare resources and Terraform apply require owner approval.
- Checkout, live payments, real SMS/email and production deployment remain disabled.
- `lab_verified` and `pilot_verified` require real evidence; documentation-only guidance is never physically verified.
- Browser-only device detection is never represented as physical device proof.

## Milestones 9-12 execution result

This roadmap is updated after implementation. Each milestone will have a local commit, test evidence and remaining external blockers recorded in `IMPLEMENTATION_STATUS.md` and the traceability matrix.
