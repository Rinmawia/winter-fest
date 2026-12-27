import * as THREE from 'three'

/**
 * Low draws the world with few pixels, and the names over heads went soft with it. So there the names lie on
 * the page itself, over the canvas, with every pixel the screen has. The world still "draws" each one without
 * colour, only to hear from the graphics card whether anything is in front of it. Photos, videos and the stage
 * cam read the canvas, so for those the names are drawn in the world as on every other level.
 */
interface Tag {
  sprite: THREE.Sprite
  w: number
  h: number
  paint: (g: CanvasRenderingContext2D) => void
  el: HTMLCanvasElement | null
  /** Pixels in `el` for each unit of w and h, 0 while it is empty. */
  sharp: number
  /** The question to the graphics card, and when it was asked, 0 when none is open. */
  query: WebGLQuery | null
  asked: number
  counting: boolean
  /** Whether any of it could be seen, as far as is known. */
  seen: boolean
  /** Drawn on the page this frame. */
  on: boolean
  shown: boolean
  x: number
  y: number
  k: number
  depth: number
}

const tags = new Set<Tag>()
let host: HTMLDivElement | null = null
/** The picture being drawn right now, null for all the others: photos, the stage cam. */
let live: { camera: THREE.Camera; width: number; height: number; ratio: number } | null = null

/** Sizes the letters are painted at. The next one up is used and shrunk a little, so walking closer does not paint each frame. */
const SHARP = [0.5, 0.75, 1, 1.5, 2, 3]
/** Smaller than this nobody can read it, and it stays in the world. */
const LEAST = 0.3
/** An answer this late is not coming, after a lost graphics card for example. */
const LATE_MS = 1000

const at = new THREE.Vector3()

export const crispLayer = (el: HTMLDivElement | null) => { host = el }

function hide(t: Tag) {
  if (t.shown) t.el!.style.display = 'none'
  t.shown = false
}

/** Hands a label over. `paint` draws it w by h. */
export function crisp(sprite: THREE.Sprite, w: number, h: number, paint: Tag['paint']) {
  const t: Tag = { sprite, w, h, paint, el: null, sharp: 0, query: null, asked: 0, counting: false, seen: false, on: false, shown: false, x: 0, y: 0, k: 0, depth: 0 }
  let ctx: WebGL2RenderingContext | null = null
  tags.add(t)
  sprite.onBeforeRender = (gl, _scene, camera) => {
    if (live?.camera === camera) {
      ctx = gl.getContext() as WebGL2RenderingContext
      listen(ctx, t)
      t.on = place(t, live) && t.seen
      if (!t.asked) {
        t.query ??= ctx.createQuery()
        if (t.query) {
          ctx.beginQuery(ctx.ANY_SAMPLES_PASSED, t.query)
          t.counting = true
          t.asked = performance.now()
        }
      }
    }
    sprite.material.colorWrite = !t.on || live?.camera !== camera
  }
  sprite.onAfterRender = () => {
    if (!t.counting) return
    ctx!.endQuery(ctx!.ANY_SAMPLES_PASSED)
    t.counting = false
  }
  return () => {
    tags.delete(t)
    sprite.onBeforeRender = sprite.onAfterRender = () => {}
    sprite.material.colorWrite = true
    if (t.query) ctx?.deleteQuery(t.query)
    if (!t.el) return
    t.el.remove()
    // Safari holds on to a canvas's memory until it is made empty
    t.el.width = t.el.height = 0
  }
}

function listen(ctx: WebGL2RenderingContext, t: Tag) {
  if (!t.asked) return
  if (ctx.getQueryParameter(t.query!, ctx.QUERY_RESULT_AVAILABLE)) {
    t.seen = !!ctx.getQueryParameter(t.query!, ctx.QUERY_RESULT)
    t.asked = 0
  } else if (performance.now() - t.asked > LATE_MS) {
    ctx.deleteQuery(t.query)
    t.query = null
    t.asked = 0
    t.seen = false
  }
}

/** Where on the page the sprite is, the way three.js puts it on the canvas. False when it is too small or behind you. */
function place(t: Tag, v: NonNullable<typeof live>) {
  const m = t.sprite.matrixWorld.elements
  at.setFromMatrixPosition(t.sprite.matrixWorld).applyMatrix4(v.camera.matrixWorldInverse)
  t.depth = -at.z
  if (t.depth <= 0.01) return false
  const tall = Math.hypot(m[4], m[5], m[6])
  t.k = ((tall / t.h) * v.camera.projectionMatrix.elements[5] * v.height) / 2 / t.depth
  at.applyMatrix4(v.camera.projectionMatrix)
  t.x = ((at.x + 1) / 2) * v.width
  t.y = ((1 - at.y) / 2) * v.height
  return t.k * v.ratio > LEAST
}

/** Before your own view is drawn. */
export function openCrisp(camera: THREE.Camera, width: number, height: number, on: boolean) {
  for (const t of tags) t.on = false
  live = on && host ? { camera, width, height, ratio: Math.min(3, devicePixelRatio) } : null
}

/** After it: puts what was drawn without colour on the page. */
export function closeCrisp() {
  const v = live
  live = null
  for (const t of tags) {
    if (!v || !t.on) { hide(t); if (!t.asked) t.seen = false; continue }
    const need = t.k * v.ratio
    const sharp = SHARP.find((s) => s >= need) ?? SHARP[SHARP.length - 1]
    if (!t.el) {
      t.el = document.createElement('canvas')
      t.el.style.display = 'none'
      host!.append(t.el)
    }
    // A size down only once it is well past it, so standing at the edge does not paint over and over
    if (sharp > t.sharp || need < t.sharp * 0.6) {
      t.sharp = sharp
      t.el.width = Math.ceil(t.w * sharp)
      t.el.height = Math.ceil(t.h * sharp)
      const g = t.el.getContext('2d')!
      g.scale(sharp, sharp)
      t.paint(g)
    }
    // One pixel of the picture on one of the screen, and then a little smaller
    const s = t.el.style
    s.width = `${t.el.width / v.ratio}px`
    s.height = `${t.el.height / v.ratio}px`
    s.transform = `translate(${t.x.toFixed(2)}px, ${t.y.toFixed(2)}px) scale(${(need / t.sharp).toFixed(4)}) translate(-50%, -50%)`
    s.zIndex = String(Math.max(0, 9999 - Math.round(t.depth * 4)))
    if (!t.shown) s.display = ''
    t.shown = true
  }
}
