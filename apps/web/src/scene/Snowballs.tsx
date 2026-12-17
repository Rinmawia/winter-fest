import { useFrame } from '@react-three/fiber'
import { solidAt } from '@winter-fest/shared'
import { useMemo } from 'react'
import * as THREE from 'three'
import { burstAt } from '../lib/audio.ts'
import { balls, ents, me } from '../lib/runtime.ts'
import { toast } from '../lib/store.ts'

const MAX = 60
interface Puff { p: THREE.Vector3; v: THREE.Vector3; life: number }

export function Snowballs() {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: '#f4fbff' }), MAX * 3)
    m.frustumCulled = false
    m.count = 0
    return m
  }, [])
  const puffs = useMemo<Puff[]>(() => [], [])
  const o = useMemo(() => new THREE.Object3D(), [])
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i]
      b.v.y -= 14 * dt
      b.p.addScaledVector(b.v, dt)
      let hit = solidAt(b.p.x, b.p.y, b.p.z) || performance.now() - b.born > 4000
      const near = (p: THREE.Vector3) => Math.hypot(p.x - b.p.x, p.z - b.p.z) < 0.5 && b.p.y > p.y && b.p.y < p.y + 2
      if (b.mine) { for (const e of ents.values()) if (near(e.pos)) hit = true }
      else if (near(me.pos)) {
        hit = true
        if (performance.now() - b.born > 60) toast('You got hit by a snowball!')
      }
      if (!hit) continue
      burstAt(b.p.x, b.p.y, b.p.z, 0.14, 800, 0.8)
      for (let k = 0; k < 7; k++) puffs.push({ p: b.p.clone(), v: new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(5), life: 0.5 })
      balls.splice(i, 1)
    }
    let n = 0
    const put = (p: THREE.Vector3, s: number) => {
      if (n >= MAX * 3) return
      o.position.copy(p)
      o.scale.setScalar(s)
      o.updateMatrix()
      mesh.setMatrixAt(n++, o.matrix)
    }
    for (const b of balls) put(b.p, 1)
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]
      p.life -= dt
      p.v.y -= 12 * dt
      p.p.addScaledVector(p.v, dt)
      if (p.life <= 0) puffs.splice(i, 1)
      else put(p.p, p.life)
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} />
}
