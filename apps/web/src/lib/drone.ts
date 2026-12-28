import { CREST, hill, solidAt, teamOf } from '@winter-fest/shared'
import * as THREE from 'three'
import { loadLocal, saveLocal } from './cookies.ts'
import { capture, cam, input, me } from './runtime.ts'
import { keepShot } from './gallery.ts'
import { shrinkAny } from './photo.ts'
import { type Quality, canReal } from './gfx.ts'
import { get, set, toast } from './store.ts'
import { type Target, player, where } from './track.ts'
import { type Film, film, loadMuxer, filmRatio } from './video.ts'
import { wild } from './wild.ts'

/**
 * The drone, an app on everybody's phone: a camera that flies anywhere over the fest while the avatar stays
 * where it was, still dancing or riding. Others see and hear it fly, see lib/flyers.ts. Snapshots save a still of the view;
 * recording saves the canvas as a video. Minimized, it goes on by itself while you play, with a few buttons for it in a corner.
 */
export const drone = {
  /** You are flying it: the whole screen is its picture, and the keys and the stick are its controls. */
  on: false,
  /** It is in the air by itself, and you play as usual. Never together with `on`. */
  mini: false,
  pos: new THREE.Vector3(), fast: false,
  /** How fast it flies now, in metres a second, for the sound of its motors. */
  speed: 0,
  /** What the camera shows: where it is, which way it looks and how far it leans, all eased after the controls. */
  eye: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0,
  /** What it keeps in the picture, and how: turning to it, flying along with it, or circling it one way or the other. */
  target: null as Target | null, mode: 'aim' as TrackMode, dir: 1 as 1 | -1,
  /** How far off the middle a drag has put the target, when only aiming (radians). */
  frame: { yaw: 0, pitch: 0 },
  /** The zoom asked for, and the lens as it eases there. */
  zoom: 1, lens: 1,
  /** Rolled over by hand (radians), on top of `roll`. All the way round is fine, so it can pass a full turn. */
  bank: 0,
  /** Depth of field: whether what is off the target goes soft, and how soft, 0 to 100. The picture is made in scene/portraitLens.ts. */
  soft: false, depth: loadLocal('droneDepth', 50),
  /** A dolly zoom under way: 1 flies in, -1 flies out. */
  dolly: 0 as 1 | -1 | 0,
  /** Where the target is on screen (0 to 1), written by the camera for the marker. */
  mark: { x: 0, y: 0, on: false },
  /** Filled in by the camera: what is at this point of the window. */
  pick: null as ((x: number, y: number) => Target | null) | null,
}
/** Runs something as if the drone were on the whole screen, for making its picture while it is minimized. */
export function asDrone(fn: () => void) {
  const was = drone.on
  drone.on = true
  try { fn() } finally { drone.on = was }
}
export const inAir = () => drone.on || drone.mini
export type TrackMode = 'aim' | 'follow' | 'orbit'
/** Speeds in metres a second, and how far it may go: well past the fest, the park and the carnival, and up to a bird's-eye view.
 * `round`: how far from the crest of Sakawrhmuituai Tlang, on every side. `topHill`: how high it goes up there. */
export const DRONE = { slow: 2.5, fast: 9, up: 1.8, upFast: 5, top: 140, topHill: 250, floor: 0.6, reach: 260, round: 215 }
/** Film feel. `ease` and `look`: how quickly flying and turning follow the controls, lower is softer. `turn`: share of the usual
 * turning. `lean`: the most it tips into a turn or a sideways move (radians). `sway`: how far it floats about (metres).
 * `fov`: a longer lens than the game's, wide and upright screens. `zoom`: how far the lens goes, out and in.
 * `reach`: how far off its place round a target it still speeds up (metres). `swing`: how fast the target may turn the view (radians a second). */
export const FILM = { ease: 2.6, look: 3.2, turn: 0.45, lean: 0.07, sway: 0.06, fov: 46, fovTall: 60, zoom: [0.7, 8], reach: 6, swing: 1.2 } as const
/** Rolling by hand, radians a second. */
const ROLL = { slow: 0.5, fast: 1.3 }
/** Turning by the buttons, radians a second. */
const TURN = { slow: 0.5, fast: 1.2 }
/** A dolly zoom: how many times as near or far it goes, in how many seconds, and the widest and longest lens it may end on. */
const DOLLY = { by: 2.6, slow: 6, fast: 3, lens: [0.4, 8] } as const

/** The speed asked for, itself eased, and the speed flown: easing twice makes starts and stops soft at both ends. */
const aim = new THREE.Vector3()
const vel = new THREE.Vector3()
const want = new THREE.Vector3()
const clamp = THREE.MathUtils.clamp
/** A number that eases after a goal and settles without overshooting (a critically damped spring). It learns how fast the goal
 * itself moves, so somebody running or an orbit is kept up with instead of trailed. */
class Chase {
  v = 0
  private goal = NaN
  private pace = 0
  start(goal: number, v: number) { this.goal = goal; this.v = v; this.pace = 0 }
  /** `share` below 1 pulls less, for a goal far off. `most` is the fastest it may go. */
  step(now: number, goal: number, w: number, dt: number, share = 1, most = Infinity) {
    if (dt <= 0) return now
    const moved = Number.isNaN(this.goal) ? 0 : (goal - this.goal) / dt
    this.goal = goal
    // A goal that jumps, such as somebody set down elsewhere, is not a fast one
    if (Math.abs(moved) < 40) this.pace += (moved - this.pace) * (1 - Math.exp(-4 * dt))
    const e = Math.exp(-w * dt)
    const off = (now - goal) * share
    const rel = this.v - this.pace
    const t = (rel + w * off) * dt
    const next = goal + (now - goal) - off + (off + t) * e + this.pace * dt
    this.v = (rel - w * t) * e + this.pace
    if (Math.abs(this.v) <= most) return next
    this.v = Math.sign(this.v) * most
    return now + this.v * dt
  }
}
const yawTo = new Chase()
const pitchTo = new Chase()
const levelTo = new Chase()
const posTo = [new Chase(), new Chase(), new Chase()]
const goal = new THREE.Vector3()
const rig = { yaw: 0, pitch: 0, dist: 8, spin: 0, near: 1, since: 0, shut: 0 }
let yawV = 0
let pitchV = 0
let clock = 0
let rollV = 0
let turnV = 0
let leveling = false
/** The dolly zoom's way: from this distance to that one, how far along (seconds), and lens per metre, which keeps the target its size. */
const push = { from: 1, to: 1, t: 0, per: 1 }
const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null

let saved = { yaw: 0, pitch: 0, dist: 0 }
/** The graphics to go back to after landing, once the Realistic switch was used. */
let usual: Quality | null = null
/** Realistic graphics for this flight only. What is picked in Settings stays as it is. */
export function setRealistic(on: boolean) {
  const { quality } = get()
  if (on === (quality === 'ultra')) return
  usual ??= quality
  set({ quality: on ? 'ultra' : usual === 'ultra' ? 'super' : usual })
  if (on && !canReal()) toast('Realistic is a lot for this device. Switch it off again if the picture gets choppy.')
}
/** Full HD or 720p. A video that is being filmed keeps its size. */
export function setHd(on: boolean) {
  if (get().droneRec) return toast('Stop the recording first to change its quality.')
  set({ droneHd: on })
  saveLocal('droneHd', on)
}
/** `film` starts with a slow circle round your own avatar. */
export function startDrone(film?: 'me') {
  if (drone.mini) {
    openDrone()
    if (!film) return
    drone.mode = 'orbit'
    return track(player(me.id))
  }
  const { war, myId } = get()
  // It would see round every corner
  if (war.phase === 'play' && teamOf(war, myId) >= 0) return toast('No drone during a Gel Blaster War match.')
  saved = { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist }
  // Lifts off from a little behind and above the avatar, looking the same way
  drone.pos.set(me.pos.x + Math.sin(cam.yaw) * 4, me.pos.y + 3.5, me.pos.z + Math.cos(cam.yaw) * 4)
  drone.eye.copy(drone.pos)
  cam.pitch = 0.25
  Object.assign(drone, { yaw: cam.yaw, pitch: cam.pitch, roll: 0 })
  aim.set(0, 0, 0)
  vel.set(0, 5, 0)
  yawV = pitchV = clock = rollV = turnV = 0
  leveling = false
  yawTo.start(cam.yaw, 0)
  pitchTo.start(cam.pitch, 0)
  Object.assign(drone, { target: null, mode: 'aim', zoom: 1, lens: 1, bank: 0, dolly: 0 })
  drone.on = true
  loadMuxer().catch(() => {})
  set({ drone: true, modal: null, phone: null, bag: false, emotes: false, typing: false, droneTrack: null, droneList: false })
  if (film) {
    drone.mode = 'orbit'
    track(player(me.id))
  }
}
export function stopDrone() {
  if (rec) stopRecording()
  if (usual) set({ quality: usual })
  usual = null
  // Minimized, the view and the chat are the player's own already
  if (drone.on) Object.assign(cam, saved)
  set({ drone: false, droneMini: false, droneTrack: null, droneList: false, ...(drone.on && { typing: false }) })
  drone.on = drone.mini = false
  drone.target = null
}
/** Nothing held down goes on in the other view. */
function letGoKeys() {
  input.keys.clear()
  input.droneY = input.droneRoll = input.droneTurn = input.droneNear = 0
  input.jump = input.jumpHeld = false
}
/** Gives the player their own view and controls back. The drone stays up, keeps recording, and films them unless it has something else to follow. */
export function minimizeDrone() {
  if (!drone.on) return
  Object.assign(cam, saved)
  letGoKeys()
  drone.on = false
  drone.mini = true
  set({ drone: false, droneMini: true, typing: false, droneList: false })
  if (!drone.target) followMe()
}
/** The whole screen for the drone again, from right where it is. */
export function openDrone() {
  if (!drone.mini) return
  saved = { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist }
  letGoKeys()
  Object.assign(cam, { yaw: drone.yaw, pitch: drone.pitch })
  drone.mini = false
  drone.on = true
  set({ drone: true, droneMini: false, modal: null, phone: null, bag: false, emotes: false, roster: false, typing: false, droneList: false })
}
export function followMe() {
  if (drone.mode === 'aim') drone.mode = 'follow'
  track(player(me.id))
}
/** You came out at another end of Ramhlun North: the drone comes along, so its picture does not jump. */
export function carryDrone(dx: number, dy: number) {
  if (!drone.mini || !drone.target) return
  drone.pos.x += dx
  drone.pos.y += dy
}
/** How far you may get from a minimized drone that goes with you, by taxi for example, before it is simply set down beside you (metres). */
const LEFT_BEHIND = 60
function catchUp() {
  const t = drone.target
  if (!drone.mini || drone.mode === 'aim' || t?.kind !== 'player' || t.id !== me.id || drone.pos.distanceTo(goal) < LEFT_BEHIND) return
  drone.pos.set(goal.x + Math.sin(cam.yaw) * 6, goal.y + 2.5, goal.z + Math.cos(cam.yaw) * 6)
  vel.set(0, 0, 0)
  drone.yaw = aimYaw()
  drone.pitch = Math.atan2(2.5, 6)
  yawV = pitchV = 0
  track(t)
}

/** Lets the drone go of what it follows, wherever it is, and hands the view back to the controls without a jump. */
export function untrack() {
  if (!drone.target) return
  endDolly()
  drone.target = null
  if (drone.on) Object.assign(cam, { yaw: drone.yaw, pitch: drone.pitch })
  aim.copy(vel)
  set({ droneTrack: null })
}
/** Locks on to something. Coming from far off it flies nearer, unless it only aims. */
export function track(t: Target | null) {
  if (!t || !where(t, goal)) return
  endDolly()
  drone.target = t
  drone.frame.yaw = drone.frame.pitch = 0
  yawTo.start(aimYaw(), yawV)
  pitchTo.start(drone.pitch, pitchV)
  startRig()
  set({ droneTrack: { name: t.name, mode: drone.mode, dir: drone.dir }, droneList: false })
}
/** Choosing Orbit again turns the other way. */
export function setTrackMode(mode: TrackMode) {
  if (mode === 'orbit' && drone.mode === 'orbit') drone.dir = drone.dir > 0 ? -1 : 1
  drone.mode = mode
  if (drone.target && where(drone.target, goal)) track(drone.target)
}
/**
 * The dolly zoom of the films: the drone flies in (or out) while the lens gets wider (or longer) by just as
 * much, so what it looks at keeps its size and everything behind it seems to move. Without a target it takes
 * what is in the middle of the picture. Asked for again on the way, it stops.
 */
export function dollyZoom(dir: 1 | -1) {
  if (drone.dolly) {
    const same = drone.dolly === dir
    endDolly()
    if (same) return
  }
  if (!drone.target) {
    const r = document.querySelector('canvas')?.getBoundingClientRect()
    const t = r && drone.pick?.(r.left + r.width / 2, r.top + r.height / 2)
    if (!t) return toast('Point the drone at something first.')
    drone.mode = 'aim'
    track(t)
  }
  const t = drone.target
  if (!t || !where(t, goal)) return
  // Straight in or out from right where it is. Circling would bring tents in between, so it only aims from here on
  if (drone.mode !== 'aim') {
    drone.mode = 'aim'
    set((s) => ({ droneTrack: s.droneTrack && { ...s.droneTrack, mode: 'aim' } }))
  }
  const from = drone.pos.distanceTo(goal)
  const d = drone.eye.distanceTo(goal)
  const per = drone.lens / d
  rig.yaw = Math.atan2(drone.pos.x - goal.x, drone.pos.z - goal.z)
  rig.pitch = Math.asin(clamp((drone.pos.y - goal.y) / Math.max(from, 0.01), -1, 1))
  rig.dist = clamp(from * (dir > 0 ? 1 / DOLLY.by : DOLLY.by), Math.max(1.8, t.r * 1.2, DOLLY.lens[0] / per), Math.min(120, DOLLY.lens[1] / per))
  const to = dir > 0 ? rig.dist : rig.dist * clear()
  if (dir > 0 ? to > from * 0.8 : to < from * 1.25) return toast(dir > 0 ? 'Too close to fly in. Move back or zoom in first.' : 'No room to fly out here. Try from another side, or zoom out first.')
  rig.dist = from
  rig.near = 1
  rig.spin = rig.shut = 0
  rig.since = 10
  posTo.forEach((c, i) => c.start(drone.pos.getComponent(i), vel.getComponent(i)))
  Object.assign(push, { from, to, t: 0, per })
  drone.dolly = dir
}
/** Stays where it is, with the lens it has. */
function endDolly() {
  if (!drone.dolly) return
  drone.dolly = 0
  drone.zoom = drone.lens
  aim.copy(vel)
}
/** Rolls back upright, the short way. */
export function levelDrone() {
  leveling = true
  levelTo.start(Math.round(drone.bank / (2 * Math.PI)) * 2 * Math.PI, rollV)
}

/** The rig is where the drone sits round its target: angle, height angle and distance. */
function startRig() {
  const t = drone.target!
  if (drone.mode === 'aim') return void aim.copy(vel)
  const d = drone.pos.distanceTo(goal)
  const moving = t.kind === 'player' || t.kind === 'cat' || t.kind === 'clover'
  rig.dist = clamp(d, ...(moving ? [t.r * 3.5, t.r * 12] as const : [Math.max(4, t.r * 1.4), Math.max(14, t.r * 4)] as const))
  rig.yaw = Math.atan2(drone.pos.x - goal.x, drone.pos.z - goal.z)
  rig.pitch = clamp(Math.asin(clamp((drone.pos.y - goal.y) / Math.max(d, 0.01), -1, 1)), 0.05, 0.9)
  rig.spin = rig.since = rig.shut = 0
  seek()
  rig.near = clear()
  rigGoal()
  posTo.forEach((c, i) => c.start(want.getComponent(i), vel.getComponent(i)))
}
function rigGoal() {
  const c = Math.cos(rig.pitch)
  const d = rig.dist * rig.near
  want.set(goal.x + Math.sin(rig.yaw) * c * d, goal.y + Math.sin(rig.pitch) * d, goal.z + Math.cos(rig.yaw) * c * d)
  want.y = Math.max(want.y, hill(want.x, want.z) + DRONE.floor)
}
/** How much of the way out from somebody is free of tents and walls, so those never come between them and the camera. */
function clear() {
  const t = drone.target
  if (t?.kind !== 'player' && t?.kind !== 'cat' && t?.kind !== 'clover') return 1
  const c = Math.cos(rig.pitch)
  const dx = Math.sin(rig.yaw) * c
  const dy = Math.sin(rig.pitch)
  const dz = Math.cos(rig.yaw) * c
  // Standing inside something's own solid, such as a ride, that one does not count
  let open = !solidAt(goal.x, goal.y, goal.z)
  for (let d = 0.4; d < rig.dist; d += 0.3) {
    const hit = solidAt(goal.x + dx * d, goal.y + dy * d, goal.z + dz * d)
    if (hit && open) return Math.max(1.6, d - 0.6) / rig.dist
    if (!hit) open = true
  }
  return 1
}
/** With hardly any room on this side, such as behind a stall's counter, takes the nearest side that has some. */
function seek() {
  const { yaw, pitch } = rig
  const room = Math.min(4, rig.dist * 0.8)
  let best = { yaw, pitch, d: clear() * rig.dist }
  for (const up of [pitch, 0.3, 0.6]) for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.5, -2.5, Math.PI]) {
    if (best.d >= room) break
    rig.yaw = yaw + turn
    rig.pitch = up
    const d = clear() * rig.dist
    if (d > best.d + 0.3) best = { yaw: rig.yaw, pitch: up, d }
  }
  rig.yaw = best.yaw
  rig.pitch = best.pitch
}
/** The way to the target from here, as the turn nearest to the present one. */
function aimYaw() {
  const y = Math.atan2(drone.pos.x - goal.x, drone.pos.z - goal.z)
  return drone.yaw + Math.atan2(Math.sin(y - drone.yaw), Math.cos(y - drone.yaw))
}
/** A drag on the screen, as seen by the drone when it is not rolled over. */
export function upright(dx: number, dy: number): [number, number] {
  const s = Math.sin(drone.bank)
  const c = Math.cos(drone.bank)
  return [dx * c - dy * s, dx * s + dy * c]
}
/** A drag while something is tracked: round it, or, when only aiming, to put it off centre. */
export function steer(dx: number, dy: number) {
  if (drone.mode === 'aim' && !drone.dolly) {
    const most = (FILM.fov * Math.PI) / 360 / drone.lens * 0.8
    drone.frame.yaw = clamp(drone.frame.yaw - dx, -most, most)
    drone.frame.pitch = clamp(drone.frame.pitch + dy, -most, most)
  } else {
    // Zoomed in, the drag still walks round it at the usual pace
    rig.yaw -= dx * drone.lens
    rig.pitch = clamp(rig.pitch + dy * drone.lens, -0.3, 1.35)
  }
}
export const zoomDrone = (f: number) => {
  // The lens is busy: this takes it back
  endDolly()
  drone.zoom = clamp(drone.zoom / f, FILM.zoom[0], FILM.zoom[1])
}

/** Holds it over the fest or round the hill, whichever is nearer. */
function keepNear(p: THREE.Vector3) {
  const [x, z] = [clamp(p.x, -DRONE.reach, DRONE.reach), clamp(p.z, -DRONE.reach, DRONE.reach)]
  const out = Math.hypot(p.x - x, p.z - z)
  if (!out) return
  const [lx, lz] = [CREST.x1 - CREST.x0, CREST.z1 - CREST.z0]
  const t = clamp(((p.x - CREST.x0) * lx + (p.z - CREST.z0) * lz) / (lx * lx + lz * lz), 0, 1)
  const [cx, cz] = [CREST.x0 + lx * t, CREST.z0 + lz * t]
  const d = Math.hypot(p.x - cx, p.z - cz)
  if (d <= DRONE.round) return
  if (d - DRONE.round > out) return void (p.x = x, p.z = z)
  p.x = cx + ((p.x - cx) / d) * DRONE.round
  p.z = cz + ((p.z - cz) / d) * DRONE.round
}

/** Flying by hand. Forward is where the camera looks, along the ground; same turn as walking. Diagonals are no faster.
 * `near` flies straight at what is in the middle of the picture (1) or back from it (-1), but not into what it tracks. */
function free(x: number, z: number, y: number, near: number, dt: number, quick: boolean) {
  const sin = Math.sin(drone.yaw)
  const cos = Math.cos(drone.yaw)
  const k = 1 - Math.exp(-FILM.ease * dt)
  const n = (quick ? DRONE.fast : DRONE.slow) / Math.max(1, Math.hypot(x, z))
  want.set((x * cos + z * sin) * n, y * (quick ? DRONE.upFast : DRONE.up), (-x * sin + z * cos) * n)
  const t = drone.target
  if (near && !(near > 0 && t && drone.pos.distanceTo(goal) < Math.max(1.8, t.r * 1.2) + vel.length() * 0.5)) {
    const by = near * (quick ? DRONE.fast : DRONE.slow)
    const flat = Math.cos(drone.pitch) * by
    want.x -= sin * flat
    want.y -= Math.sin(drone.pitch) * by
    want.z -= cos * flat
  }
  aim.lerp(want, k)
  vel.lerp(aim, k)
  drone.pos.addScaledVector(vel, dt)
}

/** One frame of flight: x and z are screen-relative like walking, y is up and down. It gathers speed, glides to a stop and leans into turns. */
export function flyDrone(x: number, z: number, y: number, dt: number, boost = false) {
  if (!drone.dolly) drone.lens *= Math.pow(drone.zoom / drone.lens, 1 - Math.exp(-3 * dt))
  const quick = drone.fast || boost
  // The drone itself comes closer or moves away. The lens stays as it is
  const near = held(input.droneNear, 'KeyY', 'KeyH')
  if (near) endDolly()
  if (drone.target && !where(drone.target, goal)) {
    toast(`Lost ${drone.target.name}.`)
    untrack()
    // Nobody is at the controls, so it comes back to you
    if (drone.mini) followMe()
  }
  catchUp()
  turnRound(dt, quick)
  const p = drone.pos
  if (drone.target && (drone.mode !== 'aim' || drone.dolly)) {
    const speed = quick ? DRONE.fast : DRONE.slow
    z = clamp(z - near, -1, 1)
    // Sideways goes round it (in an orbit it picks the direction), forward and back come closer or move away
    const round = Math.min(quick ? 0.6 : 0.25, speed / rig.dist)
    if (drone.mode === 'orbit' && Math.abs(x) > 0.5 && Math.sign(x) !== drone.dir) {
      drone.dir = x > 0 ? 1 : -1
      set((s) => ({ droneTrack: s.droneTrack && { ...s.droneTrack, dir: drone.dir } }))
    }
    rig.spin += ((drone.mode === 'orbit' ? drone.dir : x) * round - rig.spin) * (1 - Math.exp(-1.6 * dt))
    rig.yaw += rig.spin * dt
    if (drone.dolly) {
      push.t += dt / (quick ? DOLLY.fast : DOLLY.slow)
      const k = Math.min(1, push.t)
      rig.dist = push.from * Math.pow(push.to / push.from, k * k * (3 - 2 * k))
    } else rig.dist = clamp(rig.dist * Math.exp(z * Math.min(0.7, speed / rig.dist) * dt), Math.max(1.8, drone.target.r * 1.2), 120)
    rig.pitch = clamp(rig.pitch + (y * Math.min(0.5, (quick ? DRONE.upFast : DRONE.up) / rig.dist)) * dt, -0.3, 1.35)
    // Quickly in from behind a tent, slowly out again
    const free = drone.dolly ? 1 : Math.min(1, clear())
    rig.near += (free - rig.near) * (1 - Math.exp(-(free < rig.near ? 5 : 1) * dt))
    // They walked in somewhere tight and stay there: find a better side, flying over gently
    rig.shut = drone.mode === 'follow' && free * rig.dist < 2.4 ? rig.shut + dt : 0
    if (rig.shut > 1.5) {
      rig.shut = rig.since = 0
      seek()
    }
    rigGoal()
    // Far from its place, it flies there at a calm top speed, setting off gently
    const off = want.distanceTo(p)
    rig.since += dt
    const go = Math.min(1, rig.since / 1.8)
    const share = (off > FILM.reach ? FILM.reach / off : 1) * go * go * (3 - 2 * go)
    posTo.forEach((c, i) => p.setComponent(i, c.step(p.getComponent(i), want.getComponent(i), FILM.look, dt, share)))
    vel.set(posTo[0].v, posTo[1].v, posTo[2].v)
  } else free(x, z, y, near, dt, quick)
  keepNear(p)
  p.y = clamp(p.y, hill(p.x, p.z) + DRONE.floor, DRONE.top + (DRONE.topHill - DRONE.top) * wild(p))

  if (drone.target) {
    const flat = Math.hypot(p.x - goal.x, p.z - goal.z)
    // Straight above it there is no telling which way to face, so it keeps its heading
    drone.yaw = yawTo.step(drone.yaw, (flat > 0.5 ? aimYaw() : drone.yaw) + drone.frame.yaw, FILM.look, dt, 1, FILM.swing)
    drone.pitch = pitchTo.step(drone.pitch, clamp(Math.atan2(p.y - goal.y, flat) + drone.frame.pitch, -1.4, 1.4), FILM.look, dt, 1, FILM.swing)
  } else {
    drone.yaw = yawTo.step(drone.yaw, cam.yaw, FILM.look, dt)
    drone.pitch = pitchTo.step(drone.pitch, cam.pitch, FILM.look, dt)
  }
  yawV = yawTo.v
  pitchV = pitchTo.v
  const sin = Math.sin(drone.yaw)
  const cos = Math.cos(drone.yaw)

  drone.speed = vel.length()
  drone.eye.copy(p)
  rollOver(dt, quick)
  if (still?.matches) drone.roll = 0
  else float(dt, sin, cos)
  if (drone.dolly) {
    const was = drone.lens
    drone.lens = clamp(drone.eye.distanceTo(goal) * push.per, DOLLY.lens[0], DOLLY.lens[1])
    // Off centre, it stays where it is in the picture
    drone.frame.yaw *= was / drone.lens
    drone.frame.pitch *= was / drone.lens
    // A moment longer than the way itself, until the drone has settled
    if (push.t > 1.35) endDolly()
  }
}

/** What a held button asks for, or its keys, which belong to the player while the drone is minimized. */
const held = (button: number, more: string, less: string) => clamp(button + (drone.mini ? 0 : (input.keys.has(more) ? 1 : 0) - (input.keys.has(less) ? 1 : 0)), -1, 1)
/** Turning by the buttons: on the spot, or round what it follows, so that this stays in the picture. */
function turnRound(dt: number, quick: boolean) {
  turnV += (held(input.droneTurn, 'KeyK', 'KeyJ') * (quick ? TURN.fast : TURN.slow) - turnV) * (1 - Math.exp(-4 * dt))
  if (Math.abs(turnV) < 0.001) return
  const by = (turnV * dt) / Math.max(1, drone.lens)
  if (!drone.target) cam.yaw -= by
  // Going round takes no notice of the lens, see steer
  else steer(drone.mode === 'aim' ? by : (turnV * dt) / drone.lens, 0)
}

/** Rolling by hand: gathers speed, and comes to rest at the angle it has. */
function rollOver(dt: number, quick: boolean) {
  const way = held(input.droneRoll, 'KeyV', 'KeyZ')
  if (way) leveling = false
  if (leveling) {
    const to = Math.round(drone.bank / (2 * Math.PI)) * 2 * Math.PI
    drone.bank = levelTo.step(drone.bank, to, FILM.look, dt)
    rollV = levelTo.v
    if (Math.abs(drone.bank - to) < 0.001 && Math.abs(rollV) < 0.001) { drone.bank = rollV = 0; leveling = false }
    return
  }
  rollV += (way * (quick ? ROLL.fast : ROLL.slow) - rollV) * (1 - Math.exp(-3 * dt))
  drone.bank += rollV * dt
}

function float(dt: number, sin: number, cos: number) {
  // Leans the way it slides or turns, and floats a little even when it holds its place
  const side = vel.x * cos - vel.z * sin
  const lean = FILM.lean * Math.tanh(side / 6 - yawV * 0.8)
  drone.roll += (lean - drone.roll) * (1 - Math.exp(-2 * dt))
  clock += dt
  drone.eye.x += Math.sin(clock * 0.53) * FILM.sway
  drone.eye.y += Math.sin(clock * 0.71) * FILM.sway * 0.7
  drone.eye.z += (Math.cos(clock * 0.41) - 1) * FILM.sway
}

const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')

/** Asks where a new photo or video goes. One that nobody has decided about yet goes to the gallery, so that it is never lost. */
function offer(img: string, file: File) {
  const old = get().droneShot
  set({ droneShot: { img, file } })
  if (old) void keepShot(old.img, 'drone', old.file)
}

/** A still of the whole view, without any buttons, at photo size. */
export async function droneSnapshot() {
  const canvas = document.querySelector('canvas')
  if (!capture.take || !canvas) return toast('The view is not ready yet.')
  const box = canvas.getBoundingClientRect()
  const shot = capture.take(box, drone.mini, get().droneHd ? Math.round(box.width * filmRatio(box.width, box.height, true)) : undefined)
  const blob = await new Promise<Blob | null>((r) => shot.toBlob(r, 'image/jpeg', 0.95))
  if (!blob) return toast('That snapshot did not work. Try again.')
  offer(shrinkAny(shot, 540), new File([blob], `winter-fest-drone-${stamp()}.jpg`, { type: 'image/jpeg' }))
}

/** Everything recorded waits in memory until it is saved, and phones have little, so players' videos stop by themselves. */
export const recordMax = () => (loadLocal('admin', false) ? Infinity : 120_000)

let rec: Film | null = null
/** Getting ready to film, or finishing the last video. */
let busy = false
export const recordingSince = () => rec?.at ?? 0
export async function startRecording() {
  const canvas = document.querySelector('canvas')
  if (rec || busy) return
  if (!canvas) return toast('The view is not ready yet.')
  busy = true
  const made = await film(canvas, get().droneHd, () => {
    toast('Your device stopped the recording. Try again if the video is too short.')
    stopRecording()
  }).catch((e) => { console.warn('no recording', e); return null })
  busy = false
  if (!made) return toast('This browser cannot record video.')
  rec = made
  set({ droneRec: true })
  // Landed meanwhile
  if (!inAir()) stopRecording()
}
export function stopRecording() {
  if (!rec) return
  const done = rec
  rec = null
  busy = true
  set({ droneRec: false })
  void done.stop().then((video) => {
    if (!video) return toast('Nothing was recorded.')
    if (!video.type.includes('mp4')) toast('This browser can only save WebM video. For MP4, record in Chrome or Safari.')
    offer(shrinkAny(done.page, 540), new File([video], `winter-fest-drone-${stamp()}.${video.type.includes('mp4') ? 'mp4' : 'webm'}`, { type: video.type }))
  }).finally(() => { busy = false })
}
export const toggleRecording = () => (rec ? stopRecording() : void startRecording())
