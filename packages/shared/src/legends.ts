/** `powers` is what a skin can do, one line each. */
export interface Legend { name: string; price: number; tag: string; about: string; powers: readonly string[] }
/**
 * Whole-figure skins from Mizo history and folklore, bought with coins and kept in `owned` as legend.id.
 * One dresses the entire avatar while it is on, over the player's own look, which stays saved underneath.
 * The order is part of how looks are sent (see packLook), so add new ones at the end.
 */
export const LEGENDS = {
  vanapa: { name: 'Vanapa', price: 400, tag: 'The bravest pasaltha', about: 'The hunter and counsellor of Lalsavunga\'s village, in the warrior\'s white cloth with black bands, with his ipte, his dah and his flintlock.', powers: ['Hlado: his hunting call raises an aura that pushes everyone around him away'] },
  lal: { name: 'Lusai Lal', price: 500, tag: 'Chief of the hills', about: 'A Lushai chief in a white shirt and dark blue puan with red lines, king-crow plumes in his turban.', powers: ['Call: people nearby gather round him and bow', 'Lights his bamboo pipe when he stands still'] },
  khuavang: { name: 'Khuavang', price: 600, tag: 'Tiny spirit of the high hills', about: 'Barely up to your waist and made of mountain light, with a ring of stars behind its head.', powers: ['Hush: a silence falls, flowers open, and the first to speak gets its glowing mole', 'Flowers open where it walks'] },
  phung: { name: 'Phung', price: 750, tag: 'The dark one on the forest path', about: 'Huge, pitch black and wild-haired, with Chhura\'s magic horn at its hip.', powers: ['Scare: a roar that shakes the ground and makes people cower', 'Steps shake the ground, and jumps land like a falling tree', 'So heavy that whoever carries it can barely walk'] },
  lalruanga: { name: 'Lalruanga', price: 1000, tag: 'The greatest magician', about: 'In a Lushai man\'s white coat and woven puan, with the gourd that holds his magic and a bull horn.', powers: ['Flies over the crowd, leaving a trail of stars', 'Turns the player you pick into a rock, frog, rat or tree, or lifts them into the air', 'Makes flowers bloom', 'Three magic emotes'] },
} as const satisfies Record<string, Legend>
export type LegendId = keyof typeof LEGENDS
export const LEGEND_IDS = Object.keys(LEGENDS) as LegendId[]
/** For the shop and the closet: dearest first. */
export const LEGENDS_BY_PRICE: readonly LegendId[] = [...LEGEND_IDS].sort((a, b) => LEGENDS[b].price - LEGENDS[a].price)
export const isLegend = (x: unknown): x is LegendId => typeof x === 'string' && Object.hasOwn(LEGENDS, x)
export const legendKey = (id: LegendId) => `legend.${id}`
export const legendOf = (key: string): LegendId | undefined => (key.startsWith('legend.') && isLegend(key.slice(7)) ? (key.slice(7) as LegendId) : undefined)

/** What Lalruanga can turn someone into. `lift` raises them into the air as they are, and `bloom` is for the ground: glowing mushrooms and flowers spring up. */
export const SPELLS = { rock: 'Rock', frog: 'Frog', rat: 'Rat', tree: 'Tree', lift: 'Lift', bloom: 'Bloom' } as const
export type SpellId = keyof typeof SPELLS
export const SPELL_IDS = Object.keys(SPELLS) as SpellId[]
export const isSpell = (x: unknown): x is SpellId => typeof x === 'string' && Object.hasOwn(SPELLS, x)
/** `ms` is how long it lasts, `every` the wait between two spells of one magician, `safe` how long nobody can enchant the same player again once it wears off, `reach` in metres. */
export const SPELL = { ms: 8000, every: 20_000, safe: 45_000, reach: 12, bloomMs: 14_000 } as const
/** How high `lift` holds someone above the ground, in metres. */
export const LIFT_UP = 2.3
/** Frogs and rats can still get about, slowly. Rocks and trees stay put. */
export const SPELL_SPEED: Partial<Record<SpellId, number>> = { frog: 3.4, rat: 5 }
/** Flying: how high the feet are above the ground, over the heads of everyone else, how much higher Space goes, and the speeds in metres a second. */
export const FLY = { up: 3.1, more: 1.4, speed: 8, fast: 12 } as const

/**
 * The one power button of the other skins: an entry here is all a skin needs for the button, the J key and the server's checks.
 * What it does on screen is in POWER_FX in the web app's lib/magic.ts. `every` is the wait between two uses, `reach` in metres, and `ms` how long
 * it lasts. With `catches` the server lists the people nearby whom it reaches; `hold` is how long the people it catches cannot walk away, and `safe` how long they are then left alone.
 */
export interface Power { name: string; hint: string; every: number; reach: number; ms: number; hold: number; safe: number; catches: boolean }
export const POWERS: Partial<Record<LegendId, Power>> = {
  vanapa: { name: 'Hlado', hint: 'Call out and push everyone back', every: 30_000, reach: 8, ms: 8000, hold: 0, safe: 0, catches: true },
  lal: { name: 'Call', hint: 'Call people to gather and bow', every: 40_000, reach: 14, ms: 7000, hold: 7000, safe: 45_000, catches: true },
  khuavang: { name: 'Hush', hint: 'Bring the silence of Khuavang', every: 45_000, reach: 14, ms: 12_000, hold: 0, safe: 0, catches: false },
  phung: { name: 'Scare', hint: 'Roar and shake the ground', every: 25_000, reach: 16, ms: 3200, hold: 1800, safe: 30_000, catches: true },
}
/** Vanapa's aura keeps people this far away while it lasts. */
export const AURA_R = 3.4
/** How long the khuavang chhinchhiah, the glowing mole, stays on whoever broke the silence. */
export const MOLE_MS = 180_000
/** The ring people bow in: more people, a wider ring. */
export const bowRing = (n: number) => Math.max(2.2, (n * 0.95) / (Math.PI * 2) + 0.6)
/** Someone with a Phung on their shoulders walks at this share of their speed. */
export const PHUNG_LOAD = 0.3
