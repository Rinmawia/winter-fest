/**
 * Diving at the riverside (Rin, 2026-12-27): whoever swims can go under, for 30 seconds on one breath, a minute with a
 * snorkel and three minutes with the diving gear, and then comes up by themselves. The gear breathes out of a gas tank,
 * and an empty tank is gone: a new one has to be bought. The server keeps the time and what is left in the tank.
 */
import type { StockItem } from './items.ts'
import { WATER } from './river.ts'

export const DIVES = {
  breath: { name: 'Breath', secs: 30, speed: [2.4, 3.4] },
  snorkel: { name: 'Snorkel', secs: 60, speed: [2.7, 3.7] },
  /** Fins make it the quickest. `secs` is one full tank. */
  gear: { name: 'Diving gear', secs: 180, speed: [3.2, 4.6] },
} as const
export type DiveKit = keyof typeof DIVES
export const isDiveKit = (x: unknown): x is DiveKit => typeof x === 'string' && Object.hasOwn(DIVES, x)
export const DIVE = {
  /** Only where it is this deep. */
  deep: 2.1,
  /** So long one has to breathe before the next dive. */
  restMs: 4000,
  /** Less than this in a tank is as good as nothing. */
  dregs: 5,
} as const
/** Somebody under water: with what, and when their air is over, server time. */
export interface Dive { kit: DiveKit; until: number }
/** What a dive with this needs in the bag. */
export const DIVE_ITEM: Partial<Record<DiveKit, StockItem>> = { snorkel: 'snorkel', gear: 'divingGear' }
/** Seconds of air a dive with this would have. `left` is what the opened tank still holds, `tanks` how many full ones there are. */
export function airOf(kit: DiveKit, stock: (i: StockItem) => number, left: number): number {
  const item = DIVE_ITEM[kit]
  if (item && stock(item) < 1) return 0
  if (kit !== 'gear') return DIVES[kit].secs
  return left >= DIVE.dregs ? left : stock('gasTank') > 0 ? DIVES.gear.secs : 0
}
/** How high the feet of a swimmer are: the head and the shoulders stay out of the water. */
export const SWIM_Y = WATER - 0.52
/** Below this somebody who swims is under the surface. */
export const UNDER_Y = WATER - 1.05
