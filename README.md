# NetFix MY

**A free, evidence-first Malaysian internet diagnostic prototype.**

NetFix MY helps users check for slow internet, poor Wi-Fi coverage, unstable mobile data and 4G/5G connectivity problems.

> **Important:** This repository is a local development prototype. It is not a live commercial service.
>
> - Real internet measurements are disabled.
> - Checkout and payments are disabled.
> - Lab-verified paid fixes are not available.
> - No production cloud resources are created by this project.

---

## Start here

You need:

- Windows, macOS or Linux
- Node.js 22 or newer
- npm 11 or newer
- Internet access for the first dependency installation

### 1. Download the project

Open Terminal or PowerShell:

```powershell
git clone https://github.com/firyomaefx/netfix-my-starter.git
cd netfix-my-starter
```

### 2. Install dependencies

```powershell
npm ci
```

### 3. Start the app

```powershell
npm run dev
```

When it is ready, open:

```text
http://127.0.0.1:5173
```

Keep the terminal open while using the app.

To stop the app, press:

```text
Ctrl + C
```

---

## Use the app

### Test the homepage

Open `http://127.0.0.1:5173` and check:

- English/Bahasa Melayu language switching
- Mobile, home Wi-Fi and 4G/5G broadband choices
- Fixed final prices
- Free-first diagnosis promise
- Checkout closed notice

### Run a free local diagnostic

1. Select **Free check**.
2. Choose a connection type:
   - Mobile
   - Home Wi-Fi
   - 4G/5G Broadband
3. Select the main problem:
   - Slow speeds
   - Lag
   - Disconnects
   - Weak coverage
   - General check
4. Enter or confirm the provider.
5. Enter the plan speed if known.
6. Enter the device model and firmware/OS if known.
7. Read the data notice.
8. Select consent.
9. Continue to the test page.

You can:

- Run the local development probe.
- Skip the test and receive rule-based guidance.
- View the final report.
- Refresh the browser while the session remains active.

---

## What the local probe measures

The local probe runs against the computer itself, not the public Internet.

It can test:

- Download/latency behaviour between the browser and local server
- Upload response behaviour
- Cancellation and timeout handling
- Incomplete-test states
- Profile data budgets
- Ticket issuance and server byte accounting

It **does not** measure:

- Your ISP speed
- Router performance
- Mobile 4G/5G signal quality
- Real packet loss
- Internet latency to a public game server

The app clearly labels these results as **local loopback — not internet performance**.

---

## Device photo identification

On the device step:

1. Select a router or smartphone label photo.
2. Cover passwords, QR codes, serial numbers, MAC addresses and account details.
3. The app prepares a smaller, metadata-stripped local preview.
4. Continue with manual model entry if OCR or recognition is unavailable.

The current implementation does not upload the image to a server or run real OCR automatically.

Never upload:

- Router passwords
- Wi-Fi passwords
- Credential QR codes
- IMEI or SIM identifiers
- Smartphone serial numbers
- Account details

---

## Run all checks

```powershell
npm run build
npm run test:e2e
npm audit --audit-level=high
```

What `npm run build` checks:

- TypeScript typecheck
- Knowledge file validation
- Secret scanning
- Unit tests
- Worker integration tests
- Production frontend build

What `npm run test:e2e` checks:

- Desktop and Pixel 7 Chromium flows
- Firefox flow
- WebKit flow
- Device photo privacy flow
- Local measurement flow
- Session recovery flow
- Responsive layout

Browser automation proves application behaviour only. It does not prove real iPhone Safari, Android Chrome or physical router compatibility.

---

## Common commands

| Command | Use |
|---|---|
| `npm ci` | Install exact locked dependencies |
| `npm run dev` | Start the local app |
| `npm run build` | Run typecheck, validation and automated tests |
| `npm run test:unit` | Run unit tests |
| `npm run test:workers` | Run Cloudflare Worker/D1 integration tests |
| `npm run test:e2e` | Run browser automation tests |
| `npm run db:migrate:local` | Apply D1 migrations locally |
| `npm run db:reset:local -- --yes` | Delete local D1 development state |
| `npm run preview` | Preview a built app locally |

---

## Troubleshooting

### Port 5173 is already in use

Stop the existing process, or find the process using:

```powershell
Get-NetTCPConnection -LocalPort 5173
```

Then stop the associated process with Task Manager or:

```powershell
Stop-Process -Id <PID>
```

### The app says local measurement is unavailable

Check:

- The app is open at `127.0.0.1:5173` or `localhost`
- `.dev.vars` contains `LOCAL_MEASUREMENTS=true`
- The app was restarted after changing `.dev.vars`

### The app says the session expired

Anonymous sessions last 24 hours. Start a new free check.

### Migration errors appear

Run:

```powershell
npm run db:migrate:local
```

For a clean local development database:

```powershell
npm run db:reset:local -- --yes
npm run db:migrate:local
```

This resets local development state only. It does not affect staging or production.

### Browser test install

```powershell
npx playwright install chromium firefox webkit
```

On Linux or CI, system dependencies may require:

```sh
npx playwright install --with-deps chromium firefox webkit
```

---

## Project structure

```text
apps/web                 React customer interface
apps/edge-api            Hono Worker API
packages/shared          Shared schemas and business values
packages/diagnostic-rules Evidence-first rule engine
packages/measurement     Measurement profiles and adapters
knowledge/               Provider, device and fix knowledge
tests/unit/              Unit tests
tests/workers/           Worker/D1 integration tests
tests/e2e/               Playwright browser tests
migrations/              Append-only D1 migrations
infrastructure/          Terraform environment definitions
docs/                    Architecture and operations documentation
```

---

## What is still disabled

| Capability | Current state |
|---|---|
| Real Internet measurement | Disabled |
| Physical router detection | Not verified |
| Real OCR | Not enabled |
| Real cloud AI | Not enabled |
| Customer authentication provider | Fixture-only development adapter |
| Payments and checkout | Disabled |
| Billplz merchant | Not configured |
| Real refunds | Disabled |
| Staging deployment | Not approved |
| Production deployment | Not approved |
| Lab/pilot fixes | None |

See [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) for the detailed milestone record.

---

## Deploying later

No staging or production deployment is performed in this repository by default.

Before deployment:

1. Create an owner-controlled Cloudflare account.
2. Review [`docs/STAGING_DEPLOYMENT_RUNBOOK.md`](docs/STAGING_DEPLOYMENT_RUNBOOK.md).
3. Review [`docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md`](docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md).
4. Approve infrastructure and cost limits.
5. Configure secure environment secrets.
6. Approve an authorized measurement endpoint.
7. Complete physical device testing.
8. Configure authentication and sandbox payments.
9. Complete legal, tax and privacy review.
10. Apply production settings only after all launch gates pass.

For the consolidated owner checklist, see [`docs/OWNER_LAUNCH_GUIDE.md`](docs/OWNER_LAUNCH_GUIDE.md).

---

## Documentation

- [Master specification](docs/MASTER_SPEC.md)
- [20-milestone roadmap](docs/MASTER_ROADMAP.md)
- [Implementation status](docs/IMPLEMENTATION_STATUS.md)
- [Requirement traceability](docs/REQUIREMENT_TRACEABILITY.md)
- [API reference](docs/API.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Measurement protocol](docs/MEASUREMENT_PROTOCOL.md)
- [Physical testing guide](docs/PHYSICAL_DEVICE_TESTING_GUIDE.md)
- [Security](docs/SECURITY.md)
- [Test matrix](docs/TEST_MATRIX.md)
- [Database design](docs/DATABASE.md)
- [Owner launch guide](docs/OWNER_LAUNCH_GUIDE.md)

---

## Safety rules

- Never invent Internet speed results.
- Never present loopback tests as Internet performance.
- Never collect router or Wi-Fi passwords.
- Never bypass authorized router or carrier restrictions.
- Never mark a fix as lab/pilot verified without real evidence.
- Never enable checkout or external providers without owner approval.

## License

No license has been selected or published. Do not redistribute or commercialize this repository until the owner approves licensing terms.
