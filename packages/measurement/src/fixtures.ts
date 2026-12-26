import type { MeasurementAdapter, MeasurementResult, ProbeOptions } from './types';
import { MEASUREMENT_ADAPTER_VERSION } from '@netfix/shared';

/**
 * TEST-ONLY synthetic measurement fixtures.
 * Every result carries the `synthetic_fixture_test_only` flag. The rule engine treats it as
 * non-evidence, and the web application never imports this module. Never use in production.
 */
export type SyntheticFixtureOverrides = Omit<Partial<MeasurementResult>, 'metrics' | 'quality'> & {
  metrics?: Partial<MeasurementResult['metrics']>;
  quality?: Partial<MeasurementResult['quality']>;
};

export function createSyntheticFixtureResult(overrides: SyntheticFixtureOverrides = {}): MeasurementResult {
  const metrics = {
    downloadMbps: 100,
    uploadMbps: 20,
    httpRttMs: 12,
    httpVariationMs: 2,
    loadedRttMs: null,
    idleRttSampleCount: 5,
    downloadSampleCount: 1,
    uploadSampleCount: 1,
    ...overrides.metrics,
  };
  return {
    scope: 'authorized-internet',
    provenance: 'browser_reported',
    method: 'http-authorized-v1',
    adapterVersion: MEASUREMENT_ADAPTER_VERSION,
    budgetBytes: 2_200_000,
    bytesDownloaded: 1_050_000,
    bytesUploaded: 1_000_000,
    clientStartedAt: '2026-01-01T00:00:00.000Z',
    clientFinishedAt: '2026-01-01T00:00:05.000Z',
    ...overrides,
    metrics,
    quality: {
      complete: true,
      cancelled: false,
      timedOut: false,
      flags: ['synthetic_fixture_test_only'],
      ...overrides.quality,
    },
  };
}

/** Adapter that returns a fixed synthetic result for unit/integration tests only. */
export function createFixtureAdapter(result: MeasurementResult = createSyntheticFixtureResult()): MeasurementAdapter {
  return {
    scope: result.scope,
    providerId: 'synthetic-fixture-test-only',
    run: async (_options?: ProbeOptions) => result,
  };
}
