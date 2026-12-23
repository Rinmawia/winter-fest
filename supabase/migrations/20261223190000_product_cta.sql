-- A button on each product (Rin, 2026-12-23): a link, or an action (call or WhatsApp a number).
-- The game server reads these with the stall list, and drops them again if they look wrong.
alter table public.products
  add column if not exists cta_kind text check (cta_kind in ('link', 'call', 'whatsapp')),
  add column if not exists cta_label text not null default '' check (char_length(cta_label) <= 24),
  add column if not exists cta_url text not null default '' check (char_length(cta_url) <= 300);

-- Owners write products column by column (see 20261217000000_business.sql), so the new ones need grants too.
grant insert (cta_kind, cta_label, cta_url), update (cta_kind, cta_label, cta_url) on public.products to authenticated;
