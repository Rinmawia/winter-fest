import { CanvasSource, Mp4OutputFormat, Output, Quality, StreamTarget } from 'mediabunny'
import { capture } from './runtime.ts'
import { BITRATE, FPS, type Film, pageOf } from './video.ts'

/**
 * The encoding and MP4 writing half of video.ts, in a file of its own so only those who film download it.
 * `onBroken` is told when the encoder does not work here, `onFail` when that ended the film.
 */
export async function encode(world: HTMLCanvasElement, width: number, height: number, profile: string, onBroken: () => void, onFail: () => void): Promise<Film> {
  const { page, draw } = pageOf(world, width, height)
  // Written out as it goes: a blob may be kept on disk, and phones have little memory
  let file = new Blob()
  const target = new StreamTarget(new WritableStream<{ data: Uint8Array<ArrayBuffer>; position: number }>({
    write({ data, position }) {
      file = new Blob([file.slice(0, position), data, file.slice(position + data.byteLength)])
    },
  }), { chunked: true, chunkSize: 4 * 2 ** 20 })
  // One index at the end instead of fragments, which some apps refuse or show without a length
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target })
  const source = new CanvasSource(page, { codec: 'avc', fullCodecString: profile, quality: new Quality({ bitrate: BITRATE }), keyFrameInterval: 2, latencyMode: 'realtime' })
  output.addVideoTrack(source, { frameRate: FPS })
  await output.start()

  const at = Date.now()
  let begin = 0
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
  capture.frame = () => {
    const now = performance.now()
    if (!begin) begin = now
    // Away in another tab nothing is drawn, so that time is left out
    if (now - last > 1000 && frames) begin += now - last - 1000 / FPS
    const t = Math.round(((now - begin) / 1000) * FPS)
    // An encoder that is behind misses a frame rather than piling them up
    if (busy || (frames && t <= shown)) return
    last = now
    shown = t
    frames++
    draw()
    busy = true
    adding = source.add(t / FPS, 1 / FPS).then(() => { busy = false }, fail)
  }
  return {
    at,
    async stop() {
      capture.frame = null
      await adding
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
