import { Anim, type CamSpot, type CraftKind, type DiveKit, type ItemId, MOVE_MS, type Pos, RN, RN_LAP, RN_RISE, lapsTo, spawnAt } from '@winter-fest/shared'
import { lastSpot } from './spot.ts'
import * as THREE from 'three'

/** Per-frame state. It changes 60 times a second, so it lives outside React and the store. */
export interface Ent {
  id: string
  pos: THREE.Vector3
  ry: number
  anim: number
  /** Their number, see PlayerInfo. */
  n: number
  /** Last position from the network, and the steady walk towards it: where from, since when, how long. */
  to: Pos
  from: Pos
  since: number
  takes: number
  /** Set while a full avatar is drawn for them. Everyone else is part of the crowd, see Crowd.tsx. */
  obj: THREE.Group | null
  /** Their blob shadow, which stays on the ground when they jump. */
  shadow: THREE.Object3D | null
  /** What the limbs should do, read by <Avatar>. */
  pose: Pose
  /** Leaning with a ride, like the coaster's slope and banking: forward and sideways, in radians. */
  tilt?: { pitch: number; roll: number }
  /** Lying down: 0 upright, 1 flat on the back. */
  flat?: number
}
export interface Pose {
  anim: number
  /** Sitting at a Krismas Ruai table: the plate stands on it. */
  table?: boolean
  hold: ItemId | null
  link: 'carrier' | 'carried' | 'handL' | 'handR' | 'pillion' | null
  /** Holding a cat against the chest, for a selfie with it. */
  cradle?: boolean
  /** Pulling an arm back to throw a stick, 0 to 1. */
  wind?: number
  /** For a dance everyone sees in step (the OTB show): when it started, on the server's clock. 0 is your own time. */
  danceAt: number
  /** Holding hands: where in the world the two hands meet, so both arms reach the same spot whatever their sizes. */
  grip: THREE.Vector3 | null
  /** Flying a kite: where in the world it is, for the arm that holds it, and where the hand with the string is. */
  kite?: THREE.Vector3 | null
  string?: THREE.Vector3 | null
  /** Kissing: metres to lower the mouth (the taller one bows) or, below zero, to raise it (the shorter one lifts the chin). */
  kissDip?: number
  /** Hugging: arms round the other one, who is this way (1 to the left, -1 to the right). */
  hug?: number
  /** Hand in hand, resting the head on the other one, who is this way (1 left, -1 right), and being rested on. */
  rest?: { side: number; on: boolean } | null
  /** Kissing while sitting or lying: which way the other one is from the nose (radians, to the left), and how far the upper body leans that way. */
  /** The kiss somebody else is in since then (local ms), standing. */
  kissAt?: number
  kissTo?: { turn: number; lean: number } | null
  /** Pushing along while sitting or lying, 0 to 1, and where the body was a frame ago to tell. */
  scoot?: number
  lastX?: number
  lastZ?: number
  /** What they sit in on the river this frame, and whether they swim or paddle on, or only keep afloat. */
  aboard?: CraftKind | null
  /** On a floaty: sitting up and not lying, and taking a sip or a bite. */
  sits?: boolean
  sipping?: boolean
  strokes?: boolean
  /** Under water, and with what. `sink` is how steeply they go down, in radians, below zero on the way up. */
  under?: boolean
  dive?: DiveKit | null
  sink?: number
  lastY?: number
  /** A line out while sitting: the arms hold the rod, and the rest of the body stays seated. */
  angling?: boolean
  /** Climbing a rock, see climb.ts: metres climbed so far, for the hands and feet, and how far the body leans to the rock (radians). */
  climbs?: boolean
  climbed?: number
  lean?: number
  /** When the net scoop last went into the water. */
  scoopAt?: number
  /** When the arm last threw something. */
  kick: number
  /** When the blaster last fired, and how far up it points (radians). */
  shot: number
  aim: number
  /** When a gel ball or snowball last landed on this body. */
  hit: number
  /** PhoneBit state. */
  phone: number
  /** In your own selfie the phone is the camera, so it is not in the picture. */
  hidePhone: boolean
  /** When the feet last hit the ground after a jump, for a little squash. */
  land: number
  /** A magazine change: when it started and when it ends (local ms). */
  reloadAt: number
  reloadUntil: number
  /** Rice beer: spinning eyes until then (local ms). */
  drunkUntil?: number
  /** How far along their stride a Phung is, in half circles: one more with every heavy step. Unset, it follows the clock. */
  stride?: number
  /** Standing where nobody may smoke, so the chief's pipe stays down. */
  noSmoke?: boolean
  /** Passed out (lying flat) until then (local ms). */
  outUntil?: number
}
/** The ground shaking under your own feet: how hard, dying away. CameraRig reads it. */
export const quake = { k: 0, /** The same for something far heavier than a step, which rolls on for longer. */ long: 0 }
export const newPose = (anim = 0): Pose => ({ anim, danceAt: 0, hold: null, link: null, grip: null, kick: 0, shot: 0, aim: 0, hit: 0, phone: 0, hidePhone: false, land: 0, reloadAt: 0, reloadUntil: 0 })

export const ents = new Map<string, Ent>()
/** The same people by number. */
export const byNumber: (Ent | undefined)[] = []
/** Back where this tab left off, or at one of the meeting spots. */
export const me: Ent = { id: '', n: -1, from: [0, 0, 0, 0, 0], since: 0, takes: 1, pos: (({ x, y, z }) => new THREE.Vector3(x, y, z))(lastSpot ?? { ...spawnAt(), y: 0 }), ry: lastSpot?.ry ?? Math.PI, anim: 0, to: [0, 0, 0, 0, 0], obj: null, shadow: null, pose: newPose() }
export function addEnt(id: string, n: number, p: Pos) {
  const e: Ent = { id, n, pos: new THREE.Vector3(p[0], p[1], p[2]), ry: p[3], anim: p[4], to: p, from: p, since: 0, takes: 1, obj: null, shadow: null, pose: newPose(p[4]) }
  ents.set(id, e)
  byNumber[n] = e
}
export function dropEnt(id: string) {
  const e = ents.get(id)
  if (!e) return
  ents.delete(id)
  if (byNumber[e.n] === e) byNumber[e.n] = undefined
}
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
/** News of where somebody is. People far away are heard of less often, so each one gets there just as the next news is due. */
export function heard(e: Ent, to: Pos, now: number) {
  // The same place again, sent in case we missed it
  if (to[0] === e.to[0] && to[1] === e.to[1] && to[2] === e.to[2] && to[3] === e.to[3]) return void (e.to = to)
  const gap = now - e.since
  // Over an end of Ramhlun North they walk on from the other one
  const laps = to[2] < RN.z1 ? lapsTo(e.pos.x, to[0]) : 0
  e.from = [e.pos.x + laps * RN_LAP, e.pos.y - laps * RN_RISE, e.pos.z, e.ry, 0]
  e.to = to
  e.since = now
  e.takes = gap < 1400 ? Math.max(MOVE_MS / 2, gap) * 1.1 : MOVE_MS * 1.2
}
export function glide(e: Ent, now: number) {
  const [x, y, z, r, a] = e.to
  const k = Math.min(1, (now - e.since) / e.takes)
  // Too far to glide: they were set down somewhere else
  if (Math.hypot(x - e.from[0], z - e.from[2]) > 14) e.pos.set(x, y, z)
  else e.pos.set(e.from[0] + (x - e.from[0]) * k, e.from[1] + (y - e.from[1]) * k, e.from[2] + (z - e.from[2]) * k)
  e.ry = e.from[3] + turnTo(e.from[3], r) * Math.min(1, k * 1.6)
  e.anim = a
}
/** How many people get a full avatar, as a share of the usual. Lowered on devices that cannot keep up. */
export const detail = { share: 1 }

/** Where the stage cam goes while an announcement about a place is up, and until when (server time). */
export const camFocus: { spot: CamSpot | null; until: number } = { spot: null, until: 0 }
export const cam = { yaw: lastSpot?.yaw ?? 0, pitch: lastSpot?.pitch ?? 0.02, dist: 6.4, photo: false, selfie: false, /** With `photo`: seen from your kite, see kite.ts. */ kite: false, zoom: 4, booth: false, lens: 1, /** Focal length of the phone camera now, as a multiple of what it is at 1x. */ focal: 1 }
/**
 * Where your own phone is held in a selfie, from the feet: along the nose, towards the right hand,
 * and up. CameraRig moves it to fit whoever is in the picture with you; the arm reaches for it, unless
 * `reach` is off because the phone is held out of sight, as while dancing with a partner.
 */
export const selfieHold = { out: 1.75, side: 0.5, up: 1.82, reach: true }
/** Where the photobooth's window sits on screen, in CSS pixels, so its camera frames the platform inside it. `zoom` and `pan` vary each strip shot. */
export const boothView = { cy: 0, h: 0, zoom: 1, pan: { x: 0, y: 0 } }
/** Riding a skateboard or scooter: `v` is the current speed, so it glides to a stop. */
export const ride = { on: false, v: 0 }
/** Movement and trigger input, written by keyboard, mouse, joystick and the item button. */
export const input = { keys: new Set<string>(), stick: { x: 0, y: 0 }, jump: false, jumpHeld: false, sprint: false, fire: false, droneY: 0, droneRoll: 0, /** A button that turns the drone is held: 1 is to the right. */ droneTurn: 0, /** The same for flying closer (1) or farther away (-1). */ droneNear: 0, /** The Down button is held, while diving. */ down: false }
export const emote = { code: Anim.idle as number, until: 0 }

/** serverNow() keeps the lights, drones and screens in step for everyone. */
let offset = 0
export const syncClock = (serverNow: number) => { offset = serverNow - Date.now() }
/**
 * On your own computer only: `?now=2026-12-31T18:30:05Z` puts your screen at that moment and the clock runs on
 * from there (the New Year show is the hour from 2026-12-31T18:30:00Z). A local dev server follows it too, from
 * the `now` hello carries, so pickups and announcements line up; production ignores it.
 */
const askedNow = (() => {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return 0
  const q = new URLSearchParams(location.search).get('now')
  const t = q ? Date.parse(q) : NaN
  return Number.isFinite(t) ? t - Date.now() : 0
})()
export const serverNow = () => Date.now() + offset + askedNow
/** True while this screen follows a `?now=` link; hello then tells a local dev server to follow that clock too. */
export const devClock = askedNow !== 0

/** `from` is the thrower's id: their own body never stops their shots. */
export interface Ball { p: THREE.Vector3; v: THREE.Vector3; born: number; mine: boolean; gel: ItemId | null; by: string; from: string }
export const balls: Ball[] = []
/** When one of my gel shots last hit somebody, for the crosshair. */
export const marks = { hit: 0 }

/** Filled in by the renderer; draws what is inside this part of the window at photo size, or what a minimized drone sees. */
export const capture: {
  take: ((r: DOMRect, byDrone?: boolean, /** How many pixels wide, for a drone's photo in full HD. */ width?: number) => HTMLCanvasElement) | null
  /** Set while a video is filmed: called right after the view is drawn, while the canvas can still be read. */
  frame: (() => void) | null
} = { take: null, frame: null }
