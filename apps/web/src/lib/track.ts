import { API, CAROUSEL, FERRIS, PLACES, type PlaceId, PLOTS, plotName, TREE, ZIP, hill, sizeOf, tallOf } from '@winter-fest/shared'
import * as THREE from 'three'
import { CATS } from './cats.ts'
import { clover } from './clover.ts'
import { ents, me } from './runtime.ts'
import { get } from './store.ts'

/** Something the drone keeps in the picture. `r` is roughly how big it is, in metres. */
export type Target = { name: string; r: number } & (
  | { kind: 'player'; id: string }
  | { kind: 'cat'; i: number }
  | { kind: 'clover' }
  | { kind: 'spot'; at: THREE.Vector3 }
  /** Whatever was clicked, held by a point on it, so it is followed if it moves. */
  | { kind: 'thing'; obj: THREE.Object3D; local: THREE.Vector3; at: THREE.Vector3 }
)

type Landmark = { name: string; at: THREE.Vector3; r: number }
const spot = (name: string, x: number, y: number, z: number, r: number): Landmark => ({ name, at: new THREE.Vector3(x, y, z), r })
/** Tall or wide places are framed by their middle; the rest are looked at just above head height. */
const TALL: Partial<Record<PlaceId, Landmark>> = {
  stage: spot('Main stage', 0, 6, -2, 17),
  ferris: spot('Ferris wheel', FERRIS.x, hill(FERRIS.x) + FERRIS.y, FERRIS.z, FERRIS.r + 2),
  carousel: spot('Carousel', CAROUSEL.x, hill(CAROUSEL.x) + 2.5, CAROUSEL.z, CAROUSEL.r + 1),
  zip: spot('Zip line tower', ZIP.x, hill(ZIP.x) + ZIP.y / 2, ZIP.z, 15),
}
export const LANDMARKS: Landmark[] = [
  ...(Object.keys(PLACES) as PlaceId[]).map((k) => TALL[k] ?? spot(PLACES[k].name, PLACES[k].x, hill(PLACES[k].x, PLACES[k].z) + 2, PLACES[k].z, 7)),
  spot('Wishing tree', TREE.x, 8, TREE.z, 9),
  spot('Drone show', -46, 26, 24, 16),
  spot('Api', API.x, 1, API.z, 1.5),
]
export const landmark = (l: Landmark): Target => ({ kind: 'spot', name: l.name, at: l.at, r: l.r })
export const player = (id: string): Target => ({ kind: 'player', id, name: id === me.id ? 'You' : (get().players[id]?.name ?? 'Player'), r: 1 })
export const cat = (i: number): Target => ({ kind: 'cat', i, name: CATS[i].name, r: 0.4 })
export const bulldog: Target = { kind: 'clover', name: 'Clover', r: 0.5 }

/** Filled in by Cats.tsx's own list of where each cat is drawn. */
export const cats: { at: { x: number; z: number; ready: boolean }[] } = { at: [] }

/** Where the target's middle is now. False once it is gone, such as a player who left. */
export function where(t: Target, out: THREE.Vector3): boolean {
  if (t.kind === 'player') {
    const e = t.id === me.id ? me : ents.get(t.id)
    if (!e) return false
    out.set(e.pos.x, e.pos.y + 1.2 * sizeOf(tallOf(get().players[t.id]?.look)), e.pos.z)
  } else if (t.kind === 'cat') {
    const c = cats.at[t.i]
    if (!c?.ready) return false
    out.set(c.x, hill(c.x) + 0.3, c.z)
  } else if (t.kind === 'clover') {
    if (!clover.ready) return false
    out.set(clover.x, hill(clover.x, clover.z) + 0.35, clover.z)
  } else {
    if (t.kind === 'thing') {
      let top: THREE.Object3D = t.obj
      while (top.parent) top = top.parent
      // Taken down meanwhile: keep looking at where it was
      if (top instanceof THREE.Scene) t.obj.localToWorld(t.at.copy(t.local))
    }
    out.copy(t.at)
  }
  return true
}

const ray = new THREE.Raycaster()
const v = new THREE.Vector3()
const from = new THREE.Vector3()
/** Really drawn, and not a light beam, a glow or a pane of glass. */
function seen(o: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false
  const m = (o as THREE.Mesh).material
  const one = Array.isArray(m) ? m[0] : m
  return !!one && one.visible && !(one.transparent && (one.opacity < 0.6 || !one.depthWrite)) && one.side !== THREE.BackSide
}

/** The scene, for the film page. */
export const stage: { scene: THREE.Object3D | null } = { scene: null }
/** How far from `a` towards `b` the first solid thing is, or null. People do not count, as they move. The last `short` metres before `b` are not looked at. */
export function solidAt(a: THREE.Vector3, b: THREE.Vector3, people: ReadonlySet<THREE.Object3D>, short: number): number | null {
  if (!stage.scene) return null
  ray.set(a, v.copy(b).sub(a).normalize())
  ray.camera ??= new THREE.PerspectiveCamera() // floating signs ask for one, though they do not count here
  ray.far = a.distanceTo(b) - short
  const person = (o: THREE.Object3D | null): boolean => !!o && (people.has(o) || person(o.parent))
  return ray.intersectObject(stage.scene, true).find((i) => (i.object as THREE.Mesh).isMesh && seen(i.object) && !person(i.object))?.distance ?? null
}

/** What is under this point of the window (CSS pixels): somebody or a cat close by, or else the first solid thing. */
export function pickAt(x: number, y: number, camera: THREE.PerspectiveCamera, scene: THREE.Object3D, w: number, h: number): Target | null {
  camera.updateMatrixWorld()
  camera.getWorldPosition(from)
  ray.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), camera)
  ray.far = 300
  const hit = ray.intersectObject(scene, true).find((i) => (i.object as THREE.Mesh).isMesh && seen(i.object))
  const s = get()
  let best: Target | null = null
  let score = Infinity
  const tall = h / (2 * Math.tan((camera.fov * Math.PI) / 360))
  const near = [...[me, ...ents.values()].filter((e) => !s.blocked.includes(e.id) && s.players[e.id]).map((e) => player(e.id)), ...CATS.map((_, i) => cat(i)), bulldog]
  for (const t of near) {
    if (!where(t, v)) continue
    const d = v.distanceTo(from)
    // Behind something solid
    if (hit && hit.distance < d - 1.5) continue
    v.project(camera)
    if (v.z > 1) continue
    const off = Math.hypot(((v.x + 1) / 2) * w - x, ((1 - v.y) / 2) * h - y)
    if (off < Math.max(24, (tall / d) * t.r) && off < score) { best = t; score = off }
  }
  if (best || !hit) return best
  const at = hit.point.clone()
  const stall = PLOTS.findIndex((p) => p && Math.hypot(p.x - at.x, p.z - at.z) < 3.4)
  const place = LANDMARKS.filter((l) => l.at.distanceTo(at) < l.r).sort((a, b) => a.r - b.r)[0]
  return { kind: 'thing', name: stall >= 0 && at.y < 6 ? plotName(stall) : (place?.name ?? 'This spot'), r: 1.5, obj: hit.object, local: hit.object.worldToLocal(at.clone()), at }
}
