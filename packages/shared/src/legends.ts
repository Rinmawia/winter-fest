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
