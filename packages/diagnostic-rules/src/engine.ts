import {
  LIMITS,
  PRODUCTS,
  RULES_VERSION,
  isProductId,
  type ProductId,
  type Symptom,
} from '@netfix/shared';
import type {
  ApprovedFixScope,
  ComparisonObservations,
  DiagnoseOptions,
  DiagnosisOutcome,
  DiagnosisResult,
  FindingSeverity,
  FindingStatus,
  MeasurementEvidence,
  MeasurementStatus,
  PaymentEligibility,
  RuleFinding,
  Confidence,
  DiagnosticContext,
  MeasurementMetrics,
} from './types';

const PRODUCT_CLASS: Record<ProductId, 'smartphone' | 'router'> = {
  mobile: 'smartphone',
  home_wifi: 'router',
  mobile_broadband: 'router',
};

const ROUTER_PRODUCTS: ReadonlySet<ProductId> = new Set(['home_wifi', 'mobile_broadband']);
const MOBILE_PRODUCTS: ReadonlySet<ProductId> = new Set(['mobile', 'mobile_broadband']);

/** Candidate engineering heuristics (master spec 5.4/7.1). They are not universal facts. */
export const RULE_THRESHOLDS = Object.freeze({
  planHealthyRatio: 0.8,
  planLowRatio: 0.5,
  bufferbloatElevatedMs: 50,
  bufferbloatHighMs: 100,
  mobileHighRttMs: 150,
  mobileHighVariationMs: 50,
  mobileHealthyDownloadMbps: 25,
  mobileHealthyRttMs: 80,
  mobileHealthyVariationMs: 25,
  roomCoverageRatio: 0.5,
});

export function validateContext(context: DiagnosticContext): void {
  if (!context || typeof context !== 'object') throw new TypeError('Diagnostic context is required');
  if (!isProductId(context.product)) throw new TypeError('Invalid product');
  if (!['slow', 'lag', 'drops', 'coverage', 'check'].includes(context.symptom)) {
    throw new TypeError('Invalid symptom');
  }
  if (context.planMbps !== null) {
    if (
      typeof context.planMbps !== 'number' ||
      !Number.isFinite(context.planMbps) ||
      context.planMbps <= 0 ||
      context.planMbps > LIMITS.maxPlanMbps
    ) {
      throw new TypeError('Invalid plan speed');
    }
  }
  if (!context.provider || typeof context.provider.name !== 'string' || typeof context.provider.source !== 'string') {
    throw new TypeError('Invalid provider context');
  }
  if (context.provider.name.length > LIMITS.maxProviderLength) throw new TypeError('Provider name too long');
  if (!context.device || typeof context.device.model !== 'string' || typeof context.device.firmwareOrOs !== 'string') {
    throw new TypeError('Invalid device context');
  }
  if (context.device.model.length > LIMITS.maxModelLength) throw new TypeError('Device model too long');
  if (context.device.firmwareOrOs.length > LIMITS.maxFirmwareLength) throw new TypeError('Firmware/OS too long');
  if (!['unknown', 'self_reported'].includes(context.device.source)) throw new TypeError('Invalid device identity source');
}

function assertNullableNumber(value: unknown, min: number, max: number, label: string): void {
  if (value === null || value === undefined) return;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new TypeError(`Invalid ${label}`);
  }
}

export function validateEvidence(evidence: MeasurementEvidence): void {
  if (!evidence || typeof evidence !== 'object') throw new TypeError('Invalid measurement evidence');
  if (evidence.scope !== 'local-development' && evidence.scope !== 'authorized-internet') {
    throw new TypeError('Unsupported measurement scope');
  }
  if (evidence.provenance !== 'browser_reported' && evidence.provenance !== 'measurement_endpoint_observed') {
    throw new TypeError('Unsupported measurement provenance');
  }
  if (typeof evidence.method !== 'string' || evidence.method.length === 0 || evidence.method.length > 60) {
    throw new TypeError('Invalid measurement method');
  }
  if (typeof evidence.adapterVersion !== 'string' || evidence.adapterVersion.length === 0) {
    throw new TypeError('Invalid adapter version');
  }
  const metrics = evidence.metrics;
  if (!metrics || typeof metrics !== 'object') throw new TypeError('Invalid metrics');
  assertNullableNumber(metrics.downloadMbps, 0, 100000, 'downloadMbps');
  assertNullableNumber(metrics.uploadMbps, 0, 100000, 'uploadMbps');
  assertNullableNumber(metrics.httpRttMs, 0, 60000, 'httpRttMs');
  assertNullableNumber(metrics.httpVariationMs, 0, 60000, 'httpVariationMs');
  assertNullableNumber(metrics.loadedRttMs, 0, 60000, 'loadedRttMs');
  for (const key of ['idleRttSampleCount', 'downloadSampleCount', 'uploadSampleCount'] as const) {
    const n = metrics[key];
    if (!Number.isInteger(n) || n < 0 || n > 100) throw new TypeError(`Invalid ${key}`);
  }
  if (!evidence.quality || typeof evidence.quality !== 'object') throw new TypeError('Invalid quality summary');
  if (!Array.isArray(evidence.quality.flags) || evidence.quality.flags.length > 12) throw new TypeError('Invalid quality flags');
  for (const key of ['bytesDownloaded', 'bytesUploaded', 'budgetBytes'] as const) {
    const n = evidence[key];
    if (!Number.isInteger(n) || n < 0) throw new TypeError(`Invalid ${key}`);
  }
  if (evidence.budgetBytes <= 0) throw new TypeError('Invalid budgetBytes');
  if (evidence.bytesDownloaded + evidence.bytesUploaded > evidence.budgetBytes + 65536) {
    // Allow a small protocol/header overhead beyond the payload budget line item.
    throw new TypeError('Measurement bytes exceed stated budget');
  }
}

function finding(input: {
  ruleId: string;
  status: FindingStatus;
  severity: FindingSeverity;
  confidence: Confidence;
  titleKey?: string;
  explanationKey: string;
  evidence: string[];
  nextTests?: string[];
  actionable?: boolean;
}): RuleFinding {
  return {
    ruleId: input.ruleId,
    status: input.status,
    severity: input.severity,
    confidence: input.confidence,
    // i18n keys drop separators: rule id "GEN-DROP-001" -> "finding.gendrop001.title".
    titleKey: input.titleKey ?? `finding.${input.ruleId.toLowerCase().replace(/[^a-z0-9]/g, '')}.title`,
    explanationKey: input.explanationKey,
    evidence: input.evidence,
    nextTests: input.nextTests ?? [],
    actionable: Boolean(input.actionable),
  };
}

function completeInternetMetrics(metrics: MeasurementMetrics): boolean {
  return metrics.downloadMbps !== null && metrics.uploadMbps !== null && metrics.httpRttMs !== null;
}

function isSyntheticFixture(evidence: MeasurementEvidence): boolean {
  return evidence.quality.flags.includes('synthetic_fixture_test_only');
}

function addAdvisoryFindings(
  findings: Map<string, RuleFinding>,
  context: DiagnosticContext,
  observations: ComparisonObservations,
  hasCompleteInternet: boolean,
): void {
  const set = (f: RuleFinding) => {
    if (!findings.has(f.ruleId)) findings.set(f.ruleId, f);
  };
  const { product, symptom, planMbps } = context;

  if (!context.device.model.trim()) {
    set(
      finding({
        ruleId: 'DEV-001',
        status: 'insufficient_evidence',
        severity: 'unknown',
        confidence: 'none',
        explanationKey: 'finding.dev001.explanation',
        evidence: ['context.device.model:missing'],
        nextTests: ['confirm_device_model_and_firmware'],
      }),
    );
  }

  if (MOBILE_PRODUCTS.has(product)) {
    set(
      finding({
        ruleId: 'MOB-003',
        status: 'guidance',
        severity: 'info',
        confidence: 'low',
        explanationKey: 'finding.mob003.explanation',
        evidence: ['context.product', 'context.symptom'],
        nextTests: ['check_quota_and_fup_in_official_telco_app'],
      }),
    );
    set(
      finding({
        ruleId: 'MOB-001',
        status: 'insufficient_evidence',
        severity: 'info',
        confidence: 'none',
        explanationKey: 'finding.mob001.explanation',
        evidence: ['context.product'],
        nextTests: ['compare_lte_vs_5g_same_location'],
      }),
    );
  }

  if (product === 'mobile' && symptom === 'coverage') {
    set(
      finding({
        ruleId: 'MOB-002',
        status: 'guidance',
        severity: 'info',
        confidence: 'low',
        explanationKey: 'finding.mob002.explanation',
        evidence: ['context.product', 'context.symptom'],
        nextTests: ['compare_safe_indoor_locations'],
      }),
    );
  }

  if (product === 'mobile_broadband') {
    set(
      finding({
        ruleId: 'BB-001',
        status: 'guidance',
        severity: 'info',
        confidence: 'low',
        explanationKey: 'finding.bb001.explanation',
        evidence: ['context.product'],
        nextTests: ['try_safer_router_placement', 'compare_safe_indoor_locations'],
      }),
    );
    set(
      finding({
        ruleId: 'BB-002',
        status: 'insufficient_evidence',
        severity: 'info',
        confidence: 'none',
        explanationKey: 'finding.bb002.explanation',
        evidence: ['context.product'],
        nextTests: ['compare_lte_vs_5g_same_location'],
      }),
    );
    set(
      finding({
        ruleId: 'BB-003',
        status: 'insufficient_evidence',
        severity: 'info',
        confidence: 'none',
        explanationKey: 'finding.bb003.explanation',
        evidence: ['context.product'],
        nextTests: ['compare_wired_ethernet_near_router'],
      }),
    );
  }

  if (product === 'home_wifi') {
    set(
      finding({
        ruleId: 'WIFI-003',
        status: 'insufficient_evidence',
        severity: 'info',
        confidence: 'none',
        explanationKey: 'finding.wifi003.explanation',
        evidence: ['context.product'],
        nextTests: ['check_wifi_band_and_channel_in_router_ui'],
      }),
    );
    if (['slow', 'lag', 'drops'].includes(symptom)) {
      set(
        finding({
          ruleId: 'WIFI-005',
          status: 'guidance',
          severity: 'info',
          confidence: 'low',
          explanationKey: 'finding.wifi005.explanation',
          evidence: ['context.product', 'context.symptom'],
          nextTests: ['pause_other_downloads_and_retest'],
        }),
      );
    }
  }

  if (symptom === 'drops') {
    set(
      finding({
        ruleId: 'GEN-DROP-001',
        status: 'guidance',
        severity: 'info',
        confidence: 'low',
        explanationKey: 'finding.gendrop001.explanation',
        evidence: ['context.symptom'],
        nextTests: ['record_disconnect_times', 'check_provider_outage_status'],
      }),
    );
  }

  // Coverage comparison: only evaluate when a customer-reported comparison exists.
  if (product === 'home_wifi' && (symptom === 'coverage' || symptom === 'slow')) {
    const near = observations.nearRouterDownloadMbps ?? null;
    const room = observations.problemRoomDownloadMbps ?? null;
    if (!hasCompleteInternet || near === null || room === null || near <= 0 || room <= 0) {
      if (!(hasCompleteInternet && near !== null && room !== null)) {
        set(
          finding({
            ruleId: 'WIFI-002',
            status: 'insufficient_evidence',
            severity: 'info',
            confidence: 'none',
            explanationKey: 'finding.wifi002.missingComparison',
            evidence: ['observations.nearRouterDownloadMbps', 'observations.problemRoomDownloadMbps'],
            nextTests: ['compare_near_router_vs_problem_room'],
          }),
        );
      }
    }
  }

  if (symptom === 'lag' && product === 'mobile' && !hasCompleteInternet) {
    set(
      finding({
        ruleId: 'MOB-004',
        status: 'insufficient_evidence',
        severity: 'info',
        confidence: 'none',
        explanationKey: 'finding.mob004.missing',
        evidence: ['context.symptom'],
        nextTests: ['measure_loaded_latency_authorized'],
      }),
    );
  }

  if (
    planMbps === null &&
    ROUTER_PRODUCTS.has(product) &&
    !(hasCompleteInternet && (symptom === 'check' || symptom === 'coverage'))
  ) {
    // Plan is optional; rule WIFI-001 will report insufficient evidence when relevant.
  }
}

function addInternetFindings(
  findings: Map<string, RuleFinding>,
  context: DiagnosticContext,
  evidence: MeasurementEvidence,
  observations: ComparisonObservations,
): void {
  const { product, symptom, planMbps } = context;
  const { downloadMbps, uploadMbps, httpRttMs, httpVariationMs, loadedRttMs } = evidence.metrics;
  const set = (f: RuleFinding) => findings.set(f.ruleId, f);
  const hasComparisonNearRoom =
    typeof observations.nearRouterDownloadMbps === 'number' &&
    typeof observations.problemRoomDownloadMbps === 'number' &&
    observations.nearRouterDownloadMbps > 0 &&
    observations.problemRoomDownloadMbps > 0;

  // WIFI-001 — throughput relative to the confirmed plan (home Wi-Fi only).
  if (product === 'home_wifi' && downloadMbps !== null) {
    if (planMbps === null) {
      if (symptom !== 'check') {
        set(
          finding({
            ruleId: 'WIFI-001',
            status: 'insufficient_evidence',
            severity: 'unknown',
            confidence: 'none',
            explanationKey: 'finding.wifi001.planUnknown',
            evidence: ['measurement.downloadMbps', 'context.planMbps:missing'],
            nextTests: ['confirm_subscribed_plan_speed'],
          }),
        );
      }
    } else {
      const ratio = downloadMbps / planMbps;
      if (ratio < RULE_THRESHOLDS.planLowRatio) {
        set(
          finding({
            ruleId: 'WIFI-001',
            status: 'possible_issue',
            severity: 'attention',
            confidence: 'medium',
            explanationKey: 'finding.wifi001.belowHalf',
            evidence: ['measurement.downloadMbps', 'context.planMbps'],
            nextTests:
              product === 'home_wifi'
                ? ['compare_wired_ethernet_near_router', 'compare_near_router_vs_problem_room']
                : ['compare_lte_vs_5g_same_location', 'compare_wired_ethernet_near_router'],
            actionable: true,
          }),
        );
      } else if (ratio < RULE_THRESHOLDS.planHealthyRatio) {
        set(
          finding({
            ruleId: 'WIFI-001',
            status: 'possible_issue',
            severity: 'attention',
            confidence: 'low',
            explanationKey: 'finding.wifi001.belowPlan',
            evidence: ['measurement.downloadMbps', 'context.planMbps'],
            nextTests:
              product === 'home_wifi'
                ? ['compare_wired_ethernet_near_router', 'compare_near_router_vs_problem_room']
                : ['compare_lte_vs_5g_same_location', 'compare_wired_ethernet_near_router'],
            actionable: true,
          }),
        );
      } else {
        set(
          finding({
            ruleId: 'WIFI-001',
            status: 'healthy_for_tested_metrics',
            severity: 'info',
            confidence: 'medium',
            explanationKey: 'finding.wifi001.meetsPlan',
            evidence: ['measurement.downloadMbps', 'context.planMbps'],
          }),
        );
      }
    }
  }

  // WIFI-002 — coverage difference between near-router and problem room.
  if (product === 'home_wifi' && (symptom === 'coverage' || symptom === 'slow')) {
    if (hasComparisonNearRoom) {
      const near = observations.nearRouterDownloadMbps as number;
      const room = observations.problemRoomDownloadMbps as number;
      if (room / near < RULE_THRESHOLDS.roomCoverageRatio) {
        set(
          finding({
            ruleId: 'WIFI-002',
            status: 'possible_issue',
            severity: 'attention',
            confidence: 'medium',
            explanationKey: 'finding.wifi002.roomMuchSlower',
            evidence: ['observations.nearRouterDownloadMbps', 'observations.problemRoomDownloadMbps'],
            nextTests: ['improve_router_or_mesh_placement', 'compare_wired_ethernet_near_router'],
            actionable: true,
          }),
        );
      } else {
        set(
          finding({
            ruleId: 'WIFI-002',
            status: 'healthy_for_tested_metrics',
            severity: 'info',
            confidence: 'low',
            explanationKey: 'finding.wifi002.roomSimilar',
            evidence: ['observations.nearRouterDownloadMbps', 'observations.problemRoomDownloadMbps'],
          }),
        );
      }
    } else {
      set(
        finding({
          ruleId: 'WIFI-002',
          status: 'insufficient_evidence',
          severity: 'info',
          confidence: 'none',
          explanationKey: 'finding.wifi002.missingComparison',
          evidence: ['observations.nearRouterDownloadMbps', 'observations.problemRoomDownloadMbps'],
          nextTests: ['compare_near_router_vs_problem_room'],
        }),
      );
    }
  }

  // WIFI-004 / MOB-004 — latency under load (bufferbloat signal) from authorized internet evidence.
  if (product === 'mobile') {
    if (loadedRttMs !== undefined && loadedRttMs !== null && httpRttMs !== null) {
      const delta = loadedRttMs - httpRttMs;
      if (delta >= RULE_THRESHOLDS.bufferbloatHighMs) {
        set(
          finding({
            ruleId: 'MOB-004',
            status: 'possible_issue',
            severity: 'attention',
            confidence: 'medium',
            explanationKey: 'finding.mob004.loadedLatencyHigh',
            evidence: ['measurement.httpRttMs', 'measurement.loadedRttMs'],
            nextTests: ['compare_lte_vs_5g_same_location', 'retest_at_different_time'],
            actionable: true,
          }),
        );
      } else if (delta >= RULE_THRESHOLDS.bufferbloatElevatedMs) {
        set(
          finding({
            ruleId: 'MOB-004',
            status: 'possible_issue',
            severity: 'attention',
            confidence: 'low',
            explanationKey: 'finding.mob004.loadedLatencyElevated',
            evidence: ['measurement.httpRttMs', 'measurement.loadedRttMs'],
            nextTests: ['compare_lte_vs_5g_same_location', 'retest_at_different_time'],
            actionable: true,
          }),
        );
      } else {
        set(
          finding({
            ruleId: 'MOB-004',
            status: 'healthy_for_tested_metrics',
            severity: 'info',
            confidence: 'low',
            explanationKey: 'finding.mob004.noLoadedLatencySignal',
            evidence: ['measurement.httpRttMs', 'measurement.loadedRttMs'],
          }),
        );
      }
    } else if (httpRttMs !== null && (symptom === 'lag' || symptom === 'slow' || symptom === 'drops')) {
      set(
        finding({
          ruleId: 'MOB-004',
          status: 'insufficient_evidence',
          severity: 'info',
          confidence: 'none',
          explanationKey: 'finding.mob004.missingLoadedLatency',
          evidence: ['measurement.httpRttMs'],
          nextTests: ['measure_loaded_latency_authorized'],
        }),
      );
    }
  } else if (product === 'home_wifi' && loadedRttMs !== undefined && loadedRttMs !== null && httpRttMs !== null) {
    const delta = loadedRttMs - httpRttMs;
    if (delta >= RULE_THRESHOLDS.bufferbloatHighMs) {
      set(
        finding({
          ruleId: 'WIFI-004',
          status: 'possible_issue',
          severity: 'attention',
          confidence: 'medium',
          explanationKey: 'finding.wifi004.loadedLatencyHigh',
          evidence: ['measurement.httpRttMs', 'measurement.loadedRttMs'],
          nextTests: ['check_qos_or_sqm_in_router_ui_if_supported', 'retest_under_load'],
          actionable: true,
        }),
      );
    } else if (delta >= RULE_THRESHOLDS.bufferbloatElevatedMs) {
      set(
        finding({
          ruleId: 'WIFI-004',
          status: 'possible_issue',
          severity: 'attention',
          confidence: 'low',
          explanationKey: 'finding.wifi004.loadedLatencyElevated',
          evidence: ['measurement.httpRttMs', 'measurement.loadedRttMs'],
          nextTests: ['check_qos_or_sqm_in_router_ui_if_supported', 'retest_under_load'],
          actionable: true,
        }),
      );
    } else {
      set(
        finding({
          ruleId: 'WIFI-004',
          status: 'healthy_for_tested_metrics',
          severity: 'info',
          confidence: 'low',
          explanationKey: 'finding.wifi004.noBufferbloatSignal',
          evidence: ['measurement.httpRttMs', 'measurement.loadedRttMs'],
        }),
      );
    }
  } else if ((symptom === 'lag' || symptom === 'slow') && product === 'home_wifi') {
    set(
      finding({
        ruleId: 'WIFI-004',
        status: 'insufficient_evidence',
        severity: 'info',
        confidence: 'none',
        explanationKey: 'finding.wifi004.notMeasured',
        evidence: ['measurement.loadedRttMs:missing'],
        nextTests: ['measure_loaded_latency_authorized'],
      }),
    );
  }

  // WIFI-006 — possible upstream issue only after wired isolation evidence exists.
  if (product === 'home_wifi') {
    const ethernet = observations.ethernetDownloadMbps ?? null;
    const wifi = observations.wifiDownloadMbps ?? downloadMbps;
    if (ethernet !== null && planMbps !== null && ethernet > 0) {
      const ethernetRatio = ethernet / planMbps;
      const wifiRatio = wifi !== null ? wifi / planMbps : null;
      if (ethernetRatio < RULE_THRESHOLDS.planLowRatio && wifiRatio !== null && wifiRatio < RULE_THRESHOLDS.planLowRatio) {
        set(
          finding({
            ruleId: 'WIFI-006',
            status: 'external_possible',
            severity: 'attention',
            confidence: 'low',
            explanationKey: 'finding.wifi006.possibleUpstream',
            evidence: ['observations.ethernetDownloadMbps', 'context.planMbps'],
            nextTests: ['contact_provider_with_report', 'run_test_at_different_time'],
            actionable: false,
          }),
        );
      } else if (wifiRatio !== null && wifiRatio < RULE_THRESHOLDS.planHealthyRatio && ethernetRatio >= RULE_THRESHOLDS.planHealthyRatio) {
        set(
          finding({
            ruleId: 'WIFI-006',
            status: 'insufficient_evidence',
            severity: 'info',
            confidence: 'low',
            explanationKey: 'finding.wifi006.wiredLooksHealthy',
            evidence: ['observations.ethernetDownloadMbps', 'observations.wifiDownloadMbps', 'context.planMbps'],
            nextTests: ['focus_on_wifi_link_and_coverage'],
          }),
        );
      }
    } else if (findings.get('WIFI-001')?.status === 'possible_issue') {
      set(
        finding({
          ruleId: 'WIFI-006',
          status: 'insufficient_evidence',
          severity: 'info',
          confidence: 'none',
          explanationKey: 'finding.wifi006.needsWiredIsolation',
          evidence: ['measurement.downloadMbps'],
          nextTests: ['compare_wired_ethernet_near_router'],
        }),
      );
    }
  }

  // MOB-007 — possible carrier congestion/outage/hardware limitation from weak mobile evidence.
  if (product === 'mobile' && downloadMbps !== null && httpRttMs !== null) {
    if (downloadMbps < 5 && httpRttMs >= RULE_THRESHOLDS.mobileHighRttMs) {
      set(
        finding({
          ruleId: 'MOB-007',
          status: 'external_possible',
          severity: 'attention',
          confidence: 'low',
          explanationKey: 'finding.mob007.explanation',
          evidence: ['measurement.downloadMbps', 'measurement.httpRttMs'],
          nextTests: ['check_provider_outage_status', 'compare_lte_vs_5g_same_location'],
          actionable: false,
        }),
      );
    }
  }

  // GEN-001 — healthy check outcome when the customer asked for a general check and nothing looks wrong.
  const anyIssue = [...findings.values()].some(
    (f) => f.status === 'possible_issue' || f.status === 'external_possible',
  );
  if (symptom === 'check' && !anyIssue) {
    const mobileHealthy =
      product === 'mobile' &&
      downloadMbps !== null &&
      httpRttMs !== null &&
      downloadMbps >= RULE_THRESHOLDS.mobileHealthyDownloadMbps &&
      httpRttMs <= RULE_THRESHOLDS.mobileHealthyRttMs &&
      (httpVariationMs === null || httpVariationMs <= RULE_THRESHOLDS.mobileHealthyVariationMs);
    if (mobileHealthy || (ROUTER_PRODUCTS.has(product) && findings.get('WIFI-001')?.status === 'healthy_for_tested_metrics')) {
      set(
        finding({
          ruleId: 'GEN-001',
          status: 'healthy_for_tested_metrics',
          severity: 'info',
          confidence: 'low',
          explanationKey: 'finding.gen001.explanation',
          evidence: ['measurement.downloadMbps', 'measurement.httpRttMs'],
        }),
      );
    }
  }
}

/**
 * Backend-only payment eligibility. Fails closed unless ALL of the following hold:
 * - evidence comes from a complete authorized-internet measurement (never local development or fixtures),
 * - at least one actionable issue is supported by that evidence,
 * - a current, enabled, verified fix matches the product, symptom and supported rule,
 * - the checkout rollout flag is enabled.
 * Phase 1 passes no fixes and checkoutEnabled=false, so eligibility is always false.
 */
export function evaluatePaymentEligibility(
  context: Pick<DiagnosticContext, 'product' | 'symptom'>,
  evidence: MeasurementEvidence | null,
  findings: RuleFinding[],
  options: Pick<DiagnoseOptions, 'fixes' | 'checkoutEnabled' | 'nowIso'> = {},
): PaymentEligibility {
  const fixes = options.fixes ?? [];
  const nowMs = Date.parse(options.nowIso ?? new Date().toISOString());
  const reasons: string[] = [];

  const isAuthorizedInternetEvidence =
    evidence !== null &&
    evidence.scope === 'authorized-internet' &&
    evidence.provenance === 'browser_reported' &&
    evidence.quality.complete &&
    !isSyntheticFixture(evidence) &&
    completeInternetMetrics(evidence.metrics);

  if (!evidence) reasons.push('no_measurement');
  else if (evidence.scope === 'local-development') reasons.push('local_development_measurement_only');
  else if (isSyntheticFixture(evidence)) reasons.push('fixture_not_evidence');
  else if (!isAuthorizedInternetEvidence) reasons.push('measurement_incomplete');

  if (fixes.length === 0) reasons.push('no_verified_fix_available');

  const actionable = isAuthorizedInternetEvidence
    ? findings.filter((f) => f.actionable && f.status === 'possible_issue' && f.confidence !== 'none')
    : [];
  if (isAuthorizedInternetEvidence && actionable.length === 0) reasons.push('no_actionable_evidence_supported_issue');

  const productClass = PRODUCT_CLASS[context.product];
  let matching = 0;
  if (isAuthorizedInternetEvidence && actionable.length > 0 && fixes.length > 0) {
    for (const fix of fixes) {
      const statusOk = fix.status === 'lab_verified' || fix.status === 'pilot_verified';
      const enabledOk = fix.enabled === true;
      const productOk = fix.productIds.includes(context.product);
      const classOk = !fix.productClasses || fix.productClasses.length === 0 || fix.productClasses.includes(productClass);
      const symptomOk = fix.symptomKeys.includes(context.symptom) || fix.symptomKeys.includes('any');
      const ruleOk = fix.ruleIds.some((id) => actionable.some((a) => a.ruleId === id));
      const fresh = fix.reviewExpiresAt == null || Date.parse(fix.reviewExpiresAt) > nowMs;
      if (statusOk && enabledOk && productOk && classOk && symptomOk && ruleOk && fresh) matching += 1;
    }
    if (matching === 0) reasons.push('no_matching_verified_fix');
  } else if (fixes.length > 0) {
    reasons.push('no_matching_verified_fix');
  }

  if (options.checkoutEnabled !== true) reasons.push('checkout_not_enabled');

  return {
    eligible: reasons.length === 0 && matching > 0,
    reasons,
    priceSen: PRODUCTS[context.product].priceSen,
    currency: 'MYR',
    rulesVersion: RULES_VERSION,
    evaluatedFixCount: fixes.length,
  };
}

export function diagnose(
  context: DiagnosticContext,
  evidence: MeasurementEvidence | null = null,
  options: DiagnoseOptions = {},
): DiagnosisResult {
  validateContext(context);
  if (evidence) validateEvidence(evidence);
  const observations = options.observations ?? {};
  const findings = new Map<string, RuleFinding>();

  const localOnly = evidence !== null && evidence.scope === 'local-development';
  const fixture = evidence !== null && isSyntheticFixture(evidence);
  const isAuthorizedInternetEvidence =
    evidence !== null &&
    evidence.scope === 'authorized-internet' &&
    evidence.quality.complete &&
    !fixture &&
    completeInternetMetrics(evidence.metrics);

  let outcome: DiagnosisOutcome;
  let measurementStatus: MeasurementStatus;
  let summaryKey: string;
  const limitations: string[] = ['limitations.briefSampleCannotProveStability'];

  if (!evidence) {
    outcome = 'no_measurement';
    measurementStatus = 'not_measured';
    summaryKey = 'result.summary.no_measurement';
    limitations.push('limitations.noMeasurement');
    findings.set(
      'MEAS-001',
      finding({
        ruleId: 'MEAS-001',
        status: 'insufficient_evidence',
        severity: 'unknown',
        confidence: 'none',
        explanationKey: 'finding.meas001.explanation',
        evidence: ['measurement:none'],
        nextTests: ['run_authorized_internet_test'],
      }),
    );
  } else if (localOnly || fixture) {
    outcome = 'local_development_only';
    measurementStatus = 'local_development_only';
    summaryKey = 'result.summary.local_development_only';
    limitations.push('limitations.localHostNotIsp');
    findings.set(
      fixture ? 'MEAS-004' : 'MEAS-002',
      finding({
        ruleId: fixture ? 'MEAS-004' : 'MEAS-002',
        status: 'insufficient_evidence',
        severity: 'info',
        confidence: 'none',
        explanationKey: fixture ? 'finding.meas004.explanation' : 'finding.meas002.explanation',
        evidence: ['measurement.scope'],
        nextTests: ['run_authorized_internet_test'],
      }),
    );
  } else if (!isAuthorizedInternetEvidence) {
    outcome = 'internet_incomplete';
    measurementStatus = 'authorized_internet_incomplete';
    summaryKey = 'result.summary.internet_incomplete';
    findings.set(
      'MEAS-003',
      finding({
        ruleId: 'MEAS-003',
        status: 'insufficient_evidence',
        severity: 'unknown',
        confidence: 'none',
        explanationKey: 'finding.meas003.explanation',
        evidence: ['measurement.quality.complete'],
        nextTests: ['retry_measurement_when_connected'],
      }),
    );
  } else {
    outcome = 'findings_available';
    measurementStatus = 'authorized_internet';
    summaryKey = 'result.summary.findings_available';
    limitations.push('limitations.endpointLatencyProxy', 'limitations.packetLossNotMeasured');
    if (MOBILE_PRODUCTS.has(context.product)) limitations.push('limitations.radioModeNotDetected');
  }

  const hasCompleteInternet = isAuthorizedInternetEvidence;
  addAdvisoryFindings(findings, context, observations, hasCompleteInternet);
  if (hasCompleteInternet && evidence) {
    addInternetFindings(findings, context, evidence, observations);
  }

  const findingList = [...findings.values()];
  const nextTests = dedupe(findingList.flatMap((f) => f.nextTests));
  const paymentEligibility = evaluatePaymentEligibility(context, evidence, findingList, options);

  return {
    rulesVersion: RULES_VERSION,
    outcome,
    isInternetEvidence: hasCompleteInternet,
    summaryKey,
    findings: findingList,
    nextTests,
    limitations: dedupe(limitations),
    measurementStatus,
    paymentEligibility,
    priceSen: PRODUCTS[context.product].priceSen,
  };
}

export function dedupe(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    if (!seen.has(value)) {
      seen.add(value);
      out.push(value);
    }
  }
  return out;
}

export function isApprovedFixScope(value: ApprovedFixScope): boolean {
  return (
    value.enabled === true &&
    (value.status === 'lab_verified' || value.status === 'pilot_verified') &&
    value.productIds.length > 0 &&
    value.ruleIds.length > 0 &&
    value.symptomKeys.length > 0
  );
}
