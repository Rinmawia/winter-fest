import { CHANNEL, type Stage } from '@winter-fest/shared'

export interface YoutubeEnv { /** Only tests change it. */ YOUTUBE_URL?: string }

/** How many of the latest videos take turns while the channel is offline. */
const LATEST = 5
/** Lengths never change, so each video page is read once. */
const lengths = new Map<string, number>()

const page = async (url: string): Promise<string | null> => {
  const r = await fetch(url, { headers: { 'accept-language': 'en' }, signal: AbortSignal.timeout(10_000) }).catch(() => null)
  if (!r?.ok) console.error('YouTube said', r ? r.status : 'nothing', new URL(url).pathname)
  return r?.ok ? r.text().catch(() => null) : null
}

/**
 * Reads the public pages of the channel, so no API key is needed. Returns null when YouTube does
 * not answer. `sure` is false when the live page could not be understood, for example a consent page.
 */
export async function loadStage(env: YoutubeEnv): Promise<{ stage: Stage; sure: boolean } | null> {
  const base = env.YOUTUBE_URL || 'https://www.youtube.com'
  const [now, feed] = await Promise.all([page(`${base}/${CHANNEL.handle}/live`), page(`${base}/feeds/videos.xml?channel_id=${CHANNEL.id}`)])
  // /live is the watch page of the current or next stream, or the channel page when there is none
  const canonical = now?.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? ''
  const current = canonical.match(/watch\?v=([\w-]{11})/)?.[1] ?? null
  const isLive = current && /"isLiveNow":true/.test(now!)
  // When the stream started, so players who join late land near the live edge. Unknown: assume now.
  const at = Number(now?.match(/"startTimestamp":"(\d+)"/)?.[1] ?? 0) * 1000 || Date.now()
  const live = isLive ? { id: current!, at } : null
  const sure = current !== null || canonical.includes(CHANNEL.id)
  if (!sure && !feed) return null

  const ids = [...(feed ?? '').matchAll(/<entry>[\s\S]*?<\/entry>/g)]
    // Shorts are upright and would not fill the screen
    .filter(([e]) => !e.includes('/shorts/'))
    .map(([e]) => e.match(/<yt:videoId>([\w-]{11})</)?.[1])
    .filter((id): id is string => id !== undefined && id !== current)
    .slice(0, LATEST)
  const videos = await Promise.all(ids.map(async (id) => {
    if (!lengths.has(id)) {
      const html = await page(`${base}/watch?v=${id}`)
      const secs = Number(html?.match(/"lengthSeconds":"(\d+)"/)?.[1] ?? 0)
      // A stream that just ended has no length until YouTube has processed it, so ask again later
      if (html && secs > 0) lengths.set(id, /"playableInEmbed":false/.test(html) ? 0 : secs)
    }
    return { id, secs: lengths.get(id) ?? 0 }
  }))
  return { stage: { live, videos: videos.filter((v) => v.secs > 0) }, sure }
}
