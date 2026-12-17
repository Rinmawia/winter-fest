import { useFrame } from '@react-three/fiber'
import { type AvatarLook, CATWALK, MAIN_SCREEN, RAMP, SIDE_SCREEN, STAGE, sanitizeLook } from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import type * as THREE from 'three'
import { ExtrudeGeometry, Shape } from 'three'
import { newPose } from '../lib/runtime.ts'
import { Avatar, Band, Guitar } from './Avatar.tsx'
import { Bake, Ball, Box, Cyl, Live, Many, type Placed } from './prims.tsx'

const DECK = '#1a2433'
const STEEL = '#3a475a'
const EDGE = '#ffb84d'

export function Stage() {
  const w = STAGE.x * 2
  const d = STAGE.front - STAGE.back
  const rampLen = RAMP.z1 - RAMP.z0
  const slope = Math.atan2(STAGE.h, rampLen)
  return (
    <group>
      <Bake>
      <Box s={[w, STAGE.h, d]} at={[0, STAGE.h / 2, (STAGE.front + STAGE.back) / 2]} c={DECK} />
      <Box s={[w, 0.08, 0.1]} at={[0, STAGE.h - 0.02, STAGE.front + 0.02]} c={EDGE} glow={1} />
      {/* Catwalk into the pit, then the ramp down to the ground */}
      <Box s={[CATWALK.x * 2, STAGE.h, CATWALK.z1 - CATWALK.z0]} at={[0, STAGE.h / 2, (CATWALK.z0 + CATWALK.z1) / 2]} c="#223047" />
      <mesh geometry={RAMP_GEO} position={[0, 0, RAMP.z0]} rotation-y={-Math.PI / 2}>
        <meshLambertMaterial color="#223047" />
      </mesh>
      {[CATWALK.x, -CATWALK.x].map((x) => (
        <group key={x}>
          <Box s={[0.08, 0.08, CATWALK.z1 - CATWALK.z0]} at={[x, STAGE.h, (CATWALK.z0 + CATWALK.z1) / 2]} c="#5ff0b0" glow={1} />
          <Box s={[0.08, 0.08, Math.hypot(rampLen, STAGE.h)]} at={[x, STAGE.h / 2, (RAMP.z0 + RAMP.z1) / 2]} rotation-x={slope} c="#5ff0b0" glow={1} />
        </group>
      ))}

      {/* Screen wall */}
      <Box s={[18, 12, 1.2]} at={[0, 6, -7.35]} c="#0d141e" />
      <Frame w={MAIN_SCREEN.w} h={MAIN_SCREEN.h} at={[0, MAIN_SCREEN.y, MAIN_SCREEN.z]} />
      {[1, -1].map((x) => (
        <group key={x} position={[x * SIDE_SCREEN.x, 0, SIDE_SCREEN.z]} rotation-y={-x * SIDE_SCREEN.tilt}>
          <Box s={[SIDE_SCREEN.w + 0.3, SIDE_SCREEN.h + 0.3, 0.3]} at={[0, SIDE_SCREEN.y, -0.2]} c="#0d141e" />
          <Box s={[0.35, SIDE_SCREEN.y, 0.35]} at={[x * 2.6, SIDE_SCREEN.y / 2, -0.5]} c={STEEL} />
        </group>
      ))}
      </Bake>
      <Truss />
      <Speakers />
      <Performers />
    </group>
  )
}

const RAMP_GEO = (() => {
  const s = new Shape()
  s.moveTo(0, 0)
  s.lineTo(RAMP.z1 - RAMP.z0, 0)
  s.lineTo(0, STAGE.h)
  s.closePath()
  return new ExtrudeGeometry(s, { depth: RAMP.x * 2, bevelEnabled: false }).translate(0, 0, -RAMP.x)
})()

function Frame({ w, h, at }: { w: number; h: number; at: [number, number, number] }) {
  return (
    <group position={at}>
      {[1, -1].map((k) => (
        <group key={k}>
          <Box s={[w + 0.5, 0.25, 0.3]} at={[0, k * (h / 2 + 0.12), 0]} c={STEEL} />
          <Box s={[0.25, h, 0.3]} at={[k * (w / 2 + 0.12), 0, 0]} c={STEEL} />
        </group>
      ))}
    </group>
  )
}

function Truss() {
  const bars = useMemo(() => {
    const out: Placed[] = []
    for (const x of [-11.6, 11.6]) for (const z of [-7.6, 3.6]) out.push({ at: [x, 6.5, z], s: [0.4, 13, 0.4] })
    for (const z of [-7.6, 3.6]) out.push({ at: [0, 13, z], s: [23.6, 0.5, 0.5] })
    for (const x of [-11.6, -4, 4, 11.6]) out.push({ at: [x, 13, -2], s: [0.4, 0.4, 11.2] })
    // Light towers at the edge of the stage field
    for (const [x, z] of [[-22, -4.5], [22, -4.5], [-20, 14], [20, 14]]) {
      out.push({ at: [x, 4.5, z], s: [0.5, 9, 0.5] }, { at: [x, 9, z], s: [2, 0.4, 0.6] })
    }
    return out
  }, [])
  return <Many kind="box" items={bars} c={STEEL} />
}

function Speakers() {
  const boxes: Placed[] = []
  const cones: Placed[] = []
  for (const x of [-10.8, 10.8]) for (let i = 0; i < 3; i++) {
    boxes.push({ at: [x, STAGE.h + 0.65 + i * 1.32, 2.2], s: [1.9, 1.26, 1.8] })
    cones.push({ at: [x, STAGE.h + 0.65 + i * 1.32, 3.12], s: [0.9, 0.9, 0.12] })
  }
  return <><Many kind="box" items={boxes} c="#10161f" /><Many kind="ball" items={cones} c="#39465a" /></>
}

const L = (v: Partial<AvatarLook>) => sanitizeLook(v)
const BAND: { at: [number, number, number]; ry?: number; anim: number; look: AvatarLook; kit: 'mic' | 'guitar' | 'bass' | 'drums' | 'keys' }[] = [
  { at: [0, 0, 2.2], anim: Band.sing, kit: 'mic', look: L({ skin: '#b97a4e', hair: 'afro', hairColor: '#d8345f', outfit: 'suit', top: '#ffd166', accessories: ['glasses'] }) },
  { at: [-4.6, 0, 1], ry: 0.25, anim: Band.guitar, kit: 'guitar', look: L({ skin: '#ffe0c7', hair: 'spiky', hairColor: '#3c7dff', outfit: 'tee', top: '#1d2530', bottom: '#7b4bd6', accessories: [] }) },
  { at: [4.6, 0, 1], ry: -0.25, anim: Band.guitar, kit: 'bass', look: L({ skin: '#8a5535', hair: 'long', hairColor: '#17130f', outfit: 'hoodie', top: '#1f7a5c', bottom: '#1d2530', accessories: ['beanie'] }) },
  { at: [0, 0.6, -3.6], anim: Band.drums, kit: 'drums', look: L({ skin: '#dda374', hair: 'short', hairColor: '#a8622c', outfit: 'tee', top: '#e5383b', bottom: '#1d2530', accessories: ['headphones'] }) },
  { at: [-7.4, 0, -2.6], ry: 0.4, anim: Band.keys, kit: 'keys', look: L({ skin: '#f3c6a0', hair: 'bun', hairColor: '#e8c26a', outfit: 'dress', top: '#2f6fed', accessories: [] }) },
]

function Performers() {
  return (
    <group position-y={STAGE.h}>
      <Bake>
      <Box s={[4.4, 0.6, 3.4]} at={[0, 0.3, -3.4]} c="#26354d" />
      {[-2.6, 2.6].map((x) => <Box key={x} s={[1.2, 0.5, 0.7]} at={[x, 0.25, 3.2]} rotation-x={-0.5} c="#10161f" />)}
      <Box s={[1.5, 1.3, 0.8]} at={[-5.6, 0.65, -1.2]} c="#10161f" />
      <Box s={[1.5, 1.3, 0.8]} at={[6, 0.65, -1.2]} c="#10161f" />
      </Bake>
      {BAND.map((b, i) => <Performer key={i} {...b} />)}
    </group>
  )
}

function Performer({ at, ry = 0, anim, look, kit }: (typeof BAND)[number]) {
  const pose = useMemo(() => newPose(anim), [anim])
  return (
    <group position={at} rotation-y={ry}>
      <Avatar look={look} pose={pose} hold={null} />
      <Bake>
      {kit === 'mic' && (<><Cyl s={[0.05, 1.5, 0.05]} at={[0, 0.75, 0.5]} c={STEEL} /><Cyl s={[0.5, 0.05, 0.5]} at={[0, 0.03, 0.5]} c={STEEL} /><Ball s={[0.13, 0.13, 0.13]} at={[0, 1.54, 0.46]} c="#9aa6b2" /></>)}
      {(kit === 'guitar' || kit === 'bass') && <group position={[-0.08, 1, 0.26]} rotation-z={-1.15}><Guitar c={kit === 'guitar' ? '#e5383b' : '#38a3ff'} /></group>}
      {kit === 'drums' && <Drums />}
      {kit === 'keys' && (<><Box s={[1.7, 0.12, 0.5]} at={[0, 0.98, 0.55]} c="#10161f" /><Box s={[1.55, 0.05, 0.28]} at={[0, 1.06, 0.48]} c="#eef4f7" /><Box s={[0.08, 0.95, 0.3]} at={[0.7, 0.48, 0.55]} c={STEEL} /><Box s={[0.08, 0.95, 0.3]} at={[-0.7, 0.48, 0.55]} c={STEEL} /></>)}
      </Bake>
    </group>
  )
}

function Drums() {
  const cymbals = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    cymbals.current.children.forEach((c, i) => { c.rotation.x = 0.2 + Math.sin(clock.elapsedTime * 13 + i * 2) * 0.08 })
  })
  return (
    <group position-z={0.75}>
      <Cyl s={[1, 0.6, 1]} at={[0, 0.5, 0.25]} rotation-x={Math.PI / 2} c="#e5383b" />
      <Cyl s={[0.9, 0.02, 0.9]} at={[0, 0.5, 0.56]} rotation-x={Math.PI / 2} c="#eef4f7" />
      {[[-0.32, 1.1, 0.2], [0.32, 1.1, 0.2], [-0.75, 0.75, -0.2], [0.8, 0.7, -0.2]].map((p, i) => <Cyl key={i} s={[0.5, 0.32, 0.5]} at={p as [number, number, number]} c="#c2272f" />)}
      <Live><group ref={cymbals}>
        {[[-1, 1.5, 0.2], [1, 1.5, 0.2]].map((p, i) => <Cyl key={i} s={[0.8, 0.03, 0.8]} at={p as [number, number, number]} c="#ffd166" glow={0.3} />)}
      </group></Live>
      {[-1, 1].map((x) => <Cyl key={x} s={[0.05, 1.5, 0.05]} at={[x, 0.75, 0.2]} c={STEEL} />)}
      <Cyl s={[0.5, 0.5, 0.5]} at={[0, 0.25, -0.75]} c="#10161f" />
    </group>
  )
}
