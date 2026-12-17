import { Anim, type ItemId, type Pos, SPAWN } from '@winter-fest/shared'
import * as THREE from 'three'

/** Per-frame state. It changes 60 times a second, so it lives outside React and the store. */
export interface Ent {
  id: string
  pos: THREE.Vector3
  ry: number
  anim: number
  /** Last position from the network; the rendered one eases towards it. */
  to: Pos
  obj: THREE.Group | null
  /** What the limbs should do, read by <Avatar>. */
  pose: Pose
}
export interface Pose {
  anim: number
  hold: ItemId | null
  link: 'carrier' | 'carried' | 'handL' | 'handR' | null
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
}
export const newPose = (anim = 0): Pose => ({ anim, hold: null, link: null, kick: 0, shot: 0, aim: 0, hit: 0, phone: 0, hidePhone: false })

export const ents = new Map<string, Ent>()
export const me: Ent = { id: '', pos: new THREE.Vector3(SPAWN.x + (Math.random() - 0.5) * 9, 0, SPAWN.z + (Math.random() - 0.5) * 7), ry: Math.PI, anim: 0, to: [0, 0, 0, 0, 0], obj: null, pose: newPose() }
export function makeEnt(id: string, p: Pos): Ent {
  return { id, pos: new THREE.Vector3(p[0], p[1], p[2]), ry: p[3], anim: p[4], to: p, obj: null, pose: newPose(p[4]) }
}

export const cam = { yaw: 0, pitch: 0.02, dist: 7, photo: false, selfie: false, zoom: 4 }
/** Riding a skateboard or scooter: `v` is the current speed, so it glides to a stop. */
export const ride = { on: false, v: 0 }
/** Movement and trigger input, written by keyboard, mouse, joystick and the item button. */
export const input = { keys: new Set<string>(), stick: { x: 0, y: 0 }, jump: false, fire: false }
export const emote = { code: Anim.idle as number, until: 0 }

/** serverNow() keeps the lights, drones and screens in step for everyone. */
let offset = 0
export const syncClock = (serverNow: number) => { offset = serverNow - Date.now() }
export const serverNow = () => Date.now() + offset

/** `from` is the thrower's id: their own body never stops their shots. */
export interface Ball { p: THREE.Vector3; v: THREE.Vector3; born: number; mine: boolean; gel: boolean; by: string; from: string }
export const balls: Ball[] = []
/** When one of my gel shots last hit somebody, for the crosshair. */
export const marks = { hit: 0 }

/** Filled in by the renderer; draws what is inside this part of the window at photo size. */
export const capture: { take: ((r: DOMRect) => HTMLCanvasElement) | null } = { take: null }
