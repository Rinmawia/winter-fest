import { Anim, CAMP, type Camp, PLAYER_R, TENTS, TLANG, bedOf, burning, campSpot, fireOf, hill, inTent, roastOf, roasted, sleepersOf, type isCampItem } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { held } from './bench.ts'
import { seat, take } from './fun.ts'
import { send } from './net.ts'
import { cam, ents, me, serverNow } from './runtime.ts'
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
  if (!old && isMine(camp)) { blip('good'); toast('Your camp is up. Tap the tent for firewood, sleeping and packing up, or light a bonfire in front of it.') }
  if (old && !burning(old, serverNow()) && burning(camp, serverNow()) && far(camp) < 20) blip('fuse')
}
export function campGone(id: number) {
  const { modal, camps } = get()
  set({ camps: camps.filter((c) => c.id !== id), ...((modal?.k === 'tent' || modal?.k === 'bonfire') && modal.id === id && { modal: null }) })
}
export const gotTwig = (i: number, up: boolean) => set({ bare: up ? get().bare.filter((k) => k !== i) : [...get().bare, i] })

type CampItem = typeof isCampItem extends (x: unknown) => x is infer I ? I : never
let last = -1e9
/** The use button with something for camping in the hand. */
export function useCampItem(item: CampItem) {
  const now = performance.now()
  if (now - last < 700) return
  last = now
  const size = sleepersOf(item)
  if (me.pos.z < TLANG.z0) return toast(size ? 'Camping is up on Sakawrhmuituai Tlang. The gate is in the park, by the zip line.' : 'That is for camping up on Sakawrhmuituai Tlang.')
  if (size) {
    if (myCamp()) return toast('Your tent is already up. Pack it up first to move it.')
    const at = campSpot(size, me.pos.x, me.pos.z, me.ry, get().camps)
    if (!at) return toast('No room for this tent here. Try an open spot on the peak.')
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

/** The mats in a tent where nobody lies. The first one is kept for whose tent it is. */
export function freeBeds(c: Camp): number[] {
  return TENTS[c.size].beds.flatMap((_, i) => ((i > 0 || isMine(c)) && !sleeperIn(c, i) ? [i] : []))
}
function sleeperIn(c: Camp, bed: number): string | undefined {
  const b = bedOf(c, bed)
  for (const e of ents.values()) if (e.anim === Anim.sleep && Math.hypot(e.pos.x - b.x, e.pos.z - b.z) < 0.4) return e.id
}
/** Lies down in a tent until you walk off, or the tent is packed up. */
export function sleepIn(c: Camp, mat?: number) {
  if (held()) return toast('Let go of each other first, then lie down side by side.')
  const free = freeBeds(c)
  let bed = mat !== undefined && free.includes(mat) ? mat : free[0]
  if (bed === undefined) return toast('Every place in this tent is taken.')
  let clash = 0
  set({ modal: null, hold: null })
  // Looking in through the door
  cam.yaw = c.ry
  cam.pitch = 0.25
  take({
    kind: 'bed', walkOff: true, exit: inTent(c, 0.95, TENTS[c.size].l + 0.55),
    at: () => {
      const now = get().camps.find((x) => x.id === c.id)
      if (!now) return null
      // Two who lay down at the same moment: one of them moves over, or gets up
      const other = sleeperIn(now, bed)
      if (!other || other > get().myId) clash = 0
      else if (!clash) clash = performance.now()
      else if (performance.now() - clash > 700) {
        clash = 0
        bed = freeBeds(now)[0]
        if (bed === undefined) { toast('Someone else is lying there'); return null }
      }
      const b = bedOf(now, bed)
      return { x: b.x, y: hill(b.x, b.z) + 0.14, z: b.z, ry: now.ry, anim: Anim.sleep }
    },
  })
}

/** Back at the fest after leaving asleep: on the same mat, or beside the tent when it is taken by now. */
export function wakeIn({ id, bed }: { id: number; bed: number }) {
  const c = get().camps.find((x) => x.id === id)
  if (!c || seat.on || held()) return
  const by = inTent(c, 0.95, TENTS[c.size].l + 0.55)
  me.pos.set(by.x, hill(by.x, by.z), by.z)
  sleepIn(c, bed)
  if (seat.on) toast(`You are still in ${isMine(c) ? 'your' : `${c.name}'s`} tent, right where you fell asleep.`)
}

/** Keeps you from walking through tents and fires. */
export function roundCamps(p: { x: number; z: number }) {
  if (p.z < TLANG.z0) return
  for (const c of get().camps) {
    if (Math.abs(c.x - p.x) > 5 || Math.abs(c.z - p.z) > 5) continue
    // The tent is a box that stands turned: out through its nearest side
    const [sin, cos] = [Math.sin(c.ry), Math.cos(c.ry)]
    const [dx, dz] = [p.x - c.x, p.z - c.z]
    const across = dx * cos - dz * sin
    const ahead = dx * sin + dz * cos
    const { w, l } = TENTS[c.size]
    const [ow, ol] = [w + PLAYER_R - Math.abs(across), l + PLAYER_R - Math.abs(ahead)]
    if (ow > 0 && ol > 0) Object.assign(p, ow < ol ? inTent(c, across + Math.sign(across || 1) * ow, ahead) : inTent(c, across, ahead + Math.sign(ahead || 1) * ol))
    if (!c.ends) continue
    const f = fireOf(c)
    const d = Math.hypot(p.x - f.x, p.z - f.z)
    const out = CAMP.fireR + PLAYER_R
    if (d >= out || d < 0.001) continue
    p.x += ((p.x - f.x) / d) * (out - d)
    p.z += ((p.z - f.z) / d) * (out - d)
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
