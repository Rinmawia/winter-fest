import { Anim, BOOTH_SPOT, CAROUSEL, COASTER, type CamSpot, DANCES, DONATION_BOOTH, FERRIS, GAME_BOOTHS, type Link, STAGE, ZIP } from '@winter-fest/shared'
import * as THREE from 'three'
import { type Ent, camFocus, ents, me, serverNow } from '../lib/runtime.ts'
import { filming } from '../lib/filming.ts'
import { GFX } from '../lib/gfx.ts'
import { get, notify } from '../lib/store.ts'
import { FAR_LAYER } from './Cull.tsx'
import { DRONES, droneFace } from './Drones.tsx'

/** The stage cam: a second, small camera that wanders the crowd and renders into a texture. */
export const SHOT_MS = 7000
export const feed = {
  target: new THREE.WebGLRenderTarget(448, 252, { samples: 0 }),
  camera: new THREE.PerspectiveCamera(48, 448 / 252, 0.1, 200),
  /** Screens that show this texture must not be drawn into it. */
  hide: new Set<THREE.Object3D>(),
  /** You are hidden from your own camera at times (first person, too near the lens), never from the stage cam. */
  meShown: true,
  /** Set while a side screen is on the cam slot. */
  on: false,
  /** Set while a side screen is inside the player's view. */
  seen: true,
  caption: '',
}
// Whatever Low leaves out of your own view may be right in front of this one
feed.camera.layers.enable(FAR_LAYER)
let last = 0
/** Films are made without a graphics card, and the stage cam costs as much again as the picture itself. */
const FILM_MS = 500

type Kind = 'pit' | 'carnival' | 'player' | 'drones' | 'spot' | 'zip'
let shot = { slot: -1, id: null as string | null, kind: 'pit' as Kind, caption: '', spot: null as CamSpot | null }
/** Who the stage cam is on, if anyone. Sorting a full ground is only worth it once per shot. */
export const shotOf = () => (feed.on && feed.seen ? (currentShot(), shot.id) : null)
/** The last shot in which I was featured, so the toast comes at most once per shot and not too often. */
let lastFeat = -100

const LINKED: Record<Link['kind'], string> = { dance: 'dancing', hands: 'holding hands', carry: 'shoulder ride', ride: 'scooter ride' }
/** Rides at the carnival the cam cuts to: where to look, how far out and how high. */
const RIDES_CAM = [
  { x: FERRIS.x, y: FERRIS.y * 0.8, z: FERRIS.z, r: 30, up: 8, name: 'Live from the carnival' },
  { x: CAROUSEL.x, y: 2.4, z: CAROUSEL.z, r: 12, up: 4, name: 'Live from the carousel' },
  { x: COASTER.station.x, y: 5, z: COASTER.station.z + 8, r: 26, up: 10, name: 'Live from the roller coaster' },
]
const midBooths = (GAME_BOOTHS[0].x + GAME_BOOTHS[GAME_BOOTHS.length - 1].x) / 2
/**
 * Where the cam goes while an announcement about a place is up: a slow orbit round it, or for the
 * charity booth (indoors) a gentle drift in front of it.
 */
const SPOTS: Record<CamSpot, { x: number; y: number; z: number; r: number; up: number; name: string; front?: number }> = {
  zip: { x: ZIP.x, y: ZIP.y * 0.62, z: ZIP.z, r: 30, up: 16, name: 'Live from the zip line' },
  coaster: { ...RIDES_CAM[2], name: 'Live from the roller coaster' },
  ferris: { ...RIDES_CAM[0], name: 'Live from the ferris wheel' },
  carousel: { ...RIDES_CAM[1], name: 'Live from the carousel' },
  carnival: { x: midBooths, y: 2, z: GAME_BOOTHS[0].z, r: 22, up: 6, name: 'Live from the carnival games' },
  charity: { x: DONATION_BOOTH.x, y: 2.2, z: DONATION_BOOTH.z, r: 5.5, up: 2.6, name: 'The support booth', front: DONATION_BOOTH.ry },
  photobooth: { x: BOOTH_SPOT.x, y: 2, z: BOOTH_SPOT.z, r: 8, up: 4.5, name: 'Official Winter Fest photobooth', front: Math.PI },
}

/**
 * Same slot and same sorted lists give everyone the same shot. Couples come first: people holding
 * hands, carrying someone or dancing together, then anyone dancing. Now and then the cam cuts away to
 * the pit or to a ride at the carnival.
 */
/**
 * Players on a zip line cable right now: in the harness (the swing pose) and high above the ground,
 * which the playground swings never are. Sorted, so every screen agrees on who comes first.
 */
function zipping(s: ReturnType<typeof get>): string[] {
  const out: string[] = []
  for (const id in s.players) {
    if (s.blocked.includes(id)) continue
    const e = id === s.myId ? me : ents.get(id)
    if (e && e.anim === Anim.swing && e.pos.y > 8) out.push(id)
  }
  return out.sort()
}

export function currentShot(): { ent: Ent | null; name: string; slot: number; kind: Kind } {
  const now = serverNow()
  const slot = Math.floor(now / SHOT_MS)
  const s = get()
  // A super chat in the sky takes the cam for as long as it flies
  const sc = s.supers.find((x) => now >= x.startAt && now < x.startAt + x.seconds * 1000)
  if (sc) {
    if (shot.kind !== 'drones' || shot.slot !== slot) shot = { slot, id: null, kind: 'drones', caption: `Super chat from ${sc.name}`, spot: null }
  } else if (camFocus.spot && now < camFocus.until) {
    const spot = camFocus.spot
    if (shot.kind !== 'spot' || shot.spot !== spot) shot = { slot, id: null, kind: 'spot', caption: SPOTS[spot].name, spot }
  } else if (zipping(s).length) {
    // Someone flying down a zip line has the cam from the moment they leave the tower until they land
    const riders = zipping(s)
    if (shot.kind !== 'zip' || !shot.id || !riders.includes(shot.id)) {
      const id = riders[slot % riders.length]
      shot = { slot, id, kind: 'zip', caption: `${s.players[id].name} on the zip line`, spot: null }
    }
  } else if (shot.slot !== slot || shot.kind === 'drones' || shot.kind === 'spot' || shot.kind === 'zip' || (shot.id && !s.players[shot.id])) {
    const ok = (id: string) => !s.blocked.includes(id) && !!s.players[id]
    const ids = Object.keys(s.players).filter(ok).sort()
    const pairs = s.links.filter((l) => ok(l.leader) && ok(l.follower)).sort((a, b) => (a.leader < b.leader ? -1 : 1))
    const dancers = ids.filter((id) => !pairs.some((l) => l.leader === id || l.follower === id) && DANCES.includes((id === s.myId ? me : ents.get(id))?.anim ?? -1))
    const h = Math.abs(Math.imul(slot, 2654435761) >> 8)
    const r = h % 10
    if (!ids.length || r === 0) shot = { slot, id: null, kind: 'pit', caption: 'Live from the pit', spot: null }
    else if (r === 1 || (r === 2 && !pairs.length && !dancers.length)) shot = { slot, id: null, kind: 'carnival', caption: RIDES_CAM[(h >> 4) % RIDES_CAM.length].name, spot: null }
    else if (r <= 8 && pairs.length) {
      const l = pairs[(h >> 4) % pairs.length]
      shot = { slot, id: l.leader, kind: 'player', caption: `${s.players[l.leader].name} and ${s.players[l.follower].name}, ${LINKED[l.kind]}`, spot: null }
    } else if (r <= 8 && dancers.length) {
      const id = dancers[(h >> 4) % dancers.length]
      shot = { slot, id, kind: 'player', caption: `${s.players[id].name} dancing`, spot: null }
    } else {
      const id = ids[h % ids.length]
      shot = { slot, id, kind: 'player', caption: s.players[id].name, spot: null }
    }
  }
  // A little wave to whoever the cam is on, when the cam slot is actually on a screen
  if (feed.on && (shot.kind === 'player' || shot.kind === 'zip') && shot.id === s.myId && slot - lastFeat >= 2) {
    lastFeat = slot
    notify('You are featured on stage cam!')
  }
  const { id, kind, caption } = shot
  if (!id) return { ent: null, name: caption, slot, kind }
  return { ent: id === s.myId ? me : (ents.get(id) ?? null), name: caption, slot, kind }
}

export function updateFeed(): boolean {
  if (!feed.on || !feed.seen) return false
  const now = performance.now()
  if (now - last < (filming.on ? FILM_MS : GFX[get().quality].feedMs)) return false
  last = now
  const { ent, name, slot, kind } = currentShot()
  // On Low a shot of a person leaves out the distance behind them
  const far = GFX[get().quality].lite && kind === 'player' ? 45 : 200
  if (feed.camera.far !== far) { feed.camera.far = far; feed.camera.updateProjectionMatrix() }
  feed.caption = name
  const t = (serverNow() % SHOT_MS) / SHOT_MS
  const a = slot * 2.4 + t * 0.7
  if (kind === 'drones') {
    // Square on to the drone show, from the side it faces, drifting in slowly
    const d = 34 - t * 4
    const sx = Math.sin(droneFace.ry + Math.sin(a) * 0.12)
    const sz = Math.cos(droneFace.ry + Math.sin(a) * 0.12)
    feed.camera.position.set(DRONES.x + sx * d, DRONES.y - 6, DRONES.z + sz * d)
    feed.camera.lookAt(DRONES.x, DRONES.y, DRONES.z)
  } else if (kind === 'spot' && shot.spot) {
    const p = SPOTS[shot.spot]
    const k = ((serverNow() - camFocus.until + 21_000) / 21_000)
    if (p.front !== undefined) {
      // Indoors: in front of it, sliding a little side to side
      const b = p.front + Math.sin(k * 2.4) * 0.35
      feed.camera.position.set(p.x + Math.sin(b) * p.r, p.up, p.z + Math.cos(b) * p.r)
    } else {
      const b = k * 1.6
      feed.camera.position.set(p.x + Math.sin(b) * p.r, p.up, p.z + Math.cos(b) * p.r)
    }
    feed.camera.lookAt(p.x, p.y, p.z)
  } else if (kind === 'zip' && ent) {
    // Chasing the rider from behind and a little to the side, swinging round slowly
    const b = ent.ry + Math.PI + 0.55 * Math.sin(a)
    feed.camera.position.set(ent.pos.x + Math.sin(b) * 6.5, ent.pos.y + 2.2, ent.pos.z + Math.cos(b) * 6.5)
    feed.camera.lookAt(ent.pos.x, ent.pos.y + 0.9, ent.pos.z)
  } else if (kind === 'carnival') {
    // A slow pan round a ride
    const h = Math.abs(Math.imul(slot, 2654435761) >> 8)
    const ride = RIDES_CAM[(h >> 4) % RIDES_CAM.length]
    const b = slot * 1.7 + t * 0.5
    feed.camera.position.set(ride.x + Math.sin(b) * ride.r, ride.up, ride.z + Math.cos(b) * ride.r)
    feed.camera.lookAt(ride.x, ride.y, ride.z)
  } else if (ent) {
    const r = 3.6 - t * 0.8
    feed.camera.position.set(ent.pos.x + Math.sin(ent.ry + (t - 0.5) * 0.9) * r, ent.pos.y + 1.9, ent.pos.z + Math.cos(ent.ry + (t - 0.5) * 0.9) * r)
    feed.camera.lookAt(ent.pos.x, ent.pos.y + 1.25, ent.pos.z)
  } else {
    feed.camera.position.set(Math.sin(a) * 24, 7, 6 + Math.abs(Math.cos(a)) * 22)
    feed.camera.lookAt(0, STAGE.h + 2, 4)
  }
  return true
}
