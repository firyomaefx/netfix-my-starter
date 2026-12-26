# Malaysian troubleshooting procedure library

Status: **No fix is lab-verified or pilot-verified yet.** This directory reserves the authoring and review structure. It contains no paid fix entry.

## Required entry fields

Each future fix must contain:

- immutable fix ID and version;
- title in English and natural Malay;
- product and symptom scope;
- official source URLs and retrieval dates;
- exact manufacturer/model/hardware-revision or OS ranges;
- device and ISP firmware compatibility;
- required evidence;
- excluded conditions;
- risk level;
- prior-setting capture;
- one-at-a-time implementation steps;
- user confirmation points;
- temporary interruption warning;
- recovery/rollback instructions;
- before/after metrics and minimum comparable trials;
- `documented` / `lab_verified` / `pilot_verified` / `disabled` status;
- reviewer, review date and expiry;
- test evidence notes and known failures.

## Physical verification gate

Documentation-only procedures may be published as safe general guidance but may never receive paid eligibility. Paid eligibility requires `lab_verified` or `pilot_verified`, matching prerequisites, a named reviewer and current review evidence.

## Candidate categories

1. Universal isolation steps: Ethernet/Wi-Fi comparison, competing-device check, exact symptom time and reboot at the official support level.
2. Home Wi-Fi: placement, band comparison, mesh backhaul, official channel support and Wi-Fi congestion observations.
3. Mobile: 5G/LTE comparison, correct data SIM, carrier settings, official APN verification and network reset recovery.
4. 4G/5G broadband: placement, cellular/LAN isolation, compatible network mode and carrier-locked router handling.

No credential collection, arbitrary APN installation, factory reset, firmware flashing or hidden router access is allowed in ordinary procedures.
