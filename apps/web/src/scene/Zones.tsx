import { useFrame } from '@react-three/fiber'
import {
  RN, RN_GRILL, RN_ROAD, groundAt, isStore, inside, AD_CONTACT, AD_HEADLINE, ARCADE, BOOTH_CAM, BOOTH_SPOT, PHOTO_WALL, type WallPhoto, FEST, ARENA, BLASTERS, BOOTHS, BOOTH_SCALE, BOOTH_TENT, CAFE, CAFE_ITEMS, type BoothId, CABINETS, ARENA_MAPS, type Cover, POD_NAMES, SIDE_NAMES, DEFAULT_LOOK, GAMES, GROUND, ITEMS, type ItemId, PHOTO, PIT, STALLS, STALL_HALF, TEAMS, TICKETS, TREE,
  TLANG, dice, onRiverside, toGlade, toTrail, BLAST, ZIP, sizeOf, TENT_LIFT, WAR, WISH_BOARD, before, hill, sanitizeLook, zoneAt,
  BEER,
  tallOf,
  RN_LAP, RN_RISE, lapsTo, PATH_W, STREETS, TREE_WALK,
  SIDE_SCREEN, THLENG_TABLE,
} from '@winter-fest/shared'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import tlangmi from '../assets/tlangmi.svg'
import logo from '../assets/winterfest.svg'
import { farSight } from '../lib/farSight.ts'
import { blip } from '../lib/audio.ts'
import { cam, ents, me, newPose, ride, serverNow } from '../lib/runtime.ts'
import { sky } from '../lib/sky.ts'
import { keepers } from '../lib/stallMusic.ts'
import { speakerOffers } from '../lib/speakers.ts'
import { NO_SCORES, type Modal, type Prompt, collect, get, set, toast, uiBusy, useStore } from '../lib/store.ts'
import { send } from '../lib/net.ts'
import { PODS, joinPod, onPod } from '../lib/pods.ts'
import { enterPod } from '../lib/pod.ts'
import { working } from '../lib/jobs.ts'
import { ruaiOffers } from './Ruai.tsx'
import { Avatar, Bike, HeldItem } from './Avatar.tsx'
import { backyardOffers } from './Backyard.tsx'
import { carnivalOffers } from './Carnival.tsx'
import { catsOffers } from './Cats.tsx'
import { cloverOffers } from './Clover.tsx'
import { ramhlunOffers } from './Ramhlun.tsx'
import { parkOffers } from './Park.tsx'
import { campLight } from './Camps.tsx'
import { tlangOffers } from './Tlang.tsx'
import { riverOffers } from '../lib/river.ts'
import { climbOffers, climbing, letGoOfRock, onRock, overHead } from '../lib/climb.ts'
import { bizOffers } from '../ui/Biz.tsx'
import { ProductDisplay } from './BizScene.tsx'
import { Label } from './Players.tsx'
import { Clay, blend } from './clay.ts'
import { Bake, Ball, type Bar, Bars, Box, Cone, Cyl, FONT, Many, Picture, type Placed, Sign, bakedMat, fitText, makeCanvas, wrap } from './prims.tsx'
import { Fest, show, useFestFrame, useLook } from './Areas.tsx'
import { groundMat } from './groundLook.ts'

type V3 = [number, number, number]
const WARM = '#ffd9a0'
const BULBS = ['#ffd166', '#ff6b5d', '#ffe9c2', '#7fe0b8']

/** A cable of bulbs between two points, sagging in the middle. */
const garland = (a: V3, b: V3, n: number, sag = 0.7, size = 0.17): Placed[] => Array.from({ length: n }, (_, i) => {
  const t = (i + 0.5) / n
  return { at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t] as V3, s: [size, size, size] as V3, c: BULBS[i % BULBS.length] }
})

const FENCE: [number, number, number, number][] = ([
  ...Array.from({ length: Math.ceil((GROUND.x1 - GROUND.x0) / 6) }, (_, i): [number, number, number, number] => { const a = GROUND.x0 + i * 6; const b = Math.min(GROUND.x1, a + 6); return [(a + b) / 2, GROUND.z1 + 0.3, b - a, 0.08] }),
  ...Array.from({ length: Math.ceil((FEST.x0 - GROUND.x0) / 6) }, (_, i): [number, number, number, number] => { const a = GROUND.x0 + i * 6; const b = Math.min(FEST.x0, a + 6); return [(a + b) / 2, GROUND.z0 - 0.3, b - a, 0.08] }),
  [GROUND.x0 - 0.3, 36, 0.08, 90], [GROUND.x1 + 0.3, 36, 0.08, 90],
  // Open behind the zip line tower, so its plaza looks out over the wood
] as [number, number, number, number][]).filter(([x, z]) => Math.hypot(x - ZIP.x, z - ZIP.z) > 17)
export function Ground() {
  const { wood, posts, bulbs } = useMemo(() => {
    // Each side in two or three lengths, so the trees behind you are not drawn
    const wood = Array.from({ length: 10 }, () => ({ pines: [] as Placed[], trunks: [] as Placed[] }))
    const posts: Placed[] = []
    const bulbs: Placed[] = []
    // A wood all around, outside the fence
    for (let i = 0; i < 300; i++) {
      const side = i % 4
      const t = ((i * 0.618) % 1) * 2 - 1
      const out = 4 + ((i * 37) % 23)
      const x = side < 2 ? (side ? GROUND.x1 + out : GROUND.x0 - out) : (GROUND.x0 + GROUND.x1) / 2 + t * ((GROUND.x1 - GROUND.x0) / 2 + 22)
      // In the north the wood starts behind Ramhlun North, and keeps clear of the arena
      const north = RN.z0 - 4 - out * 0.5
      const z = side < 2 ? 36 + t * 58 : side === 2 ? GROUND.z1 + out : north
      if (Math.hypot(x - ZIP.x, z - ZIP.z) < 21) continue
      if (side === 3 && inside(ARENA, x, z, 4)) continue
      // The hillside under the cross
      if (side < 2 && x < GROUND.x0 && z < RN.z1 + 6) continue
      const h = 6 + ((i * 53) % 8)
      if (side === 2 && x > TLANG.x0 && x < TLANG.x1 && Math.min(toTrail(x, z).out, toGlade(x, z).out - 1.5) < 3) continue
      // Nor in the river's valley
      if (side === 2 && onRiverside(x, z, 5)) continue
      const y = hill(x, side === 2 ? z : 0)
      const { pines, trunks } = wood[side < 2 ? side * 2 + (z > 36 ? 1 : 0) : 4 + (side - 2) * 3 + (x < -85 ? 0 : x < -15 ? 1 : 2)]
      trunks.push({ at: [x, y + 0.6, z], s: [0.7, 1.4, 0.7] })
      for (let k = 0; k < 3; k++) pines.push({ at: [x, y + 1.2 + h * (0.22 + k * 0.26), z], s: [h * (0.62 - k * 0.15), h * 0.5, h * (0.62 - k * 0.15)], c: ['#123d31', '#184c3c', '#25604c'][k] })
    }
    const pole = (x: number, z: number, h = 5) => { posts.push({ at: [x, h / 2, z], s: [0.14, h, 0.14] }); return [x, h - 0.1, z] as V3 }
    // Lights across both streets, zigzag over the plaza, and around the wishing tree
    for (const s of [1, -1]) for (let i = 0; i < 7; i++) {
      const z = -7 + i * 9.84
      // Every string hangs from a post at each side of the street
      // The last one on the right stands between Thingpui Dawr and Hnaruak, not in front of the counter
      const far = s > 0 && i === 6 ? (CAFE.z + BOOTHS[0].z) / 2 : z
      pole(41.6 * s, z, 5.3); pole(48.4 * s, far, 5.3)
      bulbs.push(...garland([41.6 * s, 5.2, z], [48.4 * s, 5.2, far], 9, 0.5))
      if (i < 6) bulbs.push(...garland([48.4 * s, 5.2, z], [41.6 * s, 5.2, z + 9.84], 13, 0.6))
    }
    const top = [-26, -15.6, -5.2, 5.2, 15.6, 26].map((x) => pole(x, 52.6))
    const low = [-26, -13.6, -3.4, 7.2, 13.8, 28.6].map((x) => pole(x, 59.4))
    top.forEach((p, i) => { bulbs.push(...garland(p, low[i], 8, 0.6)); if (top[i + 1]) bulbs.push(...garland(low[i], top[i + 1], 14, 0.9)) })
    // Turned so that no pole stands in front of the wish board or the banner beside it
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.764) / 10) * Math.PI * 2
      const b = ((i + 1.764) / 10) * Math.PI * 2
      const r = TREE.ring
      const p = pole(TREE.x + Math.cos(a) * r, TREE.z + Math.sin(a) * r, 3.4)
      bulbs.push(...garland(p, [TREE.x + Math.cos(b) * r, 3.3, TREE.z + Math.sin(b) * r], 9, 0.6))
    }
    return { wood, posts, bulbs }
  }, [])
  const w = PIT.x1 - PIT.x0
  return (
    <group>
      {/* Beyond this the land goes on in Tlang.tsx */}
      <Flat x={-29} z={-34} w={258} d={232} y={-0.03} c="#c3d2df" />
      <NorthField />
      <Flat x={0} z={(PIT.z0 + PIT.z1) / 2} w={w} d={PIT.z1 - PIT.z0} y={0.01} c="#2b5747" />
      {[0, 1, 2, 3, 4].map((i) => <Flat key={i} x={0} z={PIT.z0 + 4.56 + i * 9.12} w={w} d={4.56} y={0.014} c="#2f5f4d" />)}
      {STREETS.map((r, i) => <Flat key={i} x={(r.x0 + r.x1) / 2} z={(r.z0 + r.z1) / 2} w={r.x1 - r.x0} d={r.z1 - r.z0} y={0.005} c="#8d9cae" />)}
      <mesh rotation={[-Math.PI / 2, 0, -Math.atan2(TREE_WALK.z1 - TREE_WALK.z0, TREE_WALK.x1 - TREE_WALK.x0)]} position={[(TREE_WALK.x0 + TREE_WALK.x1) / 2, 0.006, (TREE_WALK.z0 + TREE_WALK.z1) / 2]}>
        <planeGeometry args={[Math.hypot(TREE_WALK.x1 - TREE_WALK.x0, TREE_WALK.z1 - TREE_WALK.z0) + 1, PATH_W]} /><primitive object={groundMat('#8d9cae')} attach="material" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[TREE.x, 0.008, TREE.z]}><circleGeometry args={[TREE.ring, 48]} /><primitive object={groundMat('#e6eef5')} attach="material" /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[TREE.x, 0.012, TREE.z]}><ringGeometry args={[TREE.ring - 0.22, TREE.ring, 64]} /><meshBasicMaterial color="#f0c24b" /></mesh>
      <Fest>
        {wood.map((w, i) => <group key={i}><Many kind="cyl" items={w.trunks} c="#4a2c1a" few /><Many kind="cone" items={w.pines} c="#1b5645" /></group>)}
        <Posts at={posts} />
        <Many kind="ball" items={bulbs} c="#ffb84d" glow={1} />
        <Bake>
          {/* Fence: open to the wood, closed to feet */}
          {/* Fence: open to the wood, closed to feet. In short lengths, so it follows the slope up to the carnival */}
          {FENCE.map(([x, z, fw, fd], k) => <group key={k} position-y={hill(x)}>{[0.5, 1.05].map((y) => <Box key={y} s={[fw, 0.12, fd]} at={[x, y, z]} c="#6a4a36" />)}<Box s={[0.14, 1.25, 0.14]} at={[x - fw / 2, 0.62, z]} c="#5a3c2a" /></group>)}
          <Gate />
        </Bake>
      </Fest>
    </group>
  )
}
/** Where the snow ends in the north. The fog hides that, except with far sight. */
const NORTH = { x0: -158, x1: 100, z: -150, out: 210 }
/** So there the snow goes on, melting into the air, with a wood behind the town. */
function NorthField() {
  const root = useRef<THREE.Group>(null!)
  const { field, trunks, pines } = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ color: '#c3d2df', transparent: true, depthWrite: false })
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vOn;\nvoid main() {\nvOn = position.xz;')
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec2 vOn;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>
        vec2 out2 = vec2(max(max(${NORTH.x0}. - vOn.x, vOn.x - ${NORTH.x1}.), 0.), ${NORTH.z}. - vOn.y);
        diffuseColor.a *= 1. - smoothstep(10., ${NORTH.out - 10}., length(out2 * vec2(4., 1.)));`)
    }
    m.customProgramCacheKey = () => 'northfield'
    const [w, d] = [NORTH.x1 - NORTH.x0 + NORTH.out * 2, NORTH.out]
    const field = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate((NORTH.x0 + NORTH.x1) / 2, -0.03, NORTH.z - d / 2), m)
    field.renderOrder = -5
    field.raycast = () => {}
    const trunks: Placed[] = []
    const pines: Placed[] = []
    for (let i = 0; i < 420; i++) {
      const x = NORTH.x0 - 6 + dice(i, 901) * (NORTH.x1 - NORTH.x0 + 12)
      const z = NORTH.z + 40 - dice(i, 902) ** 1.4 * 100
      if (inside(ARENA, x, z, 6)) continue
      const h = 6 + dice(i, 903) * 8
      trunks.push({ at: [x, 0.6, z], s: [0.7, 1.4, 0.7] })
      for (let k = 0; k < 3; k++) pines.push({ at: [x, 1.2 + h * (0.22 + k * 0.26), z], s: [h * (0.62 - k * 0.15), h * 0.5, h * (0.62 - k * 0.15)], c: ['#123d31', '#184c3c', '#25604c'][k] })
    }
    return { field, trunks, pines }
  }, [])
  useEffect(() => () => { field.geometry.dispose(); field.material.dispose() }, [field])
  useLook(() => show(root.current, farSight()))
  return <group ref={root}><primitive object={field} /><Many kind="cyl" items={trunks} c="#4a2c1a" few /><Many kind="cone" items={pines} c="#1b5645" /></group>
}
function Flat({ x, z, w, d, y, c }: { x: number; z: number; w: number; d: number; y: number; c: string }) {
  return <mesh rotation-x={-Math.PI / 2} position={[x, y, z]}><planeGeometry args={[w, d]} /><primitive object={groundMat(c)} attach="material" /></mesh>
}
/** Over the way into the pit. */
function Gate() {
  return (
    <group position={[0, 0, 51.9]}>
      {[-5, 5].map((x) => <group key={x}>{Array.from({ length: 9 }, (_, i) => <Cyl key={i} s={[0.62, 0.62, 0.62]} at={[x, 0.31 + i * 0.6, 0]} c={i % 2 ? '#f6f4ee' : '#c83313'} />)}<Ball s={[0.9, 0.9, 0.9]} at={[x, 5.75, 0]} c="#ffe9c2" glow={0.9} /></group>)}
      {garland([-5, 5.6, 0], [5, 5.6, 0], 13, 0.9, 0.2).map((b, i) => <Ball key={i} s={b.s} at={b.at} c={b.c!} glow={0.9} />)}
    </group>
  )
}
/** Light poles. One that would stand between the camera and the player steps aside. */
function Posts({ at }: { at: Placed[] }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.09, 1, 8), new THREE.MeshLambertMaterial({ color: '#3a475a' }), at.length)
    m.frustumCulled = false
    return m
  }, [at])
  const o = useMemo(() => new THREE.Object3D(), [])
  useFestFrame(({ camera }) => {
    const c = camera.position
    const dx = me.pos.x - c.x
    const dz = me.pos.z - c.z
    const len = dx * dx + dz * dz || 1
    at.forEach(({ at: [x, y, z], s: [, h] }, i) => {
      const t = THREE.MathUtils.clamp(((x - c.x) * dx + (z - c.z) * dz) / len, 0, 1)
      o.position.set(x, y, z)
      // A post between the camera and you gets out of the way
      const k = Math.hypot(c.x + dx * t - x, c.z + dz * t - z) > 0.9 ? 1 : 0
      o.scale.set(k, h * k || 0.0001, k)
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} />
}

/** The peaked white roof of a market tent: four sides that curve up to a point. */
const TENT_TOP = (() => {
  const pos: number[] = []
  const idx: number[] = []
  const N = 8
  const R = STALL_HALF + 0.25
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2
    const from = pos.length / 3
    for (let j = 0; j <= N; j++) {
      const t = j / N
      const r = R * (1 - t) ** 1.75 + 0.05
      const y = 3.05 + 4.1 * t
      for (const s of [-1, 1]) pos.push(Math.cos(a) * r * s + Math.sin(a) * r, y, -Math.sin(a) * r * s + Math.cos(a) * r)
      if (j < N) { const k = from + j * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
})()
const ROOFS = ['#c83313', '#0f5a44', '#e9a93a', '#2c6fa8', '#8a3b6b']
interface Tent { x: number; z: number; ry: number; c: string; /** Smaller than a stall when under 1. */ k?: number }
function Tents({ at }: { at: Tent[] }) {
  const { roofs, white, color, wood, bulbs } = useMemo(() => {
    const roofs = new THREE.InstancedMesh(TENT_TOP, new THREE.MeshLambertMaterial({ color: '#f7f1e6', emissive: '#ffdca8', emissiveIntensity: 0.2, side: THREE.DoubleSide }), at.length)
    const o = new THREE.Object3D()
    const white: Placed[] = []
    const color: Placed[] = []
    const wood: Placed[] = []
    const bulbs: Placed[] = []
    const H = STALL_HALF
    const L = TENT_LIFT
    at.forEach((t, i) => {
      const k = t.k ?? 1
      o.position.set(t.x, L * k, t.z)
      o.rotation.set(0, t.ry, 0)
      o.scale.setScalar(k)
      o.updateMatrix()
      roofs.setMatrixAt(i, o.matrix)
      const put = (list: Placed[], [x, y, z]: V3, s: V3, c?: string) => list.push({ at: [t.x + (Math.cos(t.ry) * x + Math.sin(t.ry) * z) * k, y * k, t.z + (-Math.sin(t.ry) * x + Math.cos(t.ry) * z) * k], s: [s[0] * k, s[1] * k, s[2] * k], ry: t.ry, c })
      for (const x of [-H, H]) { for (const z of [-H, H]) put(wood, [x, (3.1 + L) / 2, z], [0.14, 3.1 + L, 0.14], '#8c929c'); put(white, [x, (3 + L) / 2, -0.6], [0.06, 3 + L, 2 * H - 1.2]) }
      put(white, [0, (3 + L) / 2, -H], [2 * H, 3 + L, 0.06])
      put(wood, [0, 0.06, 0], [2 * H, 0.12, 2 * H], '#6b5140')
      // Counter across the front, and a shelf at the back
      put(wood, [0, 0.55, H - 0.5], [2 * H - 0.5, 1.1, 0.7], '#7d5c45')
      put(color, [0, 1.14, H - 0.48], [2 * H - 0.3, 0.1, 0.9], t.c)
      put(color, [0, 0.55, H - 0.13], [2 * H - 0.5, 0.95, 0.04], t.c)
      for (const s of [1, -1]) { put(color, [0, 2.95 + L, s * (H + 0.22)], [2 * H + 0.5, 0.36, 0.06], t.c); put(color, [s * (H + 0.22), 2.95 + L, 0], [0.06, 0.36, 2 * H + 0.5], t.c) }
      for (let k = 0; k < 10; k++) put(bulbs, [-H + 0.4 + k * 0.78, 2.68 + L, H + 0.24], [0.13, 0.13, 0.13], '#ffe2a6')
    })
    roofs.computeBoundingSphere()
    return { roofs, white, color, wood, bulbs }
  }, [at])
  return <><primitive object={roofs} /><Many kind="box" items={white} c="#efe9dd" glow={0.1} /><Many kind="box" items={color} c="#c83313" glow={0.12} /><Many kind="box" items={wood} c="#6b5140" /><Many kind="ball" items={bulbs} c="#ffe2a6" glow={1} /></>
}
const local = (s: { x: number; z: number; ry: number }, x: number, y: number, z: number): V3 => [s.x + Math.cos(s.ry) * x + Math.sin(s.ry) * z, y, s.z - Math.sin(s.ry) * x + Math.cos(s.ry) * z]

/** The sign in every free stall, and the number on the counter of all of them. */
function Signs({ free }: { free: number[] }) {
  const { ad, nums } = useMemo(() => {
    const a = makeCanvas(768, 256)
    a.g.fillStyle = '#0f372e'
    a.g.fillRect(0, 0, 768, 256)
    a.g.fillStyle = '#fff6bd'
    fitText(a.g, AD_HEADLINE, 384, 104, 690, 120, 84)
    a.g.fillStyle = '#ffffff'
    fitText(a.g, AD_CONTACT, 384, 200, 690, 60, 40, 600)
    const ad = new THREE.InstancedMesh(new THREE.PlaneGeometry(5.7, 1.9), new THREE.MeshBasicMaterial({ map: a.tex }), Math.max(1, free.length))
    const o = new THREE.Object3D()
    free.forEach((n, i) => {
      o.position.set(...local(STALLS[n], 0, 1.95, -STALL_HALF + 0.08))
      o.rotation.set(0, STALLS[n].ry, 0)
      o.updateMatrix()
      ad.setMatrixAt(i, o.matrix)
    })
    ad.count = free.length
    ad.frustumCulled = false
    const n = makeCanvas(1024, 768)
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    STALLS.forEach((s, i) => {
      const cx = (i % 6) / 6
      const cy = Math.floor(i / 6) / 5
      n.g.fillStyle = '#ffffff'
      n.g.font = `700 60px ${FONT}`
      n.g.textAlign = 'center'
      n.g.textBaseline = 'middle'
      n.g.fillText(String(i + 1), (cx + 1 / 12) * 1024, (cy + 0.1) * 768)
      const k = pos.length / 3
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(...local(s, x * 0.5, 0.56 + y * 0.45, STALL_HALF - 0.09))
        uv.push(cx + ((x + 1) / 2) / 6, 1 - cy - ((1 - y) / 2) / 5)
      }
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    return { ad, nums: new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: n.tex, transparent: true, depthWrite: false })) }
  }, [free])
  return <><primitive object={ad} /><primitive object={nums} /></>
}
/** A business's logo beside its name. Stays out of the merged mesh, and is simply absent if it fails to load. */
function Logo({ url }: { url: string }) {
  const [tex, setTex] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    let live = true
    new THREE.TextureLoader().load(url, (t) => {
      t.colorSpace = THREE.SRGBColorSpace
      if (live) setTex(t)
      else t.dispose()
    })
    return () => { live = false }
  }, [url])
  useEffect(() => () => tex?.dispose(), [tex])
  return tex && <mesh position={[-2, 1.95, -STALL_HALF + 0.1]}><planeGeometry args={[1.7, 1.7]} /><meshBasicMaterial map={tex} /></mesh>
}

/** The owner minds their stall from just behind the counter, or from `at`, in the avatar they keep, with their name over
 * their head. A mannequin stands in until they have one. */
export function Keeper({ n, at: spot = [0, 0.12, STALL_HALF - 1.35] }: { n: number; at?: [number, number, number] }) {
  const owner = useStore((s) => s.stallOwners[n])
  const g = useRef<THREE.Group>(null!)
  // Walk up close and the keeper calls out to you; they call again once you have wandered off and come back
  const [calling, setCalling] = useState(false)
  const armed = useRef(true)
  const until = useRef(0)
  useFrame(() => {
    g.current.getWorldPosition(at)
    const k = keepers.get(n)
    if (k) { k.x = at.x; k.z = at.z } else keepers.set(n, { x: at.x, z: at.z })
    const d = Math.hypot(at.x - me.pos.x, at.z - me.pos.z)
    const now = performance.now()
    if (armed.current && d < CALL_NEAR) { armed.current = false; until.current = now + CALL_MS; setCalling(true) }
    else if (d > CALL_FAR) armed.current = true
    if (calling && now > until.current) setCalling(false)
  })
  useEffect(() => () => { keepers.delete(n) }, [n])
  const top = 2.05 * sizeOf(tallOf(owner?.look ?? SHOW[n % SHOW.length])) + 0.14
  return (
    <group ref={g} position={spot}>
      <Avatar look={owner?.look ?? SHOW[n % SHOW.length]} pose={standing} hold={null} />
      {owner && <Label person text={owner.name} star subtitle={isStore(n) ? 'Store owner' : 'Stall owner'} y={top} />}
      {calling && <Label text="Min lo dawr ve rawh" bubble y={top + (owner ? 0.62 : 0.1)} />}
    </group>
  )
}
const at = new THREE.Vector3()
/** How close you come before a keeper calls out (m), how long the bubble stays (ms), and how far to walk off before they call again. */
const CALL_NEAR = 5.5
const CALL_MS = 4000
const CALL_FAR = 10

export function Stalls() {
  const booked = useStore((s) => s.stalls)
  const tents = useMemo(() => STALLS.map((s, i): Tent => ({ ...s, c: booked.find((b) => b.n === i)?.color ?? ROOFS[i % ROOFS.length] })), [booked])
  const free = useMemo(() => STALLS.map((_, i) => i).filter((i) => !booked.some((b) => b.n === i)), [booked])
  return (
    <group>
      <Tents at={tents} />
      <Signs free={free} />
      {booked.filter((b) => STALLS[b.n]).map((b) => {
        const s = STALLS[b.n]
        return (
          <group key={b.n} position={[s.x, 0, s.z]} rotation-y={s.ry}>
            <Sign text={b.name} sub={b.tagline || undefined} fg="#ffffff" bg="#0f372e" w={b.logo ? 4.2 : 6} h={2} at={[b.logo ? 1.05 : 0, 1.95, -STALL_HALF + 0.08]} />
            {b.logo && <Logo url={b.logo} />}
            <ProductDisplay s={b} />
            <Keeper n={b.n} />
          </group>
        )
      })}
    </group>
  )
}

/** The three tents of the rewards and recharge corner, each with something to tell them apart from afar. */
const BOOTH_LOOK: Record<BoothId, { c: string; sub: string }> = {
  jobs: { c: '#c98a00', sub: 'We are hiring' },
  store: { c: '#2c6fa8', sub: 'Clothes, blasters, rides, pets. Free stuff too' },
  recharge: { c: '#e9a93a', sub: 'Top up coins and claim your daily bonus' },
  spin: { c: '#c83313', sub: 'A free spin every few hours' },
}
const SHOW = [
  sanitizeLook({ ...DEFAULT_LOOK, hair: 'quiff', top: 'flannel', outer: 'parka', bottom: 'cargo', shoes: 'work', beard: 'stubble', colors: { ...DEFAULT_LOOK.colors, outer: '#2c4a3a' } }),
  sanitizeLook({ ...DEFAULT_LOOK, hair: 'ribbon', outer: 'fur', bottom: 'slim', shoes: 'platform', glasses: 'cat', colors: { ...DEFAULT_LOOK.colors, outer: '#1d3f8f' } }),
]
/** Who stands at Hnaruak, showing what a rider looks like. */
const HIRED = sanitizeLook({ ...DEFAULT_LOOK, hair: 'short', top: 'hoodie', outer: 'none', bottom: 'cargo', shoes: 'work', colors: { ...DEFAULT_LOOK.colors, top: '#23262d' } })
const WHEEL = ['#c83313', '#f6f4ee', '#2c6fa8', '#f2bf2f', '#2f8f5f', '#f6f4ee', '#8a3b6b', '#f2bf2f']
const standing = newPose()
export function Booths() {
  const tents = useMemo(() => BOOTHS.map((b): Tent => ({ ...b, c: BOOTH_LOOK[b.id].c, k: BOOTH_SCALE })), [])
  const spin = useRef<THREE.Group[]>([])
  const wheel = useRef<THREE.Group>(null!)
  useFestFrame((_, dt) => {
    for (const g of spin.current) if (g) g.rotation.y += dt * 0.7
    wheel.current.rotation.z += dt * 0.35
  })
  const turn = (i: number) => (g: THREE.Group | null) => { if (g) spin.current[i] = g }
  return (
    <group>
      <Tents at={tents} />
      {BOOTHS.map((b) => (
        <group key={b.id} position={[b.x, 0, b.z]} rotation-y={b.ry} scale={BOOTH_SCALE}>
          <Sign text={b.name} sub={BOOTH_LOOK[b.id].sub} w={5.4} h={1.5} bg={BOOTH_LOOK[b.id].c} fg="#ffffff" at={[0, 4.15 + TENT_LIFT, STALL_HALF + 0.3]} />
          {b.id === 'jobs' && <>
            {/* Two scooters out front, and somebody in the helmet behind them */}
            {[-1.75, 1.75].map((x) => <group key={x} position={[x, 0.1, 1.5]} rotation-y={x < 0 ? 0.55 : -0.55} scale={1.25}><Bake><Bike /></Bake></group>)}
            <group position={[0, 0.2, 0.2]} scale={1.2}><Avatar look={HIRED} pose={standing} hold={null} helmet /></group>
            <Sign text="Ride. Deliver. Earn." sub="Two-wheeler delivery and taxi" w={6} h={1.7} bg="#231a00" fg="#ffd34d" at={[0, 2.75, -STALL_HALF + 0.08]} />
          </>}
          {b.id === 'recharge' && <group ref={turn(1)} position={[-1.2, 1.2, 0.8]}><Bake>{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Cyl key={i} s={[1.1, 0.14, 1.1]} at={[Math.sin(i * 2.1) * 0.05, 0.08 + i * 0.16, Math.cos(i * 1.7) * 0.05]} c={i % 2 ? '#f2bf2f' : '#ffd76a'} glow={0.25} />)}<Cyl s={[1.5, 0.2, 1.5]} at={[0, 2.1, 0]} rotation-x={Math.PI / 2} c="#ffd76a" glow={0.35} /><Cyl s={[1.15, 0.24, 1.15]} at={[0, 2.1, 0]} rotation-x={Math.PI / 2} c="#f2bf2f" glow={0.3} /></Bake></group>}
          {b.id === 'recharge' && <group ref={turn(0)} position={[1.4, 1.6, 0.6]}><Bake><Box s={[1.2, 1.05, 1.2]} c="#ff5a2a" glow={0.2} /><Box s={[1.3, 0.26, 1.3]} at={[0, 0.6, 0]} c="#ff6d3d" glow={0.2} /><Box s={[0.26, 1.32, 1.32]} at={[0, 0.06, 0]} c="#f6f4ee" /><Box s={[1.32, 1.32, 0.26]} at={[0, 0.06, 0]} c="#f6f4ee" />{[1, -1].map((s) => <Ball key={s} s={[0.6, 0.3, 0.26]} at={[0.27 * s, 0.85, 0]} rotation-z={0.5 * s} c="#f6f4ee" />)}</Bake></group>}
          {b.id === 'store' && (['gelScatter', 'skates', 'gelComet'] as ItemId[]).map((item, i) => <group key={item} position={[(i - 1) * 2.4, i === 1 ? 2.6 : 1.8, 0.8]}><group ref={turn(2 + i)}><group scale={1.7}><HeldItem item={item} /></group></group></group>)}
          {b.id === 'store' && SHOW.map((l, i) => <group key={i} ref={turn(5 + i)} position={[i ? 1.6 : -1.6, 0.2, -1.6]}><Avatar look={l} pose={standing} hold={null} /></group>)}
          {b.id === 'spin' && (
            <group position={[0, 2.35, 0.9]}>
              <group ref={wheel}>
                <Bake>
                  {WHEEL.map((c, i) => <mesh key={i} rotation-z={(i / WHEEL.length) * Math.PI * 2}><circleGeometry args={[1.55, 12, 0, (Math.PI * 2) / WHEEL.length]} /><meshLambertMaterial color={c} /></mesh>)}
                  <Cyl s={[3.25, 0.12, 3.25]} at={[0, 0, -0.07]} rotation-x={Math.PI / 2} c="#f6f4ee" />
                  <Cyl s={[0.4, 0.2, 0.4]} at={[0, 0, 0.05]} rotation-x={Math.PI / 2} c="#f2bf2f" glow={0.4} />
                </Bake>
              </group>
              {Array.from({ length: 12 }, (_, i) => <Ball key={i} s={[0.13, 0.13, 0.13]} at={[Math.cos((i / 12) * Math.PI * 2) * 1.72, Math.sin((i / 12) * Math.PI * 2) * 1.72, 0]} c="#ffe9c2" glow={1} />)}
              <Cone s={[0.3, 0.42, 0.14]} at={[0, 1.78, 0.08]} rotation-z={Math.PI} c="#f2bf2f" glow={0.5} />
              <Box s={[0.2, 2.3, 0.2]} at={[0, -1.2, -0.15]} c="#6a4a36" />
            </group>
          )}
        </group>
      ))}
    </group>
  )
}

/** Thingpui Dawr, the Mizo cafe in the tent next to Recharge: a warm wooden stall with food on the counter and a kettle on the fire. */
const CAFE_TENT: Tent[] = [{ ...CAFE, c: '#7a3e1d', k: BOOTH_SCALE }]
const ON_COUNTER = CAFE_ITEMS.filter((_, i) => i % 2 === 0).slice(0, 7)
export function Cafe() {
  const steam = useRef<THREE.Group>(null!)
  useFestFrame(({ clock }) => { const t = clock.elapsedTime; steam.current.children.forEach((c, i) => { const u = (t * 0.5 + i / 3) % 1; c.position.y = 0.3 + u * 0.7; c.scale.setScalar(0.06 + u * 0.08) }) })
  return (
    <group>
      <Tents at={CAFE_TENT} />
      <group position={[CAFE.x, 0, CAFE.z]} rotation-y={CAFE.ry} scale={BOOTH_SCALE}>
        <Sign text="Thingpui Dawr" sub="Authentic Mizo food" w={5.6} h={1.5} bg="#7a3e1d" fg="#fff3d6" at={[0, 4.15 + TENT_LIFT, STALL_HALF + 0.3]} />
        <Sign text="Thingpui Dawr" sub="Chhangban · Thingpui · Chow · Vawksa rep · and more" w={6} h={2} bg="#2a1a10" fg="#ffd9a0" at={[0, 1.95, -STALL_HALF + 0.08]} />
        {ON_COUNTER.map((f, i) => <group key={f} position={[-2.7 + i * 0.9, 1.22, STALL_HALF - 0.5]} scale={1.6}><HeldItem item={f} /></group>)}
        {/* A kettle on a little fire at the back */}
        <group position={[2.2, 0.12, -STALL_HALF + 0.9]}>
          <Bake><Cyl s={[0.7, 0.5, 0.7]} at={[0, 0.25, 0]} c="#4a3a30" /><Ball s={[0.5, 0.42, 0.5]} at={[0, 0.72, 0]} c="#3a3f4a" /><Cyl s={[0.06, 0.32, 0.06]} at={[0.3, 0.78, 0]} rotation-z={-0.9} c="#3a3f4a" /><Ball s={[0.36, 0.12, 0.36]} at={[0, 0.5, 0]} c="#ff7a2a" glow={1} /></Bake>
          <group ref={steam} position={[0.42, 0.6, 0]}>{[0, 1, 2].map((i) => <mesh key={i}><sphereGeometry args={[1, 8, 6]} /><meshBasicMaterial color="#e8eef2" transparent opacity={0.35} depthWrite={false} /></mesh>)}</group>
        </group>
      </group>
    </group>
  )
}

export function Arcade() {
  const w = ARCADE.x1 - ARCADE.x0
  const d = ARCADE.z1 - ARCADE.z0
  const cx = (ARCADE.x0 + ARCADE.x1) / 2
  const cz = (ARCADE.z0 + ARCADE.z1) / 2
  return (
    <group>
      <Bake>
        <Box s={[w, 0.06, d]} at={[cx, 0.02, cz]} c="#2a1f4d" />
        {[ARCADE.x0 + 0.3, 24, ARCADE.x1 - 0.3].map((x) => <Box key={x} s={[0.4, 6, 0.4]} at={[x, 3, ARCADE.z0 + 0.3]} c="#7b4bd6" glow={0.3} />)}
        <Box s={[w + 0.6, 0.3, d + 0.6]} at={[cx, 6.1, cz]} c="#1d1638" />
        <Box s={[w + 0.6, 0.12, 0.12]} at={[cx, 6, ARCADE.z0 - 0.3]} c="#ff5dc8" glow={1} />
        <Box s={[w + 0.6, 0.12, 0.12]} at={[cx, 6.3, ARCADE.z0 - 0.3]} c="#57b8ff" glow={1} />
        <Box s={[w, 6, 0.4]} at={[cx, 3, ARCADE.z1 - 0.2]} c="#1a1433" />
        {[ARCADE.x0, ARCADE.x1].map((x) => <Box key={x} s={[0.2, 6, d]} at={[x, 3, cz]} c="#1a1433" />)}
        {GAMES.map((g, i) => {
          const c = CABINETS[i]
          return (
            <group key={g.id} position={[c.x, 0, c.z]} rotation-y={c.ry}>
              <Box s={[1.5, 1, 1.2]} at={[0, 0.5, 0]} c={g.color} />
              <Box s={[1.5, 0.12, 0.6]} at={[0, 1.05, 0.5]} c="#10161f" />
              <Box s={[1.5, 1.4, 0.8]} at={[0, 1.7, -0.2]} c={g.color} />
              <Box s={[1.5, 0.35, 0.95]} at={[0, 2.5, -0.1]} c="#ffffff" glow={1} />
              <Ball s={[0.14, 0.14, 0.14]} at={[-0.35, 1.2, 0.55]} c="#e5383b" glow={0.5} />
              <Ball s={[0.12, 0.08, 0.12]} at={[0.3, 1.13, 0.55]} c="#ffd166" glow={0.7} />
            </group>
          )
        })}
        {/* Ticket counter for Gel Blaster War */}
        <Box s={[9, 1.1, 0.9]} at={[TICKETS.x, 0.55, TICKETS.z]} c="#0f372e" />
        <Box s={[9.2, 0.12, 1.1]} at={[TICKETS.x, 1.14, TICKETS.z]} c="#4fe3c1" glow={0.5} />
        {[-4.2, 4.2].map((x) => <Box key={x} s={[0.2, 3.6, 0.2]} at={[TICKETS.x + x, 2.9, TICKETS.z]} c="#0f372e" />)}
      </Bake>
      <Sign text="Arcade" w={7} h={1.6} bg="#1d1638" fg="#ff9ade" at={[14.8, 7.1, ARCADE.z0 - 0.2]} ry={Math.PI} />
      <Sign text="Gel Blaster War" w={9} h={1.6} bg="#0f372e" fg="#9ff5df" at={[TICKETS.x, 7.1, ARCADE.z0 - 0.2]} ry={Math.PI} />
      {GAMES.map((g, i) => (
        <group key={g.id}>
          <group position={[CABINETS[i].x, 0, CABINETS[i].z]} rotation-y={Math.PI}><Sign text={g.name} w={1.3} h={0.95} bg="#0a1420" fg={g.color} at={[0, 1.65, 0.21]} /></group>
          {/* Block Blast's board sits a little lower to make room for its prize banner under the roof */}
          <Board game={i} at={[CABINETS[i].x, g.id === BLAST.game ? 4 : 4.2, ARCADE.z1 - 0.45]} />
          {g.id === BLAST.game && <Sign text={`Top score each hour wins ${BLAST.prize} coins!`} w={4.4} h={0.48} bg="#ffd166" fg="#1d1638" at={[CABINETS[i].x, 5.72, ARCADE.z1 - 0.44]} ry={Math.PI} />}
        </group>
      ))}
      <WarBoard />
      {(Object.keys(BLASTERS) as ItemId[]).map((item, i) => <group key={item} position={[TICKETS.x - 3 + i * 2, 1.3, TICKETS.z]} rotation-y={Math.PI / 2}><group scale={1.2} position-x={-0.3}><HeldItem item={item} /></group></group>)}
    </group>
  )
}
function Board({ game, at }: { game: number; at: V3 }) {
  const g = GAMES[game]
  const top = useStore((s) => s.scores[g.id]) ?? NO_SCORES
  const tex = useMemo(() => {
    const { g: c, tex } = makeCanvas(640, 420)
    c.fillStyle = '#0a1420'
    c.fillRect(0, 0, 640, 420)
    c.fillStyle = g.color
    c.fillRect(0, 0, 640, 76)
    c.fillStyle = '#ffffff'
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    c.font = `800 44px ${FONT}`
    c.fillText(g.id === BLAST.game ? `${g.name}: this hour` : `${g.name} high scores`, 320, 40)
    c.font = `600 38px ${FONT}`
    if (!top.length) c.fillText('Nobody yet. Be first!', 320, 240)
    top.slice(0, 6).forEach((s, i) => {
      const y = 112 + i * 53
      c.textAlign = 'left'
      c.fillStyle = i ? '#eef4f7' : '#ffd166'
      // A crew's line has several names: smaller letters first, squeezed only if that is not enough
      const line = `${i + 1}. ${s.name}`
      if (c.measureText(line).width > 440) c.font = `600 28px ${FONT}`
      c.fillText(line, 36, y, 450)
      c.font = `600 38px ${FONT}`
      c.textAlign = 'right'
      c.fillText(String(s.score), 604, y)
    })
    return tex
  }, [top, g])
  return <mesh position={at} rotation-y={Math.PI}><planeGeometry args={[4.4, 2.9]} /><meshBasicMaterial map={tex} /></mesh>
}


/** What the match is doing right now, behind the ticket counter. Between matches it takes turns with the top scorers. */
function WarBoard() {
  const cv = useMemo(() => makeCanvas(900, 340), [])
  const drawn = useRef('')
  useFestFrame(({ clock }) => {
    const { war, warTop } = get()
    if (war.phase !== 'play' && warTop.length && Math.floor(clock.elapsedTime / 8) % 2 === 1) {
      const key = `top|${warTop.map((t) => `${t.name}:${t.splats}`).join(',')}`
      if (drawn.current === key) return
      drawn.current = key
      const { g } = cv
      g.fillStyle = '#08201a'
      g.fillRect(0, 0, 900, 340)
      g.fillStyle = '#ffd166'
      g.fillRect(0, 0, 900, 14)
      g.textBaseline = 'middle'
      g.textAlign = 'center'
      g.font = `800 40px ${FONT}`
      g.fillText('Gel Blaster top scorers', 450, 52)
      // Two columns of five
      warTop.slice(0, 10).forEach((t, i) => {
        const x = i < 5 ? 40 : 470
        const y = 108 + (i % 5) * 46
        g.textAlign = 'left'
        g.font = `700 30px ${FONT}`
        g.fillStyle = i === 0 ? '#ffd166' : '#eef4f7'
        g.fillText(`${i + 1}. ${t.name}`, x, y, 250)
        g.textAlign = 'right'
        g.fillStyle = '#b9d6cc'
        g.font = `600 26px ${FONT}`
        g.fillText(`${t.splats} splats · ${t.wins} wins`, x + 400, y, 150)
      })
      cv.tex.needsUpdate = true
      return
    }
    const left = Math.max(0, Math.ceil((war.at - serverNow()) / 1000))
    const line = war.phase === 'play' ? `A ${war.score[0]} : ${war.score[1]} B` : war.phase === 'over' ? 'Match over' : 'Arena open'
    const sub = war.phase === 'play' ? `${POD_NAMES[war.pod]}, round ${war.round}${war.stage === 'fight' ? `, ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left` : ''}. First to ${WAR.rounds} rounds wins` : 'Pick a side at a pod: 2v2, 5v5 or 8v8. Free to play, coins for every match'
    if (drawn.current === line + sub) return
    drawn.current = line + sub
    const { g } = cv
    g.fillStyle = '#08201a'
    g.fillRect(0, 0, 900, 340)
    g.fillStyle = TEAMS[0].color
    g.fillRect(0, 0, 450, 14)
    g.fillStyle = TEAMS[1].color
    g.fillRect(450, 0, 450, 14)
    g.fillStyle = '#ffffff'
    fitText(g, line, 450, 150, 820, 150, 130)
    g.fillStyle = '#b9d6cc'
    fitText(g, sub, 450, 280, 820, 60, 40, 600)
    cv.tex.needsUpdate = true
  })
  return <mesh position={[TICKETS.x, 3.9, ARCADE.z1 - 0.45]} rotation-y={Math.PI}><planeGeometry args={[8.2, 3.1]} /><meshBasicMaterial map={cv.tex} /></mesh>
}

/** The tree from the reference: soft tiers with a wavy hem, garlands of bulbs, and every wish as a bauble. */
const TIERS: [number, number, number][] = [[15.6, 8.6, 3.1], [11.6, 5.2, 4.3], [8, 1.7, 5.4]]
/** How wide the tree is at a height. */
const reach = (y: number) => { for (const [a, b, r] of TIERS) if (y <= a && y >= b + (b > 2 ? 0.6 : 0)) return 0.16 + r * ((a - y) / (a - b)) ** 1.25; return 1 }
export function Christmas() {
  const wishes = useStore((s) => s.wishes)
  const tree = useMemo(() => {
    const c = new Clay()
    c.turn([[0.7, 2.6], [0.75, 1.2], [0.95, 0]], '#8a5a36', { seg: 14 })
    for (const [a, b, r] of TIERS) c.surf(40, 12, (u, v) => {
      const t = u * Math.PI * 2
      const hem = v > 0.75 ? (v - 0.75) * 4 : 0
      const k = (0.16 + r * v ** 1.25) * (1 + 0.035 * Math.sin(t * 7 + a) * v)
      return [Math.sin(t) * k * (1 - 0.06 * hem * hem), a - (a - b) * v - Math.sin(t * 7 + a) * 0.18 * hem + (hem > 0.9 ? 0.1 : 0), Math.cos(t) * k * (1 - 0.06 * hem * hem)]
    }, (_x, y) => blend('#1d7a43', '#4fc06a', Math.max(0, Math.min(1, (y - b) / (a - b)))), true, { glow: 0.12 })
    return c.build()!
  }, [])
  const spiral = (i: number, n: number, out = 0.05): V3 => {
    const y = 14.9 - (i / n) * 12.8
    const a = i * 0.42 + (i / n) * 4
    const r = reach(y) + out
    return [TREE.x + Math.cos(a) * r, y, TREE.z + Math.sin(a) * r]
  }
  const lights = useMemo(() => Array.from({ length: 120 }, (_, i): Placed => ({ at: spiral(i, 120), s: [0.26, 0.26, 0.26], c: i % 24 < 16 ? '#ffd93b' : '#f4f4f0' })), [])
  // Every wish hangs on the tree as a bauble
  const baubles = useMemo(() => wishes.map((w, i): Placed => {
    const n = Math.max(40, wishes.length)
    const y = 13.4 - (i / n) * 11
    const a = i * 2.39996
    const r = reach(y) + 0.12
    return { at: [TREE.x + Math.cos(a) * r, y, TREE.z + Math.sin(a) * r], s: [0.52, 0.52, 0.52], c: w.color }
  }), [wishes])
  const star = useRef<THREE.Group>(null!)
  useFestFrame((_, dt) => { star.current.rotation.y += dt * 0.6 })
  const gifts: [V3, V3, string, string][] = [[[3.9, 0.6, 2.4], [1.3, 1.2, 1.3], '#ff5a2a', '#f6f4ee'], [[2.5, 0.4, 4], [0.9, 0.8, 0.8], '#0f5a44', '#f2bf2f'], [[-3.9, 0.5, -2.6], [1.1, 1, 1], '#c83313', '#f2bf2f'], [[-2.4, 0.45, -4.1], [1, 0.9, 1], '#e9a93a', '#f6f4ee'], [[4.3, 0.45, -1.7], [0.9, 0.9, 0.9], '#8a3b6b', '#f6f4ee'], [[-4.4, 0.4, 1.4], [0.8, 0.8, 0.8], '#2c6fa8', '#f6f4ee']]
  return (
    <group>
      <mesh geometry={tree} material={bakedMat} position={[TREE.x, 0, TREE.z]} />
      <Many kind="ball" items={lights} c="#ffe9a8" glow={1} />
      {baubles.length > 0 && <Many kind="ball" items={baubles} c="#ffffff" glow={0.35} />}
      <group ref={star} position={[TREE.x, 16.1, TREE.z]}>
        <Bake>{[0, 1, 2, 3, 4].map((i) => <group key={i} rotation-z={(i * Math.PI * 2) / 5}><Box s={[0.5, 1.1, 0.3]} at={[0, 0.5, 0]} c="#ffd93b" glow={1} /></group>)}<Ball s={[0.9, 0.9, 0.5]} c="#ffd93b" glow={1} /></Bake>
      </group>
      <Bake>
        {gifts.map(([at, s, c, r], i) => (
          <group key={i} position={[TREE.x + at[0], at[1], TREE.z + at[2]]} rotation-y={i}>
            <Box s={s} c={c} glow={0.1} /><Box s={[s[0] * 0.2, s[1] + 0.03, s[2] + 0.03]} c={r} /><Box s={[s[0] + 0.03, s[1] + 0.03, s[2] * 0.2]} c={r} />
            {[1, -1].map((k) => <Ball key={k} s={[0.45, 0.22, 0.2]} at={[0.2 * k, s[1] / 2 + 0.12, 0]} rotation-z={0.5 * k} c={r} />)}
          </group>
        ))}
        <group position={[TREE.x - 7.5, 0, TREE.z - 5.5]} rotation-y={0.9}>
          <Ball s={[1.7, 1.5, 1.7]} at={[0, 0.7, 0]} c="#f4fbff" /><Ball s={[1.2, 1.1, 1.2]} at={[0, 1.75, 0]} c="#f4fbff" /><Ball s={[0.8, 0.8, 0.8]} at={[0, 2.55, 0]} c="#f4fbff" />
          <Cyl s={[0.1, 0.5, 0.1]} at={[0, 2.55, 0.6]} rotation-x={Math.PI / 2} c="#ff8f3d" />
          <Cyl s={[0.9, 0.08, 0.9]} at={[0, 2.92, 0]} c="#17130f" /><Cyl s={[0.55, 0.5, 0.55]} at={[0, 3.2, 0]} c="#17130f" /><Cyl s={[0.58, 0.12, 0.58]} at={[0, 3.04, 0]} c="#c83313" />
          {[0.14, -0.14].map((x) => <Ball key={x} s={[0.09, 0.09, 0.09]} at={[x, 2.68, 0.36]} c="#17130f" />)}
        </group>
      </Bake>
      <WishBoard />
    </group>
  )
}

/** Cycles through the wishes, four at a time. */
function WishBoard() {
  const cv = useMemo(() => makeCanvas(720, 520), [])
  const drawn = useRef('')
  useFestFrame(({ clock }) => {
    const w = get().wishes
    const pages = Math.max(1, Math.ceil(w.length / 4))
    const page = Math.floor(clock.elapsedTime / 6) % pages
    const list = [...w].reverse().slice(page * 4, page * 4 + 4)
    const k = list.map((x) => x.id).join() || 'none'
    if (k === drawn.current) return
    drawn.current = k
    const { g } = cv
    g.fillStyle = '#eef4f7'
    g.fillRect(0, 0, 720, 520)
    g.fillStyle = '#0f5a44'
    g.fillRect(0, 0, 720, 84)
    g.fillStyle = '#ffffff'
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.font = `800 46px ${FONT}`
    g.fillText('Wishing tree', 28, 44)
    if (!list.length) {
      g.fillStyle = '#0f1d2b'
      fitText(g, 'Hang the first wish', 360, 300, 600, 200, 64)
    }
    list.forEach((x, i) => {
      const y = 112 + i * 102
      g.fillStyle = x.color === '#f2f5f7' ? '#9aa6b2' : x.color
      g.beginPath()
      g.arc(46, y + 34, 18, 0, 7)
      g.fill()
      g.fillStyle = '#0f1d2b'
      g.font = `600 30px ${FONT}`
      wrap(g, x.text, 600).slice(0, 2).forEach((l, n) => g.fillText(l, 84, y + 10 + n * 32, 610))
      g.fillStyle = '#5a6b7d'
      g.font = `500 24px ${FONT}`
      g.fillText(x.name, 84, y + 74, 400)
    })
    cv.tex.needsUpdate = true
  })
  return (
    <group position={[WISH_BOARD.x, 0, WISH_BOARD.z]} rotation-y={WISH_BOARD.ry}>
      {[-1.5, 1.5].map((x) => <Box key={x} s={[0.16, 2.2, 0.16]} at={[x, 1, -0.06]} c="#5b4636" />)}
      <Box s={[3.8, 2.8, 0.14]} at={[0, 2.1, -0.02]} c="#5b4636" />
      <mesh position={[0, 2.1, 0.06]}><planeGeometry args={[3.6, 2.6]} /><meshBasicMaterial map={cv.tex} /></mesh>
    </group>
  )
}


/** Three walls to pose against: the logo, the northern lights, and a wall of presents. */
export function Photobooth() {
  const w = PHOTO.x1 - PHOTO.x0
  const d = PHOTO.z1 - PHOTO.z0
  const cx = (PHOTO.x0 + PHOTO.x1) / 2
  const cz = (PHOTO.z0 + PHOTO.z1) / 2
  const { lights, gifts, bars } = useMemo(() => {
    const lights: Placed[] = []
    const gifts: Placed[] = []
    const bars: Bar[] = []
    const zi = PHOTO.z1 - PHOTO.wall
    for (let i = 0; i <= 40; i++) lights.push({ at: [PHOTO.x0 + (w * i) / 40, PHOTO.h + 0.15, PHOTO.z1 - PHOTO.wall - 0.1], s: [0.26, 0.26, 0.26], c: '#ffe2a6' })
    for (const x of [PHOTO.x0 + PHOTO.wall + 0.1, PHOTO.x1 - PHOTO.wall - 0.1]) for (let i = 0; i <= 20; i++) lights.push({ at: [x, PHOTO.h + 0.15, PHOTO.z0 + ((d - 1) * i) / 20], s: [0.26, 0.26, 0.26], c: '#ffe2a6' })
    // Presents along the east wall
    const C = ['#c83313', '#e9a93a', '#0f5a44', '#f6f4ee', '#2c6fa8', '#8a3b6b']
    // One row of presents along the bottom; the photo wall hangs above them
    for (let j = 0; j < 1; j++) for (let i = 0; i < 12; i++) gifts.push({ at: [PHOTO.x1 - PHOTO.wall - 0.25, 0.62 + j * 1.22, PHOTO.z0 + 1 + i * 1.34], s: [0.5, 1.16, 1.28], c: C[(i * 5 + j * 2) % 6] }, { at: [PHOTO.x1 - PHOTO.wall - 0.27, 0.62 + j * 1.22, PHOTO.z0 + 1 + i * 1.34], s: [0.52, 1.18, 0.2], c: C[(i * 5 + j * 2 + 3) % 6] })
    // A frame of light to stand in
    const hex = Array.from({ length: 7 }, (_, i): V3 => [cx + Math.sin((i * Math.PI) / 3 + Math.PI / 6) * 2.4, 2.3 + Math.cos((i * Math.PI) / 3 + Math.PI / 6) * 2.4, zi - 3.4])
    for (let i = 0; i < 6; i++) bars.push([hex[i], hex[i + 1], 0.12])
    return { lights, gifts, bars }
  }, [])
  const sky = useMemo(() => {
    const { g, tex } = makeCanvas(1024, 320)
    const back = g.createLinearGradient(0, 0, 0, 320)
    back.addColorStop(0, '#07131f')
    back.addColorStop(1, '#123a44')
    g.fillStyle = back
    g.fillRect(0, 0, 1024, 320)
    for (let x = 0; x < 1024; x += 3) {
      const y = 90 + Math.sin(x * 0.012) * 42 + Math.sin(x * 0.031) * 18
      const h = 120 + Math.sin(x * 0.05) * 34
      const k = g.createLinearGradient(0, y, 0, y + h)
      k.addColorStop(0, 'rgba(120,90,255,0)')
      k.addColorStop(0.35, 'rgba(150,100,255,.45)')
      k.addColorStop(0.75, 'rgba(70,240,170,.6)')
      k.addColorStop(1, 'rgba(70,240,170,0)')
      g.fillStyle = k
      g.fillRect(x, y, 3.6, h)
    }
    g.fillStyle = '#fff'
    for (let i = 0; i < 160; i++) g.fillRect((i * 619) % 1024, (i * 311) % 170, 1.6, 1.6)
    g.fillStyle = '#e8f2f7'
    g.beginPath()
    g.moveTo(0, 320)
    for (let x = 0; x <= 1024; x += 64) g.lineTo(x, 262 + ((x * 7) % 45) - (x % 128 ? 22 : 0))
    g.lineTo(1024, 320)
    g.fill()
    return tex
  }, [])
  return (
    <group>
      <Bake>
        <Box s={[w, 0.06, d]} at={[cx, 0.02, cz]} c="#dfe8ee" />
        <Box s={[PHOTO.wall, PHOTO.h, d]} at={[PHOTO.x0 + PHOTO.wall / 2, PHOTO.h / 2, cz]} c="#0f372e" />
        <Box s={[PHOTO.wall, PHOTO.h, d]} at={[PHOTO.x1 - PHOTO.wall / 2, PHOTO.h / 2, cz]} c="#0f372e" />
        <Box s={[w, PHOTO.h, PHOTO.wall]} at={[cx, PHOTO.h / 2, PHOTO.z1 - PHOTO.wall / 2]} c="#b32a10" glow={0.12} />
        {/* Where to stand */}
        {[[PHOTO.x0 + 4.4, cz]].map(([x, z]) => <Cyl key={x} s={[2.6, 0.05, 2.6]} at={[x, 0.06, z]} c="#f0c24b" glow={0.4} />)}
        {[cx - 8.4, cx + 8.4].map((x) => <group key={x}>{Array.from({ length: 8 }, (_, i) => <Cyl key={i} s={[0.5, 0.5, 0.5]} at={[x, 0.25 + i * 0.5, PHOTO.z1 - 2.1]} c={i % 2 ? '#f6f4ee' : '#c83313'} glow={0.15} />)}<Ball s={[1.1, 1.1, 1.1]} at={[x, 4.4, PHOTO.z1 - 2.1]} c="#ffe9c2" glow={0.8} /></group>)}
      </Bake>
      <Bars items={bars} c="#fff3cf" />
      <Many kind="box" items={gifts} c="#c83313" glow={0.12} />
      <Many kind="ball" items={lights} c="#ffe2a6" glow={1} />
      <mesh position={[PHOTO.x0 + PHOTO.wall + 0.02, PHOTO.h / 2, cz - 0.5]} rotation-y={Math.PI / 2}><planeGeometry args={[d - 1, PHOTO.h]} /><meshBasicMaterial map={sky} /></mesh>
      <Picture url={logo} w={5} h={3.75} at={[cx, 2.55, PHOTO.z1 - PHOTO.wall - 0.05]} ry={Math.PI} />
      {[-11.6, 11.6].map((x) => <Picture key={x} url={tlangmi} w={3.4} h={1.94} at={[cx + x, 2.5, PHOTO.z1 - PHOTO.wall - 0.05]} ry={Math.PI} />)}
      <Sign text="Photobooth" sub="Step into the pod, invite friends, start together" w={7.2} h={2} bg="#0f372e" fg="#fff6bd" at={[cx, 6.25, PHOTO.z1 - 0.5]} ry={Math.PI} />
      <BoothStage />
      <PhotoWall />
    </group>
  )
}

/** The official photo platform, and the booth camera on its tripod with a ring light. */
function BoothStage() {
  const { bulbs, legs } = useMemo(() => {
    const bulbs: Placed[] = []
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; bulbs.push({ at: [BOOTH_SPOT.x + Math.cos(a) * 1.72, 0.16, BOOTH_SPOT.z + Math.sin(a) * 1.72], s: [0.12, 0.12, 0.12], c: i % 2 ? '#ffd9a0' : '#ff9ad5' }) }
    const ring: Placed[] = []
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; ring.push({ at: [BOOTH_CAM.x + Math.cos(a) * 0.42, BOOTH_CAM.y + Math.sin(a) * 0.42, BOOTH_CAM.z - 0.08], s: [0.09, 0.09, 0.09], c: '#fff6e0' }) }
    const top: V3 = [BOOTH_CAM.x, BOOTH_CAM.y - 0.2, BOOTH_CAM.z - 0.2]
    const legs: Bar[] = [0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2 + 0.5; return [top, [BOOTH_CAM.x + Math.cos(a) * 0.55, 0, BOOTH_CAM.z - 0.2 + Math.sin(a) * 0.55], 0.035] })
    return { bulbs: [...bulbs, ...ring], legs }
  }, [])
  return (
    <group>
      <Bake>
        <Cyl s={[3.5, 0.14, 3.5]} at={[BOOTH_SPOT.x, 0.07, BOOTH_SPOT.z]} c="#f6efe4" />
        <Cyl s={[3.1, 0.02, 3.1]} at={[BOOTH_SPOT.x, 0.15, BOOTH_SPOT.z]} c="#c2304f" />
        <Cyl s={[2.3, 0.025, 2.3]} at={[BOOTH_SPOT.x, 0.155, BOOTH_SPOT.z]} c="#f2c14e" glow={0.35} />
        <Box s={[0.34, 0.26, 0.24]} at={[BOOTH_CAM.x, BOOTH_CAM.y - 0.05, BOOTH_CAM.z - 0.2]} c="#1b2230" />
        <Cyl s={[0.17, 0.16, 0.17]} at={[BOOTH_CAM.x, BOOTH_CAM.y - 0.05, BOOTH_CAM.z - 0.04]} rotation-x={Math.PI / 2} c="#0b0e14" />
      </Bake>
      <Bars items={legs} c="#2a3242" />
      <Many kind="ball" items={bulbs} c="#fff6e0" glow={1.1} />
      <Sign text="Official photo" w={2.2} h={0.5} bg="#c2304f" fg="#fff6e0" at={[BOOTH_SPOT.x - 2.6, 1.1, BOOTH_CAM.z + 0.6]} ry={Math.PI * 0.85} />
      <Box s={[0.08, 0.9, 0.08]} at={[BOOTH_SPOT.x - 2.6, 0.45, BOOTH_CAM.z + 0.66]} c="#2a3242" />
    </group>
  )
}

/** A polaroid card for one hung photo: the picture once it has loaded, and who hung it. Strips stay tall. */
function printTexture(name: string, img?: HTMLImageElement) {
  const tall = !!img && img.height > img.width * 1.5
  const w = 256
  const h = tall ? 620 : 300
  const { g, tex } = makeCanvas(w, h)
  g.fillStyle = '#fbf8f1'
  g.fillRect(0, 0, w, h)
  if (img) {
    const ph = tall ? Math.round((228 * img.height) / img.width) : 228
    g.drawImage(img, 14, 14, 228, ph)
  } else { g.fillStyle = '#d9d2c4'; g.fillRect(14, 14, 228, tall ? 592 : 228) }
  g.fillStyle = '#2b2b38'
  g.font = `italic 600 22px ${FONT}`
  g.textAlign = 'center'
  g.fillText(name.slice(0, 18), w / 2, h - 24, 230)
  tex.needsUpdate = true
  return tex
}
function Print({ w, img, at, tilt }: { w: WallPhoto; img: string | null | undefined; at: V3; tilt: number }) {
  const [tall, setTall] = useState(false)
  const [tex, setTex] = useState(() => printTexture(w.name))
  useEffect(() => {
    if (!img) return
    const i = new Image()
    let live = true
    i.onload = () => {
      if (!live) return
      setTall(i.height > i.width * 1.5)
      setTex((old) => { old.dispose(); return printTexture(w.name, i) })
    }
    i.src = img
    return () => { live = false }
  }, [img, w.name])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={at} rotation={[0, -Math.PI / 2, tilt]}>
      <planeGeometry args={tall ? [0.6, 1.22] : [1.04, 1.22]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  )
}
/** Photos people hung up, pegged to strings of fairy lights on the gift wall. Pictures load once you walk in. */
function PhotoWall() {
  const wall = useStore((s) => s.wall)
  const imgs = useStore((s) => s.wallImgs)
  const zone = useStore((s) => s.zone)
  useEffect(() => {
    if (zone !== 'photo') return
    for (const w of wall) if (!(w.id in imgs)) send({ t: 'wallGet', id: w.id })
  }, [zone, wall, imgs])
  const W = PHOTO_WALL
  const x = W.x + 0.55
  const dz = (W.z1 - W.z0) / (W.cols - 1)
  const dy = (W.y1 - W.y0) / (W.rows - 1)
  const { strings, bulbs } = useMemo(() => {
    const strings: Bar[] = []
    const bulbs: Placed[] = []
    for (let r = 0; r < W.rows; r++) {
      const y = W.y1 - r * dy + 0.64
      strings.push([[x - 0.03, y, W.z0 - 0.7], [x - 0.03, y, W.z1 + 0.7], 0.012])
      for (let i = 0; i <= 26; i++) bulbs.push({ at: [x - 0.06, y - 0.04, W.z0 - 0.6 + ((W.z1 - W.z0 + 1.2) * i) / 26], s: [0.07, 0.07, 0.07], c: ['#ffd9a0', '#ff9ad5', '#9fe8ff'][i % 3] })
    }
    return { strings, bulbs }
  }, [])
  return (
    <group>
      <Box s={[0.04, W.y1 - W.y0 + 1.8, W.z1 - W.z0 + 2]} at={[x + 0.01, (W.y0 + W.y1) / 2 + 0.25, (W.z0 + W.z1) / 2]} c="#9a6b48" />
      <Sign text="Photo wall" w={2.4} h={0.5} bg="#5a3a2a" fg="#ffe2a6" at={[x - 0.02, W.y1 + 0.95, (W.z0 + W.z1) / 2]} ry={-Math.PI / 2} />
      <Bars items={strings} c="#e8dcc0" />
      <Many kind="ball" items={bulbs} c="#ffd9a0" glow={1} />
      {wall.slice(0, W.cols * W.rows).map((w, i) => {
        const col = i % W.cols
        const row = Math.floor(i / W.cols)
        return <Print key={w.id} w={w} img={imgs[w.id]} at={[x - 0.03, W.y1 - row * dy, W.z1 - col * dz]} tilt={((w.id * 7) % 9 - 4) * 0.012} />
      })}
    </group>
  )
}

const COVER_LOOK: Record<Cover['kind'], [string, number]> = {
  wall: ['#2f6a5c', 0.04], crate: ['#9a6a3c', 0], deck: ['#3e5f7a', 0.03], step: ['#55758f', 0.03], stall: ['#7a3b5c', 0.06], ice: ['#9fdcff', 0.22], bridge: ['#6fa9cf', 0.12], rail: ['#dff6ff', 0.5],
}
/** One cover block, colored by what it is, with a bright edge on top so it reads in the dark. */
function CoverBlock({ c, tint }: { c: Cover; tint: string }) {
  const [col, glow] = COVER_LOOK[c.kind]
  const bottom = c.bottom ?? 0
  const s: V3 = [c.x1 - c.x0, c.top - bottom, c.z1 - c.z0]
  const color = c.kind === 'wall' || c.kind === 'deck' ? blend(col, tint, 0.25) : col
  return (
    <group position={[(c.x0 + c.x1) / 2, bottom + s[1] / 2, (c.z0 + c.z1) / 2]}>
      <Box s={s} c={color} glow={glow} />
      {c.kind !== 'rail' && c.kind !== 'step' && <Box s={[s[0] + 0.05, 0.08, s[2] + 0.05]} at={[0, s[1] / 2 - 0.16, 0]} c={c.kind === 'crate' ? '#c9935a' : c.kind === 'ice' ? '#e8f8ff' : tint} glow={c.kind === 'crate' ? 0 : 0.9} />}
      {c.kind === 'crate' && <Box s={[s[0] + 0.02, 0.1, s[2] + 0.02]} at={[0, 0, 0]} c="#6b4526" />}
      {c.kind === 'stall' && <Box s={[s[0] + 0.3, 0.12, s[2] + 0.3]} at={[0, s[1] / 2 + 0.06, 0]} c="#ffd166" glow={0.5} />}
    </group>
  )
}
/** Gel Blaster War, behind the stage, on the map the match is played on. */
export function Arena() {
  const w = ARENA.x1 - ARENA.x0
  const d = ARENA.z1 - ARENA.z0
  const cz = (ARENA.z0 + ARENA.z1) / 2
  const here = useStore((s) => s.zone === 'arena')
  const n = useStore((s) => s.war.map)
  const map = ARENA_MAPS[n] ?? ARENA_MAPS[0]
  return (
    <group visible={here}>
      <Flat x={0} z={cz} w={w} d={d} y={0} c={map.floor[0]} />
      {TEAMS.map((t) => <Flat key={t.name} x={t.x * 0.88} z={cz} w={11} d={d} y={0.01} c={blend(map.floor[1], t.color, 0.18)} />)}
      <Flat x={0} z={cz} w={0.3} d={d} y={0.02} c="#dfe8ee" />
      <Bake k={`arena${n}`}>
        {[[0, ARENA.z0 - 0.3, w + 1.2, 0.6], [0, ARENA.z1 + 0.3, w + 1.2, 0.6]].map(([x, z, bw, bd]) => <Box key={z} s={[bw, 4.4, bd]} at={[x, 2.2, z]} c="#0f372e" />)}
        {TEAMS.map((t) => <group key={t.name}><Box s={[0.6, 4.4, d]} at={[Math.sign(t.x) * (ARENA.x1 + 0.3), 2.2, cz]} c={blend(t.color, '#0f1d1a', 0.55)} /><Box s={[0.1, 0.18, d]} at={[Math.sign(t.x) * (ARENA.x1 - 0.02), 3.4, cz]} c={t.color} glow={1} /></group>)}
        {map.covers.map((c, i) => {
          const mid = (c.x0 + c.x1) / 2
          return <CoverBlock key={i} c={c} tint={mid < -1 ? TEAMS[0].color : mid > 1 ? TEAMS[1].color : '#f0c24b'} />
        })}
        {[-24, 24].flatMap((x) => [ARENA.z0 + 1, ARENA.z1 - 1].map((z) => [x, z])).map(([x, z]) => <group key={`${x}${z}`}><Box s={[0.3, 9, 0.3]} at={[x, 4.5, z]} c="#3a475a" /><Box s={[1.8, 0.9, 0.3]} at={[x, 9, z]} c="#f4f8ff" glow={1} /></group>)}
      </Bake>
      {TEAMS.map((t) => <Sign key={t.name} text={`Team ${t.name}`} w={9} h={1.7} bg="#0c211c" fg={t.color} at={[Math.sign(t.x) * (ARENA.x1 - 0.05), 2.2, cz]} ry={-Math.sign(t.x) * (Math.PI / 2)} />)}
      <Sign text={map.name} w={8} h={1.4} bg="#0c211c" fg="#fff6bd" at={[0, 3.2, ARENA.z0 + 0.05]} />
      <Picture url={logo} w={4} h={3} at={[0, 2.3, ARENA.z1 - 0.05]} ry={Math.PI} />
    </group>
  )
}

/** The sign-up pods by the arcade live in WarPods.tsx. */
export { Pods } from './WarPods.tsx'
export { PODS } from '../lib/pods.ts'

/** One lamp that is always at the warm spot nearest to you. Lamps are worked out for every pixel, so one has to do. */
const SPOTS: [V3, string, number][] = [
  ...[0, 20, 40].flatMap((z) => [1, -1].map((s): [V3, string, number] => [[45 * s, 5, z], '#ffc98a', 190])),
  [[0, 5.5, 56], '#ffd0a0', 170], [[TREE.x + 5, 7, TREE.z - 6], WARM, 260], [[-13.6, 5, 68], '#fff0d8', 260], [[20, 4.6, 71], '#c79bff', 200], [[45, 5, 67], '#ffd79a', 220], [[0, 9, (ARENA.z0 + ARENA.z1) / 2], '#e8f4ff', 460],
  // Along the road in Ramhlun North
  ...[45, 20, -5, -30, -55, -80, -106, -132].map((x): [V3, string, number] => [[x, hill(x) + 5.5, RN_ROAD.z], '#ffd9ae', 230]),
]
export function NearLamp() {
  const ref = useRef<THREE.PointLight>(null!)
  const at = useRef(0)
  useFrame((_, dt) => {
    let best = 0
    let d = Infinity
    // The ones on the street count from its next lap too, near the ends
    const laps = ([x, , z]: V3) => (z === RN_ROAD.z ? lapsTo(x, me.pos.x) : 0)
    SPOTS.forEach(([p], i) => { const k = Math.hypot(p[0] + laps(p) * RN_LAP - me.pos.x, p[2] - me.pos.z); if (k < d) { d = k; best = i } })
    // A bonfire or a lantern up on the hill
    const camp = campLight()
    if (camp) best = -1 - camp.id
    const l = ref.current
    const k = 1 - Math.exp(-5 * dt)
    // Dim, move, and come back up
    if (best !== at.current) {
      l.intensity *= 1 - k
      if (l.intensity > 8) return
      at.current = best
      l.color.set(camp ? (camp.fire ? '#ff9a4a' : '#ffc987') : SPOTS[best][1])
    }
    if (camp) {
      l.position.set(camp.x, camp.y, camp.z)
      l.intensity += (camp.k * (camp.fire ? 1 + 0.16 * Math.sin(performance.now() / 90) + 0.12 * Math.sin(performance.now() / 37) : 1) * (0.15 + 0.85 * sky.dark) - l.intensity) * k
      return
    }
    const [x, y, z] = SPOTS[best][0]
    const n = laps(SPOTS[best][0])
    l.position.set(x + n * RN_LAP, y - n * RN_RISE, z)
    l.intensity += (SPOTS[best][2] * (0.2 + 0.8 * sky.dark) - l.intensity) * k
  })
  return <pointLight ref={ref} distance={36} intensity={0} />
}

const PICKUPS: { item: ItemId; at: V3 }[] = [
  { item: 'sparkler', at: [-28, 0, 27.5] }, { item: 'foamHand', at: [28, 0, 27.5] }, { item: 'candyCane', at: [-38, 0, 66] }, { item: 'gift', at: [-47, 0, 60.5] }, { item: 'guitar', at: [24, 0, 72] },
  { item: 'skateboard', at: [-10, 0, 56.5] }, { item: 'scooter', at: [7, 0, 56] }, { item: 'gelBlaster', at: [0, 0, 47] },
]
export function Pickups() {
  const items = useStore((s) => s.items)
  const root = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    root.current.children.forEach((c, i) => {
      c.children[0].rotation.y = clock.elapsedTime * 1.4
      c.children[0].position.y = 0.9 + Math.sin(clock.elapsedTime * 2 + i) * 0.12
    })
  })
  return (
    <group ref={root}>
      {PICKUPS.filter((p) => !items.includes(p.item)).map((p) => (
        <group key={p.item} position={p.at}>
          <group scale={1.3}><HeldItem item={p.item} /></group>
          <mesh rotation-x={-Math.PI / 2} position-y={0.04}><ringGeometry args={[0.6, 0.75, 24]} /><meshBasicMaterial color="#ffd166" /></mesh>
        </group>
      ))}
    </group>
  )
}

const open = (modal: Modal) => () => set({ modal })
/** Works out what is within reach, a few times a second. */
export function Proximity() {
  const acc = useRef(0)
  useFrame((_, dt) => {
    acc.current += dt
    if (acc.current < 0.12) return
    acc.current = 0
    const s = get()
    const { x, y, z } = me.pos
    const zone = zoneAt(x, z)
    // On the face of a cliff one is still where the climb began
    if (zone !== s.zone && !climbing()) set({ zone })
    for (const p of PICKUPS) {
      if (y < 1 && Math.hypot(p.at[0] - x, p.at[2] - z) < 1.3 && collect(p.item)) {
        blip('good')
        toast(`${ITEMS[p.item].name} added to your bag`)
      }
    }
    let best: Prompt | null = null
    let d = Infinity
    const offer = (px: number, pz: number, reach: number, key: string, label: string, run: () => void, py?: number) => {
      // While you play with Clover nothing else gets in the way of the view
      if (s.fetch && key !== 'clover-again') return
      const k = Math.hypot(px - x, pz - z)
      if (k < reach && k < d) {
        d = k
        best = { key, label, run, at: [px, py ?? hill(px, pz) + 2.4, pz] }
      }
    }
    // On a job nothing else is on offer while the scooter rolls, so labels never cover the way
    // On a rock both hands are busy, and there is only the way off
    if (climbing()) best = cam.photo || uiBusy() || !onRock(me) ? null : { key: 'climb-off', label: 'Let go', run: letGoOfRock, at: overHead }
    else if (!uiBusy() && !cam.photo && zone !== 'arena' && !(ride.on && working(s))) {
      // Holding hands or carrying someone, everything still works (rides and the booth take your partner along).
      // Only a dance, or a seat on a scooter, keeps you busy
      const link = s.links.find((l) => (l.kind === 'dance' || l.kind === 'ride') && (l.leader === s.myId || l.follower === s.myId))
      if (!link) {
        const names = new Map(s.stalls.map((x) => [x.n, `Visit ${x.name}`]))
        STALLS.forEach((p, n) => { const f = before(p, STALL_HALF); offer(f.x, f.z, 4, `stall${n}`, names.get(n) ?? `Rent stall ${n + 1}`, open({ k: 'stall', n }), 3.2) })
        { const f = before(CAFE, BOOTH_TENT); offer(f.x, f.z, 4, 'cafe', 'Thingpui Dawr: Mizo food', open({ k: 'cafe' }), 3.2) }
        offer(RN_GRILL.x + Math.sin(RN_GRILL.ry) * 1.4, RN_GRILL.z + Math.cos(RN_GRILL.ry) * 1.4, 3.5, 'grill', 'Thingpui Dawr grill: BBQ and more', open({ k: 'cafe' }), groundAt(RN_GRILL.x, RN_GRILL.z, 5) + 2.6)
        BOOTHS.forEach((p) => { const f = before(p, BOOTH_TENT); offer(f.x, f.z, 4, p.id, p.id === 'store' ? 'Open the store' : p.id === 'recharge' ? 'Recharge and daily bonus' : p.id === 'jobs' ? 'Hnaruak: work as a rider' : 'Spin the wheel', open(p.id === 'store' ? { k: 'store', tab: 'free' } : p.id === 'recharge' ? { k: 'coins' } : p.id === 'jobs' ? { k: 'jobs' } : { k: 'spin' }), 3.2) })
        if (s.thleng.phase) for (const k of [-1, 1]) {
          const half = THLENG_TABLE.w / 2
          const px = Math.max(k * SIDE_SCREEN.x - half, Math.min(k * SIDE_SCREEN.x + half, x))
          offer(px, THLENG_TABLE.z1 + 0.6, 3.5, 'thleng', s.thleng.phase === 'open' && s.myThleng && !s.myThleng.gift ? 'Dawhthlak Zan: open your gift' : 'Dawhthlak Zan', open({ k: 'thleng' }), 2.2)
        }
        if (s.ruai) ruaiOffers(offer, x, z)
        parkOffers(offer, x, z)
        tlangOffers(offer, x, z)
        riverOffers(offer, x, z)
        climbOffers(offer)
        speakerOffers(offer)
        bizOffers(offer, x, z)
        carnivalOffers(offer, x, z)
        backyardOffers(offer, x, z)
        ramhlunOffers(offer, x, z, names)
        catsOffers(offer, x, z)
        cloverOffers(offer)
        CABINETS.forEach((p, n) => offer(p.x, p.z, 2.8, `game${n}`, `Play ${GAMES[n].name}`, open({ k: 'arcade', game: GAMES[n].id }), 3))
        offer(TICKETS.x, TICKETS.z, 5, 'war', 'Gel Blaster War', open({ k: 'war' }))
        // Pods are never joined by walking over them: tap the pod, or use its prompt nearby
        if (!onPod()) PODS.forEach((p, i) => p.sides.forEach((sx, side) => {
          const full = s.war.lobbies[i].sides[side].length >= p.n
          offer(sx, p.z, p.sideW / 2 + 1.2, `pod${i}${side}${full}`, full ? `${SIDE_NAMES[side]} is full` : `Join ${SIDE_NAMES[side]} · ${POD_NAMES[i]}`, () => joinPod(i, side))
        }))
        offer(WISH_BOARD.x, WISH_BOARD.z, 4, 'wish', 'Make a wish', open({ k: 'wish' }))
        offer(TREE.x, TREE.z, 7.5, 'wish', 'Make a wish', open({ k: 'wish' }), 3)
        const onStage = Math.hypot(BOOTH_SPOT.x - x, BOOTH_SPOT.z - z) < BOOTH_SPOT.r
        // Walk up to the photo wall to look through everyone's photos
        const wz = Math.max(PHOTO_WALL.z0 - 0.6, Math.min(PHOTO_WALL.z1 + 0.6, z))
        const atWall = zone === 'photo' && Math.hypot(PHOTO_WALL.x - x, wz - z) < 2.6
        if (atWall) offer(PHOTO_WALL.x, wz, 2.6, 'wall', 'See the photo wall', open({ k: 'wall' }), 3)
        // The pod: step in to wait for friends or start, unless a shoot is on
        const pod = s.pod
        const inside = !!pod?.members.includes(s.myId)
        const busy = pod?.state === 'shooting'
        const podLabel = inside ? 'Open the photobooth' : busy ? 'Photobooth busy, a photo is being taken' : pod?.members.length ? `Join the photobooth pod (${pod.members.length} inside)` : 'Enter the photobooth pod'
        const podGo = () => (inside ? set({ phone: 'booth', bag: false }) : busy ? undefined : enterPod())
        if (onStage) offer(x, z, 1, `booth${podLabel}`, podLabel, podGo)
        else offer(BOOTH_SPOT.x, BOOTH_SPOT.z, BOOTH_SPOT.r, `booth${podLabel}`, podLabel, podGo)
        // Somebody passed out from rice beer: help them up
        for (const id of Object.keys(s.passedOut)) { const e = ents.get(id); if (e) offer(e.pos.x, e.pos.z, BEER.reach, `save${id}`, `Save ${s.players[id]?.name ?? 'them'}`, () => send({ t: 'revive', id }), e.pos.y + 1.2) }
        // Not the one whose hand you hold or who you carry: they are always closest, and would hide everything else
        const mate = s.links.find((l) => l.leader === s.myId || l.follower === s.myId)
        const partner = mate && (mate.leader === s.myId ? mate.follower : mate.leader)
        for (const e of ents.values()) if (!s.blocked.includes(e.id) && e.id !== partner) offer(e.pos.x, e.pos.z, zone === 'photo' ? 0.9 : 2.6, e.id, `Interact with ${s.players[e.id]?.name ?? 'player'}`, open({ k: 'player', id: e.id }), e.pos.y + 2.75)
      }
    }
    const b = best as Prompt | null
    if (b?.key !== s.prompt?.key || b?.label !== s.prompt?.label) set({ prompt: b })
  })
  return null
}
