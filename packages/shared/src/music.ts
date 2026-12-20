/** Music requests: a player pays to put a YouTube video on the main screen, then it goes back to the regular programme. */
export const MUSIC = {
  /** Coins for one request. */
  price: 1000,
  /** Requests waiting at once, for everyone, and for one player. */
  queue: 10, each: 2,
  /** The longest video that can be asked for, and how long one plays when YouTube does not say how long it is. */
  maxSecs: 10 * 60, guessSecs: 5 * 60,
  /** A short gap before it starts, so every screen loads it together. */
  leadMs: 3000,
} as const

export interface MusicTrack { vid: string; title: string; name: string; secs: number }
/** What the screen plays for requests: `at` and `until` are server times. */
export interface MusicState { now: (MusicTrack & { at: number; until: number }) | null; queue: MusicTrack[] }

/**
 * The 11 character video id from anything a player pastes: a youtube.com/watch link, youtu.be,
 * shorts, live, embed, music.youtube.com, the mobile site, or the bare id. Null when there is none.
 */
export function youtubeId(input: string): string | null {
  const s = input.trim()
  if (/^[\w-]{11}$/.test(s)) return s
  let u: URL
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`) } catch { return null }
  const host = u.hostname.replace(/^(www|m|music)\./, '')
  let id: string | null = null
  if (host === 'youtu.be') id = u.pathname.split('/')[1] ?? null
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|live|embed|v)\/([\w-]{11})/)?.[1] ?? null
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null
}
