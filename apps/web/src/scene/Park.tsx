import { useFrame } from '@react-three/fiber'
import {
  BENCHES, HILL, hill, CLEARINGS, DEER, FEST, FOUNTAIN, GATES, GROUND, GYM, PARK, PARK_TREES, PATHS, PATH_W, PIGEON_SPOTS, type ParkTree,
} from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { blip } from '../lib/audio.ts'
import { seat, sitBench, workOut } from '../lib/fun.ts'
import { me, serverNow } from '../lib/runtime.ts'
import { toast } from '../lib/store.ts'
import { Bake, Ball, Box, Cone, Cyl, Many, type Placed, Sign } from './prims.tsx'

type V3 = [number, number, number]
/** `y` is where its label floats, in world height. By default a little over head height above the ground there. */
export type Offer = (px: number, pz: number, reach: number, key: string, label: string, run: () => void, y?: number) => void

/** Where each animal is now, for prompts and for reacting to you. Filled in by the scene. */
const deerAt = DEER.map(() => ({ x: 0, z: 0, ry: 0, pet: -1e9 }))
const SQUIRRELS = 9
const squirrelAt = Array.from({ length: SQUIRRELS }, () => ({ x: 0, y: 0, z: 0, ry: 0, fed: -1e9 }))
const PIGEONS = 6
/** When the flock was scared off, or called over to be fed. Long ago at first: `performance.now()` starts near 0, so a 0 here had every flock in the park fly to the spawn point for the first seconds. */
const flock = PIGEON_SPOTS.map(() => ({ scared: 0, fed: -1e9 }))

/** Everything in Ngei Ngei Park you can walk up to. */
export function parkOffers(offer: Offer, x: number, z: number) {
  if (x > FEST.x0 + 2 || x < PARK.x0 - 2 || seat.on) return
  BENCHES.forEach((b, i) => offer(b.x, b.z, 1.8, `bench${i}`, 'Sit on the bench', () => sitBench(i)))
  GYM.forEach((g, i) => offer(g.x, g.z, 1.9, `gym${i}`, g.kind === 'bar' ? 'Do pull-ups' : g.kind === 'weights' ? 'Lift weights' : 'Do push-ups', () => workOut(i)))
  deerAt.forEach((d, i) => offer(d.x, d.z, 2.6, `deer${i}`, 'Pet the deer', () => { d.pet = performance.now(); blip('good') }))
  squirrelAt.forEach((s, i) => { if (s.y < 0.3) offer(s.x, s.z, 2.4, `squirrel${i}`, 'Feed the squirrel', () => { s.fed = performance.now(); blip('good'); toast('It took the nut!') }) })
  PIGEON_SPOTS.forEach(([px, pz], i) => offer(px, pz, 4.5, `pigeons${i}`, 'Feed the pigeons', () => { flock[i].fed = performance.now(); flock[i].scared = 0; blip('tap') }))
  offer(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.r + 1.6, 'fountain', 'Make a wish at the fountain', () => { blip('good'); toast('Splash! Your wish is in the water.') })
}

/** Lays flat geometry, already in world x and z, onto the slope. */
export function drape(g: THREE.BufferGeometry, lift = 0.01): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) p.setY(i, hill(p.getX(i)) + lift)
  p.needsUpdate = true
  g.computeVertexNormals()
  return g
}
const flat = (g: THREE.BufferGeometry, x: number, z: number, ry = 0) => g.rotateX(-Math.PI / 2).rotateY(ry).translate(x, 0, z)

export function Park() {
  const { trunks, pines, crowns, birches, snow, branches, fairy } = useMemo(() => {
    const trunks: Placed[] = []
    const pines: Placed[] = []
    const crowns: Placed[] = []
    const birches: Placed[] = []
    const snow: Placed[] = []
    const branches: Placed[] = []
    const fairy: Placed[] = []
    PARK_TREES.forEach((t: ParkTree, n) => {
      const y = hill(t.x)
      if (t.kind === 0) {
        trunks.push({ at: [t.x, y + 0.6, t.z], s: [0.5, 1.2, 0.5], c: '#4a2c1a' })
        for (let k = 0; k < 3; k++) {
          pines.push({ at: [t.x, y + 1.1 + t.h * (0.2 + k * 0.24), t.z], s: [t.h * (0.5 - k * 0.12), t.h * 0.42, t.h * (0.5 - k * 0.12)], c: ['#123d31', '#184c3c', '#25604c'][k] })
          snow.push({ at: [t.x, y + 1.1 + t.h * (0.2 + k * 0.24) + t.h * 0.12, t.z], s: [t.h * (0.3 - k * 0.07), t.h * 0.18, t.h * (0.3 - k * 0.07)] })
        }
      } else if (t.kind === 1) {
        // Low and round, with a snowy cap, so you can see over them
        trunks.push({ at: [t.x, y + t.h * 0.22, t.z], s: [0.36, t.h * 0.44, 0.36], c: '#5a3a26' })
        const c = ['#2f6a4a', '#3c7a52', '#2a5c44', '#4a7a3c'][n % 4]
        crowns.push({ at: [t.x, y + t.h * 0.58, t.z], s: [t.h * 0.56, t.h * 0.44, t.h * 0.56], c })
        crowns.push({ at: [t.x + 0.35, y + t.h * 0.66, t.z + 0.3], s: [t.h * 0.4, t.h * 0.34, t.h * 0.4], c })
        crowns.push({ at: [t.x, y + t.h * 0.78, t.z], s: [t.h * 0.42, t.h * 0.18, t.h * 0.42], c: '#eef4f8' })
      } else if (t.kind === 2) {
        // A white birch with dark bands, a loose crown of three clumps and snow on the top one
        birches.push({ at: [t.x, y + t.h * 0.35, t.z], s: [0.22, t.h * 0.7, 0.22], c: '#ece8df' })
        for (let k = 0; k < 4; k++) branches.push({ at: [t.x, y + t.h * (0.14 + k * 0.13), t.z], s: [0.235, 0.05, 0.235], c: '#3a3530' })
        const c = ['#7f9a5a', '#a08a4a', '#6f8f6a'][n % 3]
        for (let k = 0; k < 3; k++) {
          const a = n * 1.3 + k * 2.1
          crowns.push({ at: [t.x + Math.sin(a) * 0.45, y + t.h * (0.66 + k * 0.06), t.z + Math.cos(a) * 0.45], s: [t.h * 0.26, t.h * 0.26, t.h * 0.26], c })
        }
        crowns.push({ at: [t.x, y + t.h * 0.86, t.z], s: [t.h * 0.24, t.h * 0.1, t.h * 0.24], c: '#eef4f8' })
      } else {
        // A bare winter tree wound with warm lights: a trunk that forks into branches leaning out
        trunks.push({ at: [t.x, y + t.h * 0.25, t.z], s: [0.3, t.h * 0.5, 0.3], c: '#3d2a1e' })
        for (let k = 0; k < 5; k++) {
          const a = k * 1.26 + n
          const tilt = 0.55 + (k % 2) * 0.2
          const len = t.h * (0.5 - (k % 3) * 0.06)
          const base = y + t.h * (0.42 + (k % 3) * 0.08)
          branches.push({ at: [t.x + Math.sin(a) * Math.sin(tilt) * len * 0.5, base + Math.cos(tilt) * len * 0.5, t.z + Math.cos(a) * Math.sin(tilt) * len * 0.5], s: [0.1, len, 0.1], ry: a, rx: tilt, c: '#3d2a1e' })
          // A twig off each branch
          const tx = t.x + Math.sin(a) * Math.sin(tilt) * len * 0.7
          const tz = t.z + Math.cos(a) * Math.sin(tilt) * len * 0.7
          branches.push({ at: [tx + Math.sin(a + 0.8) * 0.25, base + Math.cos(tilt) * len * 0.7 + 0.25, tz + Math.cos(a + 0.8) * 0.25], s: [0.05, len * 0.4, 0.05], ry: a + 0.8, rx: 0.6, c: '#3d2a1e' })
        }
        for (let k = 0; k < 26; k++) {
          const u = k / 26
          const a = u * Math.PI * 7 + n
          const r = 0.3 + u * 1.25
          fairy.push({ at: [t.x + Math.sin(a) * r, y + t.h * (0.35 + u * 0.62), t.z + Math.cos(a) * r], s: [0.1, 0.1, 0.1], c: k % 5 === 0 ? '#ffb3c8' : '#ffd9a0' })
        }
      }
    })
    return { trunks, pines, crowns, birches, snow, branches, fairy }
  }, [])
  const lamps = useMemo(() => PATHS.flatMap((line) => line.filter((_, i) => i % 2 === 1).map(([x, z]) => [x + 1.6, z] as [number, number])), [])
  // Strings of lights from lamp to lamp along each path
  const strings = useMemo(() => {
    const out: Placed[] = []
    for (const line of PATHS) for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1]
      const [bx, bz] = line[i]
      const n = Math.round(Math.hypot(bx - ax, bz - az) / 0.55)
      for (const side of [1.55, -1.55]) for (let k = 0; k <= n; k++) {
        const t = k / n
        const len = Math.hypot(bx - ax, bz - az) || 1
        const x = ax + (bx - ax) * t + ((bz - az) / len) * side
        const z = az + (bz - az) * t - ((bx - ax) / len) * side
        out.push({ at: [x, hill(x) + 2.4 - Math.sin(t * Math.PI) * 0.5, z], s: [0.08, 0.08, 0.08], c: k % 4 === 0 ? '#ffc0d0' : '#ffe2a6' })
      }
    }
    return out
  }, [])
  const ground = useMemo(() => drape(flat(new THREE.PlaneGeometry(320, 300, 160, 1), -58 - 160, 30), 0.002), [])
  const clearings = useMemo(() => CLEARINGS.map((c) => drape(flat(new THREE.CircleGeometry(c.r, 40), c.x, c.z), 0.012)), [])
  const paths = useMemo(() => PATHS.flatMap((line) => line.slice(1).map(([bx, bz], i) => {
    const [ax, az] = line[i]
    const len = Math.hypot(bx - ax, bz - az)
    return drape(flat(new THREE.PlaneGeometry(PATH_W, len + PATH_W * 0.9, 1, Math.max(2, Math.round(len))), (ax + bx) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az)), 0.02)
  })), [])
  const at = (x: number, z: number): V3 => [x, hill(x), z]
  return (
    <group>
      {/* Snow over the whole slope and the land beyond the carnival */}
      <mesh geometry={ground} receiveShadow={false}><meshLambertMaterial color="#d3dfe6" /></mesh>
      {clearings.map((g, i) => <mesh key={i} geometry={g}><meshLambertMaterial color="#e8eff4" /></mesh>)}
      {paths.map((g, i) => <mesh key={i} geometry={g}><meshLambertMaterial color="#b3a998" /></mesh>)}
      <Many kind="cyl" items={trunks} c="#4a2c1a" />
      <Many kind="cyl" items={birches} c="#ece8df" />
      <Many kind="cyl" items={branches} c="#3d2a1e" />
      <Many kind="cone" items={pines} c="#1b5645" />
      <Many kind="cone" items={snow} c="#eef4f8" />
      <Many kind="ball" items={crowns} c="#2f6a4a" />
      <Many kind="ball" items={fairy} c="#ffd9a0" glow={1} />
      <Many kind="ball" items={strings} c="#ffe2a6" glow={1} />
      <Bake k="park">
        <Hedges />
        {BENCHES.map((b, i) => <group key={i} position={at(b.x, b.z)} rotation-y={b.ry}><BenchModel /></group>)}
        {GYM.map((g, i) => <group key={i} position={at(g.x, g.z)} rotation-y={g.ry}><GymModel kind={g.kind} /></group>)}
        <group position={at(FOUNTAIN.x, FOUNTAIN.z)}><Fountain /></group>
        {lamps.map(([x, z], i) => <group key={i} position={at(x, z)}><Lamp /></group>)}
        <group position={at(-68.5, 7)}><Gazebo /></group>
        <group position={at(FOUNTAIN.x, FOUNTAIN.z + 5.6)}><HeartArch /></group>
        <Arch x={FEST.x0} z={(GATES.fest[0][0] + GATES.fest[0][1]) / 2} c="#2f6a4a" />
        <Arch x={FEST.x0} z={(GATES.fest[1][0] + GATES.fest[1][1]) / 2} c="#2f6a4a" />
        <Arch x={PARK.x0} z={(GATES.carnival[0][0] + GATES.carnival[0][1]) / 2} c="#c83313" />
        <Arch x={PARK.x0} z={(GATES.carnival[1][0] + GATES.carnival[1][1]) / 2} c="#c83313" />
      </Bake>
      <Sign text="Ngei Ngei Park" sub="Benches, open gym and the fountain" w={4.4} h={1.2} bg="#2f6a4a" fg="#ffffff" at={[FEST.x0 + 0.2, 4.3, (GATES.fest[0][0] + GATES.fest[0][1]) / 2]} ry={Math.PI / 2} />
      <Sign text="Ngei Ngei Park" w={4.4} h={1} bg="#2f6a4a" fg="#ffffff" at={[FEST.x0 + 0.2, 4.3, (GATES.fest[1][0] + GATES.fest[1][1]) / 2]} ry={Math.PI / 2} />
      {GATES.carnival.map(([a, b], i) => <Sign key={i} text="Carnival" sub={i ? 'Roller coaster and kids play area' : 'Games, ferris wheel and shops'} w={4.4} h={1.2} bg="#c83313" fg="#ffffff" at={[PARK.x0 + 0.2, HILL + 4.3, (a + b) / 2]} ry={Math.PI / 2} />)}
      <Deer />
      <Squirrels />
      <Pigeons />
    </group>
  )
}

/** A low hedge with snow on top, broken by the gates. */
function Hedges() {
  const parts: [number, number, number][] = []
  for (const [x, gaps] of [[FEST.x0, GATES.fest], [PARK.x0, GATES.carnival]] as const) {
    let z = GROUND.z0
    for (const [a, b] of [...gaps, [GROUND.z1, GROUND.z1]]) {
      if (a > z) parts.push([x, z, a])
      z = b
    }
  }
  return (
    <>
      {parts.map(([x, a, b], i) => <group key={i} position-y={hill(x)}><Box s={[1, 1.25, b - a]} at={[x, 0.62, (a + b) / 2]} c="#22513e" /><Box s={[1.05, 0.18, b - a]} at={[x, 1.28, (a + b) / 2]} c="#eef4f8" />{Array.from({ length: Math.floor((b - a) / 1.1) }, (_, k) => <Ball key={k} s={[0.12, 0.12, 0.12]} at={[x + 0.52, 1.05, a + 0.55 + k * 1.1]} c={k % 3 ? '#ffe2a6' : '#ff9fb8'} glow={1} />)}</group>)}
    </>
  )
}
function Arch({ x, z, c }: { x: number; z: number; c: string }) {
  return (
    <group position={[x, hill(x), z]}>
      {[-2.6, 2.6].map((k) => <group key={k}><Cyl s={[0.4, 0.5, 0.4]} at={[0, 0.25, k]} c="#d9dfe6" /><Cyl s={[0.3, 4.4, 0.3]} at={[0, 2.5, k]} c={c} /><Ball s={[0.5, 0.5, 0.5]} at={[0, 4.95, k]} c="#ffe9c2" glow={1} /></group>)}
      <Box s={[0.36, 0.36, 5.6]} at={[0, 4.6, 0]} c={c} />
      <Box s={[0.4, 0.1, 5.7]} at={[0, 4.83, 0]} c="#eef4f8" />
      {Array.from({ length: 11 }, (_, k) => <Ball key={k} s={[0.13, 0.13, 0.13]} at={[0.22, 4.35 - Math.sin((k / 10) * Math.PI) * 0.35, -2.5 + k * 0.5]} c={k % 2 ? '#ffd166' : '#ff8fb0'} glow={1} />)}
    </group>
  )
}
/** Facing +z, seat at 0.42: slats, curved back, iron sides with arm rests, and snow. */
function BenchModel() {
  return (
    <>
      {[-0.16, -0.05, 0.06, 0.17].map((z) => <Box key={z} s={[1.7, 0.05, 0.09]} at={[0, 0.42, z]} c="#8a5a3a" />)}
      {[0.62, 0.76, 0.9].map((y, k) => <Box key={y} s={[1.7, 0.08, 0.04]} at={[0, y, -0.24 - k * 0.025]} rotation-x={-0.15} c="#8a5a3a" />)}
      {[-0.8, 0.8].map((x) => (
        <group key={x}>
          <Box s={[0.06, 0.42, 0.06]} at={[x, 0.21, 0.18]} c="#22262d" />
          <Box s={[0.06, 0.94, 0.06]} at={[x, 0.47, -0.24]} rotation-x={-0.12} c="#22262d" />
          <Box s={[0.07, 0.05, 0.46]} at={[x, 0.66, -0.02]} c="#22262d" />
          <Ball s={[0.08, 0.08, 0.08]} at={[x, 0.68, 0.22]} c="#22262d" />
        </group>
      ))}
      <Box s={[1.5, 0.04, 0.3]} at={[0, 0.465, 0]} c="#eef4f8" />
      {/* A lantern at the end of each bench */}
      <Box s={[0.18, 0.26, 0.18]} at={[1.05, 0.13, 0.1]} c="#2a2d33" />
      <Box s={[0.13, 0.17, 0.13]} at={[1.05, 0.15, 0.1]} c="#ffc87a" glow={1} />
    </>
  )
}
function Lamp() {
  return (
    <>
      <Cyl s={[0.32, 0.4, 0.32]} at={[0, 0.2, 0]} c="#22262d" />
      <Cyl s={[0.1, 3.2, 0.1]} at={[0, 1.9, 0]} c="#22262d" />
      <Box s={[0.6, 0.06, 0.06]} at={[0, 3.25, 0]} c="#22262d" />
      {[-0.3, 0.3].map((x) => <group key={x}><Box s={[0.26, 0.36, 0.26]} at={[x, 3.05, 0]} c="#ffd9a0" glow={1} /><Cone s={[0.36, 0.18, 0.36]} at={[x, 3.32, 0]} c="#22262d" /></group>)}
      <Ball s={[0.14, 0.14, 0.14]} at={[0, 3.6, 0]} c="#22262d" />
    </>
  )
}
function Fountain() {
  const r = FOUNTAIN.r
  return (
    <>
      <Cyl s={[r * 2 + 0.3, 0.2, r * 2 + 0.3]} at={[0, 0.1, 0]} c="#7d8792" />
      <Cyl s={[r * 2, 0.62, r * 2]} at={[0, 0.41, 0]} c="#b8c2cc" />
      <Cyl s={[r * 1.84, 0.08, r * 1.84]} at={[0, 0.7, 0]} c="#5fc8ee" glow={0.5} />
      <Cyl s={[0.55, 1.4, 0.55]} at={[0, 1.4, 0]} c="#c9d1d9" />
      <Cyl s={[1.6, 0.18, 1.6]} at={[0, 2.1, 0]} c="#b8c2cc" />
      <Cyl s={[1.4, 0.05, 1.4]} at={[0, 2.2, 0]} c="#7fdcff" glow={0.6} />
      <Cyl s={[0.3, 0.7, 0.3]} at={[0, 2.55, 0]} c="#c9d1d9" />
      <Cyl s={[0.8, 0.12, 0.8]} at={[0, 2.92, 0]} c="#b8c2cc" />
      <Ball s={[0.36, 0.6, 0.36]} at={[0, 3.25, 0]} c="#bfeaff" glow={0.8} />
      {Array.from({ length: 12 }, (_, k) => { const a = (k / 12) * Math.PI * 2; return <Ball key={k} s={[0.16, 0.16, 0.16]} at={[Math.cos(a) * (r + 0.05), 0.74, Math.sin(a) * (r + 0.05)]} c={k % 2 ? '#ffe2a6' : '#ffb3c8'} glow={1} /> })}
    </>
  )
}
/** An open pavilion for two, with a domed roof and lights round the eaves. */
function Gazebo() {
  const R = 2.6
  return (
    <>
      <Cyl s={[R * 2 + 0.4, 0.22, R * 2 + 0.4]} at={[0, 0.11, 0]} c="#d9dfe6" />
      {Array.from({ length: 6 }, (_, k) => { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; return <Cyl key={k} s={[0.16, 2.8, 0.16]} at={[Math.cos(a) * R, 1.6, Math.sin(a) * R]} c="#f4f2ec" /> })}
      <Cyl s={[R * 2 + 0.5, 0.2, R * 2 + 0.5]} at={[0, 3, 0]} c="#f4f2ec" />
      <Cone s={[R * 2 + 0.6, 1.5, R * 2 + 0.6]} at={[0, 3.85, 0]} c="#8a3b6b" />
      <Ball s={[0.3, 0.3, 0.3]} at={[0, 4.7, 0]} c="#ffd166" glow={1} />
      {Array.from({ length: 30 }, (_, k) => { const a = (k / 30) * Math.PI * 2; return <Ball key={k} s={[0.12, 0.12, 0.12]} at={[Math.cos(a) * (R + 0.28), 2.86, Math.sin(a) * (R + 0.28)]} c={k % 3 ? '#ffe2a6' : '#ff9fb8'} glow={1} /> })}
      <Box s={[0.5, 0.5, 0.5]} at={[0, 2.5, 0]} c="#ffd9a0" glow={1} />
    </>
  )
}
/** A heart of lights to walk through, by the fountain. */
function HeartArch() {
  const pts = Array.from({ length: 44 }, (_, k) => {
    const t = (k / 44) * Math.PI * 2
    const x = 16 * Math.sin(t) ** 3
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
    return [x * 0.13, 2.4 + y * 0.13] as const
  })
  return (
    <>
      {[-2.05, 2.05].map((x) => <Cyl key={x} s={[0.1, 2.2, 0.1]} at={[x, 1.1, 0]} c="#22262d" />)}
      {pts.map(([x, y], k) => <Ball key={k} s={[0.17, 0.17, 0.17]} at={[x, y, 0]} c={k % 2 ? '#ff5d8f' : '#ffb3c8'} glow={1} />)}
    </>
  )
}
function GymModel({ kind }: { kind: 'bar' | 'weights' | 'mat' }) {
  if (kind === 'bar')
    return (
      <>
        {[-0.6, 0.6].map((x) => <Cyl key={x} s={[0.1, 2.5, 0.1]} at={[x, 1.25, 0]} c="#2c6fa8" />)}
        <Cyl s={[0.05, 1.3, 0.05]} at={[0, 2.45, 0]} rotation-z={Math.PI / 2} c="#c9d1d9" />
      </>
    )
  if (kind === 'weights')
    return (
      <>
        <Box s={[0.45, 0.4, 1.3]} at={[0, 0.2, -0.75]} c="#1b1c20" />
        {[-0.5, 0.5].map((x) => <Box key={x} s={[0.08, 1.6, 0.08]} at={[x, 0.8, -1.2]} c="#2c6fa8" />)}
        <Cyl s={[0.035, 1.5, 0.035]} at={[0, 1.55, -1.2]} rotation-z={Math.PI / 2} c="#9aa6b2" />
        {[-0.62, 0.62].map((x) => <Cyl key={x} s={[0.34, 0.07, 0.34]} at={[x, 1.55, -1.2]} rotation-z={Math.PI / 2} c="#1b1c20" />)}
        {[-0.35, 0, 0.35].map((x) => <Box key={x} s={[0.22, 0.12, 0.14]} at={[x + 0.9, 0.06, 0.3]} c="#3a3f48" />)}
      </>
    )
  return <Box s={[0.9, 0.04, 1.9]} at={[0, 0.02, 0]} c="#c83313" />
}

const ang = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** Deer wander slowly round their part of the wood, and stop to graze. Petting one makes hearts. */
function Deer() {
  const refs = useRef<(THREE.Group | null)[]>([])
  const heads = useRef<(THREE.Group | null)[]>([])
  const hearts = useRef<(THREE.Group | null)[]>([])
  useFrame(() => {
    const t = serverNow() / 1000
    DEER.forEach(([hx, hz], i) => {
      const g = refs.current[i]
      if (!g) return
      // A slow loop with pauses, the same for everyone
      const k = t * 0.05 + i * 1.7
      const pause = Math.max(0, Math.sin(t * 0.11 + i * 2.3))
      const u = k - pause * 0.6
      const x = hx + Math.sin(u) * 5.5 + Math.sin(u * 2.3) * 1.5
      const z = hz + Math.cos(u * 0.8) * 4.5
      const d = deerAt[i]
      const moving = Math.hypot(x - d.x, z - d.z) > 0.002
      if (moving) d.ry += ang(Math.atan2(x - d.x, z - d.z) - d.ry) * 0.08
      // Turns to look at you when you are near
      const near = Math.hypot(me.pos.x - x, me.pos.z - z) < 4
      d.x = x
      d.z = z
      g.position.set(x, hill(x), z)
      g.rotation.y = d.ry
      const h = heads.current[i]
      if (h) {
        h.rotation.x = pause > 0.6 && !near ? 0.9 : 0
        h.rotation.y = near ? Math.max(-1, Math.min(1, ang(Math.atan2(me.pos.x - x, me.pos.z - z) - d.ry))) : 0
      }
      const hr = hearts.current[i]
      if (hr) {
        const a = (performance.now() - d.pet) / 1500
        hr.visible = a < 1
        hr.position.y = 1.9 + a * 0.8
        hr.scale.setScalar(0.6 + Math.sin(a * Math.PI) * 0.6)
      }
    })
  })
  return (
    <>
      {DEER.map((_, i) => (
        <group key={i} ref={(g) => { refs.current[i] = g }}>
          <Bake k="deerBody">
            <Ball s={[0.5, 0.55, 1.1]} at={[0, 1.05, 0]} c="#9a6a44" />
            <Ball s={[0.3, 0.3, 0.4]} at={[0, 1, -0.05]} c="#e8d9bd" />
            {[[0.15, 0.35], [-0.15, 0.35], [0.15, -0.38], [-0.15, -0.38]].map(([x, z]) => <Cyl key={`${x}${z}`} s={[0.09, 0.85, 0.09]} at={[x, 0.45, z]} c="#7a5236" />)}
            <Ball s={[0.15, 0.2, 0.12]} at={[0, 1.15, -0.55]} c="#f4f2ec" />
          </Bake>
          <group ref={(g) => { heads.current[i] = g }} position={[0, 1.25, 0.45]}>
            <Bake k="deerHead">
              <Cyl s={[0.2, 0.6, 0.2]} at={[0, 0.25, 0.08]} rotation-x={0.35} c="#9a6a44" />
              <Ball s={[0.3, 0.28, 0.45]} at={[0, 0.55, 0.25]} c="#9a6a44" />
              <Ball s={[0.08, 0.07, 0.07]} at={[0, 0.52, 0.48]} c="#1b1c20" />
              {[1, -1].map((s) => <Ball key={s} s={[0.06, 0.07, 0.04]} at={[0.11 * s, 0.6, 0.38]} c="#1b1c20" />)}
              {[1, -1].map((s) => <Ball key={s} s={[0.08, 0.2, 0.06]} at={[0.17 * s, 0.72, 0.15]} rotation-z={-0.8 * s} c="#9a6a44" />)}
              {[1, -1].map((s) => <group key={s}><Cyl s={[0.04, 0.45, 0.04]} at={[0.1 * s, 0.9, 0.15]} rotation-z={-0.35 * s} c="#d9b98a" /><Cyl s={[0.03, 0.22, 0.03]} at={[0.18 * s, 1.0, 0.25]} rotation-x={0.7} c="#d9b98a" /><Cyl s={[0.03, 0.2, 0.03]} at={[0.2 * s, 1.08, 0.08]} rotation-x={-0.6} c="#d9b98a" /></group>)}
            </Bake>
          </group>
          <group ref={(g) => { hearts.current[i] = g }} visible={false}><Heart /></group>
        </group>
      ))}
    </>
  )
}
function Heart() {
  return (
    <Bake k="heart">
      {[1, -1].map((s) => <Ball key={s} s={[0.22, 0.22, 0.12]} at={[0.08 * s, 0.05, 0]} c="#ff5d8f" glow={1} />)}
      <Cone s={[0.3, 0.26, 0.12]} at={[0, -0.1, 0]} rotation-z={Math.PI} c="#ff5d8f" glow={1} />
    </Bake>
  )
}

/** Squirrels hop from tree to tree, and run up the trunk for a while. A fed one sits up with its nut. */
function Squirrels() {
  const refs = useRef<(THREE.Group | null)[]>([])
  const trees = useMemo(() => PARK_TREES.filter((t) => t.kind !== 2 && t.x < -62), [])
  useFrame(() => {
    const t = serverNow() / 1000
    squirrelAt.forEach((s, i) => {
      const g = refs.current[i]
      if (!g) return
      const hop = 7
      const n = Math.floor(t / hop + i * 0.37)
      const u = t / hop + i * 0.37 - n
      const pick = (k: number) => trees[(k * 7919 + i * 104729) % trees.length]
      const a = pick(n)
      const b = pick(n + 1)
      const fed = performance.now() - s.fed < 4500
      let x: number, y: number, z: number
      if (fed) {
        // Sits up in front of you
        x = me.pos.x + Math.sin(me.ry) * 0.9
        z = me.pos.z + Math.cos(me.ry) * 0.9
        y = 0
        s.ry = me.ry + Math.PI
      } else if (u < 0.35) {
        // Up the trunk and down again
        const c = Math.sin((u / 0.35) * Math.PI)
        x = a.x + 0.42
        z = a.z
        y = c * Math.min(3, a.h * 0.35)
        s.ry = -Math.PI / 2
      } else {
        // Hopping across the snow, in little bounds
        const k = (u - 0.35) / 0.65
        x = a.x + 0.42 + (b.x - a.x) * k
        z = a.z + (b.z - a.z) * k
        y = Math.abs(Math.sin(k * Math.PI * 9)) * 0.22
        s.ry = Math.atan2(b.x - a.x, b.z - a.z)
      }
      s.x = x
      s.y = y
      s.z = z
      g.position.set(x, y + hill(x), z)
      g.rotation.set(u < 0.35 && !fed && y > 0.05 ? -Math.PI / 2 : 0, s.ry, 0)
    })
  })
  return (
    <>
      {squirrelAt.map((_, i) => (
        <group key={i} ref={(g) => { refs.current[i] = g }}>
          <Bake k="squirrel">
            <Ball s={[0.14, 0.16, 0.24]} at={[0, 0.12, 0]} c="#b0643a" />
            <Ball s={[0.12, 0.12, 0.12]} at={[0, 0.22, 0.1]} c="#b0643a" />
            {[1, -1].map((s) => <Cone key={s} s={[0.04, 0.06, 0.03]} at={[0.04 * s, 0.3, 0.09]} c="#b0643a" />)}
            {[1, -1].map((s) => <Ball key={s} s={[0.025, 0.03, 0.02]} at={[0.035 * s, 0.24, 0.155]} c="#1b1c20" />)}
            <Ball s={[0.13, 0.3, 0.12]} at={[0, 0.26, -0.16]} rotation-x={-0.4} c="#c9784a" />
          </Bake>
        </group>
      ))}
    </>
  )
}

/** Flocks peck at the ground. They fly off when someone runs at them, and gather round whoever feeds them. */
function Pigeons() {
  const refs = useRef<(THREE.Group | null)[][]>(PIGEON_SPOTS.map(() => []))
  const seeds = useMemo(() => PIGEON_SPOTS.map((_, f) => Array.from({ length: PIGEONS }, (_, i) => ({ a: (i / PIGEONS) * Math.PI * 2 + f, r: 0.8 + ((i * 37) % 10) / 6 }))), [])
  useFrame(() => {
    const now = performance.now()
    const t = now / 1000
    PIGEON_SPOTS.forEach(([cx, cz], f) => {
      const fl = flock[f]
      const d = Math.hypot(me.pos.x - cx, me.pos.z - cz)
      // Running through them scares them; walking up gently does not
      if (d < 3 && me.anim === 14 && now - fl.fed > 3000 && now - fl.scared > 12000) fl.scared = now
      const up = fl.scared ? Math.max(0, 1 - Math.abs((now - fl.scared) / 1000 - 4) / 4) : 0
      const fed = now - fl.fed < 7000
      // A fed flock stays near its home: it can never follow the player into the fest
      const fedX = Math.max(cx - 9, Math.min(cx + 9, me.pos.x))
      const fedZ = Math.max(cz - 9, Math.min(cz + 9, me.pos.z))
      seeds[f].forEach((s, i) => {
        const g = refs.current[f][i]
        if (!g) return
        const cxp = fed ? fedX : cx
        const czp = fed ? fedZ : cz
        const wob = Math.sin(t * 0.4 + i) * 0.5
        const x = cxp + Math.cos(s.a + wob) * (fed ? 0.9 + (i % 3) * 0.35 : s.r) + Math.sin(t * 2 + i) * up * 4
        const z = czp + Math.sin(s.a + wob) * (fed ? 0.9 + (i % 3) * 0.35 : s.r) + Math.cos(t * 2 + i) * up * 4
        const prev = g.position
        g.position.x += (x - prev.x) * 0.06
        g.position.z += (z - prev.z) * 0.06
        g.position.y = hill(g.position.x) + up * (6 + (i % 3)) + (up ? Math.sin(t * 18 + i) * 0.05 : 0)
        g.rotation.y = fed ? Math.atan2(me.pos.x - g.position.x, me.pos.z - g.position.z) : s.a + wob + Math.PI / 2
        // Pecking
        g.children[0].rotation.x = !up && Math.sin(t * 5 + i * 1.3) > 0.6 ? 0.6 : 0
      })
    })
  })
  return (
    <>
      {seeds.map((flk, f) => flk.map((_, i) => (
        <group key={`${f}.${i}`} ref={(g) => { refs.current[f][i] = g }} position={[PIGEON_SPOTS[f][0], 0, PIGEON_SPOTS[f][1]]}>
          <group>
            <Bake k="pigeon">
              <Ball s={[0.14, 0.14, 0.24]} at={[0, 0.13, 0]} c="#8a93a0" />
              <Ball s={[0.1, 0.1, 0.1]} at={[0, 0.23, 0.1]} c="#6a7a8a" />
              <Ball s={[0.08, 0.06, 0.08]} at={[0, 0.17, 0.07]} c="#5fa08a" />
              <Cone s={[0.03, 0.05, 0.03]} at={[0, 0.22, 0.17]} rotation-x={Math.PI / 2} c="#e8a46a" />
              <Box s={[0.08, 0.02, 0.12]} at={[0, 0.14, -0.15]} c="#5a6370" />
            </Bake>
          </group>
        </group>
      )))}
    </>
  )
}
export type { V3 }
