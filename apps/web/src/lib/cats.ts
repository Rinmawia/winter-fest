import bawihtea from '../assets/cats/bawihtea.jpg'
import buanga from '../assets/cats/buanga.jpg'
import coco from '../assets/cats/coco.jpg'
import vana from '../assets/cats/vana.jpg'
import { FEST, collide, hill, zoneAt } from '@winter-fest/shared'

/**
 * The fest's four cats, all real ones, with their own photos and bios. Each roams the
 * whole festival ground (the entrance plaza, the pit, the photobooth, the market streets and the arcade) on a long route worked out from a fixed seed and run on
 * the server's clock, so everyone sees the same cat in the same place doing the same thing: walking,
 * stopping to groom, or curled up asleep.
 */
export type CatState = 'walk' | 'groom' | 'sleep' | 'sit'
export interface CatKind {
  name: string
  breed: string
  /** The years it has been around, its photo, and its story, one string a line. */
  years: string
  pic: string
  bio: string[]
  /** Walking speed, metres a second. */
  speed: number
  /** How likely each stop is grooming, sleeping or just sitting and looking about. */
  moods: [number, number, number]
  /** Where it likes to start out from; from there it goes anywhere cats may go. */
  home: { x: number; z: number }
  /** Size, for the fluffy one. */
  size: number
  /** How its meow sounds: higher for the little ones. */
  voice: number
}
export const CATS: CatKind[] = [
  {
    name: 'Coco', breed: 'calico', speed: 0.65, moods: [0.4, 0.3, 0.3], home: { x: -45, z: 25 }, size: 1, voice: 1.05,
    years: '2017-Present', pic: coco,
    bio: [
      'Adopted by Varak (@varak.two) in 2017. Coco is a calico cat nula senior.',
    ],
  },
  {
    name: 'Bawihtea', breed: 'Siberian-Persian', speed: 0.5, moods: [0.35, 0.45, 0.2], home: { x: 18, z: 30 }, size: 1.15, voice: 0.9,
    years: '2024-Present', pic: bawihtea,
    bio: [
      'Siberian-Persian Cat, Adopted by RiN.K and Stardust. People says he look like Batman. He might be a father next year.',
    ],
  },
  {
    name: 'Buanga', breed: 'ginger', speed: 0.8, moods: [0.3, 0.2, 0.5], home: { x: -14, z: 66 }, size: 1.05, voice: 0.95,
    years: '2018-2020', pic: buanga,
    bio: [
      'First born of Puhi the Cat. Love’s to cuddle and draw attention.',
      'He’s a mama boy and would feed on mama’s milk till 3rd generation of Puhi’s kittens. We still miss him everyday.',
      '— RiN.K, Moyee Khiangte & 3Lclover.',
    ],
  },
  {
    name: 'Vana', breed: 'black', speed: 0.7, moods: [0.5, 0.25, 0.25], home: { x: 25, z: 64 }, size: 0.95, voice: 1.15,
    years: '2020-2023', pic: vana,
    bio: [
      'Nickname: Vana/Bâk/Neupherha',
      'Full name: Poison Ivy Vanrokhuma Night Fury Bat the Cat',
      'Manner of death: Suspected to be killed.',
      '',
      'He liked friends but no other cat wanted to hang out with him 😆',
      'He was a very good hunter. He brought home about twenty birds in his lifetime.',
    ],
  },
]

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** A cat fits where a small body does not get pushed out of anything. */
function clear(x: number, z: number) {
  const p = { x, y: hill(x), z }
  collide(p, 0.3)
  return Math.hypot(p.x - x, p.z - z) < 0.01
}
/** The parts of the ground the cats keep to. */
const ROAM = new Set(['pit', 'stalls', 'photo', 'arcade', 'plaza'])
const mayGo = (x: number, z: number) => x > FEST.x0 + 1 && x < FEST.x1 - 1 && z > FEST.z0 + 1 && z < FEST.z1 - 1 && ROAM.has(zoneAt(x, z)) && clear(x, z)
const lineClear = (ax: number, az: number, bx: number, bz: number) => {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4)
  for (let i = 1; i < n; i++) if (!mayGo(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false
  return true
}

type Leg = { kind: CatState; ms: number; x0: number; z0: number; x1: number; z1: number }
/**
 * A route of walks with a stop after each, out and then back the same way, so it closes into a loop
 * that can repeat for ever.
 */
function plan(c: CatKind, seed: number): { legs: Leg[]; ms: number } {
  const r = rng(seed)
  const { x0, x1, z0, z1 } = FEST
  const pick = (near?: readonly [number, number], within = 1e9) => {
    for (let i = 0; i < 300; i++) {
      const x = near ? near[0] + (r() * 2 - 1) * within : x0 + r() * (x1 - x0)
      const z = near ? near[1] + (r() * 2 - 1) * within : z0 + r() * (z1 - z0)
      if (mayGo(x, z)) return [x, z] as const
    }
    return null
  }
  const pts: (readonly [number, number])[] = []
  const first = pick([c.home.x, c.home.z], 4)
  if (!first) return { legs: [{ kind: 'sit', ms: 10_000, x0: c.home.x, z0: c.home.z, x1: c.home.x, z1: c.home.z }], ms: 10_000 }
  pts.push(first)
  // Long strolls across the ground, now and then a short hop to a nearby spot
  for (let tries = 0; pts.length < 26 && tries < 1500; tries++) {
    const [lx, lz] = pts[pts.length - 1]
    const p = r() < 0.3 ? pick([lx, lz], 7) : pick([lx, lz], 32)
    if (!p) continue
    const d = Math.hypot(p[0] - lx, p[1] - lz)
    if (d > 3 && lineClear(lx, lz, p[0], p[1])) pts.push(p)
  }
  const route = [...pts, ...pts.slice(0, -1).reverse()]
  const legs: Leg[] = []
  const stop = (x: number, z: number) => {
    const m = r()
    const kind: CatState = m < c.moods[0] ? 'groom' : m < c.moods[0] + c.moods[1] ? 'sleep' : 'sit'
    const ms = kind === 'sleep' ? 16_000 + r() * 16_000 : kind === 'groom' ? 7000 + r() * 5000 : 3000 + r() * 4000
    legs.push({ kind, ms, x0: x, z0: z, x1: x, z1: z })
  }
  for (let i = 1; i < route.length; i++) {
    const [ax, az] = route[i - 1]
    const [bx, bz] = route[i]
    legs.push({ kind: 'walk', ms: (Math.hypot(bx - ax, bz - az) / c.speed) * 1000, x0: ax, z0: az, x1: bx, z1: bz })
    stop(bx, bz)
  }
  return { legs, ms: legs.reduce((a, l) => a + l.ms, 0) }
}
const PLANS = CATS.map((c, i) => plan(c, 7919 * (i + 3)))

/** Where cat `i` is, which way it faces, what it is doing, and how far into it (0 to 1). */
export function catAt(i: number, now: number): { x: number; z: number; ry: number; state: CatState; k: number; ms: number } {
  const p = PLANS[i]
  let t = (now + i * 37_000) % p.ms
  let heading = 0
  for (let j = 0; j < p.legs.length; j++) {
    const l = p.legs[j]
    if (l.kind === 'walk') heading = Math.atan2(l.x1 - l.x0, l.z1 - l.z0)
    if (t < l.ms) {
      const k = t / l.ms
      // Eases off and on at each end of a walk
      const e = l.kind === 'walk' ? k * k * (3 - 2 * k) : 0
      return { x: l.x0 + (l.x1 - l.x0) * e, z: l.z0 + (l.z1 - l.z0) * e, ry: heading, state: l.kind, k, ms: l.ms }
    }
    t -= l.ms
  }
  const l = p.legs[0]
  return { x: l.x0, z: l.z0, ry: 0, state: 'sit', k: 0, ms: 1 }
}

/** What you are doing with each cat, on this screen only: patting, feeding, or holding it for a selfie. */
export const catFun = CATS.map(() => ({ pat: -1e9, fed: -1e9, held: false }))
export const PAT_MS = 4500
export const FEED_MS = 7000
