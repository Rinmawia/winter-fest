/**
 * Kumthar Ruai (Rin, 2026-12-31): the New Year feast of 2 January, in the pit. The tables stand there all
 * day, and the two food and plate counters serve from 4 PM until midnight. Drawn from Rin's layout in Figma,
 * where one unit is 5.5 cm. All by the clock in India.
 */
import type { FoodKind } from './items.ts'
import { resetWays } from './jobs.ts'
import type { SeatSpot } from './park.ts'
import { BENCHES, BOXES, type Box } from './world.ts'

/** `set`: the tables are there and the counters still closed. `open`: food is served. Null: nothing there. */
export type RuaiPhase = 'set' | 'open' | null
/** The hour the counters open, on the 2nd. They close when the day ends. */
export const RUAI_FROM = 16
export function ruaiPhase(now: number): RuaiPhase {
  const d = new Date(now + 5.5 * 3_600_000)
  if (d.getUTCMonth() !== 0 || d.getUTCDate() !== 2) return null
  return d.getUTCHours() >= RUAI_FROM ? 'open' : 'set'
}

/** Rin's menu. A plate is a number with one bit for each dish, by its place in here, so new ones go at the end. */
export const RUAI_MENU: readonly { name: string; hint: string; kind: FoodKind; c: string; d: string }[] = [
  { name: 'Chaw', hint: 'Steamed rice', kind: 'bowl', c: '#fbfaf5', d: '#2c6fa8' },
  { name: 'Alu kan', hint: 'Fried potato', kind: 'plate', c: '#e8b44a', d: '#f4f2ec' },
  { name: 'Vawksa chhum', hint: 'Boiled pork', kind: 'plate', c: '#d9a08a', d: '#f4f2ec' },
  { name: 'Bawngsa kan', hint: 'Fried beef', kind: 'plate', c: '#6a3420', d: '#f4f2ec' },
  { name: 'Arsa kan', hint: 'Fried chicken', kind: 'plate', c: '#c8862f', d: '#f4f2ec' },
  { name: 'Vawk lu bai', hint: 'Pork and vegetable stew', kind: 'bowl', c: '#7fae5a', d: '#d8d2c4' },
  { name: 'Hmarcha rawt', hint: 'Pounded chilli', kind: 'bowl', c: '#c8321e', d: '#f4f2ec' },
  { name: 'Sachek', hint: 'Beef innards', kind: 'bowl', c: '#a8623c', d: '#e8e0cc' },
  { name: 'Artui chhum', hint: 'Boiled egg', kind: 'plate', c: '#fff8e6', d: '#d8d2c4' },
  { name: 'Salad', hint: 'Fresh and crunchy', kind: 'bowl', c: '#8fd05a', d: '#f4f2ec' },
  { name: 'Nimbu tui', hint: 'Lime water', kind: 'glass', c: '#eef59a', d: '#cfe8d8' },
]
export const RUAI_ALL = (1 << RUAI_MENU.length) - 1
export const isRuaiPlate = (x: unknown): x is number => Number.isInteger(x) && (x as number) > 0 && (x as number) <= RUAI_ALL
/** What is on a plate, as places in the menu. */
export const onPlate = (plate: number) => RUAI_MENU.flatMap((_, i) => (plate & (1 << i) ? [i] : []))
/** The next thing to eat: a dish with the rice still there, the rice, and the drink last. -1 for an empty plate. */
export function nextBite(plate: number): number {
  const on = onPlate(plate)
  const drink = RUAI_MENU.length - 1
  return on.find((i) => i !== 0 && i !== drink) ?? on[0] ?? -1
}

/** The counters at both sides of the pit. They start clear of the platforms under the side screens. */
export const RUAI_COUNTER = { x: 31.35, half: 1.08, z0: 3.2, z1: 13.6, h: 0.95 }
/** Twelve long tables, with four benches for two on each side. */
export const RUAI_TABLE = { w: 1.6, l: 11, h: 0.8, bench: 1.25 }
export const RUAI_TABLES = [20.5, 34.6].flatMap((z) => [-28.7, -18.7, -8.8, 8.8, 18.7, 28.7].map((x) => ({ x, z })))
export const RUAI_SEATS: SeatSpot[] = RUAI_TABLES.flatMap((t) => [-1, 1].flatMap((s) => [-3.75, -1.25, 1.25, 3.75].map((dz) => ({ x: t.x + s * RUAI_TABLE.bench, z: t.z + dz, ry: (-s * Math.PI) / 2, ruai: true }))))
/** Where they start in BENCHES, whose order is their number. */
export const RUAI_FIRST = BENCHES.length
BENCHES.push(...RUAI_SEATS)

const OFF = -1
const SOLID: { box: Box; top: number }[] = [
  ...[-1, 1].map((s) => ({ top: RUAI_COUNTER.h, box: { x0: s * RUAI_COUNTER.x - RUAI_COUNTER.half, x1: s * RUAI_COUNTER.x + RUAI_COUNTER.half, z0: RUAI_COUNTER.z0, z1: RUAI_COUNTER.z1, top: OFF } })),
  ...RUAI_TABLES.map((t) => ({ top: RUAI_TABLE.h, box: { x0: t.x - RUAI_TABLE.w / 2, x1: t.x + RUAI_TABLE.w / 2, z0: t.z - RUAI_TABLE.l / 2, z1: t.z + RUAI_TABLE.l / 2, top: OFF } })),
  ...RUAI_SEATS.map((b) => ({ top: 0.45, box: { x0: b.x - 0.2, x1: b.x + 0.2, z0: b.z - 0.8, z1: b.z + 0.8, top: OFF } })),
]
BOXES.push(...SOLID.map((s) => s.box))
let there = false
export const ruaiSet = () => there
/** Solid, and in the way of riders, only while they are there. */
export function setRuaiTables(on: boolean) {
  if (on === there) return
  there = on
  for (const s of SOLID) s.box.top = on ? s.top : OFF
  resetWays()
}
/** Close enough to a counter to be served. */
export const atRuaiCounter = (x: number, z: number, reach = 4) =>
  Math.hypot(Math.max(0, Math.abs(Math.abs(x) - RUAI_COUNTER.x) - RUAI_COUNTER.half), Math.max(RUAI_COUNTER.z0 - z, 0, z - RUAI_COUNTER.z1)) <= reach
/** Sitting at one of the tables, so the plate can stand on it. */
export const atRuaiTable = (x: number, z: number) => there && RUAI_TABLES.some((t) => Math.abs(Math.abs(x - t.x) - RUAI_TABLE.bench) < 0.2 && Math.abs(z - t.z) < RUAI_TABLE.l / 2)
