import { Anim, CAMP, IN_TENT, type TentThing, decoFits, isTentThing, type Camp, type Gear, type GearKind, PLAYER_R, TENTS, TLANG, bedOf, burning, campFits, campSpot, fireOf, gearFits, teaReady, hill, inTent, roastOf, roasted, isGear, isTent, sleepersOf, type isCampItem } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { held } from './bench.ts'
import { leaveSeat, seat, take } from './fun.ts'
import { send } from './net.ts'
import { cam, ents, me, serverNow } from './runtime.ts'
import { type State, get, set, toast } from './store.ts'

/** Camping on Sakawrhmuituai Tlang: what the player does there. The rules are in shared/camp.ts, and the server keeps the camps. */
export const myTag = () => get().players[get().myId]?.tag ?? ''
export const isMine = (c: Camp | Gear) => c.by === myTag()
/** For useStore: whether you have a tent of this size, in the bag or standing. One of each is all a player can have. */
export const hasTent = (item: string) => (s: State) => isTent(item) && (s.stock[item] > 0 || s.camps.some((c) => isMine(c) && TENTS[c.size].item === item))
/** Whether you may lie down in this tent: it is yours, or its owner said yes. */
export const mayEnter = (c: Camp) => isMine(c) || c.guests.some((g) => g.tag === myTag())
/** Lying in this tent right now. */
export const inside = (c: Camp) => seat.on?.kind === 'bed' && far(c) < 3
export const myCamp = () => get().camps.find(isMine)
const far = (p: { x: number; z: number }) => Math.hypot(p.x - me.pos.x, p.z - me.pos.z)
/** The camps whose fire is within reach, the nearest first. */
const fires = () => get().camps.filter((c) => far(fireOf(c)) < CAMP.reach).sort((a, b) => far(fireOf(a)) - far(fireOf(b)))
const fireBy = () => fires()[0]

export function gotCamp(camp: Camp) {
  const { camps } = get()
  const old = camps.find((c) => c.id === camp.id)
  set({ camps: old ? camps.map((c) => (c === old ? camp : c)) : [...camps, camp] })
  if (!old && isMine(camp)) { blip('good'); toast('Your camp is up. Tap the tent for firewood, sleeping, moving it and packing up, or light a bonfire in front of it.') }
  if (old && !burning(old, serverNow()) && burning(camp, serverNow()) && far(camp) < 20) blip('fuse')
}
export function campGone(id: number) {
  const { modal, camps } = get()
  set({ camps: camps.filter((c) => c.id !== id), ...((modal?.k === 'tent' || modal?.k === 'bonfire') && modal.id === id && { modal: null }) })
}
export const gotGear = (gear: Gear) => {
  const was = get().gear.find((g) => g.id === gear.id)
  set({ gear: [...get().gear.filter((g) => g.id !== gear.id), gear] })
  // Not for a fish that went into your bucket
  if (isMine(gear) && (!was || was.x !== gear.x || was.z !== gear.z || was.ry !== gear.ry)) blip('tap')
}
export const gearGone = (ids: number[]) => set({ gear: get().gear.filter((g) => !ids.includes(g.id)) })
export const gotTwig = (i: number, up: boolean) => set({ bare: up ? get().bare.filter((k) => k !== i) : [...get().bare, i] })

type CampItem = typeof isCampItem extends (x: unknown) => x is infer I ? I : never
let last = -1e9
/** The use button with something for camping in the hand. */
export function useCampItem(item: CampItem) {
  const now = performance.now()
  if (now - last < 700) return
  last = now
  const size = sleepersOf(item)
  if (item === 'lantern' && me.pos.z < TLANG.z0) return toast('Carry it around as you like. You can stand it on the ground up on Sakawrhmuituai Tlang or down at the Riverside.')
  if (me.pos.z < TLANG.z0) return toast(size ? 'Camping is up on Sakawrhmuituai Tlang and down at the Riverside. The gate is in the park, by the zip line.' : 'That is for camping, up on Sakawrhmuituai Tlang or down at the Riverside.')
  if (size) {
    if (myCamp()) return toast('Your tent is already up. Tap it and choose Move the tent to put it somewhere else.')
    const at = campSpot(size, me.pos.x, me.pos.z, me.ry, get().camps, get().gear)
    if (!at) return toast('No room for this tent here. Try an open spot on the peak or at the camp site on the way up.')
    set({ hold: null })
    return send({ t: 'pitch', ...at })
  }
  if (isGear(item)) return setDown(item)
  if (isTentThing(item)) return decorate(item)
  if (item === 'fireStarter') return light()
  const c = fireBy()
  if (item === 'kettle' || item === 'teaLeaves' || item === 'mug' || item === 'paperCup') {
    if (!c) return toast(item === 'kettle' || item === 'teaLeaves' ? 'Stand beside a burning bonfire to make tea.' : 'Stand beside a bonfire with a kettle of tea to fill it.')
    return item === 'kettle' || item === 'teaLeaves' ? brew(c) : pour(c, item)
  }
  if (!c || !burning(c, serverNow())) return toast(item === 'rawChicken' ? 'Stand beside a burning bonfire to roast it.' : 'Stand beside a burning bonfire to add wood, or stack it at your tent.')
  if (item === 'rawChicken') return send({ t: 'camp', id: c.id, do: 'cook' })
  send({ t: 'feed', id: c.id, n: 1 })
  blip('tap')
}
/** Lights the bonfire before this tent, anybody's, or else the nearest one that does not burn. */
export function light(at?: Camp) {
  const by = fires()
  const c = at ?? by.find((k) => !burning(k, serverNow())) ?? by[0] ?? myCamp()
  if (!c) return toast('Set up your tent first, the bonfire goes in front of it. Or light one at a friend\'s tent.')
  if (far(fireOf(c)) > CAMP.reach + 1) return toast(isMine(c) ? 'Go to your tent to light the bonfire.' : 'Go closer to light the bonfire.')
  if (burning(c, serverNow())) return toast('This bonfire is burning already.')
  if (get().stock.fireStarter < 1) return toast('You need a bonfire starter. Order one in Taxi & food.')
  send({ t: 'camp', id: c.id, do: 'light' })
}

/** Something cosy out of your bag into your own tent. */
export function decorate(item: TentThing) {
  const c = myCamp()
  if (!c || far(c) > CAMP.reach + 1) return toast(c ? 'Go to your tent to put it up there.' : 'Set up your tent first. This goes into it.')
  if (!decoFits(c, item)) return toast(item === 'sleepingBag' ? 'There is a sleeping bag on every mat already.' : 'Your tent has that already.')
  if (get().stock[item] < 1) return
  if (get().stock[item] === 1 && get().hold === item) set({ hold: null })
  send({ t: 'campDeco', id: c.id, item, on: true })
  blip('good')
}

/** Puts a kettle of tea on this fire, or fills the one you have there again. */
export function brew(c: Camp) {
  const { stock } = get()
  if (!burning(c, serverNow())) return toast('Light the bonfire first.')
  if (!c.kettle && !stock.kettle) return toast('You need a kettle. Order one in Taxi & food.')
  if (!stock.teaLeaves && !c.kettle?.cups) return toast('You need tea leaves. Order some in Taxi & food.')
  send({ t: 'camp', id: c.id, do: 'brew' })
}
/** Tea into what you say, or into your mug if you have one, or else a disposable cup. */
export function pour(c: Camp, into?: 'mug' | 'paperCup') {
  const { stock } = get()
  if (!c.kettle?.cups) return toast(c.kettle ? 'The kettle is empty.' : 'There is no kettle at this fire.')
  if (!teaReady(c, serverNow())) return toast('The water is not boiling yet.')
  send({ t: 'pour', id: c.id, into: into ?? (stock.mug ? 'mug' : 'paperCup') })
  blip('pop')
}

// ---- Putting your tent, a chair, a lantern or a bucket somewhere else ----

export const movingIt = () => {
  const { moving, camps, gear } = get()
  return moving ? (moving.kind === 'tent' ? camps : gear).find((x) => x.id === moving.id) : undefined
}
export function startMove(kind: 'tent' | GearKind, id: number) {
  if (held()) return toast('Let go of each other first.')
  if (seat.on) leaveSeat(true)
  set({ moving: { kind, id, turn: 0 }, modal: null, phone: null, hold: null })
  blip('tap')
}
/** Where it would go: right before you, a tent with its door and fire towards you. */
export function moveSpot(): { x: number; z: number; ry: number; ok: boolean } | null {
  const { moving, camps, gear } = get()
  const it = movingIt()
  if (!moving || !it) return null
  const tent = 'size' in it ? it : null
  const far = tent ? TENTS[tent.size].l + 2.9 : 1.1
  const at = { x: me.pos.x + Math.sin(me.ry) * far, z: me.pos.z + Math.cos(me.ry) * far, ry: me.ry + (tent ? Math.PI : 0) + (moving.turn * Math.PI) / 4 }
  const ok = tent ? campFits({ size: tent.size, ...at }, camps.filter((c) => c !== tent), gear) : gearFits((it as Gear).kind, at.x, at.z, camps, gear.filter((g) => g !== it))
  return { ...at, ok }
}
export function turnMove() {
  const { moving } = get()
  if (moving) { set({ moving: { ...moving, turn: (moving.turn + 1) % 8 } }); blip('tap') }
}
export function placeMove() {
  const { moving } = get()
  const at = moveSpot()
  if (!moving || !at) return
  const { ok, ...to } = at
  if (!ok) return toast(moving.kind === 'tent' ? 'No room for the tent here. Try an open spot, off the trail.' : 'No room for it here. Step off the trail, onto the grass.')
  if (moving.kind === 'tent') send({ t: 'campMove', ...to })
  else send({ t: 'gearMove', id: moving.id, ...to })
  set({ moving: null })
  blip('good')
}
/** Puts a chair, a lantern or a bucket on the ground before you, a chair facing the way you look. */
export function setDown(kind: GearKind) {
  const { camps, gear } = get()
  for (const far of [1, 1.4, 0.7, 1.9])
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.7, -1.7]) {
      const [x, z] = [me.pos.x + Math.sin(me.ry + turn) * far, me.pos.z + Math.cos(me.ry + turn) * far]
      if (gearFits(kind, x, z, camps, gear)) return send({ t: 'gear', kind, x, z, ry: me.ry })
    }
  toast('No room for it here. Step off the trail, onto the grass.')
}
/** Who sits on a camping chair. */
export function sitterOn(g: Gear): string | undefined {
  for (const e of ents.values()) if (e.anim === Anim.sit && Math.hypot(e.pos.x - g.x, e.pos.z - g.z) < 0.4) return e.id
}
export function sitChair(g: Gear) {
  if (held()) return toast('Let go of each other first. A camping chair is for one.')
  if (sitterOn(g)) return toast('Someone is sitting there')
  let clash = 0
  take({
    kind: 'bench', walkOff: true, exit: { x: g.x + Math.sin(g.ry) * 0.75, z: g.z + Math.cos(g.ry) * 0.75 },
    at: () => {
      // Folded up under you
      const now = get().gear.find((x) => x.id === g.id)
      if (!now || now.x !== g.x || now.z !== g.z) return null
      // Two who sat down at the same moment: one of them gets up
      const other = sitterOn(g)
      if (!other || other > get().myId) clash = 0
      else if (!clash) clash = performance.now()
      else if (performance.now() - clash > 700) { toast('Someone else is sitting there'); return null }
      return { x: g.x, y: hill(g.x, g.z) + 0.42, z: g.z, ry: g.ry, anim: Anim.sit }
    },
  })
}

/** The tent you asked to come into, and when. */
let asked = { id: 0, at: -1e9 }
export function askIn(c: Camp) {
  if (c.shut) return toast(`${c.name}'s tent is closed.`)
  if (asked.id === c.id && performance.now() - asked.at < 15_000) return toast(`Waiting for ${c.name} to answer.`)
  asked = { id: c.id, at: performance.now() }
  send({ t: 'tentAsk', id: c.id })
}
/** The owner's answer, or a no to somebody who lies there although they may not. */
export function gotIn(id: number, ok: boolean) {
  const c = get().camps.find((x) => x.id === id)
  if (!c) return
  asked = { id: 0, at: -1e9 }
  if (ok) {
    blip('good')
    // This can be here before the camp with your name among its guests
    const yes = mayEnter(c) ? c : { ...c, guests: [...c.guests, { tag: myTag(), name: get().players[get().myId]?.name ?? '' }] }
    if (yes !== c) gotCamp(yes)
    if (far(c) < 6 && !seat.on && !held() && freeBeds(yes).length) sleepIn(yes)
    return toast(`${c.name} lets you in. You can lie down there whenever you like.`)
  }
  if (inside(c)) leaveSeat(true)
  toast(`${c.name} would rather not have company in the tent right now.`)
}

/** The mats in a tent where nobody lies. In a bigger tent the first one is kept for whose tent it is. */
export function freeBeds(c: Camp): number[] {
  return TENTS[c.size].beds.flatMap((_, i) => ((i > 0 || c.size === 1 || isMine(c)) && !sleeperIn(c, i) ? [i] : []))
}
/** Whether anybody lies on this mat, you or somebody else. */
export const onMat = (c: Camp, mat: number) => { const b = bedOf(c, mat); return (inBed() && Math.hypot(me.pos.x - b.x, me.pos.z - b.z) < 0.4) || !!sleeperIn(c, mat) }
function sleeperIn(c: Camp, bed: number): string | undefined {
  const b = bedOf(c, bed)
  for (const e of ents.values()) if (IN_TENT.has(e.anim) && Math.hypot(e.pos.x - b.x, e.pos.z - b.z) < 0.4) return e.id
}
/** Lying in a tent: whether you are asleep, and whether you look at it from inside. */
export const rest = { asleep: false, within: false }
export const inBed = () => seat.on?.kind === 'bed'
export function dozeOff(on: boolean) {
  if (!inBed()) return
  rest.asleep = on
  blip('tap')
}
/** From inside, the view starts out over the mat and towards the back, where the head lies. */
export function lookWithin(on: boolean) {
  const c = get().camps.find(inside)
  if (!c) return
  rest.within = on
  cam.yaw = c.ry
  cam.pitch = on ? 0.4 : 0.25
  blip('tap')
}
/** Whether anybody in this tent is fast asleep. */
export function dozing(c: Camp) {
  for (const e of [me, ...ents.values()]) if (e.anim === Anim.doze && Math.hypot(e.pos.x - c.x, e.pos.z - c.z) < TENTS[c.size].r + 0.6) return true
  return false
}
/** Lies down in a tent until you jump, or the tent is packed up. */
export function sleepIn(c: Camp, mat?: number) {
  if (!mayEnter(c)) return askIn(c)
  if (held()) return toast('Let go of each other first, then lie down side by side.')
  const free = freeBeds(c)
  let bed = mat !== undefined && free.includes(mat) ? mat : free[0]
  if (bed === undefined) return toast('Every place in this tent is taken.')
  let clash = 0
  set({ modal: null, hold: null })
  rest.asleep = rest.within = false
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
      return { x: b.x, y: hill(b.x, b.z) + 0.14, z: b.z, ry: now.ry, anim: rest.asleep ? Anim.doze : Anim.sleep }
    },
  })
}

/** Back at the fest after leaving asleep: on the same mat, or beside the tent when it is taken by now. */
export function wakeIn({ id, bed }: { id: number; bed: number }) {
  const c = get().camps.find((x) => x.id === id)
  if (!c || seat.on || held() || !mayEnter(c)) return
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

/** A fire with less than this left burns low. */
export const CAMP_LOW = 2 * 60_000
let at = 0
/** What has been said already: by camp, for its fire and its chicken as they were then. */
const told = { low: '', out: '', done: '', burnt: '', check: '', tea: '' }
/** Now and then: tells you when your fire burns low, and when your chicken is done. */
export function stepCamps() {
  const real = performance.now()
  if (real - at < 500) return
  at = real
  const now = serverNow()
  // Off the hill, or it is gone meanwhile
  if (get().moving && (me.pos.z < TLANG.z0 || !movingIt() || seat.on)) set({ moving: null })
  const say = (what: keyof typeof told, key: string, text: string) => { if (told[what] !== key) { told[what] = key; blip('ping'); toast(text) } }
  for (const c of get().camps) {
    const fire = `${c.id}:${c.ends}`
    if (isMine(c) && now - c.seen > CAMP.checkMs - 3 * 3600_000) say('check', `${c.id}:${c.seen}`, 'Check on your tent soon. Nobody was there for almost a day, and after a day it is packed up.')
    if (isMine(c) && c.ends) {
      const left = c.ends - now
      if (left > 0 && left < CAMP_LOW) say('low', fire, 'Your bonfire is burning low. Add some wood.')
      // Not for one that was out long before, or that you put out yourself with its menu open
      if (left <= 0 && left > -5000 && get().modal?.k !== 'bonfire') say('out', fire, 'Your bonfire went out.')
    }
    if (c.kettle?.by === myTag() && teaReady(c, now) && far(c) < 60) say('tea', `${c.id}:${c.kettle.at}`, 'Your tea is ready. Fill your mug at the bonfire.')
    if (c.chicken?.by !== myTag()) continue
    const bird = `${c.id}:${c.chicken.at}`
    const how = roastOf(roasted(c, now))
    const what = c.chicken.fish ? 'fish' : 'chicken'
    if (how === 'done') say('done', bird, `Your ${what} is done! Take it off the fire before it burns.`)
    if (how === 'burnt') say('burnt', bird, `Your ${what} is burnt.`)
  }
}
