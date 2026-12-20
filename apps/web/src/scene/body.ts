import { JOINT } from './wardrobe.ts'

export { sizeOf } from '@winter-fest/shared'
/** The proportions from the character sheet: a big head, long legs, slim arms. */
export const BODY = { head: 1.16, leg: 1.09, limb: 0.9, arm: 1.04 }
/** The legs are longer than the clothes were drawn for, so the rest of the body sits higher. */
export const RAISE = JOINT.hip * (BODY.leg - 1)

/** Mouth height above the hip joint, and above the feet, in body units (times sizeOf for metres). */
export const MOUTH_HIP = 0.66
export const MOUTH = JOINT.neck + RAISE + 0.11
/** How far to bow at the waist (radians) to bring the mouth `dip` metres lower, for an avatar `k` tall. */
export function kissBend(dip: number, k: number) {
  if (dip <= 0) return 0
  return Math.acos(Math.max(Math.cos(1.0), 1 - dip / (MOUTH_HIP * k)))
}
