import { Anim, BUCKET_IDS, CAMP, IN_TENT, type TentThing, decoFits, isTentThing, type Camp, type Gear, type GearKind, type ItemId, PLAYER_R, SPEAKER, PROJECTOR, TENTS, TLANG, bedOf, burning, campFits, campSpot, fireOf, gearFits, teaReady, hill, inTent, roastOf, roasted, isGear, type Cup, type Pot, isCup, isPotGear, isTable, type Table, isCoffeeGear, type CoffeeGear, coffeeReady, readyAt, stepOf, COFFEE, COFFEE_TABLE, POTS, isTent, pileOf, sleepersOf, type isCampItem, type Material, BUILD, SHELTER, canAdd, isBuilt, isMaterial, livable } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { held } from './bench.ts'
import { leaveSeat, seat, take } from './fun.ts'
import { send } from './net.ts'
import { cam, ents, me, serverNow } from './runtime.ts'
import { myPlanted, openPlanted, speakerAt } from './speakers.ts'
import { type State, get, set, toast } from './store.ts'

/** Camping on Sakawrhmuituai Tlang: what the player does there. The rules are in shared/camp.ts, and the server keeps the camps. */
export const myTag = () => get().players[get().myId]?.tag ?? ''
export const isMine = (c: Camp | Gear) => c.by === myTag()
/** For useStore: whether you have a tent of this size, in the bag or standing. One of each is all a player can have. */
export const hasTent = (item: string) => (s: State) => isTent(item) && (s.stock[item] > 0 || s.camps.some((c) => isMine(c) && !c.shelter && TENTS[c.size].item === item))
/** Whether you may lie down in this tent: it is yours, or its owner said yes. */
export const mayEnter = (c: Camp) => livable(c) && (isMine(c) || c.guests.some((g) => g.tag === myTag()))
/** Lying in this tent right now. */
export const inside = (c: Camp) => seat.on?.kind === 'bed' && far(c) < 3
export const myCamp = () => get().camps.find((c) => isMine(c) && !c.shelter)
/** The one you built by hand, or are building, see shared/shelter.ts. */
export const myShelter = () => get().camps.find((c) => isMine(c) && c.shelter)
const far = (p: { x: number; z: number }) => Math.hypot(p.x - me.pos.x, p.z - me.pos.z)
/** Sitting somewhere one can camp, on a chair, a bench or the ground. */
export const sitting = () => me.anim === Anim.sit && seat.on?.kind !== 'craft' && me.pos.z >= TLANG.z0
/** Who sits cannot step closer, so they reach a little further (Rin, 2026-12-27: all of the camp from the chair). Just short of what the server allows. */
export const SAT_REACH = CAMP.reach + 1.3
/** How far a camp is, from its tent, its fire or its firewood, whichever is nearest. */
const toCamp = (c: Camp) => Math.min(far(c), far(fireOf(c)), far(pileOf(c)))
/** Too far from the fire to put anything on it, or to take a cup of tea. Says so. */
export function offFire(c: Camp) {
  if (far(fireOf(c)) <= CAMP.reach + 1.5) return false
  toast('The bonfire is too far away from here. Go a little closer.')
  return true
}
/** The camps whose fire is within reach, the nearest first. */
const fires = () => get().camps.filter((c) => livable(c) && far(fireOf(c)) < (sitting() ? SAT_REACH : CAMP.reach)).sort((a, b) => far(fireOf(a)) - far(fireOf(b)))
const fireBy = () => fires()[0]

export function gotCamp(camp: Camp) {
  const { camps } = get()
  const old = camps.find((c) => c.id === camp.id)
  set({ camps: old ? camps.map((c) => (c === old ? camp : c)) : [...camps, camp] })
  if (camp.shelter) builtOn(camp, old)
  else if (!old && isMine(camp)) { blip('good'); toast('Your camp is up. Tap the tent for firewood, sleeping, moving it and packing up, or light a bonfire in front of it.') }
  if (old && !burning(old, serverNow()) && burning(camp, serverNow()) && far(camp) < 20) blip('fuse')
}
/** Somebody marked a shelter out, added to it, or finished a step of it. */
function builtOn(c: Camp, old?: Camp) {
  const s = c.shelter!
  const was = old?.shelter
  if (!was) { if (isMine(c)) { blip('good'); if (!s.step) toast('Your place is marked out. Bring more bamboo to put up the frame.') } }
  if (far(c) > 20 || (was && s.step === was.step)) return
  if (was) blip(isBuilt(s) ? 'tada' : 'good')
  if (isBuilt(s)) return toast(isMine(c) ? `Your shelter is finished! It stands for ${SHELTER.days} days. Light a bonfire in front of it, or lie down inside.` : `${c.name}'s shelter is finished!`)
  if (s.step && far(c) < 8) toast(`${BUILD[s.step - 1].name}: done. Next: ${BUILD[s.step].name.toLowerCase()}.`)
}
/** Marks out a shelter before you. */
export function markOut() {
  if (myShelter()) return toast('You have a shelter already. Each player can have one at a time.')
  if (me.pos.z < TLANG.z0) return toast('Camping is up on Sakawrhmuituai Tlang and down at the Riverside. The gate is in the park, by the zip line.')
  if (!get().stock.bamboo) return toast('A shelter starts with bamboo. Cut some first.')
  const at = campSpot(SHELTER.size, me.pos.x, me.pos.z, me.ry, get().camps, get().gear)
  if (!at) return toast('No room for a shelter here. Try an open spot on the peak, at the camp site on the way up or by the river.')
  set({ modal: null, hold: null })
  send({ t: 'shelter', x: at.x, z: at.z, ry: at.ry })
}
/** What you carry goes into the step a shelter is at, yours or a friend's. */
export function addTo(c: Camp) {
  if (toCamp(c) > CAMP.reach + 1.3) return toast('Go closer to the shelter.')
  send({ t: 'build', id: c.id })
}
/** Whether you have something with you that this shelter needs now. */
export const canBuild = (c: Camp) => !!c.shelter && !isBuilt(c.shelter) && Object.keys(canAdd(c.shelter, (m) => get().stock[m])).length > 0
export const gotCut = (i: number, up: boolean) => set({ cut: up ? get().cut.filter((k) => k !== i) : [...get().cut, i] })
const useMaterial = (_: Material) => {
  const site = get().camps.filter((c) => c.shelter && !isBuilt(c.shelter) && toCamp(c) < CAMP.reach + 1).sort((a, b) => toCamp(a) - toCamp(b))[0]
  if (site && canBuild(site)) return addTo(site)
  set({ modal: site ? { k: 'tent', id: site.id } : { k: 'shelter' }, phone: null, bag: false })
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
export const gearGone = (ids: number[]) => {
  const { modal, gear } = get()
  set({ gear: gear.filter((g) => !ids.includes(g.id)), ...((modal?.k === 'pot' || modal?.k === 'coffee') && ids.includes(modal.id) && { modal: null }) })
}
export const gotTwig = (i: number, up: boolean) => set({ bare: up ? get().bare.filter((k) => k !== i) : [...get().bare, i] })

type CampItem = typeof isCampItem extends (x: unknown) => x is infer I ? I : never
let last = -1e9
/** The use button with something for camping in the hand. */
export function useCampItem(item: CampItem) {
  const now = performance.now()
  if (now - last < 700) return
  last = now
  if (isMaterial(item)) return useMaterial(item)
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
  // The kettle goes onto a fire that is there, or else onto your coffee table
  if (item === 'coffeeBeans' || (isCoffeeGear(item) && !(item === 'kettle' && (c || !tableNear(isMine))))) {
    const t = tableNear(isMine)
    if (!t) return toast('Stand beside your coffee table. If you have none yet, order one in Taxi & food.')
    if (isCoffeeGear(item)) setOut(t, item)
    return openTable(t.id)
  }
  if (isCup(item)) {
    const t = tableNear((g) => coffeeReady(g.coffee.brew, serverNow()))
    if (t && (!c || !teaReady(c, serverNow()) || far(t) < far(fireOf(c))) && !(potNear() && far(potNear()) < far(t))) return pourCoffee(t, item)
    // Tea that is ready goes first, unless you stand closer to a pot of Zupui
    const pot = potNear()
    if (pot && (!c || !teaReady(c, serverNow()) || far(pot) < far(fireOf(c)))) return mayDrink(pot) ? pourPot(pot, item) : askPot(pot)
  }
  if (item === 'kettle' || item === 'teaLeaves' || item === 'mug' || item === 'paperCup') {
    if (!c) return toast(item === 'kettle' || item === 'teaLeaves' ? 'Stand beside a burning bonfire to make tea.' : 'Stand beside a kettle of tea, a coffee table with fresh coffee or a pot of Zupui to fill it.')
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
  if (sitting() ? toCamp(c) > SAT_REACH : far(fireOf(c)) > CAMP.reach + 1) return toast(isMine(c) ? 'Go to your tent to light the bonfire.' : 'Go closer to light the bonfire.')
  if (burning(c, serverNow())) return toast('This bonfire is burning already.')
  if (get().stock.fireStarter < 1) return toast('You need a bonfire starter. Order one in Taxi & food.')
  send({ t: 'camp', id: c.id, do: 'light' })
}

/** Something cosy out of your bag into your own tent. */
export function decorate(item: TentThing) {
  const c = myCamp()
  if (!c || (sitting() ? toCamp(c) > SAT_REACH : far(c) > CAMP.reach + 1)) return toast(c ? 'Go to your tent to put it up there.' : 'Set up your tent first. This goes into it.')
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
  if (offFire(c)) return
  if (!c.kettle?.cups) return toast(c.kettle ? 'The kettle is empty.' : 'There is no kettle at this fire.')
  if (!teaReady(c, serverNow())) return toast('The water is not boiling yet.')
  send({ t: 'pour', id: c.id, into: into ?? (stock.mug ? 'mug' : 'paperCup') })
  blip('pop')
}

// ---- Zupui: pots of rice beer, see shared/zupui.ts ----

/** Whether you may drink from this pot: it is yours, or its owner said yes. */
export const mayDrink = (g: Pot) => isMine(g) || g.guests.some((x) => x.tag === myTag())
const potNear = () => get().gear.filter(isPotGear).filter((g) => far(g) < (sitting() ? SAT_REACH : CAMP.reach)).sort((a, b) => far(a) - far(b))[0]
export function openPot(id: number) { set({ modal: { k: 'pot', id }, phone: null, bag: false }) }
/** Zupui into what you say, or into your mug if you have one, or else a disposable cup. */
export function pourPot(g: Pot, into?: Cup) {
  const { stock } = get()
  const cup = into ?? (stock.mug ? 'mug' : 'paperCup')
  if (!g.cups) return toast('The pot is empty. Anybody can fill it up again.')
  if (!stock[cup]) return toast('You need a mug or a disposable cup. Order one in Taxi & food.')
  send({ t: 'potPour', id: g.id, into: cup })
  blip('pop')
}
/** The pot you asked to drink from, and when. */
let thirsty = { id: 0, at: -1e9 }
export function askPot(g: Pot) {
  if (thirsty.id === g.id && performance.now() - thirsty.at < 15_000) return toast(`Waiting for ${g.name} to answer.`)
  thirsty = { id: g.id, at: performance.now() }
  send({ t: 'potAsk', id: g.id })
}
/** The owner's answer. */
export function gotDrink(id: number, ok: boolean) {
  const g = get().gear.find((x) => x.id === id)
  if (!g) return
  thirsty = { id: 0, at: -1e9 }
  if (!ok) {
    const { modal } = get()
    if (modal?.k === 'pot' && modal.id === id) set({ modal: null })
    return toast(`${g.name} would rather keep the Zupui for now.`)
  }
  blip('good')
  toast(`${g.name} says cheers! You can drink from this pot whenever you like.`)
  if (far(g) < CAMP.reach + 1 && !get().modal) openPot(id)
}

// ---- Coffee made by hand, see shared/coffee.ts ----

const tableNear = (which: (g: Table) => boolean) => get().gear.filter(isTable).filter((g) => which(g) && far(g) < (sitting() ? SAT_REACH : CAMP.reach)).sort((a, b) => far(a) - far(b))[0] as Table | undefined
export function openTable(id: number) { set({ modal: { k: 'coffee', id }, phone: null, bag: false }) }
/** Gear out of your bag onto your table. */
export function setOut(g: Table, item: CoffeeGear) {
  const { stock, hold } = get()
  if (g.coffee.on.includes(item)) return toast('That is on your table already.')
  if (stock[item] < 1) return
  if (stock[item] === 1 && hold === item) set({ hold: null })
  send({ t: 'coffeeSet', id: g.id, item, on: true })
  blip('tap')
}
/** Coffee into what you say. */
export function pourCoffee(g: Table, into: Cup) {
  if (!coffeeReady(g.coffee.brew, serverNow())) return toast('There is no coffee ready here.')
  if (!get().stock[into]) return toast('You need a mug or a disposable cup. Order one in Taxi & food.')
  send({ t: 'coffeePour', id: g.id, into })
  blip('pop')
}

// ---- Putting your tent, a chair, a lantern, a bucket or a pot somewhere else ----

export const movingIt = () => {
  const { moving, camps, gear } = get()
  return moving ? (moving.kind === 'tent' ? camps : gear).find((x) => x.id === moving.id) : undefined
}
export function startMove(kind: 'tent' | GearKind, id: number) {
  if (held()) return toast('Let go of each other first.')
  // Everything but the chair under you goes somewhere else while you stay seated
  const it = get().gear.find((g) => g.id === id)
  if (seat.on && (!sitting() || (kind === 'campChair' && it && far(it) < 0.4))) leaveSeat(true)
  set({ moving: { kind, id, turn: 0 }, modal: null, phone: null, hold: null })
  blip('tap')
}
/** Where it would go: right before you, a tent with its door and fire towards you. While you sit, it goes where you look: further down is nearer. */
export function moveSpot(): { x: number; z: number; ry: number; ok: boolean } | null {
  const { moving, camps, gear } = get()
  const it = movingIt()
  if (!moving || !it) return null
  const tent = 'size' in it ? it : null
  const sat = sitting()
  const near = tent ? TENTS[tent.size].l + 2.9 : 1.1
  const far = !sat ? near : tent ? Math.max(near - 0.25, Math.min(8.8, near + (0.25 - cam.pitch) * 5)) : Math.max(0.9, Math.min(3.8, 2.6 - cam.pitch * 2))
  const to = sat ? cam.yaw : me.ry
  const at = { x: me.pos.x + Math.sin(to) * far, z: me.pos.z + Math.cos(to) * far, ry: to + (tent || (it as Gear).kind === COFFEE_TABLE ? Math.PI : 0) + (moving.turn * Math.PI) / 4 }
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
  if (!ok && sitting()) return toast('No room for it there. Look at an open spot, off the trail.')
  if (!ok) return toast(moving.kind === 'tent' ? 'No room for the tent here. Try an open spot, off the trail.' : 'No room for it here. Step off the trail, onto the grass.')
  if (moving.kind === 'tent') send({ t: 'campMove', ...to })
  else send({ t: 'gearMove', id: moving.id, ...to })
  set({ moving: null })
  blip('good')
}
/** Puts a chair, a lantern, a bucket, a pot or a table on the ground before you, a chair facing the way you look and a table facing you. */
export function setDown(kind: GearKind) {
  const { camps, gear } = get()
  for (const far of [1, 1.4, 0.7, 1.9])
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.7, -1.7]) {
      const [x, z] = [me.pos.x + Math.sin(me.ry + turn) * far, me.pos.z + Math.cos(me.ry + turn) * far]
      if (gearFits(kind, x, z, camps, gear)) return send({ t: 'gear', kind, x, z, ry: me.ry + (kind === COFFEE_TABLE ? Math.PI : 0) })
    }
  toast('No room for it here. Step off the trail, onto the grass.')
}
/** What you can look after from where you sit, one of each kind: of several, the one you look towards. */
export interface Near { key: string; item: ItemId; label: string; run: () => void }
export function nearSeat(): Near[] {
  if (!sitting() || get().moving) return []
  const { camps, gear } = get()
  const off = (p: { x: number; z: number }) => 1 - Math.cos(Math.atan2(p.x - me.pos.x, p.z - me.pos.z) - cam.yaw)
  const pick = <T,>(all: T[], at: (t: T) => { x: number; z: number }) => all.filter((t) => far(at(t)) < SAT_REACH).sort((a, b) => off(at(a)) - off(at(b)))[0] as T | undefined
  const own = (kind: GearKind) => pick(gear.filter((g) => g.kind === kind && isMine(g)), (g) => g)
  const out: Near[] = []
  for (const tent of camps.filter((c) => isMine(c) && toCamp(c) < SAT_REACH)) out.push({ key: `tent${tent.id}`, item: tent.shelter ? 'bamboo' : TENTS[tent.size].item, label: tent.shelter ? 'Shelter' : 'Tent', run: () => set({ modal: { k: 'tent', id: tent.id } }) })
  const fire = pick(camps.filter((c) => livable(c) && (c.ends || isMine(c) || get().stock.fireStarter)), fireOf)
  if (fire) out.push({ key: `fire${fire.id}`, item: 'fireStarter', label: isMine(fire) ? 'Bonfire' : `${fire.name}'s bonfire`, run: () => set({ modal: { k: 'bonfire', id: fire.id } }) })
  // Both sizes may stand side by side, so all of these
  for (const g of gear.filter(isPotGear).filter((g) => far(g) < SAT_REACH).sort((a, b) => far(a) - far(b)).slice(0, 3)) out.push({ key: `pot${g.id}`, item: g.kind, label: isMine(g) ? `Zupui ${POTS[g.kind].litres} L` : `${g.name}'s Zupui`, run: () => openPot(g.id) })
  const table = pick(gear.filter(isTable).filter((g) => isMine(g) || g.coffee.brew?.cups), (g) => g)
  if (table) out.push({ key: `table${table.id}`, item: COFFEE_TABLE, label: isMine(table) ? 'Coffee' : `${table.name}'s coffee`, run: () => openTable(table.id) })
  const lantern = own('lantern')
  if (lantern) out.push({ key: `lantern${lantern.id}`, item: 'lantern', label: 'Lantern', run: () => startMove('lantern', lantern.id) })
  for (const kind of BUCKET_IDS) {
    const bucket = own(kind)
    if (bucket) out.push({ key: `bucket${bucket.id}`, item: kind, label: kind === 'bucket' ? 'Bucket' : 'Big bucket', run: () => set({ modal: { k: 'bucket', id: bucket.id }, phone: null, bag: false }) })
  }
  for (const [kind, label] of [[SPEAKER.item, 'Speaker'], [PROJECTOR.item, 'Projector']] as const) {
    const s = myPlanted(kind)
    if (!s) continue
    const [x, , z] = speakerAt(s, me.pos.x)
    if (far({ x, z }) < SAT_REACH) out.push({ key: s.id, item: kind, label, run: () => openPlanted(kind, s.id) })
  }
  // The one you sit on goes last, as moving it gets you up
  const chair = own('campChair')
  if (chair) out.push({ key: `chair${chair.id}`, item: 'campChair', label: 'Chair', run: () => startMove('campChair', chair.id) })
  return out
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
  toast(`${c.name} would rather not have company in the ${c.shelter ? 'shelter' : 'tent'} right now.`)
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
/** What you are lying in. */
export const bedKind = () => (get().camps.find(inside)?.shelter ? 'shelter' : 'tent')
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
  if (!livable(c)) return toast('The shelter is not finished yet.')
  if (!mayEnter(c)) return askIn(c)
  if (held()) return toast('Let go of each other first, then lie down side by side.')
  const free = freeBeds(c)
  let bed = mat !== undefined && free.includes(mat) ? mat : free[0]
  if (bed === undefined) return toast(`Every place in this ${c.shelter ? 'shelter' : 'tent'} is taken.`)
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
  if (seat.on) toast(`You are still in ${isMine(c) ? 'your' : `${c.name}'s`} ${c.shelter ? 'shelter' : 'tent'}, right where you fell asleep.`)
}

/** Keeps you from walking through tents, fires and coffee tables. */
export function roundCamps(p: { x: number; z: number }) {
  if (p.z < TLANG.z0) return
  for (const g of get().gear) {
    if (!isTable(g)) continue
    const d = Math.hypot(p.x - g.x, p.z - g.z)
    const out = 0.3 + PLAYER_R
    if (d >= out || d < 0.001) continue
    p.x += ((p.x - g.x) / d) * (out - d)
    p.z += ((p.z - g.z) / d) * (out - d)
  }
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
const told = { low: '', out: '', done: '', burnt: '', check: '', tea: '', old: '', coffee: '' }
/** Now and then: tells you when your fire burns low, and when your chicken is done. */
export function stepCamps() {
  const real = performance.now()
  if (real - at < 500) return
  at = real
  const now = serverNow()
  // Off the hill, or it is gone meanwhile
  if (get().moving && (me.pos.z < TLANG.z0 || !movingIt() || (seat.on && !sitting()))) set({ moving: null })
  const say = (what: keyof typeof told, key: string, text: string) => { if (told[what] !== key) { told[what] = key; blip('ping'); toast(text) } }
  for (const g of get().gear) {
    // Once the water is hot, or the coffee has bloomed, steeped or dripped through, and you are not at the table
    const brew = isTable(g) && isMine(g) ? g.coffee.brew : null
    if (!brew || (brew.cups && brew.cups < COFFEE.cups) || get().modal?.k === 'coffee' || far(g) > 60) continue
    const at = readyAt(brew)
    if (at && now >= at && now - at < 30_000) say('coffee', `${g.id}:${brew.step}:${at}`, stepOf(brew) ? `Your coffee waits for the next step: ${stepOf(brew)!.name.toLowerCase()}.` : 'Your coffee is ready. Pour yourself a cup.')
  }
  for (const c of get().camps) {
    const fire = `${c.id}:${c.ends}`
    const hours = CAMP.checkMs / 3600_000
    if (isMine(c) && !(c.shelter && isBuilt(c.shelter)) && now - c.seen > CAMP.checkMs - 3 * 3600_000) say('check', `${c.id}:${c.seen}`, `Check on your ${c.shelter ? 'unfinished shelter' : 'tent'} soon. After ${hours} hours without you it is packed up.`)
    if (isMine(c) && c.shelter?.until && c.shelter.until - now < 24 * 3600_000) say('old', `${c.id}`, 'Your shelter is on its last day. Soon it will fall apart.')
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
