import {
  Anim, BOATS, BOULDERS, CRAFTS, type Caught, type Craft, DOCKS, FISH, FISHING, FLOAT, type FishId, ITEMS, JETTY, RARITY, SWIM_Y, type ServerMsg, TLANG, WADE, WATER, ashore, bucketRoom, castSpot, craftAt, craftSeat, deckAt, depthAt,
  dockExit, hill, homeward, isKayak, isRod, keepAfloat, kgText, launchSpot, SCOOP, scoopSpot, railed,
} from '@winter-fest/shared'
import type * as THREE from 'three'
import { hopOff, letGo } from './actions.ts'
import { blip, playAt } from './audio.ts'
import { isMine, setDown } from './camp.ts'
import { drone } from './drone.ts'
import { diveWelcome, diving, stepDive } from './dive.ts'
import { leaveSeat, seat, take } from './fun.ts'
import { send } from './net.ts'
import { type Ent, cam, emote, ents, input, me, serverNow } from './runtime.ts'
import { addLine, get, set, toast, uiBusy } from './store.ts'

/**
 * The riverside: what the player does there (Rin, 2026-12-27). The rules are in shared/fishing.ts and shared/crafts.ts,
 * and the server rolls the dice and keeps the seats. Whoever steers a boat or a kayak moves it here.
 */

// ---- What the server says ----

type River = Pick<Extract<ServerMsg, { t: 'welcome' }>, 'crafts' | 'boatLine' | 'lines' | 'bucket' | 'fishPaid' | 'dives' | 'tank'>
export function riverWelcome(m: River) {
  set({ crafts: m.crafts ?? [], boatLine: m.boatLine ?? [], bucket: m.bucket ?? [], fishPaid: m.fishPaid ?? null, floats: Object.fromEntries((m.lines ?? []).filter((l) => l.id !== me.id).map((l) => [l.id, { at: l.at, bite: 0 }])) })
  diveWelcome(m.dives, m.tank)
  // A new connection is a new place in the world: whatever one sat in went on without them
  if (seat.on?.kind === 'craft') leaveSeat(true)
}
export function gotLine({ id, at, bite }: Extract<ServerMsg, { t: 'line' }>) {
  const { [id]: was, ...rest } = get().floats
  set({ floats: at ? { ...rest, [id]: { at, bite: bite ? performance.now() : 0 } } : rest })
  const e = id === me.id ? me : ents.get(id)
  if (at && (!was || bite) && e && near(e.pos.x, e.pos.z, 30)) playAt('plop', at[0], WATER, at[1], { vol: bite ? 0.7 : 0.45, ref: 5, pace: bite ? 0.8 : 1.15 })
  if (id !== me.id) return
  if (!at) { if (emote.code === Anim.fish) emote.until = 0; return }
  if (!was) {
    // From a camping chair, or the ground, one stays seated and only the arms do something (Rin, 2026-12-27)
    sat = me.anim === Anim.sit
  }
  if (!was && !sat) {
    me.ry = Math.atan2(at[0] - me.pos.x, at[1] - me.pos.z)
    hopOff()
    emote.code = Anim.fish
    emote.until = Infinity
  }
  if (bite) { blip('ping'); navigator.vibrate?.(120) }
}
/** Fish on their way out of the water to whoever caught them, for the scene. */
export interface Catch { id: string; fish: FishId; at: number; from: [number, number] }
export const catches: Catch[] = []
export function gotLanded({ id, fish, kg, kept, best }: Omit<Extract<ServerMsg, { t: 'landed' }>, 't'>, from?: [number, number]) {
  const s = get()
  const e = id === me.id ? me : ents.get(id)
  const kind = FISH[fish]
  if (e) {
    catches.push({ id, fish, at: performance.now(), from: from ?? lastAt.get(id) ?? [e.pos.x + Math.sin(e.ry) * 5, e.pos.z + Math.cos(e.ry) * 5] })
    if (catches.length > 6) catches.shift()
  }
  if (id === me.id) {
    blip(kind.rare ? 'tada' : 'good')
    const how = kind.rare ? `${RARITY[kind.rare]}! ` : ''
    const where = kept ? 'It is in your bucket.' : myBuckets() ? 'Your buckets are full, so it went back into the river.' : 'You have no bucket, so it went back into the river.'
    toast(`${how}You caught ${/^[AEIOU]/.test(kind.name) ? 'an' : 'a'} ${kind.name}, ${kgText(kg)}${best ? ', your heaviest so far' : ''}. ${where}`)
  } else if (kind.rare >= 2) addLine({ id: '', name: '', text: `${s.players[id]?.name ?? 'Somebody'} caught a ${kind.name} at the riverside, ${kgText(kg)}!`, system: true })
}
/** Where each float lay last, as it is gone by the time the fish is there. */
const lastAt = new Map<string, [number, number]>()
export function gotLost(why: 'early' | 'late' | 'slip') {
  blip('bad')
  toast(why === 'early' ? 'Nothing was on the hook yet. Wait until the float goes under.' : why === 'late' ? 'Too slow, it took the bait and swam off.' : 'So close! It slipped off the hook.')
}
export function gotCraft(c: Craft) {
  const { crafts } = get()
  const was = crafts.find((k) => k.id === c.id)
  set({ crafts: was ? crafts.map((k) => (k === was ? c : k)) : [...crafts, c] })
  const [had, have] = [was ? was.crew.indexOf(me.id) : -1, c.crew.indexOf(me.id)]
  if (have >= 0 && (had < 0 || seat.on?.kind !== 'craft')) return getIn(c, have)
  if (have >= 0 && had !== have && !have) toast('You steer now.')
  if (had >= 0 && have < 0) getOut(was!, was!.until ? serverNow() >= was!.until - 1500 : false)
  if (have >= 0 && c.until && !was?.until) { blip('good'); toast(have ? 'Off you go! One minute on the river.' : 'Off you go! Steer with the same controls you walk with.') }
  if (c.held?.id === me.id && was?.held?.id !== me.id) { blip('ping'); toast('A boat is free, it is your turn. Get in at the jetty.') }
}
export function craftGone(id: number) {
  const was = get().crafts.find((c) => c.id === id)
  set({ crafts: get().crafts.filter((c) => c.id !== id) })
  if (was?.crew.includes(me.id)) getOut(was, false)
}
const near = (x: number, z: number, d: number) => Math.hypot(me.pos.x - x, me.pos.z - z) < d

// ---- Fishing ----

export const myLine = () => get().floats[me.id]
/** Whether you sat when you threw it out. */
let sat = false
/** Your buckets, those you carry and those that stand around. */
export const myBuckets = (s = get()) => s.stock.bucket + s.gear.filter((g) => g.kind === 'bucket' && isMine(g)).length
/** Out with the line, or in with it. */
export function useRod() {
  if (myLine()) return reelIn()
  const seated = me.anim === Anim.sit
  if (seat.on && !seated) return
  if (me.anim === Anim.swim) return toast('Fish from the bank, the island or the jetty.')
  const at = castSpot(me.pos.x, me.pos.z, me.ry)
  if (!at) return toast(get().zone === 'river' ? seated ? 'No water before you. Sit closer to the river, or turn your chair towards it.' : 'Stand at the water and look at the river to cast.' : 'Fish live in the river, down at the Riverside. The path leaves the hill road above the gate.')
  send({ t: 'cast', x: at.x, z: at.z })
}
export function reelIn() {
  send({ t: 'reel' })
  me.pose.kick = performance.now()
}
/** The net comes up again so long after it went in, and only then one sees what is in it. */
const DIP_MS = 850
let dipped = -1e9
/** One sweep with the net scoop, in the shallows. */
export function useScoop() {
  const now = performance.now()
  if (now - dipped < SCOOP.ms || seat.on) return
  if (me.anim === Anim.swim) return toast('Too deep here. The small ones live in the shallow water.')
  const at = scoopSpot(me.pos.x, me.pos.y, me.pos.z, me.ry)
  if (!at) return toast(get().zone === 'river' ? 'Stand in the shallow water, or face it from its edge, to scoop.' : 'Shrimps and crabs live in the river, down at the Riverside. The path leaves the hill road.')
  dipped = now
  me.pose.scoopAt = now
  emote.until = 0
  send({ t: 'scoop', x: at.x, z: at.z })
}
export function gotScooped({ id, at, got }: Extract<ServerMsg, { t: 'scooped' }>) {
  const e = id === me.id ? me : ents.get(id)
  if (!e) return
  const now = performance.now()
  if (e !== me) e.pose.scoopAt = now
  // Your own sweep began before the server heard of it
  const left = Math.max(120, DIP_MS - (e === me ? now - dipped : 0))
  if (near(at[0], at[1], 25)) setTimeout(() => playAt('plop', at[0], WATER, at[1], { vol: 0.4, ref: 4, pace: 1.35 }), Math.max(0, left - 500))
  setTimeout(() => {
    if (got) return gotLanded({ id, ...got }, at)
    if (e === me) { blip('tap'); toast(EMPTY[Math.floor(Math.random() * EMPTY.length)]) }
  }, left)
}
const EMPTY = ['Only water in the net. Try again.', 'Just a few leaves and pebbles this time.', 'They were quicker. Try again.']
/** The fish bucket, to look into. */
export function openBucket(id?: number) { set({ modal: { k: 'bucket', id }, phone: null, bag: false }) }
export const letFree = (f: Caught) => { send({ t: 'fishFree', id: f.id }); blip('tap') }
export const sellFish = (ids: number[]) => { send({ t: 'fishSell', ids }); blip('tap') }
export const bucketSpace = (s = get()) => bucketRoom(myBuckets(s))

/** The use button with something for the river in the hand. */
export function useRiverItem(item: string) {
  if (isRod(item)) return useRod()
  if (item === 'scoopNet') return useScoop()
  // Down where one can camp it goes on the ground, for everybody to see. Anywhere else you look into it
  if (item === 'bucket') return me.pos.z < TLANG.z0 ? openBucket() : setDown(item)
  if (item === 'snorkel' || item === 'divingGear' || item === 'gasTank') return toast(get().zone === 'river' ? 'Swim out to where it is deep, then use the Dive button.' : 'It is for diving in the river, down at the Riverside.')
  if (item === 'lifeJacket') return toast(get().zone === 'river' ? 'It is on whenever you need it. Just walk into the river.' : 'It is on by itself when you walk into the river, down at the Riverside.')
  if (!isKayak(item) || seat.on) return
  const at = launchSpot(item, me.pos.x, me.pos.z)
  if (!at) return toast(get().zone === 'river' ? 'Go down to the deep water to put your kayak in.' : 'Your kayak goes into the river, down at the Riverside.')
  if (held()) letGo()
  send({ t: 'craft', do: 'launch', kind: item, x: at.x, z: at.z, ry: at.ry })
}
const held = () => get().links.some((l) => l.leader === me.id || l.follower === me.id)

// ---- Boats and kayaks ----

export const myCraft = (s = get()) => s.crafts.find((c) => c.crew.includes(s.myId))
/** Your own craft while you steer it: its middle, its heading and its speed. */
const helm = { x: 0, z: 0, ry: 0, v: 0, at: 0, home: false }
/** How it goes up and down on the water, and leans. The same for everybody. */
export function bobbing(id: number, now: number) {
  const t = now / 1000 + id * 2.3
  return { y: 0.035 * Math.sin(t * 1.5) + 0.02 * Math.sin(t * 2.7 + 1), roll: 0.022 * Math.sin(t * 1.1), pitch: 0.012 * Math.sin(t * 1.7 + 2) }
}
/** Where a craft is now. */
export function craftNow(c: Craft): { x: number; z: number; ry: number } {
  const mate = c.crew[0]
  if (mate === me.id && seat.on?.kind === 'craft') return helm
  const e = mate ? ents.get(mate) : null
  // Before its first position from aboard, whoever steers is still on their way to the seat
  if (!e || (e.anim !== Anim.paddle && Math.hypot(e.pos.x - c.p[0], e.pos.z - c.p[1]) > 2)) return { x: c.p[0], z: c.p[1], ry: c.p[2] }
  return { ...craftAt(c.kind, e.pos.x, e.pos.z, e.ry), ry: e.ry }
}
function seatAt(c: Craft, i: number, now: number) {
  const q = craftNow(c)
  const k = CRAFTS[c.kind]
  const b = bobbing(c.id, now)
  // Everybody in a kayak has a paddle, in the boat only the one at the oars
  return { ...craftSeat(c.kind, q.x, q.z, q.ry, i), y: WATER + k.h + b.y, ry: q.ry, anim: i && c.kind === 'boat' ? Anim.seat : Anim.paddle, roll: b.roll, pitch: b.pitch }
}
function getIn(c: Craft, i: number) {
  if (held()) letGo()
  if (get().fly) set({ fly: false })
  Object.assign(helm, { x: c.p[0], z: c.p[1], ry: c.p[2], v: 0, at: 0, home: false })
  const { id } = c
  take({
    kind: 'craft', walkOff: false, lock: true, exit: { x: me.pos.x, z: me.pos.z },
    at: (now) => {
      const c = get().crafts.find((k) => k.id === id)
      const i = c ? c.crew.indexOf(me.id) : -1
      if (!c || i < 0) return null
      if (!i) steer(c, now)
      return seatAt(c, i, now)
    },
  })
  cam.yaw = c.p[2] + Math.PI
  if (c.kind === 'boat') toast(i ? 'You are in. The one at the oars sets off.' : 'You are at the oars. Wait for friends or set off. The ride is one minute.')
  else toast(i ? 'You are in. Your friend steers.' : 'Steer with the same controls you walk with.')
}
function getOut(c: Craft, over: boolean) {
  if (seat.on?.kind !== 'craft') return
  const i = Math.max(0, c.crew.indexOf(me.id))
  const q = craftNow(c)
  seat.on.exit = c.kind === 'boat' ? { ...dockExit(i), y: JETTY.y } : ashore(q.x, q.z)
  leaveSeat(true)
  if (over) toast('Your minute is over. Join the line again if you like.')
}
export const craftOff = () => { send({ t: 'craft', do: 'leave' }); blip('tap') }
export const setOff = () => send({ t: 'craft', do: 'start' })
export const joinBoatLine = (on: boolean) => { send({ t: 'craft', do: 'line', on }); blip('tap') }
export function board(c: Craft) { send({ t: 'craft', do: 'board', id: c.id }) }

const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
/** One step of the craft you steer: it turns to where you push, and glides on for a while when you stop. */
function steer(c: Craft, now: number) {
  const k = CRAFTS[c.kind]
  const t = performance.now()
  const dt = helm.at ? Math.min(0.05, (t - helm.at) / 1000) : 0
  helm.at = t
  if (c.kind === 'boat' && !c.until) { [helm.x, helm.z, helm.ry] = c.p; helm.v = 0; return }
  let [x, z] = [0, 0]
  if (!uiBusy() && !drone.on) {
    const down = input.keys
    x = (down.has('KeyD') || down.has('ArrowRight') ? 1 : 0) - (down.has('KeyA') || down.has('ArrowLeft') ? 1 : 0) + input.stick.x
    z = (down.has('KeyS') || down.has('ArrowDown') ? 1 : 0) - (down.has('KeyW') || down.has('ArrowUp') ? 1 : 0) + input.stick.y
  }
  let mag = Math.min(1, Math.hypot(x, z))
  let to = Math.atan2(x * Math.cos(cam.yaw) + z * Math.sin(cam.yaw), -x * Math.sin(cam.yaw) + z * Math.cos(cam.yaw))
  let fast = 1
  if (c.until) {
    const dock = DOCKS[c.id]
    const left = (c.until - now) / 1000
    const h = homeward(helm.x, helm.z, dock)
    // The jetty's man calls it back in time, wherever it is
    if (!helm.home && left < h.far / (k.speed * 0.85) + 3.5) { helm.home = true; blip('ping'); toast('Time to go back. The boat finds its way to the jetty.') }
    if (helm.home) {
      to = h.ry
      mag = h.far < 1.5 ? 0 : 1
      // A little quicker if it is late, slower as it comes in
      fast = Math.max(0.35, Math.min(1.6, h.far / Math.max(0.6, left - 1) / k.speed))
    }
  }
  if (mag > 0.08) helm.ry += Math.max(-1, Math.min(1, angleTo(helm.ry, to) * 2.2)) * k.turn * mag * dt
  // It only gets going once the bow points there
  const want = mag > 0.08 ? k.speed * mag * fast * Math.max(0.12, Math.cos(angleTo(helm.ry, to))) : 0
  helm.v += (want - helm.v) * (1 - Math.exp(-(want > helm.v ? 1.1 : 0.55) * dt))
  const p = { x: helm.x + Math.sin(helm.ry) * helm.v * dt, z: helm.z + Math.cos(helm.ry) * helm.v * dt }
  const [wx, wz] = [p.x, p.z]
  keepAfloat(p, c.kind)
  // Rubbing along the bank takes the speed out of it
  const rub = Math.hypot(p.x - wx, p.z - wz)
  if (rub > 1e-4) helm.v = Math.max(0, helm.v - rub * 6)
  helm.x = p.x
  helm.z = p.z
}
/** How fast you go on the water, for the wake and the sound. */
export const helmSpeed = () => helm.v
/** Everybody aboard stays in their seat, whatever their own last position said. Run after everybody has moved. */
export function stickToCraft(ent: (id: string) => Ent | undefined) {
  const now = serverNow()
  for (const c of get().crafts) c.crew.forEach((id, i) => {
    const e = id ? ent(id) : null
    if (!e || (!i && e !== me && e.anim !== Anim.paddle)) return
    const at = seatAt(c, i, now)
    e.pos.set(at.x, at.y, at.z)
    e.ry = at.ry
    e.anim = at.anim
    e.tilt = { pitch: at.pitch, roll: at.roll }
    e.pose.aboard = c.kind
  })
}

// ---- On the bridge and in the water ----

/** After each step and jump: nobody goes over the bridge's railings. */
export const stayOnBridge = (was: { x: number; z: number }) => railed(me.pos, was)

const wet = (p: THREE.Vector3) => {
  const deck = deckAt(p.x, p.z)
  if (deck !== null && p.y > deck - 0.4) return 0
  return depthAt(p.x, p.z, hill(p.x, p.z))
}
let warned = -1e9
/** How much slower one gets on through the water here, 1 on land. */
export const wading = () => (me.pos.y > WATER ? 1 : 1 - 0.45 * Math.min(1, wet(me.pos) / WADE))
/**
 * After each step: without a life jacket nobody gets in deeper than the chest, and with one they swim.
 * `was` is where the step began. True while swimming.
 */
export function stepWater(was: { x: number; z: number }, dt: number): boolean {
  if (me.pos.y > WATER + 0.25) return stepDive(0, dt)
  const deep = wet(me.pos)
  if (stepDive(deep, dt)) return true
  if (get().stock.lifeJacket > 0) {
    if (deep < FLOAT) return false
    me.pos.y += (SWIM_Y + 0.03 * Math.sin(performance.now() / 420) - me.pos.y) * (1 - Math.exp(-5 * dt))
    return true
  }
  if (deep <= WADE) return false
  const { x, z } = me.pos
  for (const [px, pz] of [[x, was.z], [was.x, z], [was.x, was.z]]) {
    me.pos.x = px
    me.pos.z = pz
    if (wet(me.pos) <= WADE) { tooDeep('Too deep to walk. With a life jacket from the Store you can swim.'); return false }
  }
  // Off the jetty or the bridge, or out of a boat
  const to = ashore(x, z)
  me.pos.set(to.x, hill(to.x, to.z), to.z)
  warned = -1e9
  tooDeep('You were pulled out of the river. Get a life jacket from the Store to swim.')
  return false
}
function tooDeep(text: string) {
  const now = performance.now()
  if (now - warned < 9000) return
  warned = now
  toast(text)
}
/** Each frame: who walks off leaves the line behind. */
export function stepRiver() {
  const { floats } = get()
  for (const [id, l] of Object.entries(floats)) lastAt.set(id, l.at)
  if (floats[me.id] && ((sat ? me.anim !== Anim.sit : emote.code !== Anim.fish || emote.until < performance.now()) || !isRod(get().hold))) {
    const { [me.id]: _, ...rest } = floats
    set({ floats: rest })
    if (emote.code === Anim.fish) emote.until = 0
    send({ t: 'castOff' })
  }
}

// ---- What is on offer nearby ----

type Offer = (x: number, z: number, reach: number, key: string, label: string, run: () => void, y?: number) => void
export function riverOffers(offer: Offer, x: number, z: number) {
  const s = get()
  if (s.zone !== 'river' || s.moving || diving()) return
  // From a little ahead, so that a chair or a bucket beside you goes first
  const line = () => {
    if (isRod(s.hold) && !s.floats[me.id] && castSpot(x, z, me.ry)) offer(x + Math.sin(me.ry) * 1.05, z + Math.cos(me.ry) * 1.05, 1.4, 'cast', 'Cast your line', useRod, WATER + 1.6)
  }
  if (seat.on) { if (me.anim === Anim.sit) line(); return }
  const boats = s.crafts.filter((c) => c.kind === 'boat')
  const first = s.boatLine[0]
  const now = serverNow()
  let free = false
  for (const c of boats) {
    if (c.until) continue
    const room = c.crew.filter((q) => !q).length
    const kept = !!c.held && c.held.id !== me.id && c.held.until > now
    // Friends of whoever got in may follow, but a free boat goes to the first in line
    if (!room || kept || (!c.crew[0] && !c.held && first && first !== me.id)) continue
    free = true
    offer(c.p[0], c.p[1], BOATS.reach, `boat${c.id}${room}`, c.crew[0] ? `Get in ${s.players[c.crew[0]]?.name ?? 'the'}'s boat, ${room} ${room === 1 ? 'seat' : 'seats'} free` : 'Get in the boat', () => board(c), WATER + 2)
  }
  if (!free && boats.length && !s.boatLine.includes(me.id)) offer(JETTY.x1 - 4, JETTY.z, 5, `boatline${s.boatLine.length}`, s.boatLine.length ? `Wait for a boat, ${s.boatLine.length} before you` : 'Wait for a boat', () => joinBoatLine(true), WATER + 2.6)
  for (const c of s.crafts) {
    if (c.kind !== 'kayak2' || c.crew[1]) continue
    const p = craftNow(c)
    offer(p.x, p.z, BOATS.reach, `kayak${c.id}`, `Get in ${s.players[c.crew[0] ?? '']?.name ?? 'the'}'s kayak`, () => board(c), WATER + 1.8)
  }
  // On the jetty the boats come first. The use button casts and launches there all the same
  if (me.anim === Anim.swim || !s.hold || me.pos.y > JETTY.y - 0.2 && x > JETTY.x0 && x < JETTY.x1 && Math.abs(z - JETTY.z) < JETTY.half + 0.2) return
  line()
  if (s.hold === 'scoopNet') { const at = scoopSpot(x, me.pos.y, z, me.ry); if (at) offer(at.x, at.z, 1.8, 'scoop', 'Scoop with your net', useScoop, WATER + 1.4) }
  if (isKayak(s.hold)) {
    const at = launchSpot(s.hold, x, z)
    if (at) offer(x, z, 1.4, 'launch', `Put your ${ITEMS[s.hold].name.toLowerCase()} in`, () => useRiverItem(s.hold!), WATER + 1.6)
  }
}
/** Nobody within so many metres, for the ghosts. */
export const lonely = (within: number) => { for (const e of ents.values()) if (Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) < within) return false; return true }
export const REEL_MS = FISHING.reelMs
/** Boulders that stand in the water, for the foam round them. */
export const WET_BOULDERS = BOULDERS.filter((b) => hill(b.x, b.z) < WATER - 0.05)
