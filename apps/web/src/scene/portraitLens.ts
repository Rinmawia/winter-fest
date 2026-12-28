import { sizeOf, tallOf } from '@winter-fest/shared'
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { drone, inAir } from '../lib/drone.ts'
import { filming } from '../lib/filming.ts'
import { GFX } from '../lib/gfx.ts'
import { portrait } from '../lib/portrait.ts'
import { type Ent, cam, ents, me } from '../lib/runtime.ts'
import { get } from '../lib/store.ts'
import { where } from '../lib/track.ts'

/**
 * Portrait mode, and the drone's depth of field. The world is drawn into a picture that also knows how far away everything is, and whatever is
 * off the focus distance is spread over a disc, as a real lens does. Works at half size, only inside the
 * camera's window, and holds no memory while both are off.
 */

/** Size of the disc for something endlessly far away, as a share of the picture's height, and the most it can get, with the depth slider half way. */
const OPEN = 0.014
const MOST = 0.028
/** Further off than this (metres) the background softens less, as with a real lens. */
const CLOSE = 5
/** How many points of the disc are looked up for each pixel, on screen and in a photo. */
const TAPS = { live: 40, shot: 150 }

const VERT = 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const mat = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: `varying vec2 at;\n${fragmentShader}`, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false })

const DISC = `
  uniform float near, far, focus, slack, open, most;
  float away(float d) { return near * far / (far - d * (far - near)); }
  // Radius of the disc, as a share of the most it can be
  float disc(float d) { return min(1., open * max(0., abs(d - focus) - slack) / d / most * (d < focus ? .6 : 1.)); }
  bool outside(vec2 p, vec4 f, float by) { return p.x < f.x - by || p.y < f.y - by || p.x > f.z + by || p.y > f.w + by; }`
const OUT = 'layout(location = 0) out vec4 color; layout(location = 1) out vec4 info;'

/** A picture for the colors and one for the numbers: distance, disc, and how much something nearer spills over it. */
function pair(type: THREE.TextureDataType) {
  const t = new THREE.WebGLRenderTarget(1, 1, { count: 2, type, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  t.textures[1].type = THREE.UnsignedByteType
  return t
}
/** Holds the same encoded colors as the canvas would, so see-through things mix the same. See Real.tsx. */
function canvasLike(samples: number, depth: boolean) {
  const t = new THREE.WebGLRenderTarget(1, 1, { samples, depthBuffer: depth, internalFormat: 'RGBA8', ...(depth ? { depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) } : {}) })
  t.texture.colorSpace = THREE.SRGBColorSpace
  ;(t as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true
  return t
}
/** Places looked up at once to find the focus: nine around a point, then the people it could be. */
const POINTS = 13
const FACES = 4

function build(gl: THREE.WebGLRenderer, smooth: boolean) {
  const fine = gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float')
  const half = [0, 1, 2].map(() => pair(fine ? THREE.HalfFloatType : THREE.UnsignedByteType))
  const see = {
    tWorld: { value: null as THREE.Texture | null }, tDepth: { value: null as THREE.Texture | null },
    near: { value: 0.1 }, far: { value: 400 }, focus: { value: 2 }, slack: { value: 0.4 }, open: { value: OPEN }, most: { value: MOST },
    frame: { value: new THREE.Vector4() },
    // Lights are brighter than a screen can show. This gives some of it back, so they turn into bright discs and not grey ones
    lift: { value: fine ? 0.8 : 0 },
  }
  const from = { tColor: { value: null as THREE.Texture | null }, tInfo: { value: null as THREE.Texture | null }, px: { value: new THREE.Vector2() }, reach: { value: 1 }, frame: see.frame }

  /** Half size. Of four pixels, the ones out of focus count the most: the sharp ones are never taken from here. */
  const smallMat = mat(see, `${OUT}${DISC}
    uniform sampler2D tWorld, tDepth; uniform vec4 frame; uniform float lift;
    void main() {
      color = vec4(0.); info = vec4(0.);
      if (outside(at, frame, .03)) return;
      ivec2 p = ivec2(gl_FragCoord.xy) * 2, end = textureSize(tWorld, 0) - 1;
      float sum = 0., big = -1., dist = 0.;
      for (int i = 0; i < 4; i++) {
        ivec2 q = min(p + ivec2(i & 1, i >> 1), end);
        float d = away(texelFetch(tDepth, q, 0).r), c = disc(d), k = c + .02;
        vec4 s = texelFetch(tWorld, q, 0);
        s.rgb = pow(s.rgb, vec3(2.2));
        s.rgb /= 1. - lift * max(s.r, max(s.g, s.b));
        color += s * k; sum += k;
        if (c > big) { big = c; dist = d; }
      }
      color /= sum;
      info = vec4(dist / (dist + 4.), big, 0., 1.);
    }`)

  const discMat = mat({ ...from, taps: { value: TAPS.live } }, `${OUT}
    uniform sampler2D tColor, tInfo; uniform vec2 px; uniform float reach; uniform int taps; uniform vec4 frame;
    void main() {
      color = vec4(0.); info = vec4(0.);
      if (at.x < frame.x - .01 || at.y < frame.y - .01 || at.x > frame.z + .01 || at.y > frame.w + .01) return;
      vec4 mine = texture(tInfo, at);
      float own = mine.g * reach, spill = 0., wide = own;
      vec4 sum = texture(tColor, at);
      float n = 1.;
      // How far to look: over its own disc, or further if something nearer spreads over this pixel
      float span = own;
      for (int i = 0; i < 20; i++) {
        float r = reach * sqrt((float(i) + .5) / 20.), a = float(i) * 2.399963;
        vec2 it = texture(tInfo, at + vec2(cos(a), sin(a)) * r * px).rg;
        if (it.r < mine.r - .004 && it.g * reach > r - 1.) span = max(span, it.g * reach);
      }
      color = sum; info = vec4(mine.rg, 0., 1.);
      if (span < .4) return;
      for (int i = 0; i < taps; i++) {
        float r = span * sqrt((float(i) + .5) / float(taps)), a = float(i) * 2.399963;
        vec2 uv = at + vec2(cos(a), sin(a)) * r * px;
        vec2 it = texture(tInfo, uv).rg;
        float size = it.g * reach;
        bool behind = it.r > mine.r - .004;
        // What lies behind cannot spread over something sharp in front of it
        if (behind) size = min(size, own * 2.);
        float m = smoothstep(r - .75, r + .75, size);
        sum += mix(sum / n, texture(tColor, uv), m);
        n += 1.;
        if (!behind && size > own + .5) { spill += m; wide = max(wide, size * m); }
      }
      color = sum / n;
      info = vec4(mine.r, wide / reach, clamp(spill / float(taps) * 5., 0., 1.), 1.);
    }`)

  /** Fills in what lies between the points of the disc. */
  const fillMat = mat({ ...from, gap: { value: 0.15 } }, `${OUT}
    uniform sampler2D tColor, tInfo; uniform vec2 px; uniform float reach, gap; uniform vec4 frame;
    void main() {
      color = texture(tColor, at); info = texture(tInfo, at);
      float r = info.g * reach * gap;
      if (r < .3) return;
      vec4 sum = color; float n = 1.;
      for (int i = 0; i < 12; i++) {
        float a = float(i) * 2.399963;
        vec2 uv = at + vec2(cos(a), sin(a)) * r * sqrt((float(i) + .5) / 12.) * 1.3 * px;
        float k = smoothstep(.3, .8, texture(tInfo, uv).g / info.g);
        sum += texture(tColor, uv) * k; n += k;
      }
      color = sum / n;
    }`)

  const lastMat = mat({ ...see, ...from, height: { value: 1 } }, `layout(location = 0) out vec4 color;${DISC}
    uniform sampler2D tWorld, tDepth, tColor, tInfo; uniform vec4 frame; uniform float lift, height;
    void main() {
      color = texture(tWorld, at);
      if (outside(at, frame, 0.)) return;
      // The four small pixels around this one, those that are soft first, or a sharp outline would leak into the background
      ivec2 end = textureSize(tColor, 0) - 1;
      vec2 p = at * vec2(end + 1) - .5, f = fract(p);
      vec4 soft = vec4(0.);
      float sum = 0., spill = 0., d = away(texture(tDepth, at).r), here = d / (d + 4.);
      for (int i = 0; i < 4; i++) {
        ivec2 o = ivec2(i & 1, i >> 1), q = clamp(ivec2(floor(p)) + o, ivec2(0), end);
        float k = (o.x == 1 ? f.x : 1. - f.x) * (o.y == 1 ? f.y : 1. - f.y);
        vec4 it = texelFetch(tInfo, q, 0);
        // A small pixel on the outline of something near and soft belongs to that thing
        spill += max(it.b, it.r < here - .004 ? smoothstep(.4, 1.8, it.g * most * height) : 0.) * k;
        k *= it.g + .01;
        soft += texelFetch(tColor, q, 0) * k; sum += k;
      }
      soft /= max(sum, 1e-5);
      soft.rgb /= 1. + lift * max(soft.r, max(soft.g, soft.b));
      float dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
      soft.rgb = pow(max(soft.rgb, 0.), vec3(1. / 2.2)) + dice / 255. * soft.a;
      float k = max(spill, smoothstep(.4, 1.8, disc(d) * most * height));
      color = mix(color, soft, k);
    }`)

  /** Writes how far away the asked places are, packed into bytes the page can read. */
  const pickMat = mat({ tDepth: see.tDepth, pts: { value: Array.from({ length: POINTS }, () => new THREE.Vector2()) } }, `layout(location = 0) out vec4 color;
    uniform sampler2D tDepth; uniform vec2 pts[${POINTS}];
    void main() {
      float d = min(texture(tDepth, pts[int(gl_FragCoord.x)]).r, .9999999);
      vec3 b = fract(d * vec3(1., 255., 65025.));
      color = vec4(b - vec3(b.yz / 255., 0.), 1.);
    }`)
  const picks = new THREE.WebGLRenderTarget(POINTS, 1, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  return { smooth, world: canvasLike(smooth ? 4 : 0, true), flat: canvasLike(0, false), half, picks, see, from, smallMat, discMat, fillMat, lastMat, pickMat, quad: new FullScreenQuad() }
}
type Kit = ReturnType<typeof build>
let kit: Kit | null = null

const flying = () => drone.on && drone.soft
const phoned = () => portrait.on && cam.photo && !cam.booth
/** For the picture being drawn now: a minimized drone's and your own are asked about in turn, see droneCam.ts. */
export const portraitOn = () => (drone.on ? drone.soft : phoned())
/** Either of the two needs it, so it has to stay. */
export const lensWanted = () => (inAir() && drone.soft) || phoned()
const WHOLE = { x0: 0, y0: 0, x1: 1, y1: 1 }
/** The part of the page that is worked on: the drone's picture is all of it. */
export const lensFrame = () => (flying() ? WHOLE : portrait.frame)

const size = new THREE.Vector2()
/** The picture to draw the world into: with its own distances, or without if there is one that knows them already. */
export function openLens(gl: THREE.WebGLRenderer, depth: boolean) {
  const smooth = GFX[get().quality].aa || get().droneRec
  if (kit && kit.smooth !== smooth) closeLens()
  const k = (kit ??= build(gl, smooth))
  gl.getDrawingBufferSize(size)
  const t = depth ? k.world : k.flat
  if (t.width !== size.x || t.height !== size.y) t.setSize(size.x, size.y)
  const w = Math.ceil(size.x / 2)
  const h = Math.ceil(size.y / 2)
  if (k.half[0].width !== w || k.half[0].height !== h) for (const p of k.half) p.setSize(w, h)
  return t
}
/** Gives the memory back. */
export function closeLens() {
  if (!kit) return
  for (const t of [kit.world, kit.flat, kit.picks, ...kit.half]) t.dispose()
  kit.world.depthTexture?.dispose()
  for (const m of [kit.smallMat, kit.discMat, kit.fillMat, kit.lastMat, kit.pickMat]) m.dispose()
  kit.quad.dispose()
  kit = null
  Object.assign(aim, { on: null, asked: 0, last: 0 })
  portrait.spot = null
}

/** Somebody, who is followed as they move, or a place. */
type Focus = { who: Ent } | { at: THREE.Vector3 }
const newAim = () => ({
  on: null as Focus | null,
  /** In focus now: how far, and how much before and behind it stays sharp. */
  far: 2, slack: 0.4,
  /** Which question is the latest, and when it was asked. */
  n: 0, asked: 0, last: 0,
})
/** The drone and your own camera each have their focus. */
const aims = { drone: newAim(), own: newAim() }
let aim = aims.own
const v = new THREE.Vector3()
const bodySize = (e: Ent) => sizeOf(tallOf(get().players[e.id]?.look))
const face = (e: Ent, out: THREE.Vector3, up = 1.5) => out.set(e.pos.x, e.pos.y + up * bodySize(e), e.pos.z)
const inFrame = (x: number, y: number, by = 0) => { const f = lensFrame(); return x > f.x0 - by && x < f.x1 + by && y > f.y0 - by && y < f.y1 + by }
/** Whose body this point is on. */
function whose(p: THREE.Vector3, flown: boolean): Ent | null {
  let best: Ent | null = null
  let score = 0.8
  for (const e of [me, ...ents.values()]) {
    if (e === me && !cam.selfie && !cam.kite && !flown) continue
    const s = bodySize(e)
    const d = Math.hypot(p.x - e.pos.x, p.z - e.pos.z) / s
    if (d < score && p.y > e.pos.y - 0.2 && p.y < e.pos.y + 2.4 * s) { best = e; score = d }
  }
  return best
}

/** Asks the graphics card what is at a point of the picture. The answer comes a few frames later, so nothing waits for it. */
function ask(gl: THREE.WebGLRenderer, k: Kit, camera: THREE.PerspectiveCamera, x: number, y: number, tap: boolean) {
  // Which of the two asked, as the answer comes when neither is being drawn
  const mine = aim
  const flown = drone.on
  const n = ++mine.n
  const pts = k.pickMat.uniforms.pts.value as THREE.Vector2[]
  // About a fingertip
  const f = lensFrame()
  const r = (f.y1 - f.y0) * 0.008
  for (let i = 0; i < 9; i++) pts[i].set(x + ((i % 3) - 1) * (r * size.y) / size.x, y + (Math.floor(i / 3) - 1) * r)
  // Left to itself, the camera looks for people near the middle first
  const people: { e: Ent; d: number; off: number; x: number; y: number }[] = []
  if (!tap) {
    for (const e of drone.on ? [me, ...ents.values()] : ents.values()) {
      face(e, v, 1.2).applyMatrix4(camera.matrixWorldInverse)
      const d = -v.z
      if (d < 0.4 || d > (drone.on ? 25 * Math.max(1, drone.lens) : 14 * Math.max(1, cam.lens))) continue
      v.applyMatrix4(camera.projectionMatrix)
      const px = (v.x + 1) / 2
      const py = (v.y + 1) / 2
      if (inFrame(px, py)) people.push({ e, d, off: Math.hypot((px - x) * size.x, (py - y) * size.y) / size.y + d * 0.02, x: px, y: py })
    }
    people.sort((a, b) => a.off - b.off).splice(FACES)
  }
  for (let i = 0; i < FACES; i++) pts[9 + i].set(people[i]?.x ?? x, people[i]?.y ?? y)
  const was = gl.getRenderTarget()
  k.quad.material = k.pickMat
  gl.setRenderTarget(k.picks)
  k.quad.render(gl)
  gl.setRenderTarget(was)
  // The camera may have moved on by the time the answer is here
  const back = camera.projectionMatrixInverse.clone().premultiply(camera.matrixWorld)
  const eye = camera.matrixWorldInverse.clone()
  void gl.readRenderTargetPixelsAsync(k.picks, 0, 0, POINTS, 1, new Uint8Array(POINTS * 4)).then((b) => {
    if (n !== mine.n || (flown ? !inAir() || !drone.soft : !phoned()) || (!flown && (tap ? portrait.auto : !portrait.auto))) return
    const depth = (i: number) => (b[i * 4] + b[i * 4 + 1] / 255 + b[i * 4 + 2] / 65025) / 255
    const place = (px: number, py: number, d: number) => new THREE.Vector3(px * 2 - 1, py * 2 - 1, d * 2 - 1).applyMatrix4(back)
    const seen = people.find((p, i) => Math.abs(-place(p.x, p.y, depth(9 + i)).applyMatrix4(eye).z - p.d) < 0.9)
    if (seen) return void (mine.on = { who: seen.e })
    let d = 1
    for (let i = 0; i < 9; i++) d = Math.min(d, depth(i))
    const at = place(x, y, Math.min(d, 0.99999))
    const who = whose(at, flown)
    mine.on = who ? { who } : { at }
  }).catch(() => { /* the next one may work */ })
}

const AGAIN_MS = 300
function refocus(gl: THREE.WebGLRenderer, k: Kit, camera: THREE.PerspectiveCamera, shot: boolean) {
  const now = performance.now()
  const dt = Math.min(0.1, (now - aim.last) / 1000)
  const fresh = !aim.last
  aim.last = now
  let size = 0
  const star = filming.focus ? ents.get(filming.focus) : undefined
  if (star) aim.on = { who: star }
  else if (drone.on) {
    // What it tracks is what is sharp. Otherwise whoever or whatever is in the middle
    const t = drone.target
    if (t) {
      aim.n++
      if (t.kind === 'player') aim.on = { who: t.id === me.id ? me : (ents.get(t.id) ?? me) }
      else {
        if (where(t, v)) aim.on = { at: v.clone() }
        size = t.r * 0.7
      }
    } else if (!shot && now - aim.asked > AGAIN_MS) {
      aim.asked = now
      ask(gl, k, camera, 0.5, 0.5, false)
    }
  } else if (!shot) {
    if (portrait.tap) {
      portrait.auto = false
      ask(gl, k, camera, portrait.tap.x, portrait.tap.y, true)
      portrait.tap = null
    } else if (portrait.auto) {
      if (cam.selfie) { aim.n++; aim.on = { who: me } }
      else if (now - aim.asked > AGAIN_MS) {
        aim.asked = now
        const f = portrait.frame
        ask(gl, k, camera, (f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, false)
      }
    }
  }
  const on = aim.on
  portrait.spot = null
  if (!on) return
  if ('who' in on && on.who !== me && ents.get(on.who.id) !== on.who) { aim.on = null; portrait.auto = true; return }
  if ('who' in on) face(on.who, v)
  else v.copy(on.at)
  v.applyMatrix4(camera.matrixWorldInverse)
  const to = Math.max(0.4, -v.z)
  const behind = v.z > 0
  v.applyMatrix4(camera.projectionMatrix)
  const x = (v.x + 1) / 2
  const y = (v.y + 1) / 2
  if (!behind && inFrame(x, y)) portrait.spot = { x, y }
  // Turned away from what was tapped: the camera chooses again
  else if (!drone.on && !shot && !portrait.auto && (behind || !inFrame(x, y, 0.08))) return void (portrait.auto = true)
  const slack = 'who' in on ? 0.42 : Math.max(size, 0.12 + to * 0.05)
  // Eased the way a lens turns: slower close by
  const e = fresh ? 1 : shot ? 0 : 1 - Math.exp(-9 * dt)
  aim.far = 1 / (1 / aim.far + (1 / to - 1 / aim.far) * e)
  aim.slack += (slack - aim.slack) * e
}
const depth = () => (drone.on ? drone.depth : portrait.depth) / 50
/** How many times as long as the usual lens. The drone's starts out a little longer. */
let focal = 1
const most = () => Math.max(1e-4, MOST * depth())
const opening = () => Math.min(most(), OPEN * depth() * focal * Math.min(1, Math.sqrt(CLOSE / aim.far)))

/** From the sharp picture and its distances to the canvas. */
export function throughLens(gl: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, color: THREE.Texture, depth: THREE.Texture, shot: boolean) {
  const k = kit!
  aim = drone.on ? aims.drone : aims.own
  const s = k.see
  s.tWorld.value = color
  s.tDepth.value = depth
  s.near.value = camera.near
  s.far.value = camera.far
  focal = drone.on ? Math.tan(Math.PI * 58 / 360) / Math.tan((camera.fov * Math.PI) / 360) : cam.lens
  refocus(gl, k, camera, shot)
  s.focus.value = aim.far
  s.slack.value = aim.slack
  s.open.value = opening()
  s.most.value = most()
  const f = lensFrame()
  s.frame.value.set(f.x0, f.y0, f.x1, f.y1)
  const taps = shot ? TAPS.shot : TAPS.live
  const tall = (f.y1 - f.y0) * size.y
  k.discMat.uniforms.taps.value = taps
  k.fillMat.uniforms.gap.value = 1.1 / Math.sqrt(taps)
  k.lastMat.uniforms.height.value = tall
  k.from.px.value.set(1 / k.half[0].width, 1 / k.half[0].height)
  k.from.reach.value = Math.max(1, (most() * tall) / 2)
  const pass = (m: THREE.Material, src: THREE.WebGLRenderTarget | null, to: THREE.WebGLRenderTarget | null) => {
    if (src) [k.from.tColor.value, k.from.tInfo.value] = src.textures
    k.quad.material = m
    gl.setRenderTarget(to)
    k.quad.render(gl)
  }
  pass(k.smallMat, null, k.half[0])
  pass(k.discMat, k.half[0], k.half[1])
  pass(k.fillMat, k.half[1], k.half[2])
  pass(k.lastMat, k.half[2], null)
}

/** How soft something this far away is, in pixels of a picture this tall. For the stage video, which lies behind the canvas. */
export function softness(d: number, tall: number) {
  if (!kit || !portraitOn()) return 0
  return Math.min(most(), (opening() * Math.max(0, Math.abs(d - aim.far) - aim.slack)) / d * (d < aim.far ? 0.6 : 1)) * tall
}
