import { useFrame, useThree } from '@react-three/fiber'
import { CHANNEL, MAIN_SCREEN, STAGE, liveAt, showNow, stageNow, streamGain } from '@winter-fest/shared'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { CSS3DObject, CSS3DRenderer } from 'three/addons/renderers/CSS3DRenderer.js'
import { capture, detail, me, serverNow } from '../lib/runtime.ts'
import { wild } from '../lib/wild.ts'
import { ears, otbStageMusic } from '../lib/audio.ts'
import { duck } from '../lib/stallMusic.ts'
import { otbShow } from '../lib/otb.ts'
import { OTB_SPOTS } from './otbSpots.ts'
import { drone } from '../lib/drone.ts'
import { filming } from '../lib/filming.ts'
import { FPS } from '../lib/video.ts'
import { GFX, lower } from '../lib/gfx.ts'
import { get, set, toast, useStore } from '../lib/store.ts'
import { FAR_LAYER } from './Cull.tsx'
import { feed, updateFeed } from './feed.ts'
import { FONT, makeCanvas } from './prims.tsx'
import { area, look, lookOwn } from './Areas.tsx'
import { closeCrisp, openCrisp } from './crisp.ts'
import { droneView } from './droneCam.ts'
import { drawView, real } from './Real.tsx'
import { lensFrame, portraitOn, softness } from './portraitLens.ts'

/**
 * The YouTube iframe is a real DOM element drawn by CSS3DRenderer *behind* the WebGL canvas.
 * On the stage sits a "hole": a plane that writes fully transparent pixels, so the video shows
 * through it while anything nearer to the camera still covers it.
 */
const PX = 1280
export const cssScene = new THREE.Scene()
const holeMat = new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0, blending: THREE.NoBlending, fog: false, toneMapped: false })
/** On the screen when the stream is down. */
const cardMat = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false })
/** On the screen in snaps and on the stage cam, where the video itself cannot be drawn. */
const stillMat = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false })
let hole: THREE.Mesh | null = null

/**
 * When nothing is live, OTB's show takes over the big screen: the video is muted and covered, and the
 * screen cuts between cameras on the five of them. With a live stream on, the stream stays.
 */
const otbTv = { target: new THREE.WebGLRenderTarget(800, 450, { samples: 0 }), camera: new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 140), last: 0 }
otbTv.camera.layers.enable(FAR_LAYER)
const otbMat = new THREE.MeshBasicMaterial({ map: otbTv.target.texture, toneMapped: false, fog: false })
export function otbOnScreen(now = serverNow()) {
  const s = get()
  return !s.otbPaused && !s.stage?.live && !s.stream && !showNow(s.shows, now, SHOW_EARLY) && otbShow(now).live
}
const SHOT = 4200
/** A scheduled video is loaded this long before its time. */
const SHOW_EARLY = 1500
const at = new THREE.Vector3()
/** Points the show's camera: a wide shot, then close-ups of each member in turn between sweeps, a side angle and one from above. */
function aimOtb(now: number) {
  const { start } = otbShow(now)
  const e = Math.max(0, now - start)
  const k = Math.floor(e / SHOT)
  const u = (e % SHOT) / SHOT
  const c = otbTv.camera
  const top = STAGE.h
  if (k % 2 === 1) {
    // Close-up, one member after another, easing in
    const m = OTB_SPOTS[Math.floor(k / 2) % OTB_SPOTS.length]
    const side = (Math.floor(k / 2) % 2 ? 1 : -1) * (0.5 - u * 0.3)
    c.fov = 30
    c.position.set(m.x + side, top + 1.55, m.z + 3.4 - u * 0.6)
    at.set(m.x, top + 1.25, m.z)
  } else {
    const kind = (k / 2) % 4
    c.fov = 40
    if (kind === 0) { c.position.set(0, top + 2.4, 15 - u * 3.5); at.set(0, top + 1, 2.8) }
    else if (kind === 1) { c.position.set(-7 + u * 14, top + 0.4, 7.5); at.set(0, top + 1.3, 2.8) }
    else if (kind === 2) { c.position.set(9.5, top + 1.6, 6 - u * 3); at.set(0, top + 1, 2.8) }
    else { c.position.set(Math.sin(u * 1.2 - 0.6) * 6, top + 9.5, 10); at.set(0, top + 0.8, 2.8) }
  }
  c.updateProjectionMatrix()
  c.lookAt(at)
}

export interface YTPlayer {
  playVideo(): void
  unMute(): void
  mute(): void
  isMuted(): boolean
  getVolume(): number
  setVolume(n: number): void
  getVideoUrl(): string
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number
  seekTo(s: number, ahead: boolean): void
  pauseVideo(): void
  loadVideoById(o: { videoId: string; startSeconds?: number }): void
  loadPlaylist(o: { list: string; listType: 'playlist'; index?: number; startSeconds?: number }): void
  destroy(): void
}
interface YTApi {
  Player: new (el: HTMLElement, o: { events: { onReady: (e: { target: YTPlayer }) => void; onStateChange: (e: { data: number }) => void; onError: (e: { data: number }) => void } }) => YTPlayer
}
declare global {
  interface Window { YT?: YTApi; onYouTubeIframeAPIReady?: () => void }
}
let api: Promise<YTApi> | null = null
export const loadApi = () =>
  (api ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT)
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!)
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.onerror = () => { api = null; reject(new Error('YouTube API blocked')) }
    document.head.append(s)
  }))

/** How soon a live stream that failed is tried again, and how long it may stall before it is reloaded. */
const LIVE_RETRY_MS = 20_000
const LIVE_STUCK_MS = 8000
const VIDEO_STUCK_MS = 20_000
/** Seconds behind the live edge before the player jumps back to it. */
const LIVE_BEHIND_S = 40

/** iOS ignores setVolume on web video, so there the stream is simply muted once you are far away. */
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
let player: YTPlayer | null = null
let applied = -1
/** When sound was last switched on, to tell a browser's refusal from a normal pause. */
let unmutedAt = 0
/** True while the stream is muted on purpose: on iOS, far from the stage, or during OTB's show. */
let quietOnPurpose = false
/**
 * For Settings: 'on' when the stage stream plays with sound allowed (it may still be quiet because
 * you are far away), 'blocked' when the browser holds the sound back until a tap, 'off' when nothing plays.
 */
export function stageSound(): 'on' | 'blocked' | 'off' {
  if (get().needsTap) return 'blocked'
  const state = player?.getPlayerState?.()
  if (!player || (state !== 1 && state !== 3)) return 'off'
  return player.isMuted() && !quietOnPurpose ? 'blocked' : 'on'
}
/** For tests and the console. */
export const streamSound = () => (player ? { muted: player.isMuted(), volume: player.getVolume(), state: player.getPlayerState() } : null)

/**
 * The CSS layer and its renderer last the whole visit (App keeps the layer up from the first page), so
 * the stage player made on the first page never moves: an iframe that moves in the page loads again.
 */
let css: CSS3DRenderer | null = null
export function cssLayer(el: HTMLDivElement | null) {
  if (el && !css) css = new CSS3DRenderer({ element: el })
}

/**
 * One stage player for the whole visit. Browsers let a page start sound only from a tap, and Safari
 * (iPhone, iPad and Mac) and Firefox count that tap only for a player that already exists and is told to
 * play during it. So the player is made on the first page, the Enter tap turns its sound on, and from
 * then on every programme loads into that same player instead of a new one, keeping the sound allowed.
 */
const show = {
  frame: null as HTMLIFrameElement | null,
  /** What the player holds: a video id, '' for the channel's uploads, null while it is still the first page's. */
  loaded: null as string | null,
  /** What the screen wants, kept until the player is ready. */
  want: null as null | { id: string | null; at: number | null },
  /** The programme on now, which the player's events report to. */
  on: null as null | { play(): void; ended(): void; error(code: number): void },
}
const uploads = () => `UU${CHANNEL.id.slice(2)}`

/** Puts the stage player in the page, quietly, so the Enter tap can turn its sound on. */
export function prepareStream() {
  if (show.frame || !css) return
  const frame = document.createElement('iframe')
  show.frame = frame
  frame.width = String(PX)
  frame.height = String((PX * MAIN_SCREEN.h) / MAIN_SCREEN.w)
  frame.allow = 'autoplay; encrypted-media; picture-in-picture'
  frame.referrerPolicy = 'strict-origin-when-cross-origin'
  frame.title = 'Live stream'
  frame.tabIndex = -1
  frame.style.border = '0'
  // Before the server says what is on, the channel's own uploads wait, cued, until Enter
  frame.src = `https://www.youtube.com/embed/videoseries?list=${uploads()}&enablejsapi=1&playsinline=1&controls=0&rel=0&iv_load_policy=3&disablekb=1&origin=${encodeURIComponent(location.origin)}`
  const obj = new CSS3DObject(frame)
  obj.position.set(0, MAIN_SCREEN.y, MAIN_SCREEN.z + 0.02)
  obj.scale.setScalar(MAIN_SCREEN.w / PX)
  cssScene.add(obj)
  // Where the renderer would put it on its first frame, so it loads now and never has to move
  css.domElement.firstElementChild?.firstElementChild?.append(frame)
  loadApi().then((YT) => {
    new YT.Player(frame, {
      events: {
        onReady: (e) => {
          player = e.target
          // Quiet until a tap; the Enter tap turns the sound on
          player.mute()
          // Entered before the player was ready: try anyway, and a tap fixes it if the browser says no
          if (get().phase === 'play') {
            if (show.want) load(show.want.id, show.want.at)
            else player.playVideo()
          }
        },
        // It starts muted unless the Enter tap already turned the sound on, and is unmuted once it runs.
        // A browser that refuses the sound pauses the video: go back to muted, and the next tap anywhere fixes it.
        onStateChange: ({ data }) => {
          if (data === 1) {
            set({ streamState: 'playing' })
            if (isFacing(player) && !player?.isMuted()) setTimeout(backToStage, 400)
            show.on?.play()
            if (!player?.isMuted() || Date.now() - unmutedAt < 2500) return
            unmutedAt = Date.now()
            applied = -1
            player?.unMute()
          } else if (data === 0) show.on?.ended()
          else if (data === 2 && Date.now() - unmutedAt < 2500 && !facing) {
            quietOnPurpose = false
            player?.mute()
            player?.playVideo()
            set({ needsTap: true })
          }
        },
        onError: (e) => show.on?.error(e.data),
      },
    })
  }, (why) => { console.warn('Stream unavailable', why); set({ streamState: 'error' }) })
}

/** Loads a programme into the stage player, or keeps it for when the player is ready. */
function load(id: string | null, at: number | null) {
  show.want = { id, at }
  if (!player) return
  const start = at ?? 0
  if (id) player.loadVideoById({ videoId: id, startSeconds: start })
  else if (show.loaded !== null || start) player.loadPlaylist({ list: uploads(), listType: 'playlist', index: 0, startSeconds: start })
  else {
    // The uploads the Enter tap started: already the right thing
    player.playVideo()
    if (player.getPlayerState() === 1) set({ streamState: 'playing' })
  }
  show.loaded = id ?? ''
}

/**
 * Called from a tap, which is what browsers want before sound: Enter on the first page, the
 * "Turn on stage sound" button, and any tap while the sound is still blocked. The player is told to
 * play during the tap itself, as Safari only passes the tap on to the video that way.
 */
export function unlockStream(quiet = false) {
  unmutedAt = Date.now()
  quietOnPurpose = false
  player?.unMute()
  player?.playVideo()
  applied = -1
  set({ needsTap: false })
  if (!quiet && streamGain(me.pos.x, me.pos.z) < 0.2) toast('Sound is on. Walk up to the stage to hear it.')
}

/** Sound on, with the stream running (quiet only on purpose, far away on iOS), and no tap pending. */
const soundOn = () => !!player && !get().needsTap && player.getPlayerState() === 1 && (!player.isMuted() || quietOnPurpose)

/**
 * The buttons that turn the stage sound on. Chrome and Edge take the tap from our page, but Safari
 * (all iPhone browsers) and Firefox may only let a tap *inside* YouTube's own player start sound. So if
 * the sound is still off a moment later, the video comes up flat in front of everything, paused and
 * unmuted, and the player taps it: that tap is YouTube's own, which every browser accepts.
 */
export function turnOnStageSound() {
  unlockStream()
  setTimeout(() => { if (!soundOn()) faceVideo() }, 1500)
}

const stagePlayer = () => player
type Saved = [el: HTMLElement, was: string, of: 'transform' | 'visibility'][]
/** While set, a video is shown flat for a tap instead of in the world. */
let facing: null | { player: YTPlayer; saved: Saved; box: HTMLDivElement; done: ReturnType<typeof setTimeout> } = null
/** The frames in the layer sit in here. */
export const frameHome = () => css?.domElement.firstElementChild?.firstElementChild ?? null
export const isFacing = (p: YTPlayer | null) => facing !== null && facing.player === p
/** Shows a player of the CSS layer flat, the stage's unless another is named. */
export function faceVideo(frame = show.frame, player: YTPlayer | null = stagePlayer(), what = 'stage sound') {
  const host = css?.domElement
  const view = host?.firstElementChild as HTMLElement | null | undefined
  const cam = view?.firstElementChild as HTMLElement | null | undefined
  if (facing || !frame || !host || !view || !cam || !player || (frame === show.frame && get().streamState === 'error')) return
  set({ phone: null, needsTap: false })
  // Paused with the sound on, so the tap on YouTube's play button starts it with sound
  if (frame === show.frame) quietOnPurpose = false
  player.unMute()
  player.pauseVideo()
  // The renderer's own transforms come back exactly as they were, or its cache would keep the flat ones
  const saved: Saved = [[view, view.style.transform, 'transform'], [cam, cam.style.transform, 'transform'], [frame, frame.style.transform, 'transform']]
  // Any other video in the layer stays out of sight meanwhile
  for (const f of cam.querySelectorAll('iframe')) { saved.push([f, f.style.visibility, 'visibility']); f.style.visibility = 'hidden' }
  const W = host.clientWidth
  const H = host.clientHeight
  const k = Math.min((W * 0.92) / Number(frame.width), (H * 0.62) / Number(frame.height))
  view.style.transform = 'none'
  cam.style.transform = 'none'
  frame.style.transform = `translate(${W / 2}px, ${H / 2}px) translate(-50%, -50%) scale(${k})`
  frame.style.visibility = 'visible'
  host.classList.add('facing')
  const box = document.createElement('div')
  box.className = 'sound-tap'
  const p = document.createElement('p')
  p.textContent = `Tap the video to turn on the ${what}`
  const no = document.createElement('button')
  no.className = 'btn'
  no.textContent = 'Not now'
  no.addEventListener('click', () => backToStage())
  box.append(p, no)
  host.append(box)
  facing = { player, saved, box, done: setTimeout(() => backToStage(), 45_000) }
}
/** Puts the video back on the stage, playing. */
export function backToStage() {
  if (!facing) return
  const { player: shown, saved, box, done } = facing
  facing = null
  clearTimeout(done)
  for (const [el, v, k] of saved) el.style[k] = v
  box.remove()
  css?.domElement.classList.remove('facing')
  shown.playVideo()
  if (shown !== player) return
  applied = -1
  if (streamGain(me.pos.x, me.pos.z) < 0.2) toast('Sound is on. Walk up to the stage to hear it.')
}

const STILL_W = 1280
const STILL_H = 720
/** How often the live picture is fetched again: often while a camera is out, else now and then. */
const LIVE_STILL_REFRESH_MS = 30_000
const LIVE_STILL_CAMERA_MS = 10_000
const still: { key: string; cv: ReturnType<typeof makeCanvas> | null } = { key: '', cv: null }
export const picture = (url: string) => new Promise<HTMLImageElement | null>((done) => {
  const i = new Image()
  i.crossOrigin = 'anonymous'
  // A missing picture still arrives, as a tiny gray one
  i.onload = () => done(i.naturalWidth > 120 ? i : null)
  i.onerror = () => done(null)
  i.src = url
})
/**
 * A browser never lets a page copy pixels out of a YouTube player, so photos get the nearest picture
 * YouTube publishes: a frame from a quarter, half or three quarters into the video, else its cover.
 */
async function refreshStill() {
  const id = player?.getVideoUrl?.()?.match(/[?&]v=([\w-]{11})/)?.[1]
  if (id) await stillOf(id, ((player!.getCurrentTime() || 0) / (player!.getDuration() || 1)))
}
/** `far` is how far into the video it is, 0 to 1. */
async function stillOf(id: string, far: number) {
  const live = get().stage?.live?.id === id || get().shows.some((s) => s.live && s.vid === id)
  const part = Math.min(3, Math.max(1, Math.round(far * 4)))
  const s = get()
  const every = s.phone === 'camera' || s.phone === 'booth' ? LIVE_STILL_CAMERA_MS : LIVE_STILL_REFRESH_MS
  const bucket = Math.floor(Date.now() / every)
  const key = live ? `${id}/live/${bucket}` : `${id}/${part}`
  if (key === still.key) return
  const sameVideo = still.key.startsWith(`${id}/`)
  still.key = key
  const at = `https://i.ytimg.com/vi/${id}/`
  let img: HTMLImageElement | null
  if (live) {
    // Our server fetches YouTube's newest live frame, so the page is allowed to draw it
    img = (await picture(`/api/still?v=${id}&k=${bucket}`)) ?? (await picture(`${at}maxresdefault_live.jpg?refresh=${bucket}`))
    if (!img && !sameVideo) img = (await picture(`${at}maxresdefault.jpg`)) ?? (await picture(`${at}hq720.jpg`)) ?? (await picture(`${at}hqdefault.jpg`))
  } else {
    img = (await picture(`${at}maxres${part}.jpg`)) ?? null
    if (!img && !sameVideo) img = (await picture(`${at}hq720.jpg`)) ?? (await picture(`${at}hqdefault.jpg`))
  }
  if (!img || still.key !== key) return
  still.cv ??= makeCanvas(STILL_W, STILL_H, false, true)
  // Fills the screen, cutting the black bars off the older 4:3 pictures
  const k = Math.max(STILL_W / img.naturalWidth, STILL_H / img.naturalHeight)
  const w = img.naturalWidth * k
  const h = img.naturalHeight * k
  still.cv.g.drawImage(img, (STILL_W - w) / 2, (STILL_H - h) / 2, w, h)
  still.cv.tex.needsUpdate = true
  stillMat.map = still.cv.tex
  stillMat.needsUpdate = true
}

/** A scheduled video, else an admin's pick, else a request, else whatever the channel has on now. Checked every second, as recorded videos take turns. */
function useProgramme(broken: string[]) {
  const pick = useStore((s) => s.stream)
  const music = useStore((s) => s.music.now)
  const shows = useStore((s) => s.shows)
  const stage = useStore((s) => s.stage)
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  const t = serverNow()
  // One that cannot be shown here leaves the screen to the regular show
  const show = showNow(shows, t, SHOW_EARLY)
  if (show && !broken.includes(show.vid)) return { id: show.vid, live: show.live, req: false, show: true, ...(!show.live && { from: show.at }) }
  // Picked by an admin or paid for by a player: the badge says Requested, not Live
  if (pick) return { id: pick, live: true, req: true }
  if (music && t >= music.at - 1500 && t < music.until) return { id: music.vid, live: false, req: true, from: music.at }
  const now = stageNow(stage, t, broken)
  return now && { id: now.id, live: now.at === null, req: false }
}

export function MainScreen() {
  const [broken, setBroken] = useState<string[]>([])
  const [retry, setRetry] = useState(0)
  const fails = useRef({ id: null as string | null, n: 0, at: 0 })
  const on = useProgramme(broken)
  const onAir = useStore((s) => !!s.stage?.live)
  // A new stream is a new chance for videos that failed
  useEffect(() => setBroken([]), [onAir])
  const down = useStore((s) => s.streamState !== 'playing')
  const id = on?.id ?? null
  const live = on?.live ?? true
  const req = on?.req ?? false
  const special = on !== null && 'show' in on
  /** When a player's request or a scheduled video started, so everyone is at the same point in it. */
  const from = on && 'from' in on ? on.from : undefined
  const ref = useRef<THREE.Mesh>(null!)

  useEffect(() => {
    hole = ref.current
    cardMat.map = liveCard()
    stillMat.map ??= cardMat.map
    cardMat.needsUpdate = stillMat.needsUpdate = true
    const t = setInterval(() => { if (get().streamState === 'playing') void refreshStill() }, 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    // A film has the picture instead of the player, whose video cannot be filmed
    if (filming.on) {
      set({ streamState: id ? 'playing' : 'error', needsTap: false })
      if (id) void stillOf(id, 0.5)
      return
    }
    set({ streamState: 'loading', needsTap: false })
    // A live stream starts near the live edge, so people who join late do not watch from the start
    const began = get().shows.find((s) => s.live && s.vid === id)?.began
    const at = from !== undefined ? Math.max(0, Math.floor((serverNow() - from) / 1000)) || null : live ? (get().stage?.live?.id === id ? liveAt(get().stage, serverNow()) : began ? Math.max(0, Math.floor((serverNow() - began) / 1000)) : null) : stageNow(get().stage, serverNow(), broken)?.at
    let gone = false
    const fail = (why: unknown) => { if (gone) return; console.warn("Stream unavailable", id, why); set({ streamState: 'error' }) }
    /** 5 is a hiccup in YouTube's player, so try again, then rest the video for a minute. Other codes mean it cannot be shown here. */
    const trouble = (code: number) => {
      if (gone) return
      fail(code)
      const f = fails.current
      if (f.id !== id || Date.now() - f.at > 60_000) Object.assign(f, { id, n: 0 })
      f.at = Date.now()
      if (code === 5 && f.n++ < 3) return void setTimeout(() => { if (!gone) setRetry((n) => n + 1) }, 2000)
      if (!id) return
      setBroken((b) => [...b, id])
      // A live stream that drops out usually comes back, so it is tried again soon. A recorded video
      // that hiccuped gets a minute off; one that cannot be embedded stays out.
      if (live || code === 5) setTimeout(() => setBroken((b) => b.filter((x) => x !== id)), live ? LIVE_RETRY_MS : 60_000)
    }
    show.on = {
      play: () => {},
      ended: () => {
        // A request plays once; the screen goes back to the regular show when its time is up
        if (from !== undefined || !(get().stream || !live)) return
        // The same video again: from the top, or wherever the shared clock is
        player?.seekTo((get().stream ? 0 : stageNow(get().stage, serverNow(), broken)?.at) ?? 0, true)
        player?.playVideo()
      },
      error: trouble,
    }
    load(id, at || null)
    // Some phones hold even muted video back until a tap
    const slow = setTimeout(() => { if (!gone && get().streamState === 'loading') set({ needsTap: true }) }, 9000)
    /**
     * Keeps an eye on the player the whole time, as YouTube does not always say when a stream stalls.
     * A live stream that has ended, errored or buffered for a while is loaded again, which lands it back
     * on the live edge, and one that fell behind after a stall skips ahead to live.
     */
    let stuckSince = 0
    /** The length the player last reported, to tell a live edge from a placeholder. */
    let edgeAt = 0
    const watch = setInterval(() => {
      if (gone || !player?.getPlayerState || get().needsTap || facing) { stuckSince = 0; return }
      const state = player.getPlayerState()
      const ok = state === 1 || (state === 2 && !live)
      if (ok) {
        stuckSince = 0
        // Only a real live stream has an edge to catch up with; an admin's pick may be a recorded video
        // A player that loaded a live stream into itself can report a fixed placeholder length (3600) that
        // is not the live edge, and seeking to it every check made the stream stutter. Only a length
        // that keeps growing, as a real live edge does, is trusted.
        const dur = player.getDuration()
        const growing = edgeAt > 0 && dur > edgeAt
        edgeAt = dur
        if (growing && live && (get().stage?.live?.id === id || get().shows.some((s) => s.live && s.vid === id)) && get().streamState === 'playing') {
          const behind = dur - player.getCurrentTime()
          if (behind > LIVE_BEHIND_S) player.seekTo(dur, true)
        }
        return
      }
      stuckSince ||= Date.now()
      // Ended is final for a live stream; buffering may sort itself out, so it gets longer
      const wait = live ? (state === 0 ? 2000 : LIVE_STUCK_MS) : VIDEO_STUCK_MS
      if (Date.now() - stuckSince < wait) return
      console.warn('Stream stalled, loading it again', id, state)
      stuckSince = 0
      setRetry((n) => n + 1)
    }, 2000)
    return () => {
      gone = true
      clearInterval(watch)
      clearTimeout(slow)
      show.on = null
    }
  }, [id, live, onAir, retry, from])

  // While the sound is blocked, the next tap or key anywhere turns it on. Only events every browser
  // counts as a tap for sound: Safari ignores pointerdown and touchstart.
  useEffect(() => {
    // The sound buttons do their own unlocking, with the flat video to fall back on
    const tap = (e: Event) => { if (get().needsTap && !(e.target as Element | null)?.closest?.('[data-sound]')) unlockStream(true) }
    const kinds = ['pointerup', 'touchend', 'click', 'keydown'] as const
    kinds.forEach((k) => window.addEventListener(k, tap, true))
    return () => kinds.forEach((k) => window.removeEventListener(k, tap, true))
  }, [])

  const acc = useRef(0)
  useFrame(({ camera }, dt) => {
    // From behind, CSS would show the video mirrored through the wall
    const el = cssScene.children[0] as CSS3DObject | undefined
    const now = serverNow()
    const tv = otbOnScreen(now)
    const want = tv ? otbMat : down ? cardMat : holeMat
    if (ref.current.material !== want) ref.current.material = want
    if (el && !facing) el.element.style.visibility = camera.position.z > MAIN_SCREEN.z + 0.2 && !tv ? 'visible' : 'hidden'
    acc.current += dt
    if (acc.current < 0.2) return
    acc.current = 0
    otbStageMusic(tv ? otbShow(now).start : null, now, streamGain(me.pos.x, me.pos.z))
    // The flat video keeps its sound while it waits for the tap
    if (!player?.setVolume || facing) return
    const gain = tv ? 0 : streamGain(me.pos.x, me.pos.z) * (get().volume / 100) * (get().stageVolume / 100) * ears.k * duck.k
    const v = Math.round(gain * 100)
    if (v === applied) return
    if (isIOS) {
      const was = applied > 12
      if (applied < 0 || was !== v > 12) {
        if (v > 12) {
          unmutedAt = Date.now()
          quietOnPurpose = false
          player.unMute()
        } else {
          quietOnPurpose = true
          player.mute()
        }
      }
    } else player.setVolume(v)
    applied = v
  })

  return (
    <>
      <mesh ref={ref} position={[0, MAIN_SCREEN.y, MAIN_SCREEN.z + 0.05]} material={holeMat} renderOrder={-10}>
        <planeGeometry args={[MAIN_SCREEN.w, MAIN_SCREEN.h]} />
      </mesh>
      <ScreenBadge live={live} req={req} show={special} down={down} />
    </>
  )
}

/** A small strip across the top of the screen: red for the live stream, blue while recorded videos play, amber for a request, green for a scheduled video. */
function ScreenBadge({ live, req, show, down }: { live: boolean; req: boolean; show: boolean; down: boolean }) {
  const cv = useMemo(() => makeCanvas(512, 104), [])
  useEffect(() => {
    const { g } = cv
    g.clearRect(0, 0, 512, 104)
    g.fillStyle = '#10161fe6'
    g.beginPath()
    g.roundRect(0, 0, 512, 104, 28)
    g.fill()
    g.fillStyle = req ? '#ffb020' : live ? '#ff3b30' : show ? '#2fb58a' : '#3d8bff'
    g.beginPath()
    g.arc(64, 52, 26, 0, 7)
    g.fill()
    g.fillStyle = '#ffffff'
    g.font = `800 54px ${FONT}`
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.fillText(req ? 'REQUESTED' : live ? 'LIVE NOW' : show ? 'NOW SHOWING' : 'PLAYBACK', 110, 54, 380)
    cv.tex.needsUpdate = true
  }, [cv, live, req, show])
  useEffect(() => () => cv.tex.dispose(), [cv])
  return (
    <mesh visible={!down} position={[0, MAIN_SCREEN.y + MAIN_SCREEN.h / 2 - 0.75, MAIN_SCREEN.z + 0.12]}>
      <planeGeometry args={[4.6, 0.95]} />
      <meshBasicMaterial map={cv.tex} transparent toneMapped={false} fog={false} />
    </mesh>
  )
}

function liveCard() {
  const { g, tex } = makeCanvas(1024, 576)
  g.fillStyle = '#10243a'
  g.fillRect(0, 0, 1024, 576)
  g.fillStyle = '#1b3a58'
  for (let i = 0; i < 9; i++) g.fillRect(i * 128, 576 - 80 - ((i * 73) % 190), 90, 400)
  g.fillStyle = '#ffb84d'
  g.textAlign = 'center'
  g.font = `900 150px ${FONT}`
  g.fillText('Winter Fest', 512, 260)
  g.fillStyle = '#eef4f7'
  g.font = `600 46px ${FONT}`
  g.fillText('Live on the main stage', 512, 350)
  return tex
}

/** Other videos in the world join in here: true before a render that needs stills, false after it. */
export const stills = new Set<(on: boolean) => void>()
/** Run a render with a still where the video would be. */
function withStill(fn: () => void) {
  stills.forEach((s) => s(true))
  const m = hole?.material
  if (hole && m === holeMat) hole.material = stillMat
  fn()
  if (hole && m) hole.material = m
  stills.forEach((s) => s(false))
}

let softBy = 0
const ahead = new THREE.Vector3()
/** Portrait mode: the video lies behind the canvas, so the page itself has to make it soft. */
function softenVideo(camera: THREE.Camera, height: number) {
  const f = lensFrame()
  // About as soft as a disc of this size looks, in half pixels so it is not set anew all the time
  const d = camera.position.z - MAIN_SCREEN.z
  // Not while looking away from it, or from behind
  const by = facing || d < 0 || camera.getWorldDirection(ahead).z > 0.6 ? 0 : Math.round(softness(Math.max(1, d), (f.y1 - f.y0) * height) * 1.1) / 2
  if (by === softBy || !css) return
  softBy = by
  css.domElement.style.filter = by ? `blur(${by}px)` : ''
}

/** Output size of a photo, before it is shrunk for sending. */
const SHOT_W = 1080

/** Milliseconds between the pictures of a minimized drone: for a video, for its window, and for its window with Realistic or blur, which take a whole picture. */
const DRONE_EVERY = { video: 1000 / FPS - 5, window: 66, fine: 110 }
let filmed = 0
/** What a minimized drone sees, drawn on the canvas and copied from there into the video and the small window. */
function filmDrone(gl: THREE.WebGLRenderer, scene: THREE.Scene, width: number, height: number) {
  const { frame, mini } = capture
  if (!frame && !mini) return
  const whole = !!frame || real() || drone.soft
  const now = performance.now()
  if (now - filmed < (frame ? DRONE_EVERY.video : whole ? DRONE_EVERY.fine : DRONE_EVERY.window)) return
  filmed = now
  const src = gl.domElement
  // Only as many pixels as the window has, in the lower left corner
  const k = whole || !mini ? 1 : Math.min(1, mini.width / src.width)
  if (k < 1) gl.setViewport(0, 0, width * k, height * k)
  droneView(scene, width, height, (c) => withStill(() => drawView(gl, scene, c)))
  if (k < 1) gl.setViewport(0, 0, width, height)
  frame?.()
  mini?.getContext('2d', { alpha: false })!.drawImage(src, 0, src.height * (1 - k), src.width * k, src.height * k, 0, 0, mini.width, mini.height)
}

/** Owns the frame: stage cam feed, then the WebGL scene, then the CSS layer behind it. */
export function RenderLoop() {
  const { gl, scene, camera, size } = useThree()
  useEffect(() => css?.setSize(size.width, size.height), [size])
  useEffect(() => {
    capture.take = (r, byDrone = false) => {
      // Draw once at photo size, whatever the live resolution is
      const was = gl.getPixelRatio()
      // Always 1080 wide; the height follows the frame, so a square polaroid stays square
      const outH = Math.round((SHOT_W * r.height) / r.width)
      // Resizing the drawing buffer is the slow part, so only do it when the screen is well short of photo size
      const want = Math.min(3, SHOT_W / r.width)
      const bump = was < want * 0.8
      if (bump) gl.setPixelRatio(want)
      // Photos show the far things too, which Low leaves out of the live view
      const shoot = (c: THREE.Camera) => {
        c.layers.enable(FAR_LAYER)
        withStill(() => drawView(gl, scene, c, true))
        c.layers.disable(FAR_LAYER)
      }
      if (byDrone) droneView(scene, size.width, size.height, shoot)
      else shoot(camera)
      const src = gl.domElement
      const k = src.width / size.width
      const out = document.createElement('canvas')
      out.width = SHOT_W
      out.height = outH
      out.getContext('2d')!.drawImage(src, r.x * k, r.y * k, r.width * k, r.height * k, 0, 0, SHOT_W, outH)
      if (bump) gl.setPixelRatio(was)
      if (byDrone) lookOwn(scene, camera.position)
      if (bump || byDrone) drawView(gl, scene, camera)
      return out
    }
    return () => { capture.take = null }
  }, [gl, scene, camera, size])
  useFrame(() => {
    if (filming.over) return
    const now = serverNow()
    // From up on the hill the screens are only specks, so nothing is filmed for them
    const seen = wild(camera.position) < 0.9
    if (seen && area.fest && camera.position.z > MAIN_SCREEN.z && otbOnScreen(now) && performance.now() - otbTv.last > Math.min(150, Math.max(50, GFX[get().quality].feedMs * 0.5))) {
      otbTv.last = performance.now()
      aimOtb(now)
      // The screen must not show up in its own picture
      const m = hole?.material
      if (hole) hole.material = cardMat
      look(scene, otbTv.camera.position)
      gl.setRenderTarget(otbTv.target)
      gl.render(scene, otbTv.camera)
      gl.setRenderTarget(null)
      if (hole && m) hole.material = m
    }
    if (seen && updateFeed()) {
      withStill(() => {
        feed.hide.forEach((o) => { o.visible = false })
        // The stage cam sees you even while your own camera leaves you out, as in a phone photo
        const mine = me.obj
        const was = mine?.visible ?? false
        if (mine && feed.meShown) mine.visible = true
        look(scene, feed.camera.position)
        gl.setRenderTarget(feed.target)
        gl.render(scene, feed.camera)
        gl.setRenderTarget(null)
        if (mine) mine.visible = was
        feed.hide.forEach((o) => { o.visible = true })
      })
    }
    // Before your own view, which then takes the canvas back
    if (drone.mini) filmDrone(gl, scene, size.width, size.height)
    lookOwn(scene, camera.position)
    if (filming.on) withStill(() => drawView(gl, scene, camera))
    else {
      // Not while a video is filmed or portrait mode softens the picture: those need the names in it
      openCrisp(camera, size.width, size.height, GFX[get().quality].lite && (!capture.frame || drone.mini) && !portraitOn())
      drawView(gl, scene, camera)
      closeCrisp()
    }
    if (!drone.mini) capture.frame?.()
    softenVideo(camera, size.height)
    if (!facing) css?.render(cssScene, camera)
  }, 1)
  return null
}

/** Sharpness to try, best first. 1 is the quality setting's own limit. */
const STEPS = [1, 0.85, 0.72, 0.6, 0.5]
/** Watches the frame rate and trades sharpness for smoothness when a device cannot keep up. */
export function AutoResolution({ max, setDpr }: { max: number; setDpr: (dpr: number) => void }) {
  const t = useRef({ frames: 0, ms: 0, step: 0, good: 0, floor: STEPS.length - 1, before: 0, useless: 0, bad: -2, off: false })
  const top = Math.min(max, devicePixelRatio)
  useEffect(() => {
    Object.assign(t.current, { step: 0, good: 0, floor: STEPS.length - 1, useless: 0, bad: -2, off: false, frames: 0, ms: 0 })
    setDpr(top)
  }, [setDpr, top])
  useFrame((_, dt) => {
    const s = t.current
    // A long gap is a hidden tab or a loading hitch, not a slow device
    if (s.off || dt > 0.25) return
    s.frames++
    s.ms += dt * 1000
    if (s.ms < 1500) return
    const fps = (s.frames * 1000) / s.ms
    s.frames = s.ms = 0
    const go = (step: number) => {
      s.step = step
      s.before = fps
      setDpr(Math.max(Math.min(0.6, top * 0.6), top * STEPS[step]))
    }
    // Fewer pixels that bring no extra frames mean the limit is elsewhere, so give the sharpness back
    if (s.before) {
      s.useless = fps < s.before * 1.08 && fps < 52 ? s.useless + 1 : 0
      s.before = 0
      if (s.useless >= 2) {
        s.off = true
        // Portrait mode is the likely cause, and it ends when the camera is put away
        if (portraitOn()) return void (s.off = false, s.useless = 0)
        // The processor is what is busy, and full avatars are most of its work
        detail.share = 0.5
        const { level, quality } = get()
        // Picked by us and too much for this device: one level down. Realistic is never picked by us, only by the drone's switch
        if (level === 'auto' && quality !== 'low' && quality !== 'ultra') set({ quality: lower(quality) })
        return setDpr(top)
      }
    }
    if (fps < 52) {
      s.good = 0
      // Loading the scene is rough on any device, so one bad moment is not enough
      if (++s.bad >= 2 && s.step < STEPS.length - 1) {
        s.bad = 1
        s.floor = s.step
        go(s.step + 1)
      } else if (s.bad >= 4) {
        // Already as blurry as it goes and still slow: a lower level does more than fewer pixels
        const { level, quality } = get()
        if (level === 'auto' && quality !== 'low' && quality !== 'ultra' && !portraitOn()) set({ quality: lower(quality) })
      }
    } else s.bad = Math.min(s.bad, 0)
    if (fps > 57 && s.step > 0 && ++s.good > 12 && s.step - 1 > s.floor) {
      s.good = 0
      go(s.step - 1)
      s.before = 0
    }
  })
  return null
}
