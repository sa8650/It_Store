ALTER TABLE custom_payment_methods ADD COLUMN account_type TEXT NOT NULL DEFAULT 'personal' CHECK (account_type IN ('personal', 'merchant', 'agent', 'none'));
ALTER TABLE seller_stores DROP COLUMN business_phone;
ALTER TABLE seller_stores DROP COLUMN business_email;
UPDATE seller_stores SET banner_asset_id = NULL WHERE banner_asset_id IS NOT NULL;
CREATE TABLE payment_events_keep AS SELECT * FROM payment_events;
CREATE TABLE payments_next (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders (id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN ('cod', 'bkash', 'nagad', 'rocket', 'custom')),
  custom_method_id TEXT REFERENCES custom_payment_methods (id),
  status TEXT NOT NULL CHECK (status IN ('pending', 'awaiting_verification', 'verified', 'failed', 'refunded', 'cod_pending', 'cod_collected')),
  amount_minor INTEGER NOT NULL,
  refunded_minor INTEGER NOT NULL DEFAULT 0 CHECK (refunded_minor >= 0 AND refunded_minor <= amount_minor),
  account_snapshot TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(account_snapshot)),
  transaction_reference TEXT NOT NULL DEFAULT '',
  sender_number TEXT NOT NULL DEFAULT '',
  verified_by TEXT REFERENCES users (id) ON DELETE SET NULL,
  verified_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  advance_minor INTEGER NOT NULL DEFAULT 0 CHECK (advance_minor >= 0),
  advance_method TEXT NOT NULL DEFAULT '' CHECK (advance_method IN ('', 'bkash', 'nagad', 'rocket')),
  advance_status TEXT NOT NULL DEFAULT 'none' CHECK (advance_status IN ('none', 'pending', 'awaiting_verification', 'verified', 'failed')),
  advance_reference TEXT NOT NULL DEFAULT '',
  advance_sender_number TEXT NOT NULL DEFAULT '',
  advance_verified_by TEXT REFERENCES users (id) ON DELETE SET NULL,
  advance_verified_at INTEGER,
  CHECK ((method = 'custom') = (custom_method_id IS NOT NULL))
);
INSERT INTO payments_next (id, order_id, method, status, amount_minor, refunded_minor, account_snapshot, transaction_reference, sender_number, verified_by, verified_at, created_at, updated_at, advance_minor, advance_method, advance_status, advance_reference, advance_sender_number, advance_verified_by, advance_verified_at) SELECT id, order_id, method, status, amount_minor, refunded_minor, account_snapshot, transaction_reference, sender_number, verified_by, verified_at, created_at, updated_at, advance_minor, advance_method, advance_status, advance_reference, advance_sender_number, advance_verified_by, advance_verified_at FROM payments;
DROP TABLE payment_events;
DROP TABLE payments;
ALTER TABLE payments_next RENAME TO payments;
CREATE INDEX idx_payments_status ON payments (status, created_at DESC);
CREATE INDEX idx_payments_reference ON payments (transaction_reference);
CREATE TABLE payment_events (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES payments (id) ON DELETE CASCADE,
  actor_type TEXT NOT NULL,
  actor_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
INSERT INTO payment_events SELECT * FROM payment_events_keep;
DROP TABLE payment_events_keep;
CREATE INDEX idx_payment_events_payment ON payment_events (payment_id, created_at);
CREATE INDEX idx_payments_custom_method ON payments (custom_method_id);
