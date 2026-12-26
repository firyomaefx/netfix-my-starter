# Requirement traceability matrix - current snapshot

Status date: 2026-12-26. Distinguishes automated verification from owner, physical and infrastructure evidence.

| Requirement | Files | Automated tests | Manual evidence | Status | Blocker |
|---|---|---|---|---|---|
| Ticket authorization/expiry/replay | `apps/edge-api/src/{app,security,meter}.ts`, migrations `0002`/`0003` | Meter/usage/Worker tests | Local UI | Tested / local | Real internet endpoint |
| Session and cross-session usage limits | `0003`, `0004`, reservation/usage helpers | Concurrent issuance and usage tests | None | Locally completed | Production D1/load validation |
| Authorized measurement adapter | meter/runtime gate/profiles | gate/profile/provenance tests | None | Locally completed; not internet-validated | Owner endpoint approval |
| Packet loss | schema/provenance/quality | packet-loss null tests | None | Verified unavailable protocol | TURN/WebRTC implementation and approval |
| 20-milestone roadmap | `docs/MASTER_ROADMAP.md` | Documentation review | None | Complete | None |
| Router manual search | Diagnose wizard/API catalog | Worker catalog and E2E | None | Locally completed | Official model/firmware review |
| Smartphone/OS/manual selection | catalog/wizard/API | unit/catalog/E2E | None | Locally completed | Physical device evidence |
| Photo privacy/crop/redaction | image helper, wizard, privacy copy | unit/signature and E2E | No live authorized photo | Locally partial | Real OCR/crop UI and purge audit |
| Browser OCR | OCR candidate/helper only | candidate unit tests | None | Partial; no library loaded | Tesseract/browser evaluation |
| Malaysian provider knowledge | `knowledge/providers.json`, official links | knowledge validation | None | Partially sourced; unverified | Current provider review |
| Guided troubleshooting | `guided.ts`, unit tests | rule/workflow unit tests | None | Locally completed foundation | Physical fixes and approved evidence |
| Cloudflare AI safety | AI adapter/budgets/feature gates | unit/Worker tests | None | Locally completed; disabled | Cloudflare binding and spending approval |
| Staging CI | `.github/workflows/ci.yml` | YAML/next CI run | Not executed remotely | Prepared | GitHub CI execution/push not approved |
| Staging runbook | `docs/STAGING_DEPLOYMENT_RUNBOOK.md` | command/secret review | None | Locally staging-ready | Cloudflare account/domain/resources |
| Physical testing guide | `docs/PHYSICAL_DEVICE_TESTING_GUIDE.md` | documentation review | No physical tests | Prepared; external pending | Owner participation |
| Terraform staging | env roots/module/locks | fmt/validate | No-resource plan | Locally ready | Remote state/account/apply approval |
| Account/licensing/payments | date/price rules only | pure unit tests | None | Later phase | Managed auth/merchant/legal |
| Production checkout | hard-coded kill switch | Worker 403 tests | None | Fail-closed | Later gates |

## External-only status

Real internet measurement, real Cloudflare staging, real iPhone/Android compatibility, physical router fixes and lab/pilot verification remain uncompleted until the owner supplies approved infrastructure or evidence.
