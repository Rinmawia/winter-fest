import { useBiz } from './biz.ts'
import { me } from './runtime.ts'
import { get } from './store.ts'

/**
 * Stall music (Rin, 2026-12-23): an owner picks a YouTube song for their stall. Walking past you hear
 * it softly, only close by; with the stall open it gets louder and the stage turns down. One hidden
 * player serves whichever stall is nearest, so there is never more than one extra video running.
 */

/** Where each keeper stands right now, by stall index: the Keeper component keeps this up to date. */
export const keepers = new Map<number, { x: number; z: number }>()
/** How much of the stage stream gets through: below 1 while a stall's music is up close. */
export const duck = { k: 1 }

/** Heard from this far (m), softest at the edge; volume (0..100) walking past, and with the stall open. */
const FAR = 12
const NEAR = 3
const QUIET = 22
const LOUD = 60
/** The stage while a stall is open with its music on. */
const DUCK = 0.35

interface Player {
  playVideo(): void
  pauseVideo(): void
  mute(): void
  unMute(): void
  setVolume(n: number): void
  seekTo(s: number, ahead: boolean): void
  loadVideoById(o: { videoId: string }): void
}
type Api = { Player: new (el: HTMLElement, o: object) => Player }

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
let player: Player | null = null
let ready = false
let making = false
let loaded = ''
let applied = -1

/** The stage player loads YouTube's API; this one waits for it rather than loading it again. */
function make(video: string) {
  const YT = (window as unknown as { YT?: Api }).YT
  if (making || !YT?.Player) return
  making = true
  const box = document.createElement('div')
  box.setAttribute('aria-hidden', 'true')
  Object.assign(box.style, { position: 'fixed', left: '-400px', bottom: '0', width: '200px', height: '120px', opacity: '0', pointerEvents: 'none' })
  const el = document.createElement('div')
  box.append(el)
  document.body.append(box)
  loaded = video
  new YT.Player(el, {
    videoId: video,
    playerVars: { autoplay: 1, controls: 0, playsinline: 1, rel: 0, disablekb: 1, iv_load_policy: 3, origin: location.origin },
    events: {
      onReady: (e: { target: Player }) => { player = e.target; ready = true; applied = -1; player.playVideo() },
      // Round and round: a stall's song starts over when it ends
      onStateChange: (e: { data: number }) => { if (e.data === 0) { player?.seekTo(0, true); player?.playVideo() } },
    },
  })
}

/** A few times a second: which stall's music to play, and how loud. */
export function stepStallMusic() {
  const tunes = useBiz.getState().tunes ?? {}
  const s = get()
  const open = s.phase === 'play' && s.modal?.k === 'stall' && tunes[s.modal.n] ? s.modal.n : -1
  let best = open
  let d = open >= 0 ? 0 : Infinity
  if (open < 0 && s.phase === 'play') for (const [n, p] of keepers) {
    if (!tunes[n]) continue
    const k = Math.hypot(p.x - me.pos.x, p.z - me.pos.z)
    if (k < d) { d = k; best = n }
  }
  const want = best >= 0 && d < FAR ? tunes[best] : ''
  duck.k = open >= 0 ? DUCK : 1
  if (!want) {
    if (player && ready && loaded) { player.pauseVideo(); loaded = '' }
    return
  }
  if (!player) return make(want)
  if (!ready) return
  if (want !== loaded) { player.loadVideoById({ videoId: want }); loaded = want; applied = -1 }
  const v = Math.round((open >= 0 ? LOUD : QUIET * Math.min(1, Math.max(0, 1 - (d - NEAR) / (FAR - NEAR)))) * (s.volume / 100))
  if (v === applied) return
  applied = v
  // iOS ignores the volume, so there it only plays with the stall open
  if (isIOS) { if (open >= 0) player.unMute(); else player.mute(); return }
  player.unMute()
  player.setVolume(v)
  player.playVideo()
}
