import { Anim, CAROUSEL, COASTER, FERRIS, HILL, carouselHorse, ferrisCabin, trackAt, trainAt } from '@winter-fest/shared'
import type { Ent } from './runtime.ts'

/** Where a seat on each ride is at server time `now`, so riders sit exactly on it. */
export type RideSpot = { x: number; y: number; z: number; ry: number; pitch: number; roll: number }
/** Along the ferris bench: the two pads take its two ends, and the halves of a pad sit side by side. */
export const FERRIS_ALONG = [-0.95, -0.35, 0.35, 0.95] as const
export function ferrisSeat(cabin: number, along: number, now: number): RideSpot {
  const [x, y, z] = ferrisCabin(cabin, now)
  return { x: x + FERRIS.w - 0.7, y: HILL + y - FERRIS.seat, z: z + along, ry: -Math.PI / 2, pitch: 0, roll: 0 }
}
export function coasterSeat(car: number, spot: 0 | 1, now: number): RideSpot {
  const { p, ry, pitch, roll } = trackAt(trainAt(now).d - car * COASTER.carGap)
  // Each seat is to one side of the rail, so it rises and dips as the car banks
  const side = (spot ? COASTER.seat : -COASTER.seat) * Math.cos(roll)
  const up = 0.32 + (spot ? COASTER.seat : -COASTER.seat) * Math.sin(-roll)
  return { x: p[0] + Math.cos(ry) * side, y: HILL + p[1] + up, z: p[2] - Math.sin(ry) * side, ry, pitch, roll }
}
export function horseSeat(i: number, now: number): RideSpot {
  const h = carouselHorse(i, now)
  return { x: h.x, y: HILL + h.y, z: h.z, ry: h.ry, pitch: 0, roll: 0 }
}

/** Every seat that moves, as a key and a way to find it. */
const SEATS: { key: string; at: (now: number) => RideSpot }[] = [
  ...Array.from({ length: CAROUSEL.horses }, (_, i) => ({ key: `h${i}`, at: (now: number) => horseSeat(i, now) })),
  ...Array.from({ length: FERRIS.cabins }, (_, i) => FERRIS_ALONG.map((a, j) => ({ key: `f${i}.${j}`, at: (now: number) => ferrisSeat(i, a, now) }))).flat(),
  ...Array.from({ length: COASTER.cars }, (_, n) => ([0, 1] as const).map((s) => ({ key: `c${n}.${s}`, at: (now: number) => coasterSeat(n, s, now) }))).flat(),
]
const byKey = new Map(SEATS.map((s) => [s.key, s]))
/** Which seat each other rider is on, so they do not hop between neighbours. */
const held = new WeakMap<Ent, string>()
const near = (e: Ent, s: RideSpot, m: number) => Math.abs(e.pos.x - s.x) < m && Math.abs(e.pos.y - s.y) < m && Math.abs(e.pos.z - s.z) < m

/**
 * Other riders arrive as a few positions a second, so between them they would cut corners and fall
 * behind a moving ride. Whoever is seated close to a moving seat is put exactly on it instead, as the
 * rides run on the shared clock. Returns the seat's pitch, for leaning with the coaster.
 */
export function stickToRide(e: Ent, now: number): RideSpot | null {
  e.tilt = undefined
  if (e.anim !== Anim.seat) {
    held.delete(e)
    return null
  }
  // Keep the seat while they are still within reach of it; the coaster's slack covers its speed
  const key = held.get(e)
  const kept = key ? byKey.get(key) : undefined
  let spot = kept ? kept.at(now) : null
  if (spot && !near(e, spot, kept!.key[0] === 'c' ? 6 : 1.5)) spot = null
  if (!spot) {
    held.delete(e)
    let best = 0.9
    for (const s of SEATS) {
      const p = s.at(now)
      const d = Math.hypot(e.pos.x - p.x, e.pos.y - p.y, e.pos.z - p.z)
      if (d < best) { best = d; spot = p; held.set(e, s.key) }
    }
    // A fast coaster is easily a few metres off by the time a position arrives
    if (!spot) {
      for (const s of SEATS) {
        if (s.key[0] !== 'c') continue
        const p = s.at(now)
        const d = Math.hypot(e.pos.x - p.x, e.pos.y - p.y, e.pos.z - p.z)
        if (d < Math.min(best + 3, 4)) { best = d; spot = p; held.set(e, s.key) }
      }
    }
  }
  if (!spot) return null
  e.pos.set(spot.x, spot.y, spot.z)
  e.ry = spot.ry
  if (spot.pitch || spot.roll) e.tilt = { pitch: spot.pitch, roll: spot.roll }
  return spot
}
