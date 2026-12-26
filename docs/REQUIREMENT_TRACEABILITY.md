# Requirement traceability matrix - current snapshot

Status date: 2026-12-26. This matrix distinguishes local code/test evidence from owner/infrastructure verification.

| Requirement | Files | Automated tests | Manual evidence | Status | Blocker |
|---|---|---|---|---|---|
| Ticket hash-only authorization | `apps/edge-api/src/{app,security,meter}.ts`, migration `0002` | `tests/workers/meter.test.ts` | Live local UI only | Tested / local | Real internet endpoint not approved |
| Ticket expiry and replay protection | meter resolver, conditional completion UPDATE | expiry/replay/concurrent submission tests | None | Tested / local | Production clock/edge not verified |
| Per-session ticket count and transfer budget | reservation migration/helper, ticket route | concurrent issuance and session budget tests | None | Partial / local | Real load test unavailable |
| Concurrent transfer/request restrictions | conditional UPDATE ledger and migration CHECKs | concurrent download + submission tests | None | Tested / local | Load/D1 edge not verified |
| Cancellation and timeout | `packages/measurement/src/meter.ts` | synthetic cancellation/timeout tests | Local E2E | Tested / local | Real tab suspension not tested |
| Usage accounting | meter ledger/server observation | byte/count tests | Local D1 inspection | Tested / local | Production billing reconciliation unavailable |
| Automated abuse limits | ticket rate limit, session count, byte budget | Worker limit tests | None | Partial | WAF/account-cost controls not deployed |
| Mobile data limits | frozen profile budgets and UI cost copy | profile/unit/Worker tests | None | Tested / local | Explicit-consent UI for all profiles not complete |
| Accurate provenance | server scope/provenance/observation logic | meter provenance tests | None | Tested / local | Independent endpoint observation not available |
| Fail-closed measurement | runtime env gate + exact origin | gate tests | None | Tested / local | No hosting approval |
| Real internet cost recommendation | infrastructure/cost docs | source links/manual review | None | Documented | Owner Cloudflare/vendor decision |
| Router model search/manual entry | existing Diagnose UI/API catalog | Worker catalog tests + E2E | None | Implemented / seed only | Official model/firmware review |
| Smartphone/OS/firmware | catalog and wizard fields | unit/catalog tests | None | Implemented / user-confirmed only | Exact physical model testing |
| Router photo upload/crop/OCR | image helper + privacy guide | signature/OCR unit tests | No live UI crop yet | Partial | Real browser OCR integration and UI |
| Sensitive redaction | photo guidance/helper preview | unit signature tests | None | Partial | UI crop/redaction + purge audit needed |
| Knowledge database | `knowledge/{devices,providers,fix-library}` | knowledge validation | None | Partial / unverified | Official review and physical testing |
| AI assistance | disabled adapter and budgets | unit/Worker AI tests | None | Implemented / disabled | Cloudflare AI binding and evaluation set |
| Accounts | none | existing session tests | None | Not implemented | Managed auth decision/credentials |
| Licensing | pure date/price logic only | pricing tests | None | Partial | D1 account/payment design |
| Billplz sandbox | official docs researched | none | None | Not implemented | Sandbox credentials/account |
| Refunds/guarantee | policy drafts only | pure rules/price tests | None | Not implemented | Legal review/payout credentials |
| Admin dashboard | none | none | None | Not implemented | Admin auth and data model |
| Deployment | local/Terraform skeleton | Terraform validate/plan no-resource | None | Unimplemented/blocked | Owner account/deployment approval |
