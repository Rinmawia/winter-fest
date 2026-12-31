import { useFrame } from '@react-three/fiber'
import { NEW_YEAR_SHOW, STOCK, type StockItem, newYearBeat, newYearShow, solidAt } from '@winter-fest/shared'
import { useEffect, useMemo, useReducer, useRef } from 'react'
import * as THREE from 'three'
import { spare } from './spareLamp.ts'
import { bangAt, boomAt } from '../lib/audio.ts'
import { type Plant, type Rocket, launchShow, onPlants, plants, rockets } from '../lib/fireworks.ts'
import { send } from '../lib/net.ts'
import { cam, ents, me, serverNow } from '../lib/runtime.ts'
import { useStore } from '../lib/store.ts'

const MAX = 16000
/** A short camera shake after a bomb goes off nearby. */
const shake = { until: 0, k: 0, oy: 0, op: 0 }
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
  const flash = useRef(0)

  /** Show shells hold their sparks longer, for a slow fading tail. */
  let hold = 1
  const add = (p: THREE.Vector3, v: THREE.Vector3, c: THREE.Color, life: number, o: Partial<Pick<Spark, 'drag' | 'fall' | 'tw' | 'trail'>> = {}) => {
    // At the cap, skip the new spark: a living one is never cut short, so every spark fades out in its own time
    if (sparks.length >= MAX) return
    const l = life * hold
    sparks.push({ p: p.clone(), v, life: l, max: l, c, drag: o.drag ?? 1.6, fall: o.fall ?? 3, tw: o.tw ?? false, trail: o.trail ?? 0 })
  }
  const burst = (r: Rocket) => {
    const at = r.p
    const v = new THREE.Vector3()
    const main = hsl(r.hue)
    // The New Year show's shells break bigger, over a wider break, and hang longer as they fade
    const wide = r.big ? 1.16 : 1
    hold = r.big ? 1.6 : 1
    const n = Math.round((r.style === 1 ? 110 : r.style === 2 ? 150 : 170) * (r.big ? 1.35 : 1))
    if (r.style === 0) {
      // Peony: a full ball of one colour, the tips fading to white
      for (let i = 0; i < n; i++) add(at, onSphere(v).multiplyScalar((9 + Math.random() * 2.5) * wide).clone(), Math.random() < 0.15 ? new THREE.Color('#fff4d6') : main.clone(), 1.6 + Math.random() * 0.7, { trail: 0.25 })
    } else if (r.style === 1) {
      // Ring, on a tilted plane, with a few sparkles in the middle
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 1.2 - 0.6, Math.random() * Math.PI, Math.random() * 1.2 - 0.6))
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        add(at, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).applyQuaternion(q).multiplyScalar((11 + Math.random() * 0.6) * wide), main.clone(), 1.7 + Math.random() * 0.4)
      }
      for (let i = 0; i < Math.round(40 * (r.big ? 1.35 : 1)); i++) add(at, onSphere(v).multiplyScalar((3 + Math.random() * 2) * wide).clone(), new THREE.Color('#ffffff'), 1.2, { tw: true })
    } else if (r.style === 2) {
      // Willow: slow gold that hangs and droops, trailing sparks all the way down
      const gold = new THREE.Color().setHSL(0.11, 0.95, 0.55)
      for (let i = 0; i < n; i++) add(at, onSphere(v).multiplyScalar((6 + Math.random() * 2) * wide).clone(), gold.clone(), 2.8 + Math.random() * 0.8, { drag: 2.2, fall: 1.6, trail: 0.7 })
    } else if (r.style === 4) {
      // Gold crackle: a wide chrysanthemum of gold and champagne that twinkles and trails all the way down
      const gold = new THREE.Color().setHSL(0.115 + Math.random() * 0.02, 0.95, 0.58)
      for (let i = 0; i < n; i++) {
        const white = i % 4 === 0
        add(at, onSphere(v).multiplyScalar((7 + Math.random() * 5) * wide).clone(), (white ? new THREE.Color('#fff6dc') : gold).clone(), 2.2 + Math.random() * 1.2, { drag: 1.9, fall: 2.2, tw: !white && Math.random() < 0.6, trail: Math.random() < 0.45 ? 0.5 : 0 })
      }
    } else if (r.style === 5) {
      // Saturn: two rings in two colours, one inside the other, with silver glitter in the middle
      const inner = hsl(r.hue + 165)
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 1.4 - 0.7, Math.random() * Math.PI, Math.random() * 1.4 - 0.7))
      const outer = Math.round(n * 0.62)
      const mid = Math.round(n * 0.42)
      for (let i = 0; i < outer; i++) {
        const a = (i / outer) * Math.PI * 2
        add(at, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).applyQuaternion(q).multiplyScalar((12.5 + Math.random() * 0.6) * wide), main.clone(), 1.9 + Math.random() * 0.4, { trail: 0.2 })
      }
      for (let i = 0; i < mid; i++) {
        const a = (i / mid) * Math.PI * 2
        add(at, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).applyQuaternion(q).multiplyScalar((7 + Math.random() * 0.5) * wide), inner.clone(), 1.7 + Math.random() * 0.4)
      }
      for (let i = 0; i < 36; i++) add(at, onSphere(v).multiplyScalar((2.5 + Math.random() * 2.5) * wide).clone(), new THREE.Color('#ffffff'), 1.4, { tw: true })
    } else {
      // Two colours, inner and outer, with glitter that twinkles as it falls
      const inner = hsl(r.hue + 150)
      for (let i = 0; i < n; i++) {
        const out = i % 3 !== 0
        add(at, onSphere(v).multiplyScalar((out ? 10.5 + Math.random() * 1.5 : 4.5 + Math.random()) * wide).clone(), (out ? main : inner).clone(), 1.8 + Math.random() * 0.6, { tw: out })
      }
    }
    hold = 1
    boomAt(at.x, at.y, at.z, r.style !== 1)
    flash.current = r.big ? 1.35 : 1
    spare.flashColor.copy(r.style === 4 ? new THREE.Color().setHSL(0.12, 0.95, 0.6) : main)
    spare.flashAt.copy(at)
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
    for (const pl of plants) {
      const top = pl.p.y + (pl.item === 'bomb' ? 0.62 : 0.5)
      if (now < pl.lit) {
        // The fuse: a spitting orange point that creeps down
        const left = (pl.lit - now) / STOCK[pl.item].fuse
        const at = new THREE.Vector3(pl.p.x + (pl.item === 'bomb' ? 0.05 : 0), top + left * 0.18, pl.p.z)
        for (let k = 0; k < 2; k++) add(at, onSphere(new THREE.Vector3()).multiplyScalar(1.2 + Math.random() * 1.5).setY(Math.random() * 2), new THREE.Color().setHSL(0.08 + Math.random() * 0.05, 1, 0.6), 0.25 + Math.random() * 0.2, { fall: 4, drag: 2 })
        continue
      }
      if (pl.item === 'fountain' && now < pl.lit + STOCK.fountain.burn) {
        // A fountain: a thick jet of sparks straight up, the colour drifting round the wheel, taller in the middle of the burn
        const k = (now - pl.lit) / STOCK.fountain.burn
        const tall = Math.sin(Math.min(1, k * 1.25) * Math.PI) * 0.6 + 0.55
        const at = new THREE.Vector3(pl.p.x, top, pl.p.z)
        const hue = pl.hue + k * 280
        // About 330 a second whatever the frame rate, so it stays colourful instead of washing out white
        const many = Math.min(20, Math.round(dt * 330 + Math.random()))
        for (let j = 0; j < many; j++) {
          const a = Math.random() * Math.PI * 2
          const r = Math.random() * 1.6
          const c = Math.random() < 0.08 ? new THREE.Color('#fff6dc') : hsl(hue + (Math.random() - 0.5) * 50, 1, 0.5)
          add(at, new THREE.Vector3(Math.cos(a) * r, (11 + Math.random() * 4) * tall, Math.sin(a) * r), c, 1.3 + Math.random() * 0.6, { drag: 0.5, fall: 11, tw: Math.random() < 0.3, trail: Math.random() < 0.15 ? 0.3 : 0 })
        }
        if (Math.random() < dt * 4) { flash.current = Math.max(flash.current, 0.12); spare.flashColor.copy(hsl(hue)); spare.flashAt.set(pl.p.x, top + 2, pl.p.z) }
        continue
      }
      if (pl.item === 'bomb' && !pl.went) {
        pl.went = true
        const at = new THREE.Vector3(pl.p.x, pl.p.y + 0.4, pl.p.z)
        const v = new THREE.Vector3()
        const main = hsl(pl.hue)
        // Fire at the core, then glitter flung out low and wide, and a slow drift of pale smoke-sparks
        for (let j = 0; j < 90; j++) add(at, onSphere(v).multiplyScalar(5 + Math.random() * 4).clone(), new THREE.Color().setHSL(0.06 + Math.random() * 0.06, 1, 0.55 + Math.random() * 0.2), 0.5 + Math.random() * 0.4, { drag: 4, fall: 1 })
        for (let j = 0; j < 220; j++) {
          onSphere(v)
          v.y = Math.abs(v.y) * 0.8 + 0.15
          add(at, v.clone().multiplyScalar(7 + Math.random() * 7), (j % 3 ? main : hsl(pl.hue + 160)).clone(), 1.4 + Math.random() * 1.2, { drag: 1.8, fall: 5, tw: true })
        }
        for (let j = 0; j < 60; j++) add(at, onSphere(v).multiplyScalar(1 + Math.random() * 1.5).clone().setY(1 + Math.random() * 1.6), new THREE.Color(0.25, 0.27, 0.3), 2.5 + Math.random(), { drag: 1, fall: -0.4 })
        bangAt(at.x, at.y, at.z)
        flash.current = 1.4
        spare.flashColor.setHSL(0.08, 1, 0.65)
        spare.flashAt.copy(at).setY(at.y + 1.5)
        // Everyone close jumps; the closer, the harder the camera shakes for you
        for (const e of [...ents.values(), me]) if (e.pos.distanceTo(pl.p) < 6) e.pose.hit = now
        const d = me.pos.distanceTo(pl.p)
        if (d < 12) shake.until = now + 600 * (1 - d / 12) + 150, shake.k = 0.05 * (1 - d / 12)
      }
    }
    // Shake around where the view was, so it settles back exactly
    const k = now < shake.until ? shake.k * ((shake.until - now) / 600) : 0
    const oy = Math.sin(now / 23) * k
    const op = Math.cos(now / 31) * k
    cam.yaw += oy - shake.oy
    cam.pitch += op - shake.op
    shake.oy = oy
    shake.op = op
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
      // Bright at first, then a long smooth fade to nothing; twinklers settle to a steady glow near the end, so they never pop out
      const fade = k * k * (3 - 2 * k)
      const tw = s.tw ? (Math.random() < 0.5 ? 1.4 : 0.25) : 1
      const b = fade * (1 + (tw - 1) * Math.min(1, k * 2.4))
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
    points.visible = n > 0
    if (n) geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true
    flash.current = Math.max(0, flash.current - dt * 2.2)
    spare.flash = flash.current * 60
  })

  // Walk over a firework lying around to pick it up
  const spots = useStore((s) => s.fwSpots)
  useFrame(() => {
    const now = performance.now()
    for (const s of spots) {
      if (Math.hypot(me.pos.x - s.x, me.pos.z - s.z) > 1.6 || Math.abs(me.pos.y - (s.y ?? 0)) > 2.5 || now - (picked.current.get(s.id) ?? 0) < 2500) continue
      picked.current.set(s.id, now)
      send({ t: 'pickFirework', id: s.id })
    }
  })
  // The New Year show goes up on the server's clock, the same beats for everybody: behind the stage,
  // between the park and the carnival, and around the Tlang peak (see newyear.ts)
  const nyBeat = useRef(-1)
  useFrame(() => {
    const now = serverNow()
    if (!newYearShow(now)) {
      nyBeat.current = -1
      return
    }
    const beat = Math.floor((now - NEW_YEAR_SHOW.at) / NEW_YEAR_SHOW.beatMs)
    // Joining mid-show starts with the beat at hand instead of replaying the hour
    if (nyBeat.current < 0) nyBeat.current = beat - 1
    if (beat <= nyBeat.current) return
    // After a stall, skip what was missed rather than firing it all at once
    const from = Math.max(nyBeat.current + 1, beat - 4)
    for (let i = from; i <= beat; i++) for (const r of newYearBeat(i)) launchShow(r)
    nyBeat.current = beat
  })
  return (
    <>
      <primitive object={points} />
      {spots.map((s) => <Lying key={s.id} x={s.x} y={s.y ?? 0} z={s.z} seed={s.id} item={s.item ?? 'firework'} />)}
      <Planted />
    </>
  )
}

/** A firework on the ground, bobbing and sparkling so it is easy to spot. */
function Lying({ x, z, y = 0, seed, item }: { x: number; z: number; y?: number; seed: number; item: StockItem }) {
  const g = useRef<THREE.Group>(null!)
  const hue = (seed * 67) % 360
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + seed
    g.current.position.y = 0.45 + Math.sin(t * 2.2) * 0.12
    g.current.rotation.y = t * 1.2
  })
  return (
    <group position={[x, y, z]}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.02}><circleGeometry args={[0.8, 24]} /><meshBasicMaterial color={hsl(hue, 1, 0.6)} transparent opacity={0.28} depthWrite={false} /></mesh>
      <group ref={g}>{item === 'firework' ? <>
        <mesh><cylinderGeometry args={[0.11, 0.11, 0.55, 12]} /><meshStandardMaterial color={hsl(hue, 0.85, 0.5)} emissive={hsl(hue, 0.9, 0.35)} /></mesh>
        <mesh position-y={0.4}><coneGeometry args={[0.14, 0.25, 12]} /><meshStandardMaterial color="#ffd166" emissive="#7a5200" /></mesh>
        <mesh position-y={-0.45}><cylinderGeometry args={[0.012, 0.012, 0.4, 4]} /><meshBasicMaterial color="#c9a46a" /></mesh>
        <mesh position-y={-0.66}><sphereGeometry args={[0.05, 8, 6]} /><meshBasicMaterial color="#fff2b0" /></mesh>
      </> : item === 'riceBeer' ? <>
        {/* A glass of rice beer: cloudy gold under a clear rim */}
        <mesh><cylinderGeometry args={[0.15, 0.12, 0.36, 16]} /><meshStandardMaterial color="#e8c77a" emissive="#6a4a14" /></mesh>
        <mesh position-y={0.21}><cylinderGeometry args={[0.16, 0.15, 0.07, 16, 1, true]} /><meshStandardMaterial color="#efe6c8" transparent opacity={0.55} side={THREE.DoubleSide} /></mesh>
        <mesh position-y={0.18}><cylinderGeometry args={[0.15, 0.15, 0.02, 16]} /><meshStandardMaterial color="#fff6dc" emissive="#5a4a2a" /></mesh>
      </> : <group position-y={-0.3}><Thing item={item} lit={false} /></group>}</group>
    </group>
  )
}

/** A fountain cracker or bomb as a model, standing on its base at 0. */
function Thing({ item, lit }: { item: StockItem; lit: boolean }) {
  if (item === 'bomb') return (
    <>
      <mesh position-y={0.3} castShadow><sphereGeometry args={[0.3, 20, 14]} /><meshStandardMaterial color="#273347" roughness={0.35} metalness={0.3} /></mesh>
      <mesh position-y={0.6}><cylinderGeometry args={[0.1, 0.11, 0.08, 12]} /><meshStandardMaterial color="#8a98ab" metalness={0.6} roughness={0.3} /></mesh>
      <mesh position={[0.03, 0.7, 0]} rotation-z={-0.3}><cylinderGeometry args={[0.014, 0.014, 0.16, 5]} /><meshBasicMaterial color="#c9a46a" /></mesh>
      {lit && <mesh position={[0.05, 0.78, 0]}><sphereGeometry args={[0.04, 8, 6]} /><meshBasicMaterial color="#ffb347" /></mesh>}
    </>
  )
  return (
    <>
      <mesh position-y={0.22} castShadow><cylinderGeometry args={[0.08, 0.24, 0.44, 16]} /><meshStandardMaterial color="#2fb58a" roughness={0.5} /></mesh>
      {[0.1, 0.26].map((y) => <mesh key={y} position-y={y}><cylinderGeometry args={[0.215 - y * 0.32, 0.225 - y * 0.32, 0.04, 16]} /><meshStandardMaterial color="#ffd166" emissive="#5a3d00" /></mesh>)}
      <mesh position-y={0.46}><cylinderGeometry args={[0.07, 0.08, 0.05, 12]} /><meshStandardMaterial color="#ffd166" emissive="#5a3d00" /></mesh>
      {lit && <mesh position-y={0.5}><sphereGeometry args={[0.04, 8, 6]} /><meshBasicMaterial color="#ffb347" /></mesh>}
    </>
  )
}

/** Fountains and bombs that have been set down: the model until it goes, and the bomb's shock ring. */
function Planted() {
  const [, bump] = useReducer((x: number) => x + 1, 0)
  useEffect(() => onPlants(bump), [])
  return <>{plants.map((p) => <OnePlant key={p.key} pl={p} />)}</>
}
function OnePlant({ pl }: { pl: Plant }) {
  const model = useRef<THREE.Group>(null!)
  const ring = useRef<THREE.Mesh>(null!)
  const ringMat = useRef<THREE.MeshBasicMaterial>(null!)
  const scorch = useRef<THREE.MeshBasicMaterial>(null!)
  useFrame(() => {
    const now = performance.now()
    const waiting = now < pl.lit
    // A little shiver while the fuse burns, faster near the end
    if (waiting) {
      const left = (pl.lit - now) / STOCK[pl.item].fuse
      model.current.rotation.z = Math.sin(now / (40 + left * 80)) * 0.04 * (1 - left)
      model.current.scale.setScalar(pl.item === 'bomb' ? 1 + (1 - left) * 0.12 * (0.5 + 0.5 * Math.sin(now / 50)) : 1)
    }
    model.current.visible = pl.item !== 'bomb' || waiting
    const since = (now - pl.lit) / 1000
    if (pl.item === 'bomb' && since > 0) {
      ring.current.visible = since < 0.7
      ring.current.scale.setScalar(0.5 + since * 13)
      ringMat.current.opacity = Math.max(0, 0.75 * (1 - since / 0.7))
    }
    scorch.current.opacity = since > 0 ? Math.min(0.55, since * 2) * Math.max(0, Math.min(1, (pl.done - now) / 1500)) : 0
  })
  return (
    <group position={pl.p}>
      <group ref={model}><Thing item={pl.item} lit /></group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.03}><circleGeometry args={[pl.item === 'bomb' ? 1.6 : 0.6, 24]} /><meshBasicMaterial ref={scorch} color="#1a1410" transparent opacity={0} depthWrite={false} /></mesh>
      {pl.item === 'bomb' && <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.25} visible={false}><ringGeometry args={[0.85, 1, 40]} /><meshBasicMaterial ref={ringMat} color={hsl(pl.hue, 1, 0.8)} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} forceSinglePass /></mesh>}
    </group>
  )
}
