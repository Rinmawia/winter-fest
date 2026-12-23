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
  // A Sailo chief as Shakespear drew them: dark blue cloth with red lines, king-crow plumes in the hair knot, amber
  lal: (f) => {
    const t = f.p.torso
    const blue = '#1d2c56'
    const red = '#c22a2a'
    const cream = '#efe3c4'
    const hair = f.c.hair ?? '#15131a'
    const line = (k: number) => { const q = ((k % 1) + 1) % 1; return q < 0.16 ? red : q > 0.24 && q < 0.31 ? cream : q > 0.38 && q < 0.54 ? red : blue }
    feet(f)
    // The thangchhuah kawr, a short dark jacket with checks, under the cloth
    const check = (x: number, y: number) => (Math.sin(y * 150) > 0.86 ? red : Math.sin(x * 150) > 0.86 ? '#e3b53f' : '#191922')
    wrap(f, check, { low: 0.8, t: 0.02, rows: 34 })
    arms(f, (a, mirror) => {
      a.turn([[0.006, 0.066], [0.05, 0.036], [0.064, -0.03], [0.064, -0.16], [0.068, -0.25]], (_x, y) => (y < -0.21 ? red : y < -0.19 ? cream : '#191922'), { seg: 16, rows: 16, mirror })
      a.ring(0.04, 0.0105, BRASS, { at: [0, -0.375, 0], mirror, seg: 14, glow: 0.05 })
      a.ring(0.04, 0.0105, '#e9e4d6', { at: [0, -0.35, 0], mirror, seg: 14 })
    })
    wrap(f, (_x, y) => (y > 0.86 ? blue : line((y - 0.72) * 8)), { top: 0.95, low: 0.69, t: 0.042, rows: 26 })
    tails(f, (_x, y) => (y > -0.28 ? blue : y < -0.545 ? blue : line((y + 0.28) * 7.6)), { t: 0.054, low: -0.57, flare: 0.07, gap: -0.14, rows: 50 })
    t.ring(body(f, 0.94) + 0.036, 0.013, red, { sz: D, at: [0, 0.94, 0], scale: [1, 1.7, 1] })
    drapeOver(f, (u) => (u < 0.07 || u > 0.93 ? blue : line(u * 1.9)), 0.1, { hang: 0.5, out: 0.055 })
    // Two strings of amber, the most valued beads, and one of carnelian
    beads(t, (i) => (i % 3 ? '#f0a02c' : '#d9791a'), 22, 0.0175, 0.095, 0.035, 0.22)
    beads(t, (i) => (i % 4 ? '#f3b248' : '#c8641a'), 24, 0.02, 0.105, 0.11, 0.22)
    t.blob([0.028, 0.036, 0.018], '#f7bd55', { at: [0, 1.11, 0.185], glow: 0.35, seg: 10 })
    const h = f.p.head
    for (const s of [1, -1]) { const e = sk(92 * s, 104, 0.03); h.rope([[e[0], e[1] + 0.02, e[2]], [e[0], e[1] - 0.05, e[2]]], 0.004, red); h.blob([0.02, 0.026, 0.02], '#f0a02c', { at: [e[0], e[1] - 0.065, e[2]], glow: 0.25, seg: 9 }) }
    const [x, y, z] = knot(f, hair)
    // The dark turban band, then the long forked tail feathers of the king-crow
    turban(h, [blue, red, blue], 0.03)
    for (let i = 0; i < 7; i++) {
      const s = i - 3
      const lean = s * 0.055
      const up = 0.4 - Math.abs(s) * 0.035
      h.rope([[x + lean * 0.25, y + 0.03, z - 0.03], [x + lean, y + up * 0.62, z - 0.06], [x + lean * 1.9, y + up, z - 0.12], [x + lean * 3.1 + Math.sign(s || 1) * 0.045, y + up + 0.06, z - 0.2]], (k) => 0.021 * (0.35 + Math.sin(k * Math.PI) * 0.4 + k * 0.35) * Math.min(1, (1 - k) * 9 + 0.15), i % 2 ? '#14161d' : '#1f2a44', { flat: 0.25, rows: 16, face: round })
    }
    // The brass hairpin with a head shaped like a G
    h.rope([[x - 0.1, y + 0.03, z - 0.02], [x + 0.09, y + 0.05, z - 0.02]], 0.007, BRASS)
    h.ring(0.022, 0.0065, BRASS, { at: [x + 0.112, y + 0.05, z - 0.02], rot: [Math.PI / 2, 0, 0], seg: 14 })
    dah(f)
    // His haversack for tobacco, flint and steel
    t.blob([0.075, 0.07, 0.03], (_x, yy) => (yy < 0.77 ? red : yy < 0.79 ? cream : '#e9dfc6'), { e: 0.4, at: [-0.19, 0.8, 0.05], rot: [0, -1.2, 0] })
    t.rope([[-0.19, 0.87, 0.07], [-0.12, 1.12, 0.14], [0.08, 1.275, 0.06], [0.04, 1.1, -0.17], [-0.18, 0.87, -0.02]], 0.009, '#e9dfc6', { flat: 0.6, rows: 26 })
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
  // His looks are in no source, so this is a design of our own round what the stories do name: the dawibur
  // that held his magic, and the bull horn he took from Hrangsaipuia
  lalruanga: (f) => {
    const t = f.p.torso
    const night = '#241a3f'
    const deep = '#140f28'
    const gold = '#f0b83f'
    const red = '#a3202f'
    const magic = '#7dffc0'
    const hair = f.c.hair ?? '#15131a'
    feet(f)
    wrap(f, (_x, y) => blend(deep, night, Math.max(0, Math.min(1, (y - 0.7) * 2))), { top: 1.24, low: 0.69, t: 0.034, rows: 10 })
    const skirt = (_x: number, y: number) => Math.abs(y + 0.525) < 0.009 || Math.abs(y + 0.415) < 0.009 ? gold : blend(night, deep, Math.min(1, -y * 1.6))
    tails(f, skirt, { t: 0.052, low: -0.6, flare: 0.13, gap: -0.14, rows: 46 })
    // Woven diamonds round the hem, like the puan of the hills, but glowing
    const hemR = body(f, 0.74) + 0.052 + 0.13 * 0.8
    legs(f, (l, mirror) => { for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * Math.PI; l.blob([0.02, 0.02, 0.006], i % 2 ? magic : red, { e: 0.25, at: [Math.sin(a) * hemR - 0.088, -0.47, Math.cos(a) * hemR * (D + 0.06)], rot: [0, a, Math.PI / 4], mirror, seg: 8, glow: i % 2 ? 1 : 0.1 }) } })
    // The crossed front, edged in gold, and a red sash
    for (const s of [-1, 1]) t.rope([[0.07 * s, 1.268, 0.03], [0.058 * s, 1.2, 0.125], [-0.02 * s, 1.08, 0.158 + (s > 0 ? 0.004 : 0)], [-0.085 * s, 0.95, 0.138]], 0.017, s > 0 ? gold : red, { flat: 0.35, rows: 18, face: round })
    wrap(f, (_x, y) => (Math.abs(y - 0.9) < 0.012 ? gold : red), { top: 0.95, low: 0.85, t: 0.046, rows: 12 })
    t.rope([[0.07, 0.88, 0.165], [0.09, 0.76, 0.2], [0.082, 0.6, 0.215]], 0.03, (_x, y) => (y < 0.64 ? gold : red), { flat: 0.25, rows: 12, face: round })
    // Wide sleeves
    arms(f, (a, mirror) => {
      a.turn([[0.006, 0.07], [0.052, 0.038], [0.064, -0.06], [0.078, -0.2], [0.118, -0.36], [0.13, -0.41]], (_x, y) => (y < -0.385 ? gold : y < -0.345 ? red : blend(night, deep, -y * 1.6)), { seg: 20, rows: 24, mirror })
      a.turn([[0.12, -0.405], [0.05, -0.28]], deep, { seg: 18, mirror })
    })
    // A cloak of night with stars that follows him through the air
    const at = (u: number, w: number): P3 => { const a = Math.PI * (0.6 + u * 0.8); const r = 0.2 + 0.2 * w; return [Math.sin(a) * r * (1 + 0.05 * Math.sin(u * 26) * w), 1.262 - w * 1.0, Math.cos(a) * r * 0.95 - 0.02 - 0.08 * w] }
    const hem = (y: number) => (y < 0.29 ? gold : y < 0.33 ? red : blend('#1a1236', '#4a2a8a', Math.max(0, Math.min(1, (1.1 - y) * 0.9))))
    t.surf(34, 26, at, (_x, y) => hem(y))
    t.surf(34, 26, (u, w) => { const p = at(1 - u, w); return [p[0] * 0.975, p[1] - 0.003, p[2] * 0.975 + 0.004] }, (_x, y) => (y < 0.29 ? gold : red))
    for (let i = 0; i < 40; i++) { const p = at(0.05 + 0.9 * (Math.abs(Math.sin(i * 12.9898) * 43.7) % 1), 0.08 + 0.78 * (Math.abs(Math.sin(i * 78.233) * 43.7) % 1)); const k = 0.004 + (i % 3) * 0.0028; t.blob([k, k, 0.005], i % 4 ? '#ffffff' : magic, { at: [p[0] * 1.02, p[1], p[2] - 0.006], seg: 5, glow: 1 }) }
    for (const s of [1, -1]) t.blob([0.028, 0.028, 0.018], gold, { at: [0.125 * s, 1.235, 0.085], seg: 12, glow: 0.2 })
    beads(t, (i) => (i % 4 === 0 ? magic : i % 2 ? '#f0a02c' : red), 24, 0.0145, 0.092, 0.07, 0.3)
    // The dawibur: the gourd his magic lives in, shining through its stopper
    const g: P3 = [-0.235, 0.8, 0.09]
    t.blob([0.066, 0.07, 0.066], '#b9762e', { at: g }); t.blob([0.04, 0.042, 0.04], '#c98a3e', { at: [g[0], g[1] + 0.085, g[2]] }); t.blob([0.021, 0.03, 0.021], '#7a4a1e', { at: [g[0], g[1] + 0.135, g[2]] })
    t.blob([0.025, 0.02, 0.025], magic, { at: [g[0], g[1] + 0.168, g[2]], glow: 1, seg: 10 })
    t.ring(0.036, 0.008, red, { at: [g[0], g[1] + 0.052, g[2]], seg: 14 })
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; t.blob([0.012, 0.016, 0.012], magic, { at: [g[0] + Math.sin(a) * 0.063, g[1] - 0.005 + (i % 2) * 0.026, g[2] + Math.cos(a) * 0.063], seg: 6, glow: 1 }) }
    // Hrangsaipuia's bull horn, banded in brass
    t.rope([[0.21, 0.87, 0.09], [0.29, 0.79, 0.09], [0.33, 0.68, 0.04], [0.31, 0.57, -0.04]], (k) => 0.046 * (1 - k * 0.8), (_x, y) => (y > 0.845 ? gold : y > 0.72 && y < 0.745 ? gold : blend('#2a1d18', '#8b6f55', Math.max(0, (y - 0.6) * 2.4))), { rows: 24, seg: 12 })
    // Hair to the waist, a red turban with one eye of magic, and three plumes
    const h = f.p.head
    h.cap(LINE, 0.018, hair)
    drape(h, hair, 74, 286, -0.4, { out: 0.034, flare: 0.12, wave: 0.03 })
    for (const s of [1, -1]) h.rope([sk(70 * s, 72, 0.026), sk(74 * s, 104, 0.036), [0.19 * s, -0.02, 0.1], [0.165 * s, -0.17, 0.14]], (k) => 0.036 * (1 - k * 0.6) * Math.min(1, k * 8 + 0.4), shade(hair, 0.05), { flat: 0.6, face: round })
    turban(h, [red, gold, '#7c1626'], 0.042)
    h.cap([[0, 44], [90, 62], [180, 78]], 0.034, (x, _y, z) => (Math.sin(Math.atan2(x, z) * 14) > 0.75 ? '#7c1626' : red))
    const eye = sk(0, 42, 0.085)
    h.blob([0.044, 0.044, 0.02], gold, { at: eye, rot: [-0.6, 0, 0], seg: 16 }); h.blob([0.029, 0.029, 0.022], magic, { at: [eye[0], eye[1] + 0.008, eye[2] + 0.013], rot: [-0.6, 0, 0], seg: 12, glow: 1 })
    for (const s of [-1, 0, 1]) h.rope([[eye[0], eye[1] + 0.03, eye[2] - 0.02], [s * 0.05, eye[1] + 0.17, eye[2] - 0.05], [s * 0.125, eye[1] + 0.3 - Math.abs(s) * 0.05, eye[2] - 0.15]], (k) => 0.032 * Math.sin((0.12 + k * 0.82) * Math.PI) ** 0.7, (_x, y) => (y > eye[1] + 0.2 - Math.abs(s) * 0.03 ? magic : s ? '#3a2a78' : '#5a3fb0'), { flat: 0.2, rows: 16, glow: 0.3, face: () => new THREE.Vector3(0, 0, 1) })
    for (const s of [1, -1]) { const e = sk(92 * s, 104, 0.03); h.ring(0.026, 0.006, gold, { at: [e[0], e[1] - 0.02, e[2]], rot: [0, 0, Math.PI / 2], seg: 16, glow: 0.15 }) }
  },
}
