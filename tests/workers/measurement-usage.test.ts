import { describe, expect, it } from 'vitest';
import { env } from 'cloudflare:test';
import { observeMeasurementUsage, reserveMeasurementUsage, utcPeriodKey } from '../../apps/edge-api/src/measurement-usage';

const DB = (env as unknown as { DB: D1Database }).DB;

describe('global measurement usage ledger', () => {
  it('creates UTC period keys and rejects invalid usage sizes', async () => {
    expect(utcPeriodKey('global_daily', '2026-12-26T23:30:00Z')).toBe('2026-12-26');
    expect(utcPeriodKey('global_monthly', '2026-12-26T23:30:00Z')).toBe('2026-12');
    expect(utcPeriodKey('session', '2026-12-26T23:30:00Z')).toBe('rolling');

    const limit = { scope: 'global_daily' as const, scopeId: 'test-daily', periodKey: '2026-12-26', maxBytes: 1000, maxRequests: 3 };
    expect(await reserveMeasurementUsage(DB, limit, -1, 1, '2026-12-26T23:30:00Z', null)).toBe('invalid');
  });

  it('fails closed at byte/request limits and never observes beyond reservations', async () => {
    const now = '2026-12-26T23:30:00Z';
    const limit = { scope: 'global_daily' as const, scopeId: 'test-' + crypto.randomUUID(), periodKey: utcPeriodKey('global_daily', now), maxBytes: 100, maxRequests: 2 };

    expect(await reserveMeasurementUsage(DB, limit, 80, 1, now, null)).toBe('reserved');
    expect(await reserveMeasurementUsage(DB, limit, 30, 1, now, null)).toBe('byte_limit');
    expect(await reserveMeasurementUsage(DB, limit, 20, 2, now, null)).toBe('request_limit');

    expect(await observeMeasurementUsage(DB, limit, 60, now)).toBe(true);
    expect(await observeMeasurementUsage(DB, limit, 20, now)).toBe(true);
    expect(await observeMeasurementUsage(DB, limit, 1, now)).toBe(false);
  });
});
