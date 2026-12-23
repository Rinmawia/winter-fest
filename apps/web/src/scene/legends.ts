import { type LegendId } from '@winter-fest/shared'
import * as THREE from 'three'
import { type Clay, HEAD, type P3, blend, shade } from './clay.ts'
import { type Fit, LINE, arms, body, legs, sk, tails, wrap } from './wardrobe.ts'

/**
 * The clothes, hair and props of the legend skins, in the same space as the wardrobe: the torso with the
 * feet at 0 facing +z, limbs hanging from their joints, the head on the neck. `+x` is the avatar's left.
 */
const D = 0.76
const BRASS = '#d9a545'
const WOOD = '#6b4426'
const round = (p: THREE.Vector3) => p.clone().setY(0).normalize()

/** Bare feet; the wardrobe's shoes cover the ankles, so without them the legs just end. */
const feet = (f: Fit, claws = '') => legs(f, (l, mirror) => {
  l.blob([0.044, 0.032, 0.09], f.skin, { e: 0.8, at: [0.002, -0.708, 0.034], mirror })
  l.blob([0.034, 0.05, 0.036], f.skin, { at: [0, -0.68, -0.01], mirror, seg: 10 })
  for (let i = 0; i < (claws ? 3 : 4); i++) l.blob([0.0115, 0.013, 0.018], claws || shade(f.skin, 0.06), { at: [-0.028 + i * (claws ? 0.028 : 0.019), -0.722, 0.12 - Math.abs(i - 1) * 0.005], mirror, seg: 7 })
})
/** Hair parted in the middle and tied in a knot over the nape, as Lushai men and women wore it. */
function knot(f: Fit, c: string) {
  const h = f.p.head
  const part = blend(c, f.skin, 0.55)
  h.cap(LINE, 0.018, (x, y) => (Math.abs(x) < 0.008 && y > HEAD.up + 0.05 ? part : c))
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) h.lock([sk((10 + i * 20) * s, 20 + i * 9, 0.024), sk((46 + i * 18) * s, 46 + i * 9, 0.034), sk((110 + i * 14) * s, 78 + i * 7, 0.028), sk(172 * s, 104, 0.03)], 0.052, shade(c, i % 2 ? 0.08 : 0.02), { tip: 0.5 })
  const [x, y, z] = sk(180, 108, 0.055)
  h.blob([0.078, 0.066, 0.064], c, { at: [x, y, z] })
  h.ring(0.05, 0.018, shade(c, 0.1), { at: [x, y, z - 0.022], rot: [Math.PI / 2 - 0.2, 0, 0] })
  return [x, y, z] as P3
}
/** Big beads on a string round the neck, `down` metres low in front. */
function beads(t: Clay, c: (i: number) => string, n: number, size: number, r: number, down: number, glow = 0) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const k = Math.max(0, Math.cos(a))
    t.blob([size, size * 1.15, size], c(i), { at: [Math.sin(a) * (r + 0.012 * k), 1.262 - down * k ** 1.6, Math.cos(a) * r * 0.9 + 0.055 * k ** 0.8], seg: 7, glow })
  }
}
/** A cloth over the left shoulder: up the front from the right hip, over, and down the back. */
function drapeOver(f: Fit, c: (across: number, along: number) => string, w: number, { hang = 0.78, out = 0.045 } = {}) {
  const pts: P3[] = [[-0.13, 0.84, 0.13], [-0.05, 1.0, 0.155], [0.06, 1.14, 0.155], [0.125, 1.245, 0.07], [0.135, 1.262, -0.03], [0.1, 1.16, -0.14], [0.05, 1.0, -0.165], [0.03, hang, -0.18]]
  const path = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
  const p = new THREE.Vector3()
  const cols = 14
  const rows = 26
  const grid: P3[][] = Array.from({ length: rows + 1 }, (_, j) => {
    const v = j / rows
    path.getPointAt(v, p)
    // Across the strip: mostly sideways, tilted along the diagonal in front
    const tilt = v < 0.45 ? 0.6 : 0.1
    const over = Math.max(0, 1 - Math.abs(v - 0.5) / 0.16)
    return Array.from({ length: cols + 1 }, (_, i): P3 => {
      const u = (i / cols - 0.5) * 2 * w * (v > 0.55 ? 1 + (v - 0.55) * 0.7 : 1)
      const x = p.x + u * (1 - 0.15 * over)
      const y = p.y - u * tilt * (v < 0.45 ? 1 : -1) * 0.6 - over * Math.max(0, u) * 0.75
      if (over > 0.5) return [x, y + 0.012, p.z]
      const side = Math.sign(p.z) || 1
      const r = body(f, Math.min(1.19, y)) + out
      const zz = Math.sqrt(Math.max(0.05, 1 - (x / r) ** 2)) * r * D
      return [x, y, side * Math.max(zz, Math.abs(p.z) * over)]
    })
  })
  const tint = new Map<string, string>()
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) tint.set(grid[j][i].map((n) => n.toFixed(5)).join(), c(i / cols, j / rows))
  f.p.torso.surf(cols, rows, (u, v) => grid[Math.round(v * rows)][Math.round(u * cols)], (x, y, z) => tint.get([x, y, z].map((n) => n.toFixed(5)).join()) ?? c(0.5, 0.5))
}
/** A long blade in a wooden sheath on the left hip. */
function dah(f: Fit) {
  const t = f.p.torso
  t.rope([[0.2, 0.92, 0.1], [0.215, 0.8, -0.02], [0.225, 0.58, -0.2]], (k) => 0.02 + k * 0.012, WOOD, { flat: 0.45 })
  for (const k of [0.2, 0.5, 0.8]) t.ring(0.026, 0.006, '#b98e62', { at: [0.2 + 0.024 * k, 0.92 - 0.33 * k, 0.1 - 0.29 * k], rot: [0.85, 0, 0], seg: 12 })
  t.rope([[0.198, 0.93, 0.11], [0.19, 1.02, 0.19]], 0.014, '#2b1b12')
  t.blob([0.02, 0.02, 0.02], BRASS, { at: [0.189, 1.025, 0.195], seg: 8 })
}

export const LEGEND_WEAR: Record<LegendId, (f: Fit) => void> = {
  // Tawlhloh puan, the white cloth with four black bands of warriors who vowed not to turn back
  vanapa: (f) => {
    const t = f.p.torso
    const white = '#f1ead8'
    const black = '#17161a'
    const hair = f.c.hair ?? '#15131a'
    feet(f)
    const band = (_x: number, y: number) => ((y > 0.735 && y < 0.758) || (y > 0.79 && y < 0.812) ? black : white)
    wrap(f, band, { top: 0.93, low: 0.69, t: 0.036, rows: 26 })
    tails(f, (_x, y) => (y < -0.2 && y > -0.23 ? black : y < -0.26 && y > -0.29 ? black : white), { t: 0.05, low: -0.35, flare: 0.05, gap: -0.14, rows: 34 })
    t.ring(body(f, 0.92) + 0.03, 0.016, '#7c2a20', { sz: D, at: [0, 0.92, 0], scale: [1, 1.6, 1] })
    drapeOver(f, (u) => (Math.abs(u - 0.14) < 0.05 || Math.abs(u - 0.32) < 0.05 || Math.abs(u - 0.68) < 0.05 || Math.abs(u - 0.86) < 0.05 ? black : white), 0.082)
    const nape = knot(f, hair)
    // Chawn: red-dyed goat hair standing from the knot, with a hornbill feather
    const h = f.p.head
    for (let i = 0; i < 17; i++) {
      const a = ((i / 16) - 0.5) * 2.5
      const top: P3 = [Math.sin(a) * 0.235, nape[1] + 0.16 + Math.cos(a) * 0.25, nape[2] - 0.05 - (i % 3) * 0.02]
      h.lock([[Math.sin(a) * 0.03, nape[1] + 0.05, nape[2] - 0.03], [Math.sin(a) * 0.15, nape[1] + 0.12 + Math.cos(a) * 0.15, nape[2] - 0.055], top, [top[0] * 1.16, top[1] - 0.03, top[2] - 0.05]], 0.036, i % 2 ? '#c4281f' : '#9c1c18', { thick: 0.5, tip: 0.2 })
    }
    h.rope([[0.02, nape[1] + 0.06, nape[2] - 0.05], [0.05, nape[1] + 0.32, nape[2] - 0.08], [0.07, nape[1] + 0.56, nape[2] - 0.13]], (k) => 0.034 * Math.sin((0.12 + k * 0.84) * Math.PI) ** 0.6, (_x, y) => (y > nape[1] + 0.4 && y < nape[1] + 0.47 ? black : '#fbf7ec'), { flat: 0.2, rows: 18, face: round })
    h.cap([[0, 47], [90, 74], [180, 86]], (_p, k) => (k > 0.86 ? 0.03 : 0.012), (_x, y) => (y < HEAD.up + 0.2 ? '#c4281f' : hair), { from: 0 })
    beads(t, (i) => (i % 5 === 0 ? '#c4281f' : i % 2 ? '#e8d9bd' : '#2b1b12'), 26, 0.0115, 0.088, 0.05)
    // A tiger's tooth: the pasaltha is a hunter
    t.rope([[0.0, 1.198, 0.142], [0.004, 1.17, 0.156], [0.016, 1.146, 0.152]], (k) => 0.012 * (1 - k * 0.85), '#f8f1de', { seg: 7 })
    // The flintlock he bought by selling baskets, across the back
    const z = -0.235
    t.rope([[0.23, 0.72, z + 0.03], [0.17, 0.85, z], [0.13, 0.94, z]], (k) => 0.045 - k * 0.024, WOOD, { flat: 0.5 })
    t.rope([[0.14, 0.92, z], [-0.1, 1.42, z]], 0.02, WOOD)
    t.rope([[0.125, 0.965, z - 0.018], [-0.19, 1.62, z - 0.018]], 0.0125, '#59616b')
    t.blob([0.018, 0.03, 0.02], '#8a929c', { at: [0.115, 1.0, z - 0.03], e: 0.5 })
    for (const k of [0.25, 0.7]) t.ring(0.021, 0.005, BRASS, { at: [0.14 - 0.24 * k, 0.92 + 0.5 * k, z - 0.006], rot: [0, 0, 0.45], seg: 12 })
    // One of his baskets, a small one on the hip
    const weave = (x: number, y: number, q: number) => (Math.sin(Math.atan2(q, x + 0.215) * 9) * Math.sin(y * 260) > 0 ? '#cfa25e' : '#a4783c')
    t.turn([[0.05, 0.94], [0.056, 0.92], [0.048, 0.84], [0.04, 0.8], [0.004, 0.797]], weave, { at: [-0.215, 0, 0.045], seg: 18, rows: 14 })
    t.rope([[-0.17, 0.95, 0.05], [-0.13, 1.1, 0.12], [0.09, 1.268, 0.05], [0.06, 1.12, -0.14], [-0.17, 0.95, 0.0]], 0.007, WOOD, { rows: 26 })
    dah(f)
    arms(f, (a, mirror) => { for (const y of [-0.12, -0.36]) a.ring(0.045, 0.008, y > -0.2 ? '#c4281f' : BRASS, { at: [0, y, 0], mirror, seg: 14 }) })
  },
  lal: () => {}, khuavang: () => {}, phung: () => {}, lalruanga: () => {},
}
