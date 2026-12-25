import * as THREE from 'three'

/**
 * Lamps whose light shows in the air. Up to Super each is a painted cone. Realistic leaves the cones out of your
 * view and works out the light in the air instead, see Real.tsx. The stage cam always has the cones.
 */
export interface Shaft {
  /** The painted cone. The lamp is at `tip` in it and shines along `way`. */
  cone: THREE.Mesh
  tip: THREE.Vector3
  way: THREE.Vector3
  color: THREE.Color
  /** How strong it is now. */
  k: number
  /** Radius at the lamp, how much it widens for each metre, and how far it reaches. */
  r: number
  wide: number
  far: number
}
export const shafts = new Set<Shaft>()
/** The most that are worked out at once. */
export const SHAFTS = 13
