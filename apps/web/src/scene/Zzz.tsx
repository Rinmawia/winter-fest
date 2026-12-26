import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type * as THREE from 'three'
import { Label } from './Players.tsx'

/** Z's that rise from whoever sleeps here, one after the other, for as long as `on` says so. */
export function Zzz({ on, size = 1, y = 0 }: { on: () => boolean; size?: number; y?: number }) {
  const ref = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    const g = ref.current
    g.visible = on()
    if (!g.visible) return
    g.children.forEach((c, i) => {
      const u = (clock.elapsedTime / 3.2 + i / 3) % 1
      c.position.set((Math.sin(u * 5 + i) * 0.1 + u * 0.35) * size, (u * 1.3) * size, 0)
      c.scale.setScalar((0.7 + u * 1.1) * size * Math.min(1, Math.sin(u * Math.PI) * 2.5))
    })
  })
  return (
    <group ref={ref} position-y={y} visible={false}>
      {['z', 'Z', 'Z'].map((z, i) => <group key={i}><Label text={z} y={0} color="#cfe3ff" /></group>)}
    </group>
  )
}
