import { useFrame } from '@react-three/fiber'
import {
  BENCHES, CLEARINGS, DEER, FEST, FOUNTAIN, GATES, GROUND, GYM, PARK, PARK_TREES, PATHS, PATH_W, PIGEON_SPOTS, type ParkTree,
} from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { blip } from '../lib/audio.ts'
import { seat, sitBench, workOut } from '../lib/fun.ts'
import { me, serverNow } from '../lib/runtime.ts'
import { toast } from '../lib/store.ts'
import { Bake, Ball, Box, Cone, Cyl, Many, type Placed, Sign } from './prims.tsx'

type V3 = [number, number, number]
export type Offer = (px: number, pz: number, reach: number, key: string, label: string, run: () => void) => void

/** Where each animal is now, for prompts and for reacting to you. Filled in by the scene. */
const deerAt = DEER.map(() => ({ x: 0, z: 0, ry: 0, pet: 0 }))
const SQUIRRELS = 9
const squirrelAt = Array.from({ length: SQUIRRELS }, () => ({ x: 0, y: 0, z: 0, ry: 0, fed: 0 }))
const PIGEONS = 6
/** When the flock was scared off, or called over to be fed. */
const flock = PIGEON_SPOTS.map(() => ({ scared: 0, fed: 0 }))

/** Everything in Snowpine Park you can walk up to. */
export function parkOffers(offer: Offer, x: number, z: number) {
  if (x > FEST.x0 + 2 || x < PARK.x0 - 2 || seat.on) return
  BENCHES.forEach((b, i) => offer(b.x, b.z, 1.8, `bench${i}`, 'Sit on the bench', () => sitBench(i)))
  GYM.forEach((g, i) => offer(g.x, g.z, 1.9, `gym${i}`, g.kind === 'bar' ? 'Do pull-ups' : g.kind === 'weights' ? 'Lift weights' : 'Do push-ups', () => workOut(i)))
  deerAt.forEach((d, i) => offer(d.x, d.z, 2.6, `deer${i}`, 'Pet the deer', () => { d.pet = performance.now(); blip('good') }))
  squirrelAt.forEach((s, i) => { if (s.y < 0.3) offer(s.x, s.z, 2.4, `squirrel${i}`, 'Feed the squirrel', () => { s.fed = performance.now(); blip('good'); toast('It took the nut!') }) })
  PIGEON_SPOTS.forEach(([px, pz], i) => offer(px, pz, 4.5, `pigeons${i}`, 'Feed the pigeons', () => { flock[i].fed = performance.now(); flock[i].scared = 0; blip('tap') }))
  offer(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.r + 1.6, 'fountain', 'Make a wish at the fountain', () => { blip('good'); toast('Splash! Your wish is in the water.') })
}

export function Park() {
  const { trunks, pines, crowns, birches, snow } = useMemo(() => {
    const trunks: Placed[] = []
    const pines: Placed[] = []
    const crowns: Placed[] = []
    const birches: Placed[] = []
    const snow: Placed[] = []
    PARK_TREES.forEach((t: ParkTree) => {
      if (t.kind === 0) {
        trunks.push({ at: [t.x, 0.6, t.z], s: [0.55, 1.2, 0.55], c: '#4a2c1a' })
        for (let k = 0; k < 3; k++) {
          pines.push({ at: [t.x, 1.1 + t.h * (0.2 + k * 0.24), t.z], s: [t.h * (0.58 - k * 0.14), t.h * 0.45, t.h * (0.58 - k * 0.14)], c: ['#123d31', '#184c3c', '#25604c'][k] })
          // Snow on each layer
          snow.push({ at: [t.x, 1.1 + t.h * (0.2 + k * 0.24) + t.h * 0.12, t.z], s: [t.h * (0.34 - k * 0.08), t.h * 0.2, t.h * (0.34 - k * 0.08)] })
        }
      } else if (t.kind === 1) {
        trunks.push({ at: [t.x, t.h * 0.25, t.z], s: [0.42, t.h * 0.5, 0.42], c: '#5a3a26' })
        crowns.push({ at: [t.x, t.h * 0.62, t.z], s: [t.h * 0.5, t.h * 0.5, t.h * 0.5], c: ['#2f6a4a', '#3c7a52', '#2a5c44'][Math.floor(t.h) % 3] })
        crowns.push({ at: [t.x + 0.4, t.h * 0.78, t.z - 0.3], s: [t.h * 0.34, t.h * 0.3, t.h * 0.34], c: '#e9f1f7' })
      } else {
        birches.push({ at: [t.x, t.h * 0.35, t.z], s: [0.3, t.h * 0.7, 0.3], c: '#ece8df' })
        crowns.push({ at: [t.x, t.h * 0.72, t.z], s: [t.h * 0.3, t.h * 0.42, t.h * 0.3], c: '#c9d9cf' })
      }
    })
    return { trunks, pines, crowns, birches, snow }
  }, [])
  const lamps = useMemo(() => PATHS.flatMap((line) => line.filter((_, i) => i % 2 === 1).map(([x, z]) => [x + 1.6, z] as [number, number])), [])
  return (
    <group>
      {/* The ground of the park and carnival is a little greener and darker than the plaza */}
      <mesh rotation-x={-Math.PI / 2} position={[(PARK.x0 + PARK.x1) / 2, 0.002, (PARK.z0 + PARK.z1) / 2]}><planeGeometry args={[PARK.x1 - PARK.x0, PARK.z1 - PARK.z0]} /><meshLambertMaterial color="#d3dfe6" /></mesh>
      {CLEARINGS.map((c, i) => <mesh key={i} rotation-x={-Math.PI / 2} position={[c.x, 0.005, c.z]}><circleGeometry args={[c.r, 40]} /><meshLambertMaterial color="#e8eff4" /></mesh>)}
      {PATHS.flatMap((line, k) => line.slice(1).map(([bx, bz], i) => {
        const [ax, az] = line[i]
        const len = Math.hypot(bx - ax, bz - az)
        return <mesh key={`${k}.${i}`} rotation-x={-Math.PI / 2} rotation-z={Math.atan2(bx - ax, bz - az)} position={[(ax + bx) / 2, 0.007, (az + bz) / 2]}><planeGeometry args={[PATH_W, len + PATH_W * 0.9]} /><meshLambertMaterial color="#a8a294" /></mesh>
      }))}
      <Many kind="cyl" items={trunks} c="#4a2c1a" />
      <Many kind="cyl" items={birches} c="#ece8df" />
      <Many kind="cone" items={pines} c="#1b5645" />
      <Many kind="cone" items={snow} c="#eef4f8" />
      <Many kind="ball" items={crowns} c="#2f6a4a" />
      <Bake k="park">
        <Hedges />
        {BENCHES.map((b, i) => <group key={i} position={[b.x, 0, b.z]} rotation-y={b.ry}><BenchModel /></group>)}
        {GYM.map((g, i) => <group key={i} position={[g.x, 0, g.z]} rotation-y={g.ry}><GymModel kind={g.kind} /></group>)}
        <group position={[FOUNTAIN.x, 0, FOUNTAIN.z]}>
          <Cyl s={[FOUNTAIN.r * 2, 0.7, FOUNTAIN.r * 2]} at={[0, 0.35, 0]} c="#9aa6b2" />
          <Cyl s={[FOUNTAIN.r * 1.8, 0.1, FOUNTAIN.r * 1.8]} at={[0, 0.68, 0]} c="#6fc6e8" glow={0.4} />
          <Cyl s={[0.5, 1.6, 0.5]} at={[0, 1.2, 0]} c="#b8c2cc" />
          <Cyl s={[1.4, 0.2, 1.4]} at={[0, 2, 0]} c="#9aa6b2" />
          <Ball s={[0.5, 0.7, 0.5]} at={[0, 2.4, 0]} c="#bfeaff" glow={0.6} />
        </group>
        {lamps.map(([x, z], i) => <group key={i} position={[x, 0, z]}><Cyl s={[0.12, 3.4, 0.12]} at={[0, 1.7, 0]} c="#2b2f36" /><Ball s={[0.42, 0.42, 0.42]} at={[0, 3.5, 0]} c="#ffd9a0" glow={1} /></group>)}
        {/* Gate signs */}
        <Arch x={FEST.x0} z={(GATES.fest[0][0] + GATES.fest[0][1]) / 2} c="#2f6a4a" />
        <Arch x={FEST.x0} z={(GATES.fest[1][0] + GATES.fest[1][1]) / 2} c="#2f6a4a" />
        <Arch x={PARK.x0} z={(GATES.carnival[0][0] + GATES.carnival[0][1]) / 2} c="#c83313" />
        <Arch x={PARK.x0} z={(GATES.carnival[1][0] + GATES.carnival[1][1]) / 2} c="#c83313" />
      </Bake>
      <Sign text="Snowpine Park" sub="Benches, open gym and the fountain" w={4.4} h={1.2} bg="#2f6a4a" fg="#ffffff" at={[FEST.x0 + 0.2, 4.3, (GATES.fest[0][0] + GATES.fest[0][1]) / 2]} ry={Math.PI / 2} />
      <Sign text="Snowpine Park" w={4.4} h={1} bg="#2f6a4a" fg="#ffffff" at={[FEST.x0 + 0.2, 4.3, (GATES.fest[1][0] + GATES.fest[1][1]) / 2]} ry={Math.PI / 2} />
      {GATES.carnival.map(([a, b], i) => <Sign key={i} text="Carnival" sub={i ? 'Roller coaster and kids play area' : 'Games, ferris wheel and shops'} w={4.4} h={1.2} bg="#c83313" fg="#ffffff" at={[PARK.x0 + 0.2, 4.3, (a + b) / 2]} ry={Math.PI / 2} />)}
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
      {parts.map(([x, a, b], i) => <group key={i}><Box s={[1, 1.25, b - a]} at={[x, 0.62, (a + b) / 2]} c="#22513e" /><Box s={[1.05, 0.18, b - a]} at={[x, 1.28, (a + b) / 2]} c="#eef4f8" /></group>)}
    </>
  )
}
function Arch({ x, z, c }: { x: number; z: number; c: string }) {
  return (
    <group position={[x, 0, z]}>
      {[-2.6, 2.6].map((k) => <Cyl key={k} s={[0.34, 4.6, 0.34]} at={[0, 2.3, k]} c={c} />)}
      <Box s={[0.4, 0.4, 5.6]} at={[0, 4.6, 0]} c={c} />
      {[-2.6, 2.6].map((k) => <Ball key={k} s={[0.5, 0.5, 0.5]} at={[0, 4.95, k]} c="#ffe9c2" glow={1} />)}
    </group>
  )
}
/** Facing +z, seat at 0.42. */
function BenchModel() {
  return (
    <>
      <Box s={[1.7, 0.08, 0.5]} at={[0, 0.42, 0]} c="#8a5a3a" />
      <Box s={[1.7, 0.42, 0.07]} at={[0, 0.72, -0.24]} rotation-x={-0.12} c="#8a5a3a" />
      {[-0.72, 0.72].map((x) => <group key={x}><Box s={[0.07, 0.42, 0.44]} at={[x, 0.21, 0]} c="#2b2f36" /><Box s={[0.07, 0.5, 0.07]} at={[x, 0.66, -0.24]} c="#2b2f36" /></group>)}
      <Box s={[1.7, 0.05, 0.42]} at={[0, 0.48, 0]} c="#eef4f8" />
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
      g.position.set(x, 0, z)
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
      g.position.set(x, y, z)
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
      seeds[f].forEach((s, i) => {
        const g = refs.current[f][i]
        if (!g) return
        const cxp = fed ? me.pos.x : cx
        const czp = fed ? me.pos.z : cz
        const wob = Math.sin(t * 0.4 + i) * 0.5
        const x = cxp + Math.cos(s.a + wob) * (fed ? 0.9 + (i % 3) * 0.35 : s.r) + Math.sin(t * 2 + i) * up * 4
        const z = czp + Math.sin(s.a + wob) * (fed ? 0.9 + (i % 3) * 0.35 : s.r) + Math.cos(t * 2 + i) * up * 4
        const prev = g.position
        g.position.x += (x - prev.x) * 0.06
        g.position.z += (z - prev.z) * 0.06
        g.position.y = up * (6 + (i % 3)) + (up ? Math.sin(t * 18 + i) * 0.05 : 0)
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
