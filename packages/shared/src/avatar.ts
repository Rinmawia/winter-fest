export const SKINS = ['#ffe0c7', '#f3c6a0', '#dda374', '#b97a4e', '#8a5535', '#5b3622'] as const
export const HAIRS = ['none', 'short', 'spiky', 'bob', 'long', 'bun', 'afro'] as const
export const HAIR_COLORS = ['#17130f', '#4a2c1a', '#a8622c', '#e8c26a', '#c9ced6', '#d8345f', '#3c7dff', '#2fb58a'] as const
export const OUTFITS = ['tee', 'hoodie', 'puffer', 'santa', 'dress', 'suit'] as const
export const CLOTH_COLORS = ['#e5383b', '#ff8f3d', '#ffd166', '#1f7a5c', '#2f6fed', '#7b4bd6', '#f2f5f7', '#1d2530'] as const
export const ACCESSORIES = ['santaHat', 'beanie', 'antlers', 'headphones', 'glasses', 'scarf', 'backpack', 'wings'] as const

export type Accessory = (typeof ACCESSORIES)[number]
export interface AvatarLook {
  skin: string
  hair: (typeof HAIRS)[number]
  hairColor: string
  outfit: (typeof OUTFITS)[number]
  top: string
  bottom: string
  accessories: Accessory[]
}

/** Only one of these fits on a head at a time. */
export const HEADWEAR: Accessory[] = ['santaHat', 'beanie', 'antlers', 'headphones']

export const DEFAULT_LOOK: AvatarLook = {
  skin: SKINS[2], hair: 'short', hairColor: HAIR_COLORS[0], outfit: 'puffer', top: CLOTH_COLORS[0], bottom: CLOTH_COLORS[7], accessories: ['scarf'],
}

export function randomLook(): AvatarLook {
  const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
  return sanitizeLook({
    skin: pick(SKINS), hair: pick(HAIRS), hairColor: pick(HAIR_COLORS), outfit: pick(OUTFITS), top: pick(CLOTH_COLORS), bottom: pick(CLOTH_COLORS),
    accessories: ACCESSORIES.filter(() => Math.random() < 0.25),
  })
}

/** Cookies and the network are both untrusted: anything not on a list falls back to the default. */
export function sanitizeLook(input: unknown): AvatarLook {
  const v = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const one = <T extends string>(list: readonly T[], x: unknown, d: T): T => (list.includes(x as T) ? (x as T) : d)
  const accessories = ACCESSORIES.filter((a) => Array.isArray(v.accessories) && v.accessories.includes(a))
  const firstHead = accessories.find((a) => HEADWEAR.includes(a))
  return {
    skin: one(SKINS, v.skin, DEFAULT_LOOK.skin as (typeof SKINS)[number]),
    hair: one(HAIRS, v.hair, DEFAULT_LOOK.hair),
    hairColor: one(HAIR_COLORS, v.hairColor, DEFAULT_LOOK.hairColor as (typeof HAIR_COLORS)[number]),
    outfit: one(OUTFITS, v.outfit, DEFAULT_LOOK.outfit),
    top: one(CLOTH_COLORS, v.top, DEFAULT_LOOK.top as (typeof CLOTH_COLORS)[number]),
    bottom: one(CLOTH_COLORS, v.bottom, DEFAULT_LOOK.bottom as (typeof CLOTH_COLORS)[number]),
    accessories: accessories.filter((a) => !HEADWEAR.includes(a) || a === firstHead),
  }
}
