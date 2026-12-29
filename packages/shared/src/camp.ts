/**
 * Camping on Sakawrhmuituai Tlang (Rin, 2026-12-26). A tent and a bonfire starter come from the Store. The fire
 * lives on twigs and branches that lie around the hill: people pick them up, stack them beside their tent and feed
 * them to the fire, and roast a whole chicken over it. The server keeps the camps, see camps.ts there.
 */
import { COFFEE, COFFEE_TABLE, type CoffeeSet } from './coffee.ts'
import { type Caught, BUCKETS, isBucket, type FishId } from './fishing.ts'
import { HIKE_BAG } from './items.ts'
import { dice } from './sky.ts'
import { hill } from './park.ts'
import type { Shelter } from './shelter.ts'
import { POT, type PotItem, isPot } from './zupui.ts'
import { BOULDERS, BRIDGE, FISH_STAND, JETTY, JETTY_SIGN, RIVER, RIVER_SIGN, RIVER_TREES, WATER, inValley, toRiverPath } from './river.ts'
import { CREST, GLADE, GLADE_LANTERNS, GLADE_SIGN, GLADE_TREES, RIDGE_Z, TLANG_BENCHES, TLANG_GROVE, TLANG_LADDER, TLANG_LANTERNS, TLANG_MAST, TLANG_POLE, TLANG_SHELTER, TLANG_TREES, TRAIL, onTlang, toGlade, toTrail } from './tlang.ts'

const MIN = 60_000
export const CAMP = {
  /** Tents on the hill at once, and by the river, see `campArea`. And the room between two of them. */
  most: 40, riverMost: 60, apart: 2.9,
  /** How near one has to be to do anything there. */
  reach: 3,
  /** The ring of stones round the fire is solid, like the tent. */
  fireR: 0.6,
  /** What the starter alone burns, what each stick adds, and the longest a fire can have before it (Rin, 2026-12-27: an hour and a half). */
  startMs: 10 * MIN, stickMs: 4 * MIN, fireMs: 90 * MIN,
  /** Sticks one can carry, also with a hiking bag, and stack beside the tent. */
  carry: 12, carryHiking: 30, stack: 40,
  /** A kettle takes this long to boil, and holds so many cups. */
  boilMs: 1.5 * MIN, cups: 4,
  /** Over the flames a chicken takes this long to be done, and this much longer to burn. */
  cookMs: 2 * MIN, burntMs: 2 * MIN,
  /**
   * Whoever does not check on their camp for this long loses their place (Rin, 2026-12-26; 12 hours instead of 24 since
   * 2026-12-28): the tent and all they set up go back into their bag. Coming this near counts as checking.
   */
  checkMs: 12 * 60 * MIN, checkR: 7,
  /** When the hill, or the riverside, is full, the camp there nobody checked the longest makes room, but none that was checked within this time. */
  roomMs: 6 * 60 * MIN,
  /** Chairs, and lanterns, one can have standing around, also with a hiking bag, and all of them on the hill, or by the river. */
  gearEach: 4, gearHiking: 10, gearMost: 200,
  /** People one can let into a tent. */
  guests: 30,
  /** How soon new sticks lie where some were picked up. */
  regrowMs: 75_000,
} as const

/** How many can sleep in a tent. */
export type Sleepers = 1 | 2 | 4
export type TentItem = 'tent' | 'tent2' | 'tent4'
/**
 * The three tents (Rin, 2026-12-26): half as wide and as long as they are, how high, and the height of their upright
 * walls. `r` is the room they take up. `beds` says where each sleeping mat lies, across the tent. The first is the owner's.
 */
export const TENTS: Record<Sleepers, { item: TentItem; w: number; l: number; h: number; wall: number; r: number; beds: number[] }> = {
  1: { item: 'tent', w: 0.78, l: 1.25, h: 1.25, wall: 0.04, r: 1.1, beds: [0] },
  2: { item: 'tent2', w: 1.25, l: 1.3, h: 1.65, wall: 0.04, r: 1.35, beds: [-0.46, 0.46] },
  4: { item: 'tent4', w: 2.05, l: 1.4, h: 2.25, wall: 0.85, r: 2, beds: [-0.5, 0.5, -1.48, 1.48] },
}
export const SLEEPERS = [1, 2, 4] as const satisfies readonly Sleepers[]
export const sleepersOf = (item: unknown): Sleepers | undefined => SLEEPERS.find((n) => TENTS[n].item === item)
/** Each player has one tent of each size at most, in the bag or standing (Rin, 2026-12-27). */
export const isTent = (item: unknown): item is TentItem => sleepersOf(item) !== undefined

/** What makes a tent cosy (Rin, 2026-12-27): one of each decoration, and a sleeping bag for every mat. */
export const TENT_DECO = ['fairyLights', 'bunting', 'tentStar', 'puanThrow', 'doorRug', 'flowerPots'] as const
export type TentDeco = (typeof TENT_DECO)[number]
export type TentThing = TentDeco | 'sleepingBag'
export const isTentThing = (x: unknown): x is TentThing => x === 'sleepingBag' || (TENT_DECO as readonly unknown[]).includes(x)
/** Whether there is room for one more of these. */
export const decoFits = (c: Pick<Camp, 'size' | 'deco' | 'bags'>, item: TentThing) => (item === 'sleepingBag' ? c.bags < TENTS[c.size].beds.length : !c.deco.includes(item))

/** What roasts over a fire: a chicken, or the fish it says. */
export interface Chicken { fish?: { fish: FishId; kg: number }; /** Whose it is, as in PlayerInfo.tag. */ by: string; /** Time over the flames until `at`, from when it roasts on for as long as the fire burns. */ had: number; at: number }
/** A kettle at the fire, `had` and `at` as in Chicken. `cups` are left in it, 0 once it is empty. */
export interface Kettle { by: string; had: number; at: number; cups: number }
export interface Camp {
  id: number
  /** Whose it is, as in PlayerInfo.tag, and their name. */
  by: string
  name: string
  size: Sleepers
  x: number; z: number
  /** The way its door faces. */
  ry: number
  /** Sticks beside the tent. */
  wood: number
  /** When the bonfire goes out, or went out. 0 before one was lit. */
  ends: number
  chicken: Chicken | null
  kettle: Kettle | null
  /** Its flaps are down: nobody new can ask to come in. */
  shut: boolean
  /** Who may lie down in it besides its owner, as in PlayerInfo.tag. The owner said yes to each (Rin, 2026-12-26). */
  guests: { tag: string; name: string }[]
  /** Its decorations, and how many mats have a sleeping bag, from the first one on. */
  deco: TentDeco[]
  bags: number
  /** When its owner last checked on it. */
  seen: number
  /** Built by hand rather than a tent out of the bag, see shelter.ts. */
  shelter?: Shelter
}
export const GEAR_KINDS = ['campChair', 'lantern', 'bucket', 'bigBucket', 'zupui5', 'zupui10', 'coffeeTable'] as const
export type GearKind = (typeof GEAR_KINDS)[number]
export const isGear = (x: unknown): x is GearKind => (GEAR_KINDS as readonly unknown[]).includes(x)
/** A camping chair, a lantern, a fish bucket, a pot of Zupui or a coffee table that stands on the hill or by the river. Anybody may sit on the chairs, and look into the buckets (Rin, 2026-12-27). */
export interface Gear { id: number; kind: GearKind; /** Whose it is, as in PlayerInfo.tag, and their name. */ by: string; name: string; x: number; z: number; /** The way a chair faces. */ ry: number; /** What swims in a bucket, the first caught first. */ fish?: InBucket[]; /** Cups left in a pot, and who may drink from it besides its owner, as in PlayerInfo.tag. */ cups?: number; guests?: { tag: string; name: string }[]; /** What stands on a coffee table. */ coffee?: CoffeeSet }
export type Pot = Gear & { kind: PotItem; cups: number; guests: { tag: string; name: string }[] }
export const isPotGear = (g: Gear): g is Pot => isPot(g.kind)
export type Table = Gear & { kind: typeof COFFEE_TABLE; coffee: CoffeeSet }
export const isTable = (g: Gear): g is Table => g.kind === COFFEE_TABLE
export type InBucket = Pick<Caught, 'id' | 'fish' | 'kg'>
type Spot = { size: Sleepers; x: number; z: number; ry: number }
/** A place in a tent's own frame: `across`, to the left of whoever looks out of the door, and `ahead` of it. */
export const inTent = (c: Spot, across: number, ahead: number) => ({ x: c.x + Math.cos(c.ry) * across + Math.sin(c.ry) * ahead, z: c.z - Math.sin(c.ry) * across + Math.cos(c.ry) * ahead })
export const fireOf = (c: Spot) => inTent(c, 0, TENTS[c.size].l + 1.4)
export const pileOf = (c: Spot) => inTent(c, TENTS[c.size].w + 0.7, 0)
/** Where the feet of whoever sleeps on this mat are. Their head is at the back. */
export const bedOf = (c: Spot, bed: number) => inTent(c, TENTS[c.size].beds[bed], TENTS[c.size].l - 0.42)
export const burning = (c: Pick<Camp, 'ends'>, now: number) => c.ends > now
/** Sticks one can carry, and chairs, or lanterns, one can have standing, by what they own. */
export const carryOf = (owned: readonly string[]) => (owned.includes(HIKE_BAG) ? CAMP.carryHiking : CAMP.carry)
export const gearOf = (owned: readonly string[], kind: GearKind) => (isBucket(kind) ? BUCKETS[kind].most : isPot(kind) ? POT.each : kind === COFFEE_TABLE ? COFFEE.tables : owned.includes(HIKE_BAG) ? CAMP.gearHiking : CAMP.gearEach)
const heated = (x: { had: number; at: number }, ends: number, now: number) => x.had + Math.max(0, Math.min(now, ends) - x.at)
/** How long the kettle has been heating, and whether there is tea in it to pour. */
export const boiled = (c: Pick<Camp, 'ends' | 'kettle'>, now: number) => (c.kettle ? heated(c.kettle, c.ends, now) : 0)
export const teaReady = (c: Pick<Camp, 'ends' | 'kettle'>, now: number) => !!c.kettle?.cups && boiled(c, now) >= CAMP.boilMs
/** How long the chicken has been over the flames. */
export const roasted = (c: Pick<Camp, 'ends' | 'chicken'>, now: number) => (c.chicken ? heated(c.chicken, c.ends, now) : 0)
export type Roast = 'raw' | 'done' | 'burnt'
export const roastOf = (ms: number): Roast => (ms < CAMP.cookMs ? 'raw' : ms < CAMP.cookMs + CAMP.burntMs ? 'done' : 'burnt')
/** Sticks the fire still has room for. */
export const roomFor = (c: Pick<Camp, 'ends'>, now: number) => (burning(c, now) ? Math.max(0, Math.floor((CAMP.fireMs - (c.ends - now)) / CAMP.stickMs)) : 0)

const TAKEN: { x: number; z: number; r: number }[] = [
  ...TLANG_BENCHES.map((b) => ({ x: b.x, z: b.z, r: 1.9 })),
  { ...TLANG_POLE, r: 2.6 }, { ...TLANG_LADDER, r: 2.6 }, { ...TLANG_MAST, r: 2.4 }, { ...TLANG_SHELTER, r: 3.6 },
  // The sign on the top
  { x: -93.2, z: 184.2, r: 2.4 },
  ...TLANG_TREES.map((p) => ({ ...p, r: 1.6 })), ...[...TLANG_GROVE, ...GLADE_TREES].map((p) => ({ ...p, r: 1.2 })),
  ...[...TLANG_LANTERNS, ...GLADE_LANTERNS].map(([x, z]) => ({ x, z, r: 1.3 })), { ...GLADE_SIGN, r: 1.8 },
  // At the river
  ...BOULDERS.map((b) => ({ x: b.x, z: b.z, r: b.r + 0.5 })), ...RIVER_TREES.map((p) => ({ ...p, r: 1.2 })), { ...RIVER_SIGN, r: 1.6 }, { ...JETTY_SIGN, r: 1.8 }, { x: FISH_STAND.x, z: FISH_STAND.z, r: 3 },
  { x: JETTY.x0, z: JETTY.z, r: 2.6 }, { x: BRIDGE.ax, z: BRIDGE.az, r: 2.6 }, { x: BRIDGE.bx, z: BRIDGE.bz, r: 2.6 },
]
/** Clear of benches, trees, signs and all else that stands there. */
export const clearOfThings = (x: number, z: number, r: number) => TAKEN.every((o) => Math.hypot(o.x - x, o.z - z) >= Math.max(r, o.r))
/** Dry ground by the river, with the way down left free. */
const onBank = (x: number, z: number, slack: number) => inValley(x, z, slack) && hill(x, z) > WATER + 0.22 && toRiverPath(x, z).out > 0.4
/** The hill and the riverside have room for so many each: one that is full leaves the other open (Rin, 2026-12-27). */
export const campArea = (p: { x: number; z: number }) => (inValley(p.x, p.z) ? 'river' : 'hill')
export const AREA_NAMES = { hill: 'The hill', river: 'The riverside' } as const
export const AREA_MOST = { hill: CAMP.most, river: CAMP.riverMost } as const
/** Clear of a tent, its fire and its firewood. */
const besideCamp = (c: Spot, x: number, z: number, more = 0) => {
  const [f, p] = [fireOf(c), pileOf(c)]
  return Math.hypot(c.x - x, c.z - z) > TENTS[c.size].r + 0.25 + more && Math.hypot(f.x - x, f.z - z) > 1.2 + more && Math.hypot(p.x - x, p.z - z) > 0.8 + more
}
/** Whether a tent can stand here, with room for its fire, and with the trail left free. */
export function campFits(at: Spot, camps: readonly Spot[], gear: readonly { x: number; z: number }[] = []): boolean {
  const t = toTrail(at.x, at.z)
  const { r } = TENTS[at.size]
  // On the peak and the meadow before it, or on the camp site halfway up. The way there is too narrow
  // Or by the river
  const bank = inValley(at.x, at.z)
  if (bank ? !onBank(at.x, at.z, -r) : t.d < r + 1.1 || (at.z < RIDGE_Z + 2 ? toGlade(at.x, at.z).out : t.out) > -r) return false
  const f = fireOf(at)
  const p = pileOf(at)
  if (bank ? !onBank(f.x, f.z, -0.7) || !onBank(p.x, p.z, -0.3) : !onTlang(f.x, f.z, -0.7) || !onTlang(p.x, p.z, -0.3)) return false
  if (TAKEN.some((o) => Math.hypot(o.x - at.x, o.z - at.z) < o.r + r - 0.4 || Math.hypot(o.x - f.x, o.z - f.z) < o.r)) return false
  if (!gear.every((g) => besideCamp(at, g.x, g.z))) return false
  return camps.every((c) => {
    const g = fireOf(c)
    const q = TENTS[c.size].r
    return Math.hypot(c.x - at.x, c.z - at.z) >= r + q + CAMP.apart && Math.hypot(g.x - at.x, g.z - at.z) > r + 1.45 && Math.hypot(g.x - f.x, g.z - f.z) > 2.4 && Math.hypot(c.x - f.x, c.z - f.z) > q + 1.45
  })
}
/** Whether a chair, a lantern or a table can stand here: beside the trail, and clear of tents, fires and each other. */
export function gearFits(kind: GearKind, x: number, z: number, camps: readonly Spot[], gear: readonly Pick<Gear, 'kind' | 'x' | 'z'>[]): boolean {
  if (!onBank(x, z, -0.4) && (!onTlang(x, z, -0.4) || toTrail(x, z).d < 0.9)) return false
  if (TAKEN.some((o) => Math.hypot(o.x - x, o.z - z) < o.r * 0.55)) return false
  const wide = kind === COFFEE_TABLE
  if (gear.some((g) => Math.hypot(g.x - x, g.z - z) < (wide || g.kind === COFFEE_TABLE ? 0.8 : kind === 'campChair' && g.kind === 'campChair' ? 0.85 : 0.5))) return false
  return camps.every((c) => besideCamp(c, x, z, wide ? 0.25 : 0))
}
/** The best place for a tent before somebody who looks towards `ry`, its door towards them, or null when there is none near. */
export function campSpot(size: Sleepers, x: number, z: number, ry: number, camps: readonly Spot[], gear: readonly { x: number; z: number }[] = []): Spot | null {
  for (const far of [3.6, 2.6, 4.8, 6, 7.4, 8.6])
    for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.5, -2.5, 3.1])
      for (const face of [0, 0.7, -0.7, 1.5, -1.5]) {
        const a = ry + turn
        const at = { size, x: x + Math.sin(a) * far, z: z + Math.cos(a) * far, ry: a + Math.PI + face }
        if (campFits(at, camps, gear)) return at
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
  const more = out.length + 9
  for (let i = 0; i < 400 && out.length < more; i++) {
    const p = GLADE[Math.floor(dice(i, 410) * GLADE.length)]
    const [a, r] = [dice(i, 411) * 6.3, dice(i, 412) * p.half]
    const [x, z] = [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r]
    if (toGlade(x, z).out > -0.6 || toTrail(x, z).out < 0.5 || TAKEN.some((o) => Math.hypot(o.x - x, o.z - z) < 1.4) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 3.2)) continue
    out.push({ x, z, ry: dice(i, 413) * 6.3, n: dice(i, 414) < 0.45 ? 2 : 1 })
  }
  // More of them, mostly branches (Rin, 2026-12-27). Behind the others, as a place in this list is what goes over the wire
  const all = out.length + 70
  for (let i = 0; i < 4000 && out.length < all; i++) {
    const glade = i % 7 === 0
    const p = glade ? GLADE[Math.floor(dice(i, 420) * GLADE.length)] : TRAIL[Math.floor(dice(i, 420) * TRAIL.length)]
    if (p.z < 90) continue
    const top = !glade && p.z > CREST.z0
    const [a, r] = [dice(i, 421) * 6.3, dice(i, 422) * p.half]
    const off = top ? dice(i, 421) * (2 * p.half + 13) - p.half : (dice(i, 421) * 2 - 1) * p.half
    const [x, z] = glade ? [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r] : [p.x + 0.906 * off, p.z - 0.424 * off]
    const t = toTrail(x, z)
    if (glade ? toGlade(x, z).out > -0.6 || t.out < 0.5 : t.out > -0.5 || t.d < Math.min(1.5, t.half * 0.5)) continue
    if (TAKEN.some((o) => Math.hypot(o.x - x, o.z - z) < 1.4) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 2.2)) continue
    out.push({ x, z, ry: dice(i, 423) * 6.3, n: dice(i, 424) < 0.7 ? 2 : 1 })
  }
  // Driftwood and branches by the river (Rin, 2026-12-27), behind all the others for the same reason
  const river = out.length + 36
  for (let i = 0; i < 4000 && out.length < river; i++) {
    const [x, z] = [RIVER.x0 + dice(i, 430) * (RIVER.x1 - RIVER.x0), RIVER.z0 + dice(i, 431) * (RIVER.z1 - RIVER.z0)]
    if (!onBank(x, z, -0.8) || TAKEN.some((o) => Math.hypot(o.x - x, o.z - z) < Math.max(1.4, o.r)) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 4)) continue
    out.push({ x, z, ry: dice(i, 432) * 6.3, n: dice(i, 433) < 0.6 ? 2 : 1 })
  }
  return out
})()
