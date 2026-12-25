import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { cam } from '../lib/runtime.ts'

/** Meshes too small or too far to matter wait on this layer. The stage cam and photos see it, your own view does not. */
export const FAR_LAYER = 1
/** Radius over distance under which a thing is only a few pixels on screen, without zoom. */
const TINY = 0.02
/** Nothing closer than this ever goes. */
const NEAR = 22
const EVERY_MS = 250

const middle = new THREE.Vector3()

/**
 * For the Low setting: leaves out whatever is only a speck from here, or lost in the fog. Each mesh left
 * out is a draw call saved, and those are what a weak phone's processor spends most of a frame on.
 * A group with `userData.whole`, its radius in metres, comes and goes in one piece, like a person.
 */
export function Cull({ fog }: { fog: number }) {
  const scene = useThree((s) => s.scene)
  const last = useRef(0)
  useFrame(({ camera }) => {
    const now = performance.now()
    if (now - last.current < EVERY_MS) return
    last.current = now
    const tiny = TINY / (cam.photo ? Math.max(1, cam.focal) : 1)
    const far = (d: number, r: number, foggy: boolean, away: boolean) => {
      // Coming back takes getting a little closer than leaving did, so nothing flickers at the edge
      const slack = away ? 0.92 : 1
      return d > NEAR * slack && (r < (d * tiny) / slack || (foggy && d > fog * slack))
    }
    const visit = (o: THREE.Object3D, whole?: boolean) => {
      if (!o.visible) return
      const size = o.userData.whole as number | undefined
      if (whole === undefined && size) whole = o.userData.away = far(middle.setFromMatrixPosition(o.matrixWorld).distanceTo(camera.position) - size, size, true, !!o.userData.away)
      const m = o as THREE.Mesh
      if (m.isMesh && (m.frustumCulled || whole !== undefined)) {
        const away = m.layers.mask !== 1
        let hide = whole
        if (hide === undefined) {
          // Copies and jointed figures are not where their shape is, and know themselves how far they reach
          const own = (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh ? (m as THREE.InstancedMesh) : m.geometry
          if (!own.boundingSphere) own.computeBoundingSphere()
          const ball = own.boundingSphere!
          const r = ball.radius * m.matrixWorld.getMaxScaleOnAxis()
          const d = middle.copy(ball.center).applyMatrix4(m.matrixWorld).distanceTo(camera.position) - r
          hide = far(d, r, !Array.isArray(m.material) && (m.material as THREE.MeshBasicMaterial).fog !== false, away)
        }
        if (hide !== away) m.layers.set(hide ? FAR_LAYER : 0)
      }
      for (const c of o.children) visit(c, whole)
    }
    visit(scene)
  }, -1)
  useEffect(() => () => scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.layers.set(0) }), [scene])
  return null
}
