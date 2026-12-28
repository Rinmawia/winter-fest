import * as THREE from 'three'

/**
 * The world is drawn with fewer pixels than the screen has, on Low far fewer, and the names over heads went
 * soft with it. So a label that nothing stands in front of lies on the page itself, over the canvas, with every
 * pixel the screen has. As soon as somebody or something covers a part of it, it has its place in the world:
 * - a speech bubble goes behind the canvas, which gets a hole in its shape, as for the video on the stage. What is
 *   nearer is drawn over the hole, and the words stay as sharp;
 * - a name has no ground of its own to cut out, so it is drawn in the world, a little softer.
 * A second sprite, which leaves no mark, asks the graphics card for that: it only passes where something is in front
 * of the letters. Photos, videos and the stage cam read the canvas, so for those all is drawn in the world.
 */
interface Tag {
  sprite: THREE.Sprite
  probe?: THREE.Sprite
  w: number
  h: number
  /** A person's name, see READ. */
  name: boolean
  /** A speech bubble, see above. */
  solid: boolean
  paint: (g: CanvasRenderingContext2D) => void
  el: HTMLCanvasElement | null
  /** Pixels in `el` for each unit of w and h, 0 while it is empty. */
  sharp: number
  /** A size it has had on screen, for how many frames it has hardly left it, and when it was last painted for exactly that. */
  was: number
  still: number
  exactAt: number
  /** The question to the graphics card, and when it was asked, 0 when none is open. */
  query: WebGLQuery | null
  asked: number
  counting: boolean
  /** Whether anything is in front of it by the last answer, null before the first, and when something last was. */
  covered: boolean | null
  coveredAt: number
  /** A label in the world is nearer and overlaps it: on the page it would lie over that one. */
  under: boolean
  /** Drawn at all this frame, on the page or not. */
  drawn: boolean
  /** On the page this frame, over the canvas or behind it. */
  on: boolean
  back: boolean
  shown: boolean
  /** Its corner on the page in screen pixels, and its place in front of the others. */
  left: number
  top: number
  z: number
  x: number
  y: number
  k: number
  /** How much larger it is than its sprite, see READ. */
  larger: number
  depth: number
}

const tags = new Map<THREE.Sprite, Tag>()
let host: HTMLDivElement | null = null
/** The same behind the canvas. */
let behind: HTMLDivElement | null = null
/** The picture being drawn right now, null for all the others: photos, the stage cam. */
let live: { camera: THREE.Camera; width: number; height: number; ratio: number } | null = null

/** Pixels to a CSS pixel when the names were painted. Zooming the browser changes it. */
let ratioWas = 0

/** Sizes the letters are painted at. The next one up is used and shrunk a little, so walking closer does not paint each frame. */
const SHARP = [0.25, 0.35, 0.5, 0.75, 1, 1.5, 2, 3]
/** Smaller than this nobody can read it, and it stays in the world. */
const LEAST = 0.16
/** A person's name further off shrinks slower than they do, so it can still be read: down to `at` CSS pixels a unit, but no more than `most` times larger than it would be. */
const READ = { fine: { at: 0.25, most: 1.25 }, coarse: { at: 0.3, most: 1.38 } }
/** An answer this late is not coming, after a lost graphics card for example. */
const LATE_MS = 1000
/** After so many frames at about one size, it is painted for exactly that size: nothing is as sharp as pixel on pixel. */
const STILL = 20
/** But not again within this long. Each painting changes how the letters look a little, and too many in a row flicker. */
const EXACT_MS = 1500
/** How far the size may be off, as a share, and still count as that size. */
const SAME = 0.004
/** While it moves: how far it may be stretched or shrunk before it is painted anew. */
const STRETCH = 1.2
const SHRINK = 0.45
/** It goes back on the page when nothing has covered it for this long, so it does not change to and fro as hands and heads pass. */
const CLEAR_MS = 250

const MOST = SHARP[SHARP.length - 1]

const at = new THREE.Vector3()
const pixels = () => Math.min(3, devicePixelRatio)

export const crispLayer = (el: HTMLDivElement | null) => { host = el }
export const crispBehind = (el: HTMLDivElement | null) => { behind = el }

function hide(t: Tag) {
  if (t.shown) t.el!.style.display = 'none'
  t.shown = false
}

const up = new THREE.Vector3()
/** Makes a sprite as large in the world as it is on the page, for this one drawing. */
function grow(o: THREE.Object3D, was: THREE.Matrix4, by: number, camera: THREE.Camera) {
  was.copy(o.matrixWorld)
  if (by === 1) return
  const m = o.matrixWorld.elements
  // Upwards, so it does not cover the face
  up.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar((Math.hypot(m[4], m[5], m[6]) * (by - 1)) / 2)
  for (let i = 0; i < 8; i++) m[i] *= by
  m[12] += up.x
  m[13] += up.y
  m[14] += up.z
}

/** While the world is drawn for a mirror: names over heads are not things, so they are not in it. */
export const inMirror = { on: false }

/** Hands a label's sprite over, until the function it gives back is called. What is on it comes from `write`. */
export function crisp(sprite: THREE.Sprite) {
  const t: Tag = { sprite, w: 1, h: 1, name: false, solid: false, paint: () => {}, el: null, sharp: 0, was: 0, still: 0, exactAt: 0, query: null, asked: 0, counting: false, covered: null, coveredAt: 0, under: false, drawn: false, on: false, back: false, shown: false, left: 0, top: 0, z: 0, x: 0, y: 0, k: 0, larger: 1, depth: 0 }
  let ctx: WebGL2RenderingContext | null = null
  tags.set(sprite, t)
  const own = new THREE.Matrix4()
  sprite.onBeforeRender = (gl, _scene, camera) => {
    const mine = live?.camera === camera
    own.copy(sprite.matrixWorld)
    if (mine) {
      ctx = gl.getContext() as WebGL2RenderingContext
      listen(ctx, t)
      const fits = place(t, live!)
      t.drawn = true
      t.on = fits && t.covered === false && !t.under && performance.now() - t.coveredAt > CLEAR_MS
      t.back = fits && t.solid && !t.on
      grow(sprite, own, t.larger, camera)
    }
    const m = sprite.material
    m.opacity = inMirror.on || (mine && t.on) ? 0 : 1
    // Takes away what the canvas has there, by as much as the bubble would cover it
    m.blending = mine && t.back ? THREE.CustomBlending : THREE.NormalBlending
  }
  sprite.onAfterRender = () => { sprite.matrixWorld.copy(own) }

  // Passes only behind something, and only where there are letters. It paints nothing, but does not say so: a graphics card may skip what is switched off, and then counts nothing
  const probe = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth, alphaTest: 0.5, fog: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }))
  probe.renderOrder = sprite.renderOrder
  probe.raycast = () => {}
  probe.visible = false
  const probed = new THREE.Matrix4()
  probe.onBeforeRender = (gl, _scene, camera) => {
    probed.copy(probe.matrixWorld)
    if (live?.camera !== camera) return
    ctx = gl.getContext() as WebGL2RenderingContext
    listen(ctx, t)
    place(t, live)
    grow(probe, probed, t.larger, camera)
    if (t.asked) return
    t.query ??= ctx.createQuery()
    if (!t.query) return
    ctx.beginQuery(ctx.ANY_SAMPLES_PASSED, t.query)
    t.counting = true
    t.asked = performance.now()
  }
  probe.onAfterRender = () => {
    probe.matrixWorld.copy(probed)
    if (!t.counting) return
    ctx!.endQuery(ctx!.ANY_SAMPLES_PASSED)
    t.counting = false
  }
  t.probe = probe
  sprite.add(probe)
  Object.assign(sprite.material, { blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor })
  return () => {
    tags.delete(sprite)
    sprite.remove(probe)
    probe.material.dispose()
    sprite.onBeforeRender = sprite.onAfterRender = () => {}
    sprite.material.opacity = 1
    sprite.material.blending = THREE.NormalBlending
    if (t.query) ctx?.deleteQuery(t.query)
    if (!t.el) return
    t.el.remove()
    // Safari holds on to a canvas's memory until it is made empty
    t.el.width = t.el.height = 0
  }
}
/** What is on a label: `paint` draws it w by h. The old words stay on the page until the new ones are painted. */
export function write(sprite: THREE.Sprite, w: number, h: number, name: boolean, solid: boolean, paint: Tag['paint']) {
  const t = tags.get(sprite)
  if (t) Object.assign(t, { w, h, name, solid, paint, sharp: 0 })
}

function listen(ctx: WebGL2RenderingContext, t: Tag) {
  if (!t.asked) return
  if (ctx.getQueryParameter(t.query!, ctx.QUERY_RESULT_AVAILABLE)) {
    t.covered = !!ctx.getQueryParameter(t.query!, ctx.QUERY_RESULT)
    if (t.covered) t.coveredAt = performance.now()
    t.asked = 0
  } else if (performance.now() - t.asked > LATE_MS) {
    ctx.deleteQuery(t.query)
    t.query = null
    t.asked = 0
    // In the world it is right in any case
    t.covered = null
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
  t.larger = 1
  if (t.name) {
    const read = v.ratio < 1.5 ? READ.coarse : READ.fine
    t.larger = Math.min(read.most, Math.max(1, read.at / t.k))
    t.y -= (t.h * t.k * (t.larger - 1)) / 2
    t.k *= t.larger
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
  live = on && host && behind ? { camera, width, height, ratio: pixels() } : null
  for (const t of tags.values()) {
    t.on = t.back = t.drawn = false
    const probe = t.probe!
    probe.visible = !!live
    const { map } = t.sprite.material
    if (probe.material.map !== map) {
      // The first picture changes how the material is drawn, later ones do not
      if (!probe.material.map) probe.material.needsUpdate = true
      probe.material.map = map
    }
  }
  if (live && live.ratio !== ratioWas) {
    ratioWas = live.ratio
    for (const t of tags.values()) t.sharp = 0
  }
}

/** After it: puts on the page what was drawn see-through. */
export function closeCrisp() {
  const v = live
  live = null
  const now = performance.now()
  for (const t of tags.values()) {
    t.probe!.visible = false
    if (!v || !(t.on || t.back)) {
      hide(t)
      // Out of the picture, so nothing is known when it comes back
      if (!t.drawn && !t.asked) t.covered = null
      continue
    }
    const need = t.k * v.ratio
    if (Math.abs(need / t.was - 1) < SAME) t.still++
    else { t.still = 0; t.was = need }
    if (!t.el) {
      t.el = document.createElement('canvas')
      t.el.style.display = 'none'
    }
    const at = t.back ? behind! : host!
    if (t.el.parentNode !== at) at.append(t.el)
    let exact = Math.abs(need / t.sharp - 1) < SAME * 2
    if (!exact && t.still >= STILL && need <= MOST && now - t.exactAt > EXACT_MS) {
      paintAt(t, need)
      t.exactAt = now
      exact = true
    } else if (need > t.sharp * STRETCH || need < t.sharp * SHRINK) {
      // The largest and the smallest are as far as it goes
      const next = SHARP.find((s) => s >= need) ?? MOST
      if (next !== t.sharp) paintAt(t, next)
    }
    // One pixel of the picture on one of the screen, on whole pixels, and while it moves a little smaller or larger
    const k = exact ? 1 : need / t.sharp
    let left = t.x * v.ratio - (t.el.width * k) / 2
    let top = t.y * v.ratio - (t.el.height * k) / 2
    if (exact && t.still >= STILL) {
      // Not to and fro between two pixels
      left = Math.abs(left - t.left) < 0.8 && Number.isInteger(t.left) ? t.left : Math.round(left)
      top = Math.abs(top - t.top) < 0.8 && Number.isInteger(t.top) ? t.top : Math.round(top)
    }
    t.left = left
    t.top = top
    const s = t.el.style
    s.transform = `translate(${(left / v.ratio).toFixed(3)}px, ${(top / v.ratio).toFixed(3)}px) scale(${k.toFixed(4)})`
    // Two at about the same distance keep their order
    const z = Math.max(0, 9999 - t.depth * 4)
    if (!t.shown || Math.abs(z - t.z) > 1.5) s.zIndex = String(Math.round((t.z = z)))
    if (!t.shown) s.display = ''
    t.shown = true
  }
  // For the next picture
  const drawn = v ? [...tags.values()].filter((t) => t.drawn) : []
  for (const t of drawn) t.under = drawn.some((o) => o !== t && o.depth < t.depth && !o.on && Math.abs(o.x - t.x) < (o.w * o.k + t.w * t.k) / 2 && Math.abs(o.y - t.y) < (o.h * o.k + t.h * t.k) / 2)
}
