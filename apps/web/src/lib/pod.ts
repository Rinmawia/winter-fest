import { BOOTH_SPOT, boothPairs, boothPlaces, type Link } from '@winter-fest/shared'
import { send } from './net.ts'
import { me } from './runtime.ts'
import { get, set, useStore } from './store.ts'

/** Your place in the photobooth pod, or -1. */
export const podIndex = (s = get()) => s.pod?.members.indexOf(s.myId) ?? -1
export const inPod = (s = get()) => podIndex(s) >= 0

/** These two are in the booth together, still holding hands or carrying. */
export const heldInPod = (l: Link, s = get()) => !!s.pod && boothPairs(s.pod.members, [l]).length > 0

/** Stands you on your place on the platform, facing the booth camera. Led or carried, you are where they are. */
export function takePlace(seed?: number, shot?: number) {
  const s = get()
  const p = s.pod && boothPlaces(s.pod.members, s.links, seed, shot).get(s.myId)
  if (!p) return
  me.pos.set(p.x, Math.max(me.pos.y, 0.15), p.z)
  me.ry = p.ry
}

export const enterPod = () => send({ t: 'pod', do: 'enter' })
export function leavePod() {
  if (inPod()) send({ t: 'pod', do: 'leave' })
  if (get().phone === 'booth') set({ phone: null })
}

/**
 * Coming into the pod (by walking in or from an invite) puts you on the platform with the booth open.
 * Leaving it, or walking off the platform, closes it.
 */
let was = false
useStore.subscribe((s, before) => {
  const now = inPod(s)
  if (now && !was) {
    takePlace()
    if (s.phone !== 'booth') set({ phone: 'booth', bag: false, emotes: false })
  } else if (!now && was && s.phone === 'booth') set({ phone: null })
  // Closing the booth, however it is closed, is stepping out
  else if (now && was && before.phone === 'booth' && s.phone !== 'booth') send({ t: 'pod', do: 'leave' })
  // Someone came, went, or took or let go of a hand: line up again
  else if (now && was && s.pod!.state === 'waiting' && before.pod && (s.links !== before.links || s.pod!.members.join() !== before.pod.members.join())) takePlace()
  was = now
})
setInterval(() => {
  if (!inPod()) return
  if (Math.hypot(me.pos.x - BOOTH_SPOT.x, me.pos.z - BOOTH_SPOT.z) > BOOTH_SPOT.r + 1.6) leavePod()
}, 1000)
