/**
 * The main sponsor (Rin, 2026-12-23): one name and logo, set by an admin, on banners beside the main
 * screen and across the fest. Without one the same banners invite somebody to become it.
 */
import { HILL, GAME_BOOTHS, BOOTH_HALF, CAROUSEL, COASTER, FERRIS, ZIP, hill } from './park.ts'
import { ARCADE, DISCS, PHOTO, STAGE, WISH_BOARD } from './world.ts'

export interface Sponsor {
  name: string
  /** A dark board, for a logo drawn in white or light colors. */
  dark: boolean
  /** Changes with every new logo, so nobody keeps an old copy. 0 is no logo: the name stands in. */
  logo: number
}
export const SPONSOR_NAME_MAX = 40
/** As a data URL. */
export const SPONSOR_LOGO_MAX = 500_000
export const SPONSOR_FREE = 'Sponsor Winter Fest'
/** Who to write to about it, on Instagram (Rin, 2026-12-23). */
export const SPONSOR_CONTACT = '@tlangmi.co'
/** What the drones say. */
export const sponsorSky = (s: Sponsor | null) => (s ? `Sponsored by ${s.name}` : `Contact us for main sponsor ${SPONSOR_CONTACT}`)
export const sponsorLogo = (s: Sponsor | null) => (s?.logo ? `/api/sponsor?v=${s.logo}` : null)
/** What an admin sends. `logo` is a data URL, null takes the logo off, and leaving it out keeps the one there is. */
export interface SponsorEdit { name: string; dark: boolean; logo?: string | null }

/** Width over height of the two pictures every banner uses. */
export const BANNER_WIDE = 8 / 3
export const BANNER_TALL = 0.41
/** One face of a banner: its middle, its width and the way it looks. */
export interface Banner { x: number; y: number; z: number; w: number; ry: number; tall?: boolean }

/** Banners on their own posts, seen from both sides. They are solid, so none may stand on a path. */
export const SPONSOR_STANDS: { x: number; z: number; ry: number; tall?: boolean }[] = [
  // Between the photobooth and the arcade, and in line with the wish board by the Christmas tree
  { x: 10, z: 63, ry: Math.PI }, { x: WISH_BOARD.x + Math.cos(WISH_BOARD.ry) * 3.95, z: WISH_BOARD.z - Math.sin(WISH_BOARD.ry) * 3.95, ry: WISH_BOARD.ry },
  // The park: by the festival gate, the zip line, the open gym and the gazebo
  { x: -63.5, z: 59, ry: 1.9 }, { x: -82.2, z: 64.2, ry: 1 }, { x: -89.4, z: 37.4, ry: 1.2 }, { x: -94.6, z: 14.6, ry: 2.3 },
  // Through the gate to the carnival, and by the rides
  { x: -105.4, z: 46.4, ry: Math.PI / 2, tall: true }, { x: -105.4, z: 54.8, ry: Math.PI / 2, tall: true },
  { x: FERRIS.board.x + 2.6, z: FERRIS.z - 4.6, ry: Math.PI / 2 }, { x: CAROUSEL.x - 5.6, z: CAROUSEL.z - 4.6, ry: 2.5, tall: true },
  { x: COASTER.station.x + 9, z: COASTER.station.z - 1.2, ry: Math.PI, tall: true },
  // Backstage
  { x: -13, z: -9.6, ry: Math.PI, tall: true }, { x: 21, z: -9.6, ry: Math.PI, tall: true },
]
export const STAND_W = { wide: 3.2, tall: 1.4 }

const PI = Math.PI
/** Banners fixed to something that is already there. */
export const SPONSOR_WALLS: Banner[] = [
  // Beside the main screen, and on the back of it
  ...[-1, 1].map((s) => ({ x: s * 13, y: 7.1, z: -5.4, w: 3.8, ry: 0, tall: true })),
  { x: 0, y: 6.4, z: STAGE.back - 0.02, w: 11, ry: PI },
  // On the barrier in front of the crowd
  ...[-1, 1].flatMap((s) => [8, 14.6].map((x) => ({ x: s * x, y: 0.68, z: 6.47, w: 2, ry: 0 }))),
  // Either side of the logo where photobooth pictures are taken
  ...[-1, 1].map((s) => ({ x: (PHOTO.x0 + PHOTO.x1) / 2 + s * 5.2, y: 2.6, z: PHOTO.z1 - PHOTO.wall - 0.06, w: 4, ry: PI })),
  // Over the arcade, between its two signs
  { x: 22.1, y: 7.1, z: ARCADE.z0 - 0.2, w: 4.27, ry: PI },
  // Giant ones down the zip line tower in the park, toward the festival and toward the carnival
  ...[-1, 1].map((s) => ({ x: ZIP.x + s * (ZIP.half + 0.1), y: 16.8, z: ZIP.z, w: 6, ry: s * PI / 2, tall: true })),
  // On the counter of every carnival game
  ...GAME_BOOTHS.map((b) => ({ x: b.x, y: HILL + 0.5, z: b.z + BOOTH_HALF.z - 0.03, w: 2.3, ry: 0 })),
]

// Their boards are solid: a row of small discs, which follows a board however it is turned.
// Added here so world.ts does not need to know about them.
for (const s of SPONSOR_STANDS) {
  const half = (s.tall ? STAND_W.tall : STAND_W.wide) / 2 - 0.1
  const n = s.tall ? 3 : 6
  for (let i = 0; i < n; i++) {
    const k = (i / (n - 1)) * 2 * half - half
    DISCS.push({ x: s.x + Math.cos(s.ry) * k, z: s.z - Math.sin(s.ry) * k, r: 0.2, top: hill(s.x) + (s.tall ? 4.2 : 2.9) })
  }
}
