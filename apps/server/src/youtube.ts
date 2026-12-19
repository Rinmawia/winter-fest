import { CHANNEL, type Stage } from '@winter-fest/shared'

export interface YoutubeEnv { /** Only tests change it. */ YOUTUBE_URL?: string }

/** How many of the latest videos take turns while the channel is offline. */
const LATEST = 5
/** Lengths never change, so each video page is read once. */
const lengths = new Map<string, number>()

const page = async (url: string): Promise<string | null> => {
  // SOCS skips the cookie consent page YouTube shows to some data centres instead of the real one
  const r = await fetch(url, { headers: { 'accept-language': 'en', cookie: 'SOCS=CAI' }, signal: AbortSignal.timeout(10_000) }).catch(() => null)
  if (!r?.ok) console.error('YouTube said', r ? r.status : 'nothing', new URL(url).pathname)
  return r?.ok ? r.text().catch(() => null) : null
}

/** When a live stream started, from its watch page. YouTube has written it both as seconds and as a date. */
const startOf = (html: string | null | undefined): number => {
  const raw = html?.match(/"startTimestamp":"([^"]+)"/)?.[1] ?? ''
  const t = /^\d+$/.test(raw) ? Number(raw) * 1000 : Date.parse(raw)
  return Number.isFinite(t) && t > 0 ? t : Date.now()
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
  let live = isLive ? { id: current!, at: startOf(now) } : null
  const sure = current !== null || canonical.includes(CHANNEL.id)
  if (!sure && !feed) return null

  const all = [...(feed ?? '').matchAll(/<entry>[\s\S]*?<\/entry>/g)]
    // Shorts are upright and would not fill the screen
    .filter(([e]) => !e.includes('/shorts/'))
    .map(([e]) => e.match(/<yt:videoId>([\w-]{11})</)?.[1])
    .filter((id): id is string => id !== undefined)
  // From some data centres /live comes back as the channel page even while a stream is on. A stream that
  // is on is also the newest entry in the feed, and its own watch page says it is live.
  if (!live) {
    for (const id of all.slice(0, 2)) {
      if (lengths.has(id)) continue
      const html = await page(`${base}/watch?v=${id}`)
      if (html && /"isLiveNow":true/.test(html)) {
        live = { id, at: startOf(html) }
        break
      }
    }
  }
  const ids = all.filter((id) => id !== current && id !== live?.id).slice(0, LATEST)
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
