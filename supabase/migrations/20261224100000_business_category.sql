-- What a business sells (Rin, 2026-12-24): an id from CATEGORIES in packages/shared/src/category.ts. The goods on show at its stall follow it.
alter table public.businesses add column if not exists category text not null default '' check (category ~ '^[a-z]{0,20}$');
grant select (category) on public.businesses to anon;
grant insert (category), update (category) on public.businesses to authenticated;
