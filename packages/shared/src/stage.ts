/** The YouTube channel on the main screen. The ID is in the page source of the channel, as externalId. */
export const CHANNEL = { handle: '@MarkEvents-15', id: 'UCnYaICZqq9ko4eeLnC2YYIQ' }

/** What the channel has on: its live stream, or its latest videos, newest first. */
export interface Stage { live: { id: string; at: number } | null; videos: { id: string; secs: number }[] }

/**
 * What to show at this moment. Recorded videos play one after another on the shared clock, so
 * everyone sees the same part. `at` is the second to start from, or null for a live stream.
 */
export function stageNow(stage: Stage | null, now: number, broken: readonly string[] = []): { id: string; at: number | null } | null {
  if (!stage) return null
  if (stage.live && !broken.includes(stage.live.id)) return { id: stage.live.id, at: null }
  const videos = stage.videos.filter((v) => v.secs > 0 && !broken.includes(v.id))
  let at = (now / 1000) % (videos.reduce((n, v) => n + v.secs, 0) || 1)
  for (const v of videos) {
    if (at < v.secs) return { id: v.id, at: Math.floor(at) }
    at -= v.secs
  }
  return null
}

/** Seconds since the live stream started, so a player who joins late lands near the live edge. */
export function liveAt(stage: Stage | null, now: number): number | null {
  if (!stage?.live) return null
  return Math.max(0, Math.floor((now - stage.live.at) / 1000))
}

/** Videos an admin gave a time on the main screen. */
export const SHOWS = {
  /** How many can wait at once, and how far ahead. */
  max: 50, aheadMs: 60 * 24 * 60 * 60_000,
  /** The longest an admin can ask for when setting the length by hand, in minutes. */
  maxMins: 12 * 60,
  /** The gap before one that was asked for right away starts, so every screen loads it together. */
  leadMs: 3000,
  /** The latest a live show without a set end may run. It normally ends when YouTube says so, or an admin stops it. */
  openMs: 7 * 24 * 60 * 60_000,
} as const
/**
 * `at` and `until` are server times. `live` is a stream on YouTube, which has no part to start from.
 * `open` is a live show an admin put on that stays until it ends, so its `until` is only a limit. `began` is when the
 * stream itself started, so players who join late land near the live edge.
 */
export interface Show { id: number; vid: string; title: string; at: number; until: number; live: boolean; open?: boolean; began?: number }

/** The scheduled video on now, if any. `early` opens it a little before its time, so players can load. One with a set time goes before an open live show, which comes back after it. */
export const showNow = (shows: readonly Show[], now: number, early = 0): Show | null => {
  const on = shows.filter((s) => now >= s.at - early && now < s.until)
  return on.find((s) => !s.open) ?? on[0] ?? null
}
/** The ones still to come, soonest first. */
export const showsNext = (shows: readonly Show[], now: number): Show[] => shows.filter((s) => s.at > now).sort((a, b) => a.at - b.at)
/** The first one that would share screen time with this one. An open live show makes room, so it never does. */
export const showClash = (shows: readonly Show[], at: number, until: number): Show | null => shows.find((s) => !s.open && at < s.until && until > s.at) ?? null
