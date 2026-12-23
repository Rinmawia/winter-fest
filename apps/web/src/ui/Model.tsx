import { Canvas, useFrame } from '@react-three/fiber'
import { type AvatarLook, sizeOf, tallOf } from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { newPose } from '../lib/runtime.ts'
import { Avatar } from '../scene/Avatar.tsx'
import { shadowTex } from '../scene/prims.tsx'

/** Your avatar on a clear background. Drag to turn it. `on` moves the camera to a part of the body. */
export function Model({ look, on = 'all' }: { look: AvatarLook; on?: 'all' | 'head' | 'legs' }) {
  return (
    <Canvas flat dpr={[1, 2]} gl={{ alpha: true }} camera={{ position: [0, 1.1, 6], fov: 22 }}>
      <hemisphereLight args={['#eaf2ff', '#5c6a62', 2.2]} />
      <directionalLight position={[3, 5, 5]} intensity={1.8} color="#fff0dd" />
      <directionalLight position={[-4, 3, -4]} intensity={1.6} color="#7fe0c0" />
      <Turntable look={look} on={on} />
    </Canvas>
  )
}
const VIEW = { all: [1.0, 6.2], head: [1.46, 2.9], legs: [0.5, 4] } as const
function Turntable({ look, on }: { look: AvatarLook; on: keyof typeof VIEW }) {
  const ref = useRef<THREE.Group>(null!)
  const pose = useMemo(() => newPose(), [])
  const drag = useRef({ on: false, yaw: 0.35 })
  const at = useRef<[number, number]>([...VIEW.all])
  useFrame(({ camera, clock, size }, dt) => {
    if (!drag.current.on) drag.current.yaw += Math.sin(clock.elapsedTime * 0.5) * 0.002
    ref.current.rotation.y = drag.current.yaw
    const k = 1 - Math.exp(-7 * dt)
    // A narrow frame needs the camera further away, so wide sleeves stay in the picture
    // Taller or shorter avatars move the camera with them
    const tall = sizeOf(tallOf(look))
    const far = VIEW[on][1] * Math.max(1, 0.62 / (size.width / size.height)) * (on === 'legs' ? 1 : Math.max(1, tall))
    at.current[0] += (VIEW[on][0] * (on === 'legs' ? 1 : tall) - at.current[0]) * k
    at.current[1] += (far - at.current[1]) * k
    camera.position.set(0, at.current[0] + 0.12, at.current[1])
    camera.lookAt(0, at.current[0], 0)
  })
  return (
    <group
      ref={ref}
      onPointerDown={(e) => { drag.current.on = true; (e.target as Element).setPointerCapture(e.pointerId) }}
      onPointerUp={() => { drag.current.on = false }}
      onPointerMove={(e) => { if (drag.current.on) drag.current.yaw += e.nativeEvent.movementX * 0.012 }}
    >
      <Avatar look={look} pose={pose} hold={null} />
      <mesh position-y={1}><cylinderGeometry args={[0.7, 0.7, 2.4]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.005} scale={1.5}><planeGeometry /><meshBasicMaterial map={shadowTex} transparent depthWrite={false} /></mesh>
    </group>
  )
}
