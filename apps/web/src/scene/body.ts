import { JOINT } from './wardrobe.ts'

export { sizeOf } from '@winter-fest/shared'
/** The proportions from the character sheet: a big head, long legs, slim arms. */
export const BODY = { head: 1.16, leg: 1.09, limb: 0.9, arm: 1.04 }
/** The legs are longer than the clothes were drawn for, so the rest of the body sits higher. */
export const RAISE = JOINT.hip * (BODY.leg - 1)

/** Mouth height above the hip joint, and above the feet, in body units (times sizeOf for metres). */
export const MOUTH_HIP = 0.66
export const MOUTH = JOINT.neck + RAISE + 0.11
/** Half way up the body, where somebody lying down turns round. */
export const MIDDLE = 0.85
/** How far a face sticks out in front of the neck, for an avatar of size 1. */
const FACE = 0.255
/**
 * Two who sit or lie next to each other kiss without moving their hips, so only the upper bodies lean. Their
 * sizes are `a` and `b`, and the hips of `b` are `gap` metres to the side and `y` metres higher. Gives how far
 * each leans towards the other (radians), so that the mouths meet, or as far as they can.
 */
export function kissLeans(a: number, b: number, gap: number, y: number): [number, number] {
  const A = MOUTH_HIP * a
  const B = MOUTH_HIP * b
  const x = Math.max(0.05, gap - FACE * (a + b))
  const d = Math.hypot(x, y)
  // Where the two circles the mouths move on cross, above the line between the hips
  const along = Math.max(-A, Math.min(A, (d * d + A * A - B * B) / (2 * d)))
  const up = Math.sqrt(A * A - along * along)
  const px = (along * x - up * y) / d
  const py = (along * y + up * x) / d
  // The more they differ in size, the deeper the taller one bends
  const most = Math.min(0.95, 0.6 + Math.abs(a - b) * 0.6)
  const fit = (n: number) => Math.max(-0.3, Math.min(most, n))
  return [fit(Math.atan2(px, py)), fit(Math.atan2(x - px, py - y))]
}
/** How far to bow at the waist (radians) to bring the mouth `dip` metres lower, for an avatar `k` tall. */
export function kissBend(dip: number, k: number) {
  if (dip <= 0) return 0
  return Math.acos(Math.max(Math.cos(1.0), 1 - dip / (MOUTH_HIP * k)))
}
