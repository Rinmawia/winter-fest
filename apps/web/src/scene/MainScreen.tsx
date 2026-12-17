import { useFrame, useThree } from '@react-three/fiber'
import { DEFAULT_YOUTUBE_ID, MAIN_SCREEN, streamGain } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CSS3DObject, CSS3DRenderer } from 'three/addons/renderers/CSS3DRenderer.js'
import { capture, me } from '../lib/runtime.ts'
import { get, set, toast, useStore } from '../lib/store.ts'
import { feed, updateFeed } from './feed.ts'
import { FONT, makeCanvas } from './prims.tsx'

/**
 * The YouTube iframe is a real DOM element drawn by CSS3DRenderer *behind* the WebGL canvas.
 * On the stage sits a "hole": a plane that writes fully transparent pixels, so the video shows
 * through it while anything nearer to the camera still covers it.
 */
const PX = 1280
const cssScene = new THREE.Scene()
const holeMat = new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0, blending: THREE.NoBlending, fog: false, toneMapped: false })
/** Stands in wherever the video cannot be drawn: random cam, snaps, and when the stream is down. */
const cardMat = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false })
let hole: THREE.Mesh | null = null

interface YTPlayer {
  playVideo(): void
  unMute(): void
  mute(): void
  isMuted(): boolean
  getVolume(): number
  setVolume(n: number): void
  destroy(): void
}
interface YTApi {
  Player: new (el: HTMLElement, o: { events: { onReady: (e: { target: YTPlayer }) => void; onStateChange: (e: { data: number }) => void; onError: (e: { data: number }) => void } }) => YTPlayer
}
declare global {
  interface Window { YT?: YTApi; onYouTubeIframeAPIReady?: () => void }
}
let api: Promise<YTApi> | null = null
const loadApi = () =>
  (api ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT)
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!)
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.onerror = () => { api = null; reject(new Error('YouTube API blocked')) }
    document.head.append(s)
  }))

/** iOS ignores setVolume on web video, so there the stream is simply muted once you are far away. */
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
let player: YTPlayer | null = null
let applied = -1
/** When sound was last switched on, to tell a browser's refusal from a normal pause. */
let unmutedAt = 0
/** For tests and the console. */
export const streamSound = () => (player ? { muted: player.isMuted(), volume: player.getVolume() } : null)

/** Called from a tap, which is what browsers want before sound. */
export function unlockStream() {
  unmutedAt = Date.now()
  player?.unMute()
  player?.playVideo()
  applied = -1
  set({ needsTap: false })
  if (streamGain(me.pos.x, me.pos.z) < 0.2) toast('Sound is on. Walk up to the stage to hear it.')
}

export function MainScreen() {
  const override = useStore((s) => s.stream)
  const down = useStore((s) => s.streamState !== 'playing')
  const id = override ?? (import.meta.env.VITE_YOUTUBE_ID || DEFAULT_YOUTUBE_ID)
  const ref = useRef<THREE.Mesh>(null!)

  useEffect(() => {
    hole = ref.current
    cardMat.map = liveCard()
    cardMat.needsUpdate = true
  }, [])
  useEffect(() => { ref.current.material = down ? cardMat : holeMat }, [down])

  useEffect(() => {
    set({ streamState: 'loading', needsTap: false })
    const frame = document.createElement('iframe')
    frame.width = String(PX)
    frame.height = String((PX * MAIN_SCREEN.h) / MAIN_SCREEN.w)
    frame.allow = 'autoplay; encrypted-media; picture-in-picture'
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    frame.title = 'Live stream'
    frame.tabIndex = -1
    frame.style.border = '0'
    frame.src = `https://www.youtube.com/embed/${id}?enablejsapi=1&autoplay=1&mute=1&playsinline=1&controls=0&rel=0&iv_load_policy=3&disablekb=1&origin=${encodeURIComponent(location.origin)}`
    const obj = new CSS3DObject(frame)
    obj.position.set(0, MAIN_SCREEN.y, MAIN_SCREEN.z + 0.02)
    obj.scale.setScalar(MAIN_SCREEN.w / PX)
    cssScene.add(obj)
    let gone = false
    let mine: YTPlayer | null = null
    unmutedAt = 0
    const fail = (why: unknown) => { if (gone) return; console.warn("Stream unavailable", id, why); set({ streamState: 'error' }) }
    loadApi().then((YT) => {
      if (gone) return
      mine = new YT.Player(frame, {
        events: {
          onReady: (e) => {
            player = e.target
            player.playVideo()
            // Some phones hold even muted video back until a tap
            setTimeout(() => { if (!gone && get().streamState === 'loading') set({ needsTap: true }) }, 9000)
          },
          // It starts muted, which browsers always allow, and is unmuted once it runs. A browser
          // that refuses the sound pauses the video: go back to muted and ask for a tap.
          onStateChange: ({ data }) => {
            if (data === 1) {
              set({ streamState: 'playing' })
              if (unmutedAt) return
              unmutedAt = Date.now()
              applied = -1
              player?.unMute()
            } else if (data === 2 && Date.now() - unmutedAt < 2500) {
              player?.mute()
              player?.playVideo()
              set({ needsTap: true })
            }
          },
          onError: (e) => fail(e.data),
        },
      })
    }, fail)
    return () => {
      gone = true
      player = null
      mine?.destroy?.()
      frame.remove()
      cssScene.remove(obj)
    }
  }, [id])

  const acc = useRef(0)
  useFrame(({ camera }, dt) => {
    // From behind, CSS would show the video mirrored through the wall
    const el = cssScene.children[0] as CSS3DObject | undefined
    if (el) el.element.style.visibility = camera.position.z > MAIN_SCREEN.z + 0.2 ? 'visible' : 'hidden'
    acc.current += dt
    if (acc.current < 0.2 || !player?.setVolume) return
    acc.current = 0
    const gain = streamGain(me.pos.x, me.pos.z) * (get().volume / 100)
    const v = Math.round(gain * 100)
    if (v === applied) return
    if (isIOS) {
      const was = applied > 12
      if (applied < 0 || was !== v > 12) {
        if (v > 12) {
          unmutedAt = Date.now()
          player.unMute()
        } else player.mute()
      }
    } else player.setVolume(v)
    applied = v
  })

  return (
    <mesh ref={ref} position={[0, MAIN_SCREEN.y, MAIN_SCREEN.z + 0.05]} material={holeMat} renderOrder={-10}>
      <planeGeometry args={[MAIN_SCREEN.w, MAIN_SCREEN.h]} />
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

/** Run a render with the stand-in card where the video would be. */
function withCard(fn: () => void) {
  if (!hole) return fn()
  const m = hole.material
  hole.material = cardMat
  fn()
  hole.material = m
}

/** Owns the frame: random cam feed, then the WebGL scene, then the CSS layer behind it. */
export function RenderLoop({ cssHost }: { cssHost: React.RefObject<HTMLDivElement | null> }) {
  const { gl, scene, camera, size } = useThree()
  const css = useMemo(() => new CSS3DRenderer({ element: cssHost.current! }), [cssHost])
  useEffect(() => css.setSize(size.width, size.height), [css, size])
  useEffect(() => {
    capture.take = () => {
      withCard(() => gl.render(scene, camera))
      const src = gl.domElement
      const out = document.createElement('canvas')
      out.width = 360
      out.height = 640
      // Centre crop to portrait
      const h = Math.min(src.height, (src.width * 16) / 9)
      const w = (h * 9) / 16
      out.getContext('2d')!.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, 360, 640)
      return out.toDataURL('image/jpeg', 0.72)
    }
    return () => { capture.take = null }
  }, [gl, scene, camera])
  useFrame(() => {
    if (updateFeed()) {
      withCard(() => {
        feed.hide.forEach((o) => { o.visible = false })
        gl.setRenderTarget(feed.target)
        gl.render(scene, feed.camera)
        gl.setRenderTarget(null)
        feed.hide.forEach((o) => { o.visible = true })
      })
    }
    gl.render(scene, camera)
    css.render(cssScene, camera)
  }, 1)
  return null
}
