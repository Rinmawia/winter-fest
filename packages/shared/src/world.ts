/**
 * The festival ground, in metres, drawn from the layout plan: one unit there is 5.5 cm here. +z is
 * south, where players arrive, and the front edge of the stage is at z = 4. Positions travel as
 * small numbers, so everything has to stay between -80 and 83, see packPos.
 */
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export const GROUND: Rect = { x0: -58, x1: 58, z0: -8.5, z1: 81 }
/** Gel Blaster War is played behind the stage. The only way in is a ticket. */
export const ARENA: Rect = { x0: -25, x1: 25, z0: -66, z1: -30 }
export const inside = (r: Rect, x: number, z: number, slack = 0) => x > r.x0 - slack && x < r.x1 + slack && z > r.z0 - slack && z < r.z1 + slack
export const inArena = (z: number) => z < -20
/** Anywhere a player can be. */
export const inWorld = (x: number, z: number) => inside(GROUND, x, z, 1) || inside(ARENA, x, z, 1)

export const PLAYER_R = 0.4
export const PLAYER_H = 1.8
export const STEP = 0.35
export const SPAWN = { x: -2, z: 54.5 }

export const STAGE = { x: 18.6, back: -7.3, front: 4, h: 1.5 }
export const CATWALK = { x: 3.3, z0: 4, z1: 13.4 }
export const RAMP = { x: 2, z0: 13.4, z1: 19 }
/** Three screens: one big one for the stream, and a small one on either side of the stage for cam, ads and super chats. */
export const MAIN_SCREEN = { w: 21.4, h: 12.04, y: 8.2, z: -5.4 }
export const SIDE_SCREEN = { w: 9.6, h: 5.4, x: 28.4, y: 7.1, z: 1.6, tilt: 0.16 }

export const PIT: Rect = { x0: -33.5, x1: 33.5, z0: -2.3, z1: 43.3 }
export const TREE = { x: -45.6, z: 68.6, r: 3.2, ring: 12 }
export const WISH_BOARD = { x: -36.4, z: 62.4, ry: 0.75 * Math.PI }

/** Half the width of a tent. */
export const STALL_HALF = 3.9
const at = (x: number, z: number, ry: number) => ({ x, z, ry })
const WEST = -Math.PI / 2
const EAST = Math.PI / 2
/** Where somebody stands to look at a tent. */
export const before = (p: { x: number; z: number; ry: number }, d = STALL_HALF + 1.4) => ({ x: p.x + Math.sin(p.ry) * d, z: p.z + Math.cos(p.ry) * d })
const rows = Array.from({ length: 6 }, (_, i) => -2.1 + i * 9.84)
/** Thirty tents: two streets of twelve, left and right of the pit, and six along the bottom of it. */
export const STALLS = [
  ...rows.map((z) => at(-37.9, z, WEST)), ...rows.map((z) => at(37.9, z, EAST)),
  ...[-28.3, -18.9, -9.4, 9.4, 18.9, 28.3].map((x) => at(x, 47.1, 0)),
  ...rows.map((z) => at(-52.1, z, EAST)), ...rows.map((z) => at(52.1, z, WEST)),
]
export type BoothId = 'daily' | 'topup' | 'blasters' | 'outfits'
/** Rewards and recharge station, in the bottom right corner. */
export const BOOTHS: { id: BoothId; name: string; x: number; z: number; ry: number }[] = [
  { id: 'daily', name: 'Daily coins', x: 41.9, z: 75, ry: Math.PI },
  { id: 'topup', name: 'Top up', x: 52.1, z: 75, ry: Math.PI },
  { id: 'blasters', name: 'Blaster shop', x: 52.6, z: 65.8, ry: WEST },
  { id: 'outfits', name: 'Outfits', x: 52.6, z: 56.9, ry: WEST },
]
/** Three walls around an open front that looks north. */
export const PHOTO = { x0: -30.3, x1: 3.1, z0: 60.3, z1: 78, wall: 1, h: 5 }
export const ARCADE = { x0: 5.2, x1: 36.7, z0: 69.4, z1: 78 }
/** Cabinets in the arcade, facing north. Index matches GAMES. */
export const CABINETS = [9.2, 14.8, 20.4].map((x) => at(x, 75.2, Math.PI))
/** Where tickets for Gel Blaster War are sold. */
export const TICKETS = at(30.4, 75.4, Math.PI)

export type Zone = 'pit' | 'stalls' | 'arcade' | 'christmas' | 'photo' | 'rewards' | 'arena' | 'plaza'
export const ZONE_NAMES: Record<Zone, string> = { pit: 'Fan pit', stalls: 'Market street', arcade: 'Arcade', christmas: 'Wishing tree', photo: 'Photobooth', rewards: 'Rewards and recharge', arena: 'Gel Blaster War', plaza: 'Festival ground' }
export function zoneAt(x: number, z: number): Zone {
  if (inArena(z)) return 'arena'
  if (inside(PIT, x, z)) return 'pit'
  if (Math.hypot(x - TREE.x, z - TREE.z) < TREE.ring + 1) return 'christmas'
  if (inside(PHOTO, x, z, 0.5)) return 'photo'
  if (inside(ARCADE, x, z, 2)) return 'arcade'
  if (x > 37 && z > 52.3) return 'rewards'
  if (Math.abs(x) > 33 && z < 52.3) return 'stalls'
  return 'plaza'
}

/** 1 anywhere in the pit, then falls off to a faint murmur in the outer street, the arcade and the tree. */
export function streamGain(x: number, z: number): number {
  const d = Math.hypot(Math.max(PIT.x0 - x, 0, x - PIT.x1), Math.max(PIT.z0 - z, 0, z - PIT.z1))
  const t = Math.min(1, d / 17)
  return 1 - (t * t * (3 - 2 * t)) * 0.93
}

export interface Box { x0: number; x1: number; z0: number; z1: number; top: number; bottom?: number }
export interface Disc { x: number; z: number; r: number; top: number }

const tent = (p: { x: number; z: number }, top = 3.4): Box => ({ x0: p.x - STALL_HALF, x1: p.x + STALL_HALF, z0: p.z - STALL_HALF, z1: p.z + STALL_HALF, top })
/** Cover in the arena, the same for both teams: mirrored left to right. */
const COVER: [number, number, number, number, number][] = [[0, -48, 2, 5, 2.6], [-7, -40, 4, 1.2, 1.5], [-7, -56, 4, 1.2, 1.5], [-13, -48, 1.2, 5, 1.5], [-16, -37, 2.4, 2.4, 2.4], [-16, -59, 2.4, 2.4, 2.4]]
export const COVERS: Box[] = COVER.flatMap(([x, z, w, d, top]) => [...new Set([x, -x])].map((c) => ({ x0: c - w / 2, x1: c + w / 2, z0: z - d / 2, z1: z + d / 2, top })))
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
  ...[1, -1].map((s) => ({ x0: s > 0 ? 23.3 : -33.5, x1: s > 0 ? 33.5 : -23.3, z0: -2.3, z1: 2.2, top: 3.4 })),
  // Crowd barriers, with the runway between them
  ...[1, -1].map((s) => ({ x0: s > 0 ? 4.4 : -18.4, x1: s > 0 ? 18.4 : -4.4, z0: 6.3, z1: 6.5, top: 1.15 })),
  // Speaker stacks
  ...[1, -1].map((s) => ({ x0: s * 16.6 - 1.1, x1: s * 16.6 + 1.1, z0: 1.2, z1: 3.4, top: 6.8 })),
  ...STALLS.map((p) => tent(p)),
  ...BOOTHS.map((p) => tent(p)),
  // Photobooth
  { x0: PHOTO.x0, x1: PHOTO.x0 + PHOTO.wall, z0: PHOTO.z0, z1: PHOTO.z1, top: PHOTO.h },
  // with presents stacked up its inside
  { x0: PHOTO.x1 - PHOTO.wall - 0.55, x1: PHOTO.x1, z0: PHOTO.z0, z1: PHOTO.z1, top: PHOTO.h },
  { x0: PHOTO.x0, x1: PHOTO.x1, z0: PHOTO.z1 - PHOTO.wall, z1: PHOTO.z1, top: PHOTO.h },
  // Arcade: cabinets, ticket counter, and the wall with the high scores
  ...CABINETS.map((c) => ({ x0: c.x - 0.8, x1: c.x + 0.8, z0: c.z - 0.6, z1: c.z + 0.8, top: 2.4 })),
  { x0: TICKETS.x - 4.5, x1: TICKETS.x + 4.5, z0: TICKETS.z - 0.6, z1: ARCADE.z1, top: 1.2 },
  { x0: ARCADE.x0, x1: ARCADE.x1, z0: 77.4, z1: ARCADE.z1, top: 5.5 },
  ...COVERS,
]
export const DISCS: Disc[] = [
  { x: TREE.x, z: TREE.z, r: TREE.r, top: 18 },
  { x: TREE.x - 7.5, z: TREE.z - 5.5, r: 0.9, top: 2.4 }, // snowman
  { x: WISH_BOARD.x, z: WISH_BOARD.z, r: 1, top: 3 },
  // Feet of the arch, and the light towers
  ...[[-20.8, 5], [20.8, 5], [-32.4, 22], [32.4, 22]].map(([x, z]) => ({ x, z, r: 0.5, top: 9 })),
]

const rampHeight = (z: number) => STAGE.h * Math.min(1, Math.max(0, (RAMP.z1 - z) / (RAMP.z1 - RAMP.z0)))

/** Highest surface the feet could rest on, given how high they already are. */
export function groundAt(x: number, z: number, y: number): number {
  let g = 0
  for (const b of BOXES) if (b.top <= y + STEP && b.top > g && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) g = b.top
  if (Math.abs(x) < RAMP.x && z >= RAMP.z0 && z <= RAMP.z1) {
    const h = rampHeight(z)
    if (h <= y + STEP && h > g) g = h
  }
  return g
}

export interface Body { x: number; y: number; z: number }
/** Push a body out of everything solid, mutating it. */
export function collide(p: Body, r = PLAYER_R): void {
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
  for (const b of BOXES) push(b)
  // The ramp is a box whose top depends on where along it you stand.
  if (p.z > RAMP.z0 && p.z < RAMP.z1) push({ x0: -RAMP.x, x1: RAMP.x, z0: RAMP.z0, z1: RAMP.z1, top: rampHeight(p.z) })
  for (const d of DISCS) {
    const dx = p.x - d.x
    const dz = p.z - d.z
    const len = Math.hypot(dx, dz)
    if (p.y < d.top - STEP && len < d.r + r) {
      const k = (d.r + r) / (len || 1)
      p.x = d.x + (len ? dx : 1) * k
      p.z = d.z + dz * k
    }
  }
  const room = inArena(p.z) ? ARENA : GROUND
  p.x = Math.max(room.x0 + r, Math.min(p.x, room.x1 - r))
  p.z = Math.max(room.z0 + r, Math.min(p.z, room.z1 - r))
}

/** A place somebody might wander to: mostly the pit, otherwise something to look at. */
export function spot(rnd: () => number, pit = 0.6): { x: number; z: number } {
  if (rnd() < pit) return { x: (rnd() - 0.5) * 46, z: 16 + rnd() * 25 }
  const all = [...STALLS, ...BOOTHS, ...CABINETS, TICKETS]
  const p = before(all[Math.floor(rnd() * all.length)], STALL_HALF + 1 + rnd() * 2)
  return rnd() < 0.25 ? { x: -13.6 + (rnd() - 0.5) * 24, z: 64 + rnd() * 10 } : { x: p.x + (rnd() - 0.5) * 4, z: p.z + (rnd() - 0.5) * 2 }
}

/** Is this point inside something solid? Used to keep the camera out of walls. */
export function solidAt(x: number, y: number, z: number): boolean {
  if (y < 0.15) return true
  for (const b of BOXES) if (y < b.top + 0.1 && x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2) return true
  for (const d of DISCS) if (d.r > 1.5 && y < Math.min(d.top, 9) && Math.hypot(x - d.x, z - d.z) < d.r) return true
  return false
}
