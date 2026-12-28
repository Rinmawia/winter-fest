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
/** Lying or upright as the screen is. Phones do not all encode, or play, anything larger than full HD in H.264.
 * Falling snow and confetti need the bits, or everything goes blocky. 25 Mbps is the most that High at level 4 allows. */
const SIZES = { hd: { long: 1920, short: 1080, bitrate: 24_000_000 }, small: { long: 1280, short: 720, bitrate: 8_000_000 } } as const
const MODEST = 12_000_000
const sizeOf = (hd: boolean) => (hd ? SIZES.hd : SIZES.small)
/** How sharp the world has to be drawn for a video of a window this size, in pixels for each of the page's. */
export function filmRatio(width: number, height: number, hd: boolean) {
  const { long, short } = sizeOf(hd)
  return Math.ceil(Math.max(long / Math.max(width, height), short / Math.min(width, height)) * 100) / 100
}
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
  // The world is often drawn larger than the video, and the quick way down leaves jagged edges
  g.imageSmoothingQuality = 'high'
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

export async function profileFor(width: number, height: number, bitrate: number) {
  if (broken || typeof VideoEncoder === 'undefined') return null
  for (const codec of PROFILES) {
    const ok = await VideoEncoder.isConfigSupported({ codec, width, height, bitrate, framerate: FPS }).catch(() => null)
    if (ok?.supported) return codec
  }
  return null
}

/** `onFail` is called if filming stops by itself; what was filmed so far still comes out of `stop`. */
export async function film(canvas: HTMLCanvasElement, hd: boolean, onFail: () => void): Promise<Film | null> {
  const { long, short } = sizeOf(hd)
  let { bitrate }: { bitrate: number } = sizeOf(hd)
  const [width, height] = canvas.width > canvas.height ? [long, short] : [short, long]
  let profile = await profileFor(width, height, bitrate)
  // An encoder that is strict about its limits may still take what the others usually get
  if (!profile && bitrate > MODEST) profile = await profileFor(width, height, (bitrate = MODEST))
  const muxer = profile && (await loadMuxer().catch(() => null))
  return muxer && profile ? muxer.encode(canvas, width, height, bitrate, profile, () => { broken = true }, onFail) : record(canvas, width, height, bitrate)
}

/** avc1 before avc3: QuickTime and several apps do not open avc3. */
const RECORDER_TYPES = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
function record(world: HTMLCanvasElement, width: number, height: number, bitrate: number): Film | null {
  if (typeof MediaRecorder === 'undefined' || !world.captureStream) return null
  const { page, draw } = pageOf(world, width, height, true)
  const type = RECORDER_TYPES.find((t) => MediaRecorder.isTypeSupported(t))
  const stream = page.captureStream(FPS)
  const sound = soundTrack()
  if (sound) stream.addTrack(sound.track)
  const r = new MediaRecorder(stream, { ...(type && { mimeType: type }), videoBitsPerSecond: bitrate })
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
