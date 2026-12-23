import * as THREE from 'three'
import { type Clay, HEAD, type P3, blend, curve, shade, skull } from './clay.ts'
import { type Build, type Fit, HIPS, JOINT, LINE, SLIM, arms, bowAt, body, buttons, drape, edges, front, lapels, legs, shoe, sk, sleeve, tails, trousers, wrap } from './wardrobe.ts'

/**
 * Clothes, hair and gear in the style of anime. Eight costumes of our own, taken apart so that players put
 * them together or mix them. All of it is original: keep real characters and their costumes out of here.
 * wardrobe.ts imports this file, so nothing here may call into it before a piece is built.
 */
type Paint = (x: number, y: number, z: number) => string
const D = 0.76
const TAU = Math.PI * 2
const GOLD = '#e6b84f'
const STEEL = '#c3ccd8'
const INK = '#1b1c20'
const CREAM = '#f6efe0'
const WHITE = '#f6f7fa'
const round = (p: THREE.Vector3) => p.clone().setY(0).normalize()
const dice = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }

/** A flat star facing +z with `n` points. */
const star = (k: Clay, c: string, r: number, at: P3, { n = 5, glow = 0, deep = 0.45, rot = [0, 0, 0] as P3 } = {}) => k.surf(n * 2, 3, (u, w) => {
  const a = u * TAU
  const q = (Math.round(u * n * 2) % 2 ? r * deep : r) * Math.sin(w * Math.PI) ** 0.5
  return [Math.sin(a) * q, Math.cos(a) * q, (0.5 - w) * r * 0.4]
}, c, true, { at, rot, glow })
/** A zigzag, for lightning. */
const bolt = (k: Clay, c: string, at: P3, size: number) => k.rope([[0.5, 1, 0], [-0.35, 0.1, 0], [0.3, 0.05, 0], [-0.45, -1, 0]].map(([x, y, z]): P3 => [at[0] + x * size, at[1] + y * size, at[2] + z]), (t) => size * 0.24 * (1 - t * 0.8), c, { flat: 0.4, rows: 18, seg: 6, glow: 1 })
/** A patch that follows the head: from `a` to `b` degrees round, from `top` to `low` degrees down. */
const patch = (h: Clay, c: string | Paint, a: number, b: number, top: number, low: number, out: number, glow = 0) => h.surf(22, 8, (u, w) => skull(a + (b - a) * u, top + (low - top) * w, out * Math.min(1, Math.min(u, 1 - u) * 12 + 0.2, Math.min(w, 1 - w) * 8 + 0.2)), c, false, { glow })
/** A scarf round the neck. */
const muffler = (f: Fit, c: string) => { f.p.torso.ring(0.092, 0.036, c, { at: [0, 1.268, 0], rot: [0.1, 0, 0] }); f.p.torso.ring(0.086, 0.03, shade(c, 0.07), { at: [0, 1.3, 0.004], rot: [-0.08, 0, 0.07] }) }
/** Two long scarf ends flying behind. */
const streamers = (f: Fit, c: string, tip: string, glow = 0) => {
  for (const [s, l] of [[1, 0.8], [-1, 0.62]] as const) {
    const at = (k: number): P3 => [0.05 * s + 0.2 * s * k + 0.035 * Math.sin(k * 7), 1.27 - l * k * 0.85 + 0.03 * Math.sin(k * 9), -0.1 - 0.3 * Math.sin(k * 1.9)]
    f.p.torso.rope([0, 0.15, 0.3, 0.45, 0.6, 0.72].map(at), 0.05, c, { flat: 0.2, rows: 18, face: round })
    f.p.torso.rope([0.71, 0.82, 0.92, 1].map(at), (t) => 0.05 * (1 - t * 0.75), tip, { flat: 0.2, rows: 10, face: round, glow })
  }
}
/** The crossed front of a robe. */
const crossed = (f: Fit, c: string, under: string, t = 0.03) => { for (const s of [-1, 1]) f.p.torso.rope([[0.072 * s, 1.27, 0.02], [0.062 * s, 1.2, front(f, 1.2, t) - 0.012], [-0.012 * s, 1.08, front(f, 1.08, t) + (s > 0 ? 0.006 : 0)], [-0.075 * s, 0.95, front(f, 0.95, t) - 0.012]], 0.02, s > 0 ? c : under, { flat: 0.35, rows: 18, face: round }) }
/** Wide sleeves, open at the wrist. */
const wide = (f: Fit, c: string | Paint, trim: string, w = 0.075, len = 0.4) => arms(f, (a, mirror) => {
  const b = 0.05 * f.girth
  a.turn([[0.006, 0.074], [b + 0.026, 0.04], [b + 0.034, -0.06], [b + w * 0.6, -len * 0.6], [b + w, -len]], c, { seg: 20, rows: 18, mirror })
  a.turn([[b + w - 0.004, -len], [b, -len * 0.7]], shade(trim, -0.3), { seg: 18, mirror })
  a.ring(b + w - 0.002, 0.01, trim, { at: [0, -len, 0], mirror, seg: 20 })
})
/** Boots in one piece, up to `top`. Says whether the leg of the boot shows. */
const boots = (f: Fit, c: string, { top = -0.36, sole = shade(c, -0.4), cuff = '' } = {}) => {
  shoe(f, c, { sole, h: 0.03, w: 0.06, l: 0.135 })
  // Wide trousers fall over the boot
  if (!SLIM.has(f.bottom)) return false
  legs(f, (l, mirror) => { l.turn([[0.076, top], [0.072, (top - 0.62) / 2], [0.06, -0.62], [0.062, -0.69]], c, { seg: 16, mirror }); l.ring(0.074, cuff ? 0.013 : 0.007, cuff || shade(c, 0.15), { at: [0, top, 0], mirror, seg: 16 }) })
  return true
}
/** Long hair at the front corners and a straight fringe. */
const fringe = (h: Clay, c: string, low: number, n = 9, half = 46) => { for (let i = 0; i < n; i++) { const k = (i / (n - 1)) * 2 - 1; h.lock([sk(k * half * 0.5, 14, 0.02), sk(k * half * 0.9, 42, 0.038), sk(k * half, low, 0.02)], 0.046, shade(c, i % 2 ? 0.05 : -0.03), { tip: 0.5 }) } }
/** A pair of high tails, `low` metres above the neck joint at the tip. */
const twin = (h: Clay, c: string, low: number, tie: string, curl = 0) => {
  for (const s of [1, -1]) {
    const p = sk(100 * s, 52, 0.03)
    h.ring(0.034, 0.016, tie, { at: p, rot: [0, 0, -0.9 * s], seg: 12 })
    const pts = Array.from({ length: 9 }, (_, i): P3 => { const k = i / 8; return [p[0] + s * (0.13 * Math.sin(Math.min(1, k * 1.6) * 1.7) + curl * Math.sin(k * 13) * k), p[1] + 0.05 * Math.sin(Math.min(1, k * 4) * Math.PI) + (low - p[1]) * k, p[2] - 0.05 * Math.sin(k * 3) + curl * Math.cos(k * 13) * k] })
    h.rope(pts, (t) => 0.082 * Math.sin((0.13 + t * 0.85) * Math.PI) ** 0.7 + 0.004, (x, y) => (Math.sin(x * 90 + y * 26) > 0.25 ? c : shade(c, -0.12)), { flat: 0.75, seg: 10, rows: 30, face: round })
  }
}
const foxEars = (h: Clay, c: string, inner: string, tip: string) => {
  for (const s of [1, -1]) {
    const [x, y, z] = sk(62 * s, 24, 0)
    const cone = (r: number, up: number, dz: number, col: string | Paint) => h.surf(12, 7, (u, w) => { const a = u * TAU; const q = r * (1 - w) ** 0.8; return [x + s * 0.07 * w + Math.sin(a) * q, y - 0.03 + up * w, z + dz + Math.cos(a) * q * 0.45] }, col, true)
    cone(0.082, 0.23, 0, (_x, yy) => (yy > y + 0.13 ? tip : c)); cone(0.05, 0.16, 0.022, inner)
  }
}
/** Fox tails in a fan. */
const brushes = (t: Clay, n: number, c: string, tip: string, glow = 0) => {
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0 : (i / (n - 1)) * 2 - 1
    const at = (q: number): P3 => [Math.sin(k * 1.15) * 0.62 * q ** 1.1, 0.8 + Math.cos(k * 1.15) * 0.52 * q ** 1.4 - 0.1 * Math.sin(q * Math.PI), -0.12 - 0.3 * Math.sin(q * 2) - Math.abs(k) * 0.02]
    t.rope([0, 0.2, 0.4, 0.6, 0.8].map(at), (q) => 0.022 + 0.06 * Math.sin(Math.min(1, q * 0.75) * Math.PI * 0.7), i % 2 ? c : shade(c, -0.05), { seg: 10, rows: 16 })
    t.rope([0.76, 0.86, 0.95, 1.04].map(at), (q) => 0.078 * (1 - q) ** 0.7 + 0.002, tip, { seg: 10, rows: 9, glow })
  }
}

/** From coral through pink to gold, for the stage pieces. */
const mix = (k: number) => (k < 0.5 ? blend('#ff7f6e', '#ff9ec7', k * 2) : blend('#ff9ec7', '#ffd166', k * 2 - 1))

type Rack = Record<string, Build>
export const ANIME_HAIR: Rack = {
  twintails: (f, c) => { const h = f.p.head; h.cap(LINE, 0.018, c); fringe(h, c, 72, 8); for (const s of [1, -1]) h.lock([sk(60 * s, 56, 0.02), sk(68 * s, 92, 0.03), sk(64 * s, 124, 0.028)], 0.036, shade(c, 0.05), { tip: 0.2 }); twin(h, c, -0.32, '#c83313') },
  hero: (f, c) => {
    // Big swept spikes, as if there were always a wind
    const h = f.p.head
    h.cap(LINE, 0.02, c)
    const flat = sk(0, 10, 0.1)[1] < HEAD.up + HEAD.y + 0.05
    for (let i = 0; i < 34; i++) {
      const phi = ((i * 137.5) % 360) - 180
      const th = flat ? 78 + dice(i) * 34 : 8 + dice(i) * 84
      if (th > curve(LINE, Math.abs(phi)) - 8) continue
      const p = sk(phi, th, 0.01)
      const q = sk(phi, th - 10, 0.13 + dice(i + 40) * 0.09)
      h.rope([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.01, (p[2] + q[2]) / 2], [q[0] * 1.06, q[1] + 0.06, q[2] - 0.06]], (k) => 0.088 * (1 - k) ** 0.85 + 0.002, shade(c, i % 3 ? 0 : 0.05), { seg: 8, rows: 7 })
    }
    for (const [a, b, th] of [[-22, -36, 76], [-8, -12, 84], [6, 12, 74], [20, 38, 82]] as const) h.lock([sk(a, 20, 0.03), sk((a + b) / 2, 46, 0.055), sk(b, th, 0.022)], 0.062, shade(c, th > 80 ? 0.05 : -0.03), { tip: 0.04, thick: 0.45 })
    for (const s of [1, -1]) h.lock([sk(64 * s, 62, 0.02), sk(72 * s, 92, 0.035), sk(76 * s, 114, 0.06)], 0.05, c, { tip: 0.04 })
  },
  princess: (f, c) => { const h = f.p.head; h.cap(LINE, 0.022, c); drape(h, c, 64, 296, -0.5, { out: 0.034 }); fringe(h, c, 74, 10); for (const s of [1, -1]) h.rope([sk(58 * s, 62, 0.03), sk(62 * s, 100, 0.036), [0.2 * s, 0.09, 0.13], [0.198 * s, 0.04, 0.13]], () => 0.042, shade(c, 0.05), { flat: 0.45, rows: 14, face: round }) },
  sidebraid: (f, c) => {
    const h = f.p.head
    const hair = c
    h.cap(LINE, 0.018, hair); fringe(h, hair, 70, 6, 42)
    for (const s of [1, -1]) h.lock([sk(66 * s, 60, 0.02), sk(74 * s, 96, 0.034), sk(70 * s, 124, 0.03)], 0.05, shade(hair, 0.05), { tip: 0.3 })
    for (let i = 0; i < 9; i++) for (const k of [1, -1]) h.blob([0.036 - i * 0.0016, 0.034, 0.034 - i * 0.0016], shade(hair, k > 0 ? 0.06 : -0.05), { at: [0.2 - i * 0.006 + k * 0.015, 0.08 - i * 0.045 - (k > 0 ? 0.02 : 0), 0.06 + i * 0.012], rot: [0, 0, 0.5 * k], seg: 8 })
    bowAt(h, '#2fb5a8', [0.15, -0.34, 0.17], 0.7)
  },
  longbraid: (f, c) => {
    const h = f.p.head
    const hair = c
    const red = '#b3242c'
    h.cap(LINE, 0.018, hair)
    for (let i = 0; i < 9; i++) { const a = -60 + i * 15; h.lock([sk(a, 54, 0.016), sk(a * 0.9, 28, 0.032), sk(a * 0.5, 5, 0.03)], 0.046, shade(hair, i % 2 ? 0.1 : 0), { tip: 0.5 }) }
    for (const s of [1, -1]) h.lock([sk(24 * s, 46, 0.02), sk(46 * s, 72, 0.045), sk(56 * s, 108, 0.03)], 0.03, shade(hair, 0.06), { tip: 0.08 })
    h.ring(0.05, 0.02, red, { at: sk(180, 92, 0.03), rot: [1.2, 0, 0], seg: 14 })
    for (let i = 0; i < 15; i++) for (const k of [1, -1]) h.blob([0.044 - i * 0.0014, 0.042, 0.04 - i * 0.0012], shade(hair, k > 0 ? 0.08 : -0.04), { at: [k * 0.018, 0.2 - i * 0.05 - (k > 0 ? 0.024 : 0), -0.28 - 0.03 * Math.sin(i * 0.3)], rot: [0, 0, 0.5 * k], seg: 8 })
    h.ring(0.024, 0.012, red, { at: [0, -0.56, -0.27], seg: 12 }); h.lock([[0, -0.56, -0.27], [0, -0.63, -0.275], [0.01, -0.7, -0.26]], 0.036, hair)
  },
  fadebob: (f, c) => {
    const h = f.p.head
    const fade: Paint = (_x, y) => blend(c, '#ffd166', Math.max(0, Math.min(1, (0.3 - y) / 0.3)))
    h.cap(LINE, 0.026, c)
    for (let i = 0; i < 17; i++) { const a = 62 + i * 14.75; const left = a < 180 ? 1 - Math.abs(a - 90) / 90 : 0; const low = 0.06 - 0.17 * Math.max(0, left); const p = sk(a, 88, 0.04); h.rope([sk(a, 30, 0.028), sk(a, 62, 0.036), p, [p[0] * 1.03, (p[1] + low) / 2, p[2] * 1.03], [p[0] * 0.92, low, p[2] * 0.92]], (k) => 0.05 * (1 - k * k * 0.7), fade, { flat: 0.45, rows: 20, face: round }) }
    for (const [a, b, th] of [[26, 10, 78], [22, -8, 74], [18, -26, 80], [14, -44, 92], [34, 32, 84], [38, 50, 100]] as const) h.lock([sk(a, 14, 0.03), sk((a + b) / 2, 44, 0.05), sk(b, th, 0.022)], 0.054, th > 90 ? fade : shade(c, th > 78 ? 0.1 : 0), { tip: 0.15 })
  },
}
export const ANIME_TOPS: Rack = {
  uniform: (f, c) => {
    // A white school blouse with a wide square collar and a ribbon
    const w = '#f6f7fa'
    const r = wrap(f, w, { low: 0.8, t: 0.022 }); f.p.torso.ring(r - 0.006, 0.01, shade(w, -0.12), { sz: D, at: [0, 0.8, 0] }); sleeve(f, w, { len: 0.24, t: 0.028, puff: 0.012, cuff: c })
    for (const s of [1, -1]) f.p.torso.rope([[0.05 * s, 1.284, -0.07], [0.09 * s, 1.268, 0.02], [0.07 * s, 1.18, front(f, 1.18, 0.02)], [0.008 * s, 1.09, front(f, 1.09, 0.036)]], (t) => 0.036 * (1 - t * 0.45), c, { flat: 0.25, rows: 16, face: round })
    if (f.under) return
    f.p.torso.blob([0.12, 0.075, 0.014], c, { e: 0.25, at: [0, 1.19, -front(f, 1.19, 0.026)], rot: [0.12, 0, 0] })
    bowAt(f.p.torso, '#c8202c', [0, 1.075, front(f, 1.075, 0.05)], 0.95)
  },
  stormplate: (f, c) => {
    const t = f.p.torso
    const slate = c
    const cyan = '#46e0ff'
    const plate = blend(c, '#8fa3bd', 0.3)
    wrap(f, slate, { low: 0.76, t: 0.022 })
    if (f.under) return
    t.turn([[body(f, 1.15) + 0.036, 1.15], [body(f, 1.08) + 0.044, 1.08], [body(f, 0.98) + 0.036, 0.99]], (_x, y) => (y > 1.13 || y < 1.005 ? cyan : plate), { sz: D, rows: 14 })
    t.ring(body(f, 0.9) + 0.024, 0.02, shade(c, 0.2), { sz: D, at: [0, 0.9, 0], scale: [1, 1.7, 1] }); bolt(t, cyan, [0, 0.9, front(f, 0.9, 0.062)], 0.038)
    sleeve(f, slate, { t: 0.02 })
    arms(f, (a, mirror) => { for (const [y, r] of [[0.03, 0.088], [-0.03, 0.082], [-0.085, 0.076]] as const) a.turn([[0.01, y + 0.045], [r, y + 0.012], [r + 0.008, y - 0.026]], y > 0 ? plate : shade(plate, -0.14), { seg: 16, mirror }) })
  },
  waistcoat: (f, c) => {
    const r = wrap(f, WHITE, { low: 0.84, t: 0.012 }); sleeve(f, WHITE, { t: 0.022, puff: 0.03, cuff: WHITE })
    wrap(f, c, { top: 1.2, low: 0.83, t: 0.026 }); f.p.torso.ring(r + 0.008, 0.008, GOLD, { sz: D, at: [0, 0.832, 0] })
    buttons(f, GOLD, [1.12, 1.04, 0.96, 0.88], 0, (y) => front(f, y, f.under ? 0.018 : 0.03))
    for (const s of [1, -1]) f.p.torso.rope([[0.05 * s, 1.284, -0.06], [0.08 * s, 1.272, 0.02], [0.02 * s, 1.215, 0.1]], 0.024, WHITE, { flat: 0.35 })
    f.p.torso.blob([0.022, 0.05, 0.014], WHITE, { at: [0, 1.185, front(f, 1.185, 0.016)], seg: 10 })
  },
  cometdress: (f, c) => {
    const t = f.p.torso
    const mint = c
    const deep = blend(c, '#0c3a4a', 0.62)
    const lit = '#ffe89a'
    wrap(f, mint, { top: 1.2, low: 0.86, t: 0.018 }); wrap(f, '#ffffff', { top: 1.262, low: 1.16, t: 0.014 })
    t.turn([[body(f, 1.1) + 0.03, 1.12], [body(f, 1.02) + 0.03, 1.02], [body(f, 0.92) + 0.03, 0.9]], (x, _y, z) => (Math.abs(Math.atan2(x, z)) < 0.36 ? '#ffffff' : deep), { sz: D, seg: 40 })
    if (f.under) return
    for (const y of [1.12, 0.9]) t.ring(body(f, y) + 0.032, 0.009, GOLD, { sz: D, at: [0, y, 0], seg: 28 })
    arms(f, (a, mirror) => { a.blob([0.092, 0.082, 0.092], mint, { at: [0, 0.0, 0], mirror }); a.ring(0.062, 0.013, GOLD, { at: [0, -0.075, 0], mirror, seg: 14 }) })
    star(t, lit, 0.055, [0, 1.17, front(f, 1.17, 0.045)], { n: 6, glow: 1 })
    for (const s of [1, -1]) t.rope([[0.04 * s, 1.16, front(f, 1.16, 0.03)], [0.1 * s, 1.2, 0.1], [0.12 * s, 1.265, 0]], 0.026, deep, { flat: 0.3, rows: 14, face: round })
  },
  peaktunic: (f, c) => {
    const t = f.p.torso
    const jade = c
    wrap(f, CREAM, { top: 1.255, low: 0.74, t: 0.026, flare: 0.018 })
    t.ring(0.074, 0.018, jade, { at: [0, 1.272, 0], rot: [0.1, 0, 0], scale: [1, 1.4, 1] })
    if (f.under) return
    t.rope([[0.03, 1.285, 0.07], [0.1, 1.2, front(f, 1.2, 0.0)], [0.145, 1.08, front(f, 1.08, -0.03)], [0.15, 0.94, front(f, 0.94, -0.035)]], 0.012, jade, { rows: 18 })
    for (const [x, y, z] of [[0.075, 1.225, -0.002], [0.13, 1.12, -0.01], [0.152, 1.0, -0.026]] as const) { const p: P3 = [x, y, front(f, y, z) + 0.012]; t.rope([[p[0] - 0.035, p[1], p[2] + 0.008], [p[0] + 0.03, p[1] - 0.004, p[2] - 0.012]], 0.007, jade, { seg: 6 }); t.blob([0.012, 0.012, 0.01], GOLD, { at: [p[0] - 0.034, p[1], p[2] + 0.01], seg: 8 }) }
    tails(f, (_x, y) => (y < -0.3 ? jade : CREAM), { t: 0.046, low: -0.34, flare: 0.05, gap: 0.5, rows: 20 })
    for (const [x, y, s, tone] of [[-0.05, 1.03, 0.07, shade(jade, 0.25)], [0.045, 1.04, 0.09, jade]] as const) t.rope([[x, y + s, -front(f, y, 0.034)], [x, y - s * 0.7, -front(f, y, 0.034)]], (k) => 0.004 + s * 0.95 * k, tone, { flat: 0.06, rows: 8, seg: 8, face: round })
    f.p.armL.turn([[0.006, 0.07], [0.074, 0.036], [0.082, -0.06], [0.088, -0.22], [0.096, -0.34]], (_x, y) => (y < -0.31 ? jade : CREAM), { seg: 18, rows: 18 })
    f.p.armR.ring(0.056, 0.012, GOLD, { at: [0, -0.1, 0], mirror: true, seg: 16 })
    f.p.torso.ring(body(f, 0.9) + 0.028, 0.024, '#b3242c', { sz: D, at: [0, 0.9, 0], scale: [1, 1.8, 1] })
  },
  soundtop: (f, c) => {
    const t = f.p.torso
    const night = c
    wrap(f, night, { top: 1.2, low: 0.86, t: 0.014 })
    if (f.under) return
    for (let i = 0; i < 11; i++) { const x = (i - 5) * 0.02; const l = 0.012 + 0.036 * Math.abs(Math.sin(i * 1.3 + 0.6)); t.blob([0.006, l, 0.006], mix(i / 10), { e: 0.4, at: [x, 1.07, front(f, 1.07, 0.018) - Math.abs(x) * 0.25], seg: 6, glow: 1 }) }
  },
}
export const ANIME_OUTERS: Rack = {
  gakuran: (f, c) => {
    const r = wrap(f, c, { top: 1.255, low: 0.78, t: 0.042, gap: 0.02 }); f.p.torso.ring(r - 0.006, 0.008, shade(c, -0.2), { sz: D, at: [0, 0.78, 0] })
    f.p.torso.turn([[0.076, 1.32], [0.08, 1.29], [0.092, 1.25]], shade(c, 0.06), { seg: 24 }); buttons(f, GOLD, [1.17, 1.08, 0.99, 0.9, 0.82], 0, (y) => front(f, y, 0.05))
    sleeve(f, c, { t: 0.034, puff: 0.006 }); arms(f, (a, mirror) => { for (const y of [-0.36, -0.385]) a.blob([0.008, 0.008, 0.008], GOLD, { at: [0.07, y, 0.02], mirror, seg: 7 }) })
  },
  haori: (f, c) => {
    // Rolling clouds along the hem and the sleeves
    const cloud = (low: number): Paint => (x, y, z) => { const k = y - low - 0.035 * Math.abs(Math.sin(Math.atan2(x, z) * 5)); return k < 0.05 ? CREAM : k < 0.062 ? GOLD : c }
    wrap(f, c, { top: 1.25, low: 0.73, t: 0.05, flare: 0.02, gap: 0.34 }); tails(f, cloud(-0.3), { t: 0.066, low: -0.3, flare: 0.05, gap: 0.34, rows: 34, seg: 60 })
    edges(f, CREAM, { gap: 0.34, t: 0.05, flare: 0.02, low: 0.74, w: 0.015 }); f.p.torso.ring(0.088, 0.017, CREAM, { at: [0, 1.262, -0.008], rot: [0.2, 0, 0] })
    wide(f, cloud(-0.4), CREAM, 0.09); f.p.torso.rope([[-0.06, 1.02, front(f, 1.02, 0.045)], [0, 0.995, front(f, 1, 0.062)], [0.06, 1.02, front(f, 1.02, 0.045)]], 0.007, '#c8202c')
  },
  wanderer: (f, c) => {
    // A travelling cloak, clasped at one shoulder
    const at = (u: number, w: number, d = 0): P3 => { const a = 0.35 + u * (TAU - 0.95); const r = 0.1 + 0.24 * Math.min(1, w * 3) ** 0.45 + 0.07 * w - d; return [Math.sin(a) * r * f.girth * (1 + 0.03 * Math.sin(u * 40) * w), 1.285 - 0.85 * w ** 1.15, Math.cos(a) * r * 0.86 * (1 + 0.03 * Math.sin(u * 40) * w)] }
    f.p.torso.surf(44, 18, (u, w) => at(u, w), (_x, y) => (y < 0.47 ? shade(c, 0.35) : c)); f.p.torso.surf(44, 14, (u, w) => at(1 - u, w, 0.008), shade(c, -0.3))
    f.p.torso.rope([[0.06, 1.24, 0.1], [0.13, 1.28, 0.03], [0.1, 1.3, -0.08], [-0.02, 1.3, -0.12], [-0.12, 1.29, -0.03], [-0.09, 1.25, 0.09], [0.05, 1.22, 0.13]], 0.04, shade(c, 0.08), { rows: 26, seg: 10 }); star(f.p.torso, GOLD, 0.036, [0.09, 1.215, 0.165], { n: 8, glow: 0.2, rot: [0, 0.4, 0] })
  },
  captain: (f, c) => {
    const t = f.p.torso
    const plum = c
    const teal = '#2fb5a8'
    wrap(f, plum, { top: 1.248, low: 0.73, t: 0.05, flare: 0.02, gap: 0.42 }); tails(f, (_x, y) => (y < -0.36 ? teal : plum), { t: 0.068, low: -0.4, flare: 0.1, gap: 0.5, rows: 20, trim: GOLD })
    edges(f, GOLD, { gap: 0.42, t: 0.05, flare: 0.02, low: 0.74, w: 0.012 }); lapels(f, teal, 0.056, { gap: 0.46, down: 0.98, w: 0.05 })
    for (const s of [1, -1]) for (const y of [1.06, 0.98, 0.9]) { const r = body(f, y) + 0.056; t.blob([0.014, 0.014, 0.008], GOLD, { at: [Math.sin(0.62 * s) * r, y, Math.cos(0.62) * r * D], rot: [0, 0.62 * s, 0], seg: 10, glow: 0.15 }) }
    sleeve(f, plum, { t: 0.034, puff: 0.02 })
    arms(f, (a, mirror) => { a.turn([[0.088, -0.31], [0.1, -0.33], [0.092, -0.42]], teal, { seg: 16, mirror }); a.ring(0.1, 0.007, GOLD, { at: [0, -0.325, 0], mirror, seg: 16 }); a.turn([[0.078, -0.41], [0.07, -0.435]], CREAM, { seg: 16, mirror }); a.blob([0.038, 0.02, 0.05], GOLD, { e: 0.6, at: [0.05, 0.05, 0], mirror }); for (let i = 0; i < 5; i++) a.rope([[0.088, 0.045, -0.036 + i * 0.018], [0.1, -0.015, -0.036 + i * 0.018]], 0.007, GOLD, { mirror, seg: 5 }) })
  },
  templerobe: (f, c) => {
    const t = f.p.torso
    const violet = c === INK ? '#5b3fa0' : c
    wrap(f, CREAM, { low: 0.76, t: 0.034 }); crossed(f, violet, blend(violet, WHITE, 0.7), 0.04)
    tails(f, (_x, y) => (y < -0.27 ? violet : CREAM), { t: 0.058, low: -0.31, flare: 0.05, gap: 0.95, rows: 20 })
    t.ring(body(f, 0.91) + 0.04, 0.026, violet, { sz: D, at: [0, 0.91, 0], scale: [1, 1.7, 1] }); t.ring(body(f, 0.91) + 0.06, 0.007, GOLD, { sz: D, at: [0, 0.91, 0] })
    wide(f, (_x, y) => (y < -0.33 ? violet : CREAM), GOLD, 0.085)
  },
  mechachest: (f, c) => {
    const t = f.p.torso
    const white = '#eef1f5'
    const orange = c === INK || c === '#f4f2ec' ? '#f0762a' : c
    const suit = '#2b2f3a'
    const lit = '#5ff0ff'
    wrap(f, suit, { low: 0.84, t: 0.03 }); sleeve(f, suit, { t: 0.022 })
    const z = front(f, 1.1, 0.026)
    for (const s of [1, -1]) { t.blob([0.082, 0.078, 0.05], white, { e: 0.35, at: [0.086 * s, 1.12, z - 0.006], rot: [0.12, 0.36 * s, 0] }); t.blob([0.05, 0.012, 0.012], orange, { e: 0.4, at: [0.1 * s, 1.165, z + 0.036], rot: [0.1, 0.36 * s, 0.16 * s] }) }
    t.blob([0.044, 0.044, 0.028], suit, { at: [0, 1.09, z + 0.036], seg: 18 }); t.blob([0.031, 0.031, 0.028], lit, { at: [0, 1.09, z + 0.046], seg: 16, glow: 1 })
    for (const y of [0.99, 0.945]) t.blob([0.1, 0.018, 0.03], y > 0.96 ? white : orange, { e: 0.4, at: [0, y, front(f, y, 0.022)] })
    t.ring(body(f, 0.87) + 0.032, 0.022, white, { sz: D, at: [0, 0.87, 0], scale: [1, 1.5, 1] }); t.blob([0.04, 0.034, 0.02], orange, { e: 0.4, at: [0, 0.87, front(f, 0.87, 0.052)] })
    for (const s of [1, -1]) t.blob([0.03, 0.07, 0.07], white, { e: 0.35, at: [(body(f, 0.8) + 0.03) * s, 0.8, 0], rot: [0, 0, 0.18 * s] })
    t.ring(0.09, 0.024, orange, { at: [0, 1.262, 0], rot: [0.1, 0, 0] })
    arms(f, (a, mirror) => {
      a.blob([0.1, 0.075, 0.1], white, { e: 0.45, at: [0.026, 0.04, 0], rot: [0, 0, -0.15], mirror }); a.blob([0.02, 0.05, 0.06], orange, { e: 0.4, at: [0.12, 0.035, 0], rot: [0, 0, -0.15], mirror })
      a.blob([0.066, 0.085, 0.07], white, { e: 0.4, at: [0.004, -0.32, 0], mirror }); a.blob([0.012, 0.055, 0.02], lit, { e: 0.4, at: [0.066, -0.32, 0], mirror, glow: 1 })
    })
  },
  foxrobe: (f, c) => {
    const t = f.p.torso
    const red = c === INK ? '#a8283c' : c
    const fire = '#6fc8ff'
    wrap(f, red, { low: 0.76, t: 0.036 }); crossed(f, CREAM, INK, 0.042)
    tails(f, (_x, y) => blend(red, CREAM, Math.max(0, Math.min(1, (-y - 0.34) / 0.2))), { t: 0.05, low: -0.6, flare: 0.07, gap: -0.12, rows: 26 })
    legs(f, (l, mirror) => { for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * Math.PI; const r = body(f, 0.74) + 0.1; l.lock([[Math.sin(a) * r - JOINT.hipX, -0.42, Math.cos(a) * r * 0.82], [Math.sin(a + 0.05) * r - JOINT.hipX, -0.36, Math.cos(a + 0.05) * r * 0.82], [Math.sin(a) * (r - 0.004) - JOINT.hipX, -0.29, Math.cos(a) * (r - 0.004) * 0.82]], 0.018, fire, { mirror, glow: 0.9 }) } })
    t.turn([[body(f, 0.97) + 0.046, 0.975], [body(f, 0.9) + 0.056, 0.9], [body(f, 0.84) + 0.05, 0.83]], (_x, y) => (Math.abs(y - 0.9) < 0.014 ? GOLD : INK), { sz: D, rows: 14, seg: 28 })
    bowAt(t, GOLD, [0, 0.93, -front(f, 0.93, 0.07)], 1.6, [0, Math.PI, 0])
    wide(f, (_x, y) => blend(red, CREAM, Math.max(0, Math.min(1, (-y - 0.2) / 0.16))), GOLD, 0.095)
  },
  stagecoat: (f, c) => {
    const t = f.p.torso
    const coral = '#ff7f6e'
    const gold = '#ffd166'
    const base = c === INK ? '#f7f3ff' : c
    wrap(f, base, { top: 1.25, low: 0.97, t: 0.046, gap: 0.55 }); edges(f, coral, { gap: 0.55, t: 0.048, low: 0.98, w: 0.01 }); t.turn([[0.125, 1.35], [0.1, 1.3], [0.084, 1.24]], base, { gap: 0.7, seg: 26 })
    arms(f, (a, mirror) => { a.turn([[0.006, 0.07], [0.078, 0.036], [0.084, -0.06], [0.088, -0.2], [0.112, -0.36]], (_x, y) => (y < -0.1 ? blend(base, mix((-y - 0.1) / 0.26), Math.min(1, (-y - 0.1) * 5)) : base), { seg: 20, rows: 18, mirror, glow: 0.25 }); a.ring(0.11, 0.008, gold, { at: [0, -0.36, 0], mirror, seg: 20, glow: 1 }) })
  },
}
export const ANIME_BOTTOMS: Rack = {
  hakama: (f, c) => { HIPS(f, c, 0.02); trousers(f, (x, _y, z) => (Math.sin(Math.atan2(x, z) * 9) > 0.55 ? shade(c, -0.28) : c), [0.106, 0.128, 0.15], { low: -0.68, rows: 6, seg: 44 }); if (f.low > 0.86) { f.p.torso.ring(body(f, 0.89) + 0.012, 0.018, shade(c, -0.15), { sz: D + 0.02, at: [0, 0.89, 0], scale: [1, 1.6, 1] }); bowAt(f.p.torso, shade(c, -0.15), [0, 0.885, front(f, 0.885, 0.04)], 0.7) } },
  ninjapants: (f, c) => {
    HIPS(f, c, 0.014); trousers(f, c, [0.092, 0.086, 0.066], { low: -0.6 }); if (f.low > 0.86) f.p.torso.ring(body(f, 0.89) + 0.01, 0.014, shade(c, -0.2), { sz: D + 0.02, at: [0, 0.89, 0], scale: [1, 1.5, 1] })
    legs(f, (l, mirror) => { for (let i = 0; i < 6; i++) l.ring(0.066 - i * 0.0015, 0.013, i % 2 ? STEEL : shade(STEEL, -0.12), { at: [0.004, -0.46 - i * 0.032, 0], mirror, seg: 14, rot: [0.12 * (i % 2 ? 1 : -1), 0, 0] }) })
  },
  templeskirt: (f, c) => {
    const violet = c
    HIPS(f, c, 0.012); if (f.low > 0.86) f.p.torso.ring(body(f, 0.89) + 0.01, 0.015, shade(c, -0.2), { sz: D + 0.02, at: [0, 0.89, 0], scale: [1, 1.5, 1] })
    tails(f, violet, { t: 0.04, low: -0.62, flare: 0.09, gap: -0.12 })
    legs(f, (l, mirror) => { for (let i = 0; i < 7; i++) { const a = 0.2 + (i / 6) * 2.5; const r = body(f, 0.74) + 0.044; l.rope([[Math.sin(a) * r - JOINT.hipX, 0, Math.cos(a) * r * 0.82], [Math.sin(a) * (r + 0.088) - JOINT.hipX, -0.6, Math.cos(a) * (r + 0.088) * 0.82]], 0.007, shade(violet, -0.3), { mirror, seg: 5 }) } })
  },
  petals: (f, c) => {
    const t = f.p.torso
    const mint = c
    const deep = blend(c, '#0c3a4a', 0.62)
    HIPS(f, '#ffffff', 0.008); t.surf(72, 6, (u, k) => { const a = u * TAU; const r = body(f, 0.89) + 0.02 + 0.15 * k ** 0.8 + 0.014 * k * Math.sin(a * 12); return [Math.sin(a) * r, 0.9 - 0.25 * k, Math.cos(a) * r * 0.86] }, '#ffffff', true)
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; const edge = (g: number, dr: number): Parameters<Clay['surf']>[2] => (u, k) => { const w = (u - 0.5) * 0.74 * g * Math.sin((0.35 + k * 0.65) * Math.PI) ** 0.6; const r = body(f, 0.89) + 0.032 + dr + 0.17 * k ** 0.8; return [Math.sin(a + w) * r, 0.905 - 0.28 * k * (0.9 + 0.1 * g), Math.cos(a + w) * r * 0.86] }; t.surf(6, 8, edge(1.12, 0), GOLD); t.surf(6, 8, edge(1, 0.005), i % 2 ? mint : deep) }
  },
  mechalegs: (f, c) => {
    const white = '#eef1f5'
    const orange = c === INK || c === '#f4f2ec' ? '#f0762a' : c
    const suit = '#2b2f3a'
    HIPS(f, suit, 0.012); trousers(f, suit, [0.086, 0.07, 0.056], { low: -0.62 })
    legs(f, (l, mirror) => { l.blob([0.08, 0.075, 0.08], white, { e: 0.42, at: [0.012, -0.17, 0], mirror }); l.blob([0.046, 0.044, 0.03], orange, { e: 0.45, at: [0.004, -0.36, 0.066], mirror }) })
  },
  peakpants: (f, c) => {
    HIPS(f, c, 0.02); trousers(f, c, [0.1, 0.108, 0.074], { low: -0.56 }); if (f.low > 0.86) f.p.torso.ring(body(f, 0.89) + 0.014, 0.018, '#b3242c', { sz: D + 0.02, at: [0, 0.89, 0], scale: [1, 1.6, 1] })
    legs(f, (l, mirror) => { for (let i = 0; i < 5; i++) l.ring(0.06, 0.014, i % 2 ? CREAM : shade(CREAM, -0.12), { at: [0.004, -0.55 - i * 0.027, 0], mirror, seg: 14, rot: [0.14 * (i % 2 ? 1 : -1), 0, 0] }) })
  },
  soundbars: (f, c) => {
    const t = f.p.torso
    HIPS(f, c, 0.012)
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; const l = 0.085 + 0.06 * Math.abs(Math.sin(i * 1.9 + 0.4)); const r = body(f, 0.86) + 0.055; t.blob([0.024, l, 0.012], (_x, y) => mix(Math.max(0, Math.min(1, (0.87 - y) / 0.26))), { e: 0.3, at: [Math.sin(a) * r, 0.87 - l, Math.cos(a) * r * 0.84], rot: [-0.3 * Math.cos(a), a, 0], seg: 8, glow: 0.7 }) }
    t.ring(body(f, 0.88) + 0.03, 0.014, '#f7f3ff', { sz: 0.82, at: [0, 0.88, 0], scale: [1, 1.5, 1], seg: 28 })
  },
}
export const ANIME_HATS: Rack = {
  foxears: (f, c) => { foxEars(f.p.head, c, '#f3b3bf', shade(c, c === INK ? 0.5 : -0.45)) },
  foxmask: (f, c) => {
    // A festival mask, pushed up on the side of the head
    const h = f.p.head
    const p = skull(48, 44, 0.055)
    const rot: P3 = [-0.62, 0.72, -0.1]
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1))
    const at = (x: number, y: number, z: number): P3 => new THREE.Vector3(x, y, z).applyMatrix4(m).toArray() as P3
    h.surf(20, 8, (u, w) => { const a = u * TAU; const r = w * (0.115 - 0.028 * Math.max(0, -Math.cos(a))); return at(Math.sin(a) * r, Math.cos(a) * r * 1.05, 0.045 * (1 - w * w)) }, '#fbf6ea', true)
    h.blob([0.026, 0.024, 0.045], '#fbf6ea', { at: at(0, -0.035, 0.045), rot }); h.blob([0.011, 0.009, 0.009], INK, { at: at(0, -0.03, 0.09), rot, seg: 8 })
    for (const s of [1, -1]) { h.rope([at(0.06 * s, 0.075, 0.015), at(0.082 * s, 0.135, 0.012), at(0.09 * s, 0.17, 0.005)], (t) => 0.038 * (1 - t) + 0.002, c === INK ? '#c8202c' : c, { flat: 0.5 }); h.rope([at(0.025 * s, 0.01, 0.045), at(0.05 * s, 0.022, 0.036), at(0.076 * s, 0.045, 0.024)], 0.009, INK, { flat: 0.5, seg: 6 }); h.rope([at(0.045 * s, -0.03, 0.036), at(0.08 * s, -0.018, 0.02)], 0.007, c === INK ? '#c8202c' : c, { flat: 0.5, seg: 6 }) }
    h.rope([70, 110, 150, 180, -150, -110, -70, -30, 10].map((a) => skull(a, 54 + 14 * Math.max(0, -Math.cos((a * Math.PI) / 180)), 0.034)), 0.007, '#c8202c', { rows: 40, seg: 6 })
  },
  stormhood: (f, c) => {
    const h = f.p.head
    const slate = c
    const dark = shade(c, -0.35)
    const cyan = '#46e0ff'
    h.cap([[0, 47], [30, 52], [50, 72], [62, 100], [90, 128], [130, 142], [180, 146]], (p, k) => 0.034 + 0.02 * Math.max(0, -Math.cos((p * Math.PI) / 180)) * k, slate, { seg: 36 })
    h.rope(Array.from({ length: 9 }, (_, i): P3 => { const a = -120 + i * 30; return skull(a, curve([[0, 48], [30, 52], [50, 72], [62, 100], [90, 128], [120, 141]], Math.abs(a)), 0.036) }), 0.016, dark, { rows: 36 })
    patch(h, STEEL, -42, 42, 38, 53, 0.058); bolt(h, cyan, [0, HEAD.up + 0.178, 0.232], 0.03)
    patch(h, dark, -84, 84, 105, 158, 0.012)
  },
  tricorn: (f, c) => {
    const h = f.p.head
    const plum = c
    const teal = '#2fb5a8'
    const y0 = HEAD.up + 0.13
    h.turn([[0.002, y0 + 0.2], [0.13, y0 + 0.19], [0.205, y0 + 0.12], [0.235, y0]], plum, { sz: 0.98, seg: 28 })
    const brim = (k: number): Parameters<Clay['surf']>[2] => (u, w) => { const a = u * TAU; const c3 = 0.5 + 0.5 * Math.cos(a * 3); const r = 0.225 + w * (0.09 + 0.13 * c3); return [Math.sin(a) * r, y0 + 0.01 + w * (0.17 - 0.13 * c3) + k, Math.cos(a) * r] }
    h.surf(48, 6, brim(0), plum, true); h.surf(48, 6, (u, w) => brim(-0.008)(1 - u, w), shade(plum, -0.2), true)
    h.rope(Array.from({ length: 49 }, (_, i) => brim(0)(i / 48, 1)), () => 0.01, GOLD, { rows: 72, seg: 6 })
    star(h, GOLD, 0.05, [0.12, y0 + 0.13, 0.235], { n: 8, glow: 0.2, rot: [-0.2, 0.5, 0] })
    h.rope([[-0.17, y0 + 0.08, 0.1], [-0.26, y0 + 0.26, 0.02], [-0.25, y0 + 0.36, -0.14], [-0.17, y0 + 0.32, -0.3]], (k) => 0.055 * Math.sin((0.08 + k * 0.88) * Math.PI) ** 0.7, (x, y, z) => (Math.sin(z * 90 + y * 40 + x * 20) > 0.4 ? shade(teal, 0.25) : teal), { flat: 0.3, rows: 24 })
  },
  comettiara: (f, _c) => {
    const h = f.p.head
    const lit = '#ffe89a'
    for (const s of [1, -1]) star(h, lit, 0.05, sk(94 * s, 46, 0.075), { glow: 1, rot: [0, 1.3 * s, 0] })
    h.rope([-64, -40, -20, 0, 20, 40, 64].map((a) => sk(a, 50 - 9 * Math.cos((a * Math.PI) / 90), 0.052)), 0.009, GOLD, { rows: 24, glow: 0.2 }); star(h, lit, 0.042, sk(0, 41, 0.07), { n: 6, glow: 1, rot: [-0.5, 0, 0] })
  },
  mechahelm: (f, c) => {
    const h = f.p.head
    const white = '#eef1f5'
    const orange = c === INK || c === '#f4f2ec' ? '#f0762a' : c
    const suit = '#2b2f3a'
    const lit = '#5ff0ff'
    const rim = [[0, 56], [34, 60], [50, 84], [60, 116], [90, 136], [180, 144]] as const
    h.cap(rim, 0.046, (x, y) => (Math.abs(x) < 0.035 && y > HEAD.up + 0.1 ? orange : white), { seg: 44 })
    h.rope(Array.from({ length: 13 }, (_, i): P3 => { const a = -120 + i * 20; return skull(a, curve(rim, Math.abs(a)), 0.046) }), 0.016, suit, { rows: 44 })
    patch(h, lit, -50, 50, 42, 60, 0.072, 0.9); patch(h, suit, -56, 56, 38, 63, 0.062)
    h.surf(14, 4, (u, w) => { const p = skull(u < 0.4 ? 0 : 180, Math.abs(u - 0.4) * 130, 0.04); return [p[0], p[1] + w * 0.1 * Math.sin(u * Math.PI) ** 0.7, p[2] - w * 0.03] }, orange); h.surf(14, 4, (u, w) => { const k = 1 - u; const p = skull(k < 0.4 ? 0 : 180, Math.abs(k - 0.4) * 130, 0.04); return [p[0] - 0.004, p[1] + w * 0.1 * Math.sin(k * Math.PI) ** 0.7, p[2] - w * 0.03] }, orange)
    for (const s of [1, -1]) { const e = skull(92 * s, 94, 0.05); h.blob([0.034, 0.07, 0.07], suit, { e: 0.8, at: e }); h.ring(0.04, 0.009, lit, { at: [e[0] + 0.03 * s, e[1], e[2]], rot: [0, 0, Math.PI / 2], seg: 18, glow: 1 }); h.rope([[e[0], e[1] + 0.05, e[2] - 0.02], [e[0] + 0.03 * s, e[1] + 0.24, e[2] - 0.09]], (k) => 0.018 * (1 - k * 0.7), s > 0 ? orange : white, { flat: 0.5 }) }
  },
  headset: (f, c) => {
    const h = f.p.head
    const coral = '#ff7f6e'
    const gold = '#ffd166'
    const night = c
    h.rope([-90, -60, -30, 0, 30, 60, 90].map((a): P3 => { const p = sk(a < 0 ? -90 : 90, Math.abs(a), 0.066); return p }), 0.014, night, { rows: 26 })
    for (const s of [1, -1]) { const e = sk(92 * s, 94, 0.068); h.blob([0.034, 0.066, 0.066], '#f7f3ff', { e: 0.8, at: e }); h.ring(0.044, 0.009, s > 0 ? coral : gold, { at: [e[0] + 0.03 * s, e[1], e[2]], rot: [0, 0, Math.PI / 2], seg: 18, glow: 1 }) }
    h.rope([sk(88, 108, 0.06), sk(66, 124, 0.045), sk(36, 126, 0.04)], 0.006, night, { rows: 14 }); h.blob([0.016, 0.014, 0.016], coral, { at: sk(34, 126, 0.042), seg: 8, glow: 0.8 })
  },
}
export const ANIME_NECKS: Rack = {
  herocarf: (f, c) => { const k = c === '#d5dae2' ? '#c8202c' : c; muffler(f, k); streamers(f, k, shade(k, 0.12)) },
  charms: (f, _c) => {
    const t = f.p.torso
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.35; const y = 0.98 + 0.05 * Math.sin(i * 2.1); const p: P3 = [Math.sin(a) * 0.47, y, Math.cos(a) * 0.43]; t.blob([0.033, 0.068, 0.004], '#fff8e2', { e: 0.2, at: p, rot: [0, a, 0.12 * Math.sin(i * 1.7)], seg: 8, glow: 0.7 }); t.blob([0.009, 0.038, 0.006], '#b55cff', { e: 0.4, at: [p[0] * 1.004, y, p[2] * 1.004], rot: [0, a, 0.12 * Math.sin(i * 1.7)], seg: 6, glow: 1 }) }
  },
  stonebeads: (f, _c) => {
    const t = f.p.torso
    const glow = '#8dffb8'
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; const k = Math.max(0, Math.cos(a)); t.blob([0.021, 0.021, 0.021], i % 6 === 0 ? glow : i % 2 ? '#7f8a86' : '#69736f', { at: [Math.sin(a) * (0.1 + 0.02 * k), 1.262 - 0.13 * k ** 1.5, Math.cos(a) * 0.09 + 0.066 * k ** 0.8], seg: 8, glow: i % 6 === 0 ? 0.8 : 0 }) }
  },
  lightrings: (f, _c) => {
    const t = f.p.torso
    const coral = '#ff7f6e'
    const gold = '#ffd166'
    for (const [y, r, c] of [[1.32, 0.4, coral], [0.62, 0.36, gold]] as const) t.ring(r, 0.007, c, { at: [0, y, 0], rot: [0.12, 0, 0.1], seg: 44, glow: 1 })
  },
}
/** A glove over the whole hand, thumb too. */
const palm = (a: Clay, c: string, mirror: boolean) => { a.blob([0.0405, 0.056, 0.049], c, { at: [0, -0.455, 0.002], e: 0.85, mirror, seg: 14 }); a.rope([[-0.012, -0.43, 0.03], [-0.017, -0.456, 0.058], [-0.017, -0.481, 0.06]], 0.0195, c, { mirror, seg: 7 }) }
export const ANIME_HANDS: Rack = {
  wraps: (f, _c) => arms(f, (a, mirror) => { for (let i = 0; i < 8; i++) a.ring(0.05 - i * 0.0012, 0.0125, i % 2 ? CREAM : shade(CREAM, -0.1), { at: [0, -0.22 - i * 0.026, 0], mirror, seg: 14, rot: [0.14 * (i % 2 ? 1 : -1), 0, 0] }); a.rope([[0.02, -0.42, 0.04], [0, -0.45, 0.05], [-0.02, -0.47, 0.03]], 0.014, CREAM, { mirror, flat: 0.5 }) }),
  bracers: (f, c) => {
    const plate = blend(c, '#8fa3bd', 0.3)
    arms(f, (a, mirror) => { a.turn([[0.066, -0.26], [0.068, -0.33], [0.06, -0.42]], plate, { seg: 14, mirror }); for (const y of [-0.275, -0.4]) a.ring(0.065, 0.006, '#46e0ff', { at: [0, y, 0], mirror, seg: 14, glow: 0.8 }); palm(a, shade(c, -0.2), mirror) })
  },
  stargloves: (f, c) => {
    const w = c === INK ? '#ffffff' : c
    arms(f, (a, mirror) => { a.turn([[0.055, -0.2], [0.054, -0.32], [0.046, -0.42]], w, { seg: 14, mirror }); a.ring(0.055, 0.012, GOLD, { at: [0, -0.2, 0], mirror, seg: 14 }); palm(a, w, mirror) })
  },
  fists: (f, c) => {
    const red = c === INK ? '#b3242c' : c
    const glow = '#8dffb8'
    arms(f, (a, mirror) => { for (let i = 0; i < 6; i++) a.ring(0.05 - i * 0.001, 0.013, i % 2 ? red : shade(red, -0.16), { at: [0, -0.29 - i * 0.026, 0], mirror, seg: 14, rot: [0.16 * (i % 2 ? 1 : -1), 0, 0] }); palm(a, red, mirror); for (let i = 0; i < 3; i++) a.blob([0.009, 0.011, 0.011], glow, { at: [0.042, -0.455, -0.022 + i * 0.022], mirror, seg: 6, glow: 1 }) })
  },
}
export const ANIME_BACKS: Rack = {
  woodsword: (f, c) => { const t = f.p.torso; const w = c === INK ? '#a8743f' : c; const z = f.outer === 'none' ? -0.21 : -0.27; t.rope([[-0.2, 1.5, z], [-0.13, 1.35, z]], () => 0.02, shade(w, -0.45), { seg: 8 }); t.ring(0.036, 0.011, shade(w, -0.25), { at: [-0.13, 1.35, z], rot: [0, 0, 0.45], seg: 14 }); t.rope([[-0.13, 1.35, z], [0.06, 0.95, z], [0.26, 0.6, z - 0.03]], (k) => 0.024 * (1 - k * 0.45), w, { flat: 0.55, rows: 16, seg: 8 }); t.rope([[-0.13, 1.22, z + 0.03], [-0.1, 1.27, 0], [0.02, 1.08, front(f, 1.08, 0.03)], [0.16, 0.92, 0.04], [0.09, 0.9, z + 0.04]], 0.008, '#3a2620', { rows: 24 }) },
  foxtails: (f, c) => brushes(f.p.torso, 5, c === INK ? '#f0b27a' : c, '#6fc8ff', 1),
  polelantern: (f, c) => {
    const t = f.p.torso
    const violet = c === INK ? '#5b3fa0' : c
    const lit = '#ffc65c'
    t.rope([[0.16, 0.62, -0.2], [0.25, 1.2, -0.2], [0.34, 1.78, -0.16]], () => 0.014, '#6b4426'); t.rope([[0.34, 1.78, -0.16], [0.4, 1.83, -0.08], [0.46, 1.79, 0]], () => 0.011, '#6b4426'); t.rope([[0.46, 1.79, 0], [0.46, 1.7, 0]], () => 0.004, GOLD)
    t.turn([[0.05, 1.69], [0.098, 1.65], [0.112, 1.57], [0.098, 1.49], [0.05, 1.45]], (_x, y) => (Math.sin(y * 210) > 0.75 ? '#e08a2c' : lit), { at: [0.46, 0, 0], seg: 18, rows: 26, glow: 1 })
    for (const y of [1.695, 1.445]) t.blob([0.055, 0.012, 0.055], '#3a2620', { e: 0.6, at: [0.46, y, 0] }); t.rope([[0.46, 1.44, 0], [0.46, 1.34, 0]], (k) => 0.007 + k * 0.012, violet)
  },
  cometstaff: (f, c) => {
    const t = f.p.torso
    const lit = '#ffe89a'
    const mint = c === INK ? '#8fe3cf' : c
    const hair = '#b79ae0'
    t.rope([[0.26, 0.42, -0.22], [-0.3, 1.62, -0.22]], () => 0.014, GOLD, { seg: 8 })
    star(t, lit, 0.13, [-0.35, 1.73, -0.22], { n: 6, glow: 1, deep: 0.4 }); t.ring(0.15, 0.011, GOLD, { at: [-0.35, 1.73, -0.22], rot: [Math.PI / 2, 0, 0], seg: 30 })
    for (const [i, c] of [mint, '#ffffff', hair].entries()) t.rope([[-0.3, 1.62, -0.22], [-0.42 - i * 0.05, 1.5 - i * 0.03, -0.27], [-0.4 - i * 0.07, 1.28 - i * 0.05, -0.31]], (k) => 0.024 * (1 - k * 0.8), c, { flat: 0.25, rows: 12 })
  },
  thrusters: (f, c) => {
    const t = f.p.torso
    const white = '#eef1f5'
    const orange = c === INK || c === '#f4f2ec' ? '#f0762a' : c
    const suit = '#2b2f3a'
    const lit = '#5ff0ff'
    t.blob([0.13, 0.13, 0.06], white, { e: 0.35, at: [0, 1.08, -0.2] }); t.blob([0.05, 0.08, 0.02], orange, { e: 0.4, at: [0, 1.1, -0.262] })
    for (const s of [1, -1]) { t.turn([[0.03, 1.24], [0.062, 1.2], [0.066, 1.02], [0.05, 0.95], [0.074, 0.89]], (_x, y) => (y > 1.16 ? orange : y < 0.96 ? suit : white), { at: [0.165 * s, 0, -0.24], seg: 16, rows: 20 }); t.blob([0.05, 0.03, 0.05], lit, { at: [0.165 * s, 0.895, -0.24], glow: 1 }); t.surf(12, 5, (u, w) => { const a = u * TAU; const r = 0.044 * (1 - w); return [0.165 * s + Math.sin(a) * r, 0.89 - 0.17 * w, -0.24 + Math.cos(a) * r] }, (_x, y) => blend('#ff9a3d', lit, Math.max(0, Math.min(1, (y - 0.72) / 0.17))), true, { glow: 1 }) }
  },
}
export const ANIME_SHOES: Rack = {
  starboots: (f, c) => {
    const lit = '#ffe89a'
    if (boots(f, c, { cuff: GOLD, sole: '#2d7f86' })) for (const [l, x] of [[f.p.legL, 0.004], [f.p.legR, -0.004]] as const) star(l, lit, 0.032, [x, -0.4, 0.08], { glow: 1 })
  },
  mechaboots: (f, c) => {
    const white = '#eef1f5'
    const orange = c === INK || c === '#f4f2ec' ? '#f0762a' : c
    const lit = '#5ff0ff'
    shoe(f, white, { sole: orange, w: 0.072, l: 0.145, h: 0.042, up: 0.06 })
    if (SLIM.has(f.bottom)) legs(f, (l, mirror) => { l.blob([0.076, 0.12, 0.08], white, { e: 0.4, at: [0.004, -0.53, 0.004], mirror }); l.blob([0.022, 0.05, 0.01], lit, { e: 0.4, at: [0.004, -0.54, 0.084], mirror, glow: 1 }) })
  },
  geta: (f, c) => {
    legs(f, (l, mirror) => { for (const zz of [0.08, -0.03]) l.blob([0.05, 0.022, 0.014], c, { e: 0.4, at: [0.004, -0.735, zz], mirror }); l.blob([0.058, 0.01, 0.125], c, { e: 0.5, at: [0.004, -0.708, 0.03], mirror }); l.blob([0.048, 0.03, 0.1], WHITE, { e: 0.8, at: [0.004, -0.68, 0.03], mirror }) })
  },
  stageboots: (f, c) => {
    const coral = '#ff7f6e'
    const gold = '#ffd166'
    boots(f, c, { top: -0.47, cuff: coral, sole: gold }); legs(f, (l, mirror) => l.blob([0.075, 0.012, 0.152], gold, { e: 0.42, at: [0.004, -0.732, 0.035], mirror, seg: 18, glow: 1 }))
  },
}
export const ANIME_BAGS: Rack = {
  spyglass: (f, c) => {
    const t = f.p.torso
    const z = f.outer === 'none' ? 0 : 0.045
    t.ring(body(f, 0.88) + 0.024 + z, 0.014, c, { sz: D, at: [0, 0.88, 0], scale: [1, 1.6, 1] }); star(t, GOLD, 0.04, [0, 0.88, front(f, 0.88, 0.046) + z], { n: 8 })
    t.rope([[-z - 0.24, 0.86, 0.09], [-z - 0.255, 0.74, 0.07]], () => 0.026, GOLD, { seg: 12 }); t.rope([[-z - 0.254, 0.75, 0.072], [-z - 0.27, 0.62, 0.05]], () => 0.021, c, { seg: 12 }); t.ring(0.026, 0.006, GOLD, { at: [-z - 0.27, 0.62, 0.05], seg: 12 })
  },
}
/** Trousers and skirts that boots are worn over, and where the new boots end. */
export const ANIME_SLIM = ['ninjapants', 'mechalegs', 'petals', 'soundbars']
export const ANIME_SHAFT: Record<string, number> = { starboots: -0.36, mechaboots: -0.44, stageboots: -0.47 }
/** Hats that leave the hair under them as it is. */
export const ANIME_BARE = ['foxears', 'foxmask', 'comettiara', 'headset']
