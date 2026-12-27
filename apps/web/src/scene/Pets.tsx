import { useFrame } from '@react-three/fiber'
import { Anim, DANCES, IN_TENT, LYING, TENTS, bedOf, groundAt, hill, inArena, inTent, PETS, RN, RN_LAP, RN_RISE, lapsTo, type PetId, type PetKind } from '@winter-fest/shared'
import { memo, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { spare } from './spareLamp.ts'
import { seat } from '../lib/fun.ts'
import type { Quality } from '../lib/gfx.ts'
import { outOfShot } from '../lib/pod.ts'
import { type Ent, ents, me } from '../lib/runtime.ts'
import { get, useStore } from '../lib/store.ts'
import { Zzz } from './Zzz.tsx'
import { Bake, Ball, Box, Cone, Cyl, blobs, glowDot } from './prims.tsx'

const shadeMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false })
blobs.add(shadeMat)

/** Everybody drawn in full brings their pets along. */
export function Pets() {
  const near = useStore((s) => s.near)
  const myId = useStore((s) => s.myId)
  const players = useStore((s) => s.players)
  const list = [myId, ...near].flatMap((id) => (players[id]?.pets ?? []).map((pet, i) => ({ id, pet, i })))
  return (
    <>
      {list.map((p) => <Pet key={`${p.id}.${p.pet}`} owner={p.id} pet={p.pet} slot={p.i} mine={p.id === myId} />)}
      <Dust />
    </>
  )
}

/** Behind the owner: left, right, further back, then two wider spots for a fourth and fifth pet. */
const SLOTS: [number, number][] = [[-0.85, -1.05], [0.85, -1.15], [0, -1.9], [-1.6, -1.8], [1.6, -1.9]]
/** Up in the air with Lalruanga they spread out at either wing, so the view ahead and the flying trail stay clear, the fifth overhead: across, back, up. */
const AIR: [number, number, number][] = [[-1.5, 0.5, 0.1], [1.5, 0.35, 0.4], [-2.4, -0.7, 0.75], [2.4, -0.8, 0.15], [0, 0.6, 2.2]]
/** Pets wait out Gel Blaster War, the rides and the river, and come back to the owner's side after. */
const RIDING: ReadonlySet<number> = new Set([Anim.seat, Anim.swing, Anim.slide, Anim.paddle, Anim.swim])
/** The owner is dancing or cheering: the pets bounce along. */
const PARTY: ReadonlySet<number> = new Set([...DANCES, Anim.cheer, Anim.wave])
const away = (o: Ent, mine: boolean) =>
  inArena(o.pos.z) || (mine && o.anim !== Anim.swim ? !!seat.on && seat.on.kind !== 'bench' && seat.on.kind !== 'bed' && seat.on.kind !== 'gym' : RIDING.has(o.anim))

/** Where a pet waits while its owner lies in a tent: outside, on the side without the firewood, those of a second owner further out. */
function byTent(o: Ent, slot: number) {
  for (const c of get().camps) {
    const { w, l, beds, r } = TENTS[c.size]
    if (Math.hypot(c.x - o.pos.x, c.z - o.pos.z) > r + 1) continue
    const bed = beds.findIndex((_, i) => { const b = bedOf(c, i); return Math.hypot(b.x - o.pos.x, b.z - o.pos.z) < 0.4 })
    if (bed < 0) continue
    const at = inTent(c, -(w + 0.6 + 0.7 * bed + (slot > 2 ? 0.45 : 0)), l - 0.3 - (slot % 3) * 0.75 - (slot > 2 ? 0.35 : 0))
    return { ...at, y: hill(at.x, at.z) }
  }
  return null
}

/** Beside a camping chair they sit down where whoever sits on it can see them. */
const BY_CHAIR: [number, number][] = [[-0.85, 0.35], [0.85, 0.3], [-0.95, -0.45], [0.95, -0.5], [0, -1.05]]
/** Out in the open, on either side of whoever lies there. */
const BY_LIE: [number, number][] = [[-1.05, -0.5], [1.05, -0.6], [-1.1, -1.35], [1.1, -1.45], [0, 0.75]]
const onChair = (o: Ent) => o.anim === Anim.sit && get().gear.some((g) => g.kind === 'campChair' && Math.hypot(g.x - o.pos.x, g.z - o.pos.z) < 0.4)
/** With an owner who lies down for this long, they fall asleep too. */
const DROWSY_MS = 120_000

// ---- Sparkles, snowflakes, leaves and wisps: one pool of soft dots shared by every pet and legend ----

const N = 2200
const dPos = new Float32Array(N * 3)
const dVel = new Float32Array(N * 3)
const dCol = new Float32Array(N * 3)
const dSize = new Float32Array(N)
const dLife = new Float32Array(N)
const dMax = new Float32Array(N).fill(1)
const dGrav = new Float32Array(N)
const dSway = new Float32Array(N)
const dAlpha = new Float32Array(N)
let dHead = 0
const tmp = new THREE.Color()
/** One dot: where, how fast, its color, how long it lives, how big, and how much it falls (negative) or rises. */
export function emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, c: string | THREE.Color, life: number, size: number, grav = 0, sway = 0) {
  const i = dHead
  dHead = (dHead + 1) % N
  dPos.set([x, y, z], i * 3)
  dVel.set([vx, vy, vz], i * 3)
  const k = typeof c === 'string' ? tmp.set(c) : c
  dCol.set([k.r, k.g, k.b], i * 3)
  dLife[i] = dMax[i] = life
  dSize[i] = size * 1.5
  dGrav[i] = grav
  dSway[i] = sway
}
const pivot = new THREE.Vector3()
const rnd = (k = 1) => (Math.random() - 0.5) * 2 * k

const dustMat = new THREE.ShaderMaterial({
  uniforms: { map: { value: glowDot }, scale: { value: 600 } },
  vertexShader: `
    attribute float size; attribute float alpha; attribute vec3 tint;
    varying float vA; varying vec3 vC;
    uniform float scale;
    void main() {
      vA = alpha; vC = tint;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = alpha > 0.0 ? size * scale / -mv.z : 0.0;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform sampler2D map; varying float vA; varying vec3 vC;
    void main() {
      vec4 t = texture2D(map, gl_PointCoord);
      gl_FragColor = vec4(vC * t.rgb * vA, t.a * vA);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
})

function Dust() {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(dPos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('tint', new THREE.BufferAttribute(dCol, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('size', new THREE.BufferAttribute(dSize, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('alpha', new THREE.BufferAttribute(dAlpha, 1).setUsage(THREE.DynamicDrawUsage))
    return g
  }, [])
  useFrame(({ size, camera, clock }, raw) => {
    const dt = Math.min(raw, 0.05)
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 50
    dustMat.uniforms.scale.value = size.height / (2 * Math.tan((fov * Math.PI) / 360))
    const t = clock.elapsedTime
    let live = 0
    const was = geo.drawRange.count
    for (let i = 0; i < N; i++) {
      if (dLife[i] <= 0) { dAlpha[i] = 0; continue }
      live++
      dLife[i] -= dt
      const j = i * 3
      dVel[j + 1] += dGrav[i] * dt
      const drag = 1 - Math.min(1, 1.6 * dt)
      dVel[j] *= drag
      dVel[j + 2] *= drag
      dPos[j] += (dVel[j] + Math.sin(t * 2.3 + i) * dSway[i]) * dt
      dPos[j + 1] += dVel[j + 1] * dt
      dPos[j + 2] += (dVel[j + 2] + Math.cos(t * 1.9 + i) * dSway[i]) * dt
      const u = dLife[i] / dMax[i]
      // Fades in fast, out slowly, and twinkles a little
      dAlpha[i] = Math.max(0, Math.min(1, (1 - u) * 8) * u * (0.75 + 0.25 * Math.sin(t * 13 + i * 7)))
    }
    // Nobody near has a paid pet: nothing to draw, nothing to send
    if (live || was) for (const k of ['position', 'tint', 'size', 'alpha']) (geo.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true
    geo.setDrawRange(0, live ? N : 0)
  })
  return <points geometry={geo} material={dustMat} frustumCulled={false} renderOrder={6} />
}

// ---- What each paid pet does on top of following you ----

type Trick = 'roll' | 'spin' | 'stretch' | 'pounce' | 'twirl' | 'prance' | 'loop' | 'breath' | 'rear'
/** Where the pet is this frame, for its effects. */
type Here = { x: number; y: number; z: number; fx: number; fz: number; v: number; t: number }
interface Fx {
  /** Halo color, and how big. */
  aura?: [string, number]
  /** How high the halo sits. */
  auraY?: number
  /** Dots a second standing still, and running. */
  rate: number
  run: number
  dot: (h: Here) => void
  tricks: Trick[]
}
const RAINBOW = ['#ff6bc8', '#b06bff', '#6d8bff', '#3fd3e6', '#4ff0b4', '#ffe08a']
const paws = (h: Here, k = 0.18) => [h.x + rnd(k), h.y + 0.04, h.z + rnd(k)] as const
const FX: Partial<Record<PetId, Fx>> = {
  corgi: { aura: ['#ffd27a', 1.1], auraY: 0.3, rate: 0.8, run: 9, tricks: ['spin', 'twirl'],
    dot: (h) => { const [x, y, z] = paws(h); emit(x, y, z, rnd(0.2), 0.5 + Math.random() * 0.4, rnd(0.2), Math.random() < 0.5 ? '#ffd27a' : '#fff4d6', 0.8, 0.09) } },
  blackcat: { aura: ['#7dffb0', 0.9], auraY: 0.35, rate: 2.5, run: 4, tricks: ['stretch', 'pounce'],
    dot: (h) => emit(h.x + rnd(0.2), h.y + 0.15 + Math.random() * 0.35, h.z + rnd(0.2), 0, 0.3, 0, Math.random() < 0.7 ? '#4dff9a' : '#c9ffe0', 1.5, 0.1, 0.05, 0.15) },
  penguin: { aura: ['#bfe8ff', 1], auraY: 0.3, rate: 0.8, run: 14, tricks: ['spin'],
    dot: (h) => h.v > 0.5
      ? emit(h.x - h.fx * 0.25 + rnd(0.12), h.y + 0.05, h.z - h.fz * 0.25 + rnd(0.12), -h.fx * 0.6 + rnd(0.5), 0.9 + Math.random() * 0.7, -h.fz * 0.6 + rnd(0.5), '#ffffff', 0.6, 0.08, -3.5)
      : emit(h.x + rnd(0.25), h.y + 0.6, h.z + rnd(0.25), 0, 0.2, 0, '#bfe8ff', 1, 0.07, 0, 0.1) },
  fox: { aura: ['#dfe9ff', 1], auraY: 0.35, rate: 0.8, run: 10, tricks: ['pounce', 'spin'],
    dot: (h) => { const [x, y, z] = paws(h, 0.2); emit(x, y, z, rnd(0.35), 0.6, rnd(0.35), h.v > 0.5 ? '#ffffff' : '#cfe0ff', 0.8, 0.12, -1.6) } },
  owl: { aura: ['#ffd98a', 1], auraY: 0, rate: 1.6, run: 4, tricks: ['spin'],
    dot: (h) => emit(h.x + rnd(0.3), h.y, h.z + rnd(0.3), 0, -0.1, 0, Math.random() < 0.5 ? '#ffd98a' : '#fff3cf', 1.6, 0.07, -0.35, 0.2) },
  panda: { aura: ['#ffb070', 1], auraY: 0.35, rate: 1, run: 2, tricks: ['twirl', 'stretch'],
    dot: (h) => emit(h.x + rnd(0.5), h.y + 1 + Math.random() * 0.3, h.z + rnd(0.5), 0, -0.1, 0, ['#e07a3a', '#ff9f43', '#c8542a', '#ffd166'][(Math.random() * 4) | 0], 2.2, 0.09, -0.25, 0.35) },
  reindeer: { aura: ['#ff5a4a', 1.3], auraY: 0.45, rate: 2.5, run: 14, tricks: ['prance', 'spin'],
    dot: (h) => { const [x, y, z] = paws(h, 0.22); emit(x, y, z, rnd(0.25), 0.7 + Math.random() * 0.6, rnd(0.25), Math.random() < 0.5 ? '#ff4a3a' : '#ffd166', 1, 0.09, -0.3) } },
  dragon: { aura: ['#5fd3ff', 1.6], auraY: 0, rate: 6, run: 16, tricks: ['loop', 'breath'],
    dot: (h) => emit(h.x + rnd(0.35), h.y - 0.05, h.z + rnd(0.35), -h.fx * h.v * 0.15, -0.15, -h.fz * h.v * 0.15, Math.random() < 0.6 ? '#ffffff' : '#9fe8ff', 2, 0.1, -0.35, 0.25) },
  unicorn: { aura: ['#b06bff', 1.5], auraY: 0.5, rate: 6, run: 18, tricks: ['rear', 'prance'],
    dot: (h) => emit(h.x + rnd(0.3) - h.fx * 0.3, h.y + 0.2 + Math.random() * 0.6, h.z + rnd(0.3) - h.fz * 0.3, rnd(0.15), 0.25, rnd(0.15), RAINBOW[(((h.t * 3) | 0) + ((Math.random() * 2) | 0)) % RAINBOW.length], 1.3, 0.1, 0, 0.1) },
}
const TRICK_S: Record<Trick, number> = { roll: 0.9, spin: 0.9, stretch: 1.6, pounce: 0.8, twirl: 1.1, prance: 1, loop: 1.2, breath: 1.4, rear: 1.4 }
/** Dots per second on each graphics setting. */
const DUST: Record<Quality, number> = { low: 0, mid: 0.5, high: 1, super: 1.4, ultra: 1.4 }
const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2)

/** The parts that move on their own: wings, tails, the light wings magic lends them, and front and back legs. */
type Parts = { tail?: THREE.Group; wl?: THREE.Group; wr?: THREE.Group; ml?: THREE.Group; mr?: THREE.Group; front?: THREE.Group; back?: THREE.Group }

/** In the air: how high the middle of the body is, which it rolls and loops around, and how far it leans into the wind. */
const MIDDLE: Partial<Record<PetId, number>> = { bunny: 0.2, duckling: 0.18, corgi: 0.24, penguin: 0.27, reindeer: 0.38, unicorn: 0.38, chick: 0, owl: 0, dragon: 0 }
const LEAN: Partial<Record<PetId, number>> = { penguin: 1.15, bunny: 0.35, duckling: 0.3, chick: 0.45, owl: 0.5 }
const AIR_TRICKS: Trick[] = ['loop', 'twirl', 'spin']
const MAGIC = ['#7dffcf', '#b9a4ff', '#ffe9a8']

const Pet = memo(function Pet({ owner, pet, slot, mine }: { owner: string; pet: PetId; slot: number; mine: boolean }) {
  const ref = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const aura = useRef<THREE.Sprite>(null)
  const nose = useRef<THREE.Sprite>(null)
  const shade = useRef<THREE.Mesh>(null)
  const parts = useRef<Parts>({})
  const kind = PETS[pet] as PetKind
  const fx = FX[pet]
  const quality = useStore((s) => s.quality)
  const st = useRef({ ready: false, v: 0, t: Math.random() * 10, tt: Math.random() * 10, acc: 0, next: 4 + Math.random() * 6, trick: null as Trick | null, at: 0, n: 0, air: false, up: 0, vy: 0, bank: 0, puff: 0, lay: 0, sat: 0, slept: 0, chair: false, look: 0 })
  const [shut, setShut] = useState(false)
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const o: Ent | undefined = mine ? me : ents.get(owner)
    const g = ref.current
    const S = st.current
    if (!o || away(o, mine) || outOfShot(owner)) {
      S.ready = false
      return void (g.visible = false)
    }
    g.visible = true
    // Lalruanga takes off and the pets go too, until the owner's feet are back near the ground
    const ground = o.pos.y > 0.6 ? groundAt(o.pos.x, o.pos.z, o.pos.y) : o.pos.y
    S.air = o.pos.y - ground > 0.6 && (S.air || o.anim === Anim.fly || o.anim === Anim.float)
    S.up += ((S.air ? 1 : 0) - S.up) * (1 - Math.exp(-4 * dt))
    const up = S.up
    const [ax, az, ay] = AIR[slot % AIR.length]
    const sx = THREE.MathUtils.lerp(SLOTS[slot % SLOTS.length][0], ax, up)
    const sz = THREE.MathUtils.lerp(SLOTS[slot % SLOTS.length][1], az, up)
    const c = Math.cos(o.ry)
    const s = Math.sin(o.ry)
    // Not every frame: whether that is a camping chair
    if (S.tt > S.look) { S.look = S.tt + 0.4; S.chair = onChair(o) }
    const spot = S.chair ? BY_CHAIR[slot % BY_CHAIR.length] : o.anim === Anim.lie || o.anim === Anim.point ? BY_LIE[slot % BY_LIE.length] : null
    const wait = IN_TENT.has(o.anim) ? byTent(o, slot) : spot ? { x: o.pos.x + c * spot[0] + s * spot[1], z: o.pos.z - s * spot[0] + c * spot[1], y: 0 } : null
    if (wait && spot) wait.y = groundAt(wait.x, wait.z, o.pos.y)
    const tx = wait ? wait.x : o.pos.x + c * sx + s * sz
    const tz = wait ? wait.z : o.pos.z - s * sx + c * sz
    const foot = wait ? wait.y : o.pos.y
    // They sit down with an owner who rests, and sleep once the owner does, or has been lying there for long
    const lying = LYING.has(o.anim)
    S.lay = lying ? S.lay || performance.now() : 0
    const settled = S.v < 0.3 && up < 0.05
    const tired = o.anim === Anim.doze || (lying && performance.now() - S.lay > DROWSY_MS)
    S.slept += ((tired && settled ? 1 : 0) - S.slept) * (1 - Math.exp(-2.5 * dt))
    S.sat += (((lying || S.chair) && settled && !tired ? 1 : 0) - S.sat) * (1 - Math.exp(-4 * dt))
    if (shut !== S.slept > 0.5) setShut(S.slept > 0.5)
    const ty = THREE.MathUtils.lerp(kind.fly ? (wait ? foot + 0.19 : foot + 1.75 + (slot % 3) * 0.25) : foot, o.pos.y + ay + (kind.fly ? 0.3 : 0), up)
    const p = g.position
    // The owner went over an end of Ramhlun North, and so do they
    const laps = tz < RN.z1 ? lapsTo(p.x, tx) : 0
    if (laps) { p.x += laps * RN_LAP; p.y -= laps * RN_RISE }
    const d = Math.hypot(tx - p.x, tz - p.z)
    if (!S.ready || d > 16) {
      p.set(tx, ty, tz)
      S.ready = true
    }
    // Catches up quickly when far behind, ambles when close
    const want = d < 0.25 ? 0 : Math.min(11 + 4 * up, d * (2.6 + 1.8 * up))
    S.v += (want - S.v) * (1 - Math.exp(-8 * dt))
    const was = g.rotation.y
    if (d > 0.01) {
      const k = Math.min(1, (S.v * dt) / d)
      p.x += (tx - p.x) * k
      p.z += (tz - p.z) * k
      if (S.v > 0.3) g.rotation.y += Math.atan2(Math.sin(Math.atan2(tx - p.x, tz - p.z) - g.rotation.y), Math.cos(Math.atan2(tx - p.x, tz - p.z) - g.rotation.y)) * (1 - Math.exp(-10 * dt))
      else g.rotation.y += Math.atan2(Math.sin(o.ry - g.rotation.y), Math.cos(o.ry - g.rotation.y)) * (1 - Math.exp(-3 * dt))
    }
    // Taking off one after the other, so they stream up behind their owner
    const rise = (ty - p.y) * (1 - Math.exp(-(6 - up * (2 + slot * 0.4)) * dt))
    p.y += rise
    if (dt > 0) {
      S.vy += (rise / dt - S.vy) * (1 - Math.exp(-6 * dt))
      const turn = Math.atan2(Math.sin(g.rotation.y - was), Math.cos(g.rotation.y - was)) / dt
      S.bank += (THREE.MathUtils.clamp(-turn * 0.28, -0.7, 0.7) - S.bank) * (1 - Math.exp(-5 * dt))
    }
    if (shade.current) {
      shade.current.position.y = (wait ? foot : ground) - p.y + 0.02 + (p.y - foot) * (1 - up)
      shade.current.scale.setScalar(1 - 0.45 * up)
    }
    S.t += dt * (2 + S.v * 1.6)
    S.tt += dt
    const t = S.t
    const b = body.current
    b.position.set(0, 0, 0)
    b.rotation.set(0, 0, 0)
    b.scale.set(1, 1, 1)
    if (kind.fly) {
      // Down on the ground they hold still
      const air = 1 - Math.max(S.sat, S.slept)
      b.position.y = Math.sin(t * 0.8) * 0.08 * air
      b.rotation.z = Math.sin(t * 0.5) * 0.1 * air
    } else if (pet === 'bunny') b.position.y = S.v > 0.4 ? Math.abs(Math.sin(t * 1.4)) * 0.22 : 0
    else if (pet === 'penguin' && S.v > 2.6) {
      // Belly slide when it has ground to make up
      b.rotation.x = 1.25
      b.position.y = 0.16
    } else {
      b.position.y = S.v > 0.4 ? Math.abs(Math.sin(t * 2)) * 0.04 : 0
      b.rotation.z = pet === 'penguin' || pet === 'duckling' ? Math.sin(t * 2) * 0.18 : 0
    }
    // Flying: stretched out into the wind when it moves, treading air when it hovers, leaning into every turn
    const mid = MIDDLE[pet] ?? 0.28
    const cruise = Math.min(1, S.v / 5) * up
    if (up > 0.01) {
      b.position.y = b.position.y * (1 - up) + Math.sin(S.tt * 2.1 + slot * 1.7) * 0.09 * up
      b.rotation.x = b.rotation.x * (1 - up) + (LEAN[pet] ?? 0.08) * cruise - THREE.MathUtils.clamp(S.vy * 0.22, -0.5, 0.6) * up
      b.rotation.z = b.rotation.z * (1 - up) + S.bank * up + Math.sin(S.tt * 1.3 + slot) * 0.09 * (up - cruise)
    }
    const party = PARTY.has(o.anim)
    if (party && S.v < 0.4 && !S.trick) b.position.y += Math.abs(Math.sin(S.tt * 6 + slot)) * (kind.fly ? 0.1 : 0.16)

    // Sitting: up at the front, the back down. Asleep: flat on the belly, breathing slowly
    const rest = Math.max(S.sat, S.slept)
    const leg = LEGS[pet]?.[3] ?? 0
    if (rest > 0.01) {
      const breath = Math.sin(S.tt * 1.5 + slot) * S.slept
      b.rotation.x += leg ? -0.42 * S.sat : 0
      b.rotation.z += leg ? 0.16 * S.slept : 0
      b.position.y += (leg ? -0.02 : 0) * S.sat - (leg ? leg * 0.85 : 0.02) * S.slept
      b.scale.set(1 + 0.04 * S.slept, 1 - 0.06 * S.slept + 0.025 * breath, 1)
    }

    // Wings and tails
    const P = parts.current
    if (P.tail) P.tail.rotation.y = (1 - 0.9 * S.slept) * (pet === 'corgi' ? Math.sin(S.tt * (party ? 22 : 14)) * 0.55 : Math.sin(S.tt * 2.6 + slot) * 0.3)
    if (P.wl && P.wr) {
      const flap = up > 0.3 ? Math.sin(S.tt * (cruise > 0.5 ? 12 : 8)) * 0.65 : pet === 'dragon' ? Math.sin(S.tt * (S.v > 0.5 ? 10 : 6)) * 0.55 : S.v > 0.5 || party ? Math.sin(S.tt * 14) * 0.6 : Math.sin(S.tt * 2) * 0.12
      P.wl.rotation.z = flap * (1 - rest) - 0.35 * rest
      P.wr.rotation.z = -flap * (1 - rest) + 0.35 * rest
    }
    if (P.ml && P.mr) {
      // Quick beats to climb and hover, long glides at speed
      const beat = 0.35 + Math.sin(S.tt * (9 - cruise * 3) + slot) * (0.62 - cruise * 0.22)
      P.ml.visible = P.mr.visible = up > 0.03
      P.ml.rotation.set(0, 0.35 * cruise, beat)
      P.mr.rotation.set(0, -0.35 * cruise, -beat)
      P.ml.scale.setScalar(Math.max(0.01, up))
      P.mr.scale.setScalar(Math.max(0.01, up))
    }
    if (P.front && P.back) {
      // A gallop on air that opens into a full stretch, and slow paddling on the spot
      const swing = Math.sin(S.tt * (4 + cruise * 5) + slot)
      P.front.rotation.x = up * (-1.05 * cruise + swing * (0.35 - 0.1 * cruise)) + 0.42 * S.sat - 1.45 * S.slept
      P.back.rotation.x = up * (1.15 * cruise - swing * (0.35 - 0.1 * cruise)) - 1.1 * S.sat + 1.45 * S.slept
    }

    const fwdX = Math.sin(g.rotation.y)
    const fwdZ = Math.cos(g.rotation.y)
    // Now and then, standing still, a little trick
    const tricks = S.air ? AIR_TRICKS : fx?.tricks
    if (tricks && !S.trick && rest < 0.05 && (S.air ? up > 0.9 : up < 0.05 && S.v < 0.2) && S.tt > S.next) {
      S.trick = S.air && S.v > 1.5 ? 'roll' : tricks[(S.n++ + slot) % tricks.length]
      S.at = S.tt
    }
    if (S.trick) {
      const u = (S.tt - S.at) / TRICK_S[S.trick]
      if (u >= 1 || (S.v > 1.5 && S.trick !== 'roll') || (S.trick === 'roll' && !S.air)) {
        S.trick = null
        S.next = S.tt + 6 + Math.random() * 7
      } else {
        const arc = Math.sin(u * Math.PI)
        switch (S.trick) {
          case 'roll': b.rotation.z += ease(u) * Math.PI * 2; break
          case 'spin': b.rotation.y = ease(u) * Math.PI * 2; break
          case 'twirl': b.rotation.y = ease(u) * Math.PI * 2; b.position.y += arc * 0.3; break
          case 'stretch': b.scale.set(1, 1 - 0.18 * arc, 1 + 0.22 * arc); b.rotation.x = 0.15 * arc; break
          case 'pounce': b.position.y += arc * 0.4; b.position.z += ease(u) * 0.35 - 0.35 * (u > 0.8 ? (u - 0.8) * 5 : 0); b.rotation.x = 0.4 * Math.sin(u * Math.PI * 2); break
          case 'prance': b.position.y += Math.abs(Math.sin(u * Math.PI * 3)) * 0.22; b.rotation.x = -0.15 * Math.sin(u * Math.PI * 6); break
          case 'loop': b.rotation.x = -ease(u) * Math.PI * 2; b.position.y += arc * 0.35; break
          case 'rear': b.rotation.x = -0.55 * arc; b.position.y += arc * 0.08; break
          case 'breath': b.rotation.x = -0.25 * arc; break
        }
        const m = DUST[quality]
        if (m && S.trick === 'breath' && u > 0.25 && u < 0.85) {
          for (let i = 0; i < 2 * m; i++) emit(p.x + fwdX * 0.4, p.y + b.position.y + 0.12, p.z + fwdZ * 0.4, fwdX * (2.4 + Math.random()) + rnd(0.5), rnd(0.3) + 0.1, fwdZ * (2.4 + Math.random()) + rnd(0.5), Math.random() < 0.5 ? '#bff4ff' : '#ffffff', 0.7, 0.14)
        }
        if (m && (S.trick === 'rear' || S.trick === 'twirl' || S.trick === 'loop') && Math.abs(u - 0.5) < dt / TRICK_S[S.trick]) {
          for (let i = 0; i < 24 * m; i++) {
            const a = Math.random() * Math.PI * 2
            emit(p.x, p.y + (kind.fly ? 0 : 0.45), p.z, Math.cos(a) * 1.4, 0.6 + Math.random(), Math.sin(a) * 1.4, pet === 'unicorn' ? RAINBOW[i % RAINBOW.length] : fx?.aura?.[0] ?? MAGIC[i % 3], 0.9, 0.1, -1)
          }
        }
      }
    }
    // In the air it turns about its own middle, not its feet
    if (mid && up > 0.01) {
      pivot.set(0, mid, 0).applyEuler(b.rotation)
      b.position.x -= pivot.x * up
      b.position.y += (mid - pivot.y) * up
      b.position.z -= pivot.z * up
    }
    const m = DUST[quality]
    if (m && up > 0.3) {
      S.puff += (4 + 18 * cruise) * m * dt
      while (S.puff >= 1) {
        S.puff -= 1
        emit(p.x - fwdX * 0.25 + rnd(0.16), p.y + mid + b.position.y + rnd(0.12), p.z - fwdZ * 0.25 + rnd(0.16), rnd(0.2), -0.15, rnd(0.2), MAGIC[(Math.random() * 3) | 0], 1.1, 0.1, -0.2, 0.12)
      }
    }
    if (!fx) return
    // Glow that breathes, a nose that blinks, and the pet's own dots
    const pulse = 0.85 + 0.15 * Math.sin(S.tt * 2.2 + slot)
    if (aura.current) {
      aura.current.position.set(b.position.x, b.position.y + (fx.auraY ?? 0.3), b.position.z)
      aura.current.material.opacity = (party ? 0.55 : 0.38) * pulse
    }
    if (nose.current) {
      const on = 0.6 + 0.4 * Math.abs(Math.sin(S.tt * 3))
      nose.current.material.opacity = on
      nose.current.scale.setScalar(0.34 * on + 0.1)
    }
    if (kind.special) {
      const far = Math.hypot(p.x - me.pos.x, p.z - me.pos.z)
      if (far < spare.petFar) {
        spare.petFar = far
        spare.pet = nose.current ? 2.5 * (0.6 + 0.4 * Math.abs(Math.sin(S.tt * 3))) : 2.5
        spare.petAt.set(p.x + fwdX * 0.3, p.y + 0.6, p.z + fwdZ * 0.3)
        spare.petColor.set(kind.c[1])
      }
    }
    if (m) {
      S.acc += (S.v > 0.5 ? fx.run : fx.rate) * (party ? 2 : 1) * m * dt
      const h: Here = { x: p.x, y: p.y + b.position.y, z: p.z, fx: fwdX, fz: fwdZ, v: S.v, t: S.tt }
      while (S.acc >= 1) { S.acc -= 1; fx.dot(h) }
    }
  })
  const reg = parts.current
  return (
    <group ref={ref}>
      {!kind.fly && <mesh ref={shade} rotation-x={-Math.PI / 2} position-y={0.02} material={shadeMat}><circleGeometry args={[0.28, 16]} /></mesh>}
      <group ref={body}>
        <Bake k={`pet.${pet}${shut ? '.shut' : ''}`}><Model pet={pet} shut={shut} /></Bake>
        <Moving pet={pet} reg={reg} />
        <Legs pet={pet} reg={reg} />
        <LightWings pet={pet} reg={reg} />
        {pet === 'reindeer' && <sprite ref={nose} position={[0, 0.62, 0.47]}><spriteMaterial map={glowDot} color="#ff3b3b" transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} /></sprite>}
      </group>
      <Zzz on={() => shut} size={0.6} y={kind.fly ? 0.3 : 0.6} />
      {fx?.aura && quality !== 'low' && <sprite ref={aura} scale={fx.aura[1]} raycast={() => null}><spriteMaterial map={glowDot} color={fx.aura[0]} transparent opacity={0.38} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} /></sprite>}
    </group>
  )
})

/** Turns its children around `at`, for a wagging tail or a flapping wing. */
function Pivot({ at, reg, k, children }: { at: [number, number, number]; reg: Parts; k: keyof Parts; children: React.ReactNode }) {
  return <group position={at} ref={(g) => { if (g) reg[k] = g }}><group position={[-at[0], -at[1], -at[2]]}>{children}</group></group>
}

/** Wings and tails, kept out of the baked model so they can move. */
function Moving({ pet, reg }: { pet: PetId; reg: Parts }) {
  const [a, b] = PETS[pet].c
  switch (pet) {
    case 'blackcat':
      return <Pivot at={[0, 0.3, -0.2]} reg={reg} k="tail">{tail([0, 0.3, -0.2], a, a, 3, 0.055, 0.14)}</Pivot>
    case 'corgi':
      return <Pivot at={[0, 0.3, -0.2]} reg={reg} k="tail"><Ball s={[0.11, 0.1, 0.1]} at={[0, 0.3, -0.24]} c={a} /></Pivot>
    case 'fox':
    case 'panda': {
      const panda = pet === 'panda'
      return <Pivot at={[0, 0.34, -0.2]} reg={reg} k="tail">{[0, 1, 2, 3].map((i) => <Ball key={`t${i}`} s={[0.16 - i * 0.01, 0.16 - i * 0.01, 0.17]} at={[0, 0.34 + i * 0.07, -0.26 - i * 0.11]} c={panda ? (i % 2 ? b : '#e07a3a') : i === 3 ? '#ffffff' : a} />)}</Pivot>
    }
    case 'unicorn':
      return <Pivot at={[0, 0.45, -0.24]} reg={reg} k="tail">{(['#ff6bc8', '#b06bff', '#6d8bff', '#4ff0b4'] as const).map((c, i) => <Ball key={`t${c}`} s={[0.08, 0.17, 0.08]} at={[0, 0.42 - i * 0.07, -0.28 - i * 0.035]} c={c} glow={0.8} />)}</Pivot>
    case 'owl':
      return <>{([1, -1] as const).map((s) => <Pivot key={s} at={[0.12 * s, 0.06, -0.02]} reg={reg} k={s > 0 ? 'wl' : 'wr'}><Ball s={[0.06, 0.2, 0.22]} at={[0.145 * s, -0.01, -0.02]} rotation-z={0.5 * s} c="#6a4a3a" /></Pivot>)}</>
    case 'dragon':
      return <>{([1, -1] as const).map((s) => <Pivot key={s} at={[0.09 * s, 0.08, 0]} reg={reg} k={s > 0 ? 'wl' : 'wr'}>
        <Box s={[0.3, 0.018, 0.2]} at={[0.22 * s, 0.1, -0.02]} rotation-z={0.5 * s} c={b} glow={0.6} />
        <Box s={[0.22, 0.016, 0.16]} at={[0.42 * s, 0.24, -0.06]} rotation-z={0.9 * s} c={b} glow={0.6} />
        <Cyl s={[0.025, 0.5, 0.025]} at={[0.3 * s, 0.17, 0.06]} rotation-z={-(Math.PI / 2 - 0.65) * s} c={a} glow={0.3} />
      </Pivot>)}</>
    default:
      return null
  }
}

/** Two eyes with a catch light each, so they read as alive from a few metres away. */
const eyes = (x: number, y: number, z: number, glow = 0, c = '#15131a', k = 1) => [1, -1].map((s) => (
  <group key={`e${s}`}>
    <Ball s={[0.06 * k, 0.07 * k, 0.035]} at={[x * s, y, z]} c={c} glow={glow} />
    <Ball s={[0.022 * k, 0.022 * k, 0.012]} at={[x * s + 0.012 * s * k, y + 0.017 * k, z + 0.017]} c="#ffffff" glow={1} />
  </group>
))
/** The same two eyes closed: a soft line each. */
const lids = (x: number, y: number, z: number, _glow = 0, _c = '', k = 1) => [1, -1].map((s) => <Ball key={`e${s}`} s={[0.07 * k, 0.014, 0.025]} at={[x * s, y - 0.01, z + 0.012]} rotation-z={0.15 * s} c="#2a2024" />)
const cheeks = (x: number, y: number, z: number) => [1, -1].map((s) => <Ball key={`c${s}`} s={[0.06, 0.035, 0.02]} at={[x * s, y, z]} c="#ff9fb4" />)
const whiskers = (x: number, y: number, z: number, c: string) => [1, -1].flatMap((s) => [0.12, -0.08].map((r) => <Box key={`w${s}${r}`} s={[0.13, 0.006, 0.006]} at={[x * s, y + r * 0.1, z]} rotation-z={r * s} c={c} />))
/** Four little legs with rounder paws: color, how far out, how far apart, how long, paw color. */
const LEGS: Partial<Record<PetId, [string, number, number, number, string]>> = {
  kitten: [PETS.kitten.c[0], 0.075, 0.12, 0.16, PETS.kitten.c[1]],
  blackcat: [PETS.blackcat.c[0], 0.075, 0.12, 0.16, '#3a3842'],
  puppy: [PETS.puppy.c[0], 0.085, 0.14, 0.16, PETS.puppy.c[1]],
  corgi: [PETS.corgi.c[0], 0.085, 0.14, 0.1, PETS.corgi.c[1]],
  fox: [PETS.fox.c[0], 0.08, 0.13, 0.17, PETS.fox.c[1]],
  panda: [PETS.panda.c[1], 0.08, 0.13, 0.17, PETS.panda.c[1]],
  reindeer: [PETS.reindeer.c[0], 0.08, 0.15, 0.24, '#3a2a20'],
  unicorn: [PETS.unicorn.c[0], 0.08, 0.15, 0.24, '#f2bf2f'],
}
/** The front pair and the back pair each swing from the hip, for flying. */
function Legs({ pet, reg }: { pet: PetId; reg: Parts }) {
  const l = LEGS[pet]
  if (!l) return null
  const [c, w, long, h, paw] = l
  return <>{([['front', 1], ['back', -1]] as const).map(([k, d]) => (
    <Pivot key={k} at={[0, h + 0.05, d * long]} reg={reg} k={k}>
      <Bake k={`pet.${pet}.${k}`}>{[1, -1].map((s) => (
        <group key={s}>
          <Cyl s={[0.075, h, 0.075]} at={[s * w, h / 2 + 0.02, d * long]} c={c} />
          <Ball s={[0.09, 0.05, 0.11]} at={[s * w, 0.025, d * long + 0.015]} c={paw} />
        </group>
      ))}</Bake>
    </Pivot>
  ))}</>
}

/** One wing of three long feathers of light, reaching out along +x and sweeping back, bright at the root. */
const wingGeo = (() => {
  const at: number[] = []
  const tint: number[] = []
  const root = new THREE.Color('#ffffff')
  for (const [k, [len, sweep, wide]] of ([[0.62, -0.1, 0.075], [0.5, -0.24, 0.07], [0.34, -0.32, 0.06]] as const).entries()) {
    const tip = new THREE.Color(MAGIC[k])
    const mid = root.clone().lerp(tip, 0.45)
    const [bx, bz] = [len * 0.55, sweep * 0.45]
    const lift = 0.07
    // Two halves folded along the quill, root to tip
    for (const side of [1, -1]) {
      at.push(0, 0, 0, bx, lift - 0.02, bz + side * wide, bx, lift, bz, bx, lift, bz, bx, lift - 0.02, bz + side * wide, len, 0.03, sweep)
      for (const c of [root, mid, mid, mid, mid, tip]) tint.push(c.r, c.g, c.b)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3))
  return g
})()
const wingMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false })
/** What Lalruanga's magic lends a pet that can't really fly. The owl and the dragon have their own. */
function LightWings({ pet, reg }: { pet: PetId; reg: Parts }) {
  if (pet === 'owl' || pet === 'dragon') return null
  const y = (MIDDLE[pet] ?? 0.28) + 0.07
  return <>{([1, -1] as const).map((s) => (
    <group key={s} visible={false} position={[0.09 * s, y, 0]} ref={(g) => { if (g) reg[s > 0 ? 'ml' : 'mr'] = g }}>
      <mesh geometry={wingGeo} material={wingMat} scale-x={s} raycast={() => null} dispose={null} />
    </group>
  ))}</>
}
/** A tail that curls up from `at`, in `n` pieces. */
const tail = (at: [number, number, number], c: string, tip: string, n = 3, w = 0.05, len = 0.13) => Array.from({ length: n }, (_, i) => {
  const a = -0.7 + i * 0.55
  return <Cyl key={`t${i}`} s={[w - i * 0.006, len, w - i * 0.006]} at={[at[0], at[1] + i * len * 0.75, at[2] - Math.max(0, 2 - i) * len * 0.35]} rotation-x={a} c={i === n - 1 ? tip : c} />
})

/** Each pet faces +z, about knee high, round and soft like the avatars. */
function Model({ pet, shut }: { pet: PetId; shut: boolean }) {
  const eye = shut ? lids : eyes
  const [a, b] = PETS[pet].c
  switch (pet) {
    case 'kitten':
    case 'blackcat': {
      const glow = pet === 'blackcat'
      const soft = glow ? '#3a3842' : b
      return (
        <>
          <Ball s={[0.25, 0.23, 0.38]} at={[0, 0.25, 0]} c={a} />
          <Ball s={[0.18, 0.17, 0.12]} at={[0, 0.3, 0.15]} c={soft} />
          <Ball s={[0.31, 0.27, 0.27]} at={[0, 0.47, 0.2]} c={a} />
          <Ball s={[0.14, 0.085, 0.075]} at={[0, 0.42, 0.32]} c={soft} />
          <Ball s={[0.035, 0.025, 0.02]} at={[0, 0.455, 0.355]} c="#ff8fa3" />
          {[1, -1].map((s) => <group key={s}>
            <Cone s={[0.11, 0.14, 0.07]} at={[0.09 * s, 0.63, 0.18]} rotation-z={-0.25 * s} c={a} />
            <Cone s={[0.06, 0.09, 0.03]} at={[0.088 * s, 0.615, 0.205]} rotation-z={-0.25 * s} c="#ffb3c3" />
          </group>)}
          {eye(0.066, 0.49, 0.325, glow ? 1 : 0, glow ? b : '#15131a')}
          {!glow && cheeks(0.105, 0.43, 0.3)}
          {whiskers(0.12, 0.43, 0.335, glow ? '#c8c8d0' : '#7a5a44')}
          {!glow && tail([0, 0.3, -0.2], a, b, 3, 0.055, 0.14)}
        </>
      )
    }
    case 'puppy':
    case 'corgi': {
      const short = pet === 'corgi'
      const h = short ? 0.1 : 0.16
      return (
        <>
          <Ball s={[0.29, 0.25, 0.46]} at={[0, h + 0.12, 0]} c={a} />
          <Ball s={[0.2, 0.17, 0.3]} at={[0, h + 0.09, 0.05]} c={b} />
          <Ball s={[0.3, 0.28, 0.28]} at={[0, h + 0.3, 0.22]} c={a} />
          <Ball s={[0.15, 0.11, 0.15]} at={[0, h + 0.25, 0.35]} c={b} />
          <Ball s={[0.06, 0.045, 0.035]} at={[0, h + 0.29, 0.425]} c="#15131a" />
          <Box s={[0.05, 0.012, 0.04]} at={[0, h + 0.19, 0.4]} rotation-x={0.4} c="#ff7a94" />
          {[1, -1].map((s) => short
            ? <group key={s}><Cone s={[0.12, 0.16, 0.07]} at={[0.09 * s, h + 0.48, 0.2]} rotation-z={-0.2 * s} c={a} /><Cone s={[0.07, 0.1, 0.03]} at={[0.088 * s, h + 0.465, 0.225]} rotation-z={-0.2 * s} c="#ffc9c9" /></group>
            : <Ball key={s} s={[0.08, 0.19, 0.12]} at={[0.15 * s, h + 0.27, 0.2]} rotation-z={0.25 * s} c="#8a5a3a" />)}
          {eye(0.068, h + 0.33, 0.345)}
          {cheeks(0.11, h + 0.26, 0.33)}
          {/* Collar and tag */}
          <Cyl s={[0.22, 0.04, 0.2]} at={[0, h + 0.18, 0.18]} rotation-x={0.3} c="#d63a3a" />
          <Ball s={[0.045, 0.045, 0.02]} at={[0, h + 0.14, 0.28]} c="#f2bf2f" glow={0.3} />
          {!short && tail([0, h + 0.17, -0.22], a, b, 3, 0.05, 0.11)}
        </>
      )
    }
    case 'bunny':
      return (
        <>
          <Ball s={[0.27, 0.27, 0.33]} at={[0, 0.17, 0]} c={a} />
          {[1, -1].map((s) => <Ball key={`f${s}`} s={[0.08, 0.06, 0.16]} at={[0.09 * s, 0.03, 0.06]} c={a} />)}
          <Ball s={[0.24, 0.22, 0.22]} at={[0, 0.34, 0.13]} c={a} />
          {[1, -1].map((s) => <group key={s}>
            <Ball s={[0.065, 0.26, 0.055]} at={[0.055 * s, 0.55, 0.09]} rotation-z={0.15 * s} rotation-x={-0.15} c={a} />
            <Ball s={[0.032, 0.18, 0.02]} at={[0.055 * s, 0.55, 0.115]} rotation-z={0.15 * s} rotation-x={-0.15} c={b} />
          </group>)}
          {eye(0.058, 0.37, 0.225)}
          {cheeks(0.085, 0.32, 0.22)}
          <Ball s={[0.04, 0.03, 0.03]} at={[0, 0.325, 0.24]} c={b} />
          {whiskers(0.1, 0.32, 0.235, '#b9b3a8')}
          <Ball s={[0.11, 0.11, 0.11]} at={[0, 0.19, -0.17]} c="#ffffff" />
        </>
      )
    case 'chick':
    case 'owl': {
      const owl = pet === 'owl'
      return (
        <>
          <Ball s={[0.27, 0.31, 0.27]} at={[0, 0, 0]} c={a} />
          <Ball s={[0.19, 0.21, 0.1]} at={[0, -0.03, 0.09]} c={b} />
          {owl && <Ball s={[0.21, 0.13, 0.06]} at={[0, 0.07, 0.11]} c="#f6ead2" />}
          {!owl && [1, -1].map((s) => <Ball key={s} s={[0.06, 0.2, 0.22]} at={[0.145 * s, -0.01, -0.02]} rotation-z={0.5 * s} c="#ffc94d" />)}
          {eye(0.055, 0.07, 0.135, 0, owl ? '#2a1c17' : '#15131a', owl ? 1.2 : 1)}
          {owl && [1, -1].map((s) => <Ball key={`r${s}`} s={[0.09, 0.09, 0.02]} at={[0.055 * s, 0.07, 0.128]} c="#ffd166" />)}
          <Cone s={[0.05, 0.08, 0.05]} at={[0, owl ? 0.02 : 0.0, 0.155]} rotation-x={Math.PI / 2 + 0.3} c="#ff9f43" />
          {!owl && cheeks(0.085, 0.02, 0.12)}
          {owl && [1, -1].map((s) => <Cone key={`t${s}`} s={[0.05, 0.1, 0.04]} at={[0.09 * s, 0.16, 0.01]} rotation-z={-0.35 * s} c={a} />)}
          {!owl && <Ball s={[0.05, 0.08, 0.04]} at={[0, 0.16, 0.02]} rotation-x={-0.3} c={a} />}
          {[1, -1].map((s) => <Box key={`f${s}`} s={[0.04, 0.02, 0.06]} at={[0.05 * s, -0.16, 0.04]} c="#ff9f43" />)}
        </>
      )
    }
    case 'duckling':
      return (
        <>
          <Ball s={[0.25, 0.21, 0.31]} at={[0, 0.15, 0]} c={a} />
          {[1, -1].map((s) => <Ball key={`w${s}`} s={[0.05, 0.12, 0.16]} at={[0.12 * s, 0.17, -0.02]} rotation-z={0.3 * s} c="#ffc94d" />)}
          <Cone s={[0.08, 0.1, 0.06]} at={[0, 0.2, -0.17]} rotation-x={-1.1} c={a} />
          <Ball s={[0.19, 0.19, 0.19]} at={[0, 0.32, 0.1]} c={a} />
          <Ball s={[0.05, 0.06, 0.04]} at={[0, 0.43, 0.08]} rotation-x={-0.3} c={a} />
          <Ball s={[0.11, 0.035, 0.1]} at={[0, 0.3, 0.2]} c={b} />
          <Ball s={[0.1, 0.025, 0.08]} at={[0, 0.28, 0.19]} c="#e8742b" />
          {eye(0.05, 0.35, 0.18)}
          {cheeks(0.075, 0.31, 0.17)}
          {[1, -1].map((s) => <Box key={s} s={[0.07, 0.02, 0.09]} at={[0.05 * s, 0.01, 0.03]} c={b} />)}
        </>
      )
    case 'penguin':
      return (
        <>
          <Ball s={[0.29, 0.43, 0.27]} at={[0, 0.25, 0]} c={a} />
          <Ball s={[0.21, 0.33, 0.13]} at={[0, 0.23, 0.08]} c={b} />
          <Ball s={[0.22, 0.2, 0.21]} at={[0, 0.5, 0.02]} c={a} />
          {[1, -1].map((s) => <Ball key={`p${s}`} s={[0.07, 0.08, 0.03]} at={[0.045 * s, 0.5, 0.11]} c={b} />)}
          {eye(0.045, 0.51, 0.12)}
          {cheeks(0.07, 0.47, 0.1)}
          <Cone s={[0.06, 0.09, 0.05]} at={[0, 0.47, 0.14]} rotation-x={Math.PI / 2} c="#ff9f43" />
          {[1, -1].map((s) => <Ball key={s} s={[0.045, 0.22, 0.11]} at={[0.155 * s, 0.27, 0]} rotation-z={0.3 * s} c={a} />)}
          {[1, -1].map((s) => <Box key={`f${s}`} s={[0.08, 0.025, 0.11]} at={[0.06 * s, 0.012, 0.05]} c="#ff9f43" />)}
          <Cyl s={[0.2, 0.035, 0.19]} at={[0, 0.4, 0.03]} c="#d63a3a" />
        </>
      )
    case 'fox':
    case 'panda': {
      const panda = pet === 'panda'
      const face = panda ? '#f6f4ee' : '#ffffff'
      return (
        <>
          <Ball s={[0.26, 0.22, 0.44]} at={[0, 0.27, 0]} c={a} />
          {!panda && <Ball s={[0.17, 0.15, 0.14]} at={[0, 0.3, 0.17]} c={face} />}
          <Ball s={[0.27, 0.24, 0.25]} at={[0, 0.46, 0.22]} c={a} />
          <Cone s={[0.12, 0.13, 0.14]} at={[0, 0.42, 0.37]} rotation-x={Math.PI / 2} c={face} />
          <Ball s={[0.045, 0.035, 0.03]} at={[0, 0.425, 0.44]} c="#15131a" />
          {panda && [1, -1].map((s) => <Ball key={`m${s}`} s={[0.07, 0.04, 0.03]} at={[0.065 * s, 0.53, 0.32]} c={face} />)}
          {[1, -1].map((s) => <group key={s}>
            <Cone s={[0.11, panda ? 0.1 : 0.16, 0.06]} at={[0.09 * s, panda ? 0.6 : 0.63, 0.2]} rotation-z={-0.2 * s} c={panda ? a : a} />
            <Cone s={[0.06, panda ? 0.06 : 0.1, 0.03]} at={[0.088 * s, panda ? 0.59 : 0.615, 0.222]} rotation-z={-0.2 * s} c={panda ? face : b} />
          </group>)}
          {eye(0.065, 0.48, 0.33)}
          {cheeks(0.1, 0.43, 0.31)}
        </>
      )
    }
    case 'reindeer':
      return (
        <>
          <Ball s={[0.29, 0.27, 0.47]} at={[0, 0.36, 0]} c={a} />
          <Ball s={[0.19, 0.18, 0.16]} at={[0, 0.4, 0.17]} c="#f6ead2" />
          <Cyl s={[0.11, 0.24, 0.11]} at={[0, 0.52, 0.19]} rotation-x={0.4} c={a} />
          <Ball s={[0.22, 0.21, 0.25]} at={[0, 0.64, 0.27]} c={a} />
          <Ball s={[0.14, 0.11, 0.12]} at={[0, 0.6, 0.38]} c="#c49a6c" />
          <Ball s={[0.075, 0.075, 0.075]} at={[0, 0.62, 0.445]} c={b} glow={1} />
          {eye(0.065, 0.68, 0.35)}
          {cheeks(0.09, 0.62, 0.35)}
          {[1, -1].map((s) => <group key={s}>
            <Ball s={[0.05, 0.1, 0.04]} at={[0.12 * s, 0.7, 0.24]} rotation-z={-0.9 * s} c={a} />
            <Cyl s={[0.03, 0.26, 0.03]} at={[0.08 * s, 0.84, 0.22]} rotation-z={-0.4 * s} c="#d9b98a" />
            <Cyl s={[0.022, 0.13, 0.022]} at={[0.15 * s, 0.9, 0.26]} rotation-x={0.6} c="#d9b98a" />
            <Cyl s={[0.022, 0.12, 0.022]} at={[0.11 * s, 0.8, 0.27]} rotation-x={0.7} rotation-z={-0.3 * s} c="#d9b98a" />
            <Cyl s={[0.02, 0.1, 0.02]} at={[0.17 * s, 0.97, 0.21]} rotation-z={-0.9 * s} c="#d9b98a" />
          </group>)}
          <Ball s={[0.08, 0.1, 0.06]} at={[0, 0.44, -0.24]} rotation-x={-0.4} c="#f6ead2" />
        </>
      )
    case 'dragon':
      return (
        <>
          <Ball s={[0.25, 0.25, 0.4]} at={[0, 0, 0]} c={a} glow={0.25} />
          <Ball s={[0.17, 0.16, 0.3]} at={[0, -0.04, 0.05]} c={b} glow={0.2} />
          <Ball s={[0.22, 0.2, 0.23]} at={[0, 0.13, 0.22]} c={a} glow={0.25} />
          <Ball s={[0.13, 0.09, 0.12]} at={[0, 0.09, 0.32]} c={a} glow={0.25} />
          {[1, -1].map((s) => <Ball key={`n${s}`} s={[0.02, 0.015, 0.01]} at={[0.03 * s, 0.11, 0.38]} c="#15131a" />)}
          {eye(0.055, 0.17, 0.31, 1, '#1d4d7a')}
          {[1, -1].map((s) => <Cone key={`h${s}`} s={[0.04, 0.14, 0.04]} at={[0.06 * s, 0.28, 0.16]} rotation-x={-0.5} c={b} glow={0.8} />)}
          {/* A row of spikes down the back; the wings flap, see Parts */}
          {[0, 1, 2, 3].map((i) => <Cone key={`s${i}`} s={[0.05, 0.08, 0.05]} at={[0, 0.13 - i * 0.02, 0.08 - i * 0.1]} c={b} glow={0.7} />)}
          {[0, 1, 2].map((i) => <Cone key={i} s={[0.09 - i * 0.025, 0.18, 0.09 - i * 0.025]} at={[0, -0.03 - i * 0.02, -0.26 - i * 0.14]} rotation-x={-Math.PI / 2} c={a} glow={0.3} />)}
          <Cone s={[0.08, 0.08, 0.02]} at={[0, -0.06, -0.62]} rotation-x={-Math.PI / 2} c={b} glow={0.8} />
        </>
      )
    case 'unicorn':
      return (
        <>
          <Ball s={[0.29, 0.27, 0.47]} at={[0, 0.36, 0]} c={a} />
          <Cyl s={[0.11, 0.26, 0.11]} at={[0, 0.52, 0.19]} rotation-x={0.4} c={a} />
          <Ball s={[0.2, 0.21, 0.27]} at={[0, 0.64, 0.28]} c={a} />
          <Ball s={[0.14, 0.12, 0.12]} at={[0, 0.6, 0.39]} c="#ffe1ec" />
          {[1, -1].map((s) => <Ball key={`n${s}`} s={[0.02, 0.015, 0.01]} at={[0.035 * s, 0.61, 0.45]} c="#c77d9a" />)}
          <Cone s={[0.045, 0.22, 0.045]} at={[0, 0.82, 0.33]} rotation-x={0.5} c="#ffe08a" glow={1} />
          {[0, 1, 2].map((i) => <Cyl key={`r${i}`} s={[0.05 - i * 0.012, 0.012, 0.05 - i * 0.012]} at={[0, 0.76 + i * 0.045, 0.3 + i * 0.024]} rotation-x={0.5} c="#fff6d0" glow={1} />)}
          {[1, -1].map((s) => <Cone key={`e${s}`} s={[0.05, 0.09, 0.04]} at={[0.07 * s, 0.77, 0.24]} rotation-z={-0.3 * s} c={a} />)}
          {eye(0.065, 0.68, 0.36)}
          {cheeks(0.085, 0.62, 0.36)}
          {(['#4ff0b4', '#3fd3e6', '#6d8bff', '#b06bff', '#ff6bc8'] as const).map((c, i) => <Ball key={c} s={[0.06, 0.13, 0.09]} at={[0, 0.72 - i * 0.06, 0.2 - i * 0.065]} c={c} glow={0.8} />)}
        </>
      )
  }
}
