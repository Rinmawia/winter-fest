import { CHANNEL, type Stage } from '@winter-fest/shared'

export interface YoutubeEnv {
  /** Only tests change it. */ YOUTUBE_URL?: string
  /** YouTube Data API v3 key (`wrangler secret put YOUTUBE_KEY`). Without it we read the public pages, which YouTube may hide from servers. */
  YOUTUBE_KEY?: string
  /** Only tests change it. */ YOUTUBE_API?: string
}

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

const json = async <T>(url: string): Promise<T | null> => {
  const r = await fetch(url, { signal: AbortSignal.timeout(10_000) }).catch(() => null)
  if (!r?.ok) console.error('YouTube API said', r ? `${r.status} ${await r.text().catch(() => '')}`.slice(0, 300) : 'nothing')
  return r?.ok ? (r.json() as Promise<T>).catch(() => null) : null
}
/** ISO 8601 durations like PT1H2M3S, in seconds. */
const seconds = (d: string | undefined) => {
  const m = d?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
  return m ? ((Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0)) * 60 + Number(m[3] ?? 0)) * 60 + Number(m[4] ?? 0) : 0
}
interface ApiVideo {
  id: string
  snippet?: { liveBroadcastContent?: string; title?: string; channelTitle?: string; tags?: string[]; categoryId?: string }
  contentDetails?: { duration?: string; regionRestriction?: { allowed?: string[]; blocked?: string[] }; contentRating?: { ytRating?: string } }
  status?: { embeddable?: boolean }
  liveStreamingDetails?: { actualStartTime?: string }
}

/**
 * Asks the YouTube Data API, which answers servers the same as anyone. Two units a call: the newest uploads
 * (a stream that is on is one of them) and then their details. The feed still decides which videos are
 * Shorts, since the API does not say.
 */
async function fromApi(env: YoutubeEnv & { YOUTUBE_KEY: string }, feed: string | null): Promise<Stage | null> {
  const api = env.YOUTUBE_API || 'https://www.googleapis.com/youtube/v3'
  const key = encodeURIComponent(env.YOUTUBE_KEY)
  const uploads = await json<{ items?: { contentDetails?: { videoId?: string } }[] }>(`${api}/playlistItems?part=contentDetails&maxResults=5&playlistId=UU${CHANNEL.id.slice(2)}&key=${key}`)
  if (!uploads) return null
  const newest = (uploads.items ?? []).map((i) => i.contentDetails?.videoId).filter((id): id is string => typeof id === 'string')
  const fromFeed = feedIds(feed)
  const ids = [...new Set([...newest.slice(0, 3), ...fromFeed.slice(0, 8)])]
  if (!ids.length) return { live: null, videos: [] }
  const got = await json<{ items?: ApiVideo[] }>(`${api}/videos?part=snippet,contentDetails,status,liveStreamingDetails&id=${ids.join(',')}&key=${key}`)
  if (!got) return null
  const byId = new Map((got.items ?? []).map((v) => [v.id, v]))
  const on = ids.map((id) => byId.get(id)).find((v) => v?.snippet?.liveBroadcastContent === 'live')
  const started = Date.parse(on?.liveStreamingDetails?.actualStartTime ?? '')
  const live = on ? { id: on.id, at: Number.isFinite(started) ? started : Date.now() } : null
  // Without the feed we cannot tell Shorts apart, so leave out anything short enough to be one
  const list = feed ? fromFeed : newest.filter((id) => seconds(byId.get(id)?.contentDetails?.duration) > 180)
  const videos = list
    .filter((id) => id !== live?.id && byId.get(id)?.snippet?.liveBroadcastContent === 'none' && byId.get(id)?.status?.embeddable !== false)
    .map((id) => ({ id, secs: seconds(byId.get(id)?.contentDetails?.duration) }))
    .filter((v) => v.secs > 0)
    .slice(0, LATEST)
  return { live, videos }
}
/** Video ids in the channel feed, newest first, without Shorts, which are upright and would not fill the screen. */
const feedIds = (feed: string | null) => [...(feed ?? '').matchAll(/<entry>[\s\S]*?<\/entry>/g)]
  .filter(([e]) => !e.includes('/shorts/'))
  .map(([e]) => e.match(/<yt:videoId>([\w-]{11})</)?.[1])
  .filter((id): id is string => id !== undefined)

/**
 * Reads the public pages of the channel, so no API key is needed. Returns null when YouTube does
 * not answer. `sure` is false when the live page could not be understood, for example a consent page.
 */
export async function loadStage(env: YoutubeEnv): Promise<{ stage: Stage; sure: boolean } | null> {
  const base = env.YOUTUBE_URL || 'https://www.youtube.com'
  if (env.YOUTUBE_KEY) {
    const feed = await page(`${base}/feeds/videos.xml?channel_id=${CHANNEL.id}`)
    const stage = await fromApi(env as YoutubeEnv & { YOUTUBE_KEY: string }, feed)
    if (stage) return { stage, sure: true }
    // A bad key or a used-up quota: fall back to the pages
  }
  const [now, feed] = await Promise.all([page(`${base}/${CHANNEL.handle}/live`), page(`${base}/feeds/videos.xml?channel_id=${CHANNEL.id}`)])
  // /live is the watch page of the current or next stream, or the channel page when there is none
  const canonical = now?.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? ''
  const current = canonical.match(/watch\?v=([\w-]{11})/)?.[1] ?? null
  const isLive = current && /"isLiveNow":true/.test(now!)
  // When the stream started, so players who join late land near the live edge. Unknown: assume now.
  let live = isLive ? { id: current!, at: startOf(now) } : null
  const sure = current !== null || canonical.includes(CHANNEL.id)
  if (!sure && !feed) return null

  const all = feedIds(feed)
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

/**
 * One video a player asked to hear: its title, length in seconds (0 when unknown), and whether it is
 * live or blocked from playing on other sites. 'missing' when YouTube has no such video; null when it
 * could not be checked at all.
 */
export interface VideoInfo { title: string; author: string; tags?: string[]; category?: string; adult: boolean; secs: number; live: boolean; embeddable: boolean; /** Only from the API: it does not play in India, where the fest is. */ away?: boolean; /** Only from the API: whether it is on right now, still to start, or neither. */ state?: 'live' | 'upcoming' | 'none'; /** When a live stream started. */ began?: number }
/** What the API says about a video, in our words. */
function infoOf(v: ApiVideo): VideoInfo {
  const on = v.snippet?.liveBroadcastContent
  const region = v.contentDetails?.regionRestriction
  const began = Date.parse(v.liveStreamingDetails?.actualStartTime ?? '')
  return {
    state: on === 'live' || on === 'upcoming' ? on : 'none', ...(Number.isFinite(began) && { began }),
    title: v.snippet?.title ?? '', author: v.snippet?.channelTitle ?? '', tags: v.snippet?.tags ?? [], category: v.snippet?.categoryId ?? '',
    adult: v.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted',
    secs: seconds(v.contentDetails?.duration), live: on === 'live' || on === 'upcoming', embeddable: v.status?.embeddable !== false, away: region ? region.blocked?.includes('IN') === true || (region.allowed !== undefined && !region.allowed.includes('IN')) : false,
  }
}
export async function videoInfo(env: YoutubeEnv, id: string): Promise<VideoInfo | 'missing' | null> {
  if (env.YOUTUBE_KEY) {
    const api = env.YOUTUBE_API || 'https://www.googleapis.com/youtube/v3'
    const got = await json<{ items?: ApiVideo[] }>(`${api}/videos?part=snippet,contentDetails,status,liveStreamingDetails&id=${id}&key=${encodeURIComponent(env.YOUTUBE_KEY)}`)
    if (got) {
      const v = got.items?.[0]
      if (!v) return 'missing'
      return infoOf(v)
    }
  }
  // Without the API, oEmbed still says whether it exists, may be embedded, and what it is called
  const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, { signal: AbortSignal.timeout(8000) }).catch(() => null)
  if (r?.status === 404 || r?.status === 400) return 'missing'
  if (r?.status === 401 || r?.status === 403) return { title: '', author: '', adult: false, secs: 0, live: false, embeddable: false }
  const o = r?.ok ? await r.json().catch(() => null) as { title?: string; author_name?: string } | null : null
  return o ? { title: o.title ?? '', author: o.author_name ?? '', adult: false, secs: 0, live: false, embeddable: true } : null
}

/**
 * The first `most` videos of a playlist, in its order. One unit for every 50 to list them, and one more for their
 * details. Videos that are private or gone are left out. 'missing' when there is no such public playlist, null when it could not be read.
 */
export async function playlistInfo(env: YoutubeEnv, list: string, most: number): Promise<(VideoInfo & { id: string })[] | 'missing' | null> {
  if (!env.YOUTUBE_KEY) return null
  const api = env.YOUTUBE_API || 'https://www.googleapis.com/youtube/v3'
  const key = encodeURIComponent(env.YOUTUBE_KEY)
  const ids: string[] = []
  let next = ''
  do {
    const r = await fetch(`${api}/playlistItems?part=contentDetails&maxResults=50&playlistId=${encodeURIComponent(list)}${next && `&pageToken=${encodeURIComponent(next)}`}&key=${key}`, { signal: AbortSignal.timeout(10_000) }).catch(() => null)
    if (r?.status === 404) return 'missing'
    if (!r?.ok) { console.error('YouTube API said', r?.status ?? 'nothing', 'about a playlist'); return null }
    const got = await r.json().catch(() => null) as { nextPageToken?: string; items?: { contentDetails?: { videoId?: string } }[] } | null
    if (!got) return null
    for (const i of got.items ?? []) if (i.contentDetails?.videoId) ids.push(i.contentDetails.videoId)
    next = got.nextPageToken ?? ''
  } while (next && ids.length < most)
  const pages = Array.from({ length: Math.ceil(Math.min(ids.length, most) / 50) }, (_, i) => ids.slice(i * 50, Math.min(most, i * 50 + 50)))
  const got = await Promise.all(pages.map((p) => json<{ items?: ApiVideo[] }>(`${api}/videos?part=snippet,contentDetails,status,liveStreamingDetails&id=${[...new Set(p)].join(',')}&key=${key}`)))
  if (got.some((g) => !g)) return null
  const byId = new Map(got.flatMap((g) => g!.items ?? []).map((v) => [v.id, v]))
  return ids.slice(0, most).flatMap((id) => { const v = byId.get(id); return v ? [{ id, ...infoOf(v) }] : [] })
}
