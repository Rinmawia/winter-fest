import { useFrame } from '@react-three/fiber'
import { ARM, BOULDERS, BRIDGE, FALLS, JETTY, STREAM, WATER, deckAt, dice, hill, inValley, toArm, toStream } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { playAt } from '../lib/audio.ts'
import { reach } from '../lib/farSight.ts'
import { ents, me, serverNow } from '../lib/runtime.ts'
import { sky } from '../lib/sky.ts'
import { inDeep } from '../lib/wild.ts'
import { show, useLook } from './Areas.tsx'
import { LAST, MATS, alive, ball, floatMat, inRiver, lilyShape, padShape, pair, part, rod, skin } from './Deep.tsx'
import { type Plant, planted, tinted } from './Tlang.tsx'
import { useLite } from './prims.tsx'

/**
 * The river's edge (Rin, 2026-12-27): frogs on the banks and the lily pads, shoals of tiny fish, shrimps and crabs in the
 * shallows, where the net scoop works, and rafts of floating plants in some of the quiet corners. Everything rests and
 * moves by the server's clock, so that everybody sees the same. Only the fright of a frog is each player's own.
 */
type V3 = [number, number, number]
const { lerp, smoothstep } = THREE.MathUtils

// ---- Shapes, a metre long and looking along +z ----

/** A crab with raised claws, in these colors: its back, its belly and its legs. */
export function crabShape(c: string, b: string, f: string): THREE.BufferGeometry {
  return mergeGeometries([
    part(ball, c, [0, 0.2, 0], [0.62, 0.26, 0.46]), part(ball, b, [0, 0.14, 0.03], [0.54, 0.2, 0.4]),
    ...pair((k) => part(ball, c, [k * 0.36, 0.2, 0.26], [0.13, 0.13, 0.26], [0, k * 0.5, 0])),
    ...pair((k) => part(ball, b, [k * 0.35, 0.25, 0.45], [0.19, 0.17, 0.26], [-0.3, k * -0.55, 0])),
    ...pair((k) => part(rod, f, [k * 0.1, 0.35, 0.18], [0.035, 0.12, 0.035])), ...pair((k) => part(ball, '#0c1014', [k * 0.1, 0.42, 0.18], [0.075, 0.075, 0.075])),
    ...[-0.16, -0.03, 0.1].flatMap((z) => pair((k) => part(rod, f, [k * 0.4, 0.11, z - 0.06], [0.045, 0.36, 0.045], [0, 0, k * 1.05]))),
  ])
}
/** A shrimp: a bent row of rings, a fan for a tail and long feelers. */
export function shrimpShape(c: string, b: string, f: string): THREE.BufferGeometry {
  const rings = Array.from({ length: 7 }, (_, i) => {
    const t = i / 6
    return part(ball, i % 2 ? b : c, [0, 0.12 - 0.34 * t ** 2.2, 0.2 - 0.56 * t], [0.2 - 0.09 * t, 0.24 - 0.1 * t, 0.17], [t * 0.9, 0, 0])
  })
  return mergeGeometries([
    ...rings, part(ball, c, [0, 0.12, 0.3], [0.2, 0.22, 0.34]), part(rod, f, [0, 0.19, 0.5], [0.025, 0.24, 0.025], [Math.PI / 2 - 0.2, 0, 0]),
    ...pair((k) => part(ball, '#0c1014', [k * 0.1, 0.17, 0.4], [0.06, 0.06, 0.06])),
    ...pair((k) => part(rod, f, [k * 0.13, 0.26, 0.62], [0.012, 0.62, 0.012], [1.15, k * 0.3, 0])),
    ...pair((k) => part(ball, f, [k * 0.07, -0.26, -0.42], [0.12, 0.03, 0.22], [0.9, k * -0.4, 0])),
    ...[0.24, 0.12, 0, -0.1].flatMap((z) => pair((k) => part(rod, f, [k * 0.07, -0.05, z], [0.02, 0.24, 0.02], [0.2, 0, k * 0.35]))),
  ])
}
const minnowShape = () => mergeGeometries([part(ball, '#5f86a8', [0, 0.02, 0.05], [0.15, 0.24, 0.82]), part(ball, '#eef4e4', [0, -0.03, 0.08], [0.14, 0.18, 0.7]), part(ball, '#e2d27a', [0, 0.01, -0.44], [0.03, 0.24, 0.22]), ...pair((k) => part(ball, '#0c1014', [k * 0.055, 0.04, 0.34], [0.05, 0.06, 0.06]))])
/** A frog that sits. The legs of a jump are the same ones, stretched by the shader's own bend. White parts take each frog's color. */
const frogShape = () => mergeGeometries([
  part(ball, '#ffffff', [0, 0.34, -0.08], [0.58, 0.42, 0.86], [-0.38, 0, 0]), part(ball, '#ffffff', [0, 0.46, 0.3], [0.54, 0.32, 0.48], [-0.1, 0, 0]),
  part(ball, '#f2efc4', [0, 0.27, 0.2], [0.48, 0.32, 0.56], [-0.3, 0, 0]),
  ...pair((k) => part(ball, '#ffffff', [k * 0.17, 0.62, 0.3], [0.19, 0.19, 0.19])), ...pair((k) => part(ball, '#e8b83a', [k * 0.21, 0.64, 0.34], [0.14, 0.15, 0.14])), ...pair((k) => part(ball, '#0c1014', [k * 0.25, 0.65, 0.37], [0.085, 0.07, 0.085])),
  // A dark stripe down either side
  ...pair((k) => part(ball, '#5a5a48', [k * 0.17, 0.5, -0.08], [0.07, 0.08, 0.6], [-0.4, k * 0.12, 0])),
  // Folded hind legs with their long feet, and the front ones it leans on
  ...pair((k) => part(ball, '#ffffff', [k * 0.33, 0.2, -0.22], [0.24, 0.26, 0.56], [0.35, k * 0.35, 0])), ...pair((k) => part(ball, '#d8d8c8', [k * 0.4, 0.05, 0.02], [0.16, 0.06, 0.46], [0, k * 0.35, 0])),
  ...pair((k) => part(rod, '#ffffff', [k * 0.27, 0.17, 0.3], [0.09, 0.34, 0.09], [0.15, 0, k * 0.3])), ...pair((k) => part(ball, '#d8d8c8', [k * 0.32, 0.03, 0.38], [0.18, 0.05, 0.2])),
])
/** Water hyacinth: round shiny leaves on swollen stalks, and on some of them a spike of pale purple flowers. */
function hyacinthShape(blooms: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4
    const r = 0.1 + (i % 3) * 0.13
    const h = 0.3 - (i % 3) * 0.07
    const [x, z] = [Math.cos(a), Math.sin(a)]
    parts.push(part(ball, '#8fbf5a', [x * r * 0.7, h * 0.4, z * r * 0.7], [0.09, h * 0.8, 0.09], [z * 0.5, 0, -x * 0.5]))
    parts.push(part(ball, i % 2 ? '#4f9a3c' : '#66b04a', [x * (r + 0.09), h, z * (r + 0.09)], [0.27, 0.05, 0.25], [z * 0.55, 0, -x * 0.55]))
  }
  if (blooms) {
    parts.push(part(rod, '#7fae52', [0, 0.28, 0], [0.03, 0.5, 0.03]))
    for (let i = 0; i < 9; i++) { const a = i * 2.4; parts.push(part(ball, i % 3 ? '#b79af0' : '#d6c4ff', [Math.cos(a) * 0.07, 0.38 + i * 0.03, Math.sin(a) * 0.07], [0.13, 0.08, 0.13], [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6])) }
    parts.push(part(ball, '#ffe066', [0.05, 0.52, 0.06], [0.05, 0.05, 0.05]))
  }
  return mergeGeometries(parts)
}
/** Water lettuce: a rosette of soft, ribbed leaves. */
const lettuceShape = () => mergeGeometries(Array.from({ length: 11 }, (_, i) => {
  const a = i * 2.4
  const inner = i < 4
  const r = inner ? 0.12 : 0.27
  return part(ball, inner ? '#c4e88a' : i % 2 ? '#9acb62' : '#a9d671', [Math.cos(a) * r, inner ? 0.13 : 0.06, Math.sin(a) * r], [inner ? 0.26 : 0.36, 0.045, 0.25], [0, -a, inner ? 0.75 : 0.32])
}))
/** Duckweed: a loose sheet of tiny leaves. */
function duckweedShape(): THREE.BufferGeometry {
  const leaf = new THREE.CircleGeometry(0.5, 5).rotateX(-Math.PI / 2)
  return mergeGeometries(Array.from({ length: 46 }, (_, i) => {
    const [a, r] = [i * 2.4, Math.sqrt(i / 46) * 0.5]
    const s = 0.05 + dice(i, 1010) * 0.045
    return tinted(leaf, ['#8fc84a', '#a9da5e', '#74b03c'][i % 3], new THREE.Matrix4().makeScale(s, 1, s).setPosition(Math.cos(a) * r + (dice(i, 1011) - 0.5) * 0.06, 0.006, Math.sin(a) * r + (dice(i, 1012) - 0.5) * 0.06))
  }))
}

// ---- Where they are ----

/** Metres from the nearer edge of the river or its arm, below zero in the water. */
const edgeOf = (x: number, z: number) => Math.min(toStream(x, z).out, toArm(x, z).out)
const clearOf = (x: number, z: number, by: number) => !(x < JETTY.x1 + by && Math.abs(z - JETTY.z) < by) && Math.hypot(x - FALLS.x, z - FALLS.z) > 20 && deckAt(x, z) === null && !BOULDERS.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 0.35)
/** Rafts of floating plants: in the bends and along the quiet sides, never in the way of the boats. */
function rafts() {
  const out: { hyacinth: Plant[]; bloom: Plant[]; lettuce: Plant[]; weed: Plant[]; pads: Plant[]; lilies: Plant[] } = { hyacinth: [], bloom: [], lettuce: [], weed: [], pads: [], lilies: [] }
  const mids: { x: number; z: number }[] = []
  for (let i = 0; i < 400 && mids.length < 11; i++) {
    const side = dice(i, 1020) < 0.5 ? -1 : 1
    const p = inRiver(2 + dice(i, 1021) * (LAST - 12), side * 0.84)
    const m = { x: p.x, z: p.z }
    if (!clearOf(m.x, m.z, 11) || Math.hypot(m.x - (BRIDGE.ax + BRIDGE.bx) / 2, m.z - (BRIDGE.az + BRIDGE.bz) / 2) < 9 || mids.some((q) => Math.hypot(q.x - m.x, q.z - m.z) < 13)) continue
    mids.push(m)
  }
  mids.forEach((m, n) => {
    const all: { x: number; z: number; r: number }[] = []
    for (let i = 0; i < 90; i++) {
      const id = n * 100 + i
      const [a, far] = [dice(id, 1022) * 6.3, Math.sqrt(dice(id, 1023)) * 3.4]
      // Longer along the river than across it, as the water combs them
      const s = toStream(m.x, m.z)
      const [u, v] = [Math.cos(a) * far * 1.45, Math.sin(a) * far * 0.6]
      const [x, z] = [m.x + s.ux * u + s.uz * v, m.z + s.uz * u - s.ux * v]
      const kind = (n + (dice(id, 1024) < 0.22 ? 1 : 0)) % 4
      const w = [0.75, 0.62, 1.5, 0.8][kind] * (0.75 + dice(id, 1025) * 0.5)
      if (WATER - hill(x, z) < 0.06 || !clearOf(x, z, 5) || all.some((q) => Math.hypot(q.x - x, q.z - z) < (q.r + w) * 0.4)) continue
      all.push({ x, z, r: w })
      const p: Plant = { x, z, y: WATER + 0.01, w, h: w, ry: dice(id, 1026) * 6.3, c: ['#ffffff', '#e4f2c8', '#f4f0c0'][i % 3] }
      if (kind === 0) (dice(id, 1027) < 0.3 ? out.bloom : out.hyacinth).push(p)
      else if (kind === 1) out.lettuce.push(p)
      else if (kind === 2) out.weed.push({ ...p, h: 1 })
      else { out.pads.push({ ...p, h: 1 }); if (dice(id, 1027) < 0.24) out.lilies.push({ ...p, w: 0.5, h: 0.55, c: '#ffffff' }) }
    }
  })
  return out
}
/** Places where the water is this deep, near its edge, for whoever lives there. `line` 0 is the river and 1 its arm. */
function banks(n: number, deep: [number, number], seed: number): V3[] {
  const out: V3[] = []
  for (let i = 0; i < n * 60 && out.length < n; i++) {
    const line = dice(i, seed) < 0.5 ? ARM : STREAM
    const p = line[Math.floor(dice(i, seed + 1) * (line.length - 9))]
    const [a, r] = [dice(i, seed + 2) * 6.3, line === ARM ? dice(i, seed + 3) * 3 : p.half - 1.6 + dice(i, seed + 3) * 3]
    const [x, z] = [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r]
    const d = WATER - hill(x, z)
    if (d < deep[0] || d > deep[1] || !inValley(x, z, -1) || !clearOf(x, z, 4) || out.some((q) => Math.hypot(q[0] - x, q[2] - z) < 2)) continue
    out.push([x, hill(x, z), z])
  }
  return out
}

// ---- What moves ----

const o = new THREE.Object3D()
const FROGS = 26
const SKIN = ['#7fc242', '#5fa038', '#a8a84a', '#8f7a4a', '#66b86a', '#c9c24a']
/** Three places for each frog to sit, in reach of its jumps: on the bank just above the water, or on the leaves of a raft. */
function seats(pads: Plant[]): V3[][] {
  const on = pads.filter((p) => p.w > 0.55)
  const bank = banks(16, [-0.3, 0.02], 1040)
  const out: V3[][] = []
  for (const [x, y, z] of bank) {
    const spots: V3[] = [[x, y, z]]
    for (let i = 0; i < 60 && spots.length < 3; i++) {
      const [a, r] = [dice(i + out.length * 60, 1050) * 6.3, 0.6 + dice(i + out.length * 60, 1051) * 1.1]
      const [nx, nz] = [x + Math.cos(a) * r, z + Math.sin(a) * r]
      const ny = hill(nx, nz)
      if (ny > WATER - 0.02 && ny < WATER + 0.5 && Math.abs(edgeOf(nx, nz)) < 2.5) spots.push([nx, ny, nz])
    }
    out.push(spots)
  }
  for (let i = 0; i < on.length && out.length < FROGS; i += 7) {
    const near = on.filter((q) => Math.hypot(q.x - on[i].x, q.z - on[i].z) < 2.4).slice(0, 3)
    out.push(near.map((q) => [q.x, WATER + 0.03, q.z]))
  }
  return out
}
const HOP_MS = 420
/** So near one gets before a frog jumps into the river, and so long it stays there. */
const SCARE = { near: 2, ms: 9000 }
function Frogs({ pads }: { pads: Plant[] }) {
  const { mesh, homes, state } = useMemo(() => {
    const homes = seats(pads)
    // The hind legs reach back in a jump. The height of the ground under each frog tells the shader nothing, so its size does
    const mesh = new THREE.InstancedMesh(frogShape(), frogMat, homes.length)
    const c = new THREE.Color()
    homes.forEach((_, i) => mesh.setColorAt(i, c.set(SKIN[i % SKIN.length])))
    mesh.frustumCulled = false
    // Into the water, for each of them: the way out from its bank, straight to where it is deeper
    return { mesh, homes, state: homes.map(() => ({ at: -1e9, x: 0, y: 0, z: 0, tx: 0, tz: 0, ry: 0 })) }
  }, [pads])
  useEffect(() => () => { mesh.geometry.dispose(); mesh.dispose() }, [mesh])
  const croak = useRef(0)
  useFrame(({ camera }) => {
    if (!mesh.parent?.visible) return
    const now = performance.now()
    const clock = serverNow() % 8.64e7
    let caller = -1
    homes.forEach((spots, i) => {
      const s = state[i]
      const every = 9000 + dice(i, 1060) * 14000
      const turn = Math.floor(clock / every + dice(i, 1061))
      const into = ((clock / every + dice(i, 1061)) % 1) * every
      const [a, b] = [spots[turn % spots.length], spots[(turn + 1) % spots.length]]
      const u = Math.max(0, Math.min(1, (into - every + HOP_MS) / HOP_MS))
      let [x, y, z] = [lerp(a[0], b[0], u), lerp(a[1], b[1], u) + Math.sin(u * Math.PI) * 0.45, lerp(a[2], b[2], u)]
      let ry = u > 0 && spots.length > 1 ? Math.atan2(b[0] - a[0], b[2] - a[2]) : dice(i + turn * 31, 1062) * 6.3
      let up = u > 0 ? Math.cos(u * Math.PI) * 0.7 : 0
      let size = 0.2 + dice(i, 1063) * 0.09
      const gone = now - s.at
      if (gone > SCARE.ms) {
        const near = Math.hypot(camera.position.x - x, camera.position.z - z) < 40
        if (near) for (const e of [me, ...ents.values()]) {
          const [dx, dz] = [x - e.pos.x, z - e.pos.z]
          const d = Math.hypot(dx, dz)
          if (d > SCARE.near || Math.abs(e.pos.y - y) > 1.8) continue
          // Away from them, but towards the water
          let best = -1e9
          for (let k = 0; k < 8; k++) {
            const [q, w] = [(k / 8) * Math.PI * 2, 1.5]
            const [nx, nz] = [x + Math.sin(q) * w, z + Math.cos(q) * w]
            const good = Math.min(0.5, WATER - hill(nx, nz)) * 4 + (Math.sin(q) * dx + Math.cos(q) * dz) / (d || 1)
            if (good > best) { best = good; s.tx = nx; s.tz = nz; s.ry = q }
          }
          Object.assign(s, { at: now, x, y, z })
          setTimeout(() => playAt('plop', s.tx, WATER, s.tz, { vol: 0.5, ref: 4, pace: 1.25 }), HOP_MS + 40)
          break
        }
      }
      const t = (now - s.at) / (HOP_MS + 60)
      if (t < 1.25) {
        ;[x, y, z, ry] = [lerp(s.x, s.tx, Math.min(1, t)), lerp(s.y, WATER - 0.1, t) + Math.sin(Math.min(1, t) * Math.PI) * 0.6 - Math.max(0, t - 1) * 1.5, lerp(s.z, s.tz, Math.min(1, t)), s.ry]
        up = Math.cos(Math.min(1, t) * Math.PI) * 0.8
      } else if (now - s.at < SCARE.ms) size = 0
      // It comes back with a small rise, not out of nothing
      else size *= smoothstep(now - s.at, SCARE.ms, SCARE.ms + 500)
      const far = Math.hypot(camera.position.x - x, camera.position.z - z)
      if (size > 0.1 && far < 26 && (caller < 0 || Math.random() < 0.3)) caller = i
      const flying = (u > 0 && u < 1) || t < 1
      const breath = 1 + 0.025 * Math.sin(now / 160 + i)
      o.position.set(x, y, z)
      o.rotation.set(-up, ry, 0, 'YXZ')
      o.scale.set(size * breath, size * breath * (flying ? 0.85 : 1), size * (flying ? 1.35 : 1))
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    // Now and then by day, one after the other by night, and most of all in the rain
    if (now < croak.current) return
    const eager = 0.25 + 0.75 * Math.max(sky.dark, sky.rain)
    croak.current = now + (900 + Math.random() * 4200) / eager
    if (caller < 0 || document.hidden) return
    const e = mesh.instanceMatrix.array
    playAt('frog', e[caller * 16 + 12], e[caller * 16 + 13], e[caller * 16 + 14], { vol: 0.32, ref: 5, pace: 0.8 + dice(caller, 1064) * 0.5 })
  })
  return <primitive object={mesh} />
}
const frogMat = alive(skin(), 'frog', '')

/** Those the net scoop is for: they dart about in ankle deep water and make way for feet. */
const TINY = [
  { n: 48, team: 8, size: [0.09, 0.14], deep: [0.22, 0.6], up: 0.45, shape: minnowShape, mat: MATS.quick, tints: ['#ffffff', '#ffe2a8'], seed: 1070, room: 0.9 },
  { n: 26, team: 2, size: [0.1, 0.16], deep: [0.1, 0.45], up: 0.08, shape: () => shrimpShape('#c08a6a', '#ecd0b4', '#a8604a'), mat: MATS.still, tints: ['#ffffff', '#d8f0ff'], seed: 1080, room: 0.35 },
  { n: 20, team: 1, size: [0.16, 0.26], deep: [-0.12, 0.35], up: 0, shape: () => crabShape('#ffffff', '#f0c890', '#8a5a3a'), mat: MATS.still, tints: ['#b0683a', '#d2492e', '#8f6a44'], seed: 1090, room: 0.5 },
] as const
function Tiny() {
  const lite = useLite()
  const kinds = useMemo(() => TINY.map((k) => {
    const n = lite ? k.n / 2 : k.n
    const homes = banks(Math.ceil(n / k.team), [k.deep[0], k.deep[1]], k.seed)
    const mesh = new THREE.InstancedMesh(k.shape(), k.mat, homes.length * k.team)
    const c = new THREE.Color()
    for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, c.set(k.tints[Math.floor(i / k.team) % k.tints.length]).multiplyScalar(1.15))
    mesh.frustumCulled = false
    // Under the water's surface from above, as in Deep.tsx
    mesh.renderOrder = -1
    return { k, homes, mesh, flee: new Float32Array(mesh.count * 2) }
  }), [lite])
  useEffect(() => () => { for (const { mesh } of kinds) { mesh.geometry.dispose(); mesh.dispose() } }, [kinds])
  const root = useRef<THREE.Group>(null!)
  useFrame(({ camera }, raw) => {
    if (!root.current.parent?.visible) return
    const t = (serverNow() % 8.64e7) / 1000
    const dt = Math.min(raw, 0.1)
    const feet = [me, ...ents.values()].filter((e) => e.pos.y < WATER + 1 && Math.hypot(e.pos.x - camera.position.x, e.pos.z - camera.position.z) < 30)
    for (const { k, homes, mesh, flee } of kinds) {
      for (let i = 0; i < mesh.count; i++) {
        const [hx, , hz] = homes[Math.floor(i / k.team)]
        const own = dice(i, k.seed + 5) * 6.3
        // They rest, and then go a little way in one quick go
        const pace = k.up > 0.3 ? 0.55 : 0.16
        const step = t * pace + own
        const go = Math.floor(step) + smoothstep(step % 1, k.up > 0.3 ? 0.35 : 0.8, 1)
        const at = (g: number): [number, number] => { const [f, q] = [Math.floor(g), g % 1]; const p = (n: number, s: number) => (dice(i * 7 + (n % 997), k.seed + s) - 0.5) * 1.5; return [hx + lerp(p(f, 6), p(f + 1, 6), q), hz + lerp(p(f, 7), p(f + 1, 7), q)] }
        const [x0, z0] = at(go)
        const [x1, z1] = at(Math.floor(step) + 0.999)
        let [fx, fz] = [0, 0]
        for (const e of feet) {
          const [dx, dz] = [x0 - e.pos.x, z0 - e.pos.z]
          const d = Math.hypot(dx, dz)
          if (d < k.room + 0.3) { const push = (k.room + 0.3 - d) / Math.max(0.15, d); fx += dx * push; fz += dz * push }
        }
        const ease = 1 - Math.exp(-(fx || fz ? 7 : 0.7) * dt)
        flee[i * 2] += (fx - flee[i * 2]) * ease
        flee[i * 2 + 1] += (fz - flee[i * 2 + 1]) * ease
        const [x, z] = [x0 + flee[i * 2], z0 + flee[i * 2 + 1]]
        const bed = hill(x, z)
        const size = lerp(k.size[0], k.size[1], dice(i, k.seed + 8))
        // Fish and shrimps that would lie dry stay under the last bit of water
        const y = k.up ? Math.min(WATER - size * 0.3, bed + 0.05 + (WATER - bed) * k.up) : bed
        o.position.set(x, y, z)
        // Crabs go sideways
        o.rotation.set(0, Math.atan2(x1 - x0 || 0.01, z1 - z0) + (k.up ? 0 : Math.PI / 2), 0)
        o.scale.setScalar(k.up && WATER - bed < 0.05 ? 0 : size)
        o.updateMatrix()
        mesh.setMatrixAt(i, o.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  })
  return <group ref={root}>{kinds.map(({ mesh }, i) => <primitive key={i} object={mesh} />)}</group>
}

export function Shallows() {
  const lite = useLite()
  const { plants, seats } = useMemo(() => {
    const r = rafts()
    const some = (p: Plant[]) => (lite ? p.filter((_, i) => i % 2 === 0) : p)
    return {
      seats: r.pads,
      plants: [
        planted(hyacinthShape(false), floatMat, some(r.hyacinth)), planted(hyacinthShape(true), floatMat, some(r.bloom)), planted(lettuceShape(), floatMat, some(r.lettuce)),
        planted(duckweedShape(), floatMat, some(r.weed)), planted(padShape(), floatMat, r.pads), planted(lilyShape(), floatMat, some(r.lilies)),
      ],
    }
  }, [lite])
  useEffect(() => () => { for (const m of plants) { m.geometry.dispose(); m.dispose() } }, [plants])
  const green = useRef<THREE.Group>(null!)
  const life = useRef<THREE.Group>(null!)
  useLook((eye) => {
    const far = Math.max(0, Math.hypot(eye.x + 22, eye.z - 185) - 85)
    const deep = inDeep(eye)
    show(green.current, far < reach(25) && eye.y < WATER + reach(60) && eye.z > 96)
    show(life.current, far < 6 && eye.z > 96 && eye.y < WATER + 12 && !deep)
  })
  useFrame(() => { frogMat.color.setScalar(1.1 - 0.15 * sky.dark) })
  return (
    <>
      <group ref={green}>{plants.map((m, i) => <primitive key={i} object={m} />)}</group>
      <group ref={life}><Frogs pads={seats} /><Tiny /></group>
    </>
  )
}
