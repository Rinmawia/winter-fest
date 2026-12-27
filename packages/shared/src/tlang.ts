/**
 * Sakawrhmuituai Tlang, the hill station south of the park (Rin, 2026-12-26). The ground is the real one round
 * 23.85926, 92.73953 near Sihphir, from open height data: 2.6 real metres are one here, and heights are drawn
 * 1.8 times as steep. As on the real hill you start at a gate in the north, climb zigzag to the ridge and
 * follow it south to the top, with woods on the east side and a cliff on the west side, where the sun sets.
 * The top is a long crest in two humps with a dip between them, as from 23.859968, 92.739414 to 23.858609, 92.740106.
 * It has that direction, south-southeast and so square to where the sun sets in December, but is drawn out: about
 * 120 m to walk, where the scale of the rest would make it 64 (Rin).
 * People stay on the trail and the meadows along it, see TRAIL. East of the crest lies camping ground among the bushes,
 * see `eastOf`, and halfway up the hill road a green camp site on a shoulder that looks over the fest, see GLADE. The hill is open day and night (Rin; until then it closed at 9 PM).
 */
import { GROUND_MAP } from './tlangMap.ts'
import type { SeatSpot } from './park.ts'
import { byRiver, carve } from './river.ts'
import { dice, istHour } from './sky.ts'
import type { Box, Disc, Rect } from './world.ts'

/** Everything of the hill that can be walked on lies in here. */
export const TLANG: Rect = { x0: -112, x1: -42, z0: 81, z1: 291 }
/** The gate in the park's south fence, beside the zip line tower. */
export const TLANG_GATE = { x: -72, z: 82.2, half: 2.6 }
/** In the park before the gate. */
export const TLANG_FOOT = { x: -72, z: 78.6 }
export const TLANG_PEAK = { x: -92.5, z: 197.7 }
/** Where the crest begins and ends. */
export const CREST = { x0: -100, z0: 178, x1: -51.7, z1: 281.3 }
/** A place on it: so many metres from its beginning, and so many to the west of the straight line. */
const crest = (s: number, west: number): [number, number] => [CREST.x0 + 0.424 * s - 0.906 * west, CREST.z0 + 0.906 * s + 0.424 * west]
/** The lowest place between the two humps. */
export const DIP = { x: crest(56, -2.4)[0], z: crest(56, -2.4)[1] }

/** The way up: where, how high, and how far to either side one can walk. */
const WAY: [x: number, z: number, y: number, half: number][] = [
  [-72, 78, 0.8, 2.2], [-72, 84, 0.9, 2.2], [-71, 92, 1.6, 2.4], [-66.5, 101, 4.2, 2.6], [-72, 107.5, 6.8, 2.3], [-79.5, 112, 9.6, 2.5], [-75, 119, 12.6, 2.3], [-74, 125.5, 15.2, 2.6], [-82, 130.5, 18.8, 2.4],
  [-91, 135, 23.2, 2.8], [-95.5, 142, 26, 4.2], [-96.5, 151, 27.2, 5.4], [-96.6, 159, 27, 4.6], [-97.4, 165.5, 29.4, 3], [-99, 172, 33.6, 2.7],
  [CREST.x0, CREST.z0, 37.4, 4.4], [...crest(10, 0.5), 39.9, 5.4], [...crest(21, 1.5), 41.3, 7], [...crest(32, 0.6), 40.5, 5],
  [...crest(42, -1.5), 37.6, 3.6], [...crest(51, -2.5), 35.1, 3.6], [...crest(61, -2), 35, 4.6], [...crest(71, -0.5), 37.4, 3.6],
  [...crest(81, 1), 40.2, 4.8], [...crest(92, 1.6), 41, 6.2], [...crest(103, 0.6), 40.3, 5.4], [CREST.x1, CREST.z1, 39.5, 6.8],
]
export interface TrailPoint { x: number; z: number; y: number; half: number; /** Metres walked from the gate. */ s: number }
/** The same as a smooth line, a point about every metre and a half. */
export const TRAIL: TrailPoint[] = (() => {
  const out: TrailPoint[] = []
  const at = (i: number) => WAY[Math.max(0, Math.min(WAY.length - 1, i))]
  for (let i = 0; i < WAY.length - 1; i++) {
    const n = Math.max(2, Math.round(Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]) / 1.5))
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n
      const p = [0, 1, 2, 3].map((d) => {
        const [a, b, c, e] = [at(i - 1)[d], at(i)[d], at(i + 1)[d], at(i + 2)[d]]
        return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t * t * t)
      })
      const last = out[out.length - 1]
      out.push({ x: p[0], z: p[1], y: p[2], half: p[3], s: last ? last.s + Math.hypot(p[0] - last.x, p[1] - last.z) : 0 })
    }
  }
  return out
})()
/** From here on the trail runs along the ridge, with the cliff to the west. */
export const RIDGE_Z = 138

/** Metres of camping ground on the crest's east side, beyond the trail, so many metres along the crest. */
const EAST = 13
export const eastOf = (x: number, z: number) => {
  const s = 0.424 * (x - CREST.x0) + 0.906 * (z - CREST.z0)
  return EAST * smooth(s, 4, 32) * (1 - smooth(s, 86, 112))
}
/**
 * The green camp site beside the hill road (Rin, 2026-12-26): from the bend above the zigzag a grassy shoulder runs
 * north, level enough for tents, and drops off to the lower bends. The line down its middle, as in WAY.
 */
export const GLADE: { x: number; z: number; y: number; half: number }[] = (() => {
  const line = [[-83.5, 129, 19.7, 3.2], [-88, 124.5, 21.2, 5.4], [-92.2, 118, 21.8, 6.8], [-93.6, 111, 21.5, 7], [-93, 104.5, 20.6, 6.4]]
  const out: { x: number; z: number; y: number; half: number }[] = []
  for (let i = 1; i < line.length; i++) for (let k = i > 1 ? 1 : 0; k <= 4; k++) {
    const [x, z, y, half] = line[i].map((b, d) => mix(line[i - 1][d], b, k / 4))
    out.push({ x, z, y, half })
  }
  return out
})()
/** The same for the camp site as OnTrail says about the trail. */
export function toGlade(x: number, z: number): Pick<OnTrail, 'out' | 'd' | 'x' | 'z'> {
  let best = { out: Infinity, d: 0, x: 0, z: 0 }
  for (let i = 1; i < GLADE.length; i++) {
    const [a, b] = [GLADE[i - 1], GLADE[i]]
    const [vx, vz] = [b.x - a.x, b.z - a.z]
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)))
    const [px, pz] = [a.x + vx * t, a.z + vz * t]
    const d = Math.hypot(x - px, z - pz)
    const out = d - mix(a.half, b.half, t)
    if (out < best.out) best = { out, d, x: px, z: pz }
  }
  return best
}
/** How high it lies: what the points round about say, the near ones most, so that there are no steps in it. */
function gladeHeight(x: number, z: number): number {
  let [sum, all] = [0, 0]
  for (const p of GLADE) {
    const w = Math.exp(-((p.x - x) ** 2 + (p.z - z) ** 2) / 32)
    sum += p.y * w
    all += w
  }
  return all > 1e-9 ? sum / all : GLADE[0].y
}
export interface OnTrail { /** How far into the camping ground, 0 on the trail and everywhere else. */ east: number; /** Metres outside the part one can walk on, below zero inside. */ out: number; /** From the middle of the trail. */ d: number; /** The nearest point of its middle, how high that is, and how far along. */ x: number; z: number; y: number; half: number; s: number }
/** Where a place lies beside the trail. It knows nothing of the camp site halfway up. */
export function toTrail(x: number, z: number): OnTrail {
  let best: OnTrail | null = null
  let near: OnTrail | null = null
  for (let i = 1; i < TRAIL.length; i++) {
    const a = TRAIL[i - 1]
    const b = TRAIL[i]
    const vx = b.x - a.x
    const vz = b.z - a.z
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)))
    const px = a.x + vx * t
    const pz = a.z + vz * t
    const d = Math.hypot(x - px, z - pz)
    const half = a.half + (b.half - a.half) * t
    if ((!best || d - half < best.out) || d < near!.d) {
      const p = { out: d - half, d, x: px, z: pz, y: a.y + (b.y - a.y) * t, half, s: a.s + (b.s - a.s) * t, east: 0 }
      if (!best || p.out < best.out) best = p
      if (!near || d < near.d) near = p
    }
  }
  if (z < CREST.z0 - 8 || 0.906 * (x - near!.x) - 0.424 * (z - near!.z) <= 0) return best!
  const wide = eastOf(near!.x, near!.z)
  if (wide < 0.05) return best!
  const beyond = near!.d - near!.half
  return { ...near!, out: beyond - wide, east: Math.max(0, Math.min(beyond, wide)) }
}
/** Metres outside all of the hill that can be walked on, below zero inside, and the way back in. */
function outside(x: number, z: number): Pick<OnTrail, 'out' | 'd' | 'x' | 'z'> {
  const t = toTrail(x, z)
  if (z > RIDGE_Z) return t
  const g = toGlade(x, z)
  return g.out < t.out ? g : t
}
/** Can somebody be here, on the hill? The riverside at its foot has its own, see river.ts. `slack` allows for what is lost when positions travel. */
export const onTlang = (x: number, z: number, slack = 0) => z > TLANG.z0 && z < TLANG.z1 && x > TLANG.x0 && x < TLANG.x1 && outside(x, z).out < slack

// ---- The ground ----

const MAP = { e0: -1050, n0: 900, step: 25, cols: 62, rows: 53 }
/** Where the pin on the map stands here, and how many real metres one of ours is. */
const PIN = { x: -117.3, z: 194.5, k: 2.6 }
/** The car park's height at the real hill, which is the park's here, and how much of a real metre of height we have. */
const LOW = 1394
const TALL = 0.68
const metres = (() => {
  const raw = atob(GROUND_MAP)
  return Float32Array.from({ length: MAP.cols * MAP.rows }, (_, i) => (raw.charCodeAt(i * 2) + raw.charCodeAt(i * 2 + 1) * 256) / 10)
})()
const spline = (t: number) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6]
/** The real hill's height at one of our places, in our metres. */
function real(x: number, z: number): number {
  // The crest lies a little further along here than on the map, so that there is room for the meadow before it.
  // From there on the land is stretched together with it
  const k = smooth(z, 135, 185)
  const more = Math.max(0, Math.min(115, z - 185))
  x -= 21.7 * k + 0.206 * more
  z -= 13.7 * k + 0.44 * more
  const u = Math.max(0, Math.min(MAP.cols - 1.001, ((x - PIN.x) * PIN.k - MAP.e0) / MAP.step))
  const v = Math.max(0, Math.min(MAP.rows - 1.001, (MAP.n0 - (PIN.z - z) * PIN.k) / MAP.step))
  const i = Math.floor(u)
  const j = Math.floor(v)
  const a = spline(u - i)
  const b = spline(v - j)
  let h = 0
  for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) h += a[p] * b[q] * metres[Math.max(0, Math.min(MAP.rows - 1, j + q - 1)) * MAP.cols + Math.max(0, Math.min(MAP.cols - 1, i + p - 1))]
  return (h - LOW) * TALL + 1
}
const smooth = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
function mix(a: number, b: number, t: number) { return a + (b - a) * t }

/** The ground south of the park and beyond the woods to the west and the east. `flat` is how high the fest's own ground is at that x. */
export function tlangGround(x: number, z: number, flat: number): number {
  // The fest stands on a shelf of the ridge. Past the trees at its edge the real land begins
  const away = 1 - (1 - smooth(z, 84, 112)) * (1 - smooth(-x, 188, 280)) * (1 - smooth(x, 100, 170))
  if (!away) return flat
  let y = real(x, z)
  // East of the ridge the land only falls away slowly, so that the fest does not hang over a valley
  const east = smooth(x, -112, -96)
  if (east) {
    const floor = -1 - 75 * smooth(z + Math.max(0, x + 20) * 0.3, 122, 330) - 90 * smooth(x, 95, 260)
    const over = y - floor
    y = mix(y, floor + (over + Math.sqrt(over * over + 30)) / 2, east)
  }
  y = carve(x, z, mix(flat, y, away))
  if (x < TLANG.x0 - 30 || x > TLANG.x1 + 30 || z > TLANG.z1 + 30) return y
  const t = toTrail(x, z)
  // The camping ground falls away gently
  const own = t.y - 0.09 * t.east
  if (t.out <= 0) return own
  // The camp site's shoulder is nearly level, and runs into the trail without a step
  if (z < RIDGE_Z) {
    const g = toGlade(x, z)
    if (g.out < 5) y = mix(gladeHeight(x, z), y, smooth(g.out, -0.5, 5))
    if (g.out < 4) return mix(own, y, smooth(t.out, 0, mix(4, 7, smooth(g.out, 0, 4))))
  }
  // The height data is too coarse for the edge itself: west of the ridge it breaks off right beside the trail
  const west = smooth((t.x - x) / (t.d || 1), -0.1, 0.45) * smooth(z, RIDGE_Z - 10, RIDGE_Z + 4)
  if (west) y -= west * 17 * smooth(t.out, 0.4, 9)
  return mix(own, y, smooth(t.out, 0, mix(7, 4.5, west)))
}

/** Keeps a body on the trail. False where the hill has no say, as it is not on it. */
export function keepOnTrail(p: { x: number; z: number }, r: number): boolean {
  if (p.z <= TLANG.z0 - r) return false
  let t = outside(p.x, p.z)
  if (t.out + r > 0) { const v = byRiver(p.x, p.z); if (v && v.out < t.out) t = v }
  // Only the gate leads up, not the fence beside it
  if (p.z < TLANG.z0 + 2 && t.out > 0.6) return false
  const over = t.out + r
  if (over > 0 && t.d > 1e-6) {
    p.x += ((t.x - p.x) / t.d) * over
    p.z += ((t.z - p.z) / t.d) * over
  }
  return true
}

// ---- What stands there ----

/**
 * The painted signpost everybody has a picture with, and the iron ladder with a seat on top beside it (Rin's photos,
 * 2026-12-26). They stand on the second hump and face south along the crest, so that whoever takes the picture has
 * the first hump with its cliff and the trail behind them, as at the real one.
 */
export const TLANG_POLE = { x: crest(87, -1.5)[0], z: crest(87, -1.5)[1], ry: Math.atan2(0.424, 0.906), h: 3.7 }
export const TLANG_LADDER: SeatSpot = { x: crest(87.3, -3.1)[0], z: crest(87.3, -3.1)[1], ry: TLANG_POLE.ry, y: 0.9, tlang: true, one: true }
/** Two trees behind the signpost, as at the real one. */
export const TLANG_TREES = [[2.6, -1.5, 5.4], [3.6, 0.6, 4.4]].map(([r, u, h]) => ({ x: TLANG_LADDER.x + 0.906 * r + 0.424 * u, z: TLANG_LADDER.z - 0.424 * r + 0.906 * u, h }))
/** Benches that look west over the cliff: on the meadow halfway along the ridge, and all along the crest. */
export const TLANG_BENCHES = [
  { x: -99, z: 151.5, ry: -Math.PI / 2 }, { x: -98.9, z: 156, ry: -Math.PI / 2 }, { x: -98.2, z: 160.5, ry: -Math.PI / 2 },
  // Along the crest, where the trail is widest first
  ...[186.4, 193, 200, 208, 233, 251, 258.5, 266, 275].map((z) => {
    const i = TRAIL.findIndex((p) => p.z >= z)
    const [a, p, b] = [TRAIL[i - 1], TRAIL[i], TRAIL[i + 1]]
    const l = Math.hypot(b.x - a.x, b.z - a.z)
    const [nx, nz] = [-(b.z - a.z) / l, (b.x - a.x) / l]
    return { x: p.x + nx * (p.half - 1.5), z: p.z + nz * (p.half - 1.5), ry: Math.atan2(nx, nz) }
  }),
].map((b) => ({ ...b, tlang: true }))
/** The radio mast on the top, and the little shelter with a tin roof. */
export const TLANG_MAST = { x: -87.6, z: 195.4, h: 15, half: 0.8 }
export const TLANG_SHELTER = { x: -93.2, z: 144.4, w: 3.4, d: 4.6, h: 2.5 }
const S = TLANG_SHELTER
export const TLANG_POSTS = [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: S.x + (a * S.w) / 2, z: S.z + (b * S.d) / 2 })))
/** Points along the trail, moved to one side of it. `side` 1 is on the right on the way up, where the cliff is. */
export function beside(z0: number, z1: number, side: 1 | -1, more: number, every: number): [x: number, z: number][] {
  const out: [number, number][] = []
  let last: [number, number] | null = null
  for (let i = 1; i < TRAIL.length - 1; i++) {
    const [a, p, b] = [TRAIL[i - 1], TRAIL[i], TRAIL[i + 1]]
    if (p.z < z0 || p.z > z1) continue
    const l = Math.hypot(b.x - a.x, b.z - a.z)
    const off = side * (p.half + more)
    const x = p.x - ((b.z - a.z) / l) * off
    const z = p.z + ((b.x - a.x) / l) * off
    if (last && Math.hypot(x - last[0], z - last[1]) < every) continue
    out.push((last = [x, z]))
  }
  return out
}

/** Lanterns on posts along the ridge, between the trail and the camping ground on the crest. */
export const TLANG_LANTERNS = [...beside(88, RIDGE_Z, -1, 0.35, 8), ...beside(RIDGE_Z, 282, -1, 0.3, 9)].filter((p) => { const t = toTrail(p[0], p[1]); return t.d - t.half > -0.6 })
/** Trees all over the camping ground (Rin, 2026-12-26), far enough apart for a tent and its fire between any two. */
export const TLANG_GROVE = (() => {
  const out: { x: number; z: number; h: number }[] = []
  const crest = TRAIL.filter((p) => p.z > CREST.z0 + 3)
  for (let i = 0; i < 900 && out.length < 18; i++) {
    const p = crest[Math.floor(dice(i, 430) * crest.length)]
    const off = p.half + 2.2 + dice(i, 431) * EAST
    const [x, z] = [p.x + 0.906 * off, p.z - 0.424 * off]
    const t = toTrail(x, z)
    if (t.east < 2 || t.out > -0.7) continue
    if ([...TLANG_TREES, TLANG_LADDER, TLANG_MAST, ...out].some((o) => Math.hypot(o.x - x, o.z - z) < 6.4) || TLANG_LANTERNS.some((l) => Math.hypot(l[0] - x, l[1] - z) < 2.5)) continue
    out.push({ x, z, h: 5.2 + dice(i, 432) * 1.8 })
  }
  return out
})()
/** Green trees round the camp site halfway up, and a few on it. */
export const GLADE_TREES = [[-96.5, 119.5, 6.2], [-88.6, 112.2, 5.6], [-97.6, 108.6, 6.6], [-90.2, 101.8, 5.2], [-91.6, 124.6, 5.8]].map(([x, z, h]) => ({ x, z, h }))
/** Lanterns there, one where it leaves the trail. */
export const GLADE_LANTERNS: [x: number, z: number][] = [[-86.4, 129.2], [-86.4, 119.2], [-98.6, 113.8], [-94.6, 100.4]]
/** The hill's own lanterns go out at 9 PM India time and stay dark until it is day, for the stars. They come on again at the next dusk. */
export const TLANG_LAMPS_OUT = 21
export const tlangLampsOn = (now: number) => istHour(now) >= 12 && istHour(now) < TLANG_LAMPS_OUT
/** The board that says so, facing whoever comes up the trail. */
export const GLADE_SIGN = { x: -80.6, z: 126.8, ry: 0.9 }
/** Heights count from the ground, see world.ts. */
export const TLANG_BOXES: Box[] = [{ x0: TLANG_MAST.x - 1, x1: TLANG_MAST.x + 1, z0: TLANG_MAST.z - 1, z1: TLANG_MAST.z + 1, top: TLANG_MAST.h }]
export const TLANG_DISCS: Disc[] = [
  ...TLANG_POSTS.map((p) => ({ ...p, r: 0.12, top: 2.5 })),
  { x: TLANG_POLE.x, z: TLANG_POLE.z, r: 0.1, top: TLANG_POLE.h },
  ...[...TLANG_TREES, ...TLANG_GROVE, ...GLADE_TREES].map((p) => ({ x: p.x, z: p.z, r: 0.18, top: 3 })),
  // The pillars of the gate
  ...[-1, 1].map((k) => ({ x: TLANG_GATE.x + k * TLANG_GATE.half, z: TLANG_GATE.z, r: 0.45, top: 4 })),
]
