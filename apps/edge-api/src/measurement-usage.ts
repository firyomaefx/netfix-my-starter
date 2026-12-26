export interface MeasurementUsageLimit {
  scope: 'session' | 'client' | 'global_daily' | 'global_monthly';
  scopeId: string;
  periodKey: string;
  maxBytes: number;
  maxRequests: number;
}

export function utcPeriodKey(scope: 'global_daily', nowIso: string): string;
export function utcPeriodKey(scope: 'global_monthly', nowIso: string): string;
export function utcPeriodKey(scope: 'session' | 'client', nowIso: string): string;
export function utcPeriodKey(scope: 'session' | 'client' | 'global_daily' | 'global_monthly', nowIso: string): string {
  const date = new Date(nowIso);
  if (Number.isNaN(date.getTime())) throw new TypeError('Invalid usage period timestamp');
  if (scope === 'global_monthly') return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  if (scope === 'global_daily') return date.toISOString().slice(0, 10);
  return 'rolling';
}

export type UsageReservation = 'reserved' | 'byte_limit' | 'request_limit' | 'invalid';

export async function reserveMeasurementUsage(
  db: D1Database,
  limit: MeasurementUsageLimit,
  reserveBytes: number,
  reserveRequests: number,
  nowIso: string,
  expiresAt: string | null,
): Promise<UsageReservation> {
  if (!Number.isSafeInteger(reserveBytes) || reserveBytes < 0 || !Number.isSafeInteger(reserveRequests) || reserveRequests < 0) return 'invalid';

  const row = await db.prepare(
    `INSERT OR IGNORE INTO measurement_usage_ledger
      (period_key, scope, scope_id, reserved_bytes, observed_bytes, request_count, max_bytes, max_requests, updated_at, expires_at)
     VALUES (?1, ?2, ?3, 0, 0, 0, ?4, ?5, ?6, ?7)`,
  ).bind(limit.periodKey, limit.scope, limit.scopeId, limit.maxBytes, limit.maxRequests, nowIso, expiresAt).run();

  const updated = await db.prepare(
    `UPDATE measurement_usage_ledger
     SET reserved_bytes = reserved_bytes + ?4,
         request_count = request_count + ?5,
         updated_at = ?6,
         expires_at = COALESCE(?7, expires_at)
     WHERE period_key = ?1 AND scope = ?2 AND scope_id = ?3
       AND reserved_bytes + ?4 <= max_bytes
       AND request_count + ?5 <= max_requests`,
  ).bind(limit.periodKey, limit.scope, limit.scopeId, reserveBytes, reserveRequests, nowIso, expiresAt).run();
  if ((updated.meta?.changes ?? 0) === 1) return 'reserved';

  const fresh = await db.prepare(
    'SELECT reserved_bytes, observed_bytes, request_count, max_bytes, max_requests FROM measurement_usage_ledger WHERE period_key = ?1 AND scope = ?2 AND scope_id = ?3',
  ).bind(limit.periodKey, limit.scope, limit.scopeId).first<{ reserved_bytes: number; observed_bytes: number; request_count: number; max_bytes: number; max_requests: number }>();
  if (!fresh) return 'invalid';
  if (fresh.request_count + reserveRequests > fresh.max_requests) return 'request_limit';
  if (fresh.reserved_bytes + reserveBytes > fresh.max_bytes) return 'byte_limit';
  return 'invalid';
}

export async function observeMeasurementUsage(
  db: D1Database,
  limit: MeasurementUsageLimit,
  observedBytes: number,
  nowIso: string,
): Promise<boolean> {
  if (!Number.isSafeInteger(observedBytes) || observedBytes < 0) return false;
  const updated = await db.prepare(
    `UPDATE measurement_usage_ledger
     SET observed_bytes = observed_bytes + ?4,
         updated_at = ?5
     WHERE period_key = ?1 AND scope = ?2 AND scope_id = ?3
       AND observed_bytes + ?4 <= reserved_bytes
       AND observed_bytes + ?4 <= max_bytes`,
  ).bind(limit.periodKey, limit.scope, limit.scopeId, observedBytes, nowIso).run();
  return (updated.meta?.changes ?? 0) === 1;
}
