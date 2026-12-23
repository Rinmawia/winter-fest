/**
 * The three maps of Gel Blaster War, played far behind the stage, out past Ramhlun North. Each is the same size and mirrored left
 * to right, so neither team has the better side, but they play very differently: high ground, a maze,
 * or a bridge over everything. Steps rise 0.3 m at a time, so anyone can walk up them.
 */
export interface ArenaRect { x0: number; x1: number; z0: number; z1: number }
export const ARENA: ArenaRect = { x0: -25, x1: 25, z0: -102, z1: -66 }
export type CoverKind = 'wall' | 'crate' | 'deck' | 'step' | 'stall' | 'ice' | 'bridge' | 'rail'
export interface Cover { x0: number; x1: number; z0: number; z1: number; top: number; bottom?: number; kind: CoverKind }
export interface ArenaMap { name: string; blurb: string; floor: [string, string]; covers: Cover[] }

const CZ = (ARENA.z0 + ARENA.z1) / 2
const box = (x: number, z: number, w: number, d: number, top: number, kind: CoverKind, bottom?: number): Cover => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top, kind, ...(bottom === undefined ? {} : { bottom }) })
/** The same piece on both sides of the middle line. */
const both = (make: (s: 1 | -1) => Cover[]): Cover[] => [...make(1), ...make(-1)]
/**
 * A flight of steps that climbs to `top`, starting at the edge (x, z) of what it leads up to and
 * going down along `dir`, one 0.3 m step at a time.
 */
function steps(x: number, z: number, dir: 'x+' | 'x-' | 'z+' | 'z-', top: number, width: number, run = 0.6): Cover[] {
  const out: Cover[] = []
  const n = Math.round(top / 0.3) - 1
  for (let i = 0; i < n; i++) {
    const a = i * run
    const b = (i + 1) * run
    const h = top - 0.3 * (i + 1)
    if (dir === 'x+') out.push({ x0: x + a, x1: x + b, z0: z - width / 2, z1: z + width / 2, top: h, kind: 'step' })
    if (dir === 'x-') out.push({ x0: x - b, x1: x - a, z0: z - width / 2, z1: z + width / 2, top: h, kind: 'step' })
    if (dir === 'z+') out.push({ x0: x - width / 2, x1: x + width / 2, z0: z + a, z1: z + b, top: h, kind: 'step' })
    if (dir === 'z-') out.push({ x0: x - width / 2, x1: x + width / 2, z0: z - b, z1: z - a, top: h, kind: 'step' })
  }
  return out
}

export const ARENA_MAPS: ArenaMap[] = [
  {
    name: 'Snow Fort',
    blurb: 'A raised fort for each team and a wall down the middle. Hold the high ground.',
    floor: ['#1c3b39', '#24504a'],
    covers: [
      box(0, CZ, 2, 5, 2.6, 'wall'),
      ...both((s) => [
        // The fort: a deck you climb from the middle, with low walls to duck behind
        box(s * 16, CZ, 4, 10, 1.5, 'deck'),
        ...steps(s * 14, CZ, s > 0 ? 'x-' : 'x+', 1.5, 3),
        box(s * 14.2, CZ - 4, 0.4, 2, 2.4, 'wall'), box(s * 14.2, CZ + 4, 0.4, 2, 2.4, 'wall'),
        box(s * 7, CZ + 8, 4, 1.2, 1.5, 'wall'), box(s * 7, CZ - 8, 4, 1.2, 1.5, 'wall'),
        box(s * 13, CZ, 1.2, 1.2, 1.1, 'crate'),
        box(s * 10, CZ + 14, 2.4, 2.4, 1.2, 'crate'), box(s * 10, CZ - 14, 2.4, 2.4, 1.2, 'crate'),
        box(s * 3.5, CZ + 13, 1.4, 3, 1.4, 'ice'), box(s * 3.5, CZ - 13, 1.4, 3, 1.4, 'ice'),
      ]),
    ],
  },
  {
    name: 'Lantern Market',
    blurb: 'A maze of crates and stalls round a raised plaza. Close fights and quick corners.',
    floor: ['#2a2638', '#3a3150'],
    covers: [
      box(0, CZ, 6, 6, 1.2, 'deck'),
      ...steps(3, CZ, 'x+', 1.2, 2.4), ...steps(-3, CZ, 'x-', 1.2, 2.4), ...steps(0, CZ + 3, 'z+', 1.2, 2.4), ...steps(0, CZ - 3, 'z-', 1.2, 2.4),
      box(0, CZ + 12, 3, 1, 1.4, 'stall'), box(0, CZ - 12, 3, 1, 1.4, 'stall'),
      ...both((s) => [
        box(s * 8, CZ + 12, 1.6, 1.6, 1.6, 'crate'), box(s * 9.7, CZ + 12, 1.6, 1.6, 0.9, 'crate'),
        box(s * 8, CZ - 12, 4, 2, 2.2, 'stall'),
        box(s * 12, CZ + 4, 1, 6, 2, 'wall'), box(s * 12, CZ - 6, 1, 4, 2, 'wall'),
        box(s * 5, CZ + 8, 1.4, 1.4, 1.3, 'crate'), box(s * 5, CZ - 9, 1.4, 1.4, 1.3, 'crate'),
        box(s * 16, CZ + 8, 2, 2, 1.4, 'stall'), box(s * 16, CZ - 8, 2, 2, 1.4, 'stall'), box(s * 16, CZ, 1.2, 2.6, 1.2, 'crate'),
        box(s * 9, CZ, 1.2, 1.2, 0.9, 'crate'),
        box(s * 13, CZ + 15, 3, 1, 1.6, 'wall'), box(s * 13, CZ - 15, 3, 1, 1.6, 'wall'),
      ]),
    ],
  },
  {
    name: 'Ice Bridge',
    blurb: 'A high bridge over a frozen moat. Snipers up top, runners underneath.',
    floor: ['#1b3446', '#28506a'],
    covers: [
      // The bridge, high enough to walk under, with rails along it
      box(0, CZ, 22, 3, 2.4, 'bridge', 2.1),
      box(0, CZ - 1.4, 22, 0.2, 3, 'rail', 2.4), box(0, CZ + 1.4, 22, 0.2, 3, 'rail', 2.4),
      box(0, CZ + 11, 1.2, 2.4, 1.6, 'ice'), box(0, CZ - 11, 1.2, 2.4, 1.6, 'ice'),
      ...both((s) => [
        // A tower at each end, and a long stair up to it from the team's side
        box(s * 12.5, CZ, 3, 4, 2.4, 'deck'),
        ...steps(s * 14, CZ, s > 0 ? 'x+' : 'x-', 2.4, 3, 0.55),
        box(s * 5.5, CZ, 0.8, 0.8, 2.1, 'ice'),
        box(s * 6, CZ + 10, 2.4, 1.2, 1.3, 'ice'), box(s * 6, CZ - 10, 2.4, 1.2, 1.3, 'ice'),
        box(s * 13, CZ + 12, 1.6, 1.6, 1.8, 'ice'), box(s * 13, CZ - 12, 1.6, 1.6, 1.8, 'ice'),
        box(s * 3, CZ + 6, 1, 1, 1, 'crate'), box(s * 3, CZ - 6, 1, 1, 1, 'crate'),
        box(s * 18, CZ + 7, 1.2, 3, 1.3, 'wall'), box(s * 18, CZ - 7, 1.2, 3, 1.3, 'wall'),
      ]),
    ],
  },
]

/** The map in play here. Set by the client from the match it is in. */
let current = 0
export const setArenaMap = (i: number) => void (current = Math.max(0, Math.min(ARENA_MAPS.length - 1, i | 0)))
export const arenaCovers = (): Cover[] => ARENA_MAPS[current].covers
export const arenaMapIndex = () => current
