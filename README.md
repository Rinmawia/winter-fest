# Winter Fest

A multiplayer night concert in the browser. Walk around as a blocky avatar, watch a live YouTube stream on the stage, chat, snap, play arcade games and hang a wish on the tree.

```
apps/web         React Three Fiber client (Vite)
apps/server      The worker and its Cloudflare Durable Objects: one hub and ten shards
packages/shared  Message types, constants, world layout and collisions, word filter
supabase         Tables and access rules for business accounts
```

## Run it

```bash
npm install
npm run dev          # http://localhost:5180
npm run bots -- 8    # optional, in a second terminal: fills the ground with players
npm run dev:lan      # same as dev, and reachable from phones on your Wi-Fi
```

Open two tabs to try multiplayer. Bots accept every carry and hold hands request. The Admin app on the phone can add bots without a second terminal.

Checks: `npm run typecheck`, `npm test`, `npm run test:pay`, and `npm run test:server` while `npm run dev` is running. `npm run load -- 1000 20` sends in a thousand players for twenty seconds and reports traffic and delay; leave some room for yourself.

## Controls

| | Desktop | Touch |
|---|---|---|
| Move | WASD or arrows, Shift to run | Joystick |
| Look | Drag, wheel to zoom | Drag; pinch to zoom |
| Jump | Space | Jump button |
| Interact | E, or click a player | Prompt button, or tap a player |
| Items | 1 to 9, then F or click to use | Bag, then the item button |
| Gel blaster | Hold the left button or F to fire, drag to aim | Hold the item button or the screen to fire, drag to aim |
| Blaster scope | Z, right click or the scope button, wheel to zoom | Scope button, pinch to zoom |
| Skateboard, scooter | F to hop on and off | Item button |
| Give an item | Click a player, or Give in the bag | Tap a player, or Give in the bag |
| Phone | P, or the button at the bottom right | Button beside jump |
| Phone flash | L, or Flash on the phone | Flash on the phone |
| Bag, chat | B, Enter | Top buttons |
| Bag and poses on the phone | Bag and Poses apps | Same |

You can keep walking while the phone is open.

## Items and gifts

Items are free toys kept in each player's browser. Glow stick, snowball and cocoa never run out, so giving one shares a copy. Anything else leaves the giver's bag when the other player accepts, and shows up again where it was first found. Coins can never be given.

## Performance

Scenery and avatars are merged into few meshes by `<Bake>` in `apps/web/src/scene/prims.tsx`; wrap anything that moves on its own in `<Live>`. The game lowers its sharpness by itself when the frame rate drops. Phone, Settings, Graphics, Smooth also turns off some lights and snow.

## Things to change before launch

| What | Where |
|---|---|
| Business details on the policy pages | `packages/shared/src/business.ts` |
| Supabase project | `packages/shared/src/stalls.ts`, see [docs/supabase.md](docs/supabase.md) |
| Ad contact and text, super chat tiers and coin costs | `packages/shared/src/constants.ts` |
| Coin price and packs | `packages/shared/src/coins.ts` |
| Policy page text | `apps/web/pages/content.ts` |
| YouTube channel on the stage | `CHANNEL` in `packages/shared/src/stage.ts` |
| Drone sequence | `DRONE_SEQUENCE` in `packages/shared/src/constants.ts` |
| Blocked words | `BLOCKED` in `packages/shared/src/censor.ts` |
| Stage, stalls and zone positions | `packages/shared/src/world.ts` |

The stage plays the channel's live stream. While it is offline the five latest videos take turns, in step for everyone. The server looks once a minute while people are here, by reading the channel's public pages, so there is no API key. An admin can play any other video and go back to the channel. Videos must allow embedding; if nothing can play, the stage shows a Winter Fest card.

## Coins and payment

One coin is ₹0.69 and super chats are paid in coins. `npm run dev` gives out free demo coins. The deployed site keeps the shop closed until it has Razorpay keys. [docs/razorpay.md](docs/razorpay.md) covers the application, keys and webhook.

Coins must stay inside the game: no cash-out, transfers or prizes. Razorpay's terms depend on it.

A paid super chat flies without review, after the word filter. Take one down with `removeSuper`, which also returns its coins.

## Businesses and stalls

Businesses register in the My shop app on the phone in the game, where they also fill in a profile and manage their products. Once approved in the Admin app they get a market stall that players can open. [docs/supabase.md](docs/supabase.md) has the setup steps.

## Admin

Open the phone in the game, then Settings, Admin sign in. Use an admin account from Supabase, or the admin key (`dev` locally, the `ADMIN_TOKEN` secret once deployed). After that the phone shows an Admin app on that browser.

`/business` and `/admin` are short links: they open the game, and the phone opens that app once you are in. Sign-up and password emails use `/business`.

- **Tools:** up to 40 bot players (wander, crowd the stage, stand still, gel fight), sample shops on any stall, announcements, pausing public chat, the stage video, a free super chat.
- **Players:** give or take coins, mute, kick, ban. Bans go by browser, so clearing cookies gets around one.
- **Posts:** remove public snaps, super chats and wishes.
- **Shops:** approve, reject, suspend, pick a stall. This needs an admin account, not the key.

Bots live in the server's memory and disappear when it restarts. They do not count towards the player limit.

The same things work as calls. They go to `/parties/festival/main` with `Authorization: Bearer <ADMIN_TOKEN>` (the token is `dev` locally).

```bash
curl -H "Authorization: Bearer dev" localhost:8790/parties/festival/main
curl -H "Authorization: Bearer dev" -d '{"action":"removeSuper","id":3}' localhost:8790/parties/festival/main
curl -H "Authorization: Bearer dev" "localhost:8790/parties/festival/main?find=PAYMENT_OR_WALLET_ID"
curl -H "Authorization: Bearer dev" -d '{"action":"coins","id":"WALLET_ID","amount":-100}' localhost:8790/parties/festival/main
curl -H "Authorization: Bearer dev" -d '{"action":"stream","id":"YOUTUBE_ID"}' localhost:8790/parties/festival/main
```

Actions, as `{action, id, amount, text, on}`: `bots`, `clearBots`, `botMode`, `testStall`, `refreshStalls`, `testSuper`, `announce`, `chat`, `kick`, `ban`, `unban`, `mute`, `removeSuper`, `coins` (adds or removes), `removeWish`, `removeSnap`, `stream`, and `approve` for super chats requested before coins existed. To move coins after someone loses their cookie, take them from the old wallet and add them to the new one.

## Deploy

One worker serves both the site and the realtime server.

```bash
npx wrangler login
npm run deploy
cd apps/server && npx wrangler secret put ADMIN_TOKEN
```

## How it scales

```
players ── shard 0 (about 100) ──┐
players ── shard 1 ──────────────┼── hub (Festival): rules, storage, coins, chat
players ── shard 9 ──────────────┘
```

- **Shards** (`apps/server/src/shard.ts`) hold the connections. The worker asks the hub for a place and passes the player on. A new shard opens when the open ones are three quarters full, because a running shard costs money; until then players go to the least full one.
- **The hub** (`Festival` in `apps/server/src/index.ts`) owns everything that is stored. Shards send it their players' movement every 50 ms, and it sends every shard one merged frame every 100 ms.
- **Positions** are 8 bytes a player (`packages/shared/src/crowd.ts`). Clients send theirs at most five times a second and only when it changed. The nearest 100 people reach you on every frame, the next 300 about three times a second and the rest once a second.
- **Chat** reaches people within 20 m, or the whole ground while 40 or fewer are here. Messages to everyone are limited per player and in total. One message a second each.
- **The browser** gives the nearest 40 people a full avatar, a name and speech bubbles (20 on the Smooth setting). Everybody else is drawn in two draw calls by `apps/web/src/scene/Crowd.tsx`.

`SHARD_COUNT`, `SHARD_SIZE` and `SHARD_REGION` are in `apps/server/wrangler.jsonc`. Values set in the Cloudflare dashboard are replaced by these on the next deploy. Changing them moves nobody's data.

## Good to know

- YouTube runs in a cross-origin iframe, so its sound cannot go through Web Audio. Its volume follows your distance from the stage instead. iOS ignores volume changes, so there it is on near the stage and muted further away.
- The iframe cannot be captured either, so snaps and the random cam show a card on the main screen.
- The ground holds `SHARD_COUNT` x `SHARD_SIZE` players, see [How it scales](#how-it-scales).
- Wrangler needs a newer Node than some machines have, so the project installs its own copy as a dev dependency.
- Arcade games run in the browser. The server rejects impossible scores, but that is not real anti-cheat.
