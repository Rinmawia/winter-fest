import { useFrame } from '@react-three/fiber'
import { AURA_R, Anim, POWERS, SPELL, type SpellId, bowRing, groundAt, sizeOf, tallOf } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ears, setMaster, soundAt } from '../lib/audio.ts'
import { type PowerMsg, aim, auras, castFx, force, spellTargets } from '../lib/magic.ts'
import { type Ent, ents, me, quake } from '../lib/runtime.ts'
import { outOfShot } from '../lib/pod.ts'
import { get, set, uiBusy, useStore } from '../lib/store.ts'
import { GFX } from '../lib/gfx.ts'
import { emit } from './Pets.tsx'
import { Bake, Ball, Box, Cone, Cyl } from './prims.tsx'

/** What the legend skins do to the world around them: the Phung's steps, Khuavang's lights and flowers, Lalruanga's magic, and how every power looks. */

const MAGIC = ['#6ff5cf', '#8f7bff', '#ffd166'] as const
const SPIRIT = ['#dffcf0', '#8df0cf', '#ffe9a8'] as const
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
const rnd = (k = 1) => (Math.random() - 0.5) * 2 * k
const AFOOT: ReadonlySet<number> = new Set([Anim.walk, Anim.run])

// ---- Flowers that open, stay a while and close again ----

const FLOWERS = 90
const SHROOMS = 30
interface Bud { x: number; y: number; z: number; ry: number; size: number; born: number; ms: number }
interface Patch { buds: (Bud | undefined)[]; head: number; tint: THREE.Color[]; fresh: boolean }
const flowers: Patch = { buds: new Array(FLOWERS), head: 0, tint: [], fresh: false }
const shrooms: Patch = { buds: new Array(SHROOMS), head: 0, tint: [], fresh: false }
const PETALS = ['#ff9ed8', '#c79bff', '#fff3b8', '#9be8ff', '#ffffff'].map((c) => new THREE.Color(c))
const CAPS = ['#6ff5cf', '#8f9bff', '#ff8fd0'].map((c) => new THREE.Color(c))
function plant(p: Patch, x: number, y: number, z: number, size: number, ms: number, wait = 0) {
  const i = p.head
  p.head = (i + 1) % p.buds.length
  p.buds[i] = { x, y, z, ry: Math.random() * 6.3, size, born: performance.now() + wait, ms }
  p.tint[i] = pick(p === flowers ? PETALS : CAPS)
  p.fresh = true
}

const painted = (g: THREE.BufferGeometry, hex: string) => {
  const c = new THREE.Color(hex)
  const out = g.toNonIndexed()
  out.deleteAttribute('uv')
  out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3))
  return out
}
const FLOWER = mergeGeometries([
  ...[0, 1, 2, 3, 4].map((i) => painted(new THREE.SphereGeometry(0.5, 6, 4).scale(0.13, 0.035, 0.085).translate(0.075, 0, 0).rotateZ(0.35).rotateY((i / 5) * Math.PI * 2).translate(0, 0.2, 0), '#ffffff')),
  painted(new THREE.SphereGeometry(0.035, 6, 4).translate(0, 0.215, 0), '#ffcf4d'),
])
const STEM = mergeGeometries([
  painted(new THREE.CylinderGeometry(0.009, 0.012, 0.2, 4, 1, true).translate(0, 0.1, 0), '#4fae74'),
  ...[1, -1].map((k) => painted(new THREE.SphereGeometry(0.5, 5, 3).scale(0.16, 0.02, 0.06).translate(0.075 * k, 0.05, 0).rotateZ(0.4 * k), '#6fd08f')),
])
const CAP = painted(new THREE.SphereGeometry(0.16, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.85, 1).translate(0, 0.24, 0), '#ffffff')
const STALK = painted(new THREE.CylinderGeometry(0.035, 0.05, 0.26, 6, 1, true).translate(0, 0.13, 0), '#fff6e4')
const glowing = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
const plain = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => {
  const mesh = new THREE.InstancedMesh(g, m, n)
  mesh.count = 0
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  return mesh
}
const m4 = new THREE.Matrix4()
const at = new THREE.Vector3()
const turn = new THREE.Quaternion()
const big = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
function grow(p: Patch, top: THREE.InstancedMesh, foot: THREE.InstancedMesh, now: number) {
  let alive = false
  for (let i = 0; i < p.buds.length; i++) {
    const b = p.buds[i]
    const u = b ? (now - b.born) / b.ms : 1
    if (u >= 1) p.buds[i] = undefined
    else alive = true
    // Springs open a little past its size, and shuts gently
    const age = b ? now - b.born : 0
    const k = Math.min(1, age / 420)
    const open = !b || u <= 0 || u >= 1 ? 0 : k * (1 + 1.1 * (1 - k) * k * 2) * Math.min(1, (b.ms - age) / 700)
    m4.compose(b ? at.set(b.x, b.y, b.z) : at.set(0, -50, 0), turn.setFromAxisAngle(UP, b?.ry ?? 0), big.setScalar(Math.max(0, open) * (b?.size ?? 0)))
    top.setMatrixAt(i, m4)
    foot.setMatrixAt(i, m4)
    if (p.fresh) top.setColorAt(i, p.tint[i] ?? PETALS[0])
  }
  top.count = foot.count = alive ? p.buds.length : 0
  top.instanceMatrix.needsUpdate = foot.instanceMatrix.needsUpdate = alive
  if (p.fresh && top.instanceColor) top.instanceColor.needsUpdate = true
  p.fresh = false
}

// ---- Rings that run over the ground, pools of light on it, and columns of light ----

interface Wave { x: number; y: number; z: number; from: number; to: number; born: number; ms: number; c: string }
const waves: (Wave | undefined)[] = new Array(14)
let waveHead = 0
/** A ring from one radius to another. Inwards when `to` is the smaller. */
function wave(x: number, y: number, z: number, from: number, to: number, ms: number, c: string, wait = 0) {
  waves[waveHead] = { x, y: groundAt(x, z, y + 0.3) + 0.07, z, from, to, born: performance.now() + wait, ms, c }
  waveHead = (waveHead + 1) % waves.length
}
/** What glows this frame: filled again every frame by stepLegends. `up` makes it a column instead of a pool on the ground. */
interface Glow { x: number; y: number; z: number; r: number; c: string; a: number; up?: number }
const glows: Glow[] = []
const VERT = 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'
const light = (frag: string) => new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color() }, a: { value: 1 }, t: { value: 0 } }, vertexShader: VERT, fragmentShader: `uniform vec3 c; uniform float a, t; varying vec2 at; void main() { ${frag} }`, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false })
// A soft pool with a brighter rim and slow rays turning in it
const poolMat = () => light('vec2 p = at * 2. - 1.; float d = length(p); if (d > 1.) discard; float g = atan(p.y, p.x); float rim = smoothstep(.8, .95, d) * (1. - smoothstep(.95, 1., d)); float ray = .75 + .25 * sin(g * 9. + t * 1.4) * sin(g * 5. - t); gl_FragColor = vec4(c, a * ((1. - d) * .75 * ray + rim * .7));')
// Tongues of light climbing a column, gone at the top
const columnMat = () => light('float g = at.x * 6.2832; float flame = .5 + .5 * sin(g * 6. + sin(at.y * 7. - t * 6.) * 1.3) * sin(g * 3. - t * 1.7); float k = pow(1. - at.y, 1.6) * smoothstep(0., .06, at.y); gl_FragColor = vec4(c, a * k * (.35 + .65 * flame));')
const waveMat = () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
const POOL = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
const COLUMN = new THREE.CylinderGeometry(1, 0.8, 1, 36, 1, true).translate(0, 0.5, 0)
const RING = new THREE.RingGeometry(0.9, 1, 56).rotateX(-Math.PI / 2)
const FX = 10
function Lights() {
  const group = useMemo(() => {
    const g = new THREE.Group()
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => { const m = new THREE.Mesh(geo, mat); m.visible = false; m.frustumCulled = false; m.raycast = () => {}; m.renderOrder = 3; g.add(m); return m }
    return { g, pools: Array.from({ length: FX }, () => add(POOL, poolMat())), columns: Array.from({ length: FX }, () => add(COLUMN, columnMat())), rings: Array.from({ length: waves.length }, () => add(RING, waveMat())) }
  }, [])
  useEffect(() => () => group.g.children.forEach((m) => ((m as THREE.Mesh).material as THREE.Material).dispose()), [group])
  useFrame(({ clock }) => {
    const now = performance.now()
    let [p, c] = [0, 0]
    for (const m of [...group.pools, ...group.columns]) m.visible = false
    for (const l of glows) {
      const m = l.up ? group.columns[c++] : group.pools[p++]
      if (!m) continue
      m.visible = l.a > 0.01
      m.position.set(l.x, l.y + (l.up ? 0 : 0.05), l.z)
      m.scale.set(l.r, l.up ?? 1, l.r)
      const u = (m.material as THREE.ShaderMaterial).uniforms
      u.c.value.set(l.c)
      u.a.value = l.a
      u.t.value = clock.elapsedTime
    }
    group.rings.forEach((m, i) => {
      const w = waves[i]
      const k = w ? (now - w.born) / w.ms : 1
      if (k >= 1) waves[i] = undefined
      m.visible = !!w && k >= 0 && k < 1
      if (!w || !m.visible) return
      m.position.set(w.x, w.y, w.z)
      m.scale.setScalar(Math.max(0.01, w.from + (w.to - w.from) * (1 - (1 - k) ** 2)))
      const mat = m.material as THREE.MeshBasicMaterial
      mat.color.set(w.c)
      mat.opacity = 0.9 * (w.to > w.from ? 1 - k : Math.sin(k * Math.PI))
    })
  })
  return <primitive object={group.g} dispose={null} />
}

// ---- The two ribbons of light behind Lalruanga in flight, winding round each other ----

const BANDS = 3
const LINKS = 46
interface Band { id: string; at: number; pts: { x: number; y: number; z: number; sx: number; sz: number; born: number }[] }
const bands: Band[] = []
const BAND_MS = 1500
function ribbon(e: Ent, now: number) {
  let b = bands.find((q) => q.id === e.id)
  if (!b) { if (bands.length >= BANDS) return; bands.push((b = { id: e.id, at: 0, pts: [] })) }
  if (now - b.at < BAND_MS / LINKS) return
  const q = { x: e.pos.x - Math.sin(e.ry) * 0.7, y: e.pos.y + 0.72, z: e.pos.z - Math.cos(e.ry) * 0.7, sx: Math.cos(e.ry), sz: -Math.sin(e.ry), born: now }
  // A slow frame leaves a gap, filled in so the ribbon still winds smoothly
  const was = b.pts[0]
  const n = was && now - was.born < 500 ? Math.max(1, Math.round((now - was.born) / (BAND_MS / LINKS))) : 1
  for (let i = 1; i <= n; i++) {
    const k = i / n
    const mix = (key: keyof typeof q) => (was && i < n ? was[key] + (q[key] - was[key]) * k : q[key])
    b.pts.unshift({ x: mix('x'), y: mix('y'), z: mix('z'), sx: mix('sx'), sz: mix('sz'), born: mix('born') })
  }
  b.at = now
  if (b.pts.length > LINKS) b.pts.length = LINKS
}
const bandMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, toneMapped: false })
const HUES = MAGIC.map((c) => new THREE.Color(c))
const hue = new THREE.Color()
function Ribbons() {
  const meshes = useMemo(() => Array.from({ length: BANDS * 2 }, () => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LINKS * 6), 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(LINKS * 6), 3).setUsage(THREE.DynamicDrawUsage))
    g.setIndex(Array.from({ length: LINKS - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat())
    const m = new THREE.Mesh(g, bandMat)
    m.frustumCulled = false
    m.visible = false
    m.raycast = () => {}
    m.renderOrder = 3
    return m
  }), [])
  useEffect(() => () => meshes.forEach((m) => m.geometry.dispose()), [meshes])
  useFrame(() => {
    const now = performance.now()
    for (let i = bands.length - 1; i >= 0; i--) {
      const b = bands[i]
      while (b.pts.length && now - b.pts[b.pts.length - 1].born > BAND_MS) b.pts.pop()
      if (!b.pts.length) bands.splice(i, 1)
    }
    meshes.forEach((m, n) => {
      const b = bands[n >> 1]
      m.visible = !!b && b.pts.length > 2
      if (!m.visible) return
      const pos = m.geometry.attributes.position as THREE.BufferAttribute
      const col = m.geometry.attributes.color as THREE.BufferAttribute
      const half = n % 2 ? Math.PI : 0
      for (let i = 0; i < LINKS; i++) {
        const q = b.pts[Math.min(i, b.pts.length - 1)]
        const k = Math.min(1, (now - q.born) / BAND_MS)
        const wind = q.born / 230 + half
        const out = 0.12 + 0.5 * k
        const [x, y, z] = [q.x + q.sx * Math.cos(wind) * out, q.y + Math.sin(wind) * out, q.z + q.sz * Math.cos(wind) * out]
        const w = 0.13 * Math.min(1, k * 8 + 0.2) * (1 - k)
        pos.setXYZ(i * 2, x, y + w, z)
        pos.setXYZ(i * 2 + 1, x, y - w, z)
        // Mint into violet into gold, fading out. Added light, so black is nothing
        const h = k * 2.4 + (half ? 1 : 0)
        hue.copy(HUES[Math.floor(h) % 3]).lerp(HUES[(Math.floor(h) + 1) % 3], h % 1).multiplyScalar((1 - k) * 0.7)
        col.setXYZ(i * 2, hue.r, hue.g, hue.b)
        col.setXYZ(i * 2 + 1, hue.r, hue.g, hue.b)
      }
      pos.needsUpdate = col.needsUpdate = true
    })
  })
  return <>{meshes.map((m, i) => <primitive key={i} object={m} dispose={null} />)}</>
}

// ---- What each legend is up to, per player ----

interface Track { x: number; z: number; step: number; walked: number; anim: number; since: number; dots: number; /** The highest point of a jump under way. */ top: number | null }
const tracks = new Map<string, Track>()
/** How far one heavy step of a Phung reaches, in metres, and how far away it is felt. */
const STRIDE = 1.75
const FELT = 14

function poof(x: number, y: number, z: number, n = 34) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.3
    const v = 0.8 + Math.random() * 1.8
    emit(x + Math.cos(a) * 0.3, y + Math.random() * 1.5, z + Math.sin(a) * 0.3, Math.cos(a) * v, 0.3 + Math.random() * 1.2, Math.sin(a) * v, pick(MAGIC), 0.6 + Math.random() * 0.7, 0.22 + Math.random() * 0.3, 0.2, 0.3)
  }
}
/** Where the right hand is while casting or conjuring, near enough for sparks. */
const handOf = (e: Ent, side = -1) => at.set(e.pos.x + Math.sin(e.ry) * 0.55 + Math.cos(e.ry) * 0.24 * side, e.pos.y + 1.3, e.pos.z + Math.cos(e.ry) * 0.55 - Math.sin(e.ry) * 0.24 * side)

/** A great weight coming down: the ground jumps for everyone near, and a ring of dust runs out. `k` is 1 for a plain jump. */
function thud(e: Ent, k: number, thin: boolean) {
  const { x, y, z } = e.pos
  soundAt('stomp', x, y, z, Math.min(1.4, 0.8 * k))
  const d = Math.hypot(x - me.pos.x, z - me.pos.z)
  const near = Math.max(0, 1 - d / (FELT * 1.7))
  if (me.pos.y - y < 2) quake.long = Math.max(quake.long, (e === me ? 1.7 : 3.4 * near) * k)
  if (e !== me && d < 8 && Math.abs(me.pos.y - y) < 0.6 && !uiBusy()) force.kick = 1.6 + 2.4 * near * k
  wave(x, y, z, 0.6, 7 * k, 700, '#c9cfde')
  wave(x, y, z, 0.3, 4.2 * k, 520, '#8d93a8', 90)
  for (const o of ents.values()) if (o !== e && o.obj && o.anim !== Anim.seat && Math.hypot(o.pos.x - x, o.pos.z - z) < 9) o.pose.land = performance.now()
  if (!thin) for (let i = 0; i < 46; i++) { const a = Math.random() * 6.3; const v = 2.5 + Math.random() * 3.5; emit(x + Math.cos(a) * 0.5, y + 0.08, z + Math.sin(a) * 0.5, Math.cos(a) * v, 0.5 + Math.random() * 1.8, Math.sin(a) * v, i % 3 ? '#5b6070' : '#3c4152', 0.7 + Math.random() * 0.5, 0.34 + Math.random() * 0.25, -1.6) }
}

function phung(e: Ent, t: Track, moved: number, thin: boolean) {
  if (e.anim === Anim.jump) t.top = Math.max(t.top ?? e.pos.y, e.pos.y)
  else if (t.top !== null) {
    const drop = t.top - e.pos.y
    t.top = null
    if (drop > 0.35 && drop < 40 && e.anim !== Anim.seat) thud(e, Math.min(1.7, 0.85 + drop * 0.14), thin)
  }
  e.pose.stride = (e.pose.stride ?? 0) + (moved / STRIDE)
  const step = Math.floor(e.pose.stride)
  if (step === t.step) return
  t.step = step
  if (!AFOOT.has(e.anim)) return
  const run = e.anim === Anim.run ? 1.3 : 1
  soundAt('step', e.pos.x, e.pos.y, e.pos.z, run)
  if (!thin) for (let i = 0; i < 9; i++) { const a = Math.random() * 6.3; emit(e.pos.x + Math.cos(a) * 0.3, e.pos.y + 0.06, e.pos.z + Math.sin(a) * 0.3, Math.cos(a) * 1.7, 0.35 + Math.random() * 0.4, Math.sin(a) * 1.7, '#8d93a8', 0.55, 0.26, -0.5) }
  // Your own steps are felt less, or a walk across the fest would be hard on the eyes
  const near = Math.max(0, 1 - Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) / FELT)
  if (me.pos.y - e.pos.y < 1.5) quake.k = Math.max(quake.k, (e === me ? 0.35 : near) * run)
  for (const o of [me, ...ents.values()]) if (o !== e && o.obj && o.anim !== Anim.seat && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 6) o.pose.land = performance.now()
}

function khuavang(e: Ent, t: Track, moved: number, dt: number, now: number) {
  // Three wisps circle it, each drawing a thread of light
  t.dots += dt * 48
  while (t.dots > 1) {
    t.dots--
    const k = Math.floor(Math.random() * 4)
    if (k < 3) {
      const a = now / (620 + k * 90) + k * 2.1
      const r = 0.5 + 0.1 * Math.sin(now / 700 + k)
      emit(e.pos.x + Math.cos(a) * r, e.pos.y + 0.42 + 0.3 * Math.sin(now / 540 + k * 2), e.pos.z + Math.sin(a) * r, 0, 0.03, 0, SPIRIT[k], 0.55, 0.12)
    } else {
      const a = Math.random() * 6.3
      const r = 0.25 + Math.random() * 0.8
      emit(e.pos.x + Math.cos(a) * r, e.pos.y + 0.05 + Math.random() * 0.7, e.pos.z + Math.sin(a) * r, -Math.sin(a) * 0.25, 0.15 + Math.random() * 0.3, Math.cos(a) * 0.25, pick(SPIRIT), 1.5 + Math.random(), 0.05 + Math.random() * 0.09, 0.05, 0.25)
    }
  }
  if (!AFOOT.has(e.anim)) return
  t.walked += moved
  if (t.walked < 0.55) return
  t.walked = 0
  const x = e.pos.x + rnd(0.4)
  const z = e.pos.z + rnd(0.4)
  plant(Math.random() < 0.15 ? shrooms : flowers, x, groundAt(x, z, e.pos.y + 0.1), z, 0.6 + Math.random() * 0.5, 5200)
}

function lalruanga(e: Ent, t: Track, dt: number, now: number) {
  const age = (now - t.since) / 1000
  const [sin, cos] = [Math.sin(e.ry), Math.cos(e.ry)]
  if (e.anim === Anim.fly) ribbon(e, now)
  t.dots += dt * (e.anim === Anim.fly ? 130 : e.anim === Anim.conjure ? 46 : e.anim === Anim.float ? 14 : 3)
  while (t.dots > 1) {
    t.dots--
    const life = 0.7 + Math.random() * 0.7
    if (e.anim === Anim.fly) {
      const back = 0.4 + Math.random() * 0.9
      const [x, y, z] = [e.pos.x - sin * back, e.pos.y + 0.75, e.pos.z - cos * back]
      const kind = Math.random()
      // A cloud of soft light, small hard sparks in it, and gold dust that sinks over the crowd
      if (kind < 0.35) emit(x + rnd(0.3), y + rnd(0.3), z + rnd(0.3), -sin * 1.5 + rnd(0.3), rnd(0.25), -cos * 1.5 + rnd(0.3), pick(MAGIC), life * 1.2, 0.28 + Math.random() * 0.34, 0, 0.35)
      else if (kind < 0.7) emit(x + rnd(0.45), y + rnd(0.4), z + rnd(0.45), rnd(0.5), rnd(0.5), rnd(0.5), '#fff8dc', 0.8 + Math.random() * 1.1, 0.1 + Math.random() * 0.12, 0, 0.6)
      else emit(x + rnd(0.5), y + rnd(0.3), z + rnd(0.5), rnd(0.25), -0.15, rnd(0.25), Math.random() < 0.6 ? '#ffd166' : '#ff9ed8', 1.7 + Math.random() * 1.2, 0.13 + Math.random() * 0.14, -0.55, 0.5)
    }
    else if (e.anim === Anim.conjure) {
      // Three lights circle between the hands and climb
      const k = Math.floor(Math.random() * 3)
      const a = now / 260 + (k * Math.PI * 2) / 3
      const r = 0.55 + 0.25 * Math.sin(now / 500)
      emit(e.pos.x + Math.cos(a) * r, e.pos.y + 1.25 + 0.35 * Math.sin(now / 400 + k * 2), e.pos.z + Math.sin(a) * r, rnd(0.15), 0.25, rnd(0.15), MAGIC[k], life * 0.8, 0.26, 0.1)
    } else {
      const a = Math.random() * 6.3
      emit(e.pos.x + Math.cos(a) * 0.5, e.pos.y + (e.anim === Anim.float ? 0.1 : 0.3) + Math.random() * 0.9, e.pos.z + Math.sin(a) * 0.5, rnd(0.1), 0.25, rnd(0.1), pick(MAGIC), life + 0.4, 0.09 + Math.random() * 0.08, 0.05, 0.2)
    }
  }
  if (e.anim === Anim.horn) {
    // The notes leave the horn as rings of light
    const wave = Math.floor((age - 0.35) / 0.42)
    if (wave >= 0 && wave !== t.step && age < 3.8) {
      t.step = wave
      const [x, y, z] = [e.pos.x + sin * 0.6, e.pos.y + 1.75, e.pos.z + cos * 0.6]
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; emit(x, y, z, sin * 1.6 + Math.cos(a) * 1.1 * cos, 0.35 + Math.sin(a) * 1.1, cos * 1.6 - Math.cos(a) * 1.1 * sin, MAGIC[wave % 3], 1.3, 0.15) }
    }
  }
}

/** Light winding up under whoever hangs in the air. */
function lifted(e: Ent, dt: number, now: number) {
  const floor = groundAt(e.pos.x, e.pos.z, e.pos.y)
  const up = e.pos.y - floor
  glows.push({ x: e.pos.x, y: floor, z: e.pos.z, r: 1.5, c: '#8f7bff', a: 0.8 }, { x: e.pos.x, y: floor, z: e.pos.z, r: 0.85, c: '#6ff5cf', a: 0.55, up: Math.max(0.1, up + 1.2) })
  if (Math.random() > dt * 40) return
  const a = now / 130
  for (const k of [0, Math.PI]) emit(e.pos.x + Math.cos(a + k) * 0.8, floor + 0.1, e.pos.z + Math.sin(a + k) * 0.8, -Math.sin(a + k) * 1.4, 1.6, Math.cos(a + k) * 1.4, pick(MAGIC), 1.5, 0.2, 0.1)
}

/** What each power looks and sounds like as it goes off. A skin with a power of its own adds its entry here. */
const POWER_LOOK: Partial<Record<PowerMsg['as'], (m: PowerMsg, thin: boolean) => void>> = {
  phung: ({ p: [x, y, z], by }, thin) => {
    soundAt('roar', x, y + 1.5, z)
    const near = Math.max(0, 1 - Math.hypot(x - me.pos.x, z - me.pos.z) / (POWERS.phung!.reach * 1.6))
    // The roar comes in blows, and each one is felt
    ;[0, 550, 1050, 1600].forEach((wait, i) => {
      setTimeout(() => { quake.long = Math.max(quake.long, (by === me.id ? 1.5 : 3.6 * near) * (1 - i * 0.12)) }, wait)
      wave(x, y, z, 0.8, POWERS.phung!.reach, 1500, i % 2 ? '#ff6a1f' : '#7a1a10', wait)
    })
    if (!thin) for (let i = 0; i < 70; i++) { const a = Math.random() * 6.3; const v = 3 + Math.random() * 6; emit(x + Math.cos(a) * 0.6, y + 0.1 + Math.random() * 1.8, z + Math.sin(a) * 0.6, Math.cos(a) * v, Math.random() * 1.4, Math.sin(a) * v, i % 4 ? '#2b2530' : '#ff6a1f', 0.9 + Math.random() * 0.7, 0.4 + Math.random() * 0.4, -0.4) }
  },
  lal: ({ p: [x, y, z], ids }) => {
    soundAt('gong', x, y + 1.3, z)
    const r = bowRing(ids.length)
    // Rings run in towards the chief, the way the people do
    for (let i = 0; i < 4; i++) wave(x, y, z, POWERS.lal!.reach, r * 0.6, 1300, i % 2 ? '#c22a2a' : '#ffd166', i * 420)
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; emit(x + Math.cos(a) * 9, y + 0.3, z + Math.sin(a) * 9, -Math.cos(a) * 4.2, 0.5, -Math.sin(a) * 4.2, i % 3 ? '#ffd166' : '#ff8a5c', 1.6, 0.24, 0) }
  },
  vanapa: ({ p: [x, y, z] }, thin) => {
    soundAt('hunter', x, y + 1.5, z)
    for (const [wait, c] of [[0, '#ffb14a'], [140, '#ff5a2a'], [320, '#fff0c0']] as const) wave(x, y, z, 0.4, POWERS.vanapa!.reach, 800, c, wait)
    quake.long = Math.max(quake.long, 0.9 * Math.max(0, 1 - Math.hypot(x - me.pos.x, z - me.pos.z) / 12))
    if (!thin) for (let i = 0; i < 60; i++) { const a = Math.random() * 6.3; const v = 4 + Math.random() * 6; emit(x + Math.cos(a) * 0.5, y + 0.3 + Math.random() * 1.3, z + Math.sin(a) * 0.5, Math.cos(a) * v, 0.6 + Math.random(), Math.sin(a) * v, i % 3 ? '#ffb14a' : '#ff5a2a', 0.6 + Math.random() * 0.4, 0.3, 0) }
  },
  khuavang: ({ p: [x, y, z], ms }, thin) => {
    soundAt('hush', x, y + 0.6, z)
    const reach = POWERS.khuavang!.reach
    for (let i = 0; i < 3; i++) wave(x, y, z, 0.3, reach, 2600, SPIRIT[i], i * 450)
    // The hillside opens round it, from the middle outwards
    for (let i = 0; i < 84; i++) {
      const a = i * 2.39996
      const r = 1 + (reach - 2) * Math.sqrt(i / 84) * (1 + rnd(0.06))
      const [fx, fz] = [x + Math.cos(a) * r, z + Math.sin(a) * r]
      plant(i % 4 === 1 ? shrooms : flowers, fx, groundAt(fx, fz, y + 0.3), fz, 1 + Math.random() * 1.2, ms - r * 120, r * 170)
    }
    if (!thin) for (let i = 0; i < 50; i++) { const a = Math.random() * 6.3; const r = Math.random() * reach; emit(x + Math.cos(a) * r, y + 3 + Math.random() * 2, z + Math.sin(a) * r, rnd(0.2), -0.35, rnd(0.2), pick(SPIRIT), 5 + Math.random() * 3, 0.16, 0, 0.4) }
  },
}
function powerFx(m: PowerMsg, thin: boolean) { POWER_LOOK[m.as]?.(m, thin) }

let heard = 1
/** Powers that last: the pasaltha's aura, and Khuavang's silence. */
function stepPowers(dt: number, now: number, thin: boolean) {
  for (const [id, until] of auras) {
    const e = id === me.id ? me : ents.get(id)
    if (!e || until < now) { if (e !== me || until < now) auras.delete(id); continue }
    if (outOfShot(id)) continue
    const a = Math.min(1, (until - now) / 700)
    glows.push({ x: e.pos.x, y: e.pos.y, z: e.pos.z, r: AURA_R, c: '#ff8a2a', a: 0.75 * a }, { x: e.pos.x, y: e.pos.y, z: e.pos.z, r: 0.95, c: '#ffb14a', a: 0.75 * a, up: 2.9 }, { x: e.pos.x, y: e.pos.y, z: e.pos.z, r: 0.7, c: '#ff4a1a', a: 0.6 * a, up: 2.1 })
    if (Math.floor(now / 900) !== Math.floor((now - dt * 1000) / 900)) wave(e.pos.x, e.pos.y, e.pos.z, 0.5, AURA_R + 0.4, 750, '#ffb14a')
    if (!thin && Math.random() < dt * 45) { const g = Math.random() * 6.3; emit(e.pos.x + Math.cos(g) * 0.8, e.pos.y + 0.1, e.pos.z + Math.sin(g) * 0.8, rnd(0.3), 1.8 + Math.random(), rnd(0.3), Math.random() < 0.5 ? '#ffd166' : '#ff6a2a', 0.9, 0.2, 0.4) }
  }
  const { hush, inHush, volume } = get()
  if (hush && now > hush.until) set({ hush: null })
  const inside = !!hush && now < hush.until && Math.hypot(me.pos.x - hush.x, me.pos.z - hush.z) < POWERS.khuavang!.reach
  if (inside !== inHush) set({ inHush: inside })
  if (hush) { const y = groundAt(hush.x, hush.z, 0.5); glows.push({ x: hush.x, y, z: hush.z, r: POWERS.khuavang!.reach, c: '#57c9b0', a: 0.45 * Math.min(1, (hush.until - now) / 900) }) }
  // The fest goes quiet around you, and comes back slowly
  ears.k += ((inside ? 0.12 : 1) - ears.k) * (1 - Math.exp(-(inside ? 2.2 : 1.4) * dt))
  if (Math.abs(ears.k - heard) > 0.02 || (!inside && ears.k > 0.99 && heard !== 1)) { heard = !inside && ears.k > 0.99 ? 1 : ears.k; ears.k = heard; setMaster(volume) }
}

/** Runs once a frame, right after everybody has moved (see Simulation in Players.tsx). */
export function stepLegends(dt: number) {
  const { players, quality, near, spelled, blocked, phone } = get()
  const now = performance.now()
  // Low keeps the steps, the spells and nothing that only sparkles
  const thin = GFX[quality].lite
  quake.k = phone === 'booth' ? 0 : quake.k * Math.exp(-7 * dt)
  quake.long = phone === 'booth' ? 0 : quake.long * Math.exp(-2.6 * dt)
  glows.length = 0
  stepPowers(dt, now, thin)
  for (const e of [me, ...near.map((id) => ents.get(id))]) {
    const legend = e && players[e.id]?.look.legend
    if (e && spelled[e.id] === 'lift' && !blocked.includes(e.id) && !outOfShot(e.id)) lifted(e, dt, now)
    if (!e || !legend || !e.obj?.visible && e !== me || spelled[e.id] || blocked.includes(e.id)) continue
    let t = tracks.get(e.id)
    if (!t) tracks.set(e.id, (t = { x: e.pos.x, z: e.pos.z, step: 0, walked: 0, anim: -1, since: now, dots: 0, top: null }))
    const moved = Math.hypot(e.pos.x - t.x, e.pos.z - t.z)
    t.x = e.pos.x
    t.z = e.pos.z
    if (t.anim !== e.anim) {
      t.anim = e.anim
      t.since = now
      if (e.anim === Anim.horn) { t.step = -1; soundAt('horn', e.pos.x, e.pos.y + 1.6, e.pos.z) }
    }
    // A teleport is not a stride
    if (legend === 'phung') phung(e, t, moved > 3 ? 0 : moved, thin)
    else if (thin) continue
    else if (legend === 'khuavang') glows.push({ x: e.pos.x, y: e.pos.y, z: e.pos.z, r: 1.25 + 0.1 * Math.sin(now / 600), c: '#7ff0cf', a: 0.5 })
    if (thin) continue
    if (legend === 'khuavang') khuavang(e, t, moved > 3 ? 0 : moved, dt, now)
    else if (legend === 'lalruanga') lalruanga(e, t, dt, now)
  }
  if (tracks.size > 60) for (const id of tracks.keys()) if (id !== me.id && !near.includes(id)) tracks.delete(id)

  for (const f of castFx.splice(0)) {
    if (outOfShot(f.kind === 'power' ? f.m.by : f.kind === 'cast' ? f.by : f.id)) continue
    if (f.kind === 'power') { powerFx(f.m, thin); continue }
    if (f.kind !== 'cast') {
      const e = f.id === me.id ? me : ents.get(f.id)
      if (!e || blocked.includes(f.id)) continue
      poof(e.pos.x, e.pos.y, e.pos.z)
      soundAt('poof', e.pos.x, e.pos.y + 1, e.pos.z)
      continue
    }
    const by = f.by === me.id ? me : ents.get(f.by)
    const e = f.to ? (f.to === me.id ? me : ents.get(f.to)) : undefined
    const end = e ? { x: e.pos.x, y: e.pos.y + 0.9, z: e.pos.z } : f.p
    if (!end) continue
    if (by) {
      const h = handOf(by)
      const [hx, hy, hz] = [h.x, h.y, h.z]
      soundAt('spell', hx, hy, hz)
      // A streak from the hand to where it lands
      for (let i = 0; i <= 26; i++) { const k = i / 26; emit(hx + (end.x - hx) * k + rnd(0.06), hy + (end.y - hy) * k + Math.sin(k * Math.PI) * 0.5 + rnd(0.06), hz + (end.z - hz) * k + rnd(0.06), rnd(0.2), 0.1, rnd(0.2), MAGIC[i % 3], 0.35 + k * 0.5, 0.24) }
    }
    poof(end.x, end.y - 0.8, end.z, e ? 40 : 24)
    soundAt('poof', end.x, end.y, end.z)
    if (f.p) for (let i = 0; i < 44; i++) {
      // Fuller in the middle, opening outwards
      const a = i * 2.39996
      const r = 0.42 * Math.sqrt(i) * (1 + rnd(0.08))
      const x = f.p.x + Math.cos(a) * r
      const z = f.p.z + Math.sin(a) * r
      plant(i % 5 === 2 ? shrooms : flowers, x, groundAt(x, z, f.p.y + 0.3), z, i % 5 === 2 ? 0.9 + Math.random() * 1.1 : 1.1 + Math.random() * 0.9, f.ms - r * 120, r * 130)
    }
  }
}

/** Everything here that is drawn: flowers, lights, ribbons, and the rings under whoever a spell in hand can be put on. */
export function Magic() {
  const [petals, stems, caps, stalks] = useMemo(() => [many(FLOWER, glowing, FLOWERS), many(STEM, plain, FLOWERS), many(CAP, glowing, SHROOMS), many(STALK, plain, SHROOMS)], [])
  const choosing = useStore((s) => !!s.wand)
  useFrame(() => {
    const now = performance.now()
    grow(flowers, petals, stems, now)
    grow(shrooms, caps, stalks, now)
  })
  return <>{[petals, stems, caps, stalks].map((m, i) => <primitive key={i} object={m} dispose={null} />)}<Lights /><Ribbons />{choosing && <Aim />}</>
}
const MARKS = 16
const spot = new THREE.Vector3()
/** A turning ring under everyone in reach, bright and bigger under the one the mouse is on. Also works out where they are on the screen, for the tap. */
function Aim() {
  const refs = useRef<(THREE.Group | null)[]>([])
  useEffect(() => () => { aim.spots = []; aim.over = null }, [])
  useFrame(({ clock, camera, size }) => {
    const list = spellTargets().slice(0, MARKS)
    const { players } = get()
    const el = document.querySelector('canvas')?.getBoundingClientRect()
    aim.spots = []
    list.forEach((e) => {
      const tall = 1.75 * sizeOf(tallOf(players[e.id]?.look))
      spot.set(e.pos.x, e.pos.y + tall / 2, e.pos.z).project(camera)
      if (spot.z > 1 || Math.abs(spot.x) > 1.1 || Math.abs(spot.y) > 1.2 || !el) return
      const far = camera.position.distanceTo(e.pos)
      const lens = 'fov' in camera ? Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360) : 1
      aim.spots.push({ id: e.id, x: el.left + ((spot.x + 1) / 2) * el.width, y: el.top + ((1 - spot.y) / 2) * el.height, r: ((tall / 2 / far / lens) * size.height) / 2 * (el.height / size.height) })
    })
    refs.current.forEach((g, i) => {
      if (!g) return
      const e = list[i]
      g.visible = !!e
      if (!e) return
      const on = aim.over === e.id
      g.position.set(e.pos.x, e.pos.y + 0.06, e.pos.z)
      g.rotation.y = clock.elapsedTime * (on ? 4 : 1.5)
      g.scale.setScalar((on ? 1.35 : 1) + 0.06 * Math.sin(clock.elapsedTime * 6 + i))
    })
  })
  return <>{Array.from({ length: MARKS }, (_, i) => (
    <group key={i} ref={(g) => { refs.current[i] = g }} visible={false}>
      <mesh rotation-x={-Math.PI / 2} raycast={() => null}><ringGeometry args={[0.62, 0.74, 40]} /><meshBasicMaterial color="#6ff5cf" transparent opacity={0.9} depthWrite={false} toneMapped={false} /></mesh>
      <mesh rotation-x={-Math.PI / 2} raycast={() => null}><ringGeometry args={[0.82, 0.9, 6]} /><meshBasicMaterial color="#b9a8ff" transparent opacity={0.9} depthWrite={false} toneMapped={false} /></mesh>
    </group>
  ))}</>
}

// ---- What a player has been turned into ----

/** How high a name floats over each. */
export const CREATURE_TOP: Record<SpellId, number> = { rock: 1.15, frog: 0.95, rat: 0.75, tree: 2.5, lift: 2, bloom: 2 }
const Eyes = ({ x, y, z, s = 0.13 }: { x: number; y: number; z: number; s?: number }) => (
  <>{[1, -1].map((k) => <group key={k}><Ball s={[s, s, s * 0.7]} at={[x * k, y, z]} c="#ffffff" /><Ball s={[s * 0.55, s * 0.6, s * 0.4]} at={[x * k * 0.94, y, z + s * 0.26]} c="#16181d" /></group>)}</>
)
const SHAPES: Record<Exclude<SpellId, 'lift' | 'bloom'>, React.ReactNode> = {
  rock: (
    <>
      <Ball s={[1.05, 0.86, 0.92]} at={[0, 0.38, 0]} rotation={[0.1, 0.3, 0.12]} c="#7d8694" />
      <Ball s={[0.62, 0.5, 0.6]} at={[0.36, 0.2, 0.12]} c="#6b7482" />
      <Ball s={[0.5, 0.42, 0.52]} at={[-0.4, 0.17, -0.06]} c="#8b94a1" />
      <Ball s={[0.78, 0.24, 0.66]} at={[0.02, 0.76, -0.03]} rotation={[0, 0.3, 0.1]} c="#f4f9ff" />
      <Ball s={[0.2, 0.1, 0.16]} at={[-0.3, 0.52, 0.3]} c="#5f9a68" />
      <Eyes x={0.14} y={0.48} z={0.42} />
    </>
  ),
  frog: (
    <>
      <Ball s={[0.62, 0.42, 0.66]} at={[0, 0.27, -0.03]} rotation-x={-0.25} c="#58b858" />
      <Ball s={[0.5, 0.3, 0.5]} at={[0, 0.2, 0.08]} c="#d9f0b4" />
      <Ball s={[0.54, 0.34, 0.42]} at={[0, 0.42, 0.2]} c="#63c763" />
      {[1, -1].map((k) => (
        <group key={k}>
          <Ball s={[0.19, 0.19, 0.19]} at={[0.15 * k, 0.6, 0.2]} c="#63c763" />
          <Ball s={[0.28, 0.26, 0.42]} at={[0.31 * k, 0.17, -0.13]} rotation-y={0.4 * k} c="#4aa64e" />
          <Ball s={[0.2, 0.06, 0.28]} at={[0.36 * k, 0.035, 0.08]} c="#3f9445" />
          <Cyl s={[0.09, 0.26, 0.09]} at={[0.2 * k, 0.13, 0.26]} rotation-z={0.2 * k} c="#58b858" />
          <Ball s={[0.16, 0.05, 0.16]} at={[0.22 * k, 0.03, 0.32]} c="#3f9445" />
        </group>
      ))}
      <Eyes x={0.15} y={0.63} z={0.27} s={0.14} />
      <Box s={[0.26, 0.015, 0.03]} at={[0, 0.36, 0.4]} c="#2e6e34" />
    </>
  ),
  rat: (
    <>
      <Ball s={[0.4, 0.36, 0.66]} at={[0, 0.22, -0.08]} c="#8d8791" />
      <Ball s={[0.3, 0.27, 0.36]} at={[0, 0.27, 0.32]} c="#99939d" />
      <Cone s={[0.17, 0.2, 0.15]} at={[0, 0.24, 0.52]} rotation-x={Math.PI / 2} c="#a8a2ab" />
      <Ball s={[0.065, 0.055, 0.055]} at={[0, 0.25, 0.62]} c="#ff9fb0" />
      {[1, -1].map((k) => (
        <group key={k}>
          <Ball s={[0.18, 0.18, 0.05]} at={[0.12 * k, 0.43, 0.24]} c="#8d8791" />
          <Ball s={[0.12, 0.12, 0.05]} at={[0.12 * k, 0.43, 0.26]} c="#f3b3bf" />
          <Ball s={[0.09, 0.06, 0.15]} at={[0.13 * k, 0.03, 0.2]} c="#f0b6bf" />
          <Ball s={[0.09, 0.06, 0.18]} at={[0.15 * k, 0.03, -0.2]} c="#f0b6bf" />
          <Cyl s={[0.008, 0.2, 0.008]} at={[0.13 * k, 0.24, 0.52]} rotation-z={1.35 * k} c="#f1eef3" />
        </group>
      ))}
      {[0, 1, 2, 3, 4].map((i) => <Cyl key={i} s={[0.055 - i * 0.008, 0.17, 0.055 - i * 0.008]} at={[Math.sin(i * 0.9) * 0.06, 0.14 + i * i * 0.012, -0.44 - i * 0.14]} rotation-x={Math.PI / 2 + i * 0.12} c="#e8a5b0" />)}
      <Eyes x={0.085} y={0.33} z={0.45} s={0.08} />
    </>
  ),
  tree: (
    <>
      <Cyl s={[0.3, 0.7, 0.3]} at={[0, 0.35, 0]} c="#7a5236" />
      {[[1.5, 0.95, 0.95], [1.2, 0.85, 1.42], [0.85, 0.75, 1.86]].map(([w, h, y], i) => (
        <group key={i}><Cone s={[w, h, w]} at={[0, y, 0]} c={['#256b4a', '#2c7a54', '#348a5f'][i]} /><Cone s={[w * 0.56, h * 0.52, w * 0.56]} at={[0, y + h * 0.27, 0]} c="#eef7ff" /></group>
      ))}
      <Ball s={[0.14, 0.14, 0.14]} at={[0, 2.28, 0]} c="#ffd166" glow={0.8} />
      <Eyes x={0.15} y={0.92} z={0.56} s={0.15} />
      <Ball s={[0.09, 0.08, 0.08]} at={[0, 0.8, 0.66]} c="#e5786b" />
    </>
  ),
}
const WHOLE = { whole: 1.2 }
/** Hops, scurries or stands there, following the player underneath. */
export function Creature({ as, ent }: { as: SpellId; ent: Ent }) {
  const ref = useRef<THREE.Group>(null)
  const was = useRef({ x: ent.pos.x, z: ent.pos.z, v: 0, born: performance.now() })
  useFrame(({ clock }, raw) => {
    const g = ref.current
    if (!g) return
    const w = was.current
    const dt = Math.max(0.001, raw)
    const t = clock.elapsedTime
    w.v += (Math.min(9, Math.hypot(ent.pos.x - w.x, ent.pos.z - w.z) / dt) - w.v) * (1 - Math.exp(-10 * dt))
    w.x = ent.pos.x
    w.z = ent.pos.z
    const age = performance.now() - w.born
    // Pops in, and swells a moment before it wears off
    const pop = Math.min(1, age / 200) * (1 + 0.25 * Math.max(0, 1 - Math.abs(age - 230) / 160)) * (age > SPELL.ms - 900 ? 1 + 0.06 * Math.sin(age / 28) : 1)
    const go = Math.min(1, w.v / 2)
    const hop = as === 'frog' ? Math.abs(Math.sin(t * 8)) * go : as === 'rat' ? Math.abs(Math.sin(t * 18)) * 0.12 * go : 0
    const breath = Math.sin(t * 2.6) * 0.02
    g.position.y = hop * 0.42
    g.rotation.set(as === 'frog' ? -Math.cos(t * 8) * Math.sign(Math.sin(t * 8)) * 0.3 * go : 0, 0, as === 'tree' ? Math.sin(t * 1.3) * 0.03 : as === 'rat' ? Math.sin(t * 18) * 0.06 * go : as === 'rock' ? Math.max(0, Math.sin(t * 0.9) - 0.93) * Math.sin(t * 40) : 0)
    g.scale.set(pop * (1 - breath), pop * (1 + breath + hop * 0.12), pop * (1 - breath))
  })
  if (as === 'bloom' || as === 'lift') return null
  return <group ref={ref} userData={WHOLE}><Bake k={`spell-${as}`}>{SHAPES[as]}</Bake></group>
}
