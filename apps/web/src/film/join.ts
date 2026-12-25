import { ALL_FORMATS, BlobSource, BufferTarget, CanvasSink, CanvasSource, EncodedPacketSink, EncodedVideoPacketSource, Input, type InputVideoTrack, Mp4OutputFormat, Output, Quality } from 'mediabunny'
import { profileFor } from '../lib/video.ts'
import { BITRATE, FPS, SIZE } from './encode.ts'

/** What the pictures need to be read. Clips where this is the same can be put together as they are. */
const recipe = (c: VideoDecoderConfig) => `${c.codec} ${c.codedWidth}x${c.codedHeight} ${c.description ? [...(ArrayBuffer.isView(c.description) ? new Uint8Array(c.description.buffer, c.description.byteOffset, c.description.byteLength) : new Uint8Array(c.description))].join() : ''}`

/** One clip after the other, the first `secs` of each. Copied without a loss where the same encoder made them all, else encoded once more. */
export async function join(clips: Blob[], secs: number, name: string, tell: (part: number) => void): Promise<File> {
  const tracks: InputVideoTrack[] = []
  for (const b of clips) {
    const t = await new Input({ source: new BlobSource(b), formats: ALL_FORMATS }).getPrimaryVideoTrack()
    if (!t) throw new Error('One of the clips has no picture.')
    tracks.push(t)
  }
  const configs = await Promise.all(tracks.map((t) => t.getDecoderConfig()))
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
  const frames = Math.round(secs * FPS)
  const [config] = configs
  if (config && configs.every((c) => c && recipe(c) === recipe(config))) {
    const source = new EncodedVideoPacketSource('avc')
    output.addVideoTrack(source, { frameRate: FPS })
    await output.start()
    let n = 0
    for (const [i, t] of tracks.entries()) {
      let k = 0
      for await (const p of new EncodedPacketSink(t).packets()) {
        if (k++ === frames) break
        await source.add(p.clone({ timestamp: n / FPS, duration: 1 / FPS }), n === 0 ? { decoderConfig: config } : undefined)
        n++
      }
      tell((i + 1) / tracks.length)
    }
  } else {
    const profile = await profileFor(...SIZE, BITRATE)
    if (!profile) throw new Error('This browser cannot make MP4 videos. Use Chrome, Edge or Safari.')
    const page = document.createElement('canvas')
    ;[page.width, page.height] = SIZE
    const g = page.getContext('2d', { alpha: false })!
    const source = new CanvasSource(page, { codec: 'avc', fullCodecString: profile, quality: new Quality({ bitrate: BITRATE }), keyFrameInterval: 2, latencyMode: 'quality' })
    output.addVideoTrack(source, { frameRate: FPS })
    await output.start()
    let n = 0
    for (const [i, t] of tracks.entries()) {
      let k = 0
      for await (const { canvas } of new CanvasSink(t, { poolSize: 2 }).canvases()) {
        if (k++ === frames) break
        g.drawImage(canvas, 0, 0, page.width, page.height)
        await source.add(n++ / FPS, 1 / FPS)
        tell((i + k / frames) / tracks.length)
      }
    }
  }
  await output.finalize()
  return new File([target.buffer!], name, { type: 'video/mp4' })
}
