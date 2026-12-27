/**
 * What floats at the riverside (Rin, 2026-12-27): kayaks for one and for a couple, which one buys, and two boats for
 * everybody. A boat takes up to four, whoever gets in first rows it. There are only the two, so people wait for their
 * turn, and after a minute on the water it goes back. The server keeps who sits where. Where a craft is follows from
 * whoever steers it, so there is nothing more to send than their own position.
 */
import { BOULDERS, FALLS, JETTY, STREAM, WADE, WATER, inValley, toStream } from './river.ts'
import { hill } from './park.ts'
import type { StockItem } from './items.ts'

export type CraftKind = 'boat' | 'kayak' | 'kayak2'
/** `r` is the room it needs, `speed` in metres a second, `turn` how quickly it comes round. A seat is so many metres ahead of its middle, and to its left. `h` is how high one sits above the water. */
export const CRAFTS: Record<CraftKind, { name: string; r: number; speed: number; turn: number; h: number; seats: [ahead: number, left: number][]; long: number; wide: number }> = {
  boat: { name: 'Boat', r: 1.5, speed: 5.4, turn: 1.5, h: 0.2, seats: [[-0.35, 0], [0.75, 0.32], [0.75, -0.32], [-1.45, 0]], long: 5, wide: 1.7 },
  kayak: { name: 'Single kayak', r: 0.9, speed: 4.6, turn: 2.3, h: 0.06, seats: [[-0.2, 0]], long: 3.4, wide: 0.76 },
  kayak2: { name: 'Couple kayak', r: 1.05, speed: 4.4, turn: 1.9, h: 0.06, seats: [[-0.85, 0], [0.75, 0]], long: 4.6, wide: 0.86 },
}
export const KAYAKS = ['kayak', 'kayak2'] as const satisfies readonly (CraftKind & StockItem)[]
export type KayakItem = (typeof KAYAKS)[number]
export const isKayak = (x: unknown): x is KayakItem => (KAYAKS as readonly unknown[]).includes(x)
export const BOATS = {
  count: 2,
  /** One turn on the water (Rin). */
  rideMs: 60_000,
  /** The first one in has so long to wait for friends, then the clock starts by itself. */
  boardMs: 30_000,
  /** A free boat is kept so long for whoever is next in line. */
  holdMs: 20_000,
  /** How near one must be to get in, and how far one may go without losing the place in line. */
  reach: 5.5, near: 60,
} as const
/** Where the two boats lie, either side of the jetty, with their bows to the river. */
export const DOCKS = [-1, 1].map((k) => ({ x: JETTY.x1 - 2.6, z: JETTY.z + k * (JETTY.half + 1.15), ry: Math.PI / 2 }))
/** Where one gets off, on the jetty. */
export const dockExit = (seat: number) => ({ x: JETTY.x1 - 6.4 - seat * 0.9, z: JETTY.z + (seat % 2 ? 0.5 : -0.5) })

export interface Craft {
  /** 0 and 1 are the boats. */
  id: number
  kind: CraftKind
  /** Player ids by seat, null for a free one. The first one steers. */
  crew: (string | null)[]
  /** Where it was put in, or lies. While somebody steers it is where they are, see craftAt. */
  p: [x: number, z: number, ry: number]
  /** A boat's turn: when the clock starts at the latest, and once it runs when it is over. Server time. */
  startBy?: number
  until?: number
  /** Kept for this player until then. */
  held?: { id: string; until: number }
}
export type CraftDo =
  | { do: 'board'; id: number }
  | { do: 'leave' }
  /** The one who steers does not wait any longer. */
  | { do: 'start' }
  | { do: 'line'; on: boolean }
  | { do: 'launch'; kind: KayakItem; x: number; z: number; ry: number }
export type CraftMsg =
  | { t: 'craft'; c: Craft }
  | { t: 'craftGone'; id: number }
  /** Who waits for a boat, first in line first. */
  | { t: 'boatLine'; ids: string[] }

/** The craft's middle, from where the one who steers sits. */
export function craftAt(kind: CraftKind, x: number, z: number, ry: number): { x: number; z: number } {
  const [a, l] = CRAFTS[kind].seats[0]
  return { x: x - Math.sin(ry) * a - Math.cos(ry) * l, z: z - Math.cos(ry) * a + Math.sin(ry) * l }
}
/** Where seat `i` is when the craft's middle is here. */
export function craftSeat(kind: CraftKind, x: number, z: number, ry: number, i: number): { x: number; z: number } {
  const [a, l] = CRAFTS[kind].seats[i]
  return { x: x + Math.sin(ry) * a + Math.cos(ry) * l, z: z + Math.cos(ry) * a - Math.sin(ry) * l }
}
const J = { x0: JETTY.x0 - 1, x1: JETTY.x1 + 0.2, z0: JETTY.z - JETTY.half, z1: JETTY.z + JETTY.half }
/** Keeps a craft in the river, off the boulders, the jetty and out from under the waterfall. */
export function keepAfloat(p: { x: number; z: number }, kind: CraftKind): void {
  const { r } = CRAFTS[kind]
  for (let n = 0; n < 2; n++) {
    const s = toStream(p.x, p.z)
    const over = s.out + r
    if (over > 0 && s.d > 1e-6) { p.x += ((s.x - p.x) / s.d) * over; p.z += ((s.z - p.z) / s.d) * over }
    for (const b of [...BOULDERS, { x: FALLS.x, z: FALLS.z - 1.5, r: 3 }]) {
      const d = Math.hypot(p.x - b.x, p.z - b.z)
      const room = b.r * 0.86 + r * 0.8
      if (d < room && d > 1e-6) { p.x = b.x + ((p.x - b.x) / d) * room; p.z = b.z + ((p.z - b.z) / d) * room }
    }
    const [cx, cz] = [Math.max(J.x0, Math.min(p.x, J.x1)), Math.max(J.z0, Math.min(p.z, J.z1))]
    const d = Math.hypot(p.x - cx, p.z - cz)
    const room = CRAFTS[kind].wide / 2 + 0.2
    if (d < 1e-6) p.x = J.x1 + room
    else if (d < room) { p.x = cx + ((p.x - cx) / d) * room; p.z = cz + ((p.z - cz) / d) * room }
  }
}
/** Where a kayak goes in for somebody at the water's edge, or null when the river is too far away. */
export function launchSpot(kind: KayakItem, x: number, z: number): { x: number; z: number; ry: number } | null {
  if (!inValley(x, z, 0.5)) return null
  const s = toStream(x, z)
  if (s.out > 4.5) return null
  const p = { x, z }
  keepAfloat(p, kind)
  if (Math.hypot(p.x - x, p.z - z) > 8) return null
  // Bow along the river, whichever way is nearer to where the water leads on
  return { ...p, ry: s.s > STREAM[STREAM.length - 1].s / 2 ? Math.atan2(-s.ux, -s.uz) : Math.atan2(s.ux, s.uz) }
}
/** The nearest place on foot where the water is shallow, for getting out. */
export function ashore(x: number, z: number): { x: number; z: number } {
  const s = toStream(x, z)
  const free = (px: number, pz: number) => inValley(px, pz, -0.6) && WATER - hill(px, pz) < WADE - 0.25 && !BOULDERS.some((b) => Math.hypot(b.x - px, b.z - pz) < b.r + 0.5)
  for (let r = 1; r < 26; r += 0.7) for (let k = 0; k < 16; k++) {
    // The near bank first
    const a = Math.atan2(x - s.x, z - s.z) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8)
    const [px, pz] = [x + Math.sin(a) * r, z + Math.cos(a) * r]
    if (free(px, pz)) return { x: px, z: pz }
  }
  return { x: JETTY.x0 - 2, z: JETTY.z }
}
/** Which way to steer from here to get back to the jetty: along the river, and at the end straight to it. */
export function homeward(x: number, z: number, dock: { x: number; z: number }): { ry: number; far: number } {
  const [me, to] = [toStream(x, z), toStream(dock.x, dock.z)]
  const far = Math.hypot(dock.x - x, dock.z - z)
  const along = to.s - me.s
  if (Math.abs(along) < 9) return { ry: Math.atan2(dock.x + 3 - x, dock.z - z), far }
  const next = me.s + Math.sign(along) * 6
  const q = STREAM.find((p) => p.s >= next) ?? STREAM[STREAM.length - 1]
  return { ry: Math.atan2(q.x - x, q.z - z), far: Math.max(far, Math.abs(along)) }
}
