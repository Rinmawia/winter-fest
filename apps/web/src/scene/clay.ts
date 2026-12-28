import type { HeadShape } from '@winter-fest/shared'
import * as THREE from 'three'
import { STUFF, stuffOf } from './realShade.ts'

/**
 * A small kit for soft, toy-like shapes. Everything ends up as one mesh per limb, with the color and
 * glow in the vertices, so it draws with the baked material from prims.tsx.
 */
export type P3 = [number, number, number]
const TAU = Math.PI * 2
export const rad = (d: number) => (d * Math.PI) / 180
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** How finely shapes are cut, from the graphics setting. */
export const fine = { q: 1 }
const cut = (n: number, min = 5) => Math.max(min, Math.round(n * fine.q))

const c1 = new THREE.Color()
const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
export const blend = (a: string, b: string, k: number) => `#${[0, 1, 2].map((i) => Math.round(lerp(part(a, i), part(b, i), k)).toString(16).padStart(2, '0')).join('')}`
/** Lighter above zero, darker below. */
export const shade = (hex: string, k: number) => blend(hex, k > 0 ? '#ffffff' : '#000000', Math.abs(k))

/** Straight lines between [at, value] pairs, eased so nothing has a corner. */
export function curve(points: readonly (readonly [number, number])[], x: number): number {
  if (x <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    if (x > points[i][0]) continue
    const [x0, y0] = points[i - 1]
    const t = (x - x0) / (points[i][0] - x0 || 1)
    return lerp(y0, points[i][1], t * t * (3 - 2 * t))
  }
  return points[points.length - 1][1]
}
const spline = (pts: P3[]) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5)

/** Half sizes of the head, and its middle above the neck joint. */
export const HEAD = { x: 0.236, y: 0.25, z: 0.224, up: 0.252 }
/**
 * Head shapes: oval is taller with a narrow chin, round is a ball, and square has flat sides and soft
 * corners. Hair, hats and the face are all laid on skull(), so they follow whichever shape is built.
 */
const SHAPES: Record<HeadShape, { x: number; y: number; z: number; chin: number; box: number }> = {
  oval: { x: 0.97, y: 1.04, z: 0.98, chin: 0.2, box: 0 },
  round: { x: 1.03, y: 0.97, z: 1.03, chin: 0.08, box: 0 },
  square: { x: 0.95, y: 0.94, z: 0.94, chin: 0.03, box: 1 },
}
export const shape = { now: 'oval' as HeadShape }
/** A point on the head. `phi` goes round from the nose towards the left ear, `theta` down from the crown, both in degrees. `out` is metres off the skin. */
export function skull(phi: number, theta: number, out = 0): P3 {
  const k = SHAPES[shape.now]
  const f = rad(phi)
  const t = rad(theta)
  let y = Math.cos(t)
  const s = Math.sin(t)
  let dx = Math.sin(f) * s
  let dz = Math.cos(f) * s
  // A rounded box: every direction pushed out to the surface of x^4 + y^4 + z^4 = 1
  if (k.box) {
    const r = (dx ** 4 + y ** 4 + dz ** 4) ** -0.25
    const m = 1 + (r - 1) * 0.72
    dx *= m
    y *= m
    dz *= m
  }
  const low = Math.max(0, -Math.cos(t))
  const narrow = 1 - k.chin * low ** 1.7
  const cheek = 1 + 0.045 * Math.exp(-(((Math.cos(t) + 0.36) / 0.3) ** 2))
  return [dx * (HEAD.x * k.x * narrow * cheek + out), HEAD.up + y * (HEAD.y * k.y + out), dz * (HEAD.z * k.z * narrow * (1 + 0.02 * low) + out)]
}

type Tint = string | ((x: number, y: number, z: number) => string)
interface Opt { at?: P3; rot?: P3; scale?: number | P3; glow?: number; mirror?: boolean }
const m4 = new THREE.Matrix4()
const v3 = new THREE.Vector3()

export class Clay {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  glow: number[] = []
  /** What each corner is made of, see STUFF in realShade.ts. */
  stuff: number[] = []
  /** The color of this person's skin. */
  skin = ''
  idx: number[] = []

  private take(g: THREE.BufferGeometry, c: Tint, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, glow = 0, mirror = false }: Opt = {}) {
    if (!g.attributes.normal) g.computeVertexNormals()
    const s = typeof scale === 'number' ? [scale, scale, scale] : scale
    m4.compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...s))
    const n3 = new THREE.Matrix3().getNormalMatrix(m4)
    const p = g.attributes.position
    const n = g.attributes.normal
    const from = this.pos.length / 3
    const flip = mirror ? -1 : 1
    if (typeof c === 'string') c1.set(c)
    const of = (hex: string) => (hex === this.skin ? STUFF.skin : stuffOf(hex))
    for (let i = 0; i < p.count; i++) {
      v3.fromBufferAttribute(p, i).applyMatrix4(m4)
      this.pos.push(v3.x * flip, v3.y, v3.z)
      const hex = typeof c === 'string' ? c : c(v3.x * flip, v3.y, v3.z)
      if (typeof c !== 'string') c1.set(hex)
      this.stuff.push(of(hex))
      v3.fromBufferAttribute(n, i).applyMatrix3(n3).normalize()
      this.nor.push(v3.x * flip, v3.y, v3.z)
      // What faces down sits in its own shade
      const dim = glow ? 1 : 0.8 + 0.2 * Math.min(1, Math.max(0, v3.y * 0.8 + 0.6))
      this.col.push(c1.r * dim, c1.g * dim, c1.b * dim)
      this.glow.push(glow)
    }
    const ix = g.index!
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i) + from
      const b = ix.getX(i + 1) + from
      const d = ix.getX(i + 2) + from
      if (mirror) this.idx.push(a, d, b)
      else this.idx.push(a, b, d)
    }
    g.dispose()
    return this
  }

  /** Any surface as a grid. `loop` joins the last column to the first. */
  surf(nu: number, nv: number, f: (u: number, v: number) => P3, c: Tint, loop = false, o: Opt = {}) {
    const cols = loop ? nu : nu + 1
    const pos: number[] = []
    for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) pos.push(...f(i / nu, j / nv))
    const idx: number[] = []
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = j * cols + i
        const b = j * cols + ((i + 1) % cols)
        idx.push(a, a + cols, b, b, a + cols, b + cols)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    return this.take(g, c, o)
  }

  /** Turned on a lathe. The profile is [radius, y] from the top down. `gap` leaves that many radians open at the front. */
  turn(profile: [number, number][], c: Tint, { sx = 1, sz = 1, gap = 0, seg = 20, rows = 0, half = 0, over = 0.12, ...o }: Opt & { sx?: number; sz?: number; gap?: number; seg?: number; rows?: number; half?: number; over?: number } = {}) {
    const path = spline(profile.map(([r, y]) => [r, y, 0]))
    // `half` is 1 or -1 for one side only, as on a coat that opens when the legs move
    const a0 = half ? (half > 0 ? gap : Math.PI - over) : gap
    const a1 = half ? (half > 0 ? Math.PI + over : TAU - gap) : TAU - gap
    const p = new THREE.Vector3()
    return this.surf(cut(half ? seg * 0.6 : seg, 8), rows || cut((profile.length - 1) * 3, profile.length - 1), (u, v) => {
      path.getPoint(v, p)
      const a = a0 + (a1 - a0) * u
      const r = Math.max(0, p.x)
      return [Math.sin(a) * r * sx, p.y, Math.cos(a) * r * sz]
    }, c, !gap && !half, o)
  }

  /** From a ball (e = 1) to a box with soft edges (e near 0.2). Half sizes. */
  blob([x, y, z]: P3, c: Tint, { e = 1, seg = 14, ...o }: Opt & { e?: number; seg?: number } = {}) {
    const k = (v: number) => Math.sign(v) * Math.abs(v) ** e
    const nu = cut(seg, 8)
    return this.surf(nu, cut(seg * 0.7, 6), (u, v) => {
      const a = u * TAU
      const b = v * Math.PI
      return [x * k(Math.sin(a)) * k(Math.sin(b)), y * k(Math.cos(b)), z * k(Math.cos(a)) * k(Math.sin(b))]
    }, c, true, o)
  }

  /** A rope through some points. `r` is the thickness along it, `flat` squashes it against `face`. */
  rope(pts: P3[], r: number | ((t: number) => number), c: Tint, { flat = 1, seg = 8, rows = 0, face, ...o }: Opt & { flat?: number; seg?: number; rows?: number; face?: (p: THREE.Vector3) => THREE.Vector3 } = {}) {
    const path = spline(pts)
    const size = typeof r === 'number' ? (t: number) => r * Math.min(1, Math.sqrt(Math.min(t, 1 - t) * 24 + 0.04)) : r
    const nv = rows || cut(pts.length * 4, pts.length + 1)
    const rings = Array.from({ length: nv + 1 }, (_, j) => {
      const t = j / nv
      const p = path.getPoint(t)
      const along = path.getTangent(t)
      const out = (face ? face(p) : Math.abs(along.y) > 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)).clone()
      const side = new THREE.Vector3().crossVectors(along, out).normalize()
      out.crossVectors(side, along).normalize()
      return { p, side, out, r: size(t) }
    })
    return this.surf(cut(seg, 5), nv, (u, v) => {
      const k = rings[Math.round(v * nv)]
      const a = -u * TAU
      const w = Math.cos(a) * k.r
      const h = Math.sin(a) * k.r * flat
      return [k.p.x + k.side.x * w + k.out.x * h, k.p.y + k.side.y * w + k.out.y * h, k.p.z + k.side.z * w + k.out.z * h]
    }, c, true, o)
  }
  /** A ring, lying flat unless turned. */
  ring(r: number, w: number, c: Tint, { sx = 1, sz = 1, seg = 20, ...o }: Opt & { sx?: number; sz?: number; seg?: number } = {}) {
    return this.surf(cut(seg, 10), cut(6, 5), (u, v) => {
      const a = u * TAU
      const b = v * TAU
      const k = r + Math.cos(b) * w
      return [Math.sin(a) * k * sx, -Math.sin(b) * w, Math.cos(a) * k * sz]
    }, c, true, o)
  }

  /** Something worn over the skull, such as hair or a hat, down to `line` degrees from the crown at each angle from the nose. */
  cap(line: readonly (readonly [number, number])[], out: number | ((phi: number, t: number) => number), c: Tint, o: Opt & { from?: number; seg?: number } = {}) {
    const off = typeof out === 'number' ? () => out : out
    const nv = cut(11, 8)
    return this.surf(cut(o.seg ?? 30, 16), nv + 1, (u, v) => {
      const phi = u * 360 - 180
      const end = curve(line, Math.abs(phi))
      const t = Math.min(1, (v * (nv + 1)) / nv)
      // The last row turns back in, which gives the edge its thickness
      return skull(phi, lerp(o.from ?? 0, end, t), v === 1 ? -0.004 : off(phi, t))
    }, c, true, o)
  }
  /** A tapered lock of hair. Its flat side follows the head. */
  lock(pts: P3[], w: number, c: Tint, { thick = 0.34, tip = 0.05, ...o }: Opt & { thick?: number; tip?: number } = {}) {
    return this.rope(pts, (t) => w * (t < 0.35 ? lerp(0.55, 1, Math.sin((t / 0.35) * (Math.PI / 2))) : lerp(tip, 1, Math.cos(((t - 0.35) / 0.65) * (Math.PI / 2)) ** 0.8)), c, {
      flat: thick, seg: 7, face: (p) => new THREE.Vector3(p.x, Math.max(0, p.y - HEAD.up) * 1.2, p.z).normalize(), ...o,
    })
  }

  build(): THREE.BufferGeometry | null {
    if (!this.idx.length) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    // Four sixteen-bit numbers, like everything else the baked materials draw, see cast in prims.tsx
    const n = this.col.length / 3
    const col = new Uint16Array(n * 4).fill(65535)
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.round(Math.min(1, Math.max(0, this.col[i * 3 + k])) * 65535)
      col[i * 4 + 3] = this.stuff[i] * 65535
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4, true))
    g.setAttribute('glow', new THREE.Float32BufferAttribute(this.glow, 1))
    g.setIndex(this.idx)
    return g
  }
}
