# Telegram alerts and approvals

The Worker sends Telegram alerts for top-ups, charity gifts and paid stall requests. It can also approve or refuse top-ups, charity gifts and pending business profiles with inline buttons. A top-up or charity gift should only be approved after its payment is confirmed in the bank app.

## Configure the Worker

Add these values under **Cloudflare Dashboard → Workers & Pages → winter-fest → Settings → Variables and Secrets**. Set the bot token and chat ID as Secrets so Wrangler preserves them across deployments:

- `TELEGRAM_BOT` — the token from BotFather. Store it as a Secret.
- `TELEGRAM_CHAT` — the target private chat or group ID. Store it as a Secret.
- `TELEGRAM_WEBHOOK_SECRET` — a random string using letters, numbers, `_` or `-`. Keep this private.
- `TELEGRAM_APPROVAL_SECRET` — a separate random secret, at least 32 characters.
- `TELEGRAM_ADMIN_IDS` — optional for a private chat. For a group, add the Telegram numeric user IDs of allowed admins, comma separated. This can be a variable or secret.

The bot token and the two approval secrets should be Cloudflare Secrets. Wrangler preserves Secrets across deployments.

For a private chat, the chat ID is also the admin user ID, so `TELEGRAM_ADMIN_IDS` can be omitted. For a group, use `getUpdates` after an admin sends a message to the bot in that group and copy each admin's `message.from.id` into the comma-separated list. The bot must be a member of the group.

## Deploy the database migration and function

The shop approval endpoint uses Supabase's built-in service-role environment value inside the Edge Function only. That key is not added to this repository or to Cloudflare. The separate approval secret protects calls to the function.

Link the existing Supabase project if needed, apply pending migrations, set the same `TELEGRAM_APPROVAL_SECRET` in Supabase, then deploy the function:

```sh
supabase link --project-ref pxfajbngketspvacskeu
supabase db push
supabase secrets set TELEGRAM_APPROVAL_SECRET="<same value as Cloudflare>"
supabase functions deploy telegram-review
```

`supabase db push` applies pending migrations, including the Telegram review audit table. If you use the SQL editor instead, run `supabase/migrations/20261219100000_telegram_business_reviews.sql` there.

## Point Telegram at the Worker

After deploying the Worker, set its webhook. Replace the placeholders locally; do not paste bot or webhook secrets into chat or commit them:

```sh
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT>/setWebhook" \
  --data-urlencode "url=https://tlangmi.co/api/telegram" \
  --data-urlencode "secret_token=<TELEGRAM_WEBHOOK_SECRET>"
```

Telegram will then deliver button presses to the Worker instead of returning them from `getUpdates`. In the Admin page, **Telegram approvals** reports whether the Worker has the required keys. A test top-up or paid stall request will produce buttons; business profile approval buttons only appear when a pending profile exists for that stall request.

## Send an in-app announcement

In the configured Telegram alert chat, an authorized admin can send:

```text
/announce The next set starts in five minutes!
```

The message appears as an announcement to everyone in the fest. It uses the same content cleaning and length limit as the Admin page. In a group, only user IDs listed in `TELEGRAM_ADMIN_IDS` can send it.
