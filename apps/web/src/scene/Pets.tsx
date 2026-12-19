import { useFrame } from '@react-three/fiber'
import { Anim, inArena, PETS, type PetId, type PetKind } from '@winter-fest/shared'
import { memo, useRef } from 'react'
import * as THREE from 'three'
import { seat } from '../lib/fun.ts'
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
/** Pets wait out Gel Blaster War and the rides, and come back to the owner's side after. */
const RIDING: ReadonlySet<number> = new Set([Anim.seat, Anim.swing, Anim.slide])
const away = (o: Ent, mine: boolean) =>
  inArena(o.pos.z) || (mine ? !!seat.on && seat.on.kind !== 'bench' && seat.on.kind !== 'gym' : RIDING.has(o.anim))
const Pet = memo(function Pet({ owner, pet, slot, mine }: { owner: string; pet: PetId; slot: number; mine: boolean }) {
  const ref = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const kind = PETS[pet] as PetKind
  const st = useRef({ ready: false, v: 0, t: Math.random() * 10 })
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const o: Ent | undefined = mine ? me : ents.get(owner)
    const g = ref.current
    if (!o || away(o, mine)) {
      st.current.ready = false
      return void (g.visible = false)
    }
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

/** Two eyes with a catch light each, so they read as alive from a few metres away. */
const eye = (x: number, y: number, z: number, glow = 0, c = '#15131a', k = 1) => [1, -1].map((s) => (
  <group key={`e${s}`}>
    <Ball s={[0.06 * k, 0.07 * k, 0.035]} at={[x * s, y, z]} c={c} glow={glow} />
    <Ball s={[0.022 * k, 0.022 * k, 0.012]} at={[x * s + 0.012 * s * k, y + 0.017 * k, z + 0.017]} c="#ffffff" glow={1} />
  </group>
))
const cheeks = (x: number, y: number, z: number) => [1, -1].map((s) => <Ball key={`c${s}`} s={[0.06, 0.035, 0.02]} at={[x * s, y, z]} c="#ff9fb4" />)
const whiskers = (x: number, y: number, z: number, c: string) => [1, -1].flatMap((s) => [0.12, -0.08].map((r) => <Box key={`w${s}${r}`} s={[0.13, 0.006, 0.006]} at={[x * s, y + r * 0.1, z]} rotation-z={r * s} c={c} />))
/** Four little legs with rounder paws at the bottom. */
const legs = (c: string, w: number, l: number, h = 0.14, paw = c) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => (
  <group key={`${a}${b}`}>
    <Cyl s={[0.075, h, 0.075]} at={[a * w, h / 2 + 0.02, b * l]} c={c} />
    <Ball s={[0.09, 0.05, 0.11]} at={[a * w, 0.025, b * l + 0.015]} c={paw} />
  </group>
))
/** A tail that curls up from `at`, in `n` pieces. */
const tail = (at: [number, number, number], c: string, tip: string, n = 3, w = 0.05, len = 0.13) => Array.from({ length: n }, (_, i) => {
  const a = -0.7 + i * 0.55
  return <Cyl key={`t${i}`} s={[w - i * 0.006, len, w - i * 0.006]} at={[at[0], at[1] + i * len * 0.75, at[2] - Math.max(0, 2 - i) * len * 0.35]} rotation-x={a} c={i === n - 1 ? tip : c} />
})

/** Each pet faces +z, about knee high, round and soft like the avatars. */
function Model({ pet }: { pet: PetId }) {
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
          {legs(a, 0.075, 0.12, 0.16, soft)}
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
          {tail([0, 0.3, -0.2], a, glow ? a : b, 3, 0.055, 0.14)}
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
          {legs(a, 0.085, 0.14, h, b)}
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
          {short ? <Ball s={[0.11, 0.1, 0.1]} at={[0, h + 0.2, -0.24]} c={a} /> : tail([0, h + 0.17, -0.22], a, b, 3, 0.05, 0.11)}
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
          {[1, -1].map((s) => <Ball key={s} s={[0.06, 0.2, 0.22]} at={[0.145 * s, -0.01, -0.02]} rotation-z={0.5 * s} c={owl ? '#6a4a3a' : '#ffc94d'} />)}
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
          {legs(panda ? b : a, 0.08, 0.13, 0.17, panda ? b : b)}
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
          {/* The big tail, ringed on the red panda */}
          {[0, 1, 2, 3].map((i) => <Ball key={`t${i}`} s={[0.16 - i * 0.01, 0.16 - i * 0.01, 0.17]} at={[0, 0.34 + i * 0.07, -0.26 - i * 0.11]} c={panda ? (i % 2 ? b : '#e07a3a') : i === 3 ? '#ffffff' : a} />)}
        </>
      )
    }
    case 'reindeer':
      return (
        <>
          <Ball s={[0.29, 0.27, 0.47]} at={[0, 0.36, 0]} c={a} />
          <Ball s={[0.19, 0.18, 0.16]} at={[0, 0.4, 0.17]} c="#f6ead2" />
          {legs(a, 0.08, 0.15, 0.24, '#3a2a20')}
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
          {/* Wings in two panels each, and a row of spikes down the back */}
          {[1, -1].map((s) => <group key={`w${s}`}>
            <Box s={[0.3, 0.018, 0.2]} at={[0.22 * s, 0.1, -0.02]} rotation-z={0.5 * s} c={b} glow={0.6} />
            <Box s={[0.22, 0.016, 0.16]} at={[0.42 * s, 0.24, -0.06]} rotation-z={0.9 * s} c={b} glow={0.6} />
            <Cyl s={[0.025, 0.5, 0.025]} at={[0.3 * s, 0.17, 0.06]} rotation-z={(Math.PI / 2 - 0.65) * s} c={a} glow={0.3} />
          </group>)}
          {[0, 1, 2, 3].map((i) => <Cone key={`s${i}`} s={[0.05, 0.08, 0.05]} at={[0, 0.13 - i * 0.02, 0.08 - i * 0.1]} c={b} glow={0.7} />)}
          {[0, 1, 2].map((i) => <Cone key={i} s={[0.09 - i * 0.025, 0.18, 0.09 - i * 0.025]} at={[0, -0.03 - i * 0.02, -0.26 - i * 0.14]} rotation-x={-Math.PI / 2} c={a} glow={0.3} />)}
          <Cone s={[0.08, 0.08, 0.02]} at={[0, -0.06, -0.62]} rotation-x={-Math.PI / 2} c={b} glow={0.8} />
        </>
      )
    case 'unicorn':
      return (
        <>
          <Ball s={[0.29, 0.27, 0.47]} at={[0, 0.36, 0]} c={a} />
          {legs(a, 0.08, 0.15, 0.24, '#f2bf2f')}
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
          {(['#ff6bc8', '#b06bff', '#6d8bff', '#4ff0b4'] as const).map((c, i) => <Ball key={`t${c}`} s={[0.08, 0.17, 0.08]} at={[0, 0.42 - i * 0.07, -0.28 - i * 0.035]} c={c} glow={0.8} />)}
        </>
      )
  }
}
