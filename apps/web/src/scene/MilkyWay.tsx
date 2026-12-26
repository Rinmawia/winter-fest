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
const HALF = 26
/** How strong that glow is. The stars in it keep their own light. */
const GLOW = 0.68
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

/** Star dust: many faint stars, closer together towards the middle of the band and around its heart. */
function dust(n: number) {
  const pos = new Float32Array(n * 3)
  const k = new Float32Array(n)
  const bell = (i: number, salt: number) => Math.sqrt(-2 * Math.log(1 - dice(i, salt) * 0.999)) * Math.cos(dice(i, salt + 1) * Math.PI * 2)
  for (let i = 0; i < n; i++) {
    const heart = dice(i, 100) < 0.35
    pos.set(way(heart ? bell(i, 101) * 24 * RAD : dice(i, 101) * Math.PI * 2, bell(i, 103) * (heart ? 8 : 7) * RAD), i * 3)
    k[i] = dice(i, 105) ** 4
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('k', new THREE.BufferAttribute(k, 1))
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
      ...looks, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: `attribute vec2 at; uniform mat3 turn; varying vec2 g; varying vec3 way;\n${FAR_AWAY}void main() { g = at; way = turn * position; gl_Position = farAway(way); }`,
      fragmentShader: `
        varying vec2 g; varying vec3 way; uniform float on, moony; uniform vec3 moon; uniform sampler2D tNoise;
        ${dim}
        // Whole numbers of tiles all the way round, so there is no seam
        float cloud(float tiles, vec2 off) { return texture2D(tNoise, g / 360. * tiles + off).r; }
        void main() {
          float big = cloud(3., vec2(.13, .4)), mid = cloud(9., vec2(.6, .2));
          float fine = mid;
          #ifndef LITE
            fine = cloud(25., vec2(.3, .7));
          #endif
          float b = g.y + (big - .5) * 5.;
          float l = g.x / 34.;
          float heart = exp(-l * l);
          float wide = mix(6.5, 9.5, heart);
          float body = exp(-b * b / (wide * wide)) * (.45 + .75 * mid) * (.72 + .56 * fine);
          float halo = exp(-b * b / 190.) * (.6 + .6 * big);
          float core = exp(-l * l * 2.6 - b * b / 46.);
          // Dark dust along the middle, torn into threads
          float lane = b + (mid - .5) * 9. + (fine - .5) * 3.5 - 1.2;
          float rift = exp(-lane * lane / mix(5., 9., heart)) * smoothstep(.25, .6, big * .5 + mid * .3 + heart * .45);
          rift = max(rift, smoothstep(.55, 1., fine * .45 + mid * .55) * .5 * exp(-b * b / 60.));
          vec3 c = vec3(.44, .53, .80) * body * .30 * (1. - .45 * heart) + vec3(.30, .36, .62) * halo * .12;
          c += vec3(1., .70, .42) * body * heart * .34 + vec3(1., .78, .52) * core * (.6 + .5 * fine) * .30;
          c *= 1. - .82 * rift;
          // Here and there gas glows pink
          c += vec3(.85, .28, .48) * pow(mid, 7.) * (.3 + .7 * fine) * exp(-b * b / 30.) * .13;
          // Fades out before the edge of the shape
          c *= ${GLOW} * smoothstep(${HALF}., ${HALF - 9}., abs(g.y)) * dim(normalize(way));
          gl_FragColor = vec4(c, 1.);
          ${TO_SCREEN}
        }`,
    }))
    const stars = new THREE.Points(dust(lite ? 900 : 2800), new THREE.ShaderMaterial({
      ...looks,
      vertexShader: `attribute float k; uniform mat3 turn; uniform float px, on, moony; uniform vec3 moon; varying float a;\n${FAR_AWAY}${dim}void main() {
        vec3 d = turn * position; gl_Position = farAway(d); gl_PointSize = (1.3 + k * 1.3) * px; a = (.22 + .6 * k) * dim(d); }`,
      fragmentShader: `varying float a; void main() { gl_FragColor = vec4(vec3(.92, .94, 1.) * a * smoothstep(1., .3, length(gl_PointCoord - .5) * 2.), 1.);\n${TO_SCREEN}}`,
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
