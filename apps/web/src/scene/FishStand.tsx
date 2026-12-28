import { useFrame } from '@react-three/fiber'
import { Anim, DEFAULT_LOOK, FISH, FISH_STAND, type FishId, hill, sanitizeLook } from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { reach } from '../lib/farSight.ts'
import { newPose } from '../lib/runtime.ts'
import { Avatar } from './Avatar.tsx'
import { Bake, Ball, Box, Cone, Cyl, Sign } from './prims.tsx'

/**
 * The counter beside the dock where players sell their catch (Rin, 2026-12-28): planks, a tray of ice with fish on it,
 * a pair of scales, an awning with the banner on top, and somebody behind it. Its front faces the way down to the river.
 */
const Y = hill(FISH_STAND.x, FISH_STAND.z)
const FAR = 60
const LOOK = sanitizeLook({
  ...DEFAULT_LOOK, hair: 'short', lips: 'smile', top: 'turtle', outer: 'none', bottom: 'wide', shoes: 'sneaker', hat: 'beanie', glasses: 'none', neck: 'none',
  colors: { ...DEFAULT_LOOK.colors, top: '#2f6f86', bottom: '#2a2f38', hat: '#e07a3a' },
})
const ANIMS = [Anim.idle, Anim.idle, Anim.call, Anim.idle, Anim.offer] as const
const ON_ICE: FishId[] = ['garra', 'goldenMahseer', 'barb', 'snakehead', 'baril', 'mahseer']
const [WOOD, DARK] = ['#8a6a48', '#6b4b33']
const { w } = FISH_STAND
export function FishStand() {
  const root = useRef<THREE.Group>(null!)
  const pose = useMemo(() => newPose(Anim.idle), [])
  useFrame(({ camera, clock }) => {
    const g = root.current
    g.visible = Math.hypot(camera.position.x - FISH_STAND.x, camera.position.z - FISH_STAND.z) < reach(FAR)
    if (g.visible) pose.anim = ANIMS[Math.floor(clock.elapsedTime / 3.4) % ANIMS.length]
  }, -4)
  return (
    <group ref={root} name="fish-stand" position={[FISH_STAND.x, Y, FISH_STAND.z]} rotation-y={FISH_STAND.ry}>
      <Bake>
        {/* The counter: upright planks down into the slope, and a top that sticks out a little */}
        {Array.from({ length: 10 }, (_, i) => <Box key={i} s={[w / 10 - 0.02, 1.2, 0.06]} at={[-w / 2 + (i + 0.5) * (w / 10), 0.3, 0.32]} c={i % 3 ? WOOD : '#7a5b3e'} />)}
        {[-1, 1].map((s) => <Box key={s} s={[0.06, 1.2, 0.62]} at={[s * (w / 2 - 0.03), 0.3, 0]} c="#7a5b3e" />)}
        <Box s={[w + 0.16, 0.07, 0.84]} at={[0, 0.93, 0]} c={DARK} />
        {/* Ice in a tray, tipped towards whoever looks, and the catch on it */}
        <group position={[-0.32, 1.05, 0.06]} rotation-x={0.22}>
          <Box s={[1.7, 0.12, 0.62]} at={[0, 0, 0]} c="#c9d2da" />
          <Box s={[1.6, 0.06, 0.54]} at={[0, 0.06, 0]} c="#e6f5fa" />
          {Array.from({ length: 22 }, (_, i) => <Box key={i} s={[0.07, 0.05, 0.07]} at={[-0.75 + ((i * 0.37) % 1.5), 0.1, -0.22 + ((i * 0.23) % 0.44)]} rotation-y={i} c={i % 2 ? '#d3ecf5' : '#f6fdff'} />)}
          {ON_ICE.map((id, i) => {
            const f = FISH[id]
            const k = i % 2 ? 1.25 : 0.9
            return (
              <group key={id} position={[-0.66 + i * 0.265, 0.15, 0]} rotation-y={0.18 + (i % 3) * 0.08} scale={k}>
                <Ball s={[0.13, 0.08, 0.36]} at={[0, 0, 0]} c={f.c} />
                <Ball s={[0.11, 0.06, 0.32]} at={[0.015, 0.018, 0]} c={f.b} />
                <Cone s={[0.13, 0.12, 0.03]} at={[0, 0, -0.2]} rotation-x={Math.PI / 2} c={f.f} />
                <Ball s={[0.02, 0.02, 0.02]} at={[0.02, 0.045, 0.12]} c="#101418" />
              </group>
            )
          })}
        </group>
        {/* Scales and a till */}
        <Box s={[0.32, 0.12, 0.28]} at={[0.86, 1.03, 0.02]} c="#c83313" />
        <Cyl s={[0.05, 0.12, 0.05]} at={[0.86, 1.14, 0.02]} c="#8a929c" />
        <Cyl s={[0.4, 0.03, 0.4]} at={[0.86, 1.21, 0.02]} c="#d9dfe4" />
        <Cyl s={[0.2, 0.02, 0.2]} at={[0.86, 1.03, 0.165]} rotation-x={Math.PI / 2} c="#f6f2e6" />
        {/* Poles, and an awning in stripes */}
        {[-1, 1].map((s) => [0.42, -1.05].map((z) => <Box key={`${s}${z}`} s={[0.09, 2.9, 0.09]} at={[s * (w / 2 + 0.04), 1.05, z]} c={DARK} />))}
        {Array.from({ length: 9 }, (_, i) => <group key={i}>
          <Box s={[(w + 0.4) / 9, 0.05, 2]} at={[-(w + 0.4) / 2 + (i + 0.5) * ((w + 0.4) / 9), 2.4, -0.22]} rotation-x={0.16} c={i % 2 ? '#f4efe0' : '#1f7f96'} />
          <Box s={[(w + 0.4) / 9, 0.2, 0.03]} at={[-(w + 0.4) / 2 + (i + 0.5) * ((w + 0.4) / 9), 2.15, 0.77]} c={i % 2 ? '#f4efe0' : '#1f7f96'} />
        </group>)}
        {/* The board the banner is on */}
        {[-1.1, 1.1].map((x) => <Box key={x} s={[0.08, 0.7, 0.08]} at={[x, 2.6, 0.46]} c={DARK} />)}
        <Box s={[w + 0.42, 0.84, 0.07]} at={[0, 2.96, 0.5]} c={DARK} />
        {/* A crate and a basket beside it */}
        <Box s={[0.6, 0.42, 0.45]} at={[w / 2 + 0.5, 0.2, 0.1]} rotation-y={0.2} c="#a07a52" />
        <Box s={[0.5, 0.04, 0.35]} at={[w / 2 + 0.5, 0.42, 0.1]} rotation-y={0.2} c="#e6f5fa" />
      </Bake>
      <Sign text="Sell your fish" w={w + 0.3} h={0.72} bg="#f2c14e" fg="#12303a" at={[0, 2.96, 0.55]} />
      <group position={[0.15, 0, -0.62]}><Avatar look={LOOK} pose={pose} hold={null} /></group>
    </group>
  )
}
