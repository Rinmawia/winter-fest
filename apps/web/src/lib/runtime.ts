import { Anim, type Pos, SPAWN } from '@winter-fest/shared'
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
export interface Pose { anim: number; hold: string | null; link: 'carrier' | 'carried' | 'handL' | 'handR' | null; kick: number }
export const newPose = (anim = 0): Pose => ({ anim, hold: null, link: null, kick: 0 })

export const ents = new Map<string, Ent>()
export const me: Ent = { id: '', pos: new THREE.Vector3(SPAWN.x + (Math.random() - 0.5) * 9, 0, SPAWN.z + (Math.random() - 0.5) * 7), ry: Math.PI, anim: 0, to: [0, 0, 0, 0, 0], obj: null, pose: newPose() }
export function makeEnt(id: string, p: Pos): Ent {
  return { id, pos: new THREE.Vector3(p[0], p[1], p[2]), ry: p[3], anim: p[4], to: p, obj: null, pose: newPose(p[4]) }
}

export const cam = { yaw: 0, pitch: 0.02, dist: 7, photo: false, selfie: false }
/** Combined movement and look input, written by keyboard and joysticks. */
export const input = { keys: new Set<string>(), stick: { x: 0, y: 0 }, look: { x: 0, y: 0 }, jump: false }
export const emote = { code: Anim.idle as number, until: 0 }

/** serverNow() keeps the lights, drones and screens in step for everyone. */
let offset = 0
export const syncClock = (serverNow: number) => { offset = serverNow - Date.now() }
export const serverNow = () => Date.now() + offset

export interface Ball { p: THREE.Vector3; v: THREE.Vector3; born: number; mine: boolean }
export const balls: Ball[] = []

/** Filled in by the renderer; returns a portrait JPEG of what the camera sees. */
export const capture: { take: (() => string) | null } = { take: null }
