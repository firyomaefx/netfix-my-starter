# Physical device testing guide

Status: **not performed**. This guide asks the owner to provide valid physical evidence; it does not imply any router or smartphone fix has been verified.

## 1. Equipment

- The owner's own router or 4G/5G broadband router.
- The owner's iPhone or Android phone.
- Computer or phone for the NetFix app, with an authorized test account.
- Optional Ethernet cable and a second device for isolation tests.
- Photos of labels with passwords, QR codes, MAC addresses, serials and unrelated details redacted.
- Notebook or exported evidence template.

Stop unsafe tests if equipment is shared, carrier-locked, damaged or not authorized for the owner's control.

## 2. Identify the router

Record:

- Manufacturer.
- Exact model.
- Hardware revision.
- ISP-issued or retail firmware.
- ISP/provider.
- Connection type: fibre, 4G, 5G or other.
- Location and room.
- Whether the router is the ISP-provided or owner-purchased unit.

Do not infer hardware revision or firmware from a photo alone.

## 3. Before testing

- Record the original symptom and its history.
- Record the advertised/current plan.
- Record nearby connected-device activity.
- Record current VPN, Low Data Mode/Data Saver, private DNS and meter/quota state.
- Save original router settings before changes.
- Take a low-risk baseline: at least three comparable trials.
- Use the same location, endpoint profile, device, connection mode and time context.

## 4. Home Wi-Fi

1. Test near the router.
2. Test at the problem-room location.
3. Repeat with Ethernet or another isolation reference if supported.
4. Compare 2.4 GHz, 5 GHz and 6 GHz only if the router/device supports them.
5. Note mesh placement/backhaul and wired uplink limitations.
6. Do not factory reset or change PPPoE/VLAN/VoIP/ITTV/firewall settings.
7. Restore any changed setting if performance worsens or connectivity becomes unstable.

## 5. iPhone

Record:

- Exact iPhone model.
- iOS version/build.
- Carrier.
- Correct data SIM.
- 5G/5G Auto/LTE selection as shown in Settings.
- Wi-Fi/mobile data mode.

Use Settings and official carrier guidance only. No unofficial profiles or APNs.

## 6. Android

Record:

- Exact model and OS/One UI/HyperOS/ColorOS/Funtouch build.
- Carrier and dual-SIM data line.
- Preferred network mode if offered.
- Data Saver and Private DNS state.
- VPN state.

Do not use hidden menus or random APNs.

## 7. 4G/5G broadband router

Compare:

- Router indoor/outdoor-facing placement.
- Near-router Wi-Fi versus Ethernet/LAN.
- 4G/LTE versus 5G if legitimately offered.
- Location and time.
- Metered plan/quota state.
- Cellular signal information only if available through an official authorized interface.

Stop if the ISP locks the router or official access is unavailable.

## 8. Evidence template

| Field | Record |
|---|---|
| Test date/time |  |
| Malaysia location label |  |
| Device exact model |  |
| OS/firmware |  |
| ISP/product |  |
| Connection mode |  |
| Profile/version/endpoint |  |
| Baseline sample count |  |
| Baseline median download/upload/idle RTT |  |
| Loaded latency and variation |  |
| Post-change sample count |  |
| Post-change median metrics |  |
| Browser visibility/network changes |  |
| Interruption or recovery |  |
| Original setting |  |
| Changed setting |  |
| Recovery performed |  |
| Outcome: improved/no change/inconclusive/regressed/external |  |
| Customer symptom resolution |  |
| Evidence photo/screenshot references |  |

## 9. Fix status approval

- `not_tested`: no evidence.
- `documented`: official instructions exist only.
- `lab_verified`: controlled authorized device/firmware evidence.
- `pilot_verified`: consented real-world evidence matches the matrix.
- `disabled`: unsafe or unsupported.

Only the owner/reviewer can approve a status after evidence review.

## 10. Evidence safety

Do not submit:

- Router passwords.
- Wi-Fi passwords.
- Credential QR codes.
- Serial/IMEI/SIM identifiers.
- Phone numbers or account details.
- Unnecessary MAC addresses.

Retain only redacted evidence required for the test, recovery and support review.
