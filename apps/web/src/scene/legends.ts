import { type LegendId } from '@winter-fest/shared'
import * as THREE from 'three'
import { type Clay, HEAD, type P3, blend, shade } from './clay.ts'
import { type Fit, LINE, arms, body, drape, legs, sk, tails, wrap } from './wardrobe.ts'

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
/** A cloth wound round the brow, one roll a color, crossing over in front. */
function turban(h: Clay, c: string[], w: number) {
  c.forEach((col, i) => h.rope(Array.from({ length: 13 }, (_, j): P3 => {
    const a = (j / 12) * 360
    const low = 50 + Math.min(a, 360 - a) * 0.2 - (i - 1) * 8 + (i - 1) * Math.cos((a * Math.PI) / 180) * 7
    return sk(a, low, 0.034 + (i === 1 ? 0.012 : 0))
  }), (k) => w * (i === 1 ? 0.62 : 1) * Math.min(1, Math.sqrt(Math.min(k, 1 - k) * 30 + 0.5)), col, { rows: 40, seg: 8, face: round }))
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
/** A stripe woven across a wrapped cloth, laid just over it: on the torso, or on both legs when it is below the hips. */
function stripe(f: Fit, y: number, w: number, c: string, t: number, flare = 0, low = -0.6, gap = -0.14) {
  if (y > 0.72) { const r = body(f, y) + t; f.p.torso.turn([[r, y + w], [r, y - w]], c, { sz: D, rows: 1, seg: 26 }); return }
  const r = body(f, 0.74) + t + flare * ((y - 0.74) / low) + 0.0015
  legs(f, (l, mirror) => l.turn([[r, y - 0.74 + w], [r, y - 0.74 - w]], c, { sz: D + 0.06, half: 1, gap, at: [-0.088, 0, 0], mirror, rows: 1, seg: 26 }))
}
/** Mizo pa ipte: the woven shoulder bag men carried to the hunt, on the left hip with its strap over the right shoulder. */
function ipte(f: Fit) {
  const t = f.p.torso
  const [cream, red, black, green] = ['#f0e6cc', '#b8232a', '#1b1a1f', '#2f7d57']
  const o: P3 = [0.2, 0.79, 0.13]
  const rot: P3 = [0, 0.8, 0]
  // Woven bands with a row of diamonds between them
  const weave = (_x: number, y: number) => { const k = o[1] + 0.095 - y; return k < 0.018 ? black : k < 0.03 ? cream : k < 0.05 ? red : k < 0.058 ? cream : k < 0.118 ? black : k < 0.126 ? cream : k < 0.146 ? red : k < 0.156 ? cream : k < 0.17 ? green : black }
  t.surf(16, 40, (u, v) => {
    const a = u * Math.PI * 2
    const k = (n: number) => Math.sign(n) * Math.abs(n) ** 0.35
    const y = 0.095 - v * 0.19
    const fat = 0.028 * Math.min(1, Math.sin(Math.min(1, v * 1.6 + 0.12) * Math.PI * 0.5)) * (v > 0.97 ? 0.3 : 1)
    const [x, z] = [k(Math.sin(a)) * 0.1, k(Math.cos(a)) * fat]
    return [o[0] + x * Math.cos(rot[1]) + z * Math.sin(rot[1]), o[1] + y, o[2] - x * Math.sin(rot[1]) + z * Math.cos(rot[1])]
  }, weave, true)
  const on = (x: number, y: number, z: number): P3 => [o[0] + x * Math.cos(rot[1]) + z * Math.sin(rot[1]), o[1] + y, o[2] - x * Math.sin(rot[1]) + z * Math.cos(rot[1])]
  for (let i = 0; i < 5; i++) for (const [q, c] of [[0.019, i % 2 ? '#e9b23c' : cream], [0.01, red]] as const) t.blob([q, q, 0.004], c, { at: on(-0.072 + i * 0.036, 0.007, q > 0.015 ? 0.0275 : 0.031), rot: [0, rot[1], Math.PI / 4], e: 0.2, seg: 8 })
  for (let i = 0; i < 11; i++) t.rope([on(-0.09 + i * 0.018, -0.088, 0), on(-0.092 + i * 0.0184, -0.12, 0.004), on(-0.09 + i * 0.018, -0.15 - (i % 2) * 0.008, 0.002)], 0.0065, i % 3 === 1 ? red : i % 3 ? black : cream, { seg: 5, rows: 3 })
  const strap: P3[] = [on(-0.092, 0.085, 0), [0.12, 0.99, 0.19], [0.0, 1.13, 0.185], [-0.1, 1.255, 0.085], [-0.115, 1.27, -0.02], [-0.04, 1.14, -0.17], [0.12, 0.98, -0.17], [0.225, 0.9, -0.08], on(0.092, 0.085, 0)]
  t.rope(strap, 0.024, cream, { flat: 0.28, rows: 34, face: round })
  t.rope(strap.map(([x, y, z]): P3 => [x * 1.015, y + 0.002, z * 1.03]), 0.011, red, { flat: 0.4, rows: 34, face: round })
}
/** A king-crow plume: a thin quill that opens into a brush. */
function plume(h: Clay, a: P3, b: P3, c: P3, size: number, col: string) {
  h.rope([a, b, c], 0.006, '#17181d', { seg: 5, rows: 7 })
  const d = new THREE.Vector3(c[0] - b[0], c[1] - b[1], c[2] - b[2]).normalize()
  const side = new THREE.Vector3(d.y, -d.x, 0).normalize()
  for (let i = 0; i < 7; i++) {
    const s = (i - 3) / 3
    const from = 0.55 + Math.abs(s) * 0.1
    const o: P3 = [b[0] + (c[0] - b[0]) * from, b[1] + (c[1] - b[1]) * from, b[2] + (c[2] - b[2]) * from]
    const at = (k: number, w: number): P3 => [o[0] + d.x * k * size + side.x * w * size, o[1] + d.y * k * size + side.y * w * size, o[2] + d.z * k * size + (i % 2 ? 0.012 : -0.012) * k]
    h.lock([o, at(0.5, s * 0.17), at(1 - Math.abs(s) * 0.2, s * 0.34)], size * 0.13, i % 2 ? col : '#101116', { thick: 0.5, tip: 0.05 })
  }
}
/** A long blade in a wooden sheath on the right hip. */
function dah(f: Fit) {
  const t = f.p.torso
  t.rope([[-0.2, 0.92, 0.1], [-0.215, 0.8, -0.02], [-0.225, 0.58, -0.2]], (k) => 0.02 + k * 0.012, WOOD, { flat: 0.45 })
  for (const k of [0.2, 0.5, 0.8]) t.ring(0.026, 0.006, '#b98e62', { at: [-0.2 - 0.024 * k, 0.92 - 0.33 * k, 0.1 - 0.29 * k], rot: [0.85, 0, 0], seg: 12 })
  t.rope([[-0.198, 0.93, 0.11], [-0.19, 1.02, 0.19]], 0.014, '#2b1b12')
  t.blob([0.02, 0.02, 0.02], BRASS, { at: [-0.189, 1.025, 0.195], seg: 8 })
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
    ipte(f)
    dah(f)
    arms(f, (a, mirror) => { for (const y of [-0.12, -0.36]) a.ring(0.045, 0.008, y > -0.2 ? '#c4281f' : BRASS, { at: [0, y, 0], mirror, seg: 14 }) })
  },
  // From Rin's picture: a white shirt, the dark blue puan with red lines thrown over the left shoulder, a white
  // turban and a fan of king-crow plumes, which Shakespear also gives to chiefs
  lal: (f) => {
    const t = f.p.torso
    const [navy, deep, red, pink, white] = ['#17273d', '#101c2e', '#8e1f2b', '#e58a90', '#f3f0e8']
    feet(f)
    wrap(f, white, { low: 0.8, t: 0.016 })
    t.turn([[0.062, 1.325], [0.07, 1.312], [0.072, 1.27], [0.086, 1.245]], white, { seg: 18 })
    t.rope([[0.012, 1.32, 0.066], [0.016, 1.27, 0.078], [0.012, 1.2, 0.128]], 0.005, '#d5d0c2', { seg: 5 })
    arms(f, (a, mirror) => {
      a.turn([[0.006, 0.066], [0.05, 0.036], [0.066, -0.03], [0.066, -0.2], [0.062, -0.36], [0.066, -0.395]], (x) => (Math.sin(x * 90) > 0.93 ? '#dcd8cc' : white), { seg: 18, mirror })
      a.ring(0.062, 0.006, '#dcd8cc', { at: [0, -0.392, 0], mirror, seg: 14 })
    })
    // The cloth: high on the left shoulder, under the right arm
    const T = 0.046
    const top = (a: number) => 1.155 + 0.1 * Math.sin(a) - 0.02 * Math.cos(a * 2)
    const at = (a: number, y: number, t: number): P3 => { const r = body(f, Math.min(y, 1.215)) + t; return [Math.sin(a) * r, y, Math.cos(a) * r * D] }
    t.surf(34, 12, (u, v) => { const a = u * Math.PI * 2; const y = top(a) + (0.69 - top(a)) * v; return at(a, y, T * Math.min(1, 0.6 + v * 4) + 0.004 * Math.sin(a * 5 + y * 9)) }, navy, true)
    tails(f, navy, { t: T + 0.01, low: -0.59, flare: 0.02, gap: -0.14 })
    for (const [y, w] of [[0.955, 0.02], [0.8, 0.02], [0.515, 0.019], [0.235, 0.019]]) {
      const o = y > 0.72 ? T + 0.005 : T + 0.013
      stripe(f, y, w, red, o, 0.02, -0.59)
      stripe(f, y, w * 0.32, pink, o + 0.002, 0.02, -0.59)
    }
    stripe(f, 0.878, 0.0045, '#cfc6c8', T + 0.006)
    // The line down the front crosses them all
    const r0 = (body(f, 0.74) + T + 0.012) * (D + 0.06)
    const line = (w: number, c: string, out: number) => {
      t.rope([1.13, 1.02, 0.9, 0.8, 0.72, 0.68].map((y): P3 => [0.012, y, (body(f, y) + T) * D + out]), w, c, { flat: 0.22, rows: 10, face: round })
      f.p.legL.rope([0.02, -0.2, -0.4, -0.588].map((y): P3 => [-0.076, y, r0 + out - 0.002 + 0.016 * (y / -0.59)]), () => w, c, { flat: 0.22, rows: 8, face: () => new THREE.Vector3(0, 0, 1) })
    }
    line(0.021, red, 0.002)
    line(0.0075, pink, 0.006)
    // Its rolled edge across the chest, over the shoulder
    const edge = (drop: number, w: number, c: string, out: number) => t.rope(Array.from({ length: 11 }, (_, i): P3 => { const a = -1.5 + i * 0.32; return at(a, top(a) - drop, T * 0.7 + out) }), w, c, { flat: 0.4, rows: 26, face: round })
    edge(-0.002, 0.02, navy, 0.008); edge(0.04, 0.012, red, 0.014); edge(0.04, 0.0045, pink, 0.02)
    // Thrown over the shoulder and arm, and hanging behind the left side
    f.p.armL.turn([[0.02, 0.085], [0.07, 0.066], [0.094, -0.02], [0.102, -0.14], [0.11, -0.25]], navy, { seg: 20, rows: 12 })
    f.p.armL.turn([[0.104, -0.15], [0.107, -0.18]], red, { seg: 20, rows: 1, scale: 1.03 })
    f.p.armL.turn([[0.107, -0.212], [0.108, -0.219]], '#cfc6c8', { seg: 20, rows: 1, scale: 1.02 })
    const hang = (u: number, v: number): P3 => { const x = 0.03 + u * (0.23 + v * 0.05); return [x, 1.235 - v * (1.0 + 0.05 * u) - u * u * 0.03 * (1 - v), -0.135 - 0.075 * Math.sin(Math.min(1, v * 2.4) * Math.PI / 2) - 0.018 * Math.sin(u * 13) * v + u * 0.03] }
    const lines = (y: number) => ([0.86, 0.52].some((k) => Math.abs(y - k) < 0.02) ? red : navy)
    t.surf(10, 84, hang, (_x, y) => lines(y))
    t.surf(10, 84, (u, v) => { const p = hang(1 - u, v); return [p[0], p[1], p[2] + 0.012] }, (_x, y) => (lines(y) === red ? '#6b1822' : deep))
    // The white turban, one roll over the other, crossing in front
    const h = f.p.head
    h.cap(LINE, 0.016, f.c.hair ?? '#15131a')
    h.cap([[0, 40], [90, 60], [180, 82]], 0.05, white)
    turban(h, ['#e6e1d5', white, '#efebe1'], 0.05)
    for (const [k, col] of [[1, white], [-1, '#e9e4d8']] as const) h.rope([sk(84 * k, 66, 0.07), sk(48 * k, 50, 0.078), sk(12 * k, 38, 0.076), sk(-26 * k, 30, 0.066), sk(-70 * k, 34, 0.05)], (q) => 0.05 * Math.sin((0.1 + q * 0.8) * Math.PI) ** 0.5, col, { flat: 0.5, rows: 18, face: (p) => new THREE.Vector3(p.x, Math.max(0, p.y - HEAD.up) * 1.2, p.z).normalize() })
    // The plumes: a tall bunch, and others falling to his right
    const o: P3 = [-0.02, 0.44, -0.1]
    const col = '#262b38'
    for (const [x, y, z, k] of [[-0.2, 0.84, -0.17, 0.27], [-0.12, 0.93, -0.13, 0.3], [-0.03, 0.98, -0.17, 0.32], [0.05, 0.97, -0.12, 0.32], [0.14, 0.9, -0.17, 0.29], [0.0, 0.86, -0.21, 0.28]]) plume(h, o, [o[0] + (x - o[0]) * 0.4, o[1] + (y - o[1]) * 0.55, z * 0.9], [x, y, z], k, col)
    for (const [x, y, z, k] of [[-0.4, 0.66, -0.13, 0.28], [-0.44, 0.52, -0.16, 0.26], [-0.38, 0.36, -0.13, 0.22]]) plume(h, o, [-0.2, y * 0.5 + 0.32, z], [x, y, z], k, col)
    plume(h, o, [0.15, 0.6, -0.12], [0.3, 0.5, -0.12], 0.2, col)
  },
  // Sources call it a glittering spirit of high places, smaller than people. A mole is the mark it leaves on them
  khuavang: (f) => {
    const t = f.p.torso
    const mist = (k: number) => blend(blend('#f2fffb', '#7fdcc4', Math.max(0, Math.min(1, k * 1.3))), '#3f9fb0', Math.max(0, Math.min(1, (k - 0.6) * 1.6)))
    feet(f)
    // A robe like morning cloud on a ridge: pale at the shoulders, deep at the hem, lit from inside
    wrap(f, (_x, y) => mist((1.22 - y) * 0.7), { top: 1.225, low: 0.69, t: 0.036, flare: 0.02, rows: 14, glow: 0.3 })
    tails(f, (x, y) => mist(0.36 + -y * 0.9 + Math.sin(x * 40) * 0.05), { t: 0.06, low: -0.52, flare: 0.15, gap: -0.14, rows: 14, glow: 0.35 })
    arms(f, (a, mirror) => a.turn([[0.006, 0.066], [0.05, 0.036], [0.062, -0.05], [0.075, -0.2], [0.115, -0.36], [0.125, -0.4]], (_x, y) => mist(-y * 1.9), { seg: 18, rows: 12, mirror, glow: 0.3 }))
    // A collar and a belt of forest leaves
    const leaf = (c: Clay, at: P3, to: P3, w: number, col: string, glow = 0.12) => c.rope([at, [(at[0] + to[0]) / 2, (at[1] + to[1]) / 2 + 0.012, (at[2] + to[2]) / 2], to], (k) => w * Math.sin((0.08 + k * 0.9) * Math.PI) ** 0.8, col, { flat: 0.2, rows: 7, seg: 6, glow, face: round })
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      const [sx, cz] = [Math.sin(a), Math.cos(a)]
      leaf(t, [sx * 0.085, 1.262, cz * 0.075], [sx * 0.2, 1.17 - (i % 2) * 0.025, cz * 0.175], 0.034, i % 3 ? '#4fae72' : '#8fd67c')
      const r = body(f, 0.9) + 0.05
      leaf(t, [sx * r, 0.915, cz * r * D], [sx * (r + 0.025), 0.8 - (i % 2) * 0.03, cz * (r + 0.025) * D], 0.026, i % 2 ? '#3f9468' : '#7cc873')
    }
    const h = f.p.head
    const hair = '#e9fbff'
    h.cap(LINE, 0.022, hair, { glow: 0.3 })
    drape(h, hair, 60, 300, -0.52, { out: 0.05, flare: 0.3, wave: 0.07, glow: 0.25 })
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) h.lock([sk((6 + i * 14) * s, 14 + i * 8, 0.026), sk((36 + i * 14) * s, 48 + i * 9, 0.046), sk((62 + i * 9) * s, 80 + i * 6, 0.038), sk((70 + i * 8) * s, 116, 0.05)], 0.056, i % 2 ? '#cfeef7' : hair, { tip: 0.1, glow: 0.3 })
    // Bamboo leaves round the brow and orchids, which grow wild on the Mizo hills
    for (let i = 0; i < 15; i++) {
      const a = -112 + i * 16
      const p = sk(a, 50 + Math.abs(a) * 0.2, 0.036)
      const q = sk(a + (i % 2 ? 7 : -5), 26 + Math.abs(a) * 0.17, 0.1 + (i % 2) * 0.03)
      leaf(h, p, q, 0.024, i % 3 === 0 ? '#a4e58a' : '#57b776')
    }
    for (const [a, k] of [[-46, 1], [34, 1.15], [78, 0.85]] as const) {
      const p = sk(a, 50 + Math.abs(a) * 0.2, 0.06)
      for (let i = 0; i < 5; i++) { const b = (i / 5) * Math.PI * 2; const sy = Math.cos(b) * 0.026 * k; const sx = Math.sin(b) * 0.026 * k; h.blob([0.019 * k, 0.019 * k, 0.009], i ? '#e6a4f2' : '#c86fe0', { at: [p[0] + sx * Math.cos((a * Math.PI) / 180), p[1] + sy, p[2] - sx * Math.sin((a * Math.PI) / 180)], rot: [0, (a * Math.PI) / 180, 0], seg: 7, glow: 0.35 }) }
      h.blob([0.011, 0.011, 0.012], '#fff3a0', { at: [p[0] * 1.03, p[1], p[2] * 1.03], seg: 6, glow: 0.8 })
    }
    // A ring of moonlight behind the head with small stars on it, and veils that float off the shoulders
    h.ring(0.36, 0.0085, '#eafff6', { at: [0, HEAD.up + 0.06, -0.17], rot: [Math.PI / 2, 0, 0], seg: 44, glow: 1 })
    h.ring(0.41, 0.004, '#a8f5da', { at: [0, HEAD.up + 0.06, -0.18], rot: [Math.PI / 2, 0, 0], seg: 44, glow: 1 })
    for (let i = 0; i < 11; i++) {
      const a = -1.75 + i * 0.35
      const k = i % 2 ? 0.017 : 0.028
      const q: P3 = [Math.sin(a) * 0.385, HEAD.up + 0.06 + Math.cos(a) * 0.385, -0.175]
      for (const turn of [0, Math.PI / 2]) h.blob([k * 0.32, k * 1.5, k * 0.3], '#fffbe0', { at: q, rot: [0, 0, turn - a], seg: 6, glow: 1 })
    }
    for (const s of [1, -1]) for (const [n, out, low, col] of [[0, 0.34, 0.36, '#d9fff1'], [1, 0.46, 0.56, '#9ff0d8'], [2, 0.5, 0.82, '#c9d4ff']] as const) {
      t.rope([[0.1 * s, 1.235, -0.09], [(0.2 + n * 0.03) * s, 1.2 - n * 0.02, -0.24], [(out - 0.05) * s, (1.15 + low) / 2, -0.36], [out * s, low, -0.33 - n * 0.05], [(out + 0.1) * s, low - 0.06 + n * 0.05, -0.46]], (k) => 0.05 * Math.sin((0.1 + k * 0.86) * Math.PI) ** 0.7, col, { flat: 0.12, rows: 16, seg: 7, glow: 0.65, face: round })
    }
    // The khuavang chhinchhiah on its own cheek, shining
    h.blob([0.011, 0.011, 0.006], '#fff6bd', { at: sk(38, 112, 0.004), seg: 7, glow: 1 })
    for (let i = 0; i < 22; i++) { const a = i * 2.4; const y = 0.74 + ((i * 0.618) % 1) * 0.42; const r = body(f, y) + 0.042; t.blob([0.006, 0.006, 0.005], '#ffffff', { at: [Math.sin(a) * r, y, Math.cos(a) * r * D], seg: 5, glow: 1 }) }
  },
  // "A large and dark creature of colossal size", pitch black with wild hair
  phung: (f) => {
    const t = f.p.torso
    const fur = (k: number) => (k % 3 === 0 ? '#2a2430' : k % 3 === 1 ? '#0c0a0e' : '#17131b')
    const bone = '#d8cfb4'
    feet(f, bone)
    // Shaggy shoulders and chest, a hunched back
    t.blob([0.17, 0.15, 0.13], f.skin, { at: [0, 1.12, -0.05] })
    const tuft = (c: Clay, at: P3, to: P3, w: number, col: string) => c.lock([at, [(at[0] + to[0]) / 2 * 1.12, (at[1] + to[1]) / 2 + 0.03, (at[2] + to[2]) / 2 * 1.12], to], w, col, { thick: 0.5, tip: 0.05 })
    for (let ring = 0; ring < 4; ring++) for (let i = 0; i < 16; i++) {
      const a = ((i + ring / 2) / 16) * Math.PI * 2
      if (ring > 1 && Math.cos(a) > 0.35) continue
      const y = 1.24 - ring * 0.085
      const r = (ring ? 0.17 : 0.1) + ring * 0.008
      tuft(t, [Math.sin(a) * r, y, Math.cos(a) * r * 0.85 - 0.02], [Math.sin(a) * (r + 0.09), y - 0.13 - (i % 3) * 0.025, Math.cos(a) * (r + 0.08) * 0.9 - 0.03], 0.04, fur(i + ring))
    }
    arms(f, (a, mirror) => {
      for (let i = 0; i < 9; i++) { const q = (i / 9) * Math.PI * 2; for (const y of [0.04, -0.24]) a.lock([[Math.sin(q) * 0.045, y, Math.cos(q) * 0.045], [Math.sin(q) * 0.1, y - 0.05, Math.cos(q) * 0.1], [Math.sin(q) * 0.1, y - 0.16 - (i % 3) * 0.02, Math.cos(q) * 0.1]], 0.036, fur(i), { mirror, thick: 0.5 }) }
      // Hands like shovels, with claws
      a.blob([0.055, 0.062, 0.06], f.skin, { at: [0, -0.46, 0.005], mirror })
      for (let i = 0; i < 4; i++) a.rope([[-0.02 + i * 0.016, -0.49, 0.045 - i * 0.026], [-0.024 + i * 0.016, -0.56, 0.06 - i * 0.03], [-0.034 + i * 0.012, -0.605, 0.052 - i * 0.03]], (k) => 0.0145 * (1 - k * 0.9), bone, { mirror, seg: 6 })
    })
    legs(f, (l, mirror) => { for (let i = 0; i < 9; i++) { const q = (i / 9) * Math.PI * 2; l.lock([[Math.sin(q) * 0.05, -0.38, Math.cos(q) * 0.05], [Math.sin(q) * 0.1, -0.44, Math.cos(q) * 0.1], [Math.sin(q) * 0.095, -0.58 - (i % 3) * 0.02, Math.cos(q) * 0.1]], 0.04, fur(i), { mirror, thick: 0.5 }) } })
    // Bark and grass round the hips, on a vine
    t.ring(body(f, 0.86) + 0.02, 0.02, '#5d4a2c', { sz: D, at: [0, 0.86, 0] })
    legs(f, (l, mirror) => { for (let i = 0; i < 13; i++) { const q = -0.25 + (i / 12) * (Math.PI + 0.5); const r = 0.17; l.rope([[Math.sin(q) * r - 0.088, 0.12, Math.cos(q) * r * 0.86], [Math.sin(q) * (r + 0.03) - 0.088, -0.06, Math.cos(q) * (r + 0.03) * 0.9], [Math.sin(q) * (r + 0.05) - 0.088, -0.26 - (i % 3) * 0.04, Math.cos(q) * (r + 0.05) * 0.9]], 0.026, ['#6d5a35', '#4a3a24', '#7b6a42'][i % 3], { flat: 0.3, mirror, face: round }) } })
    // Skulls of small game on the vine, and the horn of plenty a Phung gave Chhura for its freedom
    for (const x of [-0.05, 0.05]) { t.blob([0.024, 0.027, 0.024], bone, { at: [x, 0.845, 0.175], seg: 9 }); for (const s of [1, -1]) t.blob([0.006, 0.007, 0.006], '#120f14', { at: [x + 0.009 * s, 0.85, 0.196], seg: 5 }) }
    t.rope([[0.2, 0.85, 0.07], [0.27, 0.74, 0.1], [0.27, 0.6, 0.06], [0.2, 0.52, -0.02]], (k) => 0.052 * (1 - k * 0.82), (_x, y) => (y > 0.82 ? '#ffd27a' : Math.sin(y * 170) > 0.8 ? '#b99a5c' : '#eadcb4'), { rows: 22, seg: 12 })
    t.ring(0.05, 0.009, BRASS, { at: [0.2, 0.855, 0.07], rot: [0, 0, -0.5], seg: 14, glow: 0.25 })
    // The head: embers for eyes, tusks, and hair in every direction
    const h = f.p.head
    h.blob([0.15, 0.045, 0.05], shade(f.skin, 0.05), { at: [0, HEAD.up + 0.05, 0.19] })
    h.blob([0.05, 0.035, 0.04], shade(f.skin, 0.07), { at: sk(0, 103, 0.0), seg: 10 })
    for (const s of [1, -1]) {
      const [x, y, z] = [0.087 * s, HEAD.up - 0.035, 0.2]
      h.blob([0.05, 0.034, 0.02], '#3b0f06', { at: [x, y, z], rot: [0, 0.35 * s, -0.25 * s], seg: 12 })
      h.blob([0.034, 0.021, 0.02], '#ff6a1f', { at: [x, y, z + 0.009], rot: [0, 0.35 * s, -0.25 * s], seg: 12, glow: 1 })
      h.blob([0.01, 0.018, 0.012], '#fff1a8', { at: [x - 0.004 * s, y, z + 0.021], seg: 8, glow: 1 })
      h.rope([[0.05 * s, 0.13, 0.2], [0.066 * s, 0.155, 0.235], [0.07 * s, 0.205, 0.24]], (k) => 0.019 * (1 - k * 0.85), bone, { seg: 8 })
      h.lock([sk(70 * s, 76, 0.02), sk(80 * s, 66, 0.09), sk(86 * s, 54, 0.17)], 0.05, f.skin, { thick: 0.4, tip: 0.05 })
    }
    h.blob([0.075, 0.012, 0.02], '#3b0f0c', { at: [0, 0.135, 0.196], seg: 12 })
    for (let i = 0; i < 6; i++) h.blob([0.007, 0.012, 0.007], bone, { at: [-0.035 + i * 0.014, 0.132 + (i % 2) * 0.008, 0.214], seg: 5 })
    h.cap(LINE, 0.03, '#0c0a0e')
    for (let i = 0; i < 74; i++) {
      const phi = (i * 137.5) % 360 - 180
      const th = 8 + Math.abs((Math.sin(i * 12.9898) * 43.7) % 1) * 92
      if (Math.abs(phi) < 58 && th > 44) continue
      const back = Math.abs(phi) / 180
      const p = sk(phi, th, 0.02)
      const q = sk(phi + (i % 5) * 5 - 10, th + 3, 0.12 + (i % 4) * 0.02)
      const w = sk(phi + (i % 7) * 7 - 21, th + 14, 0.2 + (i % 3) * 0.045)
      w[1] -= 0.05 + back * 0.32 * ((i % 4) / 3)
      h.lock([p, q, w], 0.052, fur(i), { thick: 0.45, tip: 0.04 })
    }
  },
  // His looks are in no source. The clothes are a Lushai man's: the white coat to the thigh with red and white bands on
  // the sleeves, a dark puan with red edges and bright bands, a turban over the hair knot. The stories name the
  // dawibur that held his magic, and the bull horn he took from Hrangsaipuia
  lalruanga: (f) => {
    const t = f.p.torso
    const [white, black, red, yellow, green, pink] = ['#f4efe2', '#17161c', '#b3202c', '#eeb53a', '#2f8f63', '#e2608f']
    const magic = '#7dffc0'
    const hair = f.c.hair ?? '#15131a'
    feet(f)
    // The puan round the waist, to the shin
    tails(f, black, { t: 0.03, low: -0.56, flare: 0.05, gap: -0.14 })
    for (const [y, w, c] of [[0.2, 0.018, red], [0.236, 0.009, white], [0.266, 0.014, yellow], [0.296, 0.009, white], [0.4, 0.012, green], [0.424, 0.007, white], [0.447, 0.012, pink], [0.5, 0.012, red]] as const) stripe(f, y, w, c, 0.032, 0.05, -0.56)
    // Diamonds woven between the bands, and every other one is lit
    const R = body(f, 0.74) + 0.036 + 0.05 * 0.7
    legs(f, (l, mirror) => { for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9) * Math.PI; l.blob([0.019, 0.019, 0.005], i % 2 ? magic : yellow, { e: 0.25, at: [Math.sin(a) * R - 0.088, -0.393, Math.cos(a) * R * (D + 0.06)], rot: [0, a, Math.PI / 4], mirror, seg: 8, glow: i % 2 ? 1 : 0 }) } })
    // The coat, closed at the throat
    wrap(f, white, { low: 0.72, t: 0.036, flare: 0.012 })
    tails(f, white, { t: 0.05, low: -0.13, flare: 0.03, gap: 0.12, trim: red })
    t.turn([[0.066, 1.315], [0.074, 1.302], [0.075, 1.27], [0.09, 1.245]], white, { seg: 18 })
    t.ring(0.07, 0.007, red, { at: [0, 1.312, 0], seg: 18 })
    t.rope([1.29, 1.2, 1.05, 0.9, 0.72].map((y): P3 => [0, y, y > 1.25 ? 0.078 : (body(f, y) + 0.04) * D + 0.003]), 0.009, red, { flat: 0.4, rows: 14, face: round })
    for (const y of [1.268, 1.24]) t.blob([0.012, 0.012, 0.01], BRASS, { at: [0.012, y, y > 1.25 ? 0.092 : 0.108], seg: 8 })
    arms(f, (a, mirror) => {
      a.turn([[0.006, 0.068], [0.052, 0.038], [0.068, -0.03], [0.07, -0.2], [0.074, -0.38]], white, { seg: 18, mirror })
      for (const [y, w, c] of [[-0.365, 0.014, red], [-0.33, 0.007, black], [-0.3, 0.013, red], [-0.262, 0.006, yellow], [-0.1, 0.012, red], [-0.072, 0.005, black]] as const) a.turn([[0.0755, y + w], [0.0765, y - w]], c, { seg: 18, rows: 1, mirror })
      a.ring(0.043, 0.009, BRASS, { at: [0, -0.425, 0], mirror, seg: 14, glow: 0.1 })
    })
    // A narrow puan of the same weave over the left shoulder, short behind
    drapeOver(f, (u) => (u < 0.09 || u > 0.91 ? red : u < 0.16 || u > 0.84 ? white : u > 0.24 && u < 0.34 ? yellow : u > 0.4 && u < 0.6 ? black : u > 0.66 && u < 0.76 ? green : black), 0.08, { hang: 0.86, out: 0.052 })
    wrap(f, (_x, y) => (Math.abs(y - 0.905) < 0.01 ? yellow : red), { top: 0.94, low: 0.87, t: 0.05, rows: 8 })
    beads(t, (i) => (i % 4 === 0 ? magic : i % 2 ? '#f0a02c' : red), 24, 0.0135, 0.1, 0.09, 0.3)
    // The dawibur: the gourd his magic lives in, shining through its stopper
    const g: P3 = [-0.2, 0.78, 0.17]
    t.rope([[-0.15, 0.92, 0.14], [-0.18, 0.93, 0.15], [g[0], g[1] + 0.06, g[2]]], 0.007, WOOD)
    t.blob([0.066, 0.07, 0.066], '#b9762e', { at: g }); t.blob([0.04, 0.042, 0.04], '#c98a3e', { at: [g[0], g[1] + 0.085, g[2]] }); t.blob([0.021, 0.03, 0.021], '#7a4a1e', { at: [g[0], g[1] + 0.135, g[2]] })
    t.blob([0.025, 0.02, 0.025], magic, { at: [g[0], g[1] + 0.168, g[2]], glow: 1, seg: 10 })
    t.ring(0.036, 0.008, red, { at: [g[0], g[1] + 0.052, g[2]], seg: 14 })
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; t.blob([0.012, 0.016, 0.012], magic, { at: [g[0] + Math.sin(a) * 0.063, g[1] - 0.005 + (i % 2) * 0.026, g[2] + Math.cos(a) * 0.063], seg: 6, glow: 1 }) }
    // Hrangsaipuia's bull horn, banded in brass
    t.rope([[0.21, 0.87, 0.09], [0.29, 0.79, 0.09], [0.33, 0.68, 0.04], [0.31, 0.57, -0.04]], (k) => 0.046 * (1 - k * 0.8), (_x, y) => (y > 0.845 || (y > 0.72 && y < 0.745) ? BRASS : blend('#2a1d18', '#8b6f55', Math.max(0, (y - 0.6) * 2.4))), { rows: 24, seg: 12 })
    // The hair knot under a white and red turban, with one lit bead and a hornbill's feather
    const h = f.p.head
    knot(f, hair)
    turban(h, [red, white, white], 0.04)
    h.cap([[0, 44], [90, 62], [180, 78]], 0.03, white)
    const eye = sk(0, 46, 0.082)
    h.blob([0.03, 0.03, 0.016], BRASS, { at: eye, rot: [-0.5, 0, 0], seg: 14 }); h.blob([0.019, 0.019, 0.018], magic, { at: [eye[0], eye[1] + 0.005, eye[2] + 0.01], rot: [-0.5, 0, 0], seg: 10, glow: 1 })
    const p = sk(100, 50, 0.07)
    h.rope([[p[0], p[1] - 0.03, p[2]], [p[0] + 0.03, p[1] + 0.17, p[2] - 0.04], [p[0] + 0.1, p[1] + 0.36, p[2] - 0.12]], (k) => 0.036 * Math.sin((0.12 + k * 0.84) * Math.PI) ** 0.6, (_x, y) => (y > p[1] + 0.29 ? magic : y > p[1] + 0.2 && y < p[1] + 0.26 ? black : '#fbf7ec'), { flat: 0.2, rows: 20, face: round })
    for (const s of [1, -1]) { const e = sk(92 * s, 104, 0.03); h.ring(0.022, 0.006, BRASS, { at: [e[0], e[1] - 0.02, e[2]], rot: [0, 0, Math.PI / 2], seg: 16, glow: 0.15 }) }
  },
}
