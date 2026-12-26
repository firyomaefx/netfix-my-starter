-- NetFix MY - customer authentication, device registry, licensing and physical validation (Milestones 13-14).
-- Forward-only migration. Existing tables and migrations are not edited.

CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deleted','deletion_pending')),
  locale TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en','ms')),
  display_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE auth_identities (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('email','phone','external')),
  normalized_identifier TEXT NOT NULL,
  external_subject TEXT,
  verified_at TEXT,
  provider_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (kind, normalized_identifier)
);

CREATE TABLE customer_sessions (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  session_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked','expired')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  last_seen_at TEXT
);

CREATE TABLE customer_devices (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL CHECK (product_id IN ('mobile','home_wifi','mobile_broadband')),
  display_name TEXT NOT NULL,
  manufacturer TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  firmware_or_os TEXT NOT NULL DEFAULT '',
  provider_name TEXT NOT NULL DEFAULT '',
  identity_assurance TEXT NOT NULL DEFAULT 'self_reported' CHECK (identity_assurance IN ('self_reported','locally_observed','verified_integration')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived','replacement_pending','suspended')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  archived_at TEXT
);

CREATE TABLE customer_anonymous_claims (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  diagnostic_session_id TEXT NOT NULL REFERENCES diagnostic_sessions (id) ON DELETE CASCADE,
  device_id TEXT REFERENCES customer_devices (id) ON DELETE SET NULL,
  claimed_at TEXT NOT NULL,
  UNIQUE (diagnostic_session_id)
);

CREATE TABLE physical_validation_cases (
  id TEXT PRIMARY KEY,
  fix_id TEXT NOT NULL,
  fix_version TEXT NOT NULL,
  case_status TEXT NOT NULL DEFAULT 'awaiting_physical_testing' CHECK (
    case_status IN ('research_candidate','documentation_supported','awaiting_physical_testing','physical_test_failed','lab_verified','pilot_verified','approved_commercial','suspended','expired')
  ),
  device_id TEXT NOT NULL,
  isp TEXT NOT NULL DEFAULT '',
  product_id TEXT NOT NULL CHECK (product_id IN ('mobile','home_wifi','mobile_broadband')),
  manufacturer TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  hardware_revision TEXT NOT NULL DEFAULT '',
  firmware_or_os TEXT NOT NULL DEFAULT '',
  connection_type TEXT NOT NULL DEFAULT '',
  subscription_mbps INTEGER,
  baseline_json TEXT NOT NULL,
  proposed_action_json TEXT NOT NULL,
  before_after_json TEXT NOT NULL,
  recovery_json TEXT NOT NULL,
  tester_notes TEXT NOT NULL DEFAULT '',
  evidence_refs_json TEXT NOT NULL DEFAULT '[]',
  reviewer_id TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE physical_validation_history (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES physical_validation_cases (id) ON DELETE CASCADE,
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  evidence_refs_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE admin_audit_events (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  safe_metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX idx_auth_identity_customer ON auth_identities (customer_id);
CREATE INDEX idx_customer_sessions_customer ON customer_sessions (customer_id, status, expires_at);
CREATE INDEX idx_customer_devices_customer ON customer_devices (customer_id, status);
CREATE INDEX idx_validation_case_fix ON physical_validation_cases (fix_id, fix_version, case_status);
CREATE INDEX idx_validation_history_case ON physical_validation_history (case_id, created_at);
