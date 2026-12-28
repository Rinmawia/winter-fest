import { useFrame } from '@react-three/fiber'
import { STAGE } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { spare } from './spareLamp.ts'
import { burstAt } from '../lib/audio.ts'
import { serverNow } from '../lib/runtime.ts'
import { GFX } from '../lib/gfx.ts'
import { wild } from '../lib/wild.ts'
import { sky } from '../lib/sky.ts'
import { get, useStore } from '../lib/store.ts'
import { feed } from './feed.ts'
import { type Shaft, shafts } from './shafts.ts'
import { useFestFrame, useLook } from './Areas.tsx'

const PALETTE = ['#ff3d6e', '#38a3ff', '#5ff0b0', '#ffb84d', '#a46bff'].map((c) => new THREE.Color(c))
/** A 2-second bar keeps every client's lights on the same beat. */
const beat = () => (serverNow() % 3_600_000) / 2000
/** What is left of the show lights by day, when the sun outshines them. */
const shown = () => 0.25 + 0.75 * sky.dark

const beamMat = () =>
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { c: { value: new THREE.Color() }, k: { value: 0.35 } },
    vertexShader: 'varying float v; void main(){ v = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 c; uniform float k; varying float v; void main(){ gl_FragColor = vec4(c, pow(v, 2.2) * k); }',
  })

/** Moving heads: open cones whose tip is the lamp. */
export function Beams() {
  const n = useStore((s) => GFX[s.quality].beams)
  const heads = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.12, 1.7, 22, 16, 1, true).translate(0, -11, 0)
    // The last two stand on the light towers in the pit
    const roof = n > 2 ? n - 2 : n
    const spots: [number, number, number][] = [
      ...Array.from({ length: roof }, (_, i): [number, number, number] => { const x = ((i + 0.5) / roof - 0.5) * 32; return [x, 15.6 * Math.sqrt(1 - (x / 20) ** 2), 4.6] }),
      ...(n > 2 ? [[-32.4, 10, 22], [32.4, 10, 22]] as [number, number, number][] : []),
    ]
    return spots.map((at) => {
      const m = new THREE.Mesh(geo, beamMat())
      m.position.set(...at)
      m.renderOrder = 3
      return m
    })
  }, [n])
  const lamps = useMemo(() => heads.map((cone): Shaft => ({
    cone, tip: new THREE.Vector3(), way: new THREE.Vector3(0, -1, 0), color: (cone.material as THREE.ShaderMaterial).uniforms.c.value, k: 0, r: 0.14, wide: 0.075, far: 38,
  })), [heads])
  useEffect(() => {
    lamps.forEach((l) => shafts.add(l))
    return () => lamps.forEach((l) => shafts.delete(l))
  }, [lamps])
  useFestFrame(() => {
    const b = beat()
    heads.forEach((m, i) => {
      const u = (m.material as THREE.ShaderMaterial).uniforms
      const a = PALETTE[(Math.floor(b / 2) + i) % PALETTE.length]
      ;(u.c.value as THREE.Color).lerp(a, 0.08)
      const tower = m.position.z > 10
      m.rotation.x = tower ? Math.sin(b * 1.1 + i) * 0.35 : -0.55 + Math.sin(b * 1.6 + i * 0.7) * 0.4
      m.rotation.z = tower ? Math.sign(m.position.x) * -0.75 + Math.sin(b * 0.9 + i) * 0.3 : Math.sin(b * 0.8 + i * 1.3) * 0.5
      u.k.value = lamps[i].k = (0.2 + 0.16 * Math.max(0, 1 - (b % 0.25) * 6)) * shown()
    })
  })
  return <>{heads.map((m, i) => <primitive key={i} object={m} />)}</>
}

/** Two fans of lasers from the top of the screen wall, on for half of every 16 seconds. */
export function Lasers() {
  const fans = useRef<THREE.Group>(null!)
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: '#5ff0b0', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), [])
  const geo = useMemo(() => new THREE.BoxGeometry(0.035, 0.035, 60).translate(0, 0, 30), [])
  useFestFrame(() => {
    const b = beat()
    fans.current.visible = b % 8 < 4
    material.opacity = 0.55 * shown()
    material.color.copy(PALETTE[(Math.floor(b / 4) * 2 + 1) % PALETTE.length])
    fans.current.children.forEach((f, n) => {
      f.rotation.x = -0.02 + Math.sin(b * 1.3 + n) * 0.16
      f.children.forEach((l, i) => { l.rotation.y = (i - 3.5) * (0.07 + 0.06 * Math.sin(b * 0.9)) + Math.sin(b * 0.7 + n * Math.PI) * 0.25 })
    })
  })
  return (
    <group ref={fans}>
      {[-13, 13].map((x) => (
        <group key={x} position={[x, 13.9, -5.2]}>
          {Array.from({ length: 8 }, (_, i) => <mesh key={i} geometry={geo} material={material} renderOrder={3} />)}
        </group>
      ))}
    </group>
  )
}

const particles = (additive: boolean) => ({
  transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  vertexShader: `
    uniform float t, rise, spread, size, life, power; attribute vec4 seed; varying float a;
    void main(){
      a = fract(seed.x + t / life);
      vec3 p = position + vec3((seed.y - .5) * spread * (.25 + a), a * rise * (.6 + seed.w * .5) * (.35 + .65 * power), (seed.z - .5) * spread * (.25 + a));
      p.x += sin(t * 1.3 + seed.w * 20.) * spread * .12 * a;
      vec4 mv = modelViewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = min(size * (.5 + a) * 420. / -mv.z, 220.);
    }`,
})
interface EmitProps { at: [number, number, number][]; each: number; rise: number; spread: number; size: number; life: number; kind: 'fire' | 'smoke'; power?: (now: number) => number }
/** Looping GPU particles. `power` gates the output, for flame jets. */
function Emitter({ at, each, rise, spread, size, life, kind, power }: EmitProps) {
  const pts = useMemo(() => {
    const n = at.length * each
    const pos = new Float32Array(n * 3)
    const seed = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      pos.set(at[Math.floor(i / each)], i * 3)
      seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 4))
    const m = new THREE.ShaderMaterial({
      ...particles(kind === 'fire'),
      uniforms: { t: { value: 0 }, rise: { value: rise }, spread: { value: spread }, size: { value: size }, life: { value: life }, power: { value: 1 } },
      fragmentShader: kind === 'fire'
        ? `uniform float power; varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; float k = smoothstep(1., 0., d) * (1. - a) * power;
            gl_FragColor = vec4(mix(vec3(1.,.85,.35), vec3(1.,.22,.05), a), k * .8); }`
        : `uniform float power; varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; float k = smoothstep(1., 0., d) * sin(a * 3.1416) * power;
            gl_FragColor = vec4(.62,.7,.85, k * .10); }`,
    })
    const p = new THREE.Points(g, m)
    p.frustumCulled = false
    p.renderOrder = kind === 'fire' ? 4 : 2
    return p
  }, [at, each, rise, spread, size, life, kind])
  useFestFrame(({ clock }) => {
    const u = (pts.material as THREE.ShaderMaterial).uniforms
    u.t.value = clock.elapsedTime
    if (power) u.power.value += (power(serverNow()) - u.power.value) * 0.25
    pts.visible = u.power.value > 0.02
  })
  return <primitive object={pts} />
}

const JETS: [number, number, number][] = [-15, -11.5, -8, 8, 11.5, 15].map((x) => [x, STAGE.h, STAGE.front - 0.3])
const HAZE: [number, number, number][] = [[-9, STAGE.h + 0.2, 1], [0, STAGE.h + 0.2, -1.5], [9, STAGE.h + 0.2, 1], [-20, 0.3, 9], [20, 0.3, 9]]
/** A 1.6 s blast every 10 seconds. */
const blast = (now: number) => (now % 10000 < 1600 ? 1 : 0)

export function Fire() {
  const fx = useStore((s) => GFX[s.quality].fx)
  return <Emitter kind="fire" at={JETS} each={Math.round(70 * fx)} rise={6.5} spread={1.1} size={1.3} life={0.7} power={blast} />
}
/** The light and the sound of the blasts. */
export function FireLamp() {
  const lamps = useStore((s) => GFX[s.quality].lamps)
  const light = useRef<THREE.PointLight>(null)
  const was = useRef(0)
  const fire = useRef(0)
  useFrame(({ camera }) => {
    const on = blast(serverNow())
    if (on && !was.current) burstAt(0, 3, STAGE.front, 1.5, 420, 0.7)
    was.current = on
    fire.current += (on * (260 + Math.random() * 80) - fire.current) * 0.3
    const l = light.current
    if (l) {
      const near = camera.position.z < 95 && fire.current > 2
      if (spare.flash > 0) {
        l.color.copy(spare.flashColor)
        l.position.copy(spare.flashAt)
        l.intensity = spare.flash
        l.distance = 70
        l.decay = 1.4
      } else if (near || spare.petFar > 30) {
        l.color.set('#ff7a2a')
        l.position.set(0, 4, 6)
        l.intensity = fire.current
        l.distance = 34
        l.decay = 2
      } else {
        l.color.copy(spare.petColor)
        l.position.copy(spare.petAt)
        l.intensity = spare.pet
        l.distance = 4
        l.decay = 2
      }
    }
    spare.petFar = Infinity
  })
  return lamps > 0 ? <pointLight ref={light} position={[0, 4, 6]} color="#ff7a2a" intensity={0} distance={34} /> : null
}
export function Smoke() {
  const fx = useStore((s) => GFX[s.quality].fx)
  return <Emitter kind="smoke" at={HAZE} each={Math.round(34 * fx)} rise={3.2} spread={9} size={5} life={7} />
}

export function StageLights() {
  // Every lamp is worked out for every pixel on screen, so the smooth setting gets one
  const n = useStore((s) => GFX[s.quality].lamps)
  const refs = useRef<(THREE.PointLight | null)[]>([])
  useFrame(() => {
    const b = beat()
    refs.current.forEach((l, i) => {
      if (!l) return
      l.color.lerp(PALETTE[(Math.floor(b / 2) + i * 2) % PALETTE.length], 0.06)
      l.intensity = (190 + 130 * Math.max(0, 1 - (b % 0.25) * 6)) * shown()
    })
  })
  if (!n) return null
  return <>{(n > 1 ? [[-9, 9, 3], [9, 9, 3], [0, 7, 16], [0, 7, 32]].slice(0, n) : [[0, 8, 8]]).map((p, i) => <pointLight key={i} ref={(l) => void (refs.current[i] = l)} position={p as [number, number, number]} distance={34} />)}</>
}

/** Snow wraps around the camera, so a small box of flakes fills the whole ground. */
export function Snow() {
  const n = useStore((s) => GFX[s.quality].flakes)
  const pts = useMemo(() => {
    const pos = new Float32Array(n * 3).map(() => Math.random())
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, eye: { value: new THREE.Vector3() } },
      vertexShader: `uniform float t; uniform vec3 eye; varying float k; void main(){
        vec3 box = vec3(44., 22., 44.); vec3 q = position * box;
        q += vec3(sin(t * .5 + position.z * 30.) * .8 + t * .35, -t * (1.2 + position.x * .9), cos(t * .4 + position.x * 30.) * .8);
        vec3 p = mod(q - eye, box) - box * .5 + eye;
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(60. * (.5 + position.y) / -mv.z, 1.5, 9.); k = smoothstep(22., 12., length(mv.xyz)) * step(0., p.y);
      }`,
      fragmentShader: 'varying float k; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(1., 1., 1., smoothstep(1., .3, d) * k * .8); }',
    })
    const p = new THREE.Points(g, m)
    p.frustumCulled = false
    p.renderOrder = 4
    return p
  }, [n])
  useEffect(() => {
    feed.hide.add(pts)
    return () => void feed.hide.delete(pts)
  }, [pts])
  useFrame(({ clock }) => { (pts.material as THREE.ShaderMaterial).uniforms.t.value = clock.elapsedTime })
  // Round whoever looks: you, or your minimized drone
  useLook((eye) => {
    const u = (pts.material as THREE.ShaderMaterial).uniforms
    pts.geometry.setDrawRange(0, Math.round((n * get().scene.snow * (1 - Math.min(1, sky.rain * 5)) * (1 - wild(eye))) / 100))
    ;(u.eye.value as THREE.Vector3).copy(eye)
  })
  return <primitive object={pts} />
}
