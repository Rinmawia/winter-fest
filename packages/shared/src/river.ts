/**
 * The riverside (Rin, 2026-12-27, drawn on the layout plan in Figma): a valley at the foot of Sakawrhmuituai Tlang,
 * lower than the fest. A path goes down from the hill road to a stony bank. The river comes over a waterfall in the
 * south, runs north past a wooden bridge and an island, and slips away between boulders under the trees. People camp,
 * fish, swim and go out on the water here, see fishing.ts and crafts.ts. This file is only the place itself.
 */
import { dice } from './sky.ts'
import type { Disc, Rect } from './world.ts'

/** Everything of the riverside that can be walked on or swum in lies in here. */
export const RIVER: Rect = { x0: -78, x1: 31, z0: 98, z1: 271 }
/** How high the water stands. The fest is at 0. */
export const WATER = -7
/** Where the water comes over the edge, and how far down it falls. */
export const FALLS = { x: 4.5, z: 268, half: 3.4, top: WATER + 17 }

export interface RiverPoint { x: number; z: number; half: number; /** Metres from the first point. */ s: number }
/** A soft line through points of x, z, half width and, for the path, height. */
function smoothLine(way: number[][], every: number): (RiverPoint & { y: number })[] {
  const out: (RiverPoint & { y: number })[] = []
  const at = (i: number) => way[Math.max(0, Math.min(way.length - 1, i))]
  for (let i = 0; i < way.length - 1; i++) {
    const n = Math.max(2, Math.round(Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]) / every))
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n
      const [x, z, half, y] = [0, 1, 2, 3].map((d) => {
        const [a, b, c, e] = [i - 1, i, i + 1, i + 2].map((n) => at(n)[d] ?? 0)
        return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t * t * t)
      })
      const last = out[out.length - 1]
      out.push({ x, z, half, y, s: last ? last.s + Math.hypot(x - last.x, z - last.z) : 0 })
    }
  }
  return out
}
/** The river's middle, from its quiet end in the north to the pool under the waterfall, and half its width. */
export const STREAM = smoothLine([
  [-43.5, 110, 8], [-40.5, 125, 10], [-43.5, 142, 10], [-46.5, 156, 10], [-50, 174, 9.6], [-45.5, 196, 8.4], [-31.5, 208.5, 8], [-15.5, 216.5, 7.6], [-4, 228, 7.4], [1.5, 244, 8], [4.5, 257, 10],
], 2.5)
/** The shallow arm in the east that makes the island. One can walk through it. */
export const ARM = smoothLine([[-33, 122, 2.4], [-28, 143, 2], [-25, 158, 2.1], [-12, 168, 2.2], [-4.5, 181, 2.1], [2, 198, 2.2], [6.5, 214, 2.2], [4, 232, 2.4]], 2.5)

export interface AtLine { /** Metres from the edge, below zero in the water. */ out: number; /** From the middle. */ d: number; x: number; z: number; half: number; /** How far along from the north. */ s: number; /** The way it runs, towards the source. */ ux: number; uz: number }
function toLine(line: RiverPoint[], x: number, z: number): AtLine {
  let best = Infinity
  let r!: AtLine
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]]
    const [vx, vz] = [b.x - a.x, b.z - a.z]
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)))
    const [px, pz] = [a.x + vx * t, a.z + vz * t]
    const d = Math.hypot(x - px, z - pz)
    const half = a.half + (b.half - a.half) * t
    if (d - half >= best) continue
    best = d - half
    const l = b.s - a.s
    r = { out: best, d, x: px, z: pz, half, s: a.s + l * t, ux: vx / l, uz: vz / l }
  }
  return r
}
export const toStream = (x: number, z: number) => toLine(STREAM, x, z)
export const toArm = (x: number, z: number) => toLine(ARM, x, z)

/** Round all of it: the water, the island and the stony banks, up to where the slopes begin. Clockwise as on the map. */
export const SHORE: [number, number][] = [
  [-52, 103], [-53, 112], [-51.6, 124], [-54, 138], [-57.4, 149], [-61, 157], [-66.5, 163], [-75.5, 167], [-75, 175], [-69.5, 183], [-63, 192], [-59.5, 200], [-52.5, 209.5], [-42, 218.5], [-28, 227], [-17, 238], [-11.5, 250], [-8, 261], [-2.5, 267.6],
  [11.5, 267.6], [18.5, 261], [25, 250], [28.5, 238], [28.5, 223], [25, 206], [22, 190], [13, 167], [6, 148], [0, 132], [-11, 119], [-21, 107.5], [-31, 101], [-43, 99.6],
]
export interface AtShore { /** Metres outside, below zero inside. */ out: number; /** Any point further in, for a push back, and how far off it is. */ d: number; x: number; z: number }
/** Where a place lies to the edge of the valley's floor. */
export function toShore(x: number, z: number): AtShore {
  let best = Infinity
  let [bx, bz, inside] = [0, 0, false]
  for (let i = 0, j = SHORE.length - 1; i < SHORE.length; j = i++) {
    const [ax, az] = SHORE[j]
    const [cx, cz] = SHORE[i]
    if (az > z !== cz > z && x < ((cx - ax) * (z - az)) / (cz - az) + ax) inside = !inside
    const [vx, vz] = [cx - ax, cz - az]
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)))
    const d = Math.hypot(x - ax - vx * t, z - az - vz * t)
    if (d < best) { best = d; bx = ax + vx * t; bz = az + vz * t }
  }
  const k = (inside ? 1 : -1) / (best || 1)
  return { out: inside ? -best : best, d: 1, x: x + (x - bx) * k, z: z + (z - bz) * k }
}

/** The path down from the hill road: where, how high, and how far to either side one can walk. */
export const RIVER_PATH = smoothLine([[-73.6, 125.5, 2.1, 15], [-67, 130.5, 1.9, 12.2], [-64.6, 139, 1.8, 8.7], [-67.2, 149, 1.8, 4.6], [-72.4, 157, 1.9, 0.6], [-72.6, 164.5, 2.2, -3.3], [-69.6, 171.5, 2.6, -5.7]], 1.5)
export function toRiverPath(x: number, z: number): AtShore & { half: number } {
  let best!: AtShore & { half: number }
  for (let i = 1; i < RIVER_PATH.length; i++) {
    const [a, b] = [RIVER_PATH[i - 1], RIVER_PATH[i]]
    const [vx, vz] = [b.x - a.x, b.z - a.z]
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)))
    const [px, pz] = [a.x + vx * t, a.z + vz * t]
    const d = Math.hypot(x - px, z - pz)
    const half = a.half + (b.half - a.half) * t
    if (best && d - half >= best.out) continue
    best = { out: d - half, d, x: px, z: pz, half }
  }
  return best
}
/** How high it lies: what its points round about say, the near ones most, so that its bends are no steps. */
function pathHeight(x: number, z: number): number {
  let [sum, all] = [0, 0]
  for (const p of RIVER_PATH) {
    const w = Math.exp(-((p.x - x) ** 2 + (p.z - z) ** 2) / 5)
    sum += p.y * w
    all += w
  }
  return all > 1e-12 ? sum / all : RIVER_PATH[0].y
}
const near = (x: number, z: number, by: number) => x > RIVER.x0 - by && x < RIVER.x1 + by && z > RIVER.z0 - by && z < RIVER.z1 + by
/** On the valley's floor or in its water, without the path. */
export const inValley = (x: number, z: number, slack = 0) => near(x, z, 2) && toShore(x, z).out < slack
/** The nearer of the floor and the path, or null far from both. For keepOnTrail in tlang.ts. */
export function byRiver(x: number, z: number): AtShore | null {
  if (!near(x, z, 12)) return null
  const [s, p] = [toShore(x, z), toRiverPath(x, z)]
  return p.out < s.out ? p : s
}
/** Can somebody be here, on the path, the bank or in the water? */
export const onRiverside = (x: number, z: number, slack = 0) => (byRiver(x, z)?.out ?? Infinity) < slack

// ---- The ground ----

const smooth = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** How much deeper the middle of the river is than its sides, `s` metres along it: pools to dive in with shallower stretches between them, and the deepest one under the fall. */
const poolAt = (s: number) => 4.2 * Math.max(0.45 + 0.4 * Math.sin(s * 0.105 - 0.4) + 0.15 * Math.sin(s * 0.27), smooth(s, STREAM[STREAM.length - 1].s - 26, STREAM[STREAM.length - 1].s - 8))
/** The bank and the river's bed: up from the water's edge, down under it. */
function floorAt(x: number, z: number): number {
  const here = toStream(x, z)
  const w = here.out
  const a = toArm(x, z).out
  const main = w > 0 ? 1.5 * (1 - Math.exp(-w / 5)) : -2.3 * smooth(-w, -1.5, 6) + 2.3 * smooth(0, -1.5, 6) - poolAt(here.s) * smooth(-w, 2, 7.4)
  const arm = a > 0 ? 1.5 * (1 - Math.exp(-a / 3)) : -0.5 * smooth(-a, 0, 1.6)
  // Never quite even, as gravel lies
  const lumps = 0.09 * Math.sin(x * 0.83 + z * 0.31) * Math.sin(z * 0.71 - x * 0.22) * smooth(Math.min(w, a), 0.3, 3)
  return WATER + Math.min(main, arm) + lumps
}
/** The river above the waterfall, for a look from the hill. */
export const ABOVE = { x: 7.5, z: 292 }
/** Cuts the valley into the land. `y` is how high it would be without. */
export function carve(x: number, z: number, y: number): number {
  if (!near(x, z, 66) || z < 87) return y
  const s = toShore(x, z)
  const p = toRiverPath(x, z)
  if (s.out < 64) {
    const here = floorAt(x, z)
    if (s.out <= 0) y = here
    else {
      const falls = Math.hypot(x - FALLS.x, Math.max(0, FALLS.z - z))
      // Woods stand all round it, higher than whoever is down there. In the west that is the hill itself
      let rim = WATER + 13 + 2.4 * Math.sin(x * 0.07 + 1) * Math.cos(z * 0.06) + (FALLS.top + 3 - WATER - 13) * smooth(z, 240, 266)
      // The water has cut itself a bed up there
      const bed = Math.abs(x - mix(FALLS.x, ABOVE.x, Math.max(0, z - FALLS.z) / (ABOVE.z - FALLS.z)))
      if (z > FALLS.z - 1) rim = mix(FALLS.top - 0.5, rim, smooth(bed, FALLS.half - 0.4, FALLS.half + 5))
      const east = smooth(x, -52, -26) * smooth(z, 88, 114)
      const over = rim - y
      const high = mix(y, y + (over + Math.sqrt(over * over + 9)) / 2, east * (1 - smooth(s.out, 24, 62)))
      const wide = mix(1.6, 9 + Math.max(0, y - WATER) * 0.42, smooth(falls, 5.5, 17))
      y = mix(here, high, smooth(s.out, 0, wide)) * smooth(z, 87, 98) + y * (1 - smooth(z, 87, 98))
    }
  }
  if (p.out < 5 && s.out > -5) { const own = pathHeight(x, z); y = mix(s.out < 0 ? mix(own, y, smooth(-s.out, 0, 5)) : own, y, smooth(p.out, 0, 5)) }
  return y
}

// ---- What stands there ----

/** The wooden bridge, square across the river. One walks on it up to `half` metres from its middle line. */
export const BRIDGE = { ax: -19.2, az: 231.6, bx: 0.6, bz: 212.4, half: 1.15, mid: WATER + 3.05 }
/** The jetty the two boats leave from, straight out from the bank where the path arrives. */
export const JETTY = { x0: -64.5, x1: -53.5, z: 178, half: 1.25, y: WATER + 0.85 }
/** Where a place lies along the bridge, 0 to 1 between its ends, and how far to one side of its middle line. */
function onBridge(x: number, z: number) {
  const b = BRIDGE
  const [vx, vz] = [b.bx - b.ax, b.bz - b.az]
  const l = Math.hypot(vx, vz)
  return { t: ((x - b.ax) * vx + (z - b.az) * vz) / (l * l), side: ((x - b.ax) * vz - (z - b.az) * vx) / l, ux: vx / l, uz: vz / l }
}
/** It rises to its middle, so that a boat gets under it. */
const bridgeTop = (t: number) => mix(WATER + 1.05, BRIDGE.mid, Math.sin(Math.PI * t) ** 0.8)
/** What one can stand on over the water, or null. */
export function deckAt(x: number, z: number): number | null {
  if (x > JETTY.x0 && x < JETTY.x1 && Math.abs(z - JETTY.z) < JETTY.half) return JETTY.y
  const { t, side } = onBridge(x, z)
  return t < 0 || t > 1 || Math.abs(side) > BRIDGE.half ? null : bridgeTop(t)
}
/** So close to the bridge's railings one gets, and so far outside them somebody is still brought back. */
const RAIL = { r: 0.35, out: 1.5 }
/**
 * The bridge's railings (Rin, 2026-12-27: nobody falls off): whoever is up on it stays between them, also in a jump,
 * mutating `p`. `was` is where the step began. Whoever swims or rows under it is too low for them, and whoever comes
 * along the bank stays outside.
 */
export function railed(p: { x: number; y: number; z: number }, was: { x: number; z: number } = p): void {
  if (!near(p.x, p.z, 0)) return
  const { t, side, ux, uz } = onBridge(p.x, p.z)
  if (t < 0 || t > 1 || Math.abs(side) > BRIDGE.half + RAIL.out || p.y < bridgeTop(t) - 0.45) return
  const from = onBridge(was.x, was.z)
  // Over the water nobody can have come from outside
  const inside = Math.abs(from.side) <= BRIDGE.half || Math.min(toStream(p.x, p.z).out, toArm(p.x, p.z).out) < 0
  const [low, high] = [BRIDGE.half - RAIL.r, BRIDGE.half + RAIL.r]
  // Off the end of the bridge one may go any way
  const to = inside ? Math.max(-low, Math.min(low, side)) : from.t < 0 || from.t > 1 || Math.abs(side) > high ? side : Math.sign(from.side) * high
  p.x += uz * (to - side)
  p.z -= ux * (to - side)
}
/** How deep the water is over a point of the ground, 0 on land. */
export const depthAt = (x: number, z: number, ground: number) => (inValley(x, z) ? Math.max(0, WATER - ground) : 0)
/** Without a life jacket nobody goes in deeper than this. */
export const WADE = 0.95
/** With one they float from here on. */
export const FLOAT = 1.05

/** Big pale boulders by the water and in it, as on Rin's pictures. One walks round them, or climbs them, see climb.ts. */
export const BOULDERS = (() => {
  const out: { x: number; z: number; r: number; h: number }[] = [
    // The quiet end, where the river goes under them
    ...[[-51, 104.5, 2.6, 3.4], [-46.4, 102.2, 3, 4], [-41, 101.8, 2.8, 3.6], [-35.8, 103.6, 2.6, 3.2]].map(([x, z, r, h]) => ({ x, z, r, h })),
    // Either side of the fall
    ...[[-3.4, 263.8, 2.3, 3.4], [-0.6, 266.4, 1.8, 4.6], [10.2, 266.2, 2, 4.2], [13.8, 263, 2.4, 3], [15.4, 257.4, 1.5, 1.7]].map(([x, z, r, h]) => ({ x, z, r, h })),
  ]
  for (let i = 0; i < 1400 && out.length < 50; i++) {
    const x = RIVER.x0 + dice(i, 501) * (RIVER.x1 - RIVER.x0)
    const z = 108 + dice(i, 502) * 150
    const r = 0.5 + dice(i, 503) ** 2 * 1.5
    const w = toStream(x, z).out
    if (toShore(x, z).out > -r - 0.4 || w < -1.6 || (w > 3 && dice(i, 504) < 0.8)) continue
    // Free are the way to the jetty and the bridge, and the arm, so that nobody is stuck
    if (toRiverPath(x, z).out < r + 1.4 || Math.abs(z - JETTY.z) < 6 && x < -50 || Math.hypot(x - BRIDGE.ax, z - BRIDGE.az) < 5 || Math.hypot(x - BRIDGE.bx, z - BRIDGE.bz) < 5 || deckAt(x, z) !== null) continue
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 1.5)) continue
    out.push({ x, z, r, h: r * (0.75 + dice(i, 505) * 0.5) })
  }
  return out
})()
/** Trees on the island and the wide banks, far enough apart for tents. */
export const RIVER_TREES = (() => {
  const out: { x: number; z: number; h: number }[] = []
  for (let i = 0; i < 1600 && out.length < 26; i++) {
    const x = RIVER.x0 + dice(i, 511) * (RIVER.x1 - RIVER.x0)
    const z = 112 + dice(i, 512) * 145
    if (toShore(x, z).out > -1.2 || toStream(x, z).out < 3.2 || toArm(x, z).out < 1.4 || toRiverPath(x, z).out < 2.5) continue
    if (Math.abs(z - JETTY.z) < 6 && x < -50 || Math.hypot(x - BRIDGE.ax, z - BRIDGE.az) < 5 || Math.hypot(x - BRIDGE.bx, z - BRIDGE.bz) < 5) continue
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 7.5) || BOULDERS.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.4)) continue
    out.push({ x, z, h: 5 + dice(i, 513) * 3 })
  }
  return out
})()
/** The board where the path leaves the hill road, and the one with the rules by the jetty. */
export const RIVER_SIGN = { x: -70.2, z: 123.6, ry: -2.2 }
export const JETTY_SIGN = { x: -66.2, z: 174.4, ry: -0.9 }
/** The counter beside the dock where one sells fish (Rin, 2026-12-28). It stands at the edge of the water, clear of the way to the dock, and its front looks to the path. `reach` is how near one has to be. */
export const FISH_STAND = { x: -61.5, z: 171.6, ry: -1.65, w: 2.6, reach: 6 }
export const atFishStand = (x: number, z: number) => Math.hypot(x - FISH_STAND.x, z - FISH_STAND.z) < FISH_STAND.reach
/** Heights count from the ground, see world.ts. */
export const RIVER_DISCS: Disc[] = [
  ...[-1.05, -0.35, 0.35, 1.05].map((k) => ({ x: FISH_STAND.x + Math.cos(FISH_STAND.ry) * k, z: FISH_STAND.z - Math.sin(FISH_STAND.ry) * k, r: 0.45, top: 2.4 })),
  { x: FISH_STAND.x - Math.sin(FISH_STAND.ry) * 0.62, z: FISH_STAND.z - Math.cos(FISH_STAND.ry) * 0.62, r: 0.4, top: 2 },
  ...BOULDERS.map((b, i) => ({ x: b.x, z: b.z, r: b.r * 0.86, top: Math.max(b.h * 0.8, 1), boulder: i })),
  ...RIVER_TREES.map((t) => ({ x: t.x, z: t.z, r: 0.2, top: 3 })),
  ...[RIVER_SIGN, JETTY_SIGN].map((s) => ({ x: s.x, z: s.z, r: 0.12, top: 2 })),
]
/** Where people arrive, for the fingerposts, deliveries and rides. */
export const RIVER_FOOT = { x: -69, z: 173.5 }
