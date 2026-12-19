import { toast } from './store.ts'

/**
 * Client-side picture check, with nsfwjs and TensorFlow.js. Everything is loaded lazily, the first
 * time a photo is checked, so the game stays light until someone takes a picture.
 */

/** A photo must be classified this confidently as porn before it is blocked. */
export const NSFW_BLOCK = 0.9
/** Hentai is an explicit illustration class, so only block exceptionally clear cases. */
const BLOCK_THRESHOLDS: Record<string, number> = { Porn: NSFW_BLOCK, Hentai: 0.98 }

type Model = Awaited<ReturnType<typeof import('nsfwjs/core').load>>

let model: Model | Promise<Model> | null = null
const load = (): Promise<Model> => {
  if (!model) {
    // Only the small MobileNetV2 model is bundled. The plain 'nsfwjs' import pulls every model into
    // the build (about 35 MB of extra files to deploy) even though only this one is used.
    model = Promise.all([import('nsfwjs/core'), import('nsfwjs/models/mobilenet_v2')]).then(([m, d]) => m.load('MobileNetV2', { modelDefinitions: [d.MobileNetV2Model] })).catch((e) => {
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
    // Do not add scores together or block the broad "Sexy" class: clothed portraits and
    // close-up photos commonly score there without showing nudity.
    return !out.some((c) => {
      const threshold = BLOCK_THRESHOLDS[c.className]
      return threshold !== undefined && c.probability >= threshold
    })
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
