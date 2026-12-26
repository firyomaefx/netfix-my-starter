import { describe, expect, it } from 'vitest';
import { MEASUREMENT_ADAPTER_VERSION } from '@netfix/shared';
import {
  AUTHORIZED_PROBE_DEFAULTS,
  DATA_BUDGETS,
  HARD_BUDGET_CAP_BYTES,
  LOCAL_DEVELOPMENT_BUDGET_BYTES,
  LOCAL_DEVELOPMENT_PROBE,
  createAuthorizedInternetAdapter,
  createLocalDevelopmentAdapter,
  median,
  runHttpProbe,
  summarizeBudgetUse,
  toMbps,
  variation,
  type AuthorizedInternetDescriptor,
  type ProbeConfig,
} from '@netfix/measurement';
import { createFixtureAdapter, createSyntheticFixtureResult } from '@netfix/measurement/fixtures';

const MB = 1_000_000;

describe('data budgets', () => {
  it('keeps engineering budgets ordered and explicit', () => {
    for (const profile of Object.values(DATA_BUDGETS)) {
      expect(profile.minBytes).toBeLessThanOrEqual(profile.targetBytes);
      expect(profile.targetBytes).toBeLessThanOrEqual(profile.maxBytes);
    }
    expect(DATA_BUDGETS['mobile-quick']).toMatchObject({ minBytes: 2 * MB, targetBytes: 3 * MB, maxBytes: 5 * MB, consent: 'standard' });
    expect(DATA_BUDGETS['mobile-free']).toMatchObject({ targetBytes: 12 * MB, maxBytes: 20 * MB });
    expect(DATA_BUDGETS['mobile-advanced'].consent).toBe('explicit');
    expect(DATA_BUDGETS['home-router'].maxBytes).toBe(200 * MB);
    expect(HARD_BUDGET_CAP_BYTES).toBe(32 * 1024 * 1024);
  });

  it('keeps the local development probe small and clearly labelled', () => {
    expect(LOCAL_DEVELOPMENT_PROBE.scope).toBe('local-development');
    expect(LOCAL_DEVELOPMENT_PROBE.downloadBytes).toBe(1024 * 1024);
    expect(LOCAL_DEVELOPMENT_PROBE.uploadBytes).toBe(1024 * 1024);
    expect(LOCAL_DEVELOPMENT_BUDGET_BYTES).toBe(2 * 1024 * 1024 + 64 * 1024);
    expect(LOCAL_DEVELOPMENT_BUDGET_BYTES).toBeLessThanOrEqual(HARD_BUDGET_CAP_BYTES);
  });
});

describe('math helpers', () => {
  it('computes median for odd and even counts', () => {
    expect(median([])).toBe(0);
    expect(median([5])).toBe(5);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([10, 30, 20, 40])).toBe(25);
  });

  it('computes median absolute successive variation', () => {
    expect(variation([])).toBe(0);
    expect(variation([5])).toBe(0);
    expect(variation([10, 12, 11])).toEqual(median([2, 1]));
    expect(variation([10, 10, 10, 10])).toBe(0);
  });

  it('converts bytes and milliseconds to decimal Mbps', () => {
    expect(toMbps(1_000_000, 1000)).toBe(8);
    expect(toMbps(1_000_000, 80)).toBe(100);
    expect(toMbps(0, 100)).toBe(0);
    expect(toMbps(1000, 0)).toBeGreaterThan(0);
  });
});

function fakeClockFetch(opts: { latency?: number; downloadMs?: number; uploadMs?: number; failPingAt?: number; shortDownload?: boolean } = {}) {
  const latency = opts.latency ?? 25;
  const downloadMs = opts.downloadMs ?? 100;
  const uploadMs = opts.uploadMs ?? 200;
  let clock = 0;
  let pingCount = 0;
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
    if (url.pathname.endsWith('/ping')) {
      pingCount += 1;
      if (opts.failPingAt !== undefined && pingCount === opts.failPingAt) return new Response('boom', { status: 503 });
      clock += latency;
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.pathname.endsWith('/download')) {
      clock += downloadMs;
      const bytes = Number(url.searchParams.get('bytes'));
      const size = opts.shortDownload ? bytes - 10 : bytes;
      return new Response(new Uint8Array(size), { status: 200 });
    }
    if (url.pathname.endsWith('/upload')) {
      clock += uploadMs;
      const body = init?.body as Uint8Array;
      return new Response(JSON.stringify({ ok: true, bytes: body.byteLength }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response('not found', { status: 404 });
  };
  return { fetchImpl, now: () => clock };
}

describe('local development HTTP probe adapter', () => {
  it('runs real bounded HTTP probes through the adapter contract and labels the result', async () => {
    const fake = fakeClockFetch();
    const progress: string[] = [];
    const adapter = createLocalDevelopmentAdapter('http://127.0.0.1:5173');
    const result = await adapter.run({
      fetchImpl: fake.fetchImpl,
      now: fake.now,
      wallNow: () => new Date('2026-12-26T00:00:00.000Z'),
      onProgress: (p) => progress.push(`${p.phase}:${p.completed}/${p.total}`),
    });

    expect(adapter.scope).toBe('local-development');
    expect(result.scope).toBe('local-development');
    expect(result.provenance).toBe('browser_reported');
    expect(result.method).toBe('http-loopback-v1');
    expect(result.adapterVersion).toBe(MEASUREMENT_ADAPTER_VERSION);
    expect(result.quality.complete).toBe(true);
    expect(result.quality.cancelled).toBe(false);
    expect(result.quality.timedOut).toBe(false);
    expect(result.quality.flags).toEqual(
      expect.arrayContaining(['local_host_only', 'not_internet_performance', 'single_sample_throughput', 'packet_loss_not_measured']),
    );
    expect(result.metrics.httpRttMs).toBe(25);
    expect(result.metrics.httpVariationMs).toBe(0);
    expect(result.metrics.idleRttSampleCount).toBe(5);
    // 1 MiB in 100 ms = 83.89 Mbps; 1 MiB in 200 ms = 41.94 Mbps. These are loopback numbers only.
    expect(result.metrics.downloadMbps).toBe(83.89);
    expect(result.metrics.uploadMbps).toBe(41.94);
    expect(result.metrics.loadedRttMs).toBeNull();
    expect(result.bytesDownloaded).toBeGreaterThan(LOCAL_DEVELOPMENT_PROBE.downloadBytes);
    expect(result.bytesUploaded).toBe(LOCAL_DEVELOPMENT_PROBE.uploadBytes);
    expect(result.budgetBytes).toBe(LOCAL_DEVELOPMENT_BUDGET_BYTES);
    const budget = summarizeBudgetUse(result);
    expect(budget.withinBudget).toBe(true);
    expect(budget.ratio).toBeLessThanOrEqual(1);
    expect(progress[0]).toBe('ping:0/7');
    expect(progress.at(-1)).toBe('done:7/7');
  });

  it('records cancellation honestly without fabricating throughput', async () => {
    const controller = new AbortController();
    controller.abort();
    const fake = fakeClockFetch();
    const result = await createLocalDevelopmentAdapter('http://127.0.0.1:5173').run({ fetchImpl: fake.fetchImpl, now: fake.now, signal: controller.signal });
    expect(result.quality.complete).toBe(false);
    expect(result.quality.cancelled).toBe(true);
    expect(result.quality.timedOut).toBe(false);
    expect(result.metrics.downloadMbps).toBeNull();
    expect(result.metrics.uploadMbps).toBeNull();
    expect(result.metrics.httpRttMs).toBeNull();
    expect(result.quality.flags).toContain('cancelled');
    expect(result.quality.flags).toContain('local_host_only');
    expect(result.quality.flags).toContain('not_internet_performance');
  });

  it('cancels mid-run via AbortSignal', async () => {
    const controller = new AbortController();
    const fake = fakeClockFetch();
    let calls = 0;
    const wrapped: typeof fetch = async (input, init) => {
      calls += 1;
      if (calls === 2) controller.abort();
      return fake.fetchImpl(input, init);
    };
    const result = await createLocalDevelopmentAdapter('http://127.0.0.1:5173').run({ fetchImpl: wrapped, now: fake.now, signal: controller.signal });
    expect(result.quality.cancelled).toBe(true);
    expect(result.quality.complete).toBe(false);
    expect(result.metrics.downloadMbps).toBeNull();
    expect(result.metrics.httpRttMs).toBe(25);
    expect(result.metrics.idleRttSampleCount).toBe(2);
  });

  it('times out and marks the result incomplete', async () => {
    const hangingFetch: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });
    const config: ProbeConfig = {
      scope: 'local-development',
      method: 'http-loopback-v1',
      providerId: 'local-development',
      baseUrl: 'http://127.0.0.1:5173',
      pingPath: '/api/measure/ping',
      downloadPath: '/api/measure/download',
      uploadPath: '/api/measure/upload',
      pingRequests: 5,
      downloadBytes: 1024,
      uploadBytes: 1024,
      budgetBytes: 5000,
      timeoutMs: 20,
      flags: ['local_host_only', 'not_internet_performance'],
    };
    const result = await runHttpProbe(config, { fetchImpl: hangingFetch });
    expect(result.quality.timedOut).toBe(true);
    expect(result.quality.cancelled).toBe(false);
    expect(result.quality.complete).toBe(false);
    expect(result.quality.flags).toContain('timed_out');
    expect(result.metrics.httpRttMs).toBeNull();
  });

  it('reports HTTP and protocol failures without invented values', async () => {
    const http = fakeClockFetch({ failPingAt: 3 });
    const a = await createLocalDevelopmentAdapter('http://127.0.0.1:5173').run({ fetchImpl: http.fetchImpl, now: http.now });
    expect(a.quality.complete).toBe(false);
    expect(a.quality.flags).toContain('ping_http_503');
    expect(a.metrics.idleRttSampleCount).toBe(2);
    expect(a.metrics.downloadMbps).toBeNull();
    expect(a.metrics.uploadMbps).toBeNull();
    expect(a.metrics.httpRttMs).toBe(25);

    const short = fakeClockFetch({ shortDownload: true });
    const b = await createLocalDevelopmentAdapter('http://127.0.0.1:5173').run({ fetchImpl: short.fetchImpl, now: short.now });
    expect(b.quality.complete).toBe(false);
    expect(b.quality.flags).toContain('download_incomplete');
    expect(b.metrics.downloadMbps).toBeNull();
    expect(b.metrics.uploadMbps).toBeNull();

    const offline: typeof fetch = async () => {
      throw new TypeError('network down');
    };
    const c = await createLocalDevelopmentAdapter('http://127.0.0.1:5173').run({ fetchImpl: offline });
    expect(c.quality.complete).toBe(false);
    expect(c.quality.flags).toContain('request_failed');
    expect(c.metrics.httpRttMs).toBeNull();
  });
});

describe('authorized internet adapter is dormant and validated', () => {
  const base: AuthorizedInternetDescriptor = {
    authorized: true,
    providerId: 'example-meter',
    endpoint: 'https://meter.example.org/probe',
    downloadBytes: 1000,
    uploadBytes: 1000,
    pingRequests: 3,
    budgetBytes: 200_000,
    timeoutMs: 5000,
  };

  it('accepts a valid https descriptor and runs the documented probe protocol', async () => {
    const adapter = createAuthorizedInternetAdapter(base);
    expect(adapter.scope).toBe('authorized-internet');
    expect(adapter.providerId).toBe('example-meter');
    const fake = fakeClockFetch({ latency: 40, downloadMs: 50, uploadMs: 100 });
    const result = await adapter.run({ fetchImpl: fake.fetchImpl, now: fake.now });
    expect(result.scope).toBe('authorized-internet');
    expect(result.provenance).toBe('browser_reported');
    expect(result.method).toBe(AUTHORIZED_PROBE_DEFAULTS.method);
    expect(result.quality.complete).toBe(true);
    expect(result.metrics.downloadMbps).toBe(0.16);
    expect(result.metrics.uploadMbps).toBe(0.08);
    expect(result.metrics.httpRttMs).toBe(40);
    expect(result.quality.flags).not.toContain('local_host_only');
    expect(result.quality.flags).not.toContain('not_internet_performance');
    expect(result.quality.flags).toContain('packet_loss_not_measured');
  });

  it('rejects insecure, credentialed, oversized or unauthorised descriptors', () => {
    expect(() => createAuthorizedInternetAdapter({ ...base, endpoint: 'http://meter.example.org/probe' })).toThrow(/https/);
    expect(() => createAuthorizedInternetAdapter({ ...base, endpoint: 'https://user:pass@meter.example.org/probe' })).toThrow();
    expect(() => createAuthorizedInternetAdapter({ ...base, endpoint: 'not a url' })).toThrow();
    expect(() => createAuthorizedInternetAdapter({ ...base, authorized: false as unknown as true })).toThrow(/not authorized/);
    expect(() => createAuthorizedInternetAdapter({ ...base, budgetBytes: 1000 })).toThrow(/budget/);
    expect(() => createAuthorizedInternetAdapter({ ...base, budgetBytes: 64 * 1024 * 1024 })).toThrow(/budget/);
    expect(() => createAuthorizedInternetAdapter({ ...base, downloadBytes: 0 })).toThrow();
    expect(() => createAuthorizedInternetAdapter({ ...base, pingRequests: 50 })).toThrow();
    expect(() => createAuthorizedInternetAdapter({ ...base, endpoint: 'http://127.0.0.1:8787/probe' })).toThrow(/https/);
    expect(() => createAuthorizedInternetAdapter({ ...base, endpoint: 'http://127.0.0.1:8787/probe' }, { allowInsecureLoopbackForTests: true })).not.toThrow();
  });
});

describe('test-only fixtures', () => {
  it('are always flagged as synthetic and never complete evidence', async () => {
    const result = await createFixtureAdapter().run();
    expect(result.quality.complete).toBe(true);
    expect(result.quality.flags).toContain('synthetic_fixture_test_only');
    expect(createSyntheticFixtureResult({ metrics: { downloadMbps: 1 } }).metrics.downloadMbps).toBe(1);
    expect(createSyntheticFixtureResult().provenance).toBe('browser_reported');
  });
});
