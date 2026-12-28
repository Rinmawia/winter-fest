/**
 * A rod that stands by itself (Rin, 2026-12-28): pushed into the bank, or into its holder on a kayak or a floaty. It
 * catches fish on its own while its owner does something else, but only now and then, and they go into the bucket.
 */
import { CRAFTS, type Craft, isFloaty, isKayak } from './crafts.ts'
import { type RodItem, fishy } from './fishing.ts'
import { slotAt } from './floaty.ts'
import { WATER } from './river.ts'
import { groundAt } from './world.ts'

export const STAND = {
  /** How often what bites also stays on the hook, with nobody there to pull. */
  luck: 0.1,
  /** Whoever goes further away than this gets their rod back into the bag. */
  far: 60,
} as const
/** Where a rod stands and its float lies. On a craft both are counted from its middle: to the left, up, and ahead. */
export interface Stood { rod: RodItem; craft?: number; p: [x: number, y: number, z: number]; at: [x: number, z: number] }

/** On foot: a step ahead of whoever put it up, towards its float, or a little nearer when that is in the water. */
export function standSpot(x: number, y: number, z: number, at: readonly [number, number]): Stood['p'] {
  const far = Math.hypot(at[0] - x, at[1] - z) || 1
  for (const d of [0.9, 0.6, 0.3]) {
    const [px, pz] = [x + ((at[0] - x) / far) * d, z + ((at[1] - z) / far) * d]
    const py = groundAt(px, pz, y + 0.05)
    if (py > WATER - 0.35 && Math.abs(py - y) < 0.7) return [px, py, pz]
  }
  return [x, y, z]
}
/** Where the holder of each seat is, or null in a boat. */
export function holderAt(c: Pick<Craft, 'kind'>, seat: number): Stood['p'] | null {
  const s = CRAFTS[c.kind].seats[seat]
  if (!s) return null
  if (isKayak(c.kind)) return [-CRAFTS[c.kind].wide * 0.3, 0.2, s[0] + 0.95]
  if (!isFloaty(c.kind)) return null
  // On the tube beside them, level with their knees
  const out = Math.sign(s[1]) || 1
  return [out * (CRAFTS[c.kind].wide / 2 - 0.16), 0.3, s[0] - 0.5 * Math.sign(s[0])]
}
/** A place in the world as one counted from the middle of a craft, the other way round from slotAt. */
export function fromCraft(q: { x: number; z: number; ry: number }, x: number, z: number): [left: number, ahead: number] {
  const [s, c, dx, dz] = [Math.sin(q.ry), Math.cos(q.ry), x - q.x, z - q.z]
  return [c * dx - s * dz, s * dx + c * dz]
}
/** Where its float lies now. On a craft it comes along, and closer when there would be land. */
export function floatOf(s: Stood, q: { x: number; z: number; ry: number } | null): { x: number; z: number } {
  if (!q) return { x: s.at[0], z: s.at[1] }
  for (const k of [1, 0.75, 0.5]) {
    const at = slotAt(q, [s.at[0] * k, 0, s.at[1] * k])
    if (fishy(at.x, at.z)) return at
  }
  return slotAt(q, [s.at[0] * 0.3, 0, s.at[1] * 0.3])
}
