import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { dice } from '@winter-fest/shared'
import { sky } from '../lib/sky.ts'
import { wild } from '../lib/wild.ts'
import { useLook } from './Areas.tsx'
import { useLite } from './prims.tsx'
import { FAR_AWAY, TO_SCREEN, noiseTex } from './Sky.tsx'
import MAP from './ranges.bin?url'

/**
 * What one sees from Sakawrhmuituai Tlang: ridge behind ridge to the horizon, with hardly a house. This is
 * the real land from 1 to 42 km round the top, every spur and gully of it (tools/ranges.mjs gets the
 * heights). It is seen from the peak only, so whatever is hidden from there is left out, and it stands as
 * far away as the sky. The graphics card adds the trees, the haze that gets deeper with distance and the
 * cloud in the valleys. Takes the place of the town in Skyline.tsx.
 */
const WAYS = 768
const RINGS = 112
const NEAR = 1000
const FAR = 42000
/** Metres above the sea where one looks from. */
const EYE = 1459
/** Heights are drawn steeper than they are, like the hill itself. */
const TALL = 1.55
/** The nearest land goes on down to here, where the hill's own slopes are in front of it. */
const BOTTOM = -1.4

/** The land as triangles, near to far. `step` leaves out ways round, for weak devices. */
function landShape(map: DataView, step: number) {
  const n = WAYS / step
  const far = Array.from({ length: RINGS }, (_, r) => NEAR * (FAR / NEAR) ** (r / (RINGS - 1)))
  const h = new Float32Array(n * RINGS)
  for (let w = 0; w < n; w++) for (let r = 0; r < RINGS; r++) h[w * RINGS + r] = map.getUint16((w * step * RINGS + r) * 2, true) / 10
  const at = (w: number, r: number) => h[((w + n) % n) * RINGS + Math.max(0, Math.min(RINGS - 1, r))]
  // One more ring in front, straight down from the first one
  const row = RINGS + 1
  const pos = new Float32Array(n * row * 3)
  const nor = new Float32Array(n * row * 4)
  const land = new Float32Array(n * row * 3)
  const seen = new Uint8Array(n * row)
  const v = new THREE.Vector3()
  for (let w = 0; w < n; w++) {
    const a = (w / n) * Math.PI * 2
    const [sin, cos] = [Math.sin(a), Math.cos(a)]
    let best = -9
    for (let k = 0; k < row; k++) {
      const r = Math.max(0, k - 1)
      const d = far[r]
      const i = w * row + k
      const y = at(w, r)
      // The tops of the trees, so that a near ridge has a ragged edge. Further off they are too small to see
      const trees = dice(w * 131 + r, 380) * 16 * Math.max(0, 1 - d / 9000)
      const up = k ? ((y + trees - EYE - (d * d) / 14_640_000) / d) * TALL : BOTTOM
      pos.set([sin, up, -cos], i * 3)
      // How steep it is outwards and round, and from that which way the ground faces
      const out = (at(w, r + 1) - at(w, r - 1)) / (far[Math.min(RINGS - 1, r + 1)] - far[Math.max(0, r - 1)])
      const round = (at(w + 1, r) - at(w - 1, r)) / ((d * Math.PI * 4) / n)
      v.set(-(sin * out + cos * round) * TALL, 1, (cos * out - sin * round) * TALL).normalize()
      // Below what lies around it: a gully or a valley. Above: a ridge
      const wide = Math.max(2, Math.round((700 / d) * (n / 6.28)))
      const around = (at(w - wide, r) + at(w + wide, r) + at(w, r - 6) + at(w, r + 6) + at(w - (wide >> 1), r - 3) + at(w + (wide >> 1), r + 3)) / 6
      nor.set([v.x, v.y, v.z, Math.max(-1, Math.min(1, (y - around) / 160))], i * 4)
      // The first ring's ground is a guess: on down the slope, and closer
      if (k) land.set([(sin * d) / 1000, (-cos * d) / 1000, y / 1000], i * 3)
      else land.set([sin * 0.6, -cos * 0.6, (EYE + (BOTTOM / TALL) * 600) / 1000], i * 3)
      if (up >= best - 0.004) seen[i] = 1
      best = Math.max(best, up)
    }
  }
  const idx: number[] = []
  for (let k = 1; k < row; k++) for (let w = 0; w < n; w++) {
    const a = w * row + k
    const b = ((w + 1) % n) * row + k
    if (seen[a] || seen[b]) idx.push(a - 1, b - 1, a, a, b - 1, b)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('face', new THREE.BufferAttribute(nor, 4))
  g.setAttribute('land', new THREE.BufferAttribute(land, 3))
  g.setIndex(idx)
  return g
}

/**
 * What grows on a slope, for the ranges and for the hill's own far sides (Tlang.tsx): forest in the gullies,
 * bamboo and grass on the ridges, and now and then a cleared field. `p` is the place in km, `px` how many km a
 * pixel covers there. `leaves` tells how much brighter or darker the crowns are here on their sunny and dark sides.
 */
export const FOREST = `
  float grain(vec2 p, float often, float px) { return textureLod(tNoise, p * often, log2(max(px * often * 256., .01)) + .2).r; }
  vec2 any2(vec2 c) { vec3 h = fract(vec3(c.xyx) * vec3(.1031, .1030, .0973)); h += dot(h, h.yzx + 33.33); return fract((h.xx + h.yz) * h.zy); }
  vec3 forest(vec3 p, vec3 n, float ridge, float px, vec3 sun, out float leaves) {
    // Drawn from above, or from the side where it is steep, so that nothing is ever pulled long
    vec3 a = abs(n);
    vec2 q = p.xz, light = sun.xz;
    if (a.y < .74) { if (a.x > a.z) { q = p.zy; light = sun.zy; } else { q = p.xy; light = sun.xy; } }
    light /= length(light) + .001;
    // The noise repeats. Pushed about by itself and turned, it does not show
    vec2 bent = q + (vec2(noise(q * 1.13), noise(q.yx * 1.31 + .4)) - .5) * .16;
    float big = grain(q, 1.7, px), mid = grain(bent.yx, 5.3, px), fine = grain(mat2(.8, .6, -.6, .8) * bent, 11.7, px);
    vec3 c = mix(vec3(.085, .185, .095), vec3(.18, .30, .125), smoothstep(.2, .85, mid * .55 + big * .45));
    float dry = noise(p.xz * .21 + .37) * .5 + noise(p.zx * .83) * .3 + big * .2;
    float bamboo = smoothstep(.55, .63, dry + ridge * .24 + (mid - .5) * .12);
    c = mix(c, mix(vec3(.27, .39, .15), vec3(.40, .47, .20), mid), bamboo * .75);
    leaves = (mid - .5) * .35;
    // Each tree by itself, as long as it is a few pixels wide
    float seen = 1. - smoothstep(.16, .5, px * 62.);
    #ifndef LITE
    if (seen > 0.) {
      vec2 g = q * 62., cell = floor(g), off = vec2(0.), id = vec2(.5);
      float best = -9.;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 o = vec2(float(i), float(j)), h = any2(cell + o + 200.);
        vec2 d = g - cell - o - .15 - .7 * h;
        float size = .55 + .35 * fract(h.x * 7.3 + h.y * 3.1);
        float up = size * (1. - dot(d, d) / (size * size));
        if (up > best) { best = up; off = d / size; id = h; }
      }
      float dome = clamp(1. - dot(off, off), 0., 1.);
      leaves += seen * (dot(off, light) * .75 + dome * .7 - .5);
      c *= mix(vec3(1.), mix(vec3(.80, .86, .82), vec3(1.24, 1.14, 1.), id.x), seen);
    }
    #endif
    leaves += (fine - .5) * .4;
    float field = smoothstep(.83, .85, noise(p.zx * .37 + .61) + (mid - .5) * .05) * smoothstep(.55, .8, n.y);
    c = mix(c, mix(vec3(.55, .47, .27), vec3(.45, .43, .22), mid) * (.85 + .3 * fine), field * .8);
    leaves *= 1. - field;
    return c;
  }`

export function Ranges() {
  const lite = useLite()
  const mesh = useMemo(() => {
    const c = sky.color
    const mat = new THREE.ShaderMaterial({
      // It covers itself from near to far, so it does write how far away it is
      side: THREE.DoubleSide, transparent: true, toneMapped: false, defines: lite ? { LITE: 1 } : {},
      uniforms: {
        tNoise: { value: noiseTex() },
        low: { value: c.low }, mid: { value: c.mid }, glow: { value: c.glow }, fog: { value: c.fog }, lit: { value: c.cloudLit }, sun: { value: sky.sun },
        day: { value: 0 }, dark: { value: 1 }, sunny: { value: 0 }, mist: { value: 0 }, valley: { value: 0 }, rain: { value: 0 }, alt: { value: 0 }, t: { value: 0 }, k: { value: 0 },
      },
      vertexShader: `
        attribute vec4 face; attribute vec3 land; varying vec3 way, at; varying vec4 facing;
        ${FAR_AWAY}
        void main() {
          way = position; at = land; facing = face;
          gl_Position = farAway(position);
          // Behind everything else, but nearer ridges before further ones
          gl_Position.z = gl_Position.w * (.99985 + .00012 * clamp(log(length(land.xy)) / 3.74, 0., 1.));
        }`,
      fragmentShader: `
        varying vec3 way, at; varying vec4 facing;
        uniform sampler2D tNoise; uniform vec3 low, mid, glow, fog, lit, sun; uniform float day, dark, sunny, mist, valley, rain, alt, t, k;
        float noise(vec2 p) { return texture2D(tNoise, p).r; }
        ${FOREST}
        void main() {
          float km = length(at.xy), high = at.z, y = way.y / length(way.xz);
          vec3 n = normalize(facing.xyz);
          float ridge = facing.w;
          vec2 toSun = normalize(sun.xz + 1e-5);
          float near = dot(normalize(way.xz), toSun) * .5 + .5;
          float dusk = smoothstep(-13., -3., alt) * (1. - smoothstep(6., 18., alt));

          // How much land one pixel covers
          float px = km * length(fwidth(way / length(way.xz))) * .7;
          vec3 g = vec3(at.x, high, at.y);
          // Small spurs that the height data is too coarse for
          float e = .012;
          float s0 = noise(at.xy * .55), sx = noise((at.xy + vec2(e, 0.)) * .55), sz = noise((at.xy + vec2(0., e)) * .55);
          vec3 bumpy = normalize(n - vec3(sx - s0, 0., sz - s0) * 2.6);
          float leaves;
          vec3 c = forest(g, n, ridge, px, sun, leaves);
          n = bumpy;

          // Light: the sky from above, and the sun from its side
          float face = dot(n, normalize(vec3(sun.x, max(sun.y, .12), sun.z)));
          float shine = max(face, 0.) * (1. + leaves) * smoothstep(-3., 5., alt);
          float open = (.62 + .38 * n.y) * (1. + min(ridge, 0.) * .45 + max(ridge, 0.) * .12) * (1. + leaves * .35);
          vec3 warm = mix(vec3(1.08, 1.03, .90), glow * 1.1, dusk * .7);
          c *= mix(vec3(.11, .145, .22), mix(vec3(.80, .87, .95), vec3(.66, .76, .88), sunny), day * day) * open + warm * shine * 1.15 * sunny * max(day, dusk * .45);

          // Far land turns into the color of the air, and towards a low sun into fire. The air lies thicker down in the valleys
          vec3 air = mix(mix(low, mid, .5), glow, near * near * near * dusk * .62);
          float thick = 1. + .9 * smoothstep(1.1, .2, high);
          float haze = 1. - exp(-km * thick / mix(17., 13., day));
          haze = clamp(haze + (1. - haze) * rain * .4, 0., .95);
          c = mix(c, air, haze);

          // Romei: a sea of cloud lies in the valleys and laps round the ridges
          float w = noise(at.xy * .11 + vec2(t * .0006, 0.)) * .6 + noise(at.xy * .43 - vec2(0., t * .0009)) * .4;
          float top = mix(.1, .64, valley) + (w - .5) * .28;
          float level = (1. - smoothstep(top - .05, top + .05, high)) * smoothstep(0., .3, valley);
          c = mix(c, mix(mix(fog, vec3(1.), .35 * day), lit, .5 * day) * (.82 + .2 * w), level * .94);

          // A village here and there on a crest, small and far away
          vec2 cell = floor(at.xy * 16.);
          float r = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
          vec2 in1 = fract(at.xy * 16.) - .5;
          float town = smoothstep(.70, .82, noise(at.xy * .043 + .2)) * smoothstep(.12, .4, ridge) * smoothstep(2.5, 4., km);
          c += vec3(1., .78, .45) * step(.72, r) * smoothstep(.32, .1, length(in1)) * town * dark * (.35 + .5 * fract(r * 91.)) * (1. - level) * (1. - mist);

          c = mix(c, fog, mist * (.45 + .45 * smoothstep(0., 9., km)));
          // Down where the hill's own slopes end, both are lost in the same air
          c = mix(c, fog, smoothstep(-.6, -1.2, y) * .5);
          gl_FragColor = vec4(c, k);
          ${TO_SCREEN}
        }`,
    })
    const o = new THREE.Mesh(new THREE.BufferGeometry(), mat)
    o.frustumCulled = false
    o.renderOrder = -10
    o.visible = false
    return o
  }, [lite])
  const u = mesh.material.uniforms
  useEffect(() => {
    let gone = false
    let again = 0
    const load = () => fetch(MAP).then((a) => { if (!a.ok) throw new Error(`${a.status}`); return a.arrayBuffer() }).then((b) => {
      if (gone) return
      mesh.geometry.dispose()
      mesh.geometry = landShape(new DataView(b), lite ? 2 : 1)
    }).catch(() => { if (!gone) again = window.setTimeout(load, 8000) })
    load()
    return () => { gone = true; clearTimeout(again); mesh.geometry.dispose(); mesh.material.dispose() }
  }, [mesh, lite])
  useLook((eye) => {
    const k = wild(eye)
    mesh.visible = k > 0
    u.k.value = k
  })
  useFrame(({ clock }) => {
    if (!mesh.visible) return
    for (const k of ['day', 'dark', 'sunny', 'mist', 'valley', 'rain', 'alt'] as const) u[k].value = sky[k]
    u.t.value = clock.elapsedTime
  })
  return <primitive object={mesh} />
}
