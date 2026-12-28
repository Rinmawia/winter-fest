import { type MomentFilm, fromEntry, hill, type PlayerInfo } from '@winter-fest/shared'
import * as THREE from 'three'
import { solidAt } from '../lib/track.ts'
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
import { breathe, nextPicture, setDate, step } from './clock.ts'
import { type Shot, type Style, planOf } from './shots.ts'

const FRAME = 1000 / FPS
/** Before the first picture everybody has to be built and the lamps lit. Big steps, as nobody sees them. */
const WARM = { steps: 26, ms: 250, /** The last ones are drawn, for what only happens then. */ drawn: 3 }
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
  const { thleng, ruai, weather, crafts, lines, stood, dives, ...world } = m.world
  useBiz.setState(m.fest.biz)
  set({
    ...world, weather: weather ? { made: m.info.ts, now: weather, hours: [], days: [], towns: [] } : null, music: world.music ?? { now: null, queue: [] }, shows: world.shows ?? [], stream: world.stream ?? null, otbPaused: world.otbPaused ?? false, noVehicles: world.noVehicles ?? false, skyPick: world.skyPick ?? null,
    players, online: m.players.length, links: m.links, near: [], stalls: m.fest.stalls, stallOwners: m.fest.stallOwners,
    bubbles: {}, typers: {}, drunk: {}, passedOut: {}, spelled: {}, toasts: [], announce: null, lines: [], splats: [], modal: null, phone: null, conn: 'online', loading: false, phase: 'play',
  })
  set({ crafts: crafts ?? [], boatLine: [], dives: dives ?? {}, stood: stood ?? {}, floats: Object.fromEntries((lines ?? []).map((l) => [l.id, { at: l.at, bite: 0 }])) })
  setThleng(thleng ?? { phase: null, left: [0, 0] })
  setRuai(ruai ?? null)
}

/** Everybody in the fest, who never count as being in the way. */
const everybody = () => new Set<THREE.Object3D>([...ents.values()].flatMap((e) => (e.obj ? [e.obj] : [])))

/** The first of these shots with nothing in the way, or the one with the least. The planner knows walls but not every roof, sign and post. */
function clearest(shots: Shot[], begin: number, len: number): { shot: Shot; hidden: number } | undefined {
  const people = everybody()
  let best: { shot: Shot; hidden: number } | undefined
  for (const shot of shots) {
    let hidden = 0
    for (let i = 0; i < (len ? 5 : 1); i++) {
      const { eye, at } = shot.view(begin + (len * i) / 4)
      // Nearly all the way: they may be leaning on a wall
      if (solidAt(new THREE.Vector3(...eye), new THREE.Vector3(...at), people, 0.3) !== null) hidden++
    }
    if (!best || hidden < best.hidden) best = { shot, hidden }
    if (!hidden) break
  }
  return best
}

/** How close the camera may come to somebody's face, and how far it stays off a wall. */
const NEAR = { face: 0.9, wall: 0.25 }

/** Puts the fest back to how it was and gets everything ready for the first picture. Null when `stop` said so. */
async function open(m: MomentFilm, want: Style | undefined, stop: () => boolean, settle: number) {
  // Somebody who had only just come in may not have been put on the ground yet
  for (const e of m.players) e[13] = Math.max(e[13], hill(e[12], e[14]))
  const plan = planOf(m, want)
  if (!plan) throw new Error('Nobody to film in this one.')
  detail.share = 1
  restore(m)
  syncClock(Date.now())
  // The lamps go by where you are, so you stand, unseen, beside whoever it is about
  const star = ents.get(plan.focus)!
  let shot = plan.video[0]
  /** No shot was clear all the way, so this one comes closer whenever something is between. `pull` is how much of its distance is left. */
  let crowded = false
  let pull = 1
  let f = 0
  let n = 0
  const now = {
    plan,
    /** What the clip came out as: not every style has room everywhere. */
    style: plan.style,
    /** Seconds into the moment. */
    t: 0,
    /** Films with the best of these from now on. */
    aim(shots: Shot[], begin: number, len: number): Style {
      const best = clearest(shots, begin, len)
      if (best) shot = best.shot
      crowded = !!best?.hidden
      pull = 1
      lens(shot)
      return shot.style
    },
    /** Everything up to `t`, as it came. */
    hear() {
      for (; f < m.frames.length && m.frames[f][0] <= now.t * 1000; f++) replayFrame(b64(m.frames[f][1]))
      for (; n < m.news.length && m.news[n][0] <= now.t * 1000; n++) replayNews(m.news[n][1])
      if (get().toasts.length || get().announce) set({ toasts: [], announce: null })
    },
    /** Draws the next picture, so many ms later. */
    draw(ms: number) {
      me.pos.copy(star.pos)
      step(ms)
    },
  }
  filming.focus = plan.focus
  portrait.frame = { x0: 0, y0: 0, x1: 1, y1: 1 }
  portrait.depth = 60
  const lens = (s: Shot) => {
    portrait.on = cam.photo = s.style === 'portrait'
    cam.selfie = false
    filming.far = s.style === 'drone'
    // How long the lens is, against the view portrait mode was made for
    cam.lens = s.style === 'portrait' ? 1.8 : 1
  }
  lens(shot)
  filming.camera = (c: THREE.PerspectiveCamera) => {
    const { eye, at, fov } = shot.view(now.t)
    const far = filming.far ? 1200 : 400
    filming.mown = Math.hypot(at[0] - eye[0], at[2] - eye[2]) + 0.3
    if (c.fov !== fov || c.near !== 0.1 || c.far !== far) { c.fov = fov; c.near = 0.1; c.far = far; c.updateProjectionMatrix() }
    c.position.set(...eye)
    if (crowded) {
      const face = new THREE.Vector3(...at)
      const all = face.distanceTo(c.position)
      const wall = solidAt(face, c.position, everybody(), 0)
      const room = wall === null ? 1 : Math.min(1, Math.max(NEAR.face, wall - NEAR.wall) / all)
      // In at once, back out gently
      pull = Math.min(room, pull + 0.02)
      c.position.lerpVectors(face, c.position, pull)
    }
    c.lookAt(...at)
  }
  const next = async (ms: number) => { now.draw(ms); await breathe() }
  setDate(m.info.ts - WARM.steps * WARM.ms)
  syncClock(Date.now())
  jumpSky()
  for (let i = 0; i < WARM.steps; i++) {
    filming.blind = i < WARM.steps - WARM.drawn
    await next(WARM.ms)
    if (stop()) { filming.blind = false; return null }
  }
  // Pictures on signs and the screen come over the network, in real time
  await new Promise((r) => setTimeout(r, settle))
  now.style = now.aim(plan.video, plan.from, plan.secs)
  filming.blind = true
  while (now.t < plan.from) { now.hear(); await next(FRAME); now.t += FRAME / 1000 }
  filming.blind = false
  return now
}

export interface Made { style: Style; secs: number; soft: boolean; video: File; still: File }
/** `tell` hears how far it is, 0 to 1. Throws when it cannot be filmed; null when `stop` said so. */
export async function make(m: MomentFilm, name: string, want: Style | undefined, tell: (done: number) => void, stop: () => boolean): Promise<Made | null> {
  const now = await open(m, want, stop, 1200)
  if (!now) return null
  const { plan, hear, style } = now
  const canvas = document.querySelector<HTMLCanvasElement>('.world canvas')
  if (!canvas) throw new Error('This browser cannot draw the fest: it has no WebGL.')
  const cut = await film(canvas, FPS)
  const total = Math.round(plan.secs * FPS)
  for (let i = 0; i < total; i++) {
    hear()
    now.draw(FRAME)
    // Before anything else gets a turn, or the canvas is empty again
    cut.shoot()
    now.t += FRAME / 1000
    await Promise.all([cut.ready(), breathe()])
    tell((i + 1) / (total + 14))
    if (stop()) { await cut.cancel(); return null }
  }
  const video = await cut.done(`${name}_${style}.mp4`)
  now.aim(plan.still, plan.stillAt, 0)
  let still: Still | null = null
  for (let i = 0; i < 14; i++) {
    hear()
    now.draw(FRAME)
    if (i === 13) still = cut.still()
    if (now.t < plan.stillAt) now.t += FRAME / 1000
    await breathe()
  }
  tell(1)
  portrait.on = cam.photo = filming.far = false
  filming.camera = null
  filming.mown = 0
  return { style, secs: plan.secs, soft: cut.soft === true, video, still: await still!(`${name}_${style}.jpg`) }
}

/** Plays it on the screen, as it would be filmed, by the real clock. `tell` hears how far it is from the first picture on. False when `stop` said so. */
export async function play(m: MomentFilm, tell: (done: number) => void, stop: () => boolean, first: boolean): Promise<boolean> {
  const now = await open(m, undefined, stop, first ? 600 : 0)
  if (!now) return false
  const { from, secs } = now.plan
  let last = await nextPicture()
  while (now.t < from + secs) {
    if (stop()) return false
    const at = await nextPicture()
    // Slower than life where the device cannot keep up, instead of in jumps
    const ms = Math.min(100, at - last)
    last = at
    now.hear()
    now.draw(ms)
    now.t += ms / 1000
    tell((now.t - from) / secs)
  }
  return true
}
