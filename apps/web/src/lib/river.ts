import {
  Anim, BOATS, BOULDERS, CRAFTS, type Caught, type Craft, DOCKS, FISH, FISHING, FLOAT, type FishId, ITEMS, JETTY, SWIM_Y, type ServerMsg, TLANG, WADE, WATER, ashore, type BucketItem, bucketRoom, isBucket, castInto, craftAt, craftSeat, deckAt, depthAt,
  FISH_STAND, type Stood, floatOf, anchoredAt, type CargoSlot, driftAt, FLOATY, FLOATY_SLOTS, isCargo, isFloaty, isFood, type ItemId, LYING, slotAt, dockExit, hill, homeward, isKayak, isRod, keepAfloat, kgText, launchSpot, SCOOP, scoopSpot, railed,
} from '@winter-fest/shared'
import type * as THREE from 'three'
import { hopOff, letGo, pointing, useHeld } from './actions.ts'
import { blip, playAt } from './audio.ts'
import { isMine, setDown } from './camp.ts'
import { drone } from './drone.ts'
import { diveWelcome, diving, stepDive } from './dive.ts'
import { inEyes } from './firstPerson.ts'
import { leaveSeat, seat, take } from './fun.ts'
import { send } from './net.ts'
import { type Ent, cam, emote, ents, input, me, serverNow } from './runtime.ts'
import { addLine, get, set, toast, uiBusy } from './store.ts'

/**
 * The riverside: what the player does there (Rin, 2026-12-27). The rules are in shared/fishing.ts and shared/crafts.ts,
 * and the server rolls the dice and keeps the seats. Whoever steers a boat or a kayak moves it here.
 */

// ---- What the server says ----

type River = Pick<Extract<ServerMsg, { t: 'welcome' }>, 'crafts' | 'boatLine' | 'lines' | 'stood' | 'bucket' | 'sellAt' | 'dives' | 'tank'>
export function riverWelcome(m: River) {
  set({ stood: Object.fromEntries(Object.entries(m.stood ?? {}).filter(([id]) => id !== me.id)), crafts: m.crafts ?? [], boatLine: m.boatLine ?? [], bucket: m.bucket ?? [], fishSellAt: m.sellAt ?? 0, floats: Object.fromEntries((m.lines ?? []).filter((l) => l.id !== me.id).map((l) => [l.id, { at: l.at, bite: 0 }])) })
  diveWelcome(m.dives, m.tank)
  // A new connection is a new place in the world: whatever one sat in went on without them
  if (seat.on?.kind === 'craft') { seat.on.exit = ashore(me.pos.x, me.pos.z); leaveSeat(true) }
}
export function gotLine({ id, at, bite, pull }: Extract<ServerMsg, { t: 'line' }>) {
  const { [id]: was, ...rest } = get().floats
  set({ floats: at ? { ...rest, [id]: { at, bite: bite ? performance.now() : 0 } } : rest })
  const e = id === me.id ? me : ents.get(id)
  if (at && (!was || bite) && e && near(e.pos.x, e.pos.z, 30)) playAt('plop', at[0], WATER, at[1], { vol: bite ? 0.7 : 0.45, ref: 5, pace: bite ? 0.8 : 1.15 })
  if (id !== me.id) return
  const { hook } = get()
  // A stopped needle stays a moment, to see where it is
  if (at) set({ hook: bite && pull ? { pull, since: performance.now() } : null })
  else if (hook?.stop === undefined) set({ hook: null })
  else setTimeout(() => { if (get().hook === hook) set({ hook: null }) }, 900)
  if (!at) { if (emote.code === Anim.fish) emote.until = 0; return }
  if (!was) {
    // From a camping chair, the ground, a kayak or a floaty one stays seated and only the arms do something (Rin, 2026-12-27 and 28)
    sat = canSit()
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
export interface Catch { id: string; fish: FishId; at: number; from: [number, number]; /** Into the air over a rod that stands, and not to whoever it belongs to. */ to?: [x: number, y: number, z: number] }
export const catches: Catch[] = []
/** Counts the cards for what you caught, see CatchCard. */
let shown = 0
export function gotLanded({ id, fish, kg, kept, best, alone }: Omit<Extract<ServerMsg, { t: 'landed' }>, 't'>, from?: [number, number]) {
  const s = get()
  const e = id === me.id ? me : ents.get(id)
  const kind = FISH[fish]
  const rod = alone && s.stood[id] ? stoodAt(id, s.stood[id]) : null
  if (rod) {
    catches.push({ id, fish, at: performance.now(), from: [rod.fx, rod.fz], to: [rod.x, rod.y, rod.z] })
    if (near(rod.fx, rod.fz, 30)) playAt('plop', rod.fx, WATER, rod.fz, { vol: 0.7, ref: 5, pace: 0.8 })
  } else if (e && !alone) {
    catches.push({ id, fish, at: performance.now(), from: from ?? lastAt.get(id) ?? [e.pos.x + Math.sin(e.ry) * 5, e.pos.z + Math.cos(e.ry) * 5] })
  }
  if (catches.length > 6) catches.shift()
  if (id === me.id) {
    blip(kind.rare ? 'tada' : 'good')
    set({ landed: { key: ++shown, fish, kg, kept, best: !!best, room: bucketSpace(), small: !!from || !!alone, alone: !!alone } })
  } else if (kind.rare >= 2) addLine({ id: '', name: '', text: `${s.players[id]?.name ?? 'Somebody'} caught a ${kind.name} at the riverside, ${kgText(kg)}!`, system: true })
}
/** Where each float lay last, as it is gone by the time the fish is there. */
const lastAt = new Map<string, [number, number]>()
export function gotLost(why: 'early' | 'late' | 'slip') {
  blip('bad')
  toast(why === 'early' ? 'Nothing was on the hook yet. Wait until the float goes under.' : why === 'late' ? 'Too slow, it took the bait and swam off.' : 'It slipped off the hook. Stop the needle in the green middle.')
}
export function gotCraft(c: Craft) {
  const { crafts } = get()
  const was = crafts.find((k) => k.id === c.id)
  const at = was && craftNow(was)
  // Somebody else aboard a floaty steers now, and it is where it was until they are heard from
  if (was && c.crew[0] !== was.crew[0]) handed.set(c.id, performance.now())
  set({ crafts: was ? crafts.map((k) => (k === was ? c : k)) : [...crafts, c] })
  const [had, have] = [was ? was.crew.indexOf(me.id) : -1, c.crew.indexOf(me.id)]
  if (have >= 0 && (had < 0 || seat.on?.kind !== 'craft')) return getIn(c, have)
  if (have >= 0 && had !== have && !have) { if (at) startHelm(at); toast('You steer now.') }
  if (had >= 0 && have < 0) getOut(was!, was!.until ? serverNow() >= was!.until - 1500 : false)
  if (have >= 0 && c.until && !was?.until) { blip('good'); toast(have ? 'Off you go! One minute on the river.' : 'Off you go! Steer with the same controls you walk with.') }
  if (c.held?.id === me.id && was?.held?.id !== me.id) { blip('ping'); toast('A boat is free, it is your turn. Get in at the jetty.') }
}
export function craftGone(id: number) {
  const was = get().crafts.find((c) => c.id === id)
  handed.delete(id)
  set({ crafts: get().crafts.filter((c) => c.id !== id) })
  if (was?.crew.includes(me.id)) getOut(was, false)
}
const near = (x: number, z: number, d: number) => Math.hypot(me.pos.x - x, me.pos.z - z) < d

// ---- Fishing ----

export const myLine = () => get().floats[me.id]
/** Whether you sat when you threw it out. */
let sat = false
/** Sitting where one can fish from: a chair, the ground, a kayak with the paddle put away, or a floaty once sat up. */
const canSit = () => me.anim === Anim.sit || (me.anim === Anim.paddle && isKayak(myCraft()?.kind))
/** Where the line goes from here. Out on the water one cannot turn on the spot, so there it goes where you look, as far as the arms reach round. */
const aimCast = () => castInto(me.pos.x, me.pos.z, seat.on?.kind === 'craft' ? me.ry + Math.max(-1, Math.min(1, angleTo(me.ry, cam.yaw + Math.PI))) : me.ry, serverNow())
/** Whether anybody aboard has a line out: then the craft stays about where it is. */
const angled = (c: Craft) => c.crew.some((id) => !!id && !!get().floats[id])
/** Your buckets, those you carry and those that stand around. */
export const myBuckets = (kind: BucketItem, s = get()) => s.stock[kind] + s.gear.filter((g) => g.kind === kind && isMine(g)).length
export const STANDS = 'That rod stands at the water already. Take it up first.'
/** Out with the line, or in with it. */
export function useRod() {
  // While the stopped needle still shows, one press too many does not throw the line out again
  if (myLine() || get().hook) return reelIn()
  if (myStood()?.rod === get().hold) return toast(STANDS)
  const afloat = seat.on?.kind === 'craft'
  if (afloat && myCraft()?.kind === 'boat') return toast('No fishing from the boats, others wait for them. A kayak or a floaty is fine.')
  if (afloat && !canSit()) return toast('Sit up first, then you can fish from your floaty.')
  const seated = canSit()
  if (seat.on && !seated) return
  if (me.anim === Anim.swim) return toast('Fish from the bank, the island or the jetty.')
  const at = aimCast()
  if (!at) return toast(afloat ? 'No room for the line this way. Turn towards open water.' : get().zone === 'river' ? seated ? 'No water before you. Sit closer to the river, or turn your chair towards it.' : 'Stand at the water and look at the river to cast.' : 'Fish live in the river, down at the Riverside. The path leaves the hill road above the gate.')
  send({ t: 'cast', x: at.x, z: at.z })
  if (at.school) toast('Right into the school of fish. Rare ones bite more often here.')
}
/** Where the needle was in the last picture, in ms since the bite: what one saw is what counts. */
export const needle = { shown: 0 }
/** Stops the needle after a bite, or pulls the line in with nothing on it. */
export function reelIn() {
  const { hook } = get()
  if (hook) {
    // Once is enough, and a press that was meant for the waiting line does not count
    if (hook.stop !== undefined || performance.now() - hook.since < 350) return
    set({ hook: { ...hook, stop: needle.shown } })
    send({ t: 'reel', at: Math.round(needle.shown) })
  } else send({ t: 'reel' })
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
export const bucketSpace = (s = get()) => bucketRoom((b) => myBuckets(b, s))

/** The use button with something for the river in the hand. */
export function useRiverItem(item: string) {
  if (isRod(item)) return useRod()
  if (item === 'scoopNet') return useScoop()
  // Down where one can camp it goes on the ground, for everybody to see. Anywhere else you look into it
  if (isBucket(item)) return me.pos.z < TLANG.z0 ? openBucket() : setDown(item)
  if (item === 'snorkel' || item === 'divingGear' || item === 'gasTank') return toast(get().zone === 'river' ? 'Swim out to where it is deep, then use the Dive button.' : 'It is for diving in the river, down at the Riverside.')
  if (item === 'lifeJacket') return toast(get().zone === 'river' ? 'It is on whenever you need it. Just walk into the river.' : 'It is on by itself when you walk into the river, down at the Riverside.')
  if (!(isKayak(item) || isFloaty(item)) || seat.on) return
  const mine = isFloaty(item) ? 'floaty' : 'kayak'
  const at = launchSpot(item, me.pos.x, me.pos.z)
  if (!at) return toast(get().zone === 'river' ? `Go down to the deep water to put your ${mine} in.` : `Your ${mine} goes into the river, down at the Riverside.`)
  if (held()) letGo()
  send({ t: 'craft', do: 'launch', kind: item, x: at.x, z: at.z, ry: at.ry })
}
const held = () => get().links.some((l) => l.leader === me.id || l.follower === me.id)

// ---- A rod that stands ----

export const myStood = (s = get()) => s.stood[s.myId]
export function gotStood({ id, s }: Extract<ServerMsg, { t: 'stood' }>) {
  const { [id]: was, ...rest } = get().stood
  trails.delete(id)
  set({ stood: s ? { ...rest, [id]: s } : rest })
  if (id !== me.id) return
  if (!s) return
  blip('good')
  if (get().hold === s.rod) set({ hold: null })
  toast(!bucketSpace() ? 'Your rod fishes by itself now. Without a bucket it cannot keep anything, get one from the Store.' : 'Your rod fishes by itself now. Once in a while a fish stays on and goes into your bucket.')
}
export const standRod = () => { send({ t: 'rodStand', on: true }) }
/** Back into the hand. */
export function takeRod() {
  const s = myStood()
  if (!s) return
  send({ t: 'rodStand', on: false })
  if (!get().hold && me.anim !== Anim.swim) set({ hold: s.rod })
  blip('tap')
}
/** Where each float on a line behind a craft was last, as it only follows slowly. */
const trails = new Map<string, { x: number; z: number; at: number }>()
/** Where a rod stands now, which way it leans, and where its float is. */
export function stoodAt(id: string, s: Stood): { x: number; y: number; z: number; ry: number; fx: number; fz: number } | null {
  const c = s.craft === undefined ? null : get().crafts.find((k) => k.id === s.craft)
  if (c === undefined) return null
  const q = c && craftNow(c)
  const to = floatOf(s, q)
  let [x, y, z] = s.p
  if (c && q) {
    const p = slotAt(q, s.p)
    ;[x, y, z] = [p.x, WATER + s.p[1] + bobbing(c.id, serverNow()).y, p.z]
    const now = performance.now()
    const t = trails.get(id)
    if (t && now - t.at < 1000) { const k = 1 - Math.exp((-1.6 * (now - t.at)) / 1000); to.x = t.x + (to.x - t.x) * k; to.z = t.z + (to.z - t.z) * k }
    trails.set(id, { ...to, at: now })
  }
  return { x, y, z, ry: Math.atan2(to.x - x, to.z - z), fx: to.x, fz: to.z }
}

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
  if (c.anchor) return anchoredAt(c, serverNow())
  const mate = c.crew[0]
  if (mate === me.id && seat.on?.kind === 'craft') return helm
  const e = mate ? ents.get(mate) : null
  if (isFloaty(c.kind)) return e && afloat(e.to[4]) && performance.now() - (handed.get(c.id) ?? -1e9) > 1000 ? { ...craftAt(c.kind, e.pos.x, e.pos.z, e.ry), ry: e.ry } : { x: c.p[0], z: c.p[1], ry: c.p[2] }
  // Before its first position from aboard, whoever steers is still on their way to the seat
  if (!e || (e.anim !== Anim.paddle && Math.hypot(e.pos.x - c.p[0], e.pos.z - c.p[1]) > 2)) return { x: c.p[0], z: c.p[1], ry: c.p[2] }
  return { ...craftAt(c.kind, e.pos.x, e.pos.z, e.ry), ry: e.ry }
}
function seatAt(c: Craft, i: number, now: number) {
  const q = craftNow(c)
  const k = CRAFTS[c.kind]
  const b = bobbing(c.id, now)
  if (isFloaty(c.kind)) {
    const turn = k.seats[i][2] ?? 0
    // Lying the other way round, what tips the feet down tips the head up
    const way = Math.cos(turn)
    return { ...craftSeat(c.kind, q.x, q.z, q.ry, i), y: WATER + k.h + b.y, ry: q.ry + turn, anim: Anim.lie as number, roll: b.roll * way, pitch: b.pitch * way }
  }
  // Everybody in a kayak has a paddle, in the boat only the one at the oars
  return { ...craftSeat(c.kind, q.x, q.z, q.ry, i), y: WATER + k.h + b.y, ry: q.ry, anim: i && c.kind === 'boat' ? Anim.seat : Anim.paddle, roll: b.roll, pitch: b.pitch }
}
function getIn(c: Craft, i: number) {
  if (held()) letGo()
  if (get().fly) set({ fly: false })
  startHelm(craftNow(c))
  const { id } = c
  const float = isFloaty(c.kind)
  // Both hands are free on a floaty once whatever they held is put away: it is in the water now
  if (float) { rest.sits = false; if (isFloaty(get().hold)) set({ hold: null }) }
  take({
    kind: 'craft', walkOff: false, lock: true, exit: { x: me.pos.x, z: me.pos.z },
    at: (now) => {
      const c = get().crafts.find((k) => k.id === id)
      const i = c ? c.crew.indexOf(me.id) : -1
      if (!c || i < 0) return null
      if (!i) steer(c, now)
      const at = seatAt(c, i, now)
      return float ? { ...at, anim: relax() } : at
    },
  })
  cam.yaw = seatAt(c, i, serverNow()).ry + Math.PI
  if (float) return toast(i ? 'Lie back and relax. Your friend steers.' : 'Lie back and let the river carry you. To paddle, use the controls you walk with.')
  if (c.kind === 'boat') toast(i ? 'You are in. The one at the oars sets off.' : 'You are at the oars. Wait for friends or set off. The ride is one minute.')
  else toast(i ? 'You are in. Your friend steers.' : 'Steer with the same controls you walk with.')
}
function getOut(c: Craft, over: boolean) {
  if (seat.on?.kind !== 'craft') return
  const i = Math.max(0, c.crew.indexOf(me.id))
  const q = craftNow(c)
  seat.on.exit = c.kind === 'boat' ? { ...dockExit(i), y: JETTY.y } : (isFloaty(c.kind) && besideIt(c, i, q)) || ashore(q.x, q.z)
  leaveSeat(true)
  if (isFloaty(c.kind)) { emote.until = 0; pointing.on = false }
  if (over) toast('Your minute is over. Join the line again if you like.')
}
/** With a life jacket one slips into the water beside a floaty, on their own side of it. */
function besideIt(c: Craft, i: number, q: { x: number; z: number; ry: number }) {
  if (!get().stock.lifeJacket) return null
  const side = Math.sign(CRAFTS[c.kind].seats[i][1]) || 1
  for (const k of [side, -side]) {
    const p = slotAt(q, [k * (CRAFTS[c.kind].wide / 2 + 0.6), 0, 0])
    if (depthAt(p.x, p.z, hill(p.x, p.z)) >= FLOAT) return { ...p, y: SWIM_Y }
  }
  return null
}
export const craftOff = () => { send({ t: 'craft', do: 'leave' }); blip('tap') }
export const setOff = () => send({ t: 'craft', do: 'start' })
export const joinBoatLine = (on: boolean) => { send({ t: 'craft', do: 'line', on }); blip('tap') }
export function board(c: Craft) { send({ t: 'craft', do: 'board', id: c.id }) }

// ---- Floaties ----

/** Who took over the steering of a craft, and when (local ms). */
const handed = new Map<number, number>()
const startHelm = (at: { x: number; z: number; ry: number }) => { Object.assign(helm, { x: at.x, z: at.z, ry: at.ry, v: 0, at: 0, home: false }) }
/** How you are on your floaty: lying unless you sat up, and whether your hands paddle. */
const rest = { sits: false, paddles: false, seen: 0, look: 0 }
/** What somebody on a floaty may say they do. No animation code is free, so paddling by hand goes as `paddle` and a sip as `sip`, whether they lie or sit. */
const afloat = (anim: number) => anim === Anim.sit || anim === Anim.sip || anim === Anim.paddle || LYING.has(anim)
export const myFloaty = (s = get()) => { const c = myCraft(s); return c && isFloaty(c.kind) ? c : undefined }
export const sitUp = (up: boolean) => { rest.sits = up; blip('tap') }
export const satUp = () => rest.sits
const sips = () => emote.code === Anim.sip && performance.now() < emote.until
/** Each frame aboard. The Sit and Lie down emotes work as well. */
function relax(): number {
  const now = performance.now()
  if (now < emote.until && (emote.code === Anim.sit || emote.code === Anim.lie)) { rest.sits = emote.code === Anim.sit; emote.until = 0 }
  // The river moves everybody, so looking round is what tells that somebody is there
  const look = cam.yaw + cam.pitch * 7
  if (look !== rest.look && now - rest.seen > FLOATY.hereMs) { rest.seen = now; send({ t: 'craft', do: 'here' }) }
  rest.look = look
  return rest.sits ? Anim.sit : pointing.on ? Anim.point : Anim.lie
}
/** What your own animation is for everybody else. */
export const wireAnim = () => (seat.on?.kind !== 'craft' || !myFloaty() ? me.anim : sips() ? Anim.sip : rest.paddles ? Anim.paddle : me.anim)
export function dropAnchor(on: boolean) {
  send({ t: 'craft', do: 'anchor', on, x: helm.x, z: helm.z, ry: helm.ry })
  playAt('plop', helm.x, WATER, helm.z, { vol: 0.6, ref: 5, pace: on ? 0.75 : 1.2 })
}
/** Slots something is on its way into, and since when, so that two quick taps do not both pick the first one. */
const sent = new Map<number, number>()
/** Into the first free slot of the floaty you are on. */
export function stow(item: ItemId) {
  const c = myFloaty()
  if (!c || !isCargo(item)) return
  const now = performance.now()
  const slot = (c.cargo ?? []).findIndex((x, i) => !x && now - (sent.get(i) ?? -1e9) > 1200)
  if (slot < 0) return toast('All slots are full. Take something out first.')
  sent.set(slot, now)
  send({ t: 'craft', do: 'put', slot, item })
  if (get().hold === item) set({ hold: null })
  blip('tap')
}
export const unstow = (slot: number) => { send({ t: 'craft', do: 'take', slot }); blip('tap') }
let sipped = -1e9
/** Straight from the slot to the mouth. */
export function sipFrom(slot: number) {
  const item = myFloaty()?.cargo?.[slot]?.item
  if (!item || !isFood(item) || performance.now() - sipped < 3800) return
  sipped = performance.now()
  const had = get().hold
  unstow(slot)
  set({ hold: item, modal: null })
  useHeld()
  setTimeout(() => { if (get().hold === item) set({ hold: had === item ? null : had }) }, emote.until - performance.now())
}
export function floatSpeaker(on: boolean) { send({ t: 'craft', do: 'speaker', on }); blip('tap') }
/** Where something in a slot is now, going up and down with its floaty. */
export function onFloaty(c: Craft, slot: CargoSlot): [number, number, number] {
  const q = craftNow(c)
  const p = slotAt(q, slot)
  return [p.x, WATER + slot[1] + bobbing(c.id, serverNow()).y, p.z]
}
export const speakerSlot = (c: Craft): CargoSlot | null => (isFloaty(c.kind) ? FLOATY_SLOTS[c.kind].speaker : null)

const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
let held_ = -1e9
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
  const floats = isFloaty(c.kind)
  rest.paddles = floats && mag > 0.08 && !c.anchor
  // Setting off again winds your own line in
  const line = angled(c)
  if (mag > 0.35 && !c.anchor && myLine() && !get().hook) dropLine()
  if (c.anchor) {
    if (mag > 0.35 && t - held_ > 8000) { held_ = t; toast('The anchor is down. Pull it up to move on.') }
    Object.assign(helm, anchoredAt(c, now), { v: 0 })
    return
  }
  // In first person the view turns along with the boat, so there left and right count from the bow and not from where you look
  const from = inEyes() ? me.ry + Math.PI : cam.yaw
  let to = Math.atan2(x * Math.cos(from) + z * Math.sin(from), -x * Math.sin(from) + z * Math.cos(from))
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
  helm.v += (want - helm.v) * (1 - Math.exp(-(want > helm.v ? 1.1 : line ? 2 : 0.55) * dt))
  const p = { x: helm.x + Math.sin(helm.ry) * helm.v * dt, z: helm.z + Math.cos(helm.ry) * helm.v * dt }
  if (floats) {
    // Hands do little against a river, but while they paddle it has less of a say
    const by = driftAt(c.kind, c.id, helm.x, helm.z, now / 1000)
    const share = rest.paddles ? 0.4 : line ? 0.12 : 1
    p.x += by.x * share * dt
    p.z += by.z * share * dt
    helm.ry += by.turn * share * dt
    // Two of them nudge each other aside
    for (const o of get().crafts) {
      if (o.id === c.id) continue
      const q = craftNow(o)
      const [dx, dz] = [helm.x - q.x, helm.z - q.z]
      const d = Math.hypot(dx, dz)
      const over = k.r + CRAFTS[o.kind].r + 0.2 - d
      // On the very same spot, each has a way of its own
      if (over > 0) { const a = d > 0.05 ? Math.atan2(dx, dz) : c.id * 2.4; p.x += Math.sin(a) * Math.min(1.2, over * 1.6) * dt; p.z += Math.cos(a) * Math.min(1.2, over * 1.6) * dt }
    }
  }
  const [wx, wz] = [p.x, p.z]
  keepAfloat(p, c.kind)
  // Rubbing along the bank takes the speed out of it
  const rub = Math.hypot(p.x - wx, p.z - wz)
  if (rub > 1e-4 && helm.v > 0.05) helm.v = Math.max(0, helm.v - rub * 6)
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
    const float = isFloaty(c.kind)
    const does = !e ? 0 : e === me ? wireAnim() : e.to[4]
    if (!e || (!i && e !== me && (float ? !afloat(does) : e.anim !== Anim.paddle))) return
    const at = seatAt(c, i, now)
    if (float) {
      // Paddling or drinking they stay as they are, so how they were counts
      if (e === me) e.pose.sits = rest.sits
      else if (does === Anim.sit || LYING.has(does)) e.pose.sits = does === Anim.sit
      e.pose.sipping = does === Anim.sip
      e.pose.strokes = does === Anim.paddle
      at.anim = e.pose.sits ? Anim.sit : does === Anim.point ? Anim.point : Anim.lie
    }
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
  if (floats[me.id] && ((sat ? !canSit() : emote.code !== Anim.fish || emote.until < performance.now()) || !isRod(get().hold))) {
    dropLine()
  }
}
function dropLine() {
  const { [me.id]: _, ...rest } = get().floats
  set({ floats: rest })
  if (emote.code === Anim.fish) emote.until = 0
  send({ t: 'castOff' })
}

// ---- What is on offer nearby ----

type Offer = (x: number, z: number, reach: number, key: string, label: string, run: () => void, y?: number) => void
export function riverOffers(offer: Offer, x: number, z: number) {
  const s = get()
  if (s.zone !== 'river' || s.moving || diving()) return
  const now = serverNow()
  // From a little ahead, so that a chair or a bucket beside you goes first
  const line = () => {
    const at = isRod(s.hold) && !s.floats[me.id] ? aimCast() : null
    if (at) offer(x + Math.sin(me.ry) * 1.05, z + Math.cos(me.ry) * 1.05, 1.4, at.school ? 'castSchool' : 'cast', at.school ? 'Cast into the school of fish' : 'Cast your line', useRod, WATER + 1.6)
  }
  const mine = myStood(s)
  // On a craft it has a button in the bar
  if (mine && mine.craft === undefined && Math.hypot(mine.p[0] - x, mine.p[2] - z) < 4) offer(mine.p[0], mine.p[2], 2.6, 'takeRod', 'Take your rod', takeRod, mine.p[1] + 1.5)
  if (seat.on) {
    if (canSit()) line()
    else if (isRod(s.hold) && myFloaty()) offer(x + Math.sin(me.ry) * 1.05, z + Math.cos(me.ry) * 1.05, 1.4, 'sitToFish', 'Sit up to fish', () => sitUp(true), WATER + 1.6)
    return
  }
  // From its front
  offer(FISH_STAND.x + Math.sin(FISH_STAND.ry) * 1.2, FISH_STAND.z + Math.cos(FISH_STAND.ry) * 1.2, 3, 'fishStand', 'Sell your fish', () => set({ modal: { k: 'fishStand' }, phone: null, bag: false }), hill(FISH_STAND.x, FISH_STAND.z) + 1.9)
  const boats = s.crafts.filter((c) => c.kind === 'boat')
  const first = s.boatLine[0]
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
  for (const c of s.crafts) {
    if (!isFloaty(c.kind)) continue
    const room = c.crew.filter((q) => !q).length
    if (!room) continue
    const p = craftNow(c)
    const own = c.owner === s.players[s.myId]?.tag
    const whose = `${s.players[c.crew.find(Boolean) ?? '']?.name ?? 'this'}${c.crew.some(Boolean) ? "'s" : ''}`
    offer(p.x, p.z, BOATS.reach + 0.6, `floaty${c.id}${room}`, own ? 'Get back on your floaty' : `Get on ${whose} floaty${CRAFTS[c.kind].seats.length > 1 ? `, ${room} free` : ''}`, () => board(c), WATER + 1.6)
  }
  // On the jetty the boats come first. The use button casts and launches there all the same
  if (me.anim === Anim.swim || !s.hold || me.pos.y > JETTY.y - 0.2 && x > JETTY.x0 && x < JETTY.x1 && Math.abs(z - JETTY.z) < JETTY.half + 0.2) return
  line()
  if (s.hold === 'scoopNet') { const at = scoopSpot(x, me.pos.y, z, me.ry); if (at) offer(at.x, at.z, 1.8, 'scoop', 'Scoop with your net', useScoop, WATER + 1.4) }
  if (isKayak(s.hold) || isFloaty(s.hold)) {
    const at = launchSpot(s.hold, x, z)
    if (at) offer(x, z, 1.4, 'launch', `Put your ${ITEMS[s.hold].name.toLowerCase()} in`, () => useRiverItem(s.hold!), WATER + 1.6)
  }
}
/** Nobody within so many metres, for the ghosts. */
export const lonely = (within: number) => { for (const e of ents.values()) if (Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) < within) return false; return true }
export const REEL_MS = FISHING.reelMs
/** Boulders that stand in the water, for the foam round them. */
export const WET_BOULDERS = BOULDERS.filter((b) => hill(b.x, b.z) < WATER - 0.05)
