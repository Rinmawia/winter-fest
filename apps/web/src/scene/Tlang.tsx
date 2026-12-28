import { useFrame } from '@react-three/fiber'
import {
  FALLS, RIVER, WATER, onRiverside, toArm, toRiverPath, toShore, toStream, BENCHES, CREST, GLADE, GLADE_LANTERNS, GLADE_SIGN, GLADE_TREES, RIDGE_Z, TENTS, TLANG, TLANG_BENCHES, TLANG_GATE, TLANG_GROVE, TLANG_LADDER, TLANG_LANTERNS, tlangLampsOn, TLANG_MAST, TLANG_POLE, TLANG_POSTS, TLANG_SHELTER, TLANG_TREES, TRAIL, beside as besideTrail, dice, fireOf, hill, pileOf, toGlade, toTrail,
} from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { reach } from '../lib/farSight.ts'
import { seat, sitBench } from '../lib/fun.ts'
import { filming } from '../lib/filming.ts'
import { sky, skyNow } from '../lib/sky.ts'
import { get, useStore } from '../lib/store.ts'
import { wild, river } from '../lib/wild.ts'
import { show, useLook } from './Areas.tsx'
import type { Offer } from './Park.tsx'
import { campOffers } from './Camps.tsx'
import { Kit } from './kit.ts'
import { Sign, bakedMat, fitText, glowDot, makeCanvas, useFine, useLite } from './prims.tsx'
import { showStretch, stretched } from './inView.ts'
import { GREEN } from './Ranges.tsx'
import { bumpy } from './groundLook.ts'
import { REAL, creep } from './realShade.ts'
import { birdFlock, noiseTex } from './Sky.tsx'

/**
 * Sakawrhmuituai Tlang, after photos of the real one: the gate of the Mini Biodiversity Park, a red dirt trail
 * through the woods, the ridge with cosmos behind a white picket fence, the grassy cliff to the west and
 * the radio mast on the top. The ground itself is in shared/tlang.ts, and the mountains all around in Ranges.tsx.
 */
type V3 = [number, number, number]
const { smoothstep, lerp } = THREE.MathUtils

export function tlangOffers(offer: Offer, x: number, z: number) {
  if (z < TLANG.z0) return
  campOffers(offer, x, z)
  if (seat.on || get().moving) return
  BENCHES.forEach((b, i) => { if (b.tlang) offer(b.x, b.z, 1.9, `bench${i}`, b.one ? 'Climb up and sit' : 'Sit and watch the view', () => sitBench(i), hill(b.x, b.z) + 1.9 + (b.y ?? 0) * 0.5) })
}

/**
 * Up here one sees far, so the fog that hides the ends of the fest is thin: `clear` is 1 on the hill in clear
 * weather. Without it the hill's own sides would be pale before the mountains behind them.
 */
const air = { clear: { value: 0 }, cloud: { value: 0 } }
export function clearAir(s: THREE.WebGLProgramParametersWithUniforms) {
  s.uniforms.clear = air.clear
  s.uniforms.wet = river.wet
  s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float clear, wet;\nvoid main() {')
    .replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor * (1. - .86 * clear * (1. - wet)) );'))
}
export function inClearAir<M extends THREE.Material>(m: M): M {
  m.onBeforeCompile = clearAir
  m.customProgramCacheKey = () => 'clear'
  return m
}

/** Soil and grass are never one flat color: soft patches from the clouds' noise, in the ground's own place. */
function earth(double = false, wide = false) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: double ? THREE.DoubleSide : THREE.FrontSide })
  m.onBeforeCompile = (s) => {
    s.uniforms.tNoise = { value: noiseTex() }
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vAt;\nvoid main() {\nvAt = position;')
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vAt;\nuniform sampler2D tNoise;\nvoid main() {')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float soft = texture2D(tNoise, vAt.xz * .021 + vAt.y * .013).r;
        float fine = texture2D(tNoise, vAt.xz * .17 + vAt.y * vec2(.05, .13)).r;
        diffuseColor.rgb *= .72 + .3 * soft + .28 * fine;${wide ? `
        // The sun draws moving threads of light on the river's bed
        if (sunk > 0. && vAt.y < ${WATER.toFixed(1)} && vAt.y > ${(WATER - 9).toFixed(1)} && vAt.x > ${RIVER.x0.toFixed(1)} && vAt.x < ${RIVER.x1.toFixed(1)} && vAt.z > ${RIVER.z0.toFixed(1)} && vAt.z < ${RIVER.z1.toFixed(1)}) {
          float a = texture2D(tNoise, vAt.xz * .27 + vec2(ripple * .034, ripple * .021)).r, b = texture2D(tNoise, vAt.xz * .33 - vec2(ripple * .028, -ripple * .033)).r;
          diffuseColor.rgb *= 1. + sunk * (.45 + 1.7 * pow(1. - min(1., abs(a - b) * 3.4), 4.)) * smoothstep(${WATER.toFixed(1)}, ${(WATER - 0.6).toFixed(1)}, vAt.y);
        }
        // Further off it is green like the mountains behind it
        float off = length(vAt.xz - cameraPosition.xz);
        float woods = smoothstep(45., 90., off) * clear * smoothstep(-14., -34., vAt.y) * smoothstep(112., 150., vAt.z - min(vAt.x + 100., 0.) * 1.2);
        if (woods > 0.) {
          vec3 w = green(vAt * vec3(.0026, .00168, .0026), normalize(vUp), 0.);
          diffuseColor.rgb = mix(diffuseColor.rgb, pow(w, vec3(2.2)) * 1.5, woods);
        }` : ''}`)
    if (wide) {
      s.uniforms.cloud = air.cloud
      s.uniforms.ripple = river.time
      s.uniforms.sunk = river.sun
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vUp;\nvoid main() {\nvUp = normal;')
      s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vUp;\nuniform float cloud, ripple, sunk;\nfloat noise(vec2 p) { return texture2D(tNoise, p).r; }\n${GREEN}\nvoid main() {`)
    }
    bumpy(s, wide ? 1 : 0.7, 0.46)
    clearAir(s)
    // The morning's sea of cloud laps at the hill's feet too
    if (wide) s.fragmentShader = s.fragmentShader.replace(/}\s*$/, `
      #ifdef USE_FOG
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, cloud * smoothstep(-45., -100., vAt.y + 60. * (texture2D(tNoise, vAt.xz * .004).r - .5)));
      #endif
    }`)
  }
  m.customProgramCacheKey = () => `earth${wide}`
  return m
}
const landMat = earth(false, true)
export const trailMat = earth(true)

const C = (c: string) => new THREE.Color(c)
const SNOW = C('#cbd8e2'), SOIL = C('#ab8259'), DUST = C('#cdb08a'), GRASS = C('#9fbb55'), DRY = C('#cdc46e'), WOOD = C('#3f6b38'), DEEP = C('#2c5333'), ROCK = C('#8d8468'), CLIFF = C('#93b34a'), GOLD = C('#d3a84f'), STRAW = C('#ecd28c')
const PEBBLE = C('#a9a598'), SAND = C('#c2b48f'), BANK = C('#7f9a4c'), WET = C('#5d5c50'), BED = C('#2f4f46'), JUNGLE = C('#35692f'), SLATE = C('#5f5e54')
/** By December the grass on the crest is dry and golden, while it is still green further down. */
const dry = (z: number) => smoothstep(z, 160, 178)

/** Fine where people walk, wider and wider apart further out. */
function lines(from: number, to: number, step: number, before: number, after: number) {
  const out: number[] = []
  for (let v = from; v < to; v += step) out.push(v)
  out.push(to)
  for (let v = to, d = step; v < after;) { d *= 1.22; v = Math.min(after, v + Math.min(d, 34)); out.push(v) }
  for (let v = from, d = step; v > before;) { d *= 1.22; v = Math.max(before, v - Math.min(d, 34)); out.unshift(v) }
  return out
}
/** The hill's height, but the outer land bends down into the mountains round it, so that its edge is never seen. */
const far = (x: number, z: number) => hill(x, z) - 70 * (1 - smoothstep(Math.min(x + 500, 420 - x, 470 - z), 0, 130)) ** 2
/** The hill's ground: the middle where people walk, the river's valley beside it, and the coarse sides to the west and the east. */
function landShapes(step: number) {
  // The park and the fest have their own ground, so lines run exactly along their edges
  const west = -158
  const east = 100
  const xs = [...new Set([...lines(-150, 38, step, -500, 420), west, east])].sort((a, b) => a - b)
  const zs = [...new Set([...lines(TLANG.z0 + 1, 293, step, -150, 470)])]
  const n = xs.length
  const pos = new Float32Array(n * zs.length * 3)
  zs.forEach((z, j) => xs.forEach((x, i) => {
    let y = far(x, z)
    // Under the trail's own strip, which is finer
    if (x > TLANG.x0 - 4 && x < TLANG.x1 + 4 && z < TLANG.z1 + 4) { const t = toTrail(x, z); y -= 0.5 * (1 - smoothstep(t.d - t.half, -0.4, 1.1)) }
    if (x < -55 && x > -80 && z > 120 && z < 178) y -= 0.4 * (1 - smoothstep(toRiverPath(x, z).out, -0.6, 0.9))
    pos.set([x, z <= TLANG.z0 + 1 || (x < -157 || x > 99) && z < 90 ? y - 0.02 : y, z], (j * n + i) * 3)
  }))
  const idx: number[] = []
  const sides: number[][] = [[], [], [], []]
  for (let j = 1; j < zs.length; j++) for (let i = 1; i < n; i++) {
    if (xs[i] > west && xs[i] <= east && zs[j] <= TLANG.z0 + 1) continue
    const a = (j - 1) * n + i - 1
    for (const l of [idx, sides[xs[i] <= -150 ? 1 : xs[i] > 38 ? 2 : xs[i] > -52 ? 3 : 0]]) l.push(a, a + n, a + 1, a + 1, a + n, a + n + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const nor = g.attributes.normal
  const col = new Float32Array(pos.length)
  const c = new THREE.Color()
  const s = new THREE.Color()
  for (let k = 0; k < nor.count; k++) {
    const [x, y, z] = [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]]
    const flat = nor.getY(k)
    const r = dice(k, 301)
    // Grass on the ridge and the cliff below it, woods to the east and further down
    const t = x > TLANG.x0 - 60 && x < TLANG.x1 + 40 && z < TLANG.z1 + 40 ? toTrail(x, z) : null
    const camp = t ? 1 - smoothstep(toGlade(x, z).out, 1.5, 7) : 0
    const open = t ? Math.max(camp, 1 - smoothstep(t.out, 3, x < t.x ? 34 : 11)) : 0
    c.copy(WOOD).lerp(DEEP, smoothstep(-y, 10, 120) * 0.7 + r * 0.3)
    c.lerp(x < -100 ? CLIFF : GRASS, open).lerp(DRY, open * r * 0.45)
    if (t) c.lerp(s.copy(GOLD).lerp(STRAW, r * 0.7), dry(z) * (1 - smoothstep(t.out, 6, x < t.x ? 30 : 15)) * 0.92)
    // Feet have worn a way onto the camp site, and patches of it bare
    if (camp) c.lerp(SOIL, 0.55 * (1 - smoothstep(GLADE.reduce((n, p) => Math.min(n, Math.hypot(p.x - x, p.z - z)), 99), 0.6, 2.4)) * (0.5 + 0.5 * r))
    const shore = x > RIVER.x0 - 60 && x < RIVER.x1 + 60 && z > RIVER.z0 - 30 && z < RIVER.z1 + 60 ? toShore(x, z).out : 99
    if (shore < 0) {
      // Gravel and sand by the river, grass further from it, and moss and dark stones under the water
      const water = Math.min(toStream(x, z).out, toArm(x, z).out)
      c.copy(PEBBLE).lerp(SAND, r * 0.8).lerp(BANK, smoothstep(water, 2.5, 7) * (0.6 + 0.4 * dice(k, 303)))
      c.lerp(WET, smoothstep(WATER + 0.28 - y, 0, 0.3) * 0.62).lerp(BED, smoothstep(WATER - y, 0.3, 1.9))
      // Into the green before the slope begins, or the sand climbs it in points
      if (y > WATER) c.lerp(s.copy(JUNGLE).lerp(DEEP, r * 0.6), smoothstep(shore, -3.2, -0.8) * 0.85)
    } else if (shore < 44) {
      c.lerp(s.copy(JUNGLE).lerp(DEEP, r * 0.6), (1 - smoothstep(shore, 26, 44)) * (t ? smoothstep(Math.min(t.out, toRiverPath(x, z).out), 2, 9) : 1) * 0.85)
      // The cliff the river comes over
      c.lerp(SLATE, 1 - smoothstep(Math.hypot(x - FALLS.x, z - FALLS.z), 6, 15))
    }
    // Bare rock shows where it is too steep for anything to hold on
    c.lerp(ROCK, (1 - smoothstep(flat, 0.3, 0.52)) * (0.25 + 0.5 * dice(k, 302)))
    // The fest's snow ends at the edge of its shelf
    const shelf = Math.max(1 - smoothstep(z, 85, 99), z < 90 ? 1 : 0) * smoothstep(y, -26, -5)
    c.lerp(SNOW, shelf)
    col.set([c.r, c.g, c.b], k * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return sides.map((l) => {
    const part = new THREE.BufferGeometry()
    for (const name of ['position', 'normal', 'color']) part.setAttribute(name, g.attributes[name])
    part.setIndex(l)
    return stretched(part, 'z', 24)
  })
}

/** The trail and the grass beside it, laid exactly on the ground people walk on. */
function trailShape() {
  const pts = TRAIL.filter((p) => p.z > TLANG.z0 - 0.2)
  const SIDE = 1.3
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const c = new THREE.Color()
  const s = new THREE.Color()
  const N = 16
  // The top is round at its far end, the grass as well as the bare soil
  const END = 9
  const last = pts[pts.length - 1]
  const rows = [...pts.map((p) => ({ ...p, on: 0, wide: 1 })), ...Array.from({ length: END }, (_, i) => {
    const turn = ((i + 1) / END) * Math.PI * 0.49
    return { ...last, on: Math.sin(turn) * (last.half + SIDE), wide: Math.cos(turn) }
  })]
  rows.forEach((p, i) => {
    const a = pts[Math.min(pts.length - 2, Math.max(0, i - 1))]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const l = Math.hypot(b.x - a.x, b.z - a.z)
    const nx = (b.z - a.z) / l
    const nz = -(b.x - a.x) / l
    for (let k = 0; k <= N; k++) {
      const w = (k / N) * 2 - 1
      const off = w * (p.half + SIDE) * p.wide
      const x = p.x + nx * off - nz * p.on
      const z = p.z + nz * off + nx * p.on
      pos.push(x, hill(x, z) + 0.02, z)
      const bare = trodden(p.half)
      const d = Math.hypot(off, p.on) + (dice(i * 20 + k, 310) - 0.5) * 0.5
      c.copy(SOIL).lerp(DUST, dice(i * 20 + k, 311) * 0.6).lerp(GRASS, smoothstep(d, bare - 0.4, bare + 0.6)).lerp(DRY, smoothstep(d, bare, bare + 1) * dice(i * 20 + k, 312) * 0.5)
      c.lerp(s.copy(GOLD).lerp(STRAW, dice(i * 20 + k, 313) * 0.8), dry(z) * smoothstep(d, bare - 0.4, bare + 0.6) * 0.95)
      c.lerp(SNOW, (1 - smoothstep(z, 86, 97)) * smoothstep(d, bare - 0.4, bare + 0.6))
      col.push(c.r, c.g, c.b)
      if (i && k) { const v = i * (N + 1) + k; idx.push(v - N - 2, v - 1, v - N - 1, v - N - 1, v - 1, v) }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const nor = g.attributes.normal
  for (let i = 0; i < nor.count; i++) if (nor.getY(i) < 0) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i))
  return g
}
/** Half the width of the bare soil. The wide places are meadow, except the top, which many feet keep bare. */
const trodden = (half: number) => (half > 6.4 ? 4.6 : Math.min(half, 1.5 + (half - 2) * 0.35))

/** A shape with its colors in the corners, for one InstancedMesh. */
export function tinted(g: THREE.BufferGeometry, color: string, m: THREE.Matrix4) {
  const s = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m)
  const c = new THREE.Color(color)
  s.deleteAttribute('uv')
  s.setAttribute('color', new THREE.BufferAttribute(new Float32Array(s.attributes.position.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3))
  return s
}
export const put = (x: number, y: number, z: number, sx: number, sy = sx, sz = sx) => new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z)
/** A lump of leaves, round in its light although it has few corners. */
export function leaves(detail: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(0.5, detail)
  const p = g.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const k = 1 + 0.22 * Math.sin(v.x * 9 + seed) * Math.cos(v.z * 8 + seed * 2) + 0.1 * Math.sin(v.y * 13 + seed)
    p.setXYZ(i, v.x * k, v.y * k, v.z * k)
    v.normalize()
    g.attributes.normal.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}
/** One metre tall and as wide. A broad tree of the ridge, and a slim one for the woods. Rounder in Realistic. */
export const TREES = (real = false) => {
  const more = real ? 1 : 0
  const trunk = new THREE.CylinderGeometry(0.018, 0.034, 0.5, 5)
  const crown = (c: string[], fine = 1 + more) => mergeGeometries([
    tinted(trunk, '#5b4634', put(0, 0.25, 0, 1)),
    tinted(leaves(fine, 1), c[0], put(0.04, 0.62, 0.02, 0.62, 0.4, 0.6)), tinted(leaves(fine, 2), c[1], put(-0.17, 0.74, -0.06, 0.42, 0.32, 0.42)),
    tinted(leaves(fine, 3), c[2], put(0.12, 0.84, 0.05, 0.4, 0.3, 0.4)), tinted(leaves(fine, 6), c[1], put(0.24, 0.66, -0.12, 0.34, 0.26, 0.34)),
    tinted(leaves(fine, 7), c[2], put(-0.08, 0.9, 0.08, 0.3, 0.2, 0.3)), tinted(leaves(fine, 8), c[0], put(-0.2, 0.56, 0.16, 0.32, 0.24, 0.32)),
  ])
  const broad = crown(['#4c7a3a', '#5d8c42', '#6b9a48'])
  /** The same on the crest, turned by the dry winter. */
  const DRY = ['#a5934a', '#bba75a', '#d3bf74']
  const turned = crown(DRY)
  const turnedFar = crown(DRY, 0)
  const slim = mergeGeometries([tinted(leaves(more, 4), '#3f6b36', put(0, 0.45, 0, 0.62, 0.66, 0.62)), tinted(leaves(more, 5), '#588544', put(0.05, 0.76, 0.03, 0.42, 0.44, 0.42))])
  // A dry bush, low and brown
  const bush = mergeGeometries([tinted(leaves(1 + more, 9), '#b98d45', put(0, 0.32, 0, 0.9, 0.62, 0.86)), tinted(leaves(1 + more, 10), '#d3ab5c', put(0.26, 0.42, 0.12, 0.56, 0.5, 0.56)), tinted(leaves(0, 11), '#9c7338', put(-0.24, 0.26, -0.16, 0.6, 0.44, 0.56))])
  return { broad, turned, turnedFar, slim, bush }
}
/** A fresh wind out of the west: gusts that travel over the hill, so that neighbours bend one after the other. */
const breeze = { value: 0 }
/** Films lay the tall grass right in front of the camera low, see filming.mown. */
const mown = { value: 0 }
/** Bends a planted shape with the wind, more towards its top. `far` is how far the top of a plant one metre tall goes. */
function sways<M extends THREE.Material>(m: M, far: number): M {
  m.onBeforeCompile = (s) => {
    s.uniforms.breeze = breeze
    s.uniforms.mown = mown
    s.uniforms.creep = creep
    // The sun shines through leaves and grass, in Realistic
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float creep;\nvoid main() {').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n#if ${REAL}\nthrough = .55 * creep;\nsoftly = vec3(.2, .26, .1) * creep;\n#endif`)
    clearAir(s)
    s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float breeze, mown;\nvoid main() {').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 at = instanceMatrix[3].xyz;
        float along = dot(at.xz, vec2(.95, .3));
        float gust = .6 + .4 * sin(breeze * .7 - along * .11) * sin(breeze * .29 + along * .047);
        float bend = gust * (.4 + .6 * sin(breeze * 1.9 - along * .5 + at.z * .7)) + .12 * sin(breeze * 4.3 + at.x * 5. + position.y * 4.);
        float tall = length(instanceMatrix[1].xyz), wide = length(instanceMatrix[0].xyz);
        // Out of the world and into the plant's own turn and size
        vec3 push = vec3(.95, 0., .3) * bend * ${far.toFixed(3)} * tall * position.y * position.y;${far === SWAY.blade ? `
        float low = mown > 0. ? mix(.2, 1., smoothstep(mown * .85, mown + .5, distance(at.xz, cameraPosition.xz))) : 1.;
        transformed.y *= low;
        push *= low;` : ''}
        transformed += transpose(mat3(instanceMatrix)) * push / (wide * wide);
        // Whatever leans over comes down a little too, or it would grow with every gust
        transformed.y -= dot(push, push) / (2. * tall * tall * max(position.y, .2));
      #endif`)
  }
  m.customProgramCacheKey = () => `sways${far}`
  return m
}
/** How far the wind bends the trees, the bushes, and the grass and flowers (Rin wanted to see it well). */
const SWAY = { tree: 0.05, bush: 1.2, blade: 0.36 }
const plantMat = inClearAir(new THREE.MeshLambertMaterial({ vertexColors: true }))
export const treeMat = sways(new THREE.MeshLambertMaterial({ vertexColors: true }), SWAY.tree)
const bushMat = sways(new THREE.MeshLambertMaterial({ vertexColors: true }), SWAY.bush)
export const bladeMat = sways(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), SWAY.blade)
/** Their shadows, for Realistic. */
const depths = new Map<THREE.Material, THREE.Material>([[treeMat, sways(new THREE.MeshDepthMaterial(), SWAY.tree)], [bushMat, sways(new THREE.MeshDepthMaterial(), SWAY.bush)], [bladeMat, sways(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), SWAY.blade)]])
export interface Plant { x: number; z: number; y: number; w: number; h: number; ry: number; c: string; /** One can walk into it, so it is there on every graphics level. */ solid?: true }
export function planted(shape: THREE.BufferGeometry, mat: THREE.Material, items: Plant[]) {
  const m = new THREE.InstancedMesh(shape, mat, items.length)
  if (depths.has(mat)) m.customDepthMaterial = depths.get(mat)
  const o = new THREE.Object3D()
  const c = new THREE.Color()
  items.forEach((p, i) => {
    o.position.set(p.x, p.y, p.z)
    o.rotation.y = p.ry
    o.scale.set(p.w, p.h, p.w)
    o.updateMatrix()
    m.setMatrixAt(i, o.matrix)
    m.setColorAt(i, c.set(p.c))
  })
  m.computeBoundingSphere()
  m.userData.plants = items
  return m
}
/** Two or three blades of tall grass, and a cosmos: a thin stem and eight petals round a yellow heart. */
export const tuft = () => {
  const pos: number[] = []
  const col: number[] = []
  const [a, b] = [C('#86a24a'), C('#e6e59a')]
  for (let i = 0; i < 4; i++) {
    const r = i * 1.7
    const [dx, dz] = [Math.cos(r), Math.sin(r)]
    pos.push(dx * 0.12 - dz * 0.05, 0, dz * 0.12 + dx * 0.05, dx * 0.12 + dz * 0.05, 0, dz * 0.12 - dx * 0.05, dx * 0.45, 0.8 + (i % 3) * 0.1, dz * 0.45)
    col.push(a.r, a.g, a.b, a.r, a.g, a.b, b.r, b.g, b.b)
  }
  return blades(pos, col)
}
/** One big head leaning over and a small one beside it: x, y, z, size, lean. */
const HEADS = [[0, 1, 0, 0.5, 0.55], [0.55, 0.74, 0.3, 0.32, -0.4]]
/** Dry grass, taller than the green and bent by the wind, with a pale plume on every other stalk. */
const straw = () => {
  const pos: number[] = []
  const col: number[] = []
  const [a, b, p] = [C('#b98a3c'), C('#efcf80'), C('#fdeabb')]
  for (let i = 0; i < 9; i++) {
    const r = i * 2.4
    const [dx, dz] = [Math.cos(r), Math.sin(r)]
    const from = 0.05 + (i % 3) * 0.07
    const h = 0.66 + (i % 4) * 0.11
    const [x, z] = [dx * (from + 0.2) + 0.16, dz * (from + 0.2) + 0.05]
    pos.push(dx * from - dz * 0.026, 0, dz * from + dx * 0.026, dx * from + dz * 0.026, 0, dz * from - dx * 0.026, x, h, z)
    col.push(a.r, a.g, a.b, a.r, a.g, a.b, b.r, b.g, b.b)
    if (i % 3) continue
    // The plume: slim, thickest in its lower third, its tip nodding with the wind
    for (const k of [-1, 1]) {
      pos.push(x - 0.05, h - 0.2, z, x + 0.012 - k * dz * 0.028, h - 0.06, z + k * dx * 0.028, x + 0.15, h + 0.12, z + 0.03)
      for (let q = 0; q < 3; q++) col.push(p.r, p.g, p.b)
    }
  }
  return blades(pos, col)
}
const bloom = () => {
  const pos: number[] = []
  const col: number[] = []
  const N = 7
  for (const [x, y, z, r, lean] of HEADS) {
    const at = (a: number, k: number, up = 0) => pos.push(x + Math.cos(a) * r * k, y + Math.cos(a) * r * k * lean * 0.6 + k * 0.03 + up, z + Math.sin(a) * r * k)
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2
      // A petal is a kite, narrow at the heart, so the head has gaps like a real one
      at(a, 0.12); at(a + 0.36, 0.8); at(a, 1.05)
      at(a, 0.12); at(a, 1.05); at(a - 0.36, 0.8)
      for (let k = 0; k < 6; k++) col.push(...(k % 3 ? [1, 1, 1] : [0.66, 0.52, 0.42]))
    }
    for (const a of [0, Math.PI]) {
      at(a, 0.26, 0.02); at(a + Math.PI / 2, 0.26, 0.02); at(a + Math.PI, 0.26, 0.02)
      for (let k = 0; k < 3; k++) col.push(0.62, 0.42, 0.06)
    }
  }
  return blades(pos, col)
}
const stem = () => blades([-0.05, 0, 0, 0.05, 0, 0, 0, 1, 0, 0, 0, -0.05, 0, 0, 0.05, 0, 1, 0, 0, 0.35, 0.03, 0, 0.3, -0.03, 0.55, 0.74, 0.3, 0, 0.1, 0, 0.6, 0.45, 0.2, 0.1, 0.25, 0, 0, 0.2, 0, -0.56, 0.5, -0.24, -0.08, 0.36, 0], Array.from({ length: 45 }, (_, i) => [0.34, 0.5, 0.16][i % 3]))
function blades(pos: number[], col: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  // Lit from above whichever way a blade leans
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => [0, 1, 0][i % 3]), 3))
  return g
}

const COSMOS = ['#f3a21c', '#f7b733', '#ffc94a', '#e97fb4', '#f2a9cd', '#ffffff', '#d85b9c', '#f08a1d']
/** Everything that grows, sorted into stretches of the hill so that what lies behind you is not drawn. */
const STRETCHES = 10
/** Up to here things grow beside the trail. */
const GROWS = 290
function grow() {
  const near: Plant[][] = [[], [], [], []]
  // First those further down the slope, where nobody gets close, then those on and beside the camping ground
  const old: Plant[][] = [[], [], [], [], []]
  const wood: Plant[][] = [[], [], []]
  const [grass, flowers, golden] = [0, 1, 2].map(() => Array.from({ length: STRETCHES }, (): Plant[] => []))
  const bushes: Plant[][] = [[], [], []]
  const part = (z: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor(((z - 82) / (GROWS - 82)) * n)))
  const DRIED = ['#ffe9b0', '#f3cf86', '#ffdf9a', '#e8c07a', '#fff0c8']
  const LEAF = ['#ffffff', '#e8f0c8', '#cfe0b8', '#f4e6b0', '#dff0d8']
  const stretch = (z: number) => (z < 212 ? 2 : z < 238 ? 3 : 4)
  // Big trees beside the trail, on the side away from the cliff. The top stays open
  for (let i = 0; i < 2900; i++) {
    const x = -122 + dice(i, 320) * 90
    const z = 88 + dice(i, 321) * 200
    const t = toTrail(x, z)
    const west = z > RIDGE_Z - 6 && x < t.x
    if (t.out < 1.7 || toGlade(x, z).out < 1.2 || west || z > 172 && t.out < 6 || t.out > 26 || dice(i, 322) > 0.2 || onRiverside(x, z, 2.6)) continue
    const h = 4 + dice(i, 323) * 4.5
    // Those in front of the zip line tower stay low
    const golden = z > 166 + dice(i, 326) * 10
    ;(golden ? old[t.out > 9 ? (z < 230 ? 0 : 1) : stretch(z)] : near[part(z, 4)]).push({ x, z, y: hill(x, z) - 0.15, w: h * (0.75 + dice(i, 324) * 0.35), h, ry: dice(i, 325) * 6.3, c: golden ? DRIED[i % 5] : LEAF[i % 5] })
  }
  // The two behind the signpost, and those on the camping ground
  for (const { x, z, h } of [...TLANG_TREES, ...TLANG_GROVE]) old[stretch(z)].push({ x, z, y: hill(x, z) - 0.15, w: Math.min(h * 0.9, 4.6), h, ry: h * 7, c: DRIED[Math.floor(h * 10) % 5], solid: true })
  for (const { x, z, h } of GLADE_TREES) near[part(z, 4)].push({ x, z, y: hill(x, z) - 0.15, w: h * 0.9, h, ry: h * 7, c: LEAF[Math.floor(h * 10) % 5], solid: true })
  // The woods below, thinner on the steep grass right under the cliff
  for (let i = 0; i < 6500 && wood[0].length + wood[1].length + wood[2].length < 1450; i++) {
    const a = dice(i, 330) * Math.PI * 2
    const r = 20 + dice(i, 331) ** 0.75 * 175
    const x = -82 + Math.cos(a) * r
    const z = 190 + Math.sin(a) * r
    if (z < 112 && x > -165 || z < 60) continue
    const t = toTrail(x, z)
    if (t.out < 14 || x < t.x && t.out < 30 && dice(i, 332) < 0.86 || onRiverside(x, z, 6)) continue
    const h = 5 + dice(i, 333) * 6
    wood[x < -110 ? 0 : z < 170 ? 1 : 2].push({ x, z, y: far(x, z) - 0.6, w: h * (0.9 + dice(i, 334) * 0.5), h, ry: a * 7, c: LEAF[i % 5] })
  }
  for (let i = 0; i < 38000; i++) {
    const p = TRAIL[Math.floor(dice(i, 340) * TRAIL.length)]
    const a = dice(i, 341) * Math.PI * 2
    const r = dice(i, 342) * (p.half + 5)
    const x = p.x + Math.cos(a) * r
    const z = p.z + Math.sin(a) * r
    if (z < 88) continue
    const t = toTrail(x, z)
    const cliff = z > RIDGE_Z - 4 && x < t.x
    // The camp site has its own, and its mouth stays open, as does the path to the river
    if (x > -78 && z < 180 && toRiverPath(x, z).out < 0.3) continue
    if (t.out > -0.9 && toGlade(x, z).out < 0) continue
    if (t.d < trodden(t.half) + 0.5 || t.out < -0.2 && dice(i, 343) > 0.32) continue
    // Flowers grow thick behind the fence on the ridge, and here and there along the way up
    const bed = cliff ? t.out > 0.35 && t.out < 3.4 : t.out > 0.1 && t.out < 1.8
    const k = dice(i, 344)
    const gold = dice(i, 349) < dry(z)
    if (gold && t.out < 5.4 && k > 0.04) {
      const low = t.out < 0
      golden[part(z, STRETCHES)].push({ x, z, y: hill(x, z) - 0.05, w: 0.7 + dice(i, 346) * 0.7, h: low ? 0.25 + dice(i, 345) * 0.25 : 0.7 + dice(i, 345) * 0.75, ry: (dice(i, 347) - 0.5) * 1.4, c: ['#ffffff', '#ffe6ae', '#f2d08a', '#ffefcf'][i % 4] })
    } else if (bed && k < (cliff ? 0.9 : 0.5)) {
      const h = 0.55 + dice(i, 345) * 0.6
      flowers[part(z, STRETCHES)].push({ x, z, y: hill(x, z) - 0.04, w: 0.24 + dice(i, 346) * 0.12, h, ry: dice(i, 347) * 6.3, c: COSMOS[Math.floor(dice(i, 348) * (z > 165 ? 3 : COSMOS.length))] })
    } else if (t.out < 4.5) grass[part(z, STRETCHES)].push({ x, z, y: hill(x, z) - 0.05, w: 0.6 + dice(i, 346) * 0.7, h: t.out < 0 ? 0.22 + dice(i, 345) * 0.2 : 0.5 + dice(i, 345) * 0.7, ry: dice(i, 347) * 6.3, c: ['#ffffff', '#e9e3a8', '#cfe6a0'][i % 3] })
  }
  // Short green grass on the camp site halfway up, taller with flowers along its edge
  for (let i = 0; i < 2600; i++) {
    const p = GLADE[Math.floor(dice(i, 390) * GLADE.length)]
    const [a, r] = [dice(i, 391) * 6.3, Math.sqrt(dice(i, 392)) * (p.half + 3)]
    const [x, z] = [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r]
    const out = toGlade(x, z).out
    if (toTrail(x, z).out < 0.4 || out < 0 && dice(i, 393) > 0.5 || Math.hypot(x - p.x, z - p.z) < 1.1) continue
    const k = dice(i, 394)
    if (out > 0.2 && k < 0.4) flowers[part(z, STRETCHES)].push({ x, z, y: hill(x, z) - 0.04, w: 0.24 + dice(i, 395) * 0.12, h: 0.55 + k, ry: k * 15, c: COSMOS[Math.floor(dice(i, 396) * COSMOS.length)] })
    else grass[part(z, STRETCHES)].push({ x, z, y: hill(x, z) - 0.05, w: 0.6 + dice(i, 395) * 0.7, h: out < 0 ? 0.2 + k * 0.2 : 0.45 + k * 0.6, ry: k * 6.3, c: ['#ffffff', '#e9e3a8', '#cfe6a0'][i % 3] })
  }
  // Knee-high dry grass on the camping ground
  for (let i = 0; i < 2600; i++) {
    const p = TRAIL[Math.floor(dice(i, 380) * TRAIL.length)]
    const r = p.half + 3 + dice(i, 381) * 14
    const [x, z] = [p.x + 0.906 * r, p.z - 0.424 * r]
    if (z < CREST.z0) continue
    const t = toTrail(x, z)
    if (t.east < 3 || t.out > 2) continue
    golden[part(z, STRETCHES)].push({ x, z, y: hill(x, z) - 0.05, w: 0.8 + dice(i, 382) * 0.7, h: 0.35 + dice(i, 383) * 0.45, ry: (dice(i, 384) - 0.5) * 1.4, c: ['#ffffff', '#ffe6ae', '#f2d08a', '#ffefcf'][i % 4] })
  }
  // Bushes on the shoulders of the crest, low on the side of the view
  for (let i = 0; i < 3400; i++) {
    const p = TRAIL[Math.floor(dice(i, 350) * TRAIL.length)]
    const a = dice(i, 351) * Math.PI * 2
    const r = p.half + 0.8 + dice(i, 352) * 15
    const [x, z] = [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r]
    const t = toTrail(x, z)
    if (z < 166 || dice(i, 353) > 0.42) continue
    // On the camping ground they stand apart, with room for tents in between
    if (t.east > 0.9 ? t.out < 0.6 && dice(i, 357) > 0.3 : t.out < (x < t.x ? 1.8 : 0.9)) continue
    const h = t.out < 0 ? 0.6 + dice(i, 354) * 0.5 : x < t.x ? 0.7 + dice(i, 354) * 0.5 : 0.9 + dice(i, 354) * 0.9
    bushes[z < 212 ? 0 : z < 248 ? 1 : 2].push({ x, z, y: hill(x, z) - 0.15, w: h * (1.1 + dice(i, 355) * 0.5), h, ry: dice(i, 356) * 6.3, c: DRIED[i % 5] })
  }
  // Mixed, as stretches further off leave out the last ones
  for (const l of golden) l.sort((a, b) => ((a.x * 91.7) % 1) - ((b.x * 91.7) % 1))
  return { near, old, wood, grass, flowers, golden, bushes }
}

/** The same as in shared, standing on the ground. */
const onHill = ([x, z]: [x: number, z: number]): V3 => [x, hill(x, z), z]
const beside = (...at: Parameters<typeof besideTrail>): V3[] => besideTrail(...at).map(onHill)

function built(): THREE.BufferGeometry {
  const kit = new Kit()
  const WHITE = '#ece9e0'
  // The white picket fence between the trail and the cliff, and on round the top
  const west = beside(RIDGE_Z - 3, GROWS, 1, 0.28, 0.01)
  for (let i = TRAIL.length - 1, a = Math.PI - 0.44; a > -0.9; a -= 0.17) {
    const p = TRAIL[i]
    const x = p.x + Math.cos(a) * (p.half + 0.28)
    const z = p.z + Math.sin(a) * (p.half + 0.28)
    if (toTrail(x, z).out > 0.1) west.push([x, hill(x, z), z])
  }
  let gone = 0
  for (let i = 1; i < west.length; i++) {
    const [a, b] = [west[i - 1], west[i]]
    const l = Math.hypot(b[0] - a[0], b[2] - a[2])
    if (l < 0.05 || l > 4) continue
    const up = (p: V3, y: number): V3 => [p[0], p[1] + y, p[2]]
    kit.bar(up(a, 0.95), up(b, 0.95), 0.055, WHITE)
    kit.bar(up(a, 0.4), up(b, 0.4), 0.045, WHITE)
    for (let s = (0.32 - (gone % 0.32)) % 0.32; s < l; s += 0.32) {
      const t = s / l
      const at: V3 = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
      const post = Math.round((gone + s) / 0.32) % 6 === 0
      kit.box([post ? 0.1 : 0.045, post ? 1.3 : 1.12, post ? 0.1 : 0.03], [at[0], at[1] + (post ? 0.55 : 0.5), at[2]], WHITE, 0, { ry: Math.atan2(b[0] - a[0], b[2] - a[2]) })
    }
    gone += l
  }
  // Posts with a rope beside the zigzag, on the side that falls away
  for (const side of [1, -1] as const) {
    const rope = beside(90, RIDGE_Z - 5, side, 0.1, 2.1).filter((p) => toTrail(p[0], p[2]).out > 0 && toGlade(p[0], p[2]).out > 0 && toRiverPath(p[0], p[2]).out > 0.25)
    rope.forEach((p, i) => {
      kit.box([0.11, 1.15, 0.11], [p[0], p[1] + 0.5, p[2]], '#7a5a3e')
      const q = rope[i + 1]
      if (q && Math.hypot(q[0] - p[0], q[2] - p[2]) < 3.4) kit.bar([p[0], p[1] + 0.95, p[2]], [q[0], q[1] + 0.95, q[2]], 0.045, '#c9a877')
    })
  }
  // Logs laid across the steep parts
  let next = 0
  for (let i = 1; i < TRAIL.length; i++) {
    const [a, b] = [TRAIL[i - 1], TRAIL[i]]
    const slope = (b.y - a.y) / (b.s - a.s)
    if (b.s < next || slope < 0.17 || b.z < 90) continue
    next = b.s + Math.max(0.85, 0.42 / slope)
    kit.put('cyl', [0.15, trodden(b.half) * (1.35 + dice(i, 362) * 0.4), 0.15], [b.x, hill(b.x, b.z) + 0.01, b.z], i % 2 ? '#6d4c33' : '#7c593c', 0, { ry: Math.atan2(b.x - a.x, b.z - a.z) + (dice(i, 363) - 0.5) * 0.16, rz: Math.PI / 2 })
  }
  // The gate: two brick pillars, a beam with a board, as at the real one
  const g = TLANG_GATE
  const gy = hill(g.x, g.z)
  for (const k of [-1, 1]) {
    const x = g.x + k * g.half
    kit.box([0.72, 3.5, 0.72], [x, gy + 1.75, g.z], '#a5533f')
    for (let i = 0; i < 9; i++) kit.box([0.735, 0.03, 0.735], [x, gy + 0.36 * (i + 1), g.z], '#cbb8a4')
    kit.box([0.9, 0.16, 0.9], [x, gy + 3.55, g.z], '#d9d3c5')
    kit.box([0.86, 0.3, 0.86], [x, gy + 0.15, g.z], '#8f8a80')
    kit.box([0.24, 0.32, 0.24], [x, gy + 3.8, g.z], '#ffe2a6', 0.9)
  }
  kit.box([g.half * 2 + 1.1, 0.12, 0.3], [g.x, gy + 3.62, g.z], '#5d6470')
  kit.box([g.half * 2 + 0.2, 1.5, 0.14], [g.x, gy + 4.42, g.z], '#f3f4ee')
  kit.box([g.half * 2 + 0.9, 0.1, 0.8], [g.x, gy + 5.24, g.z], '#5d6470')
  // The fence either side of it, up to the park's own
  for (const [x0, x1] of [[-87, g.x - g.half - 0.4], [g.x + g.half + 0.4, -61.4]]) {
    const n = Math.ceil((x1 - x0) / 0.36)
    for (const y of [0.4, 0.98]) for (let i = 0; i < 4; i++) { const [a, b] = [i, i + 1].map((k) => x0 + ((x1 - x0) * k) / 4); kit.bar([a, hill(a) + y, 81.3], [b, hill(b) + y, 81.3], 0.055, WHITE) }
    for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; kit.box([0.06, 1.15, 0.035], [x, hill(x) + 0.58, 81.3], WHITE) }
  }
  // A notice board before the gate
  kit.box([0.09, 1.9, 0.09], [g.x + 3.9, gy + 0.95, 80.4], '#5a4230')
  kit.box([1.62, 1.02, 0.06], [g.x + 3.9, gy + 1.62, 80.4], '#5a4230')

  for (const b of TLANG_BENCHES) kit.frame.place(b.x, hill(b.x, b.z), b.z, b.ry, () => {
    // Split logs, silver from the weather
    kit.box([1.8, 0.08, 0.42], [0, 0.42, 0], '#a58a68')
    kit.box([1.8, 0.3, 0.06], [0, 0.78, -0.24], '#957a59', 0, { rx: -0.14 })
    for (const x of [-0.72, 0.72]) { kit.box([0.12, 0.42, 0.36], [x, 0.21, 0], '#6d5238'); kit.box([0.08, 0.6, 0.08], [x, 0.66, -0.25], '#6d5238') }
  })
  // The shelter: four posts and a rusty red tin roof
  const s = TLANG_SHELTER
  const sy = hill(s.x, s.z)
  for (const p of TLANG_POSTS) { const y = hill(p.x, p.z); kit.box([0.16, sy + s.h - y + 0.2, 0.16], [p.x, (y - 0.2 + sy + s.h) / 2, p.z], '#6d5238') }
  for (const k of [-1, 1]) {
    kit.box([s.w * 0.64, 0.07, s.d + 1.1], [s.x + k * s.w * 0.29, sy + s.h + 0.34, s.z], '#a0483a', 0, { rz: -k * 0.42 })
    for (let i = 0; i < 9; i++) kit.box([s.w * 0.64, 0.05, 0.05], [s.x + k * s.w * 0.29, sy + s.h + 0.39, s.z - s.d / 2 - 0.4 + i * 0.67], '#8a3a30', 0, { rz: -k * 0.42 })
  }
  kit.box([0.5, 0.42, s.d - 0.6], [s.x + s.w / 2 - 0.35, sy + 0.21, s.z], '#a58a68')
  // The mast, red and white, thinner towards the top
  const m = TLANG_MAST
  const my = hill(m.x, m.z)
  const PARTS = 10
  for (let i = 0; i < PARTS; i++) {
    const [y0, y1] = [(m.h * i) / PARTS, (m.h * (i + 1)) / PARTS]
    const [r0, r1] = [y0, y1].map((y) => m.half * (1 - (y / m.h) * 0.72))
    const c = Math.floor(i / 2) % 2 ? '#f2f1ec' : '#c8402f'
    const feet = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    feet.forEach(([a, b], k) => {
      const [p, q] = feet[(k + 1) % 4]
      kit.bar([m.x + a * r0, my + y0, m.z + b * r0], [m.x + a * r1, my + y1, m.z + b * r1], 0.09, c)
      kit.bar([m.x + a * r0, my + y0, m.z + b * r0], [m.x + p * r1, my + y1, m.z + q * r1], 0.045, c)
      kit.bar([m.x + a * r1, my + y1, m.z + b * r1], [m.x + p * r1, my + y1, m.z + q * r1], 0.05, c)
    })
  }
  for (let i = 0; i < 6; i++) kit.box([0.24, 1.3, 0.12], [m.x + Math.cos(i * 1.05) * 0.5, my + m.h - 1.4 - (i % 2) * 2, m.z + Math.sin(i * 1.05) * 0.5], '#e8ebee', 0, { ry: -i * 1.05 + Math.PI / 2 })
  kit.put('cyl', [0.9, 0.16, 0.9], [m.x - 0.4, my + m.h - 5, m.z - 0.35], '#dfe3e8', 0, { rx: Math.PI / 2, ry: 0.8 })
  kit.bar([m.x, my + m.h, m.z], [m.x, my + m.h + 1.4, m.z], 0.05, '#c8402f')
  // The sign on the top: a slab of wood on two posts
  const n = PEAK_SIGN
  const ny = hill(n.x, n.z)
  kit.frame.place(n.x, ny, n.z, n.ry, () => {
    for (const x of [-1.25, 1.25]) kit.box([0.14, 1.9, 0.14], [x, 0.95, -0.08], '#5a4230')
    kit.box([3, 0.95, 0.09], [0, 1.4, -0.06], '#6b4b33')
    for (let i = 0; i < 7; i++) kit.put('lump', [0.5 + dice(i, 360) * 0.4, 0.34, 0.45], [-1.5 + i * 0.5, 0.1, 0.1], '#98907c')
  })
  // The board where the camp site begins
  kit.frame.place(GLADE_SIGN.x, hill(GLADE_SIGN.x, GLADE_SIGN.z), GLADE_SIGN.z, GLADE_SIGN.ry, () => {
    for (const x of [-0.72, 0.72]) kit.box([0.1, 1.6, 0.1], [x, 0.7, -0.06], '#5a4230')
    kit.box([1.8, 0.72, 0.07], [0, 1.18, -0.02], '#6b4b33')
  })
  // The signpost: an iron pipe that has been painted over many times
  const p = TLANG_POLE
  kit.frame.place(p.x, hill(p.x, p.z), p.z, p.ry, () => {
    const COATS = ['#8a5a2c', '#c99a35', '#8c4a2b', '#2f6a5c', '#c9a13c', '#d9d8cc', '#2c6677', '#7a3d28', '#2f6a5c', '#cfae48', '#35689a', '#d0ab44', '#2f5f8c', '#3c7f86']
    const l = p.h / COATS.length
    COATS.forEach((c, i) => kit.put('cyl', [0.1, l, 0.1], [0, (i + 0.5) * l, 0], c))
    BOARDS.forEach((b) => { if (b.side) kit.box([0.17, 0.07, 0.025], [b.side * 0.12, b.y, 0], '#a4664a') })
    kit.put('lump', [0.62, 0.34, 0.5], [-0.14, 0.06, 0.08], '#a59a84', 0, { ry: 0.5 })
  })
  // The iron ladder with its seat, on lumps of concrete
  const d = TLANG_LADDER
  kit.frame.place(d.x, hill(d.x, d.z), d.z, d.ry, () => {
    const [IRON, WORN] = ['#667b8e', '#8a7a6c']
    const seatY = 1.28
    for (const k of [-1, 1]) {
      kit.bar([k * 0.64, 0, 0.52], [k * 0.52, seatY, 0.24], 0.055, IRON)
      kit.bar([k * 0.58, 0, -0.42], [k * 0.52, seatY, -0.24], 0.055, IRON)
      kit.bar([k * 0.52, seatY, 0.24], [k * 0.52, seatY, -0.24], 0.055, IRON)
      kit.bar([k * 0.52, seatY, -0.24], [k * 0.49, 1.8, -0.36], 0.055, IRON)
      kit.bar([k * 0.52, seatY, 0.24], [k * 0.49, 1.8, -0.36], 0.045, IRON)
      for (const z of [0.52, -0.42]) kit.put('lump', [0.26, 0.24, 0.26], [k * (z > 0 ? 0.64 : 0.58), 0.04, z], '#a08f7c', 0, { ry: z + k })
    }
    for (const y of [0.32, 0.64, 0.96]) { const t = y / seatY; kit.bar([-0.64 + 0.12 * t, y, 0.52 - 0.28 * t], [0.64 - 0.12 * t, y, 0.52 - 0.28 * t], 0.045, y < 0.5 ? WORN : IRON) }
    for (const z of [0.24, 0.08, -0.08, -0.24]) kit.bar([-0.52, seatY, z], [0.52, seatY, z], 0.05, z === 0.24 ? WORN : IRON)
    for (const [y, z] of [[1.56, -0.305], [1.8, -0.36]]) kit.bar([-0.5, y, z], [0.5, y, z], 0.045, IRON)
  })
  // Lanterns along the way, their glass is in Lamps
  for (const p of LANTERNS) { kit.box([0.08, 1.2, 0.08], [p[0], p[1] + 0.6, p[2]], '#4a3a2c'); kit.put('cone', [0.36, 0.16, 0.36], [p[0], p[1] + 1.5, p[2]], '#3a2e24') }
  return kit.done()
}
/** The signs on the pole, from the top down, with their paint. `side` is where each points, and the one on top is bent round the pole. */
const BOARDS: { text: string; side: -1 | 0 | 1; y: number; bg: string; fg: string }[] = [
  { text: 'SIHPHIR', side: 0, y: 3.66, bg: '#dcb52c', fg: '#26282b' },
  { text: 'TOKYO', side: -1, y: 3.33, bg: '#c9ccd0', fg: '#b8688c' },
  { text: 'NEW YORK', side: 1, y: 3.1, bg: '#1f2d6e', fg: '#f3f3ee' },
  { text: 'LUNGLEI', side: -1, y: 2.84, bg: '#6d2138', fg: '#e6e2e0' },
  { text: 'AIZAWL', side: 1, y: 2.6, bg: '#e2b04e', fg: '#5f94c9' },
  { text: 'LONDON', side: -1, y: 2.34, bg: '#d5d6d3', fg: '#2a2f4a' },
  { text: 'PARIS', side: 1, y: 2.1, bg: '#1f7a86', fg: '#f3f1e4' },
]
const BOARD = { w: 1.1, h: 0.25, top: 0.98, px: 512, py: 116 }
/** All of them in one mesh with one picture: a row for each, with its front on the left and its back on the right. */
function boards() {
  const { px, py } = BOARD
  const { g, tex } = makeCanvas(px * 2, py * BOARDS.length)
  const [pos, uv, idx]: number[][] = [[], [], []]
  const quad = (a: V3, b: V3, y: number, u0: number, u1: number, row: number) => {
    const n = pos.length / 3
    const h = BOARD.h / 2
    pos.push(a[0], y - h, a[2], b[0], y - h, b[2], b[0], y + h, b[2], a[0], y + h, a[2])
    const [v0, v1] = [1 - (row + 1) / BOARDS.length, 1 - row / BOARDS.length]
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1)
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  BOARDS.forEach((b, row) => {
    for (const back of [0, 1]) {
      const way = back ? -b.side : b.side
      const tip = way ? py * 0.6 : 0
      g.save()
      g.translate(back * px, row * py)
      g.beginPath()
      g.moveTo(way < 0 ? tip : 0, 2)
      g.lineTo(px - (way > 0 ? tip : 0), 2)
      if (way > 0) g.lineTo(px, py / 2)
      g.lineTo(px - (way > 0 ? tip : 0), py - 2)
      g.lineTo(way < 0 ? tip : 0, py - 2)
      if (way < 0) g.lineTo(0, py / 2)
      g.closePath()
      g.clip()
      g.fillStyle = b.bg
      g.fillRect(0, 0, px, py)
      g.fillStyle = b.fg
      fitText(g, b.text, px / 2 - way * 14, py * 0.54, px * 0.72, py, py * 0.68, 900)
      // Rust along the edges and where the paint has come off
      for (let i = 0; i < 26; i++) {
        const [x, y] = [dice(i, 370 + row) * px, dice(i, 380 + row)]
        g.fillStyle = i % 3 ? '#7c4028b0' : '#f0ebdc90'
        g.beginPath()
        g.ellipse(x, (y < 0.5 ? y * 0.16 : 1 - (1 - y) * 0.16) * py, 3 + dice(i, 390 + row) * 13, 2 + dice(i, 400 + row) * 5, 0, 0, 7)
        g.fill()
      }
      g.restore()
    }
    const [f, r] = [0.022, -0.022]
    if (b.side) {
      const [x0, x1] = b.side < 0 ? [-0.16 - BOARD.w, -0.16] : [0.16, 0.16 + BOARD.w]
      quad([x0, 0, f], [x1, 0, f], b.y, 0, 0.5, row)
      quad([x1, 0, r], [x0, 0, r], b.y, 0.5, 1, row)
    } else {
      // Bent in the middle, so it stands off the pole there
      const [w, z] = [BOARD.top / 2, 0.14]
      quad([-w, 0, 0], [0, 0, z], b.y, 0, 0.25, row)
      quad([0, 0, z], [w, 0, 0], b.y, 0.25, 0.5, row)
      quad([w, 0, -0.005], [0, 0, z - 0.005], b.y, 0.5, 0.75, row)
      quad([0, 0, z - 0.005], [-w, 0, -0.005], b.y, 0.75, 1, row)
    }
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  tex.anisotropy = 8
  return new THREE.Mesh(geo, inClearAir(new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5 })))
}
function Boards() {
  const mesh = useMemo(boards, [])
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.map!.dispose(); mesh.material.dispose() }, [mesh])
  useFrame(() => { mesh.material.color.setScalar(1 - 0.35 * sky.dark) })
  const p = TLANG_POLE
  return <primitive object={mesh} position={[p.x, hill(p.x, p.z), p.z]} rotation-y={p.ry} />
}
const PEAK_SIGN = { x: -93.2, z: 184.2, ry: Math.PI }
const LANTERNS = [...TLANG_LANTERNS, ...GLADE_LANTERNS].map(onHill)

/** The two wings of the gate, always open. */
function Bars() {
  const kits = useMemo(() => [1, -1].map((k) => {
    const kit = new Kit()
    const w = TLANG_GATE.half - 0.4
    for (const y of [0.25, 1.9]) kit.box([w, 0.07, 0.07], [(k * w) / 2, y, 0], '#3a3f47')
    for (let i = 0; i <= 9; i++) kit.box([0.045, 1.85, 0.045], [(k * w * i) / 9, 1.05, 0], '#3a3f47')
    return kit.done()
  }), [])
  useEffect(() => () => kits.forEach((k) => k.dispose()), [kits])
  const y = hill(TLANG_GATE.x, TLANG_GATE.z)
  return <>{[-1, 1].map((k, i) => <group key={k} rotation-y={k * 1.75} position={[TLANG_GATE.x + k * (TLANG_GATE.half - 0.4), y, TLANG_GATE.z]}><mesh geometry={kits[i]} material={bakedMat} /></group>)}</>
}

const FLOCKS = 2
/** Flocks that cross the sky in the west, over the valley, on their way home. Most of them late in the day, when the sun goes down behind them. */
function SunsetBirds() {
  const flocks = useMemo(() => Array.from({ length: FLOCKS }, () => birdFlock(6, 900)), [])
  useEffect(() => () => { for (const f of flocks) { f.geometry.dispose(); f.material.dispose() } }, [flocks])
  useFrame(() => {
    const now = skyNow() / 1000
    const flies = sky.alt > -5 && sky.rain < 0.3 && sky.mist < 0.6
    // Where the sun is, once it is over there. Before that where it will set
    const late = sky.sun.x < -0.2 && sky.alt < 25
    const to = late ? Math.atan2(sky.sun.z, sky.sun.x) : Math.atan2(0.45, -0.89)
    flocks.forEach((f, i) => {
      // One pass takes two minutes, and each flock starts at its own time
      const t = now / 120 + i / FLOCKS
      const [lap, k] = [Math.floor(t) % 997, t % 1]
      f.visible = flies && i < (late ? FLOCKS : 1)
      if (!f.visible) return
      const seed = lap * 7 + i
      const side = dice(seed, 370) < 0.5 ? 1 : -1
      const far = 170 + dice(seed, 371) * 80
      // Across the view, and a little away from it, towards the sun
      const a = to + side * (k - 0.5) * 3
      const r = far * (0.9 + k * 0.5)
      f.position.set(-84 + Math.cos(a) * r, 46 + far * 0.08 + dice(seed, 372) * 14 + Math.sin(k * 9 + seed) * 1.6, 226 + Math.sin(a) * r)
      const b = a + side * 0.02
      f.rotation.y = Math.atan2(-(Math.cos(b) * (r + 0.4) - Math.cos(a) * r), -(Math.sin(b) * (r + 0.4) - Math.sin(a) * r))
      // They come out of the distance at either side, not out of nothing
      f.scale.setScalar((0.85 + dice(seed, 373) * 0.5) * smoothstep(Math.min(k, 1 - k), 0, 0.06))
      f.geometry.instanceCount = 3 + Math.floor(dice(seed, 374) * 4)
      const u = f.material.uniforms
      u.t.value = (now + i * 13) % 3600
      const v = 0.07 + 0.2 * sky.day * Math.min(1, Math.max(0, sky.alt / 25))
      u.c.value.setRGB(v, v * 0.93, v * 0.95)
      u.haze.value = sky.mist
    })
  })
  return <>{flocks.map((f, i) => <primitive key={i} object={f} />)}</>
}

/** The lanterns' glass, and their light once it is dark enough to need it. Both go out at 9 PM. */
function Lamps() {
  const { glass, pts } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(LANTERNS.flatMap(([x, y, z]) => [x, y + 1.3, z]), 3))
    const panes = LANTERNS.map(([x, y, z]) => new THREE.BoxGeometry(0.2, 0.26, 0.2).translate(x, y + 1.3, z))
    return {
      glass: new THREE.Mesh(mergeGeometries(panes), new THREE.MeshLambertMaterial({ color: '#ffdf9e', emissive: '#ffdf9e' })),
      pts: new THREE.Points(g, new THREE.PointsMaterial({ map: glowDot, color: '#ffc36a', size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })),
    }
  }, [])
  const lit = useRef(-1)
  useFrame((_, dt) => {
    const to = tlangLampsOn(skyNow()) ? 1 : 0
    lit.current = lit.current < 0 ? to : THREE.MathUtils.damp(lit.current, to, 1.5, dt)
    glass.material.emissiveIntensity = 0.55 * lit.current
    pts.material.opacity = sky.dark * 0.7 * lit.current
    pts.visible = pts.material.opacity > 0.01
  })
  return <><primitive object={glass} /><primitive object={pts} /></>
}

export function Tlang() {
  const lite = useLite()
  const real = useFine()
  const land = useMemo(() => landShapes(lite ? 2.6 : 1.6), [lite])
  const trail = useMemo(() => stretched(trailShape(), 'z', 16), [])
  const kit = useMemo(() => stretched(built(), 'z', 24), [])
  const plants = useMemo(() => {
    const { near, old, wood, grass, flowers, golden, bushes } = grow()
    const { broad, turned, turnedFar, slim, bush } = TREES(real)
    const [t, b, s, d] = [tuft(), bloom(), stem(), straw()]
    // On Low every third plant is enough
    const some = (l: Plant[], n: number) => (lite ? l.filter((p, i) => p.solid || i % n === 0) : l)
    return {
      trees: [...near.map((l) => planted(lite ? slim : broad, treeMat, some(l, 2))), ...old.map((l, i) => planted(i < 2 ? turnedFar : turned, treeMat, some(l, 3)))],
      wood: [...wood.map((l) => planted(slim, plantMat, some(l, 3))), ...bushes.map((l) => planted(bush, bushMat, some(l, 2)))],
      small: grass.map((l, i) => ({ z: 82 + ((i + 0.5) / STRETCHES) * (GROWS - 82), get x() { return this.z < CREST.z0 ? -88 : lerp(CREST.x0, CREST.x1, (this.z - CREST.z0) / (CREST.z1 - CREST.z0)) }, all: [planted(d, bladeMat, some(golden[i], 3)), planted(t, bladeMat, some(l, 4)), planted(b, bladeMat, some(flowers[i], 2)), planted(s, bladeMat, some(flowers[i], 2))] })),
    }
  }, [lite, real])
  useEffect(() => () => land.forEach((g) => g.dispose()), [land])
  // Far from the fest's lamps the hill goes dark with the sky
  useFrame(({ clock, camera }) => {
    breeze.value = clock.elapsedTime
    mown.value = filming.mown
    air.clear.value = wild(camera.position) * (1 - sky.mist) * (1 - 0.5 * sky.rain)
    air.cloud.value = wild(camera.position) * sky.valley * 0.94
    const v = 1 - 0.45 * sky.dark
    for (const m of [landMat, trailMat, plantMat, treeMat, bushMat, bladeMat]) m.color.setRGB(v * (1 - 0.08 * sky.dark), v, v)
  })
  useEffect(() => () => { for (const m of [...plants.trees, ...plants.wood, ...plants.small.flatMap((s) => s.all)]) { m.geometry.dispose(); m.dispose() } }, [plants])
  // Nothing grows through a tent, a fire or the firewood
  const camps = useStore((s) => s.camps)
  const ground = useMemo(() => camps.map((c) => `${c.x},${c.z},${c.ry}`).join(' '), [camps])
  useEffect(() => {
    const spots = useStore.getState().camps.flatMap((c) => [{ x: c.x, z: c.z, r: TENTS[c.size].r + 0.85 }, { ...fireOf(c), r: 1.5 }, { ...pileOf(c), r: 0.9 }])
    const o = new THREE.Matrix4()
    for (const m of [...plants.wood, ...plants.small.flatMap((s) => s.all)]) {
      const was = (m.userData.hidden ?? []) as [number, number[]][]
      for (const [i, e] of was) m.setMatrixAt(i, o.fromArray(e))
      const hidden: [number, number[]][] = []
      if (spots.length) (m.userData.plants as Plant[]).forEach((p, i) => {
        if (p.z < 95 || !spots.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < s.r)) return
        m.getMatrixAt(i, o)
        hidden.push([i, o.toArray()])
        m.setMatrixAt(i, o.makeScale(0, 0, 0))
      })
      m.userData.hidden = hidden
      if (was.length || hidden.length) m.instanceMatrix.needsUpdate = true
    }
  }, [ground, plants])
  const things = useRef<THREE.Group>(null!)
  const woods = useRef<THREE.Group>(null!)
  const small = useRef<(THREE.Group | null)[]>([])
  useLook((eye) => {
    const d = Math.hypot(eye.x + 88, eye.z - 145)
    const up = eye.z > 150 && eye.x < -20
    show(things.current, up || d < reach(135))
    // From the fest the ridge is a dark shape in the haze, and its trees with it
    show(woods.current, up || d < reach(210))
    plants.small.forEach((s, i) => {
      const g = small.current[i]
      if (!g) return
      const far = Math.hypot(eye.x - s.x, eye.z - s.z)
      show(g, Math.hypot(far, eye.y - 25) < reach(58))
      // They stand in no order, so leaving out the last ones thins a stretch evenly. Further off nobody can tell
      for (const m of s.all) m.count = Math.ceil(m.instanceMatrix.count * (1 - 0.6 * smoothstep(far, reach(24, 90), reach(52, 200))))
    })
  })
  const g = TLANG_GATE
  const gy = hill(g.x, g.z)
  const n = PEAK_SIGN
  const c = GLADE_SIGN
  return (
    <group>
      {land.map((g, i) => <mesh key={i} geometry={g} material={landMat} onBeforeRender={showStretch} />)}
      <group ref={woods}>
        {[...plants.trees, ...plants.wood].map((m, i) => <primitive key={i} object={m} />)}
      </group>
      {plants.small.map((s, i) => <group key={i} ref={(o) => { small.current[i] = o }}>{s.all.map((m, k) => <primitive key={k} object={m} />)}</group>)}
      <group ref={things}>
        <mesh geometry={trail} material={trailMat} onBeforeRender={showStretch} />
        <mesh geometry={kit} material={bakedMat} onBeforeRender={showStretch} />
        <Bars />
        <SunsetBirds />
        <Lamps />
        <Boards />
        {[-1, 1].map((k) => <Sign key={k} text="Sakawrhmuituai Tlang" sub="Mini Biodiversity Park, Sihphir" w={g.half * 2} h={1.36} bg="#f3f4ee" fg="#1d5c46" ink="#2f6f8a" at={[g.x, gy + 4.42, g.z + k * 0.08]} ry={k > 0 ? 0 : Math.PI} />)}
        <Sign text="Open day and night" sub="Camping welcome. Tents are in the Store" w={1.5} h={0.9} bg="#1d5c46" fg="#ffffff" at={[g.x + 3.9, gy + 1.62, 80.36]} ry={Math.PI} />
        <Sign text="Camp site" sub="Tents and bonfires welcome" w={1.66} h={0.6} bg="#6b4b33" fg="#fff3d6" at={[c.x + Math.sin(c.ry) * 0.03, hill(c.x, c.z) + 1.18, c.z + Math.cos(c.ry) * 0.03]} ry={c.ry} />
        <Sign text="Sakawrhmuituai Tlang" sub="Sihphir, Mizoram" w={2.8} h={0.82} bg="#6b4b33" fg="#fff3d6" at={[n.x, hill(n.x, n.z) + 1.4, n.z - 0.02]} ry={n.ry} />
      </group>
    </group>
  )
}
