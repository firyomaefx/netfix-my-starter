# Physical device testing checklist (owner action required)

Status: **not performed**. This checklist does not claim any device, router firmware, OS or fix has been validated.

## 1. Required owner evidence

- Exact owner/device model and hardware revision.
- Router label photo with passwords, MAC/serial/QR/account details redacted.
- Router ISP-issued firmware and retail firmware if applicable.
- Smartphone exact model and OS/build.
- Carrier, SIM slot, plan and 4G/LTE/5G indicator as confirmed by the customer.
- Provider, location, time of day and whether Wi-Fi/Ethernet/mobile data was used.
- Browser, browser version and device temperature if relevant.
- Before/after comparable test configuration and screenshots showing no credential disclosure.

## 2. Router lab matrix

Run only on devices and networks the owner is authorized to manage.

| Test | Evidence | Pass/stop rule |
|---|---|---|
| Near-router baseline | At least three comparable trials | Record median, variation and sample count; no single trial decides pass |
| Problem-room test | Real customer-selected location | Good near-router/poor room suggests coverage, not proof |
| Ethernet reference | Where the router supports it | Distinguishes LAN/Wi-Fi from WAN bottleneck |
| Band comparison | 2.4/5/6 GHz only if supported | Record radio, distance and interference; do not lock unapproved bands |
| Channel change | Official supported setting only | Save previous value; verify recovery on failure |
| Placement change | Physical positions documented | No claim about exact RSSI unless authorized data exists |
| ISP firmware mismatch | Label plus admin/app evidence | Stop when firmware/revision differs from reviewed guide |

## 3. Smartphone matrix

- iPhone Safari: Wi-Fi vs mobile data, correct 5G/LTE mode, 5G Auto/On/LTE if offered, carrier settings, Low Data/Low Power Mode, VPN with customer authorization.
- Android: Wi-Fi vs mobile data, dual-SIM data line, preferred network mode if offered, automatic carrier selection, official APN, Data Saver, Private DNS and reconnect behavior.
- Never perform hidden menus, random APNs, root/jailbreak, security downgrade or network-reset tests unless a separate reviewed official procedure exists.
- Save previous setting and recovery path before every change.

## 4. 4G/5G broadband router matrix

- Separate cellular WAN bottleneck from Wi-Fi LAN bottleneck.
- Test safe placement, 4G/LTE vs 5G, Wi-Fi near router, Ethernet if available and metered/FUP context.
- Stop when the router is carrier-locked or official access is unavailable.
- Do not claim coverage or band optimization from appearance or browser effectiveType alone.

## 5. Measurement release checks

- Same endpoint ID, profile/version, method, device, location and connection mode.
- Capture server timestamps, client timestamps, bytes and sample counts.
- Hidden-tab or network-change runs are inconclusive.
- HTTP failures are never packet loss.
- Packet loss remains `null/not_measured` until a separately validated WebRTC/TURN protocol exists.

## 6. Results status

For every physical test, record one of:

- `not_tested` — no evidence;
- `documented` — official text exists only;
- `lab_verified` — authorized controlled device/firmware evidence is sufficient;
- `pilot_verified` — consented real-world evidence matches the approved matrix;
- `disabled` — unsafe or unsupported.

Do not publish `lab_verified` or `pilot_verified` from screenshots, catalog presence or AI output alone.
