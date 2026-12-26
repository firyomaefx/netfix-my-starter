import { HTTP_METER_ADAPTER_VERSION, HTTP_METER_METHOD, type ThroughputConfidence } from '@netfix/shared';
import type { DirectionPlan, MeasurementProfile, StabilityPlan } from './profiles';
import { PING_ALLOWANCE_BYTES, computeThroughputConfidence } from './profiles';
import type {
  MeasurementAdapter,
  MeasurementProgress,
  MeasurementResult,
  MeasurementScope,
  ProbeMetrics,
  ProbeOptions,
  ProbeQuality,
} from './types';

/**
 * Adaptive HTTP meter (http-meter-v2).
 *
 * A ticket is issued by the server for one session and one profile. The ticket carries
 * hard per-direction and per-request limits. The meter plans its samples inside those
 * limits, never starts a request that would exceed them, and reports honest quality:
 * cancelled, timed out, incomplete, budget-limited or inconclusive runs never claim a
 * reliable maximum speed.
 */

export interface MeterTicketEndpoints {
  ping: string;
  download: string;
  upload: string;
}

/** Public ticket shape returned by POST /api/v1/diagnostic-sessions/:id/measurement-tickets. */
export interface MeterTicket {
  id: string;
  /** One-use capability token. Only its hash is stored by the server. */
  token: string;
  scope: MeasurementScope;
  profileId: string;
  profileVersion: string;
  method: typeof HTTP_METER_METHOD;
  adapterVersion: string;
  providerId: string;
  issuedAt: string;
  expiresAt: string;
  limits: {
    downloadBytes: number;
    uploadBytes: number;
    budgetBytes: number;
    pingRequests: number;
    downloadRequests: number;
    uploadRequests: number;
    maxDownloadRequestBytes: number;
    maxUploadRequestBytes: number;
  };
  profile: MeasurementProfile;
  endpoints: MeterTicketEndpoints;
}

export const METER_TICKET_HEADER = 'x-netfix-ticket';

class MeterError extends Error {
  constructor(
    readonly code: string,
    readonly retryable = false,
  ) {
    super(code);
    this.name = 'MeterError';
  }
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] as number;
  return ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

function variation(times: number[]): number {
  if (times.length < 2) return 0;
  const diffs: number[] = [];
  for (let i = 1; i < times.length; i += 1) diffs.push(Math.abs((times[i] as number) - (times[i - 1] as number)));
  return median(diffs);
}

/** Decimal Mbps = bytes * 8 / milliseconds / 1000, rounded to 2 decimals. */
function toMbps(bytes: number, elapsedMs: number): number {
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

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new MeterError('cancelled'));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new MeterError('cancelled'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function nonce(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

interface DirectionResult {
  mbps: number | null;
  samples: number;
  payloadBytes: number;
  elapsedMs: number;
  budgetLimited: boolean;
}

export async function runHttpMeter(ticket: MeterTicket, options: ProbeOptions = {}): Promise<MeasurementResult> {
  if (ticket.method !== HTTP_METER_METHOD) throw new TypeError('Unsupported measurement method');
  const profile = ticket.profile;
  const planLimits = ticket.limits;
  const fetchImpl: typeof fetch = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const now = options.now ?? (() => performance.now());
  const wallNow = options.wallNow ?? (() => new Date());
  const sleep = options.sleep ?? abortableSleep;
  const controller = new AbortController();
  const startedAt = wallNow().toISOString();
  const startMono = now();

  let timedOut = false;
  let externallyCancelled = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, profile.timeoutMs);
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

  const flags = new Set<string>([...profile.flags, 'packet_loss_not_measured']);
  const errors: string[] = [];
  let interruptionCount = 0;
  let bytesDownloaded = 0;
  let bytesUploaded = 0;
  let pingsUsed = 0;
  let downloadRequestsUsed = 0;
  let uploadRequestsUsed = 0;
  const idleRtt: number[] = [];
  const loadedDownloadRtt: number[] = [];
  const loadedUploadRtt: number[] = [];
  let downloadResult: DirectionResult = { mbps: null, samples: 0, payloadBytes: 0, elapsedMs: 0, budgetLimited: false };
  let uploadResult: DirectionResult = { mbps: null, samples: 0, payloadBytes: 0, elapsedMs: 0, budgetLimited: false };
  let stabilityInconclusive = false;
  let stabilityComplete = false;
  let stabilityProbesAttempted = 0;

  const stabilityMode = profile.mode === 'stability' && profile.stability !== null;
  const totalSteps = stabilityMode ? (profile.stability as StabilityPlan).maxProbes : profile.latency.idleSamples + profile.download.samples + profile.upload.samples;
  let completedSteps = 0;

  const emit = (phase: MeasurementProgress['phase'], messageKey: string) => {
    options.onProgress?.({
      phase,
      completed: completedSteps,
      total: totalSteps,
      messageKey,
      bytesUsed: bytesDownloaded + bytesUploaded,
      budgetBytes: planLimits.budgetBytes,
    });
  };

  const recordError = (code: string) => {
    if (!errors.includes(code) && errors.length < 12) errors.push(code);
  };

  const abortError = (): MeterError => new MeterError(timedOut ? 'timed_out' : externallyCancelled || controller.signal.aborted ? 'cancelled' : 'request_failed');

  const guard = () => {
    if (controller.signal.aborted) throw abortError();
  };

  const ping = async (index: number): Promise<number> => {
    guard();
    if (pingsUsed >= planLimits.pingRequests) throw new MeterError('ping_request_limit_reached');
    pingsUsed += 1;
    const started = now();
    let res: Response;
    try {
      res = await fetchImpl(`${ticket.endpoints.ping}?n=${index}&nonce=${nonce()}`, {
        method: 'GET',
        headers: { [METER_TICKET_HEADER]: ticket.token, 'Cache-Control': 'no-cache' },
        cache: 'no-store',
        signal: controller.signal,
      });
    } catch {
      if (controller.signal.aborted) throw abortError();
      throw new MeterError('request_failed', true);
    }
    if (!res.ok) {
      try {
        await res.body?.cancel();
      } catch {
        /* ignore */
      }
      throw new MeterError(`ping_http_${res.status}`, res.status >= 500);
    }
    let body: ArrayBuffer;
    try {
      body = await res.arrayBuffer();
    } catch {
      if (controller.signal.aborted) throw abortError();
      throw new MeterError('ping_read_failed', true);
    }
    const elapsed = Math.max(0, now() - started);
    bytesDownloaded += body.byteLength;
    return elapsed;
  };

  const runLoadedProbes = async (
    isSettled: () => boolean,
    count: number,
    target: number[],
  ): Promise<void> => {
    for (let k = 0; k < count; k += 1) {
      if (isSettled()) break;
      if (k > 0) {
        const interval = Math.max(1, profile.latency.loadedProbeIntervalMs);
        try {
          await sleep(interval, controller.signal);
        } catch {
          return;
        }
      }
      if (isSettled()) break;
      try {
        const rtt = await ping(1000 + k);
        target.push(rtt);
      } catch (error) {
        if (error instanceof MeterError && (error.code === 'timed_out' || error.code === 'cancelled')) return;
        if (error instanceof MeterError) recordError(error.code);
        flags.add('loaded_probe_failed');
        interruptionCount += 1;
        // Do not keep hammering a failing latency probe channel; the throughput sample decides.
        break;
      }
    }
  };

  async function performSample(
    direction: 'download' | 'upload',
    requestedBytes: number,
    probeCount: number,
  ): Promise<{ ok: true; elapsedMs: number } | { ok: false; error: MeterError }> {
    const ticketHeaders = { [METER_TICKET_HEADER]: ticket.token } as const;
    let settled = false;
    let samplePromise: Promise<number>;
    let probesPromise: Promise<void>;
    let sampleStarted = 0;

    if (direction === 'download') {
      const url = `${ticket.endpoints.download}?bytes=${requestedBytes}&nonce=${nonce()}`;
      sampleStarted = now();
      const start = sampleStarted;
      samplePromise = (async () => {
        let res: Response;
        try {
          res = await fetchImpl(url, { method: 'GET', headers: { ...ticketHeaders }, cache: 'no-store', signal: controller.signal });
        } catch {
          if (controller.signal.aborted) throw abortError();
          throw new MeterError('request_failed', true);
        }
        if (!res.ok) {
          try {
            await res.body?.cancel();
          } catch {
            /* ignore */
          }
          throw new MeterError(`download_http_${res.status}`, res.status >= 500);
        }
        let body: ArrayBuffer;
        try {
          body = await res.arrayBuffer();
        } catch {
          if (controller.signal.aborted) throw abortError();
          throw new MeterError('download_read_failed', true);
        }
        const elapsed = Math.max(0.001, now() - start);
        bytesDownloaded += body.byteLength;
        if (body.byteLength !== requestedBytes) throw new MeterError('download_incomplete');
        return elapsed;
      })();
      const settledWatcher = samplePromise.then(
        () => {
          settled = true;
        },
        () => {
          settled = true;
        },
      );
      probesPromise = probeCount > 0 ? runLoadedProbes(() => settled, probeCount, loadedDownloadRtt) : Promise.resolve();
      try {
        const elapsedMs = await samplePromise;
        await probesPromise;
        await settledWatcher;
        return { ok: true, elapsedMs };
      } catch (error) {
        await probesPromise;
        await settledWatcher;
        return { ok: false, error: mapSampleError(error) };
      }
    }

    // Upload: the payload is generated with CSPRNG before timing starts. Every attempt
    // counts as attempted upload bytes for budget purposes, even if the request fails.
    const payload = fillRandom(requestedBytes, options.randomBytes);
    const url = `${ticket.endpoints.upload}?bytes=${requestedBytes}&nonce=${nonce()}`;
    bytesUploaded += requestedBytes;
    sampleStarted = now();
    const start = sampleStarted;
    samplePromise = (async () => {
      let res: Response;
      try {
        res = await fetchImpl(url, {
          method: 'POST',
          headers: { ...ticketHeaders, 'Content-Type': 'application/octet-stream' },
          body: payload,
          cache: 'no-store',
          signal: controller.signal,
        });
      } catch {
        if (controller.signal.aborted) throw abortError();
        throw new MeterError('request_failed', true);
      }
      if (!res.ok) {
        try {
          await res.body?.cancel();
        } catch {
          /* ignore */
        }
        throw new MeterError(`upload_http_${res.status}`, res.status >= 500);
      }
      let json: { bytes?: unknown };
      try {
        json = (await res.json()) as { bytes?: unknown };
      } catch {
        if (controller.signal.aborted) throw abortError();
        throw new MeterError('upload_response_invalid');
      }
      const elapsed = Math.max(0.001, now() - start);
      if (json.bytes !== requestedBytes) throw new MeterError('upload_incomplete');
      return elapsed;
    })();
    const settledWatcher = samplePromise.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );
    probesPromise = probeCount > 0 ? runLoadedProbes(() => settled, probeCount, loadedUploadRtt) : Promise.resolve();
    try {
      const elapsedMs = await samplePromise;
      await probesPromise;
      await settledWatcher;
      return { ok: true, elapsedMs };
    } catch (error) {
      await probesPromise;
      await settledWatcher;
      return { ok: false, error: mapSampleError(error) };
    }
  }

  function mapSampleError(error: unknown): MeterError {
    if (error instanceof MeterError) return error;
    if (controller.signal.aborted) return abortError();
    return new MeterError('request_failed', true);
  }

  async function runDirection(direction: 'download' | 'upload'): Promise<void> {
    const plan: DirectionPlan = direction === 'download' ? profile.download : profile.upload;
    if (plan.samples <= 0 || plan.maxTotalBytes <= 0) return;
    const maxRequests = direction === 'download' ? planLimits.downloadRequests : planLimits.uploadRequests;
    // Download allowance includes the fixed per-ping reserve; subtract it to obtain payload cap.
    const payloadCap =
      direction === 'download'
        ? Math.min(plan.maxTotalBytes, Math.max(0, planLimits.downloadBytes - planLimits.pingRequests * PING_ALLOWANCE_BYTES))
        : Math.min(plan.maxTotalBytes, planLimits.uploadBytes);
    let remaining = Math.max(0, payloadCap - (direction === 'download' ? downloadResult.payloadBytes : uploadResult.payloadBytes));
    let nextBytes = Math.min(plan.initialBytes, plan.maxSampleBytes, remaining);
    let loadedRemaining = profile.latency.loadedSamplesPerDirection;
    let successfulSamples = 0;
    let payloadBytes = 0;
    let elapsedMs = 0;
    let budgetLimited = false;
    let requestsUsed = 0;
    const phaseLabel = direction;

    emit(phaseLabel, `progress.${direction}`);
    for (let i = 0; i < plan.samples; i += 1) {
      guard();
      if (remaining < plan.minSampleBytes) {
        budgetLimited = true;
        break;
      }
      const remainingSamples = plan.samples - i;
      const probesForSample = loadedRemaining > 0 ? Math.ceil(loadedRemaining / remainingSamples) : 0;
      loadedRemaining -= probesForSample;
      // Keep enough budget for the minimum size of every later planned sample so an early
      // adaptive jump cannot starve the final samples.
      const reservedForLater = (plan.samples - i - 1) * plan.minSampleBytes;
      const maxForThisSample = Math.max(plan.minSampleBytes, remaining - reservedForLater);
      const requestedBytes = Math.max(plan.minSampleBytes, Math.min(nextBytes, plan.maxSampleBytes, maxForThisSample, remaining));
      if (requestsUsed >= maxRequests) {
        budgetLimited = true;
        flags.add('request_limit_reached');
        break;
      }
      let attempt = 0;
      let success = false;
      let sampleElapsed = 0;
      let lastError: MeterError | null = null;
      while (attempt <= profile.maxRetriesPerSample) {
        guard();
        if (requestsUsed >= maxRequests || remaining < requestedBytes) {
          budgetLimited = true;
          break;
        }
        // Reserve bytes locally before the request; even a failed or partial attempt consumes budget.
        remaining -= requestedBytes;
        requestsUsed += 1;
        if (direction === 'download') downloadRequestsUsed += 1;
        else uploadRequestsUsed += 1;
        const attemptProbes = attempt === 0 ? probesForSample : 0;
        const outcome = await performSample(direction, requestedBytes, attemptProbes);
        if (outcome.ok) {
          success = true;
          sampleElapsed = outcome.elapsedMs;
          break;
        }
        lastError = outcome.error;
        recordError(outcome.error.code);
        interruptionCount += 1;
        if (!outcome.error.retryable || attempt >= profile.maxRetriesPerSample) break;
        if (outcome.error.code === 'timed_out' || outcome.error.code === 'cancelled') break;
        if (remaining < requestedBytes) {
          budgetLimited = true;
          break;
        }
        flags.add('retry_used');
        attempt += 1;
      }
      if (!success) {
        if (budgetLimited) break;
        throw lastError ?? new MeterError(`${direction}_sample_failed`);
      }
      successfulSamples += 1;
      payloadBytes += requestedBytes;
      elapsedMs += sampleElapsed;
      completedSteps += 1;
      emit(phaseLabel, `progress.${direction}`);
      // Adaptive next size: aim for targetSampleMs at the observed rate, clamped to plan limits.
      const observedBytesPerMs = sampleElapsed > 0 ? requestedBytes / sampleElapsed : plan.maxSampleBytes;
      const adaptive = observedBytesPerMs * plan.targetSampleMs;
      nextBytes = clamp(adaptive, plan.minSampleBytes, plan.maxSampleBytes);
    }
    if (successfulSamples < plan.samples) {
      budgetLimited = true;
      flags.add('budget_exhausted_before_planned_samples');
    }
    const result: DirectionResult = {
      mbps: successfulSamples > 0 && elapsedMs > 0 ? toMbps(payloadBytes, elapsedMs) : null,
      samples: successfulSamples,
      payloadBytes,
      elapsedMs,
      budgetLimited,
    };
    if (direction === 'download') downloadResult = result;
    else uploadResult = result;
  }

  async function runStability(stability: StabilityPlan): Promise<void> {
    const deadline = startMono + stability.durationMs;
    let consecutiveFailures = 0;
    for (let i = 0; i < stability.maxProbes; i += 1) {
      guard();
      if (now() >= deadline) break;
      const visibility = options.getVisibility?.() ?? 'visible';
      if (visibility === 'hidden') {
        stabilityInconclusive = true;
        flags.add('background_or_tab_hidden_inconclusive');
        break;
      }
      emit('stability', `progress.stability.${i + 1}`);
      stabilityProbesAttempted += 1;
      try {
        const rtt = await ping(i + 1);
        idleRtt.push(rtt);
        consecutiveFailures = 0;
        completedSteps += 1;
      } catch (error) {
        if (error instanceof MeterError && (error.code === 'timed_out' || error.code === 'cancelled')) throw error;
        const code = error instanceof MeterError ? error.code : 'request_failed';
        recordError(code);
        flags.add('stability_probe_failed');
        interruptionCount += 1;
        consecutiveFailures += 1;
        if (consecutiveFailures >= 3) break;
      }
      const remainingMs = deadline - now();
      if (i < stability.maxProbes - 1 && remainingMs > 0) {
        try {
          await sleep(Math.min(stability.intervalMs, remainingMs), controller.signal);
        } catch {
          guard();
          break;
        }
      }
    }
    const minimumProbes = Math.min(3, stability.maxProbes);
    stabilityComplete =
      !controller.signal.aborted &&
      !stabilityInconclusive &&
      idleRtt.length >= minimumProbes &&
      interruptionCount === 0;
  }

  try {
    if (stabilityMode) {
      await runStability(profile.stability as StabilityPlan);
      emit('stability', 'progress.stability.done');
    } else {
      emit('ping', 'progress.ping.1');
      for (let i = 0; i < profile.latency.idleSamples; i += 1) {
        guard();
        const rtt = await ping(i + 1);
        idleRtt.push(rtt);
        completedSteps += 1;
        emit('ping', `progress.ping.${i + 1}`);
      }
      await runDirection('download');
      await runDirection('upload');
    }
    emit('done', 'progress.done');
  } catch (error) {
    if (timedOut) {
      flags.add('timed_out');
      recordError('timed_out');
    } else if (externallyCancelled || controller.signal.aborted) {
      flags.add('cancelled');
      recordError('cancelled');
    } else if (error instanceof MeterError) {
      flags.add(error.code);
      recordError(error.code);
    } else {
      flags.add('request_failed');
      recordError('request_failed');
    }
    interruptionCount += 1;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }

  const cancelled = externallyCancelled || flags.has('cancelled');
  const wasTimedOut = timedOut || flags.has('timed_out');
  const complete = stabilityMode
    ? stabilityComplete
    : !cancelled &&
      !wasTimedOut &&
      idleRtt.length === profile.latency.idleSamples &&
      downloadResult.samples === profile.download.samples &&
      uploadResult.samples === profile.upload.samples &&
      !downloadResult.budgetLimited &&
      !uploadResult.budgetLimited &&
      (profile.latency.loadedSamplesPerDirection === 0 ||
        (loadedDownloadRtt.length > 0 && loadedUploadRtt.length > 0));

  if (!complete && !cancelled && !wasTimedOut && !flags.has('incomplete')) flags.add('incomplete');
  if (profile.mode !== 'stability' && profile.latency.loadedSamplesPerDirection === 0) flags.add('loaded_latency_not_measured');

  const loadedAll = [...loadedDownloadRtt, ...loadedUploadRtt];
  const metrics: ProbeMetrics = {
    downloadMbps: downloadResult.mbps,
    uploadMbps: uploadResult.mbps,
    httpRttMs: idleRtt.length > 0 ? round2(median(idleRtt)) : null,
    httpVariationMs: idleRtt.length >= 2 ? round2(variation(idleRtt)) : null,
    loadedRttMs: loadedAll.length > 0 ? round2(median(loadedAll)) : null,
    loadedDownloadRttMs: loadedDownloadRtt.length > 0 ? round2(median(loadedDownloadRtt)) : null,
    loadedUploadRttMs: loadedUploadRtt.length > 0 ? round2(median(loadedUploadRtt)) : null,
    packetLossPercent: null,
    idleRttSampleCount: idleRtt.length,
    loadedRttSampleCount: loadedAll.length,
    downloadSampleCount: downloadResult.samples,
    uploadSampleCount: uploadResult.samples,
  };

  const confidence: ThroughputConfidence = computeThroughputConfidence(profile, {
    complete,
    downloadMbps: metrics.downloadMbps,
    uploadMbps: metrics.uploadMbps,
    downloadSampleCount: metrics.downloadSampleCount,
    uploadSampleCount: metrics.uploadSampleCount,
    bytesDownloaded,
    bytesUploaded,
    flags: [...flags],
  });
  if ((metrics.downloadMbps !== null || metrics.uploadMbps !== null) && confidence !== 'high') {
    flags.add('throughput_estimate_not_max_speed');
  }

  const quality: ProbeQuality = {
    complete,
    cancelled,
    timedOut: wasTimedOut,
    throughputConfidence: confidence,
    inconclusive: stabilityMode ? stabilityInconclusive || !stabilityComplete : false,
    interruptionCount,
    flags: [...flags].slice(0, 12),
  };

  let endpointOrigin: string | undefined;
  try {
    endpointOrigin = new URL(ticket.endpoints.ping).origin;
  } catch {
    endpointOrigin = undefined;
  }

  return {
    scope: ticket.scope,
    provenance: 'browser_reported',
    method: HTTP_METER_METHOD,
    adapterVersion: HTTP_METER_ADAPTER_VERSION,
    metrics,
    quality,
    bytesDownloaded,
    bytesUploaded,
    budgetBytes: planLimits.budgetBytes,
    clientStartedAt: startedAt,
    clientFinishedAt: wallNow().toISOString(),
    elapsedMs: Math.max(0, now() - startMono),
    ticketId: ticket.id,
    profileId: ticket.profileId,
    profileVersion: ticket.profileVersion,
    providerId: ticket.providerId,
    ...(endpointOrigin ? { endpointOrigin } : {}),
    errors,
  };
}

export function createHttpMeterAdapter(ticket: MeterTicket): MeasurementAdapter {
  return {
    scope: ticket.scope,
    providerId: ticket.providerId,
    run: (options) => runHttpMeter(ticket, options),
  };
}

// Keep TypeScript aware that adapter version is part of the result contract.
export const HTTP_METER_VERSION = HTTP_METER_ADAPTER_VERSION;
