import { dice, starAt } from '@winter-fest/shared'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { GFX } from '../lib/gfx.ts'
import { sky, skyNow, toward } from '../lib/sky.ts'
import { useStore } from '../lib/store.ts'
import { onPeak } from '../lib/wild.ts'
import { useLook } from './Areas.tsx'
import { FAR_AWAY, TO_SCREEN, noiseTex } from './Sky.tsx'

/**
 * The Milky Way, only for whoever stands on the peak of Sakawrhmuituai Tlang (Rin, 2026-12-26). It lies across
 * the sky where the real one does over Aizawl and turns with the night. One thing is not real: its bright heart is
 * on the other side of the band. The real one is up together with the sun in December, so nobody would see it.
 */
const RAD = Math.PI / 180
/** How far the glow reaches to either side of the middle of the band, in degrees. */
const HALF = 42
/** How strong that glow is. In Rin's photo (2026-12-27) it is a faint mauve haze, and the many stars do most of the work. */
const GLOW = 1
/** The north pole of the galaxy and its middle: right ascension and declination. */
const POLE = [192.859, 27.128] as const
const HEART = [266.405, -28.936] as const

const way = (l: number, b: number): [number, number, number] => [Math.cos(l) * Math.cos(b), Math.sin(l) * Math.cos(b), Math.sin(b)]

function band() {
  const across = 90
  const up = 6
  const pos: number[] = []
  const at: number[] = []
  const index: number[] = []
  for (let i = 0; i <= across; i++) for (let j = 0; j <= up; j++) {
    const l = (i / across) * 360 - 180
    const b = ((j / up) * 2 - 1) * HALF
    pos.push(...way(l * RAD, b * RAD))
    at.push(l, b)
    if (i < across && j < up) { const n = i * (up + 1) + j; index.push(n, n + up + 1, n + 1, n + 1, n + up + 1, n + up + 2) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('at', new THREE.Float32BufferAttribute(at, 2))
  g.setIndex(index)
  return g
}

/** Far from the town there are stars everywhere: most are white or bluish, a few golden. They stand closer together along the band. */
function dust(n: number) {
  const pos = new Float32Array(n * 3)
  const k = new Float32Array(n)
  const tint = new Float32Array(n * 3)
  const bell = (i: number, salt: number) => Math.sqrt(-2 * Math.log(1 - dice(i, salt) * 0.999)) * Math.cos(dice(i, salt + 1) * Math.PI * 2)
  for (let i = 0; i < n; i++) {
    const near = dice(i, 100) < 0.4
    pos.set(way(dice(i, 101) * Math.PI * 2, near ? bell(i, 103) * 13 * RAD : Math.asin(dice(i, 103) * 2 - 1)), i * 3)
    k[i] = dice(i, 105) ** 5
    const c = dice(i, 106)
    tint.set(c < 0.45 ? [0.55, 0.68, 1] : c < 0.92 ? [0.95, 0.96, 1] : [1, 0.82, 0.6], i * 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('k', new THREE.BufferAttribute(k, 1))
  g.setAttribute('tint', new THREE.BufferAttribute(tint, 3))
  return g
}

const TURN_MS = 5000
const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3()

export function MilkyWay() {
  const lite = useStore((s) => GFX[s.quality].lite)
  const { group, u } = useMemo(() => {
    const u = { turn: { value: new THREE.Matrix3() }, on: { value: 0 }, px: { value: 1 }, moon: { value: sky.moon }, moony: { value: 0 }, tNoise: { value: noiseTex() } }
    const looks = { transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false, uniforms: u, defines: lite ? { LITE: 1 } : {} }
    // The air near the horizon swallows it, and the moon outshines what is near it
    const dim = 'float dim(vec3 d) { return on * smoothstep(.02, .34, d.y) * (1. - moony * (.3 + .6 * smoothstep(.6, 1., dot(d, moon)))); }\n'
    const glow = new THREE.Mesh(band(), new THREE.ShaderMaterial({
      // The dust also takes away some of the sky behind it
      ...looks, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: `attribute vec2 at; uniform mat3 turn; varying vec2 g; varying vec3 way;\n${FAR_AWAY}void main() { g = at; way = turn * position; gl_Position = farAway(way); }`,
      fragmentShader: `
        varying vec2 g; varying vec3 way; uniform float on, moony; uniform vec3 moon; uniform sampler2D tNoise;
        ${dim}
        // Whole numbers of tiles all the way round, so there is no seam. The last number blurs it
        float cloud(float tiles, vec2 off, float soft) { return texture2D(tNoise, g / 360. * tiles + off, soft).r; }
        void main() {
          float big = cloud(4., vec2(.13, .4), 3.), mid = cloud(11., vec2(.6, .2), 3.);
          float fine = mid;
          #ifndef LITE
            fine = cloud(27., vec2(.3, .7), 2.);
          #endif
          float b = g.y + (big - .5) * 12.;
          float l = g.x / 50.;
          float heart = exp(-l * l);
          // Soft patches of light, none of them with an edge
          float patches = smoothstep(.2, 1., big * .4 + mid * .4 + fine * .2);
          float body = exp(-b * b / 120.) * (.34 + .62 * patches) * (.62 + .38 * heart);
          float halo = exp(-g.y * g.y / 420.);
          // A broad lane of dust beside the brightest part, with frayed sides
          float lane = b + 5. + (mid - .5) * 13. + (fine - .5) * 5.;
          float rift = exp(-lane * lane / 44.) * (.4 + .55 * smoothstep(.2, .7, mid * .5 + heart * .5));
          vec3 c = mix(vec3(.40, .44, .62), vec3(.60, .47, .58), smoothstep(.3, .75, cloud(5., vec2(.8, .1), 2.)));
          c = mix(c, vec3(.66, .54, .48), heart * smoothstep(.55, .95, mid) * .6) * body * .40;
          c += vec3(.17, .13, .21) * halo * .22;
          c *= 1. - .8 * rift;
          // Off to one side the air has a dark red shine
          c += vec3(.30, .12, .12) * exp(-(g.y + 21.) * (g.y + 21.) / 130.) * (.35 + .5 * big) * .22;
          float k = ${GLOW.toFixed(2)} * smoothstep(${HALF}., ${HALF - 14}., abs(g.y)) * dim(normalize(way));
          c *= k;
          gl_FragColor = vec4(c, rift * .4 * min(1., k));
          ${TO_SCREEN}
        }`,
    }))
    const stars = new THREE.Points(dust(lite ? 5000 : 15000), new THREE.ShaderMaterial({
      ...looks,
      vertexShader: `attribute float k; attribute vec3 tint; uniform mat3 turn; uniform float px, on, moony; varying vec3 c;\n${FAR_AWAY}void main() {
        vec3 d = turn * position; gl_Position = farAway(d); gl_PointSize = (1.5 + k * 1.7) * px;
        c = tint * (.42 + .58 * k) * on * smoothstep(0., .2, d.y) * (1. - .45 * moony); }`,
      fragmentShader: `varying vec3 c; void main() { gl_FragColor = vec4(c * smoothstep(1., .3, length(gl_PointCoord - .5) * 2.), 1.);\n${TO_SCREEN}}`,
    }))
    const group = new THREE.Group()
    glow.renderOrder = -13
    stars.renderOrder = -12
    glow.frustumCulled = stars.frustumCulled = false
    group.add(glow, stars)
    group.visible = false
    return { group, u }
  }, [lite])
  useEffect(() => () => group.children.forEach((o) => { const m = o as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose() }), [group])
  useFrame(({ gl }) => { u.px.value = gl.getPixelRatio() })
  const turned = useMemo(() => ({ at: -Infinity }), [group])
  // For each picture by itself, so that the stage cam does not show it
  useLook((eye) => {
    const on = onPeak(eye) * Math.max(0, sky.dark * 1.6 - 0.6) * (1 - 0.95 * sky.cloud) * (1 - sky.mist)
    group.visible = on > 0.01
    if (!group.visible) return
    u.on.value = on
    u.moony.value = sky.moony
    const now = skyNow()
    if (Math.abs(now - turned.at) < TURN_MS) return
    turned.at = now
    toward(z, starAt(now, ...POLE))
    // Turned half round, see above
    toward(x, starAt(now, ...HEART)).negate()
    u.turn.value.set(x.x, (y.crossVectors(z, x)).x, z.x, x.y, y.y, z.y, x.z, y.z, z.z)
  })
  return <primitive object={group} />
}
