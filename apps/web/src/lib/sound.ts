import { soundOut } from './audio.ts'

/**
 * Everything the game plays, as numbers, for the drone's videos. It runs next to the sound itself, so a slow
 * frame does not leave holes in it. Kept as text because it is loaded on its own, outside the page's code.
 * The page's words for `at` are the sound clock's: the moment just after the last sample.
 */
const TAP = `registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() {
    super()
    this.n = 0
    this.on = true
    this.fresh()
    this.port.onmessage = () => { this.on = false }
  }
  fresh() { this.l = new Float32Array(2048); this.r = new Float32Array(2048) }
  process([input]) {
    if (input.length) {
      this.l.set(input[0], this.n)
      this.r.set(input[1] || input[0], this.n)
    }
    this.n += 128
    if (this.n === 2048) {
      this.port.postMessage({ l: this.l, r: this.r, at: (currentFrame + 128) / sampleRate }, [this.l.buffer, this.r.buffer])
      this.n = 0
      this.fresh()
    }
    return this.on
  }
})`

let ready: Promise<void> | null = null

/** One piece of sound, left and right, that ended at `end` on the page's clock (performance.now). */
export type OnSound = (l: Float32Array<ArrayBuffer>, r: Float32Array<ArrayBuffer>, end: number) => void

/** Null when there is no sound to hear, or this browser does not let us at it. */
export async function tapSound() {
  const out = soundOut()
  if (!out?.ctx.audioWorklet) return null
  const { ctx, master } = out
  ready ??= (async () => {
    const url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }))
    try { await ctx.audioWorklet.addModule(url) } finally { URL.revokeObjectURL(url) }
  })()
  try {
    await ready
  } catch (e) {
    ready = null
    throw e
  }
  const node = new AudioWorkletNode(ctx, 'tap', { channelCount: 2, channelCountMode: 'explicit' })
  return {
    rate: ctx.sampleRate,
    start(on: OnSound) {
      node.port.onmessage = ({ data }) => on(data.l, data.r, performance.now() - (ctx.currentTime - data.at) * 1000)
      master.connect(node)
      // Says nothing itself, but some browsers only run what leads to the speakers
      node.connect(ctx.destination)
    },
    stop() {
      node.port.onmessage = null
      node.port.postMessage('stop')
      try { master.disconnect(node) } catch { /* never started */ }
      node.disconnect()
    },
  }
}
export type Tap = NonNullable<Awaited<ReturnType<typeof tapSound>>>

/** The same sound as a track, for MediaRecorder. */
export function soundTrack() {
  const out = soundOut()
  if (!out) return null
  const to = out.ctx.createMediaStreamDestination()
  out.master.connect(to)
  return { track: to.stream.getAudioTracks()[0], stop: () => out.master.disconnect(to) }
}
