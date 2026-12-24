# Winter Fest

A multiplayer night concert in the browser. Dress up an avatar, watch a live YouTube stream on the stage, chat, snap, play arcade games or a Gel Blaster War match, and hang a wish on the tree.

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

Checks: `npm run typecheck`, `npm test`, `npm run test:pay`, `npm run test:accounts`, and `npm run test:server` while `npm run dev` is running. `npm run load -- 1000 20` sends in a thousand players for twenty seconds and reports traffic and delay; leave some room for yourself.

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

Items are free toys kept in each player's browser. Glow stick, snowball and cocoa never run out, so giving one shares a copy. Anything else leaves the giver's bag when the other player accepts, and shows up again where it was first found. Coins and bought items can never be given.

Three blasters and about 120 outfit pieces cost coins: `ITEM_PRICE` in `packages/shared/src/items.ts`, and `price` in the catalog in `packages/shared/src/avatar.ts`. The geometry of every piece is in `apps/web/src/scene/wardrobe.ts` and `closet.ts` and `anime.ts` next to it, and the ready-made outfits are `READY_MADE` in the catalog. The server keeps who owns what.

## Gel Blaster War

Players line up at the counter in the arcade. It is free. Twenty seconds after the second one joins, everybody in line is split into two teams for three minutes. Players with an account earn a few coins for each match they finish, more for the winners and the best shot, up to five matches a day. Numbers are in `packages/shared/src/war.ts`. Entry must stay free: paid entry plus a coin prize would be gaming with stakes.

## Park, carnival, pets

The park and the carnival lie west of the festival ground. Their layout is in `packages/shared/src/park.ts`, and the scenes are `apps/web/src/scene/Park.tsx` and `Carnival.tsx`. Rides run on server time, so everyone sees the same ferris cabin and coaster car. Carnival games are free and win toy items or a prize pet. Pets are in `packages/shared/src/pets.ts`: up to three follow you, some are prizes and some cost coins. The rewards corner has a free spin of the wheel every four hours (`SPIN_MS`).

## Performance

Scenery and avatars are merged into few meshes by `<Bake>` in `apps/web/src/scene/prims.tsx`; wrap anything that moves on its own in `<Live>`. The game lowers its sharpness by itself when the frame rate drops. There are four levels, Low, Mid, High and Super, in `apps/web/src/lib/gfx.ts`. Auto picks one from the device and steps down if the picture gets choppy. Settings also has three sizes for buttons and text.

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

The stage plays the channel's live stream. While it is offline the five latest videos take turns, in step for everyone. The server looks once a minute while people are here, by reading the channel's public pages, so there is no API key. An admin can play any other video and go back to the channel. In Admin, Stage, Schedule an admin can also give any public video a time: it takes the big screen then, song requests are off while it plays, and the side screens announce it. Stage, On the screen has Live from YouTube: any public live video, on until it ends or an admin stops it, with song requests off. Videos must allow embedding; if nothing can play, the stage shows a Winter Fest card.

## Coins and payment

One coin is ₹0.10. Packs contain 100, 300, 500, 1,000, 2,000, 5,000 or 10,000 coins, priced from ₹10 to ₹1,000. Until Razorpay keys are set, coins are sold by UPI: the player picks a pack, pays to the UPI ID in `packages/shared/src/coins.ts`, and sends the screenshot with a top-up code on WhatsApp. Approve it in the Admin app, Money, Top-ups, once the money is in your bank app. Buying needs an account with a confirmed email. While developing, give yourself coins in the Admin app. [docs/razorpay.md](docs/razorpay.md) covers the application, keys and webhook.

Coins must stay inside the game: no cash-out and no transfers. Razorpay's terms depend on it. Free coins come from signing up, a daily visit and arcade high scores (`REWARDS` in `coins.ts`); they are gifts, never a prize for a paid game.

A paid super chat flies without review, after the word filter. Take one down with `removeSuper`, which also returns its coins.

## Accounts

Guests can play at once; their wallet hangs on a cookie. Create ID signs up with Supabase by email. After the email is confirmed, the wallet, avatar, name and items of that browser belong to the account and open on every device. [docs/supabase.md](docs/supabase.md) has the setup.

## Businesses and stalls

Businesses register in My stall (the phone, or walk up to a free stall and pick Rent). It opens in a big window, not on the phone. They fill in a profile with a square logo, manage their products, and ask for a stall by paying `STALL_FEE` (1000 coins). Walking up to a free stall picks that stall. Approving in the Admin window, Shops, Businesses, uses the fee up; rejecting gives it back.

Once live, the tent gets a banner with the logo and name on top, and the owner can buy decorations (`DECOR`) and daily ads (`AD_TIERS`): basic for 500 coins runs on the two small screens beside the stage, pro for 1000 coins also flies in the drone show. Ads take turns between the camera and super chats for 24 hours. Prices and placements are in `packages/shared/src/biz.ts`; the server side is `apps/server/src/biz.ts`.

Super chats have three tiers: text, picture and text, and picture with the message read out to everyone. The drones draw pictures with their lights.

Near the recharge tents, two banners give 200 coins once each for opening the Discord invite and for sharing the link (players with an ID only; there is no way to check that they really joined or shared). East of where players arrive stand a stats board (people here, visitors, wishing tree) and a charity booth with a UPI QR. Admins set the Discord link, the charity UPI ID and the totals raised in the Admin window, Fest.

Check it with `node --experimental-strip-types --no-warnings scripts/biz-test.ts` in `apps/server` while `npm run dev` is running.

## Admin

Open the phone in the game, then Settings, Admin sign in. Admin opens in a big window. Use an admin account from Supabase, or the admin key (`dev` locally, the `ADMIN_TOKEN` secret once deployed). After that the phone shows an Admin app on that browser. Each tab has smaller tabs inside it.

**Visits** shows who comes, when, for how long, from where, which places they spend time in and what they do, down to single visits. The game server counts them (`apps/server/src/visits.ts`): one row a visit, page opens without anything about who, people inside every five minutes, and a map of 6 m squares. Admins and bots are left out, coming back within 10 minutes carries the same visit on, and records go after 180 days, which the privacy policy also says. Add `?utm_source=name` to a link to see how many it brought. Test with `npm run test:visits -w @winter-fest/server`.

`/business` and `/admin` are short links: they open the game, and the phone opens that app once you are in. Sign-up and password emails use `/business`.

- **Tools:** up to 40 bot players (wander, crowd the stage, stand still, gel fight), sample shops on any stall, announcements, pausing public chat, the stage video, a free super chat.
- **Coins:** find anybody by email, name or wallet ID and give or take coins; approve UPI top-ups.
- **Players:** give or take coins, mute, kick, ban. Bans go by browser, so clearing cookies gets around one.
- **Posts:** remove public snaps, super chats and wishes.
- **Shops:** approve, reject, suspend, pick a stall, with the stall fee each business paid. This needs an admin account, not the key.
- **Fest:** the main sponsor (name and logo on banners across the fest), the numbers on the stats board, the charity booth, the Discord link, running ads (take one down and refund the hours left) and stall fees.

Telegram top-up and shop approval buttons, including the Cloudflare webhook and Supabase setup, are in [docs/telegram.md](docs/telegram.md).

Bots live in the server's memory and disappear when it restarts. They do not count towards the player limit.

The same things work as calls. They go to `/parties/festival/main` with `Authorization: Bearer <ADMIN_TOKEN>` (the token is `dev` locally).

```bash
curl -H "Authorization: Bearer dev" localhost:8790/parties/festival/main
curl -H "Authorization: Bearer dev" -d '{"action":"removeSuper","id":3}' localhost:8790/parties/festival/main
curl -H "Authorization: Bearer dev" "localhost:8790/parties/festival/main?find=PAYMENT_OR_WALLET_ID"
curl -H "Authorization: Bearer dev" -d '{"action":"coins","id":"WALLET_ID","amount":-100}' localhost:8790/parties/festival/main
curl -H "Authorization: Bearer dev" -d '{"action":"stream","id":"YOUTUBE_ID"}' localhost:8790/parties/festival/main
```

Actions, as `{action, id, amount, text, on}`: `bots`, `clearBots`, `botMode`, `testStall`, `refreshStalls`, `testSuper`, `announce`, `chat`, `kick`, `ban`, `unban`, `mute`, `removeSuper`, `coins` (adds or removes), `topup` (approves or refuses),  `removeWish`, `removeSnap`, `stream`, and `approve` for super chats requested before coins existed, `stallFee`, `removeAd`, `discord`, `sponsor` (with `sponsor: {name, dark, logo}`, or null to take it down) and `donation`. To move coins after someone loses their cookie, take them from the old wallet and add them to the new one.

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
- **Private chats** are kept in the hub (`apps/server/src/dms.ts`, messages in `packages/shared/src/dm.ts`) and wait for people who are away. Each chat keeps 1,000 messages. Deleting a chat clears it for one side; once both have, it is gone. Test with `npm run test:dm -w @winter-fest/server`.
- **The browser** gives the nearest people, up to 40, a full avatar, a name and speech bubbles (fewer on lower graphics levels). Everybody else is drawn in two draw calls by `apps/web/src/scene/Crowd.tsx`.

`SHARD_COUNT`, `SHARD_SIZE` and `SHARD_REGION` are in `apps/server/wrangler.jsonc`. Values set in the Cloudflare dashboard are replaced by these on the next deploy. Changing them moves nobody's data.

## Good to know

- YouTube runs in a cross-origin iframe, so its sound cannot go through Web Audio. Its volume follows your distance from the stage instead. iOS ignores volume changes, so there it is on near the stage and muted further away.
- Browsers do not let a page copy the iframe's picture, so snaps and the random cam show a still that YouTube publishes: a frame from that part of the video, or its cover when there are no frames (live streams and some long videos).
- The ground holds `SHARD_COUNT` x `SHARD_SIZE` players, see [How it scales](#how-it-scales).
- Wrangler needs a newer Node than some machines have, so the project installs its own copy as a dev dependency.
- Arcade games run in the browser. The server rejects impossible scores, but that is not real anti-cheat.
