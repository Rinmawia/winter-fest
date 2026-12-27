import { useFrame } from '@react-three/fiber'
import { Anim, DEFAULT_LOOK, RN_GRILL, RN_LAP, RN_RISE, groundAt, lapsTo, sanitizeLook } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { streetHidden } from './Areas.tsx'
import { reach } from '../lib/farSight.ts'
import { newPose } from '../lib/runtime.ts'
import { Avatar } from './Avatar.tsx'
import { Bake, Ball, Box, Cone, Cyl, fitText, makeCanvas } from './prims.tsx'

/**
 * Thingpui Dawr's grill in Ramhlun North (Rin, 2026-12-24): a hawker's cart with a charcoal grill full of
 * chicken, a pot, a roast under a little glass case, an umbrella and the cook behind it. Its front faces the road.
 */
const Y = groundAt(RN_GRILL.x, RN_GRILL.z, 5)
const FAR = 70
const LOOK = sanitizeLook({
  ...DEFAULT_LOOK, hair: 'short', lips: 'laugh', top: 'turtle', outer: 'none', bottom: 'wide', shoes: 'sneaker', hat: 'none', glasses: 'none', neck: 'scarf',
  colors: { ...DEFAULT_LOOK.colors, top: '#f4f2ec', bottom: '#2a2f38', neck: '#7a3e1d' },
})
const WOOD = '#7a3e1d'
const ANIMS = [Anim.idle, Anim.call, Anim.offer, Anim.idle] as const
export function Grill() {
  const root = useRef<THREE.Group>(null!)
  const smoke = useRef<THREE.Group>(null!)
  const pose = useMemo(() => newPose(Anim.idle), [])
  const sign = useMemo(() => {
    const c = makeCanvas(768, 192)
    c.g.fillStyle = '#2a1a10'
    c.g.fillRect(0, 0, 768, 192)
    c.g.fillStyle = '#ffd9a0'
    fitText(c.g, 'Thingpui Dawr', 384, 70, 720, 80, 72)
    c.g.fillStyle = '#ff9a3c'
    fitText(c.g, 'BBQ · Arsa · Tandoori', 384, 146, 720, 56, 50)
    c.tex.needsUpdate = true
    return c.tex
  }, [])
  useEffect(() => () => sign.dispose(), [sign])
  useFrame(({ camera, clock }) => {
    const eye = camera.position
    const laps = lapsTo(RN_GRILL.x, eye.x)
    const g = root.current
    g.position.set(RN_GRILL.x + laps * RN_LAP, Y - laps * RN_RISE, RN_GRILL.z)
    g.visible = !streetHidden(eye) && Math.hypot(g.position.x - eye.x, RN_GRILL.z - eye.z) < reach(FAR)
    if (!g.visible) return
    const t = clock.elapsedTime
    pose.anim = ANIMS[Math.floor(t / 3.6) % ANIMS.length]
    smoke.current.children.forEach((c, i) => { const u = (t * 0.45 + i / 5) % 1; c.position.set(Math.sin(t * 0.7 + i) * 0.12 * u, u * 1.4, -u * 0.2); c.scale.setScalar(0.08 + u * 0.22); ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.4 * (1 - u) })
  }, -4)
  return (
    <group ref={root} name="grill" rotation-y={RN_GRILL.ry}>
      <Bake>
        {/* The cart: a wooden box on two wheels, a shelf underneath */}
        <Box s={[1.9, 0.75, 0.8]} at={[0, 0.55, 0]} c={WOOD} />
        <Box s={[1.94, 0.06, 0.84]} at={[0, 0.95, 0]} c="#5a2c14" />
        <Box s={[1.92, 0.08, 0.02]} at={[0, 0.27, 0.41]} c="#c83313" />
        {[-0.75, 0.75].map((x) => <group key={x}><Cyl s={[0.5, 0.06, 0.5]} at={[x, 0.25, -0.43]} rotation-x={Math.PI / 2} c="#1d2230" /><Cyl s={[0.14, 0.07, 0.14]} at={[x, 0.25, -0.43]} rotation-x={Math.PI / 2} c="#c8ccd4" /></group>)}
        <Box s={[0.06, 0.06, 0.5]} at={[0.98, 0.9, 0.55]} c="#5a2c14" />
        {/* The charcoal grill, glowing, with sticks and legs on it */}
        <Box s={[1.0, 0.16, 0.5]} at={[-0.35, 1.06, 0.05]} c="#2a2f38" />
        <Box s={[0.92, 0.03, 0.42]} at={[-0.35, 1.13, 0.05]} c="#ff6a1a" glow={1} />
        {[-0.15, -0.05, 0.05, 0.15].map((z) => <Box key={z} s={[0.96, 0.012, 0.012]} at={[-0.35, 1.16, 0.05 + z]} c="#8a929c" />)}
        {[0, 1, 2, 3, 4, 5].map((k) => <group key={k} position={[-0.75 + k * 0.16, 1.18, 0.05]} rotation-y={Math.PI / 2}><Cyl s={[0.01, 0.46, 0.01]} at={[0, 0, 0]} rotation-z={Math.PI / 2} c="#d9b77a" />{[0, 1, 2].map((j) => <Box key={j} s={[0.06, 0.05, 0.05]} at={[-0.1 + j * 0.09, 0.01, 0]} rotation-x={j * 0.6} c={j % 2 ? '#9c4a1f' : '#b5602a'} />)}</group>)}
        {[-0.62, -0.4, -0.18].map((x) => <group key={x}><Ball s={[0.11, 0.09, 0.14]} at={[x, 1.2, -0.13]} c="#c8401e" /><Cyl s={[0.02, 0.08, 0.02]} at={[x, 1.2, -0.03]} rotation-x={Math.PI / 2} c="#f4efe0" /></group>)}
        {/* A roast chicken in a little glass case, and a pot with a lid */}
        <Box s={[0.5, 0.03, 0.4]} at={[0.45, 1.0, 0.05]} c="#c8ccd4" />
        <Box s={[0.5, 0.3, 0.02]} at={[0.45, 1.16, 0.25]} c="#bfe3ff" glow={0.25} />
        <Ball s={[0.24, 0.16, 0.18]} at={[0.42, 1.1, 0.05]} c="#c9822e" />
        {[-1, 1].map((k) => <Ball key={k} s={[0.08, 0.07, 0.1]} at={[0.52, 1.09, 0.05 + k * 0.07]} c="#c9822e" />)}
        <Cyl s={[0.3, 0.26, 0.3]} at={[0.82, 1.11, -0.15]} c="#6c7380" /><Cyl s={[0.32, 0.03, 0.32]} at={[0.82, 1.25, -0.15]} c="#8a929c" /><Ball s={[0.06, 0.04, 0.06]} at={[0.82, 1.28, -0.15]} c={WOOD} />
        {/* Plates stacked and a jar of sauce */}
        {[0, 1, 2, 3].map((k) => <Cyl key={k} s={[0.24, 0.012, 0.24]} at={[0.82, 1.0 + k * 0.015, 0.2]} c="#f4f2ec" />)}
        <Cyl s={[0.08, 0.12, 0.08]} at={[0.62, 1.04, 0.28]} c="#c0182b" />
        {/* The umbrella */}
        <Cyl s={[0.05, 1.5, 0.05]} at={[0.9, 1.7, -0.3]} c="#c8ccd4" />
        <Cone s={[2.6, 0.55, 2.6]} at={[0.3, 2.62, 0]} c="#c83313" />
        <Cone s={[2.62, 0.18, 2.62]} at={[0.3, 2.42, 0]} c="#f4f2ec" />
        {/* Lantern string over the front */}
        {[-0.7, -0.2, 0.3, 0.8].map((x, i) => <Ball key={x} s={[0.12, 0.14, 0.12]} at={[x, 2.25, 0.9]} c={['#ffd166', '#ff6b5d', '#7fe0b8', '#ffd166'][i]} glow={1} />)}
        {/* A stool for whoever waits */}
        <Cyl s={[0.36, 0.04, 0.36]} at={[-1.4, 0.46, 0.7]} c={WOOD} />{[0, 1, 2].map((k) => <Cyl key={k} s={[0.03, 0.44, 0.03]} at={[-1.4 + Math.cos(k * 2.1) * 0.12, 0.22, 0.7 + Math.sin(k * 2.1) * 0.12]} c={WOOD} />)}
      </Bake>
      {/* The sign on the front of the cart */}
      <mesh position={[0, 0.58, 0.415]}><planeGeometry args={[1.8, 0.45]} /><meshBasicMaterial map={sign} toneMapped={false} /></mesh>
      <group ref={smoke} position={[-0.35, 1.25, 0.05]}>
        {[0, 1, 2, 3, 4].map((i) => <mesh key={i}><sphereGeometry args={[1, 8, 6]} /><meshBasicMaterial color="#d8dde2" transparent opacity={0.3} depthWrite={false} /></mesh>)}
      </group>
      <group position={[0, 0, -0.8]}><Avatar look={LOOK} pose={pose} hold={null} /></group>
    </group>
  )
}
