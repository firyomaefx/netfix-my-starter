# NetFix MY — Master Product, Architecture & Implementation Prompt

> **Purpose:** Give this entire Markdown file to Claude Code, Codex, Cursor, or another coding agent with access to the project repository. Treat it as the single source of truth for the product, business rules, architecture, security, testing, deployment, and phased delivery.
>
> **Working brand:** NetFix MY. Do not assume the domain `netfix.my`, trademark, or company name is available. Keep branding and public URLs configurable.
>
> **Status:** Product specification, not an existing deployed or validated service. Numerical targets, costs, AI quotas, and vendor fees identified as planning assumptions must be validated before production. Do not claim that a feature works until it is implemented and tested.

---

## 1. Your role and execution instructions

Act as a senior full-stack engineer, network engineer, product architect, security engineer, QA lead, DevOps engineer, and pragmatic SaaS business analyst. Build a production-oriented Malaysian internet diagnostic and guided optimization platform that is affordable, trustworthy, evidence-based, and economical to operate.

Work directly in the repository when available. If the repository is empty, initialize it. If it already contains code, inspect it, preserve useful existing functionality, and make incremental changes. Do not rewrite working modules unnecessarily.

### Execution contract

1. Read this entire specification before making architectural changes. Inspect the repository, available toolchain, and current infrastructure configuration.
2. Produce a short implementation plan, identify dependencies and blockers, and maintain a checklist in `docs/IMPLEMENTATION_STATUS.md`.
3. Build the project in small, runnable increments, following the phases in Section 20. Start with a real, free diagnostic vertical slice; do not attempt to build every subsystem in one untested change.
4. Use current official documentation to verify runtime support, dependency versions, API contracts, pricing, service terms, and platform limitations. Pin compatible dependency and infrastructure provider versions; commit lockfiles. Never invent model IDs, vendor endpoints, configuration fields, device capabilities, or official support instructions.
5. Prefer free/local/sandbox development. Do not purchase services, create billable production resources, register a domain, send real SMS, accept live payments, or deploy changes to production without the owner's authorization. Do not require external Claude or OpenAI API subscriptions for the initial release.
6. Implement real functionality, migrations, input validation, tests, and operational documentation. Use clearly labeled mocks only for local development, automated tests, and demonstrations. Never substitute mock measurements or fake payment success for production data.
7. Do not claim successful deployment, successful tests, working router compatibility, measured cost savings, or customer outcomes without evidence. Report commands actually run, results, untested items, risks, and required owner actions. If a tool, device, credential, or service is unavailable, implement and test what can be verified, leave the remaining capability disabled, and document the blocker.
8. Keep the owner-facing setup instructions beginner-friendly: exact files, commands, required accounts, environment configuration, and verification steps for Windows/macOS where applicable.
9. Make reasonable, reversible engineering decisions without repeatedly asking questions. Escalate only decisions that materially affect spending, legal obligations, security, production data, or product scope. Never bypass a safety or release gate to finish a task.
10. Update the implementation status and documentation after each phase. Do not mark a phase complete until its acceptance criteria are satisfied.

## 2. Product vision and positioning

Build an independent Malaysian internet troubleshooting platform, not a generic AI chatbot, VPN booster, or ordinary speed test.

The core value proposition:

> Diagnose for free. Pay only when a compatible, evidence-supported solution is available. Follow the fix, measure the improvement, and return whenever necessary during the purchased six-month period.

Proposed Malay marketing copy (review before publishing):

- **WiFi slow? Mobile data pun slow?**
- Semak punca masalah internet anda secara percuma.
- Bantu optimumkan kelajuan dan kestabilan sambungan.
- Bayar sekali untuk akses 6 bulan. Tiada langganan automatik.
- Tak boleh bantu? Tak perlu bayar.
- Jaminan wang dikembalikan dalam 7 hari, tertakluk pada syarat yang jelas dan hak pengguna.

Do not promise impossible speeds, permanent uptime, guaranteed 5G coverage, guaranteed game-server ping, or a universal ability to fix all networks. The product helps improve measurable performance when an appropriate fix exists. It cannot increase a customer's ISP subscription capacity, bypass carrier throttling or quotas, repair damaged hardware, control cellular towers, or override ISP-managed restrictions.

### Target customers

Malaysian households, mobile users, gamers, remote workers, students, families managing several devices, small businesses, homestays, and users who pay for high-speed internet but experience poor performance. Support Malaysia-wide use, including Sabah and Sarawak, without assuming an urban fibre connection or uniform cellular coverage.

### Supported experience

A responsive web application/PWA on current iPhone Safari, Android Chrome, desktop Chrome/Edge, Firefox, and Safari where feasible. Initial diagnosis and guided fixes require no installed companion application. Explicitly communicate when a feature is not available in a particular browser or device. Optional deeper local integrations are a later feature, not a prerequisite for launch.

## 3. Non-negotiable business rules

### 3.1 Products and prices

| Product ID | Customer-facing product | Price (MYR) | Price (sen) | License unit | Validity |
|---|---|---:|---:|---|---|
| `mobile` | Mobile Data Doctor | RM9.90 | 990 | One registered smartphone | 6 calendar months |
| `home_wifi` | Home Wi-Fi Doctor | RM19.90 | 1990 | One registered router | 6 calendar months |
| `mobile_broadband` | 4G/5G Broadband Doctor | RM19.90 | 1990 | One registered SIM-based router | 6 calendar months |

- The prices above are the **final customer-facing prices, inclusive of applicable taxes**, not prices to which an additional tax is automatically added.
- One-time payment per device for six months. Not a lifetime license and not an automatically recurring subscription.
- Use one verified customer account with email or phone login. The same account can manage many independently registered smartphones and routers, including authorized family devices. No arbitrary small device-count maximum; use abuse safeguards and scalable pagination.
- Each device requires its own valid entitlement. One purchase must not unlock unrelated devices. Home Wi-Fi and cellular broadband routers are alternative router product classifications; do not charge twice for the same physical router for the same service term solely because its connection category changes. Support a reviewed reclassification workflow.
- Free diagnosis is available without payment, including for unsupported devices, healthy connections, and expired licenses. Prefer no login for initial diagnosis; require a verified account before checkout or saving an identifiable device permanently.
- Offer payment **only** after the free diagnostic phase establishes a plausible, actionable, verified, compatible fix, with adequate evidence and clear success criteria. If evidence is insufficient, the issue is external, the device is unsupported for the proposed fix, or no useful optimization exists, provide free recommendations and do not charge. Do not manufacture a problem to improve conversion.
- A currently licensed device receives supported repeat troubleshooting at no additional charge during the term, subject to disclosed reasonable-use controls and a defined advanced AI allowance. Standard verified guides and basic checks remain available even if optional AI allowances are exhausted.
- No auto debit. Manual renewal only. An expired license loses access to paid functionality but retains free diagnosis and permitted previous summaries. Renewal offers must not misrepresent the need for a fix. Require a current actionable, compatible solution before a new paid optimization/renewal checkout; an active customer may explicitly renew early after an eligible check.
- Every eligible purchase includes a seven-day measurable-improvement money-back guarantee, without limiting statutory consumer rights. A valid refund revokes the entitlement funded by that refunded purchase, not unrelated devices or other valid paid periods.
- Do not upsell a more expensive internet package, additional device, AI credit, hardware, or VPN as a prerequisite for basic diagnosis. Optional future products require separate owner approval.

### 3.2 License time semantics

- Store server-generated timestamps in UTC. Display customer-facing dates/times in Malaysia time (UTC+8; use an appropriate IANA timezone such as `Asia/Kuching`).
- Start validity at confirmed payment activation, using trusted server-side time; never rely on the browser clock.
- Six **calendar** months, not 180 or 183 fixed days. Define a deterministic calendar-month-addition function that clamps to the last valid day of the target month when necessary. Document the exact convention and unit-test month-end, leap-year, and timezone boundary cases.
- Active iff `starts_at <= now < expires_at`, payment/entitlement remains valid, and entitlement is not revoked or suspended for a documented reason.
- Early manual renewal extends from the current valid expiry. Renewal after expiry starts a new term from verified activation. Maintain purchase-level entitlement records and calculate effective coverage correctly after refunds, including chained early renewals; avoid double-extension and unintended gaps.
- Refund guarantee window: seven days from each eligible purchase/activation, using trusted timestamps. Allow a claim opened within the window to be reviewed after the window ends. A later legal or exceptional claim remains reviewable.
- Store price, product, tax treatment, offer, terms version, and entitlement validity as immutable purchase snapshots. Future price or tax changes must not rewrite old orders.

### 3.3 Identity and device binding

- One account may have linked verified email and phone identities. Use a reputable managed identity provider or a reviewed authentication library. Prefer email magic links/passkeys or equivalent low-cost methods; phone verification/login must use a legitimate provider with configurable SMS budgets and abuse controls. Do not implement insecure custom OTP generation or use a shared account as a substitute for user authentication.
- Account linking requires proof of control of both identities, explicit confirmation, session security, and duplicate-account handling. Never merge accounts based solely on matching unverified identifiers.
- A browser cannot reliably read router MAC addresses, serial numbers, BSSID/SSID, phone IMEI, SIM identifiers, or a permanent device identity. Public IP, ASN, model, browser characteristics, and Wi-Fi names are not proof of physical identity. NAT, CGNAT, dynamic IPs, dual-SIM, VPNs, browser resets, and router replacements are normal.
- Use a random per-installation identifier stored locally where appropriate, an account-owned device record, model/firmware/OS confirmation, supported local identity checks if available, and server-side risk signals. Label identity assurance as `self_reported`, `locally_observed`, or `verified_integration` (or an equivalent documented scheme). Never label browser-only identity as cryptographically verified.
- Do not collect IMEI, SIM serials, Apple/Google account passwords, router admin passwords, or Wi-Fi passwords. Do not use invasive browser fingerprinting. If a supported router integration legitimately returns a stable identifier, derive a scoped keyed HMAC server-side or via a documented secure design; avoid retaining raw hardware identifiers. Any optional serial verification must be purpose-limited, separately consented to, and not treated as conclusive proof.
- Enforce server-side ownership and entitlement on every paid operation. Limit one active paid optimization session per device/license, with short session leases and recovery for interrupted sessions; allow account access on multiple browsers and devices. A customer can use their phone or laptop to troubleshoot the same registered router.
- Support reviewed device replacement/rebinding for broken ISP routers, replaced phones, browser-storage loss, or legitimate changes. Record reason and review decision, revoke superseded binding, apply cooldown/risk review if appropriate, and preserve purchased validity without enabling routine sharing. Avoid automatic denial based on IP changes.
- Refund and abuse decisions must be evidence-based, proportionate, and appealable. No claim of foolproof browser-only device locking.

## 4. Customer journeys and UX

### 4.1 End-to-end state machine

Use a server-enforced, resumable workflow. A suggested state sequence is:

```mermaid
flowchart TD
    A[Anonymous visitor selects connection type] --> B[Consent, symptom and plan]
    B --> C[Identify device and confirm context]
    C --> D[Run budgeted free baseline and isolation tests]
    D --> E[Rules evaluate evidence and verified fixes]
    E -->|Healthy or external or unsupported or inconclusive| F[Free findings and practical recommendations]
    F --> G[Optional retest or ISP support report]
    E -->|Eligible and active device license| J[Guided optimization]
    E -->|Eligible and no valid license| H[Explain proposed fix and price]
    H --> I[Verify account and device, checkout]
    I -->|Verified payment| J
    I -->|Failed or pending| K[Recover payment state, no entitlement]
    J --> L[Change one setting at a time and retest]
    L --> M{Meaningful improvement without material regression?}
    M -->|Yes| N[Short stability check and report]
    M -->|No or inconclusive| O[Restore where applicable, investigate or escalate]
    O --> P[Refund review when eligible]
    N --> Q[Optional next-day recheck and six-month dashboard access]
```

Explicit states should cover draft, consented, device identification pending, baseline running, baseline incomplete, analysis pending, further tests required, no paid fix, eligible, payment pending, payment failed/cancelled, license active, optimizing, awaiting user confirmation, verification pending, improved, unresolved, recovery required, refund requested, refund approved/rejected/disbursed, and expired. Implement valid transitions and idempotency; do not rely on frontend routing for enforcement.

### 4.2 Website pages

- `/` — Home: choose Home Wi-Fi, Mobile Data, or 4G/5G Broadband. Show exact six-month prices, free-first promise, privacy, and clear guarantee terms.
- `/diagnose` — Connection type, symptom, user authorization, test-data notice, plan/provider confirmation.
- `/diagnose/device` — Automatic supported detection, manual model search, image/screenshot identification with privacy guidance.
- `/diagnose/test` — Live test progress, metric units, estimated data consumed, stop/retry buttons, foreground/incomplete states.
- `/diagnose/results` — Measurements, likely causes, supporting evidence, limitations, confidence, next free tests, and payment eligibility.
- `/login`, `/account` — Email/phone authentication, account linking, session management, recovery, and privacy controls.
- `/checkout` — Device, product, six-month validity, tax-inclusive amount, exact service offered, success criteria, guarantee and consent, payment method.
- `/payment/return` — Poll verified backend payment state, including pending and failed states; no success based on URL alone.
- `/dashboard`, `/devices`, `/devices/:id` — Multiple registered devices, active/expired/never activated/refunded status, days remaining, prior results, new diagnosis, manual renewal, device replacement.
- `/fix/:sessionId` — One step at a time, prerequisite checks, screenshots/official references, previous setting, approve, record completion, retest, recovery.
- `/report/:sessionId` — Before/after comparable tests, stability, action history, outcome, remaining limitations, downloadable/printable report, optional ISP complaint evidence.
- `/renew/:deviceId` — Manual eligible renewal, current and new expiry, price confirmation.
- `/refund` and `/refund/:id` — Claim, relevant evidence, missing-evidence alternative, status, explanation, appeal/support contact.
- `/privacy`, `/terms`, `/refund-policy`, `/support` — Published, versioned policies, owner contact and legal identity once provided.
- `/admin/*` — Separately protected operational console; no public customer access.

### 4.3 UI and accessibility requirements

Build a fast, professional, mobile-first UI in React/TypeScript. Use Tailwind CSS and accessible component primitives (e.g. shadcn/ui where compatible) without unnecessary heavy animation. Design language: clear white/neutral surfaces, deep green/navy, accessible green for verified success, amber for attention, red for actual failure. Keep a configurable brand theme. Do not rely on color alone. Support keyboard navigation, readable contrast, screen readers, focus management, touch targets, reduced motion, meaningful loading/error/empty states, and WCAG 2.2 AA-oriented checks.

Provide Bahasa Melayu (natural Malaysian wording) and English from versioned locale files. Localize instructions, notifications, reports, guarantees, error messages, prices, dates and accessibility labels; preserve technical metric units. Never translate device setting labels in a way that prevents finding them; show official OS labels when useful. Use concise ordinary-language explanations and optional technical detail.

Keep diagnosis progress resumable across app switches, page reloads, payments, and temporary network loss. Implement PWA/offline caching for the app shell and safe public/current recovery instructions. Do not cache secrets, authenticated responses, customer evidence, or payment pages in a shared service worker cache. Local draft data must be minimized, scoped, expiring, cleared on logout where appropriate, and synchronized safely after reconnect. No claim that background PWA activity continuously monitors connectivity on iOS/Android; test visibility and network transitions.

Show real states rather than deceptive demonstrations. Example screenshots/reports used in marketing must be visibly labeled simulated until genuine consented customer outcomes exist.

## 5. Network diagnostics: real measurements, not AI guesses

### 5.1 Measurement architecture

Speed and latency tests must originate on the customer device in the browser against an authorized measurement endpoint. A server-to-server speed test is not the customer's speed. Cloudflare request metadata such as ASN and network organization may estimate the ISP, but cannot identify a physical router, retail reseller, actual cellular mode, or subscribed plan reliably. Ask the user to confirm ISP/telco, plan, connection type, and VPN/proxy status as needed; do not treat an ASN as definitive.

Evaluate `@cloudflare/speedtest` or an equivalent licensed measurement engine behind an abstraction. Verify current library/API versions, commercial endpoint usage terms, telemetry behavior, rate limits, and actual cost before production. The open-source code license does not grant unlimited commercial use of hosted public measurement endpoints. If required, provision an authorized dedicated endpoint, licensed service, or self-hosted LibreSpeed-compatible infrastructure; explicitly verify its hosting and bandwidth terms, not simply assume a free public service is acceptable. Do not silently send data to a third party. Disable optional telemetry if supported and appropriate; otherwise disclose and obtain the applicable consent before using it.

The test adapter must support:

- Download and upload throughput (Mbps, decimal units; document calculation).
- Idle latency and separate latency under download/upload load (ms); report appropriate summary percentiles and sample count, not just a single ping.
- Jitter defined consistently from measured latency samples. Document methodology and limitations.
- HTTP request failures/timeouts and connection interruption observations. Do not call these ICMP ping, radio packet loss, or game packet loss. Actual packet loss must use a valid measured method such as properly configured WebRTC/TURN-based testing; if unavailable report `not_measured` rather than 0%.
- Bounded stability probes in the foreground; capture interruptions, timestamped samples, browser visibility, network changes, and observed endpoint failures. Background throttling or suspended tabs must be marked inconclusive, not customer network failure.
- Measurement endpoint ID, approximate region, protocol/method, software/config version, client and server observation timestamps, elapsed time, bytes attempted/observed, errors, sample counts, test quality flags, and user-confirmed test context. Record provenance and units.
- Adaptive measurement sizes, concurrency caps, timeouts, cancellation, retry limits, conservative mobile data budgets, and transparent estimated/actual consumption where possible. Keep test traffic out of the ordinary business API and evidence storage.
- Server-observed transfer sizes/timing and one-use signed test session/challenge IDs where supported. Validate plausible ranges, freshness, session association, replay and duplicates. Browser metrics remain untrusted and cannot be made tamper-proof; label provenance accurately.
- Consistent test endpoint, device, physical location, connection type, network mode, time context, and methodology for before/after comparisons wherever possible. Keep endpoint/version and data budget compatible. Detect and report major confounders.
- Avoid using a single test as proof of an ISP fault. Internet performance depends on server path, device, wireless environment, and time of day. Use comparative tests where available.

### 5.2 Initial data budgets and test modes (tunable engineering targets)

| Mode | Target transfer budget | Notes |
|---|---:|---|
| Mobile quick health check | 2–5 MB | Lightweight latency/availability plus limited throughput estimate if suitable |
| Mobile free diagnosis | 10–20 MB | Default conservative cap |
| Mobile advanced verification | 50–100 MB | Explicit user consent |
| Full high-speed 5G test | 100–300 MB or more only with explicit consent | Use adaptive test size; do not promise accurate multi-gigabit estimates from tiny transfers |
| Home Wi-Fi/5G router diagnosis | 50–200 MB initially | Adaptive to speed and connection type; warn for metered broadband |
| Light stability check | 1–5 MB target | Short bounded foreground probe; no constant heavy transfers |

Show data budget and likely measurement trade-offs before each test; account for aggregate bytes across all subtests and retries. Offer a low-data option. If the cap prevents reliable throughput estimation, report a lower-confidence/inconclusive result and offer a larger optional test. Never silently exhaust a mobile data quota. Do not schedule large tests in the background.

### 5.3 Test isolation and symptoms

Ask a short, adaptive set of questions: connection type; provider; subscribed/advertised speed or plan (unknown permitted); affected device(s); main symptom (slow downloads, unstable connection, high gaming latency, video buffering, weak room coverage, 5G/4G switching, intermittent outages); duration/time of day; current Wi-Fi/mobile radio mode as confirmed; whether other devices are downloading; data quota/FUP and VPN where relevant. Avoid unnecessary personal details.

Useful comparisons: near router vs problem room; Ethernet vs Wi-Fi when possible; same device vs another authorized device; idle vs loaded connection; different times of day; 4G/LTE vs 5G; indoor vs safe alternate location; with/without optional VPN when safe and authorized. Never require an employee to disable a company-mandated VPN or security policy. Do not ask people to test while driving or in unsafe locations.

### 5.4 Verification and outcome engine

Before checkout, define the original symptom, baseline metric(s), test protocol, proposed fix, expected outcome and measurable success criteria. Use a versioned metric policy, with conservative initial thresholds validated in beta. Example candidate thresholds, **not guarantees**: a repeatable throughput gain exceeding both normal baseline variation and a material percentage/absolute change; a material reduction in loaded latency/jitter with no unacceptable throughput or stability regression; fewer observed connection interruptions under comparable conditions. Do not use one universal Mbps threshold or hard-code unvalidated rules as facts.

Prefer at least three comparable valid trials before and after where data/time allows; use robust summaries (median, variation, sample count, relevant percentiles) and distinguish uncertain results. For low-data mobile tests, use a suitable lighter protocol and state limitations; do not force expensive retests for refund eligibility. Compare the customer's goal-specific metrics (speed, gaming/video stability, coverage). Stop or advise restoring previous settings when a change worsens important metrics. Report `improved`, `no_meaningful_improvement`, `inconclusive`, `regressed`, or `external_issue` honestly. Record user-reported symptom resolution separately.

Provide a bounded foreground stability check (e.g. 2–10 minutes, configurable), optional follow-up test the next day, and a report showing test conditions, limitations, actions taken, before/after absolute and percentage changes (avoid divide-by-zero), remaining issues, and recovery instructions. Do not imply a brief test proves permanent stability. No in-game latency claims without an authorized game-specific measurement; public test endpoint latency is a proxy only.

## 6. Device identification and privacy-safe uploads

### 6.1 Router identification: three paths

1. **Automatic, when compatible and authorized:** Request browser local network access only after explicit customer consent and an explanation. Use a supported, narrowly scoped integration and known management endpoint (customer-confirmed or supported discovery); honor permission denial and browser same-origin/CORS, local/private network and mixed-content policies. Do not indiscriminately scan private IP ranges or ports, bypass browser protections, guess passwords, exploit routers, enable remote admin, or send cloud traffic to private addresses. Cloudflare servers cannot directly access the customer's LAN router. A permitted request alone does not confer admin access. Mark unavailable/blocked detection gracefully; never fabricate detected model information.
2. **Manual:** Search supported brand/model/firmware from a maintained catalog; allow unknown model and hardware revision input. Ask the customer to verify model and firmware using the device label or official administration/app interface. Distinguish ISP-issued firmware from retail variants.
3. **Image/screenshot:** Provide a photo guide showing where model labels are usually found (underneath/back of router) and what to include. Ask the user to cover passwords, QR codes, MAC addresses, serials, account numbers, phone numbers and unrelated label details. Use client-side crop/redaction preview, remove metadata/EXIF, and compress before upload. Prefer local OCR such as Tesseract.js, with lazy loading and manual input fallback. Use a verified supported vision model through Workers AI only if necessary, after consent and budget checks. Return candidate model/brand with uncertainty and require user confirmation. Do not infer firmware or capabilities from appearance alone.

Images: accept only documented supported types (e.g. JPEG/PNG/WebP), validate real file signatures and decoded dimensions, handle unsupported formats with a friendly message, reject malformed/decompression-bomb content, and avoid executable SVG/HTML. Initial target max 1 MB after compression and two attempts per session, configurable. Never create a public image bucket. Do not send an unredacted image to AI. Prefer ephemeral processing and delete raw images as soon as identification is complete; retain only confirmed non-sensitive model metadata and appropriate audit event. If a photo appears to contain a secret, block submission or prompt redaction, and purge any inadvertently received material under the incident policy.

### 6.2 Smartphone identification

Detect OS and coarse browser capability where available, but user confirms iPhone/Android, exact model, OS version, carrier, data SIM, 4G/LTE/5G indicator and plan. Android browsers may expose limited model/network information; iOS and other browsers often do not. The Network Information API's `effectiveType` describes an estimated connection class, not actual LTE/5G radio mode. Never equate it with hardware mode.

Offer a manual model field/catalog and optional screenshot of Settings > About / About phone with model and OS version only. Hide IMEI, serial, phone number, account and SIM details. A browser cannot reliably read signal dBm, cell tower IDs, active cellular band, remaining quota, or change protected network settings. Use clearly labeled manual/user-reported observations and optional future native diagnostics.

For mobile tests, guide user to turn Wi-Fi off in the phone's actual Settings (especially on iOS, where Control Center behavior differs), ensure mobile data is enabled, confirm correct data SIM, and return to the web app. Warn of data charges. Pause when connectivity changes or the tab is backgrounded; resume safely. No need for Apple ID, Google credentials or carrier account password.

## 7. Troubleshooting engine and verified knowledge base

### 7.1 Deterministic rules first

Implement a pure, versioned TypeScript diagnostic/rules engine shared where appropriate by the browser and Worker, with authoritative eligibility decisions computed server-side. It should classify probable causes, evidence quality, missing tests, compatibility, severity, uncertainty, fix candidates, and whether an issue is actionable. Rules must trigger appropriate follow-up tests instead of pretending to establish root cause from weak evidence.

Initial rule IDs and topics (expand with evidence and tests):

| Rule | Topic |
|---|---|
| `WIFI-001` | Throughput relative to confirmed plan/device capabilities |
| `WIFI-002` | Coverage difference across locations |
| `WIFI-003` | Possible wireless congestion or unsuitable band/channel |
| `WIFI-004` | Excessive latency under load / possible bufferbloat |
| `WIFI-005` | Single-device vs multiple-device bottleneck |
| `WIFI-006` | Possible ISP/upstream issue (after isolation) |
| `WIFI-007` | Mesh placement/backhaul and Ethernet negotiation limitations |
| `WIFI-008` | DNS lookup issue vs actual throughput problem |
| `MOB-001` | 4G vs 5G stability/mode comparison |
| `MOB-002` | Possible poor indoor coverage |
| `MOB-003` | Possible quota/FUP/throttling, confirm in official telco app |
| `MOB-004` | Mobile gaming/video call latency and jitter |
| `MOB-005` | Competing downloads/background activity |
| `MOB-006` | Mobile settings/SIM/carrier/APN issue |
| `MOB-007` | Possible carrier outage, congestion or hardware limitation |
| `BB-001` | SIM router placement and coverage |
| `BB-002` | 4G/5G router stability and network mode |
| `BB-003` | Distinguish cellular WAN bottleneck from Wi-Fi LAN bottleneck |

Examples: low near-router speed vs plan is a possible bottleneck, not proof; good Ethernet and poor Wi-Fi suggests wireless issue; good near-router and poor bedroom suggests coverage; high loaded-minus-idle latency suggests queueing/congestion; low speed near a known plan cap suggests a possible restriction only after user confirms current quota/plan. Candidate thresholds (e.g. loaded-latency increase of 50 or 100 ms) are starting heuristics to test, not universal facts. Unknown values must remain unknown, not zero.

### 7.2 Knowledge base content

Maintain source-traceable, versioned, bilingual router/phone/telco guides. Seed catalog entries as **unverified** until official documentation and appropriate device testing are available. Do not mark a model as supported for payment just because it exists in a public catalog or GitHub repository.

Candidate Malaysian ISP/provider coverage: Unifi, Maxis Fibre, TIME, CelcomDigi Fibre, relevant local providers and independent routers; mobile carriers/brands including CelcomDigi, Maxis, Hotlink, U Mobile, Yes, Unifi Mobile, Tune Talk and others after verification. Do not assume current commercial plans, coverage, or brand relationships; maintain effective dates and source URLs.

Candidate router families/models to investigate, not preapproved: Unifi D-Link DIR-X1860Z/DIR-X3060Z, FiberHome SR1041Y, Zyxel EX3220-T0; TIME Huawei HG8145X6/HG8145B7N/HN8245X6/HG8145V5; TP-Link Archer/Deco, ASUS, OpenWrt, Huawei/ZTE/Nokia and SIM-based broadband routers as demand warrants. Verify exact ISP firmware and hardware revision; never use a similarly named model's instructions blindly. Smartphone coverage: current supported iOS and major Android variants (Pixel, Samsung, Xiaomi/Redmi, OPPO, Vivo and other common models) with model/OS-specific paths.

For each fix record: immutable fix ID/version; product/issue IDs; manufacturer/model/hardware revision/ISP firmware or OS range; source URL and retrieval date; official instructions; prerequisites; evidence requirements; excluded conditions; risk level; allowed settings; step-by-step bilingual instructions; what to save before changing; expected temporary interruption; user consent; test/verification procedure and outcome policy; rollback/recovery; supported integration capabilities; test evidence/device matrix; reviewer/approval status; published/disabled status; last review and expiry/staleness policy. Separate `documented`, `lab_verified`, `pilot_verified`, and `disabled` (or equivalent) statuses. Paid eligibility requires owner-approved verified status and matching prerequisites, not merely a documentation link. Allow safe universal fixes to be approved for explicit device classes after validation.

Store curated structured entries in version-controlled `knowledge/` with schema validation and an admin publishing workflow; store active metadata in D1, larger approved guides/assets in private R2 or static assets as appropriate. Add search by model/OS/provider, effective date and capability. RAG/retrieval can use indexed structured queries initially; add Vectorize only if validated search needs justify it. No blind scraping of private/admin portals; comply with source and open-source license requirements, preserve notices, and use official/authorized screenshots or original diagrams.

### 7.3 Home Wi-Fi guided fixes

Support safe, verified workflows for: connection band (2.4 vs 5 GHz; 6 GHz only if supported), channel congestion where actual measurements/authorized router data exist, channel width and band steering where documented, placement and mesh positioning, wired reference tests, device-specific settings, competing downloads, bufferbloat investigation and vendor-supported QoS/SQM where actually available, DNS resolution troubleshooting (DNS changes do not inherently raise Mbps), outdated hardware limitations, and legitimate connected-device review/security recommendations where authorized. Do not automatically disconnect unknown devices or expose their details unnecessarily.

The website cannot generally scan nearby Wi-Fi channels, read exact RSSI, inventory connected devices, or obtain router stats from a normal browser. Offer guided/manual observations or supported local integrations; never invent them. Router model is not proof of settings or hardware revision. Avoid paid config changes when evidence or compatible recovery is missing.

For settings that require login, open the official local router UI or vendor app and guide the customer through verified instructions. The customer enters credentials **there**, not on NetFix MY. Show previous setting, change, possible disconnection, and reversal path. Change one setting at a time. Protect ISP provisioning, PPPoE, VLAN, VoIP, IPTV, WAN authentication, firewall, encryption and remote-management settings. No factory reset, firmware flashing, unlocking hidden admin, or security downgrade as an automatic optimization. Any exceptional last-resort procedure belongs in a reviewed official support workflow, not ordinary paid automation.

### 7.4 Mobile Data Doctor (iPhone and Android)

Offer goal selection: fastest practical downloads, stable gaming/video calls, or balanced performance. A faster 5G result is not automatically preferable to a more stable LTE result. Compare under equivalent location/time/test conditions. Recommend reverting a worse mode and explain tradeoffs (coverage, battery, throughput, availability).

Supported guided actions after verification:

- iPhone: compare 5G Auto/5G On/LTE where offered by carrier/device; correct mobile data SIM; carrier settings update; Low Data Mode/Low Power Mode assessment as relevant; authorized VPN comparison; temporary reconnection; official APN verification only where carrier permits; network settings reset only as a clearly warned last resort.
- Android: compare preferred network modes where offered; correct dual-SIM data line; official APN reset to carrier defaults; automatic carrier selection; adaptive connectivity if supported; Data Saver/background app review; Private DNS troubleshooting when relevant; authorized VPN comparison; reconnect; network reset only as a warned last resort.
- No installation of unofficial configuration profiles, untrusted certificates, random APNs, root/jailbreak, hidden service-menu tweaks, security disabling, FUP bypass, or claims of tower control. Warn about saved Wi-Fi/VPN/Bluetooth or other settings that the documented reset may remove; use official device-specific instructions. Do not reset as a routine fix.
- Weak signal, tower congestion, outage, hardware antenna issues, exhausted quota, plan cap, unsupported service and no coverage must receive useful free guidance when no safe fix is available. Direct users to official telco app/help/coverage resources, current JENDELA/MCMC resources as verified, and optional evidence report. Never ask for telco login credentials. An apparent speed cap alone is not proof of throttling.

### 7.5 4G/5G Broadband Doctor

Reuse home Wi-Fi and mobile WAN isolation. Determine if the limiting link is the router's cellular uplink or the customer's Wi-Fi. Compare wired/near-router results where possible, authorized router radio/signal metrics if available, safe placement, and supported network modes. Consider metered/FUP plans. Only guide official compatible settings; no unverified band locking, antenna modifications, bypassing provider limitations or remote administration exposure. Treat inability to access a carrier-locked router as unsupported for that specific operation, not a reason to bypass restrictions.

### 7.6 Optional coverage and gaming features

Build a simple room-by-room comparison using customer-defined labels and comparable short tests (no exact address needed). Offer a coverage assessment/heatmap only when based on real measurements, with caveats. Optional future aggregated Malaysian performance insights require separate opt-in, coarse location, minimization, aggregation thresholds, representativeness checks and no exposure of personal household locations. No telco ranking based on sparse or biased data.

Gaming profile should prioritize latency under load, jitter, interruption and throughput tradeoffs; distinguish measurement endpoint latency from game-server latency. Do not implement a VPN booster or traffic interception service as part of this product. If a future VPN/routing product is considered, require independent business, privacy, security and cost review.

## 8. AI architecture and budgets

### 8.1 Use AI as an assistant, not the authority

Use the deterministic rule engine and approved knowledge base for ordinary free diagnosis and supported solutions. No external AI subscription is required for the initial product. The platform must be useful without any AI service enabled. Use Cloudflare Workers AI selectively for structured explanations, Malay/English personalization, candidate device-label recognition after redaction, and complex guided troubleshooting. An external Claude/OpenAI/Gemini API is an optional future adapter, disabled by default and subject to separate budget approval. Consumer ChatGPT/Claude subscriptions are not the same as API billing. Customers never need their own AI account or API keys.

Use a provider abstraction with model IDs and limits in configuration; verify actual current Workers AI model catalog and pricing. Select a low-cost, capable model via an evaluation set of Malaysian router/mobile cases, not unverified benchmark claims. Evaluate multilingual clarity, structured-output accuracy, refusal to invent settings, compatibility awareness, safety, token use, latency, and cost. Consider a currently supported economical Gemma/GPT-OSS-class or equivalent text model; use vision only where genuinely needed. Do not hard-code obsolete or speculative model IDs. Escalation to a more costly model requires a configured approved budget and a clear reason.

AI input: minimal sanitized diagnostic metrics, user-confirmed device/OS/firmware and symptom, available evidence, current approved fix IDs and relevant documented excerpts. Strip secrets, personal identifiers, unnecessary logs, raw network identifiers and unrelated information. AI output: schema-validated structured findings, evidence references, uncertainty, suggested next tests, allowed fix IDs and localized explanation. The model must not produce executable commands, raw router HTTP requests, arbitrary tool invocations, made-up settings, payment authorization, binding decisions, refund denial or security-policy changes. Treat customer input, OCR, router labels, device responses, retrieved docs and AI output as untrusted data; defend against prompt injection. Reject hallucinated fix IDs and invalid outputs; fall back to curated text.

Use an approved structured retrieval approach (RAG only as needed). Store prompt version, model/provider, measured/estimated token counts, reason for call, latency, cost estimate and safe status, not full sensitive prompts by default. Never log secrets. Cache reusable generic explanations or verified public guidance using versioned non-personal keys; never share customer-specific responses across accounts. Provide a circuit breaker and deterministic fallback when AI is unavailable or quota is exhausted.

### 8.2 Initial proposed controls (configurable, not fixed vendor limits)

| Resource | Initial budget/limit |
|---|---|
| Free complete diagnostics | 3/day per appropriate session/account/risk context, with legitimate follow-up allowance |
| Image recognition | 2 attempts/session; prefer local OCR |
| Upload size | 1 MB after compression, with decoded-size limit |
| Ordinary AI output | At most 1,000 tokens target; bound input and reasoning usage where supported |
| Mobile advanced AI | 20 requests per six-month license |
| Router advanced AI | 40 requests per six-month license |
| Concurrent paid optimization | 1 active session per device/license |
| Initial global AI daily budget | RM2 (planning cap) |
| Initial global AI monthly budget | RM30 (planning cap) |
| Basic tests and standard guides | Reasonable use during active entitlement; prevent automated abuse, allow genuine retests |

Do not advertise "unlimited AI" or hide quotas from customers. The owner can adjust limits for new purchases and operational safety; preserve the advertised entitlement and offer fair remedies for existing customers if material functionality cannot be delivered. No mandatory extra AI credits or subscription.

Enforce budgets atomically server-side with reservation/reconciliation or a suitable consistent coordination mechanism (e.g. Durable Objects or guarded database transactions). Guard request count, concurrency, estimated max token cost, actual billable usage when returned, model fallback, and per-account/device/session/IP risk signals. Account for provider billing delays, retries and images. Use Turnstile and rate limits for expensive public operations, verify tokens on server, avoid penalizing legitimate users behind shared CGNAT. Use hard application-level kill switches; billing alerts alone cannot guarantee a cloud bill cap. Limit speed-test traffic and external service costs separately. Show actual vs estimated cost in admin; reconcile against invoices.

## 9. Technology architecture and language strategy

### 9.1 Architecture decision

**Use Terraform from day one for supported infrastructure, TypeScript for the browser and Cloudflare edge backend, and Go (Golang) progressively for advanced networking capabilities.** This is the chosen implementation assumption for the master prompt; keep Go optional until it provides a measured benefit. Do not force a Go service or container into every free diagnostic request. No Kubernetes, always-on VPS, or complicated microservice mesh is required for the MVP.

| Layer | Preferred technology |
|---|---|
| Customer and admin UI | React + Vite + TypeScript, responsive PWA |
| Edge API | TypeScript + Hono on Cloudflare Workers, Static Assets |
| Shared schemas | TypeScript + Zod or equivalent, OpenAPI contracts |
| Core diagnostic rules | Pure deterministic TypeScript, independently tested |
| Advanced diagnostics | Go standard networking libraries in an optional service |
| Go runtime | Cloudflare Containers only when justified and currently supported; otherwise an approved portable runtime |
| Local router companion (future) | Go for authorized LAN operations, signed distribution and explicit local consent |
| Database | Cloudflare D1 with migrations and prepared statements |
| Storage | Private Cloudflare R2 for approved assets/reports if needed |
| AI | Workers AI, optional AI Gateway/external adapters later |
| Concurrency/quotas | D1 atomic constraints/transactions or Durable Objects where needed |
| Authentication | Reviewed/managed customer identity solution; Cloudflare Access plus application RBAC for admin |
| Bot/edge protection | Cloudflare Turnstile, rate limits, appropriate security configuration |
| Scheduling | Cloudflare Cron Triggers / approved queues for maintenance and reminders |
| Payment | Billplz sandbox first; FPX and DuitNow QR when approved |
| IaC | Terraform with official Cloudflare provider, secure remote state |
| App deployment | Wrangler/Cloudflare-supported tooling and GitHub Actions |
| Local OCR | Tesseract.js or equivalent, optional verified AI vision fallback |
| Testing | Vitest, browser E2E (e.g. Playwright), Worker-compatible integration tests, Go tests if used |

```mermaid
flowchart LR
    U[Customer browser or PWA] -->|HTTPS app and API| W[Cloudflare Worker: Hono]
    U -->|Budgeted test traffic| T[Authorized measurement endpoint]
    T -.->|Supported test observations| W
    U -.->|Explicitly authorized supported local interaction| R[Customer router]
    W --> D[(D1 accounts, devices, licenses, evidence)]
    W --> S[(Private R2 guides/reports)]
    W --> A[Workers AI optional]
    W --> P[Billplz payment provider]
    P -->|Verified signed callback| W
    W --> G[Optional Go service: advanced public diagnostics]
    W --> N[Email or approved phone provider]
    X[Protected admin UI] --> W
    F[Terraform: supported infrastructure] -.-> W
    F -.-> D
    F -.-> S
    C[GitHub Actions and Wrangler: application releases] -.-> W
```

Keep explicit trust boundaries. A cloud Go process cannot directly access a customer's private router or read protected mobile settings. Browser measurements originate at customer, advanced cloud tests originate at cloud, and local companion tests originate at the authorized LAN; record this distinction. Go may be useful for concurrent DNS/HTTP/TCP/UDP diagnostics, portable services, and future router adapters. Go-to-Wasm is optional only if a benchmark and compatibility review justify it; it does not grant browser/network privileges. Verify current Cloudflare Containers runtime, binding interfaces, pricing, resource limits and lifecycle before adding a container. Keep idle containers asleep or disabled where supported, cap compute and outbound traffic, and never use arbitrary customer-supplied URLs for cloud network probing (SSRF prevention).

### 9.2 Suggested monorepo layout

```text
netfix-my/
├── apps/
│   ├── web/                   # React/PWA, locales, customer/admin screens
│   └── edge-api/              # Worker, Hono routes, services, bindings
├── packages/
│   ├── shared/                # Types, money, dates, schemas, contracts
│   ├── diagnostic-rules/      # Pure rule engine and eligibility
│   ├── measurement/           # Browser test adapters and budgets
│   └── ui/                    # Reusable UI and accessibility primitives (if useful)
├── services/
│   └── diagnostic-engine-go/ # Optional; disabled until justified
├── companion/                 # Future signed local Go companion; no MVP dependency
├── knowledge/
│   ├── routers/
│   ├── smartphones/
│   ├── malaysian-telcos/
│   └── fix-library/
├── infrastructure/
│   ├── modules/
│   └── environments/
│       ├── development/
│       ├── staging/
│       └── production/
├── migrations/                # D1 versioned SQL migrations
├── tests/                     # Integration, E2E, security, fixture cases
├── docs/                      # ADRs, policies, runbooks, costs, status, API docs
├── .github/workflows/
├── .env.example               # Names and placeholders only
├── .gitignore
├── AGENTS.md                  # Concise repo instructions referencing this spec
├── README.md
└── package.json               # Workspace scripts; lockfile committed
```

Choose npm workspaces or an equivalent simple package manager, avoid gratuitous complexity, and document the choice. Use current Cloudflare scaffolding guidance rather than combining incompatible Vite/Wrangler templates. Provide commands to initialize/install, run local frontend+Worker, seed development database, test, build and deploy to staging. An example starting command to verify against current docs is `npm create cloudflare@latest` with the React/Vite template. Do not assume old config examples remain valid. Use `wrangler.jsonc`/supported configuration with explicit bindings and compatibility date. Document local mocks for `request.cf` and AI/payment services. No hidden manual setup.

### 9.3 Infrastructure as Code and CI/CD

Use Terraform for supported Cloudflare account/zone infrastructure such as D1, R2, DNS/custom domain when authorized, Turnstile, Access/security rules, and other supported resources as needed. Verify actual provider resource names and limitations against the pinned provider version. Use explicit ownership boundaries: Terraform provisions infrastructure; Wrangler/CI owns Worker code, application bindings or schedules where appropriate. Never have Terraform and Wrangler repeatedly overwrite the same resource fields. Document the ownership map and how IDs/bindings are passed to deployment. Do not create a billable container, extra database, zone, domain, or paid feature until approved.

Separate development, staging and production accounts/resources or environments with isolated data, secrets, payment credentials, email/phone channels, AI budgets and database migration workflows. Never copy production customer data into lower environments. Use fake fixtures. Secure Terraform state in a supported encrypted remote backend with locking and least-privilege access; document bootstrap. No secrets in Git, Terraform variables checked into Git, Terraform outputs, frontend bundles, logs, or state where avoidable. State may contain sensitive material even when marked sensitive; restrict access, backups and retention. Use scoped deploy tokens, rotate secrets, protect production branches/environments and require approval for destructive plans and production changes. Run `terraform fmt`, `validate`, and reviewed `plan`; apply only when authorized. Protect production database/buckets from accidental deletion with appropriate lifecycle/backup controls.

CI must run lint, typecheck, unit and integration tests, build, security/dependency/secrets scans, migration checks, knowledge schema validation, Terraform validation, and Go formatting/vetting/tests if the module exists. Staging deployments after review, production promotion behind approvals. Pin actions appropriately, use least-privilege CI permissions, avoid secrets on untrusted pull requests. Document rollback for code and forward-compatible DB migrations. Create a backup/export and restore drill plan; IaC is not a backup of customer data. Configure observability, safe error logging, health endpoint, alerts and operational runbooks. Use a staging `workers.dev` address before buying a domain. Keep architecture decisions in ADRs.

## 10. Database, integrity and API contract

### 10.1 Data model

Use D1 migrations, parameterized SQL, foreign keys where supported, uniqueness/check constraints, indexes based on actual queries, and bounded pagination. Use stable opaque IDs (UUID/ULID or equivalent). Store money in integer sen, not floating-point currency. Store measurement values with explicit units and null for unmeasured fields. Use trusted timestamps, immutable event/purchase snapshots, and versioned schemas. Avoid high-frequency per-packet writes; batch summarized samples to control D1 cost.

| Table / logical entity | Essential fields and purpose |
|---|---|
| `users` | ID, status, locale, consent/policy references, created/updated timestamps |
| `auth_identities` | User ID, verified normalized email/phone or external subject, provider, verified timestamp; unique ownership |
| `devices` | Owner ID, product class, nickname, confirmed model/firmware/OS, optional provider/plan, identity assurance, status |
| `device_bindings` | Device ID, scoped installation or supported identity token/hash, method, verification status, replacement history |
| `device_models` | Model/catalog capabilities, firmware/OS variants, documented sources, approval status |
| `providers` / `provider_plans` | Malaysian ISP/telco metadata, plan limits, source/effective dates, review status |
| `products` / `price_versions` | Product code, final price sen, validity, guarantee, tax/terms version |
| `licenses` / `entitlement_periods` | Device, user, purchase/order, start/expiry, status, AI allowance, renewal/refund linkage |
| `diagnostic_sessions` | Anonymous/account owner, device context, state, symptom, consent, rule/test versions, eligibility and timestamps |
| `test_runs` / `test_results` | Session, baseline/verification/follow-up, endpoint, metrics, units, test quality, provenance, data budget, timestamps |
| `diagnostic_findings` | Session, rule version, evidence references, confidence, missing tests, category |
| `fix_library` / `fix_versions` | Approved immutable fix versions, prerequisites, guidance, risks, official sources, verification data, status |
| `optimization_events` | Session, fix/version, step, approval, self-reported/local observation, previous/new allowed value if necessary, outcome, recovery |
| `offers` | User/session/device, eligible fix version, quoted amount, success criteria, expiry, terms/tax snapshot |
| `orders` / `payments` | Idempotency key, provider bill ID, product/device, amount, currency, tax snapshot, status, verified timestamps, provider reference |
| `payment_events` | Deduplicated provider callback/reconciliation evidence, signature verification result; no unnecessary payment PII |
| `refund_requests` / `refund_disbursements` | Purchase, case, reason, evidence, reviewer, decision/appeal, amount, payout status/reference, idempotency |
| `usage_quotas` / `usage_events` | Account/device/global budget periods, AI/test/image/SMS calls, reserved and actual estimated costs |
| `tax_records` / `ledger_entries` | Gross receipts, taxable base, SST, refunds/adjustments, fees, expenses, reserves, invoice references |
| `audit_logs` | Append-only relevant events, actor, server time, entity, action, safe metadata, provenance |
| `notifications` | Expiry/recheck reminders, channel, consent, delivery status, deduplication key |
| `system_settings` / `feature_flags` | Versioned budget, model, thresholds, payment and tax config; admin history |
| `consent_records` / `privacy_requests` | Notice/terms version, purpose and consent where applicable, data requests/deletion lifecycle |

Adapt physical tables to actual implementation; document relationships and constraints. Do not store card numbers, router credentials or full bank account details unnecessarily. For financial/payout workflows, use authorized provider mechanisms and encrypted restricted storage only when legally/operationally required.

Enforce uniqueness of provider bill/transaction IDs, payment processing event IDs, one entitlement allocation per purchase line/device, one active optimization lease per device, and one full refund disbursement per eligible purchase. Use atomic/conditional updates and transactional batches or other verified consistency mechanisms for money, entitlement, quota and state transitions. Never rely on read-then-write race-prone logic. Verify D1's actual transaction/batch semantics. Keep derived cached status separate from authoritative entitlement history.

### 10.2 Suggested APIs (versioned JSON, documented and tested)

Implement equivalent REST endpoints if naming differs; maintain OpenAPI or a clear contract, request/response schemas, consistent error codes and correlation IDs. Public endpoints must be minimal, rate limited and protected as needed. All authenticated endpoints enforce ownership and roles server-side. No arbitrary model-provided command routes.

```text
GET    /api/v1/health
GET    /api/v1/network-context
GET    /api/v1/catalog/devices
GET    /api/v1/catalog/providers
POST   /api/v1/diagnostic-sessions
GET    /api/v1/diagnostic-sessions/:id
PATCH  /api/v1/diagnostic-sessions/:id/context
POST   /api/v1/diagnostic-sessions/:id/identify
POST   /api/v1/diagnostic-sessions/:id/test-tickets
POST   /api/v1/diagnostic-sessions/:id/test-results
POST   /api/v1/diagnostic-sessions/:id/analyze
POST   /api/v1/diagnostic-sessions/:id/ai-assistance
GET    /api/v1/diagnostic-sessions/:id/report
POST   /api/v1/devices
GET    /api/v1/devices
GET    /api/v1/devices/:id
POST   /api/v1/devices/:id/rebind-requests
GET    /api/v1/devices/:id/entitlements
POST   /api/v1/offers
POST   /api/v1/orders
GET    /api/v1/orders/:id
POST   /api/v1/webhooks/billplz
POST   /api/v1/optimization-sessions
POST   /api/v1/optimization-sessions/:id/events
POST   /api/v1/optimization-sessions/:id/verify
POST   /api/v1/refunds
GET    /api/v1/refunds/:id
POST   /api/v1/privacy/requests
GET    /api/v1/admin/metrics
GET    /api/v1/admin/cases
POST   /api/v1/admin/fixes/:id/publish
POST   /api/v1/admin/fixes/:id/disable
POST   /api/v1/admin/refunds/:id/review
POST   /api/v1/admin/refunds/:id/disburse
PATCH  /api/v1/admin/settings
```

Add actual authentication integration routes according to the chosen provider. Anonymous session ownership requires secure, short-lived server-issued tokens/cookies, anti-replay protections and safe one-time account attachment; do not expose sequential IDs or allow public report retrieval. Reports require ownership or explicitly scoped expiring share links with user consent, revocation and redaction. Do not return raw internal evidence or admin-only notes publicly. Implement input constraints, body size limits, schema validation, API versioning, timeouts and safe error handling.

### 10.3 Payment eligibility invariants

The backend alone determines eligibility, offer price and tax snapshot. Require sufficient valid measurement evidence and confirmed context, a current approved compatible fix (with safe recovery where applicable), the user's actual unresolved symptom, documented success criteria, and no active matching entitlement requiring a new charge. A verified universal fix may qualify only when its approved scope matches the context. Expired or disabled fix versions invalidate unpurchased offers; re-evaluate stale offers before checkout. Never grant entitlement on an AI recommendation or client flag alone. Enforce offer expiry and signed/session-bound association with account and device. Handle the rare case of payment confirmation after offer expiry/disable through reconciliation and fair remediation/refund; do not silently pocket money or unlock a disabled unsafe fix.

## 11. Payments, receipts, tax and renewals

### 11.1 Billplz integration

Begin with the official Billplz sandbox and a payment provider abstraction. Verify current docs for bill creation, collections, FPX, DuitNow QR, callback signature algorithm/canonicalization, callback retry behavior, reconciliation, settlement and refund/disbursement capabilities. Never invent endpoints or trust a callback based only on source IP. Do not enable live processing until the owner has completed merchant onboarding, bank/identity verification, applicable activation fees, payment-channel approval and sandbox tests.

Flow: eligible signed offer -> verified account/device -> server-calculated order in sen -> create provider bill with an idempotency/reconciliation strategy -> hosted checkout -> backend verifies signed callback using documented canonicalization and constant-time comparison where appropriate -> check provider bill ID, amount, currency, order binding and paid state -> atomic/idempotent activation -> issue receipt -> redirect/poll customer UI. Verify via provider status/reconciliation API when necessary. Ignore mismatched, forged, duplicate, delayed or out-of-order events without losing legitimate payment recovery. Store minimal callback evidence and reference, not sensitive unnecessary payloads. Handle timeouts between local and provider order creation; never create multiple charges blindly. No access until payment is confirmed by trusted backend evidence.

Prioritize affordable DuitNow QR if available; support FPX and other approved channels as appropriate. A QR must be provider-issued and transaction-bound, not a manually trusted screenshot. Payment redirects are not proof of payment. Show exact final prices before redirect. Use provider-hosted checkout rather than handling card data. Secrets in Cloudflare secret bindings/approved vault; never in frontend, public env, Git, Terraform state, or logs.

Allow multiple device licenses in one account; the initial MVP can support a single-device eligible checkout. A future multi-device cart may save per-transaction fees, but every line must be separately eligible and linked to a device; support partial refunds and idempotent line-level entitlement correctly before enabling it. Do not force users into a bundle.

### 11.2 Tax configuration

The business is intended to be locally registered in Malaysia. Treat Service Tax (SST), not physical-goods Sales Tax, as the working likely classification for this digital/IT service, subject to Royal Malaysian Customs/tax-agent confirmation. Prior planning used 8% service tax and a RM500,000 rolling/expected 12-month threshold for applicable IT services. **These are assumptions to verify against current official guidance and the actual business classification, registration status, effective dates and obligations before launch.** Do not collect tax as if registered when not legally entitled/required. Configure tax applicability, rate and effective date; never hard-code a legal conclusion.

- Final displayed prices stay RM9.90/RM19.90 inclusive of applicable tax. Before registration where tax is not due, show no artificial SST charge. When registered and applicable, calculate inclusive base and tax with integer sen and documented compliant rounding: base approximately gross/(1+rate), tax = gross-base. At 8%, illustrative mobile base RM9.17/tax RM0.73, router base RM18.43/tax RM1.47.
- Record tax snapshot per transaction; support refund/credit-note adjustments under verified applicable rules. Track actual taxable turnover separately from gross cash collected, fees, net revenue, reserves and business income tax. Payment provider SST is an expense, distinct from customer service tax.
- Track rolling historical taxable turnover and reasonable future forecast under applicable registration rules, including renewals and other relevant taxable activities where required. Initial internal alerts at RM350k/RM450k/RM500k, configurable. Under an illustrative 60% mobile/40% router sales mix, average gross price RM13.90 and 3,000 paid licenses/month gives RM500,400 annualized gross sales; this is a planning signal, not definitive legal threshold determination.
- Generate receipts/invoices/credit notes with applicable required particulars and verified business registration info. Investigate current Malaysia e-Invoice obligations, phased dates/thresholds and invoice rules with official LHDN/Customs guidance; make integration/export configurable. Do not invent registration numbers, company details, tax IDs or claim compliance without review.
- Track business income tax separately; projections are before income tax. Do not treat a tax threshold as an exemption from all taxation.

### 11.3 Manual renewal and notifications

Display per-device activation/expiry, remaining days, current benefits, and free recheck. Send consented service reminders at 30, 7, 1 days before expiry and on expiry as an initial configurable cadence; prefer email to control cost. Avoid duplicate reminders, support preferences/unsubscribe for marketing, distinguish necessary account messages. Use idempotent scheduled jobs and delivery tracking; never send real notifications in development. No automatic charging or bank deductions. Reminders should not pressure healthy customers to purchase unnecessarily. Preserve history and correct calendar-month semantics.

## 12. Seven-day guarantee, evidence and refunds

### 12.1 Evidence-by-design

Record every **relevant in-app diagnostic and optimization event**, not everything the customer does on their phone or network. Be transparent about what is captured and why. The evidence trail is both a customer benefit (reproducible results) and fraud reduction, not a surveillance tool or an excuse to deny valid claims.

Events: consent and terms version; session ID; authorized registered device and assurance level; provider/plan/context as user-confirmed; test configuration/version/endpoint; timestamps; raw bounded sample summaries and validated metrics; baseline and post-change tests; diagnostic findings with uncertainty; offered fix/version, eligibility and promised goal-specific success criteria; payment verification; approved troubleshooting steps; customer confirmations or supported local observations; interrupted/recovered steps; before/after comparisons and follow-up; report; usage limits; refund requests, review decisions and disbursement reference.

Record evidence provenance explicitly: `server_observed`, `measurement_endpoint_observed`, `browser_reported`, `user_reported`, `supported_local_integration`, `admin_reviewed`. Do not label a click as proof a router setting actually changed. Append-only application event history with restricted write/read permissions, server timestamps, per-session sequence, replay protection and optionally a keyed/hash-chain integrity mechanism with protected anchors where justified. Explain that this reduces tampering but cannot guarantee truth of client-reported data. Never retain sensitive setting values or credentials. Capture only what is necessary for service, safety, support, refund and fraud purposes.

### 12.2 Guarantee policy and workflow

At checkout clearly explain the seven-day measurable-improvement guarantee, what outcome is being assessed, reasonable comparable-test conditions, how to request help/refund, and that legal consumer rights remain intact. No impossible or vague permanent-performance guarantee. No hidden conditions or burdensome tests.

| Scenario | Expected handling |
|---|---|
| Supported steps completed reasonably, no meaningful improvement | Approve full refund for eligible purchase |
| App misclassified problem or no compatible fix was actually available | Approve full refund; review and disable bad rule/fix if necessary |
| Purchased service was not delivered or app failed | Approve fair remedy/refund; do not blame customer for missing evidence |
| Same problem returns within seven days | Offer reasonable retest/support; refund if unresolved |
| Inconclusive results or missing records | Manual review; allow alternative evidence; do not automatically deny |
| Steps not attempted | Offer clear assistance and fair review; consider whether instructions were accessible/safe |
| Different router/phone or materially different conditions | Request reasonable comparable retest or evidence; review exceptions |
| Duplicate claim on already refunded transaction | Prevent duplicate payout; show prior status |
| Evidence suggests abuse | Flag for human review; explain decision and allow appeal |
| Valid claim outside commercial window or statutory remedy | Review under applicable consumer law/policy, not blanket denial |

Workflow: submit claim tied to purchase -> automatically assemble relevant evidence -> assess policy and data quality -> human review when needed (automation may recommend approval, never AI-only denial) -> document reason/notification -> approved disbursement -> reconcile provider status -> revoke refunded entitlement only -> financial/tax adjustment and receipt. Use a manual fallback if the payout provider is unavailable. Initial refund request and review SLA should be configured and published only when operationally achievable. Never make a customer complete unsafe steps or excessive paid-data tests as a refund prerequisite.

Verify current Billplz refund/payment-order options; prior planning assumed FPX may require a separate payout rather than reversing the original payment. Confirm channel-specific rules, prefunding, fees and required verified recipient details. Prefer original payment method when supported; otherwise securely verify recipient, minimize bank info and use authorized disbursement. Enforce idempotency, approval permissions, amount <= refundable amount, duplicate prevention, and reconciliation. Do not declare refunded until payout confirmation; distinguish approved, processing, failed, disbursed.

### 12.3 Privacy, retention and Malaysian compliance

Design for Malaysia's applicable Personal Data Protection Act 2010 (PDPA), amendments/requirements, Consumer Protection Act 1999, e-commerce rules and relevant tax/records obligations. Confirm current duties with appropriate local legal/privacy/tax professionals before production, including notices, lawful processing, retention, vendor contracts/cross-border transfers, breach notification and applicable DPO requirements. Draft policies for owner review rather than claim legal compliance automatically.

- Never collect browsing history, private messages, network payloads, unrelated traffic, contact lists, router passwords, Wi-Fi passwords, or unnecessary hardware/precise location identifiers. No packet interception, unauthorized LAN discovery, or third-party tracking hidden in tests. Avoid storing full IP unless needed for documented short-lived security purposes; prefer minimized/risk-oriented records and appropriate retention.
- Clearly disclose test data consumption, measurement providers/telemetry, AI processing, image handling, evidence purpose, payment/auth providers, data transfers, customer rights and contact channel. Separate optional analytics/marketing/coverage-map consent from essential service processing. Users can decline optional telemetry without being blocked from core service where feasible.
- Default planning retention: detailed diagnostic evidence approximately 90 days (configurable after legal/service review); retain necessary summarized device/diagnostic history through the six-month service and reasonable follow-up as disclosed; preserve necessary active dispute and statutory financial records under a documented hold/retention policy. Raw photos ephemeral/delete after identification. Anonymous abandoned sessions short-lived. Define explicit retention for each table/object/log and automated deletion/anonymization jobs. Do not promise to erase records legally required to be retained. Support access/correction/deletion requests and account closure.
- Use private storage, signed short-lived URLs, encrypted transport, appropriate at-rest protection, role-based access and audit admin reads/exports. Restrict refund evidence to authorized staff and customer-specific view; use sanitized operational metrics. No secrets in analytics/logs. Review incident response, backups, deletion handling, vendor security and breach reporting before launch.

## 13. Security and reliability requirements

- Authorize only networks/devices the customer owns or is permitted to manage. Consent before local access or any potentially disruptive change. No credential guessing, bypassing ISP restrictions, exploit-based discovery, arbitrary scanning, insecure protocol downgrade, or automatic changes to protected settings.
- Customer credentials go to their router's official local interface, never the NetFix backend, cloud AI, logs, browser analytics, or support staff. Avoid asking customers to share screenshots containing credentials. The web MVP performs guided changes only; no arbitrary router write API.
- Server-side ownership, entitlement, role checks and input validation on every protected resource. Protect against IDOR/BOLA, XSS, CSRF, SSRF, SQL injection, credential stuffing, account takeover, replay, payment fraud, unsafe file uploads, prompt injection and resource exhaustion. Use parameterized statements, output escaping, CSP/security headers, secure cookie/session settings, origin validation, appropriate SameSite/CSRF strategy and minimal CORS. Do not configure wildcard CORS with credentials. Explicitly permit only necessary measurement/AI/vendor origins. No exposing private LAN access through a backend proxy.
- Rate limit free and expensive endpoints, auth and SMS; use Turnstile with server validation and replay protection. Avoid hard blocking legitimate shared carrier IPs. Use server-side bounded concurrency/timeouts and quota checks. Validate signed callbacks against raw/canonical data per provider docs, compare expected amount/currency, and use atomic idempotency.
- Admin: Cloudflare Access or equivalent as perimeter plus app-level RBAC; MFA, least privilege, separate admin/support/finance roles, audit every sensitive action and export; step-up/dual review for high-risk refund payouts/settings changes when appropriate. Protect direct `workers.dev` or alternate routes against bypass. No public debug endpoints or production test payment modes.
- Secrets: official vault/Worker bindings, `.dev.vars` or documented local secret mechanism ignored by Git, environment separation, key rotation and revocation. Do not expose account IDs/keys unnecessarily; distinguish public config from secrets. Ensure build artifacts and logs contain no credentials.
- Logs: structured redacted events and correlation IDs; monitor errors, latency, measurement failures, budget alarms, conversion, refund anomalies, payment reconciliation and license failures. Do not log raw request bodies, credentials or private images. Safe user errors and recovery steps. Limit retention and high-cardinality metrics.
- Reliability: timeouts/retries with backoff and idempotency, graceful AI failure, provider downtime, network loss, incomplete tests, queue/job retries, payment pending states, offline recovery, migration rollback plans, restore drills, safe defaults and kill switches for unverified fixes, AI, image processing, test mode, checkout and local integrations. Use feature flags and controlled rollouts. Do not disable a customer's valid entitlement simply due to temporary AI provider outage.
- Software supply chain: lockfiles, dependency/license review, vulnerability scans, secret scanning, code review, reproducible builds where feasible. Review licenses of GitHub examples (Wi-Fi diagnostics, router adapters, Deco/OpenWrt tooling) individually before reuse; do not assume MIT or other license from repository name. Keep required notices and compliance for any copyleft components. No reuse of exploit code or unauthorized admin techniques.

## 14. Future automatic optimization / Go companion (not MVP)

Only after real-world guided-fix evidence and owner approval, implement an optional signed local companion (Go preferred for Windows/macOS/Linux) or reviewed supported browser/vendor integration. A Chrome extension may be evaluated, but it is not universally installable on mobile or exempt from router authentication/CORS constraints. Keep the browser-only guided experience as the fallback. Android native companion can be evaluated for permission-based signal/cell information; iPhone remains browser-guided initially. Native APIs do not grant arbitrary protected setting changes, and OS permissions/app-store policies must be verified.

Design a strict adapter interface: detect supported model/firmware; read safe capabilities/settings; verify identity assurance; list approved actions; back up individual relevant settings locally; propose a specific validated change; show customer consent; apply only allowlisted values; retest; verify connectivity; rollback or provide documented manual recovery. Local credentials remain in memory/OS secure vault only where necessary, never sent to cloud/AI. Pair companion to the authenticated account/device using a short-lived scoped token and explicit confirmation. Bind any local control interface to loopback or an equally secure design, authenticate each request, validate origin/session, prevent DNS rebinding and CSRF, never expose a public remote admin endpoint. Restrict network access to authorized target; no arbitrary IP/URL/command execution. Code-sign binaries and secure updates; document uninstall/revocation. Validate every write independently of AI and protect critical ISP settings. Do not automate a change that can strand the customer without tested recovery. A cloud Go container can perform only authorized public diagnostics, not customer LAN writes.

Optional initial adapter candidates: OpenWrt or other officially supported management APIs; selected TP-Link Deco/Archer, ASUS and ISP router firmware after legal/API review and actual lab testing. Use official/vendor-supported interfaces first, never bypass admin restrictions. If firmware differs, fall back to guided/no-charge flow. Implement a capability matrix and adapter-specific fixtures/test lab. Do not claim auto-fix support until validated on exact model/firmware and failure modes.

## 15. Admin console and operations

Build a private, responsive admin dashboard with filters, search, pagination, role-aware views and safe export. Use real data only; empty state when no data. Demonstration fixtures must be clearly labeled and isolated.

Required modules:

- Overview: visits (privacy-friendly aggregate where enabled), completed free diagnostics, eligible offers, paid conversion (denominator defined), active/expired/refunded devices, renewals, success rates by metric, unresolved cases, error rates, and refund rate.
- Customer/device: account/device list, assurance level, license periods, controlled rebind, audit and support notes; no password/secret display.
- Cases: timeline, test conditions/provenance, rule and fix versions, outcomes and relevant evidence; review incomplete or disputed cases.
- Knowledge: model/firmware/OS/telco catalog, sources, validation status, rule/fix editing, preview, publish/review, version history, immediate disable/rollback switch. No unverified production paid solutions.
- Payments: orders, pending/failed/settled status, reconciliation, receipts, transaction fees, refunds/disbursement, balance/prefund monitoring where supported.
- Refund desk: fair review queue, evidence, claim deadlines, reason templates, approve/reject with explanation and appeal, duplicate prevention, payout status; no AI-only denial.
- Finance/tax: gross sales, net revenue excluding SST, tax liability, actual provider fees, refunds, marketing, support, hosting, AI, measurement traffic, SMS/email costs, reserves, operating surplus, cashflow, rolling 12-month taxable turnover, renewal forecast, export for accountant. Clearly separate estimated, actual and reserved amounts. No claim that reserves are accounting expenses or surplus is audited profit.
- Cost controls: daily/monthly AI limits, model budgets, test bytes, request limits, images, email/SMS, paid vs free usage, actual vs projected spend, per-device quotas, kill switches; show alerts and reasons. Reconcile platform bills rather than rely only on token estimates.
- Notifications/renewals, privacy requests, data retention/deletion, security/audit, service health, incident controls, feature flags, and documented operational actions.

Initial reporting dimensions: product, provider (confirmed vs estimated), supported model/firmware/OS, rule/fix version, date range, region only when appropriate/consented, device assurance, free/paid/renewal cohort, test method and outcome quality. Avoid exposing small identifiable groups. Provide CSV export with scoped fields and protection against spreadsheet formula injection; audit access. Exclude unnecessary personal identifiers from financial/aggregate exports.

## 16. Business economics, pricing and cost model

Maintain an editable financial model in the admin dashboard and a documented reproducible calculation script/test. Prices remain fixed at RM9.90/RM19.90 for this specification. All other numbers in this section are planning assumptions from earlier discussions, **not confirmed vendor quotations, demand forecasts, or measured profitability**. Revalidate before live payments and calibrate with beta invoices and actual conversion/refund/support data. Model unique users, completed diagnosis sessions, paid device licenses, payment transactions, active devices, and renewals separately. One account may own multiple devices, and repeat tests are not new sales.

### 16.1 Base planning assumptions

- Mobile free-to-paid conversion: 5%; router: 10% of completed free diagnoses. Include all free attempts/retries and abandoned expensive sessions in actual cost allocation; simplify to completed sessions for the initial scenario.
- Free diagnosis average cost RM0.10/session; paid initial optimization/AI RM0.50/sale; support RM1.00/sale; marketing/customer acquisition RM2.50/sale; six-month future service reserve RM1.00/sale. These are budgets to validate, not guaranteed unit costs.
- Refund rates: mobile 10%, router 5%. Prior estimated refund payout fee RM1.35 incl. applicable provider tax; expected refund cost = probability × (gross customer refund + applicable payout fee), assuming original payment fee is not recovered. Reconcile real fee treatment and any SST adjustment.
- Prior estimated Billplz Basic personal FPX fee RM1.25 + assumed 8% provider SST = RM1.35; estimated DuitNow QR rate 1.5% + assumed applicable 8% SST = 1.62% of gross, approximately RM0.16/mobile, RM0.32/router. Verify current plan, channel activation, minimum fees, SST, payout and settlement terms. A bundled transaction changes fee allocation. Prior Standard plan example RM999/year pre-tax, RM0.50 pre-tax FPX fee savings -> approximately 1,998 transactions/year before other differences, only if current actual terms match.
- Initial fixed overhead scenario RM250/month, not a promise at scale. Earlier startup allowance RM150/month (hosting RM25, AI RM30, email RM20, storage/database RM15, domain RM10, contingency RM50) is a separate budget example; avoid double-counting costs already included in variable allocations. SMS, measurement infrastructure, legal/security review, marketing, payment fees, hardware lab, support and tax can add costs.
- Initial FX assumption RM4.50/USD for planning only. Verify current actual rate/invoices. Prior Workers Paid starting cost USD5/month and Workers AI free allowance 10,000 neurons/day were historical planning references; verify current quotas/prices, eligibility and service terms. Do not assume all Cloudflare usage is free or that spending alerts enforce a hard cap. Containers (if later used) add metered CPU/memory/disk costs; do not deploy without measured justification.
- AI cost formula = (billable input tokens × input rate + output/reasoning tokens × appropriate rate)/1,000,000 × actual FX + other applicable charges. Example only: USD0.10/M input and USD0.30/M output, 2k input + 1k output, FX 4.5 => RM0.00225/request or RM2.25/1,000. Confirm model-specific billing and free allowances; image/tool/reasoning costs can differ. Never equate cheap text inference with proven networking accuracy.

### 16.2 Per-license example (rounded planning inputs, pre-customer-SST)

| Item | Mobile | Router |
|---|---:|---:|
| Gross price | 9.90 | 19.90 |
| DuitNow QR fee (rounded estimate) | 0.16 | 0.32 |
| Allocated free diagnoses (0.10 / conversion) | 2.00 | 1.00 |
| Paid initial optimization and AI | 0.50 | 0.50 |
| Customer support | 1.00 | 1.00 |
| Marketing | 2.50 | 2.50 |
| Expected refunds and payout fee (rounded) | 1.13 | 1.06 |
| Six-month servicing reserve | 1.00 | 1.00 |
| Total costs + reserve | 8.29 | 7.38 |
| Contribution after reserve | **1.61** | **12.52** |
| Contribution margin | 16.3% | 62.9% |

Using FPX instead of estimated QR reduces mobile/router contribution to approximately RM0.42/RM11.49 under the same rounded assumptions. At illustrative 8% SST included in customer price, keeping all other costs constant (conservative; actual refund/tax adjustments may differ), contribution becomes approximately RM0.88/RM11.05 with QR. Mobile economics are especially sensitive to acquisition, support, payment fees, free-test bandwidth and refund rate. Prefer organic acquisition and additional eligible devices under existing accounts; do not subsidize uncontrolled paid advertising. One router package is the main contribution driver in this scenario, not guaranteed in reality.

### 16.3 Projection for 100–10,000 **new paid device licenses/month**

Assume 60% mobile and 40% router paid sales, average gross price RM13.90, blended contribution RM5.974 per sale, RM250 fixed overhead, no customer-output SST yet, rounded unit assumptions above. This implies roughly 16 completed free diagnoses per paid license: for 100 paid licenses, 60/0.05 = 1,200 mobile free diagnoses and 40/0.10 = 400 router free diagnoses, 1,600 total. Use the cohort formula, not the same share for free sessions unless explicitly specified.

| New paid licenses | Implied completed free diagnoses | Gross sales (RM) | Modeled surplus after costs/reserve/overhead (RM) |
|---:|---:|---:|---:|
| 100 | 1,600 | 1,390 | 347.40 |
| 500 | 8,000 | 6,950 | 2,737.00 |
| 1,000 | 16,000 | 13,900 | 5,724.00 |
| 2,000 | 32,000 | 27,800 | 11,698.00 |
| 5,000 | 80,000 | 69,500 | 29,620.00 |
| 10,000 | 160,000 | 139,000 | 59,490.00 |

Illustrative break-even with these assumptions: ceil(250/5.974) = 42 new paid licenses/month. If all are mobile, ceil(250/1.61) = 156. Higher scale may require much higher fixed/variable overhead, and refunds/marketing/support could make mobile negative. A simple SST-inclusive sensitivity holding costs constant: blended contribution ~RM4.948 and break-even ~51 paid licenses/month. Exclude founder development time, additional salaries, unmodeled taxes/expenses and actual measurement bandwidth not already allocated. Report cash surplus and accounting profit separately.

Also support **total free diagnosis users/session volume** scenarios, not only paid count. Example: 10,000 completed free diagnoses with 60% mobile and 40% router *free-session* mix gives 300 mobile sales at 5% and 400 router sales at 10%, gross RM10,930; estimated surplus 300×1.61 + 400×12.52 − 250 = RM5,241 using these same allocated costs. Do not confuse paid-mix and free-mix assumptions. Model 100/500/1k/5k/10k total users independently, and include incomplete/abusive tests in actual spend. Clearly label scenario inputs.

### 16.4 Financial model formulas and controls

Use integer sen for actual ledger transactions, decimal/precise arithmetic for scenario estimates, and documented rounding. For each product/cohort/month:

```text
paid_units = free_completed × conversion_rate  (or explicit new paid-unit input)
refund_units_expected = paid_units × refund_rate
cash_gross = sum(actual paid orders/renewals)
refund_cash = sum(actual full/partial refunds)
net_revenue = cash_gross - refund_cash - net_applicable_customer_SST
payment_fees = actual transaction fees (including applicable provider tax)
free_cost = all free-test bytes/compute/AI/auth/storage/support spend
paid_cost = initial paid service and applicable costs
ongoing_cost = active prior cohorts × observed repeat usage cost
contribution = net_revenue - direct costs - customer acquisition/support
cash_surplus = contribution - fixed overhead - other cash expenses
surplus_after_reserve = cash_surplus - new servicing reserve allocation
```

For scenario calculations, use expected refund payout fee and non-refunded payment fee explicitly; do not deduct refund value twice. If using the per-sale allocated free cost, do not also subtract the same free-session cost again. If comparing actual ongoing servicing to a reserve, draw down/reconcile the reserve separately; avoid charging both reserve funding and the same covered servicing cost against the same scenario without explanation. Track reserves as internal funding earmarks, not necessarily deductible accounting expenses. Include renewal cohorts and expiry timing, actual repeat-use frequency, conversion, churn, refund, support time × labor cost, marketing CAC, AI model/token mix, FX, payment method, SMS OTP cost, test traffic and variable/fixed infrastructure. Sensitivity scenarios: conservative/base/optimistic; 1/2/5/10/20% conversion where appropriate, refund 0–30%, marketing changes, SST on/off, bandwidth costs, and 0–100% renewal after six months. Never project renewals as guaranteed recurring revenue or charge automatically.

Example six-month repeat reserve validation: 10,000 active licenses, 20% returning monthly, 2 repeat tests per active returning customer, RM0.10/test -> RM400/month or RM2,400 over six months for tests alone; RM10,000 reserve at RM1/license covers that illustrative test cost but not necessarily support/AI/hosting. At expiry, service obligations for paid features end unless renewed; refund/statutory/retention obligations may remain. Recalculate with cohort overlap and actual usage before scaling.

### 16.5 Measurement bandwidth risk and operational guardrails

At average 100 MB/test, 100/1,000/10,000/100,000 tests transfer about 10 GB/100 GB/1 TB/10 TB respectively (decimal units). Base projection of 160,000 free sessions at 100 MB would be ~16 TB, before retests/paid sessions. Mobile budgets differ. Confirm measurement endpoint commercial rights, capacity, unit cost, data transfer charges, CPU/request costs, and customer data impact before exposing public free testing. Track real bytes per completed and abandoned session; prevent runaway retries and abuse. If RM0.10/session cannot be achieved, show true cost and revise the design before scaling, not the agreed retail price without owner approval.

Set internal warning thresholds on AI, SMS, test bytes, support and refund rates. Do not release broad paid ads until pilot evidence supports positive contribution. Measure real beta success/refund rates and actual support time. Keep monthly spend controls, emergency disable switches and payment reconciliation in place. The owner must approve any paid capacity increase or policy change that affects customers.

## 17. QA, testing and release gates

### 17.1 Automated tests

- Unit tests: network rule boundaries, missing/unknown values, units, sample quality, before/after comparable conditions, eligibility denial/approval, versioned fix prerequisites, data-budget enforcement, cancellation, price in sen, inclusive tax rounding, calendar month validity, early/late renewal, refund entitlement scope, financial model formulas, identity assurance, quota math and localization.
- Integration tests against local/isolated D1: migrations, constraints, authorization/ownership, anonymous session attachment, idempotent payment callback/reconciliation, duplicate/out-of-order callbacks, wrong signature/amount/currency, concurrent quota/activation/refund, pending/failed payments, expired and revoked license, multiple devices/account, admin RBAC, disabled fix, stale offer, retention jobs and notification dedupe. Use official sandbox where authorized; fixture secrets must be fake.
- Browser E2E: mobile and desktop responsive flows, anonymous free diagnosis, manual/unknown model, permission denied, photo crop/redaction/invalid upload, no-charge path, supported eligible path with explicit sandbox/test badge, payment return pending/failure/success, guided fix, offline/app switch/reconnect, before/after report, renewal and refund request, language switching, accessibility. Synthetic metrics are acceptable in tests only; real measurement adapter must be separately verified against authorized infrastructure.
- Security tests: IDOR, CSRF, XSS, SQLi, SSRF, spoofed metrics/callbacks, replay, concurrent double activation/refund, abuse/OTP cost, oversized uploads, malicious OCR/prompt injection, secret leakage, direct admin-route bypass, cache cross-user leakage, network access denial. No testing against third-party networks without authorization.
- Optional Go tests: pure diagnostic logic, bounded concurrency, context cancellation/timeouts, strict destination/SSRF allowlist, mocked DNS/HTTP/TCP/UDP endpoints, integration contract, no unauthorized private probes, adapter validation and rollback (only lab devices). `gofmt`, `go vet`, `go test ./...` and appropriate race testing. No requirement to start Go runtime for MVP.
- Performance and budget tests: representative mobile devices/slow connections, realistic free-to-paid load, concurrent tests, 100–10,000 paid-license scenarios (load depends on implied free tests, not registered user count alone), request/DB/storage/AI cost simulation, rate limiting, circuit breakers, p95 API latency/error targets defined after baseline. Use authorized staging load-test endpoints; no unsolicited traffic to public services. Verify high-volume cost and commercial rights before scale.

### 17.2 Real device beta matrix

Start with owner's authorized router and phones, then friends/family or consented pilot. Initial 30–50 households/devices across varied providers, then 100–200 beta users before broad launch if practical. Include Unifi/Maxis/TIME/other available home fibre, 4G/5G SIM router, iPhone Safari with LTE/5G and Wi-Fi, Samsung/Pixel/Xiaomi/OPPO/Vivo or available Android variants, Windows/Mac desktop, router model/firmware variations, CGNAT/dynamic IP, VPN, permission denied, unsupported devices, slow networks, low data budgets, intermittent connection, multiple locations and peak/off-peak comparisons. Test payment, refund, license expiry and recovery failure modes separately.

For each verified fix keep lab/pilot evidence, firmware/OS, methodology, outcomes including failures, recovery and reviewer. Candidate quality targets (not achieved results): >95% completion on supported diagnostic profiles, >95% successful execution of supported steps where defined, zero known credential leaks or unauthorized changes/permanent lockouts, >85% satisfaction as a pilot goal. Track actual meaningful improvement, no-improvement, regression, inconclusive, refund, support and cost by rule/device; do not hide failures or cherry-pick results. No guaranteed improvement percentage. Gate paid fixes individually; a validated iPhone workflow does not validate a different router firmware.

### 17.3 Production launch blockers

Do not accept real money until all applicable items below are satisfied:

- Actual free diagnostics work on target browsers with honest metrics and data budgets.
- Commercial measurement endpoint permission, cost and capacity verified; privacy/telemetry reviewed.
- At least initial paid fix classes independently verified on supported devices with recovery and documented outcome criteria; unsupported cases give free advice.
- Auth, ownership, device entitlement, six-month calendar logic, payment signatures/idempotency, refunds/reconciliation and renewal tested in sandbox; no test success shortcuts in production.
- Owner-provided legal business/contact details, approved privacy/terms/refund policies, applicable PDPA/consumer/tax/e-invoice review and correct receipts.
- Real merchant channels approved, provider fees/settlement/refund arrangements confirmed, budget and incident controls configured, production credentials protected.
- Security review and critical vulnerability remediation; data retention jobs, restore drill and operational runbooks; admin access locked down; rollback/kill switches verified.
- Pilot economics and outcome/refund/support evidence acceptable to owner. Explicit owner authorization to enable production checkout and deploy live changes.

## 18. Documentation deliverables

Maintain at least:

- `README.md`: what works, quickstart, architecture, exact local setup and deployment commands, environment prerequisites, example usage, known limitations, owner steps.
- `AGENTS.md`: concise repository rules pointing to this master spec; no conflicting pricing/safety rules.
- `docs/IMPLEMENTATION_STATUS.md`: phases, tasks, acceptance tests, verified results, blockers, decisions, next steps.
- `docs/ARCHITECTURE.md` and ADRs: TypeScript-first Cloudflare/Go optional/Terraform ownership and tradeoffs; trust boundaries; data flow; state machines; no cloud LAN access.
- `docs/API.md` or OpenAPI, schema/migration guide, knowledge authoring/review guide and compatibility matrix.
- `docs/MEASUREMENT_PROTOCOL.md`: measurement source/units, test modes, budgets, quality, before/after comparison and endpoint authorization/cost validation.
- `docs/SECURITY.md`, threat model, privacy data inventory and retention schedule, incident/backup/restore/runbooks, secret handling and release checklist.
- `docs/PAYMENTS_AND_REFUNDS.md`: actual provider contracts, signatures/idempotency, settlement/reconciliation, guarantee workflow and sandbox fixtures.
- `docs/FINANCIAL_MODEL.md` plus reproducible calculator/tests or admin model: assumptions, formulas, scenarios, actual vs estimates, tax configuration/approval notes.
- `docs/TEST_MATRIX.md`: supported device/firmware/OS, test evidence, known failures, browser limitations and release gates.
- `docs/LEGAL_DRAFTS.md`: draft policies and owner/legal review checklist; publish only approved terms.
- `.env.example` and binding/config examples with placeholders only; Terraform and migration runbooks; CI/CD instructions; list required account setup without sharing secrets.

## 19. Product acceptance criteria (definition of done)

The initial commercial release is acceptable only if a real customer can:

1. Open the web app on a supported smartphone or desktop, choose one of the three products, understand price, term and privacy, and start a free check without paying.
2. Confirm network ownership/context and identify a device by supported automatic detection or working manual/photo fallback with honest assurance labels.
3. Run genuine, cancelable, data-budgeted measurements and see understandable results, missing values, uncertainty and appropriate follow-up tests.
4. Receive free useful recommendations if healthy, unsupported, external or inconclusive. No paid offer unless a current verified compatible action meets evidence requirements.
5. Use one verified email/phone account to manage multiple distinct devices, with exact RM9.90/RM19.90 final price per eligible device, no automatic billing, and six-calendar-month entitlement activated only after verified payment.
6. Follow a safe, model/OS-specific guide without disclosing router passwords to NetFix, resume after temporary disconnect, compare actual before/after data, and receive honest outcome and recovery instructions.
7. Access valid device's standard paid features again during the purchased term, see expiry, use disclosed AI quotas, renew manually when eligible, and retain free diagnosis after expiry.
8. Request a legitimate refund under the seven-day guarantee, see fair evidence-based status and explanation, and receive confirmed refund/revocation scoped to that purchase when approved.
9. Use BM/English and accessible screens, with clear consent, privacy and support options.

The owner can: manage catalog and approved fix versions; see diagnostic cases and refunds; monitor actual/estimated costs and budget limits; track tax/financial records and renewal cohorts; disable an unsafe fix or expensive feature; reconcile payments; deploy and restore environments from documented processes; and verify tests/compatibility without relying on fabricated data.

## 20. Implementation phases — execute in this order

The previous eight-week outline was illustrative, not a deadline. Use acceptance gates, not time promises. Deliver a working vertical slice first. The project must remain runnable at each phase.

### Phase 0 — Foundation and decisions

- Inspect repo, tools and constraints. Create concise ADRs, monorepo skeleton, workspace, TypeScript types, scripts, local Worker/Vite configuration, basic Hono API, health endpoint and safe network-context endpoint (ASN/provider estimate, manual override). Create `.gitignore`, `.env.example`, README and implementation tracker.
- Set up Terraform structure/provider pinning and environment separation; local/staging configuration placeholders; no paid resource creation without permission. Decide identity/measurement adapters after reviewing official docs. Configure CI lint/typecheck/test/build.
- Shared product constants in sen, tax configuration placeholders, six-month date functions and unit tests from day one. Build bilingual mobile-first homepage and navigation skeleton.
- **Gate:** local app and API run, tests pass, build documented; staging deploy only if authorized; no secrets in repo. No live payments.

### Phase 1 — Real free diagnostics vertical slice

- Build product/device/context selection, consent/data notices, manual model input, browser measurement adapter with real authorized endpoint and budgets, cancellation/recovery, metric provenance, D1 initial migrations, anonymous session storage, rule engine and free results.
- Local/staging tests can use mock adapter clearly labeled; real adapter must be separately verified before claiming genuine production measurements. If commercial endpoint approval is pending, keep actual public testing disabled or limited to authorized development use.
- **Gate:** real test on an authorized connection when available, honest missing/error states, free result and no-charge cases, no paid routes enabled. Owner can open working local/staging site and test from own phone when available.

### Phase 2 — Device intelligence and safe fix library

- Add catalog, supported automatic identification only where feasible, manual fallback, redacted photo OCR, OS/telco context, versioned bilingual guides, free comparative tests, rule evidence and server eligibility. Seed entries unverified; validate first device/fix combinations in lab. Optional Workers AI adapter behind budget/feature flag and deterministic fallback.
- **Gate:** known supported and unknown cases handled correctly; no fabricated model/firmware or paid offer based only on AI; at least initial lab-verified candidate fixes with recovery, or checkout stays disabled.

### Phase 3 — Accounts, licensing and sandbox commerce

- Add verified email and phone identity integration, account linking, multi-device dashboard, identity assurance and rebind, entitlement/calendar logic, offers, Billplz sandbox, idempotent webhook/reconciliation, receipts/tax snapshots, manual renewal states.
- **Gate:** sandbox success/failure/replay/wrong-amount/duplicate tests; multiple devices independent; expired/refunded rights correct; no live processing.

### Phase 4 — Guided optimization, verification and guarantee

- Implement approved fix walkthroughs, one-step changes, consent, resumable state, recovery, comparable retests, short stability checks, reports, follow-up and relevant append-only evidence. Implement refund queue, policy, manual review, disbursement sandbox/mock with clear status, retention and privacy tools.
- **Gate:** real supported-device beta evidence, negative/uncertain outcomes and recovery work, no credential collection, fair refund and scoped revocation tests.

### Phase 5 — Administration, budget, finance and operations

- Build admin console, knowledge publishing/disable, audit/evidence, payment reconciliation, refund approval, cost controls, financial simulator, SST/e-invoice configuration/export, reminder scheduling, operational alerts, backups/restore, privacy/retention and security hardening. Test quota races and abuse.
- **Gate:** owner can operate the system safely with real metrics, sandbox payment and approved settings; financial formulas independently tested; critical security issues resolved.

### Phase 6 — Pilot, production readiness and owner-approved launch

- Test actual Malaysian routers/phones and browsers, review compatibility and commercial terms, measure actual variable and fixed costs, refine fix/eligibility rules and budgets, validate legal/merchant readiness, complete release gates. Enable live checkout only with owner approval and limited supported devices. Roll out gradually, monitor outcomes and refund/support/cost trends.
- **Gate:** all applicable Section 17 launch blockers closed or explicitly resolved without compromising safety or consumer obligations. Publish only verified features and genuine outcome claims.

### Phase 7 — Optional expansion after evidence

- Extend verified router and smartphone coverage, coverage analysis, gaming profiles, additional telcos, improved search/RAG, optional multi-device cart, business/homestay use cases if approved. Evaluate Go advanced cloud service on cost/performance and customer value, then local companion/authorized router auto-fix with model-specific tested rollback. Do not force install or introduce expensive dependencies unless justified.
- **Gate:** each new capability separately tested, costed, documented, reviewed and feature-flagged; no regression of existing licenses or privacy guarantees.

## 21. First task for the coding agent — start now

Begin with Phase 0 and the smallest part of Phase 1. Do not create a massive pile of placeholder components or a fake production dashboard. Deliver a working local application with:

1. A clean bilingual homepage displaying three connection categories, exact final prices, six-month validity, free diagnosis, and a clear statement that paid fixes depend on verified compatibility.
2. A real Hono Worker health endpoint and safe probable ISP context endpoint, with documented local mock behavior.
3. A free diagnostic wizard: connection type, authorization/consent, provider/plan/symptom, manual device model and optional supported-detection fallback, test data budget and status.
4. A measurement adapter interface and actual browser implementation when an authorized endpoint is available; otherwise a clearly labeled test fixture mode for automated/local development only, plus precise instructions for enabling real testing after approval. No fake production metrics.
5. Pure diagnostic rules returning honest free findings/next tests and a backend eligibility state that defaults to **not eligible** until verified fix data exists. Keep all checkout routes disabled initially.
6. Product/date/money/rule tests, first D1 migration(s), secure anonymous session scaffolding, Terraform skeleton with documented resource ownership, CI checks, README setup/deployment instructions and implementation status.

Run all feasible tests and builds. Summarize files created/modified, commands executed, observed results, known limitations, verified vs mocked components, actual costs/resources (if any), what the owner must configure, and the next concrete phase. Do not ask the owner to subscribe to Claude/OpenAI or provision Go containers simply to begin. Do not deploy or charge real customers without approval.

**Final principle:** The business sells evidence-based, safe, affordable internet troubleshooting — not artificial speed improvements, unrestricted AI, or control over a customer's network. Keep the product trustworthy and the RM9.90/RM19.90 six-month model economically sustainable.
