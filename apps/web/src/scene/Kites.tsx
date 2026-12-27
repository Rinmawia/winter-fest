import { useFrame } from '@react-three/fiber'
import { KITE_FLY, type KiteDesign, kiteAt, kiteDesign, kiteUp } from '@winter-fest/shared'
import { useMemo } from 'react'
import * as THREE from 'three'
import { OUTLINES, REACH, drawKite } from '../lib/kiteArt.ts'
import { fromKite, kiteHand, kites, stepMyKite } from '../lib/kite.ts'
import { type Ent, ents, me, serverNow } from '../lib/runtime.ts'
import { get } from '../lib/store.ts'

/** Most kites drawn at once, one draw call each. All the strings are one more, and all the tails another. */
const MOST = 40
const SCALE = 1.4
/** Pieces of a string, and of a tail. */
const STRING = 14
const TAIL = 16
const TAIL_STEP = 0.24

const shapes = new Map<string, THREE.BufferGeometry>()
/** Two flat halves that lean back from the stick in the middle, so the light falls differently on them. */
function shapeOf(shape: KiteDesign['shape']) {
  let g = shapes.get(shape)
  if (!g) {
    const pos: number[] = []
    const uv: number[] = []
    const put = (x: number, y: number) => { pos.push(x, y, -0.2 * Math.abs(x)); uv.push((x / REACH + 1) / 2, (y / REACH + 1) / 2) }
    const half = OUTLINES[shape]
    for (const s of [1, -1]) for (let i = 1; i < half.length; i++) {
      const [a, b] = s > 0 ? [half[i], half[i - 1]] : [half[i - 1], half[i]]
      put(0, 0)
      put(a[0] * s, a[1])
      put(b[0] * s, b[1])
    }
    g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.computeVertexNormals()
    shapes.set(shape, g)
  }
  return g
}
interface Model { design: KiteDesign; geometry: THREE.BufferGeometry; material: THREE.MeshLambertMaterial; colors: THREE.Color[]; used: number }
const models = new Map<string, Model>()
/** A player's kite. The ones not seen for longest make room, since each has a small picture of its own. */
export function kiteModel(tag: string): Model {
  let m = models.get(tag)
  if (!m) {
    const design = kiteDesign(tag)
    const map = new THREE.CanvasTexture(drawKite(design))
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    m = {
      design, geometry: shapeOf(design.shape), colors: design.colors.map((c) => new THREE.Color(c)), used: 0,
      // Thin cloth with the sky behind it: it glows a little, and is still seen at night
      material: new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.3, side: THREE.DoubleSide }),
    }
    models.set(tag, m)
    if (models.size > MOST * 2) {
      const [old, gone] = [...models].reduce((a, b) => (b[1].used < a[1].used && b[0] !== tag ? b : a))
      gone.material.map!.dispose()
      gone.material.dispose()
      models.delete(old)
    }
  }
  m.used = performance.now()
  return m
}

const hand = new THREE.Vector3()
const p = new THREE.Vector3()
const q = new THREE.Vector3()
const side = new THREE.Vector3()
const calm = matchMedia('(prefers-reduced-motion: reduce)')

/** Everybody's kites over the peak, with their strings and tails. */
export function Kites() {
  const { group, bodies, lines, tails } = useMemo(() => {
    const group = new THREE.Group()
    const bodies = Array.from({ length: MOST }, () => {
      const m = new THREE.Mesh()
      m.visible = false
      m.raycast = () => {}
      group.add(m)
      return m
    })
    const buffer = (n: number, colors: boolean) => {
      const g = new THREE.BufferGeometry()
      for (const name of colors ? ['position', 'color'] : ['position']) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
      g.setDrawRange(0, 0)
      return g
    }
    const lines = new THREE.LineSegments(buffer(MOST * STRING * 2, false), new THREE.LineBasicMaterial({ color: '#f4f2ec', transparent: true, opacity: 0.65, depthWrite: false }))
    const tails = new THREE.Mesh(buffer(MOST * TAIL * 12, true), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))
    for (const o of [lines, tails]) { o.frustumCulled = false; o.raycast = () => {}; group.add(o) }
    return { group, bodies, lines, tails }
  }, [])
  useFrame((_, dt) => {
    stepMyKite()
    const { players, blocked } = get()
    const now = serverNow()
    let n = 0
    let l = 0
    let v = 0
    const line = lines.geometry.attributes.position as THREE.BufferAttribute
    const tp = tails.geometry.attributes.position as THREE.BufferAttribute
    const tc = tails.geometry.attributes.color as THREE.BufferAttribute
    const fly = (e: Ent) => {
      const info = players[e.id]
      const up = kiteUp(info) && !blocked.includes(e.id)
      let k = kites.get(e.id)
      if (!up && !k) return
      if (!k) kites.set(e.id, (k = { at: new THREE.Vector3(), roll: 0, out: 0 }))
      k.out = up ? Math.min(1, k.out + (dt * 1000) / KITE_FLY.upMs) : k.out - (dt * 1000) / KITE_FLY.downMs
      if (!info || k.out <= 0) return void kites.delete(e.id)
      const ease = 1 - (1 - k.out) ** 2
      const way = kiteAt(info.tag, now, ease)
      kiteHand(e, info, hand)
      k.at.set(hand.x + way.x, hand.y + way.y, hand.z + way.z)
      k.roll = way.roll
      if (n >= MOST) return
      const m = kiteModel(info.tag)
      // From the kite itself one sees only the string going down, and no other kite flies right into the picture
      const mine = e === me && fromKite()
      const from = !mine && fromKite() ? kites.get(me.id) : undefined
      const clear = from ? THREE.MathUtils.smoothstep(from.at.distanceTo(k.at), 5, 8) : 1
      if (!clear) return
      const size = SCALE * (0.35 + 0.65 * ease) * clear
      const b = bodies[n++]
      b.visible = !mine
      b.geometry = m.geometry
      b.material = m.material
      b.position.copy(k.at)
      b.scale.setScalar(size)
      b.lookAt(hand)
      // A kite leans back into the wind instead of facing its string squarely
      b.rotateX(-0.25)
      b.rotateZ(way.roll)
      b.updateMatrixWorld()
      // The string hangs through a little
      const sag = 0.05 * p.copy(k.at).sub(hand).length()
      const point = (i: number) => { const u = i / STRING; return q.lerpVectors(hand, k!.at, mine ? u * 0.97 : u).setY(q.y - sag * 4 * u * (1 - u)) }
      for (let i = 0; i < STRING; i++) { point(i); line.setXYZ(l++, q.x, q.y, q.z); point(i + 1); line.setXYZ(l++, q.x, q.y, q.z) }
      if (mine) return
      // The tail streams away with the wind and swings, wider towards its end
      p.set(0, m.design.shape === 'delta' ? -0.72 : -1, 0).applyMatrix4(b.matrixWorld)
      const t = (now % 86_400_000) / 1000
      const bend = (i: number, out: THREE.Vector3) => {
        const d = i * TAIL_STEP * size
        return out.set(p.x + d * 0.62, p.y - d * 0.74 + Math.sin(t * 2.6 - i * 0.5) * 0.012 * i, p.z + Math.sin(t * 3.4 - i * 0.62) * 0.035 * i)
      }
      const every = Math.max(2, Math.round(TAIL / m.design.bows))
      const quad = (a: THREE.Vector3, b2: THREE.Vector3, wa: number, wb: number, c: THREE.Color) => {
        const put = (o: THREE.Vector3, w: number) => { tp.setXYZ(v, o.x + side.x * w, o.y + side.y * w, o.z + side.z * w); tc.setXYZ(v++, c.r, c.g, c.b) }
        put(a, -wa); put(a, wa); put(b2, wb)
        put(a, -wa); put(b2, wb); put(b2, -wb)
      }
      const a = new THREE.Vector3()
      const c = new THREE.Vector3()
      for (let i = 0; i < TAIL; i++) {
        bend(i, a)
        bend(i + 1, c)
        const w = i * 0.55 + t * 1.7
        side.set(Math.cos(w) * 0.35, 0.3, Math.sin(w) * 0.35 + 0.75).normalize()
        const color = m.colors[i % 3]
        quad(a, c, 0.035 * size, 0.035 * size, m.colors[3])
        // A bow: broad at both ends and tied in the middle, drawn as one leaning leaf
        if (i % every === 1) quad(a, c, 0.17 * size, 0.05 * size, color)
      }
    }
    fly(me)
    for (const e of ents.values()) fly(e)
    for (const id of kites.keys()) if (id !== me.id && !ents.has(id)) kites.delete(id)
    for (let i = n; i < MOST; i++) bodies[i].visible = false
    lines.geometry.setDrawRange(0, l)
    tails.geometry.setDrawRange(0, v)
    lines.visible = l > 0
    tails.visible = v > 0
    if (l) line.needsUpdate = true
    if (v) tp.needsUpdate = tc.needsUpdate = true
    // Before the camera, which may be on one of them, and after everybody has moved
  }, -2.5)
  return <primitive object={group} />
}
/** How much the picture from the kite rocks. */
export const rock = () => (calm.matches ? 0 : 0.3)
