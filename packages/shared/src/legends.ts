/**
 * Whole-figure skins from Mizo history and folklore, bought with coins and kept in `owned` as legend.id.
 * One dresses the entire avatar while it is on, over the player's own look, which stays saved underneath.
 * The order is part of how looks are sent (see packLook), so add new ones at the end.
 */
export const LEGENDS = {
  vanapa: { name: 'Vanapa', price: 400, tag: 'The bravest pasaltha', about: 'The hunter and counsellor of Lalsavunga\'s village, in the warrior\'s white cloth with black bands, a red goat-hair headdress and his flintlock on his back.' },
  lal: { name: 'Lusai Lal', price: 500, tag: 'Chief of the hills', about: 'A Sailo chief in dark blue cloth with red lines, amber beads and king-crow plumes. Stand still and he lights his bamboo pipe.' },
  khuavang: { name: 'Khuavang', price: 600, tag: 'Kind spirit of the high hills', about: 'Smaller than people and made of mountain light. Sparks drift round it, and flowers open where it walks.' },
  phung: { name: 'Phung', price: 750, tag: 'The dark one on the forest path', about: 'Huge, pitch black and wild-haired, with Chhura\'s magic horn at its hip. Its steps shake the ground for everyone near.' },
  lalruanga: { name: 'Lalruanga', price: 1000, tag: 'The greatest magician', about: 'Fly over the crowd, turn players into rocks, frogs, rats or trees for a few seconds, and use three magic emotes of his own.' },
} as const
export type LegendId = keyof typeof LEGENDS
export const LEGEND_IDS = Object.keys(LEGENDS) as LegendId[]
export const isLegend = (x: unknown): x is LegendId => typeof x === 'string' && Object.hasOwn(LEGENDS, x)
export const legendKey = (id: LegendId) => `legend.${id}`
export const legendOf = (key: string): LegendId | undefined => (key.startsWith('legend.') && isLegend(key.slice(7)) ? (key.slice(7) as LegendId) : undefined)

/** What Lalruanga can turn someone into. `bloom` is for the ground instead: glowing mushrooms and flowers spring up. */
export const SPELLS = { rock: 'Rock', frog: 'Frog', rat: 'Rat', tree: 'Tree', bloom: 'Bloom' } as const
export type SpellId = keyof typeof SPELLS
export const SPELL_IDS = Object.keys(SPELLS) as SpellId[]
export const isSpell = (x: unknown): x is SpellId => typeof x === 'string' && Object.hasOwn(SPELLS, x)
/** `ms` is how long it lasts, `every` the wait between two spells of one magician, `safe` how long nobody can enchant the same player again once it wears off, `reach` in metres. */
export const SPELL = { ms: 8000, every: 20_000, safe: 45_000, reach: 12, bloomMs: 14_000 } as const
/** Frogs and rats can still get about, slowly. Rocks and trees stay put. */
export const SPELL_SPEED: Partial<Record<SpellId, number>> = { frog: 3.4, rat: 5 }
/** Flying: how high the feet are above the ground, over the heads of everyone else, how much higher Space goes, and the speeds in metres a second. */
export const FLY = { up: 3.1, more: 1.4, speed: 8, fast: 12 } as const
