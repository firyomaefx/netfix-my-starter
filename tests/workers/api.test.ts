import { describe, expect, it } from 'vitest';
import { env, SELF } from 'cloudflare:test';
import { CONSENT_VERSION, LIMITS, MEASUREMENT_ADAPTER_VERSION, RULES_VERSION } from '@netfix/shared';
import { createApp } from '../../apps/edge-api/src/app';
import type { Env } from '../../apps/edge-api/src/env';

const BASE = 'http://example.com';
const DB = (env as unknown as { DB: D1Database }).DB;
const baseEnv = env as unknown as Env;
const localEnv: Env = { ...baseEnv, LOCAL_MEASUREMENTS: 'true' };
const app = createApp();

interface ApiOptions {
  method?: string;
  body?: unknown;
  rawBody?: BodyInit;
  token?: string;
  headers?: Record<string, string>;
}

async function api(path: string, options: ApiOptions = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  let body: BodyInit | undefined;
  if (options.rawBody !== undefined) body = options.rawBody;
  else if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    if (!headers.has('content-type')) headers.set('content-type', 'application/json');
  }
  if (options.token) headers.set('authorization', `Bearer ${options.token}`);
  return SELF.fetch(`${BASE}${path}`, { method: options.method ?? (body !== undefined ? 'POST' : 'GET'), headers, body });
}

async function localApi(path: string, options: ApiOptions = {}, useEnv: Env = localEnv): Promise<Response> {
  const headers = new Headers(options.headers);
  let body: BodyInit | undefined;
  if (options.rawBody !== undefined) body = options.rawBody;
  else if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    if (!headers.has('content-type')) headers.set('content-type', 'application/json');
  }
  if (options.token) headers.set('authorization', `Bearer ${options.token}`);
  return app.request(`http://127.0.0.1:5173${path}`, { method: options.method ?? (body !== undefined ? 'POST' : 'GET'), headers, body }, useEnv);
}

function sessionPayload(overrides: Record<string, unknown> = {}) {
  return {
    locale: 'en',
    product: 'home_wifi',
    symptom: 'slow',
    provider: { name: 'Unifi (Telekom Malaysia)', source: 'user_confirmed' },
    planMbps: 100,
    device: { model: 'DIR-X1860Z', firmwareOrOs: 'V1.0', source: 'self_reported' },
    consent: { accepted: true, version: CONSENT_VERSION },
    ...overrides,
  };
}

async function createSession(overrides: Record<string, unknown> = {}): Promise<{ session: Record<string, any>; token: string }> {
  const res = await api('/api/v1/diagnostic-sessions', { body: sessionPayload(overrides) });
  expect(res.status).toBe(201);
  return (await res.json()) as { session: Record<string, any>; token: string };
}

function localResult(overrides: Record<string, unknown> = {}) {
  return {
    scope: 'local-development',
    method: 'http-loopback-v1',
    adapterVersion: MEASUREMENT_ADAPTER_VERSION,
    metrics: {
      downloadMbps: 83.89,
      uploadMbps: 41.94,
      httpRttMs: 0.8,
      httpVariationMs: 0.2,
      loadedRttMs: null,
      idleRttSampleCount: 5,
      downloadSampleCount: 1,
      uploadSampleCount: 1,
    },
    quality: { complete: true, cancelled: false, timedOut: false, flags: ['local_host_only', 'not_internet_performance'] },
    bytesDownloaded: 1_050_000,
    bytesUploaded: 1_048_576,
    budgetBytes: 2_162_688,
    clientStartedAt: '2026-12-26T00:00:00.000Z',
    clientFinishedAt: '2026-12-26T00:00:01.000Z',
    ...overrides,
  };
}

describe('health, catalogs and network context', () => {
  it('serves versioned health with measurement and checkout disabled by default', async () => {
    const res = await api('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    const body = (await res.json()) as Record<string, any>;
    expect(body.status).toBe('ok');
    expect(body.rulesVersion).toBe(RULES_VERSION);
    expect(body.consentVersion).toBe(CONSENT_VERSION);
    expect(body.measurement.internetMeasurementEnabled).toBe(false);
    expect(body.measurement.localDevelopmentEnabled).toBe(false);
    expect(body.measurement.scope).toBe('disabled');
    expect(body.checkoutEnabled).toBe(false);
    expect(body.catalog.providers).toBeGreaterThanOrEqual(8);
    expect(body.catalog.fixes).toBe(0);
    expect(body.catalog.verifiedFixes).toBe(0);
    const legacy = await api('/api/health');
    expect(legacy.status).toBe(200);
  });

  it('never enables checkout or internet measurement through environment variables alone', async () => {
    const forced: Env = { ...baseEnv, CHECKOUT_ENABLED: 'true', MEASUREMENT_MODE: 'authorized', LOCAL_MEASUREMENTS: 'true' };
    const checkout = await app.request(`${BASE}/api/v1/checkout`, { method: 'POST' }, forced);
    expect(checkout.status).toBe(403);
    expect(((await checkout.json()) as any).error.code).toBe('checkout_disabled');
    // Even with LOCAL_MEASUREMENTS=true, measurement is only allowed for loopback hosts.
    const probe = await app.request(`${BASE}/api/measure/ping`, {}, forced);
    expect(probe.status).toBe(403);
    expect(((await probe.json()) as any).error.code).toBe('local_measurements_disabled');
    const health = await app.request(`${BASE}/api/v1/health`, {}, forced);
    const body = (await health.json()) as any;
    expect(body.checkoutEnabled).toBe(false);
    expect(body.measurement.localDevelopmentEnabled).toBe(false);
  });

  it('rejects every checkout and payment path fail-closed', async () => {
    const cases: [string, string][] = [
      ['POST', '/api/checkout'],
      ['POST', '/api/checkout/session'],
      ['GET', '/api/checkout'],
      ['POST', '/api/payment'],
      ['POST', '/api/payments/intent'],
      ['POST', '/api/v1/checkout'],
      ['POST', '/api/v1/payment/confirm'],
      ['POST', '/api/v1/billing/charge'],
      ['POST', '/api/v1/diagnostic-sessions/any-session/checkout'],
    ];
    for (const [method, path] of cases) {
      const res = await api(path, { method, body: method === 'POST' ? { amount: 990 } : undefined });
      expect(res.status, `${method} ${path}`).toBe(403);
      const body = (await res.json()) as any;
      expect(body.error.code, `${method} ${path}`).toBe('checkout_disabled');
    }
  });

  it('serves unverified provider and device catalogs with search and validation', async () => {
    const providers = await api('/api/v1/catalog/providers');
    expect(providers.status).toBe(200);
    const pb = (await providers.json()) as any;
    expect(pb.providers.length).toBeGreaterThanOrEqual(8);
    expect(pb.providers.every((p: any) => p.reviewStatus === 'unverified' && p.verified === false)).toBe(true);
    expect(pb.noticeKey).toBe('catalog.unverifiedNotice');
    // Catalog must not leak internal notes about research candidates as verified capability claims.
    expect(JSON.stringify(pb)).not.toMatch(/password|admin login/i);

    const devices = await api('/api/v1/catalog/devices?q=huawei&limit=3');
    expect(devices.status).toBe(200);
    const db = (await devices.json()) as any;
    expect(db.total).toBeGreaterThanOrEqual(3);
    expect(db.devices.length).toBe(3);
    for (const d of db.devices) {
      expect(d.brand).toBe('Huawei');
      expect(d.verified).toBe(false);
      expect(d).not.toHaveProperty('sources');
    }

    const mobile = await api('/api/v1/catalog/devices?product=mobile');
    expect(mobile.status).toBe(200);
    const mobileBody = (await mobile.json()) as any;
    expect(mobileBody.total).toBeGreaterThanOrEqual(5);
    expect(mobileBody.devices.every((d: any) => d.productClass === 'smartphone')).toBe(true);
    expect(mobileBody.devices.every((d: any) => d.verified === false)).toBe(true);

    expect((await api('/api/v1/catalog/devices?limit=0')).status).toBe(400);
    expect((await api('/api/v1/catalog/devices?limit=51')).status).toBe(400);
    expect((await api('/api/v1/catalog/devices?limit=abc')).status).toBe(400);
    expect((await api('/api/v1/catalog/devices?product=unknown')).status).toBe(400);
  });

  it('returns a conservative network-context estimate', async () => {
    const res = await api('/api/v1/network-context');
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(['estimated_from_edge', 'unavailable']).toContain(body.source);
    expect(body.userConfirmationRequired).toBe(true);
    expect(body.heuristic).toBe(true);
    expect(typeof body.asOf).toBe('string');
    if (body.estimated) {
      expect(['low', 'none']).toContain(body.estimated.matchConfidence);
    }
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const res = await api('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(((await res.json()) as any).error.code).toBe('not_found');
  });

  it('rejects cross-origin API requests, including null origins', async () => {
    const payload = sessionPayload();
    const evil = await api('/api/v1/diagnostic-sessions', { body: payload, headers: { origin: 'https://evil.example' } });
    expect(evil.status).toBe(403);
    expect(((await evil.json()) as any).error.code).toBe('cross_origin_rejected');
    const nullOrigin = await api('/api/v1/diagnostic-sessions', { body: payload, headers: { origin: 'null' } });
    expect(nullOrigin.status).toBe(403);
    const same = await api('/api/v1/diagnostic-sessions', { body: payload, headers: { origin: BASE } });
    expect(same.status).toBe(201);
  });
});

describe('anonymous diagnostic sessions in D1', () => {
  it('creates a session, stores only a token hash, and returns the token once', async () => {
    const res = await api('/api/v1/diagnostic-sessions', { body: sessionPayload() });
    expect(res.status).toBe(201);
    const body = (await res.json()) as any;
    expect(body.token).toMatch(/^nfx_anon_[A-Za-z0-9_-]{43}$/);
    expect(body.session.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.session).toMatchObject({
      locale: 'en',
      product: 'home_wifi',
      symptom: 'slow',
      planMbps: 100,
      consentVersion: CONSENT_VERSION,
      status: 'created',
    });
    expect(body.session.provider).toEqual({ name: 'Unifi (Telekom Malaysia)', source: 'user_confirmed' });
    expect(body.session.device).toMatchObject({ model: 'DIR-X1860Z', firmwareOrOs: 'V1.0', source: 'self_reported', identifyMethod: null });
    expect(body.session.expiresAt > body.session.createdAt).toBe(true);
    expect(body.tokenNoticeKey).toBe('session.tokenShownOnce');
    expect(JSON.stringify(body.session)).not.toContain(body.token);

    const row = await DB.prepare('SELECT * FROM diagnostic_sessions WHERE id = ?1').bind(body.session.id).first<Record<string, unknown>>();
    expect(row).toBeTruthy();
    const serialized = JSON.stringify(row);
    expect(serialized).not.toContain(body.token);
    expect((row as any).token_hash).toMatch(/^[0-9a-f]{64}$/);
    // TTL is 24 hours by default.
    const ttl = Date.parse(body.session.expiresAt) - Date.parse(body.session.createdAt);
    expect(ttl).toBe(LIMITS.anonymousSessionTtlHours * 3600 * 1000);
  });

  it('normalizes unconfirmed provider/device input to empty none/unknown values', async () => {
    const { session } = await createSession({
      provider: { name: 'Typed But Unconfirmed', source: 'none' },
      device: { model: 'Typed But Unknown', firmwareOrOs: 'x', source: 'unknown' },
      planMbps: null,
    });
    expect(session.provider).toEqual({ name: '', source: 'none' });
    expect(session.device).toMatchObject({ model: '', firmwareOrOs: '', source: 'unknown' });
    expect(session.planMbps).toBeNull();
  });

  it('rejects invalid, incomplete, unconsented and oversized session creation', async () => {
    const cases: [string, unknown, number, string][] = [
      ['invalid product', sessionPayload({ product: 'go_5g' }), 400, 'invalid_request'],
      ['invalid symptom', sessionPayload({ symptom: 'magic' }), 400, 'invalid_request'],
      ['missing consent', sessionPayload({ consent: undefined }), 400, 'invalid_request'],
      ['false consent', sessionPayload({ consent: { accepted: false, version: CONSENT_VERSION } }), 400, 'invalid_request'],
      ['stale consent version', sessionPayload({ consent: { accepted: true, version: 'old-version' } }), 400, 'consent_version_mismatch'],
      ['estimated provider cannot be submitted as confirmed', sessionPayload({ provider: { name: 'Maxis', source: 'estimated_from_edge' } }), 400, 'invalid_request'],
      ['confirmed provider without name', sessionPayload({ provider: { name: '  ', source: 'user_confirmed' } }), 400, 'invalid_request'],
      ['self-reported device without model', sessionPayload({ device: { model: '', firmwareOrOs: '', source: 'self_reported' } }), 400, 'invalid_request'],
      ['non-positive plan', sessionPayload({ planMbps: 0 }), 400, 'invalid_request'],
      ['overlong provider', sessionPayload({ provider: { name: 'a'.repeat(81), source: 'user_confirmed' } }), 400, 'invalid_request'],
    ];
    for (const [label, body, status, code] of cases) {
      const res = await api('/api/v1/diagnostic-sessions', { body });
      expect(res.status, label).toBe(status);
      expect(((await res.json()) as any).error.code, label).toBe(code);
    }

    const malformed = await api('/api/v1/diagnostic-sessions', { rawBody: '{not json', headers: { 'content-type': 'application/json' } });
    expect(malformed.status).toBe(400);
    expect(((await malformed.json()) as any).error.code).toBe('invalid_json');

    const empty = await api('/api/v1/diagnostic-sessions', { rawBody: '', headers: { 'content-type': 'application/json' } });
    expect(empty.status).toBe(400);
    expect(((await empty.json()) as any).error.code).toBe('empty_body');

    const huge = await api('/api/v1/diagnostic-sessions', {
      rawBody: JSON.stringify({ ...sessionPayload(), padding: 'x'.repeat(LIMITS.maxJsonBodyBytes + 100) }),
      headers: { 'content-type': 'application/json' },
    });
    expect(huge.status).toBe(413);
    expect(((await huge.json()) as any).error.code).toBe('payload_too_large');

    // Chunked body without Content-Length is still capped while streaming.
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"padding":"'));
        controller.enqueue(new Uint8Array(LIMITS.maxJsonBodyBytes + 10).fill(97));
        controller.enqueue(new TextEncoder().encode('"}'));
        controller.close();
      },
    });
    const streamed = await api('/api/v1/diagnostic-sessions', { rawBody: stream, headers: { 'content-type': 'application/json' } });
    expect(streamed.status).toBe(413);
  });

  it('requires the session token for every read and write (IDOR and unauthenticated attempts return 404)', async () => {
    const a = await createSession();
    const b = await createSession({ product: 'mobile', symptom: 'check', planMbps: null });

    const noAuth = await api(`/api/v1/diagnostic-sessions/${a.session.id}`);
    expect(noAuth.status).toBe(404);
    expect(((await noAuth.json()) as any).error.code).toBe('session_not_found');

    const wrong = await api(`/api/v1/diagnostic-sessions/${a.session.id}`, { token: 'nfx_anon_' + 'A'.repeat(43) });
    expect(wrong.status).toBe(404);

    // Session B's token must not open session A.
    const idor = await api(`/api/v1/diagnostic-sessions/${a.session.id}`, { token: b.token });
    expect(idor.status).toBe(404);
    const idorPatch = await api(`/api/v1/diagnostic-sessions/${a.session.id}/context`, { method: 'PATCH', token: b.token, body: { symptom: 'lag' } });
    expect(idorPatch.status).toBe(404);
    const idorAnalyze = await api(`/api/v1/diagnostic-sessions/${a.session.id}/analyze`, { method: 'POST', token: b.token });
    expect(idorAnalyze.status).toBe(404);
    const idorReport = await api(`/api/v1/diagnostic-sessions/${a.session.id}/report`, { token: b.token });
    expect(idorReport.status).toBe(404);
    const idorIdentify = await api(`/api/v1/diagnostic-sessions/${a.session.id}/identify`, {
      method: 'POST',
      token: b.token,
      body: { method: 'manual', model: 'Evil', confirmedByUser: true },
    });
    expect(idorIdentify.status).toBe(404);

    // Malformed / injection-shaped session ids are still just not found.
    const injected = await api(`/api/v1/diagnostic-sessions/${encodeURIComponent("' OR '1'='1")}`, { token: a.token });
    expect(injected.status).toBe(404);

    const ok = await api(`/api/v1/diagnostic-sessions/${a.session.id}`, { token: a.token });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as any;
    expect(body.session.id).toBe(a.session.id);
    expect(body.analysisAvailable).toBe(false);
    expect(body).not.toHaveProperty('token');
    expect(JSON.stringify(body)).not.toContain(a.token);

    // The other owner still has full access to B.
    const own = await api(`/api/v1/diagnostic-sessions/${b.session.id}`, { token: b.token });
    expect(own.status).toBe(200);
    expect(((await own.json()) as any).session.product).toBe('mobile');
  });

  it('rejects expired sessions and tampered/stale tokens', async () => {
    const a = await createSession();
    await DB.prepare('UPDATE diagnostic_sessions SET expires_at = ?2 WHERE id = ?1')
      .bind(a.session.id, '2020-01-01T00:00:00.000Z')
      .run();
    const res = await api(`/api/v1/diagnostic-sessions/${a.session.id}`, { token: a.token });
    expect(res.status).toBe(404);
    const tampered = await api(`/api/v1/diagnostic-sessions/${a.session.id}`, { token: a.token.slice(0, -1) + (a.token.endsWith('A') ? 'B' : 'A') });
    expect(tampered.status).toBe(404);
  });

  it('updates context with PATCH and invalidates prior analysis', async () => {
    const { session, token } = await createSession();
    const first = await api(`/api/v1/diagnostic-sessions/${session.id}/analyze`, { method: 'POST', token });
    expect(first.status).toBe(201);
    expect((await api(`/api/v1/diagnostic-sessions/${session.id}/report`, { token })).status).toBe(200);

    const empty = await api(`/api/v1/diagnostic-sessions/${session.id}/context`, { method: 'PATCH', token, body: {} });
    expect(empty.status).toBe(400);

    const bad = await api(`/api/v1/diagnostic-sessions/${session.id}/context`, {
      method: 'PATCH',
      token,
      body: { provider: { name: 'Maxis', source: 'estimated_from_edge' } },
    });
    expect(bad.status).toBe(400);

    const res = await api(`/api/v1/diagnostic-sessions/${session.id}/context`, {
      method: 'PATCH',
      token,
      body: {
        symptom: 'coverage',
        planMbps: null,
        provider: { name: 'Maxis', source: 'user_confirmed' },
        device: { model: 'Other Router', firmwareOrOs: '', source: 'self_reported' },
      },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.session).toMatchObject({ symptom: 'coverage', planMbps: null, status: 'created' });
    expect(body.session.provider).toEqual({ name: 'Maxis', source: 'user_confirmed' });
    expect(body.session.device).toMatchObject({ model: 'Other Router', source: 'self_reported', identifyMethod: 'manual' });

    // Previous analysis was invalidated by the context change.
    const report = await api(`/api/v1/diagnostic-sessions/${session.id}/report`, { token });
    expect(report.status).toBe(409);
    expect(((await report.json()) as any).error.code).toBe('analysis_not_run');
  });

  it('records user-confirmed device identity and rejects unsupported automatic detection', async () => {
    const { session, token } = await createSession();
    for (const method of ['automatic_router', 'browser_agent']) {
      const res = await api(`/api/v1/diagnostic-sessions/${session.id}/identify`, {
        method: 'POST',
        token,
        body: { method, model: 'DIR-X1860Z', confirmedByUser: true },
      });
      expect(res.status).toBe(422);
      expect(((await res.json()) as any).error.code).toBe('identity_method_not_supported');
    }
    const unconfirmed = await api(`/api/v1/diagnostic-sessions/${session.id}/identify`, {
      method: 'POST',
      token,
      body: { method: 'manual', model: 'DIR-X1860Z', confirmedByUser: false },
    });
    expect(unconfirmed.status).toBe(400);
    const emptyModel = await api(`/api/v1/diagnostic-sessions/${session.id}/identify`, {
      method: 'POST',
      token,
      body: { method: 'manual', model: '   ', confirmedByUser: true },
    });
    expect(emptyModel.status).toBe(400);

    const ok = await api(`/api/v1/diagnostic-sessions/${session.id}/identify`, {
      method: 'POST',
      token,
      body: { method: 'catalog_search', model: 'Huawei HG8145X6', firmwareOrOs: 'V5R020', confirmedByUser: true },
    });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as any;
    expect(body.session.device).toMatchObject({
      model: 'Huawei HG8145X6',
      firmwareOrOs: 'V5R020',
      source: 'self_reported',
      identifyMethod: 'catalog_search',
    });
    expect(body.session.device.identifiedAt).toBeTruthy();
  });

  it('supports the free no-measurement analysis path and persists the report', async () => {
    const { session, token } = await createSession({ product: 'mobile', symptom: 'lag', planMbps: null, device: { model: '', firmwareOrOs: '', source: 'unknown' } });
    const early = await api(`/api/v1/diagnostic-sessions/${session.id}/report`, { token });
    expect(early.status).toBe(409);

    const analyze = await api(`/api/v1/diagnostic-sessions/${session.id}/analyze`, { method: 'POST', token });
    expect(analyze.status).toBe(201);
    const body = (await analyze.json()) as any;
    expect(body.report.sessionId).toBe(session.id);
    expect(body.report.rulesVersion).toBe(RULES_VERSION);
    expect(body.report.outcome).toBe('no_measurement');
    expect(body.report.measurement).toBeNull();
    expect(body.report.diagnosis.paymentEligibility.eligible).toBe(false);
    expect(body.report.diagnosis.paymentEligibility.reasons).toEqual(
      expect.arrayContaining(['no_measurement', 'no_verified_fix_available', 'checkout_not_enabled']),
    );
    expect(body.report.diagnosis.findings.map((f: any) => f.ruleId)).toContain('MEAS-001');
    expect(body.report.diagnosis.priceSen).toBe(990);

    const report = await api(`/api/v1/diagnostic-sessions/${session.id}/report`, { token });
    expect(report.status).toBe(200);
    const rb = (await report.json()) as any;
    expect(rb.report.id).toBe(body.report.id);
    expect(rb.report.diagnosis).toEqual(body.report.diagnosis);

    const stored = await DB.prepare('SELECT COUNT(*) AS n FROM diagnostic_runs WHERE session_id = ?1').bind(session.id).first<{ n: number }>();
    expect(stored?.n).toBe(1);
    const state = await api(`/api/v1/diagnostic-sessions/${session.id}`, { token });
    expect(((await state.json()) as any).session.status).toBe('analyzed');

    // Re-analyzing supersedes the previous run rather than piling up current reports.
    const again = await api(`/api/v1/diagnostic-sessions/${session.id}/analyze`, { method: 'POST', token });
    expect(again.status).toBe(201);
    const current = await DB.prepare('SELECT COUNT(*) AS n FROM diagnostic_runs WHERE session_id = ?1 AND is_current = 1').bind(session.id).first<{ n: number }>();
    expect(current?.n).toBe(1);
  });

  it('rate-limits session creation per client window', async () => {
    const headers = { 'cf-connecting-ip': '203.0.113.77' };
    for (let i = 0; i < LIMITS.sessionCreateLimitPerTenMinutes; i += 1) {
      const res = await api('/api/v1/diagnostic-sessions', { body: sessionPayload({ product: 'mobile', planMbps: null }), headers });
      expect(res.status, `request ${i + 1}`).toBe(201);
    }
    const blocked = await api('/api/v1/diagnostic-sessions', { body: sessionPayload({ product: 'mobile', planMbps: null }), headers });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toMatch(/^[0-9]+$/);
    expect(((await blocked.json()) as any).error.code).toBe('rate_limited');
  });
});

describe('measurement gating and local-development probes', () => {
  it('keeps all measurement routes disabled in the default deployment configuration', async () => {
    for (const [method, path] of [
      ['GET', '/api/measure/ping'],
      ['GET', '/api/measure/download?bytes=16'],
      ['POST', '/api/measure/upload'],
    ] as [string, string][]) {
      const res = await api(path, { method, rawBody: method === 'POST' ? new Uint8Array(16) : undefined, headers: method === 'POST' ? { 'content-type': 'application/octet-stream' } : {} });
      expect(res.status, `${method} ${path}`).toBe(403);
      expect(((await res.json()) as any).error.code).toBe('local_measurements_disabled');
    }
    const health = await api('/api/v1/health');
    expect(((await health.json()) as any).measurement.scope).toBe('disabled');
  });

  it('requires BOTH local enablement and loopback host for probes', async () => {
    // Enabled but non-loopback host -> refused.
    const nonLoopback = await app.request(`${BASE}/api/measure/ping`, {}, localEnv);
    expect(nonLoopback.status).toBe(403);
    // Loopback host but not enabled -> refused.
    const notEnabled: Env = { ...baseEnv, LOCAL_MEASUREMENTS: '' };
    const disabled = await app.request('http://127.0.0.1:5173/api/measure/ping', {}, notEnabled);
    expect(disabled.status).toBe(403);
    // Both -> allowed.
    const allowed = await localApi('/api/measure/ping?n=1');
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get('cache-control')).toBe('no-store');
    expect(((await allowed.json()) as any).ok).toBe(true);
  });

  it('serves bounded local download and upload probes with real bytes', async () => {
    const health = await localApi('/api/v1/health');
    const hb = (await health.json()) as any;
    expect(hb.measurement.localDevelopmentEnabled).toBe(true);
    expect(hb.measurement.scope).toBe('local-development');
    expect(hb.measurement.internetMeasurementEnabled).toBe(false);

    const download = await localApi('/api/measure/download?bytes=1048576');
    expect(download.status).toBe(200);
    expect(download.headers.get('content-type')).toBe('application/octet-stream');
    expect(download.headers.get('x-netfix-scope')).toBe('local-development');
    expect(download.headers.get('cache-control')).toBe('no-store');
    const bytes = new Uint8Array(await download.arrayBuffer());
    expect(bytes.byteLength).toBe(1024 * 1024);
    // Payload must be random, not a trivially compressible all-zero buffer.
    expect(bytes.some((b) => b !== 0)).toBe(true);

    const small = await localApi('/api/measure/download?bytes=100');
    expect((await small.arrayBuffer()).byteLength).toBe(100);
    expect((await localApi('/api/measure/download?bytes=0')).status).toBe(400);
    expect((await localApi('/api/measure/download?bytes=1048577')).status).toBe(400);
    expect((await localApi('/api/measure/download?bytes=1e9')).status).toBe(400);

    const payload = new Uint8Array(1024 * 1024);
    crypto.getRandomValues(payload.subarray(0, 65536));
    const upload = await localApi('/api/measure/upload', {
      method: 'POST',
      rawBody: payload,
      headers: { 'content-type': 'application/octet-stream' },
    });
    expect(upload.status).toBe(200);
    expect(await upload.json()).toEqual({ ok: true, bytes: 1048576, scope: 'local-development' });

    const tooBig = new Uint8Array(1024 * 1024 + 1).fill(7);
    const rejectedUpload = await localApi('/api/measure/upload', {
      method: 'POST',
      rawBody: tooBig,
      headers: { 'content-type': 'application/octet-stream' },
    });
    expect(rejectedUpload.status).toBe(413);
    expect(((await rejectedUpload.json()) as any).error.code).toBe('payload_too_large');

    const wrongType = await localApi('/api/measure/upload', { method: 'POST', rawBody: payload, headers: { 'content-type': 'application/json' } });
    expect(wrongType.status).toBe(400);
    const empty = await localApi('/api/measure/upload', { method: 'POST', rawBody: new Uint8Array(0), headers: { 'content-type': 'application/octet-stream' } });
    expect(empty.status).toBe(400);
  });

  it('stores a local-dev result with server-assigned provenance and never unlocks payment', async () => {
    const { session, token } = await createSession();
    const res = await localApi(`/api/v1/diagnostic-sessions/${session.id}/test-results`, {
      method: 'POST',
      token,
      body: localResult({ provenance: 'measurement_endpoint_observed' }),
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as any;
    expect(body.measurement.scope).toBe('local-development');
    expect(body.measurement.provenance).toBe('browser_reported');
    expect(body.measurement.method).toBe('http-loopback-v1');
    expect(body.measurement.metrics.downloadMbps).toBe(83.89);
    expect(body.measurement.quality.flags).toEqual(expect.arrayContaining(['local_host_only', 'not_internet_performance']));
    expect(body.measurement.bytesDownloaded).toBe(1_050_000);

    const analyze = await localApi(`/api/v1/diagnostic-sessions/${session.id}/analyze`, { method: 'POST', token });
    expect(analyze.status).toBe(201);
    const ab = (await analyze.json()) as any;
    expect(ab.report.outcome).toBe('local_development_only');
    expect(ab.report.diagnosis.isInternetEvidence).toBe(false);
    expect(ab.report.diagnosis.paymentEligibility.eligible).toBe(false);
    expect(ab.report.diagnosis.paymentEligibility.reasons).toEqual(
      expect.arrayContaining(['local_development_measurement_only', 'no_verified_fix_available', 'checkout_not_enabled']),
    );
    expect(ab.report.diagnosis.findings.map((f: any) => f.ruleId)).toContain('MEAS-002');
    expect(ab.report.diagnosis.findings.map((f: any) => f.ruleId)).not.toContain('WIFI-001');
    expect(ab.report.diagnosis.findings.some((f: any) => f.actionable)).toBe(false);
    expect(ab.report.measurement.id).toBe(body.measurement.id);

    const report = await localApi(`/api/v1/diagnostic-sessions/${session.id}/report`, { token });
    const rb = (await report.json()) as any;
    expect(rb.report.outcome).toBe('local_development_only');
    expect(rb.report.measurement.scope).toBe('local-development');
  });

  it('keeps server-enforced local labels even when a client sends the maximum number of flags', async () => {
    const { session, token } = await createSession();
    const clientFlags = Array.from({ length: 12 }, (_, i) => `client_supplied_${i + 1}`);
    const res = await localApi(`/api/v1/diagnostic-sessions/${session.id}/test-results`, {
      method: 'POST',
      token,
      body: localResult({ quality: { complete: true, cancelled: false, timedOut: false, flags: clientFlags } }),
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as any;
    const flags: string[] = body.measurement.quality.flags;
    expect(flags.length).toBeLessThanOrEqual(12);
    expect(flags).toEqual(expect.arrayContaining(['local_host_only', 'not_internet_performance']));
    expect(flags.slice(0, 2)).toEqual(['local_host_only', 'not_internet_performance']);
  });

  it('rejects authorized-internet submissions while no authorized endpoint exists', async () => {
    const { session, token } = await createSession();
    const payload = localResult({ scope: 'authorized-internet', method: 'http-authorized-v1' });
    // Even under the local-enabled test environment and loopback host:
    const loopback = await localApi(`/api/v1/diagnostic-sessions/${session.id}/test-results`, { method: 'POST', token, body: payload });
    expect(loopback.status).toBe(403);
    expect(((await loopback.json()) as any).error.code).toBe('authorized_internet_measurement_unavailable');
    // And on the normal (deployed-like) configuration:
    const deployed = await api(`/api/v1/diagnostic-sessions/${session.id}/test-results`, { method: 'POST', token, body: payload });
    expect(deployed.status).toBe(403);
    expect(((await deployed.json()) as any).error.code).toBe('authorized_internet_measurement_unavailable');
    const rows = await DB.prepare('SELECT COUNT(*) AS n FROM measurement_results WHERE session_id = ?1').bind(session.id).first<{ n: number }>();
    expect(rows?.n).toBe(0);
  });

  it('rejects local submissions when local measurements are disabled', async () => {
    const { session, token } = await createSession();
    const res = await api(`/api/v1/diagnostic-sessions/${session.id}/test-results`, { method: 'POST', token, body: localResult() });
    expect(res.status).toBe(403);
    expect(((await res.json()) as any).error.code).toBe('local_measurements_disabled');
    // Local enabled, but non-loopback request -> also refused.
    const nonLoopback = await app.request(
      `${BASE}/api/v1/diagnostic-sessions/${session.id}/test-results`,
      { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(localResult()) },
      localEnv,
    );
    expect(nonLoopback.status).toBe(403);
    // Wrong token -> 404 even with local enabled.
    const wrongToken = await localApi(`/api/v1/diagnostic-sessions/${session.id}/test-results`, { method: 'POST', token: 'nfx_anon_' + 'B'.repeat(43), body: localResult() });
    expect(wrongToken.status).toBe(404);
  });

  it('validates local result quality, adapter and budget server-side', async () => {
    const { session, token } = await createSession();
    const path = `/api/v1/diagnostic-sessions/${session.id}/test-results`;
    const submit = (body: unknown) => localApi(path, { method: 'POST', token, body });

    const nullMetric = await submit(localResult({ metrics: { ...localResult().metrics, downloadMbps: null } }));
    expect(nullMetric.status).toBe(400);
    expect(((await nullMetric.json()) as any).error.code).toBe('invalid_metrics');

    const cancelledComplete = await submit(localResult({ quality: { complete: true, cancelled: true, timedOut: false, flags: [] } }));
    expect(cancelledComplete.status).toBe(400);
    expect(((await cancelledComplete.json()) as any).error.code).toBe('invalid_quality');

    const wrongAdapter = await submit(localResult({ adapterVersion: 'some-other-adapter' }));
    expect(wrongAdapter.status).toBe(400);
    expect(((await wrongAdapter.json()) as any).error.code).toBe('unsupported_adapter');

    const wrongMethod = await submit(localResult({ method: 'http-authorized-v1' }));
    expect(wrongMethod.status).toBe(400);

    const overBudget = await submit(localResult({ bytesDownloaded: 3_000_000, bytesUploaded: 1_000_000 }));
    expect(overBudget.status).toBe(400);
    expect(((await overBudget.json()) as any).error.code).toBe('budget_exceeded');

    const tooBig = await submit(localResult({ budgetBytes: 64 * 1024 * 1024 }));
    expect(tooBig.status).toBe(400);

    const invalidScope = await submit(localResult({ scope: 'fixture' }));
    expect(invalidScope.status).toBe(400);

    // A cancelled run is accepted honestly as incomplete evidence.
    const cancelled = await submit(
      localResult({
        metrics: { ...localResult().metrics, downloadMbps: null, downloadSampleCount: 0, httpRttMs: null, idleRttSampleCount: 1, uploadMbps: null, uploadSampleCount: 0 },
        quality: { complete: false, cancelled: true, timedOut: false, flags: ['cancelled'] },
        bytesDownloaded: 1000,
        bytesUploaded: 0,
      }),
    );
    expect(cancelled.status).toBe(201);
    const cb = (await cancelled.json()) as any;
    expect(cb.measurement.quality.complete).toBe(false);
    expect(cb.measurement.quality.cancelled).toBe(true);
    expect(cb.measurement.quality.flags).toEqual(expect.arrayContaining(['cancelled', 'incomplete', 'local_host_only', 'not_internet_performance']));

    const analyze = await localApi(`/api/v1/diagnostic-sessions/${session.id}/analyze`, { method: 'POST', token });
    const ab = (await analyze.json()) as any;
    expect(ab.report.outcome).toBe('local_development_only');
    expect(ab.report.diagnosis.paymentEligibility.eligible).toBe(false);

    // Over-sized JSON body for measurement submission.
    const huge = await localApi(path, { method: 'POST', token, rawBody: JSON.stringify({ ...localResult(), padding: 'y'.repeat(LIMITS.maxMeasurementBodyBytes + 50) }), headers: { 'content-type': 'application/json' } });
    expect(huge.status).toBe(413);
  });
});
