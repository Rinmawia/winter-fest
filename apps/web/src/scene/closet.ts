import { type Clay, HEAD, type P3, blend, curve, shade, skull } from './clay.ts'
import {
  type Build, type Fit, BOTTOMS, D, EARLOBE, HIPS, JOINT, NAVY, SILVER, TOPS, WHITE, arms, aurora, beanie, belt, body, bowAt, buttons, collar, edges, frames, front, hem, laces, lapels, legTube, legs, shaft, shoe, sleeve, strap, tails, temples, trousers, v, wrap,
} from './wardrobe.ts'

/**
 * The second rack: everything added to the wardrobe in December 2026. wardrobe.ts puts these behind its own
 * pieces. The two files import each other, so nothing here may call into wardrobe.ts before a piece is built.
 */
type Rack = Record<string, Build>
type Paint = (x: number, y: number, z: number) => string

const GOLD = '#e6b84f'
const RED = '#c8202c'
const LEAF = '#1f7a4c'
const TAU = Math.PI * 2
/** The same "random" number between 0 and 1 for the same input. */
const dice = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }
/** Black is where most slots start. Some pieces have a better color to start from. */
const or = (c: string, d: string) => (c === NAVY ? d : c)

/** A flat star facing +z. */
const star = (k: Clay, c: string, r: number, at: P3, rot: P3 = [0, 0, 0], glow = 0, n = 5) => k.surf(n * 2, 3, (u, w) => {
  const a = u * TAU
  const q = (Math.round(u * n * 2) % 2 ? r * 0.45 : r) * Math.sin(w * Math.PI) ** 0.5
  return [Math.sin(a) * q, Math.cos(a) * q, (0.5 - w) * r * 0.4]
}, c, true, { at, rot, glow })
/** A snowflake facing +z. */
const flake = (k: Clay, c: string, r: number, at: P3, rot: P3 = [0, 0, 0], glow = 0) => { for (let i = 0; i < 3; i++) k.blob([r, r * 0.17, r * 0.12], c, { e: 0.5, at, rot: [rot[0], rot[1], (i * Math.PI) / 3], seg: 8, glow }) }
/** Five petals and a middle, facing +z before `turn`. */
const flower = (k: Clay, c: string, r: number, at: P3, turn = 0, mid = '#f2bf2f') => {
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; k.blob([r * 0.52, r * 0.52, r * 0.24], c, { at: [at[0] + Math.sin(a) * r * 0.55 * Math.cos(turn), at[1] + Math.cos(a) * r * 0.55, at[2] - Math.sin(a) * r * 0.55 * Math.sin(turn)], rot: [0, turn, 0], seg: 7 }) }
  k.blob([r * 0.3, r * 0.3, r * 0.3], mid, { at: [at[0] + Math.sin(turn) * r * 0.18, at[1], at[2] + Math.cos(turn) * r * 0.18], seg: 6 })
}
/** A spot on the front or back of the torso, `out` off the bare body. */
const spotOn = (f: Fit, a: number, y: number, out: number): P3 => { const r = body(f, y) + out; return [Math.sin(a) * r, y, Math.cos(a) * r * D] }
/** Bands of color by height: [from this height up, color]. The first one is the lowest. */
const bands = (list: readonly (readonly [number, string])[], y: number) => { let c = list[0][1]; for (const [at, col] of list) if (y >= at) c = col; return c }

export const MORE_TOPS: Rack = {
  halter: (f, c) => {
    const r = wrap(f, c, { top: 1.16, low: 0.9, t: 0.012 })
    f.p.torso.ring(r - 0.004, 0.007, shade(c, 0.1), { sz: D, at: [0, 0.9, 0] })
    for (const s of [1, -1]) f.p.torso.rope([[0.075 * s, 1.13, 0.112], [0.058 * s, 1.22, 0.088], [0.045 * s, 1.292, 0.03], [0, 1.31, -0.062]], 0.014, c, { flat: 0.5, rows: 14 })
    bowAt(f.p.torso, shade(c, 0.08), [0, 1.3, -0.068], 0.5, [0, Math.PI, 0])
  },
  ruffle: (f, c) => {
    const r = wrap(f, c, { low: 0.82, t: 0.02 }); hem(f, shade(c, -0.06), r, 0.818, 0.01)
    sleeve(f, c, { t: 0.024, puff: 0.03, cuff: shade(c, 0.12) })
    if (f.under) return void f.p.torso.turn([[0.062, 1.32], [0.078, 1.33], [0.07, 1.27]], shade(c, 0.14), { seg: 20 })
    // Three frills around the chest and one at the neck, wavy at the edge
    for (const [i, y] of [1.17, 1.09, 1.01].entries()) f.p.torso.surf(56, 3, (u, w) => {
      const a = u * TAU
      const q = body(f, y) + 0.02 + w * (0.028 + 0.012 * Math.sin(u * TAU * 14 + i))
      return [Math.sin(a) * q, y - w * 0.05, Math.cos(a) * q * D]
    }, (_x, yy) => blend(c, '#ffffff', 0.05 + Math.max(0, y - yy) * 4), true)
    f.p.torso.surf(40, 3, (u, w) => { const a = u * TAU; const q = 0.062 + w * (0.022 + 0.008 * Math.sin(u * TAU * 11)); return [Math.sin(a) * q, 1.29 + w * 0.026, Math.cos(a) * q] }, shade(c, 0.16), true)
  },
  sweatervest: (f, c) => {
    // A white shirt with a knitted vest over it
    wrap(f, WHITE, { low: 0.78, t: 0.012 }); sleeve(f, WHITE, { t: 0.018, puff: 0.014, cuff: WHITE })
    const rib: Paint = (x, y, z) => (Math.abs(Math.sin(Math.atan2(x, z) * 9)) < 0.22 && y > 0.86 && y < 1.2 ? shade(c, 0.13) : c)
    const r = wrap(f, rib, { top: 1.222, low: 0.83, t: 0.034, rows: 18, seg: 44 }); hem(f, shade(c, -0.14), r, 0.826, 0.014, 44)
    f.p.torso.rope([[0.082, 1.246, 0.052], [0, 1.13, front(f, 1.13, 0.036)], [-0.082, 1.246, 0.052]], 0.013, shade(c, -0.14))
    for (const s of [1, -1]) f.p.torso.rope([[0.02 * s, 1.278, -0.062], [0.07 * s, 1.275, 0.01], [0.034 * s, 1.232, 0.092]], 0.023, WHITE, { flat: 0.35 })
  },
  layered: (f, c) => {
    // A loose tee over a striped long sleeve
    TOPS.tee(f, c)
    if (f.under) return
    const st: Paint = (_x, y) => (Math.floor((y + 4) * 26) % 2 ? NAVY : WHITE)
    const w = 0.048 * f.girth
    arms(f, (a, mirror) => { a.turn([[w + 0.006, -0.15], [w + 0.008, -0.28], [w + 0.002, -0.43]], st, { seg: 14, rows: 26, mirror }) })
    collar(f, WHITE, 0.068, 0.009, 1.268)
    star(f.p.torso, shade(c, c === WHITE ? -0.5 : 0.55), 0.052, [0, 1.06, front(f, 1.06, 0.03)])
  },
  tiedye: (f, c) => {
    const tones = [c, blend(c, '#ff6fb0', 0.55), blend(c, '#ffe07a', 0.6), blend(c, '#5fd3ff', 0.55), WHITE]
    // A spiral from the middle of the chest
    const swirl: Paint = (x, y) => { const q = Math.hypot(x, y - 1.03); return tones[Math.floor((((Math.atan2(y - 1.03, x) / TAU) * 3 + q * 13) % 1 + 1) % 1 * 5)] }
    wrap(f, swirl, { low: 0.77, t: 0.028, flare: 0.016, rows: 34, seg: 52 }); collar(f, tones[1])
    if (!f.under) arms(f, (a, mirror) => { const w = 0.048 * f.girth + 0.028; a.turn([[0.004, 0.068], [w, 0.032], [w + 0.006, -0.05], [w + 0.004, -0.14], [w, -0.22]], (_x, y) => tones[Math.floor((y + 1) * 24) % 5], { seg: 16, rows: 20, mirror }) })
  },
  holiday: (f, c) => {
    wrap(f, c, { low: 0.77, t: 0.028, flare: 0.016 }); sleeve(f, c, { len: 0.22, t: 0.032, puff: 0.01 })
    for (const s of [1, -1]) f.p.torso.rope([[0.02 * s, 1.282, -0.064], [0.08 * s, 1.272, 0.01], [0.055 * s, 1.2, 0.108]], 0.028, shade(c, 0.1), { flat: 0.3 })
    buttons(f, WHITE, [1.14, 1.04, 0.94, 0.84], 0, (y) => front(f, y, 0.032))
    if (f.under) return
    for (let i = 0; i < 26; i++) {
      const y = 1.17 - (i % 5) * 0.082 - dice(i) * 0.02
      const a = i * 2.4 + 0.5
      const at = spotOn(f, a, y, 0.032 + 0.012 * ((1.2 - y) / 0.4))
      if (i % 3) flower(f.p.torso, i % 2 ? WHITE : '#ffb84d', 0.024, at, a, i % 2 ? '#f2bf2f' : WHITE)
      else f.p.torso.blob([0.008, 0.034, 0.004], LEAF, { at, rot: [0, a, 0.7], seg: 7 })
    }
  },
  cowl: (f, c) => {
    const rib: Paint = (x, y, z) => (Math.sin(Math.atan2(x, z) * 34) > 0 ? c : shade(c, y > 0.86 ? -0.05 : -0.1))
    const r = wrap(f, rib, { low: 0.8, t: 0.034, seg: 56 }); hem(f, shade(c, -0.07), r, 0.795, 0.014, 56)
    sleeve(f, c, { t: 0.026, puff: 0.022, cuff: shade(c, -0.07) })
    f.p.torso.ring(0.098, 0.03, shade(c, 0.03), { at: [0, 1.25, 0.018], rot: [0.32, 0, 0], sz: 1.04 }); f.p.torso.ring(0.08, 0.026, shade(c, 0.08), { at: [0, 1.29, 0.008], rot: [0.22, 0, 0] })
  },
  block: (f, c) => {
    // Three blocks of color, and sleeves that do not match
    const tri: Paint = (x, y) => (y > 1.06 ? c : x > 0 ? WHITE : blend(c, '#ffd166', 0.75))
    const r = wrap(f, tri, { low: 0.8, t: 0.04, rows: 30, seg: 40 }); hem(f, shade(c, -0.1), r, 0.79, 0.014, 40); collar(f, shade(c, -0.1), 0.076, 0.015)
    if (!f.under) for (const [a, mirror, col] of [[f.p.armL, false, WHITE], [f.p.armR, true, blend(c, '#ffd166', 0.75)]] as const) {
      const w = 0.048 * f.girth + 0.026
      a.turn([[0.004, 0.068], [w, 0.034], [w + 0.01, -0.04], [w + 0.02, -0.2], [w + 0.022, -0.33], [w - 0.004, -0.43]], (_x, y) => (y > -0.14 ? c : col), { seg: 14, rows: 20, mirror })
      a.turn([[w - 0.004, -0.42], [w - 0.012, -0.455]], shade(c, -0.1), { seg: 14, mirror })
    }
  },
  corset: (f, c) => {
    const bone: Paint = (x, _y, z) => (Math.abs(Math.sin(Math.atan2(x, z) * 7)) < 0.16 ? shade(c, 0.22) : blend(c, '#ffffff', 0.05))
    const r = wrap(f, bone, { top: 1.155, low: 0.86, t: 0.014, seg: 56 })
    f.p.torso.ring(body(f, 1.15) + 0.014, 0.008, WHITE, { sz: D, at: [0, 1.152, 0], seg: 28 }); f.p.torso.ring(r - 0.002, 0.007, shade(c, 0.2), { sz: D, at: [0, 0.86, 0] })
    for (let i = 0; i < 5; i++) { const y = 1.1 - i * 0.05; const z = front(f, y, 0.02); for (const s of [1, -1]) f.p.torso.rope([[0.018 * s, y, z], [-0.018 * s, y - 0.035, z - 0.002]], 0.0035, WHITE, { seg: 5, rows: 3 }) }
    bowAt(f.p.torso, WHITE, [0, 1.13, front(f, 1.13, 0.026)], 0.42)
    for (const s of [1, -1]) f.p.torso.rope([[0.09 * s, 1.14, 0.1], [0.095 * s, 1.235, 0.02], [0.075 * s, 1.15, -0.1]], 0.007, c)
  },
  xmas: (f, c) => {
    const g = or(c, '#1f5a3c')
    TOPS.sweat(f, g)
    const t = f.p.torso
    const at = (x: number, y: number): P3 => [x, y, front(f, y, 0.044) - Math.abs(x) * 0.22]
    // A knitted tree with lights that are really on
    for (const [i, [y, w]] of ([[0.93, 0.082], [0.99, 0.064], [1.045, 0.046], [1.09, 0.028]] as const).entries()) t.rope([at(-w, y), at(0, y + 0.03), at(w, y)], (k) => 0.026 * Math.sin((0.12 + k * 0.76) * Math.PI), shade(LEAF, g === LEAF ? 0.3 : 0.12 + i * 0.05), { flat: 0.4 })
    t.blob([0.014, 0.022, 0.006], '#6b4330', { e: 0.4, at: at(0, 0.9) })
    star(t, '#ffd76a', 0.024, [0, 1.14, front(f, 1.14, 0.05)], [0, 0, 0], 0.9)
    const bulbs = ['#ff5d5d', '#ffd166', '#5fd3ff', '#ff8fd0']
    for (let i = 0; i < 9; i++) { const y = 0.935 + (i % 4) * 0.045; const x = (dice(i + 3) - 0.5) * 0.12 * (1 - (y - 0.92) * 3.4); const p = at(x, y + 0.01); t.blob([0.0085, 0.0085, 0.007], bulbs[i % 4], { at: [p[0], p[1], p[2] + 0.02], seg: 6, glow: 1 }) }
    for (const s of [1, -1]) flake(t, WHITE, 0.018, [0.1 * s, 1.13, front(f, 1.13, 0.024)], [0, 0.6 * s, 0])
  },
  kawrchei: (f, _c) => {
    // White cloth with woven bands of red, green and black
    const weave: Paint = (x, y) => {
      const b = bands([[0, WHITE], [0.845, NAVY], [0.86, RED], [0.9, NAVY], [0.915, WHITE], [0.965, LEAF], [0.978, WHITE], [1.03, NAVY], [1.045, RED], [1.105, NAVY], [1.12, WHITE], [1.165, LEAF], [1.178, WHITE]], y)
      // Small light diamonds inside the red
      return b === RED && Math.abs(((x * 26 + 50) % 2) - 1) + Math.abs(y - (y > 1 ? 1.075 : 0.88)) * 34 < 0.6 ? '#f6e3b0' : b
    }
    const r = wrap(f, weave, { low: 0.8, t: 0.018, rows: 62, seg: 64 }); hem(f, WHITE, r, 0.8, 0.008); collar(f, NAVY, 0.074, 0.009)
    if (!f.under) arms(f, (a, mirror) => {
      const w = 0.048 * f.girth + 0.02
      a.turn([[0.004, 0.06], [w, 0.03], [w + 0.004, -0.04], [w + 0.004, -0.14], [w + 0.004, -0.25]], (_x, y) => bands([[-1, RED], [-0.235, NAVY], [-0.222, WHITE], [-0.17, LEAF], [-0.158, WHITE], [-0.12, NAVY], [-0.108, RED], [-0.06, NAVY], [-0.048, WHITE]], y), { seg: 16, rows: 44, mirror })
    })
  },
}

/** Big loose sleeves that widen to the wrist. */
const bell = (f: Fit, c: string | Paint, w: number, end: number, trim: string, len = 0.4) => arms(f, (a, mirror) => {
  const b = 0.048 * f.girth
  a.turn([[0.008, 0.075], [b + 0.036, 0.04], [b + 0.046, -0.06], [b + w * 0.6, -len * 0.6], [b + w, -len]], c, { seg: 20, rows: typeof c === 'string' ? 0 : 20, mirror })
  a.ring(b + w - 0.002, end, trim, { at: [0, -len, 0], mirror, seg: 20 })
})
const PATCHES = ['#c8432f', '#e8a33d', '#6b3f8f', '#2f7a72', '#e27a92', '#33507f', '#f1e2c0']

export const MORE_OUTERS: Rack = {
  track: (f, c) => {
    const r = wrap(f, c, { top: 1.25, low: 0.84, t: 0.05, gap: 0.03 })
    hem(f, WHITE, r + 0.002, 0.84, 0.012)
    f.p.torso.ring(0.08, 0.022, c, { at: [0, 1.278, -0.004], rot: [0.16, 0, 0] }); f.p.torso.ring(0.082, 0.008, WHITE, { at: [0, 1.3, -0.002], rot: [0.16, 0, 0] })
    f.p.torso.rope([[0, 1.262, front(f, 1.24, 0.054)], [0, 1.05, front(f, 1.05, 0.054)], [0, 0.85, front(f, 0.85, 0.054)]], 0.009, WHITE)
    sleeve(f, c, { t: 0.036, puff: 0.024, cuff: WHITE })
    arms(f, (a, mirror) => { const w = 0.048 * f.girth + 0.044; for (const z of [0.014, -0.014]) a.rope([[w * 0.7, 0.045, z], [w + 0.004, 0, z], [w + 0.014, -0.15, z], [w + 0.017, -0.3, z], [w + 0.004, -0.4, z]], 0.006, WHITE, { mirror, seg: 5 }) })
    for (const s of [1, -1]) f.p.torso.rope([[0.09 * s, 0.98, front(f, 0.98, 0.036)], [0.135 * s, 0.9, front(f, 0.9, 0.014)]], 0.006, WHITE)
  },
  poncho: (f, c) => {
    const w: Paint = (_x, y) => bands([[0, shade(c, -0.25)], [0.83, '#e8d9bd'], [0.85, c], [0.93, blend(c, '#e6b84f', 0.7)], [0.96, shade(c, -0.25)], [0.99, '#e8d9bd'], [1.01, c]], y)
    // Down to a point in front and behind, open at the arms
    f.p.torso.surf(56, 18, (u, k) => { const a = u * TAU; const deep = 0.36 + 0.13 * Math.abs(Math.cos(a)) ** 1.5; const q = 0.085 + 0.225 * Math.sin(Math.min(1, k * 1.15) * Math.PI * 0.5) ** 0.36; return [Math.sin(a) * q * f.girth, 1.275 - k * deep - 0.02 * k * k, Math.cos(a) * q * 0.82] }, w, true)
    f.p.torso.ring(0.084, 0.026, shade(c, 0.08), { at: [0, 1.276, 0], rot: [0.12, 0, 0] })
    for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU; const y = 1.255 - 0.36 - 0.13 * Math.abs(Math.cos(a)) ** 1.5; const x = Math.sin(a) * 0.31 * f.girth; const z = Math.cos(a) * 0.31 * 0.82; f.p.torso.rope([[x, y + 0.01, z], [x * 1.03, y - 0.04, z * 1.03]], 0.006, '#e8d9bd', { seg: 5, rows: 3 }) }
  },
  capelet: (f, c) => {
    f.p.torso.turn([[0.075, 1.285], [0.16 * f.girth, 1.274], [0.235 * f.girth, 1.24], [0.272 * f.girth, 1.17], [0.29 * f.girth, 1.04], [0.3 * f.girth, 0.93]], c, { sz: 0.84, gap: 0.12, seg: 32 })
    f.p.torso.turn([[0.3 * f.girth, 0.945], [0.306 * f.girth, 0.915]], shade(c, -0.18), { sz: 0.84, gap: 0.12, seg: 32 })
    f.p.torso.ring(0.09, 0.034, '#f1e6d2', { at: [0, 1.27, -0.002], rot: [0.14, 0, 0] })
    bowAt(f.p.torso, shade(c, -0.18), [0, 1.215, 0.222], 0.85)
  },
  fleece: (f, c) => {
    const n: Paint = (x, y, z) => (Math.sin(x * 330 + z * 210) * Math.sin(y * 310) > 0 ? c : shade(c, 0.1))
    const r = wrap(f, n, { top: 1.25, low: 0.83, t: 0.062, gap: 0.05, rows: 26, seg: 48 }); hem(f, shade(c, -0.4), r + 0.002, 0.83, 0.012)
    f.p.torso.ring(0.09, 0.03, shade(c, 0.06), { at: [0, 1.274, -0.004], rot: [0.16, 0, 0] })
    edges(f, shade(c, -0.4), { gap: 0.05, t: 0.062, low: 0.84, w: 0.007 })
    arms(f, (a, mirror) => { const w = 0.048 * f.girth + 0.05; a.turn([[0.01, 0.07], [w, 0.035], [w + 0.008, -0.12], [w + 0.006, -0.3], [w - 0.012, -0.41]], n, { seg: 18, rows: 18, mirror }); a.turn([[w - 0.01, -0.4], [w - 0.02, -0.44]], shade(c, -0.4), { seg: 14, mirror }) })
    f.p.torso.blob([0.04, 0.036, 0.008], shade(c, -0.4), { e: 0.35, at: [0.1, 1.09, front(f, 1.09, 0.048)], rot: [0, 0.62, 0] })
  },
  raincoat: (f, c) => {
    const y = or(c, '#f2bf2f')
    const wet: Paint = (x, yy) => blend(y, '#ffffff', 0.04 + 0.14 * Math.max(0, Math.sin(x * 22 + yy * 12)))
    wrap(f, wet, { top: 1.25, low: 0.73, t: 0.062, flare: 0.03, gap: 0.03, rows: 14 }); tails(f, y, { t: 0.094, low: -0.2, flare: 0.05, gap: 0.03 })
    sleeve(f, y, { t: 0.046, puff: 0.024, cuff: shade(y, -0.12) })
    f.p.torso.rope([[0.05, 1.2, 0.12], [0.1, 1.262, 0.05], [0.12, 1.28, -0.04], [0, 1.25, -0.15], [-0.12, 1.28, -0.04], [-0.1, 1.262, 0.05], [-0.05, 1.2, 0.12]], (t) => 0.016 + 0.038 * Math.sin(t * Math.PI) ** 1.2, shade(y, 0.08), { rows: 22, seg: 10 })
    for (const b of [1.12, 1.0, 0.88]) { const z = front(f, b, 0.07); f.p.torso.rope([[-0.035, b, z], [0.035, b, z]], 0.006, '#4a3020', { seg: 5 }); f.p.torso.blob([0.007, 0.018, 0.007], '#e8d9bd', { at: [0.03, b, z + 0.006], seg: 6 }) }
    for (const s of [1, -1]) f.p.torso.blob([0.05, 0.02, 0.01], shade(y, -0.08), { e: 0.4, at: [0.12 * s, 0.86, front(f, 0.86, 0.048)], rot: [0, 0.6 * s, 0] })
  },
  robe: (f, c) => {
    const deep = blend(c, '#5d2440', 0.45)
    const fade: Paint = (_x, y) => blend(deep, c, Math.max(0, Math.min(1, (y - 0.7) / 0.45)))
    wrap(f, fade, { top: 1.25, low: 0.73, t: 0.056, flare: 0.012 }); tails(f, (_x, y) => blend(shade(deep, -0.3), deep, Math.max(0, Math.min(1, (y + 0.55) / 0.55))), { t: 0.07, low: -0.54, flare: 0.05 })
    // One side folded over the other, and a wide sash with a knot
    for (const s of [-1, 1]) f.p.torso.rope([[0.03 * s, 1.29, -0.07], [0.084 * s, 1.275, 0.01], [0.055 * s, 1.18, front(f, 1.18, 0.05)], [-0.03 * s, 1.05, front(f, 1.05, 0.064 + (s > 0 ? 0.006 : 0))], [-0.075 * s, 0.96, front(f, 0.96, 0.05)]], 0.028, s > 0 ? '#f1e2c0' : shade('#f1e2c0', -0.08), { flat: 0.35, rows: 18, face: (p) => p.clone().setY(0.02).normalize() })
    f.p.torso.turn([[body(f, 0.98) + 0.058, 0.985], [body(f, 0.92) + 0.068, 0.93], [body(f, 0.86) + 0.064, 0.865]], shade(c, 0.35), { sz: D + 0.03, seg: 28 })
    bowAt(f.p.torso, shade(c, 0.45), [0, 0.95, -front(f, 0.95, 0.09)], 1.5, [0, Math.PI, 0])
    f.p.torso.ring(body(f, 0.925) + 0.07, 0.006, GOLD, { sz: D + 0.03, at: [0, 0.925, 0], seg: 28 })
    bell(f, fade2(c, deep), 0.085, 0.009, '#f1e2c0')
  },
  patchwork: (f, c) => {
    const tones = [c, ...PATCHES]
    const quilted = (k: number): Paint => (x, y, z) => { const a = Math.floor(((Math.atan2(x, z) + Math.PI) / TAU) * 12); const b = Math.floor((y + 4) * k); return tones[Math.floor(dice(a * 3.1 + b * 7.7) * tones.length)] }
    wrap(f, quilted(9), { top: 1.245, low: 0.73, t: 0.056, flare: 0.02, gap: 0.36, rows: 32, seg: 48 }); tails(f, (x, y, z) => quilted(9)(Math.abs(x), y, z), { t: 0.074, low: -0.4, flare: 0.07, gap: 0.36, rows: 24, seg: 48 })
    edges(f, '#f1e2c0', { gap: 0.36, t: 0.056, flare: 0.02, low: 0.74, w: 0.013 }); f.p.torso.ring(0.088, 0.02, '#f1e2c0', { at: [0, 1.262, -0.006], rot: [0.18, 0, 0] })
    arms(f, (a, mirror) => { const w = 0.048 * f.girth + 0.04; a.turn([[0.01, 0.075], [w, 0.04], [w + 0.014, -0.08], [w + 0.03, -0.24], [w + 0.03, -0.38]], quilted(10), { seg: 36, rows: 34, mirror }); a.ring(w + 0.026, 0.011, '#f1e2c0', { at: [0, -0.38, 0], mirror }) })
  },
  tailcoat: (f, c) => {
    wrap(f, c, { top: 1.245, low: 0.86, t: 0.046, gap: 0.34 }); lapels(f, NAVY === c ? '#3a3d45' : NAVY, 0.05, { down: 0.97, w: 0.05, gap: 0.42 })
    sleeve(f, c, { t: 0.03, puff: 0.004, cuff: GOLD })
    // Two long tails behind, gold cord across the front and on the shoulders
    for (const s of [1, -1]) {
      f.p.torso.surf(10, 12, (u, k) => { const a = Math.PI - s * (0.06 + u * (1.15 - k * 0.55)); const q = body(f, 0.86) + 0.046 + k * 0.07; return [Math.sin(a) * q, 0.875 - k * 0.52, Math.cos(a) * q * (D + 0.05)] }, c)
      f.p.torso.surf(10, 12, (u, k) => { const a = Math.PI - s * (0.06 + (1 - u) * (1.15 - k * 0.55)); const q = body(f, 0.86) + 0.04 + k * 0.07; return [Math.sin(a) * q, 0.875 - k * 0.52, Math.cos(a) * q * (D + 0.05)] }, '#7a1b2a')
      buttons(f, GOLD, [1.08, 1.01, 0.94], 0.078 * s, (y) => front(f, y, 0.044))
      f.p.torso.blob([0.052, 0.014, 0.05], GOLD, { e: 0.6, at: [0.17 * s * f.girth, 1.245, 0] })
      for (let i = 0; i < 8; i++) { const a = (i / 7 - 0.5) * 2.6; const x = (0.17 * f.girth + 0.048 * Math.cos(a)) * s; f.p.torso.rope([[x, 1.24, 0.05 * Math.sin(a)], [x + 0.008 * s, 1.205, 0.054 * Math.sin(a)]], 0.006, shade(GOLD, -0.1), { seg: 5, rows: 3 }) }
    }
    for (const y of [1.06, 0.99, 0.92]) f.p.torso.rope([[0.075, y, front(f, y, 0.05)], [0, y - 0.022, front(f, y, 0.06)], [-0.075, y, front(f, y, 0.05)]], 0.0055, GOLD)
  },
  starcoat: (f, c) => {
    const night = c === NAVY ? '#141c46' : c
    const sky: Paint = (_x, y) => blend('#5a3a9a', night, Math.max(0, Math.min(1, (y - 0.66) / 0.5)))
    wrap(f, sky, { top: 1.25, low: 0.73, t: 0.06, flare: 0.014, gap: 0.3 }); tails(f, (_x, y) => blend('#c06ad0', '#5a3a9a', Math.max(0, Math.min(1, (y + 0.56) / 0.6))), { t: 0.074, low: -0.56, flare: 0.09, gap: 0.3, trim: GOLD })
    lapels(f, shade(night, 0.14), 0.062, { down: 0.95, w: 0.056, gap: 0.42 }); edges(f, GOLD, { gap: 0.3, t: 0.062, flare: 0.014, low: 0.74, w: 0.006 })
    sleeve(f, night, { t: 0.042, puff: 0.02, cuff: GOLD })
    for (let i = 0; i < 40; i++) {
      const a = 0.42 + dice(i) * (TAU - 0.84)
      const y = 0.76 + dice(i + 60) * 0.44
      const at = spotOn(f, a, y, 0.064)
      if (i % 6 === 0) star(f.p.torso, '#ffe08a', 0.022, at, [0, a, 0], 1)
      else f.p.torso.blob([0.0055, 0.0055, 0.004], i % 3 ? '#ffffff' : '#bfe0ff', { at, rot: [0, a, 0], seg: 5, glow: 1 })
    }
    legs(f, (l, mirror) => { for (let i = 0; i < 18; i++) { const a = 0.4 + dice(i + 9) * 2.5; const k = dice(i + 31); const r = body(f, JOINT.hip) + 0.078 + 0.09 * k; const at: P3 = [Math.sin(a) * r - JOINT.hipX, -0.52 * k, Math.cos(a) * r * (D + 0.06)]; if (i % 6 === 0) star(l, '#ffe08a', 0.022, at, [0, a, 0], 1); else l.blob([0.0055, 0.0055, 0.004], '#ffffff', { at, seg: 5, glow: 1, mirror }) } })
  },
}
function fade2(c: string, deep: string): Paint { return (_x, y) => blend(deep, c, Math.max(0, Math.min(1, (y + 0.4) / 0.35))) }

const waistband = (f: Fit, c: string, y = 0.89, w = 0.012) => f.low < y - 0.02 ? f.p.torso : f.p.torso.ring(body(f, y) + 0.01, w, c, { sz: D + 0.02, at: [0, y, 0], scale: [1, 1.5, 1] })
/** The same dots over the hips. */
const hipDots = (f: Fit, c: string, size: number, glow = 0) => { for (const [j, y] of [0.85, 0.79].entries()) for (let i = 0; i < 10; i++) { const a = ((i + j / 2) / 10) * TAU; f.p.torso.blob([size, size, size * 0.5], c, { at: spotOn(f, a, y, 0.018), rot: [0, a, 0], seg: 6, glow }) } }
/** Dots over a pair of trousers, `n` rows of them. */
const speckle = (f: Fit, c: string, r: (y: number) => number, n: number, size: number, low: number, glow = 0) => legs(f, (l, mirror) => {
  for (let j = 0; j < n; j++) for (let i = 0; i < 6; i++) {
    const a = ((i + (j % 2) / 2) / 6) * TAU
    const y = -0.03 + ((low + 0.05) * j) / (n - 1)
    l.blob([size, size, size * 0.5], c, { at: [0.004 + Math.sin(a) * r(y), y, Math.cos(a) * r(y) * 0.98], rot: [0, a, 0], seg: 6, mirror, glow })
  }
})
/** A gathered layer of skirt from the waist, wavy at the hem. */
const layer = (f: Fit, c: string | Paint, from: number, to: number, r0: number, r1: number, waves: number, deep = 0.03) => f.p.torso.surf(waves * 6, 6, (u, k) => {
  const a = u * TAU
  const r = r0 + (r1 - r0) * k ** 0.8 + deep * k * Math.sin(u * TAU * waves)
  return [Math.sin(a) * r, from + (to - from) * k, Math.cos(a) * r * (D + 0.08)]
}, c, true)

export const MORE_BOTTOMS: Rack = {
  dungaree: (f, c) => {
    const j = or(c, '#4a6a94')
    BOTTOMS.wide(f, j)
    if (f.outer !== 'none') return
    const t = f.p.torso
    t.surf(14, 8, (u, k) => { const a = (u - 0.5) * (1.7 - k * 0.55); const y = 0.88 + k * 0.23; const r = body(f, y) + 0.05; return [Math.sin(a) * r, y, Math.cos(a) * r * D] }, j)
    t.blob([0.042, 0.034, 0.006], shade(j, 0.1), { e: 0.35, at: [0, 1.03, front(f, 1.03, 0.054)] })
    for (const s of [1, -1]) { t.rope([[0.072 * s, 1.1, front(f, 1.1, 0.036)], [0.092 * s, 1.2, 0.115], [0.095 * s, 1.262, 0.01], [0.07 * s, 1.16, -0.142], [0.04 * s, 0.9, -front(f, 0.9, 0.05)]], 0.017, shade(j, -0.08), { flat: 0.35, rows: 20 }); t.blob([0.012, 0.012, 0.007], GOLD, { at: [0.072 * s, 1.095, front(f, 1.095, 0.046)], seg: 8 }) }
  },
  polka: (f, c) => {
    HIPS(f, c, 0.02); belt(f, NAVY, SILVER); trousers(f, c, [0.098, 0.1, 0.1], { folds: 0.008 })
    speckle(f, c === WHITE || c === '#f4f2ec' ? NAVY : WHITE, (y) => curve([[-0.67, 0.1], [-0.3, 0.1], [0, 0.093]], y), 9, 0.011, -0.6); hipDots(f, c === WHITE || c === '#f4f2ec' ? NAVY : WHITE, 0.011)
  },
  twotone: (f, c) => {
    // One leg in your color, the other in cream
    f.p.torso.turn([[body(f, 0.9) + 0.01, 0.9], [body(f, 0.84) + 0.018, 0.84], [body(f, 0.8) + 0.018, 0.79], [0.142 * f.girth, 0.74], [0.105, 0.694], [0.06, 0.676], [0.002, 0.672]], (x) => (x > 0 ? c : '#f1e7d0'), { sz: D, seg: 40 })
    belt(f, '#3a2620', '#c9a24a')
    const line: [number, number][] = [[0.08, 0.06], [0.1, 0], [0.104, -0.06], [0.112, -0.33], [0.122, -0.55], [0.126, -0.69]]
    f.p.legL.turn(line, c, { seg: 18, at: [0.004, 0, 0] }); f.p.legR.turn(line, '#f1e7d0', { seg: 18, at: [0.004, 0, 0], mirror: true })
  },
  check: (f, c) => {
    const box: Paint = (x, y, z) => { const a = Math.floor(((Math.atan2(x, z) + Math.PI) / TAU) * 12) % 2; const b = Math.floor((y + 4) * 19) % 2; return a && b ? shade(c, -0.55) : a || b ? shade(c, -0.25) : blend(c, WHITE, 0.55) }
    HIPS(f, box, 0.018, 0.9, 0.68, 12, 36); belt(f, NAVY, SILVER); trousers(f, box, [0.096, 0.096, 0.092], { rows: 40, seg: 36 })
  },
  bike: (f, c) => {
    HIPS(f, c, 0.008); waistband(f, shade(c, 0.12), 0.892, 0.011); trousers(f, c, [0.085, 0.084, 0.076], { low: -0.24 })
    legs(f, (l, mirror) => { l.ring(0.073, 0.006, shade(c, 0.12), { at: [0.004, -0.24, 0], mirror, seg: 16 }); l.rope([[0.088, 0.02, 0], [0.09, -0.08, 0], [0.082, -0.23, 0]], 0.006, WHITE, { mirror, flat: 0.5 }) })
  },
  parachute: (f, c) => {
    const sheen: Paint = (x, y) => blend(c, '#ffffff', 0.03 + 0.12 * Math.max(0, Math.sin(y * 24 + x * 18)))
    HIPS(f, c, 0.028); waistband(f, shade(c, -0.12))
    trousers(f, sheen, [0.106, 0.128, 0.112], { low: -0.6, folds: 0.022, rows: 26 })
    legs(f, (l, mirror) => { l.turn([[0.066, -0.595], [0.056, -0.645]], shade(c, -0.12), { seg: 14, mirror }); l.ring(0.116, 0.007, shade(c, -0.18), { at: [0.004, -0.31, 0], mirror, seg: 18 }); for (const s of [1, -1]) l.rope([[0.06 + 0.012 * s, -0.6, 0.07], [0.07 + 0.02 * s, -0.66, 0.085]], 0.004, WHITE, { mirror, seg: 5 }) })
  },
  tiered: (f, c) => {
    const r = body(f, 0.88) + 0.012
    HIPS(f, shade(c, -0.3), 0.004, 0.86)
    layer(f, shade(c, -0.12), 0.7, 0.44, r + 0.05, r + 0.125, 14, 0.012); layer(f, c, 0.79, 0.58, r + 0.028, r + 0.098, 12, 0.012); layer(f, shade(c, 0.12), 0.885, 0.72, r, r + 0.068, 10, 0.012)
    waistband(f, shade(c, -0.14), 0.888, 0.01)
  },
  tutu: (f, c) => {
    const p = or(c, '#f3a0b5')
    const r = body(f, 0.88) + 0.01
    HIPS(f, shade(p, -0.2), 0.006, 0.88)
    for (let i = 0; i < 5; i++) layer(f, blend(p, '#ffffff', 0.12 + i * 0.13), 0.87 - i * 0.008, 0.66 + i * 0.045, r, r + 0.15 + i * 0.016, 15 + i, 0.014)
    waistband(f, WHITE, 0.885, 0.012); bowAt(f.p.torso, WHITE, [0, 0.885, -front(f, 0.88, 0.03)], 0.9, [0, Math.PI, 0])
    for (let i = 0; i < 22; i++) { const a = i * 2.4; const q = r + 0.07 + dice(i) * 0.1; f.p.torso.blob([0.005, 0.005, 0.005], '#ffffff', { at: [Math.sin(a) * q, 0.86 - (q - r) * 0.42, Math.cos(a) * q * (D + 0.08)], seg: 5, glow: 1 }) }
  },
  puanchei: (f, _c) => {
    // The festive wrap: white cloth with broad bands of red, black and green, and diamonds woven into the red
    const cloth = (up: number): Paint => (x, y, z) => {
      const h = y + up
      const b = bands([[-2, NAVY], [0.165, RED], [0.255, NAVY], [0.27, WHITE], [0.33, LEAF], [0.35, WHITE], [0.38, NAVY], [0.395, RED], [0.485, NAVY], [0.5, WHITE], [0.56, LEAF], [0.58, WHITE], [0.61, NAVY], [0.625, RED], [0.715, NAVY], [0.73, WHITE], [0.785, LEAF], [0.805, WHITE]], h)
      if (b !== RED) return b
      const mid = h < 0.3 ? 0.21 : h < 0.55 ? 0.44 : 0.67
      const k = Math.abs(((((Math.atan2(x + (up ? JOINT.hipX * Math.sign(x || 1) : 0), z) / TAU) * 28 + 60) % 2) + 2) % 2 - 1) + Math.abs(h - mid) * 26
      return k < 0.45 ? NAVY : k < 0.95 ? '#f6e3b0' : RED
    }
    // Flatter at the waist when the blouse hangs over it
    const over = f.low < 0.86
    HIPS(f, cloth(0), over ? 0.004 : 0.016); f.p.torso.turn([[body(f, 0.9) + (over ? 0.002 : 0.012), 0.9], [body(f, 0.84) + (over ? 0.004 : 0.022), 0.84], [body(f, 0.78) + (over ? 0.006 : 0.026), 0.76]], cloth(0), { sz: D + 0.03, seg: 40, rows: 14 })
    tails(f, cloth(JOINT.hip), { t: 0.026, low: -0.57, flare: 0.022, top: 0.06, gap: -0.12, rows: 46, seg: 78 })
    waistband(f, NAVY, 0.895, 0.01)
  },
  galaxy: (f, c) => {
    const sky: Paint = (x, y) => blend(blend(c === NAVY ? '#141c46' : c, '#6a3fb0', Math.max(0, Math.min(1, -y * 1.3))), '#ff8fd0', Math.max(0, Math.sin(x * 20 + y * 9)) * 0.22 * Math.min(1, -y * 2 + 0.2))
    HIPS(f, c === NAVY ? '#141c46' : c, 0.014); belt(f, NAVY, '#ffe08a'); trousers(f, sky, [0.09, 0.076, 0.128], { low: -0.7, rows: 24 })
    speckle(f, '#ffffff', (y) => curve([[-0.7, 0.13], [-0.56, 0.114], [-0.35, 0.078], [0, 0.09]], y) + 0.002, 11, 0.005, -0.7, 1); hipDots(f, '#ffffff', 0.005, 1)
  },
}

export const MORE_LEGS: Rack = {
  striped: (f, c) => { legs(f, (l, mirror) => l.turn([[0.056, -0.34], [0.057, -0.42], [0.053, -0.56], [0.048, -0.7]], (_x, y) => (Math.floor((y + 4) * 26) % 2 ? c : c === '#f4f2ec' ? RED : WHITE), { seg: 14, rows: 28, mirror })) },
  thigh: (f, c) => { legTube(f, c, -0.1, -0.68, 0.005); legs(f, (l, mirror) => { l.ring(0.069, 0.009, shade(c, -0.1), { at: [0, -0.1, 0], mirror, seg: 14 }); for (const y of [-0.125, -0.145]) l.ring(0.069, 0.004, shade(c, 0.3), { at: [0, y, 0], mirror, seg: 14 }) }) },
  fishnet: (f, c) => legs(f, (l, mirror) => {
    const r = (y: number) => curve([[-0.7, 0.045], [-0.5, 0.054], [-0.36, 0.055], [0, 0.076]], y)
    const col = c === '#f4f2ec' ? NAVY : c
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) l.rope(Array.from({ length: 12 }, (_, k): P3 => { const y = 0.02 - k * 0.064; const a = (i / 6) * TAU + s * k * 0.46; return [Math.sin(a) * r(y), y, Math.cos(a) * r(y)] }), 0.0026, col, { mirror, seg: 5, rows: 22 })
  }),
  dots: (f, c) => {
    const col = c === '#f4f2ec' ? '#4a454c' : c
    legTube(f, blend(col, f.skin, 0.3), 0.02, -0.7, 0.003)
    legs(f, (l, mirror) => { for (let j = 0; j < 9; j++) for (let i = 0; i < 5; i++) { const a = ((i + (j % 2) / 2) / 5) * TAU; const y = -0.05 - j * 0.07; const r = curve([[-0.7, 0.044], [-0.36, 0.054], [0, 0.077]], y); l.blob([0.008, 0.008, 0.003], shade(col, -0.45), { at: [Math.sin(a) * r, y, Math.cos(a) * r], rot: [0, a, 0], seg: 6, mirror }) } })
  },
  glow: (f, c) => { legTube(f, c, -0.36, -0.68, 0.006); legs(f, (l, mirror) => { for (const [i, g] of ['#ff6bd0', '#8a7bff', '#4fe3ff', '#5ff0b0'].entries()) l.ring(0.057, 0.006, g, { at: [0, -0.37 - i * 0.035, 0], mirror, seg: 14, glow: 1 }) }) },
}

export const MORE_SHOES: Rack = {
  mary: (f, c) => { shoe(f, c, { sole: shade(c, -0.4), h: 0.034, up: 0.04, w: 0.06, l: 0.134, collar: false }); legs(f, (l, mirror) => { l.rope([[-0.046, -0.668, 0.01], [0.004, -0.644, 0.036], [0.054, -0.668, 0.01]], 0.01, shade(c, 0.1), { flat: 0.5, mirror }); l.blob([0.01, 0.01, 0.006], SILVER, { e: 0.5, at: [0.05, -0.662, 0.018], mirror, seg: 7 }) }) },
  clog: (f, c) => { shoe(f, c, { sole: '#b98e62', h: 0.05, up: 0.05, w: 0.068, l: 0.142, e: 0.7, collar: false }); legs(f, (l, mirror) => { for (const s of [1, -1]) l.blob([0.007, 0.007, 0.007], GOLD, { at: [0.004 + 0.064 * s, -0.668, 0.05], seg: 6, mirror }); l.ring(0.054, 0.018, '#f1e6d2', { at: [0.004, -0.63, -0.012], mirror, seg: 16 }) }) },
  western: (f, c) => {
    const b = or(c, '#8a5a36')
    legs(f, (l, mirror) => { l.blob([0.056, 0.01, 0.15], shade(b, -0.5), { e: 0.6, at: [0.004, -0.722, 0.04], mirror, seg: 16 }); l.blob([0.028, 0.024, 0.028], shade(b, -0.5), { e: 0.4, at: [0.004, -0.722, -0.065], mirror }); l.rope([[0.004, -0.62, -0.03], [0.004, -0.665, 0.02], [0.004, -0.69, 0.1], [0.004, -0.7, 0.2]], (t) => 0.056 * (1 - t * 0.72), b, { flat: 0.75, mirror, rows: 12 }); l.blob([0.056, 0.06, 0.06], b, { e: 0.8, at: [0.004, -0.672, -0.02], mirror }); l.blob([0.018, 0.014, 0.03], b, { at: [0.004, -0.7, 0.2], mirror }) })
    shaft(f, b, -0.4, 0.056, 0.07)
    if (bootShows(f)) legs(f, (l, mirror) => { for (const s of [1, -1]) l.rope([[0.02 * s, -0.42, 0.071], [0.034 * s, -0.48, 0.062], [0.004 * s, -0.55, 0.066]], 0.004, '#f1e2c0', { mirror, seg: 5 }) })
  },
  ballet: (f, c) => { const p = or(c, '#f3a0b5'); legs(f, (l, mirror) => { l.blob([0.052, 0.02, 0.13], p, { e: 0.8, at: [0.004, -0.718, 0.035], mirror, seg: 16 }); l.blob([0.05, 0.036, 0.05], p, { e: 0.8, at: [0.004, -0.7, -0.05], mirror }); for (const s of [1, -1]) l.rope(Array.from({ length: 9 }, (_, i): P3 => { const a = s * (i * 0.75 - 0.6); const r = 0.05 - 0.001 * i; return [Math.sin(a) * r, -0.69 + i * 0.027, Math.cos(a) * r] }), 0.006, shade(p, 0.12), { flat: 0.4, mirror, rows: 24 }); bowAt(l, shade(p, 0.12), [0, -0.475, -0.056], 0.4, [0, Math.PI, 0]) }) },
  combat: (f, c) => { shoe(f, c, { sole: '#1b1c20', h: 0.058, w: 0.072, l: 0.148, up: 0.06 }); shaft(f, c, -0.42, 0.064, 0.068); if (bootShows(f)) laces(f, '#e8d9bd', -0.47, 0.068, 5); laces(f, '#e8d9bd', -0.6, 0.068, 4); legs(f, (l, mirror) => { for (let i = 0; i < 5; i++) l.blob([0.083, 0.008, 0.008], '#3a3d45', { e: 0.4, at: [0.004, -0.732, -0.07 + i * 0.052], mirror, seg: 8 }); l.ring(0.074, 0.005, '#f2bf2f', { at: [0.004, -0.672, 0.035], sz: 2, sx: 1.06, mirror, seg: 24 }) }) },
  bunny: (f, c) => { const b = c === '#f4f2ec' || c === NAVY ? '#fbf6f2' : c; legs(f, (l, mirror) => { l.blob([0.082, 0.05, 0.142], b, { at: [0.004, -0.69, 0.045], mirror, seg: 18 }); l.ring(0.05, 0.022, shade(b, 0.2), { at: [0.004, -0.645, -0.02], mirror, seg: 14 }); for (const s of [1, -1]) { l.blob([0.018, 0.055, 0.012], b, { at: [0.004 + 0.034 * s, -0.608, 0.06], rot: [-0.35, 0, -0.2 * s], mirror, seg: 10 }); l.blob([0.009, 0.038, 0.006], '#ffc4d6', { at: [0.004 + 0.034 * s, -0.606, 0.071], rot: [-0.35, 0, -0.2 * s], mirror, seg: 8 }); l.blob([0.008, 0.01, 0.006], NAVY, { at: [0.004 + 0.03 * s, -0.678, 0.176], mirror, seg: 6 }) } l.blob([0.01, 0.007, 0.007], '#ff8fb0', { at: [0.004, -0.692, 0.188], mirror, seg: 6 }) }) },
  iceskate: (f, c) => {
    // The blade stands on the ground, so the boot is a little higher than other shoes
    legs(f, (l, mirror) => { l.blob([0.006, 0.012, 0.165], '#e9f3fb', { e: 0.4, at: [0.004, -0.728, 0.04], glow: 0.25, mirror }); for (const z of [-0.05, 0.1]) l.blob([0.012, 0.02, 0.02], SILVER, { e: 0.5, at: [0.004, -0.705, z], mirror, seg: 8 }); l.blob([0.06, 0.036, 0.13], c, { e: 0.7, at: [0.004, -0.662, 0.035], mirror, seg: 16 }); l.blob([0.054, 0.05, 0.062], c, { e: 0.75, at: [0.004, -0.64, -0.03], mirror }) })
    shaft(f, c, -0.48, 0.058, 0.062); laces(f, c === '#f4f2ec' ? '#8fb4d9' : WHITE, -0.6, 0.066, 4)
    if (bootShows(f)) legs(f, (l, mirror) => l.ring(0.062, 0.018, '#f6f4ee', { at: [0, -0.48, 0], mirror, seg: 16 }))
  },
  comet: (f, c) => {
    shoe(f, c, { w: 0.076, l: 0.152, h: 0.046, up: 0.06, sole: '#ff9a3d', glow: 1 }); laces(f, '#ffe08a', -0.606, 0.062)
    // Flames that sweep back from the heel
    legs(f, (l, mirror) => { for (const [i, [y, z, s]] of ([[-0.69, -0.24, 1], [-0.64, -0.21, 0.8], [-0.6, -0.17, 0.6]] as const).entries()) for (const x of [0.035, -0.027]) l.rope([[x, y, -0.07], [x * 1.5, y + 0.012, -0.13], [x * 1.4, y + 0.04, z]], (t) => 0.022 * s * (1 - t) + 0.001, ['#ff5d3d', '#ff9a3d', '#ffe08a'][i], { flat: 0.5, glow: 1, mirror, rows: 8 }) })
  },
}
const bootShows = (f: Fit) => MORE_SLIM.has(f.bottom) || ['slim', 'shorts', 'mini', 'maxi', 'tartan', 'cargoShorts', 'joggers'].includes(f.bottom)
/** Bottoms that leave the lower leg free, so tall boots show. */
export const MORE_SLIM = new Set(['bike', 'tutu', 'tiered', 'puanchei'])
/** How high the boots here go. */
export const MORE_SHAFT: Record<string, number> = { western: -0.4, combat: -0.42, iceskate: -0.48 }

const UP = HEAD.up
const TOP = HEAD.up + HEAD.y
const headband = (h: Clay, c: string, w = 0.012) => h.rope([skull(92, 80, 0.026), skull(88, 45, 0.044), skull(0, 4, 0.046), skull(-88, 45, 0.044), skull(-92, 80, 0.026)], w, c, { rows: 18 })
/** Hats that leave the hair as it is. */
export const MORE_BARE = ['visor', 'party', 'bowclips', 'horns', 'unicorn', 'snowpal', 'vakiria', 'stars']
export const MORE_HATS: Rack = {
  visor: (f, c) => {
    const h = f.p.head
    h.surf(36, 3, (u, k) => skull(u * 360, 50 + k * 11 + 14 * Math.sin((u * TAU) / 2) ** 2, 0.045 + 0.006 * Math.sin(k * Math.PI)), WHITE, true)
    h.surf(18, 5, (u, k) => { const [x, y, z] = skull((u - 0.5) * 116, 58, 0.05); const q = Math.cos((u - 0.5) * Math.PI); return [x * (1 + 0.05 * k), y - k * 0.03, z + k * 0.18 * q ** 0.6] }, c)
  },
  boater: (f, c) => {
    const h = f.p.head
    const straw: Paint = (x, y, z) => (Math.sin(Math.hypot(x, z) * 260 + y * 260) > 0 ? '#ecd59a' : '#d9bd7c')
    h.turn([[0.002, UP + 0.315], [0.16, UP + 0.315], [0.236, UP + 0.305], [0.25, UP + 0.22], [0.25, UP + 0.135]], straw, { sz: 0.96, seg: 36, rows: 20 })
    h.turn([[0.246, UP + 0.142], [0.32, UP + 0.139], [0.395, UP + 0.136], [0.4, UP + 0.128], [0.32, UP + 0.129], [0.246, UP + 0.13]], straw, { sz: 0.96, seg: 40, rows: 16 })
    h.turn([[0.256, UP + 0.205], [0.258, UP + 0.175], [0.257, UP + 0.145]], c, { sz: 0.96, seg: 36 })
  },
  party: (f, c) => {
    const p = or(c, '#e27a92')
    const h = f.p.head
    h.turn([[0.004, TOP + 0.25], [0.05, TOP + 0.14], [0.125, TOP - 0.035]], (x, y, z) => (Math.floor(((Math.atan2(x, z) + Math.PI) / TAU) * 5 + y * 12) % 2 ? p : '#ffd166'), { seg: 40, rows: 18, at: [0, 0, 0] })
    for (let i = 0; i < 10; i++) { const a = i * 2.4; h.blob([0.022, 0.022, 0.022], i % 2 ? WHITE : p, { at: [Math.sin(a) * 0.018, TOP + 0.25 + (i % 3) * 0.012, Math.cos(a) * 0.018], seg: 6 }) }
    h.ring(0.122, 0.014, WHITE, { at: [0, TOP - 0.032, 0], seg: 24 })
  },
  khumbeu: (f, _c) => {
    // The woven bamboo hat
    const weave: Paint = (x, y, z) => { const r = Math.hypot(x, z); return Math.sin(Math.atan2(x, z) * 22 + r * 40) * Math.sin(Math.atan2(x, z) * 22 - r * 40) > 0 ? '#d9b36c' : y > TOP ? '#b8883f' : '#c79a52' }
    const h = f.p.head
    h.turn([[0.003, TOP + 0.2], [0.06, TOP + 0.16], [0.24, TOP - 0.03], [0.42, TOP - 0.175]], weave, { seg: 60, rows: 24 })
    h.turn([[0.418, TOP - 0.178], [0.24, TOP - 0.045], [0.12, TOP + 0.02]], '#9a6f34', { seg: 40 })
    h.ring(0.42, 0.009, '#8a5a2a', { at: [0, TOP - 0.177, 0], seg: 44 }); h.ring(0.2, 0.006, '#8a5a2a', { at: [0, TOP + 0.022, 0], seg: 30 })
    for (const s of [1, -1]) h.rope([skull(90 * s, 60, 0.05), skull(88 * s, 98, 0.03), skull(60 * s, 146, 0.02), [0, 0.0, 0.1]], 0.006, '#8a2a1c', { rows: 14 })
  },
  headscarf: (f, c) => {
    const h = f.p.head
    h.cap([[0, 48], [50, 58], [90, 96], [130, 122], [180, 130]], (_p, t) => 0.044 + 0.012 * (1 - t), c, { seg: 40 })
    for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) { const phi = ((i + (j % 2) / 2) / 9) * 360 - 180; const t = 16 + j * 24; if (t < curve([[0, 42], [50, 52], [90, 88], [180, 120]], Math.abs(phi))) h.blob([0.011, 0.011, 0.005], WHITE, { at: skull(phi, t, 0.056 - j * 0.001), rot: [0, (phi * Math.PI) / 180, 0], seg: 6 }) }
    for (const s of [1, -1]) h.rope([skull(94 * s, 94, 0.034), skull(76 * s, 126, 0.03), skull(40 * s, 158, 0.02), [0, -0.022, 0.09]], 0.02, shade(c, -0.05), { flat: 0.5, rows: 14 })
    bowAt(h, shade(c, 0.06), [0, -0.02, 0.112], 0.6)
  },
  bandana: (f, c) => {
    const h = f.p.head
    const dot: Paint = (x, y, z) => (Math.sin(Math.atan2(x, z) * 16) * Math.sin(y * 95) > 0.55 ? WHITE : c)
    h.cap([[0, 54], [60, 60], [100, 78], [180, 100]], (_p, t) => 0.036 + 0.016 * (1 - t), dot, { seg: 60 })
    h.blob([0.03, 0.024, 0.024], shade(c, -0.08), { at: skull(180, 100, 0.05), seg: 8 })
    for (const s of [1, -1]) h.rope([skull(180, 100, 0.055), [0.045 * s, 0.13, -0.3], [0.07 * s, 0.03, -0.31]], (t) => 0.012 + t * 0.02, c, { flat: 0.25 })
  },
  chullo: (f, c) => {
    const h = f.p.head
    const knit: Paint = (x, y, z) => { const k = Math.floor((y - UP - 0.1) * 42); const w = Math.sin(Math.atan2(x, z) * 18); return k === 1 || k === 6 ? WHITE : k > 1 && k < 6 ? (w * (k % 2 ? 1 : -1) > 0.1 ? '#f2bf2f' : shade(c, -0.3)) : k === 8 ? '#2f9e83' : c }
    h.cap([[0, 54], [60, 60], [90, 74], [180, 100]], (_p, t) => 0.052 + 0.03 * (1 - t), knit, { seg: 72 })
    for (const s of [1, -1]) {
      h.blob([0.022, 0.085, 0.07], c, { e: 0.8, at: [(HEAD.x + 0.034) * s, UP - 0.03, 0.0] }); h.blob([0.024, 0.05, 0.04], WHITE, { e: 0.8, at: [(HEAD.x + 0.036) * s, UP - 0.03, 0.0] })
      for (let i = 0; i < 7; i++) h.blob([0.016, 0.016, 0.016], i % 2 ? c : WHITE, { at: [(HEAD.x + 0.03 - i * 0.006) * s, UP - 0.12 - i * 0.024, 0.01 + i * 0.008], seg: 7 })
      h.blob([0.022, 0.028, 0.022], '#f2bf2f', { at: [(HEAD.x - 0.012) * s, UP - 0.305, 0.07], seg: 8 })
    }
    h.blob([0.036, 0.036, 0.036], '#f2bf2f', { at: [0, TOP + 0.105, 0], seg: 10 })
  },
  catbeanie: (f, c) => {
    beanie(f, c)
    const h = f.p.head
    for (const s of [1, -1]) { const b = skull(54 * s, 26, 0.062); h.rope([[b[0], b[1] - 0.03, b[2] - 0.06], [b[0] + 0.03 * s, b[1] + 0.095, b[2] - 0.07]], (t) => 0.072 * (1 - t) ** 0.8 + 0.006, c, { flat: 0.5, rows: 8, face: () => v(0, 0, 1) }); h.rope([[b[0], b[1] - 0.01, b[2] - 0.034], [b[0] + 0.024 * s, b[1] + 0.066, b[2] - 0.04]], (t) => 0.042 * (1 - t) ** 0.8 + 0.004, '#ffc4d6', { flat: 0.3, rows: 8, face: () => v(0, 0, 1) }) }
  },
  frog: (f, c) => {
    const g = or(c, '#6fae5a')
    const h = f.p.head
    h.cap([[0, 54], [60, 62], [90, 84], [180, 108]], (_p, t) => 0.05 + 0.02 * (1 - t), g, { seg: 34 })
    for (const s of [1, -1]) { const b = skull(34 * s, 24, 0.075); h.blob([0.06, 0.06, 0.055], g, { at: b }); h.blob([0.042, 0.042, 0.03], WHITE, { at: [b[0] * 1.03, b[1] + 0.006, b[2] + 0.034] }); h.blob([0.022, 0.024, 0.014], NAVY, { at: [b[0] * 1.03, b[1] + 0.006, b[2] + 0.058], seg: 8 }); h.blob([0.02, 0.012, 0.008], '#ff9fb4', { at: skull(38 * s, 47, 0.066), seg: 8 }) }
    h.rope([skull(-22, 42, 0.064), skull(-10, 47, 0.066), skull(0, 45, 0.066), skull(10, 47, 0.066), skull(22, 42, 0.064)], 0.005, shade(g, -0.55), { rows: 14 })
  },
  bowclips: (f, c) => { for (const s of [1, -1]) bowAt(f.p.head, or(c, '#c83313'), skull(70 * s, 46, 0.06), 1.05, [0, 0.9 * s, 0]) },
  elf: (f, c) => {
    const g = or(c, LEAF)
    const h = f.p.head
    h.rope([[0, UP + 0.13, 0], [0, UP + 0.29, -0.02], [-0.02, UP + 0.42, -0.06], [-0.1, UP + 0.5, -0.1], [-0.19, UP + 0.47, -0.11]], (t) => 0.256 * (1 - t) ** 1.05 + 0.01, (_x, y) => (Math.floor((y - UP) * 22) % 2 ? g : shade(g, 0.18)), { seg: 22, rows: 26, face: () => v(0, 0, 1) })
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; h.rope([[Math.sin(a) * 0.255, UP + 0.16, Math.cos(a) * 0.24], [Math.sin(a) * 0.285, UP + 0.085, Math.cos(a) * 0.27]], (t) => 0.05 * (1 - t) + 0.004, RED, { flat: 0.3, rows: 5, face: (p) => p.clone().setY(0).normalize() }) }
    h.ring(0.25, 0.02, RED, { at: [0, UP + 0.16, 0], sz: 0.95, seg: 28 }); h.blob([0.032, 0.032, 0.032], GOLD, { at: [-0.205, UP + 0.445, -0.11], glow: 0.3 })
  },
  propeller: (f, _c) => {
    const h = f.p.head
    const tones = ['#e5383b', '#ffd166', '#2f6fed', '#2fb58a', '#ff8f3d', '#7b4bd6']
    h.cap([[0, 58], [60, 62], [100, 78], [180, 90]], (_p, t) => 0.05 + 0.012 * (1 - t), (x, _y, z) => tones[Math.floor(((Math.atan2(x, z) + Math.PI) / TAU) * 5.999)], { seg: 60 })
    h.surf(14, 4, (u, k) => { const [x, y, z] = skull((u - 0.5) * 98, 58, 0.05); return [x, y - k * 0.022, z + k * 0.1 * Math.cos((u - 0.5) * Math.PI) ** 0.6] }, '#2f6fed')
    h.rope([[0, TOP + 0.05, 0], [0, TOP + 0.125, 0]], 0.008, SILVER)
    for (const s of [1, -1]) h.blob([0.075, 0.006, 0.026], s > 0 ? '#e5383b' : '#ffd166', { e: 0.8, at: [0.078 * s, TOP + 0.125, 0], rot: [0.35 * s, 0, 0], seg: 12 })
    h.blob([0.015, 0.015, 0.015], '#ffffff', { at: [0, TOP + 0.13, 0], seg: 8 })
  },
  tophat: (f, c) => {
    const h = f.p.head
    const silk: Paint = (x, y, z) => blend(c, '#ffffff', 0.04 + 0.16 * Math.max(0, Math.cos(Math.atan2(x, z) * 2 - 0.8)) * (y > UP + 0.16 ? 1 : 0.4))
    h.turn([[0.002, UP + 0.5], [0.17, UP + 0.5], [0.236, UP + 0.49], [0.224, UP + 0.36], [0.226, UP + 0.24], [0.248, UP + 0.14]], silk, { sz: 0.96, seg: 36, rows: 20 })
    h.surf(40, 5, (u, k) => { const a = u * TAU; const r = 0.243 + k * 0.105; return [Math.sin(a) * r, UP + 0.138 + 0.05 * k * k * Math.sin(a) ** 2, Math.cos(a) * r] }, shade(c, 0.06), true)
    h.turn([[0.234, UP + 0.225], [0.243, UP + 0.185], [0.252, UP + 0.148]], or(c, RED) === c ? NAVY : RED, { sz: 0.965, seg: 36 }); h.blob([0.02, 0.026, 0.008], GOLD, { e: 0.4, at: [0.06, UP + 0.19, 0.232], rot: [0, 0.25, 0], glow: 0.15 })
  },
  horns: (f, c) => {
    const col = or(c, '#8e1f2c')
    for (const s of [1, -1]) { const b = skull(48 * s, 30, 0.0); f.p.head.rope([[b[0], b[1], b[2] - 0.04], [b[0] + 0.05 * s, b[1] + 0.085, b[2] - 0.05], [b[0] + 0.045 * s, b[1] + 0.16, b[2] - 0.03], [b[0] + 0.005 * s, b[1] + 0.215, b[2] + 0.0]], (t) => 0.042 * (1 - t) ** 0.85 + 0.002, (_x, y) => blend(blend(col, NAVY, 0.55), blend(col, '#ff8a5c', 0.55), Math.max(0, Math.min(1, (y - b[1]) / 0.2))), { seg: 10, rows: 18, glow: 0.3 }) }
  },
  unicorn: (f, c) => {
    const h = f.p.head
    headband(h, or(c, '#f3a0b5'))
    const b = skull(0, 22, 0.05)
    h.rope([b, [0, b[1] + 0.13, b[2] + 0.06], [0, b[1] + 0.25, b[2] + 0.115]], (t) => 0.034 * (1 - t) + 0.003, '#fff3d6', { seg: 10, rows: 14, glow: 0.25 })
    h.rope(Array.from({ length: 22 }, (_, i): P3 => { const t = i / 21; const a = t * TAU * 4; const r = 0.036 * (1 - t) + 0.003; return [Math.sin(a) * r, b[1] + 0.25 * t + Math.cos(a) * r * 0.4, b[2] + 0.115 * t + Math.cos(a) * r] }), 0.006, GOLD, { rows: 60, seg: 5, glow: 0.35 })
    for (const s of [1, -1]) { const e = skull(62 * s, 28, 0.03); h.blob([0.03, 0.062, 0.018], WHITE, { at: [e[0] + 0.01 * s, e[1] + 0.05, e[2] - 0.03], rot: [0, 0, -0.35 * s], seg: 10 }); h.blob([0.016, 0.042, 0.008], '#ffc4d6', { at: [e[0] + 0.01 * s, e[1] + 0.05, e[2] - 0.014], rot: [0, 0, -0.35 * s], seg: 8 }) }
    for (const [i, x] of [-0.075, -0.04, 0.045, 0.08].entries()) flower(h, ['#ffd1dc', '#c7b8ff', '#bfeaff', '#ffd1dc'][i], 0.03, [x, skull(x * 220, 24, 0.055)[1], skull(x * 220, 24, 0.06)[2] - 0.01])
  },
  snowpal: (f, c) => {
    // A little snowman who rides along
    const h = f.p.head
    const y = TOP + 0.02
    h.blob([0.1, 0.085, 0.1], '#f7fbff', { at: [0, y + 0.055, -0.01], seg: 18 }); h.blob([0.072, 0.068, 0.072], '#f7fbff', { at: [0, y + 0.178, -0.01], seg: 16 })
    for (const s of [1, -1]) { h.blob([0.009, 0.011, 0.007], NAVY, { at: [0.024 * s, y + 0.196, 0.057], seg: 6 }); h.rope([[0.085 * s, y + 0.08, 0], [0.15 * s, y + 0.12, 0.01], [0.175 * s, y + 0.165, 0.015]], 0.007, '#6b4330', { seg: 5 }) }
    h.rope([[0, y + 0.178, 0.058], [0, y + 0.172, 0.12]], (t) => 0.013 * (1 - t) + 0.002, '#ff8f3d', { seg: 7, rows: 5 })
    for (const k of [0.04, 0.075]) h.blob([0.009, 0.009, 0.006], NAVY, { at: [0, y + k, 0.092], seg: 6 })
    h.ring(0.062, 0.018, or(c, RED), { at: [0, y + 0.122, -0.01], seg: 18 }); h.rope([[0.03, y + 0.12, 0.06], [0.045, y + 0.06, 0.095]], 0.015, or(c, RED), { flat: 0.4 })
    h.turn([[0.002, y + 0.31], [0.04, y + 0.31], [0.043, y + 0.235]], NAVY, { seg: 16, at: [0, 0, -0.01] }); h.turn([[0.04, y + 0.242], [0.07, y + 0.24], [0.07, y + 0.232], [0.04, y + 0.232]], NAVY, { seg: 18, at: [0, 0, -0.01] })
  },
  vakiria: (f, _c) => {
    // A chaplet of brass and colored cane with quills and green parrot feathers, red tufts on their tips,
    // and strings of shining beetle wings at the sides
    const h = f.p.head
    const y = UP + 0.17
    for (const [i, col] of [GOLD, RED, '#f1e2c0', LEAF, GOLD].entries()) h.ring(0.243 - Math.abs(i - 2) * 0.002, 0.012, col, { at: [0, y - 0.034 + i * 0.019, 0], rot: [-0.12, 0, 0], sz: 0.95, seg: 34, glow: col === GOLD ? 0.15 : 0 })
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; h.blob([0.011, 0.016, 0.007], i % 2 ? '#f6e3b0' : NAVY, { at: [Math.sin(a) * 0.256, y + 0.004 - 0.03 * Math.cos(a) * -1, Math.cos(a) * 0.243], rot: [0, a, 0], e: 0.6, seg: 6 }) }
    for (let i = -6; i <= 6; i++) {
      const a = i * 0.2
      const far = 0.25 + 0.09 * Math.cos(a)
      const at = (k: number): P3 => [Math.sin(a) * (0.18 + far * k), y + 0.04 + Math.cos(a) * (0.03 + far * k), -0.05 - 0.05 * k]
      if (i % 2) h.rope([at(0), at(0.55), at(0.92)], (t) => 0.007 * (1 - t) + 0.0015, (_x, yy) => (Math.floor(yy * 34) % 2 ? '#f1e7d0' : '#2a1a10'), { seg: 5, rows: 16 })
      else {
        h.rope([at(0), at(0.5), at(1)], (t) => 0.026 * Math.sin((0.12 + t * 0.8) * Math.PI) ** 0.7 + 0.003, (_x, yy) => blend('#1f8a4c', '#5fcf5a', Math.max(0, Math.min(1, (yy - y) * 3))), { flat: 0.18, rows: 10, face: () => v(0, 0, 1) })
        for (let k = 0; k < 5; k++) { const p = at(1.02); h.blob([0.013, 0.013, 0.013], k % 2 ? '#ff5a4a' : RED, { at: [p[0] + Math.sin(k * 2.4) * 0.011, p[1] + Math.cos(k * 2.4) * 0.011, p[2]], seg: 6 }) }
      }
    }
    for (const s of [1, -1]) for (const [j, z] of [0.05, 0, -0.05].entries()) for (let i = 0; i < 6 - (j === 1 ? 0 : 1); i++) h.blob([0.007, 0.015, 0.011], ['#1fae7a', '#37c9a0', '#8fd44a'][(i + j) % 3], { at: [(0.262 + 0.004 * i) * s, y - 0.055 - i * 0.031, z], seg: 6, glow: 0.35 })
  },
  stars: (f, _c) => {
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; star(f.p.head, i % 3 ? '#ffe9a8' : '#9fdcff', i % 3 ? 0.032 : 0.046, [Math.sin(a) * 0.35, UP + 0.2 + Math.cos(a) * 0.07, Math.cos(a) * 0.34], [0, a, i * 0.4], 1) }
    f.p.head.ring(0.35, 0.0025, '#cfe6ff', { at: [0, UP + 0.2, 0], rot: [-0.2, 0, 0], seg: 40, glow: 0.8 })
  },
}

export const MORE_GLASSES: Rack = {
  half: (f, c) => { const g = or(c, '#c9a24a'); frames((h, s, at) => { h.ring(0.05, 0.0045, g, { at: [at[0], at[1] - 0.022, at[2] + 0.008], rot: [Math.PI / 2, 0, -0.42 * s], seg: 22, scale: [1.1, 1, 0.55] }) }, 0.0045)(f, g) },
  oversize: (f, c) => frames((h, s, at) => h.surf(28, 6, (u, w) => { const a = u * TAU; const b = w * TAU; const k = (z: number) => Math.sign(z) * Math.abs(z) ** 0.5; const r = 1 + Math.cos(b) * 0.12; return [k(Math.sin(a)) * 0.076 * r, k(Math.cos(a)) * 0.062 * r, Math.sin(b) * 0.009] }, c, true, { at, rot: [0, 0.42 * s, 0] }), 0.009)(f, c),
  flower: (f, c) => { const p = or(c, '#fff4f7'); frames((h, s, at) => { for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; h.blob([0.024, 0.024, 0.009], p, { at: [at[0] + Math.sin(a) * 0.054, at[1] + Math.cos(a) * 0.054, at[2] - Math.sin(a) * 0.022 * s], rot: [0, 0.42 * s, 0], seg: 8 }) } h.blob([0.046, 0.046, 0.008], '#f2bf2f', { at: [at[0], at[1], at[2] + 0.005], rot: [0, 0.42 * s, 0], glow: 0.12 }) }, 0.006)(f, shade(p, -0.2)) },
  mono: (f, c) => { const g = or(c, GOLD); const h = f.p.head; const at = skull(25, 97, 0.022); h.ring(0.056, 0.0065, g, { at, rot: [Math.PI / 2, 0, -0.42], seg: 24, glow: 0.15 }); h.rope([[at[0] + 0.05, at[1] - 0.03, at[2] - 0.024], [at[0] + 0.075, at[1] - 0.13, at[2] - 0.05], [at[0] + 0.07, at[1] - 0.25, at[2] - 0.07]], 0.0032, g, { rows: 14, seg: 5 }) },
  patch: (f, c) => { const h = f.p.head; const at = skull(25, 97, 0.02); h.blob([0.06, 0.056, 0.012], c, { e: 0.75, at, rot: [0.04, 0.44, 0] }); h.rope([skull(38, 82, 0.012), skull(62, 68, 0.03), skull(110, 58, 0.034), skull(180, 60, 0.034), skull(-120, 66, 0.034), skull(-60, 62, 0.03), skull(-8, 80, 0.014), skull(14, 92, 0.014)], 0.007, c, { flat: 0.5, rows: 40 }) },
  pixel: (f, c) => {
    // Black steps with two white ones, as in the old meme
    const h = f.p.head
    const cell = 0.0235
    for (const [row, from, to] of [[0, -7, 7], [1, -6, -1], [1, 1, 6], [2, -5, -2], [2, 2, 5]] as const) for (let i = from; i <= to; i++) { const x = i * cell; const phi = (x / 0.225) * (180 / Math.PI); const p = skull(phi, 90 + row * 5.6, 0.024); h.blob([cell * 0.53, cell * 0.53, 0.008], row && (i + row + 20) % 7 === (row === 1 ? 3 : 4) ? WHITE : c, { e: 0.12, at: [p[0], UP + 0.018 - row * cell, p[2]], rot: [0, (phi * Math.PI) / 180, 0], seg: 8 }) }
    temples(h, c, 0.008)
  },
  snow: (f, c) => { const p = or(c, '#bfeaff'); frames((h, s, at) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const d = (r: number): P3 => [at[0] + Math.sin(a) * r, at[1] + Math.cos(a) * r, at[2] - Math.sin(a) * r * 0.42 * s]; h.rope([d(0.046), d(0.088)], 0.0055, p, { seg: 5, rows: 3, glow: 0.7 }); h.blob([0.01, 0.01, 0.007], '#ffffff', { at: d(0.09), seg: 6, glow: 0.9 }) } h.ring(0.048, 0.007, p, { at, rot: [Math.PI / 2, 0, -0.42 * s], seg: 22, glow: 0.7 }) }, 0.005)(f, p) },
  mask: (f, c) => {
    const h = f.p.head
    const m = or(c, '#5d2440')
    // The eyes stay free: two ovals of gold cord with cloth around them
    for (const s of [1, -1]) {
      const eye = (a: number, k: number): P3 => { const phi = 25 + Math.sin(a) * (13.5 + k * (17 + 10 * Math.max(0, Math.sin(a)))); const th = 97 - Math.cos(a) * (11 + k * (9 + 13 * Math.max(0, Math.sin(a)) * Math.max(0, Math.cos(a)))); return skull(Math.max(0, phi) * s, th, 0.014 + 0.012 * Math.sin(k * Math.PI)) }
      h.surf(32, 5, (u, k) => eye(s * u * TAU, k), m, true); h.rope(Array.from({ length: 13 }, (_, i) => eye((i / 12) * TAU, 0.08)), 0.0055, GOLD, { rows: 30, seg: 5, glow: 0.2 }); h.rope(Array.from({ length: 13 }, (_, i) => eye((i / 12) * TAU, 1)), 0.0045, GOLD, { rows: 30, seg: 5, glow: 0.2 })
    }
    for (let i = 0; i < 4; i++) { const b = skull(46, 76, 0.03); h.rope([b, [b[0] + 0.05 + i * 0.012, b[1] + 0.09 - i * 0.022, b[2] - 0.06], [b[0] + 0.1 + i * 0.016, b[1] + 0.15 - i * 0.045, b[2] - 0.14]], (t) => 0.026 * Math.sin((0.1 + t * 0.85) * Math.PI) ** 0.7 + 0.002, i % 2 ? GOLD : shade(m, 0.25), { flat: 0.2, rows: 10 }) }
    h.blob([0.012, 0.014, 0.008], '#ff8fb8', { at: skull(0, 84, 0.028), seg: 8, glow: 0.8 })
  },
}

/** The path a necklace takes, as in beads(): `a` from the front, `drop` how low it hangs. */
const hang = (a: number, r: number, y: number, drop: number): P3 => { const k = Math.max(0, Math.cos(a)); return [Math.sin(a) * r, y - drop * k ** 1.5, Math.cos(a) * r * 0.9 + 0.03 * k] }
const BULBS = ['#ff5d5d', '#ffd166', '#5ff0b0', '#5fb8ff', '#ff8fd0']
export const MORE_NECKS: Rack = {
  snood: (f, c) => { const t = f.p.torso; const n = (k: number): Paint => (x, _y, z) => (Math.sin(Math.atan2(x, z) * 22 + k) > 0 ? c : shade(c, -0.1)); t.ring(0.1, 0.036, n(0), { at: [0, 1.262, 0.01], rot: [0.16, 0, 0], seg: 50 }); t.ring(0.088, 0.034, n(1), { at: [0, 1.302, 0.012], rot: [-0.06, 0, 0.08], seg: 50 }); t.ring(0.076, 0.026, n(2), { at: [0, 1.336, 0.004], rot: [0.05, 0, -0.05], seg: 50 }) },
  garland: (f, c) => { const p = c === SILVER ? '#f07f2e' : c; for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; const at = hang(a, 0.115, 1.25, 0.2); flower(f.p.torso, i % 2 ? p : '#ffe08a', 0.032, [at[0], at[1], at[2] + 0.02 * Math.max(0, Math.cos(a))], a, i % 2 ? '#ffd166' : p) } },
  medal: (f, c) => { const t = f.p.torso; const m = c === SILVER ? GOLD : c; for (const s of [1, -1]) t.rope([[0.03 * s, 1.292, -0.062], [0.075 * s, 1.275, 0.02], [0.05 * s, 1.17, 0.145], [0.006 * s, 1.07, 0.168]], 0.014, s > 0 ? '#2f6fed' : '#e5383b', { flat: 0.25, rows: 16 }); t.blob([0.038, 0.038, 0.007], m, { at: [0, 1.035, 0.172], seg: 18, glow: 0.2 }); star(t, shade(m, 0.45), 0.022, [0, 1.035, 0.181], [0, 0, 0], 0.3) },
  bell: (f, c) => { const t = f.p.torso; t.ring(0.063, 0.014, c === SILVER ? RED : c, { at: [0, 1.292, 0], scale: [1, 1.3, 1] }); t.blob([0.026, 0.026, 0.026], GOLD, { at: [0, 1.256, 0.082], glow: 0.25 }); t.blob([0.027, 0.004, 0.027], shade(GOLD, -0.35), { at: [0, 1.254, 0.082], seg: 12 }); t.blob([0.005, 0.01, 0.004], '#3a2620', { at: [0, 1.238, 0.104], seg: 6 }) },
  amber: (f, c) => {
    // Thihna, the amber necklace: two strands of large, warm beads
    const a = c === SILVER ? '#d9771f' : c
    for (const [n, r, drop, size] of [[18, 0.09, 0.07, 0.015], [22, 0.105, 0.15, 0.018]] as const) for (let i = 0; i < n; i++) { const q = (i / n) * TAU; f.p.torso.blob([size, size * 0.85, size], blend(a, i % 3 ? '#8a3a10' : '#ffc060', dice(i) * 0.4), { at: hang(q, r, 1.262, drop), seg: 8, glow: 0.18 }) }
  },
  tie: (f, c) => { const t = f.p.torso; const n = c === SILVER ? '#7a1b2a' : c; const o = f.outer === 'none' ? 0 : 0.02; for (const s of [1, -1]) t.rope([[0.02 * s, 1.29, -0.062], [0.076 * s, 1.262, 0.01], [0.03 * s, 1.185, 0.128 + o], [0, 1.165, 0.142 + o]], 0.011, n, { flat: 0.4, rows: 14 }); t.blob([0.02, 0.02, 0.014], shade(n, -0.12), { e: 0.7, at: [0, 1.158, 0.146 + o] }); t.rope([[0, 1.15, 0.146 + o], [0.008, 1.03, 0.155 + o], [0.022, 0.9, 0.148 + o], [0.026, 0.86, 0.146 + o]], (k) => 0.013 + k * 0.018 - Math.max(0, k - 0.88) * 0.24, (_x, y) => (Math.floor((y + 1) * 26) % 3 ? n : shade(n, 0.45)), { flat: 0.25, rows: 20, face: () => v(0, 0, 1) }) },
  spikes: (f, c) => { const t = f.p.torso; t.ring(0.068, 0.013, NAVY, { at: [0, 1.272, 0], scale: [1, 1.5, 1] }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; t.rope([[Math.sin(a) * 0.074, 1.272, Math.cos(a) * 0.074], [Math.sin(a) * 0.118, 1.268, Math.cos(a) * 0.118]], (q) => 0.012 * (1 - q) + 0.001, c, { seg: 6, rows: 4, glow: 0.1 }) } },
  lights: (f, _c) => { f.p.torso.rope(Array.from({ length: 17 }, (_, i) => hang((i / 16) * TAU - Math.PI, 0.11, 1.255, 0.17)), 0.0045, '#1f5a3c', { rows: 40, seg: 5 }); for (let i = 0; i < 15; i++) { const p = hang((i / 15) * TAU - Math.PI, 0.114, 1.245, 0.17); f.p.torso.blob([0.011, 0.018, 0.011], BULBS[i % 5], { at: [p[0], p[1], p[2] + 0.006], seg: 8, glow: 1 }) } },
  aurora: (f, _c) => { const t = f.p.torso; const g: Paint = (x, y, z) => aurora((Math.atan2(x, z) / TAU + 0.5 + y * 0.6) % 1); t.ring(0.09, 0.035, g, { at: [0, 1.272, 0], rot: [0.1, 0, 0], seg: 30, glow: 0.8 }); t.ring(0.084, 0.03, g, { at: [0, 1.308, 0.004], rot: [-0.08, 0, 0.06], seg: 30, glow: 0.8 }); for (const [s, end] of [[1, 0.78], [-0.7, 0.92]] as const) t.rope([[0.05 * s, 1.255, 0.105], [0.085 * s, 1.15, 0.205], [0.095 * s, 1.0, 0.22], [0.1 * s, end, 0.212]], 0.036, (_x, y) => aurora(Math.max(0, Math.min(1, (1.25 - y) / 0.46))), { flat: 0.35, rows: 22, glow: 0.8 }) },
}

const both = (f: Fit, make: (h: Clay, at: P3, s: number) => void) => { for (const s of [1, -1]) make(f.p.head, EARLOBE(s), s) }
export const MORE_EARS: Rack = {
  cross: (f, c) => both(f, (h, [x, y, z]) => { h.rope([[x, y, z], [x, y - 0.022, z]], 0.0035, c); h.blob([0.005, 0.03, 0.0065], c, { e: 0.4, at: [x, y - 0.052, z], seg: 8, glow: 0.12 }); h.blob([0.005, 0.0065, 0.018], c, { e: 0.4, at: [x, y - 0.042, z], seg: 8, glow: 0.12 }) }),
  tags: (f, c) => both(f, (h, [x, y, z], s) => { h.ring(0.01, 0.003, SILVER, { at: [x, y - 0.012, z], rot: [0, 0, Math.PI / 2], seg: 10 }); h.blob([0.006, 0.036, 0.025], c, { e: 0.3, at: [x, y - 0.058, z], glow: 0.08 }); h.blob([0.007, 0.01, 0.009], NAVY, { at: [x + 0.001 * s, y - 0.056, z], seg: 7 }) }),
  big: (f, c) => both(f, (h, [x, y, z]) => h.ring(0.05, 0.0062, c, { at: [x, y - 0.05, z], rot: [0, 0, Math.PI / 2], seg: 26, glow: 0.1 })),
  feathers: (f, c) => both(f, (h, [x, y, z]) => { h.blob([0.007, 0.009, 0.009], '#2f9e83', { at: [x, y - 0.008, z], seg: 6 }); for (const [d, l] of [[-0.014, 0.075], [0.004, 0.1], [0.02, 0.07]] as const) h.rope([[x, y - 0.012, z], [x, y - 0.05, z + d], [x, y - 0.015 - l, z + d * 1.4]], (t) => 0.0125 * Math.sin((0.1 + t * 0.85) * Math.PI) ** 0.7 + 0.001, d ? c : shade(c, 0.25), { flat: 0.2, rows: 8, face: () => v(1, 0, 0) }) }),
  canes: (f, _c) => both(f, (h, [x, y, z]) => h.rope([[x, y - 0.03, z + 0.026], [x, y - 0.014, z + 0.02], [x, y - 0.008, z + 0.008], [x, y - 0.018, z - 0.003], [x, y - 0.05, z - 0.004], [x, y - 0.09, z - 0.004]], 0.007, (_x, yy, zz) => (Math.floor((yy - zz) * 95 + 100) % 2 ? RED : WHITE), { rows: 34, seg: 7 })),
  bulbs: (f, _c) => both(f, (h, [x, y, z], s) => { h.rope([[x, y, z], [x, y - 0.024, z]], 0.0035, '#1f5a3c'); h.blob([0.009, 0.009, 0.009], '#1f5a3c', { at: [x, y - 0.026, z], seg: 7 }); h.blob([0.015, 0.025, 0.015], s > 0 ? '#ff5d5d' : '#5ff0b0', { at: [x, y - 0.054, z], seg: 10, glow: 1 }) }),
  moons: (f, _c) => both(f, (h, [x, y, z], s) => { h.rope([[x, y, z], [x, y - 0.02, z]], 0.003, GOLD); if (s > 0) h.rope([[x, y - 0.024, z + 0.012], [x, y - 0.036, z - 0.012], [x, y - 0.056, z - 0.014], [x, y - 0.072, z + 0.01]], (t) => 0.0125 * Math.sin((0.04 + t * 0.92) * Math.PI), '#ffe9a8', { flat: 0.5, rows: 12, glow: 1 }); else star(h, '#ffe9a8', 0.026, [x, y - 0.046, z], [0, Math.PI / 2, 0], 1) }),
}

const overCoat = (f: Fit) => (f.outer === 'none' ? 0 : 0.035)
const packStraps = (f: Fit, c: string) => { const z = overCoat(f); for (const s of [1, -1]) f.p.torso.rope([[0.09 * s, 1.14, -0.14], [0.112 * s, 1.27, -0.02], [0.112 * s, 1.17, 0.15 + z], [0.13 * s, 0.98, 0.13 + z], [0.15 * s, 0.9, -0.04]], 0.017, c, { flat: 0.4, rows: 20 }) }
/** One wing of a bat, drawn in the plane of the back: three fingers with skin between them. */
const batwing = (t: Clay, c: string, s: number, k: number, at: P3) => {
  const tips: [number, number][] = [[0.3, 0.26], [0.5, 0.1], [0.42, -0.14], [0.2, -0.22]]
  const p = ([x, y]: readonly [number, number], z = 0): P3 => [at[0] + x * k * s, at[1] + y * k, at[2] - 0.22 * x * k - z]
  t.surf(30, 5, (u, w) => { const q = u * 3; const i = Math.min(2, Math.floor(q)); const e = q - i; const a = tips[i]; const b = tips[i + 1]; const sag = 1 - 0.3 * Math.sin(e * Math.PI); return p([(a[0] + (b[0] - a[0]) * e) * w * sag, (a[1] + (b[1] - a[1]) * e) * w * sag]) }, c)
  t.surf(30, 5, (u, w) => { const q = (1 - u) * 3; const i = Math.min(2, Math.floor(q)); const e = q - i; const a = tips[i]; const b = tips[i + 1]; const sag = 1 - 0.3 * Math.sin(e * Math.PI); return p([(a[0] + (b[0] - a[0]) * e) * w * sag, (a[1] + (b[1] - a[1]) * e) * w * sag], 0.006) }, shade(c, 0.08))
  for (const tip of tips) t.rope([p([0, 0], 0.003), p([tip[0] * 0.55, tip[1] * 0.6 + 0.03], 0.003), p(tip, 0.003)], (q) => 0.012 * k * (1 - q * 0.75), shade(c, -0.25), { rows: 8, seg: 6 })
  t.blob([0.014 * k, 0.026 * k, 0.012 * k], '#e8d9bd', { at: p([0.31, 0.29]), rot: [0, 0, -0.4 * s], seg: 7 })
}

export const MORE_BAGS: Rack = {
  basket: (f, _c) => {
    // A cane basket carried on the back, with its band over the shoulders
    const t = f.p.torso
    const z = -0.27 - overCoat(f)
    const cane: Paint = (x, y, zz) => (Math.sin(Math.atan2(x, zz - z) * 14) * Math.sin(y * 130) > 0 ? '#c79a52' : '#a5752f')
    t.turn([[0.155, 1.2], [0.14, 1.08], [0.115, 0.92], [0.085, 0.8], [0.002, 0.79]], cane, { at: [0, 0, z], sz: 0.8, seg: 44, rows: 32 })
    t.turn([[0.15, 1.195], [0.002, 1.16]], '#5a3a1a', { at: [0, 0, z], sz: 0.8 }); for (const [y, r] of [[1.2, 0.155], [1.0, 0.128]] as const) t.ring(r, 0.009, '#7a4f20', { at: [0, y, z], sz: 0.8, seg: 28 })
    for (const [i, [x, d]] of ([[-0.06, 0.03], [0.05, 0.02], [0, -0.04]] as const).entries()) { t.blob([0.05, 0.045, 0.045], ['#f07f2e', '#e2564f', '#f2bf2f'][i], { at: [x, 1.205, z + d], seg: 10 }); t.blob([0.022, 0.008, 0.012], LEAF, { at: [x + 0.01, 1.252, z + d], rot: [0, 0, 0.4], seg: 6 }) }
    packStraps(f, '#a5752f')
  },
  satchel: (f, c) => { strap(f, shade(c, -0.18), 1, 0.013); const t = f.p.torso; const o = overCoat(f); const at: P3 = [-0.175, 0.82, 0.1 + o]; t.blob([0.03, 0.08, 0.1], c, { e: 0.3, at, rot: [0, -0.9 + Math.PI / 2 - 0.2, 0] }); t.blob([0.034, 0.045, 0.103], shade(c, 0.08), { e: 0.3, at: [at[0] - 0.003, at[1] + 0.037, at[2] + 0.003], rot: [0, 0.47, 0] }); for (const s of [1, -1]) t.blob([0.008, 0.016, 0.008], GOLD, { e: 0.4, at: [at[0] + 0.004 - 0.028 + s * 0.028, at[1] - 0.004, at[2] + 0.034 + s * -0.01], seg: 7 }) },
  beltbag: (f, c) => { const t = f.p.torso; const o = overCoat(f) + 0.02; t.ring(body(f, 0.88) + 0.018 + o, 0.012, shade(c, -0.2), { sz: D + 0.03, at: [0, 0.88, 0], scale: [1, 1.5, 1], seg: 28 }); const z = front(f, 0.86, 0.045 + o); t.blob([0.095, 0.048, 0.036], c, { e: 0.55, at: [0.03, 0.862, z], rot: [0, 0.1, 0] }); t.rope([[-0.045, 0.886, z + 0.034], [0.03, 0.89, z + 0.038], [0.105, 0.886, z + 0.028]], 0.0045, SILVER); t.blob([0.055, 0.02, 0.01], shade(c, 0.1), { e: 0.5, at: [0.03, 0.846, z + 0.034] }) },
  market: (f, c) => { const a = f.p.armL; a.blob([0.055, 0.1, 0.085], '#d9b98c', { e: 0.22, at: [0.02, -0.63, 0] }); a.blob([0.057, 0.03, 0.05], c, { e: 0.4, at: [0.021, -0.63, 0] }); for (const [x, z, k] of [[0.01, 0.03, 0.2], [0.035, 0, -0.16]] as const) a.rope([[x, -0.62, z], [x + k * 0.18, -0.42, z + k * 0.2]], 0.024, '#d99a4e', { seg: 9 }); for (let i = 0; i < 6; i++) a.blob([0.018, 0.034, 0.014], i % 2 ? '#4c9a5c' : '#7fbf5a', { at: [0.0 + (i % 3) * 0.02, -0.515, -0.05 + (i % 2) * 0.022], rot: [0.3 * (i % 3), 0, 0.3], seg: 7 }) },
  batpack: (f, c) => {
    MORE_BAGS.plain(f, c)
    const t = f.p.torso
    const z = -0.21 - overCoat(f)
    for (const s of [1, -1]) { batwing(t, blend(c, '#5d2440', 0.35), s, 0.62, [0.13 * s, 1.03, z]); t.blob([0.024, 0.03, 0.01], '#ff4a4a', { at: [0.05 * s, 1.09, z - 0.086], rot: [0, 0, 0.4 * s], seg: 8, glow: 0.7 }); t.rope([[0.03 * s, 0.955, z - 0.108], [0.034 * s, 0.925, z - 0.112]], (k) => 0.011 * (1 - k) + 0.001, WHITE, { seg: 6, rows: 3 }); t.rope([[0.08 * s, 1.17, z], [0.115 * s, 1.27, z - 0.01]], (k) => 0.036 * (1 - k) + 0.003, c, { rows: 6 }) }
    t.rope([[-0.07, 0.965, z - 0.1], [0, 0.955, z - 0.112], [0.07, 0.965, z - 0.1]], 0.005, WHITE)
  },
  /** Tall, with a lid, side pockets, a rolled mat on top and a rope at its side (Rin, 2026-12-26). */
  hiking: (f, c) => {
    const t = f.p.torso
    const z = -0.235 - overCoat(f)
    const b = c === '#6b4330' ? '#c8602e' : c
    t.blob([0.155, 0.25, 0.105], b, { e: 0.45, at: [0, 1.03, z] })
    t.blob([0.16, 0.055, 0.112], shade(b, -0.2), { e: 0.5, at: [0, 1.265, z] })
    t.blob([0.115, 0.1, 0.045], shade(b, 0.12), { e: 0.45, at: [0, 0.92, z - 0.095] })
    for (const s of [1, -1]) {
      t.blob([0.04, 0.085, 0.07], shade(b, -0.12), { e: 0.5, at: [0.165 * s, 0.9, z] })
      t.rope([[0.07 * s, 1.29, z - 0.1], [0.072 * s, 1.15, z - 0.115], [0.07 * s, 1.03, z - 0.115]], 0.01, '#2f3a46', { flat: 0.5, rows: 8 })
      t.blob([0.014, 0.012, 0.008], SILVER, { e: 0.4, at: [0.071 * s, 1.1, z - 0.122], seg: 7 })
      t.ring(0.066, 0.012, '#2f3a46', { at: [0.13 * s, 1.365, z + 0.01], rot: [0, 0, Math.PI / 2], seg: 14 })
    }
    t.rope([[-0.24, 1.365, z + 0.01], [0.24, 1.365, z + 0.01]], 0.06, '#3f7f8a', { rows: 6, seg: 14 })
    for (const s of [1, -1]) t.ring(0.032, 0.012, '#7cc0bd', { at: [0.24 * s, 1.365, z + 0.01], rot: [0, 0, Math.PI / 2], seg: 12 })
    t.ring(0.05, 0.013, '#e8d9bd', { at: [0.208, 1.05, z], rot: [0, 0, Math.PI / 2], seg: 16 })
    packStraps(f, shade(b, -0.3))
  },
  /** The body of the backpacks above. Not in the shop. */
  plain: (f, c) => { const t = f.p.torso; const z = -0.21 - overCoat(f); t.blob([0.135, 0.18, 0.085], c, { e: 0.55, at: [0, 1.01, z] }); t.blob([0.1, 0.06, 0.04], shade(c, 0.1), { e: 0.5, at: [0, 0.91, z - 0.075] }); packStraps(f, shade(c, -0.15)) },
  penguin: (f, c) => {
    const t = f.p.torso
    const z = -0.215 - overCoat(f)
    const b = c === '#6b4330' ? '#2a3550' : c
    t.blob([0.13, 0.19, 0.095], b, { e: 0.9, at: [0, 1.02, z], seg: 20 }); t.blob([0.092, 0.13, 0.04], '#f7fbff', { at: [0, 0.98, z - 0.066], seg: 16 })
    for (const s of [1, -1]) { t.blob([0.044, 0.04, 0.02], '#f7fbff', { at: [0.034 * s, 1.105, z - 0.078] }); t.blob([0.013, 0.015, 0.008], NAVY, { at: [0.036 * s, 1.108, z - 0.099], seg: 7 }); t.blob([0.024, 0.095, 0.045], shade(b, -0.1), { at: [0.135 * s, 1.0, z], rot: [0, 0, 0.35 * s] }); t.blob([0.042, 0.016, 0.05], '#f2912f', { at: [0.05 * s, 0.835, z - 0.05] }); t.blob([0.014, 0.008, 0.005], '#ff9fb4', { at: [0.064 * s, 1.07, z - 0.094], seg: 7 }) }
    t.rope([[0, 1.078, z - 0.09], [0, 1.07, z - 0.135]], (k) => 0.02 * (1 - k) + 0.003, '#f2912f', { seg: 8, rows: 5 }); t.ring(0.108, 0.022, RED, { at: [0, 1.045, z], sz: 0.76, seg: 22 }); packStraps(f, shade(b, -0.2))
  },
  boombox: (f, c) => {
    const t = f.p.torso
    const x = 0.255 + overCoat(f)
    t.blob([0.06, 0.09, 0.17], c, { e: 0.22, at: [x, 0.93, 0] }); t.rope([[0.21, 1.0, 0.12], [0.18, 1.2, 0.09], [0.13, 1.285, 0], [0.18, 1.2, -0.1], [0.21, 1.0, -0.12]], 0.011, shade(c, -0.25), { rows: 18, flat: 0.6 })
    for (const s of [1, -1]) { t.ring(0.05, 0.007, SILVER, { at: [x + 0.058, 0.91, 0.095 * s], rot: [0, 0, Math.PI / 2], seg: 18 }); t.blob([0.006, 0.042, 0.042], '#2a2c31', { at: [x + 0.057, 0.91, 0.095 * s], seg: 12 }); t.blob([0.01, 0.017, 0.017], s > 0 ? '#ff6bd0' : '#4fe3ff', { at: [x + 0.06, 0.91, 0.095 * s], seg: 8, glow: 1 }) }
    for (let i = 0; i < 6; i++) t.blob([0.005, 0.006 + dice(i) * 0.014, 0.0055], aurora(i / 6), { e: 0.3, at: [x + 0.06, 0.985, -0.045 + i * 0.018], seg: 6, glow: 1 })
  },
}

/** Two layers of light on each side, wider at the top, as on a butterfly. */
const flutter = (t: Clay, c: Paint, s: number, w: number, h: number, lift: number, z: number, glow: number) => {
  const at = (u: number, k: number): P3 => { const a = u * TAU; const r = k * (0.78 + 0.22 * Math.cos(a - 0.7)); return [(0.03 + (w * 0.5 + Math.cos(a) * w * 0.5) * r) * s, 1.08 + (lift + Math.sin(a) * h) * r, z - 0.09 * r * (0.5 + 0.5 * Math.cos(a))] }
  for (const side of [1, -1]) t.surf(28, 8, (u, k) => at(side * s > 0 ? u : 1 - u, k), c, true, { glow })
  return at
}
export const MORE_BACKS: Rack = {
  shortcape: (f, c) => { const t = f.p.torso; const at = (u: number, k: number): P3 => { const a = Math.PI * (0.6 + u * 0.8); const r = (0.2 + 0.1 * k) * (1 + 0.05 * Math.sin(u * 30) * k); return [Math.sin(a) * r, 1.255 - k * 0.56, Math.cos(a) * r - 0.02 - 0.08 * k] }; t.surf(32, 10, at, c); t.surf(32, 10, (u, k) => { const p = at(1 - u, k); return [p[0] * 0.98, p[1], p[2] + 0.006] }, shade(c, -0.25)); t.rope([[0.18, 1.25, -0.06], [0.12, 1.275, 0.06], [0, 1.24, 0.14], [-0.12, 1.275, 0.06], [-0.18, 1.25, -0.06]], 0.013, shade(c, -0.15), { rows: 16 }); t.blob([0.02, 0.02, 0.01], GOLD, { at: [0, 1.238, 0.148], seg: 10 }) },
  sled: (f, c) => { const t = f.p.torso; const z = -0.24 - overCoat(f); const p = c === '#f4f2ec' ? RED : c; for (const x of [-0.09, -0.03, 0.03, 0.09]) t.blob([0.026, 0.27, 0.012], '#c79a62', { e: 0.3, at: [x, 1.0, z] }); for (const y of [0.85, 1.14]) t.blob([0.14, 0.02, 0.018], '#9a6f3c', { e: 0.35, at: [0, y, z + 0.018] }); for (const s of [1, -1]) t.rope([[0.135 * s, 0.68, z - 0.045], [0.135 * s, 1.0, z - 0.05], [0.135 * s, 1.25, z - 0.045], [0.135 * s, 1.36, z + 0.01], [0.12 * s, 1.35, z + 0.05]], 0.012, p, { rows: 22 }); t.rope([[0.12, 1.33, z + 0.03], [0, 1.24, z - 0.06], [-0.12, 1.33, z + 0.03]], 0.006, '#e8d9bd', { rows: 12 }); strap(f, '#3a2620', 1, 0.009) },
  flag: (f, c) => { const t = f.p.torso; const z = -0.2 - overCoat(f); const p = c === '#f4f2ec' ? '#1f7a5c' : c; t.rope([[0.08, 0.86, z], [0.12, 1.5, z - 0.02], [0.15, 2.0, z - 0.03]], 0.009, '#c79a62', { rows: 8 }); t.blob([0.016, 0.016, 0.016], GOLD, { at: [0.151, 2.01, z - 0.03], seg: 8 }); for (const k of [0, 1]) t.surf(18, 8, (u, w) => { const q = k ? 1 - u : u; return [0.148 - w * 0.012 + q * -0.42, 1.97 - w * 0.25, z - 0.034 - 0.045 * Math.sin(q * 6 + w) * q - k * 0.004] }, p); for (const k of [1, -1]) flake(t, WHITE, 0.068, [-0.06, 1.845, z - 0.036 - 0.045 * Math.sin(3.4) * 0.5 - 0.004 + k * 0.012], [0, 0, 0], 0.2); strap(f, '#3a2620', -1, 0.009) },
  cattail: (f, c) => { const p = c === '#f4f2ec' ? '#33333a' : c; const z = -0.12 - overCoat(f); f.p.torso.rope([[0, 0.83, z], [0.02, 0.74, z - 0.12], [0.09, 0.76, z - 0.24], [0.15, 0.92, z - 0.27], [0.11, 1.08, z - 0.25]], (t) => 0.026 + 0.004 * Math.sin(t * Math.PI) - 0.014 * Math.max(0, t - 0.85) * 5, (_x, y) => (y > 1.02 ? '#f6f4ee' : p), { rows: 30, seg: 10 }) },
  foxtail: (f, c) => { const p = c === '#f4f2ec' ? '#e2762f' : c; const z = -0.12 - overCoat(f); const fur: Paint = (x, y, zz) => { const w = y > 1.02 + 0.02 * Math.sin(x * 160 + zz * 90); return w ? '#fff6ea' : Math.sin(x * 210 + y * 150) > 0 ? p : shade(p, 0.1) }; f.p.torso.rope([[0, 0.84, z], [0.03, 0.72, z - 0.13], [0.12, 0.76, z - 0.28], [0.17, 0.95, z - 0.31], [0.13, 1.16, z - 0.27]], (t) => 0.024 + 0.085 * Math.sin(Math.min(1, t * 1.02) * Math.PI) ** 1.1 * (0.55 + t * 0.7), fur, { rows: 36, seg: 14 }) },
  batwings: (f, c) => { const p = c === '#f4f2ec' ? '#2a2230' : c; for (const s of [1, -1]) batwing(f.p.torso, blend(p, '#8e2740', 0.25), s, 1.25, [0.05 * s, 1.1, -0.165 - overCoat(f)]) },
  jetpack: (f, c) => {
    const t = f.p.torso
    const z = -0.235 - overCoat(f)
    const p = c === '#f4f2ec' ? '#dfe7ee' : c
    t.blob([0.05, 0.12, 0.05], '#3a3d45', { e: 0.4, at: [0, 1.03, z + 0.02] }); t.blob([0.022, 0.022, 0.01], '#5ff0c0', { at: [0, 1.07, z - 0.034], glow: 1, seg: 10 })
    for (const s of [1, -1]) {
      t.turn([[0.004, 1.26], [0.045, 1.225], [0.066, 1.14], [0.066, 0.94], [0.05, 0.89]], (_x, y) => (y > 1.17 ? RED : y > 0.99 && y < 1.02 ? RED : p), { at: [0.095 * s, 0, z], seg: 18, rows: 24 }); t.turn([[0.036, 0.9], [0.056, 0.845]], '#3a3d45', { at: [0.095 * s, 0, z], seg: 16 })
      for (const [r, len, col] of [[0.044, 0.26, '#ff7a2f'], [0.028, 0.18, '#ffe08a']] as const) t.rope([[0.095 * s, 0.86, z], [0.095 * s, 0.86 - len * 0.5, z], [0.095 * s, 0.86 - len, z]], (k) => r * (1 - k) ** 0.7 + 0.002, col, { rows: 10, glow: 1 })
      t.blob([0.05, 0.075, 0.008], RED, { e: 0.6, at: [0.19 * s, 0.95, z], rot: [0, 0, -0.5 * s], seg: 10 })
    }
    packStraps(f, '#3a3d45')
  },
  butterfly: (f, c) => {
    const p = c === '#f4f2ec' ? '#ff9a3d' : c
    const t = f.p.torso
    const z = -0.17 - overCoat(f)
    const tint = (x: number, y: number) => { const k = Math.min(1, Math.hypot(x, (y - 1.08) * 0.9) / 0.5); return k > 0.9 ? '#1c1420' : Math.abs(Math.sin(Math.atan2(y - 1.08, Math.abs(x)) * 7)) < 0.14 && k > 0.25 ? '#1c1420' : blend(p, '#ffe08a', 1 - k) }
    for (const s of [1, -1]) {
      const hi = flutter(t, (x, y) => tint(x, y), s, 0.52, 0.2, 0.24, z, 0.45); const lo = flutter(t, (x, y) => tint(x * 1.25, 1.08 + (y - 1.08) * 1.3), s, 0.36, 0.15, -0.2, z + 0.01, 0.45)
      for (const [at, u] of [[hi, 0.02], [hi, 0.1], [hi, 0.95], [lo, 0.0], [lo, 0.9]] as const) { const q = at(u, 0.94); for (const d of [0.007, -0.007]) t.blob([0.012, 0.012, 0.004], '#ffffff', { at: [q[0], q[1], q[2] + d], seg: 7, glow: 1 }) }
    }
  },
  crystal: (f, c) => {
    const p = c === '#f4f2ec' ? '#6fd0ff' : c
    for (const s of [1, -1]) for (let i = 0; i < 9; i++) {
      const a = 1.12 - i * 0.24
      const len = 0.62 - Math.abs(i - 2) * 0.055
      const from: P3 = [(0.05 + 0.01 * i) * s, 1.13 - i * 0.012, -0.17 - overCoat(f)]
      f.p.torso.rope([from, [from[0] + Math.cos(a) * len * 0.5 * s, from[1] + Math.sin(a) * len * 0.5, from[2] - 0.05], [from[0] + Math.cos(a) * len * s, from[1] + Math.sin(a) * len, from[2] - 0.09]], (t) => 0.034 * (t < 0.55 ? 0.3 + t * 1.27 : (1 - t) * 2.22) + 0.001, (x) => blend(p, '#ffffff', Math.min(0.85, Math.abs(x) * 1.6)), { flat: 0.4, seg: 6, rows: 10, face: () => v(0, 0, 1), glow: 0.7 })
    }
  },
}

/** Tops that leave the wrists free. */
const SHORT = new Set(['tank', 'tee', 'jersey', 'graphic', 'dots', 'sequin', 'halter', 'tiedye', 'holiday', 'corset', 'kawrchei'])
/** Around the wrist, or just below the cuff when there is a sleeve over it. */
const wrist = (f: Fit): [number, number] => (f.outer === 'none' || f.outer === 'vest' ? SHORT.has(f.top) : f.outer === 'poncho' || f.outer === 'capelet') ? [-0.405, 0.04] : [-0.464, 0.046]
/** A hand in a glove. */
const glove = (a: Clay, c: string, k: number, mirror: boolean) => { a.blob([0.038 * k, 0.053 * k, 0.046 * k], c, { at: [0, -0.455, 0.002], e: 0.85, mirror, seg: 14 }); a.rope([[-0.012, -0.43, 0.03], [-0.017, -0.456, 0.055 * k], [-0.017, -0.481, 0.057 * k]], 0.0185 * k, c, { mirror, seg: 7 }) }
export const HANDS: Rack = {
  none: () => {},
  mittens: (f, c) => arms(f, (a, mirror) => { glove(a, c, 1.22, mirror); a.turn([[0.056, -0.375], [0.06, -0.4], [0.05, -0.425]], shade(c, 0.12), { mirror, seg: 16 }); a.ring(0.054, 0.012, WHITE, { at: [0, -0.375, 0], mirror, seg: 16 }); flake(a, WHITE, 0.02, [0.046, -0.458, 0.002], [0, Math.PI / 2, 0]) }),
  gloves: (f, c) => arms(f, (a, mirror) => { glove(a, c, 1.06, mirror); a.turn([[0.045, -0.375], [0.043, -0.41], [0.04, -0.43]], c, { mirror, seg: 14 }); a.ring(0.044, 0.006, shade(c, 0.25), { at: [0, -0.375, 0], mirror, seg: 14 }); for (const z of [-0.014, 0.004, 0.022]) a.rope([[0.04, -0.435, z], [0.041, -0.47, z]], 0.0026, shade(c, 0.3), { mirror, seg: 5, rows: 3 }) }),
  fingerless: (f, c) => arms(f, (a, mirror) => { a.turn([[0.042, -0.34], [0.042, -0.4], [0.045, -0.44], [0.047, -0.466]], (_x, y) => (Math.sin(y * 260) > 0 ? c : shade(c, -0.12)), { mirror, seg: 14, rows: 18 }); a.ring(0.045, 0.006, shade(c, 0.15), { at: [0, -0.466, 0.001], mirror, seg: 14 }) }),
  opera: (f, c) => arms(f, (a, mirror) => { const w = 0.046 * f.girth; const sheen: Paint = (x, y) => blend(c, '#ffffff', 0.05 + 0.12 * Math.max(0, Math.sin(y * 40 + x * 30))); a.turn([[w + 0.004, -0.13], [w + 0.001, -0.24], [w * 0.86 + 0.003, -0.35], [0.038, -0.43]], sheen, { mirror, seg: 14 }); a.ring(w + 0.002, 0.006, shade(c, 0.15), { at: [0, -0.13, 0], mirror, seg: 16 }); glove(a, c, 1.03, mirror) }),
  warmers: (f, c) => arms(f, (a, mirror) => { for (let i = 0; i < 8; i++) a.ring(0.04 + (7 - i) * 0.0012, 0.013, i % 2 ? c : shade(c, 0.18), { at: [0, -0.2 - i * 0.031, 0], mirror, seg: 14 }) }),
  bands: (f, c) => { const [y, r] = wrist(f); for (const [i, col] of [c, '#ffd166', '#5fd3ff'].entries()) f.p.armL.ring(r, 0.0052, col, { at: [0, y + 0.012 - i * 0.012, 0.001], seg: 16 }); f.p.armR.ring(r, 0.0052, '#ff8fd0', { at: [0, y, 0.001], seg: 16, mirror: true }) },
  watch: (f, c) => { const [y, r] = wrist(f); const a = f.p.armL; a.ring(r - 0.001, 0.008, c, { at: [0, y, 0.001], scale: [1, 1.5, 1], seg: 18 }); a.blob([0.009, 0.022, 0.022], SILVER, { at: [r + 0.006, y, 0.001], e: 0.8, seg: 14 }); a.blob([0.006, 0.017, 0.017], '#bfeaff', { at: [r + 0.011, y, 0.001], seg: 12, glow: 0.6 }) },
  bangles: (f, c) => { const [y, r] = wrist(f); const g = or(c, GOLD); arms(f, (a, mirror) => { for (let i = 0; i < 4; i++) a.ring(r + 0.003, 0.0042, i % 2 ? shade(g, 0.3) : g, { at: [0, y + 0.016 - i * 0.011, 0.001], rot: [0.08 * (i % 2 ? 1 : -1), 0, 0], mirror, seg: 18, glow: 0.15 }) }) },
  pearls: (f, c) => { const [y, r] = wrist(f); const p = or(c, '#f3ece2'); arms(f, (a, mirror) => { for (let i = 0; i < 13; i++) { const q = (i / 13) * TAU; a.blob([0.0095, 0.0095, 0.0095], i % 4 ? p : shade(p, 0.4), { at: [Math.sin(q) * r, y, Math.cos(q) * r], mirror, seg: 7, glow: 0.1 }) } }) },
  cuffs: (f, c) => { const [y, r] = wrist(f); arms(f, (a, mirror) => { a.turn([[r, y + 0.026], [r + 0.004, y], [r - 0.001, y - 0.024]], c, { mirror, seg: 16 }); for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU; a.blob([0.007, 0.007, 0.007], SILVER, { at: [Math.sin(q) * (r + 0.006), y, Math.cos(q) * (r + 0.006)], mirror, seg: 6, glow: 0.1 }) } }) },
  sweat: (f, c) => { const [y, r] = wrist(f); arms(f, (a, mirror) => a.turn([[r - 0.003, y + 0.032], [r + 0.008, y + 0.024], [r + 0.01, y], [r + 0.008, y - 0.022], [r - 0.003, y - 0.03]], (_x, yy) => (Math.abs(yy - y) < 0.007 ? WHITE : c), { mirror, seg: 16, rows: 16 })) },
  scrunchie: (f, c) => { const [y, r] = wrist(f); const p = or(c, '#e27a92'); for (let i = 0; i < 14; i++) { const q = (i / 14) * TAU; f.p.armL.blob([0.012, 0.018, 0.012], i % 2 ? p : shade(p, 0.12), { at: [Math.sin(q) * (r + 0.005), y + (i % 2) * 0.006, Math.cos(q) * (r + 0.005)], seg: 7 }) } },
  paws: (f, c) => { const p = or(c, '#b98e62'); arms(f, (a, mirror) => { a.blob([0.072, 0.074, 0.08], p, { at: [0, -0.47, 0.004], mirror, seg: 16 }); a.ring(0.056, 0.022, shade(p, 0.2), { at: [0, -0.4, 0], mirror, seg: 16 }); a.blob([0.012, 0.03, 0.034], '#ffb3c4', { at: [-0.066, -0.482, 0.004], mirror, seg: 10 }); for (const [y, z] of [[-0.522, -0.034], [-0.536, 0.004], [-0.522, 0.042]] as const) a.blob([0.012, 0.0135, 0.0135], '#ffb3c4', { at: [-0.044, y, z], mirror, seg: 7 }) }) },
  glow: (f, _c) => { const [y, r] = wrist(f); arms(f, (a, mirror) => { for (const [i, g] of ['#5ff0b0', '#ff6bd0', '#4fe3ff'].entries()) a.ring(r + 0.004, 0.0055, g, { at: [0, y + 0.014 - i * 0.014, 0.001], rot: [0.12 * (i - 1), 0, 0], mirror, seg: 18, glow: 1 }) }) },
  frost: (f, c) => { const p = or(c, '#5fb8e8'); arms(f, (a, mirror) => { glove(a, shade(p, -0.35), 1.12, mirror); a.turn([[0.064, -0.27], [0.056, -0.33], [0.048, -0.42]], (_x, y) => blend(p, '#e9fbff', Math.max(0, Math.min(1, (y + 0.42) / 0.16))), { mirror, seg: 14, glow: 0.4 }); for (let i = 0; i < 9; i++) { const q = (i / 9) * TAU; const l = 0.05 + (i % 3) * 0.02; a.rope([[Math.sin(q) * 0.056, -0.32, Math.cos(q) * 0.056], [Math.sin(q) * 0.082, -0.3 + l, Math.cos(q) * 0.082]], (t) => 0.014 * (1 - t) + 0.001, blend(p, '#f4fdff', 0.6), { mirror, seg: 5, rows: 4, glow: 0.9 }) } a.blob([0.014, 0.02, 0.02], '#e9fbff', { at: [0.05, -0.45, 0.002], mirror, seg: 6, glow: 1 }) }) },
}

