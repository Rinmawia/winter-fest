import { useFrame } from '@react-three/fiber'
import { Anim, SPELL, type SpellId, groundAt } from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { soundAt } from '../lib/audio.ts'
import { castFx, spellTarget, spellWait } from '../lib/magic.ts'
import { type Ent, ents, me, quake } from '../lib/runtime.ts'
import { get, useStore } from '../lib/store.ts'
import { GFX } from '../lib/gfx.ts'
import { emit } from './Pets.tsx'
import { Bake, Ball, Box, Cone, Cyl } from './prims.tsx'

/** What the legend skins do to the world around them: the Phung's steps, Khuavang's lights and flowers, and Lalruanga's magic. */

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

// ---- What each legend is up to, per player ----

interface Track { x: number; z: number; step: number; walked: number; anim: number; since: number; dots: number }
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

function phung(e: Ent, t: Track, moved: number, thin: boolean) {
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

function khuavang(e: Ent, t: Track, moved: number, dt: number) {
  t.dots += dt * 7
  while (t.dots > 1) {
    t.dots--
    const a = Math.random() * 6.3
    const r = 0.45 + Math.random() * 0.45
    emit(e.pos.x + Math.cos(a) * r, e.pos.y + 0.15 + Math.random() * 1.6, e.pos.z + Math.sin(a) * r, -Math.sin(a) * 0.3, 0.12 + Math.random() * 0.25, Math.cos(a) * 0.3, pick(SPIRIT), 1.6 + Math.random(), 0.09 + Math.random() * 0.1, 0.05, 0.25)
  }
  if (!AFOOT.has(e.anim)) return
  t.walked += moved
  if (t.walked < 0.9) return
  t.walked = 0
  const x = e.pos.x + rnd(0.45)
  const z = e.pos.z + rnd(0.45)
  plant(flowers, x, groundAt(x, z, e.pos.y + 0.1), z, 0.8 + Math.random() * 0.5, 5200)
}

function lalruanga(e: Ent, t: Track, dt: number, now: number) {
  const age = (now - t.since) / 1000
  const [sin, cos] = [Math.sin(e.ry), Math.cos(e.ry)]
  t.dots += dt * (e.anim === Anim.fly ? 34 : e.anim === Anim.conjure ? 46 : e.anim === Anim.float ? 14 : 3)
  while (t.dots > 1) {
    t.dots--
    const life = 0.7 + Math.random() * 0.7
    if (e.anim === Anim.fly) emit(e.pos.x - sin * 0.5 + rnd(0.3), e.pos.y + 0.6 + rnd(0.25), e.pos.z - cos * 0.5 + rnd(0.3), -sin * 1.2, -0.3, -cos * 1.2, pick(MAGIC), life, 0.12 + Math.random() * 0.16, 0, 0.3)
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

/** Runs once a frame, right after everybody has moved (see Simulation in Players.tsx). */
export function stepLegends(dt: number) {
  const { players, quality, near, spelled, blocked, phone } = get()
  const now = performance.now()
  // Low keeps the steps, the spells and nothing that only sparkles
  const thin = GFX[quality].lite
  quake.k = phone === 'booth' ? 0 : quake.k * Math.exp(-7 * dt)
  for (const e of [me, ...near.map((id) => ents.get(id))]) {
    const legend = e && players[e.id]?.look.legend
    if (!e || !legend || !e.obj?.visible && e !== me || spelled[e.id] || blocked.includes(e.id)) continue
    let t = tracks.get(e.id)
    if (!t) tracks.set(e.id, (t = { x: e.pos.x, z: e.pos.z, step: 0, walked: 0, anim: -1, since: now, dots: 0 }))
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
    else if (legend === 'khuavang') khuavang(e, t, moved > 3 ? 0 : moved, dt)
    else if (legend === 'lalruanga') lalruanga(e, t, dt, now)
  }
  if (tracks.size > 60) for (const id of tracks.keys()) if (id !== me.id && !near.includes(id)) tracks.delete(id)

  for (const f of castFx.splice(0)) {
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

/** The flowers, and the ring under whoever a spell would hit while you choose one. */
export function Magic() {
  const [petals, stems, caps, stalks] = useMemo(() => [many(FLOWER, glowing, FLOWERS), many(STEM, plain, FLOWERS), many(CAP, glowing, SHROOMS), many(STALK, plain, SHROOMS)], [])
  const choosing = useStore((s) => s.spells)
  useFrame(() => {
    const now = performance.now()
    grow(flowers, petals, stems, now)
    grow(shrooms, caps, stalks, now)
  })
  return <>{[petals, stems, caps, stalks].map((m, i) => <primitive key={i} object={m} dispose={null} />)}{choosing && <Aim />}</>
}
function Aim() {
  const ref = useRef<THREE.Group>(null)
  const who = useRef<Ent | null>(null)
  const next = useRef(0)
  useFrame(({ clock }) => {
    if (clock.elapsedTime > next.current) { next.current = clock.elapsedTime + 0.15; who.current = spellWait() > 0 ? null : spellTarget() }
    const g = ref.current!
    const e = who.current
    g.visible = !!e
    if (!e) return
    g.position.set(e.pos.x, e.pos.y + 0.06, e.pos.z)
    g.rotation.y = clock.elapsedTime * 1.5
    g.scale.setScalar(1 + 0.05 * Math.sin(clock.elapsedTime * 6))
  })
  return (
    <group ref={ref} visible={false}>
      <mesh rotation-x={-Math.PI / 2} raycast={() => null}><ringGeometry args={[0.62, 0.72, 40]} /><meshBasicMaterial color="#6ff5cf" transparent opacity={0.9} depthWrite={false} toneMapped={false} /></mesh>
      <mesh rotation-x={-Math.PI / 2} raycast={() => null}><ringGeometry args={[0.8, 0.86, 6]} /><meshBasicMaterial color="#8f7bff" transparent opacity={0.9} depthWrite={false} toneMapped={false} /></mesh>
    </group>
  )
}

// ---- What a player has been turned into ----

/** How high a name floats over each. */
export const CREATURE_TOP: Record<SpellId, number> = { rock: 1.15, frog: 0.95, rat: 0.75, tree: 2.5, bloom: 2 }
const Eyes = ({ x, y, z, s = 0.13 }: { x: number; y: number; z: number; s?: number }) => (
  <>{[1, -1].map((k) => <group key={k}><Ball s={[s, s, s * 0.7]} at={[x * k, y, z]} c="#ffffff" /><Ball s={[s * 0.55, s * 0.6, s * 0.4]} at={[x * k * 0.94, y, z + s * 0.26]} c="#16181d" /></group>)}</>
)
const SHAPES: Record<Exclude<SpellId, 'bloom'>, React.ReactNode> = {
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
  if (as === 'bloom') return null
  return <group ref={ref} userData={WHOLE}><Bake k={`spell-${as}`}>{SHAPES[as]}</Bake></group>
}
