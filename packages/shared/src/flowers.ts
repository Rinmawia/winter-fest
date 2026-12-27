import type { StockItem } from './items.ts'

/**
 * Flowers from the Store (Rin, 2026-12-27): single ones and bouquets, 5 to 100 coins, to hold or to give to somebody.
 * Each one wilts a week after it was bought, whoever has it by then.
 */
export const SINGLE_FLOWERS = ['daisy', 'carnation', 'tulip', 'sunflower', 'rose', 'lily', 'senhri'] as const satisfies readonly StockItem[]
export const BOUQUETS = ['posy', 'tulipBunch', 'sunflowerBunch', 'mixedBouquet', 'lilyBouquet', 'roseBouquet'] as const satisfies readonly StockItem[]
export const FLOWERS = [...SINGLE_FLOWERS, ...BOUQUETS] as const
export type FlowerItem = (typeof FLOWERS)[number]
export type SingleFlower = (typeof SINGLE_FLOWERS)[number]
export type Bouquet = (typeof BOUQUETS)[number]
export const isFlower = (x: unknown): x is FlowerItem => (FLOWERS as readonly unknown[]).includes(x)
export const isSingle = (x: FlowerItem): x is SingleFlower => (SINGLE_FLOWERS as readonly unknown[]).includes(x)

const DAY = 24 * 3_600_000
export const FLOWER = { days: 7, freshMs: 7 * DAY } as const
/** How long a flower still lasts: "7 days", "1 day", "5 hours", "less than an hour". */
export function freshFor(ms: number): string {
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`
  // Bought a moment ago it is a full week, not six days
  if (ms > DAY - 60_000) return say(Math.floor((ms + 60_000) / DAY), 'day')
  return ms >= 3_600_000 ? say(Math.floor(ms / 3_600_000), 'hour') : 'less than an hour'
}
