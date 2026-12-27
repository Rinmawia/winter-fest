import { CLOVER, Anim, type CloverDoes, type Fetch, GLADE_TREES, RESTING, TENTS, TLANG_GROVE, TLANG_TREES, type XZ, around, cloverAt, fetchOk, fetchTimes, fireOf, hill, onTlang, openWay, pathAt, pathNear, stickLands, stickRise } from '@winter-fest/shared'
import pic from '../assets/dogs/clover.jpg'
import { blip, keepSound, munchAt, playAt, soundOut } from './audio.ts'
import { barkSamples, pantSamples, snoreSamples } from './dogVoice.ts'
import { cam, ents, me, ride, serverNow } from './runtime.ts'
import { get, isBare, set, setBare, toast } from './store.ts'
import { send } from './net.ts'

/** Clover's story as Rin wrote it, word for word. */
export const CLOVER_CARD = {
  name: 'Clover', mark: '🍀', breed: 'English bulldog', from: 'Tuikual North', pic,
  bio: [
    'Forever loved, forever remembered. You brought so much joy, warmth, and happiness into the lives of those who knew you. Though your paws may no longer walk beside us, the love you left behind will never fade.',
    'Rest peacefully, sweet Clover. 🍀🩵',
  ],
}
export const PAT_MS = 4500
export const FEED_MS = 7000
/** What you are doing with Clover, on this screen only. */
export const fun = { pat: -1e9, fed: -1e9, held: false }

export type CloverPose = CloverDoes | 'run' | 'carry' | 'pick' | 'wait' | 'pat' | 'eat' | 'held'
/** Where Clover is drawn now, doing what, how fast, and `s` metres along the walk. */
export const clover = { x: 0, z: 0, ry: 0, pose: 'sit' as CloverPose, speed: 0, s: 0, ready: false }
/** The stick, while there is one to see: in the air, on the ground, or in Clover's mouth. */
export const stick = { seen: 'no' as 'no' | 'hand' | 'air' | 'ground' | 'mouth', x: 0, y: 0, z: 0, ry: 0, spin: 0 }
/** Pulling back to throw: how strongly, 0 to 1, which way it will go, and where it will come down. */
export const pull = { on: false, power: 0, ry: 0, to: [0, 0] as XZ, cut: false }

// ---- Sounds ----

const RATE = 24_000
const kept = new Set<string>()
function sound(name: string, make: () => Float32Array) {
  // Sounds can only be kept once the page may play any
  if (kept.has(name) || !soundOut()) return
  kept.add(name)
  keepSound(name, make(), RATE)
}
export function bark(vol = 0.5) {
  const n = `bark${Math.floor(Math.random() * 3)}`
  sound(n, () => barkSamples(RATE))
  playAt(n, clover.x, hill(clover.x, clover.z) + 0.4, clover.z, { vol, ref: 5, pace: 0.94 + Math.random() * 0.12 })
}
let breathAt = 0
/** Panting, or snoring, for as long as this is called. */
export function breathe(how: 'pant' | 'snore') {
  const now = performance.now()
  if (now < breathAt) return
  sound(how, () => (how === 'pant' ? pantSamples(RATE) : snoreSamples(RATE)))
  playAt(how, clover.x, hill(clover.x, clover.z) + 0.3, clover.z, { vol: how === 'pant' ? 0.16 : 0.3, ref: 2 })
  breathAt = now + (how === 'pant' ? 1440 : 3400)
}

// ---- What you can do ----

const far = (x: number, z: number) => Math.hypot(me.pos.x - x, me.pos.z - z)
export function patClover() {
  fun.pat = performance.now()
  bark(0.25)
}
export function feedClover() {
  fun.fed = performance.now()
  munchAt(clover.x, hill(clover.x, clover.z) + 0.2, clover.z, FEED_MS / 1000 - 1.5)
}
/** Picks Clover up and opens the camera as a selfie. Putting the phone away puts Clover down. */
export function holdClover() {
  fun.held = true
  me.pose.cradle = true
  set({ modal: null, phone: 'camera' })
}

// ---- Fetch ----

/** The last throw, whoever it was, and where Clover was drawn when it came. */
let game: Fetch | null = null
let start: XZ = [0, 0]
let times = { fly: 0, there: 0, picked: 0, back: 0 }
let home: XZ = [0, 0]
let homeAt = 0
/** For a game the view goes up and back a little, so the way of the stick is not behind your own back. `was` is how near it had been. */
const view = { ms: 0, was: 0, yaw: 0 }
const VIEW = { ms: 900, pitch: 0.5, dist: 8 }
const TREES = [...TLANG_TREES, ...TLANG_GROVE, ...GLADE_TREES]
/** Which way to look from, near `yaw`, so that no tree hides you. */
function clearView(yaw: number) {
  const blocked = (a: number) => TREES.some((t) => {
    const [dx, dz] = [t.x - me.pos.x, t.z - me.pos.z]
    const along = dx * Math.sin(a) + dz * Math.cos(a)
    return along > -1 && along < VIEW.dist + 2 && Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < t.h * 0.36
  })
  return yaw + ([0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3, 1.8, -1.8, 2.4, -2.4, 3.1].find((d) => !blocked(yaw + d)) ?? 0)
}
/** Clover is off after a stick, somebody else's or yours. */
export const isBusy = () => !!game && serverNow() < game.at + times.back
export const thrower = () => (game && isBusy() ? (get().players[game.id]?.name ?? 'somebody') : null)

function play(f: Fetch) {
  game = f
  times = fetchTimes(f)
  // Clover may stand elsewhere on this screen, still on the way back from something
  start = clover.ready && Math.hypot(clover.x - f.dog[0], clover.z - f.dog[1]) < 15 ? [clover.x, clover.z] : f.dog
  home = f.from
  homeAt = 0
}
/** News from the server: somebody threw, or stopped playing. */
export function gotFetch(f: Fetch | null, quiet = false) {
  const { myId, fetch } = get()
  if (!f) {
    if (game?.id !== myId || fetch !== 'aim') stop()
    return
  }
  const mine = f.id === myId
  // Your own throw is flying already
  if (mine && game?.id === myId && fetch === 'run' && Math.hypot(f.from[0] - game.from[0], f.from[1] - game.from[1]) < 0.01) return
  play(f)
  if (quiet) return
  const e = ents.get(f.id)
  if (e) e.pose.kick = performance.now()
  if (!mine && fetch) {
    endPull()
    set({ fetch: null })
    toast(`${get().players[f.id]?.name ?? 'Somebody'} threw a stick for Clover first.`)
  }
}
/** Clover goes back to the walk, from wherever that is. */
function stop() {
  if (!game) return
  game = null
  clover.s = pathNear(clover.x, clover.z, cloverAt(serverNow()).s)
}
/** Takes up a stick. From then on you pull back to throw it, see ui/Fetch.tsx. */
export function startFetch() {
  if (isBusy()) return toast(`Clover is after ${thrower()}'s stick. Wait until it is back.`)
  if (RESTING.has(me.anim) || me.anim === Anim.ride) return toast('Stand up first to throw a stick.')
  ride.on = false
  if (isBare()) setBare(false)
  if (!get().fetch) view.was = cam.dist
  view.ms = VIEW.ms
  view.yaw = clearView(cam.yaw)
  set({ modal: null, phone: null, bag: false, hold: null, following: null, fetch: 'aim' })
  bark(0.4)
}
export function endFetch() {
  if (!get().fetch) return
  endPull()
  set({ fetch: null })
  if (game?.id === get().myId) send({ t: 'fetchEnd' })
  stop()
}
export function endPull() {
  pull.on = false
  pull.power = 0
  delete me.pose.wind
}
/** Less than this much of a pull, in pixels, is none. */
const SLACK = 16
/** The finger or the mouse went so far from where it was put down: like a slingshot, the stick goes the other way. */
export function pullTo(dx: number, dy: number) {
  const d = Math.hypot(dx, dy)
  pull.on = d > SLACK
  if (!pull.on) return void (pull.power = 0)
  pull.power = Math.min(1, (d - SLACK) / Math.max(90, Math.min(230, innerHeight * 0.3)))
  const [fx, fz] = [-Math.sin(cam.yaw), -Math.cos(cam.yaw)]
  pull.ry = Math.atan2(fx * dy + fz * dx, fz * dy - fx * dx)
}
export function letFly() {
  const go = pull.on
  const { ry, power } = pull
  endPull()
  if (!go || get().fetch !== 'aim') return
  if (isBusy()) return toast(`Clover is after ${thrower()}'s stick. Wait until it is back.`)
  const from: XZ = [me.pos.x, me.pos.z]
  const f = { from, to: stickLands(from, ry, power).to, dog: [clover.x, clover.z] as XZ }
  if (!fetchOk(f, from)) return toast('Go a little closer to Clover to throw.')
  me.ry = ry
  me.pose.kick = performance.now()
  play({ ...f, id: get().myId, at: serverNow() })
  send({ t: 'fetch', ...f })
  set({ fetch: 'run' })
  blip('jump')
  bark()
}

// ---- Every frame ----

const turned = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
/** Beside trees and benches, and beside the tents and fires of whoever camps here. */
function beside(x: number, z: number): XZ {
  for (const c of get().camps) {
    const f = fireOf(c)
    for (const o of [{ x: c.x, z: c.z, r: TENTS[c.size].r + CLOVER.r }, { ...f, r: 0.65 + CLOVER.r }]) {
      const d = Math.hypot(x - o.x, z - o.z)
      if (d >= o.r) continue
      x = o.x + (d > 1e-6 ? (x - o.x) / d : 1) * o.r
      z = o.z + (d > 1e-6 ? (z - o.z) / d : 0) * o.r
    }
  }
  return around(x, z)
}
/** Where Clover brings the stick: to whoever threw it, also when they walked on a little. */
function homeOf(f: Fetch): XZ {
  const now = performance.now()
  if (now < homeAt) return home
  homeAt = now + 250
  const p = (f.id === get().myId ? me : ents.get(f.id))?.pos
  const to: XZ = p && Math.hypot(p.x - f.from[0], p.z - f.from[1]) < 12 && onTlang(p.x, p.z, 0.2) && openWay(f.to, [p.x, p.z]) ? [p.x, p.z] : f.from
  const d = Math.hypot(f.to[0] - to[0], f.to[1] - to[1])
  const [ux, uz] = d > 0.1 ? [(f.to[0] - to[0]) / d, (f.to[1] - to[1]) / d] : [0, 1]
  // In front and a little to one side, where the thrower sees more of Clover than their own back
  const by = (side: number): XZ => around(to[0] + ux * 0.95 + uz * side, to[1] + uz * 0.95 - ux * side)
  const [a, b] = [by(-0.7), by(0.7)]
  return (home = Math.hypot(a[0] - to[0], a[1] - to[1]) > 0.8 ? a : b)
}
let wasPose: CloverPose = 'sit'

/** `dt` in seconds. Moves Clover and the stick, and ends a game somebody walked away from. */
export function stepClover(dt: number) {
  const c = clover
  const now = performance.now()
  const s = get()
  const plan = cloverAt(serverNow())
  if (!c.ready) {
    const p = pathAt((c.s = plan.s))
    Object.assign(c, { x: p.x, z: p.z, ready: true })
  }
  // Putting the phone away puts Clover down at your feet
  if (fun.held && s.phone !== 'camera') {
    fun.held = false
    me.pose.cradle = false
    ;[c.x, c.z] = onTlang(me.pos.x, me.pos.z) ? around(me.pos.x + Math.sin(me.ry) * 0.8, me.pos.z + Math.cos(me.ry) * 0.8) : [c.x, c.z]
    c.s = pathNear(c.x, c.z, plan.s)
  }
  const t = game ? serverNow() - game.at : 0
  if (game && t > times.back + CLOVER.waitMs && s.fetch !== 'aim') {
    if (s.fetch) { set({ fetch: null }); toast('Clover went for a walk.') }
    stop()
  }
  if (s.fetch === 'run' && game && t > times.back) set({ fetch: 'wait' })
  if (s.fetch && s.fetch !== 'run' && far(c.x, c.z) > CLOVER.leave) {
    endFetch()
    toast('You left Clover behind, so the game is over.')
  }

  const [x0, z0] = [c.x, c.z]
  const face = (x: number, z: number, k = 8) => { c.ry = turned(c.ry, Math.atan2(x - c.x, z - c.z), 1 - Math.exp(-k * dt)) }
  /** Straight there, no faster than `v`, round what stands in the way. True once there. */
  const go = (x: number, z: number, v: number) => {
    const d = Math.hypot(x - c.x, z - c.z)
    if (d < 0.02) return true
    const step = Math.min(d, v * dt)
    const [nx, nz] = [c.x + ((x - c.x) / d) * step, c.z + ((z - c.z) / d) * step]
    const [bx, bz] = beside(nx, nz)
    const off = Math.hypot(bx - nx, bz - nz)
    // Pushed back: slides along to one side instead of running on the spot
    const aside = off > step * 0.3 ? step * 0.8 : 0
    ;[c.x, c.z] = aside ? beside(bx + ((z - c.z) / d) * aside, bz - ((x - c.x) / d) * aside) : [bx, bz]
    return d < 0.12 || (d < 0.9 && off > 0.05)
  }
  stick.seen = 'no'
  if (fun.held) c.pose = 'held'
  else if (now - fun.fed < FEED_MS || now - fun.pat < PAT_MS || s.modal?.k === 'clover' || (s.fetch === 'aim' && !isBusy())) {
    c.pose = now - fun.pat < PAT_MS ? 'pat' : now - fun.fed < FEED_MS ? 'eat' : s.fetch ? 'wait' : 'sit'
    face(me.pos.x, me.pos.z)
  } else if (game && t < times.back + CLOVER.waitMs) {
    const f = game
    if (t < 200) { c.pose = 'wait'; face(f.to[0], f.to[1], 14) }
    else if (t < times.there) {
      c.pose = 'run'
      const k = Math.min(1, (t - 200) / (times.there - 350))
      const d = Math.hypot(f.to[0] - start[0], f.to[1] - start[1])
      // Stops with the nose at the stick
      const to = Math.max(0, d - 0.45) / (d || 1)
      go(start[0] + (f.to[0] - start[0]) * k * to, start[1] + (f.to[1] - start[1]) * k * to, CLOVER.run * 2)
    } else if (t < times.picked) { c.pose = 'pick'; face(f.to[0], f.to[1]) }
    else {
      const [hx, hz] = homeOf(f)
      if (c.pose !== 'wait' && !go(hx, hz, CLOVER.carry * (t > times.back ? 1.6 : 1))) c.pose = 'carry'
      else {
        c.pose = 'wait'
        const p = (f.id === s.myId ? me : ents.get(f.id))?.pos
        if (p) face(p.x, p.z)
      }
    }
    if (t < times.fly) {
      const k = Math.max(0, t / times.fly)
      const d = Math.hypot(f.to[0] - f.from[0], f.to[1] - f.from[1])
      const y0 = hill(f.from[0], f.from[1]) + 1.7
      Object.assign(stick, { seen: 'air', x: f.from[0] + (f.to[0] - f.from[0]) * k, z: f.from[1] + (f.to[1] - f.from[1]) * k, y: y0 + (hill(f.to[0], f.to[1]) + 0.04 - y0) * k + stickRise(d, k), ry: Math.atan2(f.to[0] - f.from[0], f.to[1] - f.from[1]), spin: t * 0.016 })
    } else if (t < times.picked - 300) Object.assign(stick, { seen: 'ground', x: f.to[0], y: hill(f.to[0], f.to[1]) + 0.04, z: f.to[1], spin: 0 })
    else if (c.pose === 'carry' || c.pose === 'pick') stick.seen = 'mouth'
    else {
      // Laid down before your feet
      const [x, z] = [c.x + Math.sin(c.ry) * 0.62, c.z + Math.cos(c.ry) * 0.62]
      Object.assign(stick, { seen: 'ground', x, y: hill(x, z) + 0.04, z, ry: c.ry, spin: 0 })
    }
  } else {
    const p = pathAt(c.s)
    const off = Math.hypot(p.x - c.x, p.z - c.z)
    const gap = plan.s - c.s
    if (off > 40 || Math.abs(gap) > 250) { c.s = plan.s; const q = pathAt(c.s); c.x = q.x; c.z = q.z }
    // Behind the walk, after a cuddle or a game: trots along it to catch up
    else if (Math.abs(gap) > 0.4) {
      if (off < 0.8) c.s += Math.sign(gap) * Math.min(Math.abs(gap), CLOVER.trot * dt)
      const q = pathAt(c.s)
      if (go(q.x, q.z, CLOVER.trot * 1.15) && off >= 0.8) c.s += Math.sign(gap) * 0.8
      c.pose = 'walk'
    } else {
      c.s = plan.s
      go(p.x, p.z, CLOVER.trot)
      c.pose = off > 0.3 ? 'walk' : plan.does
    }
  }
  if (view.ms > 0 && s.fetch && !pull.on) {
    view.ms -= dt * 1000
    const k = 1 - Math.exp(-6 * dt)
    cam.yaw += (view.yaw - cam.yaw) * k
    cam.pitch += (Math.max(cam.pitch, VIEW.pitch) - cam.pitch) * k
    cam.dist += (Math.max(cam.dist, VIEW.dist) - cam.dist) * k
  } else if (view.was && !s.fetch) {
    // Back to how it was,
    cam.dist += (view.was - cam.dist) * (1 - Math.exp(-5 * dt))
    if (Math.abs(view.was - cam.dist) < 0.05) view.was = 0
  }
  if (s.fetch === 'aim') {
    if (pull.on) {
      Object.assign(pull, stickLands([me.pos.x, me.pos.z], pull.ry, pull.power))
      me.ry = turned(me.ry, pull.ry, 1 - Math.exp(-16 * dt))
      me.pose.wind = pull.power
    }
    stick.seen = 'hand'
  }
  const moved = Math.hypot(c.x - x0, c.z - z0)
  c.speed += ((dt ? Math.min(7, moved / dt) : 0) - c.speed) * (1 - Math.exp(-10 * dt))
  if ((c.pose === 'walk' || c.pose === 'run' || c.pose === 'carry') && moved > 0.002) c.ry = turned(c.ry, Math.atan2(c.x - x0, c.z - z0), 1 - Math.exp(-9 * dt))
  if (c.pose !== wasPose) {
    if (c.pose === 'wait' && wasPose === 'carry' && far(c.x, c.z) < 25) bark(0.4)
    wasPose = c.pose
  }
}
