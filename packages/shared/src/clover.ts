/**
 * Clover the English bulldog (Rin, 2026-12-27), who wanders the hill road, the camp site halfway up and the peak of
 * Sakawrhmuituai Tlang. The walk is worked out from a fixed seed and runs on the server's clock, like that of the cats,
 * so everybody meets Clover at the same place. Anybody can play fetch: whoever throws tells the server, and
 * from that one message every page works out the same flight and the same run there and back.
 */
import { STICKS } from './camp.ts'
import { dice } from './sky.ts'
import { GLADE, GLADE_LANTERNS, GLADE_SIGN, RIDGE_Z, TLANG_BENCHES, TLANG_DISCS, TLANG_LADDER, TLANG_LANTERNS, TLANG_MAST, TRAIL, eastOf, keepOnTrail, onTlang } from './tlang.ts'

export const CLOVER = {
  /** Metres a second: strolling, hurrying back to the walk, after a stick, and home with it. */
  stroll: 0.6, trot: 2.4, run: 5, carry: 3.1,
  /** How near one has to be to play, and how far one can walk off before the game is over. */
  near: 6, leave: 9,
  /** The weakest and the strongest throw, in metres. */
  least: 3, most: 20,
  /** How long it takes to pick the stick up, and to wait for the next throw. */
  pickMs: 700, waitMs: 20_000,
  /** How much room the body takes. */
  r: 0.35,
}
export type XZ = [x: number, z: number]

/** What stands on the hill, with the room the body needs beside it. */
const THINGS = [
  ...TLANG_DISCS, ...TLANG_BENCHES.map((b) => ({ x: b.x, z: b.z, r: 0.95 })), { x: TLANG_LADDER.x, z: TLANG_LADDER.z, r: 0.7 }, { x: GLADE_SIGN.x, z: GLADE_SIGN.z, r: 0.6 },
  { x: TLANG_MAST.x, z: TLANG_MAST.z, r: 1.4 }, ...[...TLANG_LANTERNS, ...GLADE_LANTERNS].map(([x, z]) => ({ x, z, r: 0.12 })),
].map(({ x, z, r }) => ({ x, z, r: r + CLOVER.r }))
/** The same place, or right beside whatever stands there. */
export function around(x: number, z: number): XZ {
  const p = { x, z }
  for (const t of THINGS) {
    const d = Math.hypot(p.x - t.x, p.z - t.z)
    if (d >= t.r) continue
    p.x = t.x + (d > 1e-6 ? (p.x - t.x) / d : 1) * t.r
    p.z = t.z + (d > 1e-6 ? (p.z - t.z) / d : 0) * t.r
  }
  keepOnTrail(p, CLOVER.r)
  return [p.x, p.z]
}
const free = (x: number, z: number) => THINGS.every((t) => Math.hypot(x - t.x, z - t.z) >= t.r) && onTlang(x, z, -CLOVER.r)
/** Whether the ground is walkable all the way between two places, trees and benches aside. */
export function openWay(a: XZ, b: XZ): boolean {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5)
  for (let i = 0; i <= n; i++) if (!onTlang(a[0] + ((b[0] - a[0]) * i) / (n || 1), a[1] + ((b[1] - a[1]) * i) / (n || 1), -0.2)) return false
  return true
}
const clearWay = (a: XZ, b: XZ) => {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4)
  for (let i = 1; i <= n; i++) if (!free(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false
  return true
}

// ---- The walk ----

/** Worked out when it is first needed, as it takes a moment. */
function once<T>(make: () => T): () => T {
  let v: T | undefined
  return () => (v ??= make())
}

export interface PathPoint { x: number; z: number; /** Metres from the beginning. */ s: number }
/** From the foot of the hill road up to the camp site, round it, and on along the ridge to the end of the crest. The walk goes up and down this. */
export const cloverPath = once((): PathPoint[] => {
  const out: PathPoint[] = []
  const add = (x: number, z: number) => {
    const last = out[out.length - 1]
    // Not a place to sit down: firewood lies there
    if (STICKS.some((o) => Math.hypot(o.x - x, o.z - z) < 1.1)) return false
    if (last && !clearWay([last.x, last.z], [x, z])) return false
    out.push({ x, z, s: last ? last.s + Math.hypot(x - last.x, z - last.z) : 0 })
    return true
  }
  let roll = 0
  const rnd = () => dice(roll++, 640)
  /** Along the trail from one point of it to another, now to this side, now to that. */
  const follow = (from: number, to: number) => {
    let i = from
    while (i < to) {
      let next = 0
      // A long stretch if the way is clear, else ever shorter ones
      for (let tries = 0; tries < 60 && !next; tries++) {
        const j = Math.min(to, i + Math.max(1, Math.round((1 - tries / 60) * (2 + rnd() * 5))))
        const p = TRAIL[j]
        const wide = p.half - CLOVER.r - 0.2
        const east = eastOf(p.x, p.z) * 0.7
        // Over the camping ground on the crest too
        const off = tries > 40 ? 0 : p.z > RIDGE_Z && east > 3 && rnd() < 0.4 ? wide + rnd() * east : (rnd() * 2 - 1) * wide
        const [a, b] = [TRAIL[Math.max(0, j - 1)], TRAIL[Math.min(TRAIL.length - 1, j + 1)]]
        const l = Math.hypot(b.x - a.x, b.z - a.z)
        if (add(p.x + ((b.z - a.z) / l) * off, p.z - ((b.x - a.x) / l) * off)) next = j
      }
      i = next || i + 1
    }
  }
  const begin = TRAIL.findIndex((p) => p.z > 90)
  const turn = TRAIL.reduce((best, p, i) => (Math.hypot(p.x - GLADE[0].x, p.z - GLADE[0].z) < Math.hypot(TRAIL[best].x - GLADE[0].x, TRAIL[best].z - GLADE[0].z) ? i : best), 0)
  add(TRAIL[begin].x, TRAIL[begin].z)
  follow(begin, turn)
  // Round the camp site, and back to the road the way it came
  const from = out.length - 1
  for (let k = 1; k < GLADE.length; k += 2) for (let tries = 0; tries < 40; tries++) {
    const g = GLADE[k]
    const [a, r] = [rnd() * 6.3, rnd() * (g.half - 1) * (1 - tries / 40)]
    if (add(g.x + Math.cos(a) * r, g.z + Math.sin(a) * r)) break
  }
  for (const p of out.slice(from, -1).reverse()) add(p.x, p.z)
  follow(turn, TRAIL.length - 3)
  return out
})
export const pathAt = (s: number): { x: number; z: number } => {
  const path = cloverPath()
  let i = 1
  while (i < path.length - 1 && path[i].s < s) i++
  const [a, b] = [path[i - 1], path[i]]
  const k = Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s || 1)))
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }
}
/** The place on the walk nearest to this one that can be reached straight on, as metres along it. `hint` decides between places passed twice. */
export function pathNear(x: number, z: number, hint: number): number {
  const path = cloverPath()
  let best = hint
  let score = Infinity
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    const [vx, vz] = [b.x - a.x, b.z - a.z]
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz || 1)))
    const [px, pz] = [a.x + vx * t, a.z + vz * t]
    const s = a.s + (b.s - a.s) * t
    const d = Math.hypot(px - x, pz - z)
    if (d > 25) continue
    const cost = d + Math.min(3, Math.abs(s - hint) * 0.02) + (openWay([x, z], [px, pz]) ? 0 : 50)
    if (cost < score) { score = cost; best = s }
  }
  return best
}

/** `sniff`s at the ground, `flop`s down flat on the belly to rest, or `sit`s and looks about. */
export type CloverDoes = 'walk' | 'sniff' | 'sit' | 'flop'
type Leg = { does: CloverDoes; ms: number; s0: number; s1: number }
const legsOf = once(() => {
  const legs: Leg[] = []
  const stops = cloverPath().map((p) => p.s)
  const way = [...stops, ...stops.slice(0, -1).reverse()]
  for (let i = 1; i < way.length; i++) {
    legs.push({ does: 'walk', ms: (Math.abs(way[i] - way[i - 1]) / CLOVER.stroll) * 1000, s0: way[i - 1], s1: way[i] })
    const m = dice(i, 650)
    // Bulldogs like a rest, but not at every bend
    if (m > 0.62) continue
    const does = m < 0.22 ? 'sniff' : m < 0.42 ? 'sit' : 'flop'
    legs.push({ does, ms: (does === 'flop' ? 14_000 : 5000) + dice(i, 651) * (does === 'flop' ? 14_000 : 5000), s0: way[i], s1: way[i] })
  }
  return { legs, /** One time up and down. */ lap: legs.reduce((a, l) => a + l.ms, 0) }
})
export const cloverLap = () => legsOf().lap
/** How far along the walk Clover is, and doing what, when nobody plays. */
export function cloverAt(now: number): { s: number; does: CloverDoes } {
  const { legs, lap } = legsOf()
  let t = now % lap
  for (const l of legs) {
    if (t < l.ms) return { s: l.s0 + (l.s1 - l.s0) * (t / l.ms), does: l.does }
    t -= l.ms
  }
  return { s: 0, does: 'sit' }
}

// ---- Fetch ----

/** One throw: by whom, from where to where, where Clover started from, and when, on the server's clock. */
export interface Fetch { id: string; from: XZ; to: XZ; dog: XZ; at: number }
/**
 * Where a stick comes down that is thrown this way with this much strength, 0 to 1. It never leaves the hill: at the
 * edge of what one can walk on it stops short. `cut` says that it did.
 */
export function stickLands(from: XZ, ry: number, power: number): { to: XZ; cut: boolean } {
  const want = CLOVER.least + (CLOVER.most - CLOVER.least) * Math.max(0, Math.min(1, power))
  const [sx, sz] = [Math.sin(ry), Math.cos(ry)]
  let d = 0
  while (d < want && onTlang(from[0] + sx * (d + 0.25), from[1] + sz * (d + 0.25), -0.6)) d += 0.25
  const cut = d < want - 0.3
  d = Math.min(d, want)
  // Beside a tree or a bench instead of in it
  const to = around(from[0] + sx * d, from[1] + sz * d)
  return { to: onTlang(to[0], to[1], -0.2) ? to : from, cut }
}
/** Whether somebody at `at` may throw this. A little leeway, as they may be a step further than was last heard. */
export function fetchOk(f: Pick<Fetch, 'from' | 'to' | 'dog'>, at: XZ): boolean {
  const far = (a: XZ, b: XZ) => Math.hypot(a[0] - b[0], a[1] - b[1])
  return onTlang(...at, 1) && far(f.from, at) < 4 && onTlang(...f.from, 0.5) && onTlang(...f.to, 0) && onTlang(...f.dog, 0.5)
    && far(f.from, f.to) < CLOVER.most + 1.5 && far(f.from, f.dog) < CLOVER.leave + 4
}
/** When each part of a throw is over, in ms after it: the flight, the run there, picking it up, and the way back. */
export function fetchTimes(f: Pick<Fetch, 'from' | 'to' | 'dog'>) {
  const d = Math.hypot(f.to[0] - f.from[0], f.to[1] - f.from[1])
  const fly = 550 + d * 42
  // Off right after the stick, and never there before it is
  const there = Math.max(fly + 150, 200 + (Math.hypot(f.to[0] - f.dog[0], f.to[1] - f.dog[1]) / CLOVER.run) * 1000)
  const picked = there + CLOVER.pickMs
  return { fly, there, picked, back: picked + 300 + (d / CLOVER.carry) * 1000 }
}
/** How high over the straight line from the hand to the ground the stick is, `k` of the way there. */
export const stickRise = (d: number, k: number) => (0.9 + d * 0.15) * 4 * k * (1 - k)
