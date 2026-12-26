-- NetFix MY — initial D1 schema (Phase 1). Append-only migration; never edit after applying.
-- All timestamps are UTC ISO-8601 strings. Anonymous sessions are bearer-token protected and
-- store only a SHA-256 hash of the token, never the token itself.
-- No payment, account, device-licensing or customer-identity tables exist in Phase 1.

CREATE TABLE diagnostic_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  locale TEXT NOT NULL CHECK (locale IN ('en', 'ms')),
  product TEXT NOT NULL CHECK (product IN ('mobile', 'home_wifi', 'mobile_broadband')),
  symptom TEXT NOT NULL CHECK (symptom IN ('slow', 'lag', 'drops', 'coverage', 'check')),
  provider_name TEXT NOT NULL DEFAULT '',
  provider_source TEXT NOT NULL DEFAULT 'none' CHECK (provider_source IN ('none', 'user_confirmed')),
  plan_mbps REAL CHECK (plan_mbps IS NULL OR (plan_mbps > 0 AND plan_mbps <= 100000)),
  device_model TEXT NOT NULL DEFAULT '',
  device_firmware TEXT NOT NULL DEFAULT '',
  device_source TEXT NOT NULL DEFAULT 'unknown' CHECK (device_source IN ('unknown', 'self_reported')),
  identify_method TEXT CHECK (identify_method IS NULL OR identify_method IN ('manual', 'catalog_search', 'photo_confirmed')),
  identified_at TEXT,
  consent_version TEXT NOT NULL,
  notice_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'measured', 'analyzed'))
);

CREATE INDEX idx_sessions_expires_at ON diagnostic_sessions (expires_at);

-- Measurement evidence. Provenance is server-assigned; clients never choose it.
CREATE TABLE measurement_results (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES diagnostic_sessions (id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('local-development', 'authorized-internet')),
  provenance TEXT NOT NULL CHECK (provenance IN ('browser_reported', 'measurement_endpoint_observed')),
  method TEXT NOT NULL,
  adapter_version TEXT NOT NULL,
  metrics_json TEXT NOT NULL,
  quality_json TEXT NOT NULL,
  bytes_downloaded INTEGER NOT NULL CHECK (bytes_downloaded >= 0),
  bytes_uploaded INTEGER NOT NULL CHECK (bytes_uploaded >= 0),
  budget_bytes INTEGER NOT NULL CHECK (budget_bytes > 0),
  client_started_at TEXT,
  client_finished_at TEXT,
  received_at TEXT NOT NULL
);

CREATE INDEX idx_measurements_session ON measurement_results (session_id, received_at);

-- Deterministic rule-engine runs. Only one run per session is current.
CREATE TABLE diagnostic_runs (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES diagnostic_sessions (id) ON DELETE CASCADE,
  measurement_id TEXT REFERENCES measurement_results (id) ON DELETE SET NULL,
  rules_version TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('no_measurement', 'local_development_only', 'internet_incomplete', 'findings_available')),
  result_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  is_current INTEGER NOT NULL DEFAULT 1 CHECK (is_current IN (0, 1))
);

CREATE INDEX idx_runs_session_current ON diagnostic_runs (session_id, is_current);

-- Fixed-window rate-limit counters (privacy-light: scope + coarse client key + window).
CREATE TABLE rate_limit_buckets (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL CHECK (count > 0),
  expires_at INTEGER NOT NULL
);

CREATE INDEX idx_rate_limit_expires ON rate_limit_buckets (expires_at);
