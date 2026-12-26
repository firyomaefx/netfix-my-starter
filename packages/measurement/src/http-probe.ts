import { MEASUREMENT_ADAPTER_VERSION } from '@netfix/shared';
import {
  AUTHORIZED_PROBE_DEFAULTS,
  HARD_BUDGET_CAP_BYTES,
  LOCAL_DEVELOPMENT_BUDGET_BYTES,
  LOCAL_DEVELOPMENT_PROBE,
} from './budgets';
import type {
  AuthorizedInternetDescriptor,
  MeasurementAdapter,
  MeasurementProgress,
  MeasurementResult,
  ProbeMetrics,
  ProbeOptions,
  ProbeQuality,
} from './types';

export interface ProbeConfig {
  scope: 'local-development' | 'authorized-internet';
  method: 'http-loopback-v1' | 'http-authorized-v1';
  providerId: string;
  baseUrl: string;
  pingPath: string;
  downloadPath: string;
  uploadPath: string;
  pingRequests: number;
  downloadBytes: number;
  uploadBytes: number;
  budgetBytes: number;
  timeoutMs: number;
  flags: string[];
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] as number;
  return ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

/** Median absolute successive difference — a simple, consistent HTTP RTT variation summary. */
export function variation(times: number[]): number {
  if (times.length < 2) return 0;
  const diffs: number[] = [];
  for (let i = 1; i < times.length; i += 1) {
    diffs.push(Math.abs((times[i] as number) - (times[i - 1] as number)));
  }
  return median(diffs);
}

/** Decimal Mbps from bytes and elapsed milliseconds: bytes * 8 / ms = kbps, / 1000 = Mbps. */
export function toMbps(bytes: number, elapsedMs: number): number {
  return round2((bytes * 8) / Math.max(elapsedMs, 0.001) / 1000);
}

function fillRandom(length: number, randomBytes?: (n: number) => Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  if (randomBytes) return randomBytes(length);
  const out = new Uint8Array(length);
  for (let offset = 0; offset < length; offset += 65_536) {
    crypto.getRandomValues(out.subarray(offset, Math.min(offset + 65_536, length)));
  }
  return out;
}

function joinUrl(baseUrl: string, path: string): string {
  if (!baseUrl) return path;
  return `${baseUrl.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}

class ProbeRequestError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/**
 * Runs the documented `http-probe-v1` sequence: bounded HTTP round trips, one download sample
 * and one upload sample. Any failure or cancellation returns an incomplete result with honest
 * quality flags instead of fabricated metrics.
 */
export async function runHttpProbe(config: ProbeConfig, options: ProbeOptions = {}): Promise<MeasurementResult> {
  const fetchImpl: typeof fetch = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const now = options.now ?? (() => performance.now());
  const wallNow = options.wallNow ?? (() => new Date());
  const startedAt = wallNow().toISOString();
  const budgetBytes = config.budgetBytes;

  const controller = new AbortController();
  let timedOut = false;
  let externallyCancelled = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, config.timeoutMs);
  const onExternalAbort = () => {
    externallyCancelled = true;
    controller.abort();
  };
  if (options.signal) {
    if (options.signal.aborted) {
      externallyCancelled = true;
      controller.abort();
    } else {
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const rttSamples: number[] = [];
  let bytesDownloaded = 0;
  let bytesUploaded = 0;
  let downloadMbps: number | null = null;
  let uploadMbps: number | null = null;
  let downloadSamples = 0;
  let uploadSamples = 0;
  let downloadDone = false;
  let uploadDone = false;
  const failureFlags: string[] = [];
  let completed = 0;
  const totalSteps = config.pingRequests + 2;

  const emit = (phase: MeasurementProgress['phase'], messageKey: string) => {
    options.onProgress?.({
      phase,
      completed,
      total: totalSteps,
      messageKey,
      bytesUsed: bytesDownloaded + bytesUploaded,
      budgetBytes,
    });
  };

  const guardAbort = () => {
    if (controller.signal.aborted) {
      throw new ProbeRequestError(timedOut ? 'timed_out' : 'cancelled');
    }
  };

  try {
    // 1. Idle HTTP round trips.
    for (let i = 0; i < config.pingRequests; i += 1) {
      guardAbort();
      emit('ping', `progress.ping.${i + 1}`);
      const url = `${joinUrl(config.baseUrl, config.pingPath)}?n=${i + 1}&nonce=${Math.random().toString(36).slice(2, 10)}`;
      const start = now();
      const res = await fetchImpl(url, { cache: 'no-store', signal: controller.signal });
      if (!res.ok) throw new ProbeRequestError(`ping_http_${res.status}`);
      const body = await res.arrayBuffer();
      const elapsed = now() - start;
      bytesDownloaded += body.byteLength;
      rttSamples.push(elapsed);
      completed += 1;
    }

    // 2. Single bounded download sample.
    guardAbort();
    emit('download', 'progress.download');
    {
      const url = `${joinUrl(config.baseUrl, config.downloadPath)}?bytes=${config.downloadBytes}&nonce=${Math.random().toString(36).slice(2, 10)}`;
      const start = now();
      const res = await fetchImpl(url, { cache: 'no-store', signal: controller.signal });
      if (!res.ok) throw new ProbeRequestError(`download_http_${res.status}`);
      const body = await res.arrayBuffer();
      const elapsed = now() - start;
      if (body.byteLength !== config.downloadBytes) throw new ProbeRequestError('download_incomplete');
      bytesDownloaded += body.byteLength;
      downloadMbps = toMbps(body.byteLength, elapsed);
      downloadSamples = 1;
      downloadDone = true;
      completed += 1;
    }

    // 3. Single bounded upload sample.
    guardAbort();
    emit('upload', 'progress.upload');
    {
      const payload = fillRandom(config.uploadBytes, options.randomBytes);
      const start = now();
      const res = await fetchImpl(joinUrl(config.baseUrl, config.uploadPath), {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: payload,
        cache: 'no-store',
        signal: controller.signal,
      });
      const elapsed = now() - start;
      if (!res.ok) throw new ProbeRequestError(`upload_http_${res.status}`);
      const json = (await res.json()) as { bytes?: unknown };
      if (json.bytes !== config.uploadBytes) throw new ProbeRequestError('upload_incomplete');
      bytesUploaded += config.uploadBytes;
      uploadMbps = toMbps(config.uploadBytes, elapsed);
      uploadSamples = 1;
      uploadDone = true;
      completed += 1;
    }

    emit('done', 'progress.done');
  } catch (error) {
    if (timedOut) failureFlags.push('timed_out');
    else if (externallyCancelled || (error instanceof ProbeRequestError && error.code === 'cancelled')) failureFlags.push('cancelled');
    else if (error instanceof ProbeRequestError) failureFlags.push(error.code);
    else failureFlags.push('request_failed');
    if (downloadDone === false && downloadMbps !== null) downloadMbps = null;
    if (uploadDone === false && uploadMbps !== null) uploadMbps = null;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }

  const complete =
    rttSamples.length === config.pingRequests && downloadDone && uploadDone && failureFlags.length === 0 && !controller.signal.aborted;

  const metrics: ProbeMetrics = {
    downloadMbps,
    uploadMbps,
    httpRttMs: rttSamples.length > 0 ? round2(median(rttSamples)) : null,
    httpVariationMs: rttSamples.length >= 2 ? round2(variation(rttSamples)) : null,
    loadedRttMs: null,
    idleRttSampleCount: rttSamples.length,
    downloadSampleCount: downloadSamples,
    uploadSampleCount: uploadSamples,
  };

  // Scope labels always travel with the result, including incomplete and cancelled runs.
  const flags = [...config.flags, ...failureFlags];
  const quality: ProbeQuality = {
    complete,
    cancelled: externallyCancelled || failureFlags.includes('cancelled'),
    timedOut: timedOut || failureFlags.includes('timed_out'),
    flags: [...new Set(flags)],
  };

  return {
    scope: config.scope,
    provenance: 'browser_reported',
    method: config.method,
    adapterVersion: MEASUREMENT_ADAPTER_VERSION,
    metrics,
    quality,
    bytesDownloaded,
    bytesUploaded,
    budgetBytes,
    clientStartedAt: startedAt,
    clientFinishedAt: wallNow().toISOString(),
  };
}

/**
 * Local-development probe. It exercises real HTTP bytes against the loopback dev server only;
 * results are explicitly labelled local host measurements and can never back a diagnosis or payment.
 */
export function createLocalDevelopmentAdapter(baseUrl = ''): MeasurementAdapter {
  const config: ProbeConfig = {
    scope: LOCAL_DEVELOPMENT_PROBE.scope,
    method: LOCAL_DEVELOPMENT_PROBE.method,
    providerId: LOCAL_DEVELOPMENT_PROBE.providerId,
    baseUrl,
    pingPath: LOCAL_DEVELOPMENT_PROBE.pingPath,
    downloadPath: LOCAL_DEVELOPMENT_PROBE.downloadPath,
    uploadPath: LOCAL_DEVELOPMENT_PROBE.uploadPath,
    pingRequests: LOCAL_DEVELOPMENT_PROBE.pingRequests,
    downloadBytes: LOCAL_DEVELOPMENT_PROBE.downloadBytes,
    uploadBytes: LOCAL_DEVELOPMENT_PROBE.uploadBytes,
    budgetBytes: LOCAL_DEVELOPMENT_BUDGET_BYTES,
    timeoutMs: LOCAL_DEVELOPMENT_PROBE.timeoutMs,
    flags: [
      'local_host_only',
      'not_internet_performance',
      'single_sample_throughput',
      'packet_loss_not_measured',
      'loaded_latency_not_measured',
    ],
  };
  return {
    scope: 'local-development',
    providerId: 'local-development',
    run: (options) => runHttpProbe(config, options),
  };
}

function validateAuthorizedDescriptor(descriptor: AuthorizedInternetDescriptor, allowInsecureLoopback: boolean): URL {
  if (descriptor.authorized !== true) throw new TypeError('Internet measurement endpoint is not authorized');
  if (!descriptor.providerId || descriptor.providerId.length > 60) throw new TypeError('providerId is required');
  let url: URL;
  try {
    url = new URL(descriptor.endpoint);
  } catch {
    throw new TypeError('Invalid measurement endpoint URL');
  }
  const loopback = url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]';
  if (url.protocol !== 'https:' && !(allowInsecureLoopback && loopback && url.protocol === 'http:')) {
    throw new TypeError('Authorized measurement endpoint must use https');
  }
  if (url.username || url.password) throw new TypeError('Measurement endpoint must not contain credentials');
  if (!Number.isInteger(descriptor.downloadBytes) || descriptor.downloadBytes < 1 || !Number.isInteger(descriptor.uploadBytes) || descriptor.uploadBytes < 1) {
    throw new TypeError('Invalid probe sizes');
  }
  if (!Number.isInteger(descriptor.pingRequests) || descriptor.pingRequests < 1 || descriptor.pingRequests > 20) throw new TypeError('Invalid ping count');
  const payloadTotal = descriptor.downloadBytes + descriptor.uploadBytes + 64 * 1024;
  if (!Number.isInteger(descriptor.budgetBytes) || descriptor.budgetBytes < payloadTotal || descriptor.budgetBytes > HARD_BUDGET_CAP_BYTES) {
    throw new TypeError('Invalid measurement budget');
  }
  return url;
}

/**
 * Dormant internet adapter for a future, independently verified and authorized http-probe-v1
 * endpoint. The server never advertises an authorized endpoint in Phase 1, so the UI will not
 * call this until an owner-approved measurement service is configured and verified.
 */
export function createAuthorizedInternetAdapter(
  descriptor: AuthorizedInternetDescriptor,
  opts: { allowInsecureLoopbackForTests?: boolean } = {},
): MeasurementAdapter {
  const url = validateAuthorizedDescriptor(descriptor, opts.allowInsecureLoopbackForTests === true);
  const config: ProbeConfig = {
    scope: AUTHORIZED_PROBE_DEFAULTS.scope,
    method: AUTHORIZED_PROBE_DEFAULTS.method,
    providerId: descriptor.providerId,
    baseUrl: url.origin + url.pathname.replace(/\/+$/, ''),
    pingPath: AUTHORIZED_PROBE_DEFAULTS.pingPath,
    downloadPath: AUTHORIZED_PROBE_DEFAULTS.downloadPath,
    uploadPath: AUTHORIZED_PROBE_DEFAULTS.uploadPath,
    pingRequests: descriptor.pingRequests,
    downloadBytes: descriptor.downloadBytes,
    uploadBytes: descriptor.uploadBytes,
    budgetBytes: descriptor.budgetBytes,
    timeoutMs: descriptor.timeoutMs,
    flags: ['single_sample_throughput', 'packet_loss_not_measured', 'loaded_latency_not_measured'],
  };
  return {
    scope: 'authorized-internet',
    providerId: descriptor.providerId,
    run: (options) => runHttpProbe(config, options),
  };
}

export function summarizeBudgetUse(result: Pick<MeasurementResult, 'bytesDownloaded' | 'bytesUploaded' | 'budgetBytes'>): {
  usedBytes: number;
  budgetBytes: number;
  ratio: number;
  withinBudget: boolean;
} {
  const usedBytes = result.bytesDownloaded + result.bytesUploaded;
  return {
    usedBytes,
    budgetBytes: result.budgetBytes,
    ratio: result.budgetBytes > 0 ? usedBytes / result.budgetBytes : 0,
    withinBudget: result.budgetBytes > 0 && usedBytes <= result.budgetBytes,
  };
}
