import type { ThroughputConfidence } from '@netfix/shared';

export type MeasurementScope = 'local-development' | 'authorized-internet';

export interface ProbeMetrics {
  downloadMbps: number | null;
  uploadMbps: number | null;
  /** Median idle HTTP round-trip time (ms). Not ICMP ping. */
  httpRttMs: number | null;
  /** Median absolute successive difference of idle RTT samples (ms). HTTP-level jitter proxy. */
  httpVariationMs: number | null;
  /** Median HTTP RTT sampled while download or upload load was active (ms). */
  loadedRttMs: number | null;
  /** Median HTTP RTT sampled during download load only (ms). */
  loadedDownloadRttMs?: number | null;
  /** Median HTTP RTT sampled during upload load only (ms). */
  loadedUploadRttMs?: number | null;
  /** Always null for HTTP probes: packet loss is not measured by HTTP timing. */
  packetLossPercent?: number | null;
  idleRttSampleCount: number;
  loadedRttSampleCount?: number;
  downloadSampleCount: number;
  uploadSampleCount: number;
}

export interface ProbeQuality {
  complete: boolean;
  cancelled: boolean;
  timedOut: boolean;
  /** True only when the profile cannot support a reliable throughput estimate. */
  throughputConfidence?: ThroughputConfidence;
  /** Hidden tab / background throttling made a bounded probe inconclusive (not a network fault). */
  inconclusive?: boolean;
  interruptionCount?: number;
  flags: string[];
}

export interface MeasurementProgress {
  phase: 'ping' | 'download' | 'upload' | 'stability' | 'done';
  completed: number;
  total: number;
  /** i18n key the UI maps to a localized message. */
  messageKey: string;
  bytesUsed: number;
  budgetBytes: number;
}

export interface ProbeOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  onProgress?: (progress: MeasurementProgress) => void;
  /** Monotonic millisecond clock for timing; defaults to performance.now(). */
  now?: () => number;
  /** Wall clock used for the recorded ISO timestamps. */
  wallNow?: () => Date;
  /** Optional CSPRNG for the upload payload; defaults to crypto.getRandomValues. */
  randomBytes?: (length: number) => Uint8Array<ArrayBuffer>;
  /** Optional timer used for pacing (loaded probes, stability interval). */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** Optional visibility signal. Hidden tabs during a bounded probe are marked inconclusive. */
  getVisibility?: () => 'visible' | 'hidden' | 'unknown';
}

export interface MeasurementResult {
  scope: MeasurementScope;
  provenance: 'browser_reported';
  method: 'http-loopback-v1' | 'http-authorized-v1' | 'http-meter-v2';
  adapterVersion: string;
  metrics: ProbeMetrics;
  quality: ProbeQuality;
  bytesDownloaded: number;
  bytesUploaded: number;
  budgetBytes: number;
  clientStartedAt: string;
  clientFinishedAt: string;
  /** Monotonic elapsed duration reported by the client (ms). */
  elapsedMs?: number;
  /** Present for ticket-governed http-meter-v2 runs. */
  ticketId?: string;
  profileId?: string;
  profileVersion?: string;
  providerId?: string;
  endpointOrigin?: string;
  /** Stable error codes observed by the client (never secrets or payload content). */
  errors?: string[];
}

export interface MeasurementAdapter {
  readonly scope: MeasurementScope;
  readonly providerId: string;
  run(options?: ProbeOptions): Promise<MeasurementResult>;
}

export interface AuthorizedInternetDescriptor {
  /** Must be explicitly true. A URL alone never authorizes internet measurement. */
  authorized: true;
  providerId: string;
  /** Endpoint origin implementing the documented http-probe-v1 protocol. */
  endpoint: string;
  downloadBytes: number;
  uploadBytes: number;
  pingRequests: number;
  budgetBytes: number;
  timeoutMs: number;
}
