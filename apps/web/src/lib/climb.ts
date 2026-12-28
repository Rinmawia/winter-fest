import { Anim, CLIMB, STEP, WATER, boulderTop, byCliff, canClimb, climbLean, collide, footAt, gripAt, groundAt, hill, inFromRim } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { diving } from './dive.ts'
import { seat } from './fun.ts'
import { force } from './magic.ts'
import { type Ent, cam, emote, me, ride } from './runtime.ts'
import { get, toast } from './store.ts'

/**
 * Climbing boulders and the foot of cliffs (Rin, 2026-12-28), see shared/climb.ts for where. E, or a jump at the rock,
 * takes hold of it. Then forward is up, back is down, and the sides go round it. Over the edge of a boulder one stands
 * on it; a jump lets go. All codes for animations are in use, so it travels as hanging from a bar, and wherever there
 * is no bar the page draws it as climbing.
 */
const own = {
  on: false, y: 0, ry: 0, foot: 0, since: 0,
  /** Getting up over the edge: from where, to where and since when. */
  over: null as { x: number; y: number; z: number; to: { x: number; y: number; z: number }; at: number } | null,
  told: -1e9,
  /** Off a cliff, sliding down to where one can walk. */
  slides: false,
}
/** How long getting over the edge takes. */
const OVER_MS = 420
export const climbing = () => own.on || own.slides
/** Is somebody on a rock? The bars of the gym and the park are elsewhere. */
export const onRock = (e: Ent) => e.anim === Anim.pullup && byCliff(e.pos.x, e.pos.z, 1)

/** Both hands and nobody to hold on to are needed. */
const free = () => {
  const s = get()
  return !seat.on && !ride.on && !s.fly && !diving() && !s.spelled[me.id] && !force.hold && performance.now() > s.outUntil && !s.links.some((l) => l.leader === me.id || l.follower === me.id)
}
/** Over the climber's head, for the way off. It goes along with them. */
export const overHead: [number, number, number] = [0, 0, 0]
const inFront = (ry: number) => (!climbing() && free() ? canClimb(me.pos.x, me.pos.y, me.pos.z, ry) : null)
export function letGoOfRock() {
  own.slides = own.on && beyond() !== null
  own.on = false
  own.over = null
}
/** The nearest place to walk, while still beyond it on a cliff. */
function beyond() {
  const p = { x: me.pos.x, y: me.pos.y, z: me.pos.z }
  collide(p)
  return Math.hypot(p.x - me.pos.x, p.z - me.pos.z) > 0.3 ? p : null
}
function slide(dt: number): boolean {
  const to = beyond()
  if (!to || !free()) return (own.slides = false)
  const [dx, dz] = [to.x - me.pos.x, to.z - me.pos.z]
  const k = Math.min(1, (5 * dt) / Math.hypot(dx, dz))
  me.pos.x += dx * k
  me.pos.z += dz * k
  me.pos.y = Math.max(hill(me.pos.x, me.pos.z), me.pos.y - 8 * dt)
  me.anim = Anim.jump
  return true
}
/** Takes hold of the rock ahead, if there is one. */
export function grabRock(ry = me.ry): boolean {
  const g = inFront(ry)
  if (!g) return false
  own.on = true
  own.over = null
  own.y = Math.max(me.pos.y, WATER - 0.6) + 0.1
  own.ry = g.ry
  own.foot = footAt(me.pos.x, me.pos.z)
  own.since = performance.now()
  emote.until = 0
  force.x = force.z = 0
  // A low one is taken in one go
  const to = landing(me.pos.x, me.pos.y, me.pos.z, ry)
  if (to) own.over = { x: me.pos.x, y: me.pos.y, z: me.pos.z, to, at: own.since }
  blip('jump')
  return true
}
/** A jump at a rock too high to jump onto. */
export const jumpAtRock = (ry: number) => {
  const g = inFront(ry)
  return !!g && landing(g.x, me.pos.y, g.z, ry) === null && grabRock(ry)
}
/** Where one can stand up on top from here, or null while the edge is still too high. */
function landing(x: number, y: number, z: number, ry: number) {
  for (let d = 0.35; d <= 1.45; d += 0.1) {
    const [px, pz] = [x + Math.sin(ry) * d, z + Math.cos(ry) * d]
    const top = groundAt(px, pz, y + 1.1 - STEP)
    if (top < y + 0.15 || top > y + 1.1) continue
    // The bank at the foot of a rock is no top
    if (boulderTop(px, pz, top + 0.02) === null && (!own.on || y < own.foot + 1)) continue
    const p = { x: px, y: top, z: pz }
    collide(p)
    if (Math.hypot(p.x - px, p.z - pz) < 0.03 && Math.abs(groundAt(p.x, p.z, top) - top) < 0.05) return inFromRim(p)
  }
  return null
}
function told(text: string) {
  const now = performance.now()
  if (now - own.told < 8000) return
  own.told = now
  toast(text)
}

/**
 * A frame on the rock. `x` and `z` are the stick, or the keys. True while hanging on; it lets go by itself where the
 * rock ends or somebody else has a say.
 */
export function stepClimb(dt: number, x: number, z: number, run: boolean, jump: boolean): boolean {
  if (own.slides) return slide(dt)
  if (!own.on) return false
  const now = performance.now()
  if (!free() || force.kick) { letGoOfRock(); return false }
  me.pose.aim = 0
  const o = own.over
  if (o) {
    // Up first, then forward
    const k = Math.min(1, (now - o.at) / OVER_MS)
    const [up, on] = [1 - (1 - k) ** 2, k * k]
    me.pos.set(o.x + (o.to.x - o.x) * on, o.y + (o.to.y - o.y) * up, o.z + (o.to.z - o.z) * on)
    me.anim = k < 0.7 ? Anim.pullup : Anim.idle
    if (k < 1) return true
    letGoOfRock()
    return false
  }
  if (jump && now - own.since > 250) {
    letGoOfRock()
    if (own.slides) return slide(dt)
    // Away from the rock, with a little spring
    force.x = -Math.sin(own.ry) * 4.5
    force.z = -Math.cos(own.ry) * 4.5
    force.kick = 4
    blip('jump')
    return false
  }
  const speed = (run ? CLIMB.fast : CLIMB.up) * dt
  const dead = (v: number) => (Math.abs(v) < 0.15 ? 0 : Math.max(-1, Math.min(1, v)))
  const up = -dead(z) * speed
  // Seen from the front, as in a selfie, left is the other way
  const side = dead(x) * speed * 0.8 * (Math.cos(cam.yaw + Math.PI - own.ry) < 0 || (cam.photo && cam.selfie) ? -1 : 1)
  const [ux, uz] = [Math.sin(own.ry), Math.cos(own.ry)]
  const floor = Math.max(hill(me.pos.x, me.pos.z), WATER - 0.6)
  if (up < 0 && own.y + up <= floor + 0.05) { letGoOfRock(); return own.slides && slide(dt) }
  if (up > 0) {
    const to = landing(me.pos.x, own.y, me.pos.z, own.ry)
    if (to) {
      own.over = { x: me.pos.x, y: me.pos.y, z: me.pos.z, to, at: now }
      me.anim = Anim.pullup
      return true
    }
  }
  const tryAt = (s: number, u: number) => gripAt(me.pos.x - uz * s, own.y + u, me.pos.z + ux * s, own.ry, own.foot)
  // Where the one way ends, the other may still go on
  let [rose, g] = [up, tryAt(side, up)]
  if (!g && side) g = tryAt(0, up)
  if (!g && up) { rose = 0; g = tryAt(side, 0) ?? tryAt(0, 0) }
  if (!g) { letGoOfRock(); return own.slides && slide(dt) }
  if (up > 0 && !rose && g.kind === 'cliff') told('That is as high as you can climb here.')
  own.y += rose
  const k = 1 - Math.exp(-12 * dt)
  // Bumps are taken gently
  const [dx, dz] = [g.x - me.pos.x, g.z - me.pos.z]
  me.pos.x += dx * k
  me.pos.z += dz * k
  me.pos.y += (own.y - me.pos.y) * k
  own.ry += Math.atan2(Math.sin(g.ry - own.ry), Math.cos(g.ry - own.ry)) * k * 0.6
  me.ry = own.ry
  overHead[0] = me.pos.x
  overHead[1] = me.pos.y + 2.75
  overHead[2] = me.pos.z
  me.anim = Anim.pullup
  return true
}

/** Each frame, for everybody: how somebody on a rock moves their hands and feet, and how far they lean to it. */
export function poseOnRock(e: Ent, went: number, fell: number, dt: number) {
  const on = onRock(e)
  if (on) {
    e.pose.climbed = (e.pose.climbed ?? 0) + Math.min(3, Math.hypot(went, fell)) * dt
    e.pose.lean = (e.pose.lean ?? 0) + (climbLean(e.pos.x, e.pos.y, e.pos.z, e.ry) - (e.pose.lean ?? 0)) * (1 - Math.exp(-7 * dt))
  } else if (e.pose.lean) e.pose.lean = e.pose.lean < 0.01 ? 0 : e.pose.lean * Math.exp(-14 * dt)
  e.pose.climbs = on
}

type Offer = (x: number, z: number, reach: number, key: string, label: string, run: () => void, y?: number) => void
export function climbOffers(offer: Offer) {
  const g = me.anim === Anim.jump ? null : inFront(me.ry)
  if (!g) return
  offer(me.pos.x + Math.sin(me.ry) * 0.9, me.pos.z + Math.cos(me.ry) * 0.9, 1.2, 'climb', g.kind === 'boulder' ? 'Climb the rock' : 'Climb the cliff', () => grabRock(), me.pos.y + 2)
}
