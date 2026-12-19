import { FIREWORK, type ServerMsg } from '@winter-fest/shared'
import * as THREE from 'three'
import { whistleAt } from './audio.ts'

/** A firework on its way up. It bursts once its fuse runs out, or when it hits something. */
export interface Rocket { p: THREE.Vector3; v: THREE.Vector3; born: number; fuse: number; hue: number; style: number }
export const rockets: Rocket[] = []

/** Somebody lit one, maybe us: the server says where, which way, and what it will look like. */
export function launch(m: Extract<ServerMsg, { t: 'firework' }>) {
  const p = new THREE.Vector3(...m.p)
  const fuse = (FIREWORK.range / FIREWORK.speed) * (0.85 + Math.random() * 0.3)
  rockets.push({ p, v: new THREE.Vector3(...m.v), born: performance.now(), fuse, hue: m.hue, style: m.style })
  whistleAt(p.x, p.y, p.z, fuse)
}
