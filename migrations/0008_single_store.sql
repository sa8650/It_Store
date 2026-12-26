CREATE TABLE newsletter_subscribers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  status TEXT NOT NULL DEFAULT 'subscribed' CHECK (status IN ('subscribed', 'unsubscribed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_newsletter_status ON newsletter_subscribers (status, created_at DESC);
CREATE TABLE custom_payment_methods (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES seller_stores (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  account_name TEXT NOT NULL DEFAULT '',
  account_number TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  requires_reference INTEGER NOT NULL DEFAULT 1,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (store_id, slug)
);
CREATE INDEX idx_custom_payments_store ON custom_payment_methods (store_id, position);
CREATE TABLE email_templates (
  key TEXT PRIMARY KEY,
  subject TEXT NOT NULL DEFAULT '',
  heading TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  is_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);
DELETE FROM homepage_section_items WHERE section_key IN ('featured_stores', 'top_sellers');
DELETE FROM homepage_sections WHERE key IN ('featured_stores', 'top_sellers');
DELETE FROM platform_settings WHERE key = 'verification';
CREATE TABLE homepage_banners_next (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  cta_label TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '/products',
  image_asset_id TEXT REFERENCES media_assets (id) ON DELETE SET NULL,
  position INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  starts_at INTEGER,
  ends_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  seller_id TEXT REFERENCES users (id) ON DELETE CASCADE,
  store_id TEXT REFERENCES seller_stores (id) ON DELETE CASCADE,
  destination_type TEXT CHECK (destination_type IN ('category', 'product')),
  destination_id TEXT,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'rejected')),
  show_title INTEGER NOT NULL DEFAULT 1,
  show_subtitle INTEGER NOT NULL DEFAULT 1,
  show_cta INTEGER NOT NULL DEFAULT 0
);
INSERT INTO homepage_banners_next (id, title, subtitle, cta_label, link, image_asset_id, position, is_active, starts_at, ends_at, created_at, updated_at, seller_id, store_id, destination_type, destination_id, status, show_title, show_subtitle, show_cta)
  SELECT id, title, subtitle, cta_label, link, image_asset_id, position,
    CASE WHEN destination_type = 'store' THEN 0 ELSE is_active END, starts_at, ends_at, created_at, updated_at, seller_id, store_id,
    CASE WHEN destination_type = 'store' THEN 'category' ELSE destination_type END,
    CASE WHEN destination_type = 'store' THEN NULL ELSE destination_id END,
    status, show_title, show_subtitle, show_cta
  FROM homepage_banners;
DROP TABLE homepage_banners;
ALTER TABLE homepage_banners_next RENAME TO homepage_banners;
CREATE INDEX idx_homepage_banners_seller ON homepage_banners (seller_id, created_at);

