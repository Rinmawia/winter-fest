import { useFrame } from '@react-three/fiber'
import { PETS, type PetId, type PetKind } from '@winter-fest/shared'
import { memo, useRef } from 'react'
import * as THREE from 'three'
import { type Ent, ents, me } from '../lib/runtime.ts'
import { useStore } from '../lib/store.ts'
import { Bake, Ball, Box, Cone, Cyl } from './prims.tsx'

/** Everybody drawn in full brings their pets along. */
export function Pets() {
  const near = useStore((s) => s.near)
  const myId = useStore((s) => s.myId)
  const players = useStore((s) => s.players)
  const list = [myId, ...near].flatMap((id) => (players[id]?.pets ?? []).map((pet, i) => ({ id, pet, i })))
  return <>{list.map((p) => <Pet key={`${p.id}.${p.pet}`} owner={p.id} pet={p.pet} slot={p.i} mine={p.id === myId} />)}</>
}

/** Behind the owner, to the left, to the right, and further back. */
const SLOTS: [number, number][] = [[-0.85, -1.05], [0.85, -1.15], [0, -1.9]]
const Pet = memo(function Pet({ owner, pet, slot, mine }: { owner: string; pet: PetId; slot: number; mine: boolean }) {
  const ref = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const kind = PETS[pet] as PetKind
  const st = useRef({ ready: false, v: 0, t: Math.random() * 10 })
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const o: Ent | undefined = mine ? me : ents.get(owner)
    const g = ref.current
    if (!o) return void (g.visible = false)
    g.visible = true
    const [sx, sz] = SLOTS[slot % 3]
    const c = Math.cos(o.ry)
    const s = Math.sin(o.ry)
    const tx = o.pos.x + c * sx + s * sz
    const tz = o.pos.z - s * sx + c * sz
    const ty = kind.fly ? o.pos.y + 1.75 + slot * 0.25 : o.pos.y
    const p = g.position
    const d = Math.hypot(tx - p.x, tz - p.z)
    if (!st.current.ready || d > 16) {
      p.set(tx, ty, tz)
      st.current.ready = true
    }
    // Catches up quickly when far behind, ambles when close
    const want = d < 0.25 ? 0 : Math.min(11, d * 2.6)
    st.current.v += (want - st.current.v) * (1 - Math.exp(-8 * dt))
    if (d > 0.01) {
      const k = Math.min(1, (st.current.v * dt) / d)
      p.x += (tx - p.x) * k
      p.z += (tz - p.z) * k
      if (st.current.v > 0.3) g.rotation.y += Math.atan2(Math.sin(Math.atan2(tx - p.x, tz - p.z) - g.rotation.y), Math.cos(Math.atan2(tx - p.x, tz - p.z) - g.rotation.y)) * (1 - Math.exp(-10 * dt))
      else g.rotation.y += Math.atan2(Math.sin(o.ry - g.rotation.y), Math.cos(o.ry - g.rotation.y)) * (1 - Math.exp(-3 * dt))
    }
    p.y += (ty - p.y) * (1 - Math.exp(-6 * dt))
    st.current.t += dt * (2 + st.current.v * 1.6)
    const t = st.current.t
    const b = body.current
    if (kind.fly) {
      b.position.y = Math.sin(t * 0.8) * 0.08
      b.rotation.z = Math.sin(t * 0.5) * 0.1
    } else if (pet === 'bunny') b.position.y = st.current.v > 0.4 ? Math.abs(Math.sin(t * 1.4)) * 0.22 : 0
    else {
      b.position.y = st.current.v > 0.4 ? Math.abs(Math.sin(t * 2)) * 0.04 : 0
      b.rotation.z = pet === 'penguin' || pet === 'duckling' ? Math.sin(t * 2) * 0.18 : 0
    }
  })
  return (
    <group ref={ref}>
      {!kind.fly && <mesh rotation-x={-Math.PI / 2} position-y={0.02}><circleGeometry args={[0.28, 16]} /><meshBasicMaterial color="#000" transparent opacity={0.22} depthWrite={false} /></mesh>}
      <group ref={body}><Bake k={`pet.${pet}`}><Model pet={pet} /></Bake></group>
      {kind.special && <pointLight color={kind.c[1]} intensity={2.5} distance={4} position={[0, 0.6, 0.3]} />}
    </group>
  )
})

const eye = (x: number, y: number, z: number, glow = 0, c = '#15131a') => [1, -1].map((s) => <Ball key={s} s={[0.045, 0.05, 0.03]} at={[x * s, y, z]} c={c} glow={glow} />)
/** Four little legs. */
const legs = (c: string, w: number, l: number, h = 0.14) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => <Cyl key={`${a}${b}`} s={[0.07, h, 0.07]} at={[a * w, h / 2, b * l]} c={c} />)

/** Each pet faces +z, about knee high. */
function Model({ pet }: { pet: PetId }) {
  const [a, b] = PETS[pet].c
  switch (pet) {
    case 'kitten':
    case 'blackcat': {
      const glow = pet === 'blackcat'
      return (
        <>
          <Ball s={[0.24, 0.22, 0.4]} at={[0, 0.25, 0]} c={a} />
          {legs(a, 0.07, 0.12)}
          <Ball s={[0.26, 0.24, 0.24]} at={[0, 0.42, 0.2]} c={a} />
          <Ball s={[0.13, 0.08, 0.06]} at={[0, 0.37, 0.31]} c={glow ? a : b} />
          {[1, -1].map((s) => <Cone key={s} s={[0.08, 0.1, 0.06]} at={[0.08 * s, 0.56, 0.18]} c={a} />)}
          {eye(0.055, 0.44, 0.31, glow ? 1 : 0, glow ? b : '#15131a')}
          <Cyl s={[0.04, 0.32, 0.04]} at={[0, 0.4, -0.25]} rotation-x={-0.6} c={a} />
        </>
      )
    }
    case 'puppy':
    case 'corgi': {
      const short = pet === 'corgi'
      return (
        <>
          <Ball s={[0.28, 0.24, 0.46]} at={[0, short ? 0.2 : 0.26, 0]} c={a} />
          <Ball s={[0.2, 0.16, 0.3]} at={[0, short ? 0.18 : 0.24, 0.04]} c={b} />
          {legs(a, 0.08, 0.14, short ? 0.09 : 0.15)}
          <Ball s={[0.26, 0.25, 0.26]} at={[0, short ? 0.38 : 0.45, 0.22]} c={a} />
          <Ball s={[0.13, 0.1, 0.14]} at={[0, short ? 0.34 : 0.41, 0.34]} c={b} />
          <Ball s={[0.05, 0.04, 0.03]} at={[0, short ? 0.37 : 0.44, 0.41]} c="#15131a" />
          {[1, -1].map((s) => short ? <Cone key={s} s={[0.1, 0.14, 0.06]} at={[0.08 * s, 0.53, 0.2]} c={a} /> : <Ball key={s} s={[0.07, 0.16, 0.1]} at={[0.13 * s, 0.42, 0.2]} c={'#8a5a3a'} />)}
          {eye(0.06, short ? 0.41 : 0.48, 0.33)}
          <Cyl s={[0.05, 0.16, 0.05]} at={[0, short ? 0.3 : 0.36, -0.25]} rotation-x={-0.9} c={a} />
        </>
      )
    }
    case 'bunny':
      return (
        <>
          <Ball s={[0.26, 0.26, 0.32]} at={[0, 0.17, 0]} c={a} />
          <Ball s={[0.22, 0.21, 0.21]} at={[0, 0.33, 0.13]} c={a} />
          {[1, -1].map((s) => <Ball key={s} s={[0.06, 0.24, 0.05]} at={[0.05 * s, 0.53, 0.1]} rotation-z={0.15 * s} c={a} />)}
          {[1, -1].map((s) => <Ball key={s} s={[0.03, 0.16, 0.02]} at={[0.05 * s, 0.53, 0.125]} rotation-z={0.15 * s} c={b} />)}
          {eye(0.055, 0.36, 0.23)}
          <Ball s={[0.04, 0.03, 0.03]} at={[0, 0.31, 0.24]} c={b} />
          <Ball s={[0.1, 0.1, 0.1]} at={[0, 0.17, -0.17]} c="#ffffff" />
        </>
      )
    case 'chick':
    case 'owl':
      return (
        <>
          <Ball s={[0.26, 0.3, 0.26]} at={[0, 0, 0]} c={a} />
          <Ball s={[0.18, 0.2, 0.1]} at={[0, -0.02, 0.09]} c={b} />
          {[1, -1].map((s) => <Ball key={s} s={[0.05, 0.18, 0.2]} at={[0.14 * s, 0, -0.02]} rotation-z={0.5 * s} c={pet === 'owl' ? '#6a4a3a' : '#ffd166'} />)}
          {eye(0.06, 0.06, 0.12, 0, pet === 'owl' ? '#ffd166' : '#15131a')}
          {pet === 'owl' && eye(0.06, 0.06, 0.135, 0)}
          <Cone s={[0.05, 0.07, 0.05]} at={[0, 0.0, 0.15]} rotation-x={Math.PI / 2} c="#ff9f43" />
          {pet === 'owl' && [1, -1].map((s) => <Cone key={s} s={[0.05, 0.08, 0.04]} at={[0.08 * s, 0.17, 0]} c={a} />)}
        </>
      )
    case 'duckling':
      return (
        <>
          <Ball s={[0.24, 0.2, 0.3]} at={[0, 0.14, 0]} c={a} />
          <Ball s={[0.17, 0.17, 0.17]} at={[0, 0.3, 0.1]} c={a} />
          <Box s={[0.1, 0.03, 0.1]} at={[0, 0.28, 0.21]} c={b} />
          {eye(0.05, 0.33, 0.17)}
          {[1, -1].map((s) => <Box key={s} s={[0.06, 0.02, 0.08]} at={[0.05 * s, 0.01, 0.03]} c={b} />)}
        </>
      )
    case 'penguin':
      return (
        <>
          <Ball s={[0.28, 0.42, 0.26]} at={[0, 0.24, 0]} c={a} />
          <Ball s={[0.2, 0.32, 0.12]} at={[0, 0.22, 0.08]} c={b} />
          <Ball s={[0.2, 0.18, 0.2]} at={[0, 0.48, 0.02]} c={a} />
          {eye(0.04, 0.5, 0.1, 0, '#ffffff')}
          <Cone s={[0.05, 0.08, 0.05]} at={[0, 0.46, 0.13]} rotation-x={Math.PI / 2} c="#ff9f43" />
          {[1, -1].map((s) => <Ball key={s} s={[0.04, 0.2, 0.1]} at={[0.15 * s, 0.26, 0]} rotation-z={0.3 * s} c={a} />)}
          {[1, -1].map((s) => <Box key={s} s={[0.07, 0.02, 0.1]} at={[0.06 * s, 0.01, 0.04]} c="#ff9f43" />)}
        </>
      )
    case 'fox':
    case 'panda':
      return (
        <>
          <Ball s={[0.26, 0.22, 0.44]} at={[0, 0.26, 0]} c={a} />
          {legs(pet === 'panda' ? b : a, 0.08, 0.13, 0.16)}
          <Ball s={[0.25, 0.22, 0.24]} at={[0, 0.44, 0.22]} c={a} />
          <Cone s={[0.11, 0.12, 0.14]} at={[0, 0.4, 0.36]} rotation-x={Math.PI / 2} c={pet === 'panda' ? '#f6f4ee' : a} />
          <Ball s={[0.04, 0.035, 0.03]} at={[0, 0.41, 0.43]} c="#15131a" />
          {[1, -1].map((s) => <Cone key={s} s={[0.09, 0.13, 0.05]} at={[0.08 * s, 0.6, 0.2]} c={pet === 'panda' ? b : a} />)}
          {eye(0.06, 0.47, 0.33)}
          {/* The big tail, striped for the panda */}
          {[0, 1, 2].map((i) => <Ball key={i} s={[0.15, 0.15, 0.17]} at={[0, 0.36 + i * 0.06, -0.26 - i * 0.12]} c={pet === 'panda' && i % 2 ? b : i === 2 ? (pet === 'fox' ? '#ffffff' : a) : a} />)}
        </>
      )
    case 'reindeer':
      return (
        <>
          <Ball s={[0.28, 0.26, 0.46]} at={[0, 0.34, 0]} c={a} />
          {legs(a, 0.08, 0.15, 0.24)}
          <Cyl s={[0.1, 0.22, 0.1]} at={[0, 0.5, 0.18]} rotation-x={0.4} c={a} />
          <Ball s={[0.2, 0.2, 0.24]} at={[0, 0.62, 0.26]} c={a} />
          <Ball s={[0.07, 0.07, 0.07]} at={[0, 0.59, 0.39]} c={b} glow={1} />
          {eye(0.06, 0.66, 0.34)}
          {[1, -1].map((s) => <group key={s}><Cyl s={[0.025, 0.24, 0.025]} at={[0.08 * s, 0.82, 0.22]} rotation-z={-0.4 * s} c="#d9b98a" /><Cyl s={[0.02, 0.12, 0.02]} at={[0.14 * s, 0.86, 0.26]} rotation-x={0.6} c="#d9b98a" /></group>)}
        </>
      )
    case 'dragon':
      return (
        <>
          <Ball s={[0.24, 0.24, 0.4]} at={[0, 0, 0]} c={a} glow={0.3} />
          <Ball s={[0.2, 0.18, 0.22]} at={[0, 0.12, 0.22]} c={a} glow={0.3} />
          {eye(0.05, 0.16, 0.31, 1, '#ffffff')}
          {[1, -1].map((s) => <Cone key={s} s={[0.04, 0.12, 0.04]} at={[0.06 * s, 0.26, 0.18]} c={b} glow={0.8} />)}
          {[1, -1].map((s) => <Box key={s} s={[0.36, 0.02, 0.22]} at={[0.24 * s, 0.08, -0.02]} rotation-z={0.4 * s} c={b} glow={0.6} />)}
          {[0, 1, 2].map((i) => <Cone key={i} s={[0.08 - i * 0.02, 0.18, 0.08 - i * 0.02]} at={[0, -0.02, -0.26 - i * 0.14]} rotation-x={-Math.PI / 2} c={a} glow={0.3} />)}
        </>
      )
    case 'unicorn':
      return (
        <>
          <Ball s={[0.28, 0.26, 0.46]} at={[0, 0.34, 0]} c={a} />
          {legs(a, 0.08, 0.15, 0.24)}
          <Cyl s={[0.1, 0.24, 0.1]} at={[0, 0.5, 0.18]} rotation-x={0.4} c={a} />
          <Ball s={[0.19, 0.2, 0.26]} at={[0, 0.62, 0.27]} c={a} />
          <Cone s={[0.04, 0.2, 0.04]} at={[0, 0.8, 0.32]} rotation-x={0.5} c="#ffe08a" glow={1} />
          {eye(0.06, 0.66, 0.35)}
          {(['#4ff0b4', '#3fd3e6', '#6d8bff', '#b06bff', '#ff6bc8'] as const).map((c, i) => <Ball key={c} s={[0.05, 0.12, 0.08]} at={[0, 0.68 - i * 0.06, 0.18 - i * 0.06]} c={c} glow={0.8} />)}
          {(['#b06bff', '#6d8bff', '#4ff0b4'] as const).map((c, i) => <Ball key={c} s={[0.07, 0.16, 0.07]} at={[0, 0.4 - i * 0.06, -0.28 - i * 0.04]} c={c} glow={0.8} />)}
        </>
      )
  }
}
