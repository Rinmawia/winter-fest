import {
  Anim, BENCHES, CAROUSEL, COASTER, type CarnivalGame, FERRIS, GYM, ITEMS, type ItemId, MONKEY, OUTFIT_SLOTS, PETS, PET_MAX, type PetId, SLIDE, SPIN_PRIZES, SWINGS, petKey, pieceOf, type ServerMsg, type AvatarLook,
  ruaiSet, carouselHorse, ferrisNext, trainAt, HILL, hill, ZIP, zipAt, type RideWith,
} from '@winter-fest/shared'
import { blip } from './audio.ts'
import { benchHalves, benchRank, handGap, handSwap, held } from './bench.ts'
import { FERRIS_ALONG, coasterSeat, ferrisSeat } from './rides.ts'
import { hopOff, linkPartner } from './actions.ts'
import { send } from './net.ts'
import { cam, emote, ents, me, serverNow } from './runtime.ts'
import { collect, get, nextKey, reveal, set, toast } from './store.ts'

/**
 * Sitting on a bench, working out, or riding something. While a seat is taken it says where the
 * body is, and the usual walking and falling stop. `done` lets go of it; `stay` keeps you on board
 * when you press jump, for rides high up.
 */
export interface Seat {
  kind: 'bench' | 'bed' | 'gym' | 'ferris' | 'coaster' | 'swing' | 'slide' | 'monkey' | 'pod' | 'carousel' | 'zip' | 'craft'
  since: number
  /** Where to be now, or null once it is over. */
  at: (now: number) => { x: number; y: number; z: number; ry: number; anim: number; pitch?: number; roll?: number } | null
  /** Where you are put down when you get off. */
  exit: { x: number; z: number; /** Its height, where that is not the ground's. */ y?: number }
  /** Walking off ends it. Rides need jump, and only near the ground. */
  walkOff: boolean
  /** Neither walking nor jump lets go: only leaving on purpose does, like the Gel Blaster pods. */
  lock?: boolean
}
export const seat: { on: Seat | null } = { on: null }

export function take(s: Omit<Seat, 'since'>) {
  hopOff()
  emote.until = 0
  seat.on = { ...s, since: performance.now() }
  blip('tap')
}
export function leaveSeat(force = false): boolean {
  const s = seat.on
  if (!s) return true
  if (!force && s.kind !== 'carousel' && me.pos.y - hill(me.pos.x, me.pos.z) > 1.6) {
    toast('Hold on until you are back down')
    return false
  }
  seat.on = null
  me.tilt = undefined
  me.pos.set(s.exit.x, s.exit.y ?? hill(s.exit.x, s.exit.z), s.exit.z)
  return true
}

const behind = (x: number, z: number, ry: number, d: number) => ({ x: x + Math.sin(ry) * d, z: z + Math.cos(ry) * d })
export function sitBench(i: number) {
  const b = BENCHES[i]
  if (!b || (b.ruai && !ruaiSet())) return
  // Whoever leads or carries sits down for the two of them
  const mine = held()
  if (mine?.follower === get().myId) return send({ t: 'rideWith', to: mine.leader, ride: 'bench', pad: i, spot: 0, at: serverNow() })
  // Two people fit, one on each half. Take the free one, or the nearer one if both are
  const taken = benchHalves(b)
  const pair = mine?.kind === 'hands'
  const whole = pair || b.one
  if (whole ? taken[0] || taken[1] : taken[0] && taken[1]) return toast(b.one ? 'Someone is sitting up there, wait your turn' : pair ? 'There is no room for two on this bench' : 'This bench is full')
  let half: 0 | 1 = taken[0] ? 1 : taken[1] ? 0 : (me.pos.x - b.x) * Math.cos(b.ry) - (me.pos.z - b.z) * Math.sin(b.ry) > 0 ? 1 : 0
  let clash = 0
  take({
    kind: 'bench', walkOff: true, exit: behind(b.x, b.z, b.ry, b.ruai ? -0.85 : 1.1),
    at: () => {
      // The tables are taken away at midnight
      if (b.ruai && !ruaiSet()) return null
      const l = held()
      const two = l?.kind === 'hands' && l.leader === get().myId
      const now = performance.now()
      // Two who sat down at the same moment can land on the same half: one of them moves over, or gets up
      const at = benchHalves(b)
      const over = (h: 0 | 1) => { const o = at[h]; return !!o && benchRank(o) < benchRank(get().myId) }
      const all = two || b.one
      if (!(all ? over(0) || over(1) : over(half))) clash = 0
      else if (!clash) clash = now
      else if (now - clash > 700) {
        clash = 0
        if (all || at[half ? 0 : 1]) { toast('Someone else is sitting there'); return null }
        half = half ? 0 : 1
      }
      // Hand in hand, the other one is placed beside you, so the two of you share the middle
      const side = two ? -(handGap(l) / 2) * handSwap(l) : b.one ? 0 : half ? 0.45 : -0.45
      return { x: b.x + Math.cos(b.ry) * side, y: hill(b.x, b.z) + (b.y ?? 0) + 0.42, z: b.z - Math.sin(b.ry) * side, ry: b.ry, anim: Anim.sit }
    },
  })
}
export function workOut(i: number) {
  const g = GYM[i]
  const anim = g.kind === 'bar' ? Anim.pullup : g.kind === 'weights' ? Anim.lift : Anim.pushup
  const at = behind(g.x, g.z, g.ry, g.kind === 'bar' ? 0 : g.kind === 'weights' ? 0.1 : 0)
  take({ kind: 'gym', walkOff: true, exit: behind(g.x, g.z, g.ry, 1.3), at: () => ({ x: at.x, y: hill(g.x) + (g.kind === 'bar' ? 0.45 : 0), z: at.z, ry: g.ry, anim }) })
}
/**
 * Boards the cabin at the bottom. Everyone sits on the east bench facing west, so the festival and
 * the main stage are behind you: a selfie up here has them as the backdrop. The two pads take the
 * two ends of the bench, and the halves of a pad sit side by side.
 */
export function boardFerris(pad = 0, spot: 0 | 1 = 0, mate?: RideWith): boolean {
  const next = ferrisNext(serverNow())
  if (!mate && Math.abs(next.ms) > 1600) return false
  // Pulled along by your partner: their cabin, on their bench, at their start
  const cabin = mate?.cabin ?? next.i
  const start = mate?.at ?? serverNow()
  const along = FERRIS_ALONG[(pad ? 2 : 0) + spot]
  take({
    // Locked in, like a war pod: only the Leave button or Esc gets you off
    kind: 'ferris', walkOff: false, lock: true, exit: { x: FERRIS.board.x + 1.8, z: FERRIS.board.z + (pad ? 1.2 : -1.2) },
    at: (now) => {
      // One full turn, then off at the bottom
      if (now - start > FERRIS.periodMs + 1500) return null
      return { ...ferrisSeat(cabin, along, now), anim: Anim.seat }
    },
  })
  if (!mate) bringPartner({ ride: 'ferris', pad, spot, cabin, at: start })
  toast('Enjoy the view. Take a selfie: the stage is behind you. Press Esc to get off at the bottom.')
  return true
}
/** Rides you can bail out of mid-air with the emergency exit, which asks first. */
export const EXIT_RIDES: readonly Seat['kind'][] = ['ferris', 'coaster', 'zip']
export const exitAsk = { at: 0 }
export const EXIT_ASK_MS = 6000
/** Esc or the button asks; only a second yes gets you off. The ask lapses after a few seconds. */
export const askExit = () => { exitAsk.at = performance.now() }
export function emergencyExit() {
  exitAsk.at = 0
  if (!seat.on) return
  leaveSeat(true)
  blip('tap')
  toast('Emergency exit. Staff walked you down safely.')
}

/**
 * A ride you said yes to on its pad: you board the moment the cabin or the train is in. Stepping off
 * the pad, or saying no, takes you out of the queue, so nobody gets carried off by just walking past.
 */
export type Queued = { kind: 'ferris' | 'coaster'; pad: number; spot: 0 | 1 }
export const queue: { on: Queued | null } = { on: null }
export const inQueue = (q: Queued) => queue.on?.kind === q.kind && queue.on.pad === q.pad
export function joinQueue(q: Queued) {
  queue.on = q
  blip('tap')
  toast(q.kind === 'ferris' ? 'You are in. You board when the next cabin comes round.' : 'You are in. You board when the train is in.')
}
export function leaveQueue() {
  if (!queue.on) return
  queue.on = null
  blip('tap')
  toast('Out of the queue')
}

/** Boards the train while it waits in the station: each pad is one car, and its two halves the two seats. */
export function boardCoaster(pad = 0, spot: 0 | 1 = 0, mate?: RideWith): boolean {
  const start = mate?.at ?? serverNow()
  const t = trainAt(start)
  if (t.moving || (!mate && t.leaveIn < 1200)) return false
  const n = Math.min(COASTER.cars - 1, pad)
  let left = false
  take({
    // Locked in, like a war pod: only the Leave button or Esc gets you off
    kind: 'coaster', walkOff: false, lock: true, exit: { x: COASTER.station.x + (1 - n) * 2.7, z: COASTER.station.z - 1 },
    at: (now) => {
      const at = trainAt(now)
      // Back in the station after a lap
      if (now - start > t.leaveIn + 1000 && !at.moving) left = true
      if (left) return null
      return { ...coasterSeat(n, spot, now), anim: Anim.seat }
    },
  })
  if (!mate) bringPartner({ ride: 'coaster', pad: n, spot, at: start })
  toast('Hold on tight! Press Esc to get off.')
  return true
}
export function swingOn(i: number) {
  const z = SWINGS.seats[i]
  const start = performance.now()
  take({
    kind: 'swing', walkOff: true, exit: { x: SWINGS.x - 2.4, z },
    at: () => {
      const t = (performance.now() - start) / 1000
      const a = Math.sin(t * 2.4) * Math.min(0.75, 0.15 + t * 0.08)
      return { x: SWINGS.x - Math.sin(a) * SWINGS.len, y: HILL + SWINGS.y - Math.cos(a) * SWINGS.len + 0.03, z, ry: -Math.PI / 2, anim: Anim.swing }
    },
  })
}
/** Climbs on the nearest free horse and goes round with it. Walk or jump to get off. */
export function rideCarousel(mate?: RideWith) {
  const now = serverNow()
  let best = -1
  let d = Infinity
  // With a partner on a horse, the free one nearest theirs, so you ride side by side
  const near = mate?.horse !== undefined ? carouselHorse(mate.horse, now) : me.pos
  for (let i = 0; i < CAROUSEL.horses; i++) {
    const h = carouselHorse(i, now)
    const taken = i === mate?.horse || [...ents.values()].some((e) => Math.hypot(e.pos.x - h.x, e.pos.z - h.z) < 0.35 && Math.abs(e.pos.y - HILL - h.y) < 0.5)
    const k = Math.hypot(h.x - near.x, h.z - near.z)
    if (!taken && k < d) { d = k; best = i }
  }
  if (best < 0) return toast('Every horse is taken. Wait for the next ride.')
  take({
    kind: 'carousel', walkOff: true, exit: { x: 0, z: 0 },
    at: (t) => {
      const h = carouselHorse(best, t)
      // Step off outwards, wherever your horse is now
      const r = Math.hypot(h.x - CAROUSEL.x, h.z - CAROUSEL.z) || 1
      if (seat.on) seat.on.exit = { x: CAROUSEL.x + ((h.x - CAROUSEL.x) / r) * (CAROUSEL.r + 1.3), z: CAROUSEL.z + ((h.z - CAROUSEL.z) / r) * (CAROUSEL.r + 1.3) }
      return { x: h.x, y: HILL + h.y, z: h.z, ry: h.ry, anim: Anim.seat }
    },
  })
  if (!mate) bringPartner({ ride: 'carousel', pad: 0, spot: 0, horse: best, at: now })
  toast('Round and round! Walk or jump to get off.')
}

/** Holding hands as you board: your partner is pulled in beside you. */
function bringPartner(r: RideWith) {
  const to = linkPartner()
  if (to) send({ t: 'rideWith', to, ...r })
}
/**
 * The person whose hand you hold just boarded: sit beside them, in the same ferris cabin, the same
 * coaster car or the next carousel horse. If you both boarded at the same moment, the one who was led
 * moves over, so you still end up together.
 */
export function rideWith(m: RideWith & { from: string }) {
  if (linkPartner() !== m.from) return
  const p = ents.get(m.from)
  if (p && Math.hypot(p.pos.x - me.pos.x, p.pos.z - me.pos.z) > 8) return
  const s = get()
  if (m.ride === 'bench') return void (seat.on || sitBench(m.pad))
  const led = s.links.some((l) => l.kind !== 'dance' && l.follower === s.myId)
  if (seat.on) {
    if (!led || seat.on.kind !== m.ride || performance.now() - seat.on.since > 3000) return
    seat.on = null
  }
  queue.on = null
  const spot: 0 | 1 = m.spot ? 0 : 1
  if (m.ride === 'ferris') boardFerris(m.pad, spot, m)
  else if (m.ride === 'coaster') boardCoaster(m.pad, spot, m)
  else rideCarousel(m)
}
export function slideDown() {
  const start = performance.now()
  const { top, bottom } = SLIDE
  take({
    kind: 'slide', walkOff: false, exit: { x: bottom.x - 0.8, z: bottom.z },
    at: () => {
      const t = (performance.now() - start) / 1000
      if (t > 2.2) return null
      // A moment on top, then down the chute
      const k = Math.max(0, Math.min(1, (t - 0.5) / 1.5)) ** 1.4
      return { x: top.x + (bottom.x - top.x) * k, y: HILL + Math.max(0.05, top.y * (1 - k) + 0.05), z: top.z, ry: -Math.PI / 2, anim: k > 0 ? Anim.slide : Anim.idle }
    },
  })
}
export function monkeyBars() {
  const start = performance.now()
  take({
    kind: 'monkey', walkOff: false, exit: { x: MONKEY.x1 + 0.8, z: MONKEY.z },
    at: () => {
      const t = (performance.now() - start) / 1000
      if (t > 6.5) return null
      const x = MONKEY.x0 + 0.3 + (MONKEY.x1 - MONKEY.x0 - 0.6) * Math.min(1, t / 6)
      return { x, y: HILL + MONKEY.y - 2.05 + Math.abs(Math.sin(t * 3.2)) * 0.06, z: MONKEY.z, ry: Math.PI / 2, anim: Anim.pullup }
    },
  })
}

/** Up the park tower, down a cable over the stage, and off at the landing tower in the back yard. */
export function rideZip(line: number) {
  const start = performance.now()
  const l = ZIP.lines[line]
  // Getting off before the cable puts you back at the foot of the park tower; after it, at the landing
  const exit = { x: ZIP.x + ZIP.half + 1.2, z: ZIP.z }
  take({
    kind: 'zip', walkOff: false, exit,
    at: () => {
      const p = zipAt(line, (performance.now() - start) / 1000)
      if (p?.moving) Object.assign(exit, l.exit)
      // Sat in the harness, hands up on the straps
      return p && { x: p.x, y: p.y, z: p.z, ry: p.ry, anim: p.moving ? Anim.swing : Anim.idle }
    },
  })
  toast(`Hold on! Zipping over the stage to ${l.name}.`)
}

/** The wheel stopped. Coins arrive by themselves; a prize goes in the bag. */
export function spun(m: Extract<ServerMsg, { t: 'spun' }>) {
  set({ spinAt: m.next })
  if (m.prize < 0) return toast('The wheel needs a rest. Come back a little later.')
  set({ spun: { prize: m.prize, coins: m.coins, item: m.item, pet: m.pet, piece: m.piece, key: nextKey() } })
  if (m.item) collect(m.item)
}
/** Shown once the wheel stops. */
export function spinText(s: NonNullable<ReturnType<typeof get>['spun']>): string {
  if (s.coins) return `You won ${s.coins} coins`
  if (s.pet) return `You won a pet: ${PETS[s.pet].name}`
  if (s.piece) return `You won the ${pieceOf(s.piece)?.piece.name ?? 'outfit piece'}. Try it on in the avatar editor`
  if (s.item) return `You won a ${ITEMS[s.item].name.toLowerCase()}`
  return SPIN_PRIZES[s.prize].label
}
export function won(m: Extract<ServerMsg, { t: 'prize' }>) {
  if (m.item) collect(m.item)
  set({ won: { item: m.item, pet: m.pet, key: nextKey() } })
  if (m.pet) reveal({ kind: 'booth', key: petKey(m.pet), title: PETS[m.pet].name, sub: 'A pet! It is in your phone’s Pets app.', rare: true })
  else if (m.item) reveal({ kind: 'booth', key: m.item, title: ITEMS[m.item].name, sub: 'It is in your bag.' })
  else blip('good')
}
/** The wheel has stopped: show what it landed on, big. */
export function revealSpin(s: NonNullable<ReturnType<typeof get>['spun']>) {
  const p = SPIN_PRIZES[s.prize]
  const rare = (!!p && 'rare' in p) || (s.coins ?? 0) >= 1000
  if (s.coins) return reveal({ kind: 'spin', coins: s.coins, title: `${s.coins} coins`, sub: 'Added to your wallet.', rare })
  if (s.pet) return reveal({ kind: 'spin', key: petKey(s.pet), title: PETS[s.pet].name, sub: 'A new pet friend.', rare })
  const piece = s.piece ? pieceOf(s.piece) : undefined
  if (piece) return reveal({ kind: 'spin', key: s.piece, title: piece.piece.name, sub: 'Try it on in the avatar editor.', rare })
  if (s.item) return reveal({ kind: 'spin', key: s.item, title: ITEMS[s.item].name, sub: 'It is in your bag.', rare })
  blip('good')
}
export function startCarnival(game: CarnivalGame) {
  send({ t: 'carnival', game })
}
export function winCarnival(game: CarnivalGame) {
  send({ t: 'carnivalWin', game })
}

/** Out with you, or back home. At most three at a time. */
export function togglePet(id: PetId) {
  const { pets } = get()
  const next = pets.includes(id) ? pets.filter((p) => p !== id) : [...pets, id]
  if (next.length > PET_MAX) return toast(`Up to ${PET_MAX} pets can come along. Send one home first.`)
  set({ pets: next })
  send({ t: 'pets', pets: next })
  blip('tap')
}

export function toggleContact(tag: string, on: boolean, name?: string) {
  if (!tag) return
  send({ t: 'contact', tag, on })
  toast(on ? `${name ?? 'They'} saved to your contacts` : `${name ?? 'Contact'} removed`)
}

export function saveOutfit(slot: number, name: string, look: AvatarLook) {
  if (slot < 0 || slot >= OUTFIT_SLOTS) return
  send({ t: 'outfit', slot, name, look })
}
export function wearOutfit(look: AvatarLook) {
  const s = get()
  if (!s.me) return
  send({ t: 'look', name: s.me.name, look })
  blip('good')
}

/** Free things from the store. */
export function takeFree(item: ItemId) {
  if (collect(item)) {
    blip('good')
    toast(`${ITEMS[item].name} added to your bag`)
  } else toast('You already have one')
}

/** Faces the camera at what you are sitting on, so rides look like rides. */
export const lookAhead = () => { if (seat.on && (seat.on.kind === 'coaster' || seat.on.kind === 'ferris' || seat.on.kind === 'zip')) cam.pitch = Math.max(cam.pitch, 0.05) }
