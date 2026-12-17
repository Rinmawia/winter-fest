-- Business accounts for Winter Fest: one profile per account, its products, and the admins who review them.
-- Players never sign in. The game server reads approved businesses with the public key.

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;
-- No policies: nobody can read or change this table through the API. Add an admin from the SQL editor (see README).
revoke all on public.admins from anon, authenticated;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 40),
  tagline text not null default '' check (char_length(tagline) <= 60),
  about text not null default '' check (char_length(about) <= 600),
  color text not null default '#e5383b' check (color ~ '^#[0-9a-f]{6}$'),
  logo_path text check (logo_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$'),
  -- Shown to players
  phone text not null default '' check (phone ~ '^[0-9+() -]{0,20}$'),
  email text not null default '' check (char_length(email) <= 120),
  website text not null default '' check (website = '' or (website ~* '^https?://[^\s]+$' and char_length(website) <= 200)),
  instagram text not null default '' check (instagram ~ '^[A-Za-z0-9._]{0,30}$'),
  -- Only the owner and admins see these
  contact_name text not null default '' check (char_length(contact_name) <= 80),
  address text not null default '' check (char_length(address) <= 200),
  -- Set by admins through review_business()
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  stall smallint unique check (stall between 1 and 10),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (stall is null or status = 'approved')
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  about text not null default '' check (char_length(about) <= 240),
  price_paise integer check (price_paise between 0 and 100000000),
  image_path text check (image_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$'),
  available boolean not null default true,
  created_at timestamptz not null default now()
);
create index products_business on public.products (business);

create function public.touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger businesses_touch before update on public.businesses for each row execute function public.touch();

create function public.cap_products() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- One at a time per business, so two quick inserts cannot both slip under the limit
  perform 1 from public.businesses where id = new.business for update;
  if (select count(*) from public.products where business = new.business) >= 40 then
    raise exception 'A business can list up to 40 products';
  end if;
  return new;
end $$;
create trigger products_cap before insert on public.products for each row execute function public.cap_products();
revoke execute on function public.touch(), public.cap_products() from public, anon, authenticated;

-- Column grants keep owners away from status, stall and note, and keep private details away from the public.
alter table public.businesses enable row level security;
alter table public.products enable row level security;
revoke all on public.businesses, public.products from anon, authenticated;
grant select (id, name, tagline, about, color, logo_path, phone, email, website, instagram, status, stall) on public.businesses to anon;
grant select, delete on public.businesses to authenticated;
grant insert (name, tagline, about, color, logo_path, phone, email, website, instagram, contact_name, address),
      update (name, tagline, about, color, logo_path, phone, email, website, instagram, contact_name, address) on public.businesses to authenticated;
grant select on public.products to anon;
grant select, delete on public.products to authenticated;
grant insert (business, name, about, price_paise, image_path, available), update (name, about, price_paise, image_path, available) on public.products to authenticated;

create policy "anyone reads approved" on public.businesses for select to anon using (status = 'approved');
create policy "owners and admins read" on public.businesses for select to authenticated using (owner = (select auth.uid()) or (select public.is_admin()));
create policy "owners create" on public.businesses for insert to authenticated with check (owner = (select auth.uid()));
create policy "owners edit" on public.businesses for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "owners delete" on public.businesses for delete to authenticated using (owner = (select auth.uid()));

create policy "anyone reads on sale" on public.products for select to anon
  using (available and exists (select 1 from public.businesses b where b.id = business and b.status = 'approved'));
create policy "owners and admins read" on public.products for select to authenticated
  using ((select public.is_admin()) or exists (select 1 from public.businesses b where b.id = business and b.owner = (select auth.uid())));
create policy "owners add" on public.products for insert to authenticated
  with check (exists (select 1 from public.businesses b where b.id = business and b.owner = (select auth.uid())));
create policy "owners edit" on public.products for update to authenticated
  using (exists (select 1 from public.businesses b where b.id = business and b.owner = (select auth.uid())));
create policy "owners and admins delete" on public.products for delete to authenticated
  using ((select public.is_admin()) or exists (select 1 from public.businesses b where b.id = business and b.owner = (select auth.uid())));

/** Approve, reject or suspend a business, and give it one of the ten stalls. */
create function public.review_business(business_id uuid, new_status text, new_stall integer default null, new_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  update public.businesses
    set status = new_status, stall = case when new_status = 'approved' then new_stall end, note = coalesce(new_note, '')
    where id = business_id;
  if not found then
    raise exception 'No such business';
  end if;
end $$;
revoke execute on function public.review_business(uuid, text, integer, text) from public, anon;
grant execute on function public.review_business(uuid, text, integer, text) to authenticated;

-- Logos and product photos. Anyone can view them; each account writes only inside its own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('business', 'business', true, 1048576, '{image/jpeg}');
-- A folder can hold a logo, 40 product photos and the replacements on their way in
create function public.image_room() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 80 from storage.objects
  where bucket_id = 'business' and (storage.foldername(name))[1] = (select auth.uid())::text
$$;
revoke execute on function public.image_room() from public, anon;
grant execute on function public.image_room() to authenticated;

create policy "owners read own images" on storage.objects for select to authenticated
  using (bucket_id = 'business' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "owners add images" on storage.objects for insert to authenticated
  with check (bucket_id = 'business' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.image_room()));
create policy "owners delete images" on storage.objects for delete to authenticated
  using (bucket_id = 'business' and (storage.foldername(name))[1] = (select auth.uid())::text);
