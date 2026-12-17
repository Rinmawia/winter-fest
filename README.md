# Winter Fest

A multiplayer night concert in the browser. Walk around as a blocky avatar, watch a live YouTube stream on the stage, chat, snap, play arcade games and hang a wish on the tree.

```
apps/web         React Three Fiber client (Vite)
apps/server      PartyServer worker, one Cloudflare Durable Object per room
packages/shared  Message types, constants, world layout and collisions, word filter
```

## Run it

```bash
npm install
npm run dev          # http://localhost:5180
npm run bots -- 8    # optional, in a second terminal: fills the ground with players
npm run dev:lan      # same as dev, and reachable from phones on your Wi-Fi
```

Open two tabs to try multiplayer. Bots accept every carry and hold hands request.

Checks: `npm run typecheck`, `npm test`, and `npm run test:server` while `npm run dev` is running.

## Controls

| | Desktop | Touch |
|---|---|---|
| Move | WASD or arrows, Shift to run | Left joystick |
| Look | Drag, wheel to zoom | Right joystick, or drag; pinch to zoom |
| Jump | Space | Jump button |
| Interact | E, or click a player | Prompt button, or tap a player |
| Items | 1 to 5, then F or click to use | Bag, then the item button |
| Phone, bag, chat | P, B, Enter | Top buttons |

## Things to change before launch

| What | Where |
|---|---|
| Contact details, ad text, super chat tiers and prices | `packages/shared/src/constants.ts` |
| Live stream | `VITE_YOUTUBE_ID` in `apps/web/.env`, or live with the admin call below |
| Drone sequence | `DRONE_SEQUENCE` in `packages/shared/src/constants.ts` |
| Blocked words | `BLOCKED` in `packages/shared/src/censor.ts` |
| Stage, stalls and zone positions | `packages/shared/src/world.ts` |

The stream must allow embedding. If it cannot play, the stage shows a Winter Fest card.

## Super chats and payment

There is no payment yet. In `npm run dev` every super chat flies at once. In production it is saved as pending until an admin approves it.

## Admin

All calls go to `/parties/festival/main` with `Authorization: Bearer <ADMIN_TOKEN>` (the token is `dev` locally).

```bash
curl -H "Authorization: Bearer dev" localhost:8790/parties/festival/main
curl -H "Authorization: Bearer dev" -d '{"action":"approve","id":3}' localhost:8790/parties/festival/main
curl -H "Authorization: Bearer dev" -d '{"action":"stream","id":"YOUTUBE_ID"}' localhost:8790/parties/festival/main
```

Actions: `approve`, `reject`, `removeWish`, `removeSnap`, `stream`.

## Deploy

One worker serves both the site and the realtime server.

```bash
npx wrangler login
npm run deploy
cd apps/server && npx wrangler secret put ADMIN_TOKEN
```

## Good to know

- YouTube runs in a cross-origin iframe, so its sound cannot go through Web Audio. Its volume follows your distance from the stage instead. iOS ignores volume changes, so there it is on near the stage and muted further away.
- The iframe cannot be captured either, so snaps and the random cam show a card on the main screen.
- A room holds 80 players (`MAX_PLAYERS`).
- Wrangler needs a newer Node than some machines have, so the project installs its own copy as a dev dependency.
- Arcade games run in the browser. The server rejects impossible scores, but that is not real anti-cheat.
