/**
 * A school of big fish that goes round and round the river (Rin, 2026-12-28): up along one side and down along the
 * other, resting a while at each of its stops. One sees it in the water, and a float among them brings rarer fish.
 * Where it is follows from the clock alone, so the server and every page agree without a word.
 */
import { STREAM, toStream } from './river.ts'

export const SCHOOL = {
  /** A float this near its middle lies among them. */
  r: 4,
  stops: 10, restMs: 56_000, swimMs: 24_000,
  /** So many times as often as elsewhere each rarity is on the hook there, against the others. */
  odds: [0.7, 1, 2.5] as readonly number[],
} as const
const STOP_MS = SCHOOL.restMs + SCHOOL.swimMs
export const SCHOOL_LAP_MS = SCHOOL.stops * STOP_MS

/** Its way round, closed, a point about every metre, so far off the middle that people reach it from the bank. */
const WAY = (() => {
  const [from, to] = [STREAM[0].s + 20, STREAM[STREAM.length - 1].s - 20]
  const rough: { x: number; z: number }[] = []
  const at = (s: number, off: number) => {
    const i = Math.max(1, STREAM.findIndex((p) => p.s >= s))
    const [a, b] = [STREAM[i - 1], STREAM[i]]
    const t = (s - a.s) / (b.s - a.s)
    const [x, z] = [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t]
    const { half, ux, uz } = toStream(x, z)
    rough.push({ x: x - uz * off * half, z: z + ux * off * half })
  }
  const SIDE = 0.42
  const n = Math.round(to - from)
  for (let k = 0; k <= n; k++) at(from + k, SIDE)
  for (let k = 1; k < 8; k++) at(to + 2.5 * Math.sin((k / 8) * Math.PI), SIDE * Math.cos((k / 8) * Math.PI))
  for (let k = n; k >= 0; k--) at(from + k, -SIDE)
  for (let k = 7; k > 0; k--) at(from - 2.5 * Math.sin((k / 8) * Math.PI), SIDE * Math.cos((k / 8) * Math.PI))
  // The bends of the river leave corners in it, which a few rounds of averaging take out
  let way = rough
  for (let i = 0; i < 6; i++) way = way.map((p, k) => { const [a, b] = [way[(k + way.length - 1) % way.length], way[(k + 1) % way.length]]; return { x: (a.x + p.x * 2 + b.x) / 4, z: (a.z + p.z * 2 + b.z) / 4 } })
  let s = 0
  const out = way.map((p, k) => ({ ...p, s: k ? (s += Math.hypot(p.x - way[k - 1].x, p.z - way[k - 1].z)) : 0 }))
  return [...out, { ...out[0], s: s + Math.hypot(out[0].x - out[out.length - 1].x, out[0].z - out[out.length - 1].z) }]
})()
const ROUND = WAY[WAY.length - 1].s

/** Where the middle of the school is at a time in ms. */
export function schoolAt(ms: number): { x: number; z: number; /** On its way to the next stop. */ swims: boolean } {
  const t = ((ms % SCHOOL_LAP_MS) + SCHOOL_LAP_MS) % SCHOOL_LAP_MS
  const stop = Math.floor(t / STOP_MS)
  const u = Math.max(0, (t % STOP_MS) - SCHOOL.restMs) / SCHOOL.swimMs
  const s = ((stop + u * u * (3 - 2 * u)) / SCHOOL.stops) * ROUND
  let [lo, hi] = [0, WAY.length - 1]
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (WAY[m].s <= s) lo = m; else hi = m }
  const k = (s - WAY[lo].s) / (WAY[hi].s - WAY[lo].s || 1)
  return { x: WAY[lo].x + (WAY[hi].x - WAY[lo].x) * k, z: WAY[lo].z + (WAY[hi].z - WAY[lo].z) * k, swims: u > 0 }
}
export const inSchool = (x: number, z: number, ms: number) => { const p = schoolAt(ms); return Math.hypot(p.x - x, p.z - z) < SCHOOL.r }
