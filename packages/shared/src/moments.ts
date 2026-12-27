import type { BizState } from './biz.ts'
import type { Link, ServerMsg } from './protocol.ts'
import type { Entry } from './crowd.ts'
import { Anim, DANCES } from './protocol.ts'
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

export type MomentKind = 'dance' | 'pair' | 'ride' | 'war' | 'magic' | 'pose' | 'group' | 'walk' | 'calm'
export const MOMENT_NAMES: Record<MomentKind, string> = {
  dance: 'Dancing', pair: 'Two together', ride: 'On a ride', war: 'Gel Blaster War', magic: 'Powers and fireworks', pose: 'Posing', group: 'A group together', walk: 'Walking around', calm: 'Taking it in',
}
export interface MomentInfo { id: number; ts: number; ms: number; area: keyof typeof AREAS; kind: MomentKind; /** Whom it is about, and who is with them (ids in this moment only). */ who: string; with: string[]; people: number; /** How good it looked to the server. Missing from the first ones. */ score?: number }
/** What the fest looked like then, as far as it changes by the hour. */
export type MomentWorld = Pick<Extract<ServerMsg, { t: 'welcome' }>, 'supers' | 'stream' | 'stage' | 'otbPaused' | 'noVehicles' | 'skyPick' | 'floor' | 'thleng' | 'ruai' | 'war' | 'music' | 'shows' | 'camps' | 'bare' | 'cut' | 'gear'> & { /** Missing while it is not known, and from the first ones. */ weather?: WeatherNow }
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

/** What can be seen happening, and nothing anybody wrote. */
export const MOMENT_NEWS: ReadonlySet<ServerMsg['t']> = new Set(['look', 'hold', 'pets', 'kit', 'link', 'unlink', 'leave', 'swing', 'reload', 'firework', 'planted', 'spell', 'power', 'mole', 'drunk', 'passOut', 'floor', 'war', 'ruai', 'thleng', 'kissing', 'lean'] as const)

const RIDE: readonly number[] = [Anim.ride, Anim.seat, Anim.swing, Anim.slide]
const POSE: readonly number[] = [Anim.wave, Anim.cheer, Anim.heart, Anim.fingerHeart, Anim.kpeace, Anim.hairTouch, Anim.twirl, Anim.dip, Anim.strum, Anim.hug, Anim.offer, Anim.sorry, Anim.lie, Anim.point]
const MAGIC: readonly number[] = [Anim.fly, Anim.float, Anim.conjure, Anim.horn, Anim.cast, Anim.bow, Anim.cower, Anim.roar, Anim.call, Anim.lifted]

/** How good somebody is to look at, by what they do. `still` is how long they have not moved or done anything (ms). */
export function actOf(p: { anim: number; still: number; linked: boolean; fighting: boolean; hot: boolean }): { kind: MomentKind; score: number } {
  if (p.hot) return { kind: 'magic', score: 9 }
  if (MAGIC.includes(p.anim)) return { kind: 'magic', score: 7 }
  if (p.fighting) return { kind: 'war', score: 6 }
  if (p.anim === Anim.kiss) return { kind: 'pair', score: 8 }
  // Somebody who left the page open goes on dancing for a while; that is still a dancer
  if (DANCES.includes(p.anim)) return { kind: 'dance', score: 6 }
  if (p.linked) return { kind: 'pair', score: 5 }
  if (POSE.includes(p.anim)) return { kind: 'pose', score: 4 }
  if (RIDE.includes(p.anim)) return { kind: 'ride', score: 4 }
  if (p.still > 180_000) return { kind: 'calm', score: 0 }
  if (p.anim === Anim.walk || p.anim === Anim.run || p.anim === Anim.jump) return { kind: 'walk', score: 2 }
  return { kind: 'calm', score: 1 }
}
/** How good it has to be, `waited` ms after the last one: only the best at first, and in the end anything with somebody awake in it. */
export function momentBar(waited: number): number {
  if (waited < MOMENTS.soon) return Infinity
  const k = Math.min(1, (waited - MOMENTS.soon) / (MOMENTS.late - MOMENTS.soon))
  return 11 - 10 * k
}
