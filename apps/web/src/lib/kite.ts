import { KITE, type PlayerInfo, REELS, REEL_START, kiteOk, kiteSeedOf, sizeOf, tallOf } from '@winter-fest/shared'
import * as THREE from 'three'
import { blip } from './audio.ts'
import { type Ent, cam, me } from './runtime.ts'
import { get, set, toast } from './store.ts'

/** Where the kites that are up are right now, by player. Written by scene/Kites.tsx, read by the arm that holds the string and by the camera. */
export const kites = new Map<string, { at: THREE.Vector3; roll: number; /** How far it has gone up, 0 to 1. */ out: number; /** Its string now, in metres. */ reel: number }>()
/** Kites whose string snapped, until the wind has carried them off. `t` is in seconds. */
export const strays: { at: THREE.Vector3; roll: number; seed: string; t: number }[] = []

/** Where the string is held: the hand itself for a full avatar, else about there. */
export function kiteHand(e: Ent, p: PlayerInfo | undefined, out: THREE.Vector3): THREE.Vector3 {
  if (e.obj?.visible && e.pose.string) return out.copy(e.pose.string)
  return out.set(e.pos.x + 0.35, e.pos.y + 1.45 * sizeOf(tallOf(p?.look)), e.pos.z)
}

/** What to do with a kite in the hand. */
export const kiteHint = () => (kiteOk(me.pos.x, me.pos.z)
  ? toast(`${matchMedia('(pointer: coarse)').matches ? 'Tap the item button' : 'Press F'} to fly your kite.`)
  : toast('There is only wind enough on the peak of Sakawrhmuituai Tlang. Carry your kite up there to fly it.'))

/** Up it goes, if you stand where the wind is. */
export function flyKite() {
  if (get().kite) return
  if (!kiteOk(me.pos.x, me.pos.z)) return kiteHint()
  // The wind comes from behind, so you look at your kite
  me.ry = Math.PI / 2
  set({ kite: true, reel: REEL_START })
  blip('good')
}
/** The kite comes down and goes back into the hand. */
export function stopKite() {
  if (!get().kite) return
  set({ kite: false })
  blip('tap')
}
/** Lets more string out, or takes some in. Whoever stands around sees it go. */
export function reelKite(by: 1 | -1) {
  const { kite, reel } = get()
  const next = Math.max(0, Math.min(REELS.length - 1, reel + by))
  if (!kite || next === reel) return
  set({ reel: next })
  blip('tap')
}
/** The string of a kite snapped, and the wind takes it. */
export function kiteOff(id: string, no: number, left: number) {
  const s = get()
  const k = kites.get(id)
  if (k && s.players[id] && !s.blocked.includes(id)) strays.push({ at: k.at.clone(), roll: k.roll, seed: kiteSeedOf(s.players[id]), t: 0 })
  kites.delete(id)
  if (id !== s.myId) return
  set({ kite: false, kiteNo: no })
  blip('bad')
  toast(`The string snapped and your kite flew away! ${left ? `You have ${left} left.` : 'You can get a new one in the Store.'}`)
}
/** The phone camera, looking down from the kite. */
export function kiteSelfie() {
  if (!get().kite) return
  set({ kiteCam: true, phone: 'camera', chatTo: null, bag: false, emotes: false, roster: false })
}
/** Looks at whoever holds the string again. */
export const kiteView = { yaw: 0, pitch: 0, fresh: true }
export const findMe = () => { kiteView.fresh = true }

/** Every frame: a kite comes down when it leaves the hand or the peak. */
export function stepMyKite() {
  const s = get()
  if (!s.kite) return
  if (s.hold !== KITE) return stopKite()
  if (!kiteOk(me.pos.x, me.pos.z, 1)) {
    stopKite()
    toast('Your kite came down. The wind only carries it on the peak.')
  }
}
/** The kite's camera is on, and there is a kite to look from. */
export const fromKite = () => cam.photo && cam.kite && kites.has(me.id)

