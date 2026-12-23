import { mustRide } from './jobs.ts'
import { Anim, POD_NAMES, POD_SIZES, SIDE_NAMES, seatOf, teamOf } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { leaveSeat, seat, take } from './fun.ts'
import { send } from './net.ts'
import { me } from './runtime.ts'
import { get, set, toast } from './store.ts'

/**
 * The three sign-up pods of Gel Blaster War by the arcade: 2v2, 5v5 and 8v8. Each pod has two sides,
 * team A on the west half and team B on the east half, with a seat for every player. Walking over a
 * pod does nothing: you tap the side you want, and then you stay on your seat until you leave or
 * the match takes you to the arena.
 */
const SEAT = 0.9
const COLS = [2, 3, 4]
const CENTERS = [17.7, 24.0, 32.1]
export const PODS = POD_SIZES.map((n, i) => {
  const cols = COLS[i]
  const rows = Math.ceil(n / cols)
  const sideW = cols * SEAT + 0.3
  const depth = rows * SEAT + 0.3
  const x = CENTERS[i]
  return { n, cols, rows, x, z: 65.5, sideW, depth, sides: [x - sideW / 2 - 0.2, x + sideW / 2 + 0.2] as [number, number] }
})
/** The top of a pod's floor. */
export const POD_TOP = 0.17
/** How near you have to be to sit down by tapping a pod. */
export const POD_REACH = 8

/** Where seat `k` on side `side` of pod `i` is, row by row from the front. */
export function podSeat(i: number, side: number, k: number): { x: number; z: number } {
  const p = PODS[i]
  const col = k % p.cols
  const row = Math.floor(k / p.cols)
  // The row's seats are centred, so a short last row sits in the middle
  const inRow = Math.min(p.cols, p.n - row * p.cols)
  return { x: p.sides[side] + (col - (inRow - 1) / 2) * SEAT, z: p.z - (p.rows - 1) * SEAT / 2 + row * SEAT }
}

/** Sits down on a side of pod `i`. */
export function joinPod(i: number, side: number) {
  const s = get()
  if (teamOf(s.war, s.myId) >= 0) return
  const now = seatOf(s.war, s.myId)
  if (now && now.pod === i && now.side === side) return
  const crew = s.war.lobbies[i].sides[side]
  if (crew.length >= PODS[i].n) {
    blip('bad')
    return toast(`${SIDE_NAMES[side]} on the ${POD_NAMES[i]} pod is full. Try the other side.`)
  }
  const host = !s.war.lobbies[i].host
  const p = PODS[i]
  const start = performance.now()
  send({ t: 'war', on: true, pod: i, side })
  if (seat.on?.kind === 'pod') seat.on = null
  take({
    kind: 'pod', walkOff: false, lock: true, exit: { x: p.sides[side], z: p.z - p.depth / 2 - 1 },
    at: () => {
      const { war, myId } = get()
      // The match has begun: the arena has already put us at our base, so just let go
      if (teamOf(war, myId) >= 0) {
        seat.on = null
        return null
      }
      const at = seatOf(war, myId)
      const mine = at?.pod === i && at.side === side
      // Not taken in, or taken off the pod: step off
      if (!mine && performance.now() - start > 3000) return null
      const list = war.lobbies[i].sides[side]
      const spot = podSeat(i, side, mine ? list.indexOf(myId) : Math.min(list.length, p.n - 1))
      // Facing the plaza
      return { x: spot.x, y: POD_TOP, z: spot.z, ry: Math.PI, anim: Anim.idle }
    },
  })
  toast(host ? `You host the ${POD_NAMES[i]} pod, on ${SIDE_NAMES[side]}. Start once each team has a player.` : `You are on ${SIDE_NAMES[side]} for the ${POD_NAMES[i]} match.`)
}
/** Join a pod from afar (a banner or an invite): onto the side with room, the smaller one if both have it. */
export function joinFromAfar(pod: number, side?: number) {
  const s = get()
  if (teamOf(s.war, s.myId) >= 0) return toast('Finish your match first.')
  if (mustRide()) return
  const l = s.war.lobbies[pod]
  if (!l) return
  const pick = side ?? (l.sides[0].length <= l.sides[1].length ? 0 : 1)
  set({ modal: null, phone: null, bag: false, emotes: false, typing: false, announce: null })
  joinPod(pod, pick)
  blip('good')
}
/** Moves to the other side of the same pod. */
export function switchSide() {
  const at = seatOf(get().war, get().myId)
  if (at) joinPod(at.pod, 1 - at.side)
}
/** Steps off the pod, or out of the match. */
export function leavePod() {
  send({ t: 'war', on: false })
  if (seat.on?.kind === 'pod') leaveSeat(true)
}
export const onPod = () => seat.on?.kind === 'pod'

let hinted = 0
/** Jumping does not get you off a pod or a locked ride. Say how, now and then. */
export function lockedHint() {
  if (performance.now() - hinted < 2500) return
  hinted = performance.now()
  const ride = seat.on?.kind === 'ferris' || seat.on?.kind === 'coaster' || seat.on?.kind === 'zip'
  const label = ride ? 'Emergency exit' : 'Leave pod'
  toast(get().touch ? `Tap ${label} at the top to step off` : `Press ${label} at the top, or Esc, to step off`)
}
/** How far you are from side `side` of pod `i`. */
export const podDist = (i: number, side: number) => Math.hypot(PODS[i].sides[side] - me.pos.x, PODS[i].z - me.pos.z)
