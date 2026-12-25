import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality } from 'mediabunny'
import { pageOf, profileFor } from '../lib/video.ts'

/** What Instagram and YouTube Shorts want: 9:16 at this size. */
export const SIZE = [1080, 1920] as const
/** Generous, as these apps squeeze it once more. */
export const BITRATE = 12_000_000
export const FPS = 30

export type Still = (name: string) => Promise<File>
export interface Cut { /** Made by soft.ts. */ soft?: boolean; shoot(): void; ready(): Promise<void>; done(name: string): Promise<File>; cancel(): Promise<void>; still(): Still }

/** Writes an H.264 MP4 out of pictures that take as long as they take. */
export async function film(world: HTMLCanvasElement, fps: number): Promise<Cut> {
  const { page, draw } = pageOf(world, ...SIZE)
  const profile = await profileFor(...SIZE, BITRATE)
  const still: Cut['still'] = () => {
    draw()
    const blob = new Promise<Blob>((ok, no) => page.toBlob((b) => (b ? ok(b) : no(new Error('The picture did not come out.'))), 'image/jpeg', 0.95))
    return async (name) => new File([await blob], name, { type: 'image/jpeg' })
  }
  if (!profile) return (await import('./soft.ts')).softFilm(page, draw, fps, BITRATE, still)
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
  const source = new CanvasSource(page, { codec: 'avc', fullCodecString: profile, quality: new Quality({ bitrate: BITRATE }), keyFrameInterval: 2, latencyMode: 'quality' })
  output.addVideoTrack(source, { frameRate: fps })
  await output.start()
  let n = 0
  let adding = Promise.resolve()
  return {
    shoot() {
      draw()
      adding = source.add(n++ / fps, 1 / fps)
    },
    ready: () => adding,
    async done(name) {
      await output.finalize()
      return new File([target.buffer!], name, { type: 'video/mp4' })
    },
    cancel: () => output.cancel(),
    still,
  }
}
