import { PROJECTOR, type Speaker, groundAt, plantedId, plantedKind } from '@winter-fest/shared'
import * as THREE from 'three'
import { CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js'
import { ears } from '../lib/audio.ts'
import { filming } from '../lib/filming.ts'
import { me, serverNow } from '../lib/runtime.ts'
import { myTag, speakerAt, useSpeakers } from '../lib/speakers.ts'
import { film, hold, isIOS, jumps } from '../lib/stallMusic.ts'
import type { PlayerNow } from '../lib/speakerCheck.ts'
import { get, toast } from '../lib/store.ts'
import { type YTPlayer, backToStage, cssScene, faceVideo, frameHome, isFacing, loadApi } from './MainScreen.tsx'

/**
 * The player of the projector closest to you. Its iframe lies in the CSS layer behind the canvas, like the stage's, and
 * scene/Projectors.tsx makes the canvas see-through in front of it. Only one runs: other projectors show a picture of
 * their video. It starts silent, which every browser allows, and gets its sound from stallMusic.ts, through the
 * speaker standing beside it.
 */

/** Pixels across. Sharp enough for the size it has in the world, and lighter than the stage. */
const PX = 960
/** Plays when you are this close (m), and until you are a bit further away. */
const SEE = 38
const LEAVE = 44
/** Another projector has to be this much closer to take over. */
const TAKE_OVER = 0.75
/** How far off (s) from everybody else it may be before it jumps, and how often it may jump (ms). An ad puts it behind. */
const DRIFT = 3
const SEEK_MS = 9000
/** A browser that refuses the sound shows it within this long. */
const REFUSED_MS = 2000

/** What is on now, and whether its video can be seen yet. */
export const shown = { id: null as string | null, ok: false }
/** Songs YouTube would not play here, by `id:song`. */
export const failed = new Set<string>()
export const keyOf = (p: Speaker) => `${p.id}:${p.song?.id}`

let frame: HTMLIFrameElement | null = null
let object: CSS3DObject | null = null
let player: YTPlayer | null = null
let loaded = ''
let loadedAt = 0
let soughtAt = 0
let applied = -1
const jump = jumps()
let unmutedAt = 0
/** The browser wants a tap before this player may be heard. */
let refused = false
/** Stopped on purpose. */
let resting = true

const mid = new THREE.Vector3()
/** The middle of the picture in the air, as seen from `x`: see speakerAt. It hangs clear of rising ground. */
export function screenOf(p: Speaker, x: number, out = mid): THREE.Vector3 {
  const [px, py, pz] = speakerAt(p, x)
  const sx = px + Math.sin(p.ry) * PROJECTOR.ahead
  const sz = pz + Math.cos(p.ry) * PROJECTOR.ahead
  return out.set(sx, Math.max(py, groundAt(sx, sz, py + 0.5)) + (p.up ?? PROJECTOR.up) + (PROJECTOR.h * (p.size ?? 1)) / 2, sz)
}
/** How far into its video it is, in seconds. */
const into = (p: Speaker) => Math.max(0, (p.held ?? serverNow() - p.at) / 1000)

function make(p: Speaker) {
  const home = frameHome()
  if (frame || !home) return
  loaded = keyOf(p)
  loadedAt = soughtAt = Date.now()
  frame = document.createElement('iframe')
  frame.width = String(PX)
  frame.height = String((PX * PROJECTOR.h) / PROJECTOR.w)
  frame.allow = 'autoplay; encrypted-media; picture-in-picture'
  frame.referrerPolicy = 'strict-origin-when-cross-origin'
  frame.title = 'Projector'
  frame.tabIndex = -1
  frame.style.border = '0'
  frame.style.visibility = 'hidden'
  frame.src = `https://www.youtube.com/embed/${p.song!.vid}?enablejsapi=1&autoplay=1&mute=1&playsinline=1&controls=0&rel=0&iv_load_policy=3&disablekb=1&start=${Math.floor(into(p))}&origin=${encodeURIComponent(location.origin)}`
  object = new CSS3DObject(frame)
  cssScene.add(object)
  // In its place from the start: an iframe that moves in the page loads again
  home.append(frame)
  loadApi().then((YT) => {
    new YT.Player(frame!, {
      events: {
        onReady: (e) => {
          player = e.target
          player.mute()
          player.playVideo()
          loadedAt = Date.now()
        },
        onStateChange: ({ data }) => {
          if (data === 1) {
            shown.ok = true
            if (isFacing(player) && !player!.isMuted()) { refused = false; setTimeout(backToStage, 400) }
          } else if (data === 2 && !resting && Date.now() - unmutedAt < REFUSED_MS && !isFacing(player)) refuse()
        },
        onError: () => {
          failed.add(loaded)
          shown.ok = false
          if (shown.id === plantedId('projector', myTag())) toast('YouTube does not let that video play here. Pick another one.')
        },
      },
    })
  }, () => { failed.add(loaded) })
}
/** How the video of the projector I hear is doing, null while it has no player yet. */
export function filmNow(): PlayerNow | null {
  const p = film.id && useSpeakers.getState().list.find((x) => x.id === film.id)
  // One that does not play here makes way for another projector
  if (p && failed.has(keyOf(p))) return { state: -1, muted: true, since: loadedAt, error: 1 }
  return p && player && loaded === keyOf(p) ? { state: player.getPlayerState(), muted: player.isMuted(), since: loadedAt, error: 0 } : null
}
/** Goes on without sound until a tap. */
function refuse() {
  refused = true
  player!.mute()
  player!.playVideo()
}

/** Call this inside a tap: most browsers let the sound through then. Safari may want the tap on YouTube's own player, so that comes up flat. */
export function unlockFilm() {
  if (!player || !frame) return
  refused = false
  unmutedAt = Date.now()
  player.unMute()
  player.playVideo()
  setTimeout(() => { if (player && (player.isMuted() || player.getPlayerState() === 2) && !resting) faceVideo(frame, player, 'sound') }, 1500)
}

/** The projector to show: the closest one that is on, but not back and forth between two. */
function closest(): Speaker | null {
  let best: Speaker | null = null
  let near = SEE
  let now: Speaker | null = null
  let nowAt = LEAVE
  for (const p of useSpeakers.getState().list) {
    if (plantedKind(p.id) !== 'projector' || !p.song || into(p) > p.song.secs + 5 || failed.has(keyOf(p))) continue
    const d = screenOf(p, me.pos.x).distanceTo(me.pos)
    if (p.id === shown.id && d < LEAVE) { now = p; nowAt = d }
    if (d < near) { best = p; near = d }
  }
  return now && near > nowAt * TAKE_OVER ? now : best
}

/** A few times a second: which video, how far into it, and how loud. */
export function stepProjector() {
  if (filming.on || isFacing(player)) return
  const p = get().phase === 'play' ? closest() : null
  if (p?.id !== shown.id) { shown.id = p?.id ?? null; shown.ok = false }
  if (!p) {
    if (player && !resting) player.pauseVideo()
    resting = true
    loaded = ''
    if (film.id) hold(false)
    return
  }
  if (!frame) return make(p)
  if (!player) return
  const at = into(p)
  const now = Date.now()
  if (keyOf(p) !== loaded) {
    loaded = keyOf(p)
    loadedAt = soughtAt = now
    applied = -1
    shown.ok = false
    player.loadVideoById({ videoId: p.song!.vid, startSeconds: at })
  }
  const state = player.getPlayerState()
  resting = p.held !== undefined
  const jumped = jump.due(loaded, at, resting) && (state === 1 || state === 2 || state === 3)
  if (jumped || (now - soughtAt > (resting ? 1500 : SEEK_MS) && (state === 1 || state === 2) && Math.abs(player.getCurrentTime() - at) > DRIFT)) {
    if (jumped) jump.done()
    soughtAt = now
    player.seekTo(at, true)
  }
  // Held: it runs until there is a picture to stand still
  if (resting) { if (state === 1 && shown.ok) player.pauseVideo() }
  else if (state === 2 || (state === 5 && now - loadedAt > 1500)) player.playVideo()

  const mine = film.id === p.id
  const v = mine ? Math.round(film.v * (get().volume / 100) * ears.k) : 0
  // iOS ignores the volume, so there it is on close by and off further away
  const loud = isIOS ? v > 8 : v > 0
  if (mine) hold(refused && loud)
  if (!loud) {
    if (isIOS && applied > 0) player.mute()
    if (applied > 0) player.setVolume(0)
    applied = 0
    return
  }
  if (refused || !shown.ok) return
  if (player.isMuted()) {
    if (unmutedAt && now - unmutedAt < REFUSED_MS) return
    // Asked for a moment ago and still silent
    if (applied > 0 && unmutedAt) return refuse()
    unmutedAt = now
    player.unMute()
    applied = -1
  }
  if (v === applied) return
  applied = v
  player.setVolume(v)
}

/** Puts the video where the picture hangs, or out of sight. Every frame, by the one who draws that picture. */
export function hangVideo(at: THREE.Object3D | null) {
  if (!frame || !object || isFacing(player)) return
  frame.style.visibility = at ? 'visible' : 'hidden'
  if (at) { object.position.copy(at.position); object.quaternion.copy(at.quaternion); object.scale.setScalar((at.scale.x * PROJECTOR.w) / PX) }
}
