import { type StoreTab, collect, dropItem, get, nextKey, set, toast } from './store.ts'
import { JOBS, RIDES, gateFor, inKawnchei, type JobOffer, type MyJob, type ServerMsg, WORK_ITEM, type Way, follow, groundAt, hill, lapsTo, metresOn, wayTo, RN, RN_LAP, RN_RISE, inArena } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { ents, me, ride } from './runtime.ts'
import { saveLocal } from './cookies.ts'

/** How long a new request stays on a rider's screen. It waits in the app after that. */
export const OFFER_MS = 25_000
/** The card at the end of a trip. The customer picks stars on it, so theirs stays longer, and in the app after that. */
const DONE_MS = { rider: 20_000, customer: 60_000 }

/** You are the rider of a job right now. */
export const working = (s = get()) => s.job?.role === 'rider'
/** Somebody sits behind you on your scooter. */
export const hasPassenger = (s = get()) => s.links.some((l) => l.kind === 'ride' && l.leader === s.myId)
/** You sit behind a rider. */
export const isPassenger = (s = get()) => s.links.some((l) => l.kind === 'ride' && l.follower === s.myId)
/** Riders ride there and passengers sit still: says so, and is true, when a teleport is out of the question. */
export function mustRide() {
  if (isPassenger()) toast('You are on the scooter. Get off first, in Taxi & food on your phone.')
  else if (working()) toast('No teleporting on a job. Follow the arrow, or give the job up in the Hnaruak app.')
  else return false
  return true
}

// ---- The Store and its deliveries ----

/** Up on the hill and down at the river the Store is closed, so everything from it comes as a delivery (Rin, 2026-12-26). */
export const onHill = (s = get()) => s.zone === 'tlang' || s.zone === 'river'
/** Opens Taxi & food on one of the Store's shelves, with these already in the order. */
export function orderIn(aisle: StoreTab, keys: string[] = []) {
  set((s) => ({ modal: null, bag: false, emotes: false, phone: 'taxi', taxiTab: 'store', aisle: aisle === 'items' ? 'weapons' : aisle, cart: { ...s.cart, ...Object.fromEntries(keys.map((k) => [k, 1])) } }))
}
/** The Store itself, or its shelves in Taxi & food where it is closed. */
export function openStore(tab: StoreTab) {
  if (!onHill()) return set({ phone: null, emotes: false, modal: { k: 'store', tab } })
  toast('The Store is far away from here. Order what you need and it is brought to you.')
  orderIn(tab)
}

// ---- What the server says ----

export function gotRider(card: Extract<ServerMsg, { t: 'rider' }>['card']) {
  const was = get().rider
  set({ rider: card, ...(!card.duty && { jobs: [], jobAsks: [] }) })
  keepBike()
  if (card.signed && !was.signed) blip('good')
}
/** The scooter and its helmet belong to the job: in the bag of everybody who signed up, and of nobody else. */
export function keepBike() {
  const { rider, items } = get()
  if (rider.signed) collect(WORK_ITEM)
  else if (items.includes(WORK_ITEM)) { if (get().hold === WORK_ITEM) ride.on = false; dropItem(WORK_ITEM) }
}
export function gotOffers(jobs: JobOffer[]) {
  const s = get()
  const known = new Set(s.jobs.map((j) => j.id))
  const fresh = jobs.filter((j) => !known.has(j.id))
  if (fresh.length) blip('ping')
  const open = new Set(jobs.map((j) => j.id))
  set({ jobs, jobAsks: [...s.jobAsks.filter((a) => open.has(a.id)), ...fresh.map((j) => ({ id: j.id, until: Date.now() + OFFER_MS }))].slice(-3) })
}
export function gotJob(job: MyJob | null) {
  const was = get().job
  // You are on: remember both ends, to go there again or back
  if (job?.kind === 'ride' && job.role === 'customer' && job.stage === 'drop' && (was?.id !== job.id || was.stage !== 'drop')) keepRecent(job.to, job.from)
  // The order is on its way in, so the next one starts empty
  if (job?.kind === 'food' && job.role === 'customer' && was?.id !== job.id) set({ cart: {} })
  set({ job, ...(job && { jobAsks: [], jobDone: null }) })
  // Riders are led by their job, and passengers do not steer
  if (job && (job.role === 'rider' || (job.kind === 'ride' && job.stage === 'drop'))) set({ goal: null })
  if (!job) { guide.way = null; guide.pts = []; return }
  // A rider is on the scooter at once, helmet on
  if (job.role === 'rider' && was?.id !== job.id) {
    collect(WORK_ITEM)
    ride.v = 0
    ride.on = true
    set({ hold: WORK_ITEM, armed: false, scope: false, reload: null, phone: null, modal: null, bag: false, fly: false, following: null })
    blip('good')
  }
}
export function gotJobAt(m: Extract<ServerMsg, { t: 'jobAt' }>) {
  const { job } = get()
  if (job) set({ job: { ...job, at: { x: m.x, z: m.z }, left: m.left, meet: m.meet } })
}
export function gotJobNews(m: Extract<ServerMsg, { t: 'jobNews' }>) {
  blip(m.good === false ? 'bad' : 'ping')
  toast(m.text)
}
export function gotJobDone(m: Extract<ServerMsg, { t: 'jobDone' }>) {
  blip('tada')
  for (const i of m.free ?? []) collect(i)
  if (m.role === 'customer' && !m.helped) set({ rate: { id: m.id, kind: m.kind, name: m.name } })
  // What was said on the way is over, and would cover the card
  set({ toasts: [], jobDone: { id: m.id, kind: m.kind, role: m.role, name: m.name, fare: m.fare, bonus: m.bonus, helped: m.helped, until: Date.now() + DONE_MS[m.role], key: nextKey() } })
}

export function gotRated(id: number) {
  const s = get()
  set({ rate: s.rate?.id === id ? null : s.rate, jobDone: s.jobDone?.role === 'customer' && s.jobDone.id === id ? null : s.jobDone })
  if (s.rate?.id === id) { blip('good'); toast('Thank you! Your rating was sent.') }
}

// ---- The No Vehicle Zone ----

/** Vehicles have to stay out of Ramhlun North, and this spot is in it. */
export const noWheelsAt = (z: number) => get().noVehicles && inKawnchei(z)
export function gotZone(on: boolean) {
  if (get().noVehicles === on) return
  set({ noVehicles: on })
  blip('ping')
  toast(on ? 'Ramhlun North is a No Vehicle Zone now. Come for a walk: OTB is dancing in the street, and there are a dance floor and a secondhand sale!' : 'Vehicles may ride into Ramhlun North again.')
  // Whoever has somebody on the back seat is set down at the entrance, for the passenger cannot walk
  const gate = hasPassenger() && gateFor({ x: me.pos.x, z: me.pos.z }, on)
  if (gate) { me.pos.set(gate.x, groundAt(gate.x, gate.z, 1), gate.z); ride.v = 0 }
}
let told = 0
let walkedIn = false
/** How far before the fence wheels stop. */
const EDGE = RN.z1 + 0.6
/** Every step: riders on a job stop at the entrance, everybody else gets off there and walks in. */
export function keepOut() {
  if (!get().noVehicles) { walkedIn = false; return }
  const s = get()
  const z = me.pos.z
  const on = ride.on && s.hold !== null && !!RIDES[s.hold]
  if (z >= EDGE || inArena(z)) {
    // Back outside, a rider on a job gets on again
    if (walkedIn && !on && working(s) && s.hold === WORK_ITEM) { ride.on = true; ride.v = 0 }
    walkedIn = false
    return
  }
  if (on) {
    const job = working(s) && !walkedIn && z > RN.z1 - 2
    if (job) { me.pos.z = EDGE; ride.v = 0 } else { ride.on = false; ride.v = 0 }
    if (performance.now() - told > 5000) {
      told = performance.now()
      blip('bad')
      toast(job ? 'No Vehicle Zone. Riders wait here at the entrance.' : 'No Vehicle Zone. You got off to walk.')
    }
    if (job) return
  }
  walkedIn = true
}

// ---- Places to go again ----

export const MAX_PLACES = 12
type Place = { name: string; x: number; z: number }
export const same = (a: Place, b: Place | null) => b !== null && Math.hypot(a.x - b.x, a.z - b.z) < 2
/** Your own places are kept in this browser. */
export function savePlaces(places: Place[]) {
  set({ places })
  saveLocal('places', places)
}
/** The newest first, each spot once. */
function keepRecent(...ends: Place[]) {
  const fresh = ends.map(({ name, x, z }) => ({ name, x, z }))
  const recent = [...fresh, ...get().recent].filter((p, i, all) => all.findIndex((o) => same(o, p)) === i).slice(0, 6)
  set({ recent })
  saveLocal('recentPlaces', recent)
}

/** Both ends of the job and where your directions lead, on the phone's map. */
export function jobPins(s: { job: MyJob | null; goal: Place | null }): { x: number; z: number; c: string; t: string }[] {
  const { job } = s
  if (!job) return s.goal ? [{ x: s.goal.x, z: s.goal.z, c: '#ffc400', t: s.goal.name }] : []
  const other = job.other && ents.get(job.other.id)
  const rider = job.role === 'customer' && job.stage !== 'open' ? other?.pos ?? job.at : undefined
  const goal = job.role === 'rider' ? job.at : job.kind === 'ride' ? job.to : undefined
  return [...(s.goal ? [{ x: s.goal.x, z: s.goal.z, c: '#ffc400', t: s.goal.name }] : []), ...(goal ? [{ x: goal.x, z: goal.z, c: '#ffc400', t: job.role === 'rider' ? 'Next stop' : job.to.name }] : []), ...(rider ? [{ x: rider.x, z: rider.z, c: '#5ff0b0', t: job.kind === 'food' ? 'Your rider' : 'Your driver' }] : [])]
}

// ---- The way there ----

const REPLAN_M = 2
const REPLAN_MS = 900
/** The way to the rider's next stop, or to the spot you asked directions to: points from here on, a street's lap unwrapped, and the metres left. */
export const guide: { way: Way | null; pts: { x: number; z: number }[]; left: number; at: number; planned: number } = { way: null, pts: [], left: 0, at: 0, planned: 0 }
/** Arrows and a line on the map to a spot, for anybody on foot or on wheels of their own. */
export function startWay(goal: Place) {
  guide.way = null
  guide.at = 0
  set({ goal, phone: null })
  blip('tap')
}
export function stopWay() {
  guide.way = null
  guide.pts = []
  set({ goal: null })
}
/** A few times a second is plenty: finding where to turn is quick, finding the way itself is not. */
export function stepGuide(now: number) {
  if (now - guide.at < 220) return
  guide.at = now
  const { job, goal } = get()
  const to = job?.role === 'rider' ? job.at : goal
  // Nothing leads out of the arena on foot
  if (!to || inArena(me.pos.z)) { guide.way = null; guide.pts = []; return }
  if (to === goal && Math.hypot(goal.x - me.pos.x, goal.z - me.pos.z) < JOBS.reach && Math.abs(me.pos.y - floorAt(me.pos.x, me.pos.z)) < 2) {
    stopWay()
    blip('good')
    toast(`You are there: ${goal.name}`)
    return
  }
  const w = guide.way
  if (!w || (Math.hypot(w.x - to.x, w.z - to.z) > REPLAN_M && now - guide.planned > REPLAN_MS)) {
    guide.way = wayTo(to.x, to.z)
    guide.planned = now
  }
  guide.left = metresOn(guide.way!, me.pos.x, me.pos.z)
  guide.pts = follow(guide.way!, me.pos.x, me.pos.z, 60)
}
let line: { x: number; z: number }[] = []
let lineAt = 0
/** The rider's whole way, for the phone's map. `guide.pts` only looks a little ahead. */
export function wayLine(now: number): { x: number; z: number }[] {
  if (!guide.way) return (line = [])
  if (line.length && now - lineAt < 400) return line
  lineAt = now
  return (line = [{ x: me.pos.x, z: me.pos.z }, ...follow(guide.way, me.pos.x, me.pos.z)])
}
/** The ground under a point of the way, past the ends of Ramhlun North too. */
export function floorAt(x: number, z: number) {
  const lap = z < RN.z1 && !inArena(z) ? (x < RN.x0 ? -1 : x > RN.x1 ? 1 : 0) : 0
  const on = x - lap * RN_LAP
  return groundAt(on, z, hill(on, z) + 0.4) - lap * RN_RISE
}
/** On the street, a spot past its end is just next door. */
const near = (p: { x: number; z: number }) => (p.z < RN.z1 && me.pos.z < RN.z1 && !inArena(p.z) ? p.x + lapsTo(p.x, me.pos.x) * RN_LAP : p.x)

/** What the big marker in the world stands over, and what it says. */
export function marker(): { text: string; x: number; y: number; z: number; tone: 'you' | 'work' } | null {
  const { job, goal } = get()
  const over = (p: { x: number; z: number } | undefined, up: number) => (p ? { x: near(p), y: floorAt(near(p), p.z) + up, z: p.z } : null)
  const other = job?.other && ents.get(job.other.id)
  const head = (p?: { x: number; z: number }) => (other && !inArena(other.pos.z) ? { x: other.pos.x, y: other.pos.y + 2.75, z: other.pos.z } : over(p, 2.75))
  const put = (text: string, tone: 'you' | 'work', p: { x: number; y: number; z: number } | null) => p && { text, tone, ...p }
  if (!job || job.stage === 'open') return goal && !inArena(me.pos.z) ? put(goal.name, 'work', over(goal, 3)) : null
  if (job.role === 'customer') {
    // On the back seat, the marker shows where you are going instead
    if (job.kind === 'ride' && job.stage === 'drop') return put(job.to.name, 'you', over(job.to, 3))
    // Vehicles stay out of the kawnchei, so it is you who comes to the entrance
    if (job.meet) return put(job.kind === 'ride' ? 'Meet your driver here' : 'Pick up your order here', 'you', over(job.meet, 3))
    return put(job.kind === 'ride' ? 'Your driver' : job.stage === 'pickup' ? 'Your rider' : 'Your order', 'you', head(job.at))
  }
  if (job.kind === 'food' && job.stage === 'pickup') return put('Pick up the order', 'work', over(job.at ?? job.from, 3))
  if (job.kind === 'ride' && job.stage === 'drop') return put('Drop off here', 'work', over(job.to, 3))
  return put(job.kind === 'food' ? 'Deliver here' : 'Your passenger', 'work', head(job.at))
}
/** Where the next stop is as seen on screen: 0 is straight ahead, clockwise in radians. Null when there is nothing to point at. With `own` it is for the directions you asked for, not for a job. */
export function bearing(yaw: number, own = false): number | null {
  const m = own ? null : marker()
  // Riders and your own directions are led round corners, customers just look
  const p = guide.pts.length && (own || working()) ? ahead(6) : m
  if (!p) return null
  const dx = p.x - me.pos.x
  const dz = p.z - me.pos.z
  return Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw))
}
/** The point `d` metres along the way. */
export function ahead(d: number): { x: number; z: number } | null {
  let x = me.pos.x
  let z = me.pos.z
  for (const p of guide.pts) {
    const l = Math.hypot(p.x - x, p.z - z)
    if (l >= d) return { x: x + ((p.x - x) * d) / l, z: z + ((p.z - z) * d) / l }
    d -= l
    x = p.x
    z = p.z
  }
  return guide.pts.length ? { x, z } : null
}
