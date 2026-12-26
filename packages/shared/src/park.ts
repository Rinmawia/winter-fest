/**
 * The park and the carnival, west of the festival ground, from the extended plan. The festival ends at
 * x = -58, the park runs to x = -104 and the carnival to x = -156. Everything here is laid out in
 * metres like world.ts, and the rides run on server time, so everybody sees the same cabin at the
 * same height.
 */
import { tlangGround } from './tlang.ts'
import type { Rect } from './world.ts'

export const PARK: Rect = { x0: -104, x1: -58, z0: -8.5, z1: 81 }
/**
 * The land rises gently through the park, so the carnival sits on a rise that the festival can see.
 * At the fest height only depends on x: flat in the festival, a smooth climb across the park, flat again on
 * top. South of it is Sakawrhmuituai Tlang, so whatever can be there needs `z` as well, see tlang.ts.
 */
export const HILL = 4
const RISE = { from: -62, to: -100 }
export function hill(x: number, z = 0): number {
  return z > PARK.z1 + 1 || x < -186 || x > 100 ? tlangGround(x, z, slope(x)) : slope(x)
}
function slope(x: number): number {
  if (x >= RISE.from) return 0
  if (x <= RISE.to) return HILL
  const t = (RISE.from - x) / (RISE.from - RISE.to)
  return HILL * t * t * (3 - 2 * t)
}
export const CARNIVAL: Rect = { x0: -156, x1: -104, z0: -8.5, z1: 81 }
/** Openings in the hedge between the festival and the park, and between the park and the carnival. */
export const GATES = { fest: [[53.5, 58.5], [75.5, 80.5]], carnival: [[1, 7], [47.5, 53.5]] } as const

type XZ = [number, number]
/** Round open spaces in the wood. The biggest one has the open gym. */
export const CLEARINGS = [
  { x: -90, z: 10, r: 7 },
  { x: -82, z: 41, r: 9.5 },
  { x: -74, z: 69.5, r: 11 },
  { x: -68.5, z: 7, r: 4 },
] as const
/** Bonfires in the park (Rin, 2026-12-24): in the bench clearing, the small one near the hedge, and beside the zip tower. */
export const BONFIRES = [
  { x: -90, z: 10 },
  { x: -68.5, z: 7.4 },
  { x: -78, z: 65.5 },
] as const
/** Walking paths, as lines through these points. */
export const PATHS: XZ[][] = [
  [[-58, 56], [-64, 55], [-72, 50], [-78, 45]],
  [[-86, 45], [-94, 49], [-104, 50.5]],
  [[-82, 31.5], [-85, 24], [-88, 17]],
  [[-96, 8], [-104, 4]],
  [[-83, 10], [-76, 8], [-72.5, 7]],
  [[-58, 78], [-63, 76], [-68, 73]],
  [[-74, 62], [-77, 55], [-80, 50.5]],
  [[-80, 76.5], [-86, 79], [-92, 81]],
  [[-65, 7], [-60, 9], [-58, 12]],
]
export const PATH_W = 2.4

/** Distance from a point to the nearest path. */
export function toPath(x: number, z: number): number {
  let d = Infinity
  for (const line of PATHS)
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1]
      const [bx, bz] = line[i]
      const vx = bx - ax
      const vz = bz - az
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)))
      d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t))
    }
  return d
}

/** The same every time, so everybody's wood looks alike. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** 0 pine, 1 round snowy tree, 2 birch, 3 bare tree wrapped in fairy lights. */
export interface ParkTree { x: number; z: number; h: number; kind: 0 | 1 | 2 | 3 }
/** An open wood around the paths and clearings: mostly low round trees and birches, a few pines, and lit trees along the paths. Low enough to see the carnival over. */
/**
 * The zip line, from the plan: a tower in the middle of the park's south clearing, where the fountain was, with two cables over the
 * festival and the stage to landing towers in the back yard behind it. `y` is the cable's height at
 * each end. Riders hang about two metres below it, and positions only pack heights up to 29.6.
 */
export const ZIP = {
  x: -74, z: 69.5, y: 31, half: 1.6,
  lines: [
    { name: 'the stage', x: 7.7, z: -16.4, y: 20, exit: { x: 7.7, z: -12.6 } },
    { name: 'the cosmos fields', x: 53, z: -16.4, y: 20, exit: { x: 49.6, z: -16.4 } },
  ],
  /** Seconds in a tower's glass elevator, up or down, and metres a second down the cable at the fastest. */
  up: 7, speed: 15,
} as const
/** Where a zip line rider is, `t` seconds after boarding, or null once they are down. */
export function zipAt(line: number, t: number): { x: number; y: number; z: number; ry: number; moving: boolean } | null {
  const l = ZIP.lines[line]
  const len = Math.hypot(l.x - ZIP.x, l.z - ZIP.z, l.y - ZIP.y)
  const ride = len / ZIP.speed + 1.2
  const ry = Math.atan2(l.x - ZIP.x, l.z - ZIP.z)
  const hang = 2.05
  if (t < ZIP.up) {
    // Up the park tower in its elevator
    const k = t / ZIP.up
    return { x: ZIP.x, y: hill(ZIP.x) + (ZIP.y - hang - hill(ZIP.x)) * k * k * (3 - 2 * k), z: ZIP.z, ry, moving: false }
  }
  t -= ZIP.up
  if (t < ride) {
    // Slow off the platform, fast over the stage, then a soft brake before the landing tower
    const u = t / ride
    const k = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)
    const sag = Math.sin(k * Math.PI) * 1.6
    return { x: ZIP.x + (l.x - ZIP.x) * k, y: ZIP.y + (l.y - ZIP.y) * k - sag - hang, z: ZIP.z + (l.z - ZIP.z) * k, ry, moving: true }
  }
  t -= ride
  if (t < ZIP.up) {
    // Down the landing tower in its elevator
    const k = t / ZIP.up
    return { x: l.x, y: (l.y - hang) * (1 - k * k * (3 - 2 * k)), z: l.z, ry, moving: false }
  }
  return null
}

export const PARK_TREES: ParkTree[] = (() => {
  const r = rng(41)
  const out: ParkTree[] = []
  for (let x = PARK.x0 + 2; x < PARK.x1 - 1.5; x += 3.1)
    for (let z = PARK.z0 + 1.5; z < PARK.z1 - 1; z += 3.1) {
      const tx = x + (r() - 0.5) * 2.4
      const tz = z + (r() - 0.5) * 2.4
      const free = toPath(tx, tz) > PATH_W / 2 + 1.1 && CLEARINGS.every((c) => Math.hypot(tx - c.x, tz - c.z) > c.r + 1.2)
      // Room to walk in from either gate
      const gate = [...GATES.fest.map(([a, b]) => [PARK.x1, (a + b) / 2]), ...GATES.carnival.map(([a, b]) => [PARK.x0, (a + b) / 2])].some(([gx, gz]) => Math.hypot(tx - gx, tz - gz) < 5)
      if (!free || gate || r() > 0.52) continue
      const k = r()
      const near = toPath(tx, tz) < PATH_W / 2 + 2.6
      const kind = near && k < 0.4 ? 3 : k < 0.18 ? 0 : k < 0.62 ? 1 : 2
      out.push({ x: tx, z: tz, h: kind === 0 ? 5 + r() * 3.5 : kind === 3 ? 3.2 + r() * 1.3 : 3.6 + r() * 2.6, kind })
    }
  // Room round the zip line tower, and under its cables as they leave
  return out.filter((t) => Math.hypot(t.x - ZIP.x, t.z - ZIP.z) > ZIP.half + 2.6)
})()
export const TRUNK_R = 0.4

/** `ry` faces the way you look while sitting. `y` is how high the floor under it stands above the ground, and `rn` marks the ones in Ramhlun North, which are not drawn as park benches. */
export interface SeatSpot { x: number; z: number; ry: number; y?: number; rn?: boolean; /** On Sakawrhmuituai Tlang, with a bench of its own look. */ tlang?: boolean; /** Room for one, or for two who hold hands. */ one?: boolean; /** At a table of Krismas Ruai, only there on its day, see ruai.ts. */ ruai?: boolean }
export const PARK_BENCHES: SeatSpot[] = [
  { x: -90, z: 4.6, ry: 0 }, { x: -95.4, z: 10, ry: Math.PI / 2 }, { x: -84.6, z: 10, ry: -Math.PI / 2 },
  { x: -74, z: 63.6, ry: 0 }, { x: -68.2, z: 69.5, ry: -Math.PI / 2 }, { x: -79.8, z: 69.5, ry: Math.PI / 2 }, { x: -74, z: 75.4, ry: Math.PI },
  { x: -68.5, z: 3.8, ry: 0 },
  { x: -66, z: 57.6, ry: Math.PI * 0.85 },
]
export type GymKind = 'bar' | 'weights' | 'mat'
/** The open gym in the big clearing. */
export const GYM: { kind: GymKind; x: number; z: number; ry: number }[] = [
  { kind: 'bar', x: -86.5, z: 37.5, ry: Math.PI / 4 }, { kind: 'bar', x: -77.5, z: 37.5, ry: -Math.PI / 4 },
  { kind: 'weights', x: -87.5, z: 44, ry: Math.PI / 2 }, { kind: 'weights', x: -76.5, z: 44, ry: -Math.PI / 2 },
  { kind: 'mat', x: -82, z: 46.5, ry: Math.PI }, { kind: 'mat', x: -82, z: 35, ry: 0 },
]

/** Carnival games along the top of the carnival, open to the south. Index matches CARNIVAL_GAMES. */
export const GAME_BOOTHS = [-146, -135, -124, -113].map((x) => ({ x, z: -3.6, ry: 0 }))
export const CARNIVAL_GAMES = [
  { id: 'rings', name: 'Ring Toss', blurb: 'Flick rings over the bottle necks. Mind the wind.', color: '#ff5d8f' },
  { id: 'ducks', name: 'Duck Shoot', blurb: 'Three lanes of ducks. Gold ones count triple, spare the penguins.', color: '#ffd166' },
  { id: 'darts', name: 'Balloon Pop', blurb: 'Hold your breath to steady the aim. Star balloons pop their neighbours.', color: '#5fd3ff' },
  { id: 'strike', name: 'High Striker', blurb: 'A clean hit and fast taps ring the bell.', color: '#ff8f3d' },
] as const
export type CarnivalGame = (typeof CARNIVAL_GAMES)[number]['id']
export const BOOTH_HALF = { x: 3.6, z: 2.6 }

/** Two counters in one building: pets on the north side, things for two on the south side. */
export const SHOPS = { x0: -124.5, x1: -107, z0: 7, z1: 20.5 }
export const SHOP_COUNTERS = [{ id: 'pets', name: 'Pet shop', x: -126.6, z: 10.2 }, { id: 'couple', name: 'Couple store', x: -126.6, z: 17.2 }] as const

/**
 * The wheel turns in the north-south plane, round an axle that runs east to west. `w` is half the gap
 * between its two rims, where the cabins hang; `seat` is how far below its pin a cabin's bench is.
 */
export const FERRIS = { x: -144, z: 27, y: 15.8, r: 12, w: 1.7, seat: 2.92, cabins: 12, periodMs: 100_000, board: { x: -140.6, z: 27 } }
/** Where a cabin hangs from, `k` turns after server time 0. */
export function ferrisCabin(i: number, now: number): [number, number, number] {
  const a = ((now % FERRIS.periodMs) / FERRIS.periodMs) * Math.PI * 2 + (i / FERRIS.cabins) * Math.PI * 2
  return [FERRIS.x, FERRIS.y + Math.sin(a) * FERRIS.r, FERRIS.z + Math.cos(a) * FERRIS.r]
}
/** The cabin nearest the bottom, and how far it still is from there in ms (negative once it passed). */
export function ferrisNext(now: number): { i: number; ms: number } {
  const step = FERRIS.periodMs / FERRIS.cabins
  // Cabin i is at the bottom when its angle is 3/4 of a turn
  const phase = (((now % FERRIS.periodMs) / FERRIS.periodMs) * FERRIS.cabins) % FERRIS.cabins
  let best = { i: 0, ms: Infinity }
  for (let i = 0; i < FERRIS.cabins; i++) {
    let d = (((FERRIS.cabins * 0.75 - i - phase) % FERRIS.cabins) + FERRIS.cabins) % FERRIS.cabins
    if (d > FERRIS.cabins / 2) d -= FERRIS.cabins
    if (Math.abs(d * step) < Math.abs(best.ms)) best = { i, ms: d * step }
  }
  return best
}

/** The roller coaster: a closed loop through these points (x, y, z), starting at the station. */
const TRACK_PTS: [number, number, number][] = [
  // Station, then the chain lift up to the first hill
  [-136, 1, 55.6], [-124, 1, 55.6], [-116.5, 4, 56.4], [-110, 15, 59.6],
  // Over the top and the big drop, a camelback and a bunny hop
  [-108.6, 15.4, 63.4], [-110.2, 2.2, 70.2], [-114.5, 1.3, 75], [-120.5, 10.5, 77.6], [-127, 2.2, 77.2], [-132, 6.5, 75], [-137, 1.8, 72.4],
  // A helix that winds down round itself, then home
  [-141, 7.2, 66.2], [-145, 6.6, 62.2], [-150, 5.6, 63.6], [-151.4, 4.6, 68.6], [-148.2, 3.6, 73.2], [-143, 3, 72.6], [-141.6, 2.4, 67.8], [-145.2, 1.9, 63.2], [-149.6, 1.4, 58.8], [-143, 1, 55.6],
]
/** The coaster's physics: gravity, rolling friction, air drag per metre, the lift chain's speed, how hard it pulls away and brakes, and the crawl into the station. */
const PHYSICS = { g: 9.8, roll: 0.012, drag: 0.0022, chain: 3.6, launch: 1.4, brake: 3.2, crawl: 1.4 }
export const COASTER = { carGap: 2.7, cars: 3, dwellMs: 16_000, station: { x: -130, z: 53.6 }, seat: 0.38, lift: [1, 3] as const }
function catmull(p: [number, number, number][], t: number): [number, number, number] {
  const n = p.length
  const f = ((t % 1) + 1) % 1 * n
  const i = Math.floor(f)
  const u = f - i
  const P = (k: number) => p[(i + k + n) % n]
  const out: [number, number, number] = [0, 0, 0]
  for (let d = 0; d < 3; d++) {
    const a = P(-1)[d], b = P(0)[d], c = P(1)[d], e = P(2)[d]
    out[d] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - e) * u * u + (3 * b - a - 3 * c + e) * u * u * u)
  }
  return out
}
/** The track in short steps, with how far along it each is and when the front car gets there. */
export const TRACK = (() => {
  const N = 900
  const pts = Array.from({ length: N }, (_, i) => catmull(TRACK_PTS, i / N))
  const s = [0]
  for (let i = 1; i <= N; i++) { const a = pts[i - 1]; const b = pts[i % N]; s.push(s[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])) }
  const top = Math.max(...pts.map((p) => p[1]))
  // Rolls out of the station, is pulled up the lift hill by the chain, then coasts: gravity speeds it
  // up on the drops and slows it on the climbs, wheels and air take a little off all the way, and
  // the brakes bring it gently back into the station
  const liftAt = (i: number) => i / N >= COASTER.lift[0] / TRACK_PTS.length && i / N < COASTER.lift[1] / TRACK_PTS.length
  const liftFrom = (COASTER.lift[0] / TRACK_PTS.length) * N
  const { g, roll, drag, chain, launch, brake, crawl } = PHYSICS
  const t = [0]
  const v = [crawl]
  for (let i = 1; i <= N; i++) {
    const ds = s[i] - s[i - 1]
    const left = s[N] - s[i]
    let w: number
    if (i < liftFrom) w = Math.min(chain, Math.sqrt(crawl * crawl + 2 * launch * s[i]))
    else if (liftAt(i - 1)) w = chain
    else {
      const prev = v[i - 1]
      const w2 = prev * prev + 2 * g * (pts[i - 1][1] - pts[i % N][1]) - 2 * roll * g * ds - drag * prev * prev * ds
      w = Math.sqrt(Math.max(crawl * crawl, w2))
    }
    // Brakes: never faster than can stop at the platform
    w = Math.min(w, Math.sqrt(crawl * crawl + 2 * brake * left))
    v.push(w)
    t.push(t[i - 1] + (ds / ((w + v[i - 1]) / 2)) * 1000)
  }
  // Banked into the curves, as much as the speed through each one asks for
  const yaw = (i: number) => { const a = pts[(i + N) % N]; const b = pts[(i + 1 + N) % N]; return Math.atan2(b[0] - a[0], b[2] - a[2]) }
  const bank = pts.map((_, i) => {
    const turn = Math.atan2(Math.sin(yaw(i + 6) - yaw(i - 6)), Math.cos(yaw(i + 6) - yaw(i - 6)))
    const k = turn / Math.max(0.5, s[Math.min(N, i + 6)] - s[Math.max(0, i - 6)])
    return Math.max(-0.7, Math.min(0.7, Math.atan((v[i] * v[i] * k) / g) * 0.8))
  })
  return { pts, s, t, v, bank, top, length: s[N], runMs: t[N] }
})()
export const COASTER_CYCLE = () => TRACK.runMs + COASTER.dwellMs
/** Position along the track, `d` metres from the start, with the heading, slope and bank there. */
export function trackAt(d: number): { p: [number, number, number]; ry: number; pitch: number; roll: number } {
  const L = TRACK.length
  d = ((d % L) + L) % L
  let lo = 0
  let hi = TRACK.s.length - 1
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (TRACK.s[m] <= d) lo = m; else hi = m }
  const a = TRACK.pts[lo % TRACK.pts.length]
  const b = TRACK.pts[(lo + 1) % TRACK.pts.length]
  const k = (d - TRACK.s[lo]) / (TRACK.s[lo + 1] - TRACK.s[lo] || 1)
  const p: [number, number, number] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
  const dx = b[0] - a[0]
  const dz = b[2] - a[2]
  const r0 = TRACK.bank[lo % TRACK.bank.length]
  const r1 = TRACK.bank[(lo + 1) % TRACK.bank.length]
  return { p, ry: Math.atan2(dx, dz), pitch: Math.atan2(b[1] - a[1], Math.hypot(dx, dz)), roll: r0 + (r1 - r0) * k }
}
/** How far along the track the front car is, at server time `now`. In the station it waits. */
export function trainAt(now: number): { d: number; moving: boolean; leaveIn: number } {
  const cycle = COASTER_CYCLE()
  const c = now % cycle
  // The station end of the first segment is where the front car waits
  const wait = TRACK.s[Math.round((1 / TRACK_PTS.length) * (TRACK.s.length - 1))] - 1
  if (c < COASTER.dwellMs) return { d: wait, moving: false, leaveIn: COASTER.dwellMs - c }
  const ms = c - COASTER.dwellMs
  let lo = 0
  let hi = TRACK.t.length - 1
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (TRACK.t[m] <= ms) lo = m; else hi = m }
  const k = (ms - TRACK.t[lo]) / (TRACK.t[lo + 1] - TRACK.t[lo] || 1)
  // Runs from the station round to the station
  return { d: wait + TRACK.s[lo] + (TRACK.s[lo + 1] - TRACK.s[lo]) * k, moving: true, leaveIn: cycle - c + COASTER.dwellMs }
}

/**
 * Duo waiting pads: two places each, so a couple can stand together and board the same cabin or car
 * the moment it arrives. Each place is a half of the pad, `PAD_SPOT` either side of its middle.
 */
export const PAD_SPOT = 0.45
export const FERRIS_PADS = [{ x: -140.2, z: 26.1 }, { x: -140.2, z: 27.9 }]
export const FERRIS_DECK = { x0: -143.6, x1: -138, z0: 25, z1: 29, top: 0.3 }
/** One pad beside each car of the waiting train. */
export const COASTER_PADS = Array.from({ length: COASTER.cars }, (_, n) => ({ x: trackAt(trainAt(0).d - n * COASTER.carGap).p[0], z: COASTER.station.z }))
export const STATION_DECK = { x0: -136.5, x1: -123.5, z0: 52.4, z1: 54.6, top: 0.3 }
/** Which pad and which half of it a point is on, if any. */
export function padAt(pads: readonly { x: number; z: number }[], x: number, z: number, along: 'x' | 'z'): { pad: number; spot: 0 | 1 } | null {
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i]
    const u = along === 'x' ? x - p.x : z - p.z
    const v = along === 'x' ? z - p.z : x - p.x
    if (Math.abs(u) < PAD_SPOT * 2 && Math.abs(v) < 0.55) return { pad: i, spot: u < 0 ? 0 : 1 }
  }
  return null
}
/** A carousel between the games and the ferris wheel. It turns on server time, so its horses bob in step for everyone. */
export const CAROUSEL = { x: -134, z: 12.5, r: 4.2, periodMs: 24_000, horses: 10 }
/** Where carousel horse `i` is at server time `now`: its saddle, relative to the hill top, and the way it faces. */
export function carouselHorse(i: number, now: number): { x: number; y: number; z: number; ry: number } {
  const t = ((now % CAROUSEL.periodMs) / CAROUSEL.periodMs) * Math.PI * 2
  const a = (i / CAROUSEL.horses) * Math.PI * 2
  const r = i % 2 ? CAROUSEL.r * 0.62 : CAROUSEL.r * 0.86
  const y = 1.05 + Math.sin(now / 520 + i * 1.3) * 0.28
  // The platform turns one way, so every horse faces the way it goes
  return { x: CAROUSEL.x + Math.cos(a - t) * r, y: y + 0.27, z: CAROUSEL.z + Math.sin(a - t) * r, ry: t - a + Math.PI }
}

/** Kids play area, inside a low fence that is open to the west. */
export const KIDS = { x0: -125.5, x1: -106.5, z0: 24, z1: 48 }
export const SWINGS = { x: -120.5, y: 2.7, len: 2.1, seats: [27, 29.6, 32.2] }
export const SLIDE = { top: { x: -109.6, y: 2.4, z: 28 }, bottom: { x: -116.4, z: 28 }, ladder: { x: -107.6, z: 28 } }
export const MONKEY = { x0: -121.5, x1: -111.5, z: 38, y: 2.15 }
/** Bouncy castle and two trampolines: landing on them throws you up again. */
/** The bouncy castle, then two trampolines. The big trampoline is the super one: it sends you flying high above the fest, see Players.tsx. */
export const BOUNCE = [{ x: -112.4, z: 43.6, r: 3, kick: 7.5, super: false }, { x: -120.8, z: 43.8, r: 1.6, kick: 19, super: true }, { x: -124, z: 40.2, r: 1.2, kick: 9, super: false }]

/** Where animals live. Their paths are worked out from server time, see the scene. */
export const DEER = [[-96, 30], [-98, 60], [-64, 28], [-90, 74], [-70, 46]] as XZ[]
/** Pigeon flocks, well away from the fest gate so they never mob people at the spawn. */
export const PIGEON_SPOTS = [[-90, 10], [-74, 61.4], [-130, 50.5], [-86, 40]] as XZ[]
