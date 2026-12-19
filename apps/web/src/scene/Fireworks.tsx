import { useFrame } from '@react-three/fiber'
import { solidAt } from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { boomAt } from '../lib/audio.ts'
import { type Rocket, rockets } from '../lib/fireworks.ts'
import { send } from '../lib/net.ts'
import { me } from '../lib/runtime.ts'
import { useStore } from '../lib/store.ts'

const MAX = 5000
/** One glowing speck. `tw` makes it twinkle, `trail` leaves a few fading sparks behind. */
interface Spark { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; c: THREE.Color; drag: number; fall: number; tw: boolean; trail: number }

/** A soft round dot, so sparks are not squares. */
function dot() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, '#fff')
  r.addColorStop(0.25, '#ffffffcc')
  r.addColorStop(1, '#ffffff00')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}
const hsl = (h: number, s = 1, l = 0.6) => new THREE.Color().setHSL(((h % 360) + 360) % 360 / 360, s, l)
/** A random direction, evenly over a sphere. */
function onSphere(v: THREE.Vector3) {
  const z = Math.random() * 2 - 1
  const a = Math.random() * Math.PI * 2
  const r = Math.sqrt(1 - z * z)
  return v.set(r * Math.cos(a), z, r * Math.sin(a))
}

/** Fireworks in the sky, and the ones lying around waiting to be picked up. */
export function Fireworks() {
  const sparks = useMemo<Spark[]>(() => [], [])
  const { points, pos, col } = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(MAX * 3)
    const col = new Float32Array(MAX * 3)
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage))
    const mat = new THREE.PointsMaterial({ size: 0.55, map: dot(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false })
    const points = new THREE.Points(geo, mat)
    points.frustumCulled = false
    return { points, pos, col }
  }, [])
  const light = useRef<THREE.PointLight>(null!)
  const flash = useRef(0)

  const add = (p: THREE.Vector3, v: THREE.Vector3, c: THREE.Color, life: number, o: Partial<Pick<Spark, 'drag' | 'fall' | 'tw' | 'trail'>> = {}) => {
    if (sparks.length >= MAX) sparks.shift()
    sparks.push({ p: p.clone(), v, life, max: life, c, drag: o.drag ?? 1.6, fall: o.fall ?? 3, tw: o.tw ?? false, trail: o.trail ?? 0 })
  }
  const burst = (r: Rocket) => {
    const at = r.p
    const v = new THREE.Vector3()
    const main = hsl(r.hue)
    const n = r.style === 1 ? 110 : r.style === 2 ? 150 : 170
    if (r.style === 0) {
      // Peony: a full ball of one colour, the tips fading to white
      for (let i = 0; i < n; i++) add(at, onSphere(v).multiplyScalar(9 + Math.random() * 2.5).clone(), Math.random() < 0.15 ? new THREE.Color('#fff4d6') : main.clone(), 1.6 + Math.random() * 0.7, { trail: 0.25 })
    } else if (r.style === 1) {
      // Ring, on a tilted plane, with a few sparkles in the middle
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 1.2 - 0.6, Math.random() * Math.PI, Math.random() * 1.2 - 0.6))
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        add(at, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).applyQuaternion(q).multiplyScalar(11 + Math.random() * 0.6), main.clone(), 1.7 + Math.random() * 0.4)
      }
      for (let i = 0; i < 40; i++) add(at, onSphere(v).multiplyScalar(3 + Math.random() * 2).clone(), new THREE.Color('#ffffff'), 1.2, { tw: true })
    } else if (r.style === 2) {
      // Willow: slow gold that hangs and droops, trailing sparks all the way down
      const gold = new THREE.Color().setHSL(0.11, 0.95, 0.55)
      for (let i = 0; i < n; i++) add(at, onSphere(v).multiplyScalar(6 + Math.random() * 2).clone(), gold.clone(), 2.8 + Math.random() * 0.8, { drag: 2.2, fall: 1.6, trail: 0.7 })
    } else {
      // Two colours, inner and outer, with glitter that twinkles as it falls
      const inner = hsl(r.hue + 150)
      for (let i = 0; i < n; i++) {
        const out = i % 3 !== 0
        add(at, onSphere(v).multiplyScalar(out ? 10.5 + Math.random() * 1.5 : 4.5 + Math.random()).clone(), (out ? main : inner).clone(), 1.8 + Math.random() * 0.6, { tw: out })
      }
    }
    boomAt(at.x, at.y, at.z, r.style !== 1)
    flash.current = 1
    light.current.color.copy(main)
    light.current.position.copy(at)
  }

  const picked = useRef(new Map<number, number>())
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const now = performance.now()
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]
      r.v.y -= 2.5 * dt
      r.p.addScaledVector(r.v, dt)
      // A comet tail of sparks behind it
      for (let k = 0; k < 3; k++) add(r.p, new THREE.Vector3((Math.random() - 0.5) * 1.2, -1 - Math.random(), (Math.random() - 0.5) * 1.2).addScaledVector(r.v, -0.08), new THREE.Color().setHSL(0.09, 1, 0.6 + Math.random() * 0.3), 0.35 + Math.random() * 0.25, { fall: 2 })
      if ((now - r.born) / 1000 >= r.fuse || solidAt(r.p.x, r.p.y, r.p.z)) {
        rockets.splice(i, 1)
        burst(r)
      }
    }
    let n = 0
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life -= dt
      if (s.life <= 0) { sparks.splice(i, 1); continue }
      s.v.multiplyScalar(Math.exp(-s.drag * dt))
      s.v.y -= s.fall * dt
      s.p.addScaledVector(s.v, dt)
      if (s.trail && Math.random() < s.trail * dt * 20 && sparks.length < MAX - 50) add(s.p, new THREE.Vector3(0, -0.3, 0), s.c.clone().multiplyScalar(0.55), 0.45, { fall: 1 })
      if (n >= MAX) continue
      const k = s.life / s.max
      // Bright at first, then a long fade; twinklers flicker
      const b = Math.min(1, k * 1.8) * (s.tw ? (Math.random() < 0.5 ? 1.4 : 0.25) : 1)
      pos[n * 3] = s.p.x
      pos[n * 3 + 1] = s.p.y
      pos[n * 3 + 2] = s.p.z
      col[n * 3] = s.c.r * b
      col[n * 3 + 1] = s.c.g * b
      col[n * 3 + 2] = s.c.b * b
      n++
    }
    const geo = points.geometry
    geo.setDrawRange(0, n)
    geo.attributes.position.needsUpdate = true
    geo.attributes.color.needsUpdate = true
    flash.current = Math.max(0, flash.current - dt * 2.2)
    light.current.intensity = flash.current * 60
    light.current.visible = flash.current > 0
  })

  // Walk over a firework lying around to pick it up
  const spots = useStore((s) => s.fwSpots)
  useFrame(() => {
    const now = performance.now()
    for (const s of spots) {
      if (Math.hypot(me.pos.x - s.x, me.pos.z - s.z) > 1.6 || now - (picked.current.get(s.id) ?? 0) < 2500) continue
      picked.current.set(s.id, now)
      send({ t: 'pickFirework', id: s.id })
    }
  })
  return (
    <>
      <primitive object={points} />
      <pointLight ref={light} distance={70} decay={1.4} intensity={0} visible={false} />
      {spots.map((s) => <Lying key={s.id} x={s.x} z={s.z} seed={s.id} />)}
    </>
  )
}

/** A firework on the ground, bobbing and sparkling so it is easy to spot. */
function Lying({ x, z, seed }: { x: number; z: number; seed: number }) {
  const g = useRef<THREE.Group>(null!)
  const hue = (seed * 67) % 360
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + seed
    g.current.position.y = 0.45 + Math.sin(t * 2.2) * 0.12
    g.current.rotation.y = t * 1.2
  })
  return (
    <group position={[x, 0, z]}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.02}><circleGeometry args={[0.8, 24]} /><meshBasicMaterial color={hsl(hue, 1, 0.6)} transparent opacity={0.28} depthWrite={false} /></mesh>
      <group ref={g}>
        <mesh><cylinderGeometry args={[0.11, 0.11, 0.55, 12]} /><meshStandardMaterial color={hsl(hue, 0.85, 0.5)} emissive={hsl(hue, 0.9, 0.35)} /></mesh>
        <mesh position-y={0.4}><coneGeometry args={[0.14, 0.25, 12]} /><meshStandardMaterial color="#ffd166" emissive="#7a5200" /></mesh>
        <mesh position-y={-0.45}><cylinderGeometry args={[0.012, 0.012, 0.4, 4]} /><meshBasicMaterial color="#c9a46a" /></mesh>
        <mesh position-y={-0.66}><sphereGeometry args={[0.05, 8, 6]} /><meshBasicMaterial color="#fff2b0" /></mesh>
      </group>
    </group>
  )
}
