# API reference (Phase 1)

Base URL locally: `http://127.0.0.1:5173`. All API routes live under `/api/*` and return JSON except the binary local download probe.

Status: implemented and covered by Worker integration tests unless marked otherwise. This is **not** a production commerce API: checkout is closed. Authorized internet measurement is implemented behind an explicit runtime gate but **not configured, hosted or validated**; the default runtime is disabled/local-only. Ticket-governed meter routes and profiles are documented below.

## Conventions

- Content type: `application/json; charset=UTF-8` for JSON requests. JSON bodies are capped at 32 KiB generally, ticket requests at 2 KiB, and legacy test-result submissions at 16 KiB; oversized bodies return `413 payload_too_large`. Ticket-governed `http-meter-v2` submissions may be up to 310,000,000 bytes in schema terms, but the actual byte values are bounded by the ticket ledger.
- Anonymous session auth: `Authorization: Bearer nfx_anon_…`. The token is returned only at session creation. Only its SHA-256 hash is stored. A missing, wrong, expired or unknown session token returns `404 session_not_found` (no distinction, to avoid ID enumeration).
- Same-origin: if an `Origin` header is present it must equal the Worker origin exactly. Otherwise `403 cross_origin_rejected`.
- Response headers on `/api/*`: `X-Request-Id`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` and default `Cache-Control: no-store` (probe download explicitly sets `no-store`).
- Error body:

```json
{
  "error": {
    "code": "invalid_request",
    "message": "Request validation failed",
    "requestId": "…",
    "details": [{ "path": "product", "message": "Invalid option…" }]
  }
}
```

- Version constants (current): `APP_VERSION=0.2.0`, `RULES_VERSION=rules-1.0.0`, `CONSENT_VERSION=2026-12-26.v1`, `NOTICE_VERSION=2026-12-26.v1`, legacy `MEASUREMENT_ADAPTER_VERSION=http-probe-1.0.0`, ticket meter `HTTP_METER_METHOD=http-meter-v2` and `HTTP_METER_ADAPTER_VERSION=http-meter-2.0.0`.

## Gates and fail-closed middleware

| Gate | Behaviour |
|---|---|
| Commerce kill switch | Any `/api/*` path segment matching `checkout`, `pay`, `payment(s)` or `billing` returns `403 checkout_disabled`. Applies before route matching. |
| Authorized internet measurement | Disabled unless `MEASUREMENT_INTERNET_ENABLED=true`, a valid `MEASUREMENT_PROVIDER_ID`, and a bare HTTPS `MEASUREMENT_ENDPOINT_ORIGIN` exactly matching the request origin. `MEASUREMENT_MODE` cannot enable it. Disabled tickets return `403 measurement_unavailable`; legacy authorized submissions return `403 authorized_internet_measurement_unavailable`; health reports `internetMeasurementEnabled: false`. |
| Local development probes | Legacy `/api/measure/{ping,download,upload}` and local `test-results` require `LOCAL_MEASUREMENTS` binding `"true"` **and** loopback host (`127.0.0.1`, `localhost`, `::1`, `[::1]`); otherwise `403 local_measurements_disabled`. Ticket-governed `/api/measure/v1/*`, ticket issuance and meter result submission resolve a runtime: loopback + `LOCAL_MEASUREMENTS=true` gives `local-development`; the explicit HTTPS configuration gives `authorized-internet`; otherwise `403 measurement_unavailable`. Deployment config never sets local mode. |
| Checkout enablement | `checkoutEnabled` is hard-coded `false` in API logic; the environment variable cannot open it. Eligibility additionally fails closed in the rule engine. |

## Rate limits (D1 fixed window, 10 minutes)

| Scope | Limit | Client key |
|---|---|---|
| Session creation | 30 / 10 min | `cf-connecting-ip`, else first `x-forwarded-for` value, else `local` |
| Session writes (context, identify, test-results, analyze) | 90 / 10 min | Same |
| Measurement ticket issuance | 12 / 10 min | Same |

Exceeding a limit returns `429 rate_limited` with `Retry-After` header and `details.retryAfterSeconds`. Rate-limit rows store only scope + coarse client key + window index + count, with an expiry (cleaned opportunistically).

## Endpoints

### `GET /api/v1/health` (alias: `GET /api/health`)

No auth. Example local response (2026-12-26, loopback with `.dev.vars`):

```json
{
  "status": "ok",
  "app": "NetFix MY",
  "version": "0.2.0",
  "phase": "phase-0-1",
  "time": "2026-12-26T02:07:11.823Z",
  "rulesVersion": "rules-1.0.0",
  "consentVersion": "2026-12-26.v1",
  "noticeVersion": "2026-12-26.v1",
  "measurement": {
    "internetMeasurementEnabled": false,
    "authorizedEndpointConfigured": false,
    "authorizedOriginConfigured": false,
    "localDevelopmentEnabled": true,
    "scope": "local-development",
    "reason": "authorized_internet_endpoint_not_configured",
    "meterMethod": "http-meter-v2",
    "meterVersion": "http-meter-2.0.0",
    "profiles": ["eight public profile summaries with id, version, mode, byte ranges, consent, maxConfidence"]
  },
  "checkoutEnabled": false,
  "paymentsKillSwitch": "closed",
  "catalog": { "providers": 8, "devices": 8, "fixes": 0, "verifiedFixes": 0 }
}
```

When local measurements are not enabled (or the host is not loopback), `localDevelopmentEnabled` is `false` and `scope` is `disabled`.

### `GET /api/v1/network-context`

No auth. Returns a conservative, low-confidence hint derived from Cloudflare edge metadata (`request.cf`):

```json
{
  "source": "estimated_from_edge",
  "estimated": {
    "asn": 9534,
    "organization": "Maxis Communications Bhd",
    "providerId": "maxis",
    "providerName": "Maxis",
    "matchConfidence": "low"
  },
  "country": "MY",
  "colo": "KUL",
  "userConfirmationRequired": true,
  "heuristic": true,
  "noteKey": "networkContext.disclaimer",
  "asOf": "2026-12-26T02:07:11.902Z"
}
```

- Only ASN `4788` (hint: `unifi`) and `9534` (hint: `maxis`) produce a provider hint. Other ASNs return `providerId/providerName: null`, `matchConfidence: "none"`.
- Without usable edge metadata: `source: "unavailable"`, `estimated: null`, `noteKey: "networkContext.unavailable"`.
- `matchConfidence` is never higher than `low`. The client must ask the user to confirm or correct the provider; the API rejects `provider.source: "estimated_from_edge"` on session requests.
- Local dev runtime may supply edge metadata (the observed smoke run above did, through the Vite/Cloudflare dev runtime) or none. This is only a heuristic hint, never a confirmed provider or a measurement.

### `GET /api/v1/catalog/providers`

No auth. Returns `{ version: 1, providers: [...], noticeKey: "catalog.unverifiedNotice" }`. Each provider: `id`, `name`, `kind`, `officialUrl`, `reviewStatus` (`unverified` for all seeds), `verified: false`, `notes`. All 8 entries are seed listings for manual confirmation.

### `GET /api/v1/catalog/devices`

No auth. Query: `q` (free text, trimmed, max 80 chars), `product` (one of `mobile`, `home_wifi`, `mobile_broadband`), `limit` (integer 1–50, default 20). Invalid query → `400 invalid_query`.

Response: `{ version: 1, total, devices: [...], noticeKey: "catalog.unverifiedNotice" }`. Device fields: `id`, `productClass`, `brand`, `model`, `connectionCategories`, `reviewStatus`, `verified`, `notes`. All 8 seeds are `unverified`.

### `POST /api/v1/diagnostic-sessions`

No auth (rate-limited). Request (`createSessionSchema`):

```json
{
  "locale": "en",
  "product": "home_wifi",
  "symptom": "slow",
  "provider": { "name": "Maxis", "source": "user_confirmed" },
  "planMbps": 100,
  "device": { "model": "Demo Router AX3000", "firmwareOrOs": "1.0.0-demo", "source": "self_reported" },
  "consent": { "accepted": true, "version": "2026-12-26.v1" }
}
```

- `locale`: `en` | `ms` (default `en`). `product`: `mobile` | `home_wifi` | `mobile_broadband`. `symptom`: `slow` | `lag` | `drops` | `coverage` | `check`.
- `provider`: optional. `source` must be `user_confirmed` (name required, max 80) or `none` (name cleared). Estimated sources → `400 invalid_request`.
- `planMbps`: optional number `1..100000` or `null`.
- `device`: optional. `source: "self_reported"` requires `model` (max 100); `firmwareOrOs` optional (max 60). `unknown` clears model/firmware. Bounds enforced.
- `consent.accepted` must be literal `true`; `consent.version` must equal the current `CONSENT_VERSION`, else `400 consent_version_mismatch`.
- Server stores `provider_source` only `none` or `user_confirmed`; device source only `unknown` or `self_reported`.

Response `201`:

```json
{
  "session": {
    "id": "uuid",
    "createdAt": "…", "updatedAt": "…", "expiresAt": "+24h",
    "locale": "en", "product": "home_wifi", "symptom": "slow",
    "provider": { "name": "Maxis", "source": "user_confirmed" },
    "planMbps": 100,
    "device": {
      "model": "Demo Router AX3000", "firmwareOrOs": "1.0.0-demo",
      "source": "self_reported", "identifyMethod": null, "identifiedAt": null
    },
    "consentVersion": "2026-12-26.v1", "noticeVersion": "2026-12-26.v1",
    "status": "created"
  },
  "token": "nfx_anon_…",
  "tokenNoticeKey": "session.tokenShownOnce"
}
```

Session TTL is 24 hours. The raw token is never stored server-side and cannot be retrieved again.

### `GET /api/v1/diagnostic-sessions/:id` — Bearer

Returns `{ session, analysisAvailable, latestMeasurementId }` for the owned, unexpired session.

### `PATCH /api/v1/diagnostic-sessions/:id/context` — Bearer

Body (`updateContextSchema`): any non-empty subset of `symptom`, `provider`, `planMbps`, `device` with the same rules as creation. Response `{ session }`. Any change invalidates existing analyses (`is_current = 0`) and sets `status` to `measured` if any measurement exists, otherwise `created`. Device identity changes set `identify_method = "manual"` and `identified_at`.

### `POST /api/v1/diagnostic-sessions/:id/identify` — Bearer

Records a user-confirmed device identity:

```json
{ "method": "manual", "model": "Demo Router AX3000", "firmwareOrOs": "1.0.0-demo", "confirmedByUser": true }
```

- `method`: `manual` | `catalog_search` | `photo_confirmed` (all are self-reported labels; no catalog verification, photo upload or OCR occurs in Phase 1).
- `automatic_router` and `browser_agent` pass schema shape but return `422 identity_method_not_supported`.
- Stores `device_source = "self_reported"`, invalidates prior analysis, returns `{ session }`.

### `POST /api/v1/diagnostic-sessions/:id/test-results` — Bearer (gated local only)

Request (`submitTestResultSchema`), shown for the local adapter:

```json
{
  "scope": "local-development",
  "method": "http-loopback-v1",
  "adapterVersion": "http-probe-1.0.0",
  "metrics": {
    "downloadMbps": 512.34, "uploadMbps": 498.12,
    "httpRttMs": 1.25, "httpVariationMs": 0.4, "loadedRttMs": null,
    "idleRttSampleCount": 5, "downloadSampleCount": 1, "uploadSampleCount": 1
  },
  "quality": { "complete": true, "cancelled": false, "timedOut": false, "flags": [] },
  "bytesDownloaded": 1048576, "bytesUploaded": 1048576,
  "budgetBytes": 2162688,
  "clientStartedAt": "…", "clientFinishedAt": "…"
}
```

Server rules:

- `scope` must be `local-development` (authorized internet → `403`), local gating must pass, method/version must match the local adapter, else `400 unsupported_adapter`.
- If complete: download, upload and HTTP RTT must be non-null and sample counts at least 1, else `400 invalid_metrics`. Cancelled/timed-out cannot be complete (`400 invalid_quality`).
- `bytesDownloaded + bytesUploaded` must not exceed `budgetBytes + 65536` overhead, and `budgetBytes <= 32 MiB` (`33554432`), else `400 budget_exceeded` / `invalid_budget`.
- Server ignores any client-supplied provenance: Zod strips unknown keys such as `provenance` before validation. It stores scope `local-development`, provenance `browser_reported`, places flags `local_host_only` and `not_internet_performance` (and `incomplete` when applicable) first, appends accepted client flags, and caps the combined list at 12. Server-enforced labels therefore cannot be crowded out by client flags.
- Invalidates prior analysis. Returns `201 { measurement }`.

Stored measurement fields: `id`, `scope`, `provenance`, `method`, `adapterVersion`, `metrics`, `quality`, `bytesDownloaded`, `bytesUploaded`, `budgetBytes`, `clientStartedAt`, `clientFinishedAt`, `receivedAt`.

All live probe numbers are **loopback development data**, never internet performance.

### `POST /api/v1/diagnostic-sessions/:id/ai-assistance` - Bearer

Returns deterministic fallback assistance only. AI is disabled in this release. The response is schema-validated and may contain no allowed fix IDs.

```json
{
  "assistance": {
    "status": "guidance",
    "confidence": "none",
    "summary": "Use the rule-based guidance and your confirmed evidence. AI is not required for this check.",
    "nextTests": ["repeat_comparable_test", "confirm_device_model_and_firmware"],
    "allowedFixIds": [],
    "limitations": ["AI_not_required", "no_approved_fix_claimed"]
  },
  "usage": {
    "provider": "disabled",
    "model": null,
    "estimatedInputTokens": 40,
    "estimatedOutputTokens": 0,
    "actualInputTokens": null,
    "actualOutputTokens": null,
    "status": "disabled"
  }
}
```

No external AI provider is called. No fix ID is accepted from AI output until it exists in the approved knowledge base and matches server-side eligibility.

### `POST /api/v1/diagnostic-sessions/:id/analyze` - Bearer

No request body required. Uses the stored session context, latest measurement (if any) and server-side approved fixes (currently none). Checkout is forced closed. Persists a new current run and sets session status `analyzed`.

Response `201`:

```json
{
  "report": {
    "id": "run-uuid",
    "sessionId": "session-uuid",
    "generatedAt": "…",
    "rulesVersion": "rules-1.0.0",
    "outcome": "no_measurement",
    "context": { "product": "home_wifi", "symptom": "slow", "provider": { "name": "Maxis", "source": "user_confirmed" }, "planMbps": 100, "device": { "model": "…", "firmwareOrOs": "…", "source": "self_reported" } },
    "diagnosis": {
      "rulesVersion": "rules-1.0.0",
      "outcome": "no_measurement",
      "isInternetEvidence": false,
      "summaryKey": "result.summary.no_measurement",
      "findings": [
        {
          "ruleId": "MEAS-001", "status": "insufficient_evidence", "severity": "unknown", "confidence": "none",
          "titleKey": "finding.meas001.title", "explanationKey": "finding.meas001.explanation",
          "evidence": ["measurement:none"], "nextTests": ["run_authorized_internet_test"], "actionable": false
        }
      ],
      "nextTests": ["run_authorized_internet_test"],
      "limitations": ["limitations.briefSampleCannotProveStability", "limitations.noMeasurement"],
      "measurementStatus": "not_measured",
      "paymentEligibility": {
        "eligible": false,
        "reasons": ["no_measurement", "no_verified_fix_available", "checkout_not_enabled"],
        "priceSen": 1990, "currency": "MYR", "rulesVersion": "rules-1.0.0", "evaluatedFixCount": 0
      },
      "priceSen": 1990
    },
    "measurement": null
  }
}
```

`outcome` values: `no_measurement`, `local_development_only`, `internet_incomplete`, `findings_available`. In Phase 1 only the first two can arise through the API, because authorized internet evidence cannot be submitted; other outcomes are exercised by pure rule-engine unit tests. Findings carry i18n keys, not server-rendered prose; the client translates them (EN/BM). Payment eligibility reasons are machine-readable keys defined in `packages/diagnostic-rules/src/engine.ts` (for example `no_measurement`, `local_development_measurement_only`, `fixture_not_evidence`, `measurement_incomplete`, `no_verified_fix_available`, `no_actionable_evidence_supported_issue`, `no_matching_verified_fix`, `checkout_not_enabled`).

### `GET /api/v1/diagnostic-sessions/:id/report` — Bearer

Returns `200 { report }` for the current run (snapshot, including any measurement used). Returns `409 analysis_not_run` when no current analysis exists (for example after a context change). Returns `404 session_not_found` for missing/expired/wrong-token sessions.

### Local-development probe endpoints (loopback + `LOCAL_MEASUREMENTS=true` only)

| Endpoint | Behaviour |
|---|---|
| `GET /api/measure/ping?n=<token>` | `200 { ok: true, n, t }`; `n` echoed (≤ arbitrary query string handled by runtime). |
| `GET /api/measure/download?bytes=N` | `N` integer `1..1048576` (default 1 MiB). Returns `application/octet-stream` of cryptographically random bytes, `Content-Length`, `Cache-Control: no-store`, `X-NetFix-Scope: local-development`. Invalid N → `400 invalid_bytes`. |
| `POST /api/measure/upload` | Requires `Content-Type: application/octet-stream`; non-empty body up to 1 MiB. Returns `200 { ok: true, bytes, scope: "local-development" }`. Wrong type → `400 invalid_content_type`; empty → `400 empty_body`; too large → `413 payload_too_large`. |

When gated off, all three return `403 local_measurements_disabled`.

### Fallbacks

- Unknown `/api/*` → `404 not_found` JSON.
- Unhandled error → `500 internal_error`; logs only event name, request ID and error name (no stack trace or sensitive payload to the client).
- Non-API routes are served by the SPA fallback (static assets) in deployment/build; unknown client routes render the in-app 404 page.

## Error code index (implemented)

`invalid_request`, `invalid_json`, `empty_body`, `unreadable_body`, `payload_too_large`, `invalid_query`, `invalid_bytes`, `invalid_content_type`, `consent_version_mismatch`, `rate_limited`, `cross_origin_rejected`, `checkout_disabled`, `session_not_found`, `session_create_failed`, `identity_method_not_supported`, `authorized_internet_measurement_unavailable`, `local_measurements_disabled`, `unsupported_adapter`, `invalid_quality`, `invalid_metrics`, `budget_exceeded`, `invalid_budget`, `measurement_persist_failed`, `analysis_not_run`, `report_corrupt`, `not_found`, `internal_error`.

## Not implemented

Checkout/payment/order/refund routes (all blocked), account/auth/OTP/email/SMS, licences/renewals, admin/knowledge publishing, AI endpoints, authorized internet test execution, report sharing/export beyond browser print, scheduled cleanup. No OpenAPI document is generated yet; `packages/shared/src/schemas.ts` is the executable contract for session inputs.
