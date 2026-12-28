/**
 * Climbing (Rin, 2026-12-28): the boulders of the riverside up to their tops, where one can stand, and a little way up
 * wherever the land is a cliff: beside the waterfall and on the steepest banks of the hill road. This file knows the
 * shape of the stones as they are drawn, so that hands and feet are on them. How a player climbs is in the page's
 * lib/climb.ts. A climber is sent as somebody hanging from a bar, away from the gym.
 */
import { hill } from './park.ts'
import { ABOVE, BOULDERS, FALLS, WATER, onRiverside } from './river.ts'
import { dice } from './sky.ts'
import { TLANG, onTlang } from './tlang.ts'

/** Metres: how far up a cliff one gets above the ground at its foot, how near a rock has to be to get hold of it, how far
 * beyond the edge of the walkable ground the face of a cliff may take somebody, and how far the body hangs from it. */
export const CLIMB = { cliff: 4, reach: 0.95, beyond: 3, body: 0.34, up: 1.25, fast: 1.9 } as const

/** A stone as it is drawn: its middle, half its width and height, and how it is turned. */
export interface Stone { x: number; y: number; z: number; w: number; h: number; ry: number }
/** Which way the bumps of all stones go. */
export const STONE_SEED = 12
/** How much further out than a ball a stone is in the direction of `x`, `y`, `z`, which are on a ball of half a metre. */
export const stoneBump = (x: number, y: number, z: number, seed: number) => 1 + 0.22 * Math.sin(x * 9 + seed) * Math.cos(z * 8 + seed * 2) + 0.1 * Math.sin(y * 13 + seed)
/** Below this share of its height a stone is flat. */
export const STONE_FLAT = -0.4
export function inStone(s: Stone, x: number, y: number, z: number): boolean {
  const [dx, dz] = [x - s.x, z - s.z]
  const far = s.w * 1.32
  if (dx * dx + dz * dz > far * far) return false
  const [c, k] = [Math.cos(s.ry), Math.sin(s.ry)]
  const [a, b, d] = [(dx * c - dz * k) / s.w, Math.max(STONE_FLAT, (y - s.y) / s.h), (dx * k + dz * c) / s.w]
  const l = Math.hypot(a, b, d)
  return l < 1e-6 || l < stoneBump((a / l) * 0.5, (b / l) * 0.5, (d / l) * 0.5, STONE_SEED)
}

/** The boulders as they are drawn, in the order of BOULDERS. */
export const boulderStones: readonly Stone[] = BOULDERS.map((b, i) => ({ x: b.x, z: b.z, y: hill(b.x, b.z) + b.h * 0.28, w: b.r * 1.05, h: b.h * 0.78, ry: i * 2.3 }))
/** The rocks of the cliff on both sides of the fall, and the few on its lip. */
export const cliffStones: readonly Stone[] = (() => {
  const out: Stone[] = []
  for (let i = 0; i < 110; i++) {
    const side = i % 2 ? 1 : -1
    const up = dice(i, 590)
    const x = FALLS.x + side * (FALLS.half + (i % 5 ? 0.35 : -1.6) + dice(i, 591) ** 1.5 * 8.5)
    const z = FALLS.z + 0.5 + up * 1.4 + (dice(i, 595) - 0.5) * 0.8 - Math.abs(x - FALLS.x) * 0.1
    out.push({ x, z, y: WATER + (hill(x, z + 2) - WATER) * up * 0.96, w: 0.9 + dice(i, 592) ** 2 * 1.9, h: 1 + dice(i, 593) * 1.5, ry: dice(i, 594) * 6 })
  }
  for (const [x, z, r] of [[-1.2, 270.4, 1.7], [10.2, 270.6, 1.8], [12.8, 280, 2], [1.4, 281, 1.6]]) out.push({ x, z, y: Math.max(hill(x, z), FALLS.top - 0.6) + 0.3, w: r, h: r * 0.8, ry: x })
  return out
})()
const LIP_Z = ABOVE.z - 8

// ---- Standing on a boulder ----

/** Its height over a grid of places, worked out when somebody first comes near. `from` is where its round top begins: from there up one can stand. */
interface Top { n: number; step: number; at: Float32Array; from: number }
const tops: (Top | null | undefined)[] = []
function topOf(i: number): Top | null {
  const known = tops[i]
  if (known !== undefined) return known
  const s = boulderStones[i]
  const [n, half] = [33, s.w * 1.32]
  const step = (half * 2) / (n - 1)
  const at = new Float32Array(n * n).fill(-1e9)
  let peak = -1e9
  for (let j = 0; j < n * n; j++) {
    const [x, z] = [s.x - half + (j % n) * step, s.z - half + Math.floor(j / n) * step]
    let [y, d] = [s.y + s.h * 1.32, s.h / 10]
    while (y > s.y && !inStone(s, x, y, z)) y -= d
    if (y <= s.y) continue
    for (let k = 0; k < 6; k++) { d /= 2; y += inStone(s, x, y, z) ? d : -d }
    at[j] = y
    peak = Math.max(peak, y)
  }
  const ground = Math.max(hill(s.x, s.z), WATER)
  // One that hardly shows above the water, or the ground, is nothing to stand on
  return (tops[i] = peak < ground + 0.2 ? null : { n, step, at, from: Math.max(peak - (peak - s.y) * 0.3, WATER + 0.05) })
}
function heightOn(i: number, t: Top, x: number, z: number): number {
  const s = boulderStones[i]
  const half = s.w * 1.32
  const [u, v] = [(x - s.x + half) / t.step, (z - s.z + half) / t.step]
  const [a, b] = [Math.floor(u), Math.floor(v)]
  if (a < 0 || b < 0 || a >= t.n - 1 || b >= t.n - 1) return -1e9
  const q = (k: number, l: number) => t.at[(b + l) * t.n + a + k]
  const [p, r] = [u - a, v - b]
  return (q(0, 0) * (1 - p) + q(1, 0) * p) * (1 - r) + (q(0, 1) * (1 - p) + q(1, 1) * p) * r
}
/** The round top of a boulder under the feet, as high as `y` at most, or null. */
export function boulderTop(x: number, z: number, y: number): number | null {
  if (!onRiverside(x, z, 1)) return null
  let best: number | null = null
  boulderStones.forEach((s, i) => {
    if (Math.abs(x - s.x) > s.w * 1.32 || Math.abs(z - s.z) > s.w * 1.32) return
    const t = topOf(i)
    const h = t ? heightOn(i, t, x, z) : -1e9
    if (t && h >= t.from && h <= y && (best === null || h > best)) best = h
  })
  return best
}
/** From the rim of a boulder's top a step towards its middle, so that nobody stands on the very edge. */
export function inFromRim(p: { x: number; y: number; z: number }, by = 0.6): { x: number; y: number; z: number } {
  let best = p
  let near = Infinity
  for (const s of boulderStones) {
    const d = Math.hypot(s.x - p.x, s.z - p.z)
    if (d > s.w * 1.32 || d >= near) continue
    const k = Math.min(1, by / (d || 1))
    const [x, z] = [p.x + (s.x - p.x) * k, p.z + (s.z - p.z) * k]
    const y = boulderTop(x, z, p.y + 0.9)
    if (y !== null && y > p.y - 0.3) { near = d; best = { x, y, z } }
  }
  return best
}
/** Keeps a body outside a boulder, mutating it. Whoever is up on its top may stay, and whoever steps off slides down its side. */
export function roundBoulder(p: { x: number; y: number; z: number }, i: number, r: number): void {
  const b = BOULDERS[i]
  const s = boulderStones[i]
  const [dx, dz] = [p.x - b.x, p.z - b.z]
  const d = Math.hypot(dx, dz)
  if (d >= Math.max(b.r, s.w * 1.32) + r) return
  const t = topOf(i)
  const from = t ? t.from : hill(b.x, b.z) + Math.max(b.h * 0.8, 1) - 0.35
  if (p.y >= from - 0.02) return
  const [ux, uz] = d ? [dx / d, dz / d] : [1, 0]
  let edge = b.r * 0.86
  if (t && p.y > s.y) {
    // Thinner towards its top
    let [lo, hi] = [0, s.w * 1.32]
    for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; if (inStone(s, b.x + ux * m, p.y, b.z + uz * m)) lo = m; else hi = m }
    edge = Math.min(edge, lo)
  }
  const out = edge + r * (t ? Math.min(1, (from - p.y) / 0.8) : 1)
  if (d >= out) return
  // Sliding down its side, not thrown off
  const to = t && p.y > s.y ? Math.min(out, d + 0.2) : out
  p.x = b.x + ux * to
  p.z = b.z + uz * to
}

// ---- Getting hold ----

/** What is at a point: a boulder, a cliff (its rocks, or the land itself), or nothing. */
function rockAt(x: number, y: number, z: number, near: readonly Stone[]): 'boulder' | 'cliff' | null {
  for (const s of near) if (inStone(s, x, y, z)) return 'boulder'
  if (z > FALLS.z - 5 && z < LIP_Z && Math.abs(x - FALLS.x) < 18) for (const s of cliffStones) if (inStone(s, x, y, z)) return 'cliff'
  return hill(x, z) > y ? 'cliff' : null
}
export interface Hold { /** Metres to it. */ d: number; kind: 'boulder' | 'cliff' }
const REACH_IN = 0.05
/** The first rock from a point on, level, in the direction `ux`, `uz`. */
export function rockAhead(x: number, y: number, z: number, ux: number, uz: number, max: number): Hold | null {
  if (z < TLANG.z0 + 3) return null
  const near = boulderStones.filter((s) => Math.hypot(s.x - x, s.z - z) < s.w * 1.32 + max)
  for (let d = 0; d <= max; d += REACH_IN) {
    const kind = rockAt(x + ux * d, y, z + uz * d, near)
    if (!kind) continue
    // To the centimetre, or the body would shake
    let [out, on] = [Math.max(0, d - REACH_IN), d]
    for (let k = 0; k < 4 && d; k++) { const m = (out + on) / 2; if (rockAt(x + ux * m, y, z + uz * m, near)) on = m; else out = m }
    return { d: on, kind }
  }
  return null
}
/** The heights along the body, from the feet, that a rock is felt at. */
const FEEL = [0.15, 0.75, 1.35]
export interface Grip { /** Where the feet are, hanging on. */ x: number; z: number; /** The way to the rock. */ ry: number; kind: 'boulder' | 'cliff'; /** How far the body leans to the rock, in radians. */ lean: number }
/** How the body lies against the rock: over a round one the feet are nearer to it than the hands. */
function leanAt(x: number, y: number, z: number, ux: number, uz: number): number {
  const [low, high] = [FEEL[0], FEEL[2]].map((h) => rockAhead(x - ux * 0.4, y + h, z - uz * 0.4, ux, uz, 2.2)?.d)
  if (low === undefined) return 0
  return Math.max(0, Math.min(0.85, Math.atan2((high ?? low + 0.9) - low, FEEL[2] - FEEL[0])))
}
export const climbLean = (x: number, y: number, z: number, ry: number) => leanAt(x, y, z, Math.sin(ry), Math.cos(ry))
/** Close enough to the walkable ground for a climber. `slack` allows for what is lost when positions travel. */
export const byCliff = (x: number, z: number, slack = 0) => onRiverside(x, z, CLIMB.beyond + slack) || onTlang(x, z, CLIMB.beyond + slack)
/** Can a body hang here? Not in the falling water. */
const allowed = (x: number, z: number) => byCliff(x, z) && !(z > FALLS.z - 4 && Math.abs(x - FALLS.x) < FALLS.half - 0.4)
/**
 * Hangs a body with its feet at `y` on the rock it faces from about `x`, `z`, or null where there is none, or no
 * further. A cliff only goes up to CLIMB.cliff above `foot`, the ground they started from, a boulder to its top.
 */
export function gripAt(x: number, y: number, z: number, ry: number, foot: number): Grip | null {
  const [ux, uz] = [Math.sin(ry), Math.cos(ry)]
  const BACK = 0.6
  const feel = (dx: number, dz: number, ox = 0, oz = 0) => {
    let best: Hold | null = null
    for (const h of FEEL) { const r = rockAhead(x + ox - dx * BACK, y + h, z + oz - dz * BACK, dx, dz, BACK + CLIMB.reach + 0.35); if (r && (!best || r.d < best.d)) best = r }
    return best
  }
  const hold = feel(ux, uz)
  // Already inside of one, there is no room for a body
  if (!hold || hold.d < 0.1) return null
  // Turn square to it, from how far it is a little to either side
  const W = 0.25
  const [l, r] = [feel(ux, uz, uz * W, -ux * W), feel(ux, uz, -uz * W, ux * W)]
  const to = l && r ? ry + Math.max(-0.7, Math.min(0.7, Math.atan2(r.d - l.d, W * 2))) : ry
  const out = hold.d - BACK - CLIMB.body
  const [gx, gz] = [x + ux * out, z + uz * out]
  if (!allowed(gx, gz)) return null
  if (hold.kind === 'cliff' && y > foot + CLIMB.cliff) return null
  return { x: gx, z: gz, ry: to, kind: hold.kind, lean: leanAt(gx, y, gz, ux, uz) }
}
/** The ground, or the water, that a climb from here is counted from. */
export const footAt = (x: number, z: number) => Math.max(hill(x, z), WATER)
/** What somebody standing here can start to climb, facing `ry`: a boulder higher than a step, or a cliff, but no mere slope. */
export function canClimb(x: number, y: number, z: number, ry: number): Grip | null {
  const [ux, uz] = [Math.sin(ry), Math.cos(ry)]
  const at = (h: number, max: number) => rockAhead(x, y + h, z, ux, uz, max)
  const low = at(0.45, 1.8)
  if (!low || low.d < 0.1) return null
  // The rounding of the one under the feet is no rock to climb
  const top = boulderTop(x, z, y + 0.1)
  if (top !== null && top > y - 0.1 && !at(1.2, CLIMB.reach + 0.4)) return null
  if (low.kind === 'boulder' ? low.d > CLIMB.reach + 0.4 : !at(2.3, 2.5)) return null
  return gripAt(x, y, z, ry, footAt(x, z))
}
