import { toast } from './store.ts'

/**
 * Client-side picture check, with nsfwjs and TensorFlow.js. Everything is loaded lazily, the first
 * time a photo is checked, so the game stays light until someone takes a picture.
 */

/** Combined score above which a photo is blocked. */
export const NSFW_BLOCK = 0.7
/** The classes that count against a photo. */
const BAD = ['Porn', 'Hentai', 'Sexy']

type Model = Awaited<ReturnType<typeof import('nsfwjs').load>>

let model: Model | Promise<Model> | null = null
const load = (): Promise<Model> => {
  if (!model) {
    model = import('nsfwjs').then((m) => m.load()).catch((e) => {
      model = null
      console.warn('nsfw model did not load', e)
      throw e
    })
  }
  return Promise.resolve(model)
}

/** True when the photo looks clean. A model that fails to load or times out lets it through. */
export async function scanImage(src: HTMLCanvasElement | HTMLImageElement | string, timeoutMs = 9000): Promise<boolean> {
  try {
    const m = await load()
    const img = typeof src === 'string'
      ? await new Promise<HTMLImageElement>((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => fail(new Error('image did not load')); i.src = src })
      : src
    const out = await Promise.race([m.classify(img, 3), new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))])
    if (!out) return true
    const score = out.reduce((n, c) => n + (BAD.includes(c.className) ? c.probability : 0), 0)
    return score < NSFW_BLOCK
  } catch (e) {
    console.warn('nsfw scan failed', e)
    return true
  }
}

/** Scans a photo, and says no with a toast when it is not clean. */
export async function checkImage(src: HTMLCanvasElement | HTMLImageElement | string): Promise<boolean> {
  const ok = await scanImage(src)
  if (!ok) toast('That photo looks inappropriate and cannot be shared.')
  return ok
}
