import { useFrame } from '@react-three/fiber'
import { STREAM, WATER, dice, hill, toStream } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { reach } from '../lib/farSight.ts'
import { burstAt } from '../lib/audio.ts'
import { isUnder } from '../lib/dive.ts'
import { type Ent, ents, me, serverNow } from '../lib/runtime.ts'
import { sky } from '../lib/sky.ts'
import { deepColor, inDeep, river } from '../lib/wild.ts'
import { show, useLook } from './Areas.tsx'
import { TO_SCREEN, noiseTex } from './Sky.tsx'
import { type Plant, inClearAir, planted, put, tinted } from './Tlang.tsx'
import { BODIES } from './deepLife.ts'
import { Kit } from './kit.ts'
import { bakedMat, glowDot, makeCanvas, useLite } from './prims.tsx'

/**
 * Life under the river (Rin, 2026-12-27: "design the marine life"). It is a river of the Mizo hills, so what lives in
 * it lives in such rivers: shoals of barbs and hill trout, mahseer, goonch catfish and eels, softshell turtles, otters,
 * river dolphins, crabs, prawns and freshwater jellyfish that shine at night, between ribbon grass, sponges and a sunken
 * canoe. Where every animal is follows from the server's clock, so everybody sees the same ones in the same places.
 */
type V3 = [number, number, number]
const { lerp } = THREE.MathUtils

// ---- The river as the animals know it ----

export const LAST = STREAM.length - 1
const ACROSS = 12
/** How high the bed is at every point of the river, from its left side to its right: far cheaper than asking the ground for every fish. */
let beds: Float32Array | null = null
function bedGrid() {
  if (beds) return beds
  beds = new Float32Array((LAST + 1) * (ACROSS + 1))
  STREAM.forEach((p, i) => {
    const [nx, nz] = side(i)
    for (let j = 0; j <= ACROSS; j++) { const u = (j / ACROSS) * 2 - 1; beds![i * (ACROSS + 1) + j] = hill(p.x + nx * u * p.half, p.z + nz * u * p.half) }
  })
  return beds
}
/** To the right of the river at its point `i`, looking towards the source. */
function side(i: number): [number, number] {
  const [a, b] = [STREAM[Math.max(0, i - 1)], STREAM[Math.min(LAST, i + 1)]]
  const l = Math.hypot(b.x - a.x, b.z - a.z)
  return [-(b.z - a.z) / l, (b.x - a.x) / l]
}
const spot = { x: 0, z: 0, bed: 0 }
/** The place `k` points along the river and `u` across it, -1 to 1. */
export function inRiver(k: number, u: number) {
  const g = bedGrid()
  k = Math.max(0, Math.min(LAST - 0.001, k))
  const i = Math.floor(k)
  const f = k - i
  const [a, b] = [STREAM[i], STREAM[i + 1]]
  const [n, m] = [side(i), side(i + 1)]
  const half = lerp(a.half, b.half, f)
  spot.x = lerp(a.x, b.x, f) + lerp(n[0], m[0], f) * u * half
  spot.z = lerp(a.z, b.z, f) + lerp(n[1], m[1], f) * u * half
  const v = Math.max(0, Math.min(ACROSS - 0.001, ((u + 1) / 2) * ACROSS))
  const j = Math.floor(v)
  const at = (p: number, q: number) => g[p * (ACROSS + 1) + q]
  spot.bed = lerp(lerp(at(i, j), at(i, j + 1), v - j), lerp(at(i + 1, j), at(i + 1, j + 1), v - j), f)
  return spot
}
/** The deep places, deepest first, as points of the river. */
const POOLS = (() => {
  const deep = STREAM.map((p, i) => ({ i, d: WATER - hill(p.x, p.z) })).filter((p) => p.i > 2 && p.i < LAST - 3).sort((a, b) => b.d - a.d)
  const out: { i: number; d: number }[] = []
  for (const p of deep) if (out.every((o) => Math.abs(o.i - p.i) > 9)) out.push(p)
  return out.slice(0, 5)
})()

// ---- What the animals look like ----

/** One part of a body: a shape, its color, where it is, how big and how turned. */
export const part = (g: THREE.BufferGeometry, c: string, at: V3, s: V3, r: V3 = [0, 0, 0]) =>
  tinted(g, c, new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)))
export const ball = new THREE.SphereGeometry(0.5, 12, 9)
export const rod = new THREE.CylinderGeometry(0.5, 0.5, 1, 6)
export const pair = (f: (k: number) => THREE.BufferGeometry) => [-1, 1].map(f)

/** All of them are a metre long and look along +z. */
export const SHAPES = {
  crab: () => mergeGeometries([
    part(ball, '#a3522c', [0, 0.16, 0], [0.62, 0.24, 0.44]), part(ball, '#c9743e', [0, 0.2, 0.02], [0.46, 0.2, 0.32]), ...pair((k) => part(ball, '#c4603a', [k * 0.4, 0.17, 0.3], [0.2, 0.16, 0.28], [0, k * -0.5, 0])), ...pair((k) => part(rod, '#1a1412', [k * 0.09, 0.3, 0.18], [0.03, 0.12, 0.03])),
    ...[-0.14, 0, 0.14].flatMap((z) => pair((k) => part(rod, '#8a4526', [k * 0.4, 0.1, z - 0.06], [0.045, 0.36, 0.045], [0, 0, k * 1.05]))),
  ]),
} as const

const time = river.time
/** `bend` moves each corner of a body along: `t` is the river's clock, a little different for each of them. */
export function alive<M extends THREE.Material>(m: M, name: string, bend: string): M {
  inClearAir(m)
  const air = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    air.call(m, s, r)
    s.uniforms.now = time
    s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float now;\nvoid main() {').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float who = float(gl_InstanceID), t = now + who * 1.37;
        ${bend}
      #endif`)
  }
  m.customProgramCacheKey = () => `alive-${name}`
  return m
}
export const skin = () => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
const TAIL = (pace: number, far: number) => `transformed.x += sin(t * ${pace.toFixed(1)} + position.z * 5.) * ${far.toFixed(3)} * smoothstep(.3, -.5, position.z);`
export const MATS = {
  quick: alive(skin(), 'quick', TAIL(11, 0.1)),
  calm: alive(skin(), 'calm', TAIL(3.6, 0.085)),
  lazy: alive(skin(), 'lazy', TAIL(1.1, 0.06)),
  eel: alive(skin(), 'eel', 'transformed.x += sin(t * 5. + position.z * 11.) * .075 * (1.15 - position.z);'),
  // Up and down, as whatever breathes air does
  dolphin: alive(skin(), 'dolphin', 'transformed.y += sin(t * 4.2 + position.z * 3.) * .09 * smoothstep(.2, -.5, position.z);'),
  otter: alive(skin(), 'otter', 'transformed.y += sin(t * 6. + position.z * 6.) * .05 * smoothstep(.3, -.5, position.z);'),
  turtle: alive(skin(), 'turtle', 'float oar = smoothstep(.27, .55, abs(position.x)); transformed.y += sin(t * 1.9 + position.z * 1.5) * .2 * oar; transformed.z += cos(t * 1.9) * .1 * oar;'),
  still: alive(skin(), 'still', ''),
}
const SKINS = Object.values(MATS)

/**
 * Who lives here: `n` of them in groups of `team`, `size` in metres, how high between the bed (0) and the surface (1),
 * how many points of the river a round takes them along, `lap` seconds each round, and how far across.
 */
interface Kind { shape: () => THREE.BufferGeometry; mat: THREE.Material; n: number; team: number; size: [number, number]; up: [number, number]; reach: number; lap: number; wide: number; tints?: string[]; /** Swims off when a diver comes close. */ shy?: number; /** Comes up for air now and then. */ breathes?: true; /** Only around the pools. */ pools?: true }
const KINDS: Kind[] = [
  { shape: BODIES.barb, mat: MATS.quick, n: 48, team: 16, size: [0.16, 0.26], up: [0.35, 0.75], reach: 4, lap: 46, wide: 0.42, tints: ['#ffffff', '#ffd9a8', '#ffb49a'], shy: 2.6 },
  { shape: BODIES.trout, mat: MATS.quick, n: 60, team: 20, size: [0.12, 0.2], up: [0.5, 0.85], reach: 5, lap: 38, wide: 0.45, shy: 2.8 },
  { shape: BODIES.featherback, mat: MATS.calm, n: 6, team: 3, size: [0.5, 0.75], up: [0.3, 0.55], reach: 4, lap: 80, wide: 0.4, shy: 2 },
  { shape: BODIES.mahseer, mat: MATS.calm, n: 6, team: 3, size: [0.7, 1], up: [0.25, 0.6], reach: 8, lap: 95, wide: 0.45, shy: 1.6 },
  { shape: BODIES.golden, mat: MATS.calm, n: 3, team: 1, size: [1.2, 1.5], up: [0.25, 0.5], reach: 7, lap: 85, wide: 0.4, shy: 1.6, pools: true },
  { shape: BODIES.snakehead, mat: MATS.calm, n: 4, team: 1, size: [0.6, 0.9], up: [0.08, 0.2], reach: 4, lap: 75, wide: 0.5, shy: 1.6 },
  { shape: BODIES.eel, mat: MATS.eel, n: 5, team: 1, size: [0.8, 1.3], up: [0.04, 0.09], reach: 3, lap: 70, wide: 0.45, shy: 1.4 },
  { shape: BODIES.goonch, mat: MATS.lazy, n: 3, team: 1, size: [1.6, 2.1], up: [0.03, 0.05], reach: 0.6, lap: 240, wide: 0.2, pools: true },
  { shape: BODIES.turtle, mat: MATS.turtle, n: 5, team: 1, size: [0.7, 1.05], up: [0.12, 0.6], reach: 5, lap: 130, wide: 0.45, shy: 1 },
  { shape: BODIES.otter, mat: MATS.otter, n: 2, team: 2, size: [1.05, 1.15], up: [0.45, 0.8], reach: 7, lap: 42, wide: 0.5, shy: 1.4, breathes: true },
  { shape: BODIES.dolphin, mat: MATS.dolphin, n: 2, team: 2, size: [2.1, 2.4], up: [0.35, 0.6], reach: 13, lap: 74, wide: 0.35, shy: 1.5, breathes: true },
]
const o = new THREE.Object3D()
const now3 = new THREE.Vector3()
const next3 = new THREE.Vector3()
/** Somebody who swims under water near your own eye: the fish make way for them, and they breathe out bubbles. */
const divers: Ent[] = []
/** Where animal `i` of a kind is at `t`. */
function whereIs(k: Kind, kind: number, i: number, t: number, out: THREE.Vector3): THREE.Vector3 {
  const team = Math.floor(i / k.team)
  const d = (n: number, own = false) => dice((own ? i : team) + kind * 97, n)
  const teams = Math.ceil(k.n / k.team)
  const mid = k.pools ? POOLS[(team + kind) % POOLS.length].i : lerp(6, LAST - 7, (team + 0.25 + d(901) * 0.5) / teams)
  // Round and round, not quite the same way twice, some of them the other way round
  const a = (t / k.lap) * Math.PI * 2 * (d(902) < 0.5 ? 1 : -1) + d(903) * 6.3
  const loose = Math.min(1, k.team - 1)
  const lag = loose * (d(904, true) - 0.5) * 0.25
  const along = mid + Math.sin(a + lag) * k.reach + loose * (d(905, true) - 0.5) * (k.team > 9 ? 1.5 : 1)
  const across = Math.cos(a + lag) * k.wide * (0.75 + 0.25 * Math.sin(a * 0.37)) + (d(906) - 0.5) * 0.3 + loose * (d(907, true) - 0.5) * (k.team > 9 ? 0.26 : 0.34)
  const p = inRiver(along, Math.max(-0.76, Math.min(0.76, across)))
  const long = k.size[1]
  const [low, high] = [p.bed + long * 0.16 + 0.04, WATER - 0.35 - long * 0.12]
  let up = lerp(k.up[0], k.up[1], 0.5 + 0.35 * Math.sin(t * 0.13 + team * 2.1 + d(908) * 6) + loose * (d(909, true) - 0.5) * 0.45)
  if (k.breathes) up = lerp(up, 1.12, Math.max(0, Math.sin(t * 0.21 + d(910, true) * 1.2)) ** 14)
  return out.set(p.x + 0.12 * Math.sin(t * 0.9 + i * 2), Math.max(low, lerp(low, high, up)), p.z)
}
function Animals() {
  const lite = useLite()
  const herds = useMemo(() => KINDS.map((k, kind) => {
    const n = lite && k.n > 20 ? k.n / 2 : k.n
    const m = new THREE.InstancedMesh(k.shape(), k.mat, n)
    const c = new THREE.Color()
    for (let i = 0; i < n; i++) m.setColorAt(i, c.set(k.tints?.[Math.floor(i / k.team) % k.tints.length] ?? '#ffffff').multiplyScalar(1.05 + dice(i + kind * 50, 920) * 0.35))
    m.frustumCulled = false
    return { k, m, n, kind, flee: new Float32Array(n * 2) }
  }), [lite])
  useEffect(() => () => { for (const { m } of herds) m.dispose() }, [herds])
  const root = useRef<THREE.Group>(null!)
  useFrame((_, raw) => {
    if (!root.current.parent?.visible) return
    const t = (serverNow() % 8.64e7) / 1000
    const dt = Math.min(raw, 0.1)
    for (const { k, m, n, kind, flee } of herds) {
      for (let i = 0; i < n; i++) {
        whereIs(k, kind, i, t, now3)
        whereIs(k, kind, i, t + 0.25, next3)
        next3.sub(now3)
        // Out of a diver's way, and slowly back
        let [fx, fz] = [0, 0]
        if (k.shy) for (const e of divers) {
          const [dx, dz] = [now3.x - e.pos.x, now3.z - e.pos.z]
          const far = Math.hypot(dx, now3.y - e.pos.y - 0.3, dz)
          const room = k.shy + 0.5
          if (far < room) { const push = ((room - far) / Math.max(0.3, Math.hypot(dx, dz))) * 0.9; fx += dx * push; fz += dz * push }
        }
        const ease = 1 - Math.exp(-(fx || fz ? 5 : 0.9) * dt)
        const [x0, z0] = [flee[i * 2], flee[i * 2 + 1]]
        flee[i * 2] += (fx - x0) * ease
        flee[i * 2 + 1] += (fz - z0) * ease
        const [vx, vz] = [next3.x / 0.25 + (flee[i * 2] - x0) / Math.max(dt, 0.01) * 0.5, next3.z / 0.25 + (flee[i * 2 + 1] - z0) / Math.max(dt, 0.01) * 0.5]
        o.position.set(now3.x + flee[i * 2], now3.y, now3.z + flee[i * 2 + 1])
        o.rotation.set(-Math.atan2(next3.y / 0.25, Math.max(0.25, Math.hypot(vx, vz))) * 0.8, Math.atan2(vx, vz), 0, 'YXZ')
        o.scale.setScalar(lerp(k.size[0], k.size[1], dice(i + kind * 31, 921)))
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
      }
      m.instanceMatrix.needsUpdate = true
    }
  })
  return <group ref={root}>{herds.map(({ m, kind }) => <primitive key={kind} object={m} />)}</group>
}

// ---- What grows and lies on the bed ----

/** Ribbon grass: long flat leaves from one root, a metre tall. */
function ribbonShape(): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const [low, top] = [new THREE.Color('#2f5a2c'), new THREE.Color('#b8dc6a')]
  const c = new THREE.Color()
  const STEPS = 4
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4
    const [dx, dz] = [Math.cos(a), Math.sin(a)]
    const tall = 0.65 + dice(i, 930) * 0.35
    const at = (s: number, w: number): V3 => { const t = s / STEPS; const r = 0.03 + 0.16 * t * t; const wide = 0.028 * (1 - 0.85 * t ** 3) * w; return [dx * r - dz * wide, t * tall, dz * r + dx * wide] }
    for (let s = 0; s < STEPS; s++) for (const [q, w] of [[s, -1], [s, 1], [s + 1, 1], [s, -1], [s + 1, 1], [s + 1, -1]]) { pos.push(...at(q, w)); c.copy(low).lerp(top, q / STEPS); col.push(c.r, c.g, c.b) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  // Lit from above on both sides, as grass is
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  return g
}
/** Sponges grow like fingers, like fans and like cushions. White here, each one gets its own color. */
const SPONGES = [
  () => mergeGeometries([0, 1, 2, 3, 4, 5, 6].flatMap((i) => {
    const a = i * 2.4
    const [r, h, lean] = [0.06 + (i % 3) * 0.09, 0.45 + dice(i, 940) * 0.55, 0.12 + (i % 3) * 0.14]
    const [x, z] = [Math.cos(a), Math.sin(a)]
    return [part(rod, i % 2 ? '#d8d8d8' : '#bdbdbd', [x * (r + lean * h * 0.5), h / 2, z * (r + lean * h * 0.5)], [0.1, h, 0.1], [z * lean, 0, -x * lean]), part(ball, '#ffffff', [x * (r + lean * h), h, z * (r + lean * h)], [0.13, 0.13, 0.13])]
  })),
  () => mergeGeometries([-3, -2, -1, 0, 1, 2, 3].flatMap((i) => {
    const a = i * 0.32
    return [0.45, 0.75, 1].map((r, n) => part(ball, n === 2 ? '#ffffff' : '#c4c4c4', [Math.sin(a) * r * 0.75, Math.cos(a) * r * 0.85, 0.04 * Math.sin(i * 2)], [0.2 + n * 0.05, 0.34, 0.07], [0, 0, -a]))
  })),
  () => mergeGeometries([[0, 0.12, 0, 0.7, 0.42], [0.34, 0.1, 0.1, 0.5, 0.34], [-0.28, 0.08, 0.2, 0.46, 0.3], [0.05, 0.08, -0.32, 0.5, 0.3]].map(([x, y, z, w, h], i) => part(ball, i ? '#d0d0d0' : '#ffffff', [x, y, z], [w, h, w]))),
]
const SPONGE_C = ['#8ccf4a', '#e89a3a', '#e0607e', '#a98af0', '#f2cf4a', '#4ac0a8']
/** A lily pad with its slit, and a pink water lily. */
export function padShape() {
  const pad = new THREE.CircleGeometry(0.5, 14, 0.2, Math.PI * 2 - 0.4).rotateX(-Math.PI / 2)
  return mergeGeometries([tinted(pad, '#4f8f3f', put(0, 0.01, 0, 1)), ...[0.9, 2.6, 4.2, 5.6].map((a) => part(rod, '#7fb35a', [Math.cos(a) * 0.22, 0.014, Math.sin(a) * 0.22], [0.008, 0.42, 0.008], [Math.PI / 2, 0, Math.PI / 2 - a]))])
}
export function lilyShape() {
  return mergeGeometries([...Array.from({ length: 14 }, (_, i) => { const a = i * 0.898; const inner = i > 7; return part(ball, inner ? '#ffe3ee' : '#f7a3c4', [Math.cos(a) * (inner ? 0.14 : 0.26), inner ? 0.2 : 0.11, Math.sin(a) * (inner ? 0.14 : 0.26)], [0.36, 0.06, 0.15], [0, -a, inner ? 1 : 0.45]) }), part(ball, '#ffd24a', [0, 0.14, 0], [0.14, 0.12, 0.14])])
}
/** Little lamps of the night: buds on thin stems that shine by themselves. */
const budShape = () => mergeGeometries([0, 1, 2, 3, 4].flatMap((i) => {
  const a = i * 2.4
  const [r, h] = [0.1 + (i % 3) * 0.1, 0.4 + dice(i, 950) * 0.6]
  return [part(rod, '#2a5a50', [Math.cos(a) * r, h / 2, Math.sin(a) * r], [0.02, h, 0.02]), part(ball, '#ffffff', [Math.cos(a) * r, h, Math.sin(a) * r], [0.13, 0.15, 0.13])]
}))
const jellyShape = () => {
  const bell = new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.55)
  return mergeGeometries([
    tinted(bell, '#9fe8ff', put(0, 0, 0, 1, 0.8, 1)), tinted(bell, '#ffffff', put(0, 0.02, 0, 0.5, 0.5, 0.5)),
    ...Array.from({ length: 10 }, (_, i) => { const a = i * 0.628; return part(rod, i % 2 ? '#7fd0ff' : '#d0b0ff', [Math.cos(a) * 0.4, -0.42, Math.sin(a) * 0.4], [0.014, 0.75 + (i % 3) * 0.2, 0.014]) }),
    ...[0, 1, 2, 3].map((i) => { const a = i * 1.57 + 0.4; return part(rod, '#ffd0f0', [Math.cos(a) * 0.1, -0.28, Math.sin(a) * 0.1], [0.05, 0.6, 0.05]) }),
  ])
}
const grassMat = alive(skin(), 'ribbon', `
        vec3 at = instanceMatrix[3].xyz;
        float bend = position.y * position.y;
        vec2 flow = vec2(sin(now * .9 + at.x * .4 + at.z * .23 - position.y * 1.7), cos(now * .7 + at.z * .37 - position.y * 1.3)) * .22 + vec2(.1, -.16);
        transformed.xz += flow * bend;
        transformed.y -= bend * .08;`)
const spongeMat = alive(skin(), 'sponge', '')
export const floatMat = alive(skin(), 'pad', 'transformed.y += .02 * sin(now * 1.1 + instanceMatrix[3].x * 2.) / length(instanceMatrix[1].xyz);')
const budMat = alive(new THREE.MeshBasicMaterial({ vertexColors: true }), 'bud', 'transformed.xz += position.y * position.y * .16 * vec2(sin(now * .8 + who), cos(now * .63 + who * 2.));')
const jellyMat = alive(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending }), 'jelly', `
        float beat = sin(t * 2.1);
        if (position.y > -.06) { transformed.xz *= 1. + beat * .16 * (1. - position.y); transformed.y *= 1. - beat * .12; }
        else { float down = -position.y; transformed.xz *= 1. + beat * .1; transformed.x += sin(t * 1.6 + down * 5. + position.z * 4.) * .13 * down; transformed.z += cos(t * 1.3 + down * 4.) * .1 * down; }`)

/** Where everything on the bed stands. Rolled once with the same dice for everybody. */
function lay() {
  const grass: Plant[] = []
  const sponges: Plant[][] = [[], [], []]
  const buds: Plant[] = []
  const pads: Plant[] = []
  const lilies: Plant[] = []
  const crabs: Plant[] = []
  const stones: Plant[] = []
  for (let i = 0; i < 5200; i++) {
    const k = 1 + dice(i, 960) * (LAST - 4)
    const u = dice(i, 961) * 1.9 - 0.95
    const p = inRiver(k, u)
    const [x, z] = [p.x, p.z]
    const bed = hill(x, z)
    const deep = WATER - bed
    const r = dice(i, 962)
    const ry = dice(i, 963) * 6.3
    // Meadows of it, with open gravel between
    const meadow = Math.sin(x * 0.19 + z * 0.11) + Math.sin(z * 0.23 - x * 0.07 + 2)
    if (deep > 1.3 && meadow > 0.35 && grass.length < 620) grass.push({ x, z, y: bed - 0.05, w: 1.5 + r * 1.3, h: Math.min(deep - 0.5, 0.8 + dice(i, 964) * 1.9), ry, c: ['#ffffff', '#d8f0b0', '#e8d8a0', '#b8e0c0'][i % 4] })
    else if (deep > 2.6 && meadow < 0.3 && r < 0.36) { const n = i % 3; if (sponges[n].length < 58) { const s = 0.45 + dice(i, 965) ** 2 * 1.15; sponges[n].push({ x, z, y: bed - 0.05, w: s, h: s * (0.8 + dice(i, 966) * 0.5), ry, c: SPONGE_C[Math.floor(dice(i, 967) * 6)] }) } }
    else if (deep > 2.2 && r < 0.5) { if (buds.length < 90) buds.push({ x, z, y: bed - 0.04, w: 0.8 + dice(i, 965) * 0.6, h: 0.5 + dice(i, 966) * 0.9, ry, c: ['#5fffd0', '#6fc8ff', '#b890ff', '#8affa0'][i % 4] }) }
    else if (deep > 1.6 && r < 0.7) { if (stones.length < 130) { const s = 0.2 + dice(i, 965) ** 3 * 1.3; stones.push({ x, z, y: bed + s * 0.1, w: s, h: s * 0.7, ry, c: ['#7d8a72', '#8f8b78', '#667564'][i % 3] }) } }
    else if (deep > 0.7 && deep < 3.4 && r < 0.74 && crabs.length < 16) crabs.push({ x, z, y: bed, w: 0.2 + dice(i, 965) * 0.16, h: 0.2 + dice(i, 965) * 0.16, ry, c: ['#ffffff', '#ffc8a0', '#c8d0ff'][i % 3] })
    // Lilies keep to the quiet stretch in the north
    const edge = -toStream(x, z).out
    if (k < 17 && edge > 0.7 && edge < 3.6 && Math.sin(x * 0.5) + Math.sin(z * 0.43) > 0.5 && pads.length < 46 && pads.every((q) => Math.hypot(q.x - x, q.z - z) > 0.75)) {
      const w = 0.6 + r * 0.6
      pads.push({ x, z, y: WATER + 0.015, w, h: 1, ry, c: ['#ffffff', '#d8ffc0', '#ffe0a8'][i % 3] })
      if (pads.length % 4 === 0) lilies.push({ x: x + 0.1, z: z + 0.1, y: WATER + 0.03, w: 0.55, h: 0.6, ry, c: '#ffffff' })
    }
  }
  const jellies: Plant[] = Array.from({ length: 34 }, (_, i) => {
    const p = inRiver(POOLS[i % POOLS.length].i + (dice(i, 970) - 0.5) * 7, (dice(i, 971) - 0.5) * 1.1)
    const s = 0.22 + dice(i, 972) ** 2 * 0.4
    return { x: p.x, z: p.z, y: lerp(p.bed + 0.9, WATER - 0.7, dice(i, 973)), w: s, h: s, ry: i, c: ['#7fe8ff', '#c8a0ff', '#8affd8'][i % 3] }
  })
  return { grass, sponges, buds, pads, lilies, crabs, stones, jellies }
}
/** An old dugout canoe on the bed of the second deepest pool, with the jars it carried. */
function wreck(): THREE.BufferGeometry {
  const kit = new Kit()
  const p = inRiver(POOLS[1].i, 0.12)
  const [x, z, bed] = [p.x, p.z, p.bed]
  kit.frame.place(x, bed + 0.12, z, 0.9, () => {
    const WOOD = ['#5d4a33', '#4e3f2d', '#6a563c']
    for (let i = 0; i < 9; i++) {
      const [s, w] = [(i - 4) * 0.5, 0.42 * Math.sqrt(1 - ((i - 4) / 5.2) ** 2)]
      kit.box([w * 1.7, 0.07, 0.52], [0, 0.04 + Math.abs(i - 4) ** 2 * 0.012, s], WOOD[i % 3])
      // Gone in the middle of one side, where it struck
      for (const k of [-1, 1]) if (k < 0 || i < 4 || i > 5) kit.box([0.06, 0.4, 0.53], [k * w, 0.24 + Math.abs(i - 4) ** 2 * 0.014, s], WOOD[(i + 1) % 3], 0, { rz: k * -0.24 })
    }
    for (const s of [-1.1, 0.9]) kit.box([0.8, 0.06, 0.2], [0, 0.4, s], '#7a6446')
    for (const [jx, jy, jz, r] of [[0.95, 0.12, 0.3, 0.5], [1.4, 0.06, -0.5, 0.38], [0.05, 0.28, -0.4, 0.4]]) {
      kit.put('ball', [r, r * 1.1, r], [jx, jy + r * 0.4, jz], '#8f4d2e')
      kit.put('cyl', [r * 0.5, r * 0.3, r * 0.5], [jx, jy + r * 0.98, jz], '#7a4026')
      kit.put('ring', [r * 0.62, r * 0.1, r * 0.62], [jx, jy + r * 1.12, jz], '#a35c38')
    }
    // A brass gong leans on its side
    kit.put('cyl', [0.62, 0.06, 0.62], [-0.75, 0.24, 0.7], '#b98f3a', 0.05, { rz: 1.1 })
    kit.put('ball', [0.2, 0.1, 0.2], [-0.8, 0.28, 0.7], '#d8b050', 0.05, { rz: 1.1 })
  })
  return kit.done()
}

// ---- The water itself, from below ----

/** The surface seen from below: right above one looks out through it into the light, and to the sides it is a dark mirror. */
const belowMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { tNoise: { value: null as THREE.Texture | null }, now: time, deep: { value: new THREE.Color() }, light: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunny: { value: 0 } },
  vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec3 vAt; uniform sampler2D tNoise; uniform float now; uniform vec3 deep, light, sun; uniform float sunny;
    void main() {
      vec2 a = texture2D(tNoise, vAt.xz * .09 + now * vec2(.017, .011)).rg, b = texture2D(tNoise, vAt.xz * .23 - now * vec2(.02, .026)).rg;
      float wave = a.r + b.r - 1.;
      vec3 way = vAt - cameraPosition;
      float far = length(way);
      float up = way.y / far + wave * .16;
      float window = smoothstep(.45, .95, up);
      float thread = pow(1. - min(1., abs(a.r - b.r) * 4.), 5.);
      vec3 c = mix(deep * 1.25, light, window) + light * thread * (.12 + .5 * window);
      // Where the sun stands above the water
      float to = max(0., dot(normalize(way / far + vec3(a.g - .5, 0., b.g - .5) * .22), sun));
      c += vec3(1., .97, .82) * sunny * (.35 * pow(to, 9.) + .9 * pow(to, 90.));
      gl_FragColor = vec4(mix(c, deep, smoothstep(5., 27., far)), 1.);
      #include <colorspace_fragment>
    }`,
})
/**
 * God rays (Rin, 2026-12-27): by day the sun falls into the river in long beams, all along it, that lean away from the
 * sun, sway and flicker with the ripples above. Each is a flat strip that turns to the eye round its own length.
 */
const RAY_FAR = 23
const shaftMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending,
  uniforms: { now: time, k: { value: 0 }, c: { value: new THREE.Color('#d2ffe4') }, lean: { value: new THREE.Vector2() } },
  vertexShader: `uniform float now; uniform vec2 lean; varying vec2 at; varying float on, far, who;
    void main() {
      who = float(gl_InstanceID);
      at = uv;
      // Beams come and go as the waves above gather the light
      on = .35 + .65 * pow(.5 + .5 * sin(now * (.33 + .05 * mod(who, 5.)) + who * 1.9), 1.5);
      vec3 top = instanceMatrix[3].xyz;
      float wide = length(instanceMatrix[0].xyz), deep = length(instanceMatrix[1].xyz);
      vec2 sway = lean + .035 * vec2(sin(now * .4 + who), cos(now * .31 + who * 1.7));
      vec3 down = vec3(sway.x, -1., sway.y);
      vec3 p = top + down * deep * -position.y;
      vec3 side = normalize(cross(down, cameraPosition - p));
      p += side * position.x * wide * (.75 - .55 * position.y);
      vec4 v = viewMatrix * vec4(p, 1.);
      far = -v.z;
      gl_Position = projectionMatrix * v;
    }`,
  fragmentShader: `uniform float k, now; uniform vec3 c; varying vec2 at; varying float on, far, who;
    void main() {
      float w = 1. - abs(at.x - .5) * 2.;
      // Finer threads of light inside each beam
      float thread = .6 + .4 * sin(at.x * 17. + who * 2.3 + now * .7) * sin(at.x * 9. - now * .45 + who);
      float fall = smoothstep(0., .5, at.y) * (.45 + .55 * at.y) * smoothstep(1., .82, at.y);
      gl_FragColor = vec4(c, w * w * thread * fall * on * k * smoothstep(${RAY_FAR.toFixed(1)}, 9., far) * smoothstep(.5, 3., far));\n${TO_SCREEN}}`,
})
function shafts(lite: boolean) {
  const g = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0)
  const tops: [number, number, number, number][] = []
  for (let i = 0; i < 900 && tops.length < (lite ? 130 : 300); i++) {
    const p = inRiver(2 + dice(i, 980) * (LAST - 4), (dice(i, 981) - 0.5) * 1.6)
    if (WATER - p.bed > 1.3) tops.push([p.x, p.z, 0.35 + dice(i, 983) ** 2 * 1.5, WATER - p.bed + 0.3])
  }
  const m = new THREE.InstancedMesh(g, shaftMat, tops.length)
  tops.forEach(([x, z, w, h], i) => m.setMatrixAt(i, o.matrix.makeScale(w, h, 1).setPosition(x, WATER, z)))
  m.frustumCulled = false
  return m
}

const BUBBLES = 260
const MOTES = 170
const bubbleTex = (() => {
  const { g, tex } = makeCanvas(32, 32)
  g.strokeStyle = 'rgba(235,255,255,.9)'
  g.lineWidth = 2.4
  g.beginPath(); g.arc(16, 16, 12, 0, 7); g.stroke()
  g.fillStyle = 'rgba(210,245,255,.16)'; g.fill()
  g.fillStyle = '#fff'
  g.beginPath(); g.arc(11.5, 11, 2.8, 0, 7); g.fill()
  return tex
})()
/** Bubbles from whoever breathes out down here and from a few cracks in the bed, and the dust in the water before the eye. */
function Drift() {
  const { bubbles, motes, live } = useMemo(() => {
    const cloud = (n: number, m: THREE.PointsMaterial) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-999), 3))
      const p = new THREE.Points(g, m)
      p.frustumCulled = false
      return p
    }
    return {
      bubbles: cloud(BUBBLES, new THREE.PointsMaterial({ map: bubbleTex, size: 0.085, transparent: true, depthWrite: false, opacity: 0.85 })),
      motes: cloud(MOTES, new THREE.PointsMaterial({ map: glowDot, size: 0.035, transparent: true, depthWrite: false, opacity: 0.5, color: '#cfeee0' })),
      live: { pace: new Float32Array(BUBBLES), next: 0, breath: new Map<string, number>(), vent: 0 },
    }
  }, [])
  useEffect(() => () => { for (const p of [bubbles, motes]) { p.geometry.dispose(); p.material.dispose() } }, [bubbles, motes])
  useFrame(({ camera }, raw) => {
    if (!bubbles.parent?.visible) return
    const dt = Math.min(raw, 0.1)
    const t = time.value
    const p = bubbles.geometry.attributes.position as THREE.BufferAttribute
    const blow = (x: number, y: number, z: number, wide: number) => {
      const i = live.next = (live.next + 1) % BUBBLES
      p.setXYZ(i, x + (Math.random() - 0.5) * wide, y + (Math.random() - 0.5) * wide, z + (Math.random() - 0.5) * wide)
      live.pace[i] = 0.7 + Math.random() * 0.7
    }
    for (const e of divers) {
      const gear = e.pose.dive === 'gear'
      const due = live.breath.get(e.id)
      const [x, y, z] = [e.pos.x + Math.sin(e.ry) * 0.75, e.pos.y + 0.55, e.pos.z + Math.cos(e.ry) * 0.75]
      // Coming down they bring a cloud of them along
      if (due === undefined) { for (let i = 0; i < 26; i++) blow(e.pos.x, e.pos.y + 0.8, e.pos.z, 1.1); live.breath.set(e.id, t + 1.2); continue }
      if (t < due && due - t < 9) continue
      live.breath.set(e.id, t + (gear ? 2.6 : 2) + Math.random() * 0.8)
      for (let i = 0; i < (gear ? 10 : 3); i++) blow(x, y, z, 0.24)
      if (gear) for (let i = 0; i < 4; i++) burstAt(x, y, z, 0.1 + i * 0.05, 260 + Math.random() * 240, 0.16)
    }
    for (const id of live.breath.keys()) if (!divers.some((e) => e.id === id)) live.breath.delete(id)
    if (t > live.vent || live.vent - t > 9) { live.vent = t + 0.12; const q = POOLS[Math.floor(Math.random() * POOLS.length)]; const s = inRiver(q.i + 1.5, -0.25); if (Math.sin(t * 0.7 + q.i) > -0.2) blow(s.x, s.bed + 0.1, s.z, 0.14) }
    for (let i = 0; i < BUBBLES; i++) {
      const y = p.getY(i)
      if (y < -900) continue
      const up = y + live.pace[i] * dt
      if (up > WATER - 0.03) { p.setY(i, -999); continue }
      p.setXYZ(i, p.getX(i) + Math.sin(t * 5 + i) * 0.12 * dt, up, p.getZ(i) + Math.cos(t * 4.3 + i * 2) * 0.12 * dt)
    }
    p.needsUpdate = true
    // The same few specks all the time, put before the eye again when it has left them behind
    motes.visible = river.wet.value > 0 || inDeep(camera.position)
    if (!motes.visible) return
    const q = motes.geometry.attributes.position as THREE.BufferAttribute
    const c = camera.position
    const BOX = 11
    const wrap = (v: number, at: number) => at + ((((v - at) / BOX) % 1) + 1.5) % 1 * BOX - BOX / 2
    for (let i = 0; i < MOTES; i++) {
      const y = wrap(dice(i, 991) * BOX + 0.12 * Math.sin(t * 0.4 + i), c.y)
      q.setXYZ(i, wrap(dice(i, 990) * BOX - t * 0.09 + 0.2 * Math.sin(t * 0.3 + i), c.x), y > WATER - 0.1 ? -999 : y, wrap(dice(i, 992) * BOX - t * 0.13, c.z))
    }
    q.needsUpdate = true
  })
  return <><primitive object={bubbles} /><primitive object={motes} /></>
}

export function Deep({ surface }: { surface: THREE.BufferGeometry }) {
  const lite = useLite()
  const { floor, afloat, jelly, rays } = useMemo(() => {
    const l = lay()
    const some = (p: Plant[], n: number) => (lite ? p.filter((_, i) => i % n === 0) : p)
    const jelly = planted(jellyShape(), jellyMat, some(l.jellies, 2))
    jelly.frustumCulled = false
    // Before the water, so that from above they lie under it
    jelly.renderOrder = -1
    return {
      floor: [
        planted(ribbonShape(), grassMat, some(l.grass, 3)), ...l.sponges.map((s, i) => planted(SPONGES[i](), spongeMat, some(s, 2))), planted(budShape(), budMat, some(l.buds, 2)),
        planted(tinted(new THREE.IcosahedronGeometry(0.5, 1), '#ffffff', put(0, 0, 0, 2)), spongeMat, some(l.stones, 2)), planted(SHAPES.crab(), MATS.still, l.crabs),
      ],
      afloat: [planted(padShape(), floatMat, l.pads), planted(lilyShape(), floatMat, l.lilies)],
      jelly, rays: shafts(lite),
    }
  }, [lite])
  const boat = useMemo(wreck, [])
  useEffect(() => () => { for (const m of [...floor, ...afloat, jelly, rays]) { m.geometry.dispose(); m.dispose() } }, [floor, afloat, jelly, rays])
  useEffect(() => () => boat.dispose(), [boat])
  const life = useRef<THREE.Group>(null!)
  const glow = useRef<THREE.Group>(null!)
  const bed = useRef<THREE.Group>(null!)
  const under = useRef<THREE.Group>(null!)
  const top = useRef<THREE.Group>(null!)
  useLook((eye) => {
    const far = Math.max(0, Math.hypot(eye.x + 22, eye.z - 185) - 85)
    const by = far < 6 && eye.z > 96
    const deep = by && inDeep(eye)
    show(under.current, deep)
    // From above they are shapes in the green, and only from close by
    show(life.current, by && (deep || eye.y < WATER + 14))
    show(glow.current, by && (deep || (sky.dark > 0.4 && eye.y < WATER + 14)))
    show(bed.current, by && (deep || eye.y < WATER + 9))
    show(top.current, far < reach(25) && eye.y < WATER + reach(60) && !deep)
  })
  useFrame(({ camera }) => {
    divers.length = 0
    for (const e of [me, ...ents.values()]) if (isUnder(e) && e.pos.distanceToSquared(camera.position) < 900) divers.push(e)
    belowMat.uniforms.tNoise.value ??= noiseTex()
    deepColor(belowMat.uniforms.deep.value)
    const f = sky.color.fog
    belowMat.uniforms.light.value.setRGB(f.x, f.y, f.z, THREE.SRGBColorSpace).lerp(WHITE, 0.25 * sky.day).multiplyScalar(0.55 + 0.35 * sky.day)
    // All day long, fainter under clouds and in the rain, and gone at night
    shaftMat.uniforms.k.value = sky.day * (0.16 + 0.34 * sky.sunny * (1 - 0.7 * sky.cloud)) * (1 - 0.6 * sky.rain)
    // The water bends the light downwards, so even a low sun does not send it in flat
    const s = sunDir.copy(sky.from).normalize()
    shaftMat.uniforms.lean.value.set(-s.x, -s.z).multiplyScalar(0.62)
    belowMat.uniforms.sun.value.set(s.x * 0.62, 1, s.z * 0.62).normalize()
    belowMat.uniforms.sunny.value = shaftMat.uniforms.k.value * 1.8
    // By night only what shines by itself is bright
    const v = 1.25 - 0.1 * sky.dark
    for (const m of [...SKINS, grassMat, spongeMat, floatMat]) m.color.setScalar(v)
    budMat.color.setScalar(0.4 + 0.6 * sky.dark)
    jellyMat.opacity = 0.32 + 0.4 * sky.dark
  })
  return (
    <>
      <group ref={life}><Animals /><Drift /></group>
      <group ref={glow}><primitive object={jelly} /></group>
      <group ref={bed}>{floor.map((m, i) => <primitive key={i} object={m} />)}<mesh geometry={boat} material={bakedMat} /></group>
      <group ref={top}>{afloat.map((m, i) => <primitive key={i} object={m} />)}</group>
      <group ref={under}><mesh geometry={surface} material={belowMat} frustumCulled={false} /><primitive object={rays} /></group>
    </>
  )
}
const WHITE = new THREE.Color('#ffffff')
const sunDir = new THREE.Vector3()
