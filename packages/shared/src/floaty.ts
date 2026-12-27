/**
 * Floaties for the river (Rin, 2026-12-28): a single, a double and a quad one to lie on, with a place for a speaker and
 * slots for drinks and other things. Nobody has to steer: left alone, the current carries one along with a little chance
 * in it, and an anchor holds it where it is. They are crafts like the kayaks, see crafts.ts, so whoever steers works out
 * where it goes, and everybody else sees it there.
 */
import { CRAFTS, type Craft, type CraftKind, type FloatyItem } from './crafts.ts'
import { FOOD_ITEMS, type ItemId, isFood } from './items.ts'
import { FLOWERS } from './flowers.ts'
import { BOULDERS, FALLS, JETTY, toStream } from './river.ts'

export const FLOATY = {
  /** Anchored with nobody on it, a floaty waits so long for somebody to come back. */
  emptyMs: 10 * 60_000,
  /** The strongest current in the middle of the river, in metres a second. */
  current: 0.42,
  /** How far it swings about on its anchor (m), and how long it takes to get going. */
  sway: 0.28, settleMs: 4000,
  /** Somebody looking around says so this often, as drifting alone is no sign that they are there. */
  hereMs: 30_000,
} as const

/** Where things lie on a floaty: metres to the left of its middle, up from the water, and ahead. */
export type CargoSlot = [left: number, up: number, ahead: number]
export const FLOATY_SLOTS: Record<FloatyItem, { speaker: CargoSlot; cups: CargoSlot[] }> = {
  floaty: { speaker: [0.52, 0.27, 0.62], cups: [[0.52, 0.27, 0.12], [0.52, 0.27, -0.28]] },
  floaty2: { speaker: [0, 0.27, 1.12], cups: [[1, 0.27, 0.15], [1, 0.27, -0.3], [-1, 0.27, 0.15], [-1, 0.27, -0.3]] },
  floaty4: { speaker: [0, 0.27, 0], cups: [[1.04, 0.27, 1.1], [1.04, 0.27, 0], [1.04, 0.27, -1.1], [-1.04, 0.27, 1.1], [-1.04, 0.27, 0], [-1.04, 0.27, -1.1]] },
}
/** Toys everybody can lay down beside them. They are not used up, so it is only for the look of it. */
const TOYS = ['cocoa', 'popcorn', 'plush', 'glowstick', 'cottonCandy', 'candyCane', 'pinwheel', 'balloon'] as const satisfies readonly ItemId[]
export const CARGO: readonly ItemId[] = [...FOOD_ITEMS, 'lantern', ...FLOWERS, ...TOYS]
export const isCargo = (x: unknown): x is ItemId => (CARGO as readonly unknown[]).includes(x)
/** Those there is no end of, see TOYS. */
export const isToy = (x: unknown) => (TOYS as readonly unknown[]).includes(x)
/** Food and drink are for everybody aboard. Anything else only goes back to whoever put it there. */
export const canTake = (item: ItemId, by: string, tag: string) => isFood(item) || by === tag

const smooth = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/**
 * How the river moves a floaty at this place: metres a second, and how it turns (radians a second). `t` is in seconds.
 * Down the river, quickest in its middle, with slow gusts that differ for each one, and away from banks, boulders and the
 * jetty, so that none is ever stuck. At the quiet end in the north it only wanders about.
 */
export function driftAt(kind: CraftKind, id: number, x: number, z: number, t: number): { x: number; z: number; turn: number } {
  const { r } = CRAFTS[kind]
  const s = toStream(x, z)
  const k = id * 1.7
  const v = FLOATY.current * (1 - 0.5 * Math.min(1, s.d / s.half) ** 2) * smooth(s.s, 8, 34)
  let [vx, vz] = [-s.ux * v, -s.uz * v]
  vx += 0.13 * Math.sin(t * 0.21 + k + z * 0.13) + 0.07 * Math.sin(t * 0.083 + k * 2.3)
  vz += 0.13 * Math.sin(t * 0.17 + k * 1.9 + x * 0.15) + 0.07 * Math.sin(t * 0.071 + k * 3.1)
  const push = (dx: number, dz: number, by: number) => { const l = Math.hypot(dx, dz) || 1; vx += (dx / l) * by; vz += (dz / l) * by }
  // Off the bank, back to the middle
  if (s.d > 1e-6) push(s.x - x, s.z - z, 0.42 * smooth(s.out + r, -2.2, 0))
  // Round a boulder on the side of the river's middle, and past the jetty the same way
  for (const b of BOULDERS) {
    const near = 1 - smooth(Math.hypot(x - b.x, z - b.z) - b.r * 0.86 - r * 0.8, 0, 1.8)
    if (near > 0) { push(x - b.x, z - b.z, 0.3 * near); push(s.x - b.x, s.z - b.z, 0.35 * near) }
  }
  const jetty = 1 - smooth(Math.hypot(Math.max(0, x - JETTY.x1), Math.max(0, Math.abs(z - JETTY.z) - JETTY.half)) - r, 0.3, 4)
  if (jetty > 0) push(1, 0, 0.7 * jetty)
  // The fall drives everything out of its pool
  push(x - FALLS.x, z - FALLS.z, 0.5 * (1 - smooth(Math.hypot(x - FALLS.x, z - FALLS.z), 5, 15)))
  return { x: vx, z: vz, turn: 0.07 * Math.sin(t * 0.11 + k * 1.3) + 0.06 * Math.sin(t * 0.047 + k) }
}
/** Where an anchored one is: round about its anchor, the same on every page. */
export function anchoredAt(c: Craft, now: number): { x: number; z: number; ry: number } {
  const age = Math.max(0, now - (c.anchor ?? now))
  const k = smooth(age, 0, FLOATY.settleMs)
  const t = age / 1000
  const w = c.id * 1.3
  return {
    x: c.p[0] + k * FLOATY.sway * (0.7 * Math.sin(t * 0.31) + 0.3 * Math.sin(t * 0.83 + w)),
    z: c.p[1] + k * FLOATY.sway * (0.7 * Math.sin(t * 0.23 + w) + 0.3 * Math.sin(t * 0.71)),
    ry: c.p[2] + k * 0.14 * Math.sin(t * 0.19 + w),
  }
}
/** Where a slot is in the world, from where the floaty is. */
export function slotAt(q: { x: number; z: number; ry: number }, [left, , ahead]: CargoSlot): { x: number; z: number } {
  const [s, c] = [Math.sin(q.ry), Math.cos(q.ry)]
  return { x: q.x + s * ahead + c * left, z: q.z + c * ahead - s * left }
}
