import { DRONE_LOST_MS, type DroneAt } from '@winter-fest/shared'
import * as THREE from 'three'

/** Another player's drone, as last heard of and as it is drawn. */
export interface Flyer {
  id: string
  /** The newest news, and how fast it was going then. */
  to: THREE.Vector3
  vel: THREE.Vector3
  yawTo: number
  pitchTo: number
  rec: boolean
  /** When that came (performance.now()). */
  heard: number
  landed: boolean
  pos: THREE.Vector3
  /** The speed as drawn, which it leans into. */
  pace: THREE.Vector3
  yaw: number
  pitch: number
  /** From 0 to 1 as it takes off, and back as it lands. */
  out: number
}
export const flyers = new Map<string, Flyer>()
/** Your own minimized drone. It is left out of its own picture. Filled in by scene/Flyers.tsx. */
export const ownDrone: { show: (on: boolean) => void } = { show: () => {} }

export function gotDrone(id: string, p: DroneAt | null) {
  const now = performance.now()
  let f = flyers.get(id)
  if (!p) return void (f && (f.landed = true))
  const [x, y, z, yaw, pitch, rec] = p
  if (!f || f.landed) {
    f = { id, to: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), yawTo: yaw, pitchTo: pitch, rec: false, heard: now, landed: false, pos: new THREE.Vector3(x, y, z), pace: new THREE.Vector3(), yaw, pitch, out: f?.out ?? 0 }
    flyers.set(id, f)
  }
  const dt = (now - f.heard) / 1000
  const far = Math.hypot(x - f.to.x, y - f.to.y, z - f.to.z)
  // Two that come at once say nothing about its speed, and a jump is no flight
  if (far > 25) { f.pos.set(x, y, z); f.vel.set(0, 0, 0) }
  else if (dt > 0.08) f.vel.set(x - f.to.x, y - f.to.y, z - f.to.z).divideScalar(Math.min(dt, 1)).clampLength(0, 16)
  f.to.set(x, y, z)
  f.yawTo = yaw
  f.pitchTo = pitch
  f.rec = rec === 1
  f.heard = now
}

const goal = new THREE.Vector3()
const was = new THREE.Vector3()
/** One frame: everybody's drone a little further along its way. `here` says whether a pilot is still at the fest. */
export function stepFlyers(dt: number, here: (id: string) => boolean) {
  const now = performance.now()
  for (const f of flyers.values()) {
    const age = now - f.heard
    if (age > DRONE_LOST_MS || !here(f.id)) f.landed = true
    f.out = THREE.MathUtils.clamp(f.out + (f.landed ? -dt : dt) / 0.6, 0, 1)
    if (f.landed && !f.out) { flyers.delete(f.id); continue }
    if (dt <= 0) continue
    // It goes on as it went until the next news, for a moment
    goal.copy(f.to).addScaledVector(f.vel, Math.min(age / 1000, 0.35))
    was.copy(f.pos)
    f.pos.lerp(goal, 1 - Math.exp(-7 * dt))
    was.subVectors(f.pos, was).divideScalar(dt)
    f.pace.lerp(was, 1 - Math.exp(-4 * dt))
    const turn = 1 - Math.exp(-7 * dt)
    f.yaw += Math.atan2(Math.sin(f.yawTo - f.yaw), Math.cos(f.yawTo - f.yaw)) * turn
    f.pitch += (f.pitchTo - f.pitch) * turn
  }
}
