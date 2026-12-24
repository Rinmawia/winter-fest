import { Anim } from './protocol.ts'
import { RN_LAP } from './ramhlun.ts'

/**
 * The dance floor in Ramhlun North, on the road across from the band while it is a No Vehicle Zone (Rin,
 * 2026-12-24). Whoever walks onto it has half a minute to dance, with moves that only it has, and the people
 * around it can give them coins. The server keeps the turns and moves the coins.
 */
export const FLOOR = {
  x: -58, z: -36.2, w: 7.6, d: 4,
  turnMs: 30_000,
  /** The break before the same player can go on again. */
  restMs: 10_000,
  /** Dancers at a time. */
  most: 12,
  gifts: [5, 10, 20, 50],
  /** Coins one player can give one dancer in one turn. */
  giftMost: 100,
  /** How near the edge somebody must be to give coins, in metres. */
  reach: 10,
} as const

/** The moves of the dance floor, on top of the emotes everybody has. */
export const FLOOR_MOVES: readonly { code: number; name: string }[] = [
  { code: Anim.cheraw, name: 'Cheraw steps' }, { code: Anim.running, name: 'Running man' }, { code: Anim.moonwalk, name: 'Moonwalk' }, { code: Anim.twist, name: 'Twist' }, { code: Anim.armWave, name: 'Arm wave' },
  { code: Anim.vogue, name: 'Vogue' }, { code: Anim.bodyRoll, name: 'Body roll' }, { code: Anim.kicks, name: 'Kick dance' }, { code: Anim.headspin, name: 'Headspin' }, { code: Anim.dab, name: 'Dab' },
]
/** Somebody on the floor. `got` is what they were given in this turn. */
export interface FloorTurn { id: string; until: number; got: number }

/** How far outside the floor's edge a spot is, on any lap of the street. 0 or less is on it. */
export function floorFar(x: number, z: number) {
  const dx = x - FLOOR.x
  return Math.max(Math.abs(dx - Math.round(dx / RN_LAP) * RN_LAP) - FLOOR.w / 2, Math.abs(z - FLOOR.z) - FLOOR.d / 2)
}
