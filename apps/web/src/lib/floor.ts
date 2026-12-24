import * as THREE from 'three'
import { Anim, FLOOR, FLOOR_MOVES, type FloorTurn, RN_LAP, type ServerMsg, floorFar, inKawnchei, lapsTo } from '@winter-fest/shared'
import { playEmote } from './actions.ts'
import { blip } from './audio.ts'
import { send } from './net.ts'
import { emote, me, serverNow } from './runtime.ts'
import { get, set, toast } from './store.ts'

/** The dance floor in Ramhlun North: walk on to dance for half a minute. The server keeps the turns, see floor.ts there. */

/** Bits that fly over a dancer: confetti when they step on, gold when somebody gives them coins. */
export interface Burst { id: string; at: number; coins: number }
export const bursts: Burst[] = []
const burst = (id: string, coins: number) => { bursts.push({ id, at: performance.now(), coins }); if (bursts.length > 12) bursts.shift() }

/** Where the music comes from, on the lap next to you. `on` is false while the floor is not there. */
export const floorSound = { pos: new THREE.Vector3(), on: false }

/** When we told the server that we stepped on. 0 while we are off the floor. */
let asked = 0
/** Not before this moment, by the server's clock. */
let again = 0
let told = 0
let move: number = Anim.cheraw

/** Out over the nearest edge, but never onto the pavement behind. */
function pushOff(by = 0.35) {
  const x = FLOOR.x + lapsTo(FLOOR.x, me.pos.x) * RN_LAP
  const dx = me.pos.x - x
  const side = FLOOR.w / 2 - Math.abs(dx)
  if (side < me.pos.z - (FLOOR.z - FLOOR.d / 2)) me.pos.x = x + (Math.sign(dx) || 1) * (FLOOR.w / 2 + by)
  else me.pos.z = FLOOR.z - FLOOR.d / 2 - by
}
const stopMove = () => { if (emote.code >= Anim.cheraw && emote.code <= Anim.dab) emote.until = 0 }
/** Goes on until you walk, and comes back when you stand still. */
export function pickMove(code: number) {
  move = code
  set({ floorMove: code })
  playEmote(code)
  blip('tap')
}
/** Every step you take. */
export function stepFloor(moving: boolean) {
  const s = get()
  if (!s.noVehicles || !inKawnchei(me.pos.z) || floorFar(me.pos.x, me.pos.z) > 0) {
    if (asked) { asked = 0; stopMove(); send({ t: 'floor', on: false }) }
    return
  }
  const now = serverNow()
  if (!asked) {
    if (now < again) {
      pushOff()
      if (performance.now() - told > 3000) { told = performance.now(); toast(`Catch your breath. You can dance again in ${Math.ceil((again - now) / 1000)} s.`, true) }
      return
    }
    if (s.conn !== 'online') return
    asked = now
    send({ t: 'floor', on: true })
    return
  }
  if (moving || !s.floor.some((t) => t.id === s.myId) || performance.now() < emote.until) return
  playEmote(move)
}
/** A new connection knows nothing of my turn, so ask again when I stand on it. */
export const freshFloor = () => { asked = 0 }
export function gotFloor(on: FloorTurn[]) {
  const s = get()
  for (const t of on) {
    if (s.floor.some((x) => x.id === t.id)) continue
    burst(t.id, 0)
    // In with a spin, then the first dance
    if (t.id === s.myId) { move = s.floorMove; playEmote(Anim.twirl, 900); blip('tada') }
  }
  set({ floor: on })
}
export function gotFloorOver(m: Extract<ServerMsg, { t: 'floorOver' }>) {
  // Whoever walked off has been off it for a moment already
  const on = floorFar(me.pos.x, me.pos.z) <= 0
  const danced = !m.text
  asked = 0
  again = m.again
  stopMove()
  if (on) pushOff(0.7)
  told = performance.now()
  if (m.text) toast(m.text)
  else if (danced && (on || m.got)) { blip('good'); toast(m.got ? `What a dance! You got ${m.got} coins.` : 'Time is up. Thanks for the dance!') }
}
export function gotFloorGift(m: Extract<ServerMsg, { t: 'floorGift' }>) {
  const s = get()
  burst(m.to, m.coins)
  set({ floor: s.floor.map((t) => (t.id === m.to ? { ...t, got: m.got } : t)) })
  if (m.to === s.myId) { blip('good'); toast(`${m.name} gave you ${m.coins} coins!`) }
  else if (m.from === s.myId) { blip('good'); toast(`You gave ${s.players[m.to]?.name ?? 'them'} ${m.coins} coins.`, true) }
}
export const FIRST_MOVE = FLOOR_MOVES[0].code
