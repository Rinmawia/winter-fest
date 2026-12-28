import type { MomentInfo, MomentKind } from './moments.ts'

/**
 * Reels: the best clips of a day, one after the other, 30 to 60 seconds long. The server's own browser makes one
 * every night (apps/server/src/studio.ts), and admins make them out of the clips they pick.
 */
export const REEL = {
  /** How many clips one takes, and how many the nightly one is made of when there are enough. */
  least: 5, most: 12, night: 8,
  /** How many clips an admin can have filmed in one go. */
  batch: 30,
  /** Seconds of each clip. Clips themselves are `clip` long, and the whole at least `whole`. */
  short: 5, clip: 7, whole: 30,
  /** Just after midnight in India, minutes into the day: the day that ended has all its moments. */
  at: 10,
  /** How many clips a day the server may film by itself, besides those for the nightly reel, and what it starts with. */
  auto: [0, 24, 60, 200], usual: 60,
  /** Its browser time a month that comes with Workers Paid, in hours, and what an hour costs after that, in dollars. */
  free: 10, price: 0.09,
  /** Clips and photos stay this many days, reels longer. */
  keepClips: 14, keepReels: 60,
  /** How much is kept in all, in bytes. The oldest clips go first. */
  room: 6_000_000_000,
} as const

/** Files go up in pieces of this size, as one row of the server's storage holds 2 MB. */
export const PIECE = 1_500_000

/** Seconds that each of `n` clips gets. */
export const reelSecs = (n: number) => Math.min(REEL.clip, Math.max(REEL.short, REEL.whole / Math.max(1, n)))

const WORTH: Record<MomentKind, number> = { magic: 9, dance: 7, war: 7, pair: 6, group: 5, pose: 5, ride: 5, walk: 2, calm: 1, chat: 6, chill: 4, kite: 7, chase: 8, delivery: 6, dive: 8, camp: 6, river: 5, fish: 5, snow: 6 }

/** The best `n`, with people, places and doings taking turns. The very best opens, the rest follow as the day went. */
export function bestOf(all: readonly MomentInfo[], n: number = REEL.night): MomentInfo[] {
  const left = [...all]
  const got: MomentInfo[] = []
  const score = (m: MomentInfo) => got.reduce(
    (s, g) => s * (g.who === m.who ? 0.4 : 1) * (g.area === m.area ? 0.7 : 1) * (g.kind === m.kind ? 0.75 : 1) * (Math.abs(g.ts - m.ts) < 15 * 60_000 ? 0.7 : 1),
    m.score ?? WORTH[m.kind] + Math.min(3, m.with.length * 0.5),
  )
  while (left.length && got.length < n) {
    let best = 0
    for (let i = 1; i < left.length; i++) if (score(left[i]) > score(left[best])) best = i
    got.push(...left.splice(best, 1))
  }
  const [first, ...rest] = got
  return first ? [first, ...rest.sort((a, b) => a.ts - b.ts)] : []
}

const IST = 5.5 * 3_600_000
const DAY = 86_400_000
/** The day in India, such as 2026-12-25. */
export const dayOf = (ts: number) => new Date(ts + IST).toISOString().slice(0, 10)
/** When the next nightly reel is due. */
export const nextReel = (now: number) => {
  const today = Math.floor((now + IST) / DAY) * DAY - IST + REEL.at * 60_000
  return today > now ? today : today + DAY
}

/** The server looks for something new to film this often: every hour, at the same minute as the reel. */
export const nextLook = (now: number) => {
  const hour = 3_600_000
  const off = REEL.at * 60_000 - IST
  return (Math.floor((now - off) / hour) + 1) * hour + off
}
/** How many clips one look may take, so that a busy evening does not miss out to the morning. */
export const lookTakes = (perDay: number, done: number) => Math.min(REEL.most, Math.ceil(perDay / 6), Math.max(0, perDay - done))

/** What was filmed: a clip with its photo, or a reel. `video` and `still` are addresses. */
export interface Filmed {
  id: number; kind: 'clip' | 'reel'; ts: number; secs: number; bytes: number; video: string; still: string
  /** Clips: the moment, and how. */
  moment?: MomentInfo; style?: string
  /** Clips: made by the encoder that comes along, for browsers without one. */
  soft?: boolean
  /** Reels: the day it is of when the server made it by itself, and how many clips. */
  day?: string; clips?: number
}
export interface ReelJob {
  id: number; ids: number[]; reel: boolean; day?: string; startedAt: number
  state: 'running' | 'done' | 'failed'
  /** 0 to 1, and what it is doing. */
  part: number; note: string
  /** The server chose the moments itself. */
  auto?: boolean
}
export interface StudioState { on: boolean; night: boolean; last: number; moments: MomentInfo[]; filmed: Filmed[]; job: ReelJob | null; next: number; /** Clips a day by itself, and hours of browser time this month. */ perDay: number; used: number }
