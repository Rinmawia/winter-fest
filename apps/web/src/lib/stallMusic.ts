import { useBiz } from './biz.ts'
import { ears } from './audio.ts'
import { me, serverNow } from './runtime.ts'
import { plantedKind } from '@winter-fest/shared'
import { hearing, hearingFilm, useSpeakers } from './speakers.ts'
import type { PlayerNow } from './speakerCheck.ts'
import { get } from './store.ts'

/**
 * Stall music (Rin, 2026-12-23): an owner picks a YouTube song for their stall. Walking past you hear
 * it softly, only close by; with the stall open it gets louder and the stage turns down. Bluetooth
 * speakers (Rin, 2026-12-26) play here too, in step for everyone. One hidden player serves whichever is
 * loudest where you stand. A projector's film has a player of its own, as it is also seen, and takes its turn here for the sound.
 */

/** Where each keeper stands right now, by stall index: the Keeper component keeps this up to date. */
export const keepers = new Map<number, { x: number; z: number }>()
/** How much of the stage stream gets through: below 1 while a stall's or a speaker's music is up close. */
export const duck = { k: 1 }
/** The projector heard now and how loud, 0 to 100 before your own volume: its player is in scene/projectorPlayer.ts. */
export const film = { id: null as string | null, v: 0 }

/** Heard from this far (m), softest at the edge; volume (0..100) walking past, and with the stall open. */
const FAR = 12
const NEAR = 3
const QUIET = 22
const LOUD = 60
/** The stage while a stall is open with its music on. */
const DUCK = 0.35
/** Another source has to be this much louder to take over, so two in a row do not flicker. */
const TAKE_OVER = 1.25
/** A speaker's song may be this far off (s) from everybody else's before it jumps, and how often it may jump (ms). */
const DRIFT = 2.5
const SEEK_MS = 6000
/** A player that is silent this long after it was told to play is being held back by the browser. */
const BLOCKED_MS = 4000

/** Tells when a song or video jumped, given how far into it (s) everybody is now, until `done`. */
export function jumps() {
  let key = '', at = 0, then = 0, due = false
  return {
    due(k: string, now: number, paused: boolean) {
      const t = performance.now()
      const gone = paused ? 0 : (t - then) / 1000
      if (k !== key) due = false
      else if (Math.abs(now - at - gone) > 1) due = true
      key = k; at = now; then = t
      return due
    },
    done() { due = false },
  }
}

interface Player {
  playVideo(): void
  pauseVideo(): void
  mute(): void
  unMute(): void
  isMuted(): boolean
  setVolume(n: number): void
  seekTo(s: number, ahead: boolean): void
  getCurrentTime(): number
  getPlayerState(): number
  loadVideoById(o: { videoId: string; startSeconds?: number }): void
}
type Api = { Player: new (el: HTMLElement, o: object) => Player }
/** What should play now. `at` is set for speakers: how far into the song everybody is, in seconds. */
interface Source { key: string; vid: string; v: number; speaker?: string; at?: number; paused?: boolean; /** Played by the projector's own player. */ film?: boolean }

export const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
let box: HTMLDivElement | null = null
let player: Player | null = null
let ready = false
let making = false
let loaded = ''
let loadedAt = 0
let soughtAt = 0
let applied = -1
let playing: Source | null = null
/** The song YouTube would not play here, and its number for why. */
let broken = { key: '', code: 0 }
/** Where the song was a moment ago. Anywhere else than just after that, and its owner went to another place in it. */
const jump = jumps()

const AWAY = { position: 'fixed', left: '-400px', top: 'auto', bottom: '0', width: '200px', height: '120px', opacity: '0', pointerEvents: 'none', zIndex: 'auto', clipPath: 'none', overflow: 'hidden' }
/** The stage player loads YouTube's API; this one waits for it rather than loading it again. */
function make(s: Source) {
  const YT = (window as unknown as { YT?: Api }).YT
  if (making || !YT?.Player) return
  making = true
  box = document.createElement('div')
  box.setAttribute('aria-hidden', 'true')
  Object.assign(box.style, AWAY)
  const el = document.createElement('div')
  box.append(el)
  document.body.append(box)
  loaded = s.key
  loadedAt = Date.now()
  new YT.Player(el, {
    width: '100%', height: '100%',
    videoId: s.vid,
    playerVars: { autoplay: 1, controls: 0, playsinline: 1, rel: 0, disablekb: 1, iv_load_policy: 3, origin: location.origin, ...(s.at && { start: Math.floor(s.at) }) },
    events: {
      onReady: (e: { target: Player }) => { player = e.target; ready = true; applied = -1; loadedAt = Date.now(); player.playVideo() },
      onError: (e: { data: number }) => { broken = { key: loaded, code: e.data || 1 } },
      // Round and round: a stall's song starts over when it ends. A speaker waits for the next one in its queue
      onStateChange: (e: { data: number }) => { if (e.data === 0 && !playing?.speaker) { player?.seekTo(0, true); player?.playVideo() } },
    },
  })
}

/**
 * Shows the video over `r` (in the window's pixels, with `over` cut off its top and `under` off its bottom), or puts it out of sight. Moved with its styles only:
 * an iframe that changes its place in the page loads again, and loses its permission to make sound.
 */
export function placeVideo(r: { x: number; y: number; w: number; h: number; over: number; under: number } | null) {
  if (!box) return
  if (!r) return void Object.assign(box.style, AWAY)
  // Taps go to YouTube's own play button only while the browser waits for one
  Object.assign(box.style, { left: `${r.x}px`, top: `${r.y}px`, bottom: 'auto', width: `${r.w}px`, height: `${r.h}px`, opacity: '1', pointerEvents: useSpeakers.getState().blocked ? 'auto' : 'none', zIndex: '40', clipPath: `inset(${Math.min(r.h, r.over)}px 0 ${Math.min(r.h, r.under)}px round 12px)` })
}
/** Call this inside a tap: browsers that hold sound back let it through then. */
export function unlockSpeaker() {
  if (!player || !ready || !playing) return
  player.unMute()
  player.playVideo()
}

/** How the song of the speaker I hear is doing, null before there is a player or while it plays something else. */
export const songNow = (): PlayerNow | null => (player && ready && playing?.speaker && loaded === playing.key ? { state: player.getPlayerState(), muted: player.isMuted(), since: loadedAt, error: broken.key === loaded ? broken.code : 0 } : null)

function sources(): { all: Source[]; open: boolean } {
  const s = get()
  if (s.phase !== 'play') return { all: [], open: false }
  const tunes = useBiz.getState().tunes ?? {}
  // An open stall has the player to itself
  if (s.modal?.k === 'stall' && tunes[s.modal.n]) return { all: [{ key: `stall:${tunes[s.modal.n]}`, vid: tunes[s.modal.n], v: LOUD }], open: true }
  const all: Source[] = []
  for (const [n, p] of keepers) {
    const d = tunes[n] ? Math.hypot(p.x - me.pos.x, p.z - me.pos.z) : FAR
    if (d < FAR) all.push({ key: `stall:${tunes[n]}`, vid: tunes[n], v: QUIET * Math.min(1, Math.max(0, 1 - (d - NEAR) / (FAR - NEAR))) })
  }
  const { list, off } = useSpeakers.getState()
  if (!off) for (const x of list) {
    if (!x.song) continue
    if (plantedKind(x.id) === 'projector') {
      const v = x.held === undefined ? hearingFilm(x) * 100 : 0
      if (v > 0) all.push({ key: `film:${x.id}`, vid: x.song.vid, v, speaker: x.id, film: true })
      continue
    }
    const v = hearing(x) * 100
    const at = (x.held ?? serverNow() - x.at) / 1000
    // Its owner may turn it all the way down without the song starting over for everybody
    if (v > 0 && at < x.song.secs + 5) all.push({ key: `speaker:${x.id}:${x.song.id}`, vid: x.song.vid, v, speaker: x.id, at: Math.max(0, at), paused: x.held !== undefined })
  }
  return { all, open: false }
}

/** A few times a second: whose music to play, and how loud. */
export function stepStallMusic() {
  const s = get()
  const { all, open } = sources()
  const top = all.reduce<Source | null>((a, b) => (a && a.v >= b.v ? a : b), null)
  const same = all.find((x) => x.key === (film.id ? `film:${film.id}` : loaded))
  const want = same && top && top.v < same.v * TAKE_OVER ? same : top
  playing = want?.film ? null : want
  film.id = want?.film ? want.speaker! : null
  film.v = want?.film ? want.v : 0
  duck.k = open ? DUCK : want?.speaker && !want.paused ? 1 - 0.85 * Math.min(1, want.v / 40) : 1
  const hear = want?.speaker ?? null
  if (useSpeakers.getState().hear !== hear) useSpeakers.setState({ hear })
  if (!want || want.film) {
    if (player && ready && loaded) { player.pauseVideo(); loaded = '' }
    // The projector's own player knows whether it is held back
    return want ? undefined : hold(false)
  }
  if (!player) return make(want)
  if (!ready) return
  if (want.key !== loaded) {
    player.loadVideoById({ videoId: want.vid, ...(want.at && { startSeconds: want.at }) })
    loaded = want.key
    loadedAt = soughtAt = Date.now()
    applied = -1
  }
  const state = player.getPlayerState()
  if (want.speaker) {
    if (jump.due(want.key, want.at!, want.paused === true) && (state === 1 || state === 2 || state === 3)) {
      jump.done()
      soughtAt = Date.now()
      player.seekTo(want.at!, true)
    }
    if (want.paused) { if (state === 1) player.pauseVideo(); return hold(false) }
    // Paused by its owner and on again, or stopped by the phone
    if (state === 2 && !useSpeakers.getState().blocked) player.playVideo()
    if (state === 1 && Date.now() - soughtAt > SEEK_MS && Math.abs(player.getCurrentTime() - want.at!) > DRIFT) {
      soughtAt = Date.now()
      player.seekTo(want.at!, true)
    }
  }
  const v = Math.round(want.v * (s.volume / 100) * ears.k)
  // iOS ignores the volume, so there a stall only plays when it is open, and a speaker when it is close
  const loud = isIOS ? (want.speaker ? v > 8 : open) : v > 0
  if (want.speaker) hold(loud && broken.key !== loaded && Date.now() - loadedAt > BLOCKED_MS && state !== 0 && (player.isMuted() || (state !== 1 && state !== 3)))
  else hold(false)
  if (v === applied) return
  applied = v
  if (!loud) { player.mute(); return }
  player.unMute()
  player.setVolume(v)
  player.playVideo()
}
/** Tells the page that the browser holds the sound back until a tap. */
export const hold = (blocked: boolean) => { if (useSpeakers.getState().blocked !== blocked) useSpeakers.setState({ blocked }) }
