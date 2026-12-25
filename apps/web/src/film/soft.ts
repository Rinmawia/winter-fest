import type { Cut } from './encode.ts'
import address from 'h264-mp4-encoder/embuild/dist/h264-mp4-encoder.web.js?url'

/** It is a plain script that leaves HME behind, not a module. */
const load = () => new Promise<typeof HME>((ok, no) => {
  const s = document.createElement('script')
  s.src = address
  s.onload = () => ok(HME)
  s.onerror = () => no(new Error('The encoder did not load.'))
  document.head.append(s)
})
let loaded: ReturnType<typeof load> | null = null

/** An H.264 encoder that comes along (minih264, 1.7 MB), for browsers without one, like the server's. Slower, and only fetched there. */
export async function softFilm(page: HTMLCanvasElement, draw: () => void, fps: number, bitrate: number, still: Cut['still']): Promise<Cut> {
  const e = await (await (loaded ??= load())).createH264MP4Encoder()
  Object.assign(e, { width: page.width, height: page.height, frameRate: fps, kbps: bitrate / 1000, speed: 3, groupOfPictures: fps * 2 })
  e.initialize()
  const g = page.getContext('2d')!
  return {
    soft: true,
    shoot() {
      draw()
      e.addFrameRgba(g.getImageData(0, 0, page.width, page.height).data)
    },
    ready: async () => {},
    async done(name) {
      e.finalize()
      const file = new File([e.FS.readFile(e.outputFilename) as Uint8Array<ArrayBuffer>], name, { type: 'video/mp4' })
      e.FS.unlink(e.outputFilename)
      e.delete()
      return file
    },
    cancel: async () => { e.finalize(); e.delete() },
    still,
  }
}
