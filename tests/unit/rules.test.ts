import { describe, expect, it } from 'vitest';
import { MEASUREMENT_ADAPTER_VERSION, RULES_VERSION } from '@netfix/shared';
import {
  RULE_THRESHOLDS,
  diagnose,
  evaluatePaymentEligibility,
  type ApprovedFixScope,
  type DiagnosticContext,
  type MeasurementEvidence,
  type MeasurementMetrics,
} from '@netfix/rules';

function ctx(overrides: Partial<DiagnosticContext> = {}): DiagnosticContext {
  return {
    product: 'home_wifi',
    symptom: 'slow',
    provider: { name: 'Unifi (Telekom Malaysia)', source: 'user_confirmed' },
    planMbps: 100,
    device: { model: 'DIR-X1860Z', firmwareOrOs: '', source: 'self_reported' },
    ...overrides,
  };
}

function internet(
  metricOverrides: Partial<MeasurementMetrics> = {},
  evidenceOverrides: Partial<MeasurementEvidence> = {},
  qualityOverrides: Partial<MeasurementEvidence['quality']> = {},
): MeasurementEvidence {
  return {
    scope: 'authorized-internet',
    provenance: 'browser_reported',
    method: 'http-authorized-v1',
    adapterVersion: MEASUREMENT_ADAPTER_VERSION,
    metrics: {
      downloadMbps: 90,
      uploadMbps: 20,
      httpRttMs: 12,
      httpVariationMs: 2,
      loadedRttMs: null,
      idleRttSampleCount: 5,
      downloadSampleCount: 1,
      uploadSampleCount: 1,
      ...metricOverrides,
    },
    quality: { complete: true, cancelled: false, timedOut: false, flags: [], ...qualityOverrides },
    bytesDownloaded: 1_050_000,
    bytesUploaded: 1_000_000,
    budgetBytes: 2_200_000,
    ...evidenceOverrides,
  };
}

function local(metricOverrides: Partial<MeasurementMetrics> = {}): MeasurementEvidence {
  return internet(metricOverrides, {
    scope: 'local-development',
    method: 'http-loopback-v1',
    quality: {
      complete: true,
      cancelled: false,
      timedOut: false,
      flags: ['local_host_only', 'not_internet_performance'],
    },
  });
}

const wifiFix: ApprovedFixScope = {
  id: 'wifi001_router_band_fix',
  version: '1.0.0',
  status: 'lab_verified',
  productIds: ['home_wifi'],
  productClasses: ['router'],
  deviceIds: ['dlink_dir_x1860z'],
  brands: ['D-Link'],
  symptomKeys: ['slow'],
  ruleIds: ['WIFI-001'],
  enabled: true,
  reviewExpiresAt: '2030-01-01T00:00:00.000Z',
};

const NOW = '2026-12-26T00:00:00.000Z';

function ids(result: ReturnType<typeof diagnose>): string[] {
  return result.findings.map((f) => f.ruleId);
}

describe('rule engine: no measurement and non-internet evidence', () => {
  it('is deterministic and versioned', () => {
    const a = diagnose(ctx(), internet(), { nowIso: NOW });
    const b = diagnose(ctx(), internet(), { nowIso: NOW });
    expect(a).toEqual(b);
    expect(a.rulesVersion).toBe(RULES_VERSION);
  });

  it('returns honest insufficient-evidence output when nothing was measured', () => {
    const result = diagnose(ctx(), null, { nowIso: NOW });
    expect(result.outcome).toBe('no_measurement');
    expect(result.measurementStatus).toBe('not_measured');
    expect(result.isInternetEvidence).toBe(false);
    expect(result.findings.find((f) => f.ruleId === 'MEAS-001')?.status).toBe('insufficient_evidence');
    expect(result.summaryKey).toBe('result.summary.no_measurement');
    expect(result.paymentEligibility.eligible).toBe(false);
    expect(result.paymentEligibility.reasons).toEqual(
      expect.arrayContaining(['no_measurement', 'no_verified_fix_available', 'checkout_not_enabled']),
    );
    expect(ids(result)).not.toContain('WIFI-001');
    expect(ids(result)).not.toContain('GEN-001');
  });

  it('never treats a local loopback run as internet performance, even with perfect numbers', () => {
    const result = diagnose(ctx(), local({ downloadMbps: 940, uploadMbps: 940, httpRttMs: 0.2 }), {
      nowIso: NOW,
      fixes: [wifiFix],
      checkoutEnabled: true,
    });
    expect(result.outcome).toBe('local_development_only');
    expect(result.measurementStatus).toBe('local_development_only');
    expect(result.isInternetEvidence).toBe(false);
    expect(result.findings.find((f) => f.ruleId === 'MEAS-002')?.status).toBe('insufficient_evidence');
    expect(result.limitations).toContain('limitations.localHostNotIsp');
    expect(ids(result)).not.toContain('WIFI-001');
    expect(ids(result)).not.toContain('GEN-001');
    expect(result.findings.some((f) => f.actionable)).toBe(false);
    expect(result.paymentEligibility.eligible).toBe(false);
    expect(result.paymentEligibility.reasons).toContain('local_development_measurement_only');
  });

  it('never treats synthetic fixture data as evidence, even when labelled authorized-internet', () => {
    const fixture = internet({}, {}, { flags: ['synthetic_fixture_test_only'] });
    const result = diagnose(ctx(), fixture, { nowIso: NOW, fixes: [wifiFix], checkoutEnabled: true });
    expect(result.outcome).toBe('local_development_only');
    expect(result.findings.find((f) => f.ruleId === 'MEAS-004')?.status).toBe('insufficient_evidence');
    expect(ids(result)).not.toContain('WIFI-001');
    expect(result.paymentEligibility.eligible).toBe(false);
    expect(result.paymentEligibility.reasons).toContain('fixture_not_evidence');
  });

  it('reports incomplete authorized measurements without inventing findings', () => {
    const partial = internet({ downloadMbps: 20 }, { quality: { complete: false, cancelled: true, timedOut: false, flags: ['cancelled'] } });
    const result = diagnose(ctx(), partial, { nowIso: NOW, fixes: [wifiFix], checkoutEnabled: true });
    expect(result.outcome).toBe('internet_incomplete');
    expect(result.findings.find((f) => f.ruleId === 'MEAS-003')).toBeDefined();
    expect(ids(result)).not.toContain('WIFI-001');
    expect(result.paymentEligibility.eligible).toBe(false);
    expect(result.paymentEligibility.reasons).toContain('measurement_incomplete');
  });
});

describe('rule engine: home Wi-Fi rules', () => {
  it('flags download well below the confirmed plan (WIFI-001) as an actionable possible issue', () => {
    const result = diagnose(ctx(), internet({ downloadMbps: 20 }), { nowIso: NOW });
    const finding = result.findings.find((f) => f.ruleId === 'WIFI-001');
    expect(finding).toMatchObject({ status: 'possible_issue', severity: 'attention', confidence: 'medium', actionable: true });
    expect(finding?.explanationKey).toBe('finding.wifi001.belowHalf');
    expect(finding?.nextTests).toContain('compare_wired_ethernet_near_router');
    expect(result.outcome).toBe('findings_available');
    expect(result.isInternetEvidence).toBe(true);
    // WIFI-006 must not blame the provider without wired isolation evidence.
    expect(result.findings.find((f) => f.ruleId === 'WIFI-006')?.status).toBe('insufficient_evidence');
    expect(result.findings.find((f) => f.ruleId === 'WIFI-006')?.explanationKey).toBe('finding.wifi006.needsWiredIsolation');
  });

  it('applies exact threshold boundaries for plan ratio', () => {
    expect(RULE_THRESHOLDS.planLowRatio).toBe(0.5);
    expect(RULE_THRESHOLDS.planHealthyRatio).toBe(0.8);
    // 49.99/100 -> below half
    let f = diagnose(ctx(), internet({ downloadMbps: 49.99 }), { nowIso: NOW }).findings.find((x) => x.ruleId === 'WIFI-001');
    expect(f?.explanationKey).toBe('finding.wifi001.belowHalf');
    expect(f?.confidence).toBe('medium');
    // exactly 50/100 -> low confidence (not below half)
    f = diagnose(ctx(), internet({ downloadMbps: 50 }), { nowIso: NOW }).findings.find((x) => x.ruleId === 'WIFI-001');
    expect(f?.explanationKey).toBe('finding.wifi001.belowPlan');
    expect(f?.confidence).toBe('low');
    expect(f?.actionable).toBe(true);
    // 79.99 -> still below planned
    f = diagnose(ctx(), internet({ downloadMbps: 79.99 }), { nowIso: NOW }).findings.find((x) => x.ruleId === 'WIFI-001');
    expect(f?.explanationKey).toBe('finding.wifi001.belowPlan');
    // exactly 80 -> healthy for tested metrics
    f = diagnose(ctx(), internet({ downloadMbps: 80 }), { nowIso: NOW }).findings.find((x) => x.ruleId === 'WIFI-001');
    expect(f?.status).toBe('healthy_for_tested_metrics');
    expect(f?.actionable).toBe(false);
  });

  it('asks for the plan when it is unknown instead of guessing', () => {
    const result = diagnose(ctx({ planMbps: null }), internet({ downloadMbps: 20 }), { nowIso: NOW });
    const f = result.findings.find((x) => x.ruleId === 'WIFI-001');
    expect(f).toMatchObject({ status: 'insufficient_evidence', confidence: 'none', actionable: false });
    expect(f?.explanationKey).toBe('finding.wifi001.planUnknown');
    expect(f?.nextTests).toContain('confirm_subscribed_plan_speed');
  });

  it('detects a weak room signal only when customer-supplied comparisons exist', () => {
    const without = diagnose(ctx({ symptom: 'coverage' }), internet({ downloadMbps: 85 }), { nowIso: NOW });
    expect(without.findings.find((f) => f.ruleId === 'WIFI-002')?.status).toBe('insufficient_evidence');

    const withComparison = diagnose(ctx({ symptom: 'coverage' }), internet({ downloadMbps: 85 }), {
      nowIso: NOW,
      observations: { nearRouterDownloadMbps: 90, problemRoomDownloadMbps: 20 },
    });
    const f = withComparison.findings.find((x) => x.ruleId === 'WIFI-002');
    expect(f).toMatchObject({ status: 'possible_issue', actionable: true, confidence: 'medium' });
    expect(f?.explanationKey).toBe('finding.wifi002.roomMuchSlower');

    const ok = diagnose(ctx({ symptom: 'coverage' }), internet({ downloadMbps: 85 }), {
      nowIso: NOW,
      observations: { nearRouterDownloadMbps: 90, problemRoomDownloadMbps: 80 },
    });
    expect(ok.findings.find((x) => x.ruleId === 'WIFI-002')?.status).toBe('healthy_for_tested_metrics');
  });

  it('flags loaded latency (bufferbloat signal) only when loaded RTT was measured', () => {
    const missing = diagnose(ctx({ symptom: 'lag' }), internet({ downloadMbps: 90, loadedRttMs: null }), { nowIso: NOW });
    expect(missing.findings.find((f) => f.ruleId === 'WIFI-004')?.status).toBe('insufficient_evidence');

    const elevated = diagnose(ctx({ symptom: 'lag' }), internet({ downloadMbps: 90, httpRttMs: 20, loadedRttMs: 70 }), { nowIso: NOW });
    expect(elevated.findings.find((f) => f.ruleId === 'WIFI-004')).toMatchObject({
      status: 'possible_issue',
      confidence: 'low',
      actionable: true,
    });

    const high = diagnose(ctx({ symptom: 'lag' }), internet({ downloadMbps: 90, httpRttMs: 20, loadedRttMs: 120 }), { nowIso: NOW });
    expect(high.findings.find((f) => f.ruleId === 'WIFI-004')).toMatchObject({
      status: 'possible_issue',
      confidence: 'medium',
      actionable: true,
    });

    const fine = diagnose(ctx({ symptom: 'lag' }), internet({ downloadMbps: 90, httpRttMs: 20, loadedRttMs: 30 }), { nowIso: NOW });
    expect(fine.findings.find((f) => f.ruleId === 'WIFI-004')?.status).toBe('healthy_for_tested_metrics');
  });

  it('distinguishes likely Wi-Fi weakness from a possible upstream problem', () => {
    const wifiWeak = diagnose(ctx(), internet({ downloadMbps: 20 }), {
      nowIso: NOW,
      observations: { ethernetDownloadMbps: 90, wifiDownloadMbps: 20 },
    });
    const a = wifiWeak.findings.find((f) => f.ruleId === 'WIFI-006');
    expect(a?.status).toBe('insufficient_evidence');
    expect(a?.explanationKey).toBe('finding.wifi006.wiredLooksHealthy');
    expect(a?.actionable).toBe(false);

    const upstreamPossible = diagnose(ctx(), internet({ downloadMbps: 20 }), {
      nowIso: NOW,
      observations: { ethernetDownloadMbps: 15, wifiDownloadMbps: 20 },
    });
    const b = upstreamPossible.findings.find((f) => f.ruleId === 'WIFI-006');
    expect(b).toMatchObject({ status: 'external_possible', actionable: false });
    expect(b?.nextTests).toContain('contact_provider_with_report');
  });

  it('offers safe, non-destructive guidance for common home Wi-Fi complaints', () => {
    const result = diagnose(ctx({ symptom: 'drops' }), null, { nowIso: NOW });
    expect(result.findings.find((f) => f.ruleId === 'WIFI-005')?.status).toBe('guidance');
    expect(result.findings.find((f) => f.ruleId === 'GEN-DROP-001')?.status).toBe('guidance');
    expect(result.findings.find((f) => f.ruleId === 'WIFI-003')?.status).toBe('insufficient_evidence');
    expect(result.nextTests).toContain('record_disconnect_times');
    expect(result.findings.some((f) => f.actionable)).toBe(false);
  });
});

describe('rule engine: mobile and mobile broadband rules', () => {
  it('reports a vague mobile symptom and asks the right next questions', () => {
    const result = diagnose(ctx({ product: 'mobile', symptom: 'lag', planMbps: null }), null, { nowIso: NOW });
    expect(result.findings.find((f) => f.ruleId === 'MOB-003')?.status).toBe('guidance');
    expect(result.findings.find((f) => f.ruleId === 'MOB-001')?.status).toBe('insufficient_evidence');
    expect(result.findings.find((f) => f.ruleId === 'MOB-004')?.status).toBe('insufficient_evidence');
    expect(result.nextTests).toEqual(expect.arrayContaining(['check_quota_and_fup_in_official_telco_app', 'compare_lte_vs_5g_same_location']));
  });

  it('suggests a coverage comparison for mobile coverage complaints', () => {
    const result = diagnose(ctx({ product: 'mobile', symptom: 'coverage', planMbps: null }), null, { nowIso: NOW });
    expect(result.findings.find((f) => f.ruleId === 'MOB-002')?.status).toBe('guidance');
    expect(result.nextTests).toContain('compare_safe_indoor_locations');
  });

  it('detects high loaded latency on mobile', () => {
    const result = diagnose(ctx({ product: 'mobile', symptom: 'lag', planMbps: null }), internet({ downloadMbps: 50, httpRttMs: 20, loadedRttMs: 250 }), {
      nowIso: NOW,
    });
    const f = result.findings.find((x) => x.ruleId === 'MOB-004');
    expect(f).toMatchObject({ status: 'possible_issue', actionable: true, confidence: 'medium' });
    expect(f?.explanationKey).toBe('finding.mob004.loadedLatencyHigh');
  });

  it('flags weak mobile evidence only as a possible external factor, never a certainty', () => {
    const result = diagnose(ctx({ product: 'mobile', symptom: 'slow', planMbps: null }), internet({ downloadMbps: 3, httpRttMs: 180 }), {
      nowIso: NOW,
    });
    const f = result.findings.find((x) => x.ruleId === 'MOB-007');
    expect(f).toMatchObject({ status: 'external_possible', actionable: false, confidence: 'low' });
    expect(f?.nextTests).toContain('check_provider_outage_status');
  });

  it('gives mobile broadband its own guidance and never applies home Wi-Fi plan rules', () => {
    const result = diagnose(ctx({ product: 'mobile_broadband', symptom: 'slow' }), internet({ downloadMbps: 10 }), { nowIso: NOW });
    expect(result.findings.find((f) => f.ruleId === 'BB-001')?.status).toBe('guidance');
    expect(result.findings.find((f) => f.ruleId === 'BB-002')?.status).toBe('insufficient_evidence');
    expect(result.findings.find((f) => f.ruleId === 'BB-003')?.status).toBe('insufficient_evidence');
    expect(ids(result)).not.toContain('WIFI-001');
  });

  it('confirms only a healthy result for tested metrics on a general check', () => {
    const mobile = diagnose(ctx({ product: 'mobile', symptom: 'check', planMbps: null }), internet({ downloadMbps: 50, httpRttMs: 40, httpVariationMs: 10 }), {
      nowIso: NOW,
    });
    expect(mobile.findings.find((f) => f.ruleId === 'GEN-001')?.status).toBe('healthy_for_tested_metrics');

    const slowMobile = diagnose(ctx({ product: 'mobile', symptom: 'check', planMbps: null }), internet({ downloadMbps: 5, httpRttMs: 40 }), {
      nowIso: NOW,
    });
    expect(ids(slowMobile)).not.toContain('GEN-001');

    const router = diagnose(ctx({ symptom: 'check' }), internet({ downloadMbps: 95 }), { nowIso: NOW });
    expect(router.findings.find((f) => f.ruleId === 'GEN-001')?.status).toBe('healthy_for_tested_metrics');
  });

  it('marks an unknown device model as missing information', () => {
    const result = diagnose(ctx({ device: { model: '', firmwareOrOs: '', source: 'unknown' } }), null, { nowIso: NOW });
    expect(result.findings.find((f) => f.ruleId === 'DEV-001')?.status).toBe('insufficient_evidence');
    expect(result.nextTests).toContain('confirm_device_model_and_firmware');
    const known = diagnose(ctx(), null, { nowIso: NOW });
    expect(ids(known)).not.toContain('DEV-001');
  });
});

describe('payment eligibility: fails closed', () => {
  it('never unlocks in Phase 1 even with an actionable authorized-internet issue', () => {
    const result = diagnose(ctx(), internet({ downloadMbps: 20 }), { nowIso: NOW });
    expect(result.paymentEligibility.eligible).toBe(false);
    expect(result.paymentEligibility.reasons).toEqual(
      expect.arrayContaining(['no_verified_fix_available', 'checkout_not_enabled']),
    );
    expect(result.paymentEligibility.evaluatedFixCount).toBe(0);
  });

  it('requires ALL gates: verified matching fix, actionable authorized evidence, and checkout enabled', () => {
    const evidence = internet({ downloadMbps: 20 });
    const good = diagnose(ctx(), evidence, { nowIso: NOW, fixes: [wifiFix], checkoutEnabled: true });
    expect(good.paymentEligibility.eligible).toBe(true);
    expect(good.paymentEligibility.priceSen).toBe(1990);

    // Each single gate closed must fail closed.
    expect(diagnose(ctx(), evidence, { nowIso: NOW, fixes: [wifiFix], checkoutEnabled: false }).paymentEligibility.eligible).toBe(false);
    expect(diagnose(ctx(), evidence, { nowIso: NOW, fixes: [], checkoutEnabled: true }).paymentEligibility.eligible).toBe(false);
    expect(diagnose(ctx(), evidence, { nowIso: NOW }).paymentEligibility.eligible).toBe(false);
    // No actionable issue (healthy link) with a matching fix.
    expect(diagnose(ctx(), internet({ downloadMbps: 95 }), { nowIso: NOW, fixes: [wifiFix], checkoutEnabled: true }).paymentEligibility.eligible).toBe(false);
    // Non-internet evidence cannot unlock payment even with a fix and flag.
    expect(diagnose(ctx(), local({ downloadMbps: 20 }), { nowIso: NOW, fixes: [wifiFix], checkoutEnabled: true }).paymentEligibility.eligible).toBe(false);
    const fixture = internet({ downloadMbps: 20 }, {}, { flags: ['synthetic_fixture_test_only'] });
    expect(diagnose(ctx(), fixture, { nowIso: NOW, fixes: [wifiFix], checkoutEnabled: true }).paymentEligibility.eligible).toBe(false);
    // Incomplete internet measurement.
    const incomplete = internet({ downloadMbps: 20 }, { quality: { complete: false, cancelled: false, timedOut: true, flags: ['timed_out'] } });
    expect(diagnose(ctx(), incomplete, { nowIso: NOW, fixes: [wifiFix], checkoutEnabled: true }).paymentEligibility.eligible).toBe(false);
  });

  it('rejects fixes with wrong product, symptom, rule, class, disabled flag or expired review', () => {
    const evidence = internet({ downloadMbps: 20 });
    const cases: Partial<ApprovedFixScope>[] = [
      { productIds: ['mobile'] },
      { productClasses: ['smartphone'] },
      { symptomKeys: ['lag'] },
      { ruleIds: ['WIFI-004'] },
      { enabled: false },
      { status: 'documented' as ApprovedFixScope['status'] },
      { reviewExpiresAt: '2020-01-01T00:00:00.000Z' },
    ];
    for (const patch of cases) {
      const fix = { ...wifiFix, ...patch };
      const result = diagnose(ctx(), evidence, { nowIso: NOW, fixes: [fix], checkoutEnabled: true });
      expect(result.paymentEligibility.eligible, JSON.stringify(patch)).toBe(false);
    }
    // Symptom "any" is the only wildcard.
    const anySymptom = diagnose(ctx(), evidence, { nowIso: NOW, fixes: [{ ...wifiFix, symptomKeys: ['any'] }], checkoutEnabled: true });
    expect(anySymptom.paymentEligibility.eligible).toBe(true);
  });

  it('validates context and evidence strictly', () => {
    expect(() => diagnose({ ...ctx(), product: 'go_5g' as unknown as DiagnosticContext['product'] })).toThrow();
    expect(() => diagnose({ ...ctx(), symptom: 'nonsense' as unknown as DiagnosticContext['symptom'] })).toThrow();
    expect(() => diagnose({ ...ctx(), planMbps: -1 })).toThrow();
    expect(() => diagnose({ ...ctx(), planMbps: Number.POSITIVE_INFINITY })).toThrow();
    expect(() => diagnose(ctx(), { ...internet(), scope: 'fixture' as unknown as MeasurementEvidence['scope'] })).toThrow();
    expect(() => diagnose(ctx(), { ...internet(), provenance: 'admin_reviewed' as unknown as MeasurementEvidence['provenance'] })).toThrow();
    expect(() => diagnose(ctx(), internet({ downloadMbps: Number.NaN }))).toThrow();
    expect(() => diagnose(ctx(), internet({}, { bytesDownloaded: 5_000_000, bytesUploaded: 5_000_000, budgetBytes: 2_200_000 }))).toThrow();
    expect(() => diagnose(ctx(), internet({}, { quality: { complete: true, cancelled: false, timedOut: false, flags: new Array(13).fill('x') } }))).toThrow();
  });

  it('does not mutate payment eligibility through direct helper calls', () => {
    const result = diagnose(ctx(), internet({ downloadMbps: 20 }), { nowIso: NOW });
    const again = evaluatePaymentEligibility(ctx(), internet({ downloadMbps: 20 }), result.findings, { nowIso: NOW });
    expect(again.eligible).toBe(false);
    expect(result.paymentEligibility.priceSen).toBe(1990);
    expect(result.priceSen).toBe(1990);
  });
});
