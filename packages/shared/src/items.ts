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
  gelPistol: { name: 'Pocket pistol', use: 'Shoot', hint: 'Free sidearm. Quick to swing, light hits.' },
  gelBlaster: { name: 'Gel rifle', use: 'Shoot', hint: 'Free rifle. Steady fire where you look.' },
  gelLongshot: { name: 'Longshot', use: 'Shoot', hint: 'Free sniper. Slow and heavy, no scope.' },
  gelViper: { name: 'Viper pistol', use: 'Shoot', hint: 'Red dot sight, tight aim and harder hits.' },
  gelRepeater: { name: 'Aurora rifle', use: 'Shoot', hint: 'Fast and accurate, with a 3x scope.' },
  gelFrost: { name: 'Frostbite sniper', use: 'Shoot', hint: '8x scope. Half a player in one shot.' },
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

/** How each blaster shoots. `every` is in ms, `loose` is how far shots wander, `size` how big the gel
 * lands, `power` what one ball takes in Gel Blaster War (10 is a player) and `cost` what it uses of the
 * gel tank, which refills at 9 a second. `scope` is the most zoom through the sight, 0 for none.
 * Free guns have no scope, wander more and hit softer. Paid ones each have their own edge, but none
 * of them wins on its own: aim and cover still matter more. */
export type GunClass = 'pistol' | 'rifle' | 'sniper' | 'shotgun' | 'launcher'
export interface Blaster { kind: GunClass; every: number; balls: number; speed: number; loose: number; size: number; power: number; cost: number; scope: number; colors: string[] }
export const BLASTERS: Partial<Record<ItemId, Blaster>> = {
  gelPistol: { kind: 'pistol', every: 260, balls: 1, speed: 28, loose: 1.5, size: 0.8, power: 0.8, cost: 0.8, scope: 0, colors: ['#ffd166', '#ff9f43'] },
  gelBlaster: { kind: 'rifle', every: 140, balls: 1, speed: 30, loose: 1, size: 1, power: 0.7, cost: 0.7, scope: 0, colors: ['#5ff0b0', '#38a3ff', '#ff5dc8'] },
  gelLongshot: { kind: 'sniper', every: 1100, balls: 1, speed: 44, loose: 0.6, size: 1.3, power: 3, cost: 3, scope: 0, colors: ['#f4fbff', '#9fdcff'] },
  gelViper: { kind: 'pistol', every: 220, balls: 1, speed: 34, loose: 0.45, size: 0.9, power: 1.1, cost: 0.9, scope: 2, colors: ['#ff5d5d', '#ffb3b3'] },
  gelRepeater: { kind: 'rifle', every: 90, balls: 1, speed: 36, loose: 0.45, size: 0.9, power: 0.75, cost: 0.6, scope: 3, colors: ['#5ff0b0', '#4fd8e8', '#8a7bff', '#d06bff'] },
  gelFrost: { kind: 'sniper', every: 1250, balls: 1, speed: 62, loose: 0.04, size: 1.6, power: 5, cost: 4, scope: 8, colors: ['#bfefff', '#5fc8ff'] },
  gelScatter: { kind: 'shotgun', every: 620, balls: 5, speed: 26, loose: 3.4, size: 1.1, power: 0.7, cost: 2.5, scope: 0, colors: ['#f4fbff', '#9fdcff', '#7fb8ff'] },
  gelComet: { kind: 'launcher', every: 900, balls: 1, speed: 24, loose: 0.1, size: 3, power: 5, cost: 5, scope: 2, colors: ['#ffb84d', '#ff7a3d'] },
}
/** Free guns everybody is handed for a match. */
export const FREE_GUNS: ItemId[] = ['gelPistol', 'gelBlaster', 'gelLongshot']
export const isBlaster = (i: ItemId | null): boolean => i !== null && i in BLASTERS
/** Only for coins. They stay with the wallet that bought them, so they cannot be given away. */
export const ITEM_PRICE: Partial<Record<ItemId, number>> = { gelViper: 350, gelScatter: 400, gelRepeater: 600, gelComet: 900, gelFrost: 1100, skates: 250, hoverboard: 750 }
/** The store hands these out for nothing, once each. */
export const FREE_ITEMS: ItemId[] = ['glowstick', 'cocoa', 'popcorn', 'skateboard', 'scooter', 'gelBlaster', 'gelPistol', 'gelLongshot', 'sparkler', 'foamHand']
/** What the carnival games and the wheel can give, besides pets. */
export const PRIZE_ITEMS: ItemId[] = ['balloon', 'plush', 'cottonCandy', 'pinwheel']

/** Top speed in metres per second for things you ride. Running is 8.5. */
export const RIDES: Partial<Record<ItemId, number>> = { skateboard: 13, scooter: 11, skates: 11.5, hoverboard: 15 }
/** You never run out of these: giving one away hands over a copy. */
export const keepsCopy = (i: ItemId) => STARTER_ITEMS.includes(i)
export const isItem = (x: unknown): x is ItemId => typeof x === 'string' && Object.hasOwn(ITEMS, x)

/** Emotes sold in the store, kept in `owned` as emote.id. */
export const PAID_EMOTES = {
  otb: { name: 'OTB dance', price: 350, hint: 'The boy band OTB\'s own routine, with their track for everyone near you.' },
  floss: { name: 'Floss', price: 200, hint: 'Swing both arms side to side, hips the other way.' },
  pony: { name: 'Pony ride', price: 250, hint: 'Hold the reins and gallop on the spot.' },
  airGuitar: { name: 'Air guitar', price: 200, hint: 'Shred a guitar that is not there, head banging included.' },
} as const
export type PaidEmote = keyof typeof PAID_EMOTES
export const emoteKey = (id: PaidEmote) => `emote.${id}`
const emoteOf = (key: string): PaidEmote | undefined => (key.startsWith('emote.') && Object.hasOwn(PAID_EMOTES, key.slice(6)) ? (key.slice(6) as PaidEmote) : undefined)
/** What a toy or a piece to wear costs. Undefined for free and unknown things. */
export const priceOf = (key: string): number | undefined => {
  if (isItem(key)) return ITEM_PRICE[key]
  const em = emoteOf(key)
  if (em) return PAID_EMOTES[em].price
  const pet = petOf(key)
  if (pet) return (PETS[pet] as PetKind).price
  return pieceOf(key)?.piece.price
}
export const nameOf = (key: string): string => {
  if (isItem(key)) return ITEMS[key].name
  const em = emoteOf(key)
  if (em) return PAID_EMOTES[em].name
  const pet = petOf(key)
  return pet ? PETS[pet].name : (pieceOf(key)?.piece.name ?? '')
}
