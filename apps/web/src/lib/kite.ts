import { KITE, type PlayerInfo, kiteOk, sizeOf, tallOf } from '@winter-fest/shared'
import * as THREE from 'three'
import { blip } from './audio.ts'
import { type Ent, cam, me } from './runtime.ts'
import { get, set, toast } from './store.ts'

/** Where the kites that are up are right now, by player. Written by scene/Kites.tsx, read by the arm that holds the string and by the camera. */
export const kites = new Map<string, { at: THREE.Vector3; roll: number; /** How much of the string is out, 0 to 1. */ out: number }>()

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
  set({ kite: true })
  blip('good')
}
/** The kite comes down and goes back into the hand. */
export function stopKite() {
  if (!get().kite) return
  set({ kite: false, ...(get().kiteCam && { phone: null, kiteCam: false }) })
  blip('tap')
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

