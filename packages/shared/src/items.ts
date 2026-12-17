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
  skateboard: { name: 'Skateboard', use: 'Ride', hint: 'The fastest way around.' },
  scooter: { name: 'Mini scooter', use: 'Ride', hint: 'Quick, and easy to steer.' },
} as const
export type ItemId = keyof typeof ITEMS
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[]
export const STARTER_ITEMS: ItemId[] = ['glowstick', 'snowball', 'cocoa']
/** Top speed in metres per second for things you ride. Running is 8.5. */
export const RIDES: Partial<Record<ItemId, number>> = { skateboard: 13, scooter: 11 }
/** You never run out of these: giving one away hands over a copy. */
export const keepsCopy = (i: ItemId) => STARTER_ITEMS.includes(i)
export const isItem = (x: unknown): x is ItemId => typeof x === 'string' && Object.hasOwn(ITEMS, x)
