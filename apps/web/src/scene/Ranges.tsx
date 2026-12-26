import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { sky } from '../lib/sky.ts'
import { wild } from '../lib/wild.ts'
import { useLook } from './Areas.tsx'
import { FAR_AWAY, TO_SCREEN, noiseTex } from './Sky.tsx'
import { RANGES_MAP } from './rangesMap.ts'

/**
 * What one sees from Sakawrhmuituai Tlang: ridge behind ridge to the horizon, with hardly a house. The
 * crests are the real ones, worked out from height data for 42 km round the top. Each of the seven belts
 * is a line round the horizon in a small picture, and the graphics card fills in the woods, the haze that
 * gets deeper with distance and the cloud in the valleys. Takes the place of the town in Skyline.tsx.
 */
const WAYS = 512
/** How far off each belt lies, in km. */
const KM = [1.35, 2.2, 3.5, 5.6, 9.2, 15.7, 31]
const BELTS = KM.length
/** Heights are drawn steeper than they are, like the hill itself. */
const TALL = 1.55
/** The band covers from far below the horizon, where the hill's own slopes take over, to a little above it. */
const BOTTOM = -1.3
const TOP = 0.16

export function Ranges() {
  const mesh = useMemo(() => {
    const raw = atob(RANGES_MAP)
    const px = new Float32Array(WAYS * BELTS)
    for (let i = 0; i < px.length; i++) px[i] = (((raw.charCodeAt(i * 2) + raw.charCodeAt(i * 2 + 1) * 256) / 65535) * 0.8 - 0.6) * TALL
    const crests = new THREE.DataTexture(Uint16Array.from(px, THREE.DataUtils.toHalfFloat), WAYS, BELTS, THREE.RedFormat, THREE.HalfFloatType)
    crests.wrapS = THREE.RepeatWrapping
    crests.minFilter = crests.magFilter = THREE.LinearFilter
    crests.needsUpdate = true
    const geo = new THREE.CylinderGeometry(1, 1, TOP - BOTTOM, 96, 1, true).translate(0, (TOP + BOTTOM) / 2, 0)
    const c = sky.color
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, toneMapped: false,
      uniforms: {
        tCrests: { value: crests }, tNoise: { value: noiseTex() },
        low: { value: c.low }, mid: { value: c.mid }, glow: { value: c.glow }, fog: { value: c.fog }, lit: { value: c.cloudLit }, sun: { value: sky.sun },
        day: { value: 0 }, dark: { value: 1 }, sunny: { value: 0 }, mist: { value: 0 }, valley: { value: 0 }, rain: { value: 0 }, alt: { value: 0 }, t: { value: 0 }, k: { value: 0 },
      },
      vertexShader: `varying vec3 way;\n${FAR_AWAY}void main() { way = position; gl_Position = farAway(position); }`,
      fragmentShader: `
        varying vec3 way;
        uniform sampler2D tCrests, tNoise; uniform vec3 low, mid, glow, fog, lit, sun; uniform float day, dark, sunny, mist, valley, rain, alt, t, k;
        float noise(vec2 p) { return texture2D(tNoise, p).r; }
        void main() {
          // Two ways to count round the horizon, each with its jump on another side: the one without a jump here is used
          float a0 = atan(way.x, -way.z) / 6.2831853, a1 = fract(a0);
          float az = fwidth(a0) <= fwidth(a1) + 1e-6 ? a0 : a1;
          float y = way.y / length(way.xz);
          float px = fwidth(y);
          float near = dot(normalize(way.xz), normalize(sun.xz + 1e-5)) * .5 + .5;
          float dusk = smoothstep(-13., -3., alt) * (1. - smoothstep(6., 18., alt));
          // Far land turns into the color of the air, and towards a low sun into fire
          vec3 air = mix(mix(low, mid, .5), glow, near * near * near * dusk * .62);
          float side = cos(6.2831853 * az + atan(sun.x, sun.z));

          vec4 sum = vec4(0.);
          // Near to far: whatever a nearer ridge leaves free is filled by the next one
          for (int i = 0; i < ${BELTS}; i++) {
            float n = float(i);
            float km = ${KM.map((v, i) => `${i ? `i == ${i} ? ` : 'i == 0 ? '}${v.toFixed(2)}`).join(' : ')} : 1.;
            float row = (n + .5) / ${BELTS}.;
            float ragged = noise(vec2(az * (6. + n * 2.), .13 * n + .07)) * .6 + noise(vec2(az * (23. + n * 5.), .29 * n)) * .4 - .5;
            float crest = texture2D(tCrests, vec2(az, row)).r + ragged * (.016 / (1. + n * .55));
            float cover = smoothstep(-px, px, crest - y);
            if (cover <= 0.) continue;
            float down = crest - y;

            // Spurs and gullies run down from the crest, lit from the side the sun is on
            float spur = noise(vec2(az * (9. + n * 4.) + down * .7, down * (1.4 + n * .7) + n * .37));
            float spur2 = noise(vec2(az * (9. + n * 4.) + down * .7 + .012, down * (1.4 + n * .7) + n * .37));
            float slope = clamp((spur2 - spur) * 7. * (side > 0. ? 1. : -1.), -1., 1.);
            // Trees, in patches of every size. The ground is seen at a slant, so they lie flat
            float bend = noise(vec2(az * 5., y * 1.3 + n * .4)) * .5;
            float woods = noise(vec2(az * (31. + n * 14.) + bend, y * (15. + n * 11.) + bend)) * .55 + noise(vec2(az * (83. + n * 31.) - bend * 2., y * (39. + n * 23.))) * .45;
            vec3 green = mix(vec3(.17, .29, .17), vec3(.42, .50, .25), smoothstep(.4, .95, spur * .75 + woods * .25));
            green *= .9 + .2 * woods + slope * .22 * sunny;
            vec3 c = green * mix(vec3(.10, .13, .2), mix(vec3(.62, .68, .76), vec3(1.05, 1.01, .92), sunny), day * day);

            float haze = 1. - exp(-km / mix(17., 9., day));
            haze = clamp(haze + (1. - haze) * (rain * .4 + smoothstep(.0, .5, down) * .25), 0., .95);
            c = mix(c, air, haze);

            // Romei: a sea of cloud lies in the valleys and laps round the ridges
            float w = noise(vec2(az * 7. + t * .0012, y * 3.1 + n * .21)) * .6 + noise(vec2(az * 19. - t * .0009, y * 7.)) * .4;
            float level = smoothstep(.0, .05, down - .035 / (1. + n * .5) + (w - .5) * .06 - (1. - valley) * .06) * smoothstep(0., .3, valley);
            c = mix(c, mix(mix(fog, vec3(1.), .35 * day), lit, .5 * day) * (.84 + .16 * w), level * .92);

            // A village here and there on a crest, small and far away
            vec2 cell = floor(vec2(az * 2400., y * 420.));
            float r = fract(sin(dot(cell + n * 17., vec2(12.9898, 78.233))) * 43758.5453);
            float town = smoothstep(.74, .9, noise(vec2(az * 3. + n * .31, .5 + n * .17))) * (1. - smoothstep(.004, .03, down)) * step(1.5, n);
            c += vec3(1., .78, .45) * step(.93, r) * town * dark * (.35 + .5 * fract(r * 91.)) * (1. - level) * (1. - mist);

            c = mix(c, fog, mist * (.45 + .45 * smoothstep(0., 9., km)));
            sum.rgb += (1. - sum.a) * cover * c;
            sum.a += (1. - sum.a) * cover;
            if (sum.a > .995) break;
          }
          if (sum.a < .004) discard;
          vec3 c = sum.rgb / sum.a;
          // Down where the hill's own slopes end, both are lost in the same air
          c = mix(c, fog, smoothstep(-.45, -.95, y) * .85);
          gl_FragColor = vec4(c, sum.a * k);
          ${TO_SCREEN}
        }`,
    })
    const o = new THREE.Mesh(geo, mat)
    o.frustumCulled = false
    o.renderOrder = -10
    o.visible = false
    return o
  }, [])
  useLook((eye) => {
    const k = wild(eye)
    mesh.visible = k > 0
    mesh.material.uniforms.k.value = k
  })
  useFrame(({ clock }) => {
    const u = mesh.material.uniforms
    for (const k of ['day', 'dark', 'sunny', 'mist', 'valley', 'rain', 'alt'] as const) u[k].value = sky[k]
    u.t.value = clock.elapsedTime
  })
  return <primitive object={mesh} />
}
