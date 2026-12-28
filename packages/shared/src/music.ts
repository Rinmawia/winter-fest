/** Music requests: a player pays to put a YouTube video on the main screen, then it goes back to the regular programme. */
export const MUSIC = {
  /** Coins for one request (Rin, 2026-12-27; it was 100). */
  price: 10,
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

/** The playlist in a YouTube or YouTube Music link, or null. A link to a video that was opened from a playlist has both. */
export function youtubeList(input: string): string | null {
  const s = input.trim()
  let u: URL
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`) } catch { return null }
  if (!/^((www|m|music)\.)?(youtube\.com|youtu\.be)$/.test(u.hostname)) return null
  const list = u.searchParams.get('list')
  return list && /^[\w-]{2,64}$/.test(list) ? list : null
}
/** YouTube makes these for one person, so nobody else can read them: mixes, Watch later and liked videos. */
export const ownList = (list: string) => /^(RD|UL)/.test(list) || ['WL', 'LL', 'LM'].includes(list)

/** What YouTube tells us about a requested video. `category` and `tags` only come with the Data API key. */
export interface SongFacts { id: string; title: string; author?: string; tags?: string[]; category?: string; adult?: boolean }

/** Well known Rick Astley rickroll uploads. Reuploads are caught by their title. */
const RICKROLLS = new Set(['dQw4w9WgXcQ', 'oHg5SJYRHA0', 'iik25wqIuFo'])
const RICK = /rick\s*roll|rick\s*astley|never\s*gonna\s*give\s*you\s*up/i
/** Memes, pranks, shock and adult content (Rin, 2026-12-20: songs only). */
const BAD = /\b(memes?|meme\s*song|prank(s|ed)?|troll(ing|ed)?|jump\s*scares?|ear\s*rape|earrape|gore|gory|nsfw|porn|nude|nudity|18\+|cursed|shitpost|skibidi|try\s*not\s*to\s*laugh|funny\s*(moments|videos?)|fails?\s*compilation|compilation|bass\s*boosted|10\s*hours?|scream(er|ing)?\s*(prank|video)|beheading|blood(y)?\s*(video|footage)|horror|scary|creepy|disturbing|graphic\s*content|accident\s*(video|footage)|ytp|youtube\s*poop)\b/i
/** Hints that a video is music, for uploads outside YouTube's Music category ("hla" is Mizo for song). */
const MUSICY = /\b(song|songs|music|lyrics?|lyrical|official\s*(video|audio|mv|music)|audio|mv|m\/v|cover|remix|acoustic|unplugged|karaoke|instrumental|feat\.?|ft\.?|album|single|hla|hlate|vevo|records|band|choir|live\s*(session|performance|at))\b|-\s*topic$/i
/** YouTube category ids: 10 Music. People & Blogs (22) and Entertainment (24) count when the video looks like music. */
const MUSIC_CAT = '10', MAYBE_CATS = new Set(['22', '24'])

/** What stays out of films too. Horror and the like are kinds of films, so those words are fine there. */
const VILE = /\b(memes?|prank(s|ed)?|troll(ing|ed)|ear\s*rape|earrape|gore|gory|nsfw|porn|nude|nudity|18\+|shitpost|skibidi|try\s*not\s*to\s*laugh|fails?\s*compilation|beheading|graphic\s*content|accident\s*(video|footage)|ytp|youtube\s*poop)\b/i
/** Hints that a video is a film, for uploads outside YouTube's film categories. */
const FILMY = /\b(movies?|films?|cinema|trailer|teaser|documentary|animated|animation|cartoons?|web\s*series|full\s*episode|episode\s*\d+|telefilm)\b/i
/** Film & Animation (1), Short Movies (18), Movies and its kinds (30 to 42), Shows (43) and Trailers (44). */
const FILM_CATS = new Set(['1', '18', ...Array.from({ length: 15 }, (_, i) => String(30 + i))])
/** Uploads of films are often filed under one of these: music, comedy, people, entertainment, education. */
const MAYBE_FILM = new Set(['10', '22', '23', '24', '27'])

/** What a projector may show: songs, and movies, shows and short films (Rin, 2026-12-27). Why not, in words for the player, or null. */
export function notForProjector(v: SongFacts): string | null {
  const text = [v.title, v.author ?? '', ...(v.tags ?? [])].join(' \n ')
  if (RICKROLLS.has(v.id) || RICK.test(text)) return 'Nice try! Rickrolls are not allowed on a projector.'
  if (v.adult) return 'Age-restricted videos cannot play on a projector.'
  if (VILE.test(text)) return 'Only movies and songs can play on a projector, and that one looks like a meme, a prank or something upsetting.'
  const named = FILMY.test(`${v.title} \n ${v.author ?? ''}`)
  if (v.category === undefined ? named : FILM_CATS.has(v.category) || (named && MAYBE_FILM.has(v.category))) return null
  return notASong(v) && 'Only movies, shows, short films and songs can play on a projector. Pick one of those.'
}

/** What nobody should be made to hear, whatever kind of video it is in. */
const LOUD_OR_LEWD = /\b(nsfw|porn|nude|nudity|18\+|beheading)(?!\w)|\bear\s*rape\b/i
/** Why a Bluetooth speaker does not play it, or null. Movies, podcasts, horror, news and the rest are all fine there (Rin, 2026-12-28; it was songs only). */
export function notForSpeaker(v: SongFacts): string | null {
  if (v.adult) return 'Age-restricted videos cannot play on a speaker.'
  return LOUD_OR_LEWD.test(`${v.title} \n ${v.author ?? ''}`) ? 'That one is not for everybody around to hear. Try another one.' : null
}

/** Why a request is refused, in words for the player, or null for a song that may play. */
export function notASong(v: SongFacts): string | null {
  const text = [v.title, v.author ?? '', ...(v.tags ?? [])].join(' \n ')
  if (RICKROLLS.has(v.id) || RICK.test(text)) return 'Nice try! Rickrolls are not allowed on the big screen.'
  if (v.adult) return 'Age-restricted videos cannot play on the big screen.'
  if (BAD.test(text)) return 'Only songs can play on the big screen, and that one looks like a meme, a prank or something upsetting.'
  if (v.category !== undefined) {
    if (v.category === MUSIC_CAT) return null
    if (MAYBE_CATS.has(v.category) && MUSICY.test(text)) return null
    return 'Only songs can play on the big screen. Pick a music video.'
  }
  // Without the API: the title or channel has to say it is music
  return MUSICY.test(`${v.title} \n ${v.author ?? ''}`) ? null : 'Only songs can play on the big screen. Pick a music video (its title should say song, lyrics, official video or similar).'
}
