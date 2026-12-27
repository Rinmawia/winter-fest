import { RIVER, toShore } from '@winter-fest/shared'
import type * as THREE from 'three'

/** 0 at the fest to 1 up on Sakawrhmuituai Tlang, for whoever looks from `eye`. There the town all around gives way to mountains, and it does not snow. */
export function wild(eye: THREE.Vector3): number {
  const t = Math.max(0, Math.min(1, (eye.z - 92) / 36))
  // Off to the sides, as with the drone over the festival, it is still the fest, but not all along the hill and behind it
  const w = Math.max(0, Math.min(1, Math.max((-20 - eye.x) / 25, (eye.z - 110) / 40)))
  return t * t * (3 - 2 * t) * w
}

const smooth = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** 0 on the way up to 1 along the crest and over its camping ground, for whoever looks from `eye`. It comes in over the last steep stretch of the trail. */
export const onPeak = (eye: THREE.Vector3) => wild(eye) * smooth(eye.z, 167, 184) * smooth(eye.y, 26, 32)
/**
 * How much of the peak's own night sky shows, nearly black and with the Milky Way. All night long, from dusk to
 * dawn, whatever the moon, the clouds and the mist do (Rin, 2026-12-27): those stay below the peak. Only rain takes some of it.
 */
export const peakNight = (eye: THREE.Vector3, dark: number, rain: number) => onPeak(eye) * Math.max(0, dark * 1.6 - 0.6) * (1 - 0.5 * rain)

/** 1 down at the riverside and 0 up on the hill, for whoever looks from `eye`. Woods stand round the valley and shut out the sky's light, so its nights are the darkest there are (Rin, 2026-12-27). */
export function valley(eye: THREE.Vector3): number {
  const { x, y, z } = eye
  if (y > 14 || x < RIVER.x0 - 20 || x > RIVER.x1 + 20 || z < RIVER.z0 - 20 || z > RIVER.z1 + 20) return 0
  return (1 - smooth(toShore(x, z).out, 1, 16)) * (1 - smooth(y, 1, 12))
}
