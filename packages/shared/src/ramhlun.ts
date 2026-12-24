/**
 * Ramhlun North: the Christmas street of Aizawl (23.746765, 92.723021) as it looks during Kawnchei,
 * behind the back yard. One road runs the whole width of the map, from the festival's east corner up the
 * hill to the west, with buildings shoulder to shoulder on both sides. The ground floor of every building
 * is a store a business can rent. The only ways in are the two lanes from the back yard.
 */
import { hill, type SeatSpot } from './park.ts'
import type { Box, Disc, Rect } from './world.ts'

/** The street and its buildings, across the whole map. */
export const RN: Rect = { x0: -156, x1: 58, z0: -54, z1: -19.4 }
/** North of the park and the carnival the area reaches down to their fence. Hillside, seen but not walked on. */
export const RN_WEST: Rect = { x0: -156, x1: -58, z0: -19.4, z1: -8.5 }
/** The road's middle, half its width, and how wide the pavements are. */
export const RN_ROAD = { z: -38.9, half: 4.7, walk: 2.6 }
/** Openings in the back yard's fence: the main one by the restrooms, and one by the zip line landing in the east. */
export const RN_LANES = [{ x0: -49.3, x1: -40.3 }, { x0: 47, x1: 50.8 }] as const
/** Where the buildings' fronts stand, north and south of the road. */
const NORTH = RN_ROAD.z - RN_ROAD.half - RN_ROAD.walk
const SOUTH = RN_ROAD.z + RN_ROAD.half + RN_ROAD.walk
/**
 * The street never ends: past its west end comes its east end again, one lap further, and the other way
 * round. The west stands on the hill, so a lap also counts for height. Whoever walks over an end is set
 * down at the other one, so real positions stay between RN.x0 and RN.x1.
 */
export const RN_LAP = RN.x1 - RN.x0
export const RN_RISE = hill(RN.x0) - hill(RN.x1)
/** On the road or its pavements, the part that is open at both ends. */
export const onRoad = (z: number) => z > NORTH && z < SOUTH
/** How many laps to move something at `x`, so that it is as near to `to` as it can be. Up by one is east, and down by RN_RISE. */
export const lapsTo = (x: number, to: number) => Math.round((to - x) / RN_LAP)
/** Narrow houses that close both sides of the road where the two ends meet. The north one reaches over the seam. */
export const RN_ENDS: Omit<RnStore, 'floors'>[] = [{ x: -154.1, z: NORTH - 3.9, ry: 0, w: 5.8 }, { x: -153.6, z: SOUTH + 3.9, ry: Math.PI, w: 4.8 }]
/** Half the depth of a store: the same as a market tent, so what a business gets inside fits both. */
const DEEP = 3.9

/** A building: its store's middle, which way the store faces, how wide it stands and how many floors sit on top. */
export interface RnStore { x: number; z: number; ry: number; w: number; floors: number }
const row = (north: boolean, list: [x0: number, x1: number, floors: number][]): RnStore[] =>
  list.map(([x0, x1, floors]) => ({ x: (x0 + x1) / 2, z: north ? NORTH - DEEP : SOUTH + DEEP, ry: north ? 0 : Math.PI, w: x1 - x0, floors }))
/** Every store for rent, east to west: the north side first, then the south side. */
export const RN_STORES: RnStore[] = [
  ...row(true, [
    [47.6, 57, 2], [37.6, 47.6, 3], [28.2, 37.6, 2], [17.8, 28.2, 3], [-5.4, 4.4, 3], [-15, -5.4, 2], [-34.4, -24.4, 3], [-44.2, -34.4, 2], [-54.2, -44.2, 3],
    [-112, -102, 2], [-121.6, -112, 3], [-131.6, -121.6, 2], [-141.6, -131.6, 3], [-151.2, -141.6, 2],
  ]),
  ...row(false, [
    [36.9, 46.5, 2], [27.1, 36.9, 2], [17.3, 27.1, 3], [-5.3, 4.5, 2], [-14.7, -5.3, 3], [-40.3, -30.7, 2], [-58.7, -49.3, 2],
    [-112, -102, 3], [-121.6, -112, 2], [-131.6, -121.6, 3], [-141.6, -131.6, 2], [-151.2, -141.6, 3],
  ]),
]
/** Rent in coins: 10,000 (₹1,000) at the crossing with the main lane, down to 5,000 (₹500) at the ends, in steps of 250. */
export const RN_FEE_MAX = 10000
export const RN_FEE_MIN = 5000
export const RN_CENTRE = (RN_LANES[0].x0 + RN_LANES[0].x1) / 2
export const RN_FEES: number[] = (() => {
  const d = RN_STORES.map((s) => Math.abs(s.x - RN_CENTRE))
  const lo = Math.min(...d)
  const hi = Math.max(...d)
  return d.map((x) => Math.round((RN_FEE_MAX - ((RN_FEE_MAX - RN_FEE_MIN) * (x - lo)) / (hi - lo)) / 250) * 250)
})()

/** The things put up for Christmas, each where the photos have it along the street. `x0`/`x1` are its ends. */
export const RN_SPOTS = {
  /** A moon to sit on and a ring to stand in, before white cloth. */
  moon: { x0: 4.4, x1: 17.8, z: NORTH, moon: 8, ring: 14 },
  /** The wall of giant pink and red flowers with a bench. */
  flowers: { x0: -24.4, x1: -15, z: NORTH },
  /** Where the band plays, under a red awning. */
  band: { x0: -63.6, x1: -54.2, z: NORTH },
  /** The white canopy that snows. */
  canopy: { x: -55.4, z: NORTH + 1.5 },
  taxi: { x: -67, z: NORTH },
  /** The old stone retaining wall up the slope. */
  wall: { x0: -102, x1: -63.6, z: NORTH - 0.4 },
  /** The tin-roofed hall with the RAMHLUN NORTH sign. */
  hall: { x0: 4.5, x1: 17.3, z: SOUTH },
  /** The shepherds and the wise men, lit from inside. */
  nativity: { x0: -30.7, x1: -14.7, z: SOUTH },
  pavilion: { x0: -69, x1: -60.2, z: SOUTH },
  noel: { x0: -79.6, x1: -71, z: SOUTH },
  booth: { x: -82.6, z: SOUTH + 1.4 },
  /** The big old tree hung with falling lights. */
  tree: { x: -89.5, z: SOUTH + 3 },
  /** The tall lit cone, and the Christmas tree in the east square. */
  cone: { x: -96.5, z: SOUTH + 0.9 }, xmas: { x: 54, z: -28 },
} as const
/** How high the pavilion's floor and the photo platforms stand. */
export const RN_STEP = 0.3

/** Poles that would stand in a lane or right in front of a photo spot are a little further along. */
const MOVED: Record<number, number> = { 3: 3.7, 6: -14.6, 9: -50.6, 10: -64, 11: -69.9 }
/** Lamp poles, by turns on either kerb. Each carries a shooting star over the road and an angel or a ribbon of light. */
export const RN_POLES: { x: number; z: number; north: boolean; angel: boolean }[] = Array.from({ length: 21 }, (_, i) => {
  const north = i % 2 === 0
  // The one that would stand in the mouth of the main lane moves beside it
  return { x: MOVED[i] ?? 38 - i * 9.6, z: RN_ROAD.z + (north ? -1 : 1) * (RN_ROAD.half + 0.35), north, angel: i % 4 < 2 }
})
/** The two gates of light: over the main lane, and across the road at the east end. `ry` faces those who arrive. */
export const RN_ARCHES = [{ x: RN_CENTRE, z: -21, w: 8.2, ry: 0 }, { x: 45.2, z: RN_ROAD.z, w: 11.2, ry: Math.PI / 2 }] as const

/** Benches here: `y` is how high the floor under them stands, and they are drawn by the scene they belong to. */
export const RN_BENCHES: SeatSpot[] = [
  { x: -66.6, z: SOUTH + 2.6, ry: Math.PI, y: RN_STEP + 0.04 - hill(-66.6), rn: true }, { x: -62.6, z: SOUTH + 2.6, ry: Math.PI, y: RN_STEP + 0.04 - hill(-62.6), rn: true },
  { x: RN_SPOTS.moon.moon, z: NORTH - 1.5, ry: 0, y: RN_STEP + 0.1, rn: true },
  { x: -19.7, z: NORTH - 1.7, ry: 0, y: RN_STEP, rn: true },
  { x: RN_SPOTS.taxi.x, z: NORTH + 0.3, ry: 0, y: 0, rn: true },
]

/** Garland rails with bamboo torches: along the south pavement up the slope, by the hall, and beside the lanes. */
export const RN_RAILS: [x0: number, z0: number, x1: number, z1: number][] = [
  [-59.8, SOUTH - 2.35, -101, SOUTH - 2.35], [6, SOUTH - 2.35, 16, SOUTH - 2.35],
  [RN_LANES[0].x0 - 0.1, -23.8, RN_LANES[0].x0 - 0.1, -19.4], [RN_LANES[0].x1 + 0.1, -23.8, RN_LANES[0].x1 + 0.1, -19.4],
  [46.7, -23.8, 46.7, -19.4], [51.1, -21, 57.6, -21],
]
/** Parked taxis and scooters. */
export const RN_TAXIS = [{ x: -71.5, z: NORTH + 3.9, ry: Math.PI / 2 }, { x: 33, z: SOUTH - 3.9, ry: -Math.PI / 2 }]
export const RN_SCOOTERS = [24, 25.2, 26.4, -9, -7.8, -105, -106.2, -107.4, -128, -129.2].map((x, i) => ({ x, z: i % 2 ? NORTH + 3.6 : NORTH + 3.5, ry: 0.35 }))

/** A long low wall cut into short lengths, so each follows the slope. */
function lengths(x0: number, x1: number, z0: number, z1: number, top: number): Box[] {
  const out: Box[] = []
  const n = Math.max(1, Math.ceil((x1 - x0) / 3))
  for (let i = 0; i < n; i++) { const a = x0 + ((x1 - x0) * i) / n; const b = x0 + ((x1 - x0) * (i + 1)) / n; out.push({ x0: a, x1: b, z0, z1, top }) }
  return out
}
const S = RN_SPOTS
/** Everything solid here. Heights count from the ground, which the hill lifts. */
export const RN_BOXES: Box[] = [
  // A little deeper at the back than drawn, so whoever ends up inside comes out at the front
  ...RN_STORES.map((s) => ({ x0: s.x - s.w / 2, x1: s.x + s.w / 2, z0: s.z - DEEP - (s.ry ? 0 : 0.9), z1: s.z + DEEP + (s.ry ? 0.4 : 0), top: 6 + s.floors * 3 })),
  // The back yard's fence, open at the two lanes, and what closes the area to the festival's west and to the park
  { x0: RN.x1 - 116, x1: RN_LANES[0].x0, z0: -19.6, z1: -19.2, top: 3 }, { x0: RN_LANES[0].x1, x1: RN_LANES[1].x0, z0: -19.6, z1: -19.2, top: 3 }, { x0: RN_LANES[1].x1, x1: RN.x1, z0: -19.6, z1: -19.2, top: 3 },
  { x0: -58.4, x1: -58, z0: -24, z1: -8.5, top: 3 }, ...lengths(RN.x0, -58, -9, -8.6, 3),
  // Behind the pavement on the south side the hillside starts
  ...lengths(-102, -58.7, SOUTH + 7.3, SOUTH + 7.7, 3), ...lengths(S.wall.x0, S.wall.x1, S.wall.z - 1.4, S.wall.z, 6),
  // The fronts of the narrow houses at the seam, each at both ends of the street
  ...[[-156.9, -151.2], [RN.x1 - 1, RN.x1 + 0.9]].map(([x0, x1]) => ({ x0, x1, z0: NORTH - 1.6, z1: NORTH, top: 12 })),
  ...[[-156.9, -151.2], [RN.x1, RN.x1 + 0.9]].map(([x0, x1]) => ({ x0, x1, z0: SOUTH, z1: SOUTH + 1.6, top: 12 })),
  // Buildings behind the photo spots, and the platforms before them
  { x0: S.moon.x0, x1: S.moon.x1, z0: RN.z0, z1: NORTH - 2.9, top: 9 }, { x0: S.moon.x0 + 0.4, x1: S.moon.x1 - 0.4, z0: NORTH - 2.9, z1: NORTH - 0.2, top: RN_STEP },
  { x0: S.flowers.x0, x1: S.flowers.x1, z0: RN.z0, z1: NORTH - 2.9, top: 9 }, { x0: S.flowers.x0 + 0.3, x1: S.flowers.x1 - 0.3, z0: NORTH - 2.9, z1: NORTH - 0.2, top: RN_STEP },
  { x0: S.band.x0, x1: S.band.x1, z0: RN.z0, z1: NORTH - 3.4, top: 9 }, { x0: S.band.x0 + 0.2, x1: S.band.x1 - 0.2, z0: NORTH - 3.4, z1: NORTH - 0.2, top: RN_STEP },
  { x0: S.hall.x0, x1: S.hall.x1, z0: SOUTH, z1: SOUTH + 7.8, top: 5 },
  { x0: S.nativity.x0, x1: S.nativity.x1, z0: SOUTH - 0.2, z1: SOUTH + 7.8, top: 7 },
  { x0: S.pavilion.x0, x1: S.pavilion.x1, z0: SOUTH - 0.1, z1: SOUTH + 3.4, top: RN_STEP }, { x0: S.pavilion.x0, x1: S.pavilion.x1, z0: SOUTH + 3.3, z1: SOUTH + 3.7, top: 4 },
  { x0: S.noel.x0, x1: S.noel.x1, z0: SOUTH, z1: SOUTH + 3, top: 4.6 },
  { x0: S.booth.x - 1.1, x1: S.booth.x + 1.1, z0: S.booth.z - 0.9, z1: S.booth.z + 0.9, top: 3.4 },
  ...RN_TAXIS.map((t) => ({ x0: t.x - 1.9, x1: t.x + 1.9, z0: t.z - 0.85, z1: t.z + 0.85, top: 1.5 })),
  // Feet of the gates
  ...RN_ARCHES.flatMap((a) => [-1, 1].map((k) => { const x = a.x + (k * Math.cos(a.ry) * a.w) / 2; const z = a.z - (k * Math.sin(a.ry) * a.w) / 2; return { x0: x - 0.4, x1: x + 0.4, z0: z - 0.4, z1: z + 0.4, top: 5.5 } })),
  ...RN_RAILS.flatMap(([x0, z0, x1, z1]) => (z0 === z1 ? lengths(Math.min(x0, x1), Math.max(x0, x1), z0 - 0.1, z0 + 0.1, 1.2) : [{ x0: x0 - 0.1, x1: x0 + 0.1, z0, z1, top: 1.2 }])),
  // Alongside the lanes, between the rails and the backs of the houses
  { x0: -58, x1: RN_LANES[0].x0 - 0.2, z0: -23.9, z1: -23.7, top: 3 }, { x0: RN_LANES[0].x1 + 0.2, x1: 46.6, z0: -23.9, z1: -23.7, top: 3 },
]
export const RN_DISCS: Disc[] = [
  ...RN_POLES.map((p) => ({ x: p.x, z: p.z, r: 0.14, top: 7 })),
  { x: S.canopy.x, z: S.canopy.z, r: 0.16, top: 4.5 },
  { x: S.tree.x, z: S.tree.z, r: 0.9, top: 7 }, { x: S.cone.x, z: S.cone.z, r: 0.7, top: 5 }, { x: S.xmas.x, z: S.xmas.z, r: 1.7, top: 7 },
  ...RN_SCOOTERS.map((s) => ({ x: s.x, z: s.z, r: 0.4, top: 1.1 })),
]

/**
 * Thingpui Dawr's grill (Rin, 2026-12-24): a hawker's cart on the north pavement, where two stores meet right
 * across from the main lane, facing the road. It sells the whole Thingpui Dawr menu, like the cafe's counter.
 */
export const RN_GRILL = { x: -44.2, z: -44.6, ry: 0 }
