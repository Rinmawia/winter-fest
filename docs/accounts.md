# Logins and businesses on Cloudflare

Logins, business profiles and products are in a D1 database, and logos and product photos in an R2 bucket. Coins, items, avatars, snaps, scores and bans stay in the game server, as before, and it knows people by the same IDs.

| What | Where |
|---|---|
| Tables | `apps/server/migrations` |
| Sign up, sign in, email links, new passwords | `apps/server/src/auth.ts`, with [Better Auth](https://better-auth.com) |
| Emails | `apps/server/src/mail.ts`, sent through Brevo's API |
| Who may see and change which business, product and picture | `apps/server/src/shop.ts`. The database has no rules of its own, so every query there names whose rows it may touch |
| What players see of a stall | `loadStalls` in `apps/server/src/stalls.ts` |
| The page's side | `apps/web/src/lib/login.ts` and `apps/web/src/portal/shop-api.ts` |

`npm run dev` makes a local database by itself and prints the emails in the terminal, link and all. `npm run db:samples -w @winter-fest/server` adds two people and two shops to it. Tests: `npm run test:login`, `test:shop` and `test:accounts`, each with `-w @winter-fest/server`.

## Moving from Supabase

Nothing here changes Supabase until step 5, and nothing is ever deleted there. All commands run in the project folder.

### 1. Before anything

- **Workers Paid.** Checking a password takes more computing time than the 10 ms a request gets on the free plan. See Workers & Pages, Plans in the Cloudflare dashboard.
- **R2** has to be switched on once in the dashboard.
- **A Brevo API key**: Brevo, SMTP & API, API keys. It is not the SMTP key. Emails come from `no-reply@tlangmi.co`; set `MAIL_FROM` in `wrangler.jsonc` for another address on the domain.
- **The Supabase connection string**: Supabase, Connect, Session pooler. It has the database password in it, so keep it out of chats and out of the repository.

### 2. Make the database and the bucket

```sh
cd apps/server
npx wrangler d1 create winter-fest-trial --location apac
npx wrangler d1 create winter-fest --location apac
npx wrangler r2 bucket create winter-fest-pics-trial
npx wrangler r2 bucket create winter-fest-pics
```

Each `d1 create` prints a `database_id`. Put it next to its `database_name` in `wrangler.jsonc`, then make the tables:

```sh
npx wrangler d1 migrations apply DB --remote --env trial
npx wrangler d1 migrations apply DB --remote --env=
```

### 3. Try it on a copy

The trial is a second fest with its own address, game, logins and pictures. tlangmi.co does not notice it. Coins are not copied, so wallets start empty there.

A new worker takes its secrets along with its first deploy. Put them in `local/trial.env`, which git ignores: a line `AUTH_SECRET=` with the output of `openssl rand -base64 32`, and a line `BREVO_KEY=` with the key.

```sh
SUPABASE_DB_URL='postgresql://…' npm run copy -- --to trial
cd ../.. && npm run build
npm run deploy:trial -w @winter-fest/server -- --secrets-file ../../local/trial.env --var SITE_URL:https://winter-fest-trial.<account>.workers.dev
```

Then check there: sign in with your own password, reset it, sign up with a new address, open My stall and Admin. The copy script compares every row on both sides and says so.

### 4. Get the real one ready

```sh
cd apps/server
npx wrangler secret put AUTH_SECRET --env=         # a new one from openssl rand -base64 32, not the trial's
npx wrangler secret put BREVO_KEY --env=
```

### 5. Switch, at a quiet hour

Allow half an hour. People can keep playing; sign-ups and stall edits pause.

1. Leave shop buttons in Telegram alone for now. In Supabase, Authentication, Sign In / Providers, turn off "Allow new users to sign up". In its SQL editor, stop edits, so nothing changes after the copy:

   ```sql
   revoke insert, update, delete on public.businesses, public.products from authenticated;
   revoke execute on function public.review_business(uuid, text, integer, text) from authenticated;
   ```

2. `SUPABASE_DB_URL='postgresql://…' npm run copy -- --to live` in `apps/server`. Go on only if it ends with "All copied to live". While Supabase answers 402 (over its download limit) it does not hand over pictures: add `--pictures later`, and bring them with `--pictures only` once it does. That one touches no table, so it is safe while people use the new logins.
3. Merge the branch and run `npm run deploy`. Open pages are told to reload by themselves.
4. Check: you are still signed in, your coins are there, stalls and their pictures show, a new sign-up gets its email, and Admin opens.

People who were signed in stay signed in: their browser's Supabase login is traded once for a new one (`carry` in `auth.ts`). Confirmation and reset emails sent before the switch no longer work, and the page says so.

### If something is wrong

Deploy the version before the merge again, and undo step 5.1:

```sql
grant delete on public.businesses, public.products to authenticated;
grant insert (name, tagline, about, color, category, logo_path, phone, email, website, instagram, contact_name, address), update (name, tagline, about, color, category, logo_path, phone, email, website, instagram, contact_name, address) on public.businesses to authenticated;
grant insert (business, name, about, price_paise, image_path, available, cta_kind, cta_label, cta_url), update (name, about, price_paise, image_path, available, cta_kind, cta_label, cta_url) on public.products to authenticated;
grant execute on function public.review_business(uuid, text, integer, text) to authenticated;
```

Turn sign-ups on again too. Coins are safe either way, as they never move. IDs made, passwords changed and stalls edited after the switch are only on Cloudflare, so go back soon or not at all, and people who came back since the switch have to sign in once more.

### A few weeks later

Once nobody comes with an old login any more, switch Supabase off, and remove `carry`, `oldLogin` in `login.ts`, `scripts/from-supabase.ts` and the `supabase` folder. `TELEGRAM_APPROVAL_SECRET` is not used any more. Delete the trial with `npx wrangler delete --env trial`, and its database and bucket: they hold people's emails.

## Make somebody an admin

They create an ID and confirm it first. Then, in `apps/server`:

```sh
npx wrangler d1 execute DB --remote --env= --command "INSERT INTO admins SELECT id FROM user WHERE email = 'you@example.com'"
```

They open My stall, which then offers Admin. `DELETE FROM admins WHERE user_id = …` takes it back.

## Good to know

- A new business is pending until an admin approves it and gives it a stall. An owner can edit an approved one without a second review.
- The game server reads approved stalls once a minute while people are in the fest, and at once when an admin changes one. If the database cannot be read, the last list stays up.
- An address gets at most one email a minute and eight a day.
- D1 can go back to any minute of the last 30 days: `npx wrangler d1 time-travel restore DB --env= --timestamp=…`.
