-- Fixes "violates check constraint businesses_stall_check" when an admin gives out a stall above 10.
-- The live database still had the first limit of 1 to 10, because 20261218000000_thirty_stalls.sql
-- was never run. Any free stall from 1 to 30 can be given, in any order. Safe to run more than once.
alter table public.businesses drop constraint if exists businesses_stall_check;
alter table public.businesses add constraint businesses_stall_check check (stall between 1 and 30);

-- Two businesses can swap stalls in one go: uniqueness is checked at the end of the statement's transaction.
alter table public.businesses drop constraint if exists businesses_stall_key;
alter table public.businesses add constraint businesses_stall_key unique (stall) deferrable initially deferred;

-- The game server reads who owns each approved stall, so an owner can buy ads and decorations for it
-- from inside the game. Only approved businesses are visible to the public key, as before.
grant select (owner) on public.businesses to anon;

/** Approve, reject or suspend a business, and give it one of the thirty stalls. A clear message when the stall is taken. */
create or replace function public.review_business(business_id uuid, new_status text, new_stall integer default null, new_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if new_status = 'approved' and new_stall is not null then
    if new_stall < 1 or new_stall > 30 then
      raise exception 'Stall % does not exist. Pick 1 to 30.', new_stall using errcode = '22023';
    end if;
    if exists (select 1 from public.businesses where stall = new_stall and id <> business_id) then
      raise exception 'Stall % is already taken.', new_stall using errcode = '23505';
    end if;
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
