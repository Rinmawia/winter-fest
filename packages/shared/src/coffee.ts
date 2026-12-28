/**
 * Coffee made by hand (Rin, 2026-12-28): a folding table beside the tent with one's coffee gear on it, and pour over,
 * French press or a moka pot step by step. The table comes with a little gas stove for the kettle or the moka pot. It stands like the other camping
 * gear, see camp.ts, and the server keeps what is on it and how far the coffee is, in camps.ts there.
 */
import type { Cup } from './zupui.ts'

export const COFFEE_TABLE = 'coffeeTable'
/** What can stand on the table, one of each. */
export const COFFEE_GEAR = ['kettle', 'grinder', 'pourOver', 'frenchPress', 'mokaPot'] as const
export type CoffeeGear = (typeof COFFEE_GEAR)[number]
export const isCoffeeGear = (x: unknown): x is CoffeeGear => (COFFEE_GEAR as readonly unknown[]).includes(x)
export type Method = Extract<CoffeeGear, 'pourOver' | 'frenchPress' | 'mokaPot'>
export const METHODS: Record<Method, string> = { pourOver: 'Pour over', frenchPress: 'French press', mokaPot: 'Moka pot' }
export const isMethod = (x: unknown): x is Method => typeof x === 'string' && Object.hasOwn(METHODS, x)
/** Everything this way of making coffee takes, besides beans. A moka pot boils its own water. */
export const needsFor = (how: Method): CoffeeGear[] => (how === 'mokaPot' ? ['grinder', how] : ['kettle', 'grinder', how])

/** `cups` one bag of beans makes, how long the kettle takes on the stove, and tables each player can have standing. */
export const COFFEE = { cups: 4, boilMs: 20_000, tables: 1 } as const
/** What a mug or a disposable cup becomes once it is filled. */
export const COFFEE_IN = { mug: 'mugCoffee', paperCup: 'cupCoffee' } as const satisfies Record<Cup, string>

/**
 * One step: a tap, some turns, or something held down for up to `secs` and let go inside `zone`, both parts of 1.
 * `hot` steps wait for the kettle, and `wait` is how long the coffee then takes by itself, while it says `waiting`.
 */
export interface Step { key: string; name: string; say: string; act: 'tap' | 'turn' | 'hold'; button: string; turns?: number; secs?: number; zone?: [number, number]; hot?: boolean; wait?: number; waiting?: string }
const BOIL: Step = { key: 'boil', name: 'Heat the water', say: 'Put the kettle on the little stove. Grind your beans while it heats up.', act: 'tap', button: 'Put the kettle on' }
export const STEPS: Record<Method, readonly Step[]> = {
  pourOver: [
    BOIL,
    { key: 'grind', name: 'Grind the beans', say: 'Medium fine, like sand. Keep turning.', act: 'turn', button: 'Turn the grinder', turns: 12 },
    { key: 'rinse', name: 'Rinse the filter', say: 'A splash of hot water takes the taste of paper away and warms the glass.', act: 'tap', button: 'Rinse the filter', hot: true },
    { key: 'bloom', name: 'Let it bloom', say: 'Pour just enough to wet all of the coffee, and stop in the green.', act: 'hold', button: 'Hold to pour', secs: 2.6, zone: [0.5, 0.72], wait: 8000, waiting: 'The coffee swells and bubbles' },
    { key: 'pour', name: 'Pour in slow circles', say: 'Now the rest of the water. Stop in the green.', act: 'hold', button: 'Hold to pour', secs: 5.5, zone: [0.8, 0.94], wait: 10_000, waiting: 'Dripping through' },
  ],
  frenchPress: [
    BOIL,
    { key: 'grind', name: 'Grind the beans', say: 'Coarse, like sea salt. A few turns will do.', act: 'turn', button: 'Turn the grinder', turns: 8 },
    { key: 'fill', name: 'Add the water', say: 'Pour hot water over the coffee, and stop in the green.', act: 'hold', button: 'Hold to pour', secs: 4, zone: [0.78, 0.93], hot: true },
    { key: 'stir', name: 'Stir', say: 'Round and round, so that every bit gets wet.', act: 'turn', button: 'Stir', turns: 5, wait: 20_000, waiting: 'Steeping with the lid on' },
    { key: 'press', name: 'Press it down', say: 'Slowly and evenly, and stop in the green, just above the bottom.', act: 'hold', button: 'Hold to press', secs: 4, zone: [0.84, 0.97] },
  ],
  mokaPot: [
    { key: 'base', name: 'Fill the bottom', say: 'Cold water into the bottom part. Stop in the green, just below the little valve.', act: 'hold', button: 'Hold to fill', secs: 3.5, zone: [0.66, 0.82] },
    { key: 'grind', name: 'Grind the beans', say: 'Fine, a little coarser than for espresso.', act: 'turn', button: 'Turn the grinder', turns: 14 },
    { key: 'level', name: 'Fill the basket', say: 'Spoon the coffee in and smooth it out. Do not press it down.', act: 'turn', button: 'Smooth it out', turns: 4 },
    { key: 'screw', name: 'Screw it together', say: 'Nice and tight, so that no steam gets out.', act: 'turn', button: 'Turn the top', turns: 3 },
    { key: 'stove', name: 'Onto the stove', say: 'A low flame, so that the coffee rises slowly.', act: 'tap', button: 'Put it on the stove', wait: 18_000, waiting: 'The water heats up' },
    { key: 'rise', name: 'Let the coffee rise', say: 'It comes up now. Take it off in the green, before it starts to sputter.', act: 'hold', button: 'Hold while it rises', secs: 5, zone: [0.76, 0.9], wait: 3000, waiting: 'The last drops come up' },
  ],
}

/** A coffee being made. `step` is the next one to do, and STEPS[how].length once all are done. */
export interface Brew {
  how: Method
  step: number
  /** When the water boils, 0 before the kettle is on. */
  hot: number
  /** When the last step is through with what it does by itself, 0 when it does nothing, so that a clock that is a little off never holds anybody up. */
  next: number
  /** How often the green was missed. */
  miss: number
  /** Cups left, once it is done. */
  cups: number
}
/** Whether the moka pot is over the flame right now. The kettle makes room for it. */
export const onStove = (b: Brew | null) => b?.how === 'mokaPot' && stepOf(b)?.key === 'rise'
/** What stands on a table, and the coffee on it, if any. */
export interface CoffeeSet { on: CoffeeGear[]; brew: Brew | null }
export const freshBrew = (how: Method): Brew => ({ how, step: 0, hot: 0, next: 0, miss: 0, cups: 0 })
export const stepOf = (b: Brew): Step | undefined => STEPS[b.how][b.step]
/** From when on the next step can be done, or a finished coffee can be poured. */
export const readyAt = (b: Brew) => Math.max(b.next, stepOf(b)?.hot ? b.hot : 0)
export const coffeeReady = (b: Brew | null | undefined, now: number): b is Brew => !!b && b.cups > 0 && now >= b.next
/** How it turned out. */
export const tasteOf = (b: Pick<Brew, 'miss'>) => (['perfect', 'good', 'a little bitter'] as const)[Math.min(2, b.miss)]
export const inGreen = (s: Step, at: number) => !s.zone || (at >= s.zone[0] && at <= s.zone[1])
/** The coffee after its next step, let go at `at` where one holds. Null when it is too early for that. */
export function stepped(b: Brew, at: number, now: number): Brew | null {
  const s = stepOf(b)
  if (!s || now < readyAt(b)) return null
  const step = b.step + 1
  return {
    ...b, step,
    hot: s.key === 'boil' ? now + COFFEE.boilMs : b.hot,
    next: s.wait ? now + s.wait : 0,
    miss: b.miss + (inGreen(s, at) ? 0 : 1),
    cups: step === STEPS[b.how].length ? COFFEE.cups : 0,
  }
}
