export type MeasurementScope = 'local-development' | 'authorized-internet';

export interface ProbeMetrics {
  downloadMbps: number | null;
  uploadMbps: number | null;
  httpRttMs: number | null;
  httpVariationMs: number | null;
  loadedRttMs: number | null;
  idleRttSampleCount: number;
  downloadSampleCount: number;
  uploadSampleCount: number;
}

export interface ProbeQuality {
  complete: boolean;
  cancelled: boolean;
  timedOut: boolean;
  flags: string[];
}

export interface MeasurementProgress {
  phase: 'ping' | 'download' | 'upload' | 'done';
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
}

export interface MeasurementResult {
  scope: MeasurementScope;
  provenance: 'browser_reported';
  method: 'http-loopback-v1' | 'http-authorized-v1';
  adapterVersion: string;
  metrics: ProbeMetrics;
  quality: ProbeQuality;
  bytesDownloaded: number;
  bytesUploaded: number;
  budgetBytes: number;
  clientStartedAt: string;
  clientFinishedAt: string;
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
