/** D1 row types, serializers and small persistence helpers. */

export interface SessionRow {
  id: string;
  token_hash: string;
  created_at: string;
  updated_at: string;
  expires_at: string;
  locale: string;
  product: string;
  symptom: string;
  provider_name: string;
  provider_source: string;
  plan_mbps: number | null;
  device_model: string;
  device_firmware: string;
  device_source: string;
  identify_method: string | null;
  identified_at: string | null;
  consent_version: string;
  notice_version: string;
  status: string;
}

export interface MeasurementRow {
  id: string;
  session_id: string;
  scope: string;
  provenance: string;
  method: string;
  adapter_version: string;
  metrics_json: string;
  quality_json: string;
  bytes_downloaded: number;
  bytes_uploaded: number;
  budget_bytes: number;
  client_started_at: string | null;
  client_finished_at: string | null;
  received_at: string;
  /** Present for ticket-governed http-meter-v2 runs (migration 0002). */
  ticket_id?: string | null;
  /** Server-side snapshot of the ticket transfer ledger at submission time. */
  server_observation_json?: string | null;
}

export interface RunRow {
  id: string;
  session_id: string;
  measurement_id: string | null;
  rules_version: string;
  outcome: string;
  result_json: string;
  created_at: string;
  is_current: number;
}

export function toPublicSession(row: SessionRow) {
  return {
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at,
    locale: row.locale,
    product: row.product,
    symptom: row.symptom,
    provider: { name: row.provider_name, source: row.provider_source },
    planMbps: row.plan_mbps,
    device: {
      model: row.device_model,
      firmwareOrOs: row.device_firmware,
      source: row.device_source,
      identifyMethod: row.identify_method,
      identifiedAt: row.identified_at,
    },
    consentVersion: row.consent_version,
    noticeVersion: row.notice_version,
    status: row.status,
  };
}

export type PublicSession = ReturnType<typeof toPublicSession>;

function safeJson<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

export function toPublicMeasurement(row: MeasurementRow) {
  return {
    id: row.id,
    scope: row.scope,
    provenance: row.provenance,
    method: row.method,
    adapterVersion: row.adapter_version,
    metrics: safeJson<Record<string, unknown>>(row.metrics_json, {}),
    quality: safeJson<Record<string, unknown>>(row.quality_json, {}),
    bytesDownloaded: row.bytes_downloaded,
    bytesUploaded: row.bytes_uploaded,
    budgetBytes: row.budget_bytes,
    clientStartedAt: row.client_started_at,
    clientFinishedAt: row.client_finished_at,
    receivedAt: row.received_at,
    ticketId: row.ticket_id ?? null,
    serverObservation: row.server_observation_json
      ? safeJson<Record<string, unknown> | null>(row.server_observation_json, null)
      : null,
  };
}

export type PublicMeasurement = ReturnType<typeof toPublicMeasurement>;

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfterSeconds: number;
}

/**
 * Atomic fixed-window counter backed by D1. The window key embeds the window index, so each
 * window is a single upsert with RETURNING.
 */
export async function consumeRateLimit(
  db: D1Database,
  scope: string,
  client: string,
  limit: number,
  windowMs: number,
  nowMs: number,
): Promise<RateLimitResult> {
  const windowIndex = Math.floor(nowMs / windowMs);
  const windowStart = windowIndex * windowMs;
  const key = `${scope}:${client}:${windowIndex}`;
  const expiresAt = windowStart + 2 * windowMs;
  const row = await db
    .prepare(
      `INSERT INTO rate_limit_buckets (key, window_start, count, expires_at)
       VALUES (?1, ?2, 1, ?3)
       ON CONFLICT(key) DO UPDATE SET count = count + 1
       RETURNING count`,
    )
    .bind(key, windowStart, expiresAt)
    .first<{ count: number }>();
  const count = row?.count ?? 1;
  return {
    allowed: count <= limit,
    count,
    limit,
    retryAfterSeconds: Math.max(1, Math.ceil((windowStart + windowMs - nowMs) / 1000)),
  };
}

export async function purgeExpiredRateLimits(db: D1Database, nowMs: number): Promise<void> {
  await db.prepare('DELETE FROM rate_limit_buckets WHERE expires_at < ?1').bind(nowMs).run();
}
