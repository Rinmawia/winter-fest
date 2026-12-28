import * as THREE from 'three'

/**
 * The world is drawn with fewer pixels than the screen has, on Low far fewer, and the names over heads went
 * soft with it. So the names lie on the page itself, over the canvas, with every pixel the screen has. The world still "draws" each one without
 * colour, only to hear from the graphics card whether anything is in front of it. Photos, videos and the stage
 * cam read the canvas, so for those the names are drawn in the world.
 */
interface Tag {
  sprite: THREE.Sprite
  w: number
  h: number
  /** A person's name, see READ. */
  name: boolean
  paint: (g: CanvasRenderingContext2D) => void
  el: HTMLCanvasElement | null
  /** Pixels in `el` for each unit of w and h, 0 while it is empty. */
  sharp: number
  /** The size it had on screen last frame, and for how many frames it has hardly changed. */
  was: number
  still: number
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

/** Pixels to a CSS pixel when the names were painted. Zooming the browser changes it. */
let ratioWas = 0

/** Sizes the letters are painted at. The next one up is used and shrunk a little, so walking closer does not paint each frame. */
const SHARP = [0.5, 0.75, 1, 1.5, 2, 3]
/** Smaller than this nobody can read it, and it stays in the world. */
const LEAST = 0.16
/** A person's name further off shrinks slower than they do, so it can still be read: down to `at` CSS pixels a unit, but no more than `most` times larger than it would be. */
const READ = { fine: { at: 0.25, most: 1.25 }, coarse: { at: 0.3, most: 1.38 } }
/** An answer this late is not coming, after a lost graphics card for example. */
const LATE_MS = 1000
/** After so many frames at about one size, it is painted for exactly that size: nothing is as sharp as pixel on pixel. */
const STILL = 10
/** How far the size may be off, as a share, and still count as that size. */
const SAME = 0.006

const MOST = SHARP[SHARP.length - 1]

const at = new THREE.Vector3()
const pixels = () => Math.min(3, devicePixelRatio)

export const crispLayer = (el: HTMLDivElement | null) => { host = el }

function hide(t: Tag) {
  if (t.shown) t.el!.style.display = 'none'
  t.shown = false
}

/** Hands a label over. `paint` draws it w by h. */
export function crisp(sprite: THREE.Sprite, w: number, h: number, name: boolean, paint: Tag['paint']) {
  const t: Tag = { sprite, w, h, name, paint, el: null, sharp: 0, was: 0, still: 0, query: null, asked: 0, counting: false, seen: false, on: false, shown: false, x: 0, y: 0, k: 0, depth: 0 }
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
  if (t.name) {
    const read = v.ratio < 1.5 ? READ.coarse : READ.fine
    const larger = Math.min(read.most, Math.max(1, read.at / t.k))
    // Upwards, so it does not cover the face
    t.y -= (t.h * t.k * (larger - 1)) / 2
    t.k *= larger
  }
  return t.k * v.ratio > LEAST
}

function paintAt(t: Tag, sharp: number) {
  const el = t.el!
  t.sharp = sharp
  el.width = Math.ceil(t.w * sharp)
  el.height = Math.ceil(t.h * sharp)
  const ratio = pixels()
  el.style.width = `${el.width / ratio}px`
  el.style.height = `${el.height / ratio}px`
  const g = el.getContext('2d')!
  g.scale(sharp, sharp)
  t.paint(g)
}

/** Before your own view is drawn. */
export function openCrisp(camera: THREE.Camera, width: number, height: number, on: boolean) {
  for (const t of tags) t.on = false
  live = on && host ? { camera, width, height, ratio: pixels() } : null
  if (live && live.ratio !== ratioWas) {
    ratioWas = live.ratio
    for (const t of tags) t.sharp = 0
  }
}

/** After it: puts what was drawn without colour on the page. */
export function closeCrisp() {
  const v = live
  live = null
  for (const t of tags) {
    if (!v || !t.on) { hide(t); if (!t.asked) t.seen = false; continue }
    const need = t.k * v.ratio
    t.still = Math.abs(need / t.was - 1) < SAME / 4 ? t.still + 1 : 0
    t.was = need
    if (!t.el) {
      t.el = document.createElement('canvas')
      t.el.style.display = 'none'
      host!.append(t.el)
    }
    let exact = Math.abs(need / t.sharp - 1) < SAME
    if (!exact && t.still >= STILL && need <= MOST) {
      paintAt(t, need)
      exact = true
    // A size down only once it is well past it, so standing at the edge does not paint over and over
    } else if ((need > t.sharp && t.sharp < MOST) || need < t.sharp * 0.6) paintAt(t, SHARP.find((s) => s >= need) ?? MOST)
    const s = t.el.style
    // One pixel of the picture on one of the screen, on whole pixels, and while it moves a little smaller
    const k = exact ? 1 : need / t.sharp
    let left = t.x * v.ratio - (t.el.width * k) / 2
    let top = t.y * v.ratio - (t.el.height * k) / 2
    if (exact && t.still >= STILL) { left = Math.round(left); top = Math.round(top) }
    s.transform = `translate(${(left / v.ratio).toFixed(3)}px, ${(top / v.ratio).toFixed(3)}px) scale(${k.toFixed(4)})`
    s.zIndex = String(Math.max(0, 9999 - Math.round(t.depth * 4)))
    if (!t.shown) s.display = ''
    t.shown = true
  }
}
