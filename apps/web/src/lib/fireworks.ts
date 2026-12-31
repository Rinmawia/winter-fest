import { FIREWORK, STOCK, type ServerMsg, type ShowRocket, type StockItem } from '@winter-fest/shared'
import * as THREE from 'three'
import { fizzAt, whistleAt } from './audio.ts'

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

/** A rocket of the New Year show: every screen works the same ones out at the same time (see newyear.ts). Its own fuse lets it climb higher than a hand-lit one. */
export function launchShow(r: ShowRocket) {
  const p = new THREE.Vector3(...r.p)
  rockets.push({ p, v: new THREE.Vector3(...r.v), born: performance.now(), fuse: r.fuse, hue: r.hue, style: r.style })
  whistleAt(p.x, p.y, p.z, r.fuse)
}

/** A fountain cracker or bomb sitting on the ground. `lit` is when its fuse runs out, `done` when it is all over. */
export interface Plant { key: number; item: StockItem; p: THREE.Vector3; hue: number; lit: number; done: number; by: string; went?: boolean }
export const plants: Plant[] = []
const seen = new Set<() => void>()
/** For the scene, which draws the planted things. */
export const onPlants = (f: () => void) => { seen.add(f); return () => { seen.delete(f) } }
const changed = () => { for (const f of seen) f() }
let key = 0
/** Somebody set one down. It sits fizzing on its fuse, then goes. */
export function planted(m: Extract<ServerMsg, { t: 'planted' }>) {
  const now = performance.now()
  const s = STOCK[m.item]
  const pl: Plant = { key: ++key, item: m.item, p: new THREE.Vector3(...m.p), hue: m.hue, lit: now + m.fuse, done: now + m.fuse + s.burn + 2500, by: m.id }
  plants.push(pl)
  if (m.item === 'fountain') setTimeout(() => fizzAt(pl.p.x, pl.p.y, pl.p.z, s.burn / 1000), m.fuse)
  setTimeout(() => {
    const i = plants.indexOf(pl)
    if (i >= 0) plants.splice(i, 1)
    changed()
  }, pl.done - now)
  changed()
}
