import { type MomentFilm, fromEntry, type PlayerInfo } from '@winter-fest/shared'
import * as THREE from 'three'
import { inSight } from '../lib/track.ts'
import { useBiz } from '../lib/biz.ts'
import { filming } from '../lib/filming.ts'
import { balls, addEnt, byNumber, cam, detail, ents, me, syncClock } from '../lib/runtime.ts'
import { replayFrame, replayNews } from '../lib/net.ts'
import { portrait } from '../lib/portrait.ts'
import { setRuai } from '../lib/ruai.ts'
import { get, set } from '../lib/store.ts'
import { jumpSky } from '../lib/sky.ts'
import { setThleng } from '../lib/thleng.ts'
import { FPS, film, type Still } from './encode.ts'
import { breathe, setDate, step } from './clock.ts'
import { type Shot, type Style, planOf } from './shots.ts'

const FRAME = 1000 / FPS
/** Before the first picture everybody has to be built and the lamps lit. Big steps, as nobody sees them. */
const WARM = { steps: 26, ms: 250 }
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer

/** Puts the fest back to how it was. */
function restore(m: MomentFilm) {
  ents.clear()
  byNumber.length = 0
  balls.length = 0
  const players: Record<string, PlayerInfo> = {}
  for (const { info, p } of m.players.map(fromEntry)) {
    players[info.id] = info
    addEnt(info.id, info.n, p)
  }
  const { thleng, ruai, weather, ...world } = m.world
  useBiz.setState(m.fest.biz)
  set({
    ...world, weather: weather ? { made: m.info.ts, now: weather, hours: [], days: [], towns: [] } : null, music: world.music ?? { now: null, queue: [] }, shows: world.shows ?? [], stream: world.stream ?? null, otbPaused: world.otbPaused ?? false, noVehicles: world.noVehicles ?? false, skyPick: world.skyPick ?? null,
    players, online: m.players.length, links: m.links, near: [], stalls: m.fest.stalls, stallOwners: m.fest.stallOwners,
    bubbles: {}, typers: {}, drunk: {}, passedOut: {}, spelled: {}, toasts: [], announce: null, lines: [], splats: [], modal: null, phone: null, conn: 'online', loading: false, phase: 'play',
  })
  setThleng(thleng ?? { phase: null, left: [0, 0] })
  setRuai(ruai ?? null)
}

/** The first of these shots with nothing in the way, or the one with the least. The planner knows walls but not every roof, sign and post. */
function clearest(shots: Shot[], begin: number, len: number): Shot | undefined {
  const people = new Set<THREE.Object3D>([...ents.values()].flatMap((e) => (e.obj ? [e.obj] : [])))
  let best: Shot | undefined
  let least = Infinity
  for (const s of shots) {
    let hidden = 0
    for (let i = 0; i < (len ? 5 : 1); i++) {
      const { eye, at } = s.view(begin + (len * i) / 4)
      if (!inSight(new THREE.Vector3(...eye), new THREE.Vector3(...at), people)) hidden++
    }
    if (hidden < least) { least = hidden; best = s }
    if (!hidden) break
  }
  return best
}

export interface Made { style: Style; secs: number; soft: boolean; video: File; still: File }
/** `tell` hears how far it is, 0 to 1. Throws when it cannot be filmed; null when `stop` said so. */
export async function make(m: MomentFilm, name: string, want: Style | undefined, tell: (done: number) => void, stop: () => boolean): Promise<Made | null> {
  const plan = planOf(m, want)
  if (!plan) throw new Error('Nobody to film in this one.')
  detail.share = 1
  restore(m)
  syncClock(Date.now())
  let shot = plan.video[0]
  let t = 0
  filming.focus = plan.focus
  portrait.frame = { x0: 0, y0: 0, x1: 1, y1: 1 }
  portrait.depth = 60
  const lens = (s: Shot) => {
    portrait.on = cam.photo = s.style === 'portrait'
    cam.selfie = false
    // How long the lens is, against the view portrait mode was made for
    cam.lens = s.style === 'portrait' ? 1.8 : 1
  }
  lens(shot)
  filming.camera = (c: THREE.PerspectiveCamera) => {
    const { eye, at, fov } = shot.view(t)
    if (c.fov !== fov || c.near !== 0.1 || c.far !== 400) { c.fov = fov; c.near = 0.1; c.far = 400; c.updateProjectionMatrix() }
    c.position.set(...eye)
    c.lookAt(...at)
  }
  // The lamps go by where you are, so you stand, unseen, beside whoever it is about
  const star = ents.get(plan.focus)!
  const next = async (ms: number) => {
    me.pos.copy(star.pos)
    step(ms)
    await breathe()
  }
  setDate(m.info.ts - WARM.steps * WARM.ms)
  syncClock(Date.now())
  jumpSky()
  for (let i = 0; i < WARM.steps; i++) {
    await next(WARM.ms)
    if (stop()) return null
  }
  // Pictures on signs and the screen come over the network, in real time
  await new Promise((r) => setTimeout(r, 1200))

  shot = clearest(plan.video, plan.from, plan.secs) ?? shot
  lens(shot)
  let f = 0
  let n = 0
  /** Everything up to `t`, as it came. */
  const hear = () => {
    for (; f < m.frames.length && m.frames[f][0] <= t * 1000; f++) replayFrame(b64(m.frames[f][1]))
    for (; n < m.news.length && m.news[n][0] <= t * 1000; n++) replayNews(m.news[n][1])
    if (get().toasts.length || get().announce) set({ toasts: [], announce: null })
  }
  const go = async () => { hear(); await next(FRAME); t += FRAME / 1000 }
  while (t < plan.from) await go()
  const canvas = document.querySelector<HTMLCanvasElement>('.world canvas')
  if (!canvas) throw new Error('This browser cannot draw the fest: it has no WebGL.')
  const cut = await film(canvas, FPS)
  const total = Math.round(plan.secs * FPS)
  for (let i = 0; i < total; i++) {
    hear()
    me.pos.copy(star.pos)
    step(FRAME)
    // Before anything else gets a turn, or the canvas is empty again
    cut.shoot()
    t += FRAME / 1000
    await Promise.all([cut.ready(), breathe()])
    tell((i + 1) / (total + 14))
    if (stop()) { await cut.cancel(); return null }
  }
  const video = await cut.done(`${name}_${plan.style}.mp4`)
  shot = clearest(plan.still, plan.stillAt, 0) ?? plan.still[0]
  lens(shot)
  let still: Still | null = null
  for (let i = 0; i < 14; i++) {
    hear()
    me.pos.copy(star.pos)
    step(FRAME)
    if (i === 13) still = cut.still()
    if (t < plan.stillAt) t += FRAME / 1000
    await breathe()
  }
  tell(1)
  portrait.on = cam.photo = false
  filming.camera = null
  return { style: plan.style, secs: plan.secs, soft: cut.soft === true, video, still: await still!(`${name}_${plan.style}.jpg`) }
}
