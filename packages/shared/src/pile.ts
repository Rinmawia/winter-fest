import { OUTFIT, pieceKey, pieceOf, piecesOf } from './avatar.ts'
import { LEGENDS, LEGEND_IDS, legendKey, legendOf } from './legends.ts'
import { RN_LAP } from './ramhlun.ts'

/**
 * The pile of secondhand clothes on the road in Ramhlun North while it is a No Vehicle Zone (Rin, 2026-12-24).
 * A player digs through it by swiping the clothes away. A few of them are paid pieces from the store for much
 * less, and now and then a legend skin is in there too. The server fills the pile and keeps the prices.
 */
/** The space on the south half of the road that the crowd stays out of, before the hall, where there are no stores. */
export const PILE = {
  x: 11, z: -36.2, w: 7.4, d: 4,
  /** How close a player must be to dig, in metres. The server allows a few more. */
  reach: 4.2,
  /** Clothes in one pile. */
  count: 18,
  /** Pieces from the store in one pile, at least and at most. */
  finds: [3, 5],
  /** Percent off a piece, one of these by chance. */
  off: [70, 75, 80, 85, 90],
  /** The chance that a legend skin is in a pile, and percent off it. */
  skin: 0.08, skinOff: 50,
  /** Everybody gets a fresh pile this long after they opened their last one. */
  everyMs: 10 * 60_000,
} as const

/** One thing in the pile, by its key. Only finds have a price; the rest is old clothes to swipe away. */
export interface PileThing { key: string; price?: number }

/** What something costs in the pile, in steps of 5 coins. */
export const pilePrice = (price: number, off: number) => Math.max(5, Math.round((price * (100 - off)) / 500) * 5)
/** How far somebody is from the pile. The street repeats, so every lap counts. */
export function pileFar(x: number, z: number) {
  const dx = x - PILE.x
  return Math.hypot(dx - Math.round(dx / RN_LAP) * RN_LAP, z - PILE.z)
}

const wear = (paid: boolean) => OUTFIT.flatMap((s) => Object.entries(piecesOf(s)).filter(([id, p]) => id !== 'none' && !p.price !== paid).map(([id, p]) => ({ key: pieceKey(s, id), price: p.price ?? 0 })))
const PAID = wear(true)
/** Old clothes are things that show up well in a heap. */
const OLD = wear(false).filter((p) => ['top', 'outer', 'bottom', 'shoes', 'hat', 'neck', 'bag'].includes(pieceOf(p.key)!.slot))

/** A fresh pile for somebody, without anything they already own. The first one is on top. */
export function dealPile(owned: readonly string[], rnd: () => number = Math.random): PileThing[] {
  const pick = <T>(a: T[]) => a.splice(Math.floor(rnd() * a.length), 1)[0] as T | undefined
  const store = PAID.filter((p) => !owned.includes(p.key))
  const skins = LEGEND_IDS.filter((id) => !owned.includes(legendKey(id)))
  const old = [...OLD]
  const finds: PileThing[] = []
  const many = PILE.finds[0] + Math.floor(rnd() * (PILE.finds[1] - PILE.finds[0] + 1))
  for (let i = 0; i < many && store.length; i++) {
    const p = pick(store)!
    finds.push({ key: p.key, price: pilePrice(p.price, PILE.off[Math.floor(rnd() * PILE.off.length)]) })
  }
  if (skins.length && rnd() < PILE.skin) { const id = pick(skins)!; finds.push({ key: legendKey(id), price: pilePrice(LEGENDS[id].price, PILE.skinOff) }) }
  const out: PileThing[] = []
  while (out.length < PILE.count - finds.length && old.length) out.push({ key: pick(old)!.key })
  // Never right on top, so there is some digging before the first one. A skin lies in the lower half
  for (const f of finds) {
    const from = legendOf(f.key) ? Math.ceil(out.length / 2) : 2
    out.splice(from + Math.floor(rnd() * (out.length - from + 1)), 0, f)
  }
  return out
}
