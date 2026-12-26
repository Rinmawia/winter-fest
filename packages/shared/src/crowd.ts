import { packLook, unpackLook } from './avatar.ts'
import { BLASTERS, type ItemId } from './items.ts'
import { isPet } from './pets.ts'
import { hill } from './park.ts'
import { TLANG } from './tlang.ts'
import type { PlayerInfo, Pos, Shot } from './protocol.ts'

/**
 * Positions and throws travel as binary, because they are nearly all of the traffic.
 *
 * A position is 6 bytes: x in 2.7 cm steps (-160 to 61, for the park and carnival in the west), z in 5 cm steps (-106 to 303, the arena at the north end and Sakawrhmuituai Tlang at the south end), y in 3 cm steps, heading in 2.8 degree steps and
 * the animation (6 bits). Height takes 9 bits: 3 cm steps up to 11 m, then 17 cm steps up to 29.8 m for rides. It is counted from the ground on Sakawrhmuituai Tlang, and from zero everywhere else. In a frame each one follows the player's number, 8 bytes in all. A frame is one
 * byte with the number of throws, the throws, then the positions.
 */
export const POS_BYTES = 6
export const MOVE_BYTES = 8
/** Without the thrower's number, as a player sends it. */
export const SHOT_BYTES = 13

const TURN = Math.PI * 2
const X_OFF = 160
const X_K = 37
const Z_OFF = 106
const Z_K = 20
const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)))
/** Height above -1 m: fine near the ground, coarse up in the air. */
const packY = (y: number) => (y + 1 < 12 ? clamp((y + 1) / 0.03, 399) : clamp(400 + (y + 1 - 12) / 0.17, 511))
const unpackY = (c: number) => (c < 400 ? c * 0.03 : 12 + (c - 400) * 0.17) - 1

/** What height is counted from. Both ends work it out from the x and z that travel, so they agree. */
const groundOf = (cx: number, cz: number) => { const z = cz / Z_K - Z_OFF; return z > TLANG.z0 + 1 ? hill(cx / X_K - X_OFF, z) : 0 }

export function packPos(v: DataView, at: number, [x, y, z, ry, anim]: Pos) {
  const turn = Math.round((ry / TURN) * 128) & 127
  const cx = clamp((x + X_OFF) * X_K, 8191)
  const cz = clamp((z + Z_OFF) * Z_K, 8191)
  v.setUint32(at, ((cx << 19) | (cz << 6) | (turn >> 1)) >>> 0)
  v.setUint16(at + 4, ((turn & 1) << 15) | (packY(y - groundOf(cx, cz)) << 6) | (anim & 63))
}
const r2 = (n: number) => Math.round(n * 100) / 100
export function unpackPos(v: DataView, at: number): Pos {
  const a = v.getUint32(at)
  const b = v.getUint16(at + 4)
  const turn = ((a & 63) << 1) | (b >> 15)
  const cx = a >>> 19
  const cz = (a >>> 6) & 8191
  return [r2(cx / X_K - X_OFF), r2(unpackY((b >> 6) & 511) + groundOf(cx, cz)), r2(cz / Z_K - Z_OFF), r2(((turn > 63 ? turn - 128 : turn) / 128) * TURN), b & 63]
}

/** In the order they travel, so new ones go at the end of BLASTERS. */
const GUNS = Object.keys(BLASTERS) as ItemId[]
export function packShot(v: DataView, at: number, s: Omit<Shot, 'n'>) {
  for (let i = 0; i < 3; i++) {
    v.setInt16(at + i * 2, Math.round(s.p[i] * 100))
    v.setInt16(at + 6 + i * 2, Math.round(s.v[i] * 100))
  }
  v.setUint8(at + 12, s.gel ? GUNS.indexOf(s.gel) + 1 : 0)
}
export function unpackShot(v: DataView, at: number): Omit<Shot, 'n'> {
  const num = (i: number) => v.getInt16(at + i * 2) / 100
  return { p: [num(0), num(1), num(2)], v: [num(3), num(4), num(5)], gel: GUNS[v.getUint8(at + 12) - 1] ?? null }
}

/** Most throws one frame can carry. */
export const FRAME_SHOTS = 255
export function packFrame(shots: Shot[], moves: { n: number; v: DataView; at: number }[]): ArrayBuffer {
  const some = shots.slice(0, FRAME_SHOTS)
  const out = new ArrayBuffer(1 + some.length * (2 + SHOT_BYTES) + moves.length * MOVE_BYTES)
  const v = new DataView(out)
  v.setUint8(0, some.length)
  let at = 1
  for (const s of some) {
    v.setUint16(at, s.n)
    packShot(v, at + 2, s)
    at += 2 + SHOT_BYTES
  }
  for (const m of moves) {
    v.setUint16(at, m.n)
    v.setUint32(at + 2, m.v.getUint32(m.at))
    v.setUint16(at + 6, m.v.getUint16(m.at + 4))
    at += MOVE_BYTES
  }
  return out
}
/** Calls back with every throw, then with where each position sits in the frame. */
export function readFrame(buf: ArrayBuffer, onShot: (s: Shot) => void, onMove: (n: number, v: DataView, at: number) => void) {
  const v = new DataView(buf)
  if (!buf.byteLength) return
  let at = 1
  for (let i = v.getUint8(0); i > 0 && at + 2 + SHOT_BYTES <= buf.byteLength; i--, at += 2 + SHOT_BYTES) onShot({ n: v.getUint16(at), ...unpackShot(v, at + 2) })
  for (; at + MOVE_BYTES <= buf.byteLength; at += MOVE_BYTES) onMove(v.getUint16(at), v, at + 2)
}

/** number, id, public tag, name, look, item, phone, pets joined by commas, has an ID (0 or 1), status line, gun kit, Krismas Ruai plate, position */
export type Entry = [number, string, string, string, string, PlayerInfo['hold'], number, string, number, string, number, number, ...Pos]
export const toEntry = (p: PlayerInfo & { p: Pos }): Entry => [p.n, p.id, p.tag, p.name, packLook(p.look), p.hold, p.phone, p.pets.join(','), p.hasId ? 1 : 0, p.status, p.kit ?? 0, p.plate ?? 0, ...p.p]
export const fromEntry = ([n, id, tag, name, look, hold, phone, pets, hasId, status, kit, plate, ...p]: Entry): { info: PlayerInfo; p: Pos } => ({ info: { n, id, tag, name, look: unpackLook(look), hold, phone, pets: pets ? pets.split(',').filter(isPet) : [], hasId: hasId === 1, status, kit, plate }, p })
