/**
 * Fishing at the riverside (Rin, 2026-12-27): three rods from the Store, a bucket to keep the catch in, and luck.
 * The server rolls all of it: how long the wait is, whether the fish stays on the hook, and which one it is.
 * The fish are kinds that live in the rivers of the Mizo hills and the rest of North East India.
 */
import type { StockItem } from './items.ts'
import { WADE, WATER, deckAt, inValley } from './river.ts'
import { hill } from './park.ts'
import { SCHOOL, schoolAt } from './school.ts'

export interface Rod { tier: 1 | 2 | 3; /** Seconds until something bites, from and to. */ wait: [number, number]; /** How wide the green middle of the needle's bar is, from its center to its edge, where the whole bar goes from -1 to 1. */ zone: number; /** A kind one step rarer comes so many times as often as its odds say. */ luck: number }
export const RODS = {
  rod: { tier: 1, wait: [7, 18], zone: 0.18, luck: 1 },
  rod2: { tier: 2, wait: [5, 13], zone: 0.22, luck: 1.5 },
  rod3: { tier: 3, wait: [3.5, 9], zone: 0.27, luck: 2.2 },
} as const satisfies Partial<Record<StockItem, Rod>>
export type RodItem = keyof typeof RODS
export const isRod = (x: unknown): x is RodItem => typeof x === 'string' && Object.hasOwn(RODS, x)
export const FISHING = {
  /** So long one has to stop the needle after a bite. */
  reelMs: 6000,
  /** How far out the float lands. */
  from: 2.5, reach: 9,
  /** So long after buying fish from a player the Store buys from them again. There is no limit on how many, or on a day (Rin, 2026-12-28). */
  sellMs: 120 * 60_000,
} as const

/** What each bucket holds, and more than `most` of a kind are no use. */
export const BUCKETS = { bucket: { holds: 10, most: 3 }, bigBucket: { holds: 30, most: 1 } } as const satisfies Partial<Record<StockItem, { holds: number; most: number }>>
export type BucketItem = keyof typeof BUCKETS
export const BUCKET_IDS = Object.keys(BUCKETS) as BucketItem[]
export const isBucket = (x: unknown): x is BucketItem => typeof x === 'string' && Object.hasOwn(BUCKETS, x)

export const RARITY = ['Common', 'Uncommon', 'Rare', 'Legendary'] as const
/** `odds` is how often it comes with the first rod, against the others. `c` its back, `b` its belly, `f` its fins, `long` how slim it is. */
export interface FishKind { name: string; rare: 0 | 1 | 2 | 3; odds: number; kg: [number, number]; c: string; b: string; f: string; long: number; /** One of the small ones for the net scoop, and how often it comes against the others. No rod catches these. */ scoop?: number; /** What the Store pays for a light one, when that is not what others as rare bring. */ worth?: number }
export const FISH = {
  garra: { name: 'Stone sucker', rare: 0, odds: 22, kg: [0.05, 0.3], c: '#6b6a45', b: '#c9c39a', f: '#8a7a4a', long: 1.1 },
  baril: { name: 'Hill trout', rare: 0, odds: 20, kg: [0.05, 0.25], c: '#6f8c9a', b: '#e4edf0', f: '#e0a04a', long: 1.05 },
  barb: { name: 'Rosy barb', rare: 0, odds: 18, kg: [0.02, 0.12], c: '#c8674a', b: '#f3c09a', f: '#d9483a', long: 0.75 },
  loach: { name: 'Striped loach', rare: 0, odds: 14, kg: [0.02, 0.08], c: '#b5975a', b: '#efe2b8', f: '#6b4f2a', long: 1.7 },
  prawn: { name: 'River prawn', rare: 0, odds: 12, kg: [0.03, 0.2], c: '#5f7f8a', b: '#a8c4c4', f: '#3f6fa0', long: 1.2 },
  labeo: { name: 'Black labeo', rare: 1, odds: 12, kg: [0.4, 3], c: '#3d4048', b: '#8c8a88', f: '#2c2e34', long: 0.95 },
  snakehead: { name: 'Snakehead', rare: 1, odds: 10, kg: [0.3, 2.5], c: '#4a4a34', b: '#b5a878', f: '#e08a3a', long: 1.45 },
  spinyEel: { name: 'Spiny eel', rare: 1, odds: 8, kg: [0.1, 0.8], c: '#7a5a34', b: '#d8b878', f: '#4a3420', long: 2.3 },
  featherback: { name: 'Featherback', rare: 1, odds: 6, kg: [0.3, 2], c: '#8a9aa6', b: '#dfe8ec', f: '#6a7884', long: 0.9 },
  mahseer: { name: 'Chocolate mahseer', rare: 2, odds: 4, kg: [1, 9], c: '#6a4028', b: '#c08a5a', f: '#8a4a2a', long: 1 },
  longfinEel: { name: 'Mottled eel', rare: 2, odds: 3, kg: [1, 7], c: '#5a5434', b: '#cdbf8a', f: '#3f3a24', long: 2.6 },
  goonch: { name: 'Goonch catfish', rare: 2, odds: 2, kg: [4, 40], c: '#5c4a34', b: '#b09a70', f: '#3a2e20', long: 1.35 },
  goldenMahseer: { name: 'Golden mahseer', rare: 3, odds: 0.7, kg: [6, 32], c: '#b98a2a', b: '#f4dc8a', f: '#e0702a', long: 1 },
  danio: { name: 'Zebra danio', rare: 0, odds: 0, scoop: 26, worth: 1, kg: [0.001, 0.004], c: '#4a6a9a', b: '#e8e2b8', f: '#d8c46a', long: 1.25 },
  glassfish: { name: 'Glassfish', rare: 0, odds: 0, scoop: 18, worth: 1, kg: [0.002, 0.008], c: '#b9d2c8', b: '#eef6f0', f: '#d8e8dc', long: 0.8 },
  shrimp: { name: 'River shrimp', rare: 0, odds: 0, scoop: 28, worth: 1, kg: [0.001, 0.006], c: '#c08a6a', b: '#ecd0b4', f: '#a8604a', long: 1.2 },
  crab: { name: 'Stream crab', rare: 0, odds: 0, scoop: 18, worth: 2, kg: [0.015, 0.09], c: '#8a5a34', b: '#d8a468', f: '#6b3f24', long: 1 },
  gourami: { name: 'Honey gourami', rare: 1, odds: 0, scoop: 7, worth: 4, kg: [0.002, 0.007], c: '#d98a2a', b: '#f6cf6a', f: '#e8622a', long: 0.75 },
  redCrab: { name: 'Red hill crab', rare: 1, odds: 0, scoop: 5, worth: 5, kg: [0.03, 0.14], c: '#c23a26', b: '#f0b06a', f: '#5a2a5a', long: 1 },
} as const satisfies Record<string, FishKind>
export type FishId = keyof typeof FISH
export const FISH_IDS = Object.keys(FISH) as FishId[]
/** One in somebody's bucket. */
export interface Caught { id: number; fish: FishId; kg: number; at: number }

/** What is on the hook. `a` and `b` are two throws of the dice, 0 to 1. `school` is for a float among the big ones, see school.ts. */
export function luckyFish(rod: RodItem, a: number, b: number, school = false): { fish: FishId; kg: number } {
  const w = FISH_IDS.map((f) => FISH[f].odds * RODS[rod].luck ** FISH[f].rare * (school ? (SCHOOL.odds[FISH[f].rare] ?? 1) : 1))
  let left = a * w.reduce((s, x) => s + x, 0)
  const fish = FISH_IDS[w.findIndex((x) => (left -= x) < 0)] ?? FISH_IDS[0]
  const [lo, hi] = FISH[fish].kg
  // Big ones are few
  return { fish, kg: Math.max(0.01, Math.round((lo + (hi - lo) * b ** 2.4) * 100) / 100) }
}
/**
 * A bite is a needle that swings over a bar, and the fish is landed when it is stopped in the green middle (Rin,
 * 2026-12-28). `ms` is one swing there and back, `zone` half the width of the middle. Rarer fish pull harder.
 */
export interface Pull { ms: number; zone: number }
const SWING = [2200, 1800, 1500, 1250] as const
const TIGHT = [1, 0.9, 0.8, 0.7] as const
export const pullOf = (rod: RodItem, fish: FishId): Pull => ({ ms: SWING[FISH[fish].rare], zone: Math.round(RODS[rod].zone * TIGHT[FISH[fish].rare] * 1000) / 1000 })
/** Where the needle is so long after the bite, -1 to 1. It starts at the left end. */
export const needleAt = (p: Pull, t: number) => -Math.cos((t / p.ms) * Math.PI * 2)
export const inZone = (p: Pull, t: number) => Math.abs(needleAt(p, t)) <= p.zone + 0.005
export const kgText = (kg: number) => (kg < 1 ? `${Math.round(kg * 1000)} g` : `${kg.toFixed(kg < 10 ? 1 : 0)} kg`)
/** Which one is in the net scoop, by two throws of the dice as in `luckyFish`. */
export const SCOOP_IDS = FISH_IDS.filter((f) => (FISH[f] as FishKind).scoop)
export function luckyScoop(a: number, b: number): { fish: FishId; kg: number } {
  const w = SCOOP_IDS.map((f) => (FISH[f] as FishKind).scoop!)
  let left = a * w.reduce((s, x) => s + x, 0)
  const fish = SCOOP_IDS[w.findIndex((x) => (left -= x) < 0)] ?? SCOOP_IDS[0]
  const [lo, hi] = FISH[fish].kg
  return { fish, kg: Math.round((lo + (hi - lo) * b ** 1.6) * 1000) / 1000 }
}
/** What the Store pays for one by how rare it is, and up to two and a half times that for the heaviest of its kind. */
const WORTH = [2, 6, 20, 60] as const
export function fishPrice({ fish, kg }: Pick<Caught, 'fish' | 'kg'>): number {
  const f: FishKind = FISH[fish]
  const big = Math.max(0, Math.min(1, (kg - f.kg[0]) / (f.kg[1] - f.kg[0])))
  return Math.round((f.worth ?? WORTH[f.rare]) * (1 + 1.5 * big))
}
export const fishWorth = (fish: readonly Pick<Caught, 'fish' | 'kg'>[]) => fish.reduce((sum, f) => sum + fishPrice(f), 0)
/** How many fish somebody can keep, by how many of each bucket they have. */
export const bucketRoom = (has: (b: BucketItem) => number) => BUCKET_IDS.reduce((sum, b) => sum + Math.min(BUCKETS[b].most, Math.max(0, has(b))) * BUCKETS[b].holds, 0)
/** With every bucket there is. */
export const BUCKETS_FULL = bucketRoom(() => Infinity)

/** The net scoop: how long one sweep takes, how often something is in it, and how far ahead of the feet it goes in. */
export const SCOOP = { ms: 1500, luck: 0.6, reach: 1.15, /** The water is this deep where it works, from and to. */ deep: [0.08, 0.95] } as const
export const scoopable = (x: number, z: number) => { const d = WATER - hill(x, z); return inValley(x, z) && d > SCOOP.deep[0] && d < SCOOP.deep[1] }
/** Where somebody who stands here and looks towards `ry` dips the net in, or null when it is not shallow water there. */
export function scoopSpot(x: number, y: number, z: number, ry: number): { x: number; z: number } | null {
  // Not from up on the bridge or the jetty
  if (y > WATER + 0.7 || !inValley(x, z, 0.5) || WATER - hill(x, z) > WADE) return null
  for (const [turn, d] of [[0, 1], [0, 0.75], [0, 1.3], [0.5, 1], [-0.5, 1]]) {
    const at = { x: x + Math.sin(ry + turn) * SCOOP.reach * d, z: z + Math.cos(ry + turn) * SCOOP.reach * d }
    if (scoopable(at.x, at.z)) return at
  }
  return null
}

/** Can a float lie here? */
export const fishy = (x: number, z: number) => inValley(x, z, -0.5) && WATER - hill(x, z) > 0.55 && deckAt(x, z) === null
/** Where the float lands for somebody who stands here and looks towards `ry`, or null when there is no water ahead. */
export function castSpot(x: number, z: number, ry: number): { x: number; z: number } | null {
  if (!inValley(x, z, 0.5)) return null
  for (const turn of [0, 0.3, -0.3, 0.6, -0.6]) for (let d = FISHING.reach - 1; d >= FISHING.from; d -= 0.8) {
    const at = { x: x + Math.sin(ry + turn) * d, z: z + Math.cos(ry + turn) * d }
    if (fishy(at.x, at.z)) return at
  }
  return null
}
/** The same, but into the school of fish when it is before them and near enough. */
export function castInto(x: number, z: number, ry: number, ms: number): { x: number; z: number; school: boolean } | null {
  const c = castSpot(x, z, ry)
  if (!c) return null
  const s = schoolAt(ms)
  const [dx, dz] = [s.x - x, s.z - z]
  const far = Math.hypot(dx, dz)
  const turn = Math.atan2(dx, dz) - ry
  if (far > FISHING.reach + SCHOOL.r - 2 || Math.cos(turn) < 0.7) return { ...c, school: Math.hypot(s.x - c.x, s.z - c.z) < SCHOOL.r }
  const k = Math.max(FISHING.from, Math.min(FISHING.reach - 0.5, far)) / (far || 1)
  const at = { x: x + dx * k, z: z + dz * k }
  const to = fishy(at.x, at.z) && castSpot(x, z, Math.atan2(dx, dz)) ? at : c
  return { ...to, school: Math.hypot(s.x - to.x, s.z - to.z) < SCHOOL.r }
}
