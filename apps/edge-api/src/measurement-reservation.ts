export interface MeasurementReservation {
  session_id: string;
  active_ticket_count: number;
  issued_ticket_count: number;
  reserved_budget_bytes: number;
  max_active_ticket_count: number;
  max_issued_ticket_count: number;
  max_reserved_budget_bytes: number;
  updated_at: string;
}

/**
 * Atomically reserves one future-issued ticket slot and its budget for a session.
 * Each call is one conditional D1 UPDATE/INSERT, never a read-then-write decision.
 */
export async function reserveSessionTicket(
  db: D1Database,
  sessionId: string,
  budgetBytes: number,
  nowIso: string,
  maxActive: number,
  maxIssued: number,
  maxBudget: number,
): Promise<'reserved' | 'active_limit' | 'issued_limit' | 'budget_limit'> {
  if (!Number.isSafeInteger(budgetBytes) || budgetBytes < 1 || budgetBytes > maxBudget) return 'budget_limit';

  const existing = await db
    .prepare('SELECT * FROM measurement_session_reservations WHERE session_id = ?1')
    .bind(sessionId)
    .first<MeasurementReservation>();

  if (!existing) {
    const inserted = await db
      .prepare(
        `INSERT OR IGNORE INTO measurement_session_reservations
          (session_id, active_ticket_count, issued_ticket_count, reserved_budget_bytes,
           max_active_ticket_count, max_issued_ticket_count, max_reserved_budget_bytes, updated_at)
         VALUES (?1, 1, 1, ?2, ?3, ?4, ?5, ?6)`,
      )
      .bind(sessionId, budgetBytes, maxActive, maxIssued, maxBudget, nowIso)
      .run();
    if ((inserted.meta?.changes ?? 0) === 1) return 'reserved';
  }

  const row = existing ?? await db
    .prepare('SELECT * FROM measurement_session_reservations WHERE session_id = ?1')
    .bind(sessionId)
    .first<MeasurementReservation>();
  if (!row) return 'budget_limit';
  if (row.active_ticket_count >= row.max_active_ticket_count) return 'active_limit';
  if (row.issued_ticket_count >= row.max_issued_ticket_count) return 'issued_limit';
  if (row.reserved_budget_bytes + budgetBytes > row.max_reserved_budget_bytes) return 'budget_limit';

  const updated = await db
    .prepare(
      `UPDATE measurement_session_reservations
       SET active_ticket_count = active_ticket_count + 1,
           issued_ticket_count = issued_ticket_count + 1,
           reserved_budget_bytes = reserved_budget_bytes + ?2,
           updated_at = ?3
       WHERE session_id = ?1
         AND active_ticket_count + 1 <= max_active_ticket_count
         AND issued_ticket_count + 1 <= max_issued_ticket_count
         AND reserved_budget_bytes + ?2 <= max_reserved_budget_bytes`,
    )
    .bind(sessionId, budgetBytes, nowIso)
    .run();
  if ((updated.meta?.changes ?? 0) === 1) return 'reserved';

  const fresh = await db
    .prepare('SELECT * FROM measurement_session_reservations WHERE session_id = ?1')
    .bind(sessionId)
    .first<MeasurementReservation>();
  if (!fresh) return 'budget_limit';
  if (fresh.active_ticket_count >= fresh.max_active_ticket_count) return 'active_limit';
  if (fresh.issued_ticket_count >= fresh.max_issued_ticket_count) return 'issued_limit';
  if (fresh.reserved_budget_bytes + budgetBytes > fresh.max_reserved_budget_bytes) return 'budget_limit';
  return 'budget_limit';
}

export async function reconcileSessionReservations(db: D1Database, nowIso: string): Promise<void> {
  await db.prepare(
    `UPDATE measurement_session_reservations
     SET active_ticket_count = MIN(
           max_active_ticket_count,
           (SELECT COUNT(*) FROM measurement_tickets
             WHERE measurement_tickets.session_id = measurement_session_reservations.session_id
               AND status = 'active' AND expires_at > ?1)),
         reserved_budget_bytes = MIN(
           max_reserved_budget_bytes,
           (SELECT COALESCE(SUM(budget_bytes), 0) FROM measurement_tickets
             WHERE measurement_tickets.session_id = measurement_session_reservations.session_id
               AND status != 'cancelled')),
         updated_at = ?1
     WHERE session_id IN (SELECT session_id FROM measurement_tickets)`,
  ).bind(nowIso).run();
}
