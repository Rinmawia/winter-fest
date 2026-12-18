import { pieceOf } from './avatar.ts'
import { PETS, type PetKind, petOf } from './pets.ts'

export const ITEMS = {
  glowstick: { name: 'Glow stick', use: 'Wave', hint: 'Wave it at the stage.' },
  snowball: { name: 'Snowball', use: 'Throw', hint: 'Throw it where you are facing.' },
  cocoa: { name: 'Hot cocoa', use: 'Sip', hint: 'Warm hands, warm heart.' },
  sparkler: { name: 'Sparkler', use: 'Wave', hint: 'Found by the pit.' },
  foamHand: { name: 'Foam hand', use: 'Cheer', hint: 'Found by the pit.' },
  candyCane: { name: 'Candy cane', use: 'Wave', hint: 'Found in the Christmas zone.' },
  gift: { name: 'Gift box', use: 'Show', hint: 'Found under the tree.' },
  guitar: { name: 'Toy guitar', use: 'Play', hint: 'Found in the arcade.' },
  gelBlaster: { name: 'Gel blaster', use: 'Shoot', hint: 'Fires soft gel balls where you look.' },
  gelRepeater: { name: 'Aurora repeater', use: 'Shoot', hint: 'Twice the pace, in northern lights colors.' },
  gelScatter: { name: 'Snowburst', use: 'Shoot', hint: 'Five balls at once. Best up close.' },
  gelComet: { name: 'Comet launcher', use: 'Shoot', hint: 'One slow, huge splat.' },
  skateboard: { name: 'Skateboard', use: 'Ride', hint: 'The fastest way around.' },
  scooter: { name: 'Mini scooter', use: 'Ride', hint: 'Quick, and easy to steer.' },
  balloon: { name: 'Heart balloon', use: 'Wave', hint: 'Won at the carnival.' },
  plush: { name: 'Teddy bear', use: 'Hug', hint: 'Won at the carnival.' },
  cottonCandy: { name: 'Cotton candy', use: 'Eat', hint: 'Won at the carnival.' },
  popcorn: { name: 'Popcorn', use: 'Eat', hint: 'Free at the store.' },
  pinwheel: { name: 'Pinwheel', use: 'Blow', hint: 'Won at the carnival.' },
  skates: { name: 'Roller skates', use: 'Skate', hint: 'Glide on eight glowing wheels.' },
  hoverboard: { name: 'Hoverboard', use: 'Ride', hint: 'Floats over the snow on a cushion of light.' },
} as const
export type ItemId = keyof typeof ITEMS
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[]
export const STARTER_ITEMS: ItemId[] = ['glowstick', 'snowball', 'cocoa']

/** How each blaster shoots. `every` is in ms, `size` is how big the gel lands and `power` what one ball
 * takes in Gel Blaster War. All four do about the same a second, so the paid ones are a style and not a win. The default one is found for free. */
export const BLASTERS: Partial<Record<ItemId, { every: number; balls: number; speed: number; loose: number; size: number; power: number; colors: string[] }>> = {
  gelBlaster: { every: 140, balls: 1, speed: 30, loose: 0.5, size: 1, power: 1, colors: ['#5ff0b0', '#38a3ff', '#ff5dc8'] },
  gelRepeater: { every: 80, balls: 1, speed: 33, loose: 0.7, size: 0.9, power: 0.6, colors: ['#5ff0b0', '#4fd8e8', '#8a7bff', '#d06bff'] },
  gelScatter: { every: 620, balls: 5, speed: 26, loose: 3.4, size: 1.1, power: 1, colors: ['#f4fbff', '#9fdcff', '#7fb8ff'] },
  gelComet: { every: 900, balls: 1, speed: 24, loose: 0.1, size: 3, power: 6, colors: ['#ffb84d', '#ff7a3d'] },
}
export const isBlaster = (i: ItemId | null): boolean => i !== null && i in BLASTERS
/** Only for coins. They stay with the wallet that bought them, so they cannot be given away. */
export const ITEM_PRICE: Partial<Record<ItemId, number>> = { gelScatter: 400, gelRepeater: 600, gelComet: 900, skates: 250, hoverboard: 750 }
/** The store hands these out for nothing, once each. */
export const FREE_ITEMS: ItemId[] = ['glowstick', 'cocoa', 'popcorn', 'skateboard', 'scooter', 'gelBlaster', 'sparkler', 'foamHand']
/** What the carnival games and the wheel can give, besides pets. */
export const PRIZE_ITEMS: ItemId[] = ['balloon', 'plush', 'cottonCandy', 'pinwheel']

/** Top speed in metres per second for things you ride. Running is 8.5. */
export const RIDES: Partial<Record<ItemId, number>> = { skateboard: 13, scooter: 11, skates: 11.5, hoverboard: 15 }
/** You never run out of these: giving one away hands over a copy. */
export const keepsCopy = (i: ItemId) => STARTER_ITEMS.includes(i)
export const isItem = (x: unknown): x is ItemId => typeof x === 'string' && Object.hasOwn(ITEMS, x)

/** What a toy or a piece to wear costs. Undefined for free and unknown things. */
export const priceOf = (key: string): number | undefined => {
  if (isItem(key)) return ITEM_PRICE[key]
  const pet = petOf(key)
  if (pet) return (PETS[pet] as PetKind).price
  return pieceOf(key)?.piece.price
}
export const nameOf = (key: string): string => {
  if (isItem(key)) return ITEMS[key].name
  const pet = petOf(key)
  return pet ? PETS[pet].name : (pieceOf(key)?.piece.name ?? '')
}
