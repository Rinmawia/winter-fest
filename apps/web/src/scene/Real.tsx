import { useFrame, useThree } from '@react-three/fiber'
import { HILL, PIT, RN, RN_LAP, RN_RISE, RN_ROAD, STREETS, type Rect } from '@winter-fest/shared'
import { useEffect } from 'react'
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { GFX } from '../lib/gfx.ts'
import { get } from '../lib/store.ts'
import { bodyMat, bodyDepth } from './Crowd.tsx'
import { jointDepth, jointMat } from './prims.tsx'

/**
 * The Realistic level. The world is drawn as always, but into a picture of its own, and then finished on the
 * graphics card: corners get darker, wet streets mirror what stands on them, lights glow, and the colors
 * follow a film curve. Only your own view and photos go through this, the stage cam and OTB's screen do not.
 */
export const real = () => GFX[get().quality].real

/** What is wet, with how much it mirrors. */
const WET: [Rect, number][] = [
  ...STREETS.map((r): [Rect, number] => [r, 1]),
  [{ x0: -1e4, x1: 1e4, z0: RN_ROAD.z - RN_ROAD.half - RN_ROAD.walk, z1: RN_ROAD.z + RN_ROAD.half + RN_ROAD.walk }, 1],
  [PIT, 0.55],
]
const VERT = 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const quadMat = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: `varying vec2 at;\n${fragmentShader}`, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, ...more })
const LINEAR = 'vec3 linear(vec3 c) { return pow(max(c, 0.), vec3(2.2)); }\n'
const DISTANCE = 'float away(float d) { return near * far / (far - d * (far - near)); }\n'

const half = (type: THREE.TextureDataType = THREE.HalfFloatType) => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false })
const GLOWS = 5

function build() {
  const world = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) })
  // With this three.js writes the same encoded colors as on the canvas, so see-through things mix just as they do at the other levels
  world.texture.colorSpace = THREE.SRGBColorSpace
  ;(world as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true
  const light = half()
  const glows = Array.from({ length: GLOWS }, () => half())
  const seen = { tWorld: { value: world.texture }, tDepth: { value: world.depthTexture }, near: { value: 0.1 }, far: { value: 1000 } }

  /** Half size. Color: what a wet street mirrors. Alpha: how much light gets into the corner. */
  const lightMat = quadMat({
    ...seen,
    proj: { value: new THREE.Matrix4() }, unproj: { value: new THREE.Matrix4() }, toWorld: { value: new THREE.Matrix4() },
    px: { value: new THREE.Vector2() }, sky: { value: new THREE.Color() },
    wet: { value: WET.map(([r]) => new THREE.Vector4(r.x0, r.z0, r.x1, r.z1)) }, gloss: { value: WET.map(([, g]) => g) },
  }, `${LINEAR}
    uniform sampler2D tWorld, tDepth; uniform mat4 proj, unproj, toWorld; uniform vec2 px; uniform vec3 sky; uniform float near, far;
    uniform vec4 wet[${WET.length}]; uniform float gloss[${WET.length}];
    ${DISTANCE}
    vec3 place(vec2 uv, float d) { vec4 p = unproj * vec4(vec3(uv, d) * 2. - 1., 1.); return p.xyz / p.w; }
    // The middle of a full size pixel. This picture's own lie on the corners of four, and which one is read there is down to luck
    vec2 mid(vec2 uv) { return (floor(uv / px + .25) + .5) * px; }
    vec3 place(vec2 uv) { uv = mid(uv); return place(uv, texture2D(tDepth, uv).r); }
    vec2 onScreen(vec3 p) { vec4 c = proj * vec4(p, 1.); return c.xy / c.w * .5 + .5; }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
    // As hill() in park.ts, with the street going on past its ends
    float ground(vec2 p) {
      float lap = p.y < ${RN.z1.toFixed(2)} ? floor((p.x - ${RN.x0.toFixed(1)}) / ${RN_LAP.toFixed(1)}) : 0.;
      return ${HILL.toFixed(1)} * smoothstep(-62., -100., p.x - lap * ${RN_LAP.toFixed(1)}) - lap * ${RN_RISE.toFixed(1)};
    }
    void main() {
      float d = texture2D(tDepth, mid(at)).r;
      gl_FragColor = vec4(0., 0., 0., 1.);
      if (d >= 1.) return;
      vec3 p = place(mid(at), d);
      float gone = -p.z;
      if (gone > 90.) return;
      // The nearer neighbour on each side, so edges do not get a slanted normal
      vec3 r = place(at + vec2(px.x, 0.)) - p, l = p - place(at - vec2(px.x, 0.));
      vec3 u = place(at + vec2(0., px.y)) - p, b = p - place(at - vec2(0., px.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
      float dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));

      // Corners: how much of the space just above the surface is filled
      float full = 0., reach = .7;
      float size = clamp(reach * proj[1][1] * .5 / gone, px.y * 3., .16);
      for (int i = 0; i < 12; i++) {
        float a = (float(i) + dice) * 2.399963, k = sqrt((float(i) + .5) / 12.);
        vec3 v = place(at + vec2(cos(a) * px.x / px.y, sin(a)) * k * size) - p;
        float len = length(v) + 1e-4;
        full += max(0., dot(v / len, n) - .12 - .002 * gone / len) * (1. - smoothstep(reach * .5, reach * 1.6, len));
      }
      float open = clamp(1. - full / 12. * 2.6, 0., 1.);
      open = mix(open, 1., smoothstep(35., 80., gone));

      vec3 w = (toWorld * vec4(p, 1.)).xyz, wn = mat3(toWorld) * n;
      float shine = 0.;
      if (wn.y > .9 && abs(w.y - ground(w.xz)) < .3) for (int i = 0; i < ${WET.length}; i++) {
        vec2 in2 = min(w.xz - wet[i].xy, wet[i].zw - w.xz);
        shine = max(shine, gloss[i] * smoothstep(0., .5, min(in2.x, in2.y)));
      }
      if (shine > 0.) {
        // Puddles between rougher ground
        float pool = smoothstep(.32, .68, noise(w.xz * .55) * .7 + noise(w.xz * 2.3) * .3);
        vec3 tilt = vec3(noise(w.xz * 9.) - .5, 0., noise(w.xz * 9. + 40.) - .5) * mix(.034, .005, pool);
        vec3 up = normalize((vec4(normalize(vec3(0., 1., 0.) + tilt), 0.) * toWorld).xyz);
        vec3 eye = normalize(p), dir = reflect(eye, up);
        float edge = pow(1. - max(0., dot(-eye, up)), 4.);
        float k = shine * mix(.35, 1., pool) * (.13 + .72 * edge) * (1. - smoothstep(45., 85., gone));
        vec3 col = sky;
        float t = .12 + gone * .006, step = .1 + gone * .012, last = t;
        t += step * dice;
        for (int i = 0; i < 36; i++) {
          vec3 q = p + dir * t;
          if (q.z > -near) break;
          vec2 s = onScreen(q);
          if (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1.) break;
          float behind = -q.z - away(texture2D(tDepth, s).r);
          if (behind > 0. && behind < step * 1.6 + .25) {
            float a = last, c = t;
            for (int j = 0; j < 5; j++) {
              float m = (a + c) * .5; vec3 h = p + dir * m;
              if (-h.z > away(texture2D(tDepth, onScreen(h)).r)) c = m; else a = m;
            }
            s = onScreen(p + dir * c);
            vec4 hit = texture2D(tWorld, s);
            // The stage video is not in this picture, so its screen counts as a pale light
            vec3 there = mix(vec3(.16, .3, .36), linear(hit.rgb), clamp(hit.a, 0., 1.));
            vec2 rim = smoothstep(vec2(0.), vec2(.08), s) * smoothstep(vec2(0.), vec2(.08), 1. - s);
            col = mix(sky, there, rim.x * rim.y);
            break;
          }
          last = t; t += step; step *= 1.13;
        }
        gl_FragColor.rgb = min(col, vec3(4.)) * k;
        open *= 1. - .3 * shine * pool;
      }
      gl_FragColor.a = open;
    }`)

  const brightMat = quadMat({ tWorld: seen.tWorld }, `${LINEAR}
    uniform sampler2D tWorld;
    void main() { vec4 s = texture2D(tWorld, at); vec3 c = min(linear(s.rgb), vec3(3.)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.55, 1.1, l), 1.); }`)
  const tap = { tex: { value: null as THREE.Texture | null }, px: { value: new THREE.Vector2() } }
  const downMat = quadMat(tap, `uniform sampler2D tex; uniform vec2 px;
    void main() { gl_FragColor = (texture2D(tex, at) * 4. + texture2D(tex, at + px) + texture2D(tex, at - px) + texture2D(tex, at + vec2(px.x, -px.y)) + texture2D(tex, at + vec2(-px.x, px.y))) / 8.; }`)
  const upMat = quadMat(tap, `uniform sampler2D tex; uniform vec2 px;
    void main() { vec2 h = px * .5; gl_FragColor = (texture2D(tex, at + vec2(px.x, 0.)) + texture2D(tex, at - vec2(px.x, 0.)) + texture2D(tex, at + vec2(0., px.y)) + texture2D(tex, at - vec2(0., px.y))
      + 2. * (texture2D(tex, at + h) + texture2D(tex, at - h) + texture2D(tex, at + vec2(h.x, -h.y)) + texture2D(tex, at + vec2(-h.x, h.y)))) / 12.; }`, { blending: THREE.AdditiveBlending, transparent: true })

  const lastMat = quadMat({ ...seen, tLight: { value: light.texture }, tGlow: { value: glows[0].texture }, px: { value: new THREE.Vector2() } }, `${LINEAR}
    uniform sampler2D tWorld, tDepth, tLight, tGlow; uniform vec2 px; uniform float near, far;
    ${DISTANCE}
    void main() {
      vec4 s = texture2D(tWorld, at);
      vec3 c = linear(s.rgb);
      // The half size picture is grainy: averaged here, over what lies at the same distance
      float d = away(texture2D(tDepth, at).r), sum = 0.;
      vec4 l = vec4(0.);
      for (int i = 0; i < 16; i++) {
        vec2 uv = at + (vec2(float(i % 4), float(i / 4)) - 1.5) * px;
        float k = 1e-3 + max(0., 1. - abs(away(texture2D(tDepth, uv).r) - d) / (.03 * d + .05));
        l += texture2D(tLight, uv) * k; sum += k;
      }
      l /= sum;
      // What shines by itself stays bright in a corner
      c = c * mix(l.a, 1., smoothstep(.45, .95, max(c.r, max(c.g, c.b)))) + l.rgb;
      c += texture2D(tGlow, at).rgb * .035;
      vec3 f = c * 1.02;
      f = clamp(f * (2.51 * f + .03) / (f * (2.43 * f + .59) + .14), 0., 1.);
      c = mix(min(c, 1.), f, .7);
      vec2 q = at - .5;
      c *= 1. - .38 * smoothstep(.12, .62, dot(q, q));
      c = pow(c, vec3(1. / 2.2)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
      gl_FragColor = vec4(c, s.a);
    }`)
  return { world, light, glows, seen, lightMat, brightMat, downMat, upMat, lastMat, tap, quad: new FullScreenQuad() }
}
let kit: ReturnType<typeof build> | null = null

const size = new THREE.Vector2()
function fitTo(k: NonNullable<typeof kit>, w: number, h: number) {
  if (k.world.width === w && k.world.height === h) return
  k.world.setSize(w, h)
  k.light.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
  k.glows.forEach((g, i) => g.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))))
  k.lightMat.uniforms.px.value.set(1 / w, 1 / h)
  k.lastMat.uniforms.px.value.set(1 / w, 1 / h)
}

/** Draws your own view onto the canvas, finished if the level asks for it. */
export function drawView(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  if (!real()) return gl.render(scene, camera)
  const k = (kit ??= build())
  gl.getDrawingBufferSize(size)
  fitTo(k, size.x, size.y)
  const pass = (m: THREE.Material, to: THREE.WebGLRenderTarget | null) => {
    k.quad.material = m
    gl.setRenderTarget(to)
    k.quad.render(gl)
  }
  gl.shadowMap.needsUpdate = true
  gl.setRenderTarget(k.world)
  gl.render(scene, camera)

  const c = camera as THREE.PerspectiveCamera
  k.seen.near.value = c.near
  k.seen.far.value = c.far
  const u = k.lightMat.uniforms
  u.proj.value.copy(c.projectionMatrix)
  u.unproj.value.copy(c.projectionMatrixInverse)
  u.toWorld.value.copy(c.matrixWorld)
  if (scene.background instanceof THREE.Color) u.sky.value.copy(scene.background)
  pass(k.lightMat, k.light)

  pass(k.brightMat, k.glows[0])
  const from = (t: THREE.WebGLRenderTarget) => {
    k.tap.tex.value = t.texture
    k.tap.px.value.set(1 / t.width, 1 / t.height)
  }
  for (let i = 1; i < GLOWS; i++) { from(k.glows[i - 1]); pass(k.downMat, k.glows[i]) }
  // The way back up adds each size to the next, so they must not be wiped first
  const wipe = gl.autoClear
  gl.autoClear = false
  for (let i = GLOWS - 1; i > 0; i--) { from(k.glows[i]); pass(k.upMat, k.glows[i - 1]) }
  gl.autoClear = wipe
  pass(k.lastMat, null)
}

const MARK_MS = 700
/** Turns shadows on, and has everything solid throw one. New things join within a second. */
export function RealShadows() {
  const { gl, scene } = useThree()
  useEffect(() => {
    gl.shadowMap.enabled = true
    gl.shadowMap.type = THREE.PCFShadowMap
    // Once a frame, for your own view. The stage cam uses the same ones
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    return () => {
      gl.shadowMap.enabled = false
      if (!kit) return
      // Some hundred megabytes on a big screen
      for (const t of [kit.world, kit.light, ...kit.glows]) t.dispose()
      kit.world.depthTexture?.dispose()
      for (const m of [kit.lightMat, kit.brightMat, kit.downMat, kit.upMat, kit.lastMat]) m.dispose()
      kit.quad.dispose()
      kit = null
    }
  }, [gl])
  useEffect(() => {
    const mark = () => scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh || Array.isArray(m.material)) return
      const lit = m.material.type === 'MeshLambertMaterial' || m.material.type === 'MeshStandardMaterial'
      m.receiveShadow = lit
      m.castShadow = lit && !m.material.transparent
      if (m.material === jointMat) m.customDepthMaterial = jointDepth
      else if (m.material === bodyMat) m.customDepthMaterial = bodyDepth
    })
    mark()
    const t = setInterval(mark, MARK_MS)
    return () => clearInterval(t)
  }, [scene])
  return null
}

/** Half the width of the ground that has shadows, in metres. */
const AROUND = 36
const MAP = 4096
const spot = new THREE.Vector3()
const ahead = new THREE.Vector3()
const side = new THREE.Vector3()
const over = new THREE.Vector3()
/** Lets the moon's shadows follow the camera. `from` is the way to the moon, one metre long. */
export function aimMoon(moon: THREE.DirectionalLight, camera: THREE.Camera, from: THREE.Vector3, on: boolean) {
  const s = moon.shadow
  if (s.mapSize.x !== MAP) {
    s.mapSize.set(MAP, MAP)
    Object.assign(s.camera, { left: -AROUND, right: AROUND, top: AROUND, bottom: -AROUND, near: 1, far: 220 })
    s.camera.updateProjectionMatrix()
    s.bias = -0.0004
    s.normalBias = 0.03
    s.radius = 2.2
  }
  s.intensity = on ? 1 : 0
  camera.getWorldDirection(ahead).setY(0).normalize()
  spot.copy(camera.position).addScaledVector(ahead, AROUND * 0.6)
  // In whole steps of the map, or the edges of the shadows would crawl as you walk
  side.set(0, 1, 0).cross(from).normalize()
  over.copy(from).cross(side)
  const step = (AROUND * 2) / MAP
  const a = spot.dot(side), b = spot.dot(over)
  spot.addScaledVector(side, Math.round(a / step) * step - a).addScaledVector(over, Math.round(b / step) * step - b)
  moon.target.position.copy(spot)
  moon.target.updateMatrixWorld()
  moon.position.copy(spot).addScaledVector(from, 110)
}

/** Says so, once, when this is too much for the device. The level was picked by hand, so it stays. */
export function useTooSlow(tell: () => void) {
  useEffect(() => { Object.assign(slow, { n: 0, ms: 0, bad: 0, told: false }) }, [])
  useFrame((_, dt) => {
    if (slow.told || !real() || dt > 0.5) return
    slow.ms += dt * 1000
    slow.n++
    if (slow.ms < 8000) return
    if ((slow.n * 1000) / slow.ms < 24 && ++slow.bad >= 2) { slow.told = true; tell() }
    else if ((slow.n * 1000) / slow.ms >= 24) slow.bad = 0
    slow.n = slow.ms = 0
  })
}
const slow = { n: 0, ms: 0, bad: 0, told: false }
