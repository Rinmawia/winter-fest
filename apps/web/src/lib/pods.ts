import { Anim, POD_NAMES, POD_SIZES, podCrew, podOf, teamOf } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { leaveSeat, seat, take } from './fun.ts'
import { send } from './net.ts'
import { me } from './runtime.ts'
import { get, toast } from './store.ts'

/**
 * The sign-up pods of Gel Blaster War, by the arcade, from one seat to five. Walking over a pod does
 * nothing: you tap it to step on, and then you stay on it, on a seat of your own, until you leave or
 * the match takes you to the arena.
 */
export const PODS = POD_SIZES.map((n, i) => ({ n, x: [16.5, 20.4, 24.8, 29.6, 34.8][i], z: 65.5, r: [0.7, 0.95, 1.15, 1.35, 1.55][i] }))
/** The top of a pod's floor. */
export const POD_TOP = 0.17
/** How near you have to be to step on a pod by tapping it. */
export const POD_REACH = 7

/** Where seat `k` of pod `i` is: the middle of a single pod, round the ring on the others. */
export function podSeat(i: number, k: number): { x: number; z: number } {
  const p = PODS[i]
  if (p.n === 1) return { x: p.x, z: p.z }
  // The first seat faces the plaza, and the rest follow round
  const a = -Math.PI / 2 + (k / p.n) * Math.PI * 2
  return { x: p.x + Math.cos(a) * p.r * 0.58, z: p.z + Math.sin(a) * p.r * 0.58 }
}

/** Steps onto pod `i`, and into the line for the next match. */
export function joinPod(i: number) {
  const s = get()
  if (teamOf(s.war, s.myId) >= 0) return
  if (seat.on?.kind === 'pod' && podOf(s.war, s.myId) === i) return
  const crew = podCrew(s.war, i)
  if (crew.length >= PODS[i].n && !crew.includes(s.myId)) {
    blip('bad')
    return toast(`The ${POD_NAMES[i].toLowerCase()} is full. Try another pod.`)
  }
  const p = PODS[i]
  const start = performance.now()
  send({ t: 'war', on: true, pod: i })
  take({
    kind: 'pod', walkOff: false, lock: true, exit: { x: p.x, z: p.z + p.r + 1 },
    at: () => {
      const { war, myId } = get()
      // The match has begun: the arena has already put us at our base, so just let go
      if (teamOf(war, myId) >= 0) {
        seat.on = null
        return null
      }
      const mine = podOf(war, myId) === i
      // Not taken in, or taken out of the line: step off
      if (!mine && performance.now() - start > 3000) return null
      const crew = podCrew(war, i)
      const at = podSeat(i, mine ? crew.indexOf(myId) : Math.min(crew.length, p.n - 1))
      // Face out of the pod, or towards the plaza on a single one
      const ry = p.n === 1 ? Math.PI : Math.atan2(at.x - p.x, at.z - p.z)
      return { x: at.x, y: POD_TOP, z: at.z, ry, anim: Anim.idle }
    },
  })
  toast(crew.length ? `You joined the ${POD_NAMES[i].toLowerCase()}. Everyone on it plays on one team.` : p.n > 1 ? `You host the ${POD_NAMES[i].toLowerCase()}. Friends who step on play on your team.` : 'You are on the single pod, in line for the next match.')
}
/** Steps off the pod and out of the line. */
export function leavePod() {
  send({ t: 'war', on: false })
  if (seat.on?.kind === 'pod') leaveSeat(true)
}
export const onPod = () => seat.on?.kind === 'pod'

let hinted = 0
/** Jumping does not get you off a pod. Say how, now and then. */
export function lockedHint() {
  if (performance.now() - hinted < 2500) return
  hinted = performance.now()
  toast(get().touch ? 'Tap Leave pod at the top to step off' : 'Press Leave pod at the top, or Esc, to step off')
}
/** How far you are from pod `i`. */
export const podDist = (i: number) => Math.hypot(PODS[i].x - me.pos.x, PODS[i].z - me.pos.z)
