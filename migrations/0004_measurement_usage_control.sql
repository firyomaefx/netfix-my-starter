-- NetFix MY - cross-session/global measurement transfer and abuse controls (Milestone 9).
-- Append-only. This migration does not enable internet measurement or create any resource.

CREATE TABLE measurement_usage_ledger (
  period_key TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('session', 'client', 'global_daily', 'global_monthly')),
  scope_id TEXT NOT NULL,
  reserved_bytes INTEGER NOT NULL DEFAULT 0 CHECK (reserved_bytes >= 0),
  observed_bytes INTEGER NOT NULL DEFAULT 0 CHECK (observed_bytes >= 0),
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  max_bytes INTEGER NOT NULL CHECK (max_bytes >= 0),
  max_requests INTEGER NOT NULL CHECK (max_requests >= 0),
  updated_at TEXT NOT NULL,
  expires_at TEXT,
  PRIMARY KEY (period_key, scope, scope_id),
  CHECK (reserved_bytes <= max_bytes),
  CHECK (observed_bytes <= reserved_bytes),
  CHECK (request_count <= max_requests)
);

CREATE INDEX idx_measurement_usage_scope ON measurement_usage_ledger (scope, scope_id, period_key);
CREATE INDEX idx_measurement_usage_expiry ON measurement_usage_ledger (expires_at);
