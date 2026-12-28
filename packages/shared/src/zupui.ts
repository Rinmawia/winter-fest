/**
 * Zupui (Rin, 2026-12-27): a big clay pot of rice beer that stands beside the tent. Others ask its owner before they
 * drink from it, and everybody needs a mug or a cup. It works like the rice beer from Thingpui Dawr. Anybody may pay to
 * fill it up again. The pots stand like the other camping gear, see camp.ts, and the server keeps them in camps.ts there.
 */
import { COFFEE_IN } from './coffee.ts'
import { ITEMS } from './items.ts'

/** How many litres are in each pot, how many cups that makes, and what filling it up costs in coins (Rin, 2026-12-27). */
export const POTS = {
  zupui5: { litres: 5, cups: 20, refill: 80 },
  zupui10: { litres: 10, cups: 40, refill: 120 },
} as const
export type PotItem = keyof typeof POTS
export const POT_ITEMS = Object.keys(POTS) as PotItem[]
export const isPot = (x: unknown): x is PotItem => typeof x === 'string' && Object.hasOwn(POTS, x)
/** Pots of a size somebody can have standing around, and people they can say yes to for each. */
export const POT = { each: 2, guests: 30 } as const
/** What a mug or a disposable cup becomes once it is filled from a pot. */
export const ZUPUI_IN = { mug: 'mugZupui', paperCup: 'cupZupui' } as const
export type Cup = keyof typeof ZUPUI_IN
export const isCup = (x: unknown): x is Cup => x === 'mug' || x === 'paperCup'
/** All that makes you tipsy. */
export const isRiceBeer = (x: unknown) => x === 'riceBeer' || x === ZUPUI_IN.mug || x === ZUPUI_IN.paperCup
/** The mug is yours again once you drank up, the disposable cup is not. */
export const inMug = (x: unknown) => x === 'mugTea' || x === ZUPUI_IN.mug || x === COFFEE_IN.mug
export const potName = (item: PotItem) => ITEMS[item].name
