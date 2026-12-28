import { useFrame } from '@react-three/fiber'
import {
  ABOVE, Anim, BOULDERS, BRIDGE, CRAFTS, type Craft, type CraftKind, FALLS, FISH, FISH_IDS, type FishId, JETTY, JETTY_SIGN, RIVER, RIVER_PATH, RIVER_SIGN, RIVER_TREES, STREAM, TENTS, WATER,
  deckAt, dice, fireOf, hill, inValley, tallOf, toArm, toRiverPath, toShore, toStream, toTrail,
  isFloaty, type RodItem, type Stood,
} from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { reach } from '../lib/farSight.ts'
import { playAt } from '../lib/audio.ts'
import { WET_BOULDERS, bobbing, catches, craftNow, stoodAt } from '../lib/river.ts'
import { type Ent, ents, me, serverNow } from '../lib/runtime.ts'
import { sky } from '../lib/sky.ts'
import { WAVES_GLSL, stepWaves, waves } from '../lib/waves.ts'
import { inDeep, river, shoal } from '../lib/wild.ts'
import { GFX } from '../lib/gfx.ts'
import { get, useStore } from '../lib/store.ts'
import { show, useLook } from './Areas.tsx'
import { STROKE } from './Avatar.tsx'
import { Deep } from './Deep.tsx'
import { Shallows, crabShape, shrimpShape } from './Shallows.tsx'
import { Shoal } from './Shoal.tsx'
import { noiseTex } from './Sky.tsx'
import { type Plant, TREES, bladeMat, clearAir, inClearAir, leaves, planted, put, tinted, trailMat, treeMat, tuft } from './Tlang.tsx'
import { sizeOf } from './body.ts'
import { Kit } from './kit.ts'
import { FishStand } from './FishStand.tsx'
import { FloatyView } from './Floaties.tsx'
import { Sign, bakedMat, glowDot, useFine, useLite } from './prims.tsx'
import { shadeSmooth } from './realShade.ts'

/**
 * The riverside at the foot of the hill, after the pictures Rin sent (2026-12-27): green water between pale boulders,
 * gravel and reeds on one side and jungle on the other, and a waterfall where it all comes from. The ground is part of
 * Tlang.tsx, and where everything lies is in shared/river.ts. Water and fall move in their shaders, without new lamps.
 */
type V3 = [number, number, number]
const { smoothstep, lerp } = THREE.MathUtils
const time = river.time
const mirror = { value: new THREE.Color() }
const glint = { dir: { value: new THREE.Vector3(0, 1, 0) }, color: { value: new THREE.Color() } }

// ---- Water ----

/** The river's surface as one flat sheet of squares, a little into the bank, where the ground hides it. */
function waterShape(): THREE.BufferGeometry {
  const step = 1.25
  const [nx, nz] = [Math.ceil((RIVER.x1 - RIVER.x0) / step), Math.ceil((RIVER.z1 - RIVER.z0) / step)]
  const id = new Int32Array((nx + 1) * (nz + 1)).fill(-1)
  const pos: number[] = []
  const flow: number[] = []
  const deep: number[] = []
  const idx: number[] = []
  const point = (i: number, j: number) => {
    const k = j * (nx + 1) + i
    if (id[k] >= 0) return id[k]
    const [x, z] = [RIVER.x0 + i * step, RIVER.z0 + j * step]
    const [s, a] = [toStream(x, z), toArm(x, z)]
    const l = s.out < a.out ? s : a
    // Quick in the middle and where it is narrow, and wild under the fall
    const falls = Math.hypot(x - FALLS.x, z - (FALLS.z - 3))
    const quick = (l === s ? 0.75 + (10 - s.half) * 0.12 : 0.5) * (1 - 0.6 * smoothstep(l.d / l.half, 0.3, 1.1)) + 0.9 * (1 - smoothstep(falls, 4, 22))
    const stone = WET_BOULDERS.reduce((m, b) => Math.min(m, Math.hypot(b.x - x, b.z - z) - b.r), 9)
    pos.push(x, WATER, z)
    flow.push(-l.ux * quick, -l.uz * quick)
    deep.push(WATER - hill(x, z), Math.min(1, 1.15 * (1 - smoothstep(falls, 2.5, 12)) + 0.5 * (1 - smoothstep(stone, 0, 1.3))))
    return (id[k] = pos.length / 3 - 1)
  }
  const isWet = (x: number, z: number) => Math.min(toStream(x, z).out, toArm(x, z).out) < 1.6
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (!isWet(RIVER.x0 + (i + 0.5) * step, RIVER.z0 + (j + 0.5) * step)) continue
    const [a, b, c, d] = [point(i, j), point(i + 1, j), point(i, j + 1), point(i + 1, j + 1)]
    idx.push(a, c, b, b, c, d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 2))
  g.setAttribute('deep', new THREE.Float32BufferAttribute(deep, 2))
  g.setIndex(idx)
  return g
}
/** The river that comes to the edge up there, and falls. `flow` counts the metres along it, and `deep` runs across. */
function fallShape(): THREE.BufferGeometry {
  const way: V3[] = []
  const bend = FALLS.z + 0.7
  for (let k = 0; k <= 8; k++) { const t = k / 8; way.push([lerp(ABOVE.x, FALLS.x, t), FALLS.top + 0.06 * Math.sin(k * 2), lerp(ABOVE.z + 8, bend, t)]) }
  const high = FALLS.top - WATER + 0.4
  for (let k = 1; k <= 16; k++) { const t = k / 16; way.push([FALLS.x, FALLS.top - high * t * t * (0.55 + 0.45 * t), bend - 3.1 * t ** 0.8]) }
  const pos: number[] = []
  const at: number[] = []
  const idx: number[] = []
  const N = 10
  let s = 0
  way.forEach((p, i) => {
    if (i) s += Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1], p[2] - way[i - 1][2])
    for (let k = 0; k <= N; k++) {
      const u = (k / N) * 2 - 1
      const low = Math.max(0, i - 8) / 16
      // Rounded in the middle, and wider the further down it is
      const w = (FALLS.half - 0.1) * (0.88 + 0.2 * low)
      pos.push(p[0] + u * w, p[1], p[2] - 0.7 * (1 - u * u) * Math.min(1, low * 4) + (dice(i * 20 + k, 560) - 0.5) * 0.25 * Math.min(1, low * 6))
      at.push(u, s, low)
      if (i && k) { const v = i * (N + 1) + k; idx.push(v - N - 2, v - 1, v - N - 1, v - N - 1, v - 1, v) }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('along', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const n = g.attributes.normal
  for (let i = 0; i < n.count; i++) if (n.getY(i) - n.getZ(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
  return g
}
const waterMat = (() => {
  const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tNoise: { value: noiseTex() }, time, shoal, tWaves: waves.map, wavesAt: waves.at, mirror, sunDir: glint.dir, sunColor: glint.color })
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec2 flow, deep;\nvarying vec2 vFlow, vDeep;\nvarying vec3 vAt;\nvoid main() {\nvAt = position; vFlow = flow; vDeep = deep;')
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec2 vFlow, vDeep;\nvarying vec3 vAt;\nuniform sampler2D tNoise;\nuniform float time;\nuniform vec3 mirror, sunDir, sunColor, shoal;${WAVES_GLSL}
      // Carried along with the water, in two turns that fade into each other, so that it never runs away with the bends
      vec2 drift(vec2 p, float scale, float pace) {
        float a = fract(time * pace), b = fract(time * pace + .5);
        vec2 p0 = (p - vFlow * a * 2.6) * scale, p1 = (p - vFlow * b * 2.6) * scale + .37;
        float k = abs(1. - 2. * a);
        return mix(vec2(texture2D(tNoise, p0).r, texture2D(tNoise, p0 * 1.07 + .51).r), vec2(texture2D(tNoise, p1).r, texture2D(tNoise, p1 * 1.07 + .51).r), k);
      }
      void main() {
      vec2 wide = drift(vAt.xz, .055, .3), fine = drift(vAt.xz, .21, .42);
      vec3 up = normalize(vec3((wide.x + fine.x - 1.) * .34, 1., (wide.y + fine.y - 1.) * .34));
      vec3 rip = ripples(vAt.xz);
      up = normalize(up - vec3(rip.x, 0., rip.y) * 2.2);
      vec3 eye = normalize(cameraPosition - vAt);
      // From high above one looks onto it, not into it
      float over = smoothstep(5., 16., cameraPosition.y - vAt.y);
      float white = vDeep.y > .001 ? smoothstep(1.02 - vDeep.y * .75, 1.2 - vDeep.y * .5, fine.x * .7 + wide.y * .55) * vDeep.y : 0.;
      // A thin pale seam where it laps at the stones
      white = max(white, .5 * smoothstep(.16, .02, abs(vDeep.x - .05 - .1 * fine.y)) * smoothstep(.45, .7, wide.x));
      // Foam on the crests of the higher waves
      white = max(white, .75 * smoothstep(.03, .08, rip.z + (fine.x - .5) * .05));`)
      .replace('#include <color_fragment>', `
        vec3 water = mix(vec3(.2, .44, .32), vec3(.025, .19, .15), smoothstep(.1, 2.1, vDeep.x));
        water *= .8 + .4 * wide.x;
        diffuseColor.rgb = mix(water, vec3(.86, .93, .92), white);
        diffuseColor.a = max(smoothstep(-.02, .3, vDeep.x) * mix(mix(.5, .88, smoothstep(.1, 1.7, vDeep.x)), .96, over), white * smoothstep(-.12, .05, vDeep.x));
        // Clearer over the school of big fish, see Shoal.tsx
        float clear = shoal.z > 0. ? 1. - smoothstep(shoal.z * .55, shoal.z * 1.35, distance(vAt.xz, shoal.xy)) : 0.;
        diffuseColor.a *= 1. - .78 * clear * (1. - white) * (1. - over);`)
      .replace('#include <opaque_fragment>', `
        float graze = pow(1. - max(dot(up, eye), 0.), 3.) * .62 + .04;
        // The woods lie dark green on the water, and the sky only further out
        vec3 shows = mix(mirror * vec3(.2, .34, .24), mirror * vec3(.62, .78, .74), smoothstep(.42, .85, wide.x * .6 + graze * .6));
        outgoingLight = mix(outgoingLight, shows, graze * (1. - white));
        // The side of a wave that leans away shows the sky, the one towards you the dark water
        outgoingLight *= 1. - 1.9 * clamp(dot(rip.xy, normalize(eye.xz)), -.5, .5);
        outgoingLight += mirror * 1.5 * max(0., -dot(rip.xy, normalize(eye.xz)));
        // Many small sparks and not one white sheet, as the ripples are finer than the waves
        vec3 tilt = normalize(up + vec3(fine.y - .5, 0., fine.x - .5) * .55);
        float shine = pow(max(dot(reflect(-sunDir, tilt), eye), 0.), 220.);
        outgoingLight += sunColor * shine;
        diffuseColor.a = min(1., diffuseColor.a + graze * .5 * (1. - .6 * clear) * step(.02, vDeep.x) + shine * .3);
        #include <opaque_fragment>`)
    clearAir(s)
  }
  m.customProgramCacheKey = () => 'river'
  return m
})()
const fallMat = (() => {
  const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tNoise: { value: noiseTex() }, time })
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec3 along;\nvarying vec3 vAlong;\nvoid main() {\nvAlong = along;')
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vAlong;\nuniform sampler2D tNoise;\nuniform float time;\nvoid main() {')
      .replace('#include <color_fragment>', `
        // Long threads that get quicker as they fall
        float s = vAlong.y * mix(.05, .028, vAlong.z);
        float a = texture2D(tNoise, vec2(vAlong.x * 1.15, s - time * .34)).r;
        float b = texture2D(tNoise, vec2(vAlong.x * 2.9 + .4, s * 1.6 - time * .62)).r;
        float n = a * .55 + b * .55;
        float falls = smoothstep(0., .06, vAlong.z);
        float white = mix(smoothstep(.62, .95, n) * .6, .5 + .5 * smoothstep(.3, .7, n), falls);
        diffuseColor.rgb = mix(vec3(.16, .34, .28), vec3(.88, .95, .95), white);
        float edge = 1. - abs(vAlong.x);
        diffuseColor.a = smoothstep(0., .3, edge + (a - .55) * .55 * falls) * mix(.9, .74 + .26 * smoothstep(.25, .6, n), falls);`)
      // It is lit from every side, as the drops throw the light about
      .replace('#include <opaque_fragment>', 'outgoingLight *= 1.12;\n#include <opaque_fragment>')
    clearAir(s)
  }
  m.customProgramCacheKey = () => 'riverfall'
  return m
})()
/**
 * Mist over the valley's floor (Rin, 2026-12-27: from up on the hill one saw too much of the riverside). Three thin
 * layers that drift apart, thick for an eye high above them and gone for whoever is down there. They end softly where
 * the slopes come up through them, so the crowns of the trees stand out of it.
 */
const HAZE = [WATER + 2.6, WATER + 5.4, WATER + 8.6]
function hazeShape(): THREE.BufferGeometry {
  const step = 5
  const pos: number[] = []
  const over: number[] = []
  const idx: number[] = []
  const [x0, z0] = [RIVER.x0 - 25, RIVER.z0 - 15]
  const [nx, nz] = [Math.ceil((RIVER.x1 + 45 - x0) / step), Math.ceil((RIVER.z1 + 30 - z0) / step)]
  HAZE.forEach((y, k) => {
    const from = pos.length / 3
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const [x, z] = [x0 + i * step, z0 + j * step]
      pos.push(x, y, z)
      // Not over the hill road, and thinner towards the outer edge
      over.push(smoothstep(y - hill(x, z), 0, 3.5) * (1 - smoothstep(toShore(x, z).out, 6, 26)), k)
      if (i && j) { const v = from + j * (nx + 1) + i; idx.push(v - nx - 2, v - 1, v - nx - 1, v - nx - 1, v - 1, v) }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('over', new THREE.Float32BufferAttribute(over, 2))
  g.setIndex(idx)
  return g
}
const hazeMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  uniforms: { tNoise: { value: null as THREE.Texture | null }, time, k: { value: 0 }, c: { value: new THREE.Color() } },
  vertexShader: 'attribute vec2 over; varying vec2 vOver; varying vec3 vAt; void main() { vAt = position; vOver = over; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 vOver; varying vec3 vAt; uniform sampler2D tNoise; uniform float time, k; uniform vec3 c;
    void main() {
      float a = texture2D(tNoise, vAt.xz * .006 + vOver.y * .31 + time * vec2(.0011, .0007)).r, b = texture2D(tNoise, vAt.xz * .021 - vOver.y * .17 - time * vec2(.0016, .0009)).r;
      float thick = smoothstep(.12, .75, a * .65 + b * .45);
      gl_FragColor = vec4(c * (.94 + .1 * a), k * vOver.x * (.2 + .5 * thick));
      #include <colorspace_fragment>
    }`,
})
/** The spray at the foot of the fall. */
const MIST = 26
const mistMat = new THREE.PointsMaterial({ map: glowDot, color: '#dfeeee', size: 4.2, transparent: true, opacity: 0.16, depthWrite: false })
function Mist() {
  const pts = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MIST * 3), 3))
    const p = new THREE.Points(g, mistMat)
    p.frustumCulled = false
    return p
  }, [])
  useEffect(() => () => pts.geometry.dispose(), [pts])
  useFrame(() => {
    if (!pts.parent?.visible) return
    const p = pts.geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < MIST; i++) {
      const t = (time.value * (0.1 + dice(i, 570) * 0.08) + dice(i, 571)) % 1
      const a = dice(i, 572) * Math.PI
      const r = 1.5 + t * 5
      p.setXYZ(i, FALLS.x + Math.cos(a) * r * 0.5, WATER + 0.2 + Math.sin(t * Math.PI) * (1.2 + dice(i, 573) * 2.6), FALLS.z - 5.5 - Math.sin(a) * r)
    }
    p.needsUpdate = true
    const v = 0.25 + 0.75 * sky.day
    mistMat.color.setRGB(v * 0.9, v * 0.96, v * 0.96)
    mistMat.opacity = 0.09 + 0.09 * sky.day
  })
  return <primitive object={pts} />
}

// ---- Stones, plants and what is built ----

const stoneMat = inClearAir(new THREE.MeshLambertMaterial({ vertexColors: true }))
/** A boulder the water has rounded: pale on top, darker with moss and water towards its foot. */
function stoneShape(detail: number): THREE.BufferGeometry {
  const g = leaves(detail, 12).scale(2, 2, 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.4) p.setY(i, -0.4)
  shadeSmooth(g, 75)
  const n = p.count
  const col = new Float32Array(n * 3)
  const [low, top] = [new THREE.Color('#5a6052'), new THREE.Color('#ffffff')]
  const c = new THREE.Color()
  for (let i = 0; i < n; i++) { c.copy(low).lerp(top, smoothstep(p.getY(i), -0.35, 0.45) * (0.85 + 0.15 * dice(Math.round(p.getX(i) * 97 + p.getY(i) * 57 + p.getZ(i) * 31), 580))); col.set([c.r, c.g, c.b], i * 3) }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.deleteAttribute('uv')
  return g
}
const STONE = ['#b9b4a6', '#a8a598', '#c6bfae', '#96958c', '#b0a893']
/** Every stone and plant of the valley. `near` ones are only there from close by. */
function grow() {
  const big: Plant[] = [...BOULDERS.map((b, i) => ({ x: b.x, z: b.z, y: hill(b.x, b.z) + b.h * 0.28, w: b.r * 1.05, h: b.h * 0.78, ry: i * 2.3, c: STONE[i % 5], solid: true as const }))]
  // The cliff beside the fall, and its lip
  for (let i = 0; i < 110; i++) {
    const side = i % 2 ? 1 : -1
    const up = dice(i, 590)
    const x = FALLS.x + side * (FALLS.half + (i % 5 ? 0.35 : -1.6) + dice(i, 591) ** 1.5 * 8.5)
    const z = FALLS.z + 0.5 + up * 1.4 + (dice(i, 595) - 0.5) * 0.8 - Math.abs(x - FALLS.x) * 0.1
    big.push({ x, z, y: lerp(WATER, hill(x, z + 2), up * 0.96), w: 0.9 + dice(i, 592) ** 2 * 1.9, h: 1 + dice(i, 593) * 1.5, ry: dice(i, 594) * 6, c: ['#8b897c', '#77776c', '#9a9688'][i % 3] })
  }
  for (const [x, z, r] of [[-1.2, 270.4, 1.7], [10.2, 270.6, 1.8], [12.8, 280, 2], [1.4, 281, 1.6]]) big.push({ x, z, y: Math.max(hill(x, z), FALLS.top - 0.6) + 0.3, w: r, h: r * 0.8, ry: x, c: STONE[0] })
  const pebbles: Plant[] = []
  const reeds: Plant[] = []
  const herbs: Plant[] = []
  for (let i = 0; i < 9000; i++) {
    const x = RIVER.x0 + dice(i, 600) * (RIVER.x1 - RIVER.x0)
    const z = RIVER.z0 + dice(i, 601) * (RIVER.z1 - RIVER.z0)
    if (!inValley(x, z, 0.5)) continue
    const water = Math.min(toStream(x, z).out, toArm(x, z).out)
    if (water < -1.6 || deckAt(x, z) !== null || toRiverPath(x, z).out < 0.4 || Math.hypot(x - FALLS.x, z - FALLS.z) < 9) continue
    const k = dice(i, 602)
    const y = hill(x, z)
    const jetty = x < -50 && Math.abs(z - JETTY.z) < 5
    if (water < 2.6 && k < 0.3 && pebbles.length < 620) { const r = 0.09 + dice(i, 603) ** 2 * 0.34; pebbles.push({ x, z, y: y + r * 0.1, w: r, h: r * 0.62, ry: k * 60, c: STONE[i % 5] }) }
    // Reeds stand in patches at the edge, with gaps for whoever fishes
    else if (Math.abs(water) < 1.3 && !jetty && Math.sin(x * 0.21 + 1) + Math.sin(z * 0.17 + x * 0.05) > 0.55) reeds.push({ x, z, y: y - 0.05, w: 0.9 + dice(i, 604) * 0.6, h: 1 + dice(i, 605) * 0.75, ry: k * 6.3, c: ['#c9dc8a', '#b5cf7c', '#dfe0a0'][i % 3] })
    else if (water > 2.4 && k < 0.34 + 0.4 * smoothstep(water, 3, 8)) herbs.push({ x, z, y: y - 0.05, w: 0.8 + dice(i, 604) * 0.8, h: 0.24 + dice(i, 605) * 0.4, ry: k * 6.3, c: ['#d5ea9a', '#b9d987', '#e6e4a4'][i % 3] })
  }
  // Jungle on the slopes all round, high and close, and the few trees one walks between
  const jungle: Plant[][] = [[], [], []]
  const LEAF = ['#dfeecb', '#c3dcae', '#a9cc98', '#e8efc0', '#b9d3a0']
  for (let i = 0; i < 5200; i++) {
    const x = RIVER.x0 - 6 + dice(i, 610) * (RIVER.x1 - RIVER.x0 + 48)
    const z = 100 + dice(i, 611) * 205
    if (x < -20 && toTrail(x, z).out < 9) continue
    const s = toShore(x, z).out
    if (s < 2.2 || s > 38 || dice(i, 612) > (s < 12 ? 0.5 : 0.22) || toRiverPath(x, z).out < 2) continue
    if (z > FALLS.z - 6 && Math.abs(x - lerp(FALLS.x, ABOVE.x, Math.max(0, z - FALLS.z) / 24)) < FALLS.half + 3.4) continue
    const h = 6 + dice(i, 613) * 6.5
    const kind = s > 17 ? 2 : z < 190 ? 0 : 1
    if (jungle[kind].length < [170, 210, 230][kind]) jungle[kind].push({ x, z, y: hill(x, z) - 0.6, w: h * (0.75 + dice(i, 614) * 0.45), h, ry: dice(i, 615) * 6.3, c: LEAF[i % 5] })
  }
  for (const [i, t] of RIVER_TREES.entries()) jungle[t.z < 190 ? 0 : 1].push({ ...t, y: hill(t.x, t.z) - 0.15, w: t.h * 0.85, ry: t.h * 7, c: LEAF[i % 5], solid: true })
  // Bamboo leans out over the water from the foot of the slopes
  const canes: Plant[] = []
  for (let i = 0; i < 900 && canes.length < 46; i++) {
    const x = RIVER.x0 + dice(i, 620) * (RIVER.x1 - RIVER.x0 + 8)
    const z = 102 + dice(i, 621) * 165
    const s = toShore(x, z).out
    if (s < 0.7 || s > 3.4 || toRiverPath(x, z).out < 2.4 || Math.hypot(x - FALLS.x, z - FALLS.z) < 11 || canes.some((o) => Math.hypot(o.x - x, o.z - z) < 4)) continue
    const h = 5.5 + dice(i, 622) * 3
    canes.push({ x, z, y: hill(x, z) - 0.2, w: h * 0.8, h, ry: dice(i, 623) * 6.3, c: ['#ffffff', '#e4f0c0', '#cfe3a4'][i % 3] })
  }
  return { big, pebbles, reeds, herbs, jungle, canes }
}
/** A clump of bamboo, one metre tall: canes that bow outwards, with narrow leaves in their upper half. */
function bambooShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const cane = new THREE.CylinderGeometry(0.006, 0.01, 1, 4)
  const leaf = new THREE.ConeGeometry(0.02, 0.2, 3)
  const o = new THREE.Object3D()
  const place = (g: THREE.BufferGeometry, a: V3, b: V3, c: string, wide = 1) => {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    o.scale.set(wide, g === cane ? d.length() : 1, wide)
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    o.updateMatrix()
    parts.push(tinted(g, c, o.matrix))
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4
    const out = 0.05 + (i % 3) * 0.035
    const lean = 0.1 + dice(i, 630) * 0.2
    const h = 0.75 + dice(i, 631) * 0.25
    const at = (t: number): V3 => { const r = out + lean * t * t; return [Math.cos(a) * r, h * t * (1 - 0.12 * t * t), Math.sin(a) * r] }
    for (let k = 0; k < 4; k++) place(cane, at(k / 4), at((k + 1) / 4), i % 2 ? '#8fa84e' : '#7b9a45', 1.1 - k * 0.2)
    for (let k = 0; k < 12; k++) {
      const p = at(0.42 + (k / 12) * 0.58)
      const b = k * 2.1 + i
      place(leaf, p, [p[0] + Math.cos(b) * 0.16, p[1] - 0.07, p[2] + Math.sin(b) * 0.16], k % 2 ? '#6f9a3f' : '#86b04e', 1.5)
    }
  }
  return mergeGeometries(parts)
}
/** The path down, laid on the ground as the hill's trail is. */
function pathShape(): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const [soil, dust, grass, gravel] = ['#a57c55', '#c6a985', '#7f9a4c', '#aca696'].map((v) => new THREE.Color(v))
  const c = new THREE.Color()
  const N = 12
  RIVER_PATH.forEach((p, i) => {
    const [a, b] = [RIVER_PATH[Math.max(0, i - 1)], RIVER_PATH[Math.min(RIVER_PATH.length - 1, i + 1)]]
    const l = Math.hypot(b.x - a.x, b.z - a.z)
    for (let k = 0; k <= N; k++) {
      const off = ((k / N) * 2 - 1) * (p.half + 1.2)
      const [x, z] = [p.x + ((b.z - a.z) / l) * off, p.z - ((b.x - a.x) / l) * off]
      // Over the hill road's own strip where the two meet, which has other corners
      pos.push(x, hill(x, z) + (toTrail(x, z).out < 2 ? 0.09 : 0.03), z)
      const d = Math.abs(off) + (dice(i * 20 + k, 640) - 0.5) * 0.5
      c.copy(soil).lerp(dust, dice(i * 20 + k, 641) * 0.7).lerp(gravel, smoothstep(i / RIVER_PATH.length, 0.8, 1)).lerp(i > RIVER_PATH.length * 0.88 ? gravel : grass, smoothstep(d, p.half - 0.6, p.half + 0.5))
      col.push(c.r, c.g, c.b)
      if (i && k) { const v = i * (N + 1) + k; idx.push(v - N - 2, v - 1, v - N - 1, v - N - 1, v - 1, v) }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const n = g.attributes.normal
  for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
  return g
}
/** The bridge, the jetty, the boards, and logs across the steep parts of the path. */
function built(): THREE.BufferGeometry {
  const kit = new Kit()
  const WOOD = ['#8f6f4c', '#7f6143', '#9b7b57', '#87694a']
  const b = BRIDGE
  const l = Math.hypot(b.bx - b.ax, b.bz - b.az)
  const [ux, uz] = [(b.bx - b.ax) / l, (b.bz - b.az) / l]
  const at = (s: number, side: number): V3 => { const [x, z] = [b.ax + ux * s + uz * side, b.az + uz * s - ux * side]; return [x, deckAt(b.ax + ux * Math.max(0.02, Math.min(l - 0.02, s)), b.az + uz * Math.max(0.02, Math.min(l - 0.02, s)))!, z] }
  for (let s = 0.12, i = 0; s < l; s += 0.3, i++) {
    const [p, q] = [at(s, 0), at(Math.min(l, s + 0.3), 0)]
    kit.box([0.26, 0.07, b.half * 2 + 0.2], [p[0], p[1] - 0.035, p[2]], WOOD[i % 4], 0, { ry: Math.atan2(-uz, ux), rz: Math.atan2(q[1] - p[1], 0.3) })
  }
  for (const side of [-1, 1]) {
    const w = side * (b.half + 0.05)
    for (let s = 0; s < l - 0.1; s += 1.6) {
      const [p, q] = [at(s, w), at(Math.min(l, s + 1.6), w)]
      const up = (v: V3, y: number): V3 => [v[0], v[1] + y, v[2]]
      kit.bar(up(p, -0.12), up(q, -0.12), 0.14, '#6b4f36')
      kit.bar(up(p, -0.2), up(p, 1.02), 0.1, '#6b4f36')
      kit.bar(up(p, 0.98), up(q, 0.98), 0.075, '#7a5b3e')
      kit.bar(up(p, 0.52), up(q, 0.52), 0.05, '#7a5b3e')
    }
    kit.bar(((v) => [v[0], v[1] - 0.2, v[2]] as V3)(at(l, w)), ((v) => [v[0], v[1] + 1.02, v[2]] as V3)(at(l, w)), 0.1, '#6b4f36')
    // Legs, clear of the middle where the boats pass
    for (const s of [3.4, 8, l - 8, l - 3.4]) { const p = at(s, w * 0.9); kit.bar([p[0], hill(p[0], p[2]) - 0.3, p[2]], [p[0], p[1] - 0.1, p[2]], 0.2, '#5c4430') }
  }
  const j = JETTY
  for (let x = j.x0 + 0.1, i = 0; x < j.x1; x += 0.29, i++) kit.box([0.26, 0.07, j.half * 2], [x, j.y - 0.035, j.z], WOOD[(i * 3) % 4])
  for (const s of [-1, 1]) {
    kit.box([j.x1 - j.x0, 0.16, 0.12], [(j.x0 + j.x1) / 2, j.y - 0.14, j.z + s * (j.half - 0.15)], '#6b4f36')
    for (let x = j.x0 + 0.4; x < j.x1 + 0.1; x += 2.5) { const g = hill(x, j.z + s * j.half); kit.put('cyl', [0.2, j.y + 0.45 - g + 0.4, 0.2], [x, (j.y + 0.45 + g - 0.4) / 2, j.z + s * (j.half + 0.02)], '#5c4430'); kit.put('cyl', [0.23, 0.07, 0.23], [x, j.y + 0.47, j.z + s * (j.half + 0.02)], '#d9d3c5') }
  }
  // A step up from the bank, and a rack with the life jackets the boats lend
  kit.box([0.5, 0.3, 1.9], [j.x0 - 0.3, j.y - 0.4, j.z], '#7a5b3e')
  const r = { x: j.x0 - 0.8, z: j.z + 3 }
  kit.frame.place(r.x, hill(r.x, r.z), r.z, 1.9, () => {
    for (const x of [-0.9, 0.9]) kit.box([0.09, 1.7, 0.09], [x, 0.8, 0], '#6b4f36')
    kit.box([2, 0.08, 0.1], [0, 1.6, 0], '#7a5b3e')
    for (const x of [-0.6, -0.2, 0.2, 0.6]) { kit.box([0.3, 0.52, 0.12], [x, 1.22, 0.03], '#ff6a1f'); kit.box([0.31, 0.05, 0.13], [x, 1.16, 0.03], '#fff3d0'); kit.box([0.1, 0.16, 0.13], [x, 1.42, 0.03], '#3a2a20') }
  })
  for (const s of [RIVER_SIGN, JETTY_SIGN]) kit.frame.place(s.x, hill(s.x, s.z), s.z, s.ry, () => {
    for (const x of [-0.8, 0.8]) kit.box([0.1, 1.75, 0.1], [x, 0.75, -0.06], '#5a4230')
    kit.box([2, 1, 0.07], [0, 1.22, -0.02], '#6b4b33')
  })
  let next = 3
  for (let i = 1; i < RIVER_PATH.length; i++) {
    const [p, q] = [RIVER_PATH[i - 1], RIVER_PATH[i]]
    const slope = Math.abs(q.y - p.y) / (q.s - p.s)
    if (q.s < next || slope < 0.17) continue
    next = q.s + Math.max(0.9, 0.42 / slope)
    kit.put('cyl', [0.15, q.half * 1.5, 0.15], [q.x, hill(q.x, q.z) + 0.01, q.z], i % 2 ? '#6d4c33' : '#7c593c', 0, { ry: Math.atan2(q.x - p.x, q.z - p.z), rz: Math.PI / 2 })
  }
  return kit.done()
}

// ---- Fish ----

const fishShapes = new Map<string, THREE.BufferGeometry>()
/** A fish one metre long that looks along +z, in these colors. */
export function fishShape(id: FishId | 'plain'): THREE.BufferGeometry {
  let g = fishShapes.get(id)
  if (g) return g
  const f = id === 'plain' ? { c: '#ffffff', b: '#ffffff', f: '#d8d8d8', long: 1 } : FISH[id]
  const slim = 1 / Math.max(0.75, f.long)
  if (id === 'crab' || id === 'redCrab') { fishShapes.set(id, (g = crabShape(f.c, f.b, f.f))); return g }
  if (id === 'shrimp' || id === 'prawn') { fishShapes.set(id, (g = shrimpShape(f.c, f.b, f.f))); return g }
  const ball = new THREE.SphereGeometry(0.5, 10, 8)
  const fin = new THREE.ConeGeometry(0.5, 1, 4)
  const turned = (s: V3, at: V3, r: V3) => new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s))
  const parts = [
    tinted(ball, f.c, put(0, 0.02, 0.06, 0.17 * slim, 0.3 * slim, 0.84)), tinted(ball, f.b, put(0, -0.035 * slim, 0.1, 0.155 * slim, 0.24 * slim, 0.72)),
    tinted(fin, f.f, turned([0.3 * slim, 0.26, 0.03], [0, 0.02, -0.42], [Math.PI / 2, 0, 0])), tinted(fin, f.f, turned([0.24, 0.16 * slim, 0.02], [0, 0.17 * slim, 0], [0, Math.PI / 2, 0])),
    ...[-1, 1].map((s) => tinted(fin, f.f, turned([0.1, 0.2 * slim, 0.02], [s * 0.1 * slim, -0.09 * slim, 0.2], [0.5, 0, s * 2.2]))),
    ...[-1, 1].map((s) => tinted(ball, '#0c1014', put(s * 0.062 * slim, 0.04 * slim, 0.36, 0.035))),
  ]
  g = mergeGeometries(parts)
  fishShapes.set(id, g)
  return g
}
export const fishMat = inClearAir(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
const SCHOOL = 30
const o = new THREE.Object3D()
/** Fish under the surface, small ones together and a few big ones alone. Now and then one jumps. */
function School() {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(fishShape('plain'), fishMat, SCHOOL)
    const c = new THREE.Color()
    for (let i = 0; i < SCHOOL; i++) m.setColorAt(i, c.set(FISH[FISH_IDS[[1, 1, 2, 0, 5, 9, 12][i % 7]]].c).multiplyScalar(1.5))
    m.frustumCulled = false
    return m
  }, [])
  useEffect(() => () => mesh.dispose(), [mesh])
  const jump = useRef({ i: 0, at: -9, next: 4 })
  useFrame(({ camera }) => {
    if (!mesh.parent?.visible) return
    const t = time.value
    const j = jump.current
    if (t > j.next) {
      j.i = Math.floor(Math.random() * SCHOOL)
      j.at = t
      j.next = t + 5 + Math.random() * 9
    }
    const n = STREAM.length - 1
    for (let i = 0; i < SCHOOL; i++) {
      // Groups of five go up and down their own stretch of the river
      const team = Math.floor(i / 5)
      const mid = 6 + ((team + 0.5) / (SCHOOL / 5)) * (n - 14)
      const way = Math.sin(t * (0.05 + team * 0.007) + team * 2)
      const k = Math.max(0.01, Math.min(n - 0.01, mid + way * 6 + (dice(i, 650) - 0.5) * 1.6))
      const [a, b] = [STREAM[Math.floor(k)], STREAM[Math.floor(k) + 1]]
      const [dx, dz] = [b.x - a.x, b.z - a.z]
      const l = Math.hypot(dx, dz)
      const side = (dice(team, 651) - 0.5) * a.half * 0.9 + (dice(i, 652) - 0.5) * 1.8 + 0.3 * Math.sin(t * 0.7 + i)
      const x = a.x + dx * (k % 1) + (dz / l) * side
      const z = a.z + dz * (k % 1) - (dx / l) * side
      const u = j.i === i ? (t - j.at) / 0.9 : 2
      const up = u < 1 ? Math.sin(u * Math.PI) * 0.95 : 0
      const s = (i % 7 === 6 ? 0.85 : i % 7 > 3 ? 0.55 : 0.3) * (0.8 + dice(i, 653) * 0.4)
      o.position.set(x, WATER - 0.22 - s * 0.2 + up, z)
      const fore = Math.cos(t * (0.05 + team * 0.007) + team * 2) >= 0 ? 1 : -1
      o.rotation.set(u < 1 ? -Math.cos(u * Math.PI) * 0.9 : 0, Math.atan2(dx * fore, dz * fore) + 0.16 * Math.sin(t * 7 + i * 2), 0, 'YXZ')
      o.scale.setScalar(s)
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
      if (u < 1 && u > 0.93 && j.at > 0) { j.at = -9; if (Math.hypot(x - camera.position.x, z - camera.position.z) < 35) playAt('plop', x, WATER, z, { vol: 0.5, ref: 6, pace: 0.9 }) }
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} />
}

/** As many floats as are drawn at once, and the pieces of each line. */
const MOST = 40
const PIECES = 7
/** The tip of the rod of somebody who fishes, from their feet: to the side, up and forward, as Avatar.tsx holds it. */
const TIP = { side: 0.22, up: 2.29, out: 1.95 }
/** The same from a chair, with the hips straight. */
const TIP_SAT = { side: 0, up: 1.66, out: 1.94 }
const tip = new THREE.Vector3()
function tipOf(e: Ent) {
  const at = e.anim === Anim.sit || e.anim === Anim.paddle ? TIP_SAT : TIP
  const look = get().players[e.id]?.look
  const k = look ? sizeOf(tallOf(look)) : 1
  const [s, c] = [Math.sin(e.ry), Math.cos(e.ry)]
  return tip.set(e.pos.x + (s * at.out + c * at.side) * k, e.pos.y + at.up * k, e.pos.z + (c * at.out - s * at.side) * k)
}
/** A rod in its holder, a forked stick in the ground, leaning out over the water along +z. In the colors of Avatar.tsx. */
const LEAN = 0.8
const REST = { up: 0.36, long: 2.32 }
const stands = new Map<RodItem, THREE.BufferGeometry>()
function standShape(rod: RodItem): THREE.BufferGeometry {
  let g = stands.get(rod)
  if (g) return g
  const kit = new Kit()
  const [body, grip, ring, reel] = { rod: ['#d1ab5e', '#8a5f3c', '#7d5a2c', ''], rod2: ['#2f7f96', '#22262e', '#c9d2da', '#c9d2da'], rod3: ['#23262e', '#7a2320', '#f2c14e', '#f2c14e'] }[rod]
  const on = (d: number): V3 => [0, REST.up + d * Math.cos(LEAN), d * Math.sin(LEAN)]
  kit.bar([0, -0.3, 0.08], [0, 0.4, 0.08], 0.05, '#6b4a2c')
  for (const s of [-1, 1]) kit.bar([0, 0.38, 0.08], [s * 0.07, 0.52, 0.08], 0.035, '#6b4a2c')
  kit.bar(on(-0.3), on(0.16), 0.05, grip)
  kit.bar(on(0.16), on(0.9), 0.032, body)
  kit.bar(on(0.9), on(1.6), 0.024, body)
  kit.bar(on(1.6), on(REST.long), 0.014, body)
  for (const d of [0.18, 0.9, 1.6]) kit.put('ball', [0.05, 0.05, 0.05], on(d), ring)
  if (reel) kit.put('cyl', [0.1, 0.09, 0.1], [0, REST.up - 0.02, 0.13], reel, 0, { rz: Math.PI / 2 })
  stands.set(rod, (g = kit.done()))
  return g
}
function StoodRod({ id, s }: { id: string; s: Stood }) {
  const mesh = useRef<THREE.Mesh>(null!)
  useFrame(() => {
    const q = stoodAt(id, s)
    mesh.current.visible = !!q
    if (!q) return
    mesh.current.position.set(q.x, q.y, q.z)
    mesh.current.rotation.y = q.ry
  })
  return <mesh ref={mesh} geometry={standShape(s.rod)} material={bakedMat} visible={false} />
}
/** All the rods that stand. Their lines are drawn by Tackle. */
function StoodRods() {
  const all = useStore((s) => s.stood)
  return <>{Object.entries(all).slice(0, MOST).map(([id, s]) => <StoodRod key={id} id={id} s={s} />)}</>
}
/** Everybody's lines and floats, and the fish on their way to whoever caught them. */
function Tackle() {
  const { floats, lines, leaps } = useMemo(() => {
    const kit = new Kit()
    kit.put('ball', [0.13, 0.13, 0.13], [0, 0, 0], '#f4f2ec')
    kit.put('ball', [0.135, 0.1, 0.135], [0, 0.04, 0], '#ff3b2e', 0.25)
    kit.put('cyl', [0.02, 0.16, 0.02], [0, 0.12, 0], '#ff3b2e')
    const floats = new THREE.InstancedMesh(kit.done(), bakedMat, MOST)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOST * PIECES * 6), 3))
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#e8eef0', transparent: true, opacity: 0.6 }))
    floats.frustumCulled = lines.frustumCulled = false
    const leaps = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(fishShape('garra'), fishMat); m.visible = false; return m })
    return { floats, lines, leaps }
  }, [])
  useEffect(() => () => { floats.geometry.dispose(); floats.dispose(); lines.geometry.dispose(); lines.material.dispose() }, [floats, lines])
  useFrame(() => {
    const now = performance.now()
    const p = lines.geometry.attributes.position as THREE.BufferAttribute
    let n = 0
    const draw = (x: number, z: number, bite: number, a: THREE.Vector3) => {
      // Something pulls: it jerks under, again and again
      const y = WATER + 0.02 + 0.025 * Math.sin(now / 380 + x) - (bite ? 0.1 + 0.12 * Math.abs(Math.sin((now - bite) / 130)) : 0)
      const dx = bite ? 0.12 * Math.sin((now - bite) / 170) : 0
      o.position.set(x + dx, y, z)
      o.rotation.set(0.1 * Math.sin(now / 500), 0, 0.12 * Math.sin(now / 610 + z))
      o.scale.setScalar(1)
      o.updateMatrix()
      floats.setMatrixAt(n, o.matrix)
      const sag = bite ? 0 : 0.5
      const at = (t: number, k: number) => p.setXYZ(k, lerp(a.x, x + dx, t), lerp(a.y, y + 0.1, t) - sag * Math.sin(Math.PI * t), lerp(a.z, z, t))
      for (let k = 0; k < PIECES; k++) { at(k / PIECES, (n * PIECES + k) * 2); at((k + 1) / PIECES, (n * PIECES + k) * 2 + 1) }
      n++
    }
    for (const [id, f] of Object.entries(get().floats)) {
      const e = id === me.id ? me : ents.get(id)
      if (e && n < MOST) draw(...f.at, f.bite, tipOf(e))
    }
    for (const [id, s] of Object.entries(get().stood)) {
      const q = n < MOST ? stoodAt(id, s) : null
      if (q) draw(q.fx, q.fz, 0, tip.set(q.x + Math.sin(q.ry) * REST.long * Math.sin(LEAN), q.y + REST.up + REST.long * Math.cos(LEAN), q.z + Math.cos(q.ry) * REST.long * Math.sin(LEAN)))
    }
    floats.count = n
    floats.visible = lines.visible = n > 0
    if (n) { floats.instanceMatrix.needsUpdate = p.needsUpdate = true; lines.geometry.setDrawRange(0, n * PIECES * 2) }
    leaps.forEach((m, i) => {
      const c = catches[i]
      const e = c && (c.id === me.id ? me : ents.get(c.id))
      const t = c ? (now - c.at) / 1000 : 9
      m.visible = !!e && t < 3.2
      if (!m.visible || !e) return
      m.geometry = fishShape(c.fish)
      // Out of the water in an arc, then held up for a look
      const u = Math.min(1, t / 0.75)
      const [hx, hy, hz] = c.to ? [c.to[0], c.to[1] + 1.7, c.to[2]] : [e.pos.x + Math.sin(e.ry) * 0.75, e.pos.y + 1.55, e.pos.z + Math.cos(e.ry) * 0.75]
      m.position.set(lerp(c.from[0], hx, u), lerp(WATER, hy, u) + Math.sin(u * Math.PI) * 1.4, lerp(c.from[1], hz, u))
      m.rotation.set(u < 1 ? -0.6 + u : 0, e.ry + Math.PI / 2 + (u < 1 ? t * 5 : 0.12 * Math.sin(t * 16)), 0, 'YXZ')
      m.scale.setScalar(('scoop' in FISH[c.fish] ? 0.26 : [0.42, 0.6, 0.85, 1.05][FISH[c.fish].rare]) * (t > 2.9 ? (3.2 - t) / 0.3 : 1))
    })
  })
  return <><primitive object={floats} /><primitive object={lines} />{leaps.map((m, i) => <primitive key={i} object={m} />)}</>
}

// ---- Boats and kayaks ----

/** The skin of a hull: ribs from the stern to the bow, open on top, or with a deck. */
function hull(long: number, wide: number, deep: number, high: number, deck: number): THREE.BufferGeometry {
  const pos: number[] = []
  const idx: number[] = []
  const N = 14
  const rib = (t: number): [number, number][] => {
    const w = (wide / 2) * (1 - Math.abs(t) ** 2.6) ** 0.62
    // Bow and stern curve up out of the water
    const up = 0.55 * high * t ** 4
    const keel = -deep * (1 - Math.abs(t) ** 3) + up
    const top: [number, number][] = deck ? [[w * 0.55, high + up + deck * 0.75], [0, high + up + deck], [-w * 0.55, high + up + deck * 0.75]] : []
    return [[-w, high + up], [-w * 0.86, high * 0.35 + up], [-w * 0.42, keel], [w * 0.42, keel], [w * 0.86, high * 0.35 + up], [w, high + up], ...top]
  }
  const M = rib(0).length
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * 2 - 1
    for (const [x, y] of rib(t)) pos.push(x, y, (t * long) / 2)
    if (i) for (let k = 0; k < (deck ? M : M - 1); k++) { const [a, b] = [(i - 1) * M + k, (i - 1) * M + ((k + 1) % M)]; idx.push(a, b, a + M, b, b + M, a + M) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  // Each side its own light, as planks and plastic have edges
  const flat = g.toNonIndexed()
  flat.computeVertexNormals()
  g.dispose()
  return flat
}
const crafts = new Map<string, THREE.BufferGeometry>()
const UNIT = new THREE.Matrix4()
/** Boat 0 is red and boat 1 blue, so that people can tell them apart. */
function craftShape(kind: CraftKind, id: number): THREE.BufferGeometry {
  const key = kind === 'boat' ? `boat${id}` : kind
  let g = crafts.get(key)
  if (g) return g
  const kit = new Kit()
  const k = CRAFTS[kind]
  if (kind === 'boat') {
    const paint = id ? '#2f7fb8' : '#c9412f'
    kit.add(hull(k.long, k.wide, 0.28, 0.42, 0), UNIT, '#a97f55')
    // A painted band along the rim
    const rim = hull(k.long + 0.06, k.wide + 0.06, -0.24, 0.44, 0)
    kit.add(rim, UNIT, paint)
    // Floor boards, as wide as the hull is at their outer ends
    const room = (z: number) => k.wide * (1 - (Math.abs(z) / (k.long / 2)) ** 2.6) ** 0.62 * 0.74
    for (let i = -3; i <= 3; i++) kit.box([room((Math.abs(i) + 0.5) * 0.62), 0.05, 0.6], [0, 0.03, i * 0.62], i % 2 ? '#94704a' : '#a07a52')
    for (const [ahead] of [k.seats[0], k.seats[1], k.seats[3]]) kit.box([k.wide * 0.86, 0.07, 0.42], [0, 0.24, ahead - 0.08], '#c79a68')
    for (const s of [-1, 1]) kit.box([0.07, 0.16, 0.09], [s * (k.wide / 2 + 0.01), 0.5, 0.15], '#3a3f47')
    kit.box([0.04, 0.05, 0.05], [0, 0.72, k.long / 2 - 0.12], '#f4f2ec')
  } else {
    const [a, b] = kind === 'kayak' ? ['#e5533b', '#ffd166'] : ['#2fa08a', '#f4efe0']
    kit.add(hull(k.long, k.wide, 0.13, 0.1, 0.13), UNIT, a)
    for (const [ahead] of k.seats) { kit.put('ball', [0.56, 0.06, 0.98], [0, 0.225, ahead + 0.14], '#1b1f26'); kit.put('ball', [0.62, 0.05, 1.06], [0, 0.21, ahead + 0.14], b); kit.box([0.4, 0.3, 0.05], [0, 0.36, ahead - 0.3], '#22262e', 0, { rx: -0.15 }) }
    for (const s of [-1, 1]) kit.box([0.05, 0.02, k.long * 0.2], [0, 0.27, s * k.long * 0.33], b)
  }
  crafts.set(key, (g = kit.done()))
  return g
}
/** An oar that turns in its lock, blade out, and a paddle with a blade at either end. */
const oarShape = (() => { let g: THREE.BufferGeometry | null = null; return () => { if (!g) { const k = new Kit(); k.bar([-0.55, 0, 0], [1.5, 0, 0], 0.05, '#d9c08a'); k.box([0.62, 0.02, 0.17], [1.75, 0, 0], '#e8d5a4'); g = k.done() } return g } })()
const paddleShape = (() => { let g: THREE.BufferGeometry | null = null; return () => { if (!g) { const k = new Kit(); k.bar([-0.85, 0, 0], [0.85, 0, 0], 0.035, '#22262e'); for (const s of [-1, 1]) k.put('ball', [0.44, 0.2, 0.03], [s * 1.02, 0, 0], '#ffd166'); g = k.done() } return g } })()
const wakeMat = new THREE.MeshBasicMaterial({ map: glowDot, color: '#dff0ee', transparent: true, opacity: 0.3, depthWrite: false })
const wakePlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)

function CraftView({ craft }: { craft: Craft }) {
  const root = useRef<THREE.Group>(null!)
  const sweeps = useRef<(THREE.Mesh | null)[]>([])
  const wake = useRef<THREE.Mesh>(null!)
  const was = useRef({ x: 0, z: 0, v: 0 })
  const k = CRAFTS[craft.kind]
  useFrame((_, dt) => {
    const now = serverNow()
    const q = craftNow(craft)
    const b = bobbing(craft.id, now)
    const g = root.current
    g.position.set(q.x, WATER + b.y, q.z)
    g.rotation.set(-b.pitch, q.ry, -b.roll, 'YXZ')
    const w = was.current
    const v = Math.hypot(q.x - w.x, q.z - w.z) / Math.max(dt, 0.001)
    w.v += (Math.min(6, v) - w.v) * (1 - Math.exp(-4 * dt))
    w.x = q.x
    w.z = q.z
    const on = v > 0.25
    const t = ((now % 1e7) / 1000) * STROKE
    const s = on ? Math.sin(t) : 0
    sweeps.current.forEach((m, i) => {
      if (!m) return
      if (craft.kind === 'boat') {
        // In at the front, back through the water, and forward again above it
        const side = i ? -1 : 1
        m.visible = true
        m.rotation.set(0, side > 0 ? s * 0.5 : Math.PI - s * 0.5, craft.crew[0] ? -0.24 + (on ? 0.22 * Math.cos(t) : 0.12) : -0.02, 'YXZ')
      } else {
        // Whoever fishes has put theirs away
        const by = craft.crew[i]
        m.visible = !!by && !get().floats[by]
        m.rotation.set(0, s * 0.35, on ? Math.sin(t) * 0.55 : 0.08, 'YXZ')
      }
    })
    const f = smoothstep(w.v, 0.6, 4)
    wake.current.visible = f > 0.02
    wake.current.scale.set(k.wide * (1.5 + f), 1, k.long * (0.8 + f * 0.9))
  })
  return (
    <group ref={root}>
      <mesh geometry={craftShape(craft.kind, craft.id)} material={bakedMat} />
      {craft.kind === 'boat'
        ? [1, -1].map((s, i) => <mesh key={s} ref={(m) => { sweeps.current[i] = m }} geometry={oarShape()} material={bakedMat} position={[s * (k.wide / 2), 0.55, 0.15]} />)
        : k.seats.map(([ahead], i) => <mesh key={ahead} ref={(m) => { sweeps.current[i] = m }} geometry={paddleShape()} material={bakedMat} position={[0, 0.62, ahead + 0.52]} />)}
      <mesh ref={wake} geometry={wakePlane} material={wakeMat} position={[0, 0.015, -k.long * 0.62]} renderOrder={1} visible={false} />
    </group>
  )
}
function Fleet() {
  const list = useStore((s) => s.crafts)
  return <>{list.map((c) => isFloaty(c.kind) ? <FloatyView key={c.id} craft={c} /> : <CraftView key={c.id} craft={c} />)}</>
}

export function River() {
  const lite = useLite()
  const real = useFine()
  const { water, fall, path, kit, mist } = useMemo(() => ({ water: waterShape(), fall: fallShape(), path: pathShape(), kit: built(), mist: hazeShape() }), [])
  useEffect(() => () => { for (const g of [water, fall, path, kit, mist]) g.dispose() }, [water, fall, path, kit, mist])
  const plants = useMemo(() => {
    const { big, pebbles, reeds, herbs, jungle, canes } = grow()
    const { broad, slim } = TREES(real)
    const some = (l: Plant[], n: number) => (lite ? l.filter((p, i) => p.solid || i % n === 0) : l)
    const blade = tuft()
    return {
      far: [planted(stoneShape(lite ? 1 : real ? 3 : 2), stoneMat, big), ...jungle.map((l, i) => planted(lite || i === 2 ? slim : broad, treeMat, some(l, 2)))],
      mid: [planted(bambooShape(), treeMat, some(canes, 2))],
      small: [planted(stoneShape(real ? 1 : 0), stoneMat, some(pebbles, 3)), planted(blade, bladeMat, some(reeds, 3)), planted(blade, bladeMat, some(herbs, 3))],
    }
  }, [lite, real])
  const all = useMemo(() => [...plants.far, ...plants.mid, ...plants.small], [plants])
  useEffect(() => () => { for (const m of all) { m.geometry.dispose(); m.dispose() } }, [all])
  // Nothing grows through a tent or a fire here either
  const camps = useStore((s) => s.camps)
  useEffect(() => {
    const spots = camps.filter((c) => inValley(c.x, c.z, 2)).flatMap((c) => [{ x: c.x, z: c.z, r: TENTS[c.size].r + 0.6 }, { ...fireOf(c), r: 1.2 }])
    const m4 = new THREE.Matrix4()
    for (const m of plants.small) {
      const was = (m.userData.hidden ?? []) as [number, number[]][]
      for (const [i, e] of was) m.setMatrixAt(i, m4.fromArray(e))
      const hidden: [number, number[]][] = []
      if (spots.length) (m.userData.plants as Plant[]).forEach((p, i) => {
        if (!spots.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < s.r)) return
        m.getMatrixAt(i, m4)
        hidden.push([i, m4.toArray()])
        m.setMatrixAt(i, m4.makeScale(0, 0, 0))
      })
      m.userData.hidden = hidden
      if (was.length || hidden.length) m.instanceMatrix.needsUpdate = true
    }
  }, [camps, plants])
  const root = useRef<THREE.Group>(null!)
  const trees = useRef<THREE.Group>(null!)
  const close = useRef<THREE.Group>(null!)
  const life = useRef<THREE.Group>(null!)
  const shop = useRef<THREE.Group>(null!)
  const school = useRef<THREE.Group>(null!)
  const haze = useRef<THREE.Mesh>(null!)
  useLook((eye) => {
    const d = Math.max(0, Math.hypot(eye.x + 22, eye.z - 185) - 85)
    // From the fest the hill and its woods stand before it
    const open = eye.z > 96 || eye.y > 14
    show(root.current, open && d < reach(130))
    const deep = inDeep(eye)
    show(trees.current, open && d < reach(190) && !deep)
    show(shop.current, open && d < reach(70))
    show(life.current, open && d < reach(45, 130))
    // Those under water have their own fish, see Deep.tsx
    show(school.current, !deep)
    const over = smoothstep(eye.y, 3, 14)
    hazeMat.uniforms.k.value = over
    show(haze.current, open && d < reach(190) && over > 0)
    show(close.current, open && d < reach(12) && eye.y < reach(40))
  })
  useFrame(({ clock, camera }, dt) => {
    hazeMat.uniforms.tNoise.value ??= noiseTex()
    time.value = clock.elapsedTime % 3600
    stepWaves(camera, dt)
    // Realistic reflects on the water, so there the picture has to know where it is. From below one looks through it
    waterMat.depthWrite = GFX[get().quality].real && camera.position.y > WATER + 0.1
    river.sun.value = sky.sunny * (1 - 0.8 * sky.cloud)
    // The sky as it lies on the water, dimmed by the woods round it
    const f = sky.color.fog
    mirror.value.setRGB(f.x ?? 0, f.y ?? 0, f.z ?? 0, THREE.SRGBColorSpace).multiplyScalar(0.85 - 0.35 * sky.dark)
    glint.dir.value.copy(sky.from).normalize()
    glint.color.value.setRGB(...sky.light.toArray(), THREE.SRGBColorSpace).multiplyScalar(1.4 * sky.sunny + 0.3 * sky.moony)
    hazeMat.uniforms.c.value.setRGB(f.x ?? 0, f.y ?? 0, f.z ?? 0, THREE.SRGBColorSpace)
    const v = 1 - 0.45 * sky.dark
    stoneMat.color.setScalar(v)
    fishMat.color.setScalar(v)
    wakeMat.opacity = 0.1 + 0.25 * sky.day
  })
  const [a, b] = [RIVER_SIGN, JETTY_SIGN]
  return (
    <>
      <group ref={trees}>{[...plants.far, ...plants.mid].map((m, i) => <primitive key={i} object={m} />)}</group>
      <group ref={close}>{plants.small.map((m, i) => <primitive key={i} object={m} />)}</group>
      <group ref={root}>
        <mesh geometry={path} material={trailMat} />
        <mesh geometry={kit} material={bakedMat} />
        <mesh geometry={water} material={waterMat} />
        <mesh geometry={fall} material={fallMat} renderOrder={1} />
        <Mist />
        <Sign text="Riverside" sub="Fishing, boats, kayaks and camping" w={1.86} h={0.86} bg="#6b4b33" fg="#fff3d6" at={[a.x + Math.sin(a.ry) * 0.03, hill(a.x, a.z) + 1.22, a.z + Math.cos(a.ry) * 0.03]} ry={a.ry} />
        <Sign text="Boat rides, free" sub="Up to 4 people, 1 minute a turn" w={1.86} h={0.86} bg="#1f5f6e" fg="#ffffff" at={[b.x + Math.sin(b.ry) * 0.03, hill(b.x, b.z) + 1.22, b.z + Math.cos(b.ry) * 0.03]} ry={b.ry} />
      </group>
      <group ref={shop}><FishStand /></group>
      <group ref={life}><group ref={school}><School /></group><Fleet /><StoodRods /><Tackle /></group>
      <Shallows />
      <Shoal />
      <mesh ref={haze} geometry={mist} material={hazeMat} renderOrder={6} />
      <Deep surface={water} />
    </>
  )
}
