/**
 * The festival ground, in metres, drawn from the layout plan: one unit there is 5.5 cm here. +z is
 * south, where players arrive, and the front edge of the stage is at z = 4. Positions travel as
 * small numbers, so x has to stay between -180 and 302 and z between -106 and 303, see packPos. The park
 * and the carnival are west of the festival, see park.ts.
 */
import { ARENA, arenaCovers } from './arena.ts'
import { RN, RN_BENCHES, RN_BOXES, RN_DISCS, RN_GRILL, RN_LANES, RN_LAP, RN_RISE, RN_STORES, RN_WEST, onRoad } from './ramhlun.ts'
import { boulderTop, roundBoulder } from './climb.ts'
import { JETTY, RIVER_DISCS, RIVER_FOOT, deckAt, onRiverside, toRiverPath, toShore } from './river.ts'
import { toTrail, TLANG, TLANG_BENCHES, TLANG_BOXES, TLANG_DISCS, TLANG_FOOT, TLANG_LADDER, TLANG_PEAK, keepOnTrail, onTlang } from './tlang.ts'
import { COASTER, ZIP, PARK_BENCHES, hill, CAROUSEL, FERRIS_DECK, STATION_DECK, BOOTH_HALF, CARNIVAL, CLEARINGS, BONFIRES, FERRIS, GAME_BOOTHS, GATES, GYM, KIDS, MONKEY, PARK, PARK_TREES, SHOPS, SLIDE, SWINGS, TRUNK_R, type SeatSpot } from './park.ts'

export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** The festival itself. */
export const FEST: Rect = { x0: -58, x1: 58, z0: -8.5, z1: 81 }
/** Festival, park and carnival together. */
export const GROUND: Rect = { x0: -156, x1: 58, z0: -8.5, z1: 81 }
/** The Aizawl Peak drive-in extension east of the festival. */
export const DRIVE_IN: Rect = { x0: 57, x1: 165, z0: -31, z1: 43 }
/**
 * The back yard: a strip behind the stage, the width of the festival, with the restrooms, the cosmos
 * fields and the zip line landings. Ramhlun North starts behind it, see ramhlun.ts, and the arena further back.
 */
export const BACKYARD: Rect = { x0: FEST.x0, x1: FEST.x1, z0: -19, z1: FEST.z0 }
/** Restrooms in the back yard's west corner, doors to the east: men's to the north, women's to the south. */
export const RESTROOMS = { x0: FEST.x0 + 1, x1: -50, z0: -18.6, z1: -9.6, h: 3.6, doors: [{ z: -16.2, men: true }, { z: -12, men: false }] } as const
/** Cosmos fields behind the stage, either side of the stage landing, and a small one in the east corner. */
export const COSMOS: Rect[] = [{ x0: -40, x1: 2.5, z0: -18.4, z1: -14.4 }, { x0: 13, x1: 47, z0: -18.4, z1: -14.4 }, { x0: 49.5, x1: 57.4, z0: -13.6, z1: -9.2 }]
/** Gel Blaster War is played behind the stage, see arena.ts. The only way in is through the pods at the arcade. */
export const inside = (r: Rect, x: number, z: number, slack = 0) => x > r.x0 - slack && x < r.x1 + slack && z > r.z0 - slack && z < r.z1 + slack
export const inArena = (z: number) => z < -60
/** Anywhere a player can be. Rides lift people off the ground, so height is not checked here. */
export const inWorld = (x: number, z: number) => inside(GROUND, x, z, 1) || inside(DRIVE_IN, x, z, 1) || inside(BACKYARD, x, z, 1) || inside(RN, x, z, 1) || inside(RN_WEST, x, z, 1) || inside(ARENA, x, z, 1) || onTlang(x, z, 1) || onRiverside(x, z, 1)

export const PLAYER_R = 0.4
export const PLAYER_H = 1.8
export const STEP = 0.35
export const SPAWN = { x: -2, z: 54.5 }
/**
 * Where newcomers appear: one of four meeting spots, the entrance plaza, the carnival, the zip line
 * tower in the park and the photobooth, so a crowd that arrives together is spread round the fest
 * and nobody stands in one heap. Each spot is an area a few metres across, and never inside anything.
 */
export const SPAWNS: { name: string; x: number; z: number; w: number; d: number; hole?: number }[] = [
  { name: 'Entrance', x: SPAWN.x, z: SPAWN.z, w: 18, d: 9 },
  { name: 'Carnival', x: -130, z: 30, w: 12, d: 8 },
  // Round the zip line tower, clear of its legs
  { name: 'Zip line', x: ZIP.x, z: ZIP.z, w: 14, d: 10, hole: 3.5 },
  // Inside the photobooth, between the open front and the camera
  { name: 'Photobooth', x: -13.6, z: 63.5, w: 16, d: 4 },
]
export function spawnAt(rnd: () => number = Math.random): { x: number; z: number } {
  const s = SPAWNS[Math.min(SPAWNS.length - 1, Math.floor(rnd() * SPAWNS.length))]
  for (let i = 0; i < 16; i++) {
    const p = { x: s.x + (rnd() - 0.5) * s.w, y: 0, z: s.z + (rnd() - 0.5) * s.d }
    if (s.hole && Math.hypot(p.x - s.x, p.z - s.z) < s.hole) continue
    p.y = hill(p.x)
    const q = { ...p }
    collide(q)
    if (Math.hypot(q.x - p.x, q.z - p.z) < 0.01) return { x: p.x, z: p.z }
  }
  return { x: SPAWN.x, z: SPAWN.z }
}

export const STAGE = { x: 18.6, back: -7.3, front: 4, h: 1.5 }
export const CATWALK = { x: 3.3, z0: 4, z1: 13.4 }
export const RAMP = { x: 2, z0: 13.4, z1: 19 }
/** Three screens: one big one for the stream, and a small one on either side of the stage for cam, ads and super chats. */
export const MAIN_SCREEN = { w: 21.4, h: 12.04, y: 8.2, z: -5.4 }
export const SIDE_SCREEN = { w: 12.4, h: 6.97, x: 27.6, y: 10.1, z: 1.6, tilt: 0.16 }

export const PIT: Rect = { x0: -33.5, x1: 33.5, z0: -2.3, z1: 43.3 }
export const TREE = { x: -45.6, z: 68.6, r: 3.2, ring: 12 }
export const WISH_BOARD = { x: -36.4, z: 62.4, ry: 0.75 * Math.PI }

/** Half the width of a tent. */
export const STALL_HALF = 3.9
/** How much higher the tents' walls and roofs stand than they first did (eaves at 3.05 + this). */
export const TENT_LIFT = 0.8
const at = (x: number, z: number, ry: number) => ({ x, z, ry })
const WEST = -Math.PI / 2
const EAST = Math.PI / 2
/** Where somebody stands to look at a tent. */
export const before = (p: { x: number; z: number; ry: number }, d = STALL_HALF + 1.4) => ({ x: p.x + Math.sin(p.ry) * d, z: p.z + Math.cos(p.ry) * d })
const rows = Array.from({ length: 6 }, (_, i) => -2.1 + i * 9.84)
/**
 * Twenty-nine tents: two streets of twelve, left and right of the pit, six along the bottom of it, and the
 * outer rows. The last tent of the east outer row, next to Recharge, is the Thingpui Dawr cafe since 2026-12-20.
 */
export const STALLS = [
  ...rows.map((z) => at(-37.9, z, WEST)), ...rows.map((z) => at(37.9, z, EAST)),
  ...[-28.3, -18.9, -9.4, 9.4, 18.9, 28.3].map((x) => at(x, 47.1, 0)),
  ...rows.map((z) => at(-52.1, z, EAST)), ...rows.slice(0, 5).map((z) => at(52.1, z, WEST)),
]
/** Thingpui Dawr, the Mizo cafe, where stall 30 was. As small as the tents it shares a row with since 2026-12-23 (Rin). */
export const CAFE = at(52.6, 45.2, WEST)
/** Near enough to buy at Thingpui Dawr: its tent at the fest, or its grill in Ramhlun North. */
export const atCafe = (x: number, z: number, reach = 14) => Math.hypot(x - CAFE.x, z - CAFE.z) <= reach || Math.hypot(x - RN_GRILL.x, z - RN_GRILL.z) <= reach / 2
/**
 * Everywhere a business can rent, by number: the market tents, a gap where stall 30 was before it became
 * the cafe, and the stores in Ramhlun North. A stall's `n` is its index here, and the numbers that are
 * paid for and saved count from 1.
 */
export const PLOTS: ({ x: number; z: number; ry: number } | null)[] = [...STALLS, null, ...RN_STORES]
const FIRST_STORE = STALLS.length + 1
/** Is plot `n` (from 0) a store in Ramhlun North? */
export const isStore = (n: number) => n >= FIRST_STORE
/** What people call plot `n`, counting from 0: "Stall 5", or "Store 3" in Ramhlun North, which has its own numbers. */
export const plotName = (n: number) => (isStore(n) ? `Store ${n - FIRST_STORE + 1}` : `Stall ${n + 1}`)
/** The same with the street, where stalls and stores are mixed. */
export const plotFull = (n: number) => (isStore(n) ? `${plotName(n)} in Ramhlun North` : plotName(n))
/** For the middle of a sentence, from the number that is paid for and saved: "stall 5", "store 3 in Ramhlun North". */
export const slotText = (slot: number) => { const s = plotFull(slot - 1); return s[0].toLowerCase() + s.slice(1) }
export type BoothId = 'jobs' | 'store' | 'recharge' | 'spin'
/** The cafe, Hnaruak, Recharge, Store and Spin tents are this much smaller than a stall (Rin, 2026-12-20). */
export const BOOTH_SCALE = 0.72
/** Half the width of one of those tents. */
export const BOOTH_TENT = STALL_HALF * BOOTH_SCALE
/** The bottom right corner: below the cafe, Hnaruak (sign up as a rider), Recharge and the Store in one row, then the wheel. */
export const BOOTHS: { id: BoothId; name: string; x: number; z: number; ry: number }[] = [
  { id: 'jobs', name: 'Hnaruak', x: 52.6, z: 52.6, ry: WEST },
  { id: 'recharge', name: 'Recharge', x: 52.6, z: 60, ry: WEST },
  { id: 'store', name: 'Store', x: 52.6, z: 67.4, ry: WEST },
  { id: 'spin', name: 'Spin the wheel', x: 41.9, z: 75, ry: Math.PI },
]
/** Three walls around an open front that looks north. */
export const PHOTO = { x0: -30.3, x1: 3.1, z0: 60.3, z1: 78, wall: 1, h: 5 }
/** The official photo platform, in front of the logo wall, and where the booth camera stands. */
export const BOOTH_SPOT = { x: (PHOTO.x0 + PHOTO.x1) / 2, z: PHOTO.z1 - 5, r: 1.7 }
export const BOOTH_CAM = { x: BOOTH_SPOT.x, y: 1.75, z: BOOTH_SPOT.z - 6.8 }
/** Hung photos go on the east wall, in a grid of 8 by 3, starting from the south end. */
export const PHOTO_WALL = { x: PHOTO.x1 - PHOTO.wall - 0.6, z0: PHOTO.z0 + 2.2, z1: PHOTO.z1 - 3, y0: 1.75, y1: 4.35, cols: 8, rows: 3 }
export const ARCADE = { x0: 5.2, x1: 36.7, z0: 69.4, z1: 78 }
/** Cabinets in the arcade, facing north. Index matches GAMES. */
export const CABINETS = [8.2, 12.9, 17.6, 22.3].map((x) => at(x, 75.2, Math.PI))
/** Where players sign up for Gel Blaster War. */
export const TICKETS = at(30.4, 75.4, Math.PI)

export type Zone = 'pit' | 'stalls' | 'arcade' | 'christmas' | 'photo' | 'rewards' | 'arena' | 'plaza' | 'park' | 'carnival' | 'backyard' | 'ramhlun' | 'tlang' | 'river' | 'drive'
export const ZONE_NAMES: Record<Zone, string> = { pit: 'Fan pit', stalls: 'Market street', arcade: 'Arcade', christmas: 'Wishing tree', photo: 'Photobooth', rewards: 'Rewards and recharge', arena: 'Gel Blaster War', plaza: 'Festival ground', park: 'Ngei Ngei Park', carnival: 'Carnival', backyard: 'Cosmos garden', ramhlun: 'Ramhlun North', tlang: 'Sakawrhmuituai Tlang', river: 'Riverside', drive: 'Aizawl Peak drive-in' }
/** South of the park: at the river or on the way down to it, and no longer on the hill road? */
const toRiverside = (x: number, z: number) => onRiverside(x, z, 1) && (toShore(x, z).out < 1 || toRiverPath(x, z).out < 1 && toTrail(x, z).out > 0)
export function zoneAt(x: number, z: number): Zone {
  if (inArena(z)) return 'arena'
  if (inside(DRIVE_IN, x, z, 1)) return 'drive'
  if (inside(RN, x, z) || z < GROUND.z0 - 1 && x < BACKYARD.x0) return 'ramhlun'
  if (z > TLANG.z0 + 1) return toRiverside(x, z) ? 'river' : 'tlang'
  if (x < CARNIVAL.x1) return 'carnival'
  if (x < PARK.x1) return 'park'
  if (z < BACKYARD.z1) return 'backyard'
  if (inside(PIT, x, z)) return 'pit'
  if (Math.hypot(x - TREE.x, z - TREE.z) < TREE.ring + 1) return 'christmas'
  if (inside(PHOTO, x, z, 0.5)) return 'photo'
  if (inside(ARCADE, x, z, 2)) return 'arcade'
  if (x > 37 && z > 52.3) return 'rewards'
  if (Math.abs(x) > 33 && z < 52.3) return 'stalls'
  return 'plaza'
}

/** 1 anywhere in the pit, then falls off to a faint murmur in the outer street, the arcade and the tree. Silent on Sakawrhmuituai Tlang: gone 8 m past its gate. */
export function streamGain(x: number, z: number): number {
  const d = Math.hypot(Math.max(PIT.x0 - x, 0, x - PIT.x1), Math.max(PIT.z0 - z, 0, z - PIT.z1))
  const t = Math.min(1, d / 17)
  const up = Math.min(1, Math.max(0, (z - TLANG.z0) / 8))
  return (1 - (t * t * (3 - 2 * t)) * 0.93) * (1 - up)
}

/** Every seat for two, park first. Their order is their number, which partners send each other. */
export const BENCHES: SeatSpot[] = [...PARK_BENCHES, ...RN_BENCHES, ...TLANG_BENCHES, TLANG_LADDER]

export interface Box { x0: number; x1: number; z0: number; z1: number; top: number; bottom?: number }
export interface Disc { x: number; z: number; r: number; top: number; /** Which of BOULDERS it is, as one can stand on those. */ boulder?: number }

const tent = (p: { x: number; z: number }, top = 3.4 + TENT_LIFT, h = STALL_HALF): Box => ({ x0: p.x - h, x1: p.x + h, z0: p.z - h, z1: p.z + h, top })
export const TEAMS = [
  { name: 'Aurora', color: '#4fe3c1', x: -22, ry: EAST },
  { name: 'Ember', color: '#ff7a3d', x: 22, ry: WEST },
] as const

export const BOXES: Box[] = [
  { x0: -STAGE.x, x1: STAGE.x, z0: STAGE.back, z1: STAGE.front, top: STAGE.h },
  { x0: -CATWALK.x, x1: CATWALK.x, z0: CATWALK.z0, z1: CATWALK.z1, top: STAGE.h },
  // Wall that carries the main screen
  { x0: -15.2, x1: 15.2, z0: STAGE.back, z1: -5.5, top: 14 },
  // Scaffolds with the outer screens
  ...[1, -1].map((s) => ({ x0: s > 0 ? STAGE.x : -33.5, x1: s > 0 ? 33.5 : -STAGE.x, z0: STAGE.back, z1: -2.3, top: 12 })),
  // Platforms that carry the small screens, in front of the roof's legs so those never cover them
  ...[1, -1].map((s) => ({ x0: s > 0 ? 21.2 : -34.0, x1: s > 0 ? 34.0 : -21.2, z0: -2.3, z1: 2.2, top: 3.4 })),
  // Crowd barriers, with the runway between them
  ...[1, -1].map((s) => ({ x0: s > 0 ? 4.4 : -18.4, x1: s > 0 ? 18.4 : -4.4, z0: 6.3, z1: 6.5, top: 1.15 })),
  // Speaker stacks
  ...[1, -1].map((s) => ({ x0: s * 16.6 - 1.1, x1: s * 16.6 + 1.1, z0: 1.2, z1: 3.4, top: 6.8 })),
  ...STALLS.map((p) => tent(p)),
  ...BOOTHS.map((p) => tent(p, (3.4 + TENT_LIFT) * BOOTH_SCALE, BOOTH_TENT)),
  tent(CAFE, (3.4 + TENT_LIFT) * BOOTH_SCALE, BOOTH_TENT),
  // Photobooth
  { x0: PHOTO.x0, x1: PHOTO.x0 + PHOTO.wall, z0: PHOTO.z0, z1: PHOTO.z1, top: PHOTO.h },
  // with presents stacked up its inside
  { x0: PHOTO.x1 - PHOTO.wall - 0.55, x1: PHOTO.x1, z0: PHOTO.z0, z1: PHOTO.z1, top: PHOTO.h },
  { x0: PHOTO.x0, x1: PHOTO.x1, z0: PHOTO.z1 - PHOTO.wall, z1: PHOTO.z1, top: PHOTO.h },
  // Arcade: cabinets, ticket counter, and the wall with the high scores
  ...CABINETS.map((c) => ({ x0: c.x - 0.8, x1: c.x + 0.8, z0: c.z - 0.6, z1: c.z + 0.8, top: 2.4 })),
  { x0: TICKETS.x - 4.5, x1: TICKETS.x + 4.5, z0: TICKETS.z - 0.6, z1: ARCADE.z1, top: 1.2 },
  { x0: ARCADE.x0, x1: ARCADE.x1, z0: 77.4, z1: ARCADE.z1, top: 5.5 },
  // A hedge between the festival and the park, and another before the carnival, each with gates
  ...hedge(FEST.x0, GATES.fest), ...hedge(PARK.x0, GATES.carnival),
  ...BENCHES.map((b) => (b.one ? around(b.x, b.z, b.ry, 1.2, 0.9, 1.9) : around(b.x, b.z, b.ry, 1.1, 0.35, 0.9))),
  ...GYM.filter((g) => g.kind !== 'mat').map((g) => around(g.x, g.z, g.ry, g.kind === 'bar' ? 1.2 : 1.1, 0.3, 2.4)),
  ...GAME_BOOTHS.map((b) => ({ x0: b.x - BOOTH_HALF.x, x1: b.x + BOOTH_HALF.x, z0: b.z - BOOTH_HALF.z, z1: b.z + BOOTH_HALF.z, top: 4 })),
  { ...SHOPS, top: 6 },
  // The kids' area: fence on three sides, open to the west
  { x0: KIDS.x0, x1: KIDS.x1, z0: KIDS.z0 - 0.15, z1: KIDS.z0 + 0.15, top: 0.9 }, { x0: KIDS.x0, x1: KIDS.x1, z0: KIDS.z1 - 0.15, z1: KIDS.z1 + 0.15, top: 0.9 },
  { x0: KIDS.x1 - 0.15, x1: KIDS.x1 + 0.15, z0: KIDS.z0, z1: KIDS.z1, top: 0.9 },
  { x0: SWINGS.x - 0.25, x1: SWINGS.x + 0.25, z0: SWINGS.seats[0] - 1.6, z1: SWINGS.seats[0] - 1.2, top: 3 }, { x0: SWINGS.x - 0.25, x1: SWINGS.x + 0.25, z0: SWINGS.seats[2] + 1.2, z1: SWINGS.seats[2] + 1.6, top: 3 },
  { x0: SLIDE.top.x - 0.9, x1: SLIDE.top.x + 0.9, z0: SLIDE.top.z - 0.9, z1: SLIDE.top.z + 0.9, top: 3.4 },
  ...[MONKEY.x0, MONKEY.x1].map((x) => ({ x0: x - 0.2, x1: x + 0.2, z0: MONKEY.z - 0.7, z1: MONKEY.z + 0.7, top: 2.4 })),
  // Under the roller coaster, behind its fence, and the track through the station
  { x0: -153.5, x1: -106, z0: 58.4, z1: 79.5, top: 1.2 },
  { x0: -147, x1: -118, z0: 54.6, z1: 56.6, top: 0.7 },
  // Low decks to wait on at the station and the ferris wheel
  { ...STATION_DECK }, { ...FERRIS_DECK },
  // The back yard: restrooms and the zip line towers
  { x0: RESTROOMS.x0, x1: RESTROOMS.x1, z0: RESTROOMS.z0, z1: RESTROOMS.z1, top: RESTROOMS.h },
  { x0: ZIP.x - ZIP.half, x1: ZIP.x + ZIP.half, z0: ZIP.z - ZIP.half, z1: ZIP.z + ZIP.half, top: ZIP.y + 1 },
  ...ZIP.lines.map((l) => ({ x0: l.x - ZIP.half, x1: l.x + ZIP.half, z0: l.z - ZIP.half, z1: l.z + ZIP.half, top: l.y + 1 })),
  ...RN_BOXES,
  ...TLANG_BOXES,
]
/** A thin wall along x, except in the gaps. */
function hedge(x: number, gaps: readonly (readonly [number, number])[]): Box[] {
  const out: Box[] = []
  let z = GROUND.z0
  for (const [a, b] of [...gaps, [GROUND.z1, GROUND.z1]]) {
    if (a > z) out.push({ x0: x - 0.5, x1: x + 0.5, z0: z, z1: a, top: 1.3 })
    z = b
  }
  return out
}
/** A box `w` wide and `d` deep, turned by `ry`, as the square that holds it. */
function around(x: number, z: number, ry: number, w: number, d: number, top: number): Box {
  const c = Math.abs(Math.cos(ry))
  const s = Math.abs(Math.sin(ry))
  const hx = (w * c + d * s) / 2
  const hz = (w * s + d * c) / 2
  return { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, top }
}
/** Places the direction signs point to. */
export const PLACES = {
  stage: { name: 'Main stage', x: 0, z: 8 },
  entrance: { name: 'Entrance', x: SPAWN.x, z: SPAWN.z + 4 },
  park: { name: 'Ngei Ngei Park', x: -80, z: 45 },
  zip: { name: 'Zip line', x: ZIP.x, z: ZIP.z },
  gym: { name: 'Open gym', x: -82, z: 41 },
  carnival: { name: 'Carnival', x: -130, z: 30 },
  ferris: { name: 'Ferris wheel', x: FERRIS.board.x, z: FERRIS.board.z },
  coaster: { name: 'Roller coaster', x: COASTER.station.x, z: COASTER.station.z },
  carousel: { name: 'Carousel', x: CAROUSEL.x, z: CAROUSEL.z },
  kids: { name: 'Kids area', x: (KIDS.x0 + KIDS.x1) / 2, z: (KIDS.z0 + KIDS.z1) / 2 },
  shops: { name: 'Pet & couple shops', x: (SHOPS.x0 + SHOPS.x1) / 2, z: (SHOPS.z0 + SHOPS.z1) / 2 },
  arcade: { name: 'Arcade & Gel War', x: (ARCADE.x0 + ARCADE.x1) / 2, z: ARCADE.z0 },
  photo: { name: 'Photobooth', x: (PHOTO.x0 + PHOTO.x1) / 2, z: PHOTO.z0 },
  yard: { name: 'Back yard', x: 0, z: -13 },
  restrooms: { name: 'Restrooms', x: RESTROOMS.x1, z: -14 },
  landing: { name: 'Zip line landing', x: ZIP.lines[0].x, z: ZIP.lines[0].z },
  cosmos: { name: 'Cosmos garden', x: -20, z: -16.4 },
  ramhlun: { name: 'Ramhlun North', x: (RN_LANES[0].x0 + RN_LANES[0].x1) / 2, z: -24 },
  // The fingerposts point to the gate with the hill's own name
  tlang: { name: 'Sakawrhmuituai Tlang gate', sign: 'Sakawrhmuituai Tlang', ...TLANG_FOOT },
  camp: { name: 'Sakawrhmuituai Tlang camp site', x: -91.5, z: 118 },
  peak: { name: 'Sakawrhmuituai Tlang peak', ...TLANG_PEAK },
  river: { name: 'Riverside', ...RIVER_FOOT },
} as const
export type PlaceId = keyof typeof PLACES
/** Fingerposts at the crossroads, each pointing to a few places with how far they are. */
export const SIGNPOSTS: { x: number; z: number; to: PlaceId[] }[] = [
  { x: -55.5, z: 61, to: ['park', 'tlang', 'zip', 'carnival', 'stage', 'entrance'] },
  { x: -82, z: 52.5, to: ['tlang', 'zip', 'gym', 'carnival', 'entrance'] },
  { x: -100, z: 44, to: ['coaster', 'ferris', 'kids', 'carousel', 'zip', 'entrance'] },
  { x: -132, z: 33, to: ['ferris', 'coaster', 'carousel', 'kids', 'shops', 'park'] },
  { x: -76.6, z: 78.4, to: ['tlang', 'zip', 'carnival', 'entrance'] },
  { x: -36, z: -12, to: ['ramhlun', 'restrooms', 'cosmos', 'landing', 'stage'] },
  { x: 45.6, z: -11.5, to: ['ramhlun', 'landing', 'stage', 'entrance'] },
]
export const DISCS: Disc[] = [
  { x: TREE.x, z: TREE.z, r: TREE.r, top: 18 },
  { x: TREE.x - 7.5, z: TREE.z - 5.5, r: 0.9, top: 2.4 }, // snowman
  { x: WISH_BOARD.x, z: WISH_BOARD.z, r: 1, top: 3 },
  ...SIGNPOSTS.map((p) => ({ x: p.x, z: p.z, r: 0.2, top: 3.2 })),
  // Feet of the arch, and the light towers
  ...[[-20.8, 5], [20.8, 5], [-32.4, 22], [32.4, 22]].map(([x, z]) => ({ x, z, r: 0.5, top: 9 })),
  ...PARK_TREES.map((t) => ({ x: t.x, z: t.z, r: TRUNK_R, top: t.h })),
  { x: CAROUSEL.x, z: CAROUSEL.z, r: CAROUSEL.r, top: 6 },
  // Legs of the ferris wheel
  ...[-1, 1].flatMap((s) => [-1, 1].map((k) => ({ x: FERRIS.x + s * (FERRIS.w + 0.9), z: FERRIS.z + k * 6.5, r: 0.6, top: 20 }))),
  ...RN_DISCS,
  ...TLANG_DISCS,
  ...RIVER_DISCS,
  ...BONFIRES.map((b) => ({ x: b.x, z: b.z, r: 0.95, top: 0.5 })),
]

// Everything west of the festival stands on the hill, so its heights are measured from there
for (const b of BOXES) {
  const h = hill((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)
  if (!h) continue
  b.top += h
  b.bottom = (b.bottom ?? 0) + h
}
for (const d of DISCS) d.top += hill(d.x, d.z)

/** What there is to bump into: the arena has its own, depending on the map. */
const solids = (z: number): readonly Box[] => (inArena(z) ? arenaCovers() : BOXES)

const rampHeight = (z: number) => STAGE.h * Math.min(1, Math.max(0, (RAMP.z1 - z) / (RAMP.z1 - RAMP.z0)))

/** Highest surface the feet could rest on, given how high they already are. */
export function groundAt(x: number, z: number, y: number): number {
  let g = hill(x, z)
  for (const b of solids(z)) if (b.top <= y + STEP && b.top > g && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) g = b.top
  if (Math.abs(x) < RAMP.x && z >= RAMP.z0 && z <= RAMP.z1) {
    const h = rampHeight(z)
    if (h <= y + STEP && h > g) g = h
  }
  // The round top of a boulder at the river
  const rock = z > TLANG.z0 ? boulderTop(x, z, y + STEP) : null
  if (rock !== null && rock > g) g = rock
  // The bridge and the jetty at the river
  const deck = z > TLANG.z0 ? deckAt(x, z) : null
  return deck !== null && deck > g && (deck === JETTY.y || deck <= y + STEP * 1.6) ? deck : g
}

export interface Body { x: number; y: number; z: number }
/** Push a body out of everything solid, mutating it. With `open` it may walk off the ends of Ramhlun North, for a caller that then brings it round. */
export function collide(p: Body, r = PLAYER_R, open = false): void {
  const push = (b: Box) => {
    if (p.y >= b.top - STEP || p.y + PLAYER_H <= (b.bottom ?? 0)) return
    const cx = Math.max(b.x0, Math.min(p.x, b.x1))
    const cz = Math.max(b.z0, Math.min(p.z, b.z1))
    const dx = p.x - cx
    const dz = p.z - cz
    const d = Math.hypot(dx, dz)
    if (d >= r) return
    if (d > 1e-6) {
      p.x = cx + (dx / d) * r
      p.z = cz + (dz / d) * r
      return
    }
    const out = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z]
    const i = out.indexOf(Math.min(...out))
    if (i === 0) p.x = b.x0 - r
    else if (i === 1) p.x = b.x1 + r
    else if (i === 2) p.z = b.z0 - r
    else p.z = b.z1 + r
  }
  for (const b of solids(p.z)) push(b)
  // The ramp is a box whose top depends on where along it you stand.
  if (p.z > RAMP.z0 && p.z < RAMP.z1) push({ x0: -RAMP.x, x1: RAMP.x, z0: RAMP.z0, z1: RAMP.z1, top: rampHeight(p.z) })
  for (const d of DISCS) {
    const dx = p.x - d.x
    const dz = p.z - d.z
    if (d.boulder !== undefined) { roundBoulder(p, d.boulder, r); continue }
    const len = Math.hypot(dx, dz)
    if (p.y < d.top - STEP && len < d.r + r) {
      const k = (d.r + r) / (len || 1)
      p.x = d.x + (len ? dx : 1) * k
      p.z = d.z + dz * k
    }
  }
  if (inArena(p.z)) {
    p.x = Math.max(ARENA.x0 + r, Math.min(p.x, ARENA.x1 - r))
    p.z = Math.max(ARENA.z0 + r, Math.min(p.z, ARENA.z1 - r))
    return
  }
  if (keepOnTrail(p, r)) return
  // The ground, back to the far side of Ramhlun North. Its fences are among the boxes
  if (inside(DRIVE_IN, p.x, p.z, 0)) p.x = Math.max(DRIVE_IN.x0 + r, Math.min(p.x, DRIVE_IN.x1 - r))
  else if (!open || !onRoad(p.z)) p.x = Math.max(GROUND.x0 + r, Math.min(p.x, GROUND.x1 - r))
  p.z = Math.max(RN.z0 + r, Math.min(p.z, GROUND.z1 - r))
}

/** A place somebody might wander to: mostly the pit, otherwise something to look at. */
export function spot(rnd: () => number, pit = 0.6): { x: number; z: number } {
  if (rnd() < pit) return { x: (rnd() - 0.5) * 46, z: 16 + rnd() * 25 }
  if (rnd() < 0.15) {
    const c = CLEARINGS[Math.floor(rnd() * CLEARINGS.length)]
    return { x: c.x + (rnd() - 0.5) * c.r, z: c.z + (rnd() - 0.5) * c.r }
  }
  const all = [...STALLS, CAFE, ...BOOTHS, ...CABINETS, TICKETS]
  const p = before(all[Math.floor(rnd() * all.length)], STALL_HALF + 1 + rnd() * 2)
  return rnd() < 0.25 ? { x: -13.6 + (rnd() - 0.5) * 24, z: 64 + rnd() * 10 } : { x: p.x + (rnd() - 0.5) * 4, z: p.z + (rnd() - 0.5) * 2 }
}

/** Is this point inside something solid? Used to keep the camera out of walls. */
export function solidAt(x: number, y: number, z: number): boolean {
  // A camera behind somebody at one end of Ramhlun North is still at the other
  if (z < RN.z1 && !inArena(z) && (x < RN.x0 || x > RN.x1)) { const k = x < RN.x0 ? 1 : -1; x += k * RN_LAP; y -= k * RN_RISE }
  if (y < hill(x, z) + 0.15) return true
  for (const b of solids(z)) if (y < b.top + 0.1 && y > (b.bottom ?? -1) - 0.1 && x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2) return true
  for (const d of DISCS) if (d.r > 1.5 && y < Math.min(d.top, 9) && Math.hypot(x - d.x, z - d.z) < d.r) return true
  return false
}
