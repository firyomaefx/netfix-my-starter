import type {
  Locale,
  ModelSource,
  ProductId,
  ProviderSource,
  Symptom,
} from '@netfix/shared';

export interface DiagnosticContext {
  product: ProductId;
  symptom: Symptom;
  provider: { name: string; source: ProviderSource };
  planMbps: number | null;
  device: { model: string; firmwareOrOs: string; source: ModelSource };
}

export type MeasurementScope = 'local-development' | 'authorized-internet';
/** Provenance is always recorded explicitly. Browser submissions are never labelled server-observed. */
export type MeasurementProvenance = 'browser_reported' | 'measurement_endpoint_observed';

export interface MeasurementMetrics {
  downloadMbps: number | null;
  uploadMbps: number | null;
  httpRttMs: number | null;
  httpVariationMs: number | null;
  loadedRttMs?: number | null;
  idleRttSampleCount: number;
  downloadSampleCount: number;
  uploadSampleCount: number;
}

export interface MeasurementQuality {
  complete: boolean;
  cancelled: boolean;
  timedOut: boolean;
  flags: string[];
}

/** Normalised measurement evidence handed to the deterministic rules. */
export interface MeasurementEvidence {
  scope: MeasurementScope;
  provenance: MeasurementProvenance;
  method: string;
  adapterVersion: string;
  metrics: MeasurementMetrics;
  quality: MeasurementQuality;
  bytesDownloaded: number;
  bytesUploaded: number;
  budgetBytes: number;
}

/** Optional customer-reported comparison observations (never inferred by the browser). */
export interface ComparisonObservations {
  nearRouterDownloadMbps?: number | null;
  problemRoomDownloadMbps?: number | null;
  ethernetDownloadMbps?: number | null;
  wifiDownloadMbps?: number | null;
}

export type FindingStatus =
  | 'possible_issue'
  | 'insufficient_evidence'
  | 'healthy_for_tested_metrics'
  | 'guidance'
  | 'external_possible';

export type FindingSeverity = 'info' | 'attention' | 'failure' | 'unknown';
export type Confidence = 'none' | 'low' | 'medium' | 'high';

export interface RuleFinding {
  ruleId: string;
  status: FindingStatus;
  severity: FindingSeverity;
  confidence: Confidence;
  titleKey: string;
  explanationKey: string;
  evidence: string[];
  nextTests: string[];
  /** True only for possible issues supported by complete authorized-internet evidence. */
  actionable: boolean;
}

export type DiagnosisOutcome =
  | 'no_measurement'
  | 'local_development_only'
  | 'internet_incomplete'
  | 'findings_available';

export type MeasurementStatus =
  | 'not_measured'
  | 'local_development_only'
  | 'authorized_internet_incomplete'
  | 'authorized_internet';

export interface PaymentEligibility {
  eligible: boolean;
  reasons: string[];
  priceSen: number;
  currency: 'MYR';
  rulesVersion: string;
  evaluatedFixCount: number;
}

export interface DiagnosisResult {
  rulesVersion: string;
  outcome: DiagnosisOutcome;
  isInternetEvidence: boolean;
  summaryKey: string;
  findings: RuleFinding[];
  nextTests: string[];
  limitations: string[];
  measurementStatus: MeasurementStatus;
  paymentEligibility: PaymentEligibility;
  priceSen: number;
}

/**
 * Shape of an approved fix version for eligibility checks. Entries may only come from
 * `knowledge/fixes.json` after review; in Phase 1 that list is empty.
 */
export interface ApprovedFixScope {
  id: string;
  version: string;
  status: 'lab_verified' | 'pilot_verified';
  productIds: ProductId[];
  productClasses?: ('router' | 'smartphone')[];
  deviceIds?: string[];
  brands?: string[];
  symptomKeys: string[];
  ruleIds: string[];
  enabled: boolean;
  /** ISO instant after which the review is stale and the fix cannot back an offer. */
  reviewExpiresAt?: string | null;
}

export interface DiagnoseOptions {
  observations?: ComparisonObservations;
  /** Approved fixes from the server-side library. Defaults to [] (fail closed). */
  fixes?: ApprovedFixScope[];
  /** Backend checkout rollout flag. Defaults to false. */
  checkoutEnabled?: boolean;
  nowIso?: string;
}

export interface LocalizedFindingText {
  title: string;
  explanation: string;
}

export type FindingTextResolver = (key: string, locale: Locale) => string;
