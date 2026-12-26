import { CAMP, type Camp, PLAYER_R, TLANG, burning, campSpot, fireOf, roastOf, roasted } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { send } from './net.ts'
import { me, serverNow } from './runtime.ts'
import { get, set, toast } from './store.ts'

/** Camping on Sakawrhmuituai Tlang: what the player does there. The rules are in shared/camp.ts, and the server keeps the camps. */
export const myTag = () => get().players[get().myId]?.tag ?? ''
export const isMine = (c: Camp) => c.by === myTag()
export const myCamp = () => get().camps.find(isMine)
const far = (p: { x: number; z: number }) => Math.hypot(p.x - me.pos.x, p.z - me.pos.z)
/** The nearest camp whose fire is within reach. */
const fireBy = () => get().camps.filter((c) => far(fireOf(c)) < CAMP.reach).sort((a, b) => far(fireOf(a)) - far(fireOf(b)))[0]

export function gotCamp(camp: Camp) {
  const { camps } = get()
  const old = camps.find((c) => c.id === camp.id)
  set({ camps: old ? camps.map((c) => (c === old ? camp : c)) : [...camps, camp] })
  if (!old && isMine(camp)) { blip('good'); toast('Your camp is up. Tap the tent for firewood and packing up, or light a bonfire in front of it.') }
  if (old && !burning(old, serverNow()) && burning(camp, serverNow()) && far(camp) < 20) blip('fuse')
}
export function campGone(id: number) {
  const { modal, camps } = get()
  set({ camps: camps.filter((c) => c.id !== id), ...((modal?.k === 'tent' || modal?.k === 'bonfire') && modal.id === id && { modal: null }) })
}
export const gotTwig = (i: number, up: boolean) => set({ bare: up ? get().bare.filter((k) => k !== i) : [...get().bare, i] })

let last = -1e9
/** The use button with something for camping in the hand. */
export function useCampItem(item: 'tent' | 'fireStarter' | 'rawChicken' | 'sticks') {
  const now = performance.now()
  if (now - last < 700) return
  last = now
  if (me.pos.z < TLANG.z0) return toast(item === 'tent' ? 'Camping is up on Sakawrhmuituai Tlang. The gate is in the park, by the zip line.' : 'That is for camping up on Sakawrhmuituai Tlang.')
  if (item === 'tent') {
    if (myCamp()) return toast('Your tent is already up. Pack it up first to move it.')
    const at = campSpot(me.pos.x, me.pos.z, me.ry, get().camps)
    if (!at) return toast('No room for a tent here. Try an open spot on the peak.')
    set({ hold: null })
    return send({ t: 'pitch', ...at })
  }
  if (item === 'fireStarter') return light()
  const c = fireBy()
  if (!c || !burning(c, serverNow())) return toast(item === 'rawChicken' ? 'Stand beside a burning bonfire to roast it.' : 'Stand beside a burning bonfire to add wood, or stack it at your tent.')
  if (item === 'rawChicken') return send({ t: 'camp', id: c.id, do: 'cook' })
  send({ t: 'feed', id: c.id, n: 1 })
  blip('tap')
}
/** Lights your own bonfire, before your own tent. */
export function light() {
  const c = myCamp()
  if (!c) return toast('Set up your tent first. The bonfire goes in front of it.')
  if (far(fireOf(c)) > CAMP.reach + 1) return toast('Go to your tent to light the bonfire.')
  if (burning(c, serverNow())) return toast('Your bonfire is burning already.')
  if (get().stock.fireStarter < 1) return toast('You need a bonfire starter. The Store has them, under Camping.')
  send({ t: 'camp', id: c.id, do: 'light' })
}

/** Keeps you from walking through tents and fires. */
export function roundCamps(p: { x: number; z: number }) {
  if (p.z < TLANG.z0) return
  for (const c of get().camps) {
    if (Math.abs(c.x - p.x) > 5 || Math.abs(c.z - p.z) > 5) continue
    for (const [o, r] of [[c, CAMP.tentR], ...(c.ends ? [[fireOf(c), CAMP.fireR] as const] : [])] as const) {
      const dx = p.x - o.x
      const dz = p.z - o.z
      const d = Math.hypot(dx, dz)
      const out = r + PLAYER_R
      if (d >= out || d < 0.001) continue
      p.x += (dx / d) * (out - d)
      p.z += (dz / d) * (out - d)
    }
  }
}

let at = 0
/** What has been said already: by camp, for its fire and its chicken as they were then. */
const told = { low: '', out: '', done: '', burnt: '' }
/** Now and then: tells you when your fire burns low, and when your chicken is done. */
export function stepCamps() {
  const real = performance.now()
  if (real - at < 500) return
  at = real
  const now = serverNow()
  const say = (what: keyof typeof told, key: string, text: string) => { if (told[what] !== key) { told[what] = key; blip('ping'); toast(text) } }
  for (const c of get().camps) {
    const fire = `${c.id}:${c.ends}`
    if (isMine(c) && c.ends) {
      const left = c.ends - now
      if (left > 0 && left < 45_000) say('low', fire, 'Your bonfire is burning low. Add some wood.')
      // Not for one that was out long before, or that you put out yourself with its menu open
      if (left <= 0 && left > -5000 && get().modal?.k !== 'bonfire') say('out', fire, 'Your bonfire went out.')
    }
    if (c.chicken?.by !== myTag()) continue
    const bird = `${c.id}:${c.chicken.at}`
    const how = roastOf(roasted(c, now))
    if (how === 'done') say('done', bird, 'Your chicken is done! Take it off the fire before it burns.')
    if (how === 'burnt') say('burnt', bird, 'Your chicken is burnt.')
  }
}
