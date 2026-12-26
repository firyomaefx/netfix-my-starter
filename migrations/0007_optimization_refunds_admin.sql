-- NetFix MY - guided optimization, evidence, refunds and admin foundation (Milestones 16-18).
-- Forward-only migration. No checkout, AI, payment or remote admin is enabled.

CREATE TABLE optimization_sessions (
  id TEXT PRIMARY KEY,
  customer_id TEXT,
  device_id TEXT,
  diagnostic_session_id TEXT,
  entitlement_id TEXT,
  fix_id TEXT,
  fix_version TEXT,
  state TEXT NOT NULL CHECK (state IN ('draft','approved','optimizing','awaiting_verification','improved','no_improvement','inconclusive','regressed','external_issue','recovery_required','cancelled')),
  baseline_json TEXT NOT NULL DEFAULT '{}',
  action_history_json TEXT NOT NULL DEFAULT '[]',
  verification_json TEXT NOT NULL DEFAULT '{}',
  recovery_json TEXT NOT NULL DEFAULT '{}',
  report_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE TABLE optimization_events (
  id TEXT PRIMARY KEY,
  optimization_session_id TEXT NOT NULL REFERENCES optimization_sessions (id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('customer','server','admin','supported_integration','ai')),
  event_type TEXT NOT NULL,
  safe_payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  UNIQUE (optimization_session_id, sequence)
);

CREATE TABLE refund_evidence (
  id TEXT PRIMARY KEY,
  refund_request_id TEXT NOT NULL,
  evidence_type TEXT NOT NULL,
  provenance TEXT NOT NULL CHECK (provenance IN ('server_observed','measurement_endpoint_observed','browser_reported','customer_confirmed','supported_integration','admin_reviewed')),
  safe_reference TEXT NOT NULL,
  safe_metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX idx_optimization_customer ON optimization_sessions (customer_id, state, updated_at);
CREATE INDEX idx_optimization_events_session ON optimization_events (optimization_session_id, sequence);
CREATE INDEX idx_refund_evidence_request ON refund_evidence (refund_request_id, evidence_type);
