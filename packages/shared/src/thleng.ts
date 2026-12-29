/**
 * Dawhthlak Zan (Rin, 2026-12-24): players buy a plate, a Thleng, and leave it on the tables under the side
 * screens on 24 December. When the 25th begins there is a gift on every plate, for its owner to open that
 * day. All by the date in India.
 */
import { SLOTS, pieceKey, piecesOf } from './avatar.ts'
import { ITEM_PRICE, PAID_EMOTES, THLENG, type PaidEmote, emoteKey, isDisabledItem, priceOf } from './items.ts'
import { PET_IDS, petKey } from './pets.ts'
import { BOXES, SIDE_SCREEN } from './world.ts'

/** `place`: plates are sold and put down. `open`: the gifts are there. Null: no plates, tables or banners. */
export type ThlengPhase = 'place' | 'open' | null
export function thlengPhase(now: number): ThlengPhase {
  const d = new Date(now + 5.5 * 3_600_000)
  if (d.getUTCMonth() !== 11) return null
  return d.getUTCDate() === 24 ? 'place' : d.getUTCDate() === 25 ? 'open' : null
}
export const thlengYear = (now: number) => new Date(now + 5.5 * 3_600_000).getUTCFullYear()

/** What was on a plate. `key` is as in `owned`. */
export interface ThlengGift { key?: string; coins?: number }
/** A player's own plate. `side` is the table it is on: 0 left of the stage, 1 right. */
export type MyThleng = { side: 0 | 1; gift?: ThlengGift } | null
/** `left` is how many plates still stand on each table. */
export interface ThlengState { phase: ThlengPhase; left: [number, number] }

/** Six plates in ten hold coins, the others something from the store. */
const GIFTS = [
  { weight: 30, coins: 100 }, { weight: 20, coins: 200 }, { weight: 8, coins: 500 }, { weight: 2, coins: 1000 },
  { weight: 22, of: 'piece' }, { weight: 8, of: 'pet' }, { weight: 5, of: 'emote' }, { weight: 5, of: 'item' },
] as const
/** Dearer things stay in the store. */
export const THLENG_GIFT_MOST = 1200
/** For somebody who has everything of the kind that was drawn. */
export const THLENG_SPARE = 300
const STORE = {
  piece: () => SLOTS.flatMap((slot) => Object.keys(piecesOf(slot)).map((id) => pieceKey(slot, id))),
  pet: () => PET_IDS.map((p) => petKey(p)),
  emote: () => (Object.keys(PAID_EMOTES) as PaidEmote[]).map(emoteKey),
  item: () => Object.keys(ITEM_PRICE).filter((i) => i !== THLENG && !isDisabledItem(i)),
}
/** Something from the store that `owned` does not have yet, or coins. */
export function thlengGift(owned: readonly string[], rnd: () => number = Math.random): ThlengGift {
  let r = rnd() * GIFTS.reduce((n, g) => n + g.weight, 0)
  const g = GIFTS.find((x) => (r -= x.weight) < 0) ?? GIFTS[0]
  if ('coins' in g) return { coins: g.coins }
  const left = STORE[g.of]().filter((k) => { const p = priceOf(k); return p && p <= THLENG_GIFT_MOST && !owned.includes(k) })
  return left.length ? { key: left[Math.floor(rnd() * left.length)] } : { coins: THLENG_SPARE }
}

/** The two tables, in front of the platforms that carry the side screens. */
export const THLENG_TABLE = { w: 11, z0: 2.25, z1: 4.05, h: 0.92 }
const TABLES = [-1, 1].map((s) => ({ x0: s * SIDE_SCREEN.x - THLENG_TABLE.w / 2, x1: s * SIDE_SCREEN.x + THLENG_TABLE.w / 2, z0: THLENG_TABLE.z0, z1: THLENG_TABLE.z1, top: -1 }))
BOXES.push(...TABLES)
/** Only solid while they are there. */
export const setThlengTables = (on: boolean) => { for (const t of TABLES) t.top = on ? THLENG_TABLE.h : -1 }
