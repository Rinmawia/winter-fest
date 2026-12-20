-- One account can run several businesses, each with its own profile, products and stall.
-- Everything else already checks `owner = auth.uid()` row by row, so only the one-per-owner rule goes.
alter table public.businesses drop constraint if exists businesses_owner_key;
create index if not exists businesses_owner_idx on public.businesses (owner);
