import { useFrame } from '@react-three/fiber'
import { airplane, dice, flock, shootingStar, hillStar } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { cam } from '../lib/runtime.ts'
import { GFX } from '../lib/gfx.ts'
import { followWeather, sky, skyNow, stepSky } from '../lib/sky.ts'
import { STARS, starGlow, starWay } from '../lib/stars.ts'
import { get, useStore } from '../lib/store.ts'
import { feed } from './feed.ts'
import { onPeak, peakNight, wild, valley } from '../lib/wild.ts'
import { useLook } from './Areas.tsx'
import { aimMoon } from './Real.tsx'

/**
 * Everything over the fest: the light from the sun or the moon, the sky itself with its clouds, stars and moon,
 * and what comes by now and then. lib/sky.ts says what it all looks like at this moment.
 */

/** For things that are infinitely far away: they turn with the camera and never get closer. Written at the far end, so anything solid covers them. */
export const FAR_AWAY = 'vec4 farAway(vec3 way) { vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * way, 1.); return vec4(p.xy, p.w * .99999, p.w); }\n'
/** The sky's colors are mixed as they look on screen, and turned into light at the end. */
export const TO_SCREEN = 'gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.), vec3(2.2));\n#include <colorspace_fragment>\n'

/** The sky without clouds, sun and moon, looking along `d`. The far mountains fade into the same color, see Ranges.tsx. */
export const CLEAR_SKY = `
  // How far round the horizon from the sun: 1 under it, 0 across from it
  float roundFrom(vec3 d, vec3 sun) { return dot(normalize(d.xz + 1e-5), normalize(sun.xz + 1e-5)) * .5 + .5; }
  float lowSun(float alt) { return smoothstep(-13., -3., alt) * (1. - smoothstep(6., 18., alt)); }
  vec3 clearSky(vec3 d, vec3 top, vec3 mid, vec3 low, vec3 glow, vec3 sun, float alt, float lone) {
    float h = max(d.y, 0.);
    vec3 c = mix(low, mid, smoothstep(0., .3, h));
    c = mix(c, top, smoothstep(.12, .85, h));
    // On the peak, far from every lamp, the night is nearly black
    c = mix(c, c * vec3(.42, .22, .32), lone * smoothstep(0., .3, h));
    // Low sun: fire along the horizon under it, and a band of pink across from it
    float near = roundFrom(d, sun), dusk = lowSun(alt);
    c = mix(c, glow, near * near * near * exp(-h * 4.2) * (.25 + .7 * dusk));
    c = mix(c, vec3(.86, .56, .66), .4 * dusk * (1. - near) * smoothstep(.02, .14, h) * (1. - smoothstep(.16, .42, h)));
    float at = max(dot(d, sun), 0.);
    return c + glow * (pow(at, 14.) * .22 + pow(at, 180.) * .35) * smoothstep(-3., 0., alt);
  }`

const CLOUDS = 256
/** Soft, seamless noise in which every value is as common as any other, so "half covered" is just that. */
function cloudNoise() {
  const n = CLOUDS
  const v = new Float32Array(n * n)
  for (let o = 0, cells = 4, amp = 1; o < 6; o++, cells *= 2, amp *= 0.52) {
    const at = (x: number, y: number) => dice((y % cells) * cells + (x % cells), 60 + o)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const fx = (x / n) * cells, fy = (y / n) * cells
      const ix = Math.floor(fx), iy = Math.floor(fy)
      const u = (fx - ix) ** 2 * (3 - 2 * (fx - ix)), w = (fy - iy) ** 2 * (3 - 2 * (fy - iy))
      v[y * n + x] += amp * ((at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - w) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * w)
    }
  }
  const order = Array.from(v.keys()).sort((a, b) => v[a] - v[b])
  const px = new Uint8Array(n * n)
  order.forEach((i, rank) => { px[i] = (rank / order.length) * 255 })
  const tex = new THREE.DataTexture(px, n, n, THREE.RedFormat)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}
let noise: THREE.DataTexture | null = null
export const noiseTex = () => (noise ??= cloudNoise())

const base = { light: [1.45, 1.6], lite: [2, 2.05], real: [0.95, 1.15] } as const

/**
 * The sun by day and the moon by night, from the same lamp: another one would mean making every material
 * again. While you frame a photo it swings round behind the camera, as a fill light for selfies, though not in
 * the dark of the riverside, and as the flash, so neither needs an extra lamp.
 */
export function SkyLight() {
  const real = useStore((s) => GFX[s.quality].real)
  // Without lamps the sky has to light the ground by itself. Shadows need the sun and moon to be stronger than the sky
  const [night, day] = useStore((s) => GFX[s.quality].lamps) ? (real ? base.real : base.light) : base.lite
  const above = useRef<THREE.HemisphereLight>(null!)
  const lamp = useRef<THREE.DirectionalLight>(null!)
  useEffect(followWeather, [])
  useFrame(({ camera, scene }) => {
    stepSky()
    // As bright as this player likes it
    const bright = get().scene.light / 100
    const bolt = lightning()
    const sun = sky.sunny * (real ? 3 : 2.3)
    // Up on the hill no town lights the night, so the sky does not either
    const down = valley(camera.position) * sky.dark
    // At the riverside the flash is a torch that lights what is near, see Torch.tsx, and not the whole valley
    const flash = cam.photo && get().light && down < 0.3
    const lone = 1 - 0.42 * wild(camera.position) * sky.dark - 0.33 * down
    above.current.intensity = (THREE.MathUtils.lerp(night * lone, day + 0.45 * (1 - sky.sunny), sky.day) + (flash ? 0.1 : 0) + bolt * 0.7) * bright
    above.current.color.setRGB(...sky.color.above.toArray(), THREE.SRGBColorSpace)
    above.current.groundColor.setRGB(...sky.color.below.toArray(), THREE.SRGBColorSpace)
    const natural = Math.max(sun, sky.moony * (real ? 0.8 : 0.45) * (1 - 0.6 * down))
    // At the riverside by night a selfie is as dark as the place itself, and only the flash makes it brighter (Rin, 2026-12-27)
    const soft = cam.photo && (cam.selfie || cam.kite) ? (cam.kite ? 0.8 : 1.6) * (1 - down) : 0
    const fill = flash || (soft > 0 && (down < 0.05 || soft > natural))
    lamp.current.intensity = Math.max(flash ? 1.9 : soft, natural) * bright
    if (fill) lamp.current.color.set('#fff1de')
    else lamp.current.color.setRGB(...sky.light.toArray(), THREE.SRGBColorSpace)
    if (fill) camera.getWorldDirection(from).negate()
    else from.copy(sky.from)
    // A flash right behind the camera would only throw shadows nobody sees
    if (real) aimMoon(lamp.current, camera, from, !fill)
    else {
      lamp.current.position.copy(from).multiplyScalar(50)
      lamp.current.target.position.set(0, 0, 0)
      lamp.current.target.updateMatrixWorld()
    }
    for (const c of [scene.background as THREE.Color, (scene.fog as THREE.Fog).color]) c.setRGB(...sky.color.fog.toArray(), THREE.SRGBColorSpace)
  }, -1)
  return (
    <>
      <hemisphereLight ref={above} args={['#c3d3f2', '#34435c', 1.45]} />
      <directionalLight ref={lamp} castShadow={real} />
    </>
  )
}
const from = new THREE.Vector3()

/** Far lightning lights up the clouds now and then, softly and never in a quick row. 0 to 1. */
export function lightning(): number {
  if (!sky.thunder) return 0
  const now = skyNow()
  const n = Math.floor(now / 9000)
  const t = (now - n * 9000 - dice(n, 70) * 7000) / 700
  return dice(n, 71) < 0.7 && t > 0 && t < 1 ? Math.sin(t * Math.PI) ** 2 : 0
}

/** The sky itself, all in one shape: colors, the sun, the moon as it is tonight, and clouds. Drawn after everything solid, so it is only worked out where it shows. */
export function Dome() {
  const lite = useStore((s) => GFX[s.quality].lite)
  const mesh = useMemo(() => {
    const u = {
      top: { value: sky.color.top }, mid: { value: sky.color.mid }, low: { value: sky.color.low }, glow: { value: sky.color.glow }, fog: { value: sky.color.fog },
      lit: { value: sky.color.cloudLit }, dim: { value: sky.color.cloudDark },
      sun: { value: sky.sun }, moon: { value: sky.moon }, alt: { value: 0 }, dark: { value: 1 }, cover: { value: 0 }, mist: { value: 0 }, bolt: { value: 0 }, lone: { value: 0 }, hill: { value: 0 },
      drift: { value: new THREE.Vector2() }, tNoise: { value: noiseTex() },
    }
    const m = new THREE.ShaderMaterial({
      uniforms: u, side: THREE.BackSide, depthWrite: false, toneMapped: false, defines: lite ? { LITE: 1 } : {},
      vertexShader: `varying vec3 way;\n${FAR_AWAY}void main() { way = position; gl_Position = farAway(position); }`,
      fragmentShader: `
        varying vec3 way;
        uniform vec3 top, mid, low, glow, fog, lit, dim, sun, moon; uniform float alt, dark, cover, mist, bolt, lone, hill; uniform vec2 drift; uniform sampler2D tNoise;
        ${CLEAR_SKY}
        void main() {
          vec3 d = normalize(way);
          float h = max(d.y, 0.);
          vec3 c = clearSky(d, top, mid, low, glow, sun, alt, lone);
          float near = roundFrom(d, sun), at = dot(d, sun), up = smoothstep(-3., 0., alt);
          float dusk = lowSun(alt);

          // Clouds on a flat ceiling, thinner and smaller towards the horizon
          vec2 p = d.xz / (h + .16) * .16 + drift;
          float n = texture2D(tNoise, p).r;
          #ifndef LITE
            n = mix(n, texture2D(tNoise, p * 3.1 + drift * .7 + n * .05).r, .3);
          #endif
          // Over the peak they leave the night sky open
          float over = cover * (1. - .85 * lone);
          float open = 1. - over * 1.12;
          float cloud = smoothstep(open, open + .42, n) * smoothstep(0., .13, h);
          float shine = clamp(near * near * .75 + (1. - cloud) * .45 + pow(max(at, 0.), 6.) * .5, 0., 1.);
          vec3 cc = mix(dim, lit, shine * (1. - .55 * smoothstep(.7, 1., cover)));
          float veil = cloud * (.55 + .4 * over) * (1. - .7 * lone);

          float disc = smoothstep(.99955, .99975, at) * up;
          // The moon, a little bigger than life. The sun lights it from where it really is
          float m = dot(d, moon);
          if (m > .9992) {
            vec3 off = (d - moon * m) / .0355;
            float r2 = dot(off, off);
            if (r2 < 1.) {
              vec3 n3 = off - moon * sqrt(1. - r2);
              float day = smoothstep(-.08, .16, dot(n3, sun));
              float spots = .84 + .16 * texture2D(tNoise, off.xy * .11 + .3).r;
              c = mix(c, vec3(.96, .95, .87) * spots, day * smoothstep(1., .9, r2) * mix(.38, 1., dark));
            }
          }
          c += vec3(.5, .55, .7) * pow(max(m, 0.), 90.) * .12 * dark;
          c = mix(c, cc, veil);
          c += vec3(.5, .52, .66) * bolt * (.25 + .75 * cloud);
          // Down into the air at the ground. Up on the hill the mountains stand there, and fade into the sky itself
          c = mix(c, fog, max((1. - smoothstep(-.03, .05, d.y)) * (1. - hill), mist * mix(1. - smoothstep(.1, .95, h) * .75, 1. - smoothstep(0., .22, h), lone)));
          // The sun itself outshines the haze it sets in, or it would hang there as a gray ball
          c = mix(c, mix(vec3(1., .97, .88), vec3(1., .93, .68), dusk), disc * (1. - veil) * (1. - mist * .8));
          gl_FragColor = vec4(c, 1.);
          ${TO_SCREEN}
        }`,
    })
    const o = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m)
    o.frustumCulled = false
    o.renderOrder = 1
    return o
  }, [lite])
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose() }, [mesh])
  useFrame(() => {
    const u = mesh.material.uniforms
    u.alt.value = sky.alt
    u.dark.value = sky.dark
    u.cover.value = sky.cloud
    u.mist.value = sky.mist
    u.bolt.value = lightning()
    // Wraps around without a jump, as the noise does
    const t = (skyNow() / 1000) % 40_000
    u.drift.value.set(t * 0.0005, t * 0.00025)
  }, -1)
  useLook((eye) => {
    mesh.material.uniforms.lone.value = peakNight(eye, sky.dark, sky.rain)
    mesh.material.uniforms.hill.value = wild(eye)
  })
  return <primitive object={mesh} />
}

export function Stars() {
  const pts = useMemo(() => {
    const n = STARS
    const pos = new Float32Array(n * 3)
    const k = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) {
      pos.set(starWay(i), i * 3)
      k.set([starGlow(i), dice(i, 83) * 60], i * 2)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('k', new THREE.BufferAttribute(k, 2))
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { on: { value: 0 }, t: { value: 0 }, px: { value: 1 } },
      vertexShader: `attribute vec2 k; uniform float on, t, px; varying float a;\n${FAR_AWAY}void main() {
        gl_Position = farAway(position); gl_PointSize = (1.5 + k.x * 2.2) * px;
        a = on * (.35 + .65 * k.x) * smoothstep(.05, .35, position.y) * (.8 + .2 * sin(t * 1.7 + k.y)); }`,
      fragmentShader: 'varying float a; void main() { gl_FragColor = vec4(.93, .95, 1., a * smoothstep(1., .4, length(gl_PointCoord - .5) * 2.)); }',
    })
    const p = new THREE.Points(g, m)
    p.frustumCulled = false
    p.renderOrder = -11
    return p
  }, [])
  useFrame(({ gl, clock }) => {
    const on = Math.max(0, sky.dark * 1.25 - 0.25) * (1 - sky.cloud * 0.95) * (1 - sky.mist)
    pts.visible = on > 0.01
    const u = pts.material.uniforms
    u.on.value = on
    u.t.value = clock.elapsedTime
    u.px.value = gl.getPixelRatio()
  })
  return <primitive object={pts} />
}

/** Everybody sees the same one, so "did you see that?" makes sense. */
export function ShootingStars() {
  const mesh = useMemo(() => {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
      uniforms: { head: { value: new THREE.Vector3() }, tail: { value: new THREE.Vector3() }, k: { value: 0 } },
      vertexShader: `uniform vec3 head, tail; varying vec2 at;\n${FAR_AWAY}void main() { at = uv; vec3 p = mix(tail, head, uv.x); vec3 side = normalize(cross(head - tail, p)); gl_Position = farAway(p + side * (uv.y - .5) * .016 * (.15 + uv.x)); }`,
      fragmentShader: 'uniform float k; varying vec2 at; void main() { float w = 1. - abs(at.y - .5) * 2.; gl_FragColor = vec4(mix(vec3(.55, .75, 1.), vec3(1.), at.x), w * w * pow(at.x, 2.2) * k); }',
    })
    const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 1), m)
    o.frustumCulled = false
    o.renderOrder = -9
    o.visible = false
    return o
  }, [])
  useFrame(({ camera }) => {
    const s = sky.dark > 0.7 && sky.cloud < 0.75 && sky.mist < 0.5 ? (shootingStar(skyNow()) ?? (wild(camera.position) > 0.6 ? hillStar(skyNow()) : null)) : null
    mesh.visible = !!s
    if (!s) return
    const az = dice(s.seed, 90) * Math.PI * 2
    const alt = 0.45 + dice(s.seed, 91) * 0.45
    const down = 0.1 + dice(s.seed, 92) * 0.22
    const across = (dice(s.seed, 93) < 0.5 ? -1 : 1) * 0.6
    const at = (k: number, out: THREE.Vector3) => { const a = az + across * k, y = alt - down * k; return out.set(Math.cos(a) * Math.cos(y), Math.sin(y), Math.sin(a) * Math.cos(y)) }
    const u = mesh.material.uniforms
    at(s.k, u.head.value)
    at(Math.max(0, s.k - 0.6), u.tail.value)
    u.k.value = Math.sin(Math.min(1, s.k * 1.15) * Math.PI) ** 0.6
  })
  return <primitive object={mesh} />
}

/** One simple shape in one color, ready to be merged with others. */
function part(g: THREE.BufferGeometry, color: string, place: (m: THREE.Matrix4) => THREE.Matrix4 = (m) => m) {
  const c = new THREE.Color(color)
  const s = (g.index ? g.toNonIndexed() : g).applyMatrix4(place(new THREE.Matrix4()))
  s.deleteAttribute('uv')
  s.setAttribute('color', new THREE.BufferAttribute(new Float32Array(s.attributes.position.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3))
  return s
}
/** Flat, with these corners seen from above: x to the right, z backwards. */
function plate(corners: [number, number][], thick: number) {
  const s = new THREE.Shape(corners.map(([x, z]) => new THREE.Vector2(x, z)))
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2)
}
/** An airliner, 11 m long, nose towards -z. */
export function planeShape() {
  const at = (x: number, y: number, z: number) => (m: THREE.Matrix4) => m.makeTranslation(x, y, z)
  const white = '#f4f6f8', blue = '#1f5fae', grey = '#aab4be'
  const body = new THREE.CapsuleGeometry(0.62, 9.6, 4, 12).rotateX(Math.PI / 2)
  const wing = (s: number) => plate([[0.3 * s, -1.4], [5.6 * s, 1.5], [5.6 * s, 2.2], [0.3 * s, 1.1]], 0.12)
  const stab = (s: number) => plate([[0.2 * s, 4], [2 * s, 5], [2 * s, 5.5], [0.2 * s, 5.2]], 0.1)
  const fin = plate([[0, 3.6], [2.1, 5], [2.1, 5.7], [0, 5.2]], 0.12).rotateZ(Math.PI / 2)
  return mergeGeometries([
    part(body, white), part(wing(1), grey, at(0, -0.15, 0)), part(wing(-1), grey, at(0, -0.15, 0)), part(stab(1), grey, at(0, 0.3, 0)), part(stab(-1), grey, at(0, 0.3, 0)), part(fin, blue, at(0.06, 0.4, 0)),
    ...[-2, 2].map((x) => part(new THREE.CylinderGeometry(0.33, 0.28, 1.5, 10).rotateX(Math.PI / 2), blue, at(x, -0.55, -0.3))),
  ])
}
/** How far off it flies. It is drawn small and near, so that it stays inside what the camera draws. */
const PLANE_FAR = 215
/** By day an airliner crosses the sky, with a white trail behind it. The peak has its own, see PeakPlane.tsx. */
export function Airplane() {
  const group = useRef<THREE.Group>(null!)
  const { body, trail } = useMemo(() => {
    const body = new THREE.Mesh(planeShape(), new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, emissive: '#5b6672' }))
    const trail = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, 0.5, 0).rotateX(Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { k: { value: 1 }, c: { value: sky.color.cloudLit } },
        vertexShader: 'varying vec2 at; void main() { at = uv; vec3 p = position; p.x *= .35 + uv.y * 1.6; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
        fragmentShader: `uniform float k; uniform vec3 c; varying vec2 at; void main() { float w = 1. - abs(at.x - .5) * 2.; gl_FragColor = vec4(c, smoothstep(0., .6, w) * pow(1. - at.y, 1.5) * smoothstep(0., .02, at.y) * k);\n${TO_SCREEN}}`,
      }),
    )
    body.frustumCulled = trail.frustumCulled = false
    trail.renderOrder = -8
    return { body, trail }
  }, [])
  useFrame(({ camera }) => {
    const s = sky.alt > -3 && sky.cloud < 0.85 && sky.mist < 0.45 && onPeak(camera.position) < 0.5 ? airplane(skyNow()) : null
    group.current.visible = !!s
    if (!s) return
    const turn = dice(s.seed, 94) * Math.PI * 2
    const aside = 40 + dice(s.seed, 95) * 70
    const along = (s.k - 0.5) * 2 * PLANE_FAR * 0.94
    const g = group.current
    g.rotation.set(0, turn, 0)
    g.position.set(aside, 92, -along).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn).add(camera.position)
    trail.position.set(0, 0, 6)
    trail.scale.set(1.5, 1, Math.min(130, 10 + (along + PLANE_FAR)))
    trail.material.uniforms.k.value = 0.6 * (1 - sky.cloud * 0.5) * Math.min(1, s.k * 8, (1 - s.k) * 8)
  })
  return <group ref={group} visible={false} scale={0.8}><primitive object={body} /><primitive object={trail} /></group>
}

const BIRDS = 13
/** Up to `n` birds in a loose V. The wings beat on the graphics card. After `air` metres they are lost in the air. */
export function birdFlock(n: number, air = 260) {
  const g = new THREE.InstancedBufferGeometry()
  // Seen from above, nose towards -z: body, tail and two bent wings
  const tri = [
    [0, 0, -0.62], [0.09, 0, -0.1], [-0.09, 0, -0.1], [0.09, 0, -0.1], [0, 0, 0.36], [-0.09, 0, -0.1], [0, 0, 0.2], [0.14, 0, 0.6], [-0.14, 0, 0.6],
    ...[1, -1].flatMap((s) => [[0.05 * s, 0, -0.24], [0.62 * s, 0, -0.3], [0.05 * s, 0, 0.14], [0.05 * s, 0, 0.14], [0.62 * s, 0, -0.3], [0.6 * s, 0, 0.02], [0.62 * s, 0, -0.3], [1.25 * s, 0, 0.1], [0.6 * s, 0, 0.02]]),
  ]
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri.flat()), 3))
  const own = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1
    own.set([side * row * (1.75 + dice(i, 50) * 0.5), (dice(i, 51) - 0.5) * 0.9, row * (1.5 + dice(i, 52) * 0.6), dice(i, 53) * 6], i * 4)
  }
  g.setAttribute('own', new THREE.InstancedBufferAttribute(own, 4))
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { t: { value: 0 }, c: { value: new THREE.Color() }, fog: { value: sky.color.fog }, haze: { value: 0 }, air: { value: air } },
    vertexShader: `attribute vec4 own; uniform float t; varying float up; varying float far; void main() {
      float beat = sin(t * 7.5 + own.w) * smoothstep(-.5, .4, sin(t * .7 + own.w * 1.3));
      vec3 p = position; float w = abs(p.x);
      p.y += beat * (w * .75 + max(0., w - .6) * .5) + .06 * w; p.x *= 1. - .16 * abs(beat);
      p += own.xyz; p.y += sin(t * .9 + own.w) * .28 - beat * .07; p.x += sin(t * .5 + own.w * 2.) * .3;
      vec4 mv = modelViewMatrix * vec4(p, 1.); up = beat; far = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 c, fog; uniform float haze, air; varying float up; varying float far; void main() { gl_FragColor = vec4(mix(c * (1. + .14 * up), fog, clamp(far / air + haze * far / 90., 0., .9)), 1.);\n${TO_SCREEN}}`,
  })
  const o = new THREE.Mesh(g, m)
  g.instanceCount = n
  o.frustumCulled = false
  o.visible = false
  return o
}
/** A flock on its way over the fest. */
export function Birds() {
  const mesh = useMemo(() => birdFlock(BIRDS), [])
  useFrame(() => {
    const now = skyNow()
    const s = sky.alt > -4 && sky.rain < 0.3 && sky.mist < 0.8 ? flock(now) : null
    mesh.visible = !!s
    if (!s) return
    const seed = s.seed
    // Across the pit or the park, over the roofs, at about 5 m a second
    const turn = dice(seed, 54) * Math.PI * 2
    const x = (dice(seed, 55) - 0.5) * 50
    const z = 30 + (dice(seed, 56) - 0.5) * 40
    const along = (s.k - 0.5) * 250
    mesh.rotation.y = turn + Math.sin(s.k * 7 + seed) * 0.12
    mesh.position.set(Math.sin(s.k * 5 + seed) * 6, 25 + dice(seed, 57) * 12 + Math.sin(s.k * 9) * 2, -along).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn)
    mesh.position.x += x
    mesh.position.z += z
    mesh.geometry.instanceCount = 5 + Math.floor(dice(seed, 58) * (BIRDS - 4))
    const u = mesh.material.uniforms
    u.t.value = (now / 1000) % 3600
    // Egrets are white, the others dark. Both turn into dark shapes against a low sun
    const pale = dice(seed, 59) < 0.4
    u.c.value.setRGB(...(pale ? [0.93, 0.94, 0.95] : [0.2, 0.2, 0.23]) as [number, number, number]).multiplyScalar(0.3 + 0.7 * sky.day * (0.35 + 0.65 * Math.min(1, Math.max(0, sky.alt / 10))))
    u.haze.value = sky.mist
  })
  return <primitive object={mesh} />
}

/** Rain wraps around the camera like the snow does. */
export function Rain() {
  const n = useStore((s) => GFX[s.quality].flakes)
  const lines = useMemo(() => {
    const pos = new Float32Array(n * 6)
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [Math.random(), Math.random(), Math.random()]
      pos.set([x, y, z, x, y, z], i * 6)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('end', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => i % 2), 1))
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, eye: { value: new THREE.Vector3() }, c: { value: new THREE.Vector3() }, slant: { value: 0 }, k: { value: 0 } },
      vertexShader: `attribute float end; uniform float t, slant; uniform vec3 eye; varying float a; void main() {
        vec3 box = vec3(30., 16., 30.), q = position * box, fall = vec3(slant, -1., slant * .4);
        q += fall * t * (13. + position.x * 4.);
        vec3 p = mod(q - eye, box) - box * .5 + eye - fall * end * .5;
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        a = smoothstep(15., 7., length(mv.xyz)) * step(0., p.y) * (1. - end * .8); }`,
      fragmentShader: `uniform vec3 c; uniform float k; varying float a; void main() { gl_FragColor = vec4(c, a * k);\n${TO_SCREEN}}`,
    })
    const o = new THREE.LineSegments(g, m)
    o.frustumCulled = false
    o.renderOrder = 4
    return o
  }, [n])
  useEffect(() => {
    feed.hide.add(lines)
    return () => { feed.hide.delete(lines); lines.geometry.dispose(); lines.material.dispose() }
  }, [lines])
  useLook((eye) => void lines.material.uniforms.eye.value.copy(eye))
  useFrame(({ clock }) => {
    // Nothing to draw without rain. Not `visible`, which the stage cam sets
    lines.geometry.setDrawRange(0, sky.rain > 0.02 ? Math.round(n * Math.min(1, 0.25 + sky.rain * 0.75)) * 2 : 0)
    const u = lines.material.uniforms
    u.t.value = clock.elapsedTime % 1000
    u.slant.value = Math.min(0.35, sky.wind * 0.012)
    u.k.value = 0.32 + 0.3 * sky.rain
    u.c.value.copy(sky.color.low).lerp(ONE, 0.55)
  })
  return <primitive object={lines} />
}
const ONE = new THREE.Vector3(1, 1, 1)
