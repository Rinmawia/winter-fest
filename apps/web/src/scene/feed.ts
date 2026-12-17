import { STAGE } from '@winter-fest/shared'
import * as THREE from 'three'
import { type Ent, ents, me, serverNow } from '../lib/runtime.ts'
import { GFX } from '../lib/gfx.ts'
import { get } from '../lib/store.ts'

/** The random cam: a second, small camera that wanders the crowd and renders into a texture. */
export const SHOT_MS = 7000
export const feed = {
  target: new THREE.WebGLRenderTarget(448, 252, { samples: 0 }),
  camera: new THREE.PerspectiveCamera(48, 448 / 252, 0.1, 200),
  /** Screens that show this texture must not be drawn into it. */
  hide: new Set<THREE.Object3D>(),
  /** Set while a side screen is on the cam slot. */
  on: false,
  /** Set while a side screen is inside the player's view. */
  seen: true,
  caption: '',
}
let last = 0

let shot = { slot: -1, id: null as string | null }
/** Who the random cam is on, if anyone. Sorting a full ground is only worth it once per shot. */
export const shotOf = () => (feed.on && feed.seen ? (currentShot(), shot.id) : null)
/** Same slot and same sorted player list give everyone the same shot. */
export function currentShot(): { ent: Ent | null; name: string; slot: number } {
  const slot = Math.floor(serverNow() / SHOT_MS)
  const s = get()
  if (shot.slot !== slot || (shot.id && !s.players[shot.id])) {
    const ids = Object.keys(s.players).filter((id) => !s.blocked.includes(id)).sort()
    const h = Math.abs(Math.imul(slot, 2654435761) >> 8)
    shot = { slot, id: !ids.length || h % 5 === 0 ? null : ids[h % ids.length] }
  }
  const { id } = shot
  if (!id) return { ent: null, name: 'Live from the pit', slot }
  return { ent: id === s.myId ? me : (ents.get(id) ?? null), name: s.players[id].name, slot }
}

export function updateFeed(): boolean {
  if (!feed.on || !feed.seen) return false
  const now = performance.now()
  if (now - last < (GFX[get().quality].feedMs)) return false
  last = now
  const { ent, name, slot } = currentShot()
  feed.caption = name
  const t = (serverNow() % SHOT_MS) / SHOT_MS
  const a = slot * 2.4 + t * 0.7
  if (ent) {
    const r = 3.6 - t * 0.8
    feed.camera.position.set(ent.pos.x + Math.sin(ent.ry + (t - 0.5) * 0.9) * r, ent.pos.y + 1.9, ent.pos.z + Math.cos(ent.ry + (t - 0.5) * 0.9) * r)
    feed.camera.lookAt(ent.pos.x, ent.pos.y + 1.25, ent.pos.z)
  } else {
    feed.camera.position.set(Math.sin(a) * 24, 7, 6 + Math.abs(Math.cos(a)) * 22)
    feed.camera.lookAt(0, STAGE.h + 2, 4)
  }
  return true
}
