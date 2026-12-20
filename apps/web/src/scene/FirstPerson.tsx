import { useFrame, useThree } from '@react-three/fiber'
import { isMelee, isWeapon, kitOf } from '@winter-fest/shared'
import { useRef } from 'react'
import * as THREE from 'three'
import { inMatch, myLoadout } from '../lib/actions.ts'
import { input, me } from '../lib/runtime.ts'
import { get, useStore } from '../lib/store.ts'
import { HeldItem } from './Avatar.tsx'

/**
 * The gun in your hands in first person, low on the right of the view. It sways as you move,
 * kicks back when it fires, and drops away when you are splatted.
 */
export function FirstPersonGun() {
  const camera = useThree((s) => s.camera)
  const hold = useStore((s) => s.hold)
  const on = useStore((s) => inMatch(s) && !s.war.out.includes(s.myId))
  const kit = useStore((s) => kitOf(myLoadout(s)))
  const root = useRef<THREE.Group>(null!)
  const t = useRef(0)
  const kick = useRef(0)
  const mag = useRef<THREE.Group>(null!)
  useFrame((_, dt) => {
    const g = root.current
    if (!g) return
    g.position.copy(camera.position)
    g.quaternion.copy(camera.quaternion)
    const moving = Math.hypot(input.stick.x, input.stick.y) > 0.1 || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some((k) => input.keys.has(k))
    t.current += dt * (moving ? 9 : 2)
    const shot = performance.now() - me.pose.shot
    kick.current = shot < 120 ? 1 - shot / 120 : 0
    const s = get()
    const gun = g.children[0]
    if (!gun) return
    // Through the scope the gun steps aside
    const scoped = s.scope ? 1 : 0
    // A reload dips the gun and tips it over; a melee swing slashes across the view
    const r = s.reload
    const dip = r ? Math.sin(Math.min(1, (performance.now() - r.at) / (r.until - r.at)) * Math.PI) : 0
    const sw = performance.now() - me.pose.kick
    const slash = s.hold && isMelee(s.hold) && sw < 320 ? Math.sin((sw / 320) * Math.PI) : 0
    gun.position.set(0.26 - scoped * 0.26 - slash * 0.22, -0.27 + Math.abs(Math.sin(t.current)) * (moving ? 0.018 : 0.006) - dip * 0.14 + slash * 0.08, -0.52 + kick.current * 0.07 - slash * 0.12)
    gun.rotation.set(kick.current * 0.12 - dip * 0.5 - slash * 1.2, Math.PI + Math.sin(t.current * 0.5) * 0.012, dip * 0.7 + slash * 0.9)
    gun.visible = !scoped
    // The old magazine drops out of sight, a fresh one comes up and clicks home
    const k = r ? Math.min(1, (performance.now() - r.at) / (r.until - r.at)) : -1
    const m = mag.current
    m.visible = k >= 0 && (k < 0.3 || (k > 0.5 && k < 0.82))
    m.position.y = 0.02 - (k < 0.3 ? (k / 0.3) ** 2 * 0.4 : k < 0.82 ? Math.max(0, 1 - (k - 0.5) / 0.32) * 0.34 : 0)
    m.rotation.x = k < 0.3 ? k * 1.2 : 0
  }, -1)
  if (!on || !hold || !isWeapon(hold)) return null
  return (
    <group ref={root}>
      <group renderOrder={10}>
        <HeldItem item={hold} kit={kit} />
        <group ref={mag} visible={false} position={[0, 0.02, 0.2]}>
          <mesh position-y={-0.08}><boxGeometry args={[0.06, 0.16, 0.09]} /><meshStandardMaterial color="#2a303b" roughness={0.5} /></mesh>
          <mesh position-y={-0.01}><boxGeometry args={[0.064, 0.025, 0.094]} /><meshStandardMaterial color="#5fe9ff" emissive="#5fe9ff" emissiveIntensity={0.6} /></mesh>
        </group>
      </group>
    </group>
  )
}
