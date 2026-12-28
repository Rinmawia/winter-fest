import { capture } from './runtime.ts'
import { soundTrack } from './sound.ts'

/**
 * Films the world's canvas as an H.264 MP4, which phones, computers and social apps all open. The browser's
 * own encoder does the work, so nothing is uploaded and there is no waiting afterwards. Browsers that do
 * not offer it to pages (Firefox on Android, old ones) film with MediaRecorder: MP4 if they can, or else WebM.
 */
/** `page` holds the newest picture of the film, also after it has ended. */
export interface Film { at: number; page: HTMLCanvasElement; stop: () => Promise<Blob | null> }

export const FPS = 30
export const BITRATE = 12_000_000
/** Videos are full HD, lying or upright as the screen is. Phones do not all encode, or play, anything larger in H.264. */
const HD = [1920, 1080] as const
/** How sharp the world has to be drawn for a full HD video of a window this size, in pixels for each of the page's. */
export const hdRatio = (width: number, height: number) => Math.ceil(Math.max(HD[0] / Math.max(width, height), HD[1] / Math.min(width, height)) * 100) / 100
/** High, Main and Baseline, all at level 4, enough for 1920 by 1080 at 30 frames. Some Androids only have the last. */
const PROFILES = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']

/**
 * A copy of the view that keeps its size. The world's canvas changes size when a phone is turned or the
 * graphics level drops, which a video cannot do: MediaRecorder's MP4 breaks from there on.
 * `fill` leaves out what sticks out at the sides instead of adding black bars, unless the screen was turned since.
 */
export function pageOf(world: HTMLCanvasElement, width: number, height: number, fill = false) {
  const page = document.createElement('canvas')
  page.width = width
  page.height = height
  const g = page.getContext('2d', { alpha: false })!
  const draw = () => {
    const fit = fill && world.width > world.height === width > height ? Math.max : Math.min
    const s = fit(width / world.width, height / world.height)
    const w = world.width * s
    const h = world.height * s
    g.fillRect(0, 0, width, height)
    g.drawImage(world, (width - w) / 2, (height - h) / 2, w, h)
  }
  return { page, draw }
}

/** The encoder gave up on this device, so the next film is made the other way. */
let broken = false

/** Fetched when the drone takes off, so that recording starts at once. */
export const loadMuxer = () => import('./mp4.ts')

export async function profileFor(width: number, height: number, bitrate = BITRATE) {
  if (broken || typeof VideoEncoder === 'undefined') return null
  for (const codec of PROFILES) {
    const ok = await VideoEncoder.isConfigSupported({ codec, width, height, bitrate, framerate: FPS }).catch(() => null)
    if (ok?.supported) return codec
  }
  return null
}

/** `onFail` is called if filming stops by itself; what was filmed so far still comes out of `stop`. */
export async function film(canvas: HTMLCanvasElement, onFail: () => void): Promise<Film | null> {
  const [width, height] = canvas.width > canvas.height ? HD : [HD[1], HD[0]]
  const profile = await profileFor(width, height)
  const muxer = profile && (await loadMuxer().catch(() => null))
  return muxer ? muxer.encode(canvas, width, height, profile, () => { broken = true }, onFail) : record(canvas, width, height)
}

/** avc1 before avc3: QuickTime and several apps do not open avc3. */
const RECORDER_TYPES = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
function record(world: HTMLCanvasElement, width: number, height: number): Film | null {
  if (typeof MediaRecorder === 'undefined' || !world.captureStream) return null
  const { page, draw } = pageOf(world, width, height, true)
  const type = RECORDER_TYPES.find((t) => MediaRecorder.isTypeSupported(t))
  const stream = page.captureStream(FPS)
  const sound = soundTrack()
  if (sound) stream.addTrack(sound.track)
  const r = new MediaRecorder(stream, { ...(type && { mimeType: type }), videoBitsPerSecond: BITRATE })
  const parts: Blob[] = []
  r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
  const done = new Promise<void>((ok) => { r.onstop = () => ok() })
  r.start(1000)
  capture.frame = draw
  return {
    at: Date.now(),
    page,
    async stop() {
      capture.frame = null
      if (r.state !== 'inactive') r.stop()
      await done
      sound?.stop()
      r.stream.getTracks().forEach((t) => t.stop())
      // Without the codecs part, which the share menu does not know
      return parts.length ? new Blob(parts, { type: (r.mimeType || type || 'video/webm').split(';')[0] }) : null
    },
  }
}
