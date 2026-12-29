/**
 * Rider jobs (Rin, 2026-12-23): people sign up at Hnaruak and bring food from Thingpui Dawr and anything from the Store, or take
 * people somewhere on the back of their scooter. The server keeps every job, see apps/server/src/jobs.ts.
 */
import { CAFE_ITEMS, FIREWORK, FREE_ITEMS, STOCK, STORE_STOCK, THLENG, isDisabledItem, isFood, isStock, priceOf } from './items.ts'
import { isTent } from './camp.ts'
import { hill } from './park.ts'
import { RN, RN_LANES, RN_LAP, onRoad } from './ramhlun.ts'
import { paved } from './roads.ts'
import { WATER, deckAt, onRiverside } from './river.ts'
import { GLADE, TLANG, TRAIL, onTlang } from './tlang.ts'
import { BOOTHS, BOOTH_TENT, BOXES, CAFE, CATWALK, DISCS, GROUND, PLACES, PLOTS, type PlaceId, RAMP, STAGE, STALL_HALF, STEP, ZONE_NAMES, before, inArena, inWorld, plotFull, zoneAt } from './world.ts'

/** `food` is every delivery, also of things from the Store. */
export type JobKind = 'food' | 'ride'
/** Waiting for a rider, the rider on the way to pick up (the food or the passenger), and on the way to the end. */
export type JobStage = 'open' | 'pickup' | 'drop'
/** Something in an order: a dish, or anything the Store sells, by the name it has in `stock`, `owned` or the bag. */
export interface Dish { item: string; n: number }
export interface JobPoint { x: number; z: number; name: string }
/** What riders see of a job nobody has taken yet. `until` is when it gives up, on the server's clock. */
export interface JobOffer { id: number; kind: JobKind; name: string; dishes?: Dish[]; from: JobPoint; to: JobPoint; fare: number; /** What the fest adds for the rider at night, on top of the fare. */ bonus?: number; metres: number; until: number }
/** The job you are in, on either side of it. */
export interface MyJob extends JobOffer {
  role: 'customer' | 'rider'
  stage: JobStage
  /** The other person, once there is one. Their id is missing for a moment while they reconnect. */
  other?: { id: string; name: string }
  /** For the customer, how the rider is rated. */
  rating?: Rating
  /** For the customer, where the rider is; for the rider, where to go next. */
  at?: { x: number; z: number }
  /** How far the rider still has to go: to the end for food, to the next stop for a ride. */
  left?: number
  /** For the customer in a No Vehicle Zone: the entrance where they meet their rider. */
  meet?: JobPoint | null
}
/** What customers think of a rider: their stars on average, and how many gave any. */
export interface Rating { avg: number; n: number }
/** A trip the customer has not rated yet. */
export interface ToRate { id: number; kind: JobKind; name: string }
/** Your papers as a rider. `earned` and `today` count tips too, `tips` is how much of `earned` they are. */
export interface RiderCard { signed: boolean; duty: boolean; done: number; earned: number; tips: number; rating: Rating; today: number }
export const NO_CARD: RiderCard = { signed: false, duty: false, done: 0, earned: 0, tips: 0, rating: { avg: 0, n: 0 }, today: 0 }

/** What the Admin sees of Hnaruak: GET ?riders=<search>&days=&sort= on the game server. */
export const RIDER_SORTS = { trips: 'Most trips', earned: 'Most earned', low: 'Lowest rating', quits: 'Gave up most', new: 'Newest' } as const
export type RiderSort = keyof typeof RIDER_SORTS
export interface AdminRider {
  wallet: string; name: string; email: string | null; here: boolean; duty: boolean; signed: boolean; barred: boolean
  since: number; last: number | null
  /** Since they signed up. `quits` counts trips they gave back or did not make in time. */
  done: number; earned: number; tips: number; rating: Rating; quits: number
  /** In the days asked for. */
  trips: number; pay: number
}
export interface AdminTrip { id: number; kind: JobKind; what: string; customer: string; rider: string | null; fare: number; stage: JobStage; ts: number }
export interface RidersReport {
  days: number
  now: { duty: number; signed: number; trips: AdminTrip[] }
  /** `nobody` found no rider in time, `off` were called off or cut short. `wait` is the average time to find a rider in ms, 0 when unknown. */
  sum: { asked: number; food: number; ride: number; nobody: number; off: number; fares: number; /** Late night bonuses, which are new coins from the fest. */ bonus: number; tips: number; metres: number; wait: number; workers: number; rating: Rating }
  /** One entry for each day, oldest first, days without trips included. */
  daily: { day: number; food: number; ride: number; coins: number }[]
  /** Requests by hour of the day in India. */
  hours: number[]
  riders: AdminRider[]
  found: number
  /** The same customer and rider again and again, which can be friends passing coins. */
  pairs: { rider: string; customer: string; n: number; coins: number }[]
}
/** One rider's newest trips: GET ?rider=<wallet>. */
export interface RiderTrip { id: number; kind: JobKind; what: string; customer: string; fare: number; bonus: number; tip: number; stars: number; metres: number; ts: number }

export const JOBS = {
  /** A fare is this much, and `per100` more for every 100 metres of the way there. 40% up from 5 and 10 (Rin, 2026-12-24). */
  base: 7, per100: 14,
  /** Late at night the fest adds this share of the fare for the rider. Hours on the clock in India (Rin, 2026-12-24). */
  night: { from: 22, to: 5, extra: 0.5 },
  /** How long a request looks for a rider before the coins go back. */
  openMs: 3 * 60_000,
  /** The Store is closed up on the hill, so an order from there always arrives: after this long without any rider on duty, or after `openMs`, the Store sends somebody of its own. */
  helpMs: 60_000,
  /** How long a rider may take for one leg of a job. */
  legMs: 5 * 60_000,
  /** How long somebody who lost their connection keeps their place. */
  graceMs: 45_000,
  /** Close enough to pick up or hand over, in metres. */
  reach: 5,
  /** From here the customer hears that the rider is close by. */
  nearby: 28,
  /** Nobody covers ground faster than this, in metres a second. A leg done sooner waits for the clock. */
  fastest: 22,
  /** What a scooter really makes, round corners and through people. For saying how long it takes. */
  pace: 8,
  /** Things in one order. */
  portions: 10,
  /** Tips to choose from, one for each trip. */
  tips: [5, 10, 20, 50],
  /** How long a trip can still be rated. */
  rateMs: 24 * 3_600_000,
  /** How long a rider waits at the entrance of the No Vehicle Zone for a customer who does not come out. */
  waitMs: 2 * 60_000,
  /** Shortest ride worth asking for. */
  shortest: 15,
} as const

export const fareFor = (metres: number) => JOBS.base + Math.ceil((metres * JOBS.per100) / 100)
/** Whether the late night bonus is on. The hours may go past midnight. */
export function isLate(now: number): boolean {
  const { from, to } = JOBS.night
  const h = new Date(now + 5.5 * 3_600_000).getUTCHours()
  return from < to ? h >= from && h < to : h >= from || h < to
}
/** The bonus for a fare, in whole coins, rounded up. */
export const nightBonus = (fare: number) => Math.ceil(fare * JOBS.night.extra)
/** "10 PM to 5 AM". */
export const nightHours = () => [JOBS.night.from, JOBS.night.to].map((h) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`).join(' to ')
/** "4.8", or "New" for a rider nobody has rated. */
export const ratingText = (r: Rating) => (r.n ? r.avg.toFixed(1) : 'New')
export const isStars = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 1 && (x as number) <= 5
export const isTip = (x: unknown): x is number => x === 0 || (JOBS.tips as readonly unknown[]).includes(x)
/** What a thing costs in an order, 0 for what the Store hands out for free. Null for what no rider brings. */
export function goodPrice(key: unknown): number | null {
  if (typeof key !== 'string' || key === THLENG || isDisabledItem(key)) return null
  if (isStock(key)) return (CAFE_ITEMS as readonly string[]).includes(key) || (STORE_STOCK as readonly string[]).includes(key) ? STOCK[key].price : null
  return (FREE_ITEMS as readonly string[]).includes(key) ? 0 : (priceOf(key) ?? null)
}
/** Yours for good once you have it, so there is one of it in an order at most. */
export const isOnce = (key: string) => !isStock(key)
/** Up on the hill and at the river the Store is closed, and riders bring what one needs (Rin, 2026-12-26). */
export const storeShut = (x: number, z: number) => zoneAt(x, z) === 'tlang' || zoneAt(x, z) === 'river'
export const dishesCost = (d: Dish[]) => d.reduce((n, x) => n + (goodPrice(x.item) ?? 0) * x.n, 0)
/** Only what the cafe and the Store sell, in amounts one can carry. Null when nothing is left of it. */
export function cleanDishes(x: unknown): Dish[] | null {
  if (!Array.isArray(x)) return null
  const by = new Map<string, number>()
  for (const d of x.slice(0, 40) as Partial<Dish>[]) {
    if (!d || !d.item || goodPrice(d.item) === null || !Number.isInteger(d.n) || d.n! < 1) continue
    by.set(d.item, isOnce(d.item) || isTent(d.item) ? 1 : Math.min(FIREWORK.most, (by.get(d.item) ?? 0) + d.n!))
  }
  const out = [...by].map(([item, n]): Dish => ({ item, n }))
  return out.length && out.reduce((n, d) => n + d.n, 0) <= JOBS.portions ? out : null
}
/** "in under a minute", "in about 2 minutes" */
export function etaText(metres: number): string {
  const s = metres / JOBS.pace
  if (s < 50) return 'in under a minute'
  const m = Math.max(1, Math.round(s / 60))
  return `in about ${m} minute${m > 1 ? 's' : ''}`
}

/** Where the food is handed out. */
export const KITCHEN: JobPoint = { ...before(CAFE, BOOTH_TENT + 1.2), name: 'Thingpui Dawr' }
/** Where riders get what the Store sells. */
export const STORE_DOOR: JobPoint = { ...before(BOOTHS.find((b) => b.id === 'store')!, BOOTH_TENT + 1.2), name: 'Store' }
/** Where an order is picked up. With food in it that is Thingpui Dawr, and the Store next door sends its things over. */
export const pickupOf = (d: Dish[]) => (d.some((x) => isFood(x.item)) ? KITCHEN : STORE_DOOR)
/** A place a ride can go: one the fingerposts know, a tent in the corner row, `plot:4` for a stall or store, or `at:12.5,-40` for any spot on the map. */
export type RideTo = `place:${PlaceId}` | 'cafe' | `booth:${string}` | `plot:${number}` | `at:${number},${number}`
export function rideTo(key: unknown): JobPoint | null {
  if (typeof key !== 'string') return null
  if (key === 'cafe') return KITCHEN
  const [kind, id] = key.split(':')
  if (kind === 'place' && Object.hasOwn(PLACES, id)) { const p = PLACES[id as PlaceId]; return { x: p.x, z: p.z, name: p.name } }
  if (kind === 'booth') { const b = BOOTHS.find((b) => b.id === id); return b ? { ...before(b, BOOTH_TENT + 1.2), name: b.name } : null }
  if (kind === 'plot' && /^\d{1,2}$/.test(id)) { const p = PLOTS[Number(id)]; return p ? { ...before(p, STALL_HALF + 1.4), name: plotFull(Number(id)) } : null }
  if (kind === 'at' && /^-?\d{1,3}(\.\d{1,2})?,-?\d{1,3}(\.\d{1,2})?$/.test(id)) { const [x, z] = id.split(',').map(Number); return spotAt(x, z) }
  return null
}
let known: JobPoint[] | null = null
/** Every place with a name of its own. */
const places = () => (known ??= [...Object.keys(PLACES).map((id) => `place:${id}`), 'cafe', ...BOOTHS.map((b) => `booth:${b.id}`), ...PLOTS.map((_, n) => `plot:${n}`)].flatMap((k) => rideTo(k) ?? []))
/** What to call a spot: the place that is right there, one close by, or the part of the fest it is in. */
export function spotName(x: number, z: number): string {
  const far = (p: JobPoint) => Math.hypot(p.x - x, p.z - z)
  const p = places().reduce((a, b) => (far(b) < far(a) ? b : a))
  if (far(p) < 2) return p.name
  return far(p) < 10 ? `Near ${/^Stall|^Store \d/.test(p.name) ? p.name[0].toLowerCase() + p.name.slice(1) : p.name}` : ZONE_NAMES[zoneAt(x, z)]
}
/** Where a ride to a spot on the map ends: right there, or at the closest place a scooter gets to. Null outside the fest, in the arena, or too deep inside a building. */
export function spotAt(x: number, z: number): JobPoint | null {
  if (!inWorld(x, z) || inArena(z)) return null
  const place = places().find((p) => Math.hypot(p.x - x, p.z - z) < 1)
  if (place) return place
  const i = cellAt(x, z)
  const inside = i === Math.floor((z - Z0) / CELL) * W + Math.floor((x - X0) / CELL)
  const at = inside ? { x, z } : { x: cx(i), z: cz(i) }
  return Math.hypot(at.x - x, at.z - z) > 8 ? null : { ...at, name: spotName(at.x, at.z) }
}

// ---- Finding the way ----

const CELL = 1.25
const X0 = GROUND.x0
const Z0 = RN.z0
const W = Math.floor((GROUND.x1 - X0) / CELL)
const H = Math.floor((TLANG.z1 - Z0) / CELL)
/** How far from a wall somebody on a scooter keeps. */
const ROOM = 0.55
const cx = (i: number) => X0 + ((i % W) + 0.5) * CELL
const cz = (i: number) => Z0 + (Math.floor(i / W) + 0.5) * CELL

/** Going a metre off the paths is as bad as a detour of this many metres, so a way only leaves them to reach a spot that is not on one. */
const OFF = 100

let grid: Uint8Array | null = null
/** Something solid was put up or taken away, so the next way is found afresh. */
export const resetWays = () => { grid = null }
/** 1 on a path or road, 0 beside them. */
let road: Uint8Array
/** 0 where nobody can go, 1 next to something, 2 in the open. */
function ground(): Uint8Array {
  if (grid) return grid
  const g = new Uint8Array(W * H).fill(2)
  const wall = (x0: number, x1: number, z0: number, z1: number) => {
    const a = Math.max(0, Math.ceil((x0 - ROOM - X0) / CELL - 0.5)), b = Math.min(W - 1, Math.floor((x1 + ROOM - X0) / CELL - 0.5))
    const c = Math.max(0, Math.ceil((z0 - ROOM - Z0) / CELL - 0.5)), d = Math.min(H - 1, Math.floor((z1 + ROOM - Z0) / CELL - 0.5))
    for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) g[z * W + x] = 0
  }
  // South of the park there is only the trail up Sakawrhmuituai Tlang. Few cells are near it, so only those are looked at closely
  const near = new Uint8Array(W * H)
  for (const p of [...TRAIL, ...GLADE]) for (let dz = -p.half - CELL; dz <= p.half + CELL; dz += CELL) for (let dx = -p.half - CELL; dx <= p.half + CELL; dx += CELL) near[Math.floor((p.z + dz - Z0) / CELL) * W + Math.floor((p.x + dx - X0) / CELL)] = 1
  // And the riverside, but not the river
  const dry = (x: number, z: number) => onRiverside(x, z, -ROOM) && (deckAt(x, z) !== null || hill(x, z) > WATER - 0.6)
  for (let i = 0; i < W * H; i++) if (cz(i) > TLANG.z0 && !(near[i] && onTlang(cx(i), cz(i), -ROOM)) && !dry(cx(i), cz(i))) g[i] = 0
  for (const b of BOXES) {
    const h = hill((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)
    if (b.top - h <= STEP || (b.bottom ?? 0) - h > 1.6) continue
    // The stage and its runway can be stood on: only their edges are in the way, and the ramp leads up
    if (b.top === STAGE.h && b.z0 >= STAGE.back && b.z1 <= CATWALK.z1 && b.x0 === -b.x1) continue
    wall(b.x0, b.x1, b.z0, b.z1)
  }
  for (const s of [-1, 1]) {
    wall(s * STAGE.x, s * STAGE.x, STAGE.back, STAGE.front)
    wall(Math.min(s * CATWALK.x, s * STAGE.x), Math.max(s * CATWALK.x, s * STAGE.x), STAGE.front, STAGE.front)
    wall(s * CATWALK.x, s * CATWALK.x, CATWALK.z0, CATWALK.z1)
    wall(Math.min(s * RAMP.x, s * CATWALK.x), Math.max(s * RAMP.x, s * CATWALK.x), CATWALK.z1, CATWALK.z1)
    wall(s * RAMP.x, s * RAMP.x, RAMP.z0, RAMP.z1 - 1)
  }
  for (const d of DISCS) {
    const r = d.r + ROOM
    const [a, b] = [Math.max(0, Math.floor((d.x - r - X0) / CELL)), Math.min(W - 1, Math.floor((d.x + r - X0) / CELL))]
    for (let z = Math.max(0, Math.floor((d.z - r - Z0) / CELL)); z <= Math.min(H - 1, Math.floor((d.z + r - Z0) / CELL)); z++) {
      for (let i = z * W + a; i <= z * W + b; i++) if (Math.hypot(cx(i) - d.x, cz(i) - d.z) < r) g[i] = 0
    }
  }
  // Pockets nobody can walk to are as good as walls
  const seen = new Uint8Array(W * H)
  const at = (x: number, z: number) => Math.floor((z - Z0) / CELL) * W + Math.floor((x - X0) / CELL)
  const todo = [at(KITCHEN.x, KITCHEN.z)]
  seen[todo[0]] = 1
  while (todo.length) {
    const i = todo.pop()!
    for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < W * H && g[j] && !seen[j] && Math.abs((j % W) - (i % W)) < 2) { seen[j] = 1; todo.push(j) }
  }
  for (let i = 0; i < W * H; i++) if (!seen[i]) g[i] = 0
  const open = g.slice()
  for (let i = 0; i < W * H; i++) if (open[i] && [i - 1, i + 1, i - W, i + W].some((j) => !open[j])) g[i] = 1
  road = Uint8Array.from(g, (_, i) => (g[i] && (cz(i) > TLANG.z0 || paved(cx(i), cz(i))) ? 1 : 0))
  return (grid = g)
}
/** The cell somebody stands in, or the closest one that can be walked on. */
function cellAt(x: number, z: number): number {
  const g = ground()
  const px = Math.max(0, Math.min(W - 1, Math.floor((x - X0) / CELL)))
  const pz = Math.max(0, Math.min(H - 1, Math.floor((z - Z0) / CELL)))
  for (let r = 0; r < 40; r++) {
    let best = -1
    let d = Infinity
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue
      const i = (pz + b) * W + px + a
      if (px + a < 0 || px + a >= W || pz + b < 0 || pz + b >= H || !g[i]) continue
      const k = Math.hypot(cx(i) - x, cz(i) - z)
      if (k < d) { d = k; best = i }
    }
    if (best >= 0) return best
  }
  return pz * W + px
}
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const
/** The cell one step on, round the end of Ramhlun North when it is open there, or -1. Never past a corner. */
function step(g: Uint8Array, i: number, dx: number, dz: number): number {
  const z = Math.floor(i / W) + dz
  let x = (i % W) + dx
  if (z < 0 || z >= H) return -1
  if (x < 0 || x >= W) { if (dz || !onRoad(cz(i))) return -1; x = (x + W) % W }
  const j = z * W + x
  if (!g[j] || (dx && dz && (!g[i + dx] || !g[i + dz * W]))) return -1
  return j
}
/** How far it is from everywhere to one spot along the paths and roads, in metres, and what that way costs, which is how it was chosen. */
export interface Way { x: number; z: number; far: Float32Array; cost: Float32Array }
export function wayTo(x: number, z: number): Way {
  const g = ground()
  const far = new Float32Array(W * H).fill(Infinity)
  const cost = new Float32Array(W * H).fill(Infinity)
  // A bucket for every half metre keeps it quick enough for a phone
  const buckets: number[][] = []
  const put = (i: number, d: number, m: number) => { cost[i] = d; far[i] = m; (buckets[Math.floor(d * 2)] ??= []).push(i) }
  put(cellAt(x, z), 0, 0)
  for (let k = 0; k < buckets.length; k++) {
    const b = buckets[k]
    if (b) for (let n = 0; n < b.length; n++) {
      const i = b[n]
      if (Math.floor(cost[i] * 2) < k) continue
      for (const [dx, dz] of STEPS) {
        const j = step(g, i, dx, dz)
        if (j < 0) continue
        // Keeping to the middle looks better than scraping along the tents
        const m = (dx && dz ? Math.SQRT2 : 1) * CELL
        const d = cost[i] + m * (road[i] && road[j] ? 1 : OFF) * (g[j] === 1 ? 1.5 : 1)
        if (d < cost[j] - 1e-2) put(j, d, far[i] + m)
      }
    }
  }
  return { x, z, far, cost }
}
/** Metres left on the way from here, or as the crow flies where there is no way. */
export function metresOn(w: Way, x: number, z: number): number {
  const d = w.far[cellAt(x, z)]
  return Number.isFinite(d) ? Math.max(d, Math.min(d + 2, Math.hypot(w.x - x, w.z - z))) : Math.hypot(w.x - x, w.z - z)
}
/** Points to follow from here to the spot, first the next one. Past an end of Ramhlun North x simply goes on, a lap further. */
export function follow(w: Way, x: number, z: number, most = 400): { x: number; z: number }[] {
  const g = ground()
  const raw = [{ x, z }]
  let lap = 0
  let i = cellAt(x, z)
  for (let n = 0; n < most && w.cost[i] > 0 && Number.isFinite(w.cost[i]); n++) {
    let best = -1
    for (const [dx, dz] of STEPS) { const j = step(g, i, dx, dz); if (j >= 0 && w.cost[j] < w.cost[best < 0 ? i : best]) best = j }
    if (best < 0) break
    if (Math.abs(cx(best) - cx(i)) > RN_LAP / 2) lap += cx(best) < cx(i) ? 1 : -1
    i = best
    raw.push({ x: cx(i) + lap * RN_LAP, z: cz(i) })
  }
  // Leave out the corners of the grid wherever the way between is clear, and never cut across from one path to the next
  const clear = (a: { x: number; z: number }, b: { x: number; z: number }) => {
    const kind = road[cellAt(b.x, b.z)]
    const d = Math.hypot(b.x - a.x, b.z - a.z)
    for (let t = CELL / 2; t < d; t += CELL / 2) {
      const px = a.x + ((b.x - a.x) * t) / d
      const pz = a.z + ((b.z - a.z) * t) / d
      const c = Math.floor((px - X0) / CELL)
      const j = Math.floor((pz - Z0) / CELL) * W + ((c % W) + W) % W
      if (g[j] !== 2 || road[j] !== kind) return false
    }
    return true
  }
  const out: { x: number; z: number }[] = []
  for (let a = 0; a < raw.length - 1;) {
    let b = a + 1
    for (let k = Math.min(raw.length - 1, a + 24); k > b; k--) if (clear(raw[a], raw[k])) { b = k; break }
    out.push(raw[b])
    a = b
  }
  if (!out.length || Number.isFinite(w.far[i])) out.push({ x: w.x + lap * RN_LAP, z: w.z })
  return out
}
/** The way between two spots, in metres. */
export const routeMetres = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.round(metresOn(wayTo(b.x, b.z), a.x, a.z))
/** Up on Sakawrhmuituai Tlang, where nobody gets to while its gate is closed. */
export const upTlang = (z: number) => z > TLANG.z0
/** Where a rider can be sent: not into a match. */
export const reachable = (z: number) => !inArena(z)

// ---- The No Vehicle Zone (Rin, 2026-12-24) ----

/** In Ramhlun North, where nobody may ride while the Admin has the No Vehicle Zone on. */
export const inKawnchei = (z: number) => z < RN.z1 && !inArena(z)
/** Just outside its two entrances: here riders hand over the food, let people off and pick them up. */
export const KAWNCHEI_GATES: JobPoint[] = [
  { x: (RN_LANES[0].x0 + RN_LANES[0].x1) / 2, z: -16, name: 'Ramhlun North main entrance' },
  { x: 48, z: -16, name: 'Ramhlun North east entrance' },
]
/** The entrance to meet at for somebody in the zone, the closer one along the street, or null for everybody else. */
export function gateFor(p: { x: number; z: number }, zone: boolean): JobPoint | null {
  if (!zone || !inKawnchei(p.z)) return null
  const far = (g: JobPoint) => { const d = Math.abs(g.x - p.x); return Math.min(d, RN_LAP - d) }
  return KAWNCHEI_GATES.reduce((a, b) => (far(b) < far(a) ? b : a))
}
