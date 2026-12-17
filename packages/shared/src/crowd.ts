import { ACCESSORIES, type AvatarLook, CLOTH_COLORS, HAIRS, HAIR_COLORS, OUTFITS, SKINS, sanitizeLook } from './avatar.ts'
import type { PlayerInfo, Pos, Shot } from './protocol.ts'

/**
 * Positions and throws travel as binary, because they are nearly all of the traffic.
 *
 * A position is 6 bytes: x and z in 2 cm steps, y in 3 cm steps, heading in 1.4 degree steps and
 * the animation. In a frame each one follows the player's number, 8 bytes in all. A frame is one
 * byte with the number of throws, the throws, then the positions.
 */
export const POS_BYTES = 6
export const MOVE_BYTES = 8
/** Without the thrower's number, as a player sends it. */
export const SHOT_BYTES = 13

const TURN = Math.PI * 2
const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)))

export function packPos(v: DataView, at: number, [x, y, z, ry, anim]: Pos) {
  const turn = Math.round((ry / TURN) * 256) & 255
  v.setUint32(at, ((clamp((x + 80) * 50, 8191) << 19) | (clamp((z + 80) * 50, 8191) << 6) | (turn >> 2)) >>> 0)
  v.setUint16(at + 4, ((turn & 3) << 14) | (clamp((y + 1) / 0.03, 1023) << 4) | (anim & 15))
}
const r2 = (n: number) => Math.round(n * 100) / 100
export function unpackPos(v: DataView, at: number): Pos {
  const a = v.getUint32(at)
  const b = v.getUint16(at + 4)
  const turn = ((a & 63) << 2) | (b >> 14)
  return [r2((a >>> 19) / 50 - 80), r2(((b >> 4) & 1023) * 0.03 - 1), r2(((a >>> 6) & 8191) / 50 - 80), r2(((turn > 127 ? turn - 256 : turn) / 256) * TURN), b & 15]
}

export function packShot(v: DataView, at: number, s: Omit<Shot, 'n'>) {
  for (let i = 0; i < 3; i++) {
    v.setInt16(at + i * 2, Math.round(s.p[i] * 100))
    v.setInt16(at + 6 + i * 2, Math.round(s.v[i] * 100))
  }
  v.setUint8(at + 12, s.gel ? 1 : 0)
}
export function unpackShot(v: DataView, at: number): Omit<Shot, 'n'> {
  const num = (i: number) => v.getInt16(at + i * 2) / 100
  return { p: [num(0), num(1), num(2)], v: [num(3), num(4), num(5)], gel: v.getUint8(at + 12) === 1 }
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

/** A look as a few characters, so a thousand players fit in one welcome. */
export function packLook(l: AvatarLook): string {
  const i = (list: readonly string[], v: string) => Math.max(0, list.indexOf(v))
  return [i(SKINS, l.skin), i(HAIRS, l.hair), i(HAIR_COLORS, l.hairColor), i(OUTFITS, l.outfit), i(CLOTH_COLORS, l.top), i(CLOTH_COLORS, l.bottom)].join('')
    + l.accessories.reduce((n, a) => n | (1 << ACCESSORIES.indexOf(a)), 0).toString(36)
}
export function unpackLook(s: string): AvatarLook {
  const bits = parseInt(s.slice(6), 36) || 0
  return sanitizeLook({
    skin: SKINS[+s[0]], hair: HAIRS[+s[1]], hairColor: HAIR_COLORS[+s[2]], outfit: OUTFITS[+s[3]], top: CLOTH_COLORS[+s[4]], bottom: CLOTH_COLORS[+s[5]],
    accessories: ACCESSORIES.filter((_, i) => bits & (1 << i)),
  })
}

/** number, id, name, look, item, phone, position */
export type Entry = [number, string, string, string, PlayerInfo['hold'], number, ...Pos]
export const toEntry = (p: PlayerInfo & { p: Pos }): Entry => [p.n, p.id, p.name, packLook(p.look), p.hold, p.phone, ...p.p]
export const fromEntry = ([n, id, name, look, hold, phone, ...p]: Entry): { info: PlayerInfo; p: Pos } => ({ info: { n, id, name, look: unpackLook(look), hold, phone }, p })
