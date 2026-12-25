declare module 'h264-mp4-encoder/embuild/dist/h264-mp4-encoder.web.js?url' {
  const address: string
  export default address
}
interface SoftEncoder {
  width: number; height: number; frameRate: number; kbps: number; speed: number; groupOfPictures: number
  readonly outputFilename: string
  FS: { readFile(path: string): Uint8Array; unlink(path: string): void }
  initialize(): void
  addFrameRgba(rgba: Uint8ClampedArray): void
  finalize(): void
  delete(): void
}
declare const HME: { createH264MP4Encoder(): Promise<SoftEncoder> }
