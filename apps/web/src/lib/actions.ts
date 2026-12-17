import { Anim, type ItemId } from '@winter-fest/shared'
import * as THREE from 'three'
import { blip } from './audio.ts'
import { send } from './net.ts'
import { balls, emote, me } from './runtime.ts'
import { get, set, toast } from './store.ts'

export function playEmote(code: number, ms = 4000) {
  emote.code = code
  emote.until = code === Anim.sit || code === Anim.dance ? Infinity : performance.now() + ms
}
export function equip(item: ItemId | null) {
  const next = get().hold === item ? null : item
  set({ hold: next })
  send({ t: 'hold', item: next })
  blip('tap')
}
let lastThrow = 0
export function useHeld() {
  const item = get().hold
  if (!item) return
  if (item === 'snowball') {
    const now = performance.now()
    if (now - lastThrow < 450) return
    lastThrow = now
    const f = new THREE.Vector3(Math.sin(me.ry), 0, Math.cos(me.ry))
    const p = me.pos.clone().addScaledVector(f, 0.5).setY(me.pos.y + 1.5)
    const v = f.multiplyScalar(16).setY(3)
    balls.push({ p, v, born: now, mine: true })
    me.pose.kick = now
    send({ t: 'throw', p: p.toArray(), v: v.toArray() })
    blip('jump')
    return
  }
  playEmote(item === 'foamHand' ? Anim.cheer : item === 'guitar' ? Anim.dance : Anim.wave, 2200)
}
export function follow(id: string | null) {
  set({ following: id, modal: null })
  if (id) toast(`Following ${get().players[id]?.name}. Move to stop.`)
}
export function letGo() {
  send({ t: 'unlink' })
}
