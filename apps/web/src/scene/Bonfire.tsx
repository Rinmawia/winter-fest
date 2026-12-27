import { reach } from '../lib/farSight.ts'
import { useFrame } from '@react-three/fiber'
import { BONFIRES, hill } from '@winter-fest/shared'
import { useRef } from 'react'
import * as THREE from 'three'
import { Bake, Ball, Box, Cyl } from './prims.tsx'

/**
 * Bonfires in the park (Rin, 2026-12-24): a ring of stones, logs stood up like a tent, flames that flicker,
 * sparks and smoke going up, and two logs to sit on. No lamp of its own: the flames glow (see performance notes).
 */
const FAR = 60
const FLAMES = [
  { x: 0, z: 0, h: 1.25, r: 0.42, c: '#ff5a14' },
  { x: 0.12, z: 0.08, h: 0.9, r: 0.3, c: '#ff9a2a' },
  { x: -0.12, z: -0.06, h: 0.8, r: 0.28, c: '#ff9a2a' },
  { x: 0, z: 0, h: 0.55, r: 0.2, c: '#ffe27a' },
]
export function Bonfires() {
  return <>{BONFIRES.map((b, i) => <Bonfire key={i} x={b.x} z={b.z} seed={i * 1.7} />)}</>
}
function Bonfire({ x, z, seed }: { x: number; z: number; seed: number }) {
  const root = useRef<THREE.Group>(null!)
  const flames = useRef<THREE.Group>(null!)
  const sparks = useRef<THREE.Group>(null!)
  const smoke = useRef<THREE.Group>(null!)
  const y = hill(x)
  useFrame(({ camera, clock }) => {
    const on = Math.hypot(camera.position.x - x, camera.position.z - z) < reach(FAR)
    root.current.visible = on
    if (!on) return
    const t = clock.elapsedTime + seed
    flames.current.children.forEach((f, i) => {
      const k = 1 + Math.sin(t * (7 + i * 1.3)) * 0.12 + Math.sin(t * (13 + i)) * 0.07
      f.scale.set(FLAMES[i].r * (2 - k), FLAMES[i].h * k, FLAMES[i].r * (2 - k))
      f.position.y = f.scale.y / 2
      f.rotation.y = t * (0.6 + i * 0.3)
    })
    sparks.current.children.forEach((s, i) => {
      const u = (t * 0.55 + i / 6) % 1
      s.position.set(Math.sin(i * 2.4 + t) * 0.35 * u, 0.4 + u * 2.4, Math.cos(i * 1.9 + t * 0.8) * 0.35 * u)
      s.scale.setScalar(0.04 * (1 - u) + 0.01)
    })
    smoke.current.children.forEach((c, i) => {
      const u = (t * 0.22 + i / 5) % 1
      c.position.set(Math.sin(t * 0.4 + i) * 0.4 * u, 1.3 + u * 3.2, u * 0.5)
      c.scale.setScalar(0.25 + u * 0.8)
      ;((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.22 * (1 - u)
    })
  }, -4)
  return (
    <group ref={root} position={[x, y, z]}>
      <Bake>
        {/* Stones round the fire, ash and embers inside */}
        {Array.from({ length: 11 }, (_, k) => { const a = (k / 11) * Math.PI * 2; return <Ball key={k} s={[0.26, 0.18, 0.22]} at={[Math.cos(a) * 0.78, 0.07, Math.sin(a) * 0.78]} rotation-y={a} c={k % 3 ? '#6b6f78' : '#80848c'} /> })}
        <Cyl s={[1.3, 0.04, 1.3]} at={[0, 0.02, 0]} c="#2a2624" />
        <Cyl s={[0.9, 0.03, 0.9]} at={[0, 0.05, 0]} c="#ff4a10" glow={1} />
        {/* Logs stood up like a tent */}
        {Array.from({ length: 6 }, (_, k) => { const a = (k / 6) * Math.PI * 2; return <group key={k} position={[Math.cos(a) * 0.32, 0.38, Math.sin(a) * 0.32]} rotation-y={-a}><Cyl s={[0.09, 0.85, 0.09]} at={[0, 0, 0]} rotation-z={0.42} c={k % 2 ? '#5a3a22' : '#4a2f1c'} /></group> })}
        {[0, 1].map((k) => <Box key={k} s={[0.9, 0.1, 0.12]} at={[0, 0.1, (k - 0.5) * 0.3]} rotation-y={0.5 + k} c="#3a2416" />)}
        {/* Two logs to sit on */}
        {[0.9, 3.9].map((a) => <group key={a} position={[Math.cos(a) * 2.1, 0.22, Math.sin(a) * 2.1]} rotation-y={-a + Math.PI / 2}><Cyl s={[0.44, 1.6, 0.44]} at={[0, 0, 0]} rotation-z={Math.PI / 2} c="#6b4428" /><Cyl s={[0.36, 0.01, 0.36]} at={[0.805, 0, 0]} rotation-z={Math.PI / 2} c="#c89a6a" /><Cyl s={[0.36, 0.01, 0.36]} at={[-0.805, 0, 0]} rotation-z={Math.PI / 2} c="#c89a6a" /></group>)}
      </Bake>
      <group ref={flames} position={[0, 0.12, 0]}>
        {FLAMES.map((f, i) => <mesh key={i} position={[f.x, 0, f.z]}><coneGeometry args={[1, 1, 7, 1, true]} /><meshBasicMaterial color={f.c} toneMapped={false} transparent opacity={0.9} depthWrite={false} side={THREE.DoubleSide} forceSinglePass /></mesh>)}
      </group>
      <group ref={sparks}>
        {[0, 1, 2, 3, 4, 5].map((i) => <mesh key={i}><sphereGeometry args={[1, 5, 4]} /><meshBasicMaterial color="#ffc15a" toneMapped={false} /></mesh>)}
      </group>
      <group ref={smoke}>
        {[0, 1, 2, 3, 4].map((i) => <mesh key={i}><sphereGeometry args={[1, 8, 6]} /><meshBasicMaterial color="#9aa0a8" transparent opacity={0.2} depthWrite={false} /></mesh>)}
      </group>
    </group>
  )
}
