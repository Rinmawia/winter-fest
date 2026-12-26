import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { sky } from '../lib/sky.ts'
import { wild } from '../lib/wild.ts'
import { useLook } from './Areas.tsx'
import { lookRound } from './inView.ts'
import { useLite } from './prims.tsx'
import { FAR_AWAY, TO_SCREEN, noiseTex } from './Sky.tsx'
import MAP from './ranges.bin?url'

/**
 * What one sees from Sakawrhmuituai Tlang: ridge behind ridge to the horizon, with hardly a house. This is
 * the real land from 1 to 42 km round the top, every spur and gully of it (tools/ranges.mjs gets the
 * heights). It is seen from the peak only, so whatever is hidden from there is left out, and it stands as
 * far away as the sky. The graphics card adds the green, the haze that gets deeper with distance and the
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

/** The land is sorted into this many slices round, so that only those in view are drawn. */
const SLICES = 48

/** The land as triangles, slice by slice and near to far in each. `step` leaves out ways round, for weak devices. */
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
      const up = k ? ((y - EYE - (d * d) / 14_640_000) / d) * TALL : BOTTOM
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
      if (up >= best) seen[i] = 1
      best = Math.max(best, up)
    }
  }
  const idx: number[] = []
  const starts = [0]
  // Twice round, so that whatever is in view lies in one piece
  for (let slice = 0; slice < SLICES * 2; slice++) {
    const from = (slice % SLICES) * (n / SLICES)
    for (let k = 1; k < row; k++) for (let w = from; w < from + n / SLICES; w++) {
      const a = w * row + k
      const b = ((w + 1) % n) * row + k
      if (seen[a] || seen[b]) idx.push(a - 1, b - 1, a, a, b - 1, b)
    }
    starts.push(idx.length)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('face', new THREE.BufferAttribute(nor, 4))
  g.setAttribute('land', new THREE.BufferAttribute(land, 3))
  g.setIndex(idx)
  g.userData.starts = starts
  return g
}

/**
 * The green of a slope, for the ranges and for the hill's own far sides (Tlang.tsx). Plain on purpose: soft patches
 * of darker and lighter forest and no single trees (Rin). `p` is the place in km.
 */
export const GREEN = `
  vec3 green(vec3 p, vec3 n, float ridge) {
    // Drawn from above, or from the side where it is steep, so that nothing is ever pulled long
    vec3 a = abs(n);
    vec2 q = a.y > .74 ? p.xz : a.x > a.z ? p.zy : p.xy;
    float soft = noise(q * .9) * .6 + noise(q.yx * 3.7 + .3) * .4;
    return mix(vec3(.125, .225, .105), vec3(.225, .335, .145), clamp(soft + ridge * .25, 0., 1.));
  }`

export function Ranges() {
  const lite = useLite()
  const mesh = useMemo(() => {
    const c = sky.color
    const mat = new THREE.ShaderMaterial({
      // It covers itself from near to far, so it does write how far away it is
      side: THREE.DoubleSide, transparent: true, toneMapped: false,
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
        ${GREEN}
        void main() {
          float km = length(at.xy), high = at.z, y = way.y / length(way.xz);
          vec3 n = normalize(facing.xyz);
          float ridge = facing.w;
          vec2 toSun = normalize(sun.xz + 1e-5);
          float near = dot(normalize(way.xz), toSun) * .5 + .5;
          float dusk = smoothstep(-13., -3., alt) * (1. - smoothstep(6., 18., alt));

          vec3 c = green(vec3(at.x, high, at.y), n, ridge);

          // Light: the sky from above, and the sun from its side
          float face = dot(n, normalize(vec3(sun.x, max(sun.y, .12), sun.z)));
          float shine = max(face, 0.) * smoothstep(-3., 5., alt);
          float open = (.62 + .38 * n.y) * (1. + min(ridge, 0.) * .45 + max(ridge, 0.) * .12);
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
    o.onBeforeRender = (_r, _s, camera, g) => {
      const starts: number[] | undefined = g.userData.starts
      if (!starts) return
      const [way, side] = lookRound(camera)
      const from = Math.floor((way - side) * SLICES)
      const many = Math.min(SLICES, Math.floor((way + side) * SLICES) - from + 1)
      const first = side < 0.5 ? ((from % SLICES) + SLICES) % SLICES : 0
      g.setDrawRange(starts[first], starts[first + many] - starts[first])
    }
    o.frustumCulled = false
    o.renderOrder = -10
    o.visible = false
    return o
  }, [])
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
    return () => { gone = true; clearTimeout(again); mesh.geometry.dispose() }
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
