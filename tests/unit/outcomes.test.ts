import { describe, expect, it } from 'vitest';
import { classifyOptimizationOutcome } from '@netfix/rules';

describe('before-and-after outcome classification', () => {
  const base = {
    baselineDownloadMbps: 100,
    postDownloadMbps: 120,
    baselineUploadMbps: 20,
    postUploadMbps: 21,
    baselineLoadedLatencyMs: 100,
    postLoadedLatencyMs: 80,
    baselineLatencyVariationMs: 10,
    postLatencyVariationMs: 8,
    baselineInterruptions: 3,
    postInterruptions: 1,
    comparableTrialCount: 3,
  };

  it('requires enough comparable trials', () => {
    expect(classifyOptimizationOutcome({ ...base, comparableTrialCount: 1 })).toBe('inconclusive');
  });

  it('separates meaningful improvement, partial and regression', () => {
    expect(classifyOptimizationOutcome(base)).toBe('meaningful_improvement');
    expect(classifyOptimizationOutcome({ ...base, postLoadedLatencyMs: 95 })).toBe('partial_improvement');
    expect(classifyOptimizationOutcome({ ...base, postDownloadMbps: 70, postLoadedLatencyMs: 130 })).toBe('regressed');
  });
});
