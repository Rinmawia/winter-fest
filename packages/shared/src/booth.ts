import type { Link } from './protocol.ts'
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
  return facing(dx, dz)
}
function facing(dx: number, dz: number) {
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
 * Every shot, the first too, shuffles places and poses; the seed is new for each shoot.
 */
export function boothShuffle(seed: number, shot: number, n: number): { slot: number; pose: number }[] {
  const slots = [...Array(n).keys()]
  for (let i = n - 1; i > 0; i--) { const j = mix(seed + shot * 31 + i) % (i + 1); [slots[i], slots[j]] = [slots[j], slots[i]] }
  return slots.map((slot, i) => ({ slot, pose: mix(seed * 7 + shot * 131 + i * 17) }))
}

type Held = Pick<Link, 'kind' | 'leader' | 'follower'>
/** Holding hands or carrying, with both of them in the pod: they are photographed that way. */
export const boothPairs = <L extends Held>(members: readonly string[], links: readonly L[]) =>
  links.filter((l) => l.kind !== 'dance' && members.includes(l.leader) && members.includes(l.follower))
const ROWS = [-0.4, 0.4, 1.15]
/**
 * Where everybody stands, by player id. Whoever is led or carried has no place of their own: they are
 * beside, or on the shoulders of, the one who leads. Hand holders take two places next to each other.
 * With a seed, places are shuffled for strip shot `shot`; without one, they go by who came first.
 */
export function boothPlaces(members: readonly string[], links: readonly Held[], seed?: number, shot = 0): Map<string, ReturnType<typeof boothSlot>> {
  const pairs = boothPairs(members, links)
  if (!pairs.length) {
    const order = seed === undefined ? null : boothShuffle(seed, shot, members.length)
    return new Map(members.map((id, i) => [id, boothSlot(order ? order[i].slot : i)]))
  }
  const led = new Set(pairs.map((l) => l.follower))
  const wide = (id: string) => (pairs.some((l) => l.kind === 'hands' && l.leader === id) ? 2 : 1)
  let units = members.filter((id) => !led.has(id))
  if (seed !== undefined) {
    const from = units
    units = boothShuffle(seed, shot, from.length).map((o) => from[o.slot])
  }
  // Pairs first, as they need the room; three pairs take a row each
  units = [...units.filter((id) => wide(id) === 2), ...units.filter((id) => wide(id) === 1)]
  const room = units.filter((id) => wide(id) === 2).length > 2 ? [2, 2, 2] : [3, 2, 1]
  const rows: string[][] = [[], [], []]
  for (const id of units) {
    const r = room.findIndex((n) => n >= wide(id))
    room[r] -= wide(id)
    rows[r].push(id)
  }
  const at = new Map<string, ReturnType<typeof boothSlot>>()
  let before = 0
  rows.forEach((row, r) => {
    if (seed !== undefined && mix(seed + shot * 17 + r) % 2) row.reverse()
    const n = row.reduce((sum, id) => sum + wide(id), 0)
    // Look out between the heads of the row in front, never from right behind them
    let x = -(n * 0.8) / 2 + (n && before && n % 2 === before % 2 ? (r === 1 ? 0.4 : -0.4) : 0)
    for (const id of row) {
      const w = wide(id) * 0.8
      // Facing the camera, the leader's left is towards -x, and that is where the other one stands
      at.set(id, facing(x + w / 2 + (wide(id) === 2 ? 0.37 : 0), ROWS[r]))
      x += w
    }
    before = n
  })
  return at
}
