import { Hono, type Context } from 'hono';
import {
  APP_NAME,
  APP_VERSION,
  CONSENT_VERSION,
  LIMITS,
  MAX_MEASUREMENT_BUDGET_BYTES,
  MEASUREMENT_ADAPTER_VERSION,
  NOTICE_VERSION,
  PHASE,
  PRODUCTS,
  RULES_VERSION,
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
} from '@netfix/shared';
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
import { localProbeAllowed, type AppEnv } from './env';
import { parseJsonBody, readBytesLimited, sendError } from './http';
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
  generateId,
  generateSessionToken,
  sha256Hex,
  timingSafeEqualStrings,
} from './security';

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

export function createApp() {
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
        internetMeasurementEnabled: false,
        authorizedEndpointConfigured: false,
        localDevelopmentEnabled: localEnabled,
        scope: localEnabled ? 'local-development' : 'disabled',
        reason: 'authorized_internet_endpoint_not_configured',
      },
      checkoutEnabled: false,
      paymentsKillSwitch: 'closed',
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

  // ---- Measurement evidence submission (gated) --------------------------------------------
  app.post('/api/v1/diagnostic-sessions/:id/test-results', async (c) => {
    const limited = await enforceRateLimit(c, 'session-write', LIMITS.sessionWriteLimitPerTenMinutes);
    if (limited) return limited;
    const row = await loadOwnedSession(c);
    if (!row) return sessionNotFound(c);

    const parsed = await parseJsonBody(c.req.raw, submitTestResultSchema, LIMITS.maxMeasurementBodyBytes);
    if (!parsed.ok) return sendError(c, parsed.status, parsed.code, parsed.message, parsed.details);
    const input = parsed.data;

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
