/**
 * Where directions may lead: the streets of the fest, the paths and clearings in the park, the carnival's
 * paved ground, Ramhlun North and the trail up Sakawrhmuituai Tlang. Everything else (the wood, the snow, the gaps between tents) can be
 * walked on, but no way is ever shown across it, except for the last steps to a spot that lies off the paths.
 */
import { CARNIVAL, CLEARINGS, KIDS, PATHS, PATH_W, SHOPS } from './park.ts'
import { RN_LANES, RN_ROAD, onRoad } from './ramhlun.ts'
import { TLANG, TRAIL, onTlang } from './tlang.ts'
import { RIVER_PATH, WATER, inValley } from './river.ts'
import { hill } from './park.ts'
import { type Rect, FEST, PIT, TREE, inside } from './world.ts'

/** Paved in the festival and the back yard. The scene and the map draw these. */
export const STREETS: Rect[] = [
  // The two market streets, and the avenue from the park's gate to the corner row
  { x0: -48.8, x1: -41.2, z0: -8.5, z1: 52.5 }, { x0: 41.2, x1: 48.8, z0: -8.5, z1: 52.5 },
  { x0: FEST.x0, x1: 52, z0: 52, z1: 60 },
  // Into the pit, and the square before the corner row
  { x0: -5, x1: 5, z0: 42.5, z1: 51.5 }, { x0: 38, x1: 52, z0: 59, z1: 73 },
  // Behind the stage, between the two streets, and on to the lanes of Ramhlun North
  { x0: -41.2, x1: 41.2, z0: -13.4, z1: -9 },
  { x0: RN_LANES[0].x0, x1: -41.2, z0: -19.4, z1: -8.5 }, { x0: 41.2, x1: 48.8, z0: -13.4, z1: -8.5 }, { x0: RN_LANES[1].x0, x1: 48.8, z0: -19.4, z1: -13.4 },
]
/** From the wishing tree's round to the park's south gate, as wide as the park's paths. */
export const TREE_WALK = { x0: -53, z0: 76.6, x1: FEST.x0, z1: 78 } as const

/** Is this spot on a path, a road or a square? */
export function paved(x: number, z: number): boolean {
  if (onRoad(z) || RN_LANES.some((l) => x > l.x0 && x < l.x1 && z > RN_ROAD.z && z <= -19.4)) return true
  // The trail begins a few metres before the gate
  if (z > TLANG.z0) return onTlang(x, z) || RIVER_PATH.some((p) => Math.hypot(p.x - x, p.z - z) < p.half) || inValley(x, z) && hill(x, z) > WATER
  if (z > TRAIL[0].z - PATH_W && Math.abs(x - TRAIL[0].x) < TRAIL[0].half) return true
  if (x < CARNIVAL.x1) {
    // One paved ground, but not behind the game booths, behind the shops or through the kids' area
    if (!inside(CARNIVAL, x, z) || z < -0.8 || z > 57) return false
    return !inside(KIDS, x, z) && !(x > SHOPS.x1 - 0.5 && z > SHOPS.z0 && z < KIDS.z1)
  }
  if (STREETS.some((r) => inside(r, x, z)) || inside(PIT, x, z) || Math.hypot(x - TREE.x, z - TREE.z) < TREE.ring) return true
  if (CLEARINGS.some((c) => Math.hypot(x - c.x, z - c.z) < c.r)) return true
  return toLine(x, z, [[TREE_WALK.x0, TREE_WALK.z0], [TREE_WALK.x1, TREE_WALK.z1]]) < PATH_W / 2 || PATHS.some((p) => toLine(x, z, p) < PATH_W / 2)
}
/** How far a spot is from a line through these points. */
function toLine(x: number, z: number, line: readonly (readonly [number, number])[]): number {
  let d = Infinity
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1]
    const vx = line[i][0] - ax
    const vz = line[i][1] - az
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)))
    d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t))
  }
  return d
}
