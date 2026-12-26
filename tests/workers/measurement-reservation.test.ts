import { describe, expect, it } from 'vitest';
import { env } from 'cloudflare:test';
import { reconcileSessionReservations, reserveSessionTicket } from '../../apps/edge-api/src/measurement-reservation';

const DB = (env as unknown as { DB: D1Database }).DB;

async function insertSession(id: string): Promise<void> {
  const now = new Date().toISOString();
  await DB.prepare(
    `INSERT INTO diagnostic_sessions
      (id, token_hash, locale, product, symptom, provider_source, provider_name, plan_mbps,
       device_source, device_model, device_firmware, consent_version, notice_version, status,
       created_at, updated_at, expires_at)
     VALUES (?1, ?2, 'en', 'mobile', 'slow', 'none', '', NULL,
       'unknown', '', '', '2026-12-26.v1', '2026-12-26.v1', 'created', ?3, ?3, ?4)`,
  ).bind(id, 'a'.repeat(64), now, new Date(Date.now() + 86_400_000).toISOString()).run();
}

describe('measurement session reservation hardening', () => {
  it('atomically reserves count and budget under concurrent issuers', async () => {
    const id = crypto.randomUUID();
    await insertSession(id);
    const now = new Date().toISOString();

    const outcomes = await Promise.all([
      reserveSessionTicket(DB, id, 100, now, 2, 2, 250),
      reserveSessionTicket(DB, id, 100, now, 2, 2, 250),
      reserveSessionTicket(DB, id, 100, now, 2, 2, 250),
    ]);

    expect(outcomes.filter((x) => x === 'reserved')).toHaveLength(2);
    expect(outcomes.filter((x) => x !== 'reserved')).toHaveLength(1);

    const row = await DB.prepare('SELECT * FROM measurement_session_reservations WHERE session_id = ?1')
      .bind(id).first<Record<string, number>>();
    expect(row?.issued_ticket_count).toBe(2);
    expect(row?.active_ticket_count).toBe(2);
    expect(row?.reserved_budget_bytes).toBe(200);
  });

  it('reconciles expired reservations from the ticket ledger and never increases counts', async () => {
    const id = crypto.randomUUID();
    await insertSession(id);
    const now = new Date().toISOString();
    await reserveSessionTicket(DB, id, 100, now, 4, 4, 500);

    await DB.prepare(
      `INSERT INTO measurement_tickets
        (id, session_id, token_hash, scope, provider_id, profile_id, profile_version, method, adapter_version,
         max_download_bytes, max_upload_bytes, budget_bytes, max_ping_requests, max_download_requests,
         max_upload_requests, max_download_request_bytes, max_upload_request_bytes, status, issued_at, expires_at)
       VALUES (?1, ?2, ?3, 'local-development', 'local-development', 'mobile_quick_health', '1.0.0',
         'http-meter-v2', 'http-meter-2.0.0', 3001280, 1250000, 4251280, 5, 5, 5, 2000000, 1000000,
         'expired', ?4, ?5)`,
    ).bind(id + '-ticket', id, 'b'.repeat(64), now, new Date(Date.now() - 1000).toISOString()).run();

    await reconcileSessionReservations(DB, now);
    const row = await DB.prepare('SELECT * FROM measurement_session_reservations WHERE session_id = ?1')
      .bind(id).first<Record<string, number>>();
    expect(row?.active_ticket_count).toBe(0);
  });
});
