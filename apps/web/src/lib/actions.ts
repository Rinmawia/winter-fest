import { isCoffeeGear, WORKOUT, poseBits, isMaterial, isCargo, isFloaty, KITE, isPot, isRiceBeer, isFlower, isTentThing, KISS_MS, LYING, RESTING, PROJECTOR, SPEAKER, SPEAKER_WHERE, sleepersOf, RUAI_PLATE, ARENA, Anim, PRO_CAMERA, PAID_EMOTES, type PaidEmote, emoteKey, BLASTERS, DANCES, FIREWORK, MELEE, type Loadout, cleanLoadout, isDisabledItem, isMelee, isWeapon, kitOf, magOf, setArenaMap, ITEMS, type ServerMsg, TEAMS, SIDE_NAMES, TICKETS, WAR, type War, inArena, hill, inWorld, teamOf, type ItemId, PhoneBit, RIDES, solidAt, PLANTED, type StockItem, isFood, isCampItem, isRiverItem, isRod, isKayak, SMOKES } from '@winter-fest/shared'
import type { Close } from '@winter-fest/shared'
import { useCampItem } from './camp.ts'
import { flyKite, kiteHint } from './kite.ts'
import { tipsy } from './tipsy.ts'
/** A fountain cracker or bomb: set down, not aimed. */
export const isPlanted = (i: ItemId | null): i is StockItem => !!i && (PLANTED as string[]).includes(i)
import * as THREE from 'three'
import { blip } from './audio.ts'
import { seat } from './fun.ts'
import { hasPassenger, isPassenger, mustRide, noWheelsAt } from './jobs.ts'
import { send, sendShot } from './net.ts'
import { STANDS, myFloaty, myStood, useRiverItem } from './river.ts'
import { myPlanted, openPlanted, plantMine } from './speakers.ts'
import { type Ent, balls, cam, emote, ents, marks, me, ride } from './runtime.ts'
import { sky } from './sky.ts'
import { announce, get, set, toast } from './store.ts'
import { saveLocal } from './cookies.ts'

export const EMOTES = [
  { label: 'Wave', code: Anim.wave }, { label: 'Cheer', code: Anim.cheer }, { label: 'Sit', code: Anim.sit }, { label: 'Lie down', code: Anim.lie }, { label: 'Sorry', code: Anim.sorry }, { label: 'Dance', code: Anim.dance },
  { label: 'Shuffle', code: Anim.shuffle }, { label: 'Robot', code: Anim.robot }, { label: 'Disco', code: Anim.disco }, { label: 'Bounce', code: Anim.bounce }, { label: 'Salsa', code: Anim.salsa }, { label: 'Twirl', code: Anim.twirl },
]
/** The free emotes, then the bought ones. */
export const EMOTE_CODES: Record<PaidEmote, number> = { otb: Anim.otb, floss: Anim.floss, pony: Anim.pony, airGuitar: Anim.airGuitar }
/** Lalruanga's own three, which come with the skin and only while it is on. */
export const MAGIC_EMOTES = [{ label: 'Float', code: Anim.float }, { label: 'Conjure', code: Anim.conjure, ms: 5000 }, { label: 'Blow the horn', code: Anim.horn, ms: 4200 }]
export const myEmotes = (owned: readonly string[], legend?: string): { label: string; code: number; ms?: number }[] => [...(legend === 'lalruanga' ? MAGIC_EMOTES : []), ...EMOTES, ...(Object.keys(PAID_EMOTES) as PaidEmote[]).filter((e) => owned.includes(emoteKey(e))).map((e) => ({ label: PAID_EMOTES[e].name, code: EMOTE_CODES[e] }))]
/** The buttons while dancing with someone. Spin and dip are short, the rest go on until the next move. */
export const DANCE_MOVES = [
  { label: 'Sway', code: Anim.duet }, { label: 'Spin', code: Anim.twirl, ms: 1600 }, { label: 'Dip', code: Anim.dip, ms: 2200 },
  { label: 'Salsa', code: Anim.salsa }, { label: 'Disco', code: Anim.disco }, { label: 'Bounce', code: Anim.bounce }, { label: 'Shuffle', code: Anim.shuffle },
]
/** The person whose hand you hold, if any. */
export function handPartner() {
  const s = get()
  const l = s.links.find((x) => x.kind === 'hands' && (x.leader === s.myId || x.follower === s.myId))
  return l ? (l.leader === s.myId ? l.follower : l.leader) : null
}
/** Whoever you hold hands with or carry, or who carries you: they come along on rides and into the booth. */
export function linkPartner() {
  const s = get()
  const l = s.links.find((x) => x.kind !== 'dance' && x.kind !== 'ride' && (x.leader === s.myId || x.follower === s.myId))
  return l ? (l.leader === s.myId ? l.follower : l.leader) : null
}
/** Ask them for a kiss or a hug. It only happens if they say yes. */
export function askKiss(how: Close = 'kiss') {
  const to = handPartner()
  if (!to) return
  send({ t: 'kiss', to, how })
  toast(`Asked ${get().players[to]?.name ?? 'them'} for a ${how}`)
}
export function playEmote(code: number, ms = 4000) {
  if (get().spelled[get().myId]) return
  hopOff()
  if (code === Anim.lie) roomToLie()
  emote.code = code
  emote.until = code === Anim.sit || code === Anim.lie || code === Anim.sorry || code === Anim.float || DANCES.includes(code) ? Infinity : performance.now() + ms
}
/** Turns you round if a wall or a stall is where your head would go. */
function roomToLie() {
  const clear = (ry: number) => [0.8, 1.6].every((d) => !solidAt(me.pos.x - Math.sin(ry) * d, me.pos.y + 0.5, me.pos.z - Math.cos(ry) * d))
  me.ry += [0, Math.PI / 2, -Math.PI / 2, Math.PI].find((turn) => clear(me.ry + turn)) ?? 0
}
/** Who kisses or hugs whom, and until when (local ms). */
const kisses = new Map<string, { to: string; until: number; how: Close }>()
export function kissing(a: string, b: string, how: Close) {
  const until = performance.now() + KISS_MS
  kisses.set(a, { to: b, until, how })
  kisses.set(b, { to: a, until, how })
}
/** What these two are in the middle of, a kiss or a hug. */
export function closeNow(a: string, b: string): Close | null {
  const k = kisses.get(a)
  return k && k.to === b && performance.now() < k.until ? k.how : null
}
/** The kiss or hug you are in right now, with whoever holds your hand. */
export const inKiss = () => { const o = handPartner(); return o ? closeNow(get().myId, o) : null }
/** Rest your head on them, or not any more. Nobody has to say yes to that. */
export function leanOn(on: boolean) { if (handPartner()) send({ t: 'lean', on }) }
/** Ends your kiss or hug before its time, for both of you and everyone who looks on. */
export function endKiss() {
  if (inKiss()) send({ t: 'kissEnd' })
  kissOver(get().myId, handPartner() ?? '')
}
export function kissOver(a: string, b: string) {
  const mine = closeNow(a, b) && (a === get().myId || b === get().myId)
  if (kisses.get(a)?.to === b) kisses.delete(a)
  if (kisses.get(b)?.to === a) kisses.delete(b)
  if (mine) goBack?.()
}
/** Puts you back to what you did before a kiss or a hug standing up. */
let goBack: (() => void) | null = null
/** Your own kiss or hug. Sitting, lying or on a ride you stay as you are, see Players.tsx; standing, you go back afterwards to what you did before. */
export function kiss(how: Close) {
  const code = how === 'hug' ? Anim.hug : Anim.kiss
  if (seat.on || RESTING.has(me.anim)) return
  // One kiss after another: what counts is what you did before the first
  goBack?.()
  const before = { ...emote }
  const wheels = ride.on
  const hold = get().hold
  playEmote(code, KISS_MS)
  const { until } = emote
  const back = goBack = () => {
    if (goBack === back) goBack = null
    clearTimeout(timer)
    // Moving, letting go or another emote ended it already
    if (emote.code !== code || emote.until !== until || seat.on) return
    emote.until = 0
    if (before.until === Infinity) Object.assign(emote, before)
    if (wheels && get().hold === hold) ride.on = true
  }
  const timer = setTimeout(back, KISS_MS)
}
/** Lying down, one arm goes up to a star. Everyone sees it, and the two of a pair each do it on their own. */
export const pointing = { on: false }
/** Sitting or lying on the ground, the body stays as it is while you look around. With this on it turns with the camera. */
export const turning = { on: false }
/** Whether you sit or lie on the ground by an emote and may turn yourself. In a pair, whoever leads turns both. */
export const canTurn = () => performance.now() < emote.until && (emote.code === Anim.sit || emote.code === Anim.lie) && !seat.on && !me.pose.aboard && !ride.on && !get().fly && !get().links.some((l) => l.follower === get().myId)
/**
 * Holds a selfie pose until another is picked, the same one is tapped again, or the camera closes. It is not an emote:
 * it only takes the free hand and the head, so you can go on walking, sitting, lying, riding or dancing.
 */
export function strikePose(code: number | null) {
  const next = code === get().pose ? null : code
  set({ pose: next })
  if (!next) return
  pointing.on = false
  if (me.pose.cradle) toast('Your free hand is holding your little friend. You can pose once you put them down.')
  else if (WORKOUT.has(me.anim)) toast('Both hands are busy here. You can pose when you are done.')
  else if (inKiss()) toast('Your pose comes back after this.')
}
export function hopOff() {
  // Not with somebody on the back seat
  if (hasPassenger()) return
  ride.on = false
  ride.v = 0
}

/** Hand position and flash as one number, see PhoneBit. */
const phoneState = (s: ReturnType<typeof get>) =>
  (!s.phone || s.phone === 'booth' || s.kiteCam ? PhoneBit.away : s.phone !== 'camera' ? PhoneBit.look : s.selfie ? PhoneBit.selfie : PhoneBit.shoot) + (s.light ? PhoneBit.light : 0) + (s.kite ? PhoneBit.kite + s.reel * PhoneBit.reel : 0) + (s.hold === KITE ? s.kiteNo * PhoneBit.kiteNo : 0) + (s.phone === 'camera' && (s.selfie || s.kiteCam) ? poseBits(s.pose) : 0)
/** Tells everyone, and our own avatar, what is in our hands. */
export function syncHands(force = false) {
  const s = get()
  const mine = s.players[s.myId]
  if (!mine) return
  const phone = phoneState(s)
  if (!force && mine.hold === s.hold && mine.phone === phone) return
  set({ players: { ...s.players, [s.myId]: { ...mine, hold: s.hold, phone } } })
  send({ t: 'hold', item: s.hold, phone })
}

/** Hands on the bars, or round the rider: nothing else goes into them until the trip is over. */
function seated() {
  if (hasPassenger()) toast('Drop off your passenger first.')
  else if (!isPassenger()) return false
  return true
}
/** Something from the bag into the hand, or back. Weapons come from the loadout instead, see armWith. */
export function equip(item: ItemId | null) {
  // Frogs, rats, rocks and trees have no hands
  if (get().spelled[get().myId]) return
  if (seated()) return
  // It stands somewhere already, so there is none to hold
  if ((item === SPEAKER.item || item === PROJECTOR.item) && myPlanted(item)) return openPlanted(item, 'mine')
  if (item && isDisabledItem(item)) return
  if (item && isWeapon(item)) return armWith(MELEE[item] ? 'secondary' : 'primary')
  if (item && item !== get().hold && myStood()?.rod === item) return toast(STANDS)
  hopOff()
  const next = get().hold === item ? null : item
  set({ hold: next, scope: false, armed: false, reload: null })
  if (next === 'firework') {
    // Fireworks go up: the view tips back to the sky, and can be aimed anywhere from there
    cam.pitch = -0.8
    const n = get().stock.firework
    toast(`${n} firework${n === 1 ? '' : 's'}. Aim and fire to light one.`)
  }
  if (next === KITE) kiteHint()
  if (next === SPEAKER.item || next === PROJECTOR.item) toast(`${matchMedia('(pointer: coarse)').matches ? 'Tap the item button' : 'Press F'} to plant your ${next} in ${SPEAKER_WHERE}.`)
  if (next && isPlanted(next)) {
    const n = get().stock[next]
    toast(`${n} ${ITEMS[next].name.toLowerCase()}${n === 1 ? '' : 's'}. ${matchMedia('(pointer: coarse)').matches ? 'Tap the item button' : 'Press F'} to set one down, then step back.`)
  }
  if (next === 'scoopNet') toast(`${matchMedia('(pointer: coarse)').matches ? 'Tap the item button' : 'Press F'} to scoop, in the shallow water of the Riverside.`)
  if (next && (isRod(next) || isKayak(next) || isFloaty(next))) toast(`${matchMedia('(pointer: coarse)').matches ? 'Tap the item button' : 'Press F'} ${isRod(next) ? 'to cast, at the water of the Riverside.' : 'to put it in, at the deep water of the Riverside.'}`)
  if (next && isCampItem(next)) {
    const press = matchMedia('(pointer: coarse)').matches ? 'Tap the item button' : 'Press F'
    toast(sleepersOf(next) ? `${press} to set up your tent, anywhere on the peak of Sakawrhmuituai Tlang, at the camp site on the way up, or down at the Riverside.` : isMaterial(next) ? `${press} to build a shelter with it, on the hill or by the river.` : next === 'fireStarter' ? `${press} to light the bonfire in front of a tent, yours or anybody\'s.` : next === 'rawChicken' ? `${press} beside a burning bonfire to roast it.` : next === 'kettle' || next === 'teaLeaves' ? `${press} beside a burning bonfire to make tea.` : next === 'mug' || next === 'paperCup' ? `${press} beside a kettle of tea, a coffee table or a pot of Zupui to fill it.` : next === 'coffeeTable' ? `${press} to set it down beside your tent, on the hill or by the river.` : isCoffeeGear(next) ? `${press} beside your coffee table to put it there.` : next === 'coffeeBeans' ? `${press} beside your coffee table to make coffee.` : isPot(next) ? `${press} to set it down beside your tent, on the hill or by the river.` : isTentThing(next) ? `${press} beside your own tent to put it up.` : next === 'campChair' ? `${press} to set it down on the hill, then sit on it.` : next === 'lantern' ? `It lights your way. ${press} to stand it on the ground up on the hill.` : `${press} beside a burning bonfire to add wood.`)
  }
  blip('tap')
}

/** The loadout, with anything not owned swapped for the free choice. */
export const myLoadout = (s = get()) => cleanLoadout(s.loadout, s.owned)
/** Arm mode: the primary gun or the melee weapon in hand. */
export function armWith(slot: 'primary' | 'secondary') {
  if (seated()) return
  const l = myLoadout()
  const s = get()
  hopOff()
  emote.until = 0
  set({ armed: true, slot, hold: l[slot], scope: false, reload: s.reload?.item === l[slot] ? s.reload : null, phone: s.phone === 'camera' ? null : s.phone })
  blip('tap')
}
/** Between arm mode and regular mode: X, or the arm button. */
export function toggleArms() {
  const s = get()
  if (s.spelled[s.myId]) return
  if (s.armed) {
    set({ armed: false, hold: null, scope: false, reload: null })
    blip('tap')
    return toast('Regular mode')
  }
  armWith(s.slot)
  toast(`Arm mode: ${ITEMS[get().hold!].name}`)
}
export function setLoadout(p: Partial<Loadout>) {
  const before = myLoadout()
  const l = cleanLoadout({ ...before, ...p }, get().owned)
  set({ loadout: l })
  saveLocal('loadout', l)
  if (kitOf(l) !== kitOf(before)) send({ t: 'kit', kit: kitOf(l) })
  // A new magazine size starts full
  if (l.mag !== before.mag || l.primary !== before.primary) set({ ammo: {}, reload: null })
  if (get().armed) set({ hold: l[get().slot] })
}
/** Shots left in this gun's magazine. */
export const ammoLeft = (item: ItemId, s = get()) => {
  const g = BLASTERS[item]
  return g ? (s.ammo[item] ?? magOf(g, myLoadout(s).mag)) : 0
}
export const magFull = (item: ItemId, s = get()) => { const g = BLASTERS[item]; return g ? magOf(g, myLoadout(s).mag) : 0 }
/** A fresh magazine: R, the reload button, or by itself when the last shot is gone. */
export function reload() {
  const s = get()
  const item = s.hold
  const g = item && BLASTERS[item]
  if (!g || !s.armed || s.reload || ammoLeft(item) >= magFull(item)) return
  const at = performance.now()
  set({ reload: { item, at, until: at + g.reload }, scope: false })
  me.pose.reloadAt = at
  me.pose.reloadUntil = at + g.reload
  send({ t: 'reload', ms: g.reload })
  blip('reload')
  setTimeout(() => {
    const r = get().reload
    if (r?.item !== item || r.at !== at) return
    set({ reload: null, ammo: { ...get().ammo, [item]: magFull(item) } })
    blip('mark')
  }, g.reload)
}
/** Every magazine full again: a new round. */
export const refill = () => set({ ammo: {}, reload: null })
export function toggleLight() {
  const light = !get().light
  set({ light })
  blip('tap')
  if (light && !get().phone) toast(get().zone === 'river' && sky.dark > 0.3 ? 'Your torch is on. It lights the way ahead, also with something else in your hand.' : 'Flash is on. Wave to light up the crowd.')
}
/** The concert wave: flash on, phone up. */
export function waveLight() {
  set({ light: true })
  playEmote(Anim.wave, 12000)
}

/** Offer an item to someone nearby. It leaves the bag once they say yes. */
export function give(to: string, item: ItemId) {
  send({ t: 'give', to, item })
  toast(`Offered your ${ITEMS[item].name.toLowerCase()} to ${get().players[to]?.name}`)
}

/** Blaster up: the camera moves over the shoulder, the avatar faces the crosshair, and holding fires. */
export const aiming = () => {
  const s = get()
  return (isWeapon(s.hold) || s.hold === 'firework') && !s.phone && !s.drone && !s.editing && !s.modal && s.phase === 'play' && !s.links.some((l) => l.follower === s.myId && l.kind !== 'carry')
}
/** The gun in hand, if any. */
export const gunNow = () => { const h = get().hold; return h ? BLASTERS[h] : undefined }
export const scoped = () => get().scope && aiming() && (gunNow()?.scope ?? 0) > 0
/** Playing a match right now. Bag and emotes step aside for it. */
export const inMatch = (s = get()) => s.war.phase === 'play' && teamOf(s.war, s.myId) >= 0
/** Splatted this round, and watching a teammate until the next one. */
export const isOut = (s = get()) => inMatch(s) && s.war.out.includes(s.myId)
/** In a match, standing, and the round is on: the trigger works. */
export const canFight = (s = get()) => inMatch(s) && s.war.stage === 'fight' && !s.war.out.includes(s.myId)
export function toggleScope() {
  if (!aiming()) return
  const gun = gunNow()
  if (!gun) return
  if (!gun.scope) {
    toast('This gun has no scope. Paid guns in the store have one.')
    return set({ scope: false })
  }
  cam.zoom = Math.max(1.5, Math.min(gun.scope, cam.zoom))
  set((s) => ({ scope: !s.scope }))
  blip('tap')
}
/** Primary to secondary and back: Q, or the swap button. Out of arm mode it arms you first. */
export function nextGun() {
  const s = get()
  if (!s.armed) return armWith(s.slot)
  armWith(s.slot === 'primary' ? 'secondary' : 'primary')
  toast(ITEMS[get().hold!].name)
}
export const GEL_GRAVITY = 7
const AIM_RANGE = 60
const ray = new THREE.Vector3()
/** What the crosshair is on: the first player or solid thing along the middle of the view. */
export function target(camera: THREE.Camera): THREE.Vector3 {
  camera.getWorldDirection(ray)
  const p = camera.position.clone()
  // Start level with the avatar, so nothing between it and the camera counts
  let d = Math.max(0.5, (me.pos.x - p.x) * ray.x + (me.pos.z - p.z) * ray.z)
  p.addScaledVector(ray, d)
  for (; d < AIM_RANGE; d += 0.25) {
    if (solidAt(p.x, p.y, p.z)) break
    let hit = false
    for (const e of ents.values()) if (touches(p, e.pos)) hit = true
    if (hit) break
    p.addScaledVector(ray, 0.25)
  }
  return p
}
/** Is this point inside a player standing at `feet`? */
export const touches = (p: THREE.Vector3, feet: THREE.Vector3) => Math.hypot(feet.x - p.x, feet.z - p.z) < 0.48 && p.y > feet.y && p.y < feet.y + 1.95

/** Where your gel balls leave from: the gun's muzzle, near enough, wherever the arms point it. */
export function muzzle(out = new THREE.Vector3()) {
  const fx = Math.sin(me.ry)
  const fz = Math.cos(me.ry)
  return out.set(me.pos.x + fx * 0.95 - fz * 0.3, me.pos.y + 1.32 + Math.sin(me.pose.aim) * 0.7, me.pos.z + fz * 0.95 + fx * 0.3)
}
let lastShot = 0
/** One gel ball from the muzzle to the crosshair. Called every frame while the trigger is held. */
export function fire(camera: THREE.Camera) {
  const now = performance.now()
  const item = get().hold!
  if (item === 'firework') return launchFirework(camera)
  if (isMelee(item)) return swing()
  const gun = BLASTERS[item]
  if (!gun || now - lastShot < gun.every || now < get().outUntil) return
  // In a match, only while the round is on and you are still standing
  if (inMatch() && !canFight()) return
  if (get().reload) return
  const left = ammoLeft(item)
  if (left <= 0) {
    // Dry: a click, and a fresh magazine on its way
    if (now - lastShot > 300) { lastShot = now; blip('tick'); reload() }
    return
  }
  lastShot = now
  set({ ammo: { ...get().ammo, [item]: left - 1 } })
  if (left <= 1) setTimeout(reload, 240)
  const kit = myLoadout()
  const p = muzzle()
  const to = target(camera).sub(p)
  const time = Math.max(0.02, to.length() / gun.speed)
  // The scope is for long shots, so it holds steadier
  const loose = gun.loose * (scoped() ? 0.3 : kit.laser ? 0.6 : 1)
  const spread = () => (Math.random() - 0.5) * loose
  to.divideScalar(time)
  // Lift that cancels the drop on the way there
  to.y += (GEL_GRAVITY * time) / 2
  for (let i = 0; i < gun.balls; i++) {
    // Snipers are fast enough to land almost at once
    const v = to.clone().add(new THREE.Vector3(spread(), spread(), spread())).clampLength(0, Math.max(39, gun.speed * 1.1))
    balls.push({ p: p.clone(), v, born: now + i, mine: true, gel: item, by: '', from: me.id })
    sendShot(p, v, item)
  }
  me.pose.shot = now
  blip(kit.suppressor ? 'hush' : 'gel')
}

let lastSwing = 0
/** A melee swing at whoever is right in front, within reach. In a match a foe takes the hit. */
function swing() {
  const item = get().hold!
  const m = MELEE[item]!
  const now = performance.now()
  if (now - lastSwing < m.every || now < get().outUntil) return
  if (inMatch() && !canFight()) return
  lastSwing = now
  me.pose.kick = now
  const fx = Math.sin(me.ry)
  const fz = Math.cos(me.ry)
  let best: Ent | null = null
  let bd = Infinity
  for (const e of ents.values()) {
    if (e.id === me.id) continue
    const dx = e.pos.x - me.pos.x
    const dz = e.pos.z - me.pos.z
    const d = Math.hypot(dx, dz)
    if (d > m.range || Math.abs(e.pos.y - me.pos.y) > 1.6 || (dx * fx + dz * fz) / (d || 1) < 0.4) continue
    if (inMatch() && !foes(me.id, e.id)) continue
    if (d < bd) { bd = d; best = e }
  }
  send(best && inMatch() ? { t: 'swing', to: best.id } : { t: 'swing' })
  blip('swoosh')
  if (best) {
    best.pose.hit = now
    marks.hit = now
    setTimeout(() => blip('bonk'), 80)
  }
}

let lastFw = 0
/** Lights a firework where the crosshair points. It flies a little way, then bursts. */
function launchFirework(camera: THREE.Camera) {
  const now = performance.now()
  if (now - lastFw < 800 || inMatch()) return
  if (get().stock.firework < 1) {
    set({ hold: null })
    return toast('No fireworks left. Buy more at the store, or find them around the fest.')
  }
  lastFw = now
  const f = new THREE.Vector3(Math.sin(me.ry), 0, Math.cos(me.ry))
  const p = me.pos.clone().addScaledVector(f, 0.7).setY(me.pos.y + 1.5)
  const v = target(camera).sub(p).normalize().multiplyScalar(FIREWORK.speed)
  send({ t: 'firework', p: [p.x, p.y, p.z], v: [v.x, v.y, v.z] })
  me.pose.kick = now
  blip('fuse')
}
let lastPlant = 0
/** Sets a fountain cracker or a bomb down just in front of the feet. The server lights it for everyone. */
function plant(item: StockItem) {
  const now = performance.now()
  if (now - lastPlant < 1200) return
  if (inMatch()) return toast('Not during a match.')
  if (get().stock[item] < 1) {
    set({ hold: null })
    return toast(`No ${ITEMS[item].name.toLowerCase()}s left. Buy more at the store, or find them around the fest.`)
  }
  lastPlant = now
  const f = new THREE.Vector3(Math.sin(me.ry), 0, Math.cos(me.ry))
  const p = me.pos.clone().addScaledVector(f, 0.9)
  send({ t: 'plant', item, p: [p.x, me.pos.y, p.z] })
  me.pose.kick = now
  blip('fuse')
  if (item === 'bomb') toast('Fuse lit. Run!')
}
function throwSnowball() {
  const now = performance.now()
  if (now - lastShot < 450) return
  lastShot = now
  const f = new THREE.Vector3(Math.sin(me.ry), 0, Math.cos(me.ry))
  const p = me.pos.clone().addScaledVector(f, 0.5).setY(me.pos.y + 1.45)
  const v = f.multiplyScalar(16).setY(3)
  balls.push({ p, v, born: now, mine: true, gel: null, by: '', from: me.id })
  me.pose.kick = now
  sendShot(p, v, null)
  blip('jump')
}
let lastBite = -1e9
export function useHeld() {
  const item = get().hold
  if (!item || isDisabledItem(item) || get().spelled[get().myId]) return
  // The blaster has a trigger instead, see input.fire
  if (isWeapon(item) || item === 'firework') return
  if (item === 'snowball') return throwSnowball()
  if (item === KITE) return flyKite()
  if (myFloaty() && (RIDES[item] || isPlanted(item) || isCampItem(item) || (isRiverItem(item) && !isRod(item)))) return toast(isCargo(item) ? 'Put it into a slot: tap On board.' : 'Not on a floaty. Get off first.')
  if (isPlanted(item)) return plant(item)
  if (isCampItem(item)) return useCampItem(item)
  if (isRiverItem(item)) return useRiverItem(item)
  if (item === RUAI_PLATE) return eatRuai()
  // Thingpui Dawr food: one bite or sip uses it up, so not while the last one is still going down
  if (isFood(item)) {
    if (SMOKES.includes(item) && get().zone === 'pit') return toast('🚭 No smoking zone. Step out of the pit to smoke.')
    if (performance.now() < lastBite + 2400) return
    lastBite = performance.now()
    playEmote(Anim.sip, item === 'zozial' ? 3600 : 2400)
    if (isRiceBeer(item)) tipsy()
    return send({ t: 'eat', item })
  }
  if (RIDES[item]) {
    if (seated()) return
    if (get().links.some((l) => l.follower === get().myId)) return
    if (!ride.on && noWheelsAt(me.pos.z)) return toast('This is a No Vehicle Zone. Go on foot here.')
    ride.on = !ride.on
    ride.v = 0
    emote.until = 0
    return blip(ride.on ? 'good' : 'tap')
  }
  // Each thing is used the way it is meant to be: the guitar is played, food goes to the mouth, a gift is held out
  if (item === 'guitar') return playEmote(Anim.strum, 6000)
  if (item === PRO_CAMERA) return set({ phone: 'camera' })
  if (item === SPEAKER.item || item === PROJECTOR.item) return plantMine(item)
  // Held out to whoever stands in front
  if (isFlower(item)) return playEmote(Anim.offer, 3200)
  const USE: Partial<Record<ItemId, number>> = { cocoa: Anim.sip, popcorn: Anim.sip, cottonCandy: Anim.sip, pinwheel: Anim.sip, foamHand: Anim.cheer, plush: Anim.hug, gift: Anim.offer, thleng: Anim.offer }
  playEmote(USE[item] ?? Anim.wave, 2400)
}
/** One dish off your Krismas Ruai plate. Sitting at a table you eat anyway, see Avatar.tsx. */
function eatRuai() {
  if (performance.now() < lastBite + 1800) return
  lastBite = performance.now()
  if (me.anim !== Anim.sit && !LYING.has(me.anim)) playEmote(Anim.sip, 1800)
  send({ t: 'ruai', do: 'eat' })
}
export function follow(id: string | null) {
  set({ following: id, modal: null })
  if (id) toast(`Following ${get().players[id]?.name}. Move to stop.`)
}
export function letGo() {
  send({ t: 'unlink' })
}

/** Are these two against each other in a match? */
export const foes = (a: string, b: string) => {
  const { war } = get()
  const x = teamOf(war, a)
  const y = teamOf(war, b)
  return war.phase === 'play' && x >= 0 && y >= 0 && x !== y && !war.out.includes(a) && !war.out.includes(b)
}

/** Where a team starts, facing the other one. */
function toBase(team: number) {
  const t = TEAMS[team]
  me.pos.set(t.x, 0, ARENA.z0 + 5 + Math.random() * (ARENA.z1 - ARENA.z0 - 10))
  me.ry = t.x < 0 ? Math.PI / 2 : -Math.PI / 2
  cam.yaw = me.ry + Math.PI
  cam.pitch = 0.12
}
/** Nobody stays behind in the arena without a match. */
export function backInside() {
  if (inArena(me.pos.z) && teamOf(get().war, me.id) < 0) leaveArena()
}
function leaveArena() {
  me.pos.set(TICKETS.x - 2 + Math.random() * 4, 0, TICKETS.z - 4)
  me.ry = Math.PI
  set({ outUntil: 0, scope: false })
}
export function warNews(war: War) {
  const was = get().war
  const team = teamOf(war, me.id)
  const before = teamOf(was, me.id)
  set({ war })
  if (war.phase === 'play' || war.phase === 'over') setArenaMap(war.map)
  // A new round, or the first: everybody back to their base at full health
  if (war.phase === 'play' && team >= 0 && (before < 0 || was.phase !== 'play' || was.round !== war.round || was.n !== war.n)) {
    const first = before < 0 || was.phase !== 'play' || was.n !== war.n
    hopOff()
    set({ health: WAR.health, outUntil: 0, scope: false, ammo: {}, reload: null })
    toBase(team)
    if (first) {
      follow(null)
      set({ modal: null, phone: null, bag: false, editing: false, emotes: false })
      refill()
      armWith('primary')
      announce(`You are on ${SIDE_NAMES[team]}. First team to ${WAR.rounds} rounds wins.`)
    }
    blip('good')
  } else if (before >= 0 && team < 0) {
    backInside()
    if (document.pointerLockElement) document.exitPointerLock()
  }
  if (war.phase === 'play' && war.stage === 'end' && was.stage !== 'end' && team >= 0) blip(war.roundWin === team ? 'good' : war.roundWin < 0 ? 'tap' : 'bad')
  if (war.phase === 'over' && was.phase === 'play' && team >= 0) {
    blip(war.roundWin === team ? 'good' : 'bad')
    if (document.pointerLockElement) document.exitPointerLock()
    // Straight back to the fest: out of the arena, weapons away, the result card shows there
    hopOff()
    follow(null)
    set({ armed: false, hold: null, scope: false, reload: null, health: WAR.health })
    leaveArena()
    cam.yaw = me.ry + Math.PI
    cam.pitch = 0.12
  }
}
export function fought(m: Extract<ServerMsg, { t: 'warHit' }>) {
  const down = m.left <= 0
  if (m.to !== me.id) {
    marks.hit = performance.now()
    if (down) blip('good')
    return
  }
  set({ health: m.left })
  if (!down) return
  // Out until the next round: the camera follows a teammate
  blip('bad')
  set({ scope: false })
}

/** The nearest spot to (x, z) where someone can stand: in the fest, outside the arena, not inside anything. */
export function standSpot(x: number, z: number): { x: number; z: number } | null {
  const ok = (a: number, b: number) => inWorld(a, b) && !inArena(b) && !solidAt(a, hill(a, b) + 0.6, b)
  if (ok(x, z)) return { x, z }
  for (let r = 1; r <= 8; r++) for (let i = 0; i < 16; i++) {
    const a = x + Math.cos((i / 16) * Math.PI * 2) * r
    const b = z + Math.sin((i / 16) * Math.PI * 2) * r
    if (ok(a, b)) return { x: a, z: b }
  }
  return null
}
/** Next to someone who is here, a step in front of them. Not while you are in a match. */
export function teleportToPlayer(id: string) {
  const s = get()
  const e = ents.get(id)
  const name = s.players[id]?.name ?? 'them'
  if (!e) return toast(`${name} is not here right now.`)
  if (mustRide()) return
  if (teamOf(s.war, s.myId) >= 0) return toast('You are in a match. Finish it first.')
  if (teamOf(s.war, id) >= 0) return toast(`${name} is in a Gel Blaster match.`)
  const spot = standSpot(e.pos.x + Math.sin(e.ry) * 1.3, e.pos.z + Math.cos(e.ry) * 1.3)
  if (!spot) return toast(`Could not find a spot next to ${name}.`)
  hopOff()
  follow(null)
  me.pos.set(spot.x, hill(spot.x, spot.z), spot.z)
  me.ry = Math.atan2(e.pos.x - spot.x, e.pos.z - spot.z)
  set({ phone: null })
  toast(`Teleported to ${name}`)
}
