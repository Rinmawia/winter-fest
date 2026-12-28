import { hill } from '@winter-fest/shared'
import * as THREE from 'three'
import { shadeSmooth, stuffOf } from './realShade.ts'

type V3 = [number, number, number]
/** Shapes with just enough corners for something seen from a few metres. */
const SHAPE = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
  /** A band round a pole, open at the ends. */
  ring: new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true),
  cone: new THREE.ConeGeometry(0.5, 1, 10),
  ball: new THREE.SphereGeometry(0.5, 10, 7),
  /** Leaves, tinsel and other lumps. */
  lump: shadeSmooth(new THREE.IcosahedronGeometry(0.5)),
  /** A little bulb. */
  dot: new THREE.OctahedronGeometry(0.5),
}
export interface Turn { rx?: number; ry?: number; rz?: number }
const UP = new THREE.Vector3(0, 1, 0)

/** Where the next pieces go: `place` moves everything put down inside it. Shared by a Kit and its Quads. */
export class Frame {
  m = new THREE.Matrix4()
  place(x: number, y: number, z: number, ry: number, fn: () => void) {
    const old = this.m
    this.m = old.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z))
    fn()
    this.m = old
  }
}

/**
 * Builds one mesh out of many simple shapes without a component for each, for places with thousands of
 * pieces. Made for `bakedMat`: color and glow go with the corners. Colors take 16 bits and normals 8, so a
 * corner is 28 bytes, a third less than in a Bake.
 */
export class Kit {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private glow: number[] = []
  private idx: number[] = []
  private c = new THREE.Color()
  private v = new THREE.Vector3()
  private n3 = new THREE.Matrix3()
  private o = new THREE.Object3D()
  frame: Frame
  constructor(frame = new Frame()) { this.frame = frame }

  /** Any geometry, moved by `m` and then by the frame. */
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, color: string, glow = 0) {
    const w = this.frame.m.clone().multiply(m)
    this.n3.getNormalMatrix(w)
    this.c.set(color)
    const p = g.attributes.position
    const n = g.attributes.normal
    const from = this.pos.length / 3
    const stuff = stuffOf(color) * 65535
    for (let i = 0; i < p.count; i++) {
      this.v.fromBufferAttribute(p, i).applyMatrix4(w)
      this.pos.push(this.v.x, this.v.y, this.v.z)
      this.v.fromBufferAttribute(n, i).applyMatrix3(this.n3).normalize()
      this.nor.push(this.v.x * 127, this.v.y * 127, this.v.z * 127, 0)
      this.col.push(this.c.r * 65535, this.c.g * 65535, this.c.b * 65535, stuff)
      this.glow.push(glow)
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(from + g.index.getX(i))
    else for (let i = 0; i < p.count; i++) this.idx.push(from + i)
  }
  put(shape: keyof typeof SHAPE, s: V3, at: V3, color: string, glow = 0, t: Turn = {}) {
    this.o.position.set(...at)
    this.o.rotation.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0, 'YXZ')
    this.o.scale.set(...s)
    this.o.updateMatrix()
    this.add(SHAPE[shape], this.o.matrix, color, glow)
  }
  box(s: V3, at: V3, color: string, glow = 0, t?: Turn) { this.put('box', s, at, color, glow, t) }
  /** A straight bar between two points. */
  bar(a: V3, b: V3, thick: number, color: string, glow = 0, round = false) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = d.length()
    if (len < 1e-4) return
    const m = new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(len)), new THREE.Vector3(thick, len + thick * 0.6, thick))
    this.add(round ? SHAPE.cyl : SHAPE.box, m, color, glow)
  }
  /** A bent tube of light, or any other line through points. */
  line(pts: V3[], thick: number, color: string, glow = 1, closed = false) {
    for (let i = 1; i < pts.length; i++) this.bar(pts[i - 1], pts[i], thick, color, glow)
    if (closed) this.bar(pts[pts.length - 1], pts[0], thick, color, glow)
  }
  /** Flat ground from x0 to x1, following the hill. Not moved by the frame. */
  ground(x0: number, x1: number, z0: number, z1: number, lift: number, color: string) {
    this.c.set(color)
    const n = Math.max(1, x0 < -60 ? Math.ceil((x1 - x0) / 2) : 1)
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n
      for (const z of [z0, z1]) {
        this.pos.push(x, hill(x) + lift, z)
        this.nor.push(0, 127, 0, 0)
        this.col.push(this.c.r * 65535, this.c.g * 65535, this.c.b * 65535, 65535)
        this.glow.push(0)
      }
      if (i) { const k = this.pos.length / 3 - 4; this.idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    }
  }
  /** A flat colored band between two edges with the same number of points. */
  band(a: V3[], b: V3[], color: string, glow: number) {
    const g = new THREE.BufferGeometry()
    const pos: number[] = []
    const idx: number[] = []
    a.forEach((p, i) => { pos.push(...p, ...b[i]); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k) } })
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    this.add(g, new THREE.Matrix4(), color, glow)
    g.dispose()
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.nor), 4, true))
    g.setAttribute('color', new THREE.BufferAttribute(new Uint16Array(this.col), 4, true))
    g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(this.glow), 1))
    const Index = this.pos.length / 3 > 65535 ? Uint32Array : Uint16Array
    g.setIndex(new THREE.BufferAttribute(new Index(this.idx), 1))
    return g
  }
}

/** Flat pictures cut from one shared sheet, or tiled from one small pattern, all in a single mesh. */
export class Quads {
  private pos: number[] = []
  private uv: number[] = []
  private col: number[] = []
  private idx: number[] = []
  private v = new THREE.Vector3()
  private c = new THREE.Color()
  frame: Frame
  constructor(frame = new Frame()) { this.frame = frame }
  /** `u` is the piece of the picture: left, bottom, right, top. */
  put(w: number, h: number, at: V3, u: [number, number, number, number], color = '#ffffff', ry = 0) {
    const k = this.pos.length / 3
    const m = this.frame.m.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(...at))
    this.c.set(color)
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      this.v.set((x - 0.5) * w, (y - 0.5) * h, 0).applyMatrix4(m)
      this.pos.push(this.v.x, this.v.y, this.v.z)
      this.uv.push(x ? u[2] : u[0], y ? u[3] : u[1])
      this.col.push(this.c.r, this.c.g, this.c.b)
    }
    this.idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    return g
  }
}
