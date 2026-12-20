/**
 * Pets walk (or fly) after you, up to five at a time. Some are only won at the carnival games, some
 * are bought with coins and a few special ones cost more. Owned pets are kept with the wallet as
 * `pet.<id>`, like bought clothes.
 */
export interface PetKind {
  name: string
  /** Coins. Without a price it is a carnival prize. */
  price?: number
  /** Paid, with something extra: a glow, wings, a trail. */
  special?: boolean
  fly?: boolean
  tag: string
  /** Body color, then a second color. */
  c: [string, string]
}
export const PETS = {
  kitten: { name: 'Kitten', tag: 'Curious, and quick on its feet', c: ['#f2a65a', '#fff3e4'] },
  puppy: { name: 'Puppy', tag: 'Wags at everyone it meets', c: ['#c58a52', '#f6ead2'] },
  bunny: { name: 'Bunny', tag: 'Hops a little behind you', c: ['#f4f2ec', '#f3a0b5'] },
  chick: { name: 'Snow chick', fly: true, tag: 'A fluffy bird that flutters by your shoulder', c: ['#ffe08a', '#ff9f43'] },
  duckling: { name: 'Duckling', tag: 'Won at the duck shoot, of course', c: ['#ffd166', '#ff8f3d'] },
  corgi: { name: 'Corgi', price: 375, tag: 'Short legs, big heart', c: ['#e59a4f', '#ffffff'] },
  blackcat: { name: 'Black cat', price: 375, tag: 'Green eyes that glow at night', c: ['#24232a', '#7dffb0'] },
  penguin: { name: 'Penguin', price: 525, tag: 'Waddles, then slides on its belly', c: ['#1d2530', '#f4f2ec'] },
  fox: { name: 'Snow fox', price: 600, tag: 'White as the first snow', c: ['#f4f8ff', '#9fb4d8'] },
  owl: { name: 'Owl', price: 675, fly: true, tag: 'Glides over your head', c: ['#8a6a4a', '#f6ead2'] },
  panda: { name: 'Red panda', price: 750, tag: 'Fluffy striped tail', c: ['#c8542a', '#2a1c17'] },
  reindeer: { name: 'Glow reindeer', price: 1350, special: true, tag: 'A red nose that lights up the dark', c: ['#8a5a3a', '#ff3b3b'] },
  dragon: { name: 'Frost dragon', price: 1800, special: true, fly: true, tag: 'Tiny wings and a trail of snowflakes', c: ['#5fd3ff', '#e8fbff'] },
  unicorn: { name: 'Aurora unicorn', price: 2250, special: true, tag: 'A mane in northern lights colors', c: ['#f6f4ee', '#b06bff'] },
} satisfies Record<string, PetKind>
export type PetId = keyof typeof PETS
export const PET_IDS = Object.keys(PETS) as PetId[]
export const PET_MAX = 5
export const isPet = (x: unknown): x is PetId => typeof x === 'string' && Object.hasOwn(PETS, x)
export const petKey = (id: PetId) => `pet.${id}`
export const petOf = (key: string): PetId | undefined => (key.startsWith('pet.') && isPet(key.slice(4)) ? (key.slice(4) as PetId) : undefined)
/** Won, never bought. */
export const PRIZE_PETS = PET_IDS.filter((p) => !(PETS[p] as PetKind).price)
