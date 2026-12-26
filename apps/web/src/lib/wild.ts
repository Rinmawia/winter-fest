import type * as THREE from 'three'

/** 0 at the fest to 1 up on Sakawrhmuituai Tlang, for whoever looks from `eye`. There the town all around gives way to mountains, and it does not snow. */
export function wild(eye: THREE.Vector3): number {
  const t = Math.max(0, Math.min(1, (eye.z - 92) / 36))
  // Off to the sides, as with the drone over the festival, it is still the fest, but not all along the hill and behind it
  const w = Math.max(0, Math.min(1, Math.max((-20 - eye.x) / 25, (eye.z - 110) / 40)))
  return t * t * (3 - 2 * t) * w
}
