/** Product-wide constants. Change versions deliberately; never rewrite historic snapshots. */
export const APP_NAME = 'NetFix MY';
export const APP_VERSION = '0.2.0';
export const PHASE = 'phase-0-1';

/** Version of the consent text shown by the client. Stored with every case. */
export const CONSENT_VERSION = '2026-12-26.v1';
/** Version of the privacy/test-data notice shown with consent. */
export const NOTICE_VERSION = '2026-12-26.v1';
/** Version of the deterministic rule engine. Stored with every analysis. */
export const RULES_VERSION = 'rules-1.0.0';
/** Version of the documented HTTP probe protocol implemented by measurement adapters. */
export const MEASUREMENT_ADAPTER_VERSION = 'http-probe-1.0.0';
/** Legacy Phase 1 loopback method and adapter version (kept for compatibility). */
export const LEGACY_LOOPBACK_METHOD = 'http-loopback-v1';
/**
 * Adaptive HTTP meter protocol (v2). Profiles, one-use tickets and server-side
 * accounting are implemented and tested locally; internet scope stays disabled unless
 * an owner-approved endpoint origin is explicitly configured.
 */
export const HTTP_METER_METHOD = 'http-meter-v2';
export const HTTP_METER_ADAPTER_VERSION = 'http-meter-2.0.0';

export const MEASUREMENT_PROFILE_IDS = [
  'mobile_quick_health',
  'mobile_free_diagnosis',
  'mobile_advanced_diagnosis',
  'mobile_full_5g',
  'home_wifi',
  'broadband_4g5g',
  'gaming_latency',
  'stability_short',
] as const;
export type MeasurementProfileId = (typeof MEASUREMENT_PROFILE_IDS)[number];

export const PRODUCT_IDS = ['mobile', 'home_wifi', 'mobile_broadband'] as const;
export const SYMPTOMS = ['slow', 'lag', 'drops', 'coverage', 'check'] as const;
export const LOCALES = ['en', 'ms'] as const;

export const PROVIDER_SOURCES = ['none', 'estimated_from_edge', 'user_confirmed'] as const;
/** Phase 1 accepts only unknown or customer-reported model identity. */
export const MODEL_SOURCES = ['unknown', 'self_reported'] as const;

export type ProductId = (typeof PRODUCT_IDS)[number];
export type Symptom = (typeof SYMPTOMS)[number];
export type Locale = (typeof LOCALES)[number];
export type ProviderSource = (typeof PROVIDER_SOURCES)[number];
export type ModelSource = (typeof MODEL_SOURCES)[number];

export const LIMITS = Object.freeze({
  maxProviderLength: 80,
  maxModelLength: 100,
  maxFirmwareLength: 60,
  maxPlanMbps: 100000,
  maxJsonBodyBytes: 32 * 1024,
  maxMeasurementBodyBytes: 16 * 1024,
  maxProbeChunkBytes: 1024 * 1024,
  maxCatalogLimit: 50,
  defaultCatalogLimit: 20,
  anonymousSessionTtlHours: 24,
  sessionCreateLimitPerTenMinutes: 30,
  sessionWriteLimitPerTenMinutes: 90,
  measurementTicketLimitPerTenMinutes: 12,
  maxMeasurementTicketsPerSession: 24,
  maxPingNonceLength: 16,
});

/** Legacy Phase 1 local probe / submission hard cap (32 MiB, tunable later). */
export const MAX_MEASUREMENT_BUDGET_BYTES = 32 * 1024 * 1024;
/** Schema ceiling for ticket-governed submissions: largest profile budget (300 MB) plus margin. */
export const MAX_MEASUREMENT_SUBMISSION_BYTES = 310_000_000;
/** Cumulative reserved transfer budget one anonymous session may consume. */
export const MAX_SESSION_MEASUREMENT_BYTES = 500_000_000;
