# Requirement traceability matrix - current snapshot

Status date: 2026-12-26. Distinguishes automated verification from owner, physical and infrastructure evidence.

| Requirement | Files | Automated tests | Manual evidence | Status | Blocker |
|---|---|---|---|---|---|
| Ticket authorization/expiry/replay | meter/security/app, migrations `0002`/`0003` | 45 Worker tests | Local UI | Tested / local | Real internet endpoint |
| Session and cross-session usage | `0003`/`0004`, usage helpers | usage/concurrency tests | None | Locally completed | Production D1/load validation |
| Authorized measurement | meter/runtime/profile | gate/profile tests | None | Locally prepared | Owner endpoint approval |
| Device physical validation | migration `0005`, physical guide | migration/unit review | No physical tests | Framework complete; validation blocked | Authorized owner devices |
| Development auth | `auth.ts`, auth routes | 3 auth/device Worker tests | Local only | Locally implemented | Real email/phone provider |
| Customer devices | migration `0005`, device routes | ownership tests | Local only | Locally implemented | Real provider/physical identity |
| Licences and six months | migration `0006`, `licensing.ts` | calendar/price tests | None | Locally implemented foundation | Account/payment activation |
| Billplz sandbox/payment | `payment-adapter.ts` | fixture callback tests | None | Locally fixture-only | Sandbox credentials/merchant |
| Refunds and guarantee | `refund.ts`, migration `0006`/`0007` | refund/date tests | None | Locally prepared | Payout provider/legal review |
| Guided optimization/outcomes | migration `0007`, `outcomes.ts`, `guided.ts` | outcome/workflow unit tests | None | Locally prepared | Approved fixes/physical evidence |
| Admin RBAC and finance | `admin-rbac.ts`, `financial-model.ts` | unit tests | No real data | Locally prepared | Admin auth and real ledgers |
| 20-milestone roadmap | `MASTER_ROADMAP.md` | Documentation review | None | Complete | None |
| Staging CI/runbook | CI, staging docs | four-browser E2E/Terraform | Not remotely executed | Locally ready | GitHub/cloud approval |
| Security/incident/backup | security, incident, backup docs | secret scan/build | No external audit | Locally prepared | Independent security/legal review |
| Production launch | production/owner runbooks | configuration/build tests | None | Locally prepared; externally blocked | Section 17/20 launch gates |

## External-only status

Milestones 13-20 are not commercially ready. Physical device tests, real internet measurement, real authentication, real Billplz merchant processing, real refunds, real beta customers, legal/tax review and staging/production deployment remain external approvals.
