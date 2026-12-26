-- People and shops to try things with, for a local database only: `npm run db:samples`. The game and the tests take a session token as
-- `auth`: tok-owner has the businesses at stalls 5 and 9, tok-new has none.
INSERT OR IGNORE INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES
  ('u-owner', '', 'owner@example.com', 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('u-new', '', 'new@example.com', 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
INSERT OR IGNORE INTO session (id, userId, token, expiresAt, createdAt, updatedAt) VALUES
  ('s-owner', 'u-owner', 'tok-owner', '2099-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('s-new', 'u-new', 'tok-new', '2099-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
INSERT OR IGNORE INTO businesses (id, owner, name, tagline, category, color, status, stall, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-0000000000b1', 'u-owner', 'Momo Hut', 'Hot', 'momo', '#e5383b', 'approved', 5, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('00000000-0000-4000-8000-0000000000b2', 'u-owner', 'Puan Corner', 'Hot', 'momo', '#38a3ff', 'approved', 9, '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z');
INSERT OR IGNORE INTO products (id, business, name, about, price_paise, cta_kind, cta_label, cta_url, created_at) VALUES
  ('p1', '00000000-0000-4000-8000-0000000000b1', 'Pork momo', 'Ten pieces, steamed', 12000, 'whatsapp', 'Order on WhatsApp', '+91 98765 43210', '2026-12-01T00:00:00.000Z');
