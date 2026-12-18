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
