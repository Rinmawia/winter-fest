/**
 * A primitive shelter (Rin, 2026-12-27): built by hand from bamboo, broad leaves and vines that grow round the camping
 * grounds, one step after the other. It stands for seven days, looks a little worse on each of them, and then falls apart.
 * It is a camp like a tent, with its own bonfire and firewood, see camp.ts, and the server keeps it in camps.ts there.
 */
import { type Camp, clearOfThings } from './camp.ts'
import { hill } from './park.ts'
import { HIKE_BAG } from './items.ts'
import { RIVER, RIVER_TREES, WATER, inValley, toRiverPath } from './river.ts'
import { dice } from './sky.ts'
import { CREST, GLADE, GLADE_TREES, RIDGE_Z, TLANG_GROVE, TLANG_TREES, TRAIL, onTlang, toTrail } from './tlang.ts'

export const MATERIALS = ['bamboo', 'leaves', 'vine'] as const
export type Material = (typeof MATERIALS)[number]
export const isMaterial = (x: unknown): x is Material => (MATERIALS as readonly unknown[]).includes(x)
export type Needs = Partial<Record<Material, number>>

const DAY = 24 * 3600_000
export const SHELTER = {
  /** As big as the 2 sleeper tent, with room for two. */
  size: 2,
  /** How long it stands once it is finished. */
  lastMs: 7 * DAY, days: 7,
  /** Shelters on the hill at once, and as many again by the river. Tents have their own places. */
  most: 20,
  /** What one can carry of each, also with a hiking bag. */
  carry: { bamboo: 6, leaves: 10, vine: 4 }, carryHiking: { bamboo: 12, leaves: 20, vine: 8 },
  /** What one gets from a plant, and how soon it can be cut again. */
  each: { bamboo: 2, leaves: 3, vine: 1 }, regrowMs: 90_000,
} as const
/** The recipe. Each step takes all it needs before the next one begins. */
export const BUILD: readonly { name: string; about: string; need: Needs }[] = [
  { name: 'Posts and ridge pole', about: 'Two crossed pairs of bamboo, and a long one on top.', need: { bamboo: 5 } },
  { name: 'Tie the joints', about: 'Vines hold the posts and the ridge together.', need: { vine: 3 } },
  { name: 'Rafters', about: 'Bamboo down both sides, tied on with vines.', need: { bamboo: 5, vine: 2 } },
  { name: 'Leaf roof', about: 'Broad leaves in rows, from the ground up to the ridge.', need: { leaves: 12 } },
  { name: 'Bed', about: 'A low floor of bamboo with soft leaves on it.', need: { bamboo: 3, leaves: 4 } },
]
/** `step` is the one being worked on, BUILD.length once it is finished. `put` is what lies ready for it, and `until` when a finished one falls apart. */
export interface Shelter { step: number; put: Needs; until: number }

export const isBuilt = (s: Shelter) => s.step >= BUILD.length
/** A tent, or a shelter that is finished: somewhere to lie down and to light a fire. */
export const livable = (c: Pick<Camp, 'shelter'>) => !c.shelter || isBuilt(c.shelter)
/** What the step still needs. Empty when it is finished. */
export function missing(s: Shelter): Needs {
  const need = BUILD[s.step]?.need ?? {}
  return Object.fromEntries(MATERIALS.flatMap((m) => { const n = (need[m] ?? 0) - (s.put[m] ?? 0); return n > 0 ? [[m, n]] : [] }))
}
/** What of that somebody has with them. */
export function canAdd(s: Shelter, has: (m: Material) => number): Needs {
  const need = missing(s)
  return Object.fromEntries(MATERIALS.flatMap((m) => { const n = Math.min(need[m] ?? 0, has(m)); return n > 0 ? [[m, n]] : [] }))
}
/** The shelter after that was added to it at `now`. */
export function added(s: Shelter, more: Needs, now: number): Shelter {
  const put = Object.fromEntries(MATERIALS.flatMap((m) => { const n = (s.put[m] ?? 0) + (more[m] ?? 0); return n ? [[m, n]] : [] }))
  const next = { ...s, put }
  if (Object.keys(missing(next)).length) return next
  const step = s.step + 1
  return { step, put: {}, until: step >= BUILD.length ? now + SHELTER.lastMs : 0 }
}
/** Everything that has gone into one that is not finished. */
export function spent(s: Shelter): Needs {
  return Object.fromEntries(MATERIALS.map((m) => [m, BUILD.slice(0, s.step).reduce((n, b) => n + (b.need[m] ?? 0), s.put[m] ?? 0)]))
}
/** Which of its days it is in, 0 for the first and 6 for the last. It looks different on each of them. */
export const wearDay = (s: Shelter, now: number) => (s.until ? Math.max(0, Math.min(SHELTER.days - 1, Math.floor((now - (s.until - SHELTER.lastMs)) / DAY))) : 0)
export const materialCarry = (owned: readonly string[], m: Material) => (owned.includes(HIKE_BAG) ? SHELTER.carryHiking : SHELTER.carry)[m]

/**
 * Where they grow. Bamboo and broad-leaved plants stand just past the edge of where one can walk, so they are never in
 * the way of a tent and never before the sunset, and vines hang on the trees of the camping grounds.
 */
export const GROWS: { x: number; z: number; ry: number; kind: Material }[] = (() => {
  const out: { x: number; z: number; ry: number; kind: Material }[] = []
  const walk = (x: number, z: number, slack: number) => onTlang(x, z, slack) || inValley(x, z, slack)
  // Not where the ground breaks away: it would stand far below whoever wants to cut it
  const level = (x: number, z: number) => [0, 1, 2, 3, 4, 5].every((k) => Math.abs(hill(x + Math.cos(k * 1.05) * 0.8, z + Math.sin(k * 1.05) * 0.8) - hill(x, z)) < 1.7)
  const edge = (x: number, z: number) => walk(x, z, 1.15) && !walk(x, z, 0.35) && clearOfThings(x, z, 1.5) && toRiverPath(x, z).out > 1.2 && level(x, z)
  const grow = (n: number, seed: number, spot: (i: number) => [number, number], ok: (x: number, z: number) => boolean) => {
    const upTo = out.length + n
    for (let i = 0; i < 9000 && out.length < upTo; i++) {
      const [x, z] = spot(i)
      if (!edge(x, z) || !ok(x, z) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 4.2)) continue
      out.push({ x, z, ry: dice(i, seed) * 6.3, kind: out.length % 5 < 3 ? 'bamboo' : 'leaves' })
    }
  }
  const around = (list: readonly { x: number; z: number; half: number }[], seed: number, more: number) => (i: number): [number, number] => {
    const p = list[Math.floor(dice(i, seed) * list.length)]
    const [a, r] = [dice(i, seed + 1) * 6.3, p.half + dice(i, seed + 2) * more]
    return [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r]
  }
  grow(20, 440, around(TRAIL.filter((p) => p.z > CREST.z0), 441, 17), (x, z) => toTrail(x, z).east > 0)
  grow(12, 445, around(GLADE, 446, 3), (x, z) => z < RIDGE_Z && toTrail(x, z).out > 1.5)
  grow(18, 450, (i) => [RIVER.x0 - 2 + dice(i, 451) * (RIVER.x1 - RIVER.x0 + 4), RIVER.z0 - 2 + dice(i, 452) * (RIVER.z1 - RIVER.z0 + 4)], (x, z) => inValley(x, z, 1.15) && hill(x, z) > WATER + 0.3)
  for (const t of [...TLANG_TREES, ...TLANG_GROVE, ...GLADE_TREES, ...RIVER_TREES]) if (walk(t.x, t.z, 1)) out.push({ x: t.x, z: t.z, ry: t.h * 7, kind: 'vine' })
  return out
})()
