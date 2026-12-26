import {
  HTTP_METER_ADAPTER_VERSION,
  HTTP_METER_METHOD,
  MEASUREMENT_PROFILE_IDS,
  type MeasurementProfileId,
  type ThroughputConfidence,
} from '@netfix/shared';

/**
 * Versioned engineering test profiles from master spec section 5.2.
 *
 * All byte sizes are decimal (1 MB = 1,000,000 bytes). These are tunable engineering
 * targets, not promises about accuracy, coverage or customer data use. Every profile is
 * subject to a server-enforced ticket budget: `download.maxTotalBytes` is download
 * payload, `upload.maxTotalBytes` is upload payload, and ping responses get a small fixed
 * allowance (`PING_ALLOWANCE_BYTES` per ping). A ticket never exceeds these limits even if
 * a client asks for more.
 */
export const PING_ALLOWANCE_BYTES = 256;

const MB = 1_000_000;
const KB = 1_000;

export type MeasurementMode = 'throughput' | 'gaming' | 'stability';

export interface DirectionPlan {
  /** Planned number of throughput samples. 0 disables this direction. */
  samples: number;
  initialBytes: number;
  minSampleBytes: number;
  maxSampleBytes: number;
  /** Hard cap on payload bytes in this direction (excluding ping responses). */
  maxTotalBytes: number;
  /** Adaptive sizing aims for a sample around this duration. */
  targetSampleMs: number;
}

export interface LatencyPlan {
  idleSamples: number;
  /** Loaded latency probes per direction (download and upload separately). 0 = not measured. */
  loadedSamplesPerDirection: number;
  /** Delay before each concurrent loaded probe while a throughput sample runs. */
  loadedProbeIntervalMs: number;
}

export interface StabilityPlan {
  /** Bounded foreground duration. The runner never schedules background transfers. */
  durationMs: number;
  intervalMs: number;
  maxProbes: number;
}

export interface MeasurementProfile {
  id: MeasurementProfileId;
  version: string;
  mode: MeasurementMode;
  titleKey: string;
  descriptionKey: string;
  /** "explicit" requires an explicit per-test consent flag in the ticket request. */
  consent: 'standard' | 'explicit';
  meteredWarning: boolean;
  /** Spec table lower bound, planned target and upper bound (display/documentation bytes). */
  minBytes: number;
  targetBytes: number;
  maxBytes: number;
  /** Overall client run timeout in milliseconds. */
  timeoutMs: number;
  latency: LatencyPlan;
  download: DirectionPlan;
  upload: DirectionPlan;
  stability: StabilityPlan | null;
  maxRetriesPerSample: number;
  /** Highest throughput confidence this budget can ever support. */
  maxConfidence: ThroughputConfidence;
  flags: readonly string[];
}

function profile(p: MeasurementProfile): MeasurementProfile {
  return Object.freeze(p);
}

const dir = (d: DirectionPlan): DirectionPlan => Object.freeze(d);
const lat = (l: LatencyPlan): LatencyPlan => Object.freeze(l);

export const MEASUREMENT_PROFILES: Readonly<Record<MeasurementProfileId, MeasurementProfile>> = Object.freeze({
  mobile_quick_health: profile({
    id: 'mobile_quick_health',
    version: '1.0.0',
    mode: 'throughput',
    titleKey: 'profile.mobileQuick.title',
    descriptionKey: 'profile.mobileQuick.description',
    consent: 'standard',
    meteredWarning: true,
    minBytes: 2 * MB,
    targetBytes: 3 * MB,
    maxBytes: 5 * MB,
    timeoutMs: 45_000,
    latency: lat({ idleSamples: 5, loadedSamplesPerDirection: 0, loadedProbeIntervalMs: 25 }),
    download: dir({ samples: 2, initialBytes: 512 * KB, minSampleBytes: 256 * KB, maxSampleBytes: 2 * MB, maxTotalBytes: 3 * MB, targetSampleMs: 1_200 }),
    upload: dir({ samples: 2, initialBytes: 256 * KB, minSampleBytes: 128 * KB, maxSampleBytes: 1 * MB, maxTotalBytes: 1_250 * KB, targetSampleMs: 1_200 }),
    stability: null,
    maxRetriesPerSample: 1,
    maxConfidence: 'low',
    flags: ['screening_budget_only'],
  }),
  mobile_free_diagnosis: profile({
    id: 'mobile_free_diagnosis',
    version: '1.0.0',
    mode: 'throughput',
    titleKey: 'profile.mobileFree.title',
    descriptionKey: 'profile.mobileFree.description',
    consent: 'standard',
    meteredWarning: true,
    minBytes: 10 * MB,
    targetBytes: 12 * MB,
    maxBytes: 20 * MB,
    timeoutMs: 60_000,
    latency: lat({ idleSamples: 8, loadedSamplesPerDirection: 6, loadedProbeIntervalMs: 25 }),
    download: dir({ samples: 4, initialBytes: 1 * MB, minSampleBytes: 256 * KB, maxSampleBytes: 5 * MB, maxTotalBytes: 11 * MB, targetSampleMs: 1_500 }),
    upload: dir({ samples: 4, initialBytes: 512 * KB, minSampleBytes: 256 * KB, maxSampleBytes: 3_500 * KB, maxTotalBytes: 7 * MB, targetSampleMs: 1_500 }),
    stability: null,
    maxRetriesPerSample: 1,
    maxConfidence: 'medium',
    flags: [],
  }),
  mobile_advanced_diagnosis: profile({
    id: 'mobile_advanced_diagnosis',
    version: '1.0.0',
    mode: 'throughput',
    titleKey: 'profile.mobileAdvanced.title',
    descriptionKey: 'profile.mobileAdvanced.description',
    consent: 'explicit',
    meteredWarning: true,
    minBytes: 50 * MB,
    targetBytes: 60 * MB,
    maxBytes: 100 * MB,
    timeoutMs: 120_000,
    latency: lat({ idleSamples: 10, loadedSamplesPerDirection: 8, loadedProbeIntervalMs: 25 }),
    download: dir({ samples: 6, initialBytes: 2 * MB, minSampleBytes: 1 * MB, maxSampleBytes: 20 * MB, maxTotalBytes: 55 * MB, targetSampleMs: 2_500 }),
    upload: dir({ samples: 6, initialBytes: 1 * MB, minSampleBytes: 512 * KB, maxSampleBytes: 12 * MB, maxTotalBytes: 35 * MB, targetSampleMs: 2_500 }),
    stability: null,
    maxRetriesPerSample: 1,
    maxConfidence: 'high',
    flags: [],
  }),
  mobile_full_5g: profile({
    id: 'mobile_full_5g',
    version: '1.0.0',
    mode: 'throughput',
    titleKey: 'profile.mobileFull5g.title',
    descriptionKey: 'profile.mobileFull5g.description',
    consent: 'explicit',
    meteredWarning: true,
    minBytes: 100 * MB,
    targetBytes: 150 * MB,
    maxBytes: 300 * MB,
    timeoutMs: 180_000,
    latency: lat({ idleSamples: 12, loadedSamplesPerDirection: 10, loadedProbeIntervalMs: 25 }),
    download: dir({ samples: 8, initialBytes: 4 * MB, minSampleBytes: 2 * MB, maxSampleBytes: 60 * MB, maxTotalBytes: 180 * MB, targetSampleMs: 3_000 }),
    upload: dir({ samples: 8, initialBytes: 2 * MB, minSampleBytes: 1 * MB, maxSampleBytes: 30 * MB, maxTotalBytes: 100 * MB, targetSampleMs: 3_000 }),
    stability: null,
    maxRetriesPerSample: 1,
    maxConfidence: 'high',
    flags: [],
  }),
  home_wifi: profile({
    id: 'home_wifi',
    version: '1.0.0',
    mode: 'throughput',
    titleKey: 'profile.homeWifi.title',
    descriptionKey: 'profile.homeWifi.description',
    consent: 'explicit',
    meteredWarning: true,
    minBytes: 50 * MB,
    targetBytes: 60 * MB,
    maxBytes: 200 * MB,
    timeoutMs: 150_000,
    latency: lat({ idleSamples: 10, loadedSamplesPerDirection: 8, loadedProbeIntervalMs: 25 }),
    download: dir({ samples: 6, initialBytes: 2 * MB, minSampleBytes: 1 * MB, maxSampleBytes: 30 * MB, maxTotalBytes: 100 * MB, targetSampleMs: 3_000 }),
    upload: dir({ samples: 6, initialBytes: 1 * MB, minSampleBytes: 512 * KB, maxSampleBytes: 15 * MB, maxTotalBytes: 60 * MB, targetSampleMs: 3_000 }),
    stability: null,
    maxRetriesPerSample: 1,
    maxConfidence: 'high',
    flags: [],
  }),
  broadband_4g5g: profile({
    id: 'broadband_4g5g',
    version: '1.0.0',
    mode: 'throughput',
    titleKey: 'profile.broadband.title',
    descriptionKey: 'profile.broadband.description',
    consent: 'explicit',
    meteredWarning: true,
    minBytes: 50 * MB,
    targetBytes: 60 * MB,
    maxBytes: 200 * MB,
    timeoutMs: 150_000,
    latency: lat({ idleSamples: 10, loadedSamplesPerDirection: 8, loadedProbeIntervalMs: 25 }),
    download: dir({ samples: 6, initialBytes: 1_500 * KB, minSampleBytes: 512 * KB, maxSampleBytes: 25 * MB, maxTotalBytes: 100 * MB, targetSampleMs: 3_000 }),
    upload: dir({ samples: 6, initialBytes: 768 * KB, minSampleBytes: 384 * KB, maxSampleBytes: 12 * MB, maxTotalBytes: 50 * MB, targetSampleMs: 3_000 }),
    stability: null,
    maxRetriesPerSample: 1,
    maxConfidence: 'high',
    flags: [],
  }),
  gaming_latency: profile({
    id: 'gaming_latency',
    version: '1.0.0',
    mode: 'gaming',
    titleKey: 'profile.gamingLatency.title',
    descriptionKey: 'profile.gamingLatency.description',
    consent: 'standard',
    meteredWarning: true,
    minBytes: 8 * MB,
    targetBytes: 10 * MB,
    maxBytes: 15 * MB,
    timeoutMs: 60_000,
    latency: lat({ idleSamples: 12, loadedSamplesPerDirection: 10, loadedProbeIntervalMs: 25 }),
    download: dir({ samples: 3, initialBytes: 512 * KB, minSampleBytes: 256 * KB, maxSampleBytes: 4 * MB, maxTotalBytes: 8 * MB, targetSampleMs: 1_500 }),
    upload: dir({ samples: 2, initialBytes: 384 * KB, minSampleBytes: 128 * KB, maxSampleBytes: 2 * MB, maxTotalBytes: 4 * MB, targetSampleMs: 1_500 }),
    stability: null,
    maxRetriesPerSample: 1,
    maxConfidence: 'medium',
    flags: ['gaming_endpoint_latency_proxy_only', 'not_in_game_latency'],
  }),
  stability_short: profile({
    id: 'stability_short',
    version: '1.0.0',
    mode: 'stability',
    titleKey: 'profile.stabilityShort.title',
    descriptionKey: 'profile.stabilityShort.description',
    consent: 'standard',
    meteredWarning: true,
    minBytes: 1 * MB,
    targetBytes: 2 * MB,
    maxBytes: 5 * MB,
    timeoutMs: 180_000,
    latency: lat({ idleSamples: 0, loadedSamplesPerDirection: 0, loadedProbeIntervalMs: 0 }),
    download: dir({ samples: 0, initialBytes: 0, minSampleBytes: 0, maxSampleBytes: 0, maxTotalBytes: 0, targetSampleMs: 0 }),
    upload: dir({ samples: 0, initialBytes: 0, minSampleBytes: 0, maxSampleBytes: 0, maxTotalBytes: 0, targetSampleMs: 0 }),
    stability: Object.freeze({ durationMs: 120_000, intervalMs: 1_000, maxProbes: 120 }),
    maxRetriesPerSample: 0,
    maxConfidence: 'none',
    flags: ['foreground_probe_only', 'brief_probe_not_continuous_monitoring'],
  }),
});

export const PROFILE_IDS = MEASUREMENT_PROFILE_IDS;

export function getMeasurementProfile(id: string): MeasurementProfile | null {
  if (!(MEASUREMENT_PROFILE_IDS as readonly string[]).includes(id)) return null;
  return MEASUREMENT_PROFILES[id as MeasurementProfileId];
}

/** Hard server-side request allowance for a profile. */
export function maxPingRequests(profile: MeasurementProfile): number {
  if (profile.mode === 'stability' && profile.stability) return profile.stability.maxProbes;
  return profile.latency.idleSamples + 2 * profile.latency.loadedSamplesPerDirection;
}

export interface TicketLimits {
  downloadBytes: number;
  uploadBytes: number;
  budgetBytes: number;
  pingRequests: number;
  downloadRequests: number;
  uploadRequests: number;
  maxDownloadRequestBytes: number;
  maxUploadRequestBytes: number;
}

/**
 * Snapshot of every hard limit enforced for one ticket. Download includes download payload
 * plus a fixed per-ping allowance; upload is upload payload only.
 */
export function buildTicketLimits(profile: MeasurementProfile): TicketLimits {
  const pingRequests = maxPingRequests(profile);
  const pingAllowance = pingRequests * PING_ALLOWANCE_BYTES;
  const downloadBytes = profile.download.maxTotalBytes + pingAllowance;
  const uploadBytes = profile.upload.maxTotalBytes;
  const hasDownload = profile.download.samples > 0 && profile.download.maxTotalBytes > 0;
  const hasUpload = profile.upload.samples > 0 && profile.upload.maxTotalBytes > 0;
  // Stability probes only fetch tiny JSON responses (~30 KB worst case for the default
  // plan). The authorized budget is the profile's spec-range floor (1 MB), so the user is
  // shown a truthful upper bound; actual consumption is reported separately and stays tiny.
  const budgetBytes =
    profile.mode === 'stability' ? Math.max(downloadBytes + uploadBytes, Math.min(profile.minBytes, profile.maxBytes)) : downloadBytes + uploadBytes;
  return Object.freeze({
    downloadBytes,
    uploadBytes,
    budgetBytes,
    pingRequests,
    downloadRequests: hasDownload ? profile.download.samples * (1 + profile.maxRetriesPerSample) + 1 : 0,
    uploadRequests: hasUpload ? profile.upload.samples * (1 + profile.maxRetriesPerSample) + 1 : 0,
    maxDownloadRequestBytes: hasDownload ? profile.download.maxSampleBytes : 0,
    maxUploadRequestBytes: hasUpload ? profile.upload.maxSampleBytes : 0,
  });
}

/** Ticket validity: comfortably longer than the profile's client-side timeout. */
export function ticketTtlMs(profile: MeasurementProfile): number {
  return Math.min(600_000, Math.max(180_000, profile.timeoutMs + 60_000));
}

export const METER_PROTOCOL = Object.freeze({
  method: HTTP_METER_METHOD,
  adapterVersion: HTTP_METER_ADAPTER_VERSION,
});

export interface PublicProfileSummary {
  id: MeasurementProfileId;
  version: string;
  mode: MeasurementMode;
  titleKey: string;
  descriptionKey: string;
  consent: 'standard' | 'explicit';
  meteredWarning: boolean;
  minBytes: number;
  targetBytes: number;
  maxBytes: number;
  timeoutMs: number;
  maxConfidence: ThroughputConfidence;
}

export function publicProfileSummary(profile: MeasurementProfile): PublicProfileSummary {
  return {
    id: profile.id,
    version: profile.version,
    mode: profile.mode,
    titleKey: profile.titleKey,
    descriptionKey: profile.descriptionKey,
    consent: profile.consent,
    meteredWarning: profile.meteredWarning,
    minBytes: profile.minBytes,
    targetBytes: profile.targetBytes,
    maxBytes: profile.maxBytes,
    timeoutMs: profile.timeoutMs,
    maxConfidence: profile.maxConfidence,
  };
}

export function publicProfileSummaries(): PublicProfileSummary[] {
  return MEASUREMENT_PROFILE_IDS.map((id) => publicProfileSummary(MEASUREMENT_PROFILES[id]));
}

export interface ConfidenceObservation {
  complete: boolean;
  downloadMbps: number | null;
  uploadMbps: number | null;
  downloadSampleCount: number;
  uploadSampleCount: number;
  bytesDownloaded: number;
  bytesUploaded: number;
  flags: readonly string[];
}

const CONFIDENCE_RANK: Record<ThroughputConfidence, number> = { none: 0, low: 1, medium: 2, high: 3 };
const RANK_CONFIDENCE: ThroughputConfidence[] = ['none', 'low', 'medium', 'high'];

function directionScore(
  samples: number,
  bytes: number,
  mbps: number | null,
  budgetLimited: boolean,
): ThroughputConfidence {
  if (mbps === null || samples < 1) return 'none';
  // Small totals or a capped run cannot claim a high-confidence throughput estimate.
  if (samples < 2 || bytes < 1_000_000 || budgetLimited) return 'low';
  if (samples >= 3 && bytes >= 8_000_000) return 'high';
  return 'medium';
}

/**
 * Derives a conservative confidence label from what was actually transferred.
 * Server code recomputes this; clients cannot raise their own confidence label.
 */
export function computeThroughputConfidence(profile: MeasurementProfile, obs: ConfidenceObservation): ThroughputConfidence {
  if (profile.maxConfidence === 'none') return 'none';
  if (obs.downloadMbps === null && obs.uploadMbps === null) return 'none';
  const budgetLimited =
    obs.flags.includes('budget_exhausted_before_planned_samples') || obs.flags.includes('budget_limited');
  let rank: number;
  if (obs.downloadMbps === null || obs.uploadMbps === null) {
    // Partial throughput is only a low-confidence observation.
    rank = 1;
  } else {
    const down = directionScore(obs.downloadSampleCount, obs.bytesDownloaded, obs.downloadMbps, budgetLimited);
    const up = directionScore(obs.uploadSampleCount, obs.bytesUploaded, obs.uploadMbps, budgetLimited);
    rank = Math.min(CONFIDENCE_RANK[down], CONFIDENCE_RANK[up], CONFIDENCE_RANK[profile.maxConfidence]);
  }
  if (!obs.complete) rank = Math.min(rank, 1);
  rank = Math.min(rank, CONFIDENCE_RANK[profile.maxConfidence]);
  return RANK_CONFIDENCE[rank] as ThroughputConfidence;
}

/** Static sanity checks used by tests and at module load via validateProfiles(). */
export function validateProfiles(): string[] {
  const problems: string[] = [];
  for (const id of MEASUREMENT_PROFILE_IDS) {
    const p = MEASUREMENT_PROFILES[id];
    if (!p) {
      problems.push(`${id}: missing`);
      continue;
    }
    const limits = buildTicketLimits(p);
    if (limits.budgetBytes > p.maxBytes) problems.push(`${id}: ticket budget ${limits.budgetBytes} exceeds maxBytes ${p.maxBytes}`);
    if (limits.budgetBytes <= 0) problems.push(`${id}: empty ticket budget`);
    for (const [name, d] of [['download', p.download], ['upload', p.upload]] as const) {
      if (d.samples > 0) {
        if (d.minSampleBytes < 1 || d.initialBytes < d.minSampleBytes || d.initialBytes > d.maxSampleBytes) {
          problems.push(`${id}.${name}: sample sizes are inconsistent`);
        }
        if (d.maxTotalBytes < d.minSampleBytes * d.samples) {
          problems.push(`${id}.${name}: budget cannot cover the planned minimum samples`);
        }
        if (d.maxTotalBytes > 0 && d.maxSampleBytes > p.maxBytes) problems.push(`${id}.${name}: sample cap exceeds profile`);
      } else if (d.maxTotalBytes !== 0) {
        problems.push(`${id}.${name}: disabled direction must have zero maxTotalBytes`);
      }
    }
    const expectedPings =
      p.mode === 'stability'
        ? (p.stability?.maxProbes ?? -1)
        : p.latency.idleSamples + 2 * p.latency.loadedSamplesPerDirection;
    if (limits.pingRequests !== maxPingRequests(p) || expectedPings !== maxPingRequests(p)) problems.push(`${id}: ping allowance mismatch`);
    if (p.mode === 'stability' && !p.stability) problems.push(`${id}: stability plan missing`);
    if (p.mode !== 'stability' && (p.download.samples < 1 || p.upload.samples < 1)) problems.push(`${id}: throughput profile needs both directions`);
  }
  return problems;
}
