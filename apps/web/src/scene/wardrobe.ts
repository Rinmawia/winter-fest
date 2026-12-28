import { type AvatarLook, type Slot, feetOf, packLook, worn } from '@winter-fest/shared'
import * as THREE from 'three'
import { ANIME_BACKS, ANIME_BAGS, ANIME_BARE, ANIME_BOTTOMS, ANIME_HAIR, ANIME_HANDS, ANIME_HATS, ANIME_NECKS, ANIME_OUTERS, ANIME_SHAFT, ANIME_SHOES, ANIME_SLIM, ANIME_TOPS } from './anime.ts'
import { LEGEND_WEAR } from './legends.ts'
import { Clay, HEAD, type P3, blend, curve, fine, rad, shade, shape, skull } from './clay.ts'
import { HANDS, MORE_BACKS, MORE_BAGS, MORE_BARE, MORE_BOTTOMS, MORE_EARS, MORE_GLASSES, MORE_HATS, MORE_LEGS, MORE_NECKS, MORE_OUTERS, MORE_SHAFT, MORE_SHOES, MORE_SLIM, MORE_TOPS } from './closet.ts'

/**
 * Builds the figure and everything it can wear. The torso is in avatar space (feet at 0, facing +z),
 * each limb hangs down from its own joint, and the head sits on top of the neck joint.
 */
export const JOINT = { hip: 0.74, hipX: 0.088, shoulder: 1.18, shoulderX: 0.185, neck: 1.28, hand: -0.47 }
export const LIMBS = ['torso', 'head', 'armL', 'armR', 'legL', 'legR'] as const
export type Limb = (typeof LIMBS)[number]
export type Parts = Record<Limb, Clay>
export const newParts = () => Object.fromEntries(LIMBS.map((l) => [l, new Clay()])) as Parts

/** What the pieces need to know about the rest of the look. */
export interface Fit { p: Parts; skin: string; top: string; shoes: string; bottom: string; hat: string; hair: string; outer: string; under: boolean; /** How far down the top reaches */ low: number; girth: number; c: Partial<Record<Slot, string>> }
export type Build = (f: Fit, c: string) => void

export const NAVY = '#1b1c20'
export const SILVER = '#d5dae2'
export const WHITE = '#f6f4ee'
export const D = 0.76 // how deep the body is compared to its width

/** Half width of the bare body at each height. */
const WAIST: [number, number][] = [[0.66, 0.136], [0.76, 0.142], [0.9, 0.12], [1.04, 0.136], [1.13, 0.15], [1.19, 0.138], [1.235, 0.09], [1.262, 0.06], [1.36, 0.054]]
export const body = (f: Fit, y: number) => curve(WAIST, y) * (y < 1.22 ? f.girth : 1)
export const arms = (f: Fit, make: (c: Clay, mirror: boolean) => void) => { make(f.p.armL, false); make(f.p.armR, true) }
export const legs = (f: Fit, make: (c: Clay, mirror: boolean) => void) => { make(f.p.legL, false); make(f.p.legR, true) }

/** Cloth around the torso from `top` down to `low`, `t` off the skin, `flare` wider at the hem. */
export function wrap(f: Fit, c: string | ((x: number, y: number, z: number) => string), { top = 1.262, low = 0.76, t = 0.02, flare = 0, gap = 0, glow = 0, rows = 0, seg = 20 }: { top?: number; low?: number; t?: number; flare?: number; gap?: number; glow?: number; rows?: number; seg?: number }) {
  // Under a jacket, cloth lies flat
  if (f.under) { t = Math.min(t, 0.016); flare = 0 }
  if (!gap) f.low = Math.min(f.low, low)
  const n = 7
  const line = Array.from({ length: n + 1 }, (_, i): [number, number] => {
    const k = i / n
    const y = top + (low - top) * k
    return [body(f, y) + t * Math.min(1, 0.35 + k * 2.4) + flare * k * k, y]
  })
  f.p.torso.turn(line, c, { sz: D, gap, glow, rows, seg })
  return line[n][0]
}
/** Ribbed band at the bottom of a top. */
export const hem = (f: Fit, c: string, r: number, y: number, w = 0.014, seg = 20) => f.under ? f.p.torso : f.p.torso.ring(r - w * 0.6, w, c, { seg, sz: D, at: [0, y, 0], scale: [1, 1.8, 1] })
export const collar = (f: Fit, c: string, r = 0.074, w = 0.012, y = 1.258) => f.p.torso.ring(r, w, c, { sz: 0.92, at: [0, y, 0.004], rot: [0.16, 0, 0] })

/** Widths are from the shoulder down, `puff` swells the lower half. */
export function sleeve(f: Fit, c: string, { len = 0.42, t = 0.018, puff = 0, cuff = '', glow = 0 }: { len?: number; t?: number; puff?: number; cuff?: string; glow?: number }) {
  if (f.under) return
  const w = 0.048 * f.girth
  arms(f, (a, mirror) => {
    a.turn([[0.004, 0.044 + t * 0.55], [w * 0.8 + t * 0.7, 0.026 + t * 0.2], [w + t * 1.1, -0.04], [w * 0.95 + t + puff * 0.4, -len * 0.45], [w * 0.9 + t + puff, -len * 0.78], [w * 0.84 + t * 0.8 + (cuff ? 0 : puff * 0.8), -len]], c, { seg: 14, mirror, glow })
    if (cuff) a.turn([[w * 0.84 + t * 0.7, -len + 0.012], [w * 0.84 + t * 0.55, -len - 0.016], [w * 0.8 + t * 0.4, -len - 0.034]], cuff, { seg: 14, mirror })
    else a.ring(w * 0.8 + t * 0.7 + puff * 0.8, 0.007, shade(c, -0.12), { at: [0, -len, 0], seg: 14, mirror })
  })
}
export const buttons = (f: Fit, c: string, ys: number[], x: number, z: (y: number) => number) => { for (const y of ys) f.p.torso.blob([0.011, 0.011, 0.005], c, { at: [x, y, z(y)], seg: 8 }) }
/** Where the front of the cloth is. */
export const front = (f: Fit, y: number, t: number) => body(f, y) * D + t
/** Both edges of an open jacket, as a soft border or a zip. */
export function edges(f: Fit, c: string, { gap, t, flare = 0, top = 1.235, low, w = 0.01 }: { gap: number; t: number; flare?: number; top?: number; low: number; w?: number }) {
  for (const s of [1, -1]) {
    f.p.torso.rope(Array.from({ length: 6 }, (_, i): P3 => {
      const k = i / 5
      const y = top + (low - top) * k
      const r = body(f, y) + t * Math.min(1, 0.35 + k * 2.4) + flare * k * k
      return [Math.sin(gap) * r * s, y, Math.cos(gap) * r * D]
    }), w, c, { seg: 6 })
  }
}
/** Turned-down collar with lapels, size 1 for a blazer. */
export function lapels(f: Fit, c: string, t: number, { gap = 0.4, down = 0.98, w = 0.045 } = {}) {
  for (const s of [1, -1]) {
    f.p.torso.rope([[0.05 * s, 1.285, -0.062], [0.088 * s, 1.272, 0.01], [0.085 * s, 1.215, front(f, 1.2, t) * 0.86], [Math.sin(gap) * body(f, 1.1) * s * 1.05, 1.1, front(f, 1.1, t) * 0.99], [Math.sin(gap) * body(f, down) * s, down, front(f, down, t) * 0.97]],
      (k) => w * (k < 0.1 ? 0.4 + k * 6 : k < 0.62 ? 1 : Math.max(0.08, (1 - k) / 0.38)), c, { flat: 0.2, seg: 8, rows: 14, face: (p) => p.clone().setY(0.02).normalize() })
  }
  f.p.torso.rope([[0.06, 1.285, -0.05], [0, 1.297, -0.078], [-0.06, 1.285, -0.05]], 0.024, c, { flat: 0.5 })
}
/** A hood that lies on the back. */
function hood(f: Fit, c: string, big = 1) {
  f.p.torso.rope([[0.05, 1.2, 0.1], [0.094, 1.248, 0.05], [0.112, 1.262, -0.03], [0.07, 1.25, -0.11], [0, 1.235, -0.138], [-0.07, 1.25, -0.11], [-0.112, 1.262, -0.03], [-0.094, 1.248, 0.05], [-0.05, 1.2, 0.1]],
    (t) => (0.014 + 0.036 * Math.sin(t * Math.PI) ** 1.3) * big, c, { seg: 10, rows: 22 })
  f.p.torso.blob([0.082 * big, 0.075 * big, 0.05 * big], shade(c, -0.06), { at: [0, 1.17, -0.135] })
}
/** The part of a coat or skirt below the hips, half on each leg so it swings with the walk. */
export function tails(f: Fit, c: string | ((x: number, y: number, z: number) => string), { t, low, flare, gap = 0, top = 0.02, trim = '', rows = 0, seg = 24, glow = 0 }: { t: number; low: number; flare: number; gap?: number; top?: number; trim?: string; rows?: number; seg?: number; glow?: number }) {
  const r0 = body(f, JOINT.hip) + t
  legs(f, (l, mirror) => {
    const at: P3 = [-JOINT.hipX, 0, 0]
    l.turn([[r0, top], [r0 + flare * 0.35, low * 0.35], [r0 + flare * 0.7, low * 0.7], [r0 + flare, low]], c, { sz: D + 0.06, half: 1, gap, at, mirror, rows, seg, glow })
    if (trim) l.rope([[Math.sin(gap) * r0 + at[0], top, Math.cos(gap) * r0 * (D + 0.06)], [Math.sin(gap) * (r0 + flare) + at[0], low, Math.cos(gap) * (r0 + flare) * (D + 0.06)]], 0.016, trim, { mirror })
  })
}
/** Quilted rings of a down jacket. */
function quilt(f: Fit, c: string, { gap = 0, low = 0.8, n = 5, glow }: { gap?: number; low?: number; n?: number; glow?: (k: number) => string }) {
  const top = 1.225
  for (let i = 0; i < n; i++) {
    const a = top + ((low - top) * i) / n
    const b = top + ((low - top) * (i + 1)) / n
    const mid = (a + b) / 2
    const k = i / (n - 1)
    f.p.torso.turn([[body(f, a) + 0.018, a], [body(f, a) + 0.046, (a * 4 + b) / 5], [body(f, mid) + 0.058, mid], [body(f, b) + 0.046, (a + b * 4) / 5], [body(f, b) + 0.018, b]], glow ? glow(k) : c, { sz: D + 0.04, gap, rows: 7, glow: glow ? 0.75 : 0 })
  }
}
function pads(f: Fit, c: string, n: number, len: number, t: number, glow?: (k: number) => string) {
  arms(f, (a, mirror) => {
    for (let i = 0; i < n; i++) {
      const y0 = 0.03 - ((len + 0.03) * i) / n
      const y1 = 0.03 - ((len + 0.03) * (i + 1)) / n
      a.turn([[i ? 0.05 : 0.01, y0 + (i ? 0 : 0.03)], [0.046 * f.girth + t * 0.8, (y0 * 4 + y1) / 5], [0.05 * f.girth + t, (y0 + y1) / 2], [0.046 * f.girth + t * 0.8, (y0 + y1 * 4) / 5], [0.05, y1]], glow ? glow(i / (n - 1)) : c, { seg: 14, rows: 7, mirror, glow: glow ? 0.75 : 0 })
    }
    a.turn([[0.05, -len], [0.045, -len - 0.03]], shade(c, -0.25), { seg: 12, mirror })
  })
}
const AURORA = ['#4ff0b4', '#3fd3e6', '#6d8bff', '#b06bff', '#ff6bc8']
export const aurora = (k: number) => {
  const x = Math.max(0, Math.min(0.999, k)) * (AURORA.length - 1)
  return blend(AURORA[Math.floor(x)], AURORA[Math.floor(x) + 1], x % 1)
}

export const TOPS: Record<string, Build> = {
  tank: (f, c) => {
    const r = wrap(f, c, { top: 1.185, low: 0.965, t: 0.01 })
    for (const s of [1, -1]) f.p.torso.rope([[0.085 * s, 1.16, 0.094], [0.082 * s, 1.236, 0.03], [0.078 * s, 1.21, -0.06], [0.07 * s, 1.15, -0.1]], 0.016, c, { flat: 0.5 })
    f.p.torso.ring(r - 0.004, 0.007, shade(c, 0.1), { sz: D, at: [0, 0.965, 0] })
  },
  tee: (f, c) => { wrap(f, c, { low: 0.78, t: 0.024, flare: 0.012 }); sleeve(f, c, { len: 0.2, t: 0.024 }); collar(f, shade(c, -0.08)) },
  long: (f, c) => { wrap(f, c, { low: 0.79, t: 0.016 }); sleeve(f, c, { t: 0.012, cuff: shade(c, -0.08) }); collar(f, shade(c, -0.08)) },
  turtle: (f, c) => {
    wrap(f, c, { low: 0.79, t: 0.014 }); sleeve(f, c, { t: 0.01, cuff: shade(c, 0.05) })
    f.p.torso.turn([[0.06, 1.345], [0.068, 1.33], [0.067, 1.28], [0.08, 1.245]], c, { seg: 16 })
    f.p.torso.ring(0.066, 0.012, shade(c, 0.07), { at: [0, 1.318, 0] })
  },
  sweat: (f, c) => { const r = wrap(f, c, { low: 0.8, t: 0.04 }); hem(f, shade(c, -0.07), r, 0.79); sleeve(f, c, { t: 0.026, puff: 0.02, cuff: shade(c, -0.07) }); collar(f, shade(c, -0.07), 0.076, 0.015); f.p.torso.blob([0.045, 0.022, 0.004], shade(c, -0.3), { e: 0.4, at: [0, 1.1, front(f, 1.1, 0.041)] }) },
  hoodie: (f, c) => {
    const r = wrap(f, c, { low: 0.79, t: 0.044 }); hem(f, shade(c, -0.07), r, 0.78); sleeve(f, c, { t: 0.028, puff: 0.02, cuff: shade(c, -0.07) })
    hood(f, c, f.outer === 'none' ? 1.1 : 0.95)
    f.p.torso.blob([0.085, 0.05, 0.012], shade(c, -0.05), { e: 0.5, at: [0, 0.88, front(f, 0.88, 0.04)], rot: [-0.12, 0, 0] })
    for (const s of [1, -1]) f.p.torso.rope([[0.03 * s, 1.2, 0.128], [0.034 * s, 1.14, 0.15], [0.032 * s, 1.08, 0.146]], 0.0055, WHITE)
  },
  knit: (f, c) => {
    const rib = (_x: number, y: number) => (Math.sin(y * 190) > 0 ? c : shade(c, -0.07))
    const r = wrap(f, c, { low: 0.82, t: 0.046 }); hem(f, rib(0, 0), r, 0.812, 0.02)
    sleeve(f, c, { t: 0.03, puff: 0.028, cuff: shade(c, -0.06) })
    collar(f, shade(c, -0.04), 0.076, 0.02)
  },
  shirt: (f, c) => {
    wrap(f, WHITE, { low: 0.78, t: 0.016 }); sleeve(f, WHITE, { t: 0.014, cuff: WHITE })
    for (const s of [1, -1]) f.p.torso.rope([[0.02 * s, 1.275, -0.062], [0.07 * s, 1.275, 0.01], [0.032 * s, 1.235, 0.088]], 0.022, WHITE, { flat: 0.35 })
    f.p.torso.blob([0.017, 0.016, 0.012], c, { at: [0, 1.232, 0.092], e: 0.7 })
    f.p.torso.rope([[0, 1.22, 0.096], [0, 1.1, 0.127], [0, 0.93, 0.118], [0, 0.88, 0.116]], (t) => 0.012 + t * 0.016 - Math.max(0, t - 0.9) * 0.25, c, { flat: 0.3, face: (p) => p.clone().setX(0).setY(0).normalize() })
  },
  polo: (f, c) => {
    const r = wrap(f, c, { low: 0.79, t: 0.022 }); hem(f, shade(c, -0.08), r, 0.785, 0.011); sleeve(f, c, { t: 0.016, puff: 0.008, cuff: shade(c, -0.08) })
    for (const s of [1, -1]) f.p.torso.rope([[0.02 * s, 1.28, -0.066], [0.076 * s, 1.275, 0.01], [0.05 * s, 1.215, 0.1]], 0.026, shade(c, 0.05), { flat: 0.3 })
    f.p.torso.rope([[0, 1.24, 0.085], [0, 1.15, 0.126]], 0.014, WHITE, { flat: 0.3 })
  },
  shoulder: (f, c) => {
    const r = wrap(f, c, { top: 1.15, low: 0.84, t: 0.026 }); hem(f, shade(c, -0.06), r, 0.835, 0.012)
    f.p.torso.turn([[0.175 * f.girth, 1.2], [0.2 * f.girth, 1.16], [0.185 * f.girth, 1.1], [0.165 * f.girth, 1.075]], (x, _y, z) => (Math.sin(Math.atan2(x, z) * 36) > 0 ? c : shade(c, -0.09)), { sz: D, seg: 44 })
    const w = 0.048 * f.girth
    arms(f, (a, mirror) => {
      a.turn([[w + 0.02, -0.05], [w + 0.03, -0.15], [w + 0.036, -0.3], [w + 0.012, -0.42]], c, { seg: 14, mirror })
      a.turn([[w + 0.012, -0.405], [w + 0.006, -0.445]], shade(c, -0.07), { seg: 14, mirror })
    })
  },
  stripe: (f, c) => {
    const st = (_x: number, y: number) => (Math.floor((y + 4) * 17) % 2 ? c : WHITE)
    const r = wrap(f, st, { low: 0.8, t: 0.034, rows: 34 }); hem(f, c, r, 0.795)
    const w = 0.048 * f.girth
    arms(f, (a, mirror) => a.turn([[0.004, 0.074], [w + 0.018, 0.034], [w + 0.028, -0.04], [w + 0.028, -0.25], [w + 0.034, -0.36], [w + 0.012, -0.43]], st, { seg: 14, rows: 30, mirror }))
    collar(f, c, 0.076, 0.014)
  },
  dots: (f, c) => {
    wrap(f, WHITE, { top: 1.2, low: 0.86, t: 0.016, flare: 0.035 })
    for (let j = 0; j < 6; j++) for (let i = 0; i < 14; i++) {
      const y = 1.15 - j * 0.052
      const a = ((i + (j % 2) / 2) / 14) * Math.PI * 2
      const r = body(f, y) + 0.018 + 0.035 * ((1.2 - y) / 0.34) ** 2
      f.p.torso.blob([0.008, 0.008, 0.005], c, { at: [Math.sin(a) * r, y, Math.cos(a) * r * D], rot: [0, a, 0], seg: 6 })
    }
    for (const s of [1, -1]) {
      f.p.torso.rope([[0.09 * s, 1.17, 0.09], [0.088 * s, 1.24, 0.02], [0.076 * s, 1.19, -0.08]], 0.02, WHITE, { flat: 0.4 })
      f.p.torso.rope([[0, 1.165, 0.126], [0.036 * s, 1.185, 0.134], [0.05 * s, 1.165, 0.13], [0.004 * s, 1.162, 0.13]], 0.008, NAVY)
      f.p.torso.rope([[0, 1.162, 0.128], [0.018 * s, 1.1, 0.14], [0.03 * s, 1.04, 0.13]], 0.006, NAVY)
    }
  },
  sequin: (f, c) => {
    const g = (x: number, y: number, z: number) => shade(c, 0.45 * Math.abs(Math.sin(x * 211 + y * 173) * Math.sin(y * 307 + z * 139)) - 0.08)
    wrap(f, g, { top: 1.2, low: 0.82, t: 0.014, rows: 26, glow: 0.45 })
    for (let i = 0; i < 44; i++) {
      const a = i * 2.4
      const y = 0.85 + ((i * 0.618) % 1) * 0.32
      const r = body(f, y) + 0.018
      f.p.torso.blob([0.006, 0.006, 0.003], '#ffffff', { at: [Math.sin(a) * r, y, Math.cos(a) * r * D], rot: [0, a, 0], seg: 5, glow: 1 })
    }
    for (const s of [1, -1]) f.p.torso.rope([[0.085 * s, 1.17, 0.094], [0.08 * s, 1.24, 0.03], [0.07 * s, 1.17, -0.09]], 0.007, c, { glow: 0.5 })
  },
  flannel: (f, c) => {
    const check = (x: number, y: number) => blend(Math.floor((y + 4) * 22) % 3 === 0 ? shade(c, -0.32) : c, Math.floor((x + 4) * 22) % 3 === 0 ? shade(c, -0.32) : c, 0.5)
    wrap(f, check, { low: 0.78, t: 0.022, rows: 30 }); sleeve(f, c, { t: 0.02, cuff: shade(c, -0.25) })
    for (const s of [1, -1]) f.p.torso.rope([[0.02 * s, 1.275, -0.062], [0.07 * s, 1.275, 0.01], [0.032 * s, 1.235, 0.09]], 0.022, shade(c, -0.2), { flat: 0.35 })
    buttons(f, WHITE, [1.18, 1.08, 0.98, 0.88], 0, (y) => front(f, y, 0.024))
  },
  henley: (f, c) => {
    wrap(f, c, { low: 0.79, t: 0.018 }); sleeve(f, c, { t: 0.014, cuff: shade(c, -0.08) }); collar(f, shade(c, -0.08), 0.072, 0.012)
    f.p.torso.rope([[0, 1.25, 0.09], [0, 1.12, 0.122]], 0.016, shade(c, -0.08), { flat: 0.3 })
    buttons(f, shade(c, 0.3), [1.22, 1.18, 1.14], 0, (y) => front(f, y, 0.022))
  },
  jersey: (f, c) => {
    const band = (_x: number, y: number) => (y > 1.0 && y < 1.07 ? WHITE : y > 1.07 && y < 1.1 ? shade(c, -0.3) : c)
    const r = wrap(f, band, { low: 0.76, t: 0.03, flare: 0.02, rows: 30 }); hem(f, WHITE, r, 0.765, 0.012)
    sleeve(f, c, { len: 0.22, t: 0.03, puff: 0.012, cuff: WHITE })
    f.p.torso.rope([[0.07, 1.25, 0.02], [0.03, 1.2, 0.1], [0, 1.17, 0.115], [-0.03, 1.2, 0.1], [-0.07, 1.25, 0.02]], 0.012, WHITE, { flat: 0.4 })
    f.p.torso.blob([0.05, 0.06, 0.006], WHITE, { e: 0.3, at: [0, 0.94, front(f, 0.94, 0.032)] })
    f.p.torso.blob([0.05, 0.08, 0.006], WHITE, { e: 0.3, at: [0, 1.04, -front(f, 1.04, 0.032)] })
  },
  rugby: (f, c) => {
    const st = (_x: number, y: number) => (Math.floor((y + 4) * 9) % 2 ? c : shade(c, 0.55))
    const r = wrap(f, st, { low: 0.79, t: 0.03, rows: 24 }); hem(f, c, r, 0.785)
    sleeve(f, c, { t: 0.024, puff: 0.01, cuff: WHITE })
    for (const s of [1, -1]) f.p.torso.rope([[0.02 * s, 1.28, -0.066], [0.078 * s, 1.275, 0.01], [0.05 * s, 1.21, 0.105]], 0.028, WHITE, { flat: 0.3 })
    f.p.torso.rope([[0, 1.24, 0.088], [0, 1.15, 0.126]], 0.014, WHITE, { flat: 0.3 })
  },
  graphic: (f, c) => {
    wrap(f, c, { low: 0.78, t: 0.026, flare: 0.014 }); sleeve(f, c, { len: 0.22, t: 0.026 }); collar(f, shade(c, -0.08))
    const z = front(f, 1.05, 0.03)
    f.p.torso.blob([0.075, 0.075, 0.006], c === NAVY ? '#ff5d8f' : NAVY, { e: 0.5, at: [0, 1.05, z] })
    f.p.torso.blob([0.05, 0.05, 0.007], '#ffd166', { e: 0.5, at: [0, 1.06, z + 0.003], glow: 0.2 })
    for (let i = 0; i < 3; i++) f.p.torso.blob([0.016, 0.06, 0.004], '#5fd3ff', { e: 0.4, at: [0, 1.05, z + 0.007], rot: [0, 0, (i * Math.PI) / 3] })
  },
  letterman: (f, c) => {
    TOPS.sweat(f, c)
    const z = front(f, 1.08, 0.044)
    f.p.torso.rope([[0.08, 1.13, z], [0.1, 1.02, z], [0.115, 1.08, z], [0.13, 1.02, z], [0.15, 1.13, z]], 0.012, WHITE, { flat: 0.6 })
  },
  satin: (f, c) => {
    const sheen = (x: number, y: number) => blend(c, '#ffffff', 0.04 + 0.16 * Math.max(0, Math.sin(x * 26 + y * 9)))
    wrap(f, sheen, { low: 0.79, t: 0.02, flare: 0.01, rows: 12 }); sleeve(f, c, { t: 0.02, puff: 0.012, cuff: shade(c, 0.08) })
    for (const s of [1, -1]) f.p.torso.rope([[0.02 * s, 1.275, -0.062], [0.074 * s, 1.27, 0.01], [0.05 * s, 1.205, 0.098]], 0.026, shade(c, 0.1), { flat: 0.3 })
    buttons(f, blend(c, '#ffffff', 0.5), [1.16, 1.06, 0.96, 0.86], 0, (y) => front(f, y, 0.022))
  },
  cropcard: (f, c) => {
    TOPS.tank(f, WHITE)
    const rib = (_x: number, y: number) => (Math.sin(y * 210) > 0 ? c : shade(c, -0.06))
    const r = wrap(f, rib, { top: 1.24, low: 0.98, t: 0.034, gap: 0.3, rows: 16 }); f.p.torso.turn([[r, 0.99], [r - 0.006, 0.965]], shade(c, -0.08), { sz: D, gap: 0.3 })
    edges(f, shade(c, -0.08), { gap: 0.3, t: 0.034, low: 0.975, w: 0.011 })
    sleeve(f, c, { t: 0.03, puff: 0.03, cuff: shade(c, -0.08) })
    buttons(f, '#f3ece2', [1.14, 1.07, 1.0], 0.05, (y) => front(f, y, 0.04))
  },
  argyle: (f, c) => {
    const dia = (x: number, y: number) => { const a = (Math.abs(((x * 14 + 100) % 2) - 1) + Math.abs(((y * 9 + 100) % 2) - 1)); return a < 0.55 ? shade(c, -0.22) : a > 1.7 ? blend(c, WHITE, 0.55) : c }
    const r = wrap(f, dia, { low: 0.8, t: 0.03, rows: 30 }); hem(f, shade(c, -0.15), r, 0.795)
    sleeve(f, c, { t: 0.022, puff: 0.012, cuff: shade(c, -0.15) })
    f.p.torso.rope([[0.08, 1.262, 0.06], [0, 1.16, 0.122], [-0.08, 1.262, 0.06]], 0.012, shade(c, -0.15))
    for (const s of [1, -1]) f.p.torso.rope([[0.02 * s, 1.275, -0.06], [0.07 * s, 1.27, 0.01], [0.035 * s, 1.235, 0.09]], 0.02, WHITE, { flat: 0.35 })
  },
  fairisle: (f, c) => {
    const band = (x: number, y: number) => {
      const k = Math.floor((y - 0.78) * 40)
      if (k === 13 || k === 19) return WHITE
      if (k >= 14 && k <= 18) return Math.sin(x * 120) * Math.sin(y * 260) > 0.2 ? WHITE : shade(c, -0.25)
      return c
    }
    const r = wrap(f, band, { low: 0.8, t: 0.044, rows: 40 }); hem(f, WHITE, r, 0.796, 0.016)
    sleeve(f, c, { t: 0.03, puff: 0.026, cuff: WHITE })
    f.p.torso.turn([[0.066, 1.33], [0.074, 1.3], [0.086, 1.262]], WHITE, { seg: 18 })
  },
  ...MORE_TOPS,
  ...ANIME_TOPS,
}

const OUTERS: Record<string, Build> = {
  none: () => {},
  zip: (f, c) => {
    const r = wrap(f, c, { top: 1.245, low: 0.845, t: 0.06, gap: 0.42 })
    f.p.torso.turn([[r - 0.004, 0.86], [r - 0.012, 0.835], [r - 0.024, 0.815]], shade(c, -0.1), { sz: D, gap: 0.42 })
    edges(f, SILVER, { gap: 0.42, t: 0.06, low: 0.82, w: 0.007 })
    hood(f, c, 1.15)
    sleeve(f, c, { t: 0.04, puff: 0.03, cuff: shade(c, -0.1) })
    for (const s of [1, -1]) {
      const a = 0.78 * s
      f.p.torso.blob([0.032, 0.014, 0.004], s > 0 ? '#3a3326' : '#c9a24a', { e: 0.35, at: [Math.sin(a) * (body(f, 1.1) + 0.062), 1.1, Math.cos(a) * (body(f, 1.1) + 0.062) * D], rot: [0, a * 1.15, 0] })
      f.p.torso.rope([[0.1 * s, 0.98, front(f, 0.98, 0.04)], [0.145 * s, 0.9, front(f, 0.9, 0.024)]], 0.005, shade(c, -0.25))
    }
  },
  bomber: (f, c) => {
    const r = wrap(f, c, { top: 1.25, low: 0.87, t: 0.066, gap: 0.3 })
    f.p.torso.turn([[r - 0.004, 0.885], [r - 0.014, 0.85], [r - 0.03, 0.825]], shade(c, -0.22), { sz: D, gap: 0.3 })
    edges(f, shade(c, -0.3), { gap: 0.3, t: 0.066, low: 0.83, w: 0.009 })
    f.p.torso.ring(0.084, 0.02, shade(c, -0.22), { at: [0, 1.262, -0.004], rot: [0.18, 0, 0] })
    sleeve(f, c, { t: 0.042, puff: 0.036, cuff: shade(c, -0.22) })
  },
  leather: (f, c) => {
    const s1 = (_x: number, y: number) => blend(c, '#ffffff', 0.05 + 0.1 * Math.max(0, Math.sin(y * 42)))
    const r = wrap(f, s1, { top: 1.245, low: 0.83, t: 0.058, gap: 0.4, rows: 14 })
    hem(f, shade(c, -0.2), r + 0.002, 0.83, 0.012)
    edges(f, shade(c, 0.12), { gap: 0.4, t: 0.058, low: 0.83, w: 0.008 })
    lapels(f, shade(c, 0.07), 0.06, { down: 1.06, w: 0.04 })
    sleeve(f, shade(c, 0.05), { t: 0.038, puff: 0.018, cuff: shade(c, -0.1) })
    for (const s of [1, -1]) f.p.torso.blob([0.034, 0.03, 0.006], shade(c, -0.12), { e: 0.4, at: [0.1 * s * f.girth, 1.06, front(f, 1.06, 0.018)], rot: [0, 0.75 * s, 0] })
  },
  denim: (f, c) => {
    const seam = shade(c, 0.35)
    const r = wrap(f, c, { top: 1.245, low: 0.85, t: 0.046, gap: 0.22 }); hem(f, shade(c, -0.1), r, 0.845, 0.014)
    edges(f, shade(c, -0.12), { gap: 0.22, t: 0.046, low: 0.85, w: 0.012 })
    lapels(f, shade(c, 0.06), 0.05, { down: 1.12, w: 0.034, gap: 0.3 })
    f.p.torso.ring(body(f, 1.1) + 0.045, 0.003, seam, { sz: D, at: [0, 1.1, 0] })
    for (const s of [1, -1]) f.p.torso.blob([0.03, 0.022, 0.005], shade(c, 0.08), { e: 0.4, at: [0.095 * s, 1.07, front(f, 1.07, 0.02)], rot: [0, 0.7 * s, 0] })
    sleeve(f, c, { t: 0.028, puff: 0.008, cuff: shade(c, -0.1) })
    buttons(f, '#c9a24a', [1.02, 0.95, 0.88], 0.04, (y) => front(f, y, 0.05))
  },
  vest: (f, c) => { quilt(f, c, { gap: 0.3, low: 0.82 }); f.p.torso.ring(0.09, 0.03, c, { at: [0, 1.262, -0.006], rot: [0.16, 0, 0] }); edges(f, shade(c, -0.25), { gap: 0.3, t: 0.04, low: 0.83 }) },
  puffer: (f, c) => { quilt(f, c, { gap: 0.12, low: 0.8 }); pads(f, c, 5, 0.4, 0.046); f.p.torso.ring(0.094, 0.034, shade(c, 0.04), { at: [0, 1.268, -0.006], rot: [0.14, 0, 0] }); edges(f, shade(c, -0.25), { gap: 0.12, t: 0.052, low: 0.81, w: 0.008 }) },
  pea: (f, c) => {
    wrap(f, c, { top: 1.245, low: 0.72, t: 0.052, flare: 0.03, gap: 0.05 })
    lapels(f, shade(c, 0.07), 0.054, { down: 1.02, w: 0.056, gap: 0.5 })
    sleeve(f, c, { t: 0.034, puff: 0.012 })
    for (const s of [1, -1]) buttons(f, shade(c, 0.3), [0.98, 0.9, 0.82], 0.045 * s, (y) => front(f, y, 0.058))
  },
  coat: (f, c) => {
    wrap(f, c, { top: 1.245, low: 0.73, t: 0.054, flare: 0.012, gap: 0.46 })
    lapels(f, shade(c, 0.06), 0.056, { down: 0.92, w: 0.056, gap: 0.5 })
    tails(f, c, { t: 0.064, low: -0.46, flare: 0.07, gap: 0.46 })
    sleeve(f, c, { t: 0.036, puff: 0.012 })
    for (const s of [1, -1]) f.p.torso.blob([0.036, 0.009, 0.006], shade(c, -0.15), { e: 0.4, at: [0.135 * s, 0.84, front(f, 0.84, 0.024)], rot: [0, 0.7 * s, 0.15 * s] })
  },
  blazer: (f, c) => {
    wrap(f, c, { top: 1.245, low: 0.7, t: 0.046, flare: 0.026, gap: 0.3 })
    lapels(f, shade(c, 0.07), 0.048, { down: 0.95, w: 0.046, gap: 0.36 })
    sleeve(f, c, { t: 0.028, puff: 0.004 })
    buttons(f, shade(c, 0.3), [0.92, 0.85], 0.045, (y) => front(f, y, 0.05))
    f.p.torso.blob([0.028, 0.007, 0.005], shade(c, 0.1), { e: 0.4, at: [0.09, 1.08, front(f, 1.08, 0.03)], rot: [0, 0.6, 0] })
  },
  cardigan: (f, c) => {
    const r = wrap(f, c, { top: 1.22, low: 0.78, t: 0.05, flare: 0.01, gap: 0.34 }); f.p.torso.turn([[r, 0.79], [r - 0.004, 0.75]], shade(c, -0.1), { sz: D, gap: 0.34 })
    edges(f, shade(c, -0.1), { gap: 0.34, t: 0.05, flare: 0.01, low: 0.76, w: 0.014 })
    f.p.torso.rope([[0.09, 1.215, 0.09], [0.094, 1.26, 0], [0, 1.28, -0.08], [-0.094, 1.26, 0], [-0.09, 1.215, 0.09]], 0.013, shade(c, -0.1))
    sleeve(f, c, { t: 0.034, puff: 0.026, cuff: shade(c, -0.1) })
    buttons(f, WHITE, [1.0, 0.92, 0.84], 0.06, (y) => front(f, y, 0.058))
  },
  varsity: (f, c) => {
    const r = wrap(f, c, { top: 1.25, low: 0.85, t: 0.06, gap: 0.2 })
    const rib = (_x: number, y: number) => (Math.floor(y * 90) % 2 ? WHITE : c)
    f.p.torso.turn([[r, 0.865], [r - 0.012, 0.835], [r - 0.028, 0.81]], rib, { sz: D, gap: 0.2, rows: 10 })
    edges(f, WHITE, { gap: 0.2, t: 0.06, low: 0.82, w: 0.007 })
    f.p.torso.ring(0.084, 0.018, WHITE, { at: [0, 1.262, -0.004], rot: [0.18, 0, 0] })
    f.p.torso.ring(0.088, 0.013, c, { at: [0, 1.246, -0.002], rot: [0.18, 0, 0] })
    sleeve(f, '#f1e7d0', { t: 0.042, puff: 0.026, cuff: c })
    // A snowflake patch on the chest, and a bigger one on the back
    const flake = (at: P3, turn: number, k: number) => { for (let i = 0; i < 3; i++) f.p.torso.blob([0.034 * k, 0.0065 * k, 0.004], WHITE, { e: 0.5, at, rot: [0, turn, (i * Math.PI) / 3], seg: 8, glow: 0.25 }) }
    flake([0.1, 1.08, front(f, 1.08, 0.048)], 0.62, 0.9)
    flake([0, 1.04, -front(f, 1.04, 0.064)], 0, 2.3)
  },
  cocoon: (f, c) => {
    wrap(f, c, { top: 1.25, low: 0.76, t: 0.085, flare: 0.015, gap: 0.3 })
    lapels(f, shade(c, 0.14), 0.084, { down: 0.9, w: 0.07, gap: 0.44 })
    tails(f, c, { t: 0.1, low: -0.16, flare: 0.02, gap: 0.3 })
    arms(f, (a, mirror) => a.turn([[0.01, 0.09], [0.08, 0.05], [0.108, -0.06], [0.13, -0.2], [0.12, -0.31], [0.07, -0.39], [0.05, -0.41]], blend(c, '#7b2d6b', 0.28), { seg: 18, mirror }))
  },
  fur: (f, c) => {
    const low = blend(c, '#3b1440', 0.6)
    const sun = '#ff9a4d'
    wrap(f, (_x, y) => blend(low, c, Math.min(1, Math.max(0, (y - 0.7) / 0.5))), { top: 1.25, low: 0.73, t: 0.082, gap: 0.3 })
    tails(f, (_x, y) => blend(shade(low, -0.25), low, Math.min(1, Math.max(0, (y + 0.6) / 0.6))), { t: 0.092, low: -0.62, flare: 0.06, gap: 0.3, trim: '#c4553a' })
    f.p.torso.rope([[0.05, 0.76, 0.2], [0.07, 1.0, 0.19], [0.12, 1.17, 0.13], [0.135, 1.26, 0], [0, 1.28, -0.13], [-0.135, 1.26, 0], [-0.12, 1.17, 0.13], [-0.07, 1.0, 0.19], [-0.05, 0.76, 0.2]], (t) => 0.026 + 0.034 * Math.sin(t * Math.PI), (_x, y) => blend('#e0623c', sun, Math.min(1, Math.max(0, (y - 0.8) / 0.4))), { seg: 10, rows: 30, glow: 0.4 })
    arms(f, (a, mirror) => {
      a.turn([[0.01, 0.085], [0.08, 0.045], [0.1, -0.08], [0.112, -0.24], [0.1, -0.36], [0.08, -0.4]], (_x, y) => blend(low, c, Math.min(1, Math.max(0, (y + 0.45) / 0.4))), { seg: 18, mirror })
      a.ring(0.066, 0.026, sun, { at: [0, -0.4, 0], mirror, glow: 0.3, seg: 14 })
    })
  },
  aurora: (f, c) => {
    const g = (k: number) => blend(aurora(k), c, 0.12)
    quilt(f, c, { gap: 0.12, low: 0.78, n: 6, glow: g }); pads(f, c, 5, 0.4, 0.05, (k) => g(0.1 + k * 0.8))
    f.p.torso.ring(0.096, 0.036, g(0), { at: [0, 1.27, -0.006], rot: [0.14, 0, 0], glow: 0.75 }); edges(f, '#10141c', { gap: 0.12, t: 0.056, low: 0.79, w: 0.009 })
  },
  parka: (f, c) => {
    wrap(f, c, { top: 1.25, low: 0.72, t: 0.07, flare: 0.02, gap: 0.12 })
    tails(f, c, { t: 0.08, low: -0.3, flare: 0.05, gap: 0.12 })
    edges(f, shade(c, -0.25), { gap: 0.12, t: 0.07, low: 0.73, w: 0.008 })
    sleeve(f, c, { t: 0.048, puff: 0.03, cuff: shade(c, -0.2) })
    for (const s of [1, -1]) { f.p.torso.blob([0.05, 0.04, 0.012], shade(c, -0.08), { e: 0.4, at: [0.11 * s, 0.86, front(f, 0.86, 0.07)], rot: [0, 0.6 * s, 0] }); f.p.torso.blob([0.05, 0.035, 0.012], shade(c, -0.08), { e: 0.4, at: [0.1 * s, 1.08, front(f, 1.08, 0.07)], rot: [0, 0.6 * s, 0] }) }
    hood(f, c, 1.25)
    f.p.torso.rope([[0.06, 1.2, 0.11], [0.11, 1.255, 0.05], [0.13, 1.275, -0.03], [0.08, 1.27, -0.13], [0, 1.255, -0.16], [-0.08, 1.27, -0.13], [-0.13, 1.275, -0.03], [-0.11, 1.255, 0.05], [-0.06, 1.2, 0.11]], 0.03, (x, y) => (Math.sin(x * 140 + y * 90) > 0 ? '#e8dcc8' : '#cbbca4'), { seg: 9, rows: 30 })
  },
  overshirt: (f, c) => {
    const check = (x: number, y: number) => blend(Math.floor((y + 4) * 14) % 2 ? shade(c, -0.3) : c, Math.floor((x + 4) * 14) % 2 ? shade(c, -0.3) : c, 0.5)
    const r = wrap(f, check, { top: 1.245, low: 0.8, t: 0.04, gap: 0.36, rows: 26 }); f.p.torso.turn([[r, 0.81], [r - 0.004, 0.79]], shade(c, -0.3), { sz: D, gap: 0.36 })
    lapels(f, shade(c, -0.15), 0.044, { down: 1.14, w: 0.03, gap: 0.4 })
    sleeve(f, c, { t: 0.03, puff: 0.006, cuff: shade(c, -0.3) })
    for (const s of [1, -1]) f.p.torso.blob([0.034, 0.03, 0.006], shade(c, -0.2), { e: 0.4, at: [0.1 * s, 1.08, front(f, 1.08, 0.04)], rot: [0, 0.7 * s, 0] })
  },
  windbreaker: (f, c) => {
    const two = (_x: number, y: number) => (y > 1.04 ? c : y > 0.98 ? WHITE : shade(c, -0.35))
    const r = wrap(f, two, { top: 1.25, low: 0.82, t: 0.054, gap: 0.02, rows: 30 })
    f.p.torso.turn([[r - 0.004, 0.835], [r - 0.012, 0.81]], shade(c, -0.35), { sz: D })
    f.p.torso.rope([[0, 1.262, front(f, 1.24, 0.056)], [0, 0.83, front(f, 0.84, 0.058)]], 0.005, SILVER)
    f.p.torso.ring(0.084, 0.022, c, { at: [0, 1.275, -0.004], rot: [0.16, 0, 0] })
    arms(f, (a, mirror) => {
      const w = 0.048 * f.girth + 0.046
      a.turn([[0.01, 0.07], [w, 0.04], [w + 0.008, -0.1], [w + 0.006, -0.25], [w - 0.006, -0.39], [w - 0.02, -0.41]], (_x, y) => (y > -0.12 ? c : y > -0.17 ? WHITE : shade(c, -0.35)), { seg: 16, mirror, rows: 12 })
    })
  },
  suit: (f, c) => {
    wrap(f, c, { top: 1.245, low: 0.74, t: 0.04, flare: 0.022, gap: 0.24 })
    lapels(f, shade(c, -0.08), 0.042, { down: 0.98, w: 0.05, gap: 0.3 })
    sleeve(f, c, { t: 0.024, puff: 0.002, cuff: WHITE })
    buttons(f, shade(c, -0.3), [0.93, 0.86], 0.03, (y) => front(f, y, 0.044))
    f.p.torso.rope([[0, 1.25, 0.09], [0, 1.15, 0.13], [0, 1.0, 0.142]], (t) => 0.014 + t * 0.016, '#7a1b2a', { flat: 0.3 })
    f.p.torso.blob([0.024, 0.008, 0.005], WHITE, { e: 0.4, at: [0.095, 1.09, front(f, 1.09, 0.045)], rot: [0, 0.6, 0] })
  },
  racer: (f, c) => {
    const stripe = (x: number) => (Math.abs(Math.abs(x) - 0.05) < 0.012 ? WHITE : c)
    const r = wrap(f, stripe, { top: 1.25, low: 0.84, t: 0.056, gap: 0.04, rows: 18 })
    hem(f, shade(c, -0.3), r + 0.002, 0.84, 0.012)
    f.p.torso.ring(0.08, 0.02, shade(c, -0.3), { at: [0, 1.275, -0.004], rot: [0.16, 0, 0] })
    f.p.torso.rope([[0.02, 1.262, front(f, 1.24, 0.058)], [0.02, 0.85, front(f, 0.85, 0.06)]], 0.005, SILVER)
    arms(f, (a, mirror) => {
      const w = 0.048 * f.girth + 0.042
      a.turn([[0.01, 0.07], [w, 0.04], [w + 0.006, -0.12], [w, -0.3], [w - 0.012, -0.41]], (x) => (Math.abs(x) > w - 0.012 && x > 0 ? WHITE : c), { seg: 16, mirror })
      a.blob([0.05, 0.05, 0.03], shade(c, -0.2), { e: 0.5, at: [0.02, -0.02, 0], mirror })
    })
  },
  trench: (f, c) => {
    wrap(f, c, { top: 1.245, low: 0.73, t: 0.05, flare: 0.016, gap: 0.42 })
    lapels(f, shade(c, -0.04), 0.052, { down: 0.95, w: 0.06, gap: 0.46 })
    tails(f, c, { t: 0.06, low: -0.5, flare: 0.085, gap: 0.42 })
    sleeve(f, c, { t: 0.032, puff: 0.014, cuff: shade(c, -0.1) })
    f.p.torso.ring(body(f, 0.9) + 0.062, 0.014, shade(c, -0.08), { sz: D + 0.06, at: [0, 0.9, 0], scale: [1, 1.7, 1] })
    f.p.torso.blob([0.03, 0.022, 0.008], shade(c, -0.25), { e: 0.4, at: [0.05, 0.9, front(f, 0.9, 0.074)] })
    f.p.torso.rope([[0.05, 0.89, front(f, 0.89, 0.076)], [0.07, 0.8, front(f, 0.8, 0.08)], [0.08, 0.72, front(f, 0.72, 0.07)]], 0.011, shade(c, -0.08), { flat: 0.4 })
    for (const s of [1, -1]) buttons(f, shade(c, -0.4), [1.12, 1.02], 0.1 * s, (y) => front(f, y, 0.056))
  },
  shearling: (f, c) => {
    const fleece = (x: number, y: number) => (Math.sin(x * 320 + y * 180) * Math.sin(y * 300) > 0 ? '#f1e6d2' : '#dccbb0')
    const r = wrap(f, c, { top: 1.245, low: 0.85, t: 0.064, gap: 0.36 }); f.p.torso.turn([[r + 0.004, 0.865], [r - 0.006, 0.83]], fleece, { sz: D, gap: 0.36 })
    edges(f, '#e9dcc4', { gap: 0.36, t: 0.064, low: 0.84, w: 0.022 })
    lapels(f, fleece(0, 0), 0.07, { down: 1.0, w: 0.07, gap: 0.42 })
    sleeve(f, c, { t: 0.044, puff: 0.02, cuff: '#e9dcc4' })
  },
  cropPuffer: (f, c) => { quilt(f, c, { gap: 0.1, low: 0.98, n: 3 }); pads(f, c, 4, 0.36, 0.05); f.p.torso.ring(0.096, 0.038, shade(c, 0.05), { at: [0, 1.27, -0.006], rot: [0.14, 0, 0] }); edges(f, shade(c, -0.25), { gap: 0.1, t: 0.054, low: 0.99, w: 0.008 }) },
  faux: (f, c) => {
    const fur = (x: number, y: number, z: number) => (Math.sin(x * 260 + z * 200) * Math.sin(y * 240) > 0 ? c : shade(c, 0.12))
    const r = wrap(f, fur, { top: 1.25, low: 0.82, t: 0.08, gap: 0.3, rows: 20, flare: 0.02 }); f.p.torso.turn([[r + 0.006, 0.835], [r - 0.01, 0.8]], shade(c, 0.1), { sz: D, gap: 0.3 })
    f.p.torso.ring(0.1, 0.045, shade(c, 0.1), { at: [0, 1.27, -0.01], rot: [0.12, 0, 0] })
    arms(f, (a, mirror) => { const w = 0.048 * f.girth + 0.06; a.turn([[0.01, 0.07], [w, 0.03], [w + 0.012, -0.15], [w + 0.01, -0.32], [w, -0.41]], fur, { seg: 16, mirror, rows: 12 }) })
  },
  ...MORE_OUTERS,
  ...ANIME_OUTERS,
}

export const HIPS = (f: Fit, c: string | ((x: number, y: number, z: number) => string), t: number, top = 0.9, low = 0.68, rows = 0, seg = 20) => {
  f.p.torso.turn([[body(f, top) + t * 0.5, top], [body(f, 0.84) + t * 0.9, 0.84], [body(f, 0.8) + t * 0.9, 0.79], [0.142 * f.girth, 0.74], [0.105, low + 0.014], [0.06, low - 0.004], [0.002, low - 0.008]], c, { sz: D, rows, seg })
}
export const belt = (f: Fit, c: string, buckle: string, y = 0.885) => {
  // A top worn over the belt hides it
  if (f.low < y - 0.02) return
  f.p.torso.ring(body(f, y) + 0.008, 0.011, c, { sz: D + 0.02, at: [0, y, 0], scale: [1, 1.5, 1] })
  f.p.torso.blob([0.024, 0.018, 0.007], buckle, { e: 0.35, at: [0, y, front(f, y, 0.02)] })
  f.p.torso.blob([0.015, 0.01, 0.008], c, { e: 0.35, at: [0, y, front(f, y, 0.021)] })
}
/** Trouser legs: half widths at the thigh, knee and hem, with `folds` of loose cloth over the shoe. */
export function trousers(f: Fit, c: string | ((x: number, y: number, z: number) => string), [a, b, h]: [number, number, number], { low = -0.67, folds = 0, glow = 0, rows = 0, seg = 16 } = {}) {
  const g = 0.94 + f.girth * 0.06
  legs(f, (l, mirror) => {
    const line: [number, number][] = [[a * g * 0.82, 0.06], [a * g * 0.98, 0.0], [a * g, -0.06], [b * g, low * 0.5], [h, low * 0.8]]
    if (folds) line.push([h + folds, low + 0.075], [h - folds * 0.2, low + 0.05], [h + folds * 1.2, low + 0.028], [h - 0.01, low])
    else line.push([h, low])
    l.turn(line, c, { seg, rows, sz: 0.98, mirror, glow, at: [0.004, 0, 0] })
  })
}
/** Pleats: every other fold is darker. */
const pleats = (n: number, c: string, d: string) => (x: number, _y: number, z: number) => (Math.floor(((Math.atan2(x, z) + Math.PI) / Math.PI) * n) % 2 ? c : d)
function skirt(f: Fit, c: string, d: string, low: number, n: number) {
  const r0 = body(f, 0.88) + 0.014
  const path: [number, number][] = [[0, r0], [0.35, r0 + 0.03], [1, r0 + 0.088]]
  f.p.torso.surf(n * 4, 6, (u, v) => {
    const a = u * Math.PI * 2
    const r = curve(path, v) * (1 + 0.035 * v * (Math.floor(u * n * 4) % 4 < 2 ? 1 : -1))
    return [Math.sin(a) * r, 0.885 + (low - 0.885) * v, Math.cos(a) * r * (D + 0.06)]
  }, pleats(n, c, d), true)
  f.p.torso.ring(r0, 0.012, shade(c, -0.12), { sz: D + 0.04, at: [0, 0.885, 0], scale: [1, 1.6, 1] })
  HIPS(f, shade(d, -0.3), 0.004, 0.86)
}

export const BOTTOMS: Record<string, Build> = {
  wide: (f, c) => {
    const wash = (_x: number, y: number, z: number) => blend(c, '#dfe8f2', z > 0.03 ? 0.22 * Math.exp(-(((y + 0.28) / 0.2) ** 2)) : 0)
    HIPS(f, c, 0.02); belt(f, NAVY, SILVER); trousers(f, wash, [0.098, 0.1, 0.108], { folds: 0.008 })
    legs(f, (l, mirror) => l.ring(0.104, 0.006, shade(c, 0.3), { at: [0.004, -0.665, 0], mirror, seg: 16 }))
  },
  baggy: (f, c) => { HIPS(f, c, 0.024); belt(f, NAVY, SILVER); trousers(f, c, [0.1, 0.108, 0.1], { folds: 0.016 }) },
  pleat: (f, c) => {
    HIPS(f, c, 0.02); belt(f, '#3a2620', '#c9a24a'); trousers(f, c, [0.096, 0.094, 0.088])
    legs(f, (l, mirror) => { l.rope([[0.004, 0.02, 0.098], [0.004, -0.3, 0.095], [0.004, -0.66, 0.088]], 0.005, shade(c, -0.1), { mirror }); l.ring(0.085, 0.008, shade(c, -0.08), { at: [0.004, -0.662, 0], mirror, seg: 16 }) })
  },
  sweats: (f, c) => {
    HIPS(f, c, 0.026); f.p.torso.ring(body(f, 0.89) + 0.012, 0.012, shade(c, -0.08), { sz: D + 0.02, at: [0, 0.89, 0], scale: [1, 1.5, 1] })
    for (const s of [1, -1]) f.p.torso.rope([[0.012 * s, 0.885, front(f, 0.88, 0.02)], [0.018 * s, 0.82, front(f, 0.82, 0.036)]], 0.005, WHITE)
    trousers(f, c, [0.1, 0.096, 0.09], { low: -0.61, folds: 0.01 })
    legs(f, (l, mirror) => l.turn([[0.068, -0.6], [0.062, -0.65]], shade(c, -0.1), { seg: 14, mirror }))
  },
  cargo: (f, c) => {
    HIPS(f, c, 0.022); belt(f, NAVY, SILVER); trousers(f, c, [0.098, 0.1, 0.094], { folds: 0.012 })
    legs(f, (l, mirror) => { l.blob([0.02, 0.06, 0.05], shade(c, -0.05), { e: 0.4, at: [0.1, -0.3, 0], mirror }); l.blob([0.023, 0.016, 0.053], shade(c, -0.14), { e: 0.4, at: [0.101, -0.25, 0], mirror }) })
  },
  slim: (f, c) => { HIPS(f, c, 0.012); belt(f, NAVY, SILVER); const boot = SHAFT[f.shoes]; trousers(f, c, boot ? [0.086, 0.064, 0.054] : [0.086, 0.068, 0.058], { low: boot ? boot - 0.02 : -0.67 }) },
  shorts: (f, c) => {
    HIPS(f, c, 0.022); f.p.torso.ring(body(f, 0.89) + 0.01, 0.011, shade(c, -0.1), { sz: D + 0.02, at: [0, 0.89, 0], scale: [1, 1.5, 1] })
    trousers(f, c, [0.1, 0.108, 0.114], { low: -0.27 }); legs(f, (l, mirror) => l.ring(0.11, 0.01, shade(c, 0.08), { at: [0.004, -0.265, 0], mirror, seg: 16 }))
  },
  mini: (f, c) => skirt(f, c, shade(c, -0.16), 0.585, 11),
  maxi: (f, c) => { HIPS(f, c, 0.016); tails(f, c, { t: 0.026, low: -0.56, flare: 0.05, top: 0.08 }); f.p.torso.ring(body(f, 0.89) + 0.006, 0.012, shade(c, -0.12), { sz: D + 0.02, at: [0, 0.89, 0], scale: [1, 1.5, 1] }) },
  tartan: (f, c) => {
    skirt(f, c, '#1d1f24', 0.565, 11)
    for (const y of [0.72, 0.62]) { const k = (0.885 - y) / 0.32; f.p.torso.ring(body(f, 0.88) + 0.018 + 0.09 * k, 0.0055, '#f2bf2f', { sz: D + 0.06, at: [0, y, 0] }) }
    f.p.torso.rope([[0.1, 0.875, 0.1], [0.17, 0.79, 0.08], [0.175, 0.8, -0.02], [0.145, 0.88, -0.06]], 0.0065, SILVER, { rows: 14 })
  },
  neon: (f, c) => {
    HIPS(f, c, 0.024); f.p.torso.ring(body(f, 0.89) + 0.012, 0.012, '#5ff0c0', { sz: D + 0.02, at: [0, 0.89, 0], glow: 0.9 })
    trousers(f, c, [0.098, 0.1, 0.1], { folds: 0.01 })
    legs(f, (l, mirror) => { for (const [z, g] of [[0.018, '#5ff0c0'], [-0.018, '#57b8ff']] as const) l.rope([[0.1, 0.02, z], [0.108, -0.1, z], [0.107, -0.4, z], [0.112, -0.6, z]], 0.009, g, { glow: 1, mirror }) })
  },
  chinos: (f, c) => { HIPS(f, c, 0.016); belt(f, '#3a2620', '#c9a24a'); trousers(f, c, [0.09, 0.08, 0.072], { low: -0.66 }); legs(f, (l, mirror) => l.ring(0.072, 0.008, shade(c, -0.1), { at: [0.004, -0.655, 0], mirror, seg: 16 })) },
  joggers: (f, c) => {
    HIPS(f, c, 0.024); f.p.torso.ring(body(f, 0.89) + 0.012, 0.014, shade(c, -0.1), { sz: D + 0.02, at: [0, 0.89, 0], scale: [1, 1.5, 1] })
    trousers(f, c, [0.098, 0.088, 0.07], { low: -0.6, folds: 0.012 })
    legs(f, (l, mirror) => { l.turn([[0.058, -0.59], [0.054, -0.645]], shade(c, -0.12), { seg: 14, mirror }); l.rope([[0.1, -0.02, 0], [0.098, -0.3, 0], [0.074, -0.58, 0]], 0.006, WHITE, { mirror }) })
  },
  ripped: (f, c) => {
    const torn = (x: number, y: number, z: number) => (z > 0.04 && ((y > -0.32 && y < -0.24) || (y > 0.1 && y < 0.13 && x > 0)) ? blend(f.skin, '#ffffff', 0.08) : blend(c, '#dfe8f2', z > 0.03 ? 0.18 : 0))
    HIPS(f, c, 0.016); belt(f, NAVY, SILVER); trousers(f, torn, [0.092, 0.08, 0.07], { low: -0.66 })
  },
  cargoShorts: (f, c) => {
    HIPS(f, c, 0.022); belt(f, NAVY, SILVER)
    trousers(f, c, [0.102, 0.11, 0.112], { low: -0.32 })
    legs(f, (l, mirror) => { l.blob([0.022, 0.05, 0.05], shade(c, -0.06), { e: 0.4, at: [0.11, -0.2, 0], mirror }); l.ring(0.108, 0.01, shade(c, -0.12), { at: [0.004, -0.315, 0], mirror, seg: 16 }) })
  },
  suitPants: (f, c) => {
    HIPS(f, c, 0.014); belt(f, NAVY, SILVER); trousers(f, c, [0.09, 0.084, 0.078], { low: -0.67 })
    legs(f, (l, mirror) => l.rope([[0.004, 0.02, 0.092], [0.004, -0.3, 0.088], [0.004, -0.66, 0.08]], 0.004, shade(c, 0.12), { mirror }))
  },
  flare: (f, c) => {
    const wash = (_x: number, y: number, z: number) => blend(c, '#dfe8f2', z > 0.03 ? 0.2 * Math.exp(-(((y + 0.2) / 0.2) ** 2)) : 0)
    HIPS(f, c, 0.014); belt(f, '#3a2620', '#c9a24a'); trousers(f, wash, [0.088, 0.07, 0.122], { low: -0.7 })
  },
  satinSkirt: (f, c) => {
    const sheen = (x: number, y: number) => blend(c, '#ffffff', 0.05 + 0.14 * Math.max(0, Math.sin(x * 30 + y * 6)))
    HIPS(f, c, 0.01); tails(f, sheen, { t: 0.018, low: -0.4, flare: 0.04, top: 0.08 })
    f.p.torso.ring(body(f, 0.89) + 0.004, 0.008, shade(c, -0.1), { sz: D + 0.02, at: [0, 0.89, 0], scale: [1, 1.5, 1] })
  },
  leather: (f, c) => {
    const sh = (_x: number, y: number) => blend(c, '#ffffff', 0.04 + 0.1 * Math.max(0, Math.sin(y * 40)))
    HIPS(f, sh, 0.012); belt(f, NAVY, SILVER); const boot = SHAFT[f.shoes]; trousers(f, sh, boot ? [0.088, 0.066, 0.056] : [0.088, 0.07, 0.062], { low: boot ? boot - 0.02 : -0.67 })
  },
  wideSuit: (f, c) => {
    HIPS(f, c, 0.02); belt(f, shade(c, -0.3), '#c9a24a', 0.9); trousers(f, c, [0.104, 0.118, 0.13], { low: -0.7 })
    legs(f, (l, mirror) => l.rope([[0.004, 0.02, 0.104], [0.004, -0.3, 0.118], [0.004, -0.69, 0.13]], 0.004, shade(c, 0.12), { mirror }))
  },
  ...MORE_BOTTOMS,
  ...ANIME_BOTTOMS,
}

export const legTube = (f: Fit, c: string, y0: number, y1: number, t: number, glow = 0) => legs(f, (l, mirror) => {
  const r = (y: number) => curve([[-0.7, 0.04], [-0.5, 0.05], [-0.36, 0.05], [0, 0.074]], y) + t
  l.turn([[r(y0), y0], [r((y0 * 2 + y1) / 3), (y0 * 2 + y1) / 3], [r((y0 + y1 * 2) / 3), (y0 + y1 * 2) / 3], [r(y1), y1]], c, { seg: 14, mirror, glow })
})
const LEGWEAR: Record<string, Build> = {
  none: () => {},
  socks: (f, c) => { legTube(f, c, -0.52, -0.68, 0.006); legs(f, (l, mirror) => l.ring(0.053, 0.007, shade(c, -0.08), { at: [0, -0.52, 0], mirror, seg: 12 })) },
  knee: (f, c) => { legTube(f, c, -0.36, -0.68, 0.006); legs(f, (l, mirror) => l.ring(0.054, 0.009, shade(c, -0.08), { at: [0, -0.36, 0], mirror, seg: 12 })) },
  tights: (f, c) => legTube(f, blend(c, f.skin, 0.22), 0.02, -0.7, 0.003),
  warmers: (f, c) => legs(f, (l, mirror) => { for (let i = 0; i < 6; i++) l.ring(0.054 + i * 0.0045, 0.019, i % 2 ? c : shade(c, -0.06), { at: [0, -0.4 - i * 0.045, 0], mirror, seg: 14 }) }),
  plush: (f, c) => legs(f, (l, mirror) => {
    l.turn([[0.055, -0.38], [0.078, -0.42], [0.094, -0.55], [0.098, -0.64], [0.06, -0.69]], c, { seg: 18, mirror })
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4
      const y = -0.41 - ((i * 0.618) % 1) * 0.25
      const r = curve([[-0.68, 0.08], [-0.6, 0.096], [-0.5, 0.088], [-0.4, 0.066]], y)
      l.blob([0.014, 0.026, 0.014], shade(c, i % 3 ? 0.12 : -0.05), { at: [Math.sin(a) * r, y, Math.cos(a) * r], rot: [0.5 * Math.cos(a), 0, -0.5 * Math.sin(a)], seg: 6, mirror })
    }
  }),
  ...MORE_LEGS,
}

/**
 * Sole, toe box, heel and ankle collar of a shoe. The ground is at -0.74. A little bigger than life,
 * like the character sheet: chunky shoes under long thin legs.
 */
export function shoe(f: Fit, c: string, { sole = WHITE, w = 0.062, l: len = 0.135, h = 0.03, up = 0.055, glow = 0, toe = '', e = 0.55, collar = true }: { sole?: string; w?: number; l?: number; h?: number; up?: number; glow?: number; toe?: string; e?: number; collar?: boolean }) {
  w *= 1.12
  len *= 1.1
  h *= 1.15
  legs(f, (l, mirror) => {
    const y0 = -0.74 + h
    // The sole runs a little past the upper all round, with a lifted toe
    l.blob([w, h / 2 + 0.004, len], sole, { e: 0.42, at: [0.004, -0.74 + h / 2 + 0.002, 0.035], glow, mirror, seg: 18 })
    // Toe box: low and long at the front
    l.blob([w * 0.9, up * 0.6, len * 0.6], c, { e: Math.max(0.5, e), at: [0.004, y0 + up * 0.34, 0.035 + len * 0.34], mirror, seg: 16 })
    // Heel and ankle: taller at the back
    l.blob([w * 0.86, up * 0.95, len * 0.58], c, { e, at: [0.004, y0 + up * 0.55, 0.035 - len * 0.3], mirror, seg: 16 })
    if (collar) l.ring(0.046, 0.011, shade(c, -0.18), { at: [0.004, y0 + up * 1.28, 0.0], mirror, seg: 14 })
    if (toe) l.blob([w * 0.84, up * 0.5, len * 0.34], toe, { e: 0.75, at: [0.004, y0 + up * 0.32, 0.035 + len * 0.62], mirror, seg: 14 })
  })
}
export const laces = (f: Fit, c: string, y: number, z: number, n = 3) => legs(f, (l, mirror) => { for (let i = 0; i < n; i++) l.rope([[-0.032, y - i * 0.014, z + i * 0.022], [0.004, y + 0.008 - i * 0.014, z + 0.004 + i * 0.022], [0.04, y - i * 0.014, z + i * 0.022]], 0.006, c, { mirror, seg: 5, rows: 4 }) })
/** A boot leg up to `y1`. */
export const shaft = (f: Fit, c: string, y1: number, r0: number, r1: number) => legs(f, (l, mirror) => {
  // Wide trousers fall over the boot
  if (!SLIM.has(f.bottom)) return
  l.turn([[r1, y1], [r1 * 0.97, (y1 - 0.66) / 2], [r0, -0.62], [r0 * 1.06, -0.68]], c, { seg: 16, mirror }); l.ring(r1 - 0.004, 0.006, shade(c, 0.12), { at: [0, y1, 0], mirror, seg: 14 }) })
export const SLIM = new Set(['slim', 'shorts', 'mini', 'maxi', 'tartan', 'cargoShorts', 'joggers', ...MORE_SLIM, ...ANIME_SLIM])
export const SHAFT: Record<string, number> = { high: -0.56, ankle: -0.54, knee: -0.36, heel: -0.36, snow: -0.5, platform: -0.44, work: -0.55, jordans: -0.57, ...MORE_SHAFT, ...ANIME_SHAFT }
export const SHOES: Record<string, Build> = {
  sneaker: (f, c) => { shoe(f, c, { sole: WHITE, up: 0.05 }); laces(f, shade(c, -0.1), -0.638, 0.06); legs(f, (l, mirror) => l.blob([0.057, 0.014, 0.04], shade(c, -0.2), { e: 0.5, at: [0.004, -0.685, 0.02], mirror })) },
  chunky: (f, c) => {
    shoe(f, c, { w: 0.078, l: 0.155, h: 0.048, up: 0.06, sole: WHITE }); laces(f, NAVY, -0.608, 0.06)
    legs(f, (l, mirror) => { for (const s of [1, -1]) l.rope([[0.004 + 0.066 * s, -0.68, 0.1], [0.004 + 0.073 * s, -0.655, 0.03], [0.004 + 0.066 * s, -0.63, -0.04]], 0.016, '#3a3d45', { flat: 0.4, mirror }); l.blob([0.074, 0.009, 0.15], '#3a3d45', { e: 0.45, at: [0.004, -0.728, 0.035], mirror }) })
  },
  high: (f, c) => { shoe(f, c, { toe: WHITE, w: 0.064, l: 0.14 }); shaft(f, c, -0.56, 0.06, 0.06); laces(f, WHITE, -0.6, 0.06, 4) },
  loafer: (f, c) => { shoe(f, c, { sole: shade(c, -0.35), h: 0.02, up: 0.042, l: 0.14, w: 0.058 }); legs(f, (l, mirror) => l.rope([[-0.044, -0.685, 0.07], [0.004, -0.668, 0.078], [0.052, -0.685, 0.07]], 0.011, '#c9a24a', { flat: 0.5, mirror })) },
  ankle: (f, c) => { shoe(f, c, { sole: shade(c, -0.4), h: 0.03, w: 0.06, l: 0.135 }); shaft(f, c, -0.54, 0.058, 0.06) },
  knee: (f, c) => { shoe(f, c, { sole: shade(c, -0.4), h: 0.032, w: 0.06, l: 0.135 }); shaft(f, c, -0.36, 0.058, 0.07) },
  heel: (f, c) => {
    legs(f, (l, mirror) => {
      l.rope([[0.004, -0.63, -0.02], [0.004, -0.665, 0.04], [0.004, -0.71, 0.11], [0.004, -0.722, 0.185]], (t) => 0.05 * (1 - t * 0.72), c, { flat: 0.7, mirror, rows: 10 })
      l.rope([[0.004, -0.64, -0.045], [0.004, -0.74, -0.056]], (t) => 0.016 - t * 0.007, shade(c, -0.3), { mirror })
    })
    shaft(f, c, -0.36, 0.05, 0.066)
  },
  snow: (f, c) => { shoe(f, shade(c, -0.25), { sole: '#2a2c31', h: 0.04, w: 0.076, l: 0.15, up: 0.06 }); shaft(f, c, -0.5, 0.076, 0.08); if (SLIM.has(f.bottom)) legs(f, (l, mirror) => l.ring(0.076, 0.022, WHITE, { at: [0, -0.5, 0], mirror, seg: 16 })); laces(f, WHITE, -0.585, 0.08) },
  platform: (f, c) => { shoe(f, c, { sole: shade(c, 0.12), h: 0.085, w: 0.072, l: 0.15, up: 0.052 }); shaft(f, c, -0.44, 0.066, 0.07); if (SLIM.has(f.bottom)) legs(f, (l, mirror) => { for (const y of [-0.48, -0.54]) { l.ring(0.068, 0.009, shade(c, -0.25), { at: [0, y, 0], mirror, seg: 14 }); l.blob([0.011, 0.011, 0.007], SILVER, { at: [0.03, y, 0.066], e: 0.4, mirror, seg: 8 }) } }) },
  glow: (f, c) => { shoe(f, c, { w: 0.078, l: 0.155, h: 0.05, up: 0.06, sole: '#5fe9ff', glow: 1 }); laces(f, '#ff6bd0', -0.606, 0.06); legs(f, (l, mirror) => { for (const s of [1, -1]) l.rope([[0.004 + 0.066 * s, -0.67, 0.1], [0.004 + 0.073 * s, -0.65, 0.03], [0.004 + 0.064 * s, -0.63, -0.05]], 0.007, '#ff6bd0', { mirror, glow: 1 }) }) },
  work: (f, c) => { shoe(f, c, { sole: '#3a2a1e', h: 0.04, w: 0.07, l: 0.15, up: 0.062, toe: shade(c, -0.08) }); shaft(f, c, -0.55, 0.066, 0.068); laces(f, '#e8d9bd', -0.6, 0.07, 4); if (SLIM.has(f.bottom)) legs(f, (l, mirror) => l.ring(0.07, 0.012, shade(c, -0.25), { at: [0, -0.55, 0], mirror, seg: 14 })) },
  runner: (f, c) => {
    shoe(f, c, { sole: WHITE, h: 0.042, w: 0.066, l: 0.15, up: 0.05 }); laces(f, WHITE, -0.64, 0.065)
    legs(f, (l, mirror) => { for (const s of [1, -1]) l.rope([[0.004 + 0.07 * s, -0.69, 0.1], [0.004 + 0.075 * s, -0.66, 0.03], [0.004 + 0.07 * s, -0.645, -0.04]], 0.008, shade(c, 0.45), { mirror }) })
  },
  skate: (f, c) => { shoe(f, c, { sole: WHITE, h: 0.036, w: 0.072, l: 0.148, up: 0.058, toe: WHITE, e: 0.4 }); laces(f, WHITE, -0.62, 0.07, 4); legs(f, (l, mirror) => l.ring(0.058, 0.016, WHITE, { at: [0, -0.62, -0.01], mirror, seg: 14 })) },
  derby: (f, c) => { shoe(f, c, { sole: shade(c, -0.45), h: 0.022, up: 0.044, l: 0.15, w: 0.06, e: 0.62 }); laces(f, shade(c, -0.3), -0.665, 0.08, 2) },
  slides: (f, c) => {
    legs(f, (l, mirror) => {
      l.blob([0.068, 0.014, 0.15], '#1b1c20', { e: 0.4, at: [0.004, -0.726, 0.035], mirror, seg: 16 })
      l.blob([0.068, 0.026, 0.06], c, { e: 0.5, at: [0.004, -0.702, 0.07], mirror, seg: 14 })
      l.blob([0.05, 0.016, 0.07], f.skin, { e: 0.7, at: [0.004, -0.704, 0.1], mirror, seg: 12 })
    })
    legTube(f, WHITE, -0.6, -0.7, 0.006)
  },
  jordans: (f, c) => {
    shoe(f, WHITE, { sole: WHITE, h: 0.04, w: 0.068, l: 0.148, up: 0.06, toe: c })
    shaft(f, c, -0.57, 0.064, 0.064); laces(f, WHITE, -0.61, 0.07, 4)
    legs(f, (l, mirror) => { l.blob([0.06, 0.03, 0.06], c, { e: 0.5, at: [0.004, -0.66, -0.06], mirror }); l.blob([0.012, 0.03, 0.03], '#1b1c20', { e: 0.6, at: [0.074, -0.66, 0], mirror }) })
  },
  ...MORE_SHOES,
  ...ANIME_SHOES,
}

/** Degrees from the crown down to the edge of the hair, at each angle from the nose. */
export const LINE = [[0, 50], [30, 54], [52, 72], [66, 92], [84, 98], [100, 112], [130, 124], [180, 130]] as const
const BARE = new Set(['none', 'phones', 'antlers', 'bow', 'ears', 'crown', 'muffs', 'band', ...MORE_BARE, ...ANIME_BARE])
/** Set while a hat is on: hair under it lies flat. */
let pressed = false
export const sk = (phi: number, theta: number, out = 0) => skull(phi, theta, pressed ? out * Math.min(1, Math.max(0.25, (theta - 50) / 30)) : out)
const ROUND = (p: THREE.Vector3) => p.clone().setY(0).normalize()
const on = (pts: [number, number, number][]): P3[] => pts.map(([phi, theta, out]) => sk(phi, theta, out))
/** Hair that hangs free: down the head to its widest point, then straight to `low` metres above the neck joint. */
export function drape(h: Clay, c: string, from: number, to: number, low: number, { out = 0.03, flare = 0, start = 20, wave = 0, seg = 26, glow = 0 }: { out?: number; flare?: number; start?: number; wave?: number; seg?: number; glow?: number } = {}) {
  h.surf(seg, 16, (u, v) => {
    const phi = from + (to - from) * u
    const e = out * Math.min(1, Math.min(u, 1 - u) * 14 + 0.25)
    const k = v * 1.6
    if (k < 1) return sk(phi, start + (88 - start) * k, e * (0.4 + 0.6 * k))
    const p = sk(phi, 88, e)
    const t = (k - 1) / 0.6
    const in_ = 1 - 0.1 * Math.sin(t * Math.PI) + flare * t * t + wave * Math.sin(t * 9 + u * 5)
    // A ragged edge, not a ruler line
    return [p[0] * in_, p[1] + (low - p[1]) * t - 0.018 * Math.sin(u * seg * 1.7) * t, p[2] * in_ - 0.01 * t]
  }, (x, y, z) => (Math.sin(Math.atan2(x, z) * 17 + y * 3) > 0.25 ? c : shade(c, -0.14)), false, { glow })
}
function bangs(h: Clay, c: string, end: number, { half = 50, out = 0.022, n = 7, sweep = 0 } = {}) {
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0 : (i / (n - 1)) * 2 - 1
    h.lock(on([[k * half * 0.45, 14, out * 0.8], [k * half * 0.85 + sweep * 0.4, 40, out + 0.012], [k * half + sweep, end - 4 * k * k, out]]), 0.05, shade(c, i % 2 ? 0.05 : -0.03), { tip: 0.2 })
  }
}
const HAIR: Record<string, Build> = {
  none: () => {},
  buzz: (f, c) => { f.p.head.cap(LINE, 0.006, blend(c, f.skin, 0.28)) },
  part: (f, c) => {
    const h = f.p.head
    h.cap(LINE, (phi) => 0.014 + 0.008 * Math.cos(rad(phi)), c)
    for (const [a, b, t, w] of [[-18, 62, 74, 0.062], [-20, 44, 64, 0.06], [-22, 22, 56, 0.056], [-10, 82, 84, 0.05]]) h.lock(on([[a - 20, 22, 0.022], [a + (b - a) * 0.35, 34, 0.052], [b, t, 0.016]]), w, shade(c, b % 4 ? 0.05 : 0))
    for (const [b, t] of [[-48, 66], [-68, 80]]) h.lock(on([[-30, 24, 0.02], [b * 0.8, 46, 0.034], [b, t, 0.012]]), 0.05, c)
    for (let i = 0; i < 5; i++) h.lock(on([[140 + i * 20, 70, 0.018], [140 + i * 20, 105, 0.026], [142 + i * 19, 132, 0.012]]), 0.05, shade(c, i % 2 ? 0.04 : -0.04))
  },
  curtain: (f, c) => {
    const h = f.p.head
    h.cap(LINE, 0.018, c)
    for (const s of [1, -1]) for (const [b, t, w] of [[24, 70, 0.05], [42, 84, 0.056], [58, 98, 0.056], [76, 108, 0.05]]) h.lock(on([[3 * s, 12, 0.02], [b * 0.55 * s, 36, 0.052], [b * s, t - 18, 0.04], [(b + 9) * s, t, 0.022]]), w, shade(c, t % 4 ? 0.04 : -0.02))
    for (let i = 0; i < 7; i++) h.lock(on([[120 + i * 20, 60, 0.02], [120 + i * 20, 104, 0.034], [121 + i * 20, 138, 0.018]]), 0.052, shade(c, i % 2 ? 0.04 : -0.04))
  },
  messy: (f, c) => {
    const h = f.p.head
    const flat = !BARE.has(f.hat)
    h.cap(LINE, 0.016, c)
    for (const [a, b, t, w] of [[-6, -30, 76, 0.066], [4, -10, 71, 0.06], [10, 13, 73, 0.062], [14, 36, 79, 0.066], [-16, -52, 84, 0.062], [20, 56, 86, 0.062]]) h.lock(on([[a, 12, 0.02], [a + (b - a) * 0.5, 38, 0.05], [b, t, 0.02]]), w, shade(c, t % 4 ? 0.035 : 0), { tip: 0.16, thick: 0.42 })
    if (!flat) for (let i = 0; i < 9; i++) { const a = i * 40 + 15; h.lock(on([[a, 6, 0.01], [a + 14, 24, 0.058], [a + 30, 46, 0.046]]), 0.074, shade(c, i % 2 ? 0.03 : 0), { tip: 0.12, thick: 0.45 }) }
    // Flicks over the ears and at the neck
    for (const s of [1, -1]) for (const [a, t, o] of [[84, 92, 0.075], [104, 108, 0.085], [124, 122, 0.07]]) h.lock(on([[a * s, 54, 0.02], [(a + 6) * s, t - 20, 0.034], [(a + 16) * s, t - 6, o]]), 0.062, shade(c, a % 8 ? 0.02 : 0), { tip: 0.1, thick: 0.45 })
    for (let i = 0; i < 5; i++) h.lock(on([[144 + i * 18, 70, 0.02], [144 + i * 18, 112, 0.03], [140 + i * 20, 136, 0.045]]), 0.066, shade(c, i % 2 ? 0.02 : -0.03))
  },
  wolf: (f, c) => {
    HAIR.messy(f, c)
    const h = f.p.head
    for (let i = 0; i < 9; i++) { const a = 96 + i * 21; const p = sk(a, 100, 0.03); h.lock([p, [p[0] * 0.92, 0.06, p[2] * 0.9 - 0.01], [p[0] * 1.02, -0.06 - 0.03 * (i % 2), p[2] * 1.02 - 0.02]], 0.044, shade(c, i % 2 ? 0.05 : -0.05)) }
  },
  curls: (f, c) => {
    const h = f.p.head
    h.cap(LINE, 0.01, shade(c, -0.06))
    for (let i = 0; i < 64; i++) {
      const t = Math.acos(1 - ((i + 0.5) / 64) * 1.5) * (180 / Math.PI)
      const a = ((i * 137.5) % 360) - 180
      if (t > curve(LINE, Math.abs(a)) + 4 || (pressed && t < 74)) continue
      h.blob([0.044, 0.04, 0.044], shade(c, (i % 4) * 0.035 - 0.05), { at: sk(a, t, 0.022 + (i % 3) * 0.008), seg: 8 })
    }
  },
  afro: (f, c) => {
    const h = f.p.head
    h.cap([[0, 56], [40, 62], [66, 96], [100, 116], [180, 130]], (phi, t) => (pressed ? 0.02 + 0.07 * t : 0.115) * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) + 0.028 + 0.008 * Math.sin(phi * 0.3 + t * 30) * Math.sin(phi * 0.17), c, { seg: 40 })
  },
  bob: (f, c) => { const h = f.p.head; h.cap(LINE, 0.022, c); drape(h, c, 58, 302, 0.1, { out: 0.036, flare: 0.1 }); bangs(h, c, 74, { half: 46, n: 8 }) },
  straight: (f, c) => { const h = f.p.head; h.cap(LINE, 0.02, c); drape(h, c, 64, 296, -0.26, { out: 0.032 }); bangs(h, c, 72, { half: 48, n: 8 }) },
  waves: (f, c) => {
    const h = f.p.head
    h.cap(LINE, 0.024, c); drape(h, c, 62, 298, -0.3, { out: 0.044, flare: 0.18, wave: 0.05 })
    for (const s of [1, -1]) {
      for (const [b, t] of [[30, 66], [52, 88]]) h.lock(on([[4 * s, 12, 0.02], [b * 0.6 * s, 34, 0.054], [(b + 6) * s, t, 0.028]]), 0.054, shade(c, 0.04))
      h.rope([sk(62 * s, 70, 0.026), sk(66 * s, 100, 0.034), [0.17 * s, 0.04, 0.14], [0.215 * s, -0.08, 0.13], [0.17 * s, -0.2, 0.15]], (t) => 0.042 * (1 - t * 0.5) * Math.min(1, t * 8 + 0.4), shade(c, 0.03), { flat: 0.6, face: ROUND })
    }
  },
  pony: (f, c) => {
    const h = f.p.head
    h.cap(LINE, 0.014, c); bangs(h, c, 68, { half: 44, n: 5, sweep: 12 })
    h.ring(0.036, 0.016, '#c83313', { at: [0, HEAD.up + 0.14, -0.235], rot: [1.15, 0, 0], seg: 12 })
    h.rope([[0, HEAD.up + 0.13, -0.2], [0, HEAD.up + 0.17, -0.3], [0.01, HEAD.up, -0.36], [0, HEAD.up - 0.22, -0.32], [0.01, HEAD.up - 0.4, -0.35]], (t) => 0.074 * Math.sin(Math.min(1, t * 1.25 + 0.1) * Math.PI * 0.78) + 0.006, (x, y) => (Math.sin(x * 120 + y * 20) > 0.2 ? c : shade(c, -0.12)), { seg: 10, rows: 16, face: () => v(0, 0.05, -1) })
    for (const s of [1, -1]) h.lock(on([[50 * s, 40, 0.014], [64 * s, 76, 0.028], [60 * s, 116, 0.02]]), 0.026, c)
  },
  bun: (f, c) => {
    const h = f.p.head
    h.cap(LINE, 0.012, c)
    if (BARE.has(f.hat)) { h.blob([0.088, 0.076, 0.084], c, { at: [0, HEAD.up + HEAD.y + 0.056, -0.05] }); h.ring(0.06, 0.022, shade(c, 0.08), { at: [0, HEAD.up + HEAD.y + 0.03, -0.045], rot: [-0.2, 0, 0], seg: 14 }); h.rope([[-0.06, HEAD.up + HEAD.y + 0.06, 0.02], [0, HEAD.up + HEAD.y + 0.1, 0.03], [0.07, HEAD.up + HEAD.y + 0.05, -0.02]], 0.024, shade(c, 0.06)) }
    for (const s of [1, -1]) h.lock(on([[30 * s, 36, 0.012], [58 * s, 68, 0.032], [56 * s, 108, 0.022]]), 0.024, c)
    bangs(h, c, 58, { half: 34, n: 4, out: 0.012 })
  },
  braids: (f, c) => {
    const h = f.p.head
    h.cap(LINE, 0.016, c); bangs(h, c, 70, { half: 46, n: 6 })
    for (const s of [1, -1]) {
      for (let i = 0; i < 8; i++) for (const k of [1, -1]) h.blob([0.032 - i * 0.0012, 0.032, 0.03 - i * 0.0012], shade(c, k > 0 ? 0.05 : -0.04), { at: [(0.215 - i * 0.005) * s + k * 0.014, 0.1 - i * 0.046 - (k > 0 ? 0.02 : 0), 0.03 + i * 0.013], rot: [0, 0, 0.5 * k], seg: 8 })
      h.ring(0.016, 0.012, '#c83313', { at: [0.18 * s, -0.27, 0.13], seg: 10 }); h.lock([[0.18 * s, -0.27, 0.13], [0.18 * s, -0.31, 0.14], [0.18 * s, -0.35, 0.135]], 0.026, c)
    }
  },
  buns: (f, c) => {
    const h = f.p.head
    h.cap(LINE, 0.016, c); bangs(h, c, 72, { half: 46, n: 7 })
    for (const s of [1, -1]) {
      const at = sk(82 * s, 36, 0.05)
      h.blob([0.092, 0.088, 0.088], c, { at })
      h.rope(Array.from({ length: 7 }, (_, i): P3 => { const a = i * 1.1; const r = 0.07 - i * 0.008; return [at[0] + Math.cos(a) * r, at[1] + 0.03 + i * 0.009, at[2] + Math.sin(a) * r] }), 0.022, shade(c, 0.07))
      h.lock([sk(74 * s, 70, 0.02), [0.23 * s, 0.1, 0.09], [0.2 * s, -0.02, 0.13], [0.235 * s, -0.14, 0.12]], 0.034, shade(c, 0.03))
      h.ring(0.06, 0.012, '#f3a0b5', { at: sk(82 * s, 42, 0.014), rot: [0, 0, -0.62 * s], seg: 14 })
    }
  },
  ribbon: (f, c) => {
    const h = f.p.head
    h.cap(LINE, 0.026, c); drape(h, c, 62, 298, -0.5, { out: 0.04, flare: 0.12 })
    for (const s of [1, -1]) h.rope([sk(58 * s, 66, 0.03), sk(62 * s, 98, 0.036), [0.185 * s, 0.02, 0.14], [0.165 * s, -0.2, 0.17], [0.15 * s, -0.42, 0.16]], (t) => 0.05 * Math.min(1, t * 8 + 0.4) * (1 - 0.75 * t * t), shade(c, 0.04), { flat: 0.5, rows: 18, face: ROUND })
    bangs(h, c, 78, { half: 48, n: 7, sweep: 10 })
    bowAt(h, '#16161a', [0, HEAD.up + 0.14, -HEAD.z - 0.06], 1.5, [0, Math.PI, 0])
  },
  crew: (f, c) => {
    const h = f.p.head
    h.cap(LINE, (_p, t) => 0.024 - 0.016 * t, (_x, y) => blend(c, f.skin, Math.max(0, Math.min(0.35, (HEAD.up + 0.02 - y) * 3))))
    for (let i = 0; i < 6; i++) { const a = -40 + i * 16; h.lock(on([[a * 0.5, 30, 0.02], [a * 0.8, 44, 0.03], [a, 54, 0.02]]), 0.05, shade(c, i % 2 ? 0.04 : -0.02), { tip: 0.3 }) }
  },
  fade: (f, c) => {
    const h = f.p.head
    h.cap(LINE, (_p, t) => (t < 0.5 ? 0.024 : 0.024 * Math.max(0.12, 1 - (t - 0.5) * 2)), (_x, y) => blend(c, f.skin, Math.max(0, Math.min(0.6, (HEAD.up + 0.06 - y) * 5))))
    for (let i = 0; i < 7; i++) { const a = -48 + i * 16; h.lock(on([[a * 0.4, 18, 0.022], [a * 0.8, 40, 0.036], [a, 56, 0.024]]), 0.054, shade(c, i % 2 ? 0.05 : -0.02), { tip: 0.25 }) }
  },
  quiff: (f, c) => {
    const h = f.p.head
    HAIR.fade(f, c)
    if (!pressed) for (let i = 0; i < 7; i++) { const a = -36 + i * 12; h.lock(on([[a, 8, 0.024], [a * 0.9, 34, 0.09], [a * 0.8, 52, 0.08], [a * 0.6, 60, 0.04]]), 0.06, shade(c, i % 2 ? 0.06 : -0.02), { tip: 0.2, thick: 0.5 }) }
  },
  undercut: (f, c) => {
    const h = f.p.head
    h.cap(LINE, 0.006, blend(c, f.skin, 0.4))
    h.cap([[0, 52], [40, 50], [70, 44], [110, 40], [180, 36]], 0.03, c)
    for (let i = 0; i < 8; i++) { const a = -50 + i * 14; h.lock(on([[a + 30, 10, 0.03], [a + 10, 34, 0.05], [a - 16, 56, 0.03]]), 0.06, shade(c, i % 2 ? 0.05 : -0.03), { tip: 0.25, thick: 0.45 }) }
  },
  slick: (f, c) => {
    const h = f.p.head
    h.cap(LINE, (_p, t) => 0.022 - 0.01 * t, c)
    for (let i = 0; i < 9; i++) { const a = -64 + i * 16; h.lock(on([[a, 58, 0.018], [a * 0.9, 30, 0.034], [a * 0.6 + 180 * Math.sign(a || 1) * 0, 6, 0.03], [180 - a * 0.6, 40, 0.024]]), 0.05, shade(c, i % 2 ? 0.1 : 0), { tip: 0.4 }) }
  },
  spiky: (f, c) => {
    const h = f.p.head
    h.cap(LINE, 0.018, c)
    if (!pressed) for (let i = 0; i < 18; i++) { const t = 10 + (i % 3) * 16; const a = (i * 47) % 360 - 180; if (t > curve(LINE, Math.abs(a)) - 10) continue; const p = sk(a, t, 0.02); const q = sk(a, t - 8, 0.11); h.lock([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], q], 0.05, shade(c, i % 2 ? 0.06 : -0.03), { tip: 0.05, thick: 0.5 }) }
  },
  twists: (f, c) => {
    const h = f.p.head
    h.cap(LINE, 0.016, shade(c, -0.05))
    for (let i = 0; i < 42; i++) {
      const t = 8 + (i % 6) * 13
      const a = ((i * 137.5) % 360) - 180
      if (t > curve(LINE, Math.abs(a))) continue
      const p = sk(a, t, 0.024)
      const end = sk(a, Math.min(118, t + 34), 0.05)
      h.rope([p, [(p[0] + end[0]) / 2 * 1.06, (p[1] + end[1]) / 2, (p[2] + end[2]) / 2 * 1.06], end], (k) => 0.016 * (1 - k * 0.4), shade(c, (i % 3) * 0.05 - 0.04), { seg: 6, rows: 5 })
    }
  },
  manbun: (f, c) => {
    HAIR.slick(f, c)
    if (!pressed) { f.p.head.blob([0.07, 0.065, 0.07], c, { at: sk(180, 30, 0.07), seg: 14 }); f.p.head.ring(0.04, 0.01, shade(c, -0.25), { at: sk(180, 38, 0.04), rot: [0.9, 0, 0], seg: 12 }) }
  },
  mohawk: (f, c) => {
    const h = f.p.head
    h.cap(LINE, 0.005, blend(c, f.skin, 0.45))
    if (!pressed) for (let i = 0; i < 12; i++) { const t = -50 + i * 15; const th = Math.abs(t); const a = t < 0 ? 0 : 180; const p = sk(a, th, 0.01); const q = sk(a, th, 0.13 - Math.abs(i - 4) * 0.008); h.lock([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], q], 0.07, shade(c, i % 2 ? 0.07 : -0.02), { tip: 0.15, thick: 0.25 }) }
  },
}
export function bowAt(h: Clay, c: string, at: P3, k: number, rot: P3 = [0, 0, 0]) {
  for (const s of [1, -1]) {
    h.blob([0.05 * k, 0.034 * k, 0.018 * k], c, { e: 0.8, at: [at[0] + 0.05 * k * s, at[1] + 0.008 * k, at[2]], rot: [rot[0], rot[1], 0.35 * s], seg: 10 })
    h.rope([at, [at[0] + 0.03 * k * s, at[1] - 0.05 * k, at[2] + (rot[1] ? -0.01 : 0.01)], [at[0] + 0.05 * k * s, at[1] - 0.12 * k, at[2]]], 0.012 * k, shade(c, -0.06), { flat: 0.4 })
  }
  h.blob([0.016 * k, 0.018 * k, 0.02 * k], shade(c, 0.12), { at, seg: 8 })
}

/** On the jaw: `theta` from the crown, so 112 is the top lip and 160 under the chin. */
function jaw(h: Clay, c: string | ((x: number, y: number, z: number) => string), { from = 104, to = 160, side = 100, out = 0.004, drop = 0 }: { from?: number; to?: number; side?: number; out?: number; drop?: number }) {
  h.surf(28, 10, (u, v) => {
    const phi = -side + 2 * side * u
    // Up the cheeks at the sides, down under the chin in the middle
    const mid = Math.cos(rad(phi) * (90 / side))
    const top = from + (1 - Math.abs(Math.sin(rad(phi) * (90 / side)))) * 18
    const t = top + (to - top) * v
    const e = out * Math.min(1, Math.min(u, 1 - u) * 10 + 0.2) * (0.4 + 0.6 * v)
    const p = skull(phi, t, e)
    return [p[0], p[1] - drop * v * v * mid, p[2] + drop * 0.3 * v * mid]
  }, c)
}
const stache = (h: Clay, c: string, w = 0.016, droop = 0) => h.rope([skull(-28, 113 + droop, 0.012), skull(-12, 110, 0.02), skull(0, 110, 0.022), skull(12, 110, 0.02), skull(28, 113 + droop, 0.012)], (t) => w * (0.5 + Math.sin(t * Math.PI) * 0.7), c, { flat: 0.5, rows: 12 })
const BEARDS: Record<string, Build> = {
  none: () => {},
  stubble: (f, c) => { const g = blend(c, f.skin, 0.55); jaw(f.p.head, g, { from: 112, to: 156, out: 0.003 }); stache(f.p.head, g, 0.01) },
  mustache: (f, c) => stache(f.p.head, c, 0.02, 4),
  goatee: (f, c) => { stache(f.p.head, c, 0.016, 8); jaw(f.p.head, c, { from: 122, to: 158, side: 26, out: 0.016, drop: 0.02 }) },
  strap: (f, c) => { jaw(f.p.head, c, { from: 132, to: 156, out: 0.01 }); for (const s of [1, -1]) f.p.head.rope([skull(92 * s, 98, 0.01), skull(94 * s, 116, 0.012), skull(86 * s, 132, 0.012)], 0.02, c, { flat: 0.5 }) },
  full: (f, c) => { const sh = (x: number, y: number) => (Math.sin(x * 160 + y * 40) > 0 ? c : shade(c, -0.08)); jaw(f.p.head, sh, { from: 110, to: 160, out: 0.03, drop: 0.05 }); stache(f.p.head, c, 0.022, 6) },
  frost: (f, c) => { const w = blend(c, '#f6f4ee', 0.75); const sh = (x: number, y: number) => (Math.sin(x * 120 + y * 60) > 0 ? w : shade(w, -0.06)); jaw(f.p.head, sh, { from: 108, to: 162, out: 0.04, drop: 0.12 }); stache(f.p.head, w, 0.026, 8) },
}

const BRIM = [[0, 56], [40, 58], [80, 66], [130, 92], [180, 100]] as const
export const beanie = (f: Fit, c: string) => {
  f.p.head.cap([[0, 54], [60, 62], [90, 76], [180, 104]], (_phi, t) => 0.052 + 0.03 * (1 - t), c, { seg: 34 })
  f.p.head.cap([[0, 60], [60, 68], [90, 82], [180, 108]], 0.066, (x, _y, z) => (Math.sin(Math.atan2(x, z) * 40) > 0 ? shade(c, 0.07) : shade(c, -0.08)), { from: 46, seg: 60 })
}
export const HATS: Record<string, Build> = {
  none: () => {},
  /** The rider's helmet. It is not in the wardrobe: it goes on with the work scooter, see helmeted(). */
  helmet: (f, c) => {
    const h = f.p.head
    // A smooth shell down over the ears and the back of the neck, open at the face, with a dark padded edge
    h.cap([[0, 60], [38, 64], [62, 104], [95, 118], [180, 122]], (_p, t) => 0.074 - 0.01 * t * t, c, { seg: 36 })
    h.cap([[0, 63], [38, 67], [60, 107], [95, 121], [180, 125]], 0.05, '#23262d', { from: 40, seg: 36 })
    // A short peak, and a clear visor pushed up over it
    h.surf(14, 4, (u, v) => {
      const a = (u - 0.5) * 2
      const [x, y, z] = skull((a * 180) / Math.PI * 0.8, 57, 0.074)
      return [x * (1 + 0.03 * v), y - v * 0.012, z + v * 0.075 * Math.cos((u - 0.5) * Math.PI) ** 0.6]
    }, '#23262d')
    // A black stripe over the crown and a white badge in front
    h.surf(3, 16, (u, v) => { const t = -46 + v * 150; const [x, y, z] = skull(t < 0 ? 0 : 180, Math.abs(t), 0.0785); return [x + (u - 0.5) * 0.05, y, z] }, '#23262d')
    for (const s of [1, -1]) h.blob([0.03, 0.03, 0.012], '#23262d', { at: skull(90 * s, 88, 0.074), rot: [0, (Math.PI / 2) * s, 0], seg: 12 })
    // The strap under the chin
    h.rope([skull(66, 104, 0.02), skull(48, 138, 0.02), skull(0, 158, 0.022), skull(-48, 138, 0.02), skull(-66, 104, 0.02)], 0.009, '#23262d', { flat: 0.5 })
  },
  cap: (f, c) => {
    const h = f.p.head
    h.cap([[0, 58], [60, 62], [100, 78], [180, 96]], (_p, t) => 0.05 + 0.012 * (1 - t), c)
    h.surf(14, 5, (u, v) => {
      const a = (u - 0.5) * 2.1
      const [x, y, z] = skull((a * 180) / Math.PI * 0.82, 58, 0.05)
      const k = Math.cos((u - 0.5) * Math.PI)
      return [x * (1 + 0.04 * v), y - 0.004 - v * 0.03 - 0.02 * (u - 0.5) ** 2 * 4 * v, z + v * 0.15 * k ** 0.6]
    }, shade(c, -0.06))
    h.blob([0.012, 0.008, 0.012], shade(c, -0.1), { at: [0, HEAD.up + HEAD.y + 0.062, 0], seg: 8 })
    h.blob([0.03, 0.02, 0.004], WHITE, { e: 0.5, at: skull(0, 44, 0.056), rot: [-0.72, 0, 0], seg: 10 })
  },
  beanie: (f, c) => { beanie(f, c); f.p.head.blob([0.032, 0.022, 0.005], WHITE, { e: 0.35, at: skull(24, 55, 0.07), rot: [-0.5, 0.4, 0] }) },
  pom: (f, c) => {
    beanie(f, c)
    for (let i = 0; i < 24; i++) { const t = Math.acos(1 - ((i + 0.5) / 24) * 2); const a = i * 2.4; f.p.head.blob([0.032, 0.032, 0.032], shade(c, (i % 3) * 0.06), { at: [Math.sin(t) * Math.cos(a) * 0.046, HEAD.up + HEAD.y + 0.125 + Math.cos(t) * 0.046, Math.sin(t) * Math.sin(a) * 0.046], seg: 7 }) }
  },
  bucket: (f, c) => {
    const h = f.p.head
    h.cap(BRIM.map(([a, t]) => [a, Math.min(72, t)] as const), (_p, t) => 0.056 - 0.01 * t, c)
    h.surf(30, 4, (u, v) => { const [x, y, z] = skull(u * 360, 66, 0.05 + v * 0.075); return [x, y - v * 0.052, z] }, shade(c, -0.05), true)
  },
  wide: (f, c) => {
    const h = f.p.head
    h.cap([[0, 56], [180, 60]], (_p, t) => 0.056 - 0.006 * t, c)
    h.surf(40, 5, (u, v) => { const a = u * Math.PI * 2; const r = 0.245 + v * 0.21; return [Math.sin(a) * r, HEAD.up + 0.135 + 0.035 * v * Math.cos(a * 2) - 0.02 * v, Math.cos(a) * r] }, (x, _y, z) => (Math.hypot(x, z) > 0.4 ? shade(c, -0.08) : c), true)
    h.ring(0.262, 0.02, c === WHITE || c === '#f4f2ec' ? '#f07f2e' : shade(c, -0.35), { at: [0, HEAD.up + 0.155, 0], sz: 0.96, seg: 30 })
  },
  phones: (f, c) => {
    const h = f.p.head
    h.rope([skull(90, 84, 0.04), skull(90, 45, 0.062), skull(0, 0, 0.066), skull(-90, 45, 0.062), skull(-90, 84, 0.04)], 0.02, shade(c, -0.2), { flat: 0.6, rows: 18 })
    for (const s of [1, -1]) { h.blob([0.034, 0.078, 0.07], c, { e: 0.7, at: [(HEAD.x + 0.04) * s, HEAD.up - 0.01, 0] }); h.ring(0.05, 0.008, '#5ff0c0', { at: [(HEAD.x + 0.074) * s, HEAD.up - 0.01, 0], rot: [0, 0, Math.PI / 2], seg: 16, glow: 0.8 }) }
  },
  muffs: (f, c) => {
    const h = f.p.head
    h.rope([skull(90, 84, 0.03), skull(90, 45, 0.05), skull(0, 0, 0.056), skull(-90, 45, 0.05), skull(-90, 84, 0.03)], 0.013, shade(c, -0.15), { rows: 18 })
    for (const s of [1, -1]) for (let i = 0; i < 16; i++) { const a = i * 2.4; const r = 0.062 * Math.sqrt(i / 16); h.blob([0.034, 0.034, 0.034], shade(c, (i % 3) * 0.07), { at: [(HEAD.x + 0.035 + 0.02 * (1 - i / 16)) * s, HEAD.up - 0.01 + Math.sin(a) * r, Math.cos(a) * r], seg: 7 }) }
  },
  santa: (f, _c) => {
    const h = f.p.head
    h.rope([[0, HEAD.up + 0.13, 0], [0, HEAD.up + 0.27, -0.02], [0.05, HEAD.up + 0.38, -0.07], [0.15, HEAD.up + 0.39, -0.1], [0.215, HEAD.up + 0.31, -0.11]], (t) => 0.256 * (1 - t) ** 1.1 + 0.014, '#c81e2b', { seg: 20, rows: 16, face: () => v(0, 0, 1) })
    h.ring(0.248, 0.042, WHITE, { at: [0, HEAD.up + 0.13, 0], rot: [-0.1, 0, 0], sz: 0.95, seg: 26 })
    h.blob([0.05, 0.05, 0.05], WHITE, { at: [0.225, HEAD.up + 0.28, -0.11] })
  },
  antlers: (f, _c) => {
    const h = f.p.head
    h.rope([skull(90, 60, 0.03), skull(0, 0, 0.036), skull(-90, 60, 0.03)], 0.014, '#4a2c1a', { rows: 14 })
    for (const s of [1, -1]) { h.rope([[0.09 * s, HEAD.up + 0.24, 0], [0.14 * s, HEAD.up + 0.36, -0.01], [0.13 * s, HEAD.up + 0.47, 0]], 0.02, '#8a5a36'); h.rope([[0.125 * s, HEAD.up + 0.33, 0], [0.2 * s, HEAD.up + 0.36, 0.01], [0.225 * s, HEAD.up + 0.43, 0.01]], 0.016, '#8a5a36') }
    h.blob([0.026, 0.026, 0.026], '#c83313', { at: [0, HEAD.up + HEAD.y + 0.05, 0.02], glow: 0.3 })
  },
  bow: (f, c) => {
    const h = f.p.head
    h.rope([skull(92, 78, 0.03), skull(88, 45, 0.05), skull(0, 6, 0.05), skull(-88, 45, 0.05), skull(-92, 78, 0.03)], 0.034, WHITE, { flat: 0.35, rows: 20, face: (p) => p.clone().setY(p.y - HEAD.up).normalize() })
    for (let i = 0; i < 11; i++) { const t = (i / 10) * 2 - 1; h.blob([0.009, 0.009, 0.006], NAVY, { at: skull(t > 0 ? 88 : -88, Math.abs(t) * 72 + 4, 0.063), seg: 6 }) }
    bowAt(h, c, skull(62, 30, 0.075), 1.15)
  },
  ears: (f, c) => {
    const h = f.p.head
    h.rope([skull(90, 80, 0.024), skull(90, 45, 0.045), skull(0, 0, 0.046), skull(-90, 45, 0.045), skull(-90, 80, 0.024)], 0.011, '#17181c', { rows: 18 })
    for (const s of [1, -1]) {
      const a = skull(90 * s, 46, 0.05); const b = skull(90 * s, 14, 0.05)
      h.rope([a, [a[0] * 1.14, a[1] + 0.15, 0], [a[0] * 1.02, a[1] + 0.185, 0], [b[0] * 1.2, b[1] + 0.02, 0]], 0.013, blend(c, '#ff6bd0', 0.65), { glow: 1, rows: 14 })
      h.blob([0.03, 0.045, 0.008], '#2a1830', { at: [(a[0] + b[0]) * 0.54, a[1] + 0.065, -0.004], rot: [0, 0, -0.45 * s] })
    }
  },
  crown: (f, _c) => {
    const h = f.p.head
    h.ring(0.205, 0.016, '#dff6ff', { at: [0, HEAD.up + 0.225, 0], sz: 0.95, glow: 0.6, seg: 26 })
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2
      const front_ = Math.max(0, Math.cos(a))
      const len = 0.075 + 0.1 * front_ ** 2 + (i % 2) * 0.03
      h.rope([[Math.sin(a) * 0.205, HEAD.up + 0.225, Math.cos(a) * 0.195], [Math.sin(a) * 0.228, HEAD.up + 0.225 + len, Math.cos(a) * 0.215]], (t) => 0.026 * (1 - t) * (0.6 + Math.sin(t * 3)) + 0.001, (_x, y) => blend('#63c8ff', '#f4fdff', Math.min(1, (y - HEAD.up - 0.225) / 0.16)), { seg: 5, rows: 5, glow: 0.8 })
    }
  },
  back: (f, c) => {
    const h = f.p.head
    h.cap([[0, 58], [60, 62], [100, 78], [180, 96]], (_p, t) => 0.05 + 0.012 * (1 - t), c)
    h.surf(14, 5, (u, v) => {
      const a = (u - 0.5) * 2.1
      const [x, y, z] = skull(180 + (a * 180) / Math.PI * 0.82, 72, 0.05)
      const k = Math.cos((u - 0.5) * Math.PI)
      return [x * (1 + 0.04 * v), y + v * 0.02, z - v * 0.13 * k ** 0.6]
    }, shade(c, -0.06))
    h.blob([0.012, 0.008, 0.012], shade(c, -0.1), { at: [0, HEAD.up + HEAD.y + 0.062, 0], seg: 8 })
  },
  flat: (f, c) => {
    const h = f.p.head
    const tweed = (x: number, y: number, z: number) => (Math.sin(x * 220) * Math.sin(z * 220 + y * 60) > 0 ? c : shade(c, -0.1))
    h.cap([[0, 50], [60, 58], [100, 76], [180, 92]], (_p, t) => 0.06 + 0.03 * (1 - t) - 0.03 * Math.max(0, 0.4 - t), tweed)
    h.surf(14, 4, (u, v) => { const a = (u - 0.5) * 2; const [x, y, z] = skull((a * 180) / Math.PI * 0.7, 52, 0.06); const k = Math.cos((u - 0.5) * Math.PI); return [x, y - 0.01 - v * 0.02, z + v * 0.07 * k ** 0.6] }, shade(c, -0.08))
    h.blob([0.012, 0.008, 0.012], shade(c, -0.12), { at: [0, HEAD.up + HEAD.y + 0.07, 0.03], seg: 8 })
  },
  trapper: (f, c) => {
    const h = f.p.head
    h.cap([[0, 58], [60, 64], [90, 80], [180, 100]], (_p, t) => 0.05 + 0.02 * (1 - t), c, { seg: 34 })
    const fur = (x: number, y: number) => (Math.sin(x * 300 + y * 200) > 0 ? '#e8dcc8' : '#cbbca4')
    h.ring(0.245, 0.03, fur, { at: [0, HEAD.up + 0.12, 0.006], rot: [-0.2, 0, 0], sz: 0.98, seg: 30 })
    for (const s of [1, -1]) { h.blob([0.03, 0.09, 0.075], c, { e: 0.6, at: [(HEAD.x + 0.03) * s, HEAD.up - 0.03, -0.01] }); h.blob([0.022, 0.08, 0.065], fur(0, 0), { e: 0.6, at: [(HEAD.x + 0.012) * s, HEAD.up - 0.035, -0.008] }) }
  },
  fedora: (f, c) => {
    const h = f.p.head
    h.cap([[0, 56], [180, 60]], (_p, t) => 0.07 - 0.02 * t, c)
    h.blob([0.07, 0.02, 0.1], shade(c, -0.1), { e: 0.4, at: [0, HEAD.up + HEAD.y + 0.085, 0] })
    h.surf(36, 4, (u, v) => { const a = u * Math.PI * 2; const r = 0.245 + v * 0.11; return [Math.sin(a) * r, HEAD.up + 0.13 + v * 0.02 * Math.cos(a) * Math.cos(a) - 0.015 * v * Math.max(0, Math.cos(a)), Math.cos(a) * r] }, shade(c, -0.05), true)
    h.ring(0.252, 0.018, shade(c, -0.45), { at: [0, HEAD.up + 0.152, 0], sz: 0.96, seg: 30 })
  },
  band: (f, c) => { f.p.head.surf(36, 3, (u, v) => skull(u * 360, 52 + v * 10, 0.03 + 0.005 * Math.sin(v * Math.PI)), (_x, y) => (Math.abs(y - (HEAD.up + 0.14)) < 0.006 ? WHITE : c), true) },
  beret: (f, c) => {
    const h = f.p.head
    h.blob([0.215, 0.06, 0.205], c, { e: 0.75, at: [0.03, HEAD.up + 0.22, -0.02], rot: [0.1, 0, -0.22], seg: 24 })
    h.ring(0.2, 0.012, shade(c, -0.12), { at: [0, HEAD.up + 0.17, -0.005], rot: [0.08, 0, -0.1], sz: 0.95, seg: 28 })
    h.blob([0.012, 0.022, 0.012], shade(c, -0.1), { at: [0.06, HEAD.up + 0.29, -0.02], seg: 8 })
  },
  flowers: (f, c) => {
    const h = f.p.head
    h.ring(0.215, 0.01, '#3d7a4a', { at: [0, HEAD.up + 0.19, 0], rot: [-0.14, 0, 0], sz: 0.95, seg: 28 })
    const tones = [c, '#ffd1dc', '#fff4c2', blend(c, '#ffffff', 0.4), '#c7b8ff']
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      const at: P3 = [Math.sin(a) * 0.22, HEAD.up + 0.19 + Math.cos(a) * 0.03, Math.cos(a) * 0.21]
      for (let k = 0; k < 5; k++) { const b = (k / 5) * Math.PI * 2; h.blob([0.018, 0.018, 0.008], tones[i % tones.length], { at: [at[0] + Math.sin(b) * 0.016, at[1] + Math.cos(b) * 0.016, at[2]], rot: [0, a, 0], seg: 6 }) }
      h.blob([0.009, 0.009, 0.009], '#f2bf2f', { at: [at[0] * 1.04, at[1], at[2] * 1.04], seg: 6 })
      if (i % 2) h.blob([0.022, 0.008, 0.012], '#4c9a5c', { at: [Math.sin(a + 0.22) * 0.225, at[1] - 0.012, Math.cos(a + 0.22) * 0.215], rot: [0, a, 0.5], seg: 6 })
    }
  },
  bunny: (f, c) => {
    const h = f.p.head
    h.rope([skull(92, 80, 0.026), skull(88, 45, 0.044), skull(0, 4, 0.046), skull(-88, 45, 0.044), skull(-92, 80, 0.026)], 0.012, c, { rows: 18 })
    for (const s of [1, -1]) {
      const b = skull(40 * s, 20, 0.04)
      h.blob([0.05, 0.17, 0.024], c, { e: 0.9, at: [b[0] + 0.03 * s, b[1] + 0.16, b[2] - 0.02], rot: [-0.1, 0, -0.25 * s] })
      h.blob([0.03, 0.13, 0.008], '#ffc4d6', { e: 0.9, at: [b[0] + 0.03 * s, b[1] + 0.16, b[2] - 0.002], rot: [-0.1, 0, -0.25 * s] })
    }
  },
  cowboy: (f, c) => {
    const h = f.p.head
    h.cap([[0, 56], [180, 60]], (_p, t) => 0.08 - 0.024 * t, c)
    h.blob([0.06, 0.03, 0.11], shade(c, -0.12), { e: 0.4, at: [0, HEAD.up + HEAD.y + 0.09, 0] })
    h.surf(40, 5, (u, v) => { const a = u * Math.PI * 2; const r = 0.245 + v * 0.17; const side = Math.abs(Math.sin(a)); return [Math.sin(a) * r, HEAD.up + 0.13 + v * v * 0.1 * side - 0.03 * v * Math.max(0, Math.cos(a)), Math.cos(a) * r * 0.9] }, shade(c, -0.04), true)
    h.ring(0.25, 0.016, '#3a2620', { at: [0, HEAD.up + 0.15, 0], sz: 0.95, seg: 30 })
    h.blob([0.014, 0.014, 0.006], SILVER, { at: [0, HEAD.up + 0.15, 0.24], seg: 8 })
  },
  clips: (f, c) => {
    const h = f.p.head
    for (const [phi, th] of [[30, 34], [44, 46], [-36, 40]] as const) {
      const at = skull(phi, th, 0.05)
      h.surf(10, 3, (u, w) => { const a = u * Math.PI * 2; const r = (Math.floor(u * 10 + 0.5) % 2 ? 0.014 : 0.03) * Math.sin(w * Math.PI) ** 0.5; return [Math.sin(a) * r, Math.cos(a) * r, (0.5 - w) * 0.01] }, c === NAVY ? '#f2bf2f' : c, true, { at, rot: [-0.6, rad(phi), 0], glow: 0.3 })
    }
  },
  tiara: (f, _c) => {
    const h = f.p.head
    h.rope([skull(80, 66, 0.03), skull(50, 40, 0.04), skull(0, 30, 0.044), skull(-50, 40, 0.04), skull(-80, 66, 0.03)], 0.007, '#e8edf5', { rows: 18 })
    for (let i = -4; i <= 4; i++) {
      const base = skull(i * 12, 30 + Math.abs(i) * 3.5, 0.045)
      const tall = 0.075 - Math.abs(i) * 0.012
      h.rope([base, [base[0] * 1.02, base[1] + tall, base[2] * 1.02 + 0.01]], (t) => 0.008 * (1 - t) + 0.002, '#f4f8ff', { seg: 5, glow: 0.4 })
      h.blob([0.011, 0.014, 0.008], i === 0 ? '#ff8fb8' : '#bfeaff', { at: [base[0] * 1.02, base[1] + tall * 0.55, base[2] * 1.02 + 0.012], seg: 6, glow: 0.9 })
    }
  },
  halo: (f, _c) => { f.p.head.ring(0.17, 0.018, '#fff1b8', { at: [0, HEAD.up + 0.43, -0.03], rot: [0.18, 0, 0], seg: 32, glow: 1 }) },
  knitband: (f, c) => {
    const rib = (x: number, _y: number, z: number) => (Math.sin(Math.atan2(x, z) * 30) > 0 ? c : shade(c, -0.08))
    f.p.head.surf(40, 4, (u, w) => skull(u * 360, 42 + w * 22, 0.04 + 0.012 * Math.sin(w * Math.PI)), rib, true)
    f.p.head.blob([0.04, 0.03, 0.02], shade(c, -0.05), { at: skull(0, 50, 0.062), seg: 10 })
  },
  ...MORE_HATS,
  ...ANIME_HATS,
}
export const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

const EYE = { x: 0.092, theta: 98, phi: 25 }
const lens = (s: number, out = 0.02) => skull(EYE.phi * s, EYE.theta - 1, out)
export const temples = (h: Clay, c: string, w = 0.006) => { for (const s of [1, -1]) h.rope([skull(46 * s, 93, 0.016), skull(70 * s, 92, 0.012), skull(96 * s, 94, 0.008)], w, c) }
export const frames = (make: (h: Clay, s: number, at: P3) => void, w = 0.006): Build => (f, c) => {
  const h = f.p.head
  for (const s of [1, -1]) make(h, s, lens(s))
  h.rope([skull(9, 95, 0.022), skull(0, 94, 0.03), skull(-9, 95, 0.022)], w, c); temples(h, c, w)
}
const GLASSES: Record<string, Build> = {
  none: () => {},
  round: (f, c) => frames((h, s, at) => h.ring(0.058, 0.0065, c, { at, rot: [Math.PI / 2, 0, -0.42 * s], seg: 22 }))(f, c),
  square: (f, c) => frames((h, s, at) => h.surf(28, 6, (u, w) => { const a = u * Math.PI * 2; const b = w * Math.PI * 2; const k = (z: number) => Math.sign(z) * Math.abs(z) ** 0.45; const r = 1 + Math.cos(b) * 0.13; return [k(Math.sin(a)) * 0.06 * r, k(Math.cos(a)) * 0.044 * r, Math.sin(b) * 0.007] }, c, true, { at, rot: [0, 0.42 * s, 0] }), 0.007)(f, c),
  shades: (f, c) => frames((h, s, at) => h.blob([0.064, 0.05, 0.012], shade(c, 0.04), { e: 0.62, at, rot: [0.05, 0.44 * s, 0] }), 0.008)(f, c),
  visor: (f, c) => { const h = f.p.head; h.surf(24, 6, (u, w) => skull(-62 + u * 124, 84 + w * 25 - 5 * Math.cos((u - 0.5) * Math.PI) * (1 - w), 0.03), (_x, y) => blend(c, '#9fc9e8', Math.max(0, (y - HEAD.up) * 6))); temples(h, c, 0.01) },
  cat: (f, c) => {
    frames((h, s, at) => {
      h.blob([0.074, 0.05, 0.014], c, { e: 0.8, at, rot: [0.04, 0.44 * s, 0.2 * s] })
      h.rope([[at[0] + 0.03 * s, at[1] + 0.03, at[2] - 0.004], [at[0] + 0.075 * s, at[1] + 0.06, at[2] - 0.036], [at[0] + 0.1 * s, at[1] + 0.082, at[2] - 0.062]], (t) => 0.03 * (1 - t) + 0.003, c, { flat: 0.6 })
      h.blob([0.056, 0.035, 0.012], shade(c, 0.22), { e: 0.85, at: [at[0] * 1.02, at[1] - 0.002, at[2] + 0.005], rot: [0.04, 0.44 * s, 0.16 * s] })
    }, 0.01)(f, c)
  },
  star: (f, c) => frames((h, s, at) => h.surf(20, 4, (u, w) => {
    const a = u * Math.PI * 2
    const r = (Math.floor(u * 20 + 0.5) % 4 === 0 ? 0.088 : Math.floor(u * 20 + 0.5) % 4 === 2 ? 0.05 : 0.064) * Math.sin(w * Math.PI) ** 0.5
    return [Math.sin(a) * r, Math.cos(a) * r, (w < 0.5 ? 1 : -1) * 0.009 * (1 - Math.sin(w * Math.PI)) + (0.5 - w) * 0.01]
  }, c === NAVY ? '#f2bf2f' : c, true, { at, rot: [0, 0.42 * s, 0.1 * s], glow: 0.35 }), 0.008)(f, c === NAVY ? '#f2bf2f' : c),
  led: (f, c) => {
    const h = f.p.head
    h.surf(26, 6, (u, w) => skull(-64 + u * 128, 84 + w * 24, 0.034), c); temples(h, c, 0.012)
    for (const [t, g] of [[91, '#ff5dc8'], [96, '#7d7bff'], [101, '#4fe3ff']] as const) h.rope(on([[-56, t, 0.04], [-28, t, 0.041], [0, t, 0.041], [28, t, 0.041], [56, t, 0.04]]), 0.0065, g, { glow: 1, rows: 16 })
  },
  aviator: (f, c) => frames((h, s, at) => {
    h.blob([0.062, 0.054, 0.01], blend('#2a3a4a', '#c9a24a', 0.15), { e: 0.85, at: [at[0], at[1] - 0.008, at[2]], rot: [0.05, 0.44 * s, -0.1 * s] })
    h.ring(0.058, 0.004, c === NAVY ? '#c9a24a' : c, { at: [at[0], at[1] - 0.006, at[2] - 0.002], rot: [Math.PI / 2, 0, -0.44 * s], seg: 20, scale: [1, 1, 0.9] })
  }, 0.004)(f, c === NAVY ? '#c9a24a' : c),
  sport: (f, c) => { const h = f.p.head; h.surf(26, 6, (u, w) => skull(-66 + u * 132, 86 + w * 18 - 6 * Math.cos((u - 0.5) * Math.PI) * (1 - w), 0.03), (x) => blend(c, '#ff8f3d', Math.abs(x) * 3)); temples(h, '#1b1c20', 0.01) },
  heart: (f, c) => {
    const col = c === NAVY ? '#ff5d8f' : c
    frames((h, s, at) => h.surf(24, 4, (u, w) => {
      const a = u * Math.PI * 2
      const hx = 16 * Math.sin(a) ** 3
      const hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)
      const k = 0.0042 * Math.sin(w * Math.PI) ** 0.5
      return [hx * k, hy * k + 0.006, (0.5 - w) * 0.012]
    }, col, true, { at, rot: [0, 0.42 * s, 0], glow: 0.25 }), 0.007)(f, col)
  },
  tinted: (f, c) => frames((h, s, at) => { h.ring(0.056, 0.005, '#d5b46a', { at, rot: [Math.PI / 2, 0, -0.42 * s], seg: 22 }); h.blob([0.054, 0.054, 0.006], blend(c, '#ffffff', 0.25), { at, rot: [0, 0.42 * s, 0], glow: 0.15 }) }, 0.005)(f, '#d5b46a'),
  goggles: (f, c) => {
    const h = f.p.head
    h.surf(30, 4, (u, w) => skull(u * 360, 62 + w * 8, 0.05), '#1b1c20', true)
    h.surf(20, 6, (u, w) => skull(-50 + u * 100, 54 + w * 22, 0.07), (x) => blend(c, '#ffd166', 0.5 + x * 2), false, { glow: 0.2 })
    h.ring(0.13, 0.012, '#f4f2ec', { at: skull(0, 65, 0.072), rot: [Math.PI / 2 - 0.9, 0, 0], sx: 1, sz: 0.5, seg: 22 })
  },
  slim: (f, c) => frames((h, s, at) => h.ring(0.05, 0.0048, c, { at, rot: [Math.PI / 2, 0, -0.42 * s], seg: 22, scale: [1.25, 1, 0.68] }), 0.0045)(f, c),
  ...MORE_GLASSES,
}

export const beads = (f: Fit, c: string, n: number, r: number, size: number, y: number, drop: number, glow = 0) => {
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const k = Math.max(0, Math.cos(a)); f.p.torso.blob([size, size, size], i % 2 ? c : shade(c, -0.12), { at: [Math.sin(a) * r, y - drop * k ** 1.5, Math.cos(a) * r * 0.9 + 0.03 * k], seg: 7, glow }) }
}
export const NECKS: Record<string, Build> = {
  none: () => {},
  scarf: (f, c) => {
    const t = f.p.torso
    t.ring(0.088, 0.034, c, { at: [0, 1.272, 0], rot: [0.1, 0, 0] }); t.ring(0.082, 0.03, shade(c, 0.06), { at: [0, 1.306, 0.004], rot: [-0.08, 0, 0.06] })
    t.rope([[0.06, 1.26, 0.1], [0.08, 1.16, 0.2], [0.085, 1.02, 0.215], [0.088, 0.92, 0.21]], 0.036, (_x, y) => (Math.floor(y * 24) % 4 ? c : shade(c, 0.35)), { flat: 0.4, rows: 18 })
  },
  choker: (f, c) => { f.p.torso.ring(0.058, 0.0095, c, { at: [0, 1.296, 0], scale: [1, 1.4, 1] }); f.p.torso.blob([0.011, 0.011, 0.006], SILVER, { at: [0, 1.29, 0.066], e: 0.5 }) },
  chain: (f, c) => { NECKS.choker(f, '#1b1c20'); beads(f, c, 26, 0.09, 0.0085, 1.256, 0.07); f.p.torso.blob([0.014, 0.019, 0.007], c, { at: [0, 1.166, 0.132], e: 0.7 }) },
  pearls: (f, c) => beads(f, c === SILVER ? '#f3ece2' : c, 20, 0.078, 0.0125, 1.268, 0.03),
  tied: (f, c) => {
    const t = f.p.torso
    const k = f.outer === 'none' ? 0 : 0.03
    t.rope([[0.05, 1.1, 0.16 + k], [0.11, 1.2, 0.11 + k], [0.15 + k, 1.24, 0], [0.08, 1.23, -0.13 - k], [0, 1.2, -0.16 - k], [-0.08, 1.23, -0.13 - k], [-0.15 - k, 1.24, 0], [-0.11, 1.2, 0.11 + k], [-0.05, 1.1, 0.16 + k]], (u) => 0.03 + 0.026 * Math.sin(u * Math.PI), c, { seg: 10, rows: 24, flat: 0.7 })
    t.blob([0.034, 0.03, 0.03], shade(c, -0.06), { at: [0, 1.1, 0.175 + k] })
    for (const s of [1, -1]) t.rope([[0.01 * s, 1.1, 0.175 + k], [0.05 * s, 1.0, 0.18 + k], [0.055 * s, 0.9, 0.165 + k]], 0.03, s > 0 ? c : shade(c, 0.05), { flat: 0.6 })
  },
  ice: (f, c) => { NECKS.choker(f, c); beads(f, '#bfeaff', 30, 0.094, 0.0105, 1.254, 0.085, 0.55); f.p.torso.rope([[0, 1.165, 0.14], [0, 1.11, 0.15]], (t) => 0.02 * (1 - t) * (0.5 + 2 * Math.min(0.5, t * 2)) + 0.002, '#8fe3ff', { seg: 6, glow: 1 }) },
  tags: (f, c) => { beads(f, SILVER, 34, 0.088, 0.005, 1.258, 0.11); f.p.torso.blob([0.022, 0.032, 0.004], SILVER, { e: 0.3, at: [0, 1.138, 0.14] }); f.p.torso.blob([0.022, 0.032, 0.004], shade(SILVER, -0.1), { e: 0.3, at: [0.012, 1.128, 0.143], rot: [0, 0, 0.3] }) },
  bandana: (f, c) => {
    const t = f.p.torso
    t.ring(0.08, 0.022, c, { at: [0, 1.285, 0], rot: [0.08, 0, 0] })
    t.surf(10, 6, (u, v) => { const a = (u - 0.5) * 1.6; return [Math.sin(a) * (0.1 - v * 0.06), 1.28 - v * 0.1, Math.cos(a) * (0.1 - v * 0.04) + 0.03 + v * 0.06] }, (x, y) => (Math.sin(x * 200) * Math.sin(y * 200) > 0.5 ? WHITE : c))
  },
  cuban: (f, c) => { const g = c === SILVER ? '#e6b84f' : c; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; const k = Math.max(0, Math.cos(a)); f.p.torso.ring(0.012, 0.005, g, { at: [Math.sin(a) * 0.09, 1.25 - 0.06 * k ** 1.5, Math.cos(a) * 0.082 + 0.03 * k], rot: [0, a, i % 2 ? Math.PI / 2 : 0], seg: 8, glow: 0.15 }) } },
  bowtie: (f, c) => { const t = f.p.torso; const z = 0.1; for (const s of [1, -1]) t.blob([0.04, 0.026, 0.014], c, { e: 0.7, at: [0.032 * s, 1.252, z], rot: [0, 0, 0.3 * s] }); t.blob([0.013, 0.016, 0.014], shade(c, -0.15), { at: [0, 1.252, z + 0.004] }) },
  locket: (f, c) => {
    beads(f, c, 34, 0.086, 0.0042, 1.262, 0.1)
    const z = 0.14
    f.p.torso.surf(16, 3, (u, w) => { const a = u * Math.PI * 2; const k = 0.0016 * Math.sin(w * Math.PI) ** 0.5; return [16 * Math.sin(a) ** 3 * k, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * k, (0.5 - w) * 0.012] }, c, true, { at: [0, 1.142, z], glow: 0.15 })
  },
  layered: (f, c) => { beads(f, c, 24, 0.074, 0.005, 1.28, 0.02); beads(f, c, 30, 0.086, 0.005, 1.262, 0.07); beads(f, c, 36, 0.096, 0.0055, 1.25, 0.13); f.p.torso.blob([0.012, 0.012, 0.006], '#f3ece2', { at: [0, 1.118, 0.15] }) },
  ribbon: (f, c) => { f.p.torso.ring(0.06, 0.012, c, { at: [0, 1.298, 0], scale: [1, 1.6, 1] }); bowAt(f.p.torso, c, [0.0, 1.3, 0.066], 0.45) },
  stole: (f, c) => {
    const fur = (x: number, y: number, z: number) => (Math.sin(x * 260 + z * 220) * Math.sin(y * 260) > 0 ? c : shade(c, 0.1))
    f.p.torso.rope([[0.08, 0.95, 0.18], [0.16, 1.12, 0.14], [0.17, 1.24, 0], [0.08, 1.27, -0.12], [-0.08, 1.27, -0.12], [-0.17, 1.24, 0], [-0.16, 1.12, 0.14], [-0.08, 0.95, 0.18]], 0.05, fur, { seg: 12, rows: 28 })
  },
  ...MORE_NECKS,
  ...ANIME_NECKS,
}

export const EARLOBE = (s: number): P3 => [(HEAD.x + 0.034) * s, HEAD.up - 0.086, -0.004]
const EARS: Record<string, Build> = {
  none: () => {},
  studs: (f, c) => { for (const s of [1, -1]) f.p.head.blob([0.012, 0.012, 0.012], c, { at: EARLOBE(s), seg: 8, glow: 0.15 }) },
  hoops: (f, c) => { for (const s of [1, -1]) { const [x, y, z] = EARLOBE(s); f.p.head.ring(0.027, 0.0055, c, { at: [x, y - 0.026, z], rot: [0, 0, Math.PI / 2], seg: 18, glow: 0.1 }) } },
  drops: (f, c) => { for (const s of [1, -1]) { const [x, y, z] = EARLOBE(s); f.p.head.rope([[x, y, z], [x, y - 0.03, z]], 0.004, c); f.p.head.blob([0.006, 0.024, 0.016], c, { e: 0.4, at: [x, y - 0.052, z], glow: 0.1 }) } },
  flakes: (f, c) => { for (const s of [1, -1]) { const [x, y, z] = EARLOBE(s); f.p.head.rope([[x, y, z], [x, y - 0.024, z]], 0.0035, c); for (let i = 0; i < 3; i++) f.p.head.blob([0.0045, 0.03, 0.0055], '#c9f3ff', { e: 0.6, at: [x, y - 0.054, z], rot: [(i * Math.PI) / 3, 0, 0], seg: 6, glow: 1 }) } },
  pearls: (f, c) => { for (const s of [1, -1]) { const [x, y, z] = EARLOBE(s); f.p.head.blob([0.008, 0.008, 0.008], c, { at: [x, y, z], seg: 6 }); f.p.head.blob([0.016, 0.016, 0.016], '#f3ece2', { at: [x, y - 0.03, z], seg: 10, glow: 0.12 }) } },
  cuff: (f, c) => { for (const s of [1, -1]) { const [x, y, z] = EARLOBE(s); for (const d of [0.04, 0.07]) f.p.head.ring(0.014, 0.004, c, { at: [x - 0.004 * s, y + d, z - 0.01], rot: [0, 0, Math.PI / 2], seg: 12 }) } },
  hearts: (f, c) => { for (const s of [1, -1]) { const [x, y, z] = EARLOBE(s); f.p.head.surf(16, 3, (u, w) => { const a = u * Math.PI * 2; const k = 0.0018 * (0.75 + 0.25 * Math.sin(w * Math.PI)); return [(0.5 - w) * 0.006, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * k, 16 * Math.sin(a) ** 3 * k] }, c, true, { at: [x, y - 0.034, z], glow: 0.12 }) } },
  stars: (f, c) => { for (const s of [1, -1]) { const at = EARLOBE(s); f.p.head.surf(10, 3, (u, w) => { const a = u * Math.PI * 2; const r = (Math.floor(u * 10 + 0.5) % 2 ? 0.007 : 0.016) * Math.sin(w * Math.PI) ** 0.5; return [(0.5 - w) * 0.006, Math.cos(a) * r, Math.sin(a) * r] }, c === SILVER ? '#ffe08a' : c, true, { at, glow: 1 }) } },
  chains: (f, c) => { for (const s of [1, -1]) { const [x, y, z] = EARLOBE(s); f.p.head.rope([[x, y, z], [x + 0.002 * s, y - 0.08, z]], 0.0028, c); f.p.head.blob([0.004, 0.01, 0.01], c, { e: 0.4, at: [x + 0.002 * s, y - 0.088, z], glow: 0.2 }) } },
  ...MORE_EARS,
}

export const strap = (f: Fit, c: string, s: number, r = 0.011) => f.p.torso.rope([[-0.15 * s, 0.86, 0.11], [-0.03 * s, 1.06, 0.205], [0.1 * s, 1.235, 0.1], [0.125 * s, 1.28, -0.02], [0.02 * s, 1.1, -0.2], [-0.15 * s, 0.86, -0.1]], r, c, { flat: 0.5, rows: 24 })
const BAGS: Record<string, Build> = {
  none: () => {},
  // Carried on the left forearm, so the right hand stays free for things
  tote: (f, c) => { const a = f.p.armL; a.blob([0.052, 0.11, 0.125], c, { e: 0.3, at: [0.02, -0.66, 0] }); for (const x of [0.052, -0.012]) a.rope([[x, -0.57, 0.06], [0.02 + (x - 0.02) * 0.4, -0.47, 0.035], [0.02 + (x - 0.02) * 0.4, -0.47, -0.035], [x, -0.57, -0.06]], 0.0085, shade(c, -0.15), { rows: 14 }); a.blob([0.054, 0.012, 0.03], shade(c, 0.25), { e: 0.4, at: [0.021, -0.63, 0] }) },
  shoulder: (f, c) => { const t = f.p.torso; t.blob([0.04, 0.066, 0.1], c, { e: 0.45, at: [0.275, 0.93, -0.04], rot: [0, 0, 0.06] }); t.blob([0.044, 0.034, 0.102], shade(c, -0.1), { e: 0.45, at: [0.276, 0.965, -0.04] }); t.rope([[0.27, 0.99, 0.04], [0.23, 1.22, 0.02], [0.2, 1.268, -0.02], [0.23, 1.2, -0.08], [0.27, 0.99, -0.12]], 0.012, shade(c, -0.1), { rows: 18, flat: 0.6 }); t.blob([0.006, 0.012, 0.014], '#e6b84f', { at: [0.321, 0.94, -0.04], e: 0.5 }) },
  cross: (f, c) => { strap(f, shade(c, -0.12), 1); f.p.torso.blob([0.07, 0.05, 0.028], c, { e: 0.45, at: [-0.15, 0.84, 0.14], rot: [0, -0.55, 0] }); f.p.torso.blob([0.072, 0.02, 0.03], shade(c, -0.1), { e: 0.45, at: [-0.15, 0.868, 0.141], rot: [0, -0.55, 0] }) },
  pack: (f, c) => {
    const t = f.p.torso
    const z = f.outer === 'none' ? 0 : 0.035
    t.blob([0.145, 0.19, 0.085], c, { e: 0.5, at: [0, 1.0, -0.21 - z] }); t.blob([0.105, 0.085, 0.04], shade(c, -0.08), { e: 0.5, at: [0, 0.93, -0.29 - z] }); t.blob([0.148, 0.05, 0.09], shade(c, 0.08), { e: 0.5, at: [0, 1.16, -0.212 - z] })
    for (const s of [1, -1]) t.rope([[0.09 * s, 1.14, -0.14], [0.112 * s, 1.27, -0.02], [0.112 * s, 1.17, 0.15 + z], [0.13 * s, 0.98, 0.13 + z], [0.15 * s, 0.9, -0.04]], 0.019, shade(c, -0.15), { flat: 0.4, rows: 20 })
  },
  bear: (f, c) => {
    const t = f.p.torso
    const z = -0.235 - (f.outer === 'none' ? 0 : 0.035)
    const b = c === TINT_DARK ? '#b98e62' : c
    t.blob([0.125, 0.14, 0.09], b, { at: [0, 0.94, z] }); t.blob([0.105, 0.095, 0.09], b, { at: [0, 1.13, z - 0.02] })
    t.blob([0.05, 0.036, 0.04], shade(b, 0.4), { at: [0, 1.11, z - 0.1] }); t.blob([0.016, 0.012, 0.012], NAVY, { at: [0, 1.122, z - 0.138] }); t.blob([0.075, 0.085, 0.03], shade(b, 0.35), { at: [0, 0.94, z - 0.075] })
    for (const s of [1, -1]) { t.blob([0.034, 0.034, 0.022], b, { at: [0.078 * s, 1.215, z - 0.01] }); t.blob([0.011, 0.013, 0.008], NAVY, { at: [0.042 * s, 1.15, z - 0.098] }); t.blob([0.036, 0.06, 0.036], shade(b, -0.06), { at: [0.12 * s, 0.98, z - 0.05], rot: [0.5, 0, 0.5 * s] }); t.blob([0.042, 0.042, 0.05], shade(b, -0.06), { at: [0.07 * s, 0.82, z - 0.06] }); t.rope([[0.08 * s, 1.16, z + 0.08], [0.112 * s, 1.27, -0.02], [0.112 * s, 1.17, 0.16], [0.13 * s, 0.98, 0.15], [0.14 * s, 0.9, -0.04]], 0.015, shade(b, -0.2), { flat: 0.5, rows: 20 }) }
    bowAt(t, '#c83313', [0, 1.045, z - 0.09], 0.8, [0, Math.PI, 0])
  },
  sling: (f, c) => { strap(f, shade(c, -0.2), -1, 0.014); f.p.torso.blob([0.11, 0.05, 0.035], c, { e: 0.45, at: [0.02, 1.08, 0.18], rot: [0, 0, 0.5] }); f.p.torso.rope([[-0.07, 1.04, 0.212], [0.11, 1.12, 0.212]], 0.004, SILVER) },
  duffel: (f, c) => { const t = f.p.torso; t.rope([[0.22, 0.86, 0.12], [0.24, 0.86, -0.18]], 0.09, c, { seg: 14 }); t.blob([0.006, 0.07, 0.07], shade(c, -0.2), { at: [0.26, 0.86, 0.13] }); t.blob([0.006, 0.07, 0.07], shade(c, -0.2), { at: [0.27, 0.86, -0.19] }); t.rope([[0.25, 0.92, 0.04], [0.21, 1.22, 0.03], [0.17, 1.27, -0.02], [0.21, 1.2, -0.08], [0.25, 0.92, -0.1]], 0.012, shade(c, -0.2), { rows: 18, flat: 0.6 }) },
  purse: (f, c) => { const a = f.p.armL; a.blob([0.036, 0.06, 0.08], c, { e: 0.4, at: [0.02, -0.56, 0] }); a.blob([0.038, 0.022, 0.082], shade(c, -0.12), { e: 0.4, at: [0.02, -0.52, 0] }); a.rope([[0.02, -0.5, 0.05], [0.02, -0.44, 0.02], [0.02, -0.44, -0.02], [0.02, -0.5, -0.05]], 0.007, shade(c, -0.2), { rows: 12 }); a.blob([0.008, 0.01, 0.006], '#e6b84f', { at: [0.058, -0.53, 0] }) },
  quilted: (f, c) => {
    strap(f, '#e6b84f', -1, 0.006)
    const q = (x: number, y: number) => (Math.abs(Math.sin((x + y) * 90)) < 0.25 || Math.abs(Math.sin((x - y) * 90)) < 0.25 ? shade(c, -0.15) : c)
    f.p.torso.blob([0.08, 0.055, 0.026], q, { e: 0.35, at: [0.15, 0.84, 0.14], rot: [0, 0.55, 0] }); f.p.torso.blob([0.014, 0.01, 0.006], '#e6b84f', { at: [0.135, 0.85, 0.17], rot: [0, 0.55, 0], glow: 0.2 })
  },
  camera: (f, c) => { strap(f, shade(c, -0.3), 1, 0.008); const t = f.p.torso; t.blob([0.07, 0.045, 0.035], '#1b1c20', { e: 0.25, at: [-0.04, 1.02, 0.18] }); t.blob([0.072, 0.02, 0.036], c, { e: 0.25, at: [-0.04, 1.052, 0.18] }); t.ring(0.022, 0.012, '#2a2c31', { at: [-0.04, 1.02, 0.22], rot: [Math.PI / 2, 0, 0], seg: 14 }); t.blob([0.016, 0.016, 0.004], '#6fa8d8', { at: [-0.04, 1.02, 0.232], glow: 0.3 }) },
  heart: (f, c) => { strap(f, shade(c, -0.15), 1, 0.008); f.p.torso.surf(20, 4, (u, w) => { const a = u * Math.PI * 2; const k = 0.0042 * Math.sin(w * Math.PI) ** 0.4; return [16 * Math.sin(a) ** 3 * k, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * k, (0.5 - w) * 0.05] }, c === NAVY ? '#ff5d8f' : c, true, { at: [-0.15, 0.84, 0.15], rot: [0, -0.55, 0], glow: 0.12 }) },
  guitar: (f, c) => {
    const t = f.p.torso
    const z = -0.25 - (f.outer === 'none' ? 0 : 0.035)
    t.blob([0.15, 0.15, 0.05], c, { at: [0.06, 0.86, z], rot: [0, 0, -0.5] }); t.blob([0.11, 0.11, 0.05], c, { at: [0.0, 0.99, z], rot: [0, 0, -0.5] })
    t.ring(0.04, 0.01, '#2a1a10', { at: [0.03, 0.92, z - 0.05], rot: [Math.PI / 2, 0, 0], seg: 14 })
    t.rope([[0.0, 0.97, z - 0.05], [-0.2, 1.36, z - 0.03]], 0.018, '#4a2c1a'); t.blob([0.03, 0.06, 0.02], '#2a1a10', { at: [-0.22, 1.41, z - 0.03], rot: [0, 0, -0.5] })
    strap(f, '#2a2c31', -1, 0.01)
  },
  ...MORE_BAGS,
  ...ANIME_BAGS,
}
const TINT_DARK = '#6b4330'

const BACKS: Record<string, Build> = {
  none: () => {},
  wings: (f, c) => { for (const s of [1, -1]) for (const [i, [a, b]] of ([[0.42, 0.2], [0.4, 0.04], [0.3, -0.12]] as const).entries()) f.p.torso.rope([[0.04 * s, 1.1, -0.16], [a * 0.6 * s, 1.1 + b * 0.9, -0.23], [a * s, 1.1 + b, -0.24]], (t) => 0.075 * Math.sin((0.15 + t * 0.85) * Math.PI) ** 0.7 + 0.004, shade(c, -0.06 * i), { flat: 0.14, rows: 12, face: () => v(0, 0.1, 1) }) },
  cape: (f, c) => {
    const t = f.p.torso
    const sky = (x: number, y: number) => blend(c === '#f4f2ec' ? '#141c46' : c, '#3a2a78', Math.max(0, Math.min(1, (1.2 - y) * 0.9 + x * 0.6)))
    const at = (u: number, w: number): P3 => { const a = Math.PI * (0.62 + u * 0.76); const r = 0.21 + 0.17 * w; return [Math.sin(a) * r * (1 + 0.04 * Math.sin(u * 26) * w), 1.25 - w * 1.0, Math.cos(a) * r * 0.95 - 0.02 - 0.07 * w] }
    t.surf(30, 12, at, sky)
    for (let i = 0; i < 46; i++) { const p = at(0.04 + 0.92 * Math.abs(Math.sin(i * 12.9898) * 43.7 % 1), 0.06 + 0.9 * Math.abs(Math.sin(i * 78.233) * 43.7 % 1)); t.blob([0.005 + (i % 3) * 0.003, 0.005 + (i % 3) * 0.003, 0.005], i % 4 ? '#ffffff' : '#ffe08a', { at: [p[0] * 1.02, p[1], p[2] - 0.006], seg: 5, glow: 1 }) }
    t.rope([[0.19, 1.24, -0.06], [0.13, 1.27, 0.06], [0, 1.22, 0.15], [-0.13, 1.27, 0.06], [-0.19, 1.24, -0.06]], 0.013, '#e6b84f', { rows: 16 })
  },
  // The moving ones are in Avatar.tsx
  lantern: () => {},
  aurora: () => {},
  angel: (f, c) => {
    const w = c === '#f4f2ec' || c === WHITE ? WHITE : blend(c, WHITE, 0.6)
    for (const s of [1, -1]) for (let i = 0; i < 7; i++) {
      const a = 0.15 + i * 0.12
      const len = 0.5 - i * 0.045
      f.p.torso.rope([[0.05 * s, 1.12, -0.17], [Math.cos(a) * len * 0.55 * s, 1.12 + Math.sin(a) * len * 0.4 + 0.05, -0.24], [Math.cos(a) * len * s, 1.1 + Math.sin(a) * len * 0.6 - 0.12 * i * 0.2, -0.26]], (t) => 0.05 * Math.sin((0.1 + t * 0.9) * Math.PI) ** 0.8 + 0.006, shade(w, -0.02 * i), { flat: 0.3, rows: 10, face: () => v(0, 0, -1), glow: 0.15 })
    }
  },
  board: (f, c) => { const z = -0.24 - (f.outer === 'none' ? 0 : 0.035); f.p.torso.blob([0.11, 0.55, 0.018], (_x, y) => (Math.abs(y - 1.0) < 0.04 ? WHITE : c), { e: 0.35, at: [0, 1.0, z], rot: [0, 0, 0.35] }); for (const y of [0.85, 1.15]) f.p.torso.blob([0.06, 0.03, 0.03], '#1b1c20', { at: [Math.sin(-0.35) * (y - 1) * 1.0, y, z - 0.02] }); strap(f, '#2a2c31', 1, 0.009) },
  balloon: (f, c) => {
    const col = c === '#f4f2ec' ? '#ff5d8f' : c
    f.p.torso.rope([[0.16, 1.2, -0.08], [0.22, 1.5, -0.14], [0.26, 1.85, -0.18]], 0.003, WHITE, { rows: 10 })
    f.p.torso.surf(20, 6, (u, w) => { const a = u * Math.PI * 2; const k = 0.0065 * Math.sin(w * Math.PI) ** 0.55; return [16 * Math.sin(a) ** 3 * k, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * k, (0.5 - w) * 0.1] }, col, true, { at: [0.26, 1.96, -0.18], glow: 0.35 })
  },
  bigbow: (f, c) => bowAt(f.p.torso, c, [0, 1.06, -0.2 - (f.outer === 'none' ? 0 : 0.035)], 2.2, [0, Math.PI, 0]),
  fairy: (f, c) => {
    const tint = c === '#f4f2ec' ? '#bfeaff' : c
    for (const s of [1, -1]) for (const [a, b, k] of [[0.42, 0.3, 1], [0.32, -0.16, 0.75]] as const) {
      f.p.torso.surf(16, 6, (u, w) => { const t = u * Math.PI * 2; const r = w; return [(0.04 + (a * 0.5 + Math.cos(t) * a * 0.5) * r) * s * k, 1.1 + (b * 0.5 + Math.sin(t) * 0.14) * r * k, -0.2 - 0.04 * r] }, (x, y) => blend(tint, '#ffffff', 0.3 + 0.3 * Math.sin((x + y) * 30)), false, { glow: 0.55 })
    }
  },
  ...MORE_BACKS,
  ...ANIME_BACKS,
}

export const PIECES: Partial<Record<Slot, Record<string, Build>>> = { hair: { ...HAIR, ...ANIME_HAIR }, beard: BEARDS, top: TOPS, outer: OUTERS, bottom: BOTTOMS, legs: LEGWEAR, shoes: SHOES, hat: HATS, glasses: GLASSES, neck: NECKS, ears: EARS, bag: BAGS, back: BACKS, hands: { ...HANDS, ...ANIME_HANDS } }

/** The bare figure. */
function figure(f: Fit) {
  const { p, skin } = f
  p.torso.turn([[0.05, 1.37], [0.052, 1.31], [0.06, 1.262], [0.09 * f.girth, 1.235], [body(f, 1.19), 1.19], [body(f, 1.13), 1.13], [body(f, 1.04), 1.04], [body(f, 0.9), 0.9], [body(f, 0.76), 0.76], [0.08, 0.715], [0.002, 0.705]], skin, { sz: D })
  const w = 0.046 * f.girth
  arms(f, (a, mirror) => {
    a.turn([[0.004, 0.05], [w * 0.9, 0.026], [w, -0.03], [w * 0.9, -0.2], [w * 0.8, -0.36], [w * 0.72, -0.42]], skin, { seg: 12, mirror })
    a.blob([0.034, 0.048, 0.042], skin, { at: [0, -0.452, 0.002], e: 0.85, mirror, seg: 12 })
    a.rope([[-0.012, -0.43, 0.026], [-0.016, -0.455, 0.05], [-0.016, -0.478, 0.052]], 0.0145, skin, { mirror, seg: 6 })
  })
  const bootTop = SHAFT[f.shoes] !== undefined && SLIM.has(f.bottom) ? SHAFT[f.shoes] : undefined
  const legSkin = bootTop === undefined ? skin : (_x: number, y: number) => {
    // The boot is a shell over the leg. Match the small area beneath its cuff to the boot so
    // tiny gaps from the two intersecting meshes do not reveal a strip of skin.
    const t = Math.max(0, Math.min(1, (bootTop - y) / 0.035))
    const smooth = t * t * (3 - 2 * t)
    return blend(skin, f.c.shoes ?? '#ffffff', smooth)
  }
  legs(f, (l, mirror) => l.turn([[0.06, 0.03], [0.068, -0.08], [0.054, -0.34], [0.052, -0.46], [0.042, -0.62], [0.044, -0.7]], legSkin, { seg: 12, mirror }))
}
function headOf(f: Fit) {
  const h = f.p.head
  h.surf(32, 22, (u, w) => skull(u * 360, w * 180), f.skin, true)
  h.blob([0.016, 0.0135, 0.014], blend(f.skin, '#e0705a', 0.12), { at: skull(0, 104, 0.002), seg: 10 })
  for (const s of [1, -1]) {
    h.blob([0.022, 0.056, 0.042], f.skin, { at: [(HEAD.x + 0.008) * s, HEAD.up - 0.035, -0.008], rot: [0.12, 0.35 * s, -0.14 * s], seg: 14 })
    h.blob([0.014, 0.034, 0.024], blend(f.skin, '#d2604c', 0.2), { at: [(HEAD.x + 0.021) * s, HEAD.up - 0.034, 0.005], rot: [0.12, 0.45 * s, -0.14 * s], seg: 10 })
  }
}

/** The shoe size slider: everything below the ankle grows out from the heel, keeping the sole on the ground. */
function bigFeet(p: Parts, k: number) {
  if (Math.abs(k - 1) < 0.01) return
  for (const c of [p.legL, p.legR]) {
    for (let i = 0; i < c.pos.length; i += 3) {
      const y = c.pos[i + 1]
      const t = Math.max(0, Math.min(1, (-0.6 - y) / 0.06))
      if (!t) continue
      const s = 1 + (k - 1) * t
      c.pos[i] *= s
      c.pos[i + 2] = -0.03 + (c.pos[i + 2] + 0.03) * s
    }
  }
}

/** The width slider, as how much wider the body is than usual. Avatar.tsx moves the shoulders to match. */
const girth = (wide: number) => 0.86 + wide * 0.014
const fit = (look: AvatarLook): Fit => {
  shape.now = look.head
  const p = newParts()
  for (const l of LIMBS) p[l].skin = look.skin
  return { p, skin: look.skin, top: look.top, shoes: look.shoes, bottom: look.bottom, hat: look.hat, hair: look.hair, outer: look.outer, under: false, low: 9, girth: girth(look.wide), c: look.colors }
}
const meshes = (p: Parts) => Object.fromEntries(LIMBS.map((l) => [l, p[l].build()])) as Record<Limb, THREE.BufferGeometry | null>

/** All limbs as one shape, each corner hanging on its limb by its place in LIMBS, see jointed.tsx. */
function whole(p: Parts): THREE.BufferGeometry {
  const all = LIMBS.map((l) => p[l])
  const count = all.reduce((n, c) => n + c.pos.length / 3, 0)
  const pos = new Float32Array(count * 3)
  // Sixteen bits for a color and for a direction are more than anybody can see, and take less memory
  const nor = new Int16Array(count * 4)
  const col = new Uint16Array(count * 4)
  const glow = new Float32Array(count)
  const at = new Uint8Array(count * 4)
  const idx = new (count > 65535 ? Uint32Array : Uint16Array)(all.reduce((n, c) => n + c.idx.length, 0))
  let from = 0
  let i = 0
  all.forEach((c, limb) => {
    const n = c.pos.length / 3
    pos.set(c.pos, from * 3)
    glow.set(c.glow, from)
    for (let v = 0; v < n; v++) {
      for (let k = 0; k < 3; k++) {
        nor[(from + v) * 4 + k] = Math.round(c.nor[v * 3 + k] * 32767)
        col[(from + v) * 4 + k] = Math.round(Math.min(1, Math.max(0, c.col[v * 3 + k])) * 65535)
      }
      col[(from + v) * 4 + 3] = c.stuff[v] * 65535
      at[(from + v) * 4] = limb
    }
    for (const x of c.idx) idx[i++] = from + x
    from += n
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true))
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true))
  g.setAttribute('glow', new THREE.BufferAttribute(glow, 1))
  g.setAttribute('skinIndex', new THREE.BufferAttribute(at, 4))
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  return g
}

/** Everybody dressed the same shares one shape. The last few stay around for whoever comes back. */
const made = new Map<string, { geo: THREE.BufferGeometry; used: number }>()
const SPARE = 24
/** Yellow, as Rin asked (2026-12-23). */
export const HELMET = '#ffc400'
/** Body, head and everything worn, limb by limb. */
function sew(look: AvatarLook): Parts {
  const f = fit(look)
  figure(f)
  headOf(f)
  for (const [slot, set] of Object.entries(PIECES)) {
    f.under = slot === 'top' && look.outer !== 'none' && look.outer !== 'vest'
    // Sleeves of their own making are hidden by the jacket too
    const bareArms = f.under ? [f.p.armL, f.p.armR] : []
    if (f.under) { f.p.armL = new Clay(); f.p.armR = new Clay() }
    pressed = slot === 'hair' && !BARE.has(look.hat)
    set[look[slot as Slot]]?.(f, look.colors[slot as Slot] ?? '#ffffff')
    if (f.under) [f.p.armL, f.p.armR] = bareArms
  }
  if (look.legend) { pressed = false; LEGEND_WEAR[look.legend](f) }
  bigFeet(f.p, feetOf(look.feet))
  return f.p
}
/** The limbs as shapes of their own, for a figure put together by hand. Whoever asks throws them out again. */
export const limbsOf = (own: AvatarLook) => meshes(sew(worn(own)))
/** Dressed for work: the rider's helmet in place of whatever is on the head. */
export function dressed(own: AvatarLook, helmet = false) {
  const was = worn(own)
  const look: AvatarLook = helmet ? { ...was, hat: 'helmet' as AvatarLook['hat'], ears: 'none', colors: { ...was.colors, hat: HELMET } } : was
  const key = `${fine.q}|${helmet ? 'helmet|' : ''}${packLook(was)}`
  let m = made.get(key)
  if (!m) made.set(key, (m = { geo: whole(sew(look)), used: 0 }))
  return { geo: m.geo, hold() { m.used++; return () => { m.used--; tidy() } } }
}
function tidy() {
  let spare = [...made.values()].filter((m) => !m.used).length
  for (const [k, m] of made) {
    if (spare <= SPARE) return
    if (m.used) continue
    m.geo.dispose()
    made.delete(k)
    spare--
  }
}
/** One piece by itself, or on a bare head, for the tiles in the editor and the shop. */
/** `flat` leaves out the head under a hat or glasses. */
export function alone(slot: Slot, id: string, look: AvatarLook, flat = false): Record<Limb, THREE.BufferGeometry | null> {
  const f = fit({ ...look, hat: slot === 'hat' ? (id as never) : 'none', outer: 'none' })
  if (!flat && ['face', 'brows', 'eyes', 'lips', 'hair', 'beard', 'hat', 'glasses', 'ears'].includes(slot)) headOf(f)
  if (!flat && slot !== 'hair' && ['hat', 'glasses', 'ears', 'beard'].includes(slot)) HAIR.buzz(f, look.colors.hair!)
  pressed = false
  PIECES[slot]?.[id]?.(f, look.colors[slot] ?? '#ffffff')
  return meshes(f.p)
}
