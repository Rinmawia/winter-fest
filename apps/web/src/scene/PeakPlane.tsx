import { PEAK_PLANE, dice, peakPlane } from '@winter-fest/shared'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { sky, skyNow } from '../lib/sky.ts'
import { onPeak } from '../lib/wild.ts'
import { useLook } from './Areas.tsx'
import { FAR_AWAY, TO_SCREEN, noiseTex, planeShape } from './Sky.tsx'

/**
 * An airliner high over the peak of Sakawrhmuituai Tlang every quarter of an hour, day and night (Rin, 2026-12-27).
 * It passes over the valley in the west, where the cliff and the benches look. Two trails stay behind it, spread,
 * grow together and dissolve. By night one sees its lights, and the trails in what light the moon and the stars give.
 *
 * Lengths here are only good for directions: how high it flies is 10, and everything is seen from the same place.
 */
const HIGH = 10
/** It comes up this far off on one side and is lost as far off on the other. */
const REACH = 110
const SPEED = (2 * REACH) / (PEAK_PLANE.takes / 1000)
/** Of a model that is 11 long. Somewhat bigger than life, or it would be a dot on a phone. */
const SIZE = 0.085
/** Where the engines are on the model. */
const ENGINE = 2 * SIZE
/** Behind the mountains, which end at .99997, and before the sky at .99999. See Ranges.tsx. */
const DEPTH = 'gl_Position.z = gl_Position.w * '

/** Two ribbons. `at`: how far along from the old end (0) to the airplane (1), across from -1 to 1, and which engine. */
function ribbons() {
  const n = 120
  const at: number[] = []
  const index: number[] = []
  for (const lane of [-1, 1]) for (let i = 0; i <= n; i++) {
    const v = at.length / 3
    // Closer together near the airplane, where the trails are thin and change fast
    const a = 1 - (1 - i / n) ** 1.6
    at.push(a, -1, lane, a, 1, lane)
    if (i < n) index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  return g
}

/** Place on the model, color, size, and how it blinks: 0 always on, 1 the white flashes, 2 the red beacon. */
const LIGHTS: [at: [number, number, number], color: [number, number, number], size: number, blink: number][] = [
  [[-5.6, 0, 1.8], [1, 0.12, 0.08], 4.2, 0],
  [[5.6, 0, 1.8], [0.1, 1, 0.35], 4.2, 0],
  [[0, 0.3, 5.6], [1, 0.95, 0.85], 3.4, 0],
  [[-5.6, 0, 2.1], [1, 1, 1], 9, 1],
  [[5.6, 0, 2.1], [1, 1, 1], 9, 1],
  [[0, -0.7, 0], [1, 0.14, 0.08], 8, 2],
]
function lights() {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(LIGHTS.flatMap((l) => l[0]), 3))
  g.setAttribute('tint', new THREE.Float32BufferAttribute(LIGHTS.flatMap((l) => l[1]), 3))
  g.setAttribute('k', new THREE.Float32BufferAttribute(LIGHTS.flatMap((l) => [l[2], l[3]]), 2))
  return g
}

const ahead = new THREE.Vector3(), right = new THREE.Vector3()
const NIGHT = new THREE.Vector3(0.62, 0.68, 0.84)

export function PeakPlane() {
  const { group, body, dots, u } = useMemo(() => {
    const u = {
      /** Where it is from here, which way it flies, and from its own axes to ours. */
      pos: { value: new THREE.Vector3() }, ahead: { value: new THREE.Vector3() }, right: { value: new THREE.Vector3() }, turn: { value: new THREE.Matrix3() },
      /** Both ends of the trails along the way, and where the airplane is or would be by now. */
      from: { value: 0 }, to: { value: 0 }, along: { value: 0 },
      on: { value: 0 }, trail: { value: 0 }, c: { value: new THREE.Vector3() }, sun: { value: sky.from }, lit: { value: new THREE.Vector3() }, shade: { value: new THREE.Vector3() },
      white: { value: 0 }, beacon: { value: 0 }, lamps: { value: 1 }, px: { value: 1 }, seed: { value: 0 }, tNoise: { value: noiseTex() },
    }
    const trails = new THREE.Mesh(ribbons(), new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: `uniform vec3 pos, ahead, right; uniform float from, to, along, seed; varying vec4 at; varying float low;\n${FAR_AWAY}void main() {
        float s = mix(from, to, position.x), age = (along - s) / ${SPEED.toFixed(4)};
        // The wind up there bends it a little, more the longer it has hung there
        float bend = (sin(s * .16 + seed) + .5 * sin(s * .41 + seed * 2.)) * .0022 * age;
        vec3 p = pos + ahead * (s - along) + right * (position.z * ${ENGINE.toFixed(3)} + bend + .0035 * age);
        vec3 way = normalize(cross(ahead, p));
        p += way * position.y * (.035 + .05 * sqrt(age));
        at = vec4(s, position.y, age, position.z); low = normalize(p).y;
        gl_Position = farAway(p); ${DEPTH}.999985; }`,
      fragmentShader: `uniform vec3 c; uniform float trail, seed; uniform sampler2D tNoise; varying vec4 at; varying float low; void main() {
        float age = at.z, old = clamp(age / ${(PEAK_PLANE.trail / 1000).toFixed(1)}, 0., 1.);
        float w = 1. - at.y * at.y;
        // It starts a little behind the engines, and gets tufts and gaps as it grows old
        float tufts = texture2D(tNoise, vec2(at.x * .045 + seed * .13, at.y * .05 + at.w * .03 + age * .0004)).r;
        float k = w * w * smoothstep(.35, 1.1, age) * pow(1. - old, 1.4) * mix(1., smoothstep(.1, .85, tufts) * 1.25, smoothstep(.03, .5, old));
        gl_FragColor = vec4(c, k * trail * smoothstep(.05, .16, low));
        ${TO_SCREEN}
      }`,
    }))
    const place = 'vec3 p = pos + turn * position;'
    const body = new THREE.Mesh(planeShape(), new THREE.ShaderMaterial({
      uniforms: u, side: THREE.DoubleSide, toneMapped: false, vertexColors: true,
      vertexShader: `uniform vec3 pos, sun, lit, shade; uniform mat3 turn; varying vec3 tone;\n${FAR_AWAY}void main() { ${place}
        vec3 n = normalize(turn * normal); tone = pow(color, vec3(1. / 2.2)) * (shade * (.8 - .2 * n.y) + lit * max(dot(n, sun), 0.));
        gl_Position = farAway(p); ${DEPTH}(.99998 + .000006 * clamp((length(p) - length(pos)) / ${(6 * SIZE).toFixed(3)}, -1., 1.)); }`,
      fragmentShader: `varying vec3 tone; void main() { gl_FragColor = vec4(min(tone, 1.), 1.);\n${TO_SCREEN}}`,
    }))
    const dots = new THREE.Points(lights(), new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 tint; attribute vec2 k; uniform vec3 pos; uniform mat3 turn; uniform float px, white, beacon, lamps, on; varying vec4 c;\n${FAR_AWAY}void main() { ${place}
        float lamp = k.y < .5 ? 1. : k.y < 1.5 ? white : beacon;
        c = vec4(tint, lamp * lamps * on); gl_PointSize = k.x * 2. * px; gl_Position = farAway(p); ${DEPTH}.999972; }`,
      // A small bright point in a soft glow
      fragmentShader: 'varying vec4 c; void main() { float r = length(gl_PointCoord - .5) * 2.; float dot = smoothstep(.42, .2, r); gl_FragColor = vec4(mix(c.rgb, vec3(1.), dot * .55), c.a * (dot + .45 * pow(max(1. - r, 0.), 2.))); }',
    }))
    const group = new THREE.Group()
    trails.renderOrder = -8
    dots.renderOrder = -7
    trails.frustumCulled = body.frustumCulled = dots.frustumCulled = false
    group.add(body, trails, dots)
    group.visible = false
    return { group, body, dots, u }
  }, [])
  useEffect(() => () => group.children.forEach((o) => { const m = o as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose() }), [group])
  // The lights keep their size on the model, but never shrink to less than a small phone shows
  useFrame(({ gl, size }) => { u.px.value = gl.getPixelRatio() * Math.max(0.9, size.height / 620) })
  // For each picture by itself, so that the stage cam does not show it
  useLook((eye) => {
    const near = onPeak(eye)
    const now = skyNow()
    const s = near > 0.01 ? peakPlane(now) : null
    group.visible = !!s
    if (!s) return
    // From north to south or back, at an angle, and never quite the same
    const side = dice(s.seed, 96) < 0.5 ? 1 : -1
    const heading = (dice(s.seed, 97) - 0.5) * 0.9
    ahead.set(Math.sin(heading), 0, side * Math.cos(heading))
    right.set(-ahead.z, 0, ahead.x)
    // How far to the west it passes: about 25 to 37 degrees up in the sky
    const aside = 13 + dice(s.seed, 98) * 8
    const along = -REACH + (s.age / 1000) * SPEED
    const west = right.x < 0 ? 1 : -1
    u.pos.value.copy(right).multiplyScalar(west * aside).addScaledVector(ahead, along).setY(HIGH)
    u.ahead.value.copy(ahead)
    u.right.value.copy(right)
    // The model's nose points to -z
    u.turn.value.set(right.x, 0, -ahead.x, 0, 1, 0, right.z, 0, -ahead.z).multiplyScalar(SIZE)
    u.along.value = along
    u.to.value = Math.min(along, REACH)
    u.from.value = Math.max(-REACH, along - (PEAK_PLANE.trail / 1000) * SPEED)
    u.seed.value = s.seed % 50
    u.on.value = near
    body.visible = dots.visible = along < REACH && near > 0.5
    // Clouds and mist only make it fainter, as it is to be seen every time
    const clear = (1 - 0.45 * sky.mist) * (1 - 0.45 * sky.rain) * (1 - 0.25 * sky.cloud)
    u.trail.value = near * clear * (0.85 - sky.dark * (0.56 - 0.25 * Math.min(1, sky.moony)))
    u.c.value.copy(sky.color.cloudLit).lerp(NIGHT, sky.dark)
    u.lit.value.copy(sky.light).multiplyScalar(0.6 * sky.sunny + 0.12 * sky.moony * sky.dark)
    u.shade.value.copy(sky.color.cloudDark).multiplyScalar(0.4 + 0.6 * sky.day)
    u.lamps.value = 0.1 + 0.9 * sky.dark
    // Two white flashes shortly after one another, and the red beacon in between
    const beat = now % 1400
    u.white.value = beat < 70 || (beat > 170 && beat < 240) ? 1 : 0
    u.beacon.value = Math.max(0, 1 - Math.abs(beat - 800) / 130)
  })
  return <primitive object={group} />
}
