import { useFrame } from '@react-three/fiber'
import type { Close, Link } from '@winter-fest/shared'
import { kiteUp } from '@winter-fest/shared'
import { reach } from '../lib/farSight.ts'
import { kites } from '../lib/kite.ts'
import { isFloaty, IN_TENT, solidAt, KISS_MS, LYING, RESTING, RUAI_PLATE, atRuaiTable, Anim, type AvatarLook, BOUNCE, FLY, LIFT_UP, PHUNG_LOAD, SPELL_SPEED, zoneAt, hill, PLAYER_R, RIDES, RN, RN_LAP, RN_RISE, inArena, lapsTo, STEP, TEAMS, tallOf, collide, groundAt, teamOf } from '@winter-fest/shared'
import { memo, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { portraitOn } from './portraitLens.ts'
import { aiming, closeNow, endKiss, fire, follow, hopOff, inKiss, inMatch, letGo, pointing, turning } from '../lib/actions.ts'
import { type Dancer, blip, otbMusic, updateListener } from '../lib/audio.ts'
import { GFX } from '../lib/gfx.ts'
import { keepOut } from '../lib/jobs.ts'
import { sendMove } from '../lib/net.ts'
import { leaveSeat, seat } from '../lib/fun.ts'
import { handGap, handSwap } from '../lib/bench.ts'
import { heldInPod, outOfShot } from '../lib/pod.ts'
import { lockedHint } from '../lib/pods.ts'
import { drone, flyDrone, carryDrone } from '../lib/drone.ts'
import { gunUp, inEyes, own } from '../lib/firstPerson.ts'
import { filming } from '../lib/filming.ts'
import { STREET_LOUD, streetOtb } from '../lib/otb.ts'
import { roundCamps, stepCamps } from '../lib/camp.ts'
import { diveSpeed, isUnder, stepUnder } from '../lib/dive.ts'
import { stayOnBridge, stepRiver, stepWater, stickToCraft, wading } from '../lib/river.ts'
import { roundPile } from '../lib/pile.ts'
import { stepFloor } from '../lib/floor.ts'
import { stickToRide } from '../lib/rides.ts'
import { drunk } from '../lib/tipsy.ts'
import { climbing, jumpAtRock, letGoOfRock, poseOnRock, stepClimb } from '../lib/climb.ts'
import { type Ent, cam, detail, emote, ents, glide, input, me, ride, serverNow } from '../lib/runtime.ts'
import { get, hueOf, isBare, isContact, set, toast, uiBusy, useStore } from '../lib/store.ts'
import { canFly, PUSH_FADE, force, stepAuras, wanding } from '../lib/magic.ts'
import { CREATURE_TOP, Creature, Magic, stepLegends } from './Magic.tsx'
import { Pets } from './Pets.tsx'
import { MIDDLE, MOUTH, MOUTH_HIP, RAISE, kissBend, kissLeans, sizeOf } from './body.ts'
import { Avatar, striking } from './Avatar.tsx'
import { JOINT } from './wardrobe.ts'
import { Crowd } from './Crowd.tsx'
import { crisp, write } from './crisp.ts'
import { feed, shotOf } from './feed.ts'
import { FONT, blobMat, makeCanvas, wrap } from './prims.tsx'
/** Who is doing the OTB dance this frame, for its music. */
const dancers = new Map<string, Dancer>()

/** Where each pair's hands meet, by follower, kept so no vector is made every frame. */
const grips = new Map<string, THREE.Vector3>()
let vy = 0
/** Floating in the river in a life jacket, or diving in it. */
let swims = false
let grounded = true
/** Jumping feels best when it forgives a press a moment early, or a moment after walking off an edge. */
let groundAt_ = 0
let pressAt = 0
/** When the super trampoline last cheered, so it does not on every bounce. */
let superAt = -1e9
/**
 * Flying off the super trampoline: a slow, floaty arc to about 24 metres, the most a position can
 * carry, so you see the whole fest from above. The camera tips down to look at it.
 */
let soar = false
const SOAR = { v: 26, up: 14, down: 10, fall: 15, top: 29.4, pitch: 0.8 }
const JUMP = { v: 7.4, up: 20, cut: 40, down: 34, fall: 22, buffer: 130, coyote: 110 }
/** Moving while sitting or lying on the ground: metres a second, and how quickly the body turns with the camera while Rotate is on (a lying one is long, so it swings slowly). Only a jump puts you back on your feet. */
const SCOOT: Partial<Record<number, { speed: number; turn: number }>> = { [Anim.sit]: { speed: 1.5, turn: 10 }, [Anim.lie]: { speed: 1.1, turn: 6 } }
/** Whether something solid is where the head of somebody lying here would be. */
const headIn = () => solidAt(me.pos.x - Math.sin(me.ry) * 1.5, me.pos.y + 0.5, me.pos.z - Math.cos(me.ry) * 1.5)
/**
 * Turns whoever sits or lies on the ground round their own middle: the hips when sitting, half way up the body when
 * lying, and between the two when hand in hand. Lying, it stops where the head or the feet would go into something or over an edge.
 */
function turnDown(by: number, lying: boolean) {
  const { links, players } = get()
  const l = links.find((x) => x.kind === 'hands' && x.leader === me.id)
  const back = lying ? MIDDLE * sizeOf(tallOf(players[me.id]?.look)) : 0
  const side = l ? (handGap(l) * handSwap(l)) / 2 : 0
  const { x: x0, z: z0 } = me.pos
  const ry0 = me.ry
  const wasIn = lying && headIn()
  const mx = x0 + Math.cos(ry0) * side - Math.sin(ry0) * back
  const mz = z0 - Math.sin(ry0) * side - Math.cos(ry0) * back
  me.ry += by
  me.pos.x = mx - Math.cos(me.ry) * side + Math.sin(me.ry) * back
  me.pos.z = mz + Math.sin(me.ry) * side + Math.cos(me.ry) * back
  const { x, y, z } = me.pos
  if ((lying && !wasIn && headIn()) || (solidAt(x, y + 0.5, z) && !solidAt(x0, y + 0.5, z0)) || Math.abs(groundAt(x, z, y) - groundAt(x0, z0, y)) > STEP) { me.pos.x = x0; me.pos.z = z0; me.ry = ry0 }
}
let hintAt = -1e9
function jumpHint() {
  const now = performance.now()
  if (now - hintAt < 20_000) return
  hintAt = now
  toast('Jump to stand up.')
}
const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

/** How far you can look round in first person before the body turns too, while somebody holds on to you. */
const NECK = 1.3
/** Your heading a frame ago, and what was turning it, for the view through your eyes. */
const turnedBy = { ry: 0, by: '' }
/** In first person the view goes along with whatever turns the body: a ride, a boat, or the one you follow. You still look around freely on top of that. */
function turnEyes(dt: number) {
  const s = get()
  const by = !inEyes(s) ? '' : seat.on ? seat.on.kind : me.pose.aboard ? 'aboard' : s.links.some((l) => l.follower === me.id) ? 'hand' : s.following || force.hold ? 'feet' : ''
  if (by === 'feet') cam.yaw += angleTo(cam.yaw, me.ry + Math.PI) * (1 - Math.exp(-5 * dt))
  // Sitting down somewhere, you look ahead
  else if (by && by !== turnedBy.by) cam.yaw = me.ry + Math.PI
  else if (by) cam.yaw += angleTo(turnedBy.ry, me.ry)
  turnedBy.ry = me.ry
  turnedBy.by = by
}

/** Whether a Phung is on your shoulders, to say so once. */
let loaded = false

function stepMe(dt: number) {
  const s = get()
  // Splatted in a match: stuck until you are back in
  // In a match, nobody moves before the round starts, and a splatted player waits for the next one
  // Turned into something by a spell: rocks and trees stay put, frogs and rats are slow
  const spell = inMatch(s) ? undefined : s.spelled[me.id]
  const rooted = !!spell && !SPELL_SPEED[spell]
  if (s.fly && !canFly(s)) set({ fly: false })
  // Called by a chief or frightened by a Phung: your feet are not your own for a moment
  if (force.hold && (performance.now() > force.hold.until || spell || inMatch(s))) force.hold = null
  const held_ = force.hold
  const waiting = inMatch(s) && (s.war.stage !== 'fight' || s.war.out.includes(me.id))
  // Whatever happens to the avatar, the drone still flies
  const busy = uiBusy() || (!drone.on && (performance.now() < s.outUntil || waiting || rooted || !!held_))
  let x = 0
  let z = 0
  if (!busy) {
    const k = input.keys
    x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + input.stick.x
    z = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) + input.stick.y
  }
  const tapped = !busy && !drone.on && input.jump
  const held = !busy && !drone.on && (input.keys.has('Space') || input.jumpHeld)
  input.jump = false
  const now = performance.now()
  if (tapped) pressAt = now

  if (drone.on) {
    // The keys fly the camera; the avatar is left to itself, so it lands from a jump, goes on dancing or stays on its ride
    const k = input.keys
    const y = (k.has('Space') || k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') || k.has('KeyC') ? 1 : 0) + input.droneY
    const boost = k.has('ShiftLeft') || k.has('ShiftRight') || input.sprint
    flyDrone(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, z)), Math.max(-1, Math.min(1, y)), dt, boost)
    x = z = 0
  } else if (drone.mini) flyDrone(0, 0, input.droneY, dt)
  // Either of the two moving is the end of a kiss or a hug, also while sitting, lying or on a ride
  if (Math.hypot(x, z) > 0.2 && inKiss()) endKiss()
  const led = s.links.find((l) => l.follower === me.id)
  // Someone took your hand on a bench: from now on you sit where they do
  if (led && (seat.on?.kind === 'bench' || seat.on?.kind === 'bed')) seat.on = null
  // Riding beside your partner, the ride holds you, not their hand
  if (led && !(seat.on && led.kind !== 'dance')) {
    letGoOfRock()
    force.x = force.z = force.kick = 0
    // Getting off a scooter is asked for in the app, so a jump does not end a trip by accident
    if (tapped && led.kind !== 'ride') letGo()
    vy = 0
    me.pose.aim = led.kind === 'carry' && aiming() ? -cam.pitch : 0
    // A dance partner picks their own moves, and sways in between
    if (led.kind === 'dance') me.anim = performance.now() < emote.until ? emote.code : Anim.duet
    // In the photobooth you strike your own pose, still holding on
    else if (heldInPod(led, s)) me.anim = performance.now() < emote.until ? emote.code : Anim.idle
    else emote.until = 0
    return
  }

  let mag = Math.min(1, Math.hypot(x, z))
  if (seat.on) {
    swims = false
    const on = seat.on
    // Off a bench, a chair or a mat you jump, as you do from the ground
    const settled = on.kind === 'bench' || on.kind === 'bed'
    if (settled && mag > 0.35 && now - on.since > 400) jumpHint()
    const off = !on.lock && (tapped || (on.walkOff && !settled && mag > 0.35 && now - on.since > 400))
    if (on.lock && tapped && on.kind !== 'craft') lockedHint()
    const at = off && leaveSeat() ? null : on.at(serverNow())
    if (seat.on && !at) leaveSeat(true)
    if (at) {
      me.pos.set(at.x, at.y, at.z)
      me.ry = at.ry
      me.anim = at.anim
      me.tilt = at.pitch || at.roll ? { pitch: at.pitch ?? 0, roll: at.roll ?? 0 } : undefined
      vy = 0
      grounded = true
      return
    }
    pressAt = 0
  }
  const run = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || input.sprint
  if (climbing()) {
    if (stepClimb(dt, x, z, run, tapped)) {
      if (s.following) follow(null)
      vy = 0
      grounded = swims = soar = false
      pressAt = groundAt_ = 0
      return
    }
    // On its feet again, or falling from here
    grounded = true
    pressAt = 0
  }
  // Sitting or lying you stay down and scoot along. Not on wheels, in the air or in a match
  const scoot = now < emote.until && !ride.on && !s.fly && !inMatch(s) ? SCOOT[emote.code] : undefined
  let speed = (scoot ? scoot.speed : run ? 8.5 : 5.5) * mag
  let dir = 0
  if (mag > 0.08) {
    // Screen-relative input to world heading
    const sin = Math.sin(cam.yaw)
    const cos = Math.cos(cam.yaw)
    dir = Math.atan2(x * cos + z * sin, -x * sin + z * cos)
    // A selfie camera looks back at you, so the controls turn round with it
    if (cam.photo && cam.selfie) dir += Math.PI
    if (scoot) jumpHint()
    else emote.until = 0
    if (s.following) follow(null)
  } else if (s.following) {
    const t = ents.get(s.following)
    const dx = t ? t.pos.x - me.pos.x : 0
    const dz = t ? t.pos.z - me.pos.z : 0
    const d = Math.hypot(dx, dz)
    if (!t || d > 45) follow(null)
    else if (d > 2) {
      mag = 1
      speed = Math.min(8.5, 3 + (d - 2) * 3)
      dir = Math.atan2(dx, dz)
      emote.until = 0
    }
  }
  if (rooted) mag = 0
  if (held_) {
    const dx = held_.x - me.pos.x
    const dz = held_.z - me.pos.z
    // Whoever is stuck behind something bows from where they are
    if (Math.hypot(dx, dz) < 0.25 || now - held_.since > 2600) held_.there = true
    if (held_.there) {
      me.ry += angleTo(me.ry, held_.face) * (1 - Math.exp(-12 * dt))
      emote.code = held_.anim
      emote.until = held_.until
    } else { mag = 1; speed = 6.5; dir = Math.atan2(dx, dz) }
  }
  // A Phung on the shoulders: every step is work, and there is no running
  const heavy = s.links.some((l) => l.kind === 'carry' && l.leader === me.id && s.players[l.follower]?.look.legend === 'phung')
  if (heavy !== loaded) { loaded = heavy; if (heavy) toast('A Phung is very, very heavy. You can barely walk.') }
  if (spell) speed = Math.min(speed, SPELL_SPEED[spell] ?? 0)
  const flying = get().fly
  if (flying) speed = (run ? FLY.fast : FLY.speed) * mag
  if (heavy) speed = Math.min(speed, 5.5) * PHUNG_LOAD
  const from = { x: me.pos.x, z: me.pos.z }
  // Through the water it goes slower, and swimming slower still. Nobody rides in there
  if (!flying) speed = swims ? Math.min(speed, diveSpeed(run) * mag) : speed * wading()
  if (ride.on && wading() < 0.85) hopOff()
  const moving = mag > 0.08
  // Facing is spoken for while aiming or framing a selfie, so walking turns into sidestepping
  const aim = aiming()
  // In first person the body faces where you look, so walking sideways or back is just that. On wheels or led by the feet it goes its own way
  const eyes = !aim && !scoot && !ride.on && !s.following && !held_ && inEyes(s)
  const strafe = aim || eyes || !!scoot || (cam.photo && cam.selfie)
  if (aim) me.ry += angleTo(me.ry, cam.yaw + Math.PI) * (1 - Math.exp(-22 * dt))
  else if (eyes) {
    // Hand in hand, standing still, only the head turns at first, or you could never look at each other
    const off = angleTo(me.ry, cam.yaw + Math.PI)
    const free = !moving && s.links.some((l) => l.leader === me.id) ? NECK : 0
    if (Math.abs(off) > free) me.ry += (off - Math.sign(off) * free) * (1 - Math.exp(-22 * dt))
  }
  me.pose.aim = aim ? -cam.pitch : 0
  // Following somebody or being called ends it, see above
  const down = now < emote.until ? scoot : undefined
  const lying = !!down && emote.code === Anim.lie
  // Down on the ground the body stays as it is, unless Rotate is on: then it faces where the camera looks, moving or not. A selfie turns it in its own way, and the drone and the booth have cameras of their own
  if (down && turning.on && !aim && !drone.on && !cam.booth && !(cam.photo && cam.selfie)) turnDown(angleTo(me.ry, cam.yaw + Math.PI) * (1 - Math.exp(-down.turn * dt)), lying)
  const top = ride.on && s.hold ? RIDES[s.hold] : undefined
  if (top) {
    // Wheels roll: they take a moment to get going, carve round corners and coast to a stop
    const to = moving ? top * mag : 0
    ride.v += (to - ride.v) * (1 - Math.exp(-(to > ride.v ? 1.9 : 1.5) * dt))
    if (moving) me.ry += angleTo(me.ry, dir) * (1 - Math.exp(-5.5 * dt))
    me.pos.x += Math.sin(me.ry) * ride.v * dt
    me.pos.z += Math.cos(me.ry) * ride.v * dt
  } else {
    // Rice beer: the walk weaves and staggers, and even standing you sway about
    const dk = drunk(now)
    if (moving) {
      if (dk > 0) {
        dir += dk * (0.6 * Math.sin(now / 430) + 0.3 * Math.sin(now / 160))
        speed *= 1 - 0.3 * dk * (0.5 + 0.5 * Math.sin(now / 260))
      }
      const { x: x0, z: z0 } = me.pos
      const ry0 = me.ry
      const wasIn = lying && headIn()
      me.pos.x += Math.sin(dir) * speed * dt
      me.pos.z += Math.cos(dir) * speed * dt
      if (!strafe) me.ry += angleTo(me.ry, dir) * (1 - Math.exp(-14 * dt))
      // The head does not go through a wall behind you
      if (lying && !wasIn && headIn()) { me.pos.x = x0; me.pos.z = z0; me.ry = ry0 }
    } else if (dk > 0) {
      const sway = dk * 0.6 * Math.sin(now / 700)
      me.pos.x += Math.cos(me.ry) * sway * dt
      me.pos.z -= Math.sin(me.ry) * sway * dt
      me.ry += dk * 0.25 * Math.sin(now / 1100) * dt
    }
  }
  // Pushed by a pasaltha's call or aura
  stepAuras(dt, now)
  if (force.x || force.z) {
    const v = Math.min(1, 24 / (Math.hypot(force.x, force.z) || 1))
    me.pos.x += force.x * v * dt
    me.pos.z += force.z * v * dt
    const fade = Math.exp(-PUSH_FADE * dt)
    force.x *= fade
    force.z *= fade
    if (Math.hypot(force.x, force.z) < 0.15) force.x = force.z = 0
  }
  if (force.kick) {
    if (grounded && !flying && !seat.on) { vy = Math.max(vy, force.kick); grounded = false; groundAt_ = 0 }
    force.kick = 0
  }
  if (grounded) groundAt_ = now
  if (spell === 'lift') {
    collide(me.pos, PLAYER_R, true)
    const want = groundAt(me.pos.x, me.pos.z, me.pos.y) + LIFT_UP + Math.sin(now / 420) * 0.18
    me.pos.y += (want - me.pos.y) * (1 - Math.exp(-2.4 * dt))
    me.ry += Math.sin(now / 900) * 0.5 * dt
    vy = 0
    grounded = false
    me.anim = Anim.lifted
    return
  }
  if (flying) {
    collide(me.pos, PLAYER_R, true)
    // A steady height over the heads of the crowd, a little more while jump is held, and just clear of anything it passes over
    const want = Math.max(hill(me.pos.x, me.pos.z) + FLY.up + (held ? FLY.more : 0), groundAt(me.pos.x, me.pos.z, me.pos.y) + 0.4)
    me.pos.y += (want - me.pos.y) * (1 - Math.exp(-3.2 * dt))
    vy = 0
    grounded = false
    soar = false
    pressAt = 0
    me.anim = now < emote.until ? emote.code : moving ? Anim.fly : Anim.float
    return
  }
  // At a rock a jump takes hold of it, also out of the water
  if (tapped && moving && (grounded || swims) && !aim && jumpAtRock(dir)) {
    pressAt = 0
    return
  }
  if (now - pressAt < JUMP.buffer && now - groundAt_ < JUMP.coyote && vy <= 0.5) {
    vy = JUMP.v * (heavy ? 0.45 : 1)
    grounded = false
    pressAt = 0
    groundAt_ = 0
    if (inKiss()) endKiss()
    emote.until = 0
    blip('jump')
  }
  const wantX = me.pos.x
  const wantZ = me.pos.z
  collide(me.pos, PLAYER_R, true)
  roundPile(me.pos)
  roundCamps(me.pos)
  stayOnBridge(from)
  swims = stepWater(from, dt)
  if (swims) {
    vy = 0
    grounded = false
    pressAt = groundAt_ = 0
    me.anim = now < emote.until && emote.code === Anim.wave ? emote.code : Anim.swim
    return
  }
  stepFloor(moving)
  // Running into something kills the speed
  if (top) ride.v = Math.max(0, ride.v - Math.hypot(me.pos.x - wantX, me.pos.z - wantZ) / Math.max(dt, 0.001))
  // Rising slower while jump is held, so a tap is a hop and a press is a jump; falling is quick
  if (soar) {
    vy -= (vy > 0 ? SOAR.up : SOAR.down) * dt
    vy = Math.max(vy, -SOAR.fall)
    if (!drone.on) cam.pitch += (SOAR.pitch - cam.pitch) * (1 - Math.exp(-2 * dt))
  } else {
    vy -= (vy > 0 ? (held ? JUMP.up : JUMP.cut) : JUMP.down) * dt
    vy = Math.max(vy, -JUMP.fall)
  }
  me.pos.y += vy * dt
  if (soar && me.pos.y > SOAR.top) { me.pos.y = SOAR.top; vy = Math.min(vy, 0) }
  const floor = groundAt(me.pos.x, me.pos.z, me.pos.y)
  // Staying glued to the ramp on the way down
  if (me.pos.y <= floor || (grounded && vy <= 0 && me.pos.y - floor < STEP)) {
    if (!grounded && vy < -4) me.pose.land = now
    me.pos.y = floor
    const fell = vy
    vy = 0
    grounded = true
    soar = false
    // Bouncy castle and trampolines throw you back up, higher if you jump as you land
    const b = floor - hill(me.pos.x, me.pos.z) < 0.01 && BOUNCE.find((d) => Math.hypot(me.pos.x - d.x, me.pos.z - d.z) < d.r)
    if (b && (fell < -1 || held || now - pressAt < JUMP.buffer)) {
      vy = b.super ? SOAR.v : b.kick + (held ? 3.5 : 0)
      soar = b.super
      grounded = false
      pressAt = 0
      if (b.super && now - superAt > 8000) { superAt = now; blip('good'); toast('Super bounce! Look down at the whole fest.') }
    }
  } else grounded = false
  me.anim = top ? Anim.ride : !grounded ? Anim.jump : performance.now() < emote.until ? emote.code : moving ? (run && !top ? Anim.run : Anim.walk) : Anim.idle
  if (me.anim === Anim.lie && pointing.on) me.anim = Anim.point
  // Leading a dance: standing still is swaying with your partner
  if (me.anim === Anim.idle && s.links.some((l) => l.kind === 'dance' && l.leader === me.id)) me.anim = Anim.duet
}

/** A shoulder carry, in body heights: where the rider sits on the carrier (the shoulders, raised a little for the big heads), the rider's hip joint above their seat, and how far behind the neck they sit, for the carrier's head and the rider's own body. */
const SHOULDERS = { top: 1.42, seat: 0.74, back: 0.1, backRider: 0.05 }
/** From the rider to whoever sits behind them, in metres. */
const PILLION = 0.48
const behindYard = (e: Ent) => e.pos.z < RN.z1 && !inArena(e.pos.z)
const byLaps = (e: Ent, k: number) => { e.pos.x += k * RN_LAP; e.pos.y -= k * RN_RISE }
/** Over an end of Ramhlun North you come in at the other one, which looks just the same from there. */
function comeRound() {
  const lap = !behindYard(me) ? 0 : me.pos.x < RN.x0 ? 1 : me.pos.x > RN.x1 ? -1 : 0
  if (lap) {
    byLaps(me, lap)
    carryDrone(lap * RN_LAP, -lap * RN_RISE)
  }
}
/** Somebody just past the end of the street is next to you, not a whole street away. */
function nearMe(e: Ent) {
  if (behindYard(me) && behindYard(e)) byLaps(e, lapsTo(e.pos.x, me.pos.x))
}
/** How a body is turned: upright on its heading, leaning with a ride, or on its back on whatever it lies on. */
const turned = new THREE.Euler(0, 0, 0, 'YXZ')
function turnOf(e: Ent) {
  const flat = e.flat ?? 0
  // On a rock the hands are where it is
  if (!flat && e.pose.lean) return turned.set(e.pose.lean, e.ry, 0)
  if (!flat) return turned.set(-(e.tilt?.pitch ?? 0), e.ry, -(e.tilt?.roll ?? 0))
  // On a floaty it goes with the waves
  if (e.pose.aboard) return turned.set(flat * -Math.PI / 2 - (e.tilt?.pitch ?? 0), e.ry, -(e.tilt?.roll ?? 0) * (1 - flat))
  // The slope under the back. Past an edge there is nothing to lie on, so it stays level there
  const rise = groundAt(e.pos.x - Math.sin(e.ry) * 1.5, e.pos.z - Math.cos(e.ry) * 1.5, e.pos.y) - groundAt(e.pos.x, e.pos.z, e.pos.y)
  return turned.set(flat * (Math.atan(Math.abs(rise) > 0.8 ? 0 : rise / 1.5) - Math.PI / 2), e.ry, 0)
}
/** Off the ground by half a body's depth when lying. */
const lieUp = (e: Ent) => (IN_TENT.has(e.anim) ? 0.1 : 0.16)
/** Where two hands meet, from `e`: so far to the left, up and forward along their own body. */
function meetAt(g: THREE.Vector3, e: Ent, x: number, y: number, z: number) {
  g.set(x, y, z).applyEuler(turnOf(e)).add(e.pos)
  g.y += lieUp(e) * (e.flat ?? 0)
  return g
}
/** How far `b` is to the left of `a`, in metres. */
const besides = (a: Ent, b: Ent) => (b.pos.x - a.pos.x) * Math.cos(a.ry) - (b.pos.z - a.pos.z) * Math.sin(a.ry)
/** The way to `o` from the nose of `e`, to the left. */
const bearing = (e: Ent, o: Ent) => angleTo(e.ry, Math.atan2(o.pos.x - e.pos.x, o.pos.z - e.pos.z))
/** Kissing or hugging where they sit or lie: the hips stay, the upper bodies turn and lean. */
function closeThere(a: Ent, b: Ent, k: number, kb: number, how: Close) {
  const lying = LYING.has(a.anim)
  const left = besides(a, b)
  // Sitting, both hips are nearly level. Lying, the faces are side by side, so the hips are not
  const up = JOINT.hip + RAISE - (lying ? MOUTH : SEATED[a.anim] ?? 0)
  const [la, lb] = kissLeans(k, kb, lying ? Math.abs(left) : Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z), (kb - k) * up)
  const side = Math.sign(left) * (Math.PI / 2)
  a.pose.kissTo = { turn: lying ? side : bearing(a, b), lean: la }
  b.pose.kissTo = { turn: lying ? -side : bearing(b, a), lean: lb }
  if (how === 'hug') { a.pose.hug = Math.sign(left) || 1; b.pose.hug = -a.pose.hug }
}
/** Hand in hand on a ride, each in a seat of their own: they hold on if the other one is near enough. */
function besideOnRide(l: Link, a: Ent, b: Ent, k: number, kb: number) {
  const left = besides(a, b)
  const ahead = (b.pos.x - a.pos.x) * Math.sin(a.ry) + (b.pos.z - a.pos.z) * Math.cos(a.ry)
  if (Math.abs(left) < 1.2 && Math.abs(ahead) < 0.4 && Math.abs(b.pos.y - a.pos.y) < 0.6) {
    a.pose.link = left > 0 ? 'handL' : 'handR'
    b.pose.link = left > 0 ? 'handR' : 'handL'
    a.pose.grip = b.pose.grip = meetAt(gripOf(b.id), a, (left * k) / (k + kb), (a.flat ? 0.72 : 0.3) * Math.min(k, kb), a.flat ? 0.1 : 0.2)
  }
  const how = closeNow(a.id, b.id)
  if (how) return closeThere(a, b, k, kb, how)
  freeHand(a, b)
  if (Math.abs(left) < 1.2) resting(l, a, b, Math.sign(left) || 1)
}
/** Whoever takes the selfie has the other one on their left. A pose needs that hand, so for as long as it lasts they let go. */
function freeHand(a: Ent, b: Ent) {
  if ([a, b].some((e) => e.pose.link === 'handL' && striking(e.pose))) a.pose.grip = b.pose.grip = null
}
/** One of the two rests their head on the other, `b` being on this side of `a` (1 left, -1 right). */
function resting(l: Link, a: Ent, b: Ent, side: number) {
  if (l.lean !== a.id && l.lean !== b.id) return
  a.pose.rest = { side, on: l.lean === a.id }
  b.pose.rest = { side: -side, on: l.lean === b.id }
}
function gripOf(id: string) {
  let g = grips.get(id)
  if (!g) grips.set(id, (g = new THREE.Vector3()))
  return g
}
/** One loop moves everybody: me, then remote players, then whoever is being carried or led. */
function Simulation() {
  const fwd = useMemo(() => new THREE.Vector3(), [])
  const pickAt = useRef(0)
  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.05)
    const { dives, floats, links, players, myId, blocked, war } = get()
    // Splatted players sit the rest of the round out, out of sight
    const gone = war.phase === 'play' ? war.out : []
    stepMe(dt)
    keepOut()
    comeRound()
    stepCamps()
    if (performance.now() > pickAt.current) {
      pickAt.current = performance.now() + 250
      pickNear(camera)
    }
    if (input.fire && aiming()) fire(camera)
    const now = performance.now()
    for (const e of ents.values()) {
      glide(e, now)
      stickToRide(e, serverNow())
      nearMe(e)
      e.pose.link = null
      e.pose.aboard = null
      e.pose.grip = null
      e.pose.kissTo = e.pose.rest = null
      e.pose.hug = 0
      // A phone put away in the middle of a kiss sends nothing more, and the kiss still has to end
      if (e.anim !== Anim.kiss && e.anim !== Anim.hug) e.pose.kissAt = undefined
      else if (now - (e.pose.kissAt ??= now) > KISS_MS) e.anim = Anim.idle
    }
    me.pose.link = null
    me.pose.aboard = null
    me.pose.grip = null
    me.pose.kissTo = me.pose.rest = null
    me.pose.hug = 0
    const byId = (id: string): Ent | undefined => (id === myId ? me : ents.get(id))
    stickToCraft(byId)
    stepRiver()
    stepUnder()
    // Down on the back and up again, not in one frame
    for (const e of [me, ...ents.values()]) {
      const to = LYING.has(e.anim) ? 1 : 0
      if (e.flat || to) e.flat = Math.abs(to - (e.flat ?? 0)) < 0.01 ? to : (e.flat ?? 0) + (to - (e.flat ?? 0)) * (1 - Math.exp(-9 * dt))
    }
    for (const l of links) {
      const a = byId(l.leader)
      const b = byId(l.follower)
      if (!a || !b) continue
      // On a floaty each lies in their own place
      if (a.pose.aboard || b.pose.aboard) {
        if (l.kind === 'hands' && isFloaty(a.pose.aboard) && a.pose.aboard === b.pose.aboard) besideOnRide(l, a, b, sizeOf(tallOf(players[a.id]?.look)), sizeOf(tallOf(players[b.id]?.look)))
        continue
      }
      // Together on a ride, each sits in their own seat
      if (a.anim === Anim.paddle || b.anim === Anim.paddle) continue
      if (l.kind !== 'dance' && (a.anim === Anim.seat || b.anim === Anim.seat)) {
        if (l.kind === 'hands' && a.anim === b.anim) besideOnRide(l, a, b, sizeOf(tallOf(players[a.id]?.look)), sizeOf(tallOf(players[b.id]?.look)))
        continue
      }
      // In the photobooth they hold on, and each keeps their own pose
      const posing = heldInPod(l)
      const sin = Math.sin(a.ry)
      const cos = Math.cos(a.ry)
      // Sizes differ, so the gap follows the leader's size
      const k = sizeOf(tallOf(players[a.id]?.look))
      if (l.kind === 'ride') {
        // On the back seat, close behind the rider
        b.pos.set(a.pos.x - sin * PILLION * k, a.pos.y, a.pos.z - cos * PILLION * k)
        b.pose.link = 'pillion'
        b.ry = a.ry
        b.anim = Anim.idle
      } else if (l.kind === 'carry') {
        // On the carrier's shoulders: the rider's seat on the carrier's shoulder line, just behind the
        // head, each scaled by its own size so tall and short pairs both sit right
        const kb = sizeOf(tallOf(players[b.id]?.look))
        const y = a.pos.y + (SHOULDERS.top - (a.anim === Anim.sit ? 0.64 : 0)) * k - SHOULDERS.seat * kb
        const back = SHOULDERS.back * k + SHOULDERS.backRider * kb
        b.pos.set(a.pos.x - sin * back, y, a.pos.z - cos * back)
        a.pose.link = 'carrier'
        b.pose.link = 'carried'
        b.ry = b.id === myId && aiming() ? cam.yaw + Math.PI : a.ry
        if (!posing) b.anim = Anim.idle
      } else if (l.kind === 'dance') {
        // Face to face, close enough for the hands to meet. Each keeps their own moves
        const gap = 0.62 * (k + sizeOf(tallOf(players[b.id]?.look))) / 2
        b.pos.set(a.pos.x + sin * gap, a.pos.y, a.pos.z + cos * gap)
        b.ry = a.ry + Math.PI
        continue
      } else {
        // Close enough that the two hands meet between them. The follower walks on the leader's left,
        // unless only the follower is taking a selfie: then sides swap, so their right hand is free for it
        // Kissing, they step in close: each turns to the other and leans in
        // Only the leader counts: if each took it from the other, neither could ever stop
        const kissing = a.anim === Anim.kiss
        const how = closeNow(a.id, b.id)
        const hugging = a.anim === Anim.hug && how === 'hug'
        // Different heights: the taller one bows at the waist and the shorter one lifts the chin, so the lips meet.
        // Bowing also brings the face forward, so they stand that much further apart
        const kb0 = sizeOf(tallOf(players[b.id]?.look))
        const dh = kissing ? MOUTH * (k - kb0) : 0
        const chin = Math.min(Math.abs(dh), 0.12)
        a.pose.kissDip = dh > 0 ? dh - chin * 0.4 : -chin
        b.pose.kissDip = dh < 0 ? -dh - chin * 0.4 : -chin
        const reach = (dip: number, size: number) => MOUTH_HIP * size * Math.sin(kissBend(dip, size)) * 0.35
        const gap = kissing ? 0.56 * (k + kb0) / 2 + reach(a.pose.kissDip, k) + reach(b.pose.kissDip, kb0) : hugging ? 0.4 * (k + kb0) / 2 : l.lean && !RESTING.has(a.anim) ? handGap(l) * 0.94 : handGap(l)
        const swap = handSwap(l)
        // Lying down their faces are next to each other, so the feet of the taller one are further out
        const out = (a.flat ?? 0) * MOUTH * (kb0 - k)
        b.pos.set(a.pos.x + cos * gap * swap + sin * out, a.pos.y, a.pos.z - sin * gap * swap + cos * out)
        a.pose.link = swap > 0 ? 'handL' : 'handR'
        b.pose.link = swap > 0 ? 'handR' : 'handL'
        // The hands meet between them, nearer the smaller one, at a height both arms can reach, sitting or standing
        const kb = sizeOf(tallOf(players[b.id]?.look))
        const share = k / (k + kb)
        a.pose.grip = b.pose.grip = meetAt(gripOf(b.id), a, gap * swap * share, (a.anim === Anim.sit ? 0.2 : 0.72) * Math.min(k, kb) + 0.08 * Math.abs(k - kb) - (a.flat ? Math.max(0, out) / 2 : 0), 0.1)
        if (!how) freeHand(a, b)
        // The follower copies the leader's moves. Pointing at the sky is up to each of them
        const point = b.id === myId ? pointing.on : b.anim === Anim.point
        if (kissing || hugging || !posing) b.anim = a.anim === Anim.lie || a.anim === Anim.point ? (point ? Anim.point : Anim.lie) : a.anim
        b.flat = a.flat
        if (hugging) { a.pose.hug = swap; b.pose.hug = -swap }
        else if (RESTING.has(a.anim) && how) { b.ry = a.ry; closeThere(a, b, k, kb, how) }
        else if (!kissing) resting(l, a, b, swap)
      }
      b.ry = a.ry
    }
    turnEyes(dt)
    // Up again, the arm is down again
    if (me.anim !== Anim.lie && me.anim !== Anim.point) pointing.on = false
    const clock = serverNow()
    dancers.clear()
    for (const e of [me, ...ents.values()]) {
      // The OTB dance runs from the moment it began, so its moves and its music stay together
      if (e.anim === Anim.otb) {
        if (e.pose.anim !== Anim.otb || !e.pose.danceAt) e.pose.danceAt = clock
        if (!blocked.includes(e.id) && !gone.includes(e.id)) dancers.set(e.id, { pos: e.pos, since: e.pose.danceAt })
      } else e.pose.danceAt = 0
      e.pose.anim = e.anim
      // Pushing along while sitting or lying, seen by how far the body went
      const went = Math.hypot(e.pos.x - (e.pose.lastX ?? e.pos.x), e.pos.z - (e.pose.lastZ ?? e.pos.z)) / Math.max(dt, 0.001)
      e.pose.lastX = e.pos.x
      e.pose.lastZ = e.pos.z
      if (e.anim === Anim.swim || e.anim === Anim.paddle) e.pose.strokes = went > (e.pose.strokes ? 0.25 : 0.6)
      // Under water the body points where it goes, also up and down
      e.pose.under = isUnder(e)
      e.pose.dive = e.pose.under ? dives[e.id]?.kit ?? 'breath' : null
      const fell = ((e.pose.lastY ?? e.pos.y) - e.pos.y) / Math.max(dt, 0.001)
      e.pose.lastY = e.pos.y
      if (e.pose.under && Math.abs(fell) > 0.5) e.pose.strokes = true
      poseOnRock(e, went, fell, dt)
      const sink = e.pose.under && e.pose.strokes ? Math.atan2(Math.max(-3, Math.min(3, fell)), Math.max(0.9, went)) : 0
      e.pose.sink = (e.pose.sink ?? 0) + (sink - (e.pose.sink ?? 0)) * (1 - Math.exp(-5 * dt))
      const push = !e.pose.aboard && (e.anim === Anim.sit || e.anim === Anim.lie || e.anim === Anim.point) && went > 0.25 && went < 6 ? 1 : 0
      e.pose.scoot = (e.pose.scoot ?? 0) + (push - (e.pose.scoot ?? 0)) * (1 - Math.exp(-7 * dt))
      e.pose.hold = players[e.id]?.hold ?? null
      e.pose.phone = players[e.id]?.phone ?? 0
      e.pose.angling = (e.anim === Anim.sit || (e.anim === Anim.paddle && e.pose.aboard !== 'boat')) && !!floats[e.id]
      e.pose.table = e.pose.hold === RUAI_PLATE && e.anim === Anim.sit && atRuaiTable(e.pos.x, e.pos.z)
      if (players[e.id]?.look.legend === 'lal') e.pose.noSmoke = zoneAt(e.pos.x, e.pos.z) === 'pit'
      e.pose.kite = kiteUp(players[e.id]) ? kites.get(e.id)?.at ?? null : null
      if (e === me) e.pose.hidePhone = cam.photo && cam.selfie
      if (!e.obj) continue
      e.obj.position.copy(e.pos)
      // Upright, unless a ride tilts them: heading first, then the slope, then the bank
      // Passed out from rice beer: flat on their back, face up
      if ((e.pose.outUntil ?? 0) > performance.now()) { e.obj.rotation.set(-Math.PI / 2, e.ry, 0, 'YXZ'); e.obj.position.y += 0.16 }
      else {
        e.obj.rotation.copy(turnOf(e))
        e.obj.position.y += lieUp(e) * (e.flat ?? 0)
      }
      if (e.shadow) {
        // The shadow stays on whatever is under the feet, and fades the higher they are
        // On the water there is none
        const up = e.anim === Anim.swim || e.pose.aboard ? 9 : e.pos.y - groundAt(e.pos.x, e.pos.z, e.pos.y + 0.05)
        e.shadow.position.y = 0.03 - up
        e.shadow.scale.setScalar(up > 6 || e.flat ? 0 : 1.3 * Math.max(0.45, 1 - up * 0.22))
      }
      // Anyone pressed up against the lens is hidden, so a crowd never blocks the view. Through your own eyes people come much closer, and whoever holds on to you closer still
      // Lying, the chest is behind the feet and near the ground
      const back = 1.1 * (e.flat ?? 0)
      const lens = Math.hypot(camera.position.x - e.pos.x + Math.sin(e.ry) * back, camera.position.y - e.pos.y - 1.2 + (e.flat ?? 0), camera.position.z - e.pos.z + Math.cos(e.ry) * back)
      if (e === me) feed.meShown = !gone.includes(me.id)
      e.obj.visible = e === me ? !(cam.photo && !cam.selfie && !cam.kite) && !gone.includes(me.id) && (inEyes() ? !gunUp() : lens > (IN_TENT.has(me.anim) ? 0.4 : 0.9)) : !blocked.includes(e.id) && !gone.includes(e.id) && !outOfShot(e.id) && lens > (!inEyes() ? 1.7 : links.some((l) => (l.leader === myId && l.follower === e.id) || (l.follower === myId && l.leader === e.id)) ? 0.5 : 0.75)
    }
    if (streetOtb.since) dancers.set('otb', { pos: streetOtb.pos, since: streetOtb.since, loud: STREET_LOUD })
    stepLegends(dt)
    hideLabels()
    if (myId) sendMove(performance.now())
    fwd.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw))
    updateListener(me.pos, fwd)
    otbMusic(dancers, me.pos, clock)
  }, -3)
  return null
}

/** A speech bubble, or a name: plain white letters with only a soft shadow to read them on snow. */
/** Every name tag and floating label, so the photobooth's live view can leave them all out at once. */
const labels = new Set<THREE.Sprite>()
/** The ones that stay with the buttons hidden: players' names, what they say and their typing dots. */
const people = new WeakSet<THREE.Sprite>()
const labelShown = (l: THREE.Sprite) => !cam.booth && (people.has(l) || !isBare())
let labelsHidden = ''
let labelsSolid = false
/** Portrait mode softens by distance, and a label has none of its own: it would go soft with whatever is behind it. So there it counts as standing over its player's head. */
function solidLabels() {
  const on = portraitOn() || (drone.mini && drone.soft)
  if (!on && !labelsSolid) return
  labelsSolid = on
  const fix = (m: THREE.SpriteMaterial) => {
    m.depthWrite = on
    // Only the letters and bubbles, not the clear corners of the picture they are on
    m.alphaTest = on ? 0.15 : 0
  }
  labels.forEach((l) => fix(l.material))
  dots?.forEach(fix)
}
/** Called each frame: labels go while the booth camera is looking, and all but the players' own with the buttons hidden. */
function hideLabels() {
  solidLabels()
  const hide = cam.booth ? 'all' : isBare() ? 'things' : ''
  if (labelsHidden === hide) return
  labelsHidden = hide
  labels.forEach((l) => { l.visible = labelShown(l) })
}
/** Metres to a pixel of a label, and of a person's name. */
const LABEL_K = 0.0058
const NAME_K = 0.0042
/** The longest ordinary message takes about seven lines. */
const BUBBLE_LINES = 8
/** `badge` is a small red pill above the name, like ENEMY in a Gel Blaster match. `filmed` ones are also in the videos of the film page. `player` ones, a name or what someone says, stay with the buttons hidden. `person` is a name of somebody who is not a player: as small as the players' own. */
export function Label({ text, y, bubble, color, star, subtitle, badge, filmed, player, person }: { text: string; y: number; bubble?: boolean; color?: string; star?: boolean; subtitle?: string; badge?: string; filmed?: boolean; player?: boolean; person?: boolean }) {
  const { tex, w, h, badgeH, paint } = useMemo(() => {
    const probe = makeCanvas(1, 1).g
    const size = bubble ? 34 : 28
    probe.font = `${bubble ? 700 : 600} ${size}px ${FONT}`
    const all = bubble ? wrap(probe, text, 420, true) : [text]
    const lines = all.slice(0, BUBBLE_LINES)
    if (all.length > lines.length) lines[lines.length - 1] += '…'
    const name = star ? `${text} ★` : text
    const badgeH = badge && !bubble ? 38 : 0
    const w = Math.max(badgeH ? 150 : 0, Math.ceil(Math.max(...(bubble ? lines : [name]).map((l) => probe.measureText(l).width))) + (bubble ? 44 : 20))
    const subH = subtitle ? 34 : 0
    const h = bubble ? lines.length * 42 + 22 : 40 + subH + badgeH
    // Painted again larger when it goes on the page, see crisp.ts
    const paint = (g: CanvasRenderingContext2D) => {
      const px = g.getTransform().a
      if (bubble) {
        g.fillStyle = '#f6f5f5'
        g.beginPath()
        g.roundRect(1, 1, w - 2, h - 2, 18)
        g.fill()
      } else {
        // A shadow is always in pixels, whatever the scale, so small names drowned in it
        g.shadowColor = 'rgba(0,0,0,.85)'
        g.shadowBlur = 4 * px
        g.shadowOffsetY = px
      }
      g.font = `${bubble ? 700 : 600} ${size}px ${FONT}`
      g.fillStyle = bubble ? '#0c211c' : color ?? '#ffffff'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      if (bubble) lines.forEach((l, i) => g.fillText(l, w / 2, 32 + i * 42, w - 10))
      else {
        if (badgeH) {
          // The pill: bright red, white capitals, readable at a glance mid-fight
          g.save()
          g.shadowBlur = 4 * px
          g.font = `800 22px ${FONT}`
          const bw = Math.min(w - 4, g.measureText(badge!).width + 30)
          g.fillStyle = badge === 'DRUNK' || badge === 'PASSED OUT' ? '#e8901c' : '#e5383b'
          g.beginPath()
          g.roundRect((w - bw) / 2, 3, bw, 30, 15)
          g.fill()
          g.shadowBlur = 0
          g.fillStyle = '#ffffff'
          g.fillText(badge!, w / 2, 19, bw - 10)
          g.restore()
          g.font = `600 ${size}px ${FONT}`
          g.fillStyle = color ?? '#ffffff'
        }
        const dy = (subtitle ? 6 : 0) + badgeH
        g.fillText(name, w / 2, 18 + dy, w - 10)
        if (subtitle) {
          g.font = `500 22px ${FONT}`
          g.fillStyle = '#ffe9a8'
          g.fillText(subtitle, w / 2, 44 + badgeH, w - 10)
        }
      }
    }
    const { g, tex } = makeCanvas(w, h, false, true)
    paint(g)
    return { tex, w, h, badgeH, paint }
  }, [text, bubble, color, star, subtitle, badge])
  useEffect(() => () => tex.dispose(), [tex])
  const small = !bubble && !!(player || person)
  const k = small ? NAME_K : LABEL_K
  // A smaller one stands as close over the head
  const down = ((h - badgeH) * (LABEL_K - k)) / 2
  const ref = useRef<THREE.Sprite>(null)
  useEffect(() => { const l = ref.current; if (!l) return; labels.add(l); if (player) people.add(l); l.visible = labelShown(l); return () => void labels.delete(l) }, [])
  useEffect(() => (ref.current ? crisp(ref.current) : undefined), [])
  useEffect(() => { if (ref.current) write(ref.current, w, h, small, !!bubble, paint) }, [w, h, small, bubble, paint])
  // Films have the players' names, and none of the other floating words
  if (filming.on && !filmed) return null
  return (
    <sprite ref={ref} position={[0, y - down + (bubble ? (h * k) / 2 : (badgeH * k) / 2), 0]} scale={[w * k, h * k, 1]} renderOrder={5} raycast={() => null}>
      <spriteMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  )
}

/** The dots of someone typing, going up and down one after the other: a few small pictures that everyone shares, made the first time. */
const DOTS = { w: 92, h: 52, frames: 14, ms: 1100, k: LABEL_K }
const calm = matchMedia('(prefers-reduced-motion: reduce)')
let dots: THREE.SpriteMaterial[] | null = null
const dotFrames = () => (dots ??= Array.from({ length: DOTS.frames }, (_, f) => {
  const { w, h } = DOTS
  const { g, tex } = makeCanvas(w, h, false, true)
  g.fillStyle = '#f6f5f5'
  g.beginPath()
  g.roundRect(1, 1, w - 2, h - 2, 18)
  g.fill()
  g.fillStyle = '#0c211c'
  for (let i = 0; i < 3; i++) {
    const at = (f / DOTS.frames - i * 0.14 + 1) % 1
    const up = at < 0.5 ? Math.sin(at * 2 * Math.PI) : 0
    g.globalAlpha = 0.45 + 0.55 * up
    g.beginPath()
    g.arc(w / 2 + (i - 1) * 21, h / 2 + 3 - up * 8, 6.5, 0, Math.PI * 2)
    g.fill()
  }
  return new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })
}))
function TypingDots({ y }: { y: number }) {
  const { w, h, k } = DOTS
  const ref = useRef<THREE.Sprite>(null)
  useEffect(() => { const l = ref.current; if (!l) return; labels.add(l); people.add(l); l.visible = labelShown(l); return () => void labels.delete(l) }, [])
  useFrame(() => { if (ref.current && !calm.matches) ref.current.material = dotFrames()[Math.floor(performance.now() / DOTS.ms * DOTS.frames) % DOTS.frames] })
  return <sprite ref={ref} material={dotFrames()[3]} position={[0, y + (h * k) / 2, 0]} scale={[w * k, h * k, 1]} renderOrder={5} raycast={() => null} />
}

/** The sorry emote's pleas, small over the kneeling head, taking turns while they beg. */
const PLEAS = ['Ka tih palh', 'Min ngaidam rawh']
function Pleas({ ent, y }: { ent: Ent; y: number }) {
  const refs = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)]
  useFrame(() => {
    const on = ent.anim === Anim.sorry && !cam.booth
    const n = Math.floor(performance.now() / 2200) % 2
    refs.forEach((r, i) => { if (r.current) r.current.visible = on && i === n })
  })
  return <>{PLEAS.map((t, i) => <group key={t} ref={refs[i]} visible={false} scale={0.7}><Label text={t} y={y / 0.7} color="#ffd6e4" /></group>)}</>
}

/** How far a seated or kneeling body comes down, in body heights as in Avatar.tsx: what floats over the head comes down with it. Begging, a little less, to leave room for the pleas. */
const SEATED: Partial<Record<number, number>> = { [Anim.seat]: 0.62, [Anim.swing]: 0.62, [Anim.sit]: 0.64, [Anim.slide]: 0.6, [Anim.sorry]: 0.4, [Anim.lie]: 0.5, [Anim.point]: 0.5, [Anim.sleep]: 0.5, [Anim.doze]: 0.5, [Anim.paddle]: 0.62, [Anim.swim]: 0.55 }

/** How high names float over somebody on their back, in metres. */
const OVER_FLAT = 0.65
const uprightQ = new THREE.Quaternion()
const headAt = new THREE.Vector3()

const tiny = (look: AvatarLook) => sizeOf(tallOf(look)) < 0.6
const PlayerView = memo(function PlayerView({ id }: { id: string }) {
  const info = useStore((s) => s.players[id])
  const bubble = useStore((s) => s.bubbles[id])
  const typing = useStore((s) => s.typers[id] === true)
  const mine = useStore((s) => s.myId === id)
  const team = useStore((s) => teamOf(s.war, id))
  // In a match, the other team wears an ENEMY tag
  const foe = useStore((s) => { const t = inMatch(s) ? teamOf(s.war, s.myId) : -1; const o = teamOf(s.war, id); return t >= 0 && o >= 0 && o !== t })
  const names = useStore((s) => s.names)
  const tipsy = useStore((s) => s.drunk[id] === true)
  const out = useStore((s) => s.passedOut[id] === true)
  const spell = useStore((s) => s.spelled[id])
  // Lifted into the air you still look like yourself
  const creature = spell === 'lift' ? undefined : spell
  const mole = useStore((s) => s.moles[id] === true)
  const friend = useStore((s) => s.colorContacts && isContact(s, s.players[id]?.tag))
  const ref = useRef<THREE.Group>(null)
  const shadow = useRef<THREE.Mesh>(null)
  const over = useRef<THREE.Group>(null)
  const low = useRef<number | null>(null)
  const pleas = useRef<THREE.Group>(null)
  const ent = mine ? me : ents.get(id)
  useEffect(() => {
    if (!ent) return
    ent.obj = ref.current
    ent.shadow = shadow.current
    return () => { ent.obj = null; ent.shadow = null }
  }, [ent])
  // Over your own head, they are not in the view through your eyes
  const here = !!info && !!ent
  useEffect(() => {
    if (!mine || !here) return
    const all = [over.current, pleas.current].filter((o) => o !== null)
    all.forEach((o) => own.over.add(o))
    return () => all.forEach((o) => own.over.delete(o))
  }, [mine, here])
  useEffect(() => {
    if (!bubble) return
    const t = setTimeout(() => set((s) => {
      const { [id]: b, ...rest } = s.bubbles
      return b === bubble ? { bubbles: rest } : {}
    }), bubble.until - Date.now())
    return () => clearTimeout(t)
  }, [bubble, id])
  useFrame((_, dt) => {
    if (!over.current || !ent || !info) return
    const to = creature ? 0 : -(SEATED[ent.anim] ?? 0) * sizeOf(tallOf(info.look))
    // As quickly as the body itself
    low.current = low.current === null ? to : low.current + (to - low.current) * (1 - Math.exp(-16 * dt))
    const flat = creature ? 0 : (ent.pose.outUntil ?? 0) > performance.now() ? 1 : ent.flat ?? 0
    if (!flat || !ref.current) {
      over.current.position.set(0, low.current, 0)
      over.current.quaternion.identity()
      return
    }
    // On the back the whole body is tipped over, so this is turned upright again: straight up from the head, clear of the ground however long the bubble is
    const k = sizeOf(tallOf(info.look))
    const head = 1.45 * k
    uprightQ.copy(ref.current.quaternion)
    headAt.set(0, head, 0).applyQuaternion(uprightQ)
    headAt.y -= head + (2.05 * k - OVER_FLAT - head) * flat
    over.current.quaternion.copy(uprightQ.invert())
    over.current.position.copy(headAt.applyQuaternion(uprightQ))
  })
  if (!info || !ent) return null
  const top = creature ? CREATURE_TOP[creature] : 2.05 * sizeOf(tallOf(info.look))
  return (
    <group ref={ref}>
      <group visible={!creature}><Avatar look={info.look} mole={mole} pose={ent.pose} hold={info.hold} phone={info.phone} kit={info.kit} plate={info.plate} tag={info.tag} beam={!mine && !creature} /></group>
      {creature && <Creature as={creature} ent={ent} />}
      <mesh ref={shadow} rotation-x={-Math.PI / 2} position-y={0.03} scale={1.3 * (tiny(info.look) ? 0.6 : 1)} material={blobMat} raycast={() => null}>
        <planeGeometry />
      </mesh>
      {!mine && (
        <mesh
          position-y={1}
          visible={false}
          onClick={(e) => {
            if (e.delta > 8 || wanding() || uiBusy() || drone.on || cam.photo || aiming()) return
            e.stopPropagation()
            set({ modal: { k: 'player', id } })
          }}
        >
          <boxGeometry args={[1.1, 2.2, 1.1]} />
        </mesh>
      )}
      {team >= 0 && <mesh rotation-x={-Math.PI / 2} position-y={0.04} raycast={() => null}><ringGeometry args={[0.46, 0.6, 28]} /><meshBasicMaterial color={TEAMS[team].color} transparent opacity={0.9} depthWrite={false} /></mesh>}
      <group ref={over}>
        {/* Your own too, except in a match, where it would hang in front of what you aim at */}
        {(mine ? names && team < 0 : names || team >= 0) && <Label filmed player text={info.name} star={info.hasId} subtitle={foe ? undefined : info.status || undefined} badge={foe ? 'ENEMY' : out ? 'PASSED OUT' : tipsy ? 'DRUNK' : undefined} y={top + 0.14} color={team >= 0 ? TEAMS[team].color : friend ? hueOf(info.tag) : undefined} />}
        {bubble && <Label player text={bubble.text} y={top + (typing ? 0.8 : 0.45)} bubble />}
        {/* Under what they said last, like the next line of a chat */}
        {typing && <TypingDots y={top + 0.45} />}
      </group>
      <group ref={pleas}><Pleas ent={ent} y={1.5 * sizeOf(tallOf(info.look))} /></group>
    </group>
  )
})

/**
 * Picks who gets a full avatar, a name and speech bubbles: the nearest people, with those in view
 * first. Building one takes a moment, so only a few join at a time and nobody swaps in and out.
 */
function pickNear(camera: THREE.Camera) {
  const s = get()
  const { avatars } = GFX[s.quality]
  const full = reach(GFX[s.quality].full, 90)
  const was = new Set(s.near)
  camera.getWorldDirection(view)
  const tele = cam.photo && !cam.selfie && cam.lens > 2
  const zoomed = s.scope || tele || cam.kite || (drone.on && drone.lens > 1.5)
  // With a long lens only the people in the picture count
  const [cone, aside] = tele ? [0.97, 25] : zoomed ? [0.9, 5] : [0.3, 2]
  const must = new Set([...(cam.booth ? s.pod?.members ?? [] : []), s.following, drone.target?.kind === 'player' ? drone.target.id : null, s.modal?.k === 'player' ? s.modal.id : null, shotOf(), ...Object.keys(s.spelled), ...s.links.flatMap((l) => (l.leader === s.myId || l.follower === s.myId ? [l.leader, l.follower] : []))])
  const list: [string, number][] = []
  for (const e of ents.values()) {
    if (!s.players[e.id] || s.blocked.includes(e.id)) continue
    const dx = e.pos.x - camera.position.x
    const dz = e.pos.z - camera.position.z
    const d = Math.hypot(dx, dz)
    if (must.has(e.id)) list.push([e.id, -1])
    // Through the scope, far people fill the screen
    else if (d < full || (zoomed && d < full * 2)) list.push([e.id, d * (dx * view.x + dz * view.z < d * cone && d > 4 ? aside : 1) * (was.has(e.id) ? 0.8 : 1)])
  }
  list.sort((a, b) => a[1] - b[1])
  let fresh = 4
  const near = list.slice(0, Math.round(avatars * detail.share)).map(([id]) => id).filter((id) => was.has(id) || fresh-- > 0)
  if (near.length !== s.near.length || near.some((id) => !was.has(id))) set({ near })
}
const view = new THREE.Vector3()

export function Players() {
  const near = useStore((s) => s.near)
  const myId = useStore((s) => s.myId)
  return (
    <>
      <Simulation />
      <Crowd />
      {myId && <PlayerView key={myId} id={myId} />}
      {near.map((id) => <PlayerView key={id} id={id} />)}
      <Pets />
      <Magic />
    </>
  )
}
