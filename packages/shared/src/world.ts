/**
 * The festival ground, in metres. +z is the audience side (south, where players arrive),
 * the stage sits at the origin. Both the client and the bots walk on this.
 */
export const WORLD_R = 70
export const PLAYER_R = 0.4
export const PLAYER_H = 1.8
export const STEP = 0.35
export const SPAWN = { x: 0, z: 52 }

export const STAGE = { x: 12, back: -8, front: 4, h: 1.5 }
export const CATWALK = { x: 2, z0: 4, z1: 14 }
export const RAMP = { x: 2, z0: 14, z1: 20 }
export const MAIN_SCREEN = { w: 16, h: 9, y: 7, z: -6.6 }
export const SIDE_SCREEN = { w: 7.2, h: 4.05, x: 16.4, y: 6, z: -2.6, tilt: 0.5 }

export const PIT_R = 28
export const STALL_R = 50
export const TREE = { x: 0, z: -48, r: 3.4 }
export const WISH_BOARD = { x: 8, z: -42 }

const polar = (r: number, deg: number) => ({ x: r * Math.cos((deg * Math.PI) / 180), z: r * Math.sin((deg * Math.PI) / 180) })
/** Ten stalls in an arc on the west side, all facing the stage. */
export const STALLS = Array.from({ length: 10 }, (_, i) => {
  const p = polar(STALL_R, 138 + i * 9.2)
  return { ...p, ry: Math.atan2(-p.x, -p.z) }
})
/** Cabinets on the east side, facing west. Index matches GAMES. */
export const CABINETS = [-8, 0, 8].map((z) => ({ x: 46, z, ry: -Math.PI / 2 }))

export type Zone = 'pit' | 'stalls' | 'arcade' | 'christmas' | 'plaza'
export const ZONE_NAMES: Record<Zone, string> = { pit: 'The Pit', stalls: 'Market Stalls', arcade: 'Arcade', christmas: 'Christmas Grove', plaza: 'Festival Ground' }
export function zoneAt(x: number, z: number): Zone {
  if (Math.hypot(x, z) < PIT_R + 1) return 'pit'
  if (z < -30 && Math.abs(x) < 26) return 'christmas'
  if (x < -32) return 'stalls'
  if (x > 34 && Math.abs(z) < 20) return 'arcade'
  return 'plaza'
}

/** 1 anywhere in the pit, then falls off to a faint murmur at the stalls, arcade and tree. */
export function streamGain(x: number, z: number): number {
  const t = Math.min(1, Math.max(0, (Math.hypot(x, z) - PIT_R) / 16))
  return 1 - (t * t * (3 - 2 * t)) * 0.93
}

export interface Box { x0: number; x1: number; z0: number; z1: number; top: number; bottom?: number }
export interface Disc { x: number; z: number; r: number; top: number }

export const BOXES: Box[] = [
  { x0: -STAGE.x, x1: STAGE.x, z0: STAGE.back, z1: STAGE.front, top: STAGE.h },
  { x0: -CATWALK.x, x1: CATWALK.x, z0: CATWALK.z0, z1: CATWALK.z1, top: STAGE.h },
  // Wall that carries the main screen
  { x0: -9, x1: 9, z0: -8, z1: -6.6, top: 12 },
  // Speaker stacks
  { x0: -11.8, x1: -9.8, z0: 1.2, z1: 3.2, top: 5.5 },
  { x0: 9.8, x1: 11.8, z0: 1.2, z1: 3.2, top: 5.5 },
  ...CABINETS.map((c) => ({ x0: c.x - 0.6, x1: c.x + 0.8, z0: c.z - 0.8, z1: c.z + 0.8, top: 2.4 })),
  // High score wall behind the cabinets
  { x0: 51, x1: 51.6, z0: -12, z1: 12, top: 5.5 },
]
export const DISCS: Disc[] = [
  ...STALLS.map((s) => ({ x: s.x, z: s.z, r: 2.1, top: 3.6 })),
  { ...TREE, top: 18 },
  { x: -8, z: -41, r: 0.9, top: 2.4 }, // snowman
  { x: WISH_BOARD.x, z: WISH_BOARD.z, r: 1, top: 3 },
  ...[[-22, -4.5], [22, -4.5], [-20, 14], [20, 14]].map(([x, z]) => ({ x, z, r: 0.5, top: 9 })),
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
  const len = Math.hypot(p.x, p.z)
  if (len > WORLD_R) {
    p.x *= WORLD_R / len
    p.z *= WORLD_R / len
  }
}

/** Is this point inside something solid? Used to keep the camera out of walls. */
export function solidAt(x: number, y: number, z: number): boolean {
  if (y < 0.15) return true
  for (const b of BOXES) if (y < b.top + 0.1 && x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2) return true
  for (const d of DISCS) if (d.r > 1.5 && y < Math.min(d.top, 9) && Math.hypot(x - d.x, z - d.z) < d.r) return true
  return false
}
