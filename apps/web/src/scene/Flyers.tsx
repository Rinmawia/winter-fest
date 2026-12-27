import { useFrame } from '@react-three/fiber'
import { RN, RN_LAP, RN_RISE, inArena, lapsTo } from '@winter-fest/shared'
import { useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { droneMotors } from '../lib/audio.ts'
import { drone, inAir } from '../lib/drone.ts'
import { type Flyer, flyers, ownDrone, stepFlyers } from '../lib/flyers.ts'
import { ents, me } from '../lib/runtime.ts'
import { get, useStore } from '../lib/store.ts'
import { Label } from './Players.tsx'

/**
 * The drones other players film with. Each kind of part is one draw call for all of them: the body, the camera
 * under it, the propellers and the lights. The lights only glow, they are no lamps. Your own is here only while it is minimized: otherwise you look out of it.
 */
const MOST = 24
/** How far off the name over one is read. */
const NAME_M = 45
/** Where the motors sit, from the camera's lens at 0, 0, 0. It looks to -z. */
const ARMS = [[-0.3, -0.06], [0.3, -0.06], [-0.3, 0.46], [0.3, 0.46]] as const
const TOP = 0.2

const paint = (g: THREE.BufferGeometry, color: string, x: number, y: number, z: number, turn = 0) => {
  const c = new THREE.Color(color)
  const flat = g.index ? g.toNonIndexed() : g
  flat.deleteAttribute('uv')
  flat.rotateY(turn).translate(x, y, z)
  const n = flat.attributes.position.count
  flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3))
  return flat
}
/** A box with its long edges taken off. */
const shell = (w: number, h: number, d: number) => {
  const s = new THREE.Shape()
  const k = Math.min(w, h) * 0.3
  s.moveTo(-w / 2 + k, -h / 2).lineTo(w / 2 - k, -h / 2).lineTo(w / 2, -h / 2 + k).lineTo(w / 2, h / 2 - k).lineTo(w / 2 - k, h / 2).lineTo(-w / 2 + k, h / 2).lineTo(-w / 2, h / 2 - k).lineTo(-w / 2, -h / 2 + k)
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.012, bevelSegments: 1 }).translate(0, 0, -d / 2)
}
const SHELL = '#d9dee0', DARK = '#2b3236', BLACK = '#121618'
function hull() {
  const parts = [
    paint(shell(0.17, 0.1, 0.4), SHELL, 0, 0.13, 0.2),
    paint(shell(0.13, 0.05, 0.24), DARK, 0, 0.2, 0.24),
    paint(new THREE.BoxGeometry(0.1, 0.03, 0.012), BLACK, 0, 0.14, -0.026),
    // What the camera hangs from
    paint(new THREE.BoxGeometry(0.03, 0.09, 0.03), DARK, 0, 0.06, 0.05),
  ]
  for (const [x, z] of ARMS) {
    const from = [Math.sign(x) * 0.07, z < 0.2 ? 0.08 : 0.32] as const
    const dx = x - from[0], dz = z - from[1]
    parts.push(
      paint(new THREE.BoxGeometry(0.035, 0.028, Math.hypot(dx, dz)), SHELL, (x + from[0]) / 2, 0.15, (z + from[1]) / 2, Math.atan2(dx, dz)),
      paint(new THREE.CylinderGeometry(0.036, 0.04, 0.075, 12), DARK, x, 0.158, z),
      paint(new THREE.CylinderGeometry(0.008, 0.012, 0.14, 6), DARK, x, 0.06, z),
    )
  }
  return mergeGeometries(parts)
}
/** The camera, turning about the arm that holds it. */
const lens = () => mergeGeometries([
  paint(new THREE.BoxGeometry(0.085, 0.07, 0.08), DARK, 0, 0, 0.05),
  paint(new THREE.CylinderGeometry(0.03, 0.034, 0.035, 16).rotateX(Math.PI / 2), BLACK, 0, 0, 0),
  paint(new THREE.CylinderGeometry(0.02, 0.02, 0.004, 16).rotateX(Math.PI / 2), '#39607c', 0, 0, -0.019),
])
/** A propeller at speed: two blades, smeared round. */
function blur() {
  const n = 40
  const pos: number[] = [], col: number[] = [], index: number[] = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    // Strongest at the two blades, thinning out behind them
    const k = 1 - ((i / n) * 2) % 1
    for (const r of [0.02, 0.19]) { pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); col.push(0.42, 0.46, 0.48, 0.14 + 0.5 * k ** 5) }
    if (i < n) { const v = i * 2; index.push(v, v + 2, v + 1, v + 1, v + 2, v + 3) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4))
  g.setIndex(index)
  return g
}
function glow() {
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const g = c.getContext('2d')!
  const f = g.createRadialGradient(16, 16, 0, 16, 16, 16)
  f.addColorStop(0, '#ffffff'); f.addColorStop(0.22, '#ffffffd0'); f.addColorStop(0.4, '#ffffff40'); f.addColorStop(1, '#ffffff00')
  g.fillStyle = f
  g.fillRect(0, 0, 32, 32)
  return new THREE.CanvasTexture(c)
}
/** Under each motor, white ahead and green behind, and the red one by the lens, which blinks while it films. */
const LIGHTS: [x: number, y: number, z: number, color: [number, number, number]][] = [
  ...ARMS.map(([x, z]): [number, number, number, [number, number, number]] => [x, 0.115, z, z < 0.2 ? [1, 0.95, 0.85] : [0.15, 1, 0.4]]),
  [0, 0.17, -0.05, [1, 0.06, 0.04]],
]

const root = new THREE.Matrix4(), part = new THREE.Matrix4(), way = new THREE.Vector3(), at = new THREE.Vector3(), size = new THREE.Vector3()
const turn = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1)
/** Over an end of Ramhlun North it is seen from the other one, as people are. */
const inStreet = (z: number) => z < RN.z1 && !inArena(z)

export function Flyers() {
  const { group, bodies, lenses, props, lights } = useMemo(() => {
    const group = new THREE.Group()
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => {
      const o = new THREE.InstancedMesh(g, m, n)
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      o.frustumCulled = o.visible = false
      o.raycast = () => {}
      group.add(o)
      return o
    }
    const solid = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
    const bodies = many(hull(), solid, MOST)
    const lenses = many(lens(), solid, MOST)
    bodies.castShadow = true
    const props = many(blur(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), MOST * 4)
    const g = new THREE.BufferGeometry()
    for (const name of ['position', 'color']) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MOST * LIGHTS.length * 3), 3).setUsage(THREE.DynamicDrawUsage))
    const lights = new THREE.Points(g, new THREE.PointsMaterial({ map: glow(), size: 0.3, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    lights.frustumCulled = lights.visible = false
    lights.raycast = () => {}
    group.add(lights)
    return { group, bodies, lenses, props, lights }
  }, [])
  /** Whose names to write, as `id` or `id!` while it films. */
  const [shown, setShown] = useState('')
  const last = useRef('')
  const tags = useRef(new Map<string, THREE.Group>())
  const own = useRef<Flyer | null>(null)
  useFrame(({ camera }, dt) => {
    stepFlyers(Math.min(dt, 0.1), (id) => ents.has(id))
    const t = performance.now() / 1000
    const lp = lights.geometry.attributes.position as THREE.BufferAttribute
    const lc = lights.geometry.attributes.color as THREE.BufferAttribute
    const blink = t % 1 < 0.55
    const heard: Parameters<typeof droneMotors>[0] = []
    let n = 0
    let names = ''
    if (drone.mini) {
      const f = (own.current ??= { id: me.id, to: drone.eye, vel: new THREE.Vector3(), yawTo: 0, pitchTo: 0, rec: false, heard: 0, landed: false, pos: drone.eye.clone(), pace: new THREE.Vector3(), yaw: 0, pitch: 0, out: 1 })
      if (dt > 0) f.pace.lerp(way.subVectors(drone.eye, f.pos).divideScalar(dt).clampLength(0, 16), 1 - Math.exp(-4 * dt))
      f.pos.copy(drone.eye)
      Object.assign(f, { yaw: drone.yaw, pitch: drone.pitch, rec: get().droneRec })
    } else own.current = null
    // Your own comes last, so that it can be left out of its own picture
    const mine = own.current
    for (const f of [...flyers.values(), ...(mine ? [mine] : [])]) {
      const lap = inStreet(me.pos.z) && inStreet(f.pos.z) ? lapsTo(f.pos.x, me.pos.x) : 0
      const speed = Math.hypot(f.pace.x, f.pace.z)
      at.set(f.pos.x + lap * RN_LAP, f.pos.y - lap * RN_RISE, f.pos.z)
      if (f !== mine) heard.push({ id: f.id, pos: at.clone(), push: Math.min(1, speed / 9 + Math.max(0, f.pace.y) / 6), loud: f.out, own: false })
      if (n >= (f === mine || !mine ? MOST : MOST - 1)) continue
      const k = f.out * (2 - f.out)
      // It floats a little, and leans the way it goes
      at.y += Math.sin(t * 1.9 + f.yaw * 3) * 0.012
      const sin = Math.sin(f.yaw), cos = Math.cos(f.yaw)
      const ahead = -(f.pace.x * sin + f.pace.z * cos), side = f.pace.x * cos - f.pace.z * sin
      const lean = (v: number) => THREE.MathUtils.clamp(v * 0.045, -0.4, 0.4)
      q.setFromEuler(turn.set(-lean(ahead), f.yaw, -lean(side)))
      root.compose(at, q, size.setScalar(Math.max(0.001, k)))
      bodies.setMatrixAt(n, root)
      for (let i = 0; i < 4; i++) {
        const [x, z] = ARMS[i]
        part.makeRotationY((i % 3 ? 1 : -1) * (t * 47 + i)).setPosition(x, TOP, z)
        props.setMatrixAt(n * 4 + i, part.premultiply(root))
      }
      for (let i = 0; i < LIGHTS.length; i++) {
        const [x, y, z, c] = LIGHTS[i]
        way.set(x, y, z).applyMatrix4(root)
        lp.setXYZ(n * LIGHTS.length + i, way.x, way.y, way.z)
        const on = (i < 4 ? 1 : f.rec && blink ? 1 : 0) * k
        lc.setXYZ(n * LIGHTS.length + i, c[0] * on, c[1] * on, c[2] * on)
      }
      // The camera is held level and points at what it films, however the drone leans
      q.setFromEuler(turn.set(-f.pitch, f.yaw, 0))
      lenses.setMatrixAt(n, root.compose(at, q, size))
      n++
      if (f !== mine && at.distanceTo(camera.position) < NAME_M) names += `${f.id}${f.rec ? '!' : ''} `
      const tag = tags.current.get(f.id)
      if (tag) { tag.position.copy(at); tag.scale.copy(ONE).multiplyScalar(k) }
    }
    if (names !== last.current) setShown((last.current = names))
    if (inAir()) heard.push({ id: me.id, pos: drone.eye, push: Math.min(1, drone.speed / 9), loud: 1, own: true })
    droneMotors(heard, me.pos)
    const draw = (n: number) => {
      bodies.count = lenses.count = n
      props.count = n * 4
      lights.geometry.setDrawRange(0, n * LIGHTS.length)
      for (const o of [bodies, lenses, props, lights]) o.visible = n > 0
    }
    draw(n)
    ownDrone.show = mine ? (on) => draw(on ? n : n - 1) : () => {}
    if (!n) return
    for (const o of [bodies, lenses, props]) o.instanceMatrix.needsUpdate = true
    lp.needsUpdate = lc.needsUpdate = true
    // Before the camera and after everybody has moved, as with the kites
  }, -2.5)
  return (
    <>
      <primitive object={group} />
      {shown.split(' ').filter(Boolean).map((s) => {
        const id = s.replace('!', '')
        return <group key={id} ref={(g) => { if (g) tags.current.set(id, g); else tags.current.delete(id) }}><Name id={id} rec={s.endsWith('!')} /></group>
      })}
    </>
  )
}

/** Whose drone it is, so nobody is filmed without knowing by whom. */
function Name({ id, rec }: { id: string; rec: boolean }) {
  const name = useStore((s) => s.players[id]?.name)
  const blocked = useStore((s) => s.blocked.includes(id))
  if (!name || (blocked && !rec)) return null
  return <Label text={blocked ? 'Drone' : `${name}'s drone`} y={0.55} badge={rec ? 'REC' : undefined} player />
}
