import { useFrame, useThree } from '@react-three/fiber'
import { isBlaster } from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { gunUp } from '../lib/firstPerson.ts'
import { aiming, inMatch, muzzle, myLoadout, target } from '../lib/actions.ts'
import { get, useStore } from '../lib/store.ts'

/** A soft red glow for the dot where the laser lands. */
function glow() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, '#ffffff')
  r.addColorStop(0.18, '#ff6a6a')
  r.addColorStop(0.45, '#ff2d2d66')
  r.addColorStop(1, '#ff2d2d00')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

/**
 * Your own laser sight: a bright line from the muzzle to whatever the crosshair is on, and a red dot there.
 * Others see the beam on your gun instead (see LaserBeam in Avatar.tsx).
 */
export function LaserSight() {
  const camera = useThree((s) => s.camera)
  const on = useStore((s) => s.armed && !!s.hold && isBlaster(s.hold) && myLoadout(s).laser && !s.reload)
  const beam = useRef<THREE.Group>(null!)
  const dot = useRef<THREE.Sprite>(null!)
  const tex = useMemo(glow, [])
  const from = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  useFrame(({ clock }) => {
    if (!beam.current) return
    const s = get()
    const ok = aiming() && !s.reload
    beam.current.visible = ok && !inMatch(s) && !gunUp(s)
    dot.current.visible = ok
    if (!ok) return
    const to = target(camera)
    muzzle(from)
    const d = from.distanceTo(to)
    // The line, stretched between the two points (in first person the gun in view draws its own)
    beam.current.position.copy(from).lerp(to, 0.5)
    beam.current.quaternion.setFromUnitVectors(up, to.clone().sub(from).normalize())
    beam.current.scale.set(1, d, 1)
    // The dot sits just in front of what it hits, and stays about the same size on screen
    dot.current.position.copy(to).lerp(camera.position, 0.02)
    const k = Math.max(0.12, camera.position.distanceTo(to) * 0.018) * (0.9 + Math.sin(clock.elapsedTime * 18) * 0.1)
    dot.current.scale.set(k, k, 1)
  })
  if (!on) return null
  return (
    <>
      <group ref={beam}>
        <mesh renderOrder={6}><cylinderGeometry args={[0.012, 0.012, 1, 6, 1, true]} /><meshBasicMaterial color="#ff4040" transparent opacity={0.95} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} /></mesh>
        <mesh renderOrder={6}><cylinderGeometry args={[0.045, 0.045, 1, 8, 1, true]} /><meshBasicMaterial color="#ff2020" transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} /></mesh>
      </group>
      <sprite ref={dot} renderOrder={7}><spriteMaterial map={tex} transparent depthWrite={false} depthTest={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} /></sprite>
    </>
  )
}
