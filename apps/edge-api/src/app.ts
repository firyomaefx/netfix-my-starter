import { Hono, type Context } from 'hono';
import { z } from 'zod';
import {
  APP_NAME,
  APP_VERSION,
  CONSENT_VERSION,
  HTTP_METER_ADAPTER_VERSION,
  HTTP_METER_METHOD,
  LIMITS,
  MAX_MEASUREMENT_BUDGET_BYTES,
  MAX_SESSION_MEASUREMENT_BYTES,
  MEASUREMENT_ADAPTER_VERSION,
  NOTICE_VERSION,
  PHASE,
  PRODUCTS,
  RULES_VERSION,
  createMeasurementTicketSchema,
  createSessionSchema,
  identifySchema,
  isProductId,
  localeSchema,
  money,
  submitTestResultSchema,
  updateContextSchema,
  type DeviceInput,
  type Locale,
  type ModelSource,
  type ProductId,
  type ProviderInput,
  type ProviderSource,
  type Symptom,
  type SubmitTestResultInput,
  type TestMetricsInput,
  type TestQualityInput,
  type ThroughputConfidence,
} from '@netfix/shared';
import {
  PING_ALLOWANCE_BYTES,
  buildTicketLimits,
  computeThroughputConfidence,
  getMeasurementProfile,
  publicProfileSummaries,
  validateProfiles,
} from '@netfix/measurement/profiles';
import {
  diagnose,
  type ComparisonObservations,
  type DiagnosticContext,
  type MeasurementEvidence,
  type MeasurementMetrics,
  type MeasurementProvenance,
  type MeasurementQuality,
  type MeasurementScope,
} from '@netfix/rules';
import {
  consumeRateLimit,
  purgeExpiredRateLimits,
  toPublicMeasurement,
  toPublicSession,
  type MeasurementRow,
  type RunRow,
  type SessionRow,
} from './db';
import { authorizedInternetOrigin, localProbeAllowed, resolveMeasurementRuntime, type AppEnv } from './env';
import { drainBytesLimited, parseJsonBody, readBytesLimited, sendError } from './http';
import {
  findTicketByToken,
  profileForTicket,
  publicTicket,
  reserveDownload,
  reservePing,
  reserveUpload,
  serverObservation,
  ticketExpiryIso,
  ticketLimitsFromRow,
  ticketUnavailableCode,
  type ServerObservation,
  type TicketRow,
} from './meter';
import {
  approvedFixScopes,
  DEVICE_CATALOG,
  FIX_CATALOG,
  PROVIDER_CATALOG,
  publicDevices,
  publicProviders,
} from './knowledge';
import { estimateNetworkContext, readCfMetadata } from './network-context';
import {
  clientKey,
  extractBearerToken,
  extractAnyBearerToken,
  extractTicketToken,
  generateId,
  generateSessionToken,
  generateTicketToken,
  sha256Hex,
  timingSafeEqualStrings,
} from './security';
import { reconcileSessionReservations, reserveSessionTicket } from './measurement-reservation';
import { createDevelopmentAuthAdapter, sha256Text } from './auth';
import { createDisabledAiAdapter, type AiContext } from './ai';

const TEN_MINUTES_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = LIMITS.anonymousSessionTtlHours * 60 * 60 * 1000;
const OVERHEAD_ALLOWANCE_BYTES = 64 * 1024;

/** Any path segment that looks like commerce is refused in Phase 1. */
const CHECKOUT_PATH = /(^|\/)(checkout|pay|payment|payments|billing)(\/|-|$)/i;

type Normalized<T> = { ok: true; value: T } | { ok: false; message: string };

function normalizeProvider(input: ProviderInput | undefined): Normalized<{ name: string; source: 'none' | 'user_confirmed' }> {
  if (!input) return { ok: true, value: { name: '', source: 'none' } };
  if (input.source === 'estimated_from_edge') {
    return { ok: false, message: 'provider.source must be "user_confirmed" or "none"; estimates cannot be confirmed automatically' };
  }
  if (input.source === 'user_confirmed') {
    if (!input.name) return { ok: false, message: 'provider.name is required when the provider is confirmed' };
    return { ok: true, value: { name: input.name, source: 'user_confirmed' } };
  }
  return { ok: true, value: { name: '', source: 'none' } };
}

function normalizeDevice(
  input: DeviceInput | undefined,
): Normalized<{ model: string; firmwareOrOs: string; source: 'unknown' | 'self_reported' }> {
  if (!input || input.source === 'unknown') {
    return { ok: true, value: { model: '', firmwareOrOs: '', source: 'unknown' } };
  }
  if (!input.model) return { ok: false, message: 'device.model is required when self-reported' };
  return { ok: true, value: { model: input.model, firmwareOrOs: input.firmwareOrOs, source: 'self_reported' } };
}

function contextFromRow(row: SessionRow): DiagnosticContext {
  return {
    product: row.product as ProductId,
    symptom: row.symptom as Symptom,
    provider: { name: row.provider_name, source: row.provider_source as ProviderSource },
    planMbps: row.plan_mbps,
    device: { model: row.device_model, firmwareOrOs: row.device_firmware, source: row.device_source as ModelSource },
  };
}

function evidenceFromRow(row: MeasurementRow | null): MeasurementEvidence | null {
  if (!row) return null;
  let metrics: Partial<MeasurementMetrics> = {};
  let quality: Partial<MeasurementQuality> = {};
  try {
    metrics = JSON.parse(row.metrics_json) as Partial<MeasurementMetrics>;
    quality = JSON.parse(row.quality_json) as Partial<MeasurementQuality>;
  } catch {
    return null;
  }
  return {
    scope: row.scope as MeasurementScope,
    provenance: row.provenance as MeasurementProvenance,
    method: row.method,
    adapterVersion: row.adapter_version,
    metrics: {
      downloadMbps: metrics.downloadMbps ?? null,
      uploadMbps: metrics.uploadMbps ?? null,
      httpRttMs: metrics.httpRttMs ?? null,
      httpVariationMs: metrics.httpVariationMs ?? null,
      loadedRttMs: metrics.loadedRttMs ?? null,
      idleRttSampleCount: typeof metrics.idleRttSampleCount === 'number' ? metrics.idleRttSampleCount : 0,
      downloadSampleCount: typeof metrics.downloadSampleCount === 'number' ? metrics.downloadSampleCount : 0,
      uploadSampleCount: typeof metrics.uploadSampleCount === 'number' ? metrics.uploadSampleCount : 0,
    },
    quality: {
      complete: quality.complete === true,
      cancelled: quality.cancelled === true,
      timedOut: quality.timedOut === true,
      flags: Array.isArray(quality.flags) ? quality.flags.filter((f): f is string => typeof f === 'string') : [],
    },
    bytesDownloaded: row.bytes_downloaded,
    bytesUploaded: row.bytes_uploaded,
    budgetBytes: row.budget_bytes,
  };
}

async function enforceRateLimit(c: Context<AppEnv>, scope: string, limit: number): Promise<Response | null> {
  const result = await consumeRateLimit(c.env.DB, scope, clientKey(c.req.raw), limit, TEN_MINUTES_MS, Date.now());
  if (result.allowed) return null;
  return sendError(
    c,
    429,
    'rate_limited',
    'Too many requests. Please wait and try again.',
    { retryAfterSeconds: result.retryAfterSeconds },
    { 'Retry-After': String(result.retryAfterSeconds) },
  );
}

async function loadOwnedSession(c: Context<AppEnv>): Promise<SessionRow | null> {
  const sessionId = c.req.param('id') ?? '';
  const token = extractBearerToken(c.req.header('authorization'));
  if (!token || !sessionId || sessionId.length > 64) return null;
  const tokenHash = await sha256Hex(token);
  const row = await c.env.DB.prepare('SELECT * FROM diagnostic_sessions WHERE id = ?1').bind(sessionId).first<SessionRow>();
  if (!row) return null;
  if (!timingSafeEqualStrings(tokenHash, row.token_hash)) return null;
  if (Date.parse(row.expires_at) <= Date.now()) return null;
  return row;
}

function sessionNotFound(c: Context<AppEnv>): Response {
  return sendError(c, 404, 'session_not_found', 'Session was not found or has expired.');
}

async function latestMeasurement(db: D1Database, sessionId: string): Promise<MeasurementRow | null> {
  return db
    .prepare('SELECT * FROM measurement_results WHERE session_id = ?1 ORDER BY received_at DESC, rowid DESC LIMIT 1')
    .bind(sessionId)
    .first<MeasurementRow>();
}

async function currentRun(db: D1Database, sessionId: string): Promise<RunRow | null> {
  return db
    .prepare('SELECT * FROM diagnostic_runs WHERE session_id = ?1 AND is_current = 1 ORDER BY created_at DESC, rowid DESC LIMIT 1')
    .bind(sessionId)
    .first<RunRow>();
}

/**
 * Invalidates any current diagnosis after context or measurement changes. A session is
 * "measured" when at least one measurement exists, otherwise "created".
 */
async function buildInvalidateStatements(db: D1Database, sessionId: string, nowIso: string): Promise<D1PreparedStatement[]> {
  return [
    db.prepare('UPDATE diagnostic_runs SET is_current = 0 WHERE session_id = ?1 AND is_current = 1').bind(sessionId),
    db
      .prepare(
        `UPDATE diagnostic_sessions
         SET updated_at = ?2,
             status = CASE WHEN EXISTS (SELECT 1 FROM measurement_results WHERE session_id = ?1) THEN 'measured' ELSE 'created' END
         WHERE id = ?1`,
      )
      .bind(sessionId, nowIso),
  ];
}

function randomPayload(bytes: number): Uint8Array {
  const out = new Uint8Array(bytes);
  for (let offset = 0; offset < bytes; offset += 65_536) {
    const end = Math.min(offset + 65_536, bytes);
    crypto.getRandomValues(out.subarray(offset, end));
  }
  return out;
}

/**
 * Streams a non-compressible random block without buffering the full payload in memory.
 * A small random block is sliced per pull; the queue stays bounded by the stream consumer.
 */
function randomByteStream(totalBytes: number): ReadableStream<Uint8Array> {
  const block = randomPayload(Math.min(65_536, totalBytes));
  let remaining = totalBytes;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (remaining <= 0) {
        controller.close();
        return;
      }
      const size = Math.min(block.byteLength, remaining);
      remaining -= size;
      controller.enqueue(block.slice(0, size));
    },
  });
}

function sendTicketUnavailable(c: Context<AppEnv>, row: TicketRow, nowIso: string): Response {
  const { code, status } = ticketUnavailableCode(row, nowIso);
  const messages: Record<string, string> = {
    ticket_already_used: 'This measurement ticket has already been submitted.',
    ticket_cancelled: 'This measurement ticket was cancelled.',
    ticket_expired: 'This measurement ticket has expired. Start a new test.',
    ticket_allowance_exhausted: 'This measurement ticket has reached its transfer or request allowance.',
  };
  return sendError(c, status, code, messages[code] ?? 'This measurement ticket cannot be used.');
}

type TicketRequestContext = {
  ticket: TicketRow;
  token: string;
  runtime: NonNullable<ReturnType<typeof resolveMeasurementRuntime>>;
  nowIso: string;
};

/** Validates runtime gate, ticket possession, scope, provider, status and freshness. */
async function resolveTicketRequest(c: Context<AppEnv>): Promise<TicketRequestContext | Response> {
  const runtime = resolveMeasurementRuntime(c.env, c.req.raw);
  if (!runtime) {
    return sendError(
      c,
      403,
      'measurement_unavailable',
      'Measurement is disabled until an authorized endpoint is configured for this origin.',
    );
  }
  const token = extractTicketToken(c.req.header('x-netfix-ticket'));
  if (!token) {
    return sendError(c, 401, 'ticket_required', 'A valid measurement ticket is required.');
  }
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const hash = await sha256Hex(token);
  const row = await findTicketByToken(c.env.DB, hash);
  if (!row) return sendError(c, 403, 'ticket_invalid', 'This measurement ticket is not valid.');
  if (row.method !== HTTP_METER_METHOD || row.adapter_version !== HTTP_METER_ADAPTER_VERSION) {
    return sendError(c, 403, 'ticket_invalid', 'This measurement ticket is not valid.');
  }
  if (row.scope !== runtime.scope || row.provider_id !== runtime.providerId) {
    return sendError(c, 403, 'ticket_invalid', 'This measurement ticket is not valid for this endpoint.');
  }
  if (row.status === 'active' && row.expires_at <= nowIso) {
    await c.env.DB.prepare(`UPDATE measurement_tickets SET status = 'expired' WHERE id = ?1 AND status = 'active'`).bind(row.id).run();
    return sendTicketUnavailable(c, { ...row, status: 'expired' }, nowIso);
  }
  if (row.status !== 'active') return sendTicketUnavailable(c, row, nowIso);
  return { ticket: row, token, runtime, nowIso };
}

export function createApp() {
  const profileProblems = validateProfiles();
  if (profileProblems.length > 0) throw new Error(`Invalid measurement profiles: ${profileProblems.join('; ')}`);
  const app = new Hono<AppEnv>();

  // ---- Cross-cutting API middleware -------------------------------------------------------
  app.use('/api/*', async (c, next) => {
    c.set('requestId', crypto.randomUUID());
    c.set('startedAt', Date.now());
    await next();
    if (!c.res.headers.has('X-Request-Id')) c.res.headers.set('X-Request-Id', c.get('requestId'));
    c.res.headers.set('X-Content-Type-Options', 'nosniff');
    c.res.headers.set('Referrer-Policy', 'no-referrer');
    c.res.headers.set('X-Frame-Options', 'DENY');
    c.res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (!c.res.headers.has('Cache-Control')) c.res.headers.set('Cache-Control', 'no-store');
  });

  // Commerce kill switch: every checkout/payment-like path is fail-closed in Phase 1.
  app.use('/api/*', async (c, next) => {
    if (CHECKOUT_PATH.test(c.req.path)) {
      return sendError(
        c,
        403,
        'checkout_disabled',
        'Payments are not available. Diagnosis and advice are free, and checkout is disabled in this release.',
      );
    }
    await next();
  });

  // Same-origin only: a present Origin header must match this Worker's origin exactly.
  app.use('/api/*', async (c, next) => {
    const origin = c.req.header('origin');
    if (origin !== undefined) {
      let sameOrigin = false;
      try {
        sameOrigin = origin === new URL(c.req.url).origin;
      } catch {
        sameOrigin = false;
      }
      if (!sameOrigin) {
        return sendError(c, 403, 'cross_origin_rejected', 'Cross-origin requests are not allowed.');
      }
    }
    await next();
  });

  // ---- Health and network context ---------------------------------------------------------
  const health = (c: Context<AppEnv>) => {
    const localEnabled = localProbeAllowed(c.env, c.req.raw);
    const authorized = authorizedInternetOrigin(c.env);
    const runtime = resolveMeasurementRuntime(c.env, c.req.raw);
    const internetEnabled = runtime?.scope === 'authorized-internet';
    return c.json({
      status: 'ok',
      app: APP_NAME,
      version: APP_VERSION,
      phase: PHASE,
      time: new Date().toISOString(),
      rulesVersion: RULES_VERSION,
      consentVersion: CONSENT_VERSION,
      noticeVersion: NOTICE_VERSION,
      measurement: {
        internetMeasurementEnabled: internetEnabled,
        authorizedEndpointConfigured: internetEnabled,
        authorizedOriginConfigured: authorized !== null,
        localDevelopmentEnabled: localEnabled,
        scope: internetEnabled ? 'authorized-internet' : localEnabled ? 'local-development' : 'disabled',
        reason: internetEnabled ? 'authorized_endpoint_configured' : 'authorized_internet_endpoint_not_configured',
        meterMethod: HTTP_METER_METHOD,
        meterVersion: HTTP_METER_ADAPTER_VERSION,
        profiles: publicProfileSummaries(),
      },
      checkoutEnabled: false,
      paymentsKillSwitch: 'closed',
      ai: {
        enabled: false,
        provider: 'cloudflare-workers-ai',
        mode: 'deterministic-fallback',
        model: null,
      },
      catalog: {
        providers: PROVIDER_CATALOG.providers.length,
        devices: DEVICE_CATALOG.devices.length,
        fixes: FIX_CATALOG.fixes.length,
        verifiedFixes: approvedFixScopes(new Date().toISOString()).length,
      },
    });
  };
  app.get('/api/v1/health', health);
  app.get('/api/health', health);

  app.get('/api/v1/network-context', (c) => {
    const context = estimateNetworkContext(readCfMetadata(c.req.raw), new Date().toISOString());
    return c.json(context);
  });

  // ---- Public, read-only catalogs (all seeds marked unverified) ---------------------------
  app.get('/api/v1/catalog/providers', (c) =>
    c.json({
      version: PROVIDER_CATALOG.version,
      providers: publicProviders(),
      noticeKey: 'catalog.unverifiedNotice',
    }),
  );

  app.get('/api/v1/catalog/devices', (c) => {
    const q = (c.req.query('q') ?? '').trim().toLowerCase().slice(0, 80);
    const productParam = c.req.query('product');
    if (productParam !== undefined && !isProductId(productParam)) {
      return sendError(c, 400, 'invalid_query', 'Unknown product filter.');
    }
    const limitParam = c.req.query('limit');
    let limit: number = LIMITS.defaultCatalogLimit;
    if (limitParam !== undefined) {
      if (!/^[0-9]{1,3}$/.test(limitParam)) return sendError(c, 400, 'invalid_query', 'limit must be an integer.');
      limit = Number(limitParam);
      if (limit < 1 || limit > LIMITS.maxCatalogLimit) {
        return sendError(c, 400, 'invalid_query', `limit must be between 1 and ${LIMITS.maxCatalogLimit}.`);
      }
    }
    const all = publicDevices().filter((device) => {
      const matchesProduct = !productParam || (device.connectionCategories as readonly string[]).includes(productParam);
      const haystack = `${device.brand} ${device.model} ${device.id}`.toLowerCase();
      return matchesProduct && (!q || haystack.includes(q));
    });
    return c.json({
      version: DEVICE_CATALOG.version,
      total: all.length,
      devices: all.slice(0, limit),
      noticeKey: 'catalog.unverifiedNotice',
    });
  });

  // ---- Anonymous diagnostic sessions ------------------------------------------------------
  app.post('/api/v1/diagnostic-sessions', async (c) => {
    const limited = await enforceRateLimit(c, 'session-create', LIMITS.sessionCreateLimitPerTenMinutes);
    if (limited) return limited;

    const parsed = await parseJsonBody(c.req.raw, createSessionSchema, LIMITS.maxJsonBodyBytes);
    if (!parsed.ok) return sendError(c, parsed.status, parsed.code, parsed.message, parsed.details);
    const input = parsed.data;

    if (input.consent.version !== CONSENT_VERSION) {
      return sendError(c, 400, 'consent_version_mismatch', 'Consent must reference the current notice version.', {
        expected: CONSENT_VERSION,
      });
    }
    const provider = normalizeProvider(input.provider);
    if (!provider.ok) return sendError(c, 400, 'invalid_request', provider.message);
    const device = normalizeDevice(input.device);
    if (!device.ok) return sendError(c, 400, 'invalid_request', device.message);

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + SESSION_TTL_MS).toISOString();
    const id = generateId();
    const token = generateSessionToken();
    const tokenHash = await sha256Hex(token);

    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM diagnostic_sessions WHERE expires_at <= ?1').bind(nowIso),
      c.env.DB.prepare('DELETE FROM rate_limit_buckets WHERE expires_at < ?1').bind(nowMs),
      c.env.DB.prepare(
        `INSERT INTO diagnostic_sessions
          (id, token_hash, created_at, updated_at, expires_at, locale, product, symptom,
           provider_name, provider_source, plan_mbps, device_model, device_firmware, device_source,
           consent_version, notice_version, status)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, 'created')`,
      ).bind(
        id,
        tokenHash,
        nowIso,
        nowIso,
        expiresAt,
        input.locale,
        input.product,
        input.symptom,
        provider.value.name,
        provider.value.source,
        input.planMbps ?? null,
        device.value.model,
        device.value.firmwareOrOs,
        device.value.source,
        input.consent.version,
        NOTICE_VERSION,
      ),
    ]);

    const row = await c.env.DB.prepare('SELECT * FROM diagnostic_sessions WHERE id = ?1').bind(id).first<SessionRow>();
    if (!row) return sendError(c, 500, 'session_create_failed', 'The session could not be created.');
    return c.json(
      {
        session: toPublicSession(row),
        token,
        tokenNoticeKey: 'session.tokenShownOnce',
      },
      201,
    );
  });

  app.get('/api/v1/diagnostic-sessions/:id', async (c) => {
    const row = await loadOwnedSession(c);
    if (!row) return sessionNotFound(c);
    const run = await currentRun(c.env.DB, row.id);
    const measurement = await latestMeasurement(c.env.DB, row.id);
    return c.json({
      session: toPublicSession(row),
      analysisAvailable: run !== null,
      latestMeasurementId: measurement?.id ?? null,
    });
  });

  app.patch('/api/v1/diagnostic-sessions/:id/context', async (c) => {
    const limited = await enforceRateLimit(c, 'session-write', LIMITS.sessionWriteLimitPerTenMinutes);
    if (limited) return limited;
    const row = await loadOwnedSession(c);
    if (!row) return sessionNotFound(c);

    const parsed = await parseJsonBody(c.req.raw, updateContextSchema, LIMITS.maxJsonBodyBytes);
    if (!parsed.ok) return sendError(c, parsed.status, parsed.code, parsed.message, parsed.details);
    const input = parsed.data;

    let providerName = row.provider_name;
    let providerSource: string = row.provider_source;
    if (input.provider !== undefined) {
      const provider = normalizeProvider(input.provider);
      if (!provider.ok) return sendError(c, 400, 'invalid_request', provider.message);
      providerName = provider.value.name;
      providerSource = provider.value.source;
    }

    let deviceModel = row.device_model;
    let deviceFirmware = row.device_firmware;
    let deviceSource: string = row.device_source;
    let identifyMethod = row.identify_method;
    let identifiedAt = row.identified_at;
    if (input.device !== undefined) {
      const device = normalizeDevice(input.device);
      if (!device.ok) return sendError(c, 400, 'invalid_request', device.message);
      const identityChanged =
        device.value.model !== row.device_model || device.value.firmwareOrOs !== row.device_firmware;
      deviceModel = device.value.model;
      deviceFirmware = device.value.firmwareOrOs;
      deviceSource = device.value.source;
      if (device.value.source === 'unknown') {
        identifyMethod = null;
        identifiedAt = null;
      } else if (identityChanged) {
        identifyMethod = 'manual';
        identifiedAt = new Date().toISOString();
      }
    }

    const symptom = input.symptom ?? row.symptom;
    const planMbps = input.planMbps !== undefined ? input.planMbps : row.plan_mbps;
    const nowIso = new Date().toISOString();

    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE diagnostic_sessions
         SET symptom = ?2, provider_name = ?3, provider_source = ?4, plan_mbps = ?5,
             device_model = ?6, device_firmware = ?7, device_source = ?8,
             identify_method = ?9, identified_at = ?10
         WHERE id = ?1`,
      ).bind(
        row.id,
        symptom,
        providerName,
        providerSource,
        planMbps,
        deviceModel,
        deviceFirmware,
        deviceSource,
        identifyMethod,
        identifiedAt,
      ),
      ...(await buildInvalidateStatements(c.env.DB, row.id, nowIso)),
    ]);

    const updated = await c.env.DB.prepare('SELECT * FROM diagnostic_sessions WHERE id = ?1').bind(row.id).first<SessionRow>();
    if (!updated) return sessionNotFound(c);
    return c.json({ session: toPublicSession(updated) });
  });

  app.post('/api/v1/diagnostic-sessions/:id/identify', async (c) => {
    const limited = await enforceRateLimit(c, 'session-write', LIMITS.sessionWriteLimitPerTenMinutes);
    if (limited) return limited;
    const row = await loadOwnedSession(c);
    if (!row) return sessionNotFound(c);

    const parsed = await parseJsonBody(c.req.raw, identifySchema, LIMITS.maxJsonBodyBytes);
    if (!parsed.ok) return sendError(c, parsed.status, parsed.code, parsed.message, parsed.details);
    const input = parsed.data;
    if (input.method === 'automatic_router' || input.method === 'browser_agent') {
      return sendError(
        c,
        422,
        'identity_method_not_supported',
        'Automatic router access and browser-agent detection are not available. Confirm the model manually.',
      );
    }
    if (!input.model) return sendError(c, 400, 'invalid_request', 'Device model is required.');

    const nowIso = new Date().toISOString();
    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE diagnostic_sessions
         SET device_model = ?2, device_firmware = ?3, device_source = 'self_reported',
             identify_method = ?4, identified_at = ?5
         WHERE id = ?1`,
      ).bind(row.id, input.model, input.firmwareOrOs, input.method, nowIso),
      ...(await buildInvalidateStatements(c.env.DB, row.id, nowIso)),
    ]);
    const updated = await c.env.DB.prepare('SELECT * FROM diagnostic_sessions WHERE id = ?1').bind(row.id).first<SessionRow>();
    if (!updated) return sessionNotFound(c);
    return c.json({ session: toPublicSession(updated) });
  });

  // ---- Measurement tickets (capability for one profile run, hard server limits) -----------
  app.post('/api/v1/diagnostic-sessions/:id/measurement-tickets', async (c) => {
    const limited = await enforceRateLimit(c, 'measurement-ticket', LIMITS.measurementTicketLimitPerTenMinutes);
    if (limited) return limited;
    const row = await loadOwnedSession(c);
    if (!row) return sessionNotFound(c);

    const parsed = await parseJsonBody(c.req.raw, createMeasurementTicketSchema, 2048);
    if (!parsed.ok) return sendError(c, parsed.status, parsed.code, parsed.message, parsed.details);
    const profile = getMeasurementProfile(parsed.data.profileId);
    if (!profile) return sendError(c, 400, 'unknown_profile', 'Unknown measurement profile.');
    if (profile.consent === 'explicit' && parsed.data.explicitConsent !== true) {
      return sendError(
        c,
        400,
        'explicit_consent_required',
        'This profile can use significant mobile or broadband data. Explicit confirmation is required before a ticket is issued.',
        { profileId: profile.id, maxBytes: profile.maxBytes, consent: profile.consent },
      );
    }
    const runtime = resolveMeasurementRuntime(c.env, c.req.raw);
    if (!runtime) {
      return sendError(
        c,
        403,
        'measurement_unavailable',
        'Internet measurement is disabled until an authorized endpoint is configured for this origin.',
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const limits = buildTicketLimits(profile);

    const reservation = await reserveSessionTicket(
      c.env.DB,
      row.id,
      limits.budgetBytes,
      nowIso,
      LIMITS.maxMeasurementTicketsPerSession,
      LIMITS.maxMeasurementTicketsPerSession,
      MAX_SESSION_MEASUREMENT_BYTES,
    );
    if (reservation === 'active_limit' || reservation === 'issued_limit') {
      return sendError(c, 429, 'session_test_limit_reached', 'This session has reached its measurement ticket limit.');
    }
    if (reservation === 'budget_limit') {
      return sendError(c, 429, 'session_measurement_budget_exhausted', 'This session has reached its cumulative measurement data budget.');
    }

    const agg = await c.env.DB.prepare(
      'SELECT COUNT(*) AS n, COALESCE(SUM(max_download_bytes + max_upload_bytes), 0) AS total FROM measurement_tickets WHERE session_id = ?1',
    )
      .bind(row.id)
      .first<{ n: number; total: number }>();
    if ((agg?.n ?? 0) >= LIMITS.maxMeasurementTicketsPerSession) {
      await reconcileSessionReservations(c.env.DB, nowIso);
      return sendError(c, 429, 'session_test_limit_reached', 'This session has reached its measurement ticket limit.');
    }
    if ((agg?.total ?? 0) + limits.budgetBytes > MAX_SESSION_MEASUREMENT_BYTES) {
      await reconcileSessionReservations(c.env.DB, nowIso);
      return sendError(
        c,
        429,
        'session_measurement_budget_exhausted',
        'This session has reached its cumulative measurement data budget.',
      );
    }

    const id = generateId();
    const token = generateTicketToken();
    const tokenHash = await sha256Hex(token);
    const expiresAt = ticketExpiryIso(profile, nowMs);
    // Reserve both active-ticket concurrency and cumulative session data in one D1 batch.
    // This closes the read-then-insert race: no second concurrent issuance may rely on stale
    // aggregate counts. The batch is application-level optimistic; migration 0003 also adds
    // database-backed reservation guards where supported.
    await c.env.DB.batch([
      c.env.DB.prepare(`UPDATE measurement_tickets SET status = 'expired' WHERE session_id = ?1 AND status = 'active' AND expires_at <= ?2`).bind(
        row.id,
        nowIso,
      ),
      c.env.DB.prepare(
        `INSERT INTO measurement_tickets
          (id, session_id, token_hash, scope, provider_id, profile_id, profile_version, method, adapter_version,
           max_download_bytes, max_upload_bytes, budget_bytes, max_ping_requests, max_download_requests,
           max_upload_requests, max_download_request_bytes, max_upload_request_bytes, status, issued_at, expires_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, 'active', ?18, ?19)`,
      ).bind(
        id,
        row.id,
        tokenHash,
        runtime.scope,
        runtime.providerId,
        profile.id,
        profile.version,
        HTTP_METER_METHOD,
        HTTP_METER_ADAPTER_VERSION,
        limits.downloadBytes,
        limits.uploadBytes,
        limits.budgetBytes,
        limits.pingRequests,
        limits.downloadRequests,
        limits.uploadRequests,
        limits.maxDownloadRequestBytes,
        limits.maxUploadRequestBytes,
        nowIso,
        expiresAt,
      ),
    ]);
    const created = await c.env.DB.prepare('SELECT * FROM measurement_tickets WHERE id = ?1').bind(id).first<TicketRow>();
    if (!created) {
      await reconcileSessionReservations(c.env.DB, nowIso);
      return sendError(c, 500, 'ticket_create_failed', 'The measurement ticket could not be created.');
    }
    const origin = new URL(c.req.url).origin;
    return c.json({ ticket: publicTicket(created, token, origin, profile) }, 201);
  });

  /**
   * Ticket-governed result submission (http-meter-v2). Provenance, quality labels, confidence
   * and accepted byte ranges are computed or checked server-side against the ticket ledger.
   */
  const submitMeterResult = async (c: Context<AppEnv>, session: SessionRow, input: SubmitTestResultInput): Promise<Response> => {
    const authorizedDisabled = () =>
      sendError(
        c,
        403,
        'authorized_internet_measurement_unavailable',
        'Internet measurements are disabled until an independently verified, authorized measurement endpoint is configured.',
      );
    if (input.method !== HTTP_METER_METHOD || input.adapterVersion !== HTTP_METER_ADAPTER_VERSION) {
      return sendError(c, 400, 'unsupported_adapter', 'Ticket-governed results must use the documented http-meter-v2 adapter.');
    }
    if (!input.ticketId || !input.profileId || !input.profileVersion) {
      return sendError(c, 400, 'invalid_ticket_submission', 'ticketId, profileId and profileVersion are required for meter results.');
    }
    const ticket = await c.env.DB.prepare('SELECT * FROM measurement_tickets WHERE id = ?1').bind(input.ticketId).first<TicketRow>();
    if (!ticket) return sendError(c, 403, 'ticket_invalid', 'This measurement ticket is not valid.');
    if (ticket.session_id !== session.id) return sendError(c, 403, 'ticket_invalid', 'This measurement ticket does not belong to this session.');

    const runtime = resolveMeasurementRuntime(c.env, c.req.raw);
    if (!runtime) {
      if (ticket.scope === 'authorized-internet') return authorizedDisabled();
      return sendError(c, 403, 'measurement_unavailable', 'Measurement is disabled for this endpoint.');
    }
    if (runtime.scope !== ticket.scope || runtime.providerId !== ticket.provider_id) {
      if (ticket.scope === 'authorized-internet') return authorizedDisabled();
      return sendError(c, 403, 'measurement_unavailable', 'Measurement is disabled for this endpoint.');
    }
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    if (ticket.status !== 'active') return sendTicketUnavailable(c, ticket, nowIso);
    if (ticket.expires_at <= nowIso) {
      await c.env.DB.prepare(`UPDATE measurement_tickets SET status = 'expired' WHERE id = ?1 AND status = 'active'`).bind(ticket.id).run();
      return sendTicketUnavailable(c, { ...ticket, status: 'expired' }, nowIso);
    }
    if (
      ticket.method !== HTTP_METER_METHOD ||
      ticket.adapter_version !== HTTP_METER_ADAPTER_VERSION ||
      input.scope !== ticket.scope ||
      input.profileId !== ticket.profile_id ||
      input.profileVersion !== ticket.profile_version ||
      input.budgetBytes !== ticket.budget_bytes
    ) {
      return sendError(c, 400, 'ticket_mismatch', 'The submitted result does not match the issued measurement ticket.');
    }
    const profile = profileForTicket(ticket);
    if (!profile) return sendError(c, 400, 'ticket_mismatch', 'The ticket profile version is not supported by this server.');
    const snapshotLimits = buildTicketLimits(profile);
    if (
      snapshotLimits.downloadBytes !== ticket.max_download_bytes ||
      snapshotLimits.uploadBytes !== ticket.max_upload_bytes ||
      snapshotLimits.pingRequests !== ticket.max_ping_requests
    ) {
      return sendError(c, 500, 'ticket_profile_mismatch', 'The measurement profile configuration no longer matches this ticket.');
    }

    const { metrics, quality } = input;
    const completed = quality.complete === true && !quality.cancelled && !quality.timedOut;
    if (quality.complete && (quality.cancelled || quality.timedOut || quality.inconclusive === true)) {
      return sendError(c, 400, 'invalid_quality', 'A cancelled, timed-out or inconclusive test cannot be complete.');
    }
    if (
      (metrics.downloadSampleCount === 0 && metrics.downloadMbps !== null) ||
      (metrics.uploadSampleCount === 0 && metrics.uploadMbps !== null) ||
      (metrics.idleRttSampleCount === 0 && metrics.httpRttMs !== null)
    ) {
      return sendError(c, 400, 'invalid_metrics', 'A metric cannot be reported without at least one sample.');
    }
    if (quality.complete) {
      if (profile.mode === 'stability') {
        const minimumProbes = Math.min(3, profile.stability?.maxProbes ?? 3);
        if (
          metrics.httpRttMs === null ||
          metrics.idleRttSampleCount < minimumProbes ||
          metrics.downloadMbps !== null ||
          metrics.uploadMbps !== null
        ) {
          return sendError(c, 400, 'invalid_metrics', 'A complete stability result needs at least three latency samples and no throughput claim.');
        }
      } else if (
        metrics.downloadMbps === null ||
        metrics.uploadMbps === null ||
        metrics.httpRttMs === null ||
        metrics.downloadSampleCount < 1 ||
        metrics.uploadSampleCount < 1 ||
        metrics.idleRttSampleCount < 1
      ) {
        return sendError(c, 400, 'invalid_metrics', 'A complete throughput result needs download, upload, latency and sample counts.');
      }
    }

    // The ticket ledger, not the browser, bounds accepted bytes.
    if (input.bytesDownloaded > ticket.used_download_bytes || input.bytesUploaded > ticket.used_upload_bytes) {
      return sendError(c, 400, 'bytes_exceed_server_observation', 'Reported transfer bytes exceed what the measurement endpoint observed for this ticket.');
    }
    if (input.bytesDownloaded + input.bytesUploaded > ticket.budget_bytes) {
      return sendError(c, 400, 'budget_exceeded', 'Measured bytes exceed the ticket data budget.');
    }
    // Cross-field plausibility: a throughput number requires bytes and samples behind it.
    if (metrics.downloadMbps !== null && metrics.downloadMbps > 0 && input.bytesDownloaded === 0) {
      return sendError(c, 400, 'invalid_metrics', 'A download throughput value requires observed download bytes.');
    }
    if (metrics.uploadMbps !== null && metrics.uploadMbps > 0 && input.bytesUploaded === 0) {
      return sendError(c, 400, 'invalid_metrics', 'An upload throughput value requires observed upload bytes.');
    }
    if (
      metrics.loadedRttSampleCount !== undefined &&
      (metrics.loadedRttSampleCount > 0) !== (metrics.loadedRttMs !== null && metrics.loadedRttMs !== undefined)
    ) {
      return sendError(c, 400, 'invalid_metrics', 'Loaded latency needs both a median value and a positive sample count.');
    }
    if (profile.mode === 'stability' && (metrics.downloadMbps !== null || metrics.uploadMbps !== null)) {
      return sendError(c, 400, 'invalid_metrics', 'A stability test does not report throughput.');
    }
    if (input.clientStartedAt && input.clientFinishedAt) {
      const started = Date.parse(input.clientStartedAt);
      const finished = Date.parse(input.clientFinishedAt);
      if (
        Number.isNaN(started) ||
        Number.isNaN(finished) ||
        finished < started ||
        finished - started > 15 * 60 * 1000 ||
        finished > nowMs + 5 * 60 * 1000 ||
        nowMs - finished > 15 * 60 * 1000
      ) {
        return sendError(c, 400, 'implausible_timestamps', 'Client timestamps are inconsistent with this test session.');
      }
    }

    const serverMetrics: TestMetricsInput & { loadedDownloadRttMs: number | null; loadedUploadRttMs: number | null; packetLossPercent: null; loadedRttSampleCount: number } = {
      downloadMbps: metrics.downloadMbps,
      uploadMbps: metrics.uploadMbps,
      httpRttMs: metrics.httpRttMs,
      httpVariationMs: metrics.httpVariationMs,
      loadedRttMs: metrics.loadedRttMs ?? null,
      loadedDownloadRttMs: metrics.loadedDownloadRttMs ?? null,
      loadedUploadRttMs: metrics.loadedUploadRttMs ?? null,
      // HTTP timing cannot measure packet loss. The field is always null, never 0%.
      packetLossPercent: null,
      idleRttSampleCount: metrics.idleRttSampleCount,
      loadedRttSampleCount: metrics.loadedRttSampleCount ?? 0,
      downloadSampleCount: metrics.downloadSampleCount,
      uploadSampleCount: metrics.uploadSampleCount,
    };

    const confidence: ThroughputConfidence = computeThroughputConfidence(profile, {
      complete: completed,
      downloadMbps: metrics.downloadMbps,
      uploadMbps: metrics.uploadMbps,
      downloadSampleCount: metrics.downloadSampleCount,
      uploadSampleCount: metrics.uploadSampleCount,
      bytesDownloaded: input.bytesDownloaded,
      bytesUploaded: input.bytesUploaded,
      flags: quality.flags,
    });
    const serverFlags: string[] = [];
    if (ticket.scope === 'local-development') serverFlags.push('local_host_only', 'not_internet_performance');
    if (!completed) serverFlags.push('incomplete');
    if (quality.inconclusive === true) serverFlags.push('inconclusive');
    serverFlags.push('packet_loss_not_measured');
    // Profile-level labels (screening budget, foreground-only, endpoint-latency proxy) are
    // enforced by the server so a client cannot drop them.
    for (const flag of profile.flags) serverFlags.push(flag);
    if ((metrics.downloadMbps !== null || metrics.uploadMbps !== null) && confidence !== 'high') {
      serverFlags.push('throughput_estimate_not_max_speed');
    }
    const flags = [...new Set([...serverFlags, ...quality.flags])].slice(0, 12);
    const serverQuality: TestQualityInput = {
      complete: completed,
      cancelled: quality.cancelled,
      timedOut: quality.timedOut,
      inconclusive: quality.inconclusive === true,
      throughputConfidence: confidence,
      interruptionCount: quality.interruptionCount ?? 0,
      flags,
    };

    // One-use completion claim. Only one concurrent submission can win this transition.
    const measurementId = generateId();
    const finalize = await c.env.DB.prepare(
      `UPDATE measurement_tickets
       SET status = 'completed', completed_at = ?2
       WHERE id = ?1 AND session_id = ?3 AND status = 'active' AND expires_at > ?2`,
    )
      .bind(ticket.id, nowIso, session.id)
      .run();
    if ((finalize.meta?.changes ?? 0) !== 1) {
      const fresh = await c.env.DB.prepare('SELECT * FROM measurement_tickets WHERE id = ?1').bind(ticket.id).first<TicketRow>();
      return sendTicketUnavailable(c, fresh ?? ticket, nowIso);
    }

    // Re-read after the one-use claim so the snapshot includes any reservation that landed
    // between the validation read and completion.
    const claimed = await c.env.DB.prepare('SELECT * FROM measurement_tickets WHERE id = ?1').bind(ticket.id).first<TicketRow>();
    const observation: ServerObservation = serverObservation(claimed ?? ticket, runtime.endpointOrigin, nowIso);
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO measurement_results
          (id, session_id, scope, provenance, method, adapter_version, metrics_json, quality_json,
           bytes_downloaded, bytes_uploaded, budget_bytes, client_started_at, client_finished_at, received_at,
           ticket_id, server_observation_json)
         VALUES (?1, ?2, ?3, 'browser_reported', ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)`,
      ).bind(
        measurementId,
        session.id,
        ticket.scope,
        HTTP_METER_METHOD,
        HTTP_METER_ADAPTER_VERSION,
        JSON.stringify(serverMetrics),
        JSON.stringify(serverQuality),
        input.bytesDownloaded,
        input.bytesUploaded,
        ticket.budget_bytes,
        input.clientStartedAt ?? null,
        input.clientFinishedAt ?? null,
        nowIso,
        ticket.id,
        JSON.stringify(observation),
      ),
      ...(await buildInvalidateStatements(c.env.DB, session.id, nowIso)),
      c.env.DB.prepare('UPDATE measurement_tickets SET result_measurement_id = ?2 WHERE id = ?1').bind(ticket.id, measurementId),
    ]);

    const stored = await c.env.DB.prepare('SELECT * FROM measurement_results WHERE id = ?1').bind(measurementId).first<MeasurementRow>();
    if (!stored) return sendError(c, 500, 'measurement_persist_failed', 'The measurement could not be stored.');
    return c.json({ measurement: toPublicMeasurement(stored) }, 201);
  };

  // ---- Measurement evidence submission (gated) --------------------------------------------
  app.post('/api/v1/diagnostic-sessions/:id/test-results', async (c) => {
    const limited = await enforceRateLimit(c, 'session-write', LIMITS.sessionWriteLimitPerTenMinutes);
    if (limited) return limited;
    const row = await loadOwnedSession(c);
    if (!row) return sessionNotFound(c);

    const parsed = await parseJsonBody(c.req.raw, submitTestResultSchema, LIMITS.maxMeasurementBodyBytes);
    if (!parsed.ok) return sendError(c, parsed.status, parsed.code, parsed.message, parsed.details);
    const input = parsed.data;

    // Ticket-governed adaptive meter submissions carry their own scope validation and
    // server-side ledger checks. Legacy loopback submissions continue below.
    if (input.method === HTTP_METER_METHOD) {
      return submitMeterResult(c, row, input);
    }

    if (input.scope === 'authorized-internet') {
      return sendError(
        c,
        403,
        'authorized_internet_measurement_unavailable',
        'Internet measurements are disabled until an independently verified, authorized measurement endpoint is configured.',
      );
    }
    if (!localProbeAllowed(c.env, c.req.raw)) {
      return sendError(
        c,
        403,
        'local_measurements_disabled',
        'Local development measurements are only accepted on loopback during local development.',
      );
    }
    if (input.method !== 'http-loopback-v1' || input.adapterVersion !== MEASUREMENT_ADAPTER_VERSION) {
      return sendError(c, 400, 'unsupported_adapter', 'Only the documented local development probe adapter is accepted.');
    }

    const { metrics, quality } = input;
    if (quality.cancelled || quality.timedOut) {
      if (quality.complete) return sendError(c, 400, 'invalid_quality', 'A cancelled or timed-out test cannot be complete.');
    }
    if (quality.complete) {
      const ready =
        metrics.downloadMbps !== null &&
        metrics.uploadMbps !== null &&
        metrics.httpRttMs !== null &&
        metrics.downloadSampleCount >= 1 &&
        metrics.uploadSampleCount >= 1 &&
        metrics.idleRttSampleCount >= 1;
      if (!ready) return sendError(c, 400, 'invalid_metrics', 'A complete result needs download, upload, latency and sample counts.');
    }
    if (input.bytesDownloaded + input.bytesUploaded > input.budgetBytes + OVERHEAD_ALLOWANCE_BYTES) {
      return sendError(c, 400, 'budget_exceeded', 'Measured bytes exceed the stated data budget.');
    }
    if (input.budgetBytes > MAX_MEASUREMENT_BUDGET_BYTES) {
      return sendError(c, 400, 'invalid_budget', 'Budget exceeds the Phase 1 maximum.');
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const measurementId = generateId();
    // Provenance is assigned by the server, never accepted from the browser. Local-only labels
    // are enforced so a local loopback run can never masquerade as internet evidence.
    const serverMetrics: MeasurementMetrics = {
      downloadMbps: metrics.downloadMbps,
      uploadMbps: metrics.uploadMbps,
      httpRttMs: metrics.httpRttMs,
      httpVariationMs: metrics.httpVariationMs,
      loadedRttMs: metrics.loadedRttMs ?? null,
      idleRttSampleCount: metrics.idleRttSampleCount,
      downloadSampleCount: metrics.downloadSampleCount,
      uploadSampleCount: metrics.uploadSampleCount,
    };
    const completed = quality.complete === true && !quality.cancelled && !quality.timedOut;
    // Server-enforced labels are added first so client-supplied flags can never crowd them out.
    const flagSet = new Set<string>(['local_host_only', 'not_internet_performance']);
    if (!completed) flagSet.add('incomplete');
    for (const flag of quality.flags) flagSet.add(flag);
    const serverQuality: MeasurementQuality = {
      complete: completed,
      cancelled: quality.cancelled,
      timedOut: quality.timedOut,
      flags: [...flagSet].slice(0, 12),
    };

    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO measurement_results
          (id, session_id, scope, provenance, method, adapter_version, metrics_json, quality_json,
           bytes_downloaded, bytes_uploaded, budget_bytes, client_started_at, client_finished_at, received_at)
         VALUES (?1, ?2, 'local-development', 'browser_reported', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`,
      ).bind(
        measurementId,
        row.id,
        input.method,
        input.adapterVersion,
        JSON.stringify(serverMetrics),
        JSON.stringify(serverQuality),
        input.bytesDownloaded,
        input.bytesUploaded,
        input.budgetBytes,
        input.clientStartedAt ?? null,
        input.clientFinishedAt ?? null,
        nowIso,
      ),
      ...(await buildInvalidateStatements(c.env.DB, row.id, nowIso)),
    ]);

    const stored = await c.env.DB.prepare('SELECT * FROM measurement_results WHERE id = ?1').bind(measurementId).first<MeasurementRow>();
    if (!stored) return sendError(c, 500, 'measurement_persist_failed', 'The measurement could not be stored.');
    return c.json({ measurement: toPublicMeasurement(stored) }, 201);
  });

  // ---- Deterministic analysis and report --------------------------------------------------
  app.post('/api/v1/auth/development/register', async (c) => {
    if (!localProbeAllowed(c.env, c.req.raw)) {
      return sendError(c, 403, 'development_auth_disabled', 'Development authentication is only available on an explicitly enabled loopback host.');
    }
    const parsed = await parseJsonBody(c.req.raw, z.object({ identity: z.string().trim().min(3).max(254) }), 2048);
    if (!parsed.ok) return sendError(c, parsed.status, parsed.code, parsed.message, parsed.details);
    const adapter = createDevelopmentAuthAdapter(c.env.DB);
    const created = await adapter.register(parsed.data.identity);
    return c.json({ customerId: created.customerId, sessionToken: created.sessionToken, developmentOnly: true }, 201);
  });

  app.post('/api/v1/auth/development/login', async (c) => {
    if (!localProbeAllowed(c.env, c.req.raw)) {
      return sendError(c, 403, 'development_auth_disabled', 'Development authentication is only available on an explicitly enabled loopback host.');
    }
    const parsed = await parseJsonBody(c.req.raw, z.object({ identity: z.string().trim().min(3).max(254) }), 2048);
    if (!parsed.ok) return sendError(c, parsed.status, parsed.code, parsed.message, parsed.details);
    const login = await createDevelopmentAuthAdapter(c.env.DB).login(parsed.data.identity);
    if (!login) return sendError(c, 404, 'development_identity_not_found', 'This development identity was not found.');
    return c.json({ customerId: login.customerId, sessionToken: login.sessionToken, developmentOnly: true }, 200);
  });

  app.post('/api/v1/auth/development/logout', async (c) => {
    if (!localProbeAllowed(c.env, c.req.raw)) {
      return sendError(c, 403, 'development_auth_disabled', 'Development authentication is only available on an explicitly enabled loopback host.');
    }
    const parsed = await parseJsonBody(c.req.raw, z.object({ sessionToken: z.string().min(20).max(256) }), 2048);
    if (!parsed.ok) return sendError(c, parsed.status, parsed.code, parsed.message, parsed.details);
    await createDevelopmentAuthAdapter(c.env.DB).revoke(parsed.data.sessionToken);
    return c.json({ revoked: true, developmentOnly: true }, 200);
  });

  app.get('/api/v1/devices', async (c) => {
    const token = extractAnyBearerToken(c.req.header('authorization'));
    if (!token || !token.startsWith('nfx_dev_session_')) return sendError(c, 404, 'customer_session_not_found', 'Customer session was not found.');
    const hash = await sha256Text(token);
    const session = await c.env.DB.prepare(`SELECT customer_id,status,expires_at FROM customer_sessions WHERE session_hash=?1`).bind(hash).first<{ customer_id: string; status: string; expires_at: string }>();
    if (!session || session.status !== 'active' || session.expires_at <= new Date().toISOString()) return sendError(c, 404, 'customer_session_not_found', 'Customer session was not found.');
    const devices = await c.env.DB.prepare(`SELECT * FROM customer_devices WHERE customer_id=?1 AND status!='archived' ORDER BY created_at DESC`).bind(session.customer_id).all();
    return c.json({ devices: devices.results ?? [] }, 200);
  });

  app.post('/api/v1/devices', async (c) => {
    const token = extractAnyBearerToken(c.req.header('authorization'));
    if (!token || !token.startsWith('nfx_dev_session_')) return sendError(c, 404, 'customer_session_not_found', 'Customer session was not found.');
    const hash = await sha256Text(token);
    const session = await c.env.DB.prepare(`SELECT customer_id,status,expires_at FROM customer_sessions WHERE session_hash=?1`).bind(hash).first<{ customer_id: string; status: string; expires_at: string }>();
    if (!session || session.status !== 'active' || session.expires_at <= new Date().toISOString()) return sendError(c, 404, 'customer_session_not_found', 'Customer session was not found.');
    const parsed = await parseJsonBody(c.req.raw, z.object({
      productId: z.enum(['mobile','home_wifi','mobile_broadband']),
      displayName: z.string().trim().min(1).max(80),
      manufacturer: z.string().trim().max(50).default(''),
      model: z.string().trim().max(100).default(''),
      firmwareOrOs: z.string().trim().max(60).default(''),
      providerName: z.string().trim().max(80).default(''),
      confirmedByUser: z.literal(true),
    }), 2048);
    if (!parsed.ok) return sendError(c, parsed.status, parsed.code, parsed.message, parsed.details);
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await c.env.DB.prepare(`INSERT INTO customer_devices (id,customer_id,product_id,display_name,manufacturer,model,firmware_or_os,provider_name,identity_assurance,status,created_at,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,'self_reported','active',?9,?9)`).bind(id, session.customer_id, parsed.data.productId, parsed.data.displayName, parsed.data.manufacturer, parsed.data.model, parsed.data.firmwareOrOs, parsed.data.providerName, now).run();
    const device = await c.env.DB.prepare('SELECT * FROM customer_devices WHERE id=?1').bind(id).first();
    return c.json({ device }, 201);
  });

  app.patch('/api/v1/devices/:id', async (c) => {
    const token = extractAnyBearerToken(c.req.header('authorization'));
    if (!token || !token.startsWith('nfx_dev_session_')) return sendError(c, 404, 'customer_session_not_found', 'Customer session was not found.');
    const hash = await sha256Text(token);
    const session = await c.env.DB.prepare(`SELECT customer_id,status,expires_at FROM customer_sessions WHERE session_hash=?1`).bind(hash).first<{ customer_id: string; status: string; expires_at: string }>();
    if (!session || session.status !== 'active' || session.expires_at <= new Date().toISOString()) return sendError(c, 404, 'customer_session_not_found', 'Customer session was not found.');
    const parsed = await parseJsonBody(c.req.raw, z.object({
      displayName: z.string().trim().min(1).max(80).optional(),
      manufacturer: z.string().trim().max(50).optional(),
      model: z.string().trim().max(100).optional(),
      firmwareOrOs: z.string().trim().max(60).optional(),
      providerName: z.string().trim().max(80).optional(),
      status: z.enum(['active','archived','replacement_pending','suspended']).optional(),
    }).refine((v) => Object.values(v).some((value) => value !== undefined), { message: 'At least one update is required' }), 2048);
    if (!parsed.ok) return sendError(c, parsed.status, parsed.code, parsed.message, parsed.details);
    const owned = await c.env.DB.prepare('SELECT id FROM customer_devices WHERE id=?1 AND customer_id=?2').bind(c.req.param('id'), session.customer_id).first();
    if (!owned) return sendError(c, 404, 'customer_device_not_found', 'Customer device was not found.');
    const now = new Date().toISOString();
    const deviceId = c.req.param('id');
    await c.env.DB.prepare(
      `UPDATE customer_devices
       SET display_name=COALESCE(?3,display_name),
           manufacturer=COALESCE(?4,manufacturer),
           model=COALESCE(?5,model),
           firmware_or_os=COALESCE(?6,firmware_or_os),
           provider_name=COALESCE(?7,provider_name),
           status=COALESCE(?8,status),
           archived_at=CASE WHEN ?8='archived' THEN COALESCE(archived_at,?9) ELSE archived_at END,
           updated_at=?9
       WHERE id=?1 AND customer_id=?2`,
    ).bind(
      deviceId,
      session.customer_id,
      parsed.data.displayName ?? null,
      parsed.data.manufacturer ?? null,
      parsed.data.model ?? null,
      parsed.data.firmwareOrOs ?? null,
      parsed.data.providerName ?? null,
      parsed.data.status ?? null,
      now,
    ).run();
    const device = await c.env.DB.prepare('SELECT * FROM customer_devices WHERE id=?1').bind(c.req.param('id')).first();
    return c.json({ device }, 200);
  });

  app.post('/api/v1/diagnostic-sessions/:id/claim', async (c) => {
    const token = extractAnyBearerToken(c.req.header('authorization'));
    if (!token || !token.startsWith('nfx_dev_session_')) return sendError(c, 404, 'customer_session_not_found', 'Customer session was not found.');
    const hash = await sha256Text(token);
    const session = await c.env.DB.prepare(`SELECT customer_id,status,expires_at FROM customer_sessions WHERE session_hash=?1`).bind(hash).first<{ customer_id: string; status: string; expires_at: string }>();
    if (!session || session.status !== 'active' || session.expires_at <= new Date().toISOString()) return sendError(c, 404, 'customer_session_not_found', 'Customer session was not found.');
    const diagnostic = await loadOwnedSession(c);
    if (!diagnostic) return sessionNotFound(c);
    const parsed = await parseJsonBody(c.req.raw, z.object({ deviceId: z.string().uuid().optional() }), 2048);
    if (!parsed.ok) return sendError(c, parsed.status, parsed.code, parsed.message, parsed.details);
    if (parsed.data.deviceId) {
      const owned = await c.env.DB.prepare('SELECT id FROM customer_devices WHERE id=?1 AND customer_id=?2').bind(parsed.data.deviceId, session.customer_id).first();
      if (!owned) return sendError(c, 404, 'customer_device_not_found', 'Customer device was not found.');
    }
    const id = crypto.randomUUID();
    try {
      await c.env.DB.prepare(`INSERT INTO customer_anonymous_claims (id,customer_id,diagnostic_session_id,device_id,claimed_at) VALUES (?1,?2,?3,?4,?5)`).bind(id, session.customer_id, diagnostic.id, parsed.data.deviceId ?? null, new Date().toISOString()).run();
    } catch {
      return sendError(c, 409, 'diagnostic_session_already_claimed', 'This diagnostic session has already been claimed.');
    }
    return c.json({ claimed: true, diagnosticSessionId: diagnostic.id, customerId: session.customer_id }, 200);
  });

  app.post('/api/v1/diagnostic-sessions/:id/ai-assistance', async (c) => {
    const limited = await enforceRateLimit(c, 'session-write', LIMITS.sessionWriteLimitPerTenMinutes);
    if (limited) return limited;
    const row = await loadOwnedSession(c);
    if (!row) return sessionNotFound(c);

    const context: AiContext = {
      locale: row.locale === 'ms' ? 'ms' : 'en',
      product: row.product === 'home_wifi' || row.product === 'mobile_broadband' ? row.product : 'mobile',
      symptom: row.symptom,
      providerName: row.provider_name,
      deviceModel: row.device_model,
      firmwareOrOs: row.device_firmware,
      planMbps: row.plan_mbps,
      evidenceSummary: 'deterministic diagnostic context; no AI provider is enabled',
      allowedFixIds: [],
    };
    const result = await createDisabledAiAdapter().run(context);
    return c.json({ assistance: result.finding, usage: result.usage }, 200);
  });

  app.post('/api/v1/diagnostic-sessions/:id/analyze', async (c) => {
    const limited = await enforceRateLimit(c, 'session-write', LIMITS.sessionWriteLimitPerTenMinutes);
    if (limited) return limited;
    const row = await loadOwnedSession(c);
    if (!row) return sessionNotFound(c);

    const nowIso = new Date().toISOString();
    const measurement = await latestMeasurement(c.env.DB, row.id);
    const evidence = evidenceFromRow(measurement);
    const context = contextFromRow(row);
    // Optional customer-reported comparison observations are accepted only through the validated
    // session fields in Phase 1; none are inferred. Unknown optional body is ignored safely.
    const observations: ComparisonObservations = {};
    const fixes = approvedFixScopes(nowIso);
    // Hard closed: the checkout kill switch cannot be opened by environment configuration alone.
    const checkoutEnabled = false;
    const diagnosis = diagnose(context, evidence, { fixes, checkoutEnabled, nowIso, observations });

    const runId = generateId();
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE diagnostic_runs SET is_current = 0 WHERE session_id = ?1 AND is_current = 1').bind(row.id),
      c.env.DB.prepare(
        `INSERT INTO diagnostic_runs (id, session_id, measurement_id, rules_version, outcome, result_json, created_at, is_current)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1)`,
      ).bind(runId, row.id, measurement?.id ?? null, diagnosis.rulesVersion, diagnosis.outcome, JSON.stringify(diagnosis), nowIso),
      c.env.DB.prepare(`UPDATE diagnostic_sessions SET status = 'analyzed', updated_at = ?2 WHERE id = ?1`).bind(row.id, nowIso),
    ]);

    return c.json(
      {
        report: {
          id: runId,
          sessionId: row.id,
          generatedAt: nowIso,
          rulesVersion: diagnosis.rulesVersion,
          outcome: diagnosis.outcome,
          context,
          diagnosis,
          measurement: measurement ? toPublicMeasurement(measurement) : null,
        },
      },
      201,
    );
  });

  app.get('/api/v1/diagnostic-sessions/:id/report', async (c) => {
    const row = await loadOwnedSession(c);
    if (!row) return sessionNotFound(c);
    const run = await currentRun(c.env.DB, row.id);
    if (!run) {
      return sendError(c, 409, 'analysis_not_run', 'No current analysis exists for this session. Run the analysis first.');
    }
    let diagnosis: unknown;
    try {
      diagnosis = JSON.parse(run.result_json) as unknown;
    } catch {
      return sendError(c, 500, 'report_corrupt', 'The stored analysis could not be read.');
    }
    const measurementRow = run.measurement_id
      ? await c.env.DB.prepare('SELECT * FROM measurement_results WHERE id = ?1').bind(run.measurement_id).first<MeasurementRow>()
      : null;
    return c.json({
      report: {
        id: run.id,
        sessionId: row.id,
        generatedAt: run.created_at,
        rulesVersion: run.rules_version,
        outcome: run.outcome,
        context: contextFromRow(row),
        diagnosis,
        measurement: measurementRow ? toPublicMeasurement(measurementRow) : null,
      },
    });
  });

  // ---- Ticket-authenticated adaptive meter endpoints (http-meter-v2) ----------------------
  // These routes are gated by resolveMeasurementRuntime: loopback local development only,
  // or an explicitly configured authorized origin. Every request consumes ticket allowance.
  const ticketFailure = async (c: Context<AppEnv>, ticketId: string): Promise<Response> => {
    const nowIso = new Date().toISOString();
    const fresh = await c.env.DB.prepare('SELECT * FROM measurement_tickets WHERE id = ?1').bind(ticketId).first<TicketRow>();
    if (!fresh) return sendError(c, 403, 'ticket_invalid', 'This measurement ticket is not valid.');
    return sendTicketUnavailable(c, fresh, nowIso);
  };

  const noStoreHeaders = (scope: string): Record<string, string> => ({
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
    Pragma: 'no-cache',
    Expires: '0',
    'X-NetFix-Scope': scope,
  });

  app.get('/api/measure/v1/ping', async (c) => {
    const resolved = await resolveTicketRequest(c);
    if (resolved instanceof Response) return resolved;
    const { ticket, runtime, nowIso } = resolved;
    const reserved = await reservePing(c.env.DB, ticket.id, nowIso);
    if (!reserved) return ticketFailure(c, ticket.id);
    return new Response(JSON.stringify({ ok: true, n: c.req.query('n') ?? null, t: Date.now() }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        ...noStoreHeaders(runtime.scope),
      },
    });
  });

  app.get('/api/measure/v1/download', async (c) => {
    const resolved = await resolveTicketRequest(c);
    if (resolved instanceof Response) return resolved;
    const { ticket, runtime, nowIso } = resolved;
    const raw = c.req.query('bytes') ?? '';
    if (!/^[0-9]{1,10}$/.test(raw)) return sendError(c, 400, 'invalid_bytes', 'bytes must be a positive integer.');
    const bytes = Number(raw);
    if (!Number.isSafeInteger(bytes) || bytes < 1) return sendError(c, 400, 'invalid_bytes', 'bytes must be a positive integer.');
    if (bytes > ticket.max_download_request_bytes) {
      return sendError(c, 400, 'request_too_large', 'Requested download exceeds the per-request limit of this ticket.', {
        maxRequestBytes: ticket.max_download_request_bytes,
      });
    }
    const reserved = await reserveDownload(c.env.DB, ticket.id, bytes, nowIso);
    if (!reserved) return ticketFailure(c, ticket.id);
    return new Response(randomByteStream(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(bytes),
        ...noStoreHeaders(runtime.scope),
      },
    });
  });

  app.post('/api/measure/v1/upload', async (c) => {
    const resolved = await resolveTicketRequest(c);
    if (resolved instanceof Response) return resolved;
    const { ticket, runtime, nowIso } = resolved;
    const contentType = (c.req.header('content-type') ?? '').toLowerCase();
    if (!contentType.startsWith('application/octet-stream')) {
      return sendError(c, 400, 'invalid_content_type', 'Upload probe expects application/octet-stream.');
    }
    const raw = c.req.query('bytes') ?? '';
    if (!/^[0-9]{1,10}$/.test(raw)) return sendError(c, 400, 'invalid_bytes', 'bytes must be a positive integer.');
    const bytes = Number(raw);
    if (!Number.isSafeInteger(bytes) || bytes < 1) return sendError(c, 400, 'invalid_bytes', 'bytes must be a positive integer.');
    if (bytes > ticket.max_upload_request_bytes) {
      return sendError(c, 400, 'request_too_large', 'Requested upload exceeds the per-request limit of this ticket.', {
        maxRequestBytes: ticket.max_upload_request_bytes,
      });
    }
    // The reservation is charged before the body is read: failed or truncated attempts still
    // consume allowance, so retries cannot exceed the ticket's server-enforced budget.
    const reserved = await reserveUpload(c.env.DB, ticket.id, bytes, nowIso);
    if (!reserved) return ticketFailure(c, ticket.id);
    const drained = await drainBytesLimited(c.req.raw, bytes, bytes);
    if (!drained.ok) {
      if (drained.reason === 'too_large') {
        return sendError(c, 413, 'payload_too_large', 'Upload body exceeds the declared or allowed byte count.');
      }
      return sendError(c, 400, 'unreadable_body', 'Upload body could not be read.');
    }
    if (drained.bytes !== bytes) {
      return sendError(c, 400, 'upload_incomplete', 'Upload body length does not match the declared byte count.', {
        declaredBytes: bytes,
        receivedBytes: drained.bytes,
      });
    }
    return c.json({ ok: true, bytes: drained.bytes, scope: runtime.scope }, 200, noStoreHeaders(runtime.scope));
  });

  // ---- Local-development measurement probes (loopback only, never internet metrics) ------
  const localProbeGate = (c: Context<AppEnv>): Response | null => {
    if (!localProbeAllowed(c.env, c.req.raw)) {
      return sendError(
        c,
        403,
        'local_measurements_disabled',
        'Local development probes are disabled. Internet measurement is not available in this release.',
      );
    }
    return null;
  };

  app.get('/api/measure/ping', (c) => {
    const blocked = localProbeGate(c);
    if (blocked) return blocked;
    return c.json({ ok: true, n: c.req.query('n') ?? null, t: Date.now() });
  });

  app.get('/api/measure/download', (c) => {
    const blocked = localProbeGate(c);
    if (blocked) return blocked;
    const raw = c.req.query('bytes');
    let bytes = LIMITS.maxProbeChunkBytes;
    if (raw !== undefined) {
      if (!/^[0-9]{1,8}$/.test(raw)) return sendError(c, 400, 'invalid_bytes', 'bytes must be a positive integer.');
      bytes = Number(raw);
      if (bytes < 1 || bytes > LIMITS.maxProbeChunkBytes) {
        return sendError(c, 400, 'invalid_bytes', `bytes must be between 1 and ${LIMITS.maxProbeChunkBytes}.`);
      }
    }
    return new Response(randomPayload(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(bytes),
        'Cache-Control': 'no-store',
        'X-NetFix-Scope': 'local-development',
      },
    });
  });

  app.post('/api/measure/upload', async (c) => {
    const blocked = localProbeGate(c);
    if (blocked) return blocked;
    const contentType = c.req.header('content-type') ?? '';
    if (!contentType.toLowerCase().startsWith('application/octet-stream')) {
      return sendError(c, 400, 'invalid_content_type', 'Upload probe expects application/octet-stream.');
    }
    const body = await readBytesLimited(c.req.raw, LIMITS.maxProbeChunkBytes);
    if (!body.ok) {
      if (body.reason === 'too_large') return sendError(c, 413, 'payload_too_large', 'Probe upload exceeds the local chunk limit.');
      return sendError(c, 400, 'unreadable_body', 'Probe upload could not be read.');
    }
    if (body.bytes.byteLength === 0) return sendError(c, 400, 'empty_body', 'Probe upload must not be empty.');
    return c.json({ ok: true, bytes: body.bytes.byteLength, scope: 'local-development' });
  });

  // ---- Fallbacks --------------------------------------------------------------------------
  app.all('/api/*', (c) => sendError(c, 404, 'not_found', 'API route not found.'));
  app.notFound((c) => sendError(c, 404, 'not_found', 'Resource not found.'));
  app.onError((error, c) => {
    const requestId = c.get('requestId') || 'unknown';
    console.error(JSON.stringify({ level: 'error', event: 'unhandled_api_error', requestId, name: error.name }));
    return sendError(c, 500, 'internal_error', 'An unexpected error occurred.');
  });

  return app;
}

export function describeProductPricing(): { product: ProductId; priceSen: number; price: string; validityMonths: number }[] {
  return (Object.keys(PRODUCTS) as ProductId[]).map((product) => ({
    product,
    priceSen: PRODUCTS[product].priceSen,
    price: money(PRODUCTS[product].priceSen),
    validityMonths: PRODUCTS[product].validityMonths,
  }));
}

export { localeSchema, purgeExpiredRateLimits };
export type { Locale };
