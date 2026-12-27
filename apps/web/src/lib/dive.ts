import { Anim, DIVE, DIVES, type Dive, type DiveKit, FLOAT, SWIM_Y, type ServerMsg, UNDER_Y, WATER, airOf, depthAt, hill } from '@winter-fest/shared'
import { blip, muffle, playAt } from './audio.ts'
import { drone } from './drone.ts'
import { send } from './net.ts'
import { type Ent, cam, ents, input, me, serverNow } from './runtime.ts'
import { type State, get, set, toast, uiBusy } from './store.ts'

/**
 * Diving in the river (Rin, 2026-12-27). The server says how long the air lasts, see shared/dive.ts. Here is how the
 * diver moves: where they look, up with the jump button and down with C, and up by themselves when the air is over.
 */
const own = {
  /** Under water until the surface is reached, also after the air is over. */
  on: false, rising: false, since: 0, vy: 0,
  /** Asked to go down, and no answer yet. */
  asked: 0,
  /** When there is breath for the next dive (performance time). */
  ready: 0,
  /** The second that was last counted out loud. */
  told: 0,
}
export const diving = () => own.on
export const swimming = () => me.anim === Anim.swim && !get().links.some((l) => l.follower === me.id)
/** Under the surface, told by where they are, so somebody led by the hand counts too. */
export const isUnder = (e: Ent) => (e.anim === Anim.swim || e.anim === Anim.wave) && e.pos.y < UNDER_Y

/** What a dive with this would have in seconds, 0 when it can't be. */
export const airWith = (kit: DiveKit, s: State = get()) => airOf(kit, (i) => s.stock[i], s.tank)
/** What one would dive with now: what was picked, or else the best there is. */
export const kitNow = (s: State = get()): DiveKit => (s.diveWith && airWith(s.diveWith, s) ? s.diveWith : airWith('gear', s) ? 'gear' : airWith('snorkel', s) ? 'snorkel' : 'breath')
const depthHere = () => depthAt(me.pos.x, me.pos.z, hill(me.pos.x, me.pos.z))
/** For the buttons: whether it can start here, and why not. */
export function diveState(): 'dive' | 'shallow' | 'rest' | 'under' | null {
  if (!swimming()) return null
  if (own.on) return 'under'
  return performance.now() < own.ready ? 'rest' : depthHere() < DIVE.deep ? 'shallow' : 'dive'
}
export const restLeft = () => Math.max(0, own.ready - performance.now())
export const isRising = () => own.rising

export function goUnder() {
  const how = diveState()
  if (how === 'shallow') return toast('Too shallow to dive here. Swim further out.')
  const now = performance.now()
  if (how !== 'dive' || now - own.asked < 1500) return
  own.asked = now
  send({ t: 'dive', kit: kitNow() })
}
/** Up to the surface, on your own. */
export function goUp() {
  if (own.on) own.rising = true
}
/** Air again. */
function emerge(there = true) {
  if (!own.on) return
  own.on = own.rising = false
  own.ready = performance.now() + DIVE.restMs
  own.vy = 0
  input.down = false
  input.keys.delete('KeyC')
  if (get().dives[me.id]) send({ t: 'dive', kit: null })
  if (there) playAt('plop', me.pos.x, WATER, me.pos.z, { vol: 0.8, ref: 5, pace: 0.7 })
}

export function diveWelcome(dives: Record<string, Dive> = {}, tank = 0) {
  // With a new connection the old dive is over, and one comes up
  if (own.on) own.rising = true
  own.asked = 0
  set({ dives, tank })
}
export function gotDive({ id, dive, tank }: Extract<ServerMsg, { t: 'dive' }>) {
  const { [id]: was, ...rest } = get().dives
  set({ dives: dive ? { ...rest, [id]: dive } : rest, ...(tank !== undefined && { tank }) })
  if (id !== me.id) {
    const e = ents.get(id)
    if (e && dive && !was) playAt('plop', e.pos.x, WATER, e.pos.z, { vol: 0.6, ref: 5, pace: 0.7 })
    return
  }
  own.asked = 0
  if (dive) {
    // They may have swum off while the answer was on its way
    if (!swimming() || depthHere() < FLOAT) return send({ t: 'dive', kit: null })
    Object.assign(own, { on: true, rising: false, since: performance.now(), vy: -1, told: 0 })
    playAt('plop', me.pos.x, WATER, me.pos.z, { vol: 0.9, ref: 5, pace: 0.6 })
    return
  }
  if (!own.on || own.rising) return
  own.rising = true
  if (was?.kit !== 'gear') return toast('Out of air! Up you go.')
  const { stock } = get()
  toast(stock.gasTank > 0 ? 'This tank is empty. You have another one for the next dive.' : 'Your gas tank is used up. Get a new one from the Store to dive with the gear again.')
}

/** Each frame, after everybody has moved: the sound, and what is left of a dive that something else ended, like a teleport. */
export function stepUnder() {
  muffle(isUnder(me) && !drone.on)
  if (own.on && me.anim !== Anim.swim && me.anim !== Anim.wave) emerge(false)
}

export const diveSpeed = (run: boolean) => DIVES[(own.on && get().dives[me.id]?.kit) || 'breath'].speed[run ? 1 : 0]
/** Metres a second, up and down. */
const V = { swim: 2.3, rise: 2.8, start: 2.1, startMs: 900 }
/** After each step while diving. `deep` is the water here. True while under. */
export function stepDive(deep: number, dt: number): boolean {
  if (!own.on) return false
  if (deep < FLOAT) { emerge(); return false }
  const now = performance.now()
  const age = now - own.since
  const busy = uiBusy() || drone.on
  const k = input.keys
  let want = 0
  if (own.rising) want = V.rise
  else if (age < V.startMs) want = -V.start
  else if (!busy) {
    const ahead = Math.max(-1, Math.min(1, (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - input.stick.y))
    // The camera hangs a little above you, so that much is still straight ahead
    const look = cam.photo && cam.selfie ? 0 : cam.pitch - 0.2
    want = (k.has('Space') || input.jumpHeld ? 1 : 0) - (k.has('KeyC') || input.down ? 1 : 0)
    if (!want && Math.abs(look) > 0.12) want = -ahead * Math.sin(look) * 1.5
    want = Math.max(-1, Math.min(1, want)) * V.swim
  }
  own.vy += (want - own.vy) * (1 - Math.exp(-5 * dt))
  const floor = hill(me.pos.x, me.pos.z) + 0.38
  me.pos.y = Math.max(Math.min(floor, SWIM_Y), me.pos.y + own.vy * dt)
  // Hanging in the water one is never quite still
  if (!want) me.pos.y += 0.06 * Math.sin(now / 700) * dt
  if (me.pos.y >= SWIM_Y - 0.04 && age > V.startMs) { me.pos.y = SWIM_Y; emerge(); return false }
  me.pos.y = Math.min(me.pos.y, SWIM_Y)
  const left = Math.ceil(((get().dives[me.id]?.until ?? 0) - serverNow()) / 1000)
  if (left > 0 && left <= 5 && left !== own.told && !own.rising) { own.told = left; blip('tick') }
  return true
}
