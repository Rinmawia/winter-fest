-- Audit trail for business decisions made from Telegram. Only the server-side service role can write it.
create table if not exists public.telegram_business_reviews (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  owner uuid not null,
  previous_status text not null,
  new_status text not null check (new_status in ('approved', 'rejected')),
  stall integer,
  reviewer_telegram_id bigint not null,
  created_at timestamptz not null default now()
);

alter table public.telegram_business_reviews enable row level security;
revoke all on public.telegram_business_reviews from public, anon, authenticated;
grant all on public.telegram_business_reviews to service_role;
grant usage, select on sequence public.telegram_business_reviews_id_seq to service_role;
