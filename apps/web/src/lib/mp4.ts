import { AudioSample, AudioSampleSource, CanvasSource, Mp4OutputFormat, Output, Quality, StreamTarget, canEncodeAudio } from 'mediabunny'
import { capture } from './runtime.ts'
import { type Tap, tapSound } from './sound.ts'
import { FPS, type Film, pageOf } from './video.ts'

/** Sound and picture may be this far apart, in seconds, before the sound is moved. */
const DRIFT = 0.1
const SOUND_BITRATE = 160_000

/** Sound in AAC, which goes with H.264 everywhere. Browsers that cannot make it get ffmpeg's encoder for it (1 MB, once). */
async function soundSource() {
  const tap = await tapSound()
  if (!tap) return null
  const quality = new Quality({ bitrate: SOUND_BITRATE })
  if (!(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: tap.rate, quality }))) {
    (await import('@mediabunny/aac-encoder')).registerAacEncoder()
  }
  return { tap, source: new AudioSampleSource({ codec: 'aac', quality }) }
}

/** Nothing drawn for this long, in ms: away in another tab. The film leaves that time out, picture and sound. */
const AWAY = 1000

/** The canvas gets its full size a moment after filming starts. The film waits for it, but no longer than this, in ms. */
const GROW = 600

/** Puts the sound under the picture, piece by piece. */
function laySound(tap: Tap, source: AudioSampleSource) {
  let at = 0
  let broken = false
  let adding: Promise<void> = Promise.resolve()
  /** Heard since the last frame. Whether it belongs in the film is only known at the next one. */
  let waiting: { l: Float32Array; r: Float32Array; end: number }[] = []
  let last = performance.now()
  const add = (data: Float32Array<ArrayBuffer>) => {
    const sample = new AudioSample({ data, format: 'f32-planar', numberOfChannels: 2, sampleRate: tap.rate, timestamp: at / tap.rate })
    at += data.length / 2
    adding = adding.then(() => (broken ? undefined : source.add(sample))).catch((e) => {
      if (!broken) console.warn('the video goes on without sound', e)
      broken = true
    }).finally(() => sample.close())
  }
  tap.start((l, r, end) => {
    if (performance.now() - last > AWAY) waiting = []
    else if (!broken) waiting.push({ l, r, end })
  })
  return {
    /** A frame was drawn at `now`; the film began at `begin`, both on the page's clock. */
    frame(now: number, begin: number) {
      if (now - last > AWAY) waiting = []
      last = now
      for (const { l, r, end } of waiting) {
        // One piece follows the other, so there are no clicks, unless the sound stopped or the film skipped a while
        const late = (end - begin) / 1000 - (at + l.length) / tap.rate
        if (late < -DRIFT) continue
        if (late > DRIFT) add(new Float32Array(Math.round(late * tap.rate) * 2))
        const both = new Float32Array(l.length * 2)
        both.set(l)
        both.set(r, l.length)
        add(both)
      }
      waiting = []
    },
    stop() {
      tap.stop()
      return adding
    },
  }
}

/**
 * The encoding and MP4 writing half of video.ts, in a file of its own so only those who film download it.
 * `onBroken` is told when the encoder does not work here, `onFail` when that ended the film.
 */
export async function encode(world: HTMLCanvasElement, width: number, height: number, bitrate: number, profile: string, onBroken: () => void, onFail: () => void): Promise<Film> {
  const { page, draw } = pageOf(world, width, height, true)
  // Written out as it goes: a blob may be kept on disk, and phones have little memory
  let file = new Blob()
  const target = new StreamTarget(new WritableStream<{ data: Uint8Array<ArrayBuffer>; position: number }>({
    write({ data, position }) {
      file = new Blob([file.slice(0, position), data, file.slice(position + data.byteLength)])
    },
  }), { chunked: true, chunkSize: 4 * 2 ** 20 })
  // One index at the end instead of fragments, which some apps refuse or show without a length
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target })
  const source = new CanvasSource(page, { codec: 'avc', fullCodecString: profile, quality: new Quality({ bitrate }), keyFrameInterval: 2, latencyMode: 'realtime' })
  output.addVideoTrack(source, { frameRate: FPS })
  const sound = await soundSource().catch((e) => { console.warn('no sound in the video', e); return null })
  if (sound) output.addAudioTrack(sound.source)
  await output.start()

  const at = Date.now()
  let begin = 0
  const asked = performance.now()
  let last = -Infinity
  let shown = -1
  let frames = 0
  let busy = false
  let adding: Promise<void> = Promise.resolve()
  const fail = (e: unknown) => {
    console.warn('video encoder failed', e)
    onBroken()
    capture.frame = null
    onFail()
  }
  const track = sound && laySound(sound.tap, sound.source)
  capture.frame = () => {
    const now = performance.now()
    if (!begin && now - asked < GROW && (Math.max(world.width, world.height) < Math.max(width, height) || Math.min(world.width, world.height) < Math.min(width, height))) return
    if (!begin) begin = now
    if (now - last > AWAY && frames) begin += now - last - 1000 / FPS
    const t = Math.round(((now - begin) / 1000) * FPS)
    // An encoder that is behind misses a frame rather than piling them up
    if (busy || (frames && t <= shown)) return
    last = now
    shown = t
    frames++
    track?.frame(now, begin)
    draw()
    busy = true
    adding = source.add(t / FPS, 1 / FPS).then(() => { busy = false }, fail)
  }
  return {
    at,
    page,
    async stop() {
      capture.frame = null
      await Promise.all([adding, track?.stop()])
      try {
        await output.finalize()
      } catch (e) {
        console.warn('video not finished', e)
        onBroken()
        return null
      }
      return frames ? new Blob([file], { type: 'video/mp4' }) : null
    },
  }
}
