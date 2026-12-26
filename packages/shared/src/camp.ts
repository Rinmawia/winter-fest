/**
 * Camping on Sakawrhmuituai Tlang (Rin, 2026-12-26). A tent and a bonfire starter come from the Store. The fire
 * lives on twigs and branches that lie around the hill: people pick them up, stack them beside their tent and feed
 * them to the fire, and roast a whole chicken over it. The server keeps the camps, see camps.ts there.
 */
import { dice } from './sky.ts'
import { CREST, RIDGE_Z, TLANG_BENCHES, TLANG_LADDER, TLANG_LANTERNS, TLANG_MAST, TLANG_POLE, TLANG_SHELTER, TLANG_TREES, TRAIL, onTlang, toTrail } from './tlang.ts'

const MIN = 60_000
export const CAMP = {
  /** Tents on the hill at once, and how far they stand apart. */
  most: 40, apart: 5.5,
  /** From the tent's middle to the fire before its door, and to the firewood beside it. */
  fire: 2.7, pile: 1.75,
  /** How near one has to be to do anything there. */
  reach: 3,
  /** The tent and the ring of stones round the fire are solid. */
  tentR: 1.15, fireR: 0.6,
  /** What the starter alone burns, what each stick adds, and the biggest fire there is. */
  startMs: 3 * MIN, stickMs: MIN, fireMs: 20 * MIN,
  /** Sticks one can carry, and stack beside the tent. */
  carry: 12, stack: 40,
  /** Over the flames a chicken takes this long to be done, and this much longer to burn. */
  cookMs: 2 * MIN, burntMs: 2 * MIN,
  /** The tent stays this long after its owner left. Then everything goes back into their bag. */
  waitMs: 15 * MIN,
  /** How soon new sticks lie where some were picked up. */
  regrowMs: 75_000,
} as const

export interface Chicken { /** Whose it is, as in PlayerInfo.tag. */ by: string; /** Time over the flames until `at`, from when it roasts on for as long as the fire burns. */ had: number; at: number }
export interface Camp {
  id: number
  /** Whose it is, as in PlayerInfo.tag, and their name. */
  by: string
  name: string
  x: number; z: number
  /** The way its door faces. */
  ry: number
  /** Sticks beside the tent. */
  wood: number
  /** When the bonfire goes out, or went out. 0 before one was lit. */
  ends: number
  chicken: Chicken | null
}
type Spot = { x: number; z: number; ry: number }
export const fireOf = (c: Spot) => ({ x: c.x + Math.sin(c.ry) * CAMP.fire, z: c.z + Math.cos(c.ry) * CAMP.fire })
/** On the left of whoever looks out of the door. */
export const pileOf = (c: Spot) => ({ x: c.x + Math.cos(c.ry) * CAMP.pile, z: c.z - Math.sin(c.ry) * CAMP.pile })
export const burning = (c: Pick<Camp, 'ends'>, now: number) => c.ends > now
/** How long the chicken has been over the flames. */
export const roasted = (c: Pick<Camp, 'ends' | 'chicken'>, now: number) => (c.chicken ? c.chicken.had + Math.max(0, Math.min(now, c.ends) - c.chicken.at) : 0)
export type Roast = 'raw' | 'done' | 'burnt'
export const roastOf = (ms: number): Roast => (ms < CAMP.cookMs ? 'raw' : ms < CAMP.cookMs + CAMP.burntMs ? 'done' : 'burnt')
/** Sticks the fire still has room for. */
export const roomFor = (c: Pick<Camp, 'ends'>, now: number) => (burning(c, now) ? Math.max(0, Math.floor((CAMP.fireMs - (c.ends - now)) / CAMP.stickMs)) : 0)

const TAKEN: { x: number; z: number; r: number }[] = [
  ...TLANG_BENCHES.map((b) => ({ x: b.x, z: b.z, r: 1.9 })),
  { ...TLANG_POLE, r: 2.6 }, { ...TLANG_LADDER, r: 2.6 }, { ...TLANG_MAST, r: 2.4 }, { ...TLANG_SHELTER, r: 3.6 },
  // The sign on the top
  { x: -93.2, z: 184.2, r: 2.4 },
  ...TLANG_TREES.map((p) => ({ ...p, r: 1.6 })),
  ...TLANG_LANTERNS.map(([x, z]) => ({ x, z, r: 1.3 })),
]
/** Whether a tent can stand here, with room for its fire, and with the trail left free. */
export function campFits(at: Spot, camps: readonly Spot[]): boolean {
  if (at.z < RIDGE_Z + 2) return false
  const t = toTrail(at.x, at.z)
  if (t.d < CAMP.tentR + 1.1 || t.out > -CAMP.tentR) return false
  const f = fireOf(at)
  const p = pileOf(at)
  if (!onTlang(f.x, f.z, -0.7) || !onTlang(p.x, p.z, -0.3)) return false
  if (TAKEN.some((o) => Math.hypot(o.x - at.x, o.z - at.z) < o.r + CAMP.tentR - 0.4 || Math.hypot(o.x - f.x, o.z - f.z) < o.r)) return false
  return camps.every((c) => {
    const g = fireOf(c)
    return Math.hypot(c.x - at.x, c.z - at.z) >= CAMP.apart && Math.hypot(g.x - at.x, g.z - at.z) > 2.6 && Math.hypot(g.x - f.x, g.z - f.z) > 2.4 && Math.hypot(c.x - f.x, c.z - f.z) > 2.6
  })
}
/** The best place for a tent before somebody who looks towards `ry`, its door towards them, or null when there is none near. */
export function campSpot(x: number, z: number, ry: number, camps: readonly Spot[]): Spot | null {
  for (const far of [3.6, 2.6, 4.8, 6])
    for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.5, -2.5, 3.1])
      for (const face of [0, 0.7, -0.7, 1.5, -1.5]) {
        const a = ry + turn
        const at = { x: x + Math.sin(a) * far, z: z + Math.cos(a) * far, ry: a + Math.PI + face }
        if (campFits(at, camps)) return at
      }
  return null
}

/** Where twigs and branches can lie: beside the trail all the way up, and all over the camping ground. `n` is how many sticks they give. */
export const STICKS: { x: number; z: number; ry: number; n: 1 | 2 }[] = (() => {
  const out: { x: number; z: number; ry: number; n: 1 | 2 }[] = []
  for (let i = 0; i < 1500 && out.length < 72; i++) {
    const p = TRAIL[Math.floor(dice(i, 400) * TRAIL.length)]
    if (p.z < 90) continue
    const wide = p.half + (p.z > CREST.z0 ? 13 : 0)
    const off = p.z > CREST.z0 ? dice(i, 401) * (wide + p.half) - p.half : (dice(i, 401) * 2 - 1) * wide
    const [x, z] = [p.x + 0.906 * off, p.z - 0.424 * off]
    const t = toTrail(x, z)
    if (t.out > -0.5 || t.d < Math.min(1.5, t.half * 0.5) || TAKEN.some((o) => Math.hypot(o.x - x, o.z - z) < 1.4) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 3.2)) continue
    out.push({ x, z, ry: dice(i, 402) * 6.3, n: dice(i, 403) < 0.45 ? 2 : 1 })
  }
  return out
})()
