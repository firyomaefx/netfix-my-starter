export type OptimizationOutcome = 'meaningful_improvement' | 'partial_improvement' | 'no_meaningful_improvement' | 'regressed' | 'inconclusive' | 'external_isp_issue' | 'additional_investigation';

export interface BeforeAfterSamples {
  baselineDownloadMbps: number | null;
  postDownloadMbps: number | null;
  baselineUploadMbps: number | null;
  postUploadMbps: number | null;
  baselineLoadedLatencyMs: number | null;
  postLoadedLatencyMs: number | null;
  baselineLatencyVariationMs: number | null;
  postLatencyVariationMs: number | null;
  baselineInterruptions: number | null;
  postInterruptions: number | null;
  comparableTrialCount: number;
}

export interface OutcomePolicy {
  minComparableTrials: number;
  downloadImprovePct: number;
  loadedLatencyImprovePct: number;
  interruptionDecrease: number;
}

export const DEFAULT_OUTCOME_POLICY: Readonly<OutcomePolicy> = Object.freeze({
  minComparableTrials: 3,
  downloadImprovePct: 15,
  loadedLatencyImprovePct: 15,
  interruptionDecrease: 1,
});

export function classifyOptimizationOutcome(samples: BeforeAfterSamples, policy: OutcomePolicy = DEFAULT_OUTCOME_POLICY): OptimizationOutcome {
  if (!Number.isInteger(samples.comparableTrialCount) || samples.comparableTrialCount < policy.minComparableTrials) return 'inconclusive';

  const downloadImproved = samples.baselineDownloadMbps !== null && samples.postDownloadMbps !== null &&
    samples.postDownloadMbps >= samples.baselineDownloadMbps * (1 + policy.downloadImprovePct / 100);
  const latencyImproved = samples.baselineLoadedLatencyMs !== null && samples.postLoadedLatencyMs !== null &&
    samples.postLoadedLatencyMs <= samples.baselineLoadedLatencyMs * (1 - policy.loadedLatencyImprovePct / 100);
  const interruptionsImproved = samples.baselineInterruptions !== null && samples.postInterruptions !== null &&
    samples.postInterruptions <= Math.max(0, samples.baselineInterruptions - policy.interruptionDecrease);

  const downloadRegressed = samples.baselineDownloadMbps !== null && samples.postDownloadMbps !== null &&
    samples.postDownloadMbps < samples.baselineDownloadMbps * 0.85;
  const latencyRegressed = samples.baselineLoadedLatencyMs !== null && samples.postLoadedLatencyMs !== null &&
    samples.postLoadedLatencyMs > samples.baselineLoadedLatencyMs * 1.25;

  if (downloadRegressed || latencyRegressed) return 'regressed';
  if (downloadImproved && latencyImproved) return 'meaningful_improvement';
  if (downloadImproved || latencyImproved || interruptionsImproved) return 'partial_improvement';
  return 'no_meaningful_improvement';
}
