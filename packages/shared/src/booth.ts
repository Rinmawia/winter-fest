import { BOOTH_CAM, BOOTH_SPOT } from './world.ts'

/**
 * The photobooth pod. People step in and wait; anyone inside starts the shoot, and every one of them
 * gets the photo. The server keeps who is in and what is chosen, so everybody inside sees the same.
 */
export type BoothPrint = 'polaroid' | 'portrait' | 'strip'
export const BOOTH_PRINTS: readonly BoothPrint[] = ['polaroid', 'portrait', 'strip']
export const BOOTH_FRAMES = ['none', 'snow', 'lights', 'hearts', 'gold'] as const
export type BoothFrame = (typeof BOOTH_FRAMES)[number]
export interface BoothPod {
  /** Player ids, in the order they came in. */
  members: string[]
  state: 'waiting' | 'shooting'
  print: BoothPrint
  frame: BoothFrame
  /** Picks the strip's poses and places. */
  seed: number
  /** When the shoot started, on the server clock. */
  at: number
}
export const BOOTH_MAX = 6
/** Shots on a strip, and the time each takes: the first counts down from three, the others from two. */
export const STRIP_SHOTS = 4
export const BOOTH_TICK_MS = 900
export const STRIP_GAP_MS = 800
/** How long a shoot keeps the pod busy. */
export const boothLength = (print: BoothPrint) => (print === 'strip' ? 3 * BOOTH_TICK_MS + (STRIP_SHOTS - 1) * (2 * BOOTH_TICK_MS + STRIP_GAP_MS) : 3 * BOOTH_TICK_MS) + 2500

/** Places on the platform, front row first, as offsets from its centre. The camera is in front, at -z. */
const SLOTS: readonly [number, number][] = [[0, -0.35], [-0.8, -0.2], [0.8, -0.2], [-0.42, 0.55], [0.42, 0.55], [0, 0.95]]
/** Where someone stands, facing the camera. */
export function boothSlot(i: number) {
  const [dx, dz] = SLOTS[i % SLOTS.length]
  const x = BOOTH_SPOT.x + dx
  const z = BOOTH_SPOT.z + dz
  return { x, z, ry: Math.atan2(BOOTH_CAM.x - x, BOOTH_CAM.z - z) }
}
const mix = (a: number) => {
  a = Math.imul(a ^ (a >>> 15), 2246822507)
  a = Math.imul(a ^ (a >>> 13), 3266489909)
  return (a ^ (a >>> 16)) >>> 0
}
/**
 * For strip shot `shot`: which place and which pose each member takes, by their order in the pod.
 * The first shot keeps everyone where they came in; after that places and poses are shuffled.
 */
export function boothShuffle(seed: number, shot: number, n: number): { slot: number; pose: number }[] {
  const slots = [...Array(n).keys()]
  if (shot > 0) for (let i = n - 1; i > 0; i--) { const j = mix(seed + shot * 31 + i) % (i + 1); [slots[i], slots[j]] = [slots[j], slots[i]] }
  return slots.map((slot, i) => ({ slot, pose: mix(seed * 7 + shot * 131 + i * 17) }))
}
