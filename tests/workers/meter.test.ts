import { describe, expect, it } from 'vitest';
import { env, SELF } from 'cloudflare:test';
import {
  CONSENT_VERSION,
  HTTP_METER_ADAPTER_VERSION,
  HTTP_METER_METHOD,
  MEASUREMENT_PROFILE_IDS,
} from '@netfix/shared';
import { buildTicketLimits, getMeasurementProfile, MEASUREMENT_PROFILES, PING_ALLOWANCE_BYTES, type MeterTicket } from '@netfix/measurement';
import { createApp } from '../../apps/edge-api/src/app';
import type { Env } from '../../apps/edge-api/src/env';
import { sha256Hex } from '../../apps/edge-api/src/security';

const BASE = 'http://example.com';
const LOCAL = 'http://127.0.0.1:5173';
const DB = (env as unknown as { DB: D1Database }).DB;
const baseEnv = env as unknown as Env;
const localEnv: Env = { ...baseEnv, LOCAL_MEASUREMENTS: 'true' };
const app = createApp();

let ipCounter = 0;
/** Unique synthetic client IP per test so fixed-window rate limits never cross tests. */
function nextIp(): string {
  ipCounter += 1;
  const octet = (ipCounter % 240) + 10;
  return `198.51.${Math.floor(ipCounter / 240) + 100}.${octet}`;
}

interface ApiOptions {
  method?: string;
  body?: unknown;
  rawBody?: BodyInit;
  token?: string;
  ticket?: string;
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
  if (options.ticket) headers.set('x-netfix-ticket', options.ticket);
  let body: BodyInit | undefined;
  if (options.rawBody !== undefined) body = options.rawBody;
  else if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    if (!headers.has('content-type')) headers.set('content-type', 'application/json');
  }
  if (options.token) headers.set('authorization', `Bearer ${options.token}`);
  return app.request(
    `${LOCAL}${path}`,
    { method: options.method ?? (body !== undefined ? 'POST' : 'GET'), headers, body },
    useEnv,
  );
}

function sessionPayload(overrides: Record<string, unknown> = {}) {
  return {
    locale: 'en',
    product: 'mobile',
    symptom: 'slow',
    provider: { name: 'Maxis', source: 'user_confirmed' },
    planMbps: 100,
    device: { model: '', firmwareOrOs: '', source: 'unknown' },
    consent: { accepted: true, version: CONSENT_VERSION },
    ...overrides,
  };
}

async function createSession(ip: string): Promise<{ session: Record<string, any>; token: string }> {
  const res = await api('/api/v1/diagnostic-sessions', { body: sessionPayload(), headers: { 'cf-connecting-ip': ip } });
  expect(res.status).toBe(201);
  return (await res.json()) as { session: Record<string, any>; token: string };
}

async function createLocalTicket(
  sessionId: string,
  token: string,
  profileId: string,
  ip: string,
  extra: Record<string, unknown> = {},
): Promise<MeterTicket> {
  const res = await localApi(
    `/api/v1/diagnostic-sessions/${sessionId}/measurement-tickets`,
    { token, body: { profileId, ...extra }, headers: { 'cf-connecting-ip': ip } },
    localEnv,
  );
  expect(res.status, await res.clone().text()).toBe(201);
  return ((await res.json()) as { ticket: MeterTicket }).ticket;
}

async function getTicket(id: string): Promise<Record<string, any>> {
  const row = await DB.prepare('SELECT * FROM measurement_tickets WHERE id = ?1').bind(id).first<Record<string, any>>();
  if (!row) throw new Error('ticket row missing');
  return row;
}

async function json(res: Response): Promise<any> {
  return (await res.json()) as any;
}

function meterResult(ticket: MeterTicket, row: Record<string, any>, overrides: Record<string, any> = {}) {
  const base = {
    scope: 'local-development',
    method: HTTP_METER_METHOD,
    adapterVersion: HTTP_METER_ADAPTER_VERSION,
    ticketId: ticket.id,
    profileId: ticket.profileId,
    profileVersion: ticket.profileVersion,
    metrics: {
      downloadMbps: 88.8,
      uploadMbps: 44.4,
      httpRttMs: 1.2,
      httpVariationMs: 0.3,
      loadedRttMs: null,
      loadedDownloadRttMs: null,
      loadedUploadRttMs: null,
      idleRttSampleCount: 5,
      loadedRttSampleCount: 0,
      downloadSampleCount: 2,
      uploadSampleCount: 2,
    },
    quality: { complete: true, cancelled: false, timedOut: false, throughputConfidence: 'high', interruptionCount: 0, flags: [] },
    bytesDownloaded: row.used_download_bytes,
    bytesUploaded: row.used_upload_bytes,
    budgetBytes: ticket.limits.budgetBytes,
    clientStartedAt: new Date(Date.now() - 5000).toISOString(),
    clientFinishedAt: new Date(Date.now() - 1000).toISOString(),
  };
  return {
    ...base,
    ...overrides,
    metrics: { ...base.metrics, ...(overrides.metrics ?? {}) },
    quality: { ...base.quality, ...(overrides.quality ?? {}) },
  };
}

describe('measurement ticket configuration gates', () => {
  it('keeps tickets and meter endpoints disabled unless every authorization setting is present', async () => {
    const ip = nextIp();
    const { session, token } = await createSession(ip);

    const health = await api('/api/v1/health');
    const hb = await json(health);
    expect(hb.measurement.scope).toBe('disabled');
    expect(hb.measurement.meterMethod).toBe(HTTP_METER_METHOD);
    expect(hb.measurement.meterVersion).toBe(HTTP_METER_ADAPTER_VERSION);
    expect(hb.measurement.profiles.map((p: any) => p.id).sort()).toEqual([...MEASUREMENT_PROFILE_IDS].sort());
    expect(hb.checkoutEnabled).toBe(false);

    const ticketRes = await api(`/api/v1/diagnostic-sessions/${session.id}/measurement-tickets`, {
      token,
      body: { profileId: 'mobile_quick_health' },
      headers: { 'cf-connecting-ip': nextIp() },
    });
    expect(ticketRes.status).toBe(403);
    expect((await json(ticketRes)).error.code).toBe('measurement_unavailable');

    const ping = await api('/api/measure/v1/ping?n=1');
    expect(ping.status).toBe(403);
    expect((await json(ping)).error.code).toBe('measurement_unavailable');

    const complete = {
      MEASUREMENT_INTERNET_ENABLED: 'true',
      MEASUREMENT_ENDPOINT_ORIGIN: 'https://meter.example.net',
      MEASUREMENT_PROVIDER_ID: 'netfix-my-test-edge',
    };
    const incomplete: Env[] = [
      { ...baseEnv, ...complete, MEASUREMENT_INTERNET_ENABLED: 'false' },
      { ...baseEnv, ...complete, MEASUREMENT_INTERNET_ENABLED: '' },
      { ...baseEnv, ...complete, MEASUREMENT_ENDPOINT_ORIGIN: '' },
      { ...baseEnv, ...complete, MEASUREMENT_PROVIDER_ID: '' },
      { ...baseEnv, MEASUREMENT_MODE: 'authorized', MEASUREMENT_INTERNET_ENABLED: 'true' },
      { ...baseEnv, ...complete, MEASUREMENT_PROVIDER_ID: 'x' },
      { ...baseEnv, ...complete, MEASUREMENT_PROVIDER_ID: 'bad provider id' },
      { ...baseEnv, ...complete, MEASUREMENT_ENDPOINT_ORIGIN: 'http://meter.example.net' },
      { ...baseEnv, ...complete, MEASUREMENT_ENDPOINT_ORIGIN: 'https://meter.example.net/path' },
      { ...baseEnv, ...complete, MEASUREMENT_ENDPOINT_ORIGIN: 'https://user:pass@meter.example.net' },
      { ...baseEnv, ...complete, MEASUREMENT_ENDPOINT_ORIGIN: 'https://meter.example.net/?x=1' },
    ];
    for (const forced of incomplete) {
      const h = await app.request('https://meter.example.net/api/v1/health', {}, forced);
      const body = await json(h);
      expect(body.measurement.internetMeasurementEnabled, JSON.stringify(forced)).toBe(false);
      expect(body.measurement.scope).toBe('disabled');
      const p = await app.request('https://meter.example.net/api/measure/v1/ping', {}, forced);
      expect(p.status).toBe(403);
      expect((await json(p)).error.code).toBe('measurement_unavailable');
    }

    // Complete configuration only enables the exact configured HTTPS origin, never another host.
    const authorizedEnv: Env = { ...baseEnv, ...complete };
    const wrongOrigin = await app.request(`${BASE}/api/v1/health`, {}, authorizedEnv);
    expect((await json(wrongOrigin)).measurement.scope).toBe('disabled');
    const wrongTicket = await app.request(
      `${BASE}/api/v1/diagnostic-sessions/${session.id}/measurement-tickets`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'cf-connecting-ip': nextIp() },
        body: JSON.stringify({ profileId: 'mobile_quick_health' }),
      },
      authorizedEnv,
    );
    expect(wrongTicket.status).toBe(403);
    expect((await json(wrongTicket)).error.code).toBe('measurement_unavailable');

    const authorizedHealth = await json(await app.request('https://meter.example.net/api/v1/health', {}, authorizedEnv));
    expect(authorizedHealth.measurement.scope).toBe('authorized-internet');
    expect(authorizedHealth.measurement.internetMeasurementEnabled).toBe(true);
    expect(authorizedHealth.measurement.localDevelopmentEnabled).toBe(false);
    expect(authorizedHealth.checkoutEnabled).toBe(false);

    const issued = await app.request(
      'https://meter.example.net/api/v1/diagnostic-sessions/' + session.id + '/measurement-tickets',
      {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'cf-connecting-ip': nextIp() },
        body: JSON.stringify({ profileId: 'mobile_quick_health' }),
      },
      authorizedEnv,
    );
    expect(issued.status).toBe(201);
    const ticket = (await json(issued)).ticket as MeterTicket;
    expect(ticket.scope).toBe('authorized-internet');
    expect(ticket.providerId).toBe('netfix-my-test-edge');
    expect(ticket.endpoints.ping).toBe('https://meter.example.net/api/measure/v1/ping');

    // In-process plumbing check only; no real internet endpoint is contacted anywhere in this suite.
    const pingGateway = await app.request(
      'https://meter.example.net/api/measure/v1/ping?n=1',
      { headers: { 'x-netfix-ticket': ticket.token } },
      authorizedEnv,
    );
    expect(pingGateway.status).toBe(200);
    expect(pingGateway.headers.get('x-netfix-scope')).toBe('authorized-internet');
  });
});

describe('measurement ticket issuance', () => {
  it('validates session ownership, profiles and explicit consent, and stores only a token hash', async () => {
    const ip = nextIp();
    const { session, token } = await createSession(ip);

    const unauth = await localApi(`/api/v1/diagnostic-sessions/${session.id}/measurement-tickets`, {
      body: { profileId: 'mobile_quick_health' },
      headers: { 'cf-connecting-ip': ip },
    });
    expect(unauth.status).toBe(404);

    const unknown = await localApi(`/api/v1/diagnostic-sessions/${session.id}/measurement-tickets`, {
      token,
      body: { profileId: 'not_a_profile' },
      headers: { 'cf-connecting-ip': ip },
    });
    expect(unknown.status).toBe(400);
    expect((await json(unknown)).error.code).toBe('invalid_request');

    for (const profileId of ['mobile_advanced_diagnosis', 'mobile_full_5g', 'home_wifi', 'broadband_4g5g']) {
      for (const extra of [{}, { explicitConsent: false }]) {
        const res = await localApi(`/api/v1/diagnostic-sessions/${session.id}/measurement-tickets`, {
          token,
          body: { profileId, ...extra },
          headers: { 'cf-connecting-ip': ip },
        });
        expect(res.status, `${profileId} without consent`).toBe(400);
        const body = await json(res);
        expect(body.error.code).toBe('explicit_consent_required');
        expect(body.error.details.profileId).toBe(profileId);
      }
    }
    let count = await DB.prepare('SELECT COUNT(*) AS n FROM measurement_tickets WHERE session_id = ?1').bind(session.id).first<{ n: number }>();
    expect(count?.n).toBe(0);

    const quick = await createLocalTicket(session.id, token, 'mobile_quick_health', ip);
    const profile = getMeasurementProfile('mobile_quick_health')!;
    expect(quick.scope).toBe('local-development');
    expect(quick.providerId).toBe('local-development');
    expect(quick.method).toBe(HTTP_METER_METHOD);
    expect(quick.adapterVersion).toBe(HTTP_METER_ADAPTER_VERSION);
    expect(quick.profileId).toBe('mobile_quick_health');
    expect(quick.profileVersion).toBe(profile.version);
    expect(quick.token).toMatch(/^nfx_tkt_[A-Za-z0-9_-]{43}$/);
    expect(quick.limits).toEqual(buildTicketLimits(profile));
    expect(quick.endpoints).toEqual({
      ping: `${LOCAL}/api/measure/v1/ping`,
      download: `${LOCAL}/api/measure/v1/download`,
      upload: `${LOCAL}/api/measure/v1/upload`,
    });
    expect(Date.parse(quick.expiresAt) - Date.parse(quick.issuedAt)).toBeGreaterThanOrEqual(profile.timeoutMs + 60_000);
    expect(Date.parse(quick.expiresAt) - Date.parse(quick.issuedAt)).toBeLessThanOrEqual(600_000);

    const row = await getTicket(quick.id);
    expect(row.status).toBe('active');
    expect(row.token_hash).toBe(await sha256Hex(quick.token));
    expect(row.token_hash).not.toBe(quick.token);
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.scope).toBe('local-development');
    expect(row.used_download_bytes).toBe(0);
    expect(row.used_upload_bytes).toBe(0);
    expect(JSON.stringify(row)).not.toContain(quick.token);

    // Explicit consent unlocks the larger profiles; the hard limits still come from the server table.
    const home = await createLocalTicket(session.id, token, 'home_wifi', ip, { explicitConsent: true });
    const homeLimits = buildTicketLimits(MEASUREMENT_PROFILES.home_wifi);
    expect(home.limits).toEqual(homeLimits);
    expect(home.limits.budgetBytes).toBeGreaterThanOrEqual(50_000_000);
    expect(home.limits.budgetBytes).toBeLessThanOrEqual(200_000_000);
    const latest = await getTicket(home.id);
    expect(latest.max_download_bytes).toBe(homeLimits.downloadBytes);
    expect(latest.max_upload_bytes).toBe(homeLimits.uploadBytes);
    expect(latest.budget_bytes).toBe(homeLimits.budgetBytes);
  });

  it('rate-limits ticket issuance per client window', async () => {
    const sessionIp = nextIp();
    const ticketIp = nextIp();
    const { session, token } = await createSession(sessionIp);
    for (let i = 0; i < 12; i += 1) {
      const res = await localApi(`/api/v1/diagnostic-sessions/${session.id}/measurement-tickets`, {
        token,
        body: { profileId: 'mobile_quick_health' },
        headers: { 'cf-connecting-ip': ticketIp },
      });
      expect(res.status, `ticket ${i + 1}`).toBe(201);
    }
    const blocked = await localApi(`/api/v1/diagnostic-sessions/${session.id}/measurement-tickets`, {
      token,
      body: { profileId: 'mobile_quick_health' },
      headers: { 'cf-connecting-ip': ticketIp },
    });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toMatch(/^[0-9]+$/);
    expect((await json(blocked)).error.code).toBe('rate_limited');
  });

  it('enforces per-session ticket count and cumulative data budget', async () => {
    // Cumulative budget: two full 5G tickets would be ~560 MB, above the 500 MB session cap.
    const ipA = nextIp();
    const a = await createSession(nextIp());
    const first = await createLocalTicket(a.session.id, a.token, 'mobile_full_5g', ipA, { explicitConsent: true });
    const fullLimits = buildTicketLimits(MEASUREMENT_PROFILES.mobile_full_5g);
    expect(first.limits.budgetBytes).toBe(fullLimits.budgetBytes);
    const second = await localApi(`/api/v1/diagnostic-sessions/${a.session.id}/measurement-tickets`, {
      token: a.token,
      body: { profileId: 'mobile_full_5g', explicitConsent: true },
      headers: { 'cf-connecting-ip': ipA },
    });
    expect(second.status).toBe(429);
    expect((await json(second)).error.code).toBe('session_measurement_budget_exhausted');

    // Count cap: 24 tickets per session, across several client IPs so the per-client limit is not hit.
    const b = await createSession(nextIp());
    let made = 0;
    for (let group = 0; group < 3; group += 1) {
      const ip = nextIp();
      for (let i = 0; i < 8; i += 1) {
        const res = await localApi(`/api/v1/diagnostic-sessions/${b.session.id}/measurement-tickets`, {
          token: b.token,
          body: { profileId: 'mobile_quick_health' },
          headers: { 'cf-connecting-ip': ip },
        });
        expect(res.status, `ticket ${made + 1}`).toBe(201);
        made += 1;
      }
    }
    expect(made).toBe(24);
    const over = await localApi(`/api/v1/diagnostic-sessions/${b.session.id}/measurement-tickets`, {
      token: b.token,
      body: { profileId: 'mobile_quick_health' },
      headers: { 'cf-connecting-ip': nextIp() },
    });
    expect(over.status).toBe(429);
    expect((await json(over)).error.code).toBe('session_test_limit_reached');
  });
});

describe('ticket-authenticated meter endpoints (loopback local development only)', () => {
  it('authenticates the ticket, serves real bytes and accounts every request', async () => {
    const ip = nextIp();
    const { session, token } = await createSession(ip);
    const ticket = await createLocalTicket(session.id, token, 'mobile_quick_health', ip);
    const profile = getMeasurementProfile('mobile_quick_health')!;
    const limits = buildTicketLimits(profile);

    // Missing, malformed and unknown capabilities are refused.
    const noTicket = await localApi('/api/measure/v1/ping?n=1', { headers: { 'cf-connecting-ip': ip } });
    expect(noTicket.status).toBe(401);
    expect((await json(noTicket)).error.code).toBe('ticket_required');
    const malformed = await localApi('/api/measure/v1/ping?n=1', {
      headers: { 'x-netfix-ticket': 'not-a-ticket', 'cf-connecting-ip': ip },
    });
    expect(malformed.status).toBe(401);
    const unknown = await localApi('/api/measure/v1/ping?n=1', {
      headers: { 'x-netfix-ticket': `nfx_tkt_${'A'.repeat(43)}`, 'cf-connecting-ip': ip },
    });
    expect(unknown.status).toBe(403);
    expect((await json(unknown)).error.code).toBe('ticket_invalid');
    let row = await getTicket(ticket.id);
    expect(row.used_download_bytes).toBe(0);
    expect(row.ping_requests_used).toBe(0);

    // 1) Ping reserves the fixed per-ping download allowance and one ping request.
    const ping = await localApi('/api/measure/v1/ping?n=1&nonce=abc', { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } });
    expect(ping.status).toBe(200);
    expect(ping.headers.get('cache-control')).toContain('no-store');
    expect(ping.headers.get('x-netfix-scope')).toBe('local-development');
    expect(await ping.json()).toMatchObject({ ok: true, n: '1' });
    row = await getTicket(ticket.id);
    expect(row.used_download_bytes).toBe(PING_ALLOWANCE_BYTES);
    expect(row.ping_requests_used).toBe(1);
    expect(row.first_request_at).toBeTruthy();
    expect(row.last_request_at).toBeTruthy();

    // 2) Download serves exactly the declared amount of random bytes inside the request cap.
    const dlNoTicket = await localApi('/api/measure/v1/download?bytes=1000', { headers: { 'cf-connecting-ip': ip } });
    expect(dlNoTicket.status).toBe(401);
    const dl = await localApi('/api/measure/v1/download?bytes=1000', { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } });
    expect(dl.status).toBe(200);
    expect(dl.headers.get('content-type')).toBe('application/octet-stream');
    expect(dl.headers.get('content-length')).toBe('1000');
    expect(dl.headers.get('cache-control')).toContain('no-store');
    expect(dl.headers.get('x-netfix-scope')).toBe('local-development');
    const bytes = new Uint8Array(await dl.arrayBuffer());
    expect(bytes.byteLength).toBe(1000);
    expect(bytes.some((b) => b !== 0)).toBe(true);
    row = await getTicket(ticket.id);
    expect(row.used_download_bytes).toBe(PING_ALLOWANCE_BYTES + 1000);
    expect(row.download_requests_used).toBe(1);

    for (const query of ['bytes=0', 'bytes=abc', 'bytes=2000001', '']) {
      const bad = await localApi(`/api/measure/v1/download?${query}`, { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } });
      expect(bad.status, query).toBe(400);
    }
    const overRequest = await localApi('/api/measure/v1/download?bytes=2000001', { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } });
    expect((await json(overRequest)).error.code).toBe('request_too_large');
    row = await getTicket(ticket.id);
    expect(row.used_download_bytes).toBe(PING_ALLOWANCE_BYTES + 1000);
    expect(row.download_requests_used).toBe(1);

    // 3) Upload must be octet-stream, matches the declared byte count, and is accounted before reading.
    const wrongType = await localApi('/api/measure/v1/upload?bytes=1024', {
      method: 'POST',
      rawBody: new Uint8Array(1024).fill(7),
      ticket: ticket.token,
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
    });
    expect(wrongType.status).toBe(400);
    expect((await json(wrongType)).error.code).toBe('invalid_content_type');
    row = await getTicket(ticket.id);
    expect(row.upload_requests_used).toBe(0);

    const upload = await localApi('/api/measure/v1/upload?bytes=1024', {
      method: 'POST',
      rawBody: new Uint8Array(1024).fill(7),
      ticket: ticket.token,
      headers: { 'content-type': 'application/octet-stream', 'cf-connecting-ip': ip },
    });
    expect(upload.status).toBe(200);
    expect(upload.headers.get('cache-control')).toContain('no-store');
    expect(await upload.json()).toEqual({ ok: true, bytes: 1024, scope: 'local-development' });
    row = await getTicket(ticket.id);
    expect(row.used_upload_bytes).toBe(1024);
    expect(row.upload_requests_used).toBe(1);

    // A truncated attempt is refused but still consumes the reserved allowance.
    const truncated = await localApi('/api/measure/v1/upload?bytes=1024', {
      method: 'POST',
      rawBody: new Uint8Array(512).fill(7),
      ticket: ticket.token,
      headers: { 'content-type': 'application/octet-stream', 'cf-connecting-ip': ip },
    });
    expect(truncated.status).toBe(400);
    const truncatedBody = await json(truncated);
    expect(truncatedBody.error.code).toBe('upload_incomplete');
    expect(truncatedBody.error.details).toMatchObject({ declaredBytes: 1024, receivedBytes: 512 });
    row = await getTicket(ticket.id);
    expect(row.used_upload_bytes).toBe(2048);
    expect(row.upload_requests_used).toBe(2);

    // An oversized attempt is refused at the cap; the reservation for the declared bytes remains used.
    const oversized = await localApi('/api/measure/v1/upload?bytes=512', {
      method: 'POST',
      rawBody: new Uint8Array(1024).fill(7),
      ticket: ticket.token,
      headers: { 'content-type': 'application/octet-stream', 'cf-connecting-ip': ip },
    });
    expect(oversized.status).toBe(413);
    expect((await json(oversized)).error.code).toBe('payload_too_large');
    row = await getTicket(ticket.id);
    expect(row.used_upload_bytes).toBe(2560);
    expect(row.upload_requests_used).toBe(3);
    expect(row.used_download_bytes + row.used_upload_bytes).toBeLessThanOrEqual(limits.budgetBytes);
  });

  it('atomically refuses concurrent downloads that would together exceed the ticket allowance', async () => {
    const ip = nextIp();
    const { session, token } = await createSession(ip);
    const ticket = await createLocalTicket(session.id, token, 'mobile_quick_health', ip);

    // Request allowance is 3,001,280 bytes; two concurrent 2 MB downloads cannot both fit.
    const url = '/api/measure/v1/download?bytes=2000000';
    const [r1, r2] = await Promise.all([
      localApi(url, { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } }),
      localApi(url, { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } }),
    ]);
    const outcome = await Promise.all(
      [r1, r2].map(async (res) => {
        if (res.status === 200) return { status: res.status, bytes: (await res.arrayBuffer()).byteLength, code: null as string | null };
        const body = await json(res);
        return { status: res.status, bytes: 0, code: body.error.code as string | null };
      }),
    );
    outcome.sort((a, b) => a.status - b.status);
    expect(outcome.map((o) => o.status)).toEqual([200, 403]);
    expect(outcome[0]!.bytes).toBe(2_000_000);
    expect(outcome[1]!.code).toBe('ticket_allowance_exhausted');

    const row = await getTicket(ticket.id);
    expect(row.used_download_bytes).toBe(2_000_000);
    expect(row.download_requests_used).toBe(1);
    expect(row.status).toBe('active');
  });

  it('refuses expired tickets without serving bytes', async () => {
    const ip = nextIp();
    const { session, token } = await createSession(ip);
    const ticket = await createLocalTicket(session.id, token, 'mobile_quick_health', ip);
    await DB.prepare('UPDATE measurement_tickets SET expires_at = ?2 WHERE id = ?1')
      .bind(ticket.id, new Date(Date.now() - 1000).toISOString())
      .run();

    const ping = await localApi('/api/measure/v1/ping?n=1', { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } });
    expect(ping.status).toBe(403);
    expect((await json(ping)).error.code).toBe('ticket_expired');
    expect((await getTicket(ticket.id)).status).toBe('expired');
    expect((await getTicket(ticket.id)).used_download_bytes).toBe(0);

    const submit = await localApi(`/api/v1/diagnostic-sessions/${session.id}/test-results`, {
      method: 'POST',
      token,
      ticket: undefined,
      body: meterResult(ticket, { used_download_bytes: 0, used_upload_bytes: 0 }),
      headers: { 'cf-connecting-ip': ip },
    });
    expect(submit.status).toBe(403);
    expect((await json(submit)).error.code).toBe('ticket_expired');
  });
});

describe('ticket-governed measurement evidence', () => {
  it('stores meter evidence with server-derived labels and confidence, then enforces one-use replay protection', async () => {
    const ip = nextIp();
    const { session, token } = await createSession(ip);
    const ticket = await createLocalTicket(session.id, token, 'mobile_quick_health', ip);

    const ping = await localApi('/api/measure/v1/ping?n=1', { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } });
    expect(ping.status).toBe(200);
    await ping.arrayBuffer();
    const dl = await localApi('/api/measure/v1/download?bytes=200000', { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } });
    expect(dl.status).toBe(200);
    expect((await dl.arrayBuffer()).byteLength).toBe(200_000);
    const up = await localApi('/api/measure/v1/upload?bytes=50000', {
      method: 'POST',
      rawBody: new Uint8Array(50000).fill(9),
      ticket: ticket.token,
      headers: { 'content-type': 'application/octet-stream', 'cf-connecting-ip': ip },
    });
    expect(up.status).toBe(200);
    await up.arrayBuffer();

    let row = await getTicket(ticket.id);
    expect(row.used_download_bytes).toBe(PING_ALLOWANCE_BYTES + 200_000);
    expect(row.used_upload_bytes).toBe(50_000);
    expect(row.ping_requests_used).toBe(1);
    expect(row.download_requests_used).toBe(1);
    expect(row.upload_requests_used).toBe(1);

    const payload = meterResult(ticket, row);
    const submit = await localApi(`/api/v1/diagnostic-sessions/${session.id}/test-results`, {
      method: 'POST',
      token,
      body: { ...payload, provenance: 'measurement_endpoint_observed' },
      headers: { 'cf-connecting-ip': ip },
    });
    expect(submit.status, await submit.clone().text()).toBe(201);
    const body = await json(submit);
    const m = body.measurement;
    expect(m.scope).toBe('local-development');
    expect(m.provenance).toBe('browser_reported');
    expect(m.method).toBe(HTTP_METER_METHOD);
    expect(m.adapterVersion).toBe(HTTP_METER_ADAPTER_VERSION);
    expect(m.ticketId).toBe(ticket.id);
    expect(m.bytesDownloaded).toBe(row.used_download_bytes);
    expect(m.bytesUploaded).toBe(50_000);
    expect(m.budgetBytes).toBe(ticket.limits.budgetBytes);
    expect(m.clientStartedAt).toBe(payload.clientStartedAt);
    expect(m.clientFinishedAt).toBe(payload.clientFinishedAt);

    // The client claimed "high" confidence for a low-budget screening profile. The server recomputes it.
    expect(payload.quality.throughputConfidence).toBe('high');
    expect(m.quality.throughputConfidence).toBe('low');
    expect(m.quality.complete).toBe(true);
    expect(m.quality.cancelled).toBe(false);
    expect(m.quality.timedOut).toBe(false);
    expect(m.quality.flags.length).toBeLessThanOrEqual(12);
    expect(m.quality.flags.slice(0, 2)).toEqual(['local_host_only', 'not_internet_performance']);
    expect(m.quality.flags).toEqual(
      expect.arrayContaining(['packet_loss_not_measured', 'throughput_estimate_not_max_speed', 'screening_budget_only']),
    );
    expect(m.metrics.packetLossPercent).toBeNull();
    expect(m.metrics.downloadMbps).toBe(88.8);
    expect(m.metrics.uploadMbps).toBe(44.4);

    expect(m.serverObservation).toMatchObject({
      ticketId: ticket.id,
      profileId: 'mobile_quick_health',
      profileVersion: ticket.profileVersion,
      providerId: 'local-development',
      endpointOrigin: LOCAL,
      downloadBytesObserved: row.used_download_bytes,
      uploadBytesObserved: 50_000,
      pingRequests: 1,
      downloadRequests: 1,
      uploadRequests: 1,
      firstRequestAt: row.first_request_at,
      lastRequestAt: row.last_request_at,
    });
    expect(typeof m.serverObservation.completedAt).toBe('string');

    row = await getTicket(ticket.id);
    expect(row.status).toBe('completed');
    expect(row.completed_at).toBeTruthy();
    expect(row.result_measurement_id).toBe(m.id);
    const stored = await DB.prepare('SELECT * FROM measurement_results WHERE id = ?1').bind(m.id).first<Record<string, any>>();
    expect(stored?.ticket_id).toBe(ticket.id);
    expect(stored?.scope).toBe('local-development');
    expect(stored?.provenance).toBe('browser_reported');
    expect((await getTicket(ticket.id)).expires_at > row.completed_at!).toBe(true);

    // Local meter evidence is still local-only for deterministic rules and cannot unlock payment.
    const analyze = await localApi(`/api/v1/diagnostic-sessions/${session.id}/analyze`, {
      method: 'POST',
      token,
      headers: { 'cf-connecting-ip': ip },
    });
    expect(analyze.status).toBe(201);
    const report = (await json(analyze)).report;
    expect(report.outcome).toBe('local_development_only');
    expect(report.diagnosis.isInternetEvidence).toBe(false);
    expect(report.diagnosis.paymentEligibility.eligible).toBe(false);
    expect(report.measurement.id).toBe(m.id);

    // Replaying the exact submission or reusing the ticket is refused.
    const replay = await localApi(`/api/v1/diagnostic-sessions/${session.id}/test-results`, {
      method: 'POST',
      token,
      body: payload,
      headers: { 'cf-connecting-ip': ip },
    });
    expect(replay.status).toBe(409);
    expect((await json(replay)).error.code).toBe('ticket_already_used');

    const reuseDownload = await localApi('/api/measure/v1/download?bytes=100', { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } });
    expect(reuseDownload.status).toBe(409);
    expect((await json(reuseDownload)).error.code).toBe('ticket_already_used');
    const reusePing = await localApi('/api/measure/v1/ping?n=1', { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } });
    expect(reusePing.status).toBe(409);

    const count = await DB.prepare('SELECT COUNT(*) AS n FROM measurement_results WHERE ticket_id = ?1').bind(ticket.id).first<{ n: number }>();
    expect(count?.n).toBe(1);
  });

  it('allows exactly one of two concurrent submissions for the same ticket', async () => {
    const ip = nextIp();
    const { session, token } = await createSession(ip);
    const ticket = await createLocalTicket(session.id, token, 'mobile_quick_health', ip);
    const ping = await localApi('/api/measure/v1/ping?n=1', { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } });
    await ping.arrayBuffer();
    const row = await getTicket(ticket.id);
    const payload = meterResult(ticket, row, {
      metrics: { downloadMbps: null, uploadMbps: null, httpRttMs: 1.2, httpVariationMs: null, idleRttSampleCount: 1, downloadSampleCount: 0, uploadSampleCount: 0 },
      quality: { complete: false, throughputConfidence: 'none', flags: ['cancelled_by_user'] },
      clientStartedAt: new Date(Date.now() - 1000).toISOString(),
      clientFinishedAt: new Date(Date.now() - 500).toISOString(),
    });
    const [a, b] = await Promise.all([
      localApi(`/api/v1/diagnostic-sessions/${session.id}/test-results`, { method: 'POST', token, body: payload, headers: { 'cf-connecting-ip': ip } }),
      localApi(`/api/v1/diagnostic-sessions/${session.id}/test-results`, { method: 'POST', token, body: payload, headers: { 'cf-connecting-ip': ip } }),
    ]);
    const statuses = [a.status, b.status].sort((x, y) => x - y);
    expect(statuses).toEqual([201, 409]);
    for (const res of [a, b]) {
      if (res.status === 409) expect((await json(res)).error.code).toBe('ticket_already_used');
      else await res.arrayBuffer();
    }
    const count = await DB.prepare('SELECT COUNT(*) AS n FROM measurement_results WHERE ticket_id = ?1').bind(ticket.id).first<{ n: number }>();
    expect(count?.n).toBe(1);
    const after = await getTicket(ticket.id);
    expect(after.status).toBe('completed');
    expect(after.result_measurement_id).toBeTruthy();
    expect(after.download_requests_used).toBe(0);
  });

  it('rejects mismatched, tampered, incomplete or out-of-ledger submissions without burning the ticket', async () => {
    const ipA = nextIp();
    const a = await createSession(nextIp());
    const b = await createSession(nextIp());
    const ticket = await createLocalTicket(a.session.id, a.token, 'mobile_quick_health', ipA);
    await (await localApi('/api/measure/v1/ping?n=1', { ticket: ticket.token, headers: { 'cf-connecting-ip': ipA } })).arrayBuffer();
    await (await localApi('/api/measure/v1/download?bytes=1000', { ticket: ticket.token, headers: { 'cf-connecting-ip': ipA } })).arrayBuffer();
    await (await localApi('/api/measure/v1/upload?bytes=1024', {
      method: 'POST',
      rawBody: new Uint8Array(1024).fill(1),
      ticket: ticket.token,
      headers: { 'content-type': 'application/octet-stream', 'cf-connecting-ip': ipA },
    })).arrayBuffer();
    const row = await getTicket(ticket.id);
    const good = meterResult(ticket, row);
    const submitPath = (sessionId: string) => `/api/v1/diagnostic-sessions/${sessionId}/test-results`;
    const submitA = (body: unknown, useEnv: Env = localEnv) =>
      localApi(submitPath(a.session.id), { method: 'POST', token: a.token, body, headers: { 'cf-connecting-ip': ipA } }, useEnv);

    // Ticket belongs to session A, not session B.
    const otherSession = await localApi(submitPath(b.session.id), {
      method: 'POST',
      token: b.token,
      body: good,
      headers: { 'cf-connecting-ip': ipA },
    });
    expect(otherSession.status).toBe(403);
    expect((await json(otherSession)).error.code).toBe('ticket_invalid');

    // Local meter evidence cannot be submitted on the deployed-like configuration.
    const deployed = await api(submitPath(a.session.id), { method: 'POST', token: a.token, body: good, headers: { 'cf-connecting-ip': ipA } });
    expect(deployed.status).toBe(403);
    expect((await json(deployed)).error.code).toBe('measurement_unavailable');

    const cases: { name: string; body: Record<string, any>; status: number; code: string }[] = [
      { name: 'wrong adapter version', body: { ...good, adapterVersion: 'http-meter-9.9.9' }, status: 400, code: 'unsupported_adapter' },
      { name: 'missing ticket fields', body: { ...good, ticketId: undefined, profileId: undefined, profileVersion: undefined }, status: 400, code: 'invalid_ticket_submission' },
      { name: 'wrong profile', body: { ...good, profileId: 'mobile_free_diagnosis' }, status: 400, code: 'ticket_mismatch' },
      { name: 'wrong profile version', body: { ...good, profileVersion: '9.9.9' }, status: 400, code: 'ticket_mismatch' },
      { name: 'wrong budget', body: { ...good, budgetBytes: ticket.limits.budgetBytes + 1 }, status: 400, code: 'ticket_mismatch' },
      { name: 'scope escalation', body: { ...good, scope: 'authorized-internet' }, status: 400, code: 'ticket_mismatch' },
      { name: 'complete but cancelled', body: { ...good, quality: { ...good.quality, cancelled: true } }, status: 400, code: 'invalid_quality' },
      { name: 'complete but timed out', body: { ...good, quality: { ...good.quality, timedOut: true } }, status: 400, code: 'invalid_quality' },
      { name: 'complete but inconclusive', body: { ...good, quality: { ...good.quality, inconclusive: true } }, status: 400, code: 'invalid_quality' },
      { name: 'download bytes above ledger', body: { ...good, bytesDownloaded: row.used_download_bytes + 1 }, status: 400, code: 'bytes_exceed_server_observation' },
      { name: 'upload bytes above ledger', body: { ...good, bytesUploaded: row.used_upload_bytes + 1 }, status: 400, code: 'bytes_exceed_server_observation' },
      {
        name: 'throughput with zero bytes',
        body: { ...good, bytesDownloaded: 0, bytesUploaded: 0, metrics: { ...good.metrics, downloadMbps: 50, uploadMbps: 20 } },
        status: 400,
        code: 'invalid_metrics',
      },
      { name: 'complete without upload speed', body: { ...good, metrics: { ...good.metrics, uploadMbps: null } }, status: 400, code: 'invalid_metrics' },
      { name: 'complete without samples', body: { ...good, metrics: { ...good.metrics, downloadSampleCount: 0 } }, status: 400, code: 'invalid_metrics' },
      { name: 'throughput without latency', body: { ...good, metrics: { ...good.metrics, httpRttMs: null } }, status: 400, code: 'invalid_metrics' },
      {
        name: 'loaded latency count without value',
        body: { ...good, metrics: { ...good.metrics, loadedRttSampleCount: 2, loadedRttMs: null } },
        status: 400,
        code: 'invalid_metrics',
      },
      {
        name: 'loaded latency value without count',
        body: { ...good, metrics: { ...good.metrics, loadedRttSampleCount: 0, loadedRttMs: 5 } },
        status: 400,
        code: 'invalid_metrics',
      },
      {
        name: 'implausible client timestamps',
        body: { ...good, clientStartedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(), clientFinishedAt: new Date(Date.now() - 29 * 60 * 1000).toISOString() },
        status: 400,
        code: 'implausible_timestamps',
      },
      {
        name: 'finished before started',
        body: { ...good, clientStartedAt: new Date(Date.now() - 1000).toISOString(), clientFinishedAt: new Date(Date.now() - 5000).toISOString() },
        status: 400,
        code: 'implausible_timestamps',
      },
    ];

    for (const testCase of cases) {
      const res = await submitA(testCase.body);
      expect(res.status, testCase.name).toBe(testCase.status);
      expect((await json(res)).error.code, testCase.name).toBe(testCase.code);
    }

    let after = await getTicket(ticket.id);
    expect(after.status).toBe('active');
    expect(after.result_measurement_id).toBeNull();
    expect(after.used_download_bytes).toBe(row.used_download_bytes);
    let count = await DB.prepare('SELECT COUNT(*) AS n FROM measurement_results WHERE ticket_id = ?1').bind(ticket.id).first<{ n: number }>();
    expect(count?.n).toBe(0);

    // A cancelled/incomplete honest result is accepted once; it cannot claim reliable throughput.
    const partial = meterResult(ticket, row, {
      metrics: { downloadMbps: 12.5, uploadMbps: null, httpRttMs: 20, httpVariationMs: 3, idleRttSampleCount: 5, downloadSampleCount: 1, uploadSampleCount: 0 },
      quality: { complete: false, cancelled: true, throughputConfidence: 'high', interruptionCount: 1, flags: ['cancelled'] },
    });
    const accepted = await submitA(partial);
    expect(accepted.status, await accepted.clone().text()).toBe(201);
    const stored = (await json(accepted)).measurement;
    expect(stored.quality.complete).toBe(false);
    expect(stored.quality.cancelled).toBe(true);
    expect(stored.quality.throughputConfidence).toBe('low');
    expect(stored.quality.flags).toEqual(
      expect.arrayContaining(['local_host_only', 'not_internet_performance', 'incomplete', 'packet_loss_not_measured', 'throughput_estimate_not_max_speed']),
    );
    expect(stored.metrics.downloadMbps).toBe(12.5);
    expect(stored.metrics.uploadMbps).toBeNull();
    expect(stored.metrics.packetLossPercent).toBeNull();

    after = await getTicket(ticket.id);
    expect(after.status).toBe('completed');
    count = await DB.prepare('SELECT COUNT(*) AS n FROM measurement_results WHERE ticket_id = ?1').bind(ticket.id).first<{ n: number }>();
    expect(count?.n).toBe(1);
  });
});

describe('stability profile tickets and results', () => {
  it('serves only bounded ping probes, enforces the 120-ping allowance, and stores no throughput claim', async () => {
    const ip = nextIp();
    const { session, token } = await createSession(ip);
    const ticket = await createLocalTicket(session.id, token, 'stability_short', ip);
    expect(ticket.limits.budgetBytes).toBe(1_000_000);
    expect(ticket.limits.pingRequests).toBe(120);
    expect(ticket.limits.downloadRequests).toBe(0);
    expect(ticket.limits.uploadRequests).toBe(0);

    // No throughput transfers are possible under this ticket.
    const dl = await localApi('/api/measure/v1/download?bytes=100', { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } });
    expect(dl.status).toBe(400);
    expect((await json(dl)).error.code).toBe('request_too_large');
    const up = await localApi('/api/measure/v1/upload?bytes=100', {
      method: 'POST',
      rawBody: new Uint8Array(100).fill(2),
      ticket: ticket.token,
      headers: { 'content-type': 'application/octet-stream', 'cf-connecting-ip': ip },
    });
    expect(up.status).toBe(400);
    expect((await json(up)).error.code).toBe('request_too_large');

    let totalPingResponseBytes = 0;
    for (let i = 1; i <= 120; i += 1) {
      const ping = await localApi(`/api/measure/v1/ping?n=${i}&nonce=fixed${i}`, { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } });
      expect(ping.status, `ping ${i}`).toBe(200);
      totalPingResponseBytes += (await ping.arrayBuffer()).byteLength;
    }
    const row = await getTicket(ticket.id);
    expect(row.ping_requests_used).toBe(120);
    expect(row.used_download_bytes).toBe(120 * PING_ALLOWANCE_BYTES);
    expect(row.download_requests_used).toBe(0);
    expect(row.upload_requests_used).toBe(0);
    expect(totalPingResponseBytes).toBeLessThanOrEqual(row.used_download_bytes);

    const overflow = await localApi('/api/measure/v1/ping?n=121', { ticket: ticket.token, headers: { 'cf-connecting-ip': ip } });
    expect(overflow.status).toBe(403);
    expect((await json(overflow)).error.code).toBe('ticket_allowance_exhausted');

    const base = meterResult(ticket, row, {
      metrics: {
        downloadMbps: null,
        uploadMbps: null,
        httpRttMs: 18.5,
        httpVariationMs: 2.1,
        loadedRttMs: null,
        idleRttSampleCount: 120,
        loadedRttSampleCount: 0,
        downloadSampleCount: 0,
        uploadSampleCount: 0,
      },
      quality: { complete: true, throughputConfidence: 'none', interruptionCount: 0, flags: ['foreground_probe_only'] },
      bytesDownloaded: totalPingResponseBytes,
      bytesUploaded: 0,
    });

    // A stability result may not smuggle in a throughput claim.
    const smuggled = await localApi(`/api/v1/diagnostic-sessions/${session.id}/test-results`, {
      method: 'POST',
      token,
      body: { ...base, metrics: { ...base.metrics, downloadMbps: 95 } },
      headers: { 'cf-connecting-ip': ip },
    });
    expect(smuggled.status).toBe(400);
    expect((await json(smuggled)).error.code).toBe('invalid_metrics');
    expect((await getTicket(ticket.id)).status).toBe('active');

    const incomplete = await localApi(`/api/v1/diagnostic-sessions/${session.id}/test-results`, {
      method: 'POST',
      token,
      body: { ...base, metrics: { ...base.metrics, idleRttSampleCount: 2 } },
      headers: { 'cf-connecting-ip': ip },
    });
    expect(incomplete.status).toBe(400);
    expect((await json(incomplete)).error.code).toBe('invalid_metrics');

    const accepted = await localApi(`/api/v1/diagnostic-sessions/${session.id}/test-results`, {
      method: 'POST',
      token,
      body: base,
      headers: { 'cf-connecting-ip': ip },
    });
    expect(accepted.status, await accepted.clone().text()).toBe(201);
    const m = (await json(accepted)).measurement;
    expect(m.scope).toBe('local-development');
    expect(m.metrics.downloadMbps).toBeNull();
    expect(m.metrics.uploadMbps).toBeNull();
    expect(m.metrics.httpRttMs).toBe(18.5);
    expect(m.metrics.httpVariationMs).toBe(2.1);
    expect(m.metrics.packetLossPercent).toBeNull();
    expect(m.metrics.idleRttSampleCount).toBe(120);
    expect(m.metrics.downloadSampleCount).toBe(0);
    expect(m.quality.throughputConfidence).toBe('none');
    expect(m.quality.complete).toBe(true);
    expect(m.quality.flags).toEqual(
      expect.arrayContaining(['local_host_only', 'not_internet_performance', 'packet_loss_not_measured', 'foreground_probe_only']),
    );
    expect(m.quality.flags).not.toContain('throughput_estimate_not_max_speed');
    expect(m.serverObservation).toMatchObject({ profileId: 'stability_short', pingRequests: 120, downloadRequests: 0, uploadRequests: 0 });
    expect(m.budgetBytes).toBe(1_000_000);
    expect(m.bytesDownloaded).toBe(totalPingResponseBytes);
  });
});
