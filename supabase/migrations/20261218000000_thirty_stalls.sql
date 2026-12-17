-- The fairground now has 30 stalls instead of 10.
alter table public.businesses drop constraint if exists businesses_stall_check;
alter table public.businesses add constraint businesses_stall_check check (stall between 1 and 30);
