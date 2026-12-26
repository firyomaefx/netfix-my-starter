-- NetFix MY - measurement tickets and server-side transfer accounting (Milestone 7).
-- Append-only migration; 0001_initial.sql is already applied and must not be edited.
-- A ticket is a one-use capability for one anonymous session and one test profile. Only the
-- SHA-256 hash of its token is stored. Counters are reserved atomically before bytes are
-- served or accepted, so concurrent requests cannot exceed a ticket's hard allowance.
-- No production internet endpoint is enabled by this migration; running it changes no gate.

CREATE TABLE measurement_tickets (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES diagnostic_sessions (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  scope TEXT NOT NULL CHECK (scope IN ('local-development', 'authorized-internet')),
  provider_id TEXT NOT NULL,
  profile_id TEXT NOT NULL CHECK (
    profile_id IN (
      'mobile_quick_health', 'mobile_free_diagnosis', 'mobile_advanced_diagnosis', 'mobile_full_5g',
      'home_wifi', 'broadband_4g5g', 'gaming_latency', 'stability_short'
    )
  ),
  profile_version TEXT NOT NULL,
  method TEXT NOT NULL,
  adapter_version TEXT NOT NULL,
  max_download_bytes INTEGER NOT NULL CHECK (max_download_bytes >= 0),
  max_upload_bytes INTEGER NOT NULL CHECK (max_upload_bytes >= 0),
  budget_bytes INTEGER NOT NULL CHECK (budget_bytes > 0),
  max_ping_requests INTEGER NOT NULL CHECK (max_ping_requests >= 0),
  max_download_requests INTEGER NOT NULL CHECK (max_download_requests >= 0),
  max_upload_requests INTEGER NOT NULL CHECK (max_upload_requests >= 0),
  max_download_request_bytes INTEGER NOT NULL CHECK (max_download_request_bytes >= 0),
  max_upload_request_bytes INTEGER NOT NULL CHECK (max_upload_request_bytes >= 0),
  used_download_bytes INTEGER NOT NULL DEFAULT 0 CHECK (used_download_bytes >= 0),
  used_upload_bytes INTEGER NOT NULL DEFAULT 0 CHECK (used_upload_bytes >= 0),
  ping_requests_used INTEGER NOT NULL DEFAULT 0 CHECK (ping_requests_used >= 0),
  download_requests_used INTEGER NOT NULL DEFAULT 0 CHECK (download_requests_used >= 0),
  upload_requests_used INTEGER NOT NULL DEFAULT 0 CHECK (upload_requests_used >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled', 'expired')),
  issued_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  first_request_at TEXT,
  last_request_at TEXT,
  completed_at TEXT,
  result_measurement_id TEXT,
  CHECK (used_download_bytes <= max_download_bytes),
  CHECK (used_upload_bytes <= max_upload_bytes),
  CHECK (ping_requests_used <= max_ping_requests),
  CHECK (download_requests_used <= max_download_requests),
  CHECK (upload_requests_used <= max_upload_requests),
  CHECK (used_download_bytes + used_upload_bytes <= budget_bytes)
);

CREATE INDEX idx_tickets_session ON measurement_tickets (session_id, issued_at);
CREATE INDEX idx_tickets_status_expires ON measurement_tickets (status, expires_at);

-- Link stored measurement evidence to its ticket and keep the server's own transfer ledger snapshot.
ALTER TABLE measurement_results ADD COLUMN ticket_id TEXT;
ALTER TABLE measurement_results ADD COLUMN server_observation_json TEXT;

CREATE UNIQUE INDEX idx_measurements_ticket ON measurement_results (ticket_id) WHERE ticket_id IS NOT NULL;
