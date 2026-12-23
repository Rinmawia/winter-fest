# Accounts on Supabase

Supabase holds sign-ins for players and businesses, and business profiles, products and pictures. Everything else (coins, items, avatars, snaps, scores, bans) stays in the game server, which asks Supabase who a token belongs to.

It uses the Winter Fest project (`pxfajbngketspvacskeu`). The first migration (`20261217000000_business.sql`) is applied. `20261218120000_any_stall.sql` still has to be run once: paste it into the [SQL editor](https://supabase.com/dashboard/project/pxfajbngketspvacskeu/sql/new). Until then, giving a business a stall above 10 fails with a stall check error, and ads and decorations cannot find whose stall is whose. It also covers `20261218000000_thirty_stalls.sql`, so that one can be skipped. `20261223150000_ramhlun_stores.sql` makes room for the stores in Ramhlun North (numbers 31 to 56), and the `telegram-review` function has to be deployed again with it. Until both are done, an approval of a store fails with a message and nothing is lost: the fee stays waiting. The URL and publishable key are in `packages/shared/src/stalls.ts`. Both are public by design, and the access rules protect the data. Never put the secret or `service_role` key in this project.

## Still to set in the dashboard

Under [Authentication, URL Configuration](https://supabase.com/dashboard/project/pxfajbngketspvacskeu/auth/url-configuration) set the Site URL to `https://tlangmi.co/`, and add these redirect URLs: `https://tlangmi.co/**`, `https://www.tlangmi.co/**` and `http://localhost:5180/**`. Without this the links in sign-up and password emails open the wrong page.

## Changing the tables

Add a new file to `supabase/migrations`, then run `supabase link --project-ref pxfajbngketspvacskeu` once and `supabase db push`.

## Make yourself an admin

Create your account in the My stall app on the phone in the game with the email you want to use, confirm it, then run this in the SQL Editor with your own email:

```sql
insert into public.admins select id from auth.users where email = 'you@example.com';
```

Sign in again in My stall, which then offers Admin, or use Settings, Admin sign in. Remove someone with `delete from public.admins where user_id = …`.

## Before real businesses sign up

**Players need this too: without it nobody outside your team can confirm an ID, so nobody can top up or claim coins.** Supabase's built-in email only reaches members of your Supabase team, and only 2 messages an hour ([docs](https://supabase.com/docs/guides/auth/auth-smtp)). Other people will not get their confirmation or password reset email until you add an email provider under **Authentication, Emails, SMTP Settings**.

## How it fits together

- A new business is pending. It pays the stall fee in the game, which the game server keeps track of. An admin approves it in the Admin window and gives it any free one of the 30 stalls, in any order.
- An owner can edit an approved profile without a second review. Suspend it in the Admin app if needed.
- The game server reads approved stalls once a minute while people are in the fest, and at once when an admin changes one. If Supabase is down, the last list stays up until the server restarts.
- The contact person, address and review note are visible only to the owner and admins.
- One business per account, up to 40 products, pictures shrunk to JPEG in the browser.

To use another project, run the migration there, then set `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` for the web app, `SUPABASE_URL` and `SUPABASE_KEY` for the worker.
