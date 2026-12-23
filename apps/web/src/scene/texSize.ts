import type * as THREE from 'three'
import { GFX } from '../lib/gfx.ts'
import { get } from '../lib/store.ts'

/**
 * Signs, boards, screens and faces are pictures drawn on canvases, and those are most of the memory the
 * world takes. Lower graphics levels draw them smaller: `tex` in GFX is the share of the full width and height.
 */
export const texScale = () => GFX[get().quality].tex

interface Sized { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; tex: THREE.Texture; w: number; h: number }
/** Everything that may be made smaller later. Weak, so pictures nobody shows any more can go. */
const all = new Set<WeakRef<Sized>>()
const ofTex = new WeakMap<THREE.Texture, Sized>()

/** Sizes a new canvas for the level. Painters go on using w x h, whatever the real size is. */
export function fit(s: Sized) {
  const k = texScale()
  s.canvas.width = Math.round(s.w * k)
  s.canvas.height = Math.round(s.h * k)
  s.g.scale(s.canvas.width / s.w, s.canvas.height / s.h)
  // Lives as long as its texture does
  ofTex.set(s.tex, s)
  all.add(new WeakRef(s))
}

const KEPT = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline'] as const
function shrink({ canvas, g, tex, w, h }: Sized, k: number) {
  const copy = document.createElement('canvas')
  copy.width = Math.round(w * k)
  copy.height = Math.round(h * k)
  const c = copy.getContext('2d')!
  c.imageSmoothingQuality = 'high'
  c.drawImage(canvas, 0, 0, copy.width, copy.height)
  // A canvas forgets its brush when it changes size
  const brush = KEPT.map((p) => g[p])
  canvas.width = copy.width
  canvas.height = copy.height
  g.drawImage(copy, 0, 0)
  g.scale(canvas.width / w, canvas.height / h)
  KEPT.forEach((p, i) => { (g as unknown as Record<string, unknown>)[p] = brush[i] })
  // Safari holds on to a canvas's memory until it is made empty
  copy.width = copy.height = 0
  // The graphics card's copy has a fixed size, so it is thrown out and sent again
  tex.dispose()
  tex.needsUpdate = true
}

let timer = 0
/**
 * After a step down to a lower level: makes what is already drawn smaller, a few at a time so nothing
 * stutters. After a step up the small ones stay, as they were drawn once; new ones are drawn full size.
 */
export function shrinkTextures() {
  clearTimeout(timer)
  const todo = [...all]
  const next = () => {
    const k = texScale()
    let n = 0
    while (todo.length && n < 4) {
      const ref = todo.pop()!
      const s = ref.deref()
      if (!s) { all.delete(ref); continue }
      if (s.canvas.width <= Math.round(s.w * k)) continue
      shrink(s, k)
      n++
    }
    if (todo.length) timer = window.setTimeout(next, 60)
  }
  next()
}
