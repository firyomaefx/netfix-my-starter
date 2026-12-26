-- NetFix MY - harden measurement session concurrency and abuse controls (Milestone 8).
-- Append-only migration. It does not enable internet measurement or any hosted endpoint.

CREATE TABLE measurement_session_reservations (
  session_id TEXT PRIMARY KEY REFERENCES diagnostic_sessions (id) ON DELETE CASCADE,
  active_ticket_count INTEGER NOT NULL DEFAULT 0 CHECK (active_ticket_count >= 0),
  issued_ticket_count INTEGER NOT NULL DEFAULT 0 CHECK (issued_ticket_count >= 0),
  reserved_budget_bytes INTEGER NOT NULL DEFAULT 0 CHECK (reserved_budget_bytes >= 0),
  max_active_ticket_count INTEGER NOT NULL CHECK (max_active_ticket_count >= 1),
  max_issued_ticket_count INTEGER NOT NULL CHECK (max_issued_ticket_count >= 1),
  max_reserved_budget_bytes INTEGER NOT NULL CHECK (max_reserved_budget_bytes >= 1),
  updated_at TEXT NOT NULL,
  CHECK (active_ticket_count <= max_active_ticket_count),
  CHECK (issued_ticket_count <= max_issued_ticket_count),
  CHECK (reserved_budget_bytes <= max_reserved_budget_bytes)
);

CREATE INDEX idx_measurement_reservations_updated ON measurement_session_reservations (updated_at);

-- Appendix constraints are enforced by application SQL; these are explicit guardrails for
-- future rows or direct D1 maintenance. Ticket IDs and status changes remain append-safe.
CREATE INDEX idx_measurement_tickets_active_session ON measurement_tickets (session_id, status, expires_at);
