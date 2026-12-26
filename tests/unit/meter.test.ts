import { describe, expect, it } from 'vitest';
import {
  HTTP_METER_ADAPTER_VERSION,
  HTTP_METER_METHOD,
  MEASUREMENT_PROFILE_IDS,
  type MeasurementProfileId,
} from '@netfix/shared';
import {
  PING_ALLOWANCE_BYTES,
  buildTicketLimits,
  computeThroughputConfidence,
  getMeasurementProfile,
  maxPingRequests,
  MEASUREMENT_PROFILES,
  runHttpMeter,
  validateProfiles,
  type MeasurementProfile,
  type MeterTicket,
  type ProbeOptions,
} from '@netfix/measurement';

const MB = 1_000_000;

/**
 * Synthetic in-memory network for deterministic unit tests. Nothing here touches the
 * internet or a real endpoint: virtual milliseconds advance when a fake request runs.
 */
interface FakeNetwork {
  rttMs: number;
  downloadBytesPerMs: number;
  uploadBytesPerMs: number;
  failFirstDownloads?: number;
}

function createFakeNetwork(net: FakeNetwork) {
  let virtualNow = 0;
  const log = { ping: 0, download: 0, upload: 0, pingBytes: 0, failDownloads: 0 };
  let downloadsSeen = 0;

  async function fetchImpl(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const method = (init?.method ?? 'GET').toUpperCase();
    if (url.pathname.endsWith('/ping')) {
      log.ping += 1;
      virtualNow += net.rttMs;
      const body = JSON.stringify({ ok: true, n: url.searchParams.get('n'), t: 1_800_000_000_000 });
      log.pingBytes += new TextEncoder().encode(body).byteLength;
      return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.pathname.endsWith('/download') && method === 'GET') {
      log.download += 1;
      downloadsSeen += 1;
      if (net.failFirstDownloads && downloadsSeen <= net.failFirstDownloads) {
        log.failDownloads += 1;
        return new Response(JSON.stringify({ error: { code: 'synthetic_failure' } }), { status: 500 });
      }
      const bytes = Number(url.searchParams.get('bytes'));
      virtualNow += bytes / net.downloadBytesPerMs;
      return new Response(new Uint8Array(bytes), { status: 200, headers: { 'content-type': 'application/octet-stream' } });
    }
    if (url.pathname.endsWith('/upload') && method === 'POST') {
      log.upload += 1;
      const bytes = Number(url.searchParams.get('bytes'));
      const body = init?.body as Uint8Array | undefined;
      const sent = body?.byteLength ?? 0;
      virtualNow += sent / net.uploadBytesPerMs;
      return new Response(JSON.stringify({ ok: true, bytes: sent, declared: bytes }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    throw new Error(`unexpected fake request ${method} ${url.pathname}`);
  }

  const options = (): ProbeOptions => ({
    fetchImpl: fetchImpl as typeof fetch,
    now: () => virtualNow,
    wallNow: () => new Date('2026-12-26T00:00:00.000Z'),
    sleep: async (ms, signal) => {
      if (signal?.aborted) throw new Error('aborted');
      virtualNow += ms;
    },
    getVisibility: () => 'visible',
  });

  return { options, log, now: () => virtualNow };
}

function makeTicket(
  profileId: MeasurementProfileId,
  mutateProfile?: (profile: MeasurementProfile) => MeasurementProfile,
  overrideLimits: Partial<MeterTicket['limits']> = {},
): MeterTicket {
  const base = getMeasurementProfile(profileId);
  if (!base) throw new Error(`missing profile ${profileId}`);
  const profile = mutateProfile ? mutateProfile(base) : base;
  const built = buildTicketLimits(profile);
  return {
    id: '00000000-0000-4000-8000-000000000001',
    token: 'nfx_tkt_unit_test_only',
    scope: 'local-development',
    profileId: profile.id,
    profileVersion: profile.version,
    method: HTTP_METER_METHOD,
    adapterVersion: HTTP_METER_ADAPTER_VERSION,
    providerId: 'local-development',
    issuedAt: '2026-12-26T00:00:00.000Z',
    expiresAt: '2026-12-26T00:10:00.000Z',
    limits: { ...built, ...overrideLimits },
    profile,
    endpoints: {
      ping: 'http://127.0.0.1:5173/api/measure/v1/ping',
      download: 'http://127.0.0.1:5173/api/measure/v1/download',
      upload: 'http://127.0.0.1:5173/api/measure/v1/upload',
    },
  };
}

describe('versioned measurement profiles', () => {
  it('are internally consistent and every hard ticket budget sits inside its documented envelope', () => {
    expect(validateProfiles()).toEqual([]);
    expect(Object.keys(MEASUREMENT_PROFILES).sort()).toEqual([...MEASUREMENT_PROFILE_IDS].sort());
    for (const id of MEASUREMENT_PROFILE_IDS) {
      const p = MEASUREMENT_PROFILES[id];
      expect(p.id).toBe(id);
      expect(p.minBytes).toBeLessThanOrEqual(p.targetBytes);
      expect(p.targetBytes).toBeLessThanOrEqual(p.maxBytes);
      const limits = buildTicketLimits(p);
      expect(limits.budgetBytes, `${id} budget floor`).toBeGreaterThanOrEqual(p.minBytes);
      expect(limits.budgetBytes, `${id} budget ceiling`).toBeLessThanOrEqual(p.maxBytes);
      expect(limits.pingRequests).toBe(maxPingRequests(p));
    }
  });

  it('matches the master-spec engineering budget ranges and consent rules', () => {
    const budget = (id: MeasurementProfileId) => buildTicketLimits(MEASUREMENT_PROFILES[id]).budgetBytes;
    expect(budget('mobile_quick_health')).toBeGreaterThanOrEqual(2 * MB);
    expect(budget('mobile_quick_health')).toBeLessThanOrEqual(5 * MB);
    expect(budget('mobile_free_diagnosis')).toBeGreaterThanOrEqual(10 * MB);
    expect(budget('mobile_free_diagnosis')).toBeLessThanOrEqual(20 * MB);
    expect(budget('mobile_advanced_diagnosis')).toBeGreaterThanOrEqual(50 * MB);
    expect(budget('mobile_advanced_diagnosis')).toBeLessThanOrEqual(100 * MB);
    expect(budget('mobile_full_5g')).toBeGreaterThanOrEqual(100 * MB);
    expect(budget('mobile_full_5g')).toBeLessThanOrEqual(300 * MB);
    expect(budget('home_wifi')).toBeGreaterThanOrEqual(50 * MB);
    expect(budget('home_wifi')).toBeLessThanOrEqual(200 * MB);
    expect(budget('broadband_4g5g')).toBeGreaterThanOrEqual(50 * MB);
    expect(budget('broadband_4g5g')).toBeLessThanOrEqual(200 * MB);
    expect(budget('stability_short')).toBeGreaterThanOrEqual(1 * MB);
    expect(budget('stability_short')).toBeLessThanOrEqual(5 * MB);

    const explicit = MEASUREMENT_PROFILE_IDS.filter((id) => MEASUREMENT_PROFILES[id].consent === 'explicit');
    expect(explicit.sort()).toEqual(['broadband_4g5g', 'home_wifi', 'mobile_advanced_diagnosis', 'mobile_full_5g'].sort());
    for (const id of ['mobile_quick_health', 'mobile_free_diagnosis', 'gaming_latency', 'stability_short'] as const) {
      expect(MEASUREMENT_PROFILES[id].consent).toBe('standard');
      expect(MEASUREMENT_PROFILES[id].meteredWarning).toBe(true);
    }
  });

  it('keeps the stability probe tiny and bounded while the authorized budget is 1 MB', () => {
    const p = MEASUREMENT_PROFILES.stability_short;
    const limits = buildTicketLimits(p);
    expect(p.stability).not.toBeNull();
    expect(p.stability!.maxProbes).toBeLessThanOrEqual(120);
    expect(p.stability!.durationMs).toBeLessThanOrEqual(10 * 60 * 1000);
    expect(limits.pingRequests).toBe(p.stability!.maxProbes);
    // Worst-case reservations: 120 ping responses x 256 bytes = 30,720 bytes, far below 1 MB.
    expect(limits.downloadBytes).toBe(p.stability!.maxProbes * PING_ALLOWANCE_BYTES);
    expect(limits.uploadBytes).toBe(0);
    expect(limits.budgetBytes).toBe(1 * MB);
    expect(p.flags).toContain('foreground_probe_only');
  });

  it('never lets a profile claim higher confidence than its budget supports', () => {
    const quick = MEASUREMENT_PROFILES.mobile_quick_health;
    const free = MEASUREMENT_PROFILES.mobile_free_diagnosis;
    const highLooking = {
      complete: true,
      downloadMbps: 500,
      uploadMbps: 200,
      downloadSampleCount: 8,
      uploadSampleCount: 8,
      bytesDownloaded: 80 * MB,
      bytesUploaded: 40 * MB,
      flags: [],
    };
    expect(computeThroughputConfidence(quick, highLooking)).toBe('low');
    expect(computeThroughputConfidence(free, { ...highLooking, bytesUploaded: 0 })).toBe('low');
    expect(computeThroughputConfidence(free, { ...highLooking, complete: false })).toBe('low');
    expect(computeThroughputConfidence(free, highLooking)).toBe('medium');
    expect(computeThroughputConfidence(MEASUREMENT_PROFILES.stability_short, highLooking)).toBe('none');
  });
});

describe('adaptive http meter (synthetic network fixtures only)', () => {
  it('runs the mobile quick profile end to end within its ticket limits', async () => {
    // 25,000 bytes/ms = 200 Mbps down; 12,500 bytes/ms = 100 Mbps up.
    const net = createFakeNetwork({ rttMs: 2, downloadBytesPerMs: 25_000, uploadBytesPerMs: 12_500 });
    const ticket = makeTicket('mobile_quick_health');
    const result = await runHttpMeter(ticket, net.options());

    expect(result.method).toBe('http-meter-v2');
    expect(result.adapterVersion).toBe('http-meter-2.0.0');
    expect(result.scope).toBe('local-development');
    expect(result.provenance).toBe('browser_reported');
    expect(result.ticketId).toBe(ticket.id);
    expect(result.profileId).toBe('mobile_quick_health');
    expect(result.quality.complete).toBe(true);
    expect(result.quality.cancelled).toBe(false);
    expect(result.quality.timedOut).toBe(false);
    expect(result.quality.throughputConfidence).toBe('low');
    expect(result.metrics.downloadMbps).toBeCloseTo(200, 0);
    expect(result.metrics.uploadMbps).toBeCloseTo(100, 0);
    expect(result.metrics.downloadSampleCount).toBe(2);
    expect(result.metrics.uploadSampleCount).toBe(2);
    expect(result.metrics.idleRttSampleCount).toBe(5);
    expect(result.metrics.httpRttMs).toBe(2);
    // Variability is the median absolute successive difference of the same RTT samples.
    expect(result.metrics.httpVariationMs).toBe(0);
    expect(result.metrics.loadedRttMs).toBeNull();
    expect(result.metrics.packetLossPercent).toBeNull();

    // Every planned request was used and no hard limit was exceeded.
    expect(net.log.ping).toBe(5);
    expect(net.log.download).toBe(2);
    expect(net.log.upload).toBe(2);
    expect(net.log.ping).toBeLessThanOrEqual(ticket.limits.pingRequests);
    expect(net.log.download).toBeLessThanOrEqual(ticket.limits.downloadRequests);
    expect(net.log.upload).toBeLessThanOrEqual(ticket.limits.uploadRequests);
    expect(result.bytesDownloaded).toBe(2_512_000 + net.log.pingBytes);
    expect(result.bytesUploaded).toBe(1_250_000);
    expect(result.bytesDownloaded).toBeLessThanOrEqual(ticket.limits.downloadBytes);
    expect(result.bytesUploaded).toBeLessThanOrEqual(ticket.limits.uploadBytes);
    expect(result.bytesDownloaded + result.bytesUploaded).toBeLessThanOrEqual(ticket.limits.budgetBytes);
    expect(result.budgetBytes).toBe(ticket.limits.budgetBytes);

    expect(result.quality.flags).toEqual(
      expect.arrayContaining([
        'screening_budget_only',
        'packet_loss_not_measured',
        'loaded_latency_not_measured',
        'throughput_estimate_not_max_speed',
      ]),
    );
    expect(result.quality.flags).not.toContain('incomplete');
    expect(result.quality.interruptionCount).toBe(0);
    expect(result.errors).toEqual([]);
  });

  it('measures idle latency and separate loaded latency during download and upload', async () => {
    const net = createFakeNetwork({ rttMs: 2, downloadBytesPerMs: 50_000, uploadBytesPerMs: 20_000 });
    const ticket = makeTicket('mobile_free_diagnosis');
    const result = await runHttpMeter(ticket, net.options());

    expect(result.quality.complete).toBe(true);
    expect(result.quality.throughputConfidence).toBe('medium');
    expect(result.metrics.httpRttMs).toBe(2);
    expect(result.metrics.loadedRttMs).toBe(2);
    expect(result.metrics.loadedDownloadRttMs).toBe(2);
    expect(result.metrics.loadedUploadRttMs).toBe(2);
    expect(result.metrics.loadedRttSampleCount).toBeGreaterThanOrEqual(2);
    expect(result.metrics.loadedRttSampleCount).toBeLessThanOrEqual(2 * ticket.profile.latency.loadedSamplesPerDirection);
    expect(result.metrics.idleRttSampleCount).toBe(8);
    expect(result.metrics.downloadSampleCount).toBe(4);
    expect(result.metrics.uploadSampleCount).toBe(4);
    expect(result.metrics.downloadMbps).toBeGreaterThan(0);
    expect(result.metrics.uploadMbps).toBeGreaterThan(0);
    expect(result.metrics.packetLossPercent).toBeNull();
    expect(result.quality.flags).toContain('packet_loss_not_measured');

    // Adaptive sizing spends the full planned envelope while reserving minimums for the
    // final samples instead of exhausting the budget early.
    expect(result.bytesUploaded).toBe(7 * MB);
    expect(result.bytesUploaded).toBeLessThanOrEqual(ticket.limits.uploadBytes);
    expect(result.bytesDownloaded).toBe(11 * MB + net.log.pingBytes);
    expect(result.bytesDownloaded).toBeLessThanOrEqual(ticket.limits.downloadBytes);
    expect(net.log.ping).toBe(8 + (result.metrics.loadedRttSampleCount ?? 0));
    expect(net.log.ping).toBeLessThanOrEqual(ticket.limits.pingRequests);
    expect(result.bytesDownloaded + result.bytesUploaded).toBeLessThanOrEqual(ticket.limits.budgetBytes);
    expect(result.quality.flags).not.toContain('budget_exhausted_before_planned_samples');
  });

  it('reports a lower-confidence partial result when the ticket budget cannot cover planned samples', async () => {
    const net = createFakeNetwork({ rttMs: 2, downloadBytesPerMs: 25_000, uploadBytesPerMs: 12_500 });
    const base = buildTicketLimits(MEASUREMENT_PROFILES.mobile_quick_health);
    const downloadBytes = 5 * PING_ALLOWANCE_BYTES + 300_000;
    const ticket = makeTicket('mobile_quick_health', undefined, {
      downloadBytes,
      budgetBytes: downloadBytes + base.uploadBytes,
    });
    const result = await runHttpMeter(ticket, net.options());

    expect(result.quality.complete).toBe(false);
    expect(result.metrics.downloadSampleCount).toBe(1);
    expect(result.metrics.downloadMbps).not.toBeNull();
    expect(result.quality.throughputConfidence).toBe('low');
    expect(result.quality.flags).toEqual(
      expect.arrayContaining(['budget_exhausted_before_planned_samples', 'incomplete', 'throughput_estimate_not_max_speed']),
    );
    expect(result.bytesDownloaded).toBeLessThanOrEqual(ticket.limits.downloadBytes);
    expect(result.metrics.uploadMbps).not.toBeNull();
  });

  it('cancels immediately when the caller signal is already aborted and claims no metrics', async () => {
    const net = createFakeNetwork({ rttMs: 2, downloadBytesPerMs: 25_000, uploadBytesPerMs: 12_500 });
    const controller = new AbortController();
    controller.abort();
    const opts = { ...net.options(), signal: controller.signal };
    const result = await runHttpMeter(makeTicket('mobile_quick_health'), opts);

    expect(net.log.ping).toBe(0);
    expect(net.log.download).toBe(0);
    expect(result.quality.complete).toBe(false);
    expect(result.quality.cancelled).toBe(true);
    expect(result.quality.timedOut).toBe(false);
    expect(result.quality.throughputConfidence).toBe('none');
    expect(result.quality.flags).toContain('cancelled');
    expect(result.metrics.downloadMbps).toBeNull();
    expect(result.metrics.uploadMbps).toBeNull();
    expect(result.metrics.httpRttMs).toBeNull();
    expect(result.metrics.idleRttSampleCount).toBe(0);
    expect(result.bytesDownloaded).toBe(0);
    expect(result.bytesUploaded).toBe(0);
    expect(result.quality.flags).not.toContain('throughput_estimate_not_max_speed');
  });

  it('aborts a stalled download at the profile timeout and never reports a speed', async () => {
    const ticket = makeTicket('mobile_quick_health', (p) => ({ ...p, timeoutMs: 30 }));
    let pingCalls = 0;
    const fetchImpl = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
      if (url.pathname.endsWith('/ping')) {
        pingCalls += 1;
        return Promise.resolve(new Response('{"ok":true}', { status: 200 }));
      }
      // A download that never completes until the meter's timeout aborts it.
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
      });
    };
    let t = 0;
    const result = await runHttpMeter(ticket, {
      fetchImpl: fetchImpl as typeof fetch,
      now: () => t,
      sleep: async (ms) => {
        t += ms;
      },
      wallNow: () => new Date('2026-12-26T00:00:00.000Z'),
    });

    expect(pingCalls).toBe(5);
    expect(result.quality.complete).toBe(false);
    expect(result.quality.timedOut).toBe(true);
    expect(result.quality.cancelled).toBe(false);
    expect(result.quality.throughputConfidence).toBe('none');
    expect(result.quality.flags).toContain('timed_out');
    expect(result.quality.flags).not.toContain('throughput_estimate_not_max_speed');
    expect(result.metrics.downloadMbps).toBeNull();
    expect(result.metrics.uploadMbps).toBeNull();
    expect(result.metrics.httpRttMs).toBe(0);
    expect(result.errors).toContain('timed_out');
  });

  it('retries a failed sample at most once and records the interruption', async () => {
    const net = createFakeNetwork({ rttMs: 2, downloadBytesPerMs: 25_000, uploadBytesPerMs: 12_500, failFirstDownloads: 1 });
    const ticket = makeTicket('mobile_quick_health');
    const result = await runHttpMeter(ticket, net.options());

    expect(net.log.download).toBe(3);
    expect(net.log.failDownloads).toBe(1);
    expect(result.quality.complete).toBe(true);
    expect(result.quality.interruptionCount).toBe(1);
    expect(result.quality.flags).toContain('retry_used');
    expect(result.errors).toContain('download_http_500');
    // Failed attempts still consume the client budget envelope.
    expect(result.bytesDownloaded).toBeLessThanOrEqual(ticket.limits.downloadBytes);
    expect(result.bytesDownloaded + result.bytesUploaded).toBeLessThanOrEqual(ticket.limits.budgetBytes);
    expect(net.log.download).toBeLessThanOrEqual(ticket.limits.downloadRequests);
  });

  it('marks a hidden-tab stability run inconclusive instead of blaming the network', async () => {
    const net = createFakeNetwork({ rttMs: 2, downloadBytesPerMs: 25_000, uploadBytesPerMs: 12_500 });
    const ticket = makeTicket('stability_short');
    const result = await runHttpMeter(ticket, { ...net.options(), getVisibility: () => 'hidden' });

    expect(net.log.ping).toBe(0);
    expect(result.quality.complete).toBe(false);
    expect(result.quality.inconclusive).toBe(true);
    expect(result.quality.cancelled).toBe(false);
    expect(result.quality.timedOut).toBe(false);
    expect(result.quality.throughputConfidence).toBe('none');
    expect(result.quality.flags).toEqual(expect.arrayContaining(['foreground_probe_only', 'background_or_tab_hidden_inconclusive']));
    expect(result.metrics.httpRttMs).toBeNull();
    expect(result.metrics.downloadMbps).toBeNull();
    expect(result.metrics.uploadMbps).toBeNull();
    expect(result.metrics.packetLossPercent).toBeNull();
  });

  it('collects bounded foreground stability samples with timestamped ping responses', async () => {
    const net = createFakeNetwork({ rttMs: 2, downloadBytesPerMs: 25_000, uploadBytesPerMs: 12_500 });
    const netOpts = net.options();
    const ticket = makeTicket('stability_short');
    const progress: string[] = [];
    const result = await runHttpMeter(ticket, {
      ...netOpts,
      onProgress: (p) => progress.push(p.phase),
    });

    expect(net.log.ping).toBe(120);
    expect(net.log.download).toBe(0);
    expect(net.log.upload).toBe(0);
    expect(result.quality.complete).toBe(true);
    expect(result.quality.inconclusive).toBe(false);
    expect(result.metrics.idleRttSampleCount).toBe(120);
    expect(result.metrics.httpRttMs).toBe(2);
    expect(result.metrics.downloadMbps).toBeNull();
    expect(result.metrics.uploadMbps).toBeNull();
    expect(result.metrics.packetLossPercent).toBeNull();
    expect(result.bytesDownloaded).toBe(net.log.pingBytes);
    expect(result.bytesDownloaded).toBeLessThanOrEqual(ticket.limits.downloadBytes);
    expect(result.bytesDownloaded + result.bytesUploaded).toBeLessThanOrEqual(ticket.limits.budgetBytes);
    expect(result.quality.flags).toEqual(expect.arrayContaining(['foreground_probe_only', 'packet_loss_not_measured']));
    expect(result.quality.flags).not.toContain('throughput_estimate_not_max_speed');
    expect(progress[0]).toBe('stability');
  });
});
