import type { BizState } from './biz.ts'
import type { Craft } from './crafts.ts'
import type { Stood } from './stand.ts'
import type { Dive } from './dive.ts'
import type { Link, ServerMsg } from './protocol.ts'
import type { Entry } from './crowd.ts'
import { Anim, DANCES, IN_TENT, LYING } from './protocol.ts'
import type { StallInfo } from './stalls.ts'
import type { StallOwner } from './protocol.ts'
import type { AREAS } from './visits.ts'
import type { WeatherNow } from './sky.ts'

/**
 * Moments: every 5 to 10 minutes the server keeps some seconds of what happened round somebody in the fest,
 * as movements and not as pictures. The film page (apps/web/src/film) plays them back and films them.
 */
export const MOMENTS = {
  /** The next one comes this long after the last (ms): from `soon` on if something good happens, by `late` whatever people do. */
  soon: 5 * 60_000, late: 10 * 60_000,
  /** How much is kept: long enough for a run-up, a video and a still. */
  ms: 10_000,
  /** Cut short, as when everybody left, it needs at least this much. */
  least: 6_000,
  /** People this near to whoever it is about are in it, the nearest ones first. */
  reach: 65, most: 140,
  keepDays: 7, keepMost: 1500,
} as const

export type MomentKind = 'dance' | 'pair' | 'ride' | 'war' | 'magic' | 'pose' | 'group' | 'walk' | 'calm' | 'chat' | 'chill' | 'kite' | 'chase' | 'delivery' | 'dive' | 'camp' | 'river' | 'fish' | 'snow'
export const MOMENT_NAMES: Record<MomentKind, string> = {
  dance: 'Dancing', pair: 'Two together', ride: 'On a ride', war: 'Gel Blaster War', magic: 'Powers and fireworks', pose: 'Posing', group: 'A group together', walk: 'Walking around', calm: 'Taking it in',
  chat: 'Hot topic', chill: 'Chilling', kite: 'Flying kites', chase: 'A chase', delivery: 'On a delivery', dive: 'Underwater', camp: 'Camping', river: 'On the river', fish: 'Fishing', snow: 'Snowball fight',
}
export interface MomentInfo { id: number; ts: number; ms: number; area: keyof typeof AREAS; kind: MomentKind; /** Whom it is about, and who is with them (ids in this moment only). */ who: string; with: string[]; people: number; /** How good it looked to the server. Missing from the first ones. */ score?: number }
/** What the fest looked like then, as far as it changes by the hour. */
export type MomentWorld = Pick<Extract<ServerMsg, { t: 'welcome' }>, 'supers' | 'stream' | 'stage' | 'otbPaused' | 'noVehicles' | 'skyPick' | 'floor' | 'thleng' | 'ruai' | 'war' | 'music' | 'shows' | 'camps' | 'bare' | 'cut' | 'gear'> & { /** Missing while it is not known, and from the first ones. */ weather?: WeatherNow; /** On the river. Missing from the first ones. */ crafts?: Craft[]; lines?: { id: string; at: [x: number, z: number] }[]; stood?: Record<string, Stood>; dives?: Record<string, Dive> }
export interface MomentData {
  info: MomentInfo
  players: Entry[]
  links: Link[]
  world: MomentWorld
  /** [ms since the start, a frame as in crowd.ts, in base64] */
  frames: [number, string][]
  /** [ms since the start, news for everyone] */
  news: [number, ServerMsg][]
}
/** With it, what hardly changes, as it is now. */
export interface MomentFilm extends MomentData { fest: { stalls: StallInfo[]; stallOwners: Record<number, StallOwner>; biz: Partial<BizState> } }

/** What can be seen happening, and nothing anybody wrote: of a chat only the dots over their heads. */
export const MOMENT_NEWS: ReadonlySet<ServerMsg['t']> = new Set(['look', 'hold', 'pets', 'kit', 'link', 'unlink', 'leave', 'swing', 'reload', 'firework', 'planted', 'spell', 'power', 'mole', 'drunk', 'passOut', 'floor', 'war', 'ruai', 'thleng', 'kissing', 'lean', 'typing', 'dive', 'line', 'craft', 'craftGone', 'camp', 'campGone', 'gear', 'gearGone'] as const)

const RIDE: readonly number[] = [Anim.ride, Anim.seat, Anim.swing, Anim.slide]
/** Where a seat is part of a ride. Anywhere else it is a bench. */
const RIDES_AT: readonly string[] = ['ferris', 'carousel', 'coaster', 'kids', 'zip', 'carnival']
const POSE: readonly number[] = [Anim.wave, Anim.cheer, Anim.heart, Anim.fingerHeart, Anim.kpeace, Anim.hairTouch, Anim.twirl, Anim.dip, Anim.strum, Anim.hug, Anim.offer, Anim.sorry]
const MAGIC: readonly number[] = [Anim.fly, Anim.float, Anim.conjure, Anim.horn, Anim.cast, Anim.bow, Anim.cower, Anim.roar, Anim.call, Anim.lifted]

/** What somebody does. `still` is how long they have not moved or done anything (ms). */
export interface Doing {
  anim: number; still: number; linked: boolean; fighting: boolean; hot: boolean; area?: string
  /** Under water, with a line in the river, in a boat, with a kite up, on a trip for Hnaruak, beside a tent or its fire. */
  under?: boolean; line?: boolean; aboard?: boolean; kite?: boolean; trip?: boolean; camp?: boolean
  /** Somebody runs after them, or they threw a snowball just now. */
  chased?: boolean; threw?: boolean
  /** How many people round them talk with each other, themselves included. */
  talk?: number
}
/** How good somebody is to look at, by what they do. */
export function actOf(p: Doing): { kind: MomentKind; score: number } {
  if (p.hot) return { kind: 'magic', score: 9 }
  if (MAGIC.includes(p.anim)) return { kind: 'magic', score: 7 }
  if (p.fighting) return { kind: 'war', score: 6 }
  if (p.anim === Anim.kiss) return { kind: 'pair', score: 8 }
  if (p.under) return { kind: 'dive', score: 8 }
  if (p.chased) return { kind: 'chase', score: 8 }
  if (p.kite) return { kind: 'kite', score: 7 }
  if (p.trip) return { kind: 'delivery', score: 7 }
  if (p.threw) return { kind: 'snow', score: 6 }
  // Somebody who left the page open goes on dancing for a while; that is still a dancer
  if (DANCES.includes(p.anim)) return { kind: 'dance', score: 6 }
  if (p.talk) return { kind: 'chat', score: Math.min(8, 4 + p.talk) }
  // Sitting or lying nobody moves much, but after some minutes they have probably left
  const rests = p.still > 5 * 60_000 ? 1 : 0
  if (p.camp && (p.anim === Anim.sit || p.anim === Anim.sip || LYING.has(p.anim))) return { kind: 'camp', score: rests || 6 }
  if (IN_TENT.has(p.anim)) return { kind: 'camp', score: rests || 4 }
  if (p.linked) return { kind: 'pair', score: 5 }
  if (p.line || p.anim === Anim.fish) return { kind: 'fish', score: rests || 5 }
  if (p.aboard || p.anim === Anim.paddle || p.anim === Anim.swim) return { kind: 'river', score: rests || 5 }
  if (POSE.includes(p.anim)) return { kind: 'pose', score: 4 }
  if (p.anim === Anim.sit || LYING.has(p.anim) || (p.anim === Anim.seat && p.area && !RIDES_AT.includes(p.area))) return { kind: 'chill', score: rests || 4 }
  if (RIDE.includes(p.anim)) return { kind: 'ride', score: 4 }
  if (p.still > 180_000) return { kind: 'calm', score: 0 }
  if (p.anim === Anim.walk || p.anim === Anim.run || p.anim === Anim.jump) return { kind: 'walk', score: 2 }
  return { kind: 'calm', score: 1 }
}

/** Where somebody was a moment ago, for telling who runs after whom. */
export interface Runner { x: number; z: number; /** Metres a second. */ vx: number; vz: number }
/** Whether `b` runs after `a`: both quick, the same way, and `b` some steps behind. */
export function chases(b: Runner, a: Runner): boolean {
  const [va, vb] = [Math.hypot(a.vx, a.vz), Math.hypot(b.vx, b.vz)]
  const [dx, dz] = [a.x - b.x, a.z - b.z]
  const d = Math.hypot(dx, dz)
  if (va < 2.5 || vb < 2.5 || d < 1 || d > 12) return false
  return (a.vx * b.vx + a.vz * b.vz) / (va * vb) > 0.6 && (dx * b.vx + dz * b.vz) / (d * vb) > 0.7
}
/** How good it has to be, `waited` ms after the last one: only the best at first, and in the end anything with somebody awake in it. */
export function momentBar(waited: number): number {
  if (waited < MOMENTS.soon) return Infinity
  const k = Math.min(1, (waited - MOMENTS.soon) / (MOMENTS.late - MOMENTS.soon))
  return 11 - 10 * k
}
