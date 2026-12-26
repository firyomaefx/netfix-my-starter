-- NetFix MY - independent licensing, sandbox payments, tax and refunds (Milestones 15-17).
-- Forward-only; no real payment provider is enabled.

CREATE TABLE entitlements (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  purchase_id TEXT,
  product_id TEXT NOT NULL CHECK (product_id IN ('mobile','home_wifi','mobile_broadband')),
  price_sen INTEGER NOT NULL CHECK (price_sen >= 0),
  status TEXT NOT NULL CHECK (status IN ('pending','active','expired','refunded','suspended')),
  starts_at TEXT,
  expires_at TEXT,
  tax_snapshot_json TEXT NOT NULL DEFAULT '{}',
  terms_version TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE payment_orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  offer_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  amount_sen INTEGER NOT NULL CHECK (amount_sen >= 0),
  currency TEXT NOT NULL DEFAULT 'MYR',
  provider TEXT NOT NULL CHECK (provider IN ('disabled','billplz-sandbox-fixture')),
  provider_bill_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('pending','paid','failed','cancelled','expired','refunded')),
  tax_snapshot_json TEXT NOT NULL DEFAULT '{}',
  terms_version TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  paid_at TEXT,
  provider_payload_json TEXT
);

CREATE TABLE payment_events (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES payment_orders (id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  provider_reference TEXT,
  signature_valid INTEGER NOT NULL DEFAULT 0 CHECK (signature_valid IN (0,1)),
  amount_sen INTEGER,
  currency TEXT,
  payload_hash TEXT NOT NULL,
  received_at TEXT NOT NULL,
  UNIQUE (order_id, provider_reference)
);

CREATE TABLE refund_requests (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  purchase_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  explanation TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('pending','more_information','approved','rejected','processing','disbursed','failed','cancelled')),
  reviewer_id TEXT,
  reviewer_note TEXT,
  requested_at TEXT NOT NULL,
  reviewed_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_entitlements_device_status ON entitlements (device_id, status, expires_at);
CREATE INDEX idx_entitlements_customer ON entitlements (customer_id, created_at);
CREATE INDEX idx_payment_orders_customer ON payment_orders (customer_id, status, created_at);
CREATE INDEX idx_refunds_purchase ON refund_requests (purchase_id, status);
