import { BOOTH_SPOT, boothSlot } from '@winter-fest/shared'
import { send } from './net.ts'
import { me } from './runtime.ts'
import { get, set, useStore } from './store.ts'

/** Your place in the photobooth pod, or -1. */
export const podIndex = (s = get()) => s.pod?.members.indexOf(s.myId) ?? -1
export const inPod = (s = get()) => podIndex(s) >= 0

/** Stands you on your place on the platform, facing the booth camera. */
export function standAt(slot: number) {
  const p = boothSlot(slot)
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
    standAt(podIndex(s))
    if (s.phone !== 'booth') set({ phone: 'booth', bag: false, emotes: false })
  } else if (!now && was && s.phone === 'booth') set({ phone: null })
  // Closing the booth, however it is closed, is stepping out
  else if (now && was && before.phone === 'booth' && s.phone !== 'booth') send({ t: 'pod', do: 'leave' })
  was = now
})
setInterval(() => {
  if (!inPod()) return
  if (Math.hypot(me.pos.x - BOOTH_SPOT.x, me.pos.z - BOOTH_SPOT.z) > BOOTH_SPOT.r + 1.6) leavePod()
}, 1000)
