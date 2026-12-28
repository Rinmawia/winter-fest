import { useFrame } from '@react-three/fiber'
import { SCHOOL, WATER, dice, hill, schoolAt } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { playAt } from '../lib/audio.ts'
import { reach } from '../lib/farSight.ts'
import { serverNow } from '../lib/runtime.ts'
import { sky } from '../lib/sky.ts'
import { shoal } from '../lib/wild.ts'
import { show, useLook } from './Areas.tsx'
import { MATS } from './Deep.tsx'
import { BODIES } from './deepLife.ts'
import { useLite } from './prims.tsx'

/**
 * The school of big fish that goes round the river, see shared/school.ts. They swim close under the surface, where the
 * water is clearer (waterMat in River.tsx), so that one sees them from the bank and the bridge. Rings on the water and
 * a jump now and then tell from further off where they are.
 */
const TEAM = [
  { shape: BODIES.golden, mat: MATS.calm, n: 4, size: [1.3, 1.6], from: 0.6, to: 1.9 },
  { shape: BODIES.mahseer, mat: MATS.calm, n: 9, size: [0.85, 1.15], from: 0.9, to: 2.7 },
  { shape: BODIES.featherback, mat: MATS.calm, n: 6, size: [0.6, 0.8], from: 1.2, to: 3 },
  { shape: BODIES.barb, mat: MATS.quick, n: 20, size: [0.24, 0.36], from: 0.3, to: 3.2 },
] as const
const RINGS = 7
const JUMP_S = 1
const o = new THREE.Object3D()
const c = new THREE.Color()
type XYZ = { x: number; y: number; z: number }

/** Where one of them is: round the middle at its own distance, the ones behind a little later than those ahead. */
function whereIs(kind: number, i: number, ms: number, out: XYZ): XYZ {
  const k = TEAM[kind]
  const d = (n: number) => dice(i + kind * 40, 1100 + n)
  const mid = schoolAt(ms - d(1) * 900)
  const r = k.from + (k.to - k.from) * d(2)
  const a = (ms / 1000) * (0.75 / (0.7 + r * 0.45)) + d(3) * 6.3
  const wide = r * (1 + 0.14 * Math.sin(ms / 2900 + d(4) * 6))
  out.x = mid.x + Math.cos(a) * wide
  out.z = mid.z + Math.sin(a) * wide
  out.y = WATER - 0.2 - k.size[1] * 0.16 - d(5) * 0.45 - 0.08 * Math.sin(ms / 1700 + d(6) * 6)
  return out
}
/** Every few seconds one of the bigger ones jumps, the same one for everybody. */
const jumpAt = (ms: number) => {
  const n = Math.floor(ms / 7000)
  const t = (ms % 7000) / 1000 - dice(n % 5000, 1120) * 5
  return { n, kind: dice(n % 5000, 1121) < 0.3 ? 0 : 1, who: dice(n % 5000, 1122), u: t / JUMP_S }
}
export function Shoal() {
  const lite = useLite()
  const herds = useMemo(() => TEAM.map((k, kind) => {
    const n = lite && k.n > 10 ? k.n / 2 : k.n
    const m = new THREE.InstancedMesh(k.shape(), k.mat, n)
    for (let i = 0; i < n; i++) m.setColorAt(i, c.setScalar(1.9 + dice(i + kind * 40, 1110) * 0.6))
    m.frustumCulled = false
    return { k, kind, n, m }
  }), [lite])
  const rings = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.RingGeometry(0.92, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), RINGS)
    for (let i = 0; i < RINGS; i++) m.setColorAt(i, c.setScalar(0))
    m.frustumCulled = false
    m.renderOrder = 2
    return m
  }, [])
  useEffect(() => () => { for (const { m } of herds) { m.geometry.dispose(); m.dispose() } }, [herds])
  useEffect(() => () => { rings.geometry.dispose(); rings.material.dispose(); rings.dispose(); shoal.value.z = 0 }, [rings])
  const root = useRef<THREE.Group>(null!)
  useLook((eye) => {
    const mid = schoolAt(serverNow())
    show(root.current, eye.z > 96 && eye.y < WATER + reach(16) && Math.hypot(eye.x - mid.x, eye.z - mid.z) < reach(75))
  })
  const splash = useRef({ n: -1, x: 0, z: 0, at: -1e9 })
  useFrame(({ camera }) => {
    if (!root.current.visible) { shoal.value.z = 0; return }
    const ms = serverNow()
    const mid = schoolAt(ms)
    shoal.value.set(mid.x, mid.z, SCHOOL.r)
    const j = jumpAt(ms)
    const [p, q] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]
    for (const { k, kind, n, m } of herds) {
      const leaps = kind === j.kind && j.u > 0 && j.u < 1 ? Math.floor(j.who * n) : -1
      for (let i = 0; i < n; i++) {
        whereIs(kind, i, ms, p)
        whereIs(kind, i, ms + 200, q)
        const size = k.size[0] + (k.size[1] - k.size[0]) * dice(i + kind * 40, 1111)
        let nose = 0
        if (i === leaps) {
          p.y += Math.sin(j.u * Math.PI) * 1.25
          nose = -Math.cos(j.u * Math.PI) * 0.95
          if (j.u > 0.9 && splash.current.n !== j.n) {
            splash.current = { n: j.n, x: p.x, z: p.z, at: ms }
            if (Math.hypot(p.x - camera.position.x, p.z - camera.position.z) < 40) playAt('plop', p.x, WATER, p.z, { vol: 0.6, ref: 7, pace: 0.8 })
          }
        }
        // The bed comes up towards the sides
        else p.y = Math.max(p.y, Math.min(WATER - 0.12, hill(p.x, p.z) + size * 0.2))
        o.position.set(p.x, p.y, p.z)
        o.rotation.set(nose, Math.atan2(q.x - p.x, q.z - p.z), 0, 'YXZ')
        o.scale.setScalar(size)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
      }
      m.instanceMatrix.needsUpdate = true
    }
    // Rings go out where one of them touches the surface, and a big one where one fell back in
    const light = 0.16 + 0.34 * sky.day
    for (let i = 0; i < RINGS; i++) {
      const s = splash.current
      const big = i === 0
      const every = 2600 + i * 310
      const age = big ? (ms - s.at) / 1600 : (ms % every) / every
      const turn = Math.floor(ms / every) % 4000
      const a = dice(turn, 1130 + i) * 6.3
      const r = Math.sqrt(dice(turn, 1140 + i)) * 2.8
      o.position.set(big ? s.x : mid.x + Math.cos(a) * r, WATER + 0.03, big ? s.z : mid.z + Math.sin(a) * r)
      o.rotation.set(0, 0, 0)
      o.scale.setScalar(age >= 1 || age < 0 ? 0 : 0.08 + age * (big ? 1.9 : 0.75))
      o.updateMatrix()
      rings.setMatrixAt(i, o.matrix)
      rings.setColorAt(i, c.setScalar(Math.max(0, 1 - age) * light * (big ? 1.5 : 1)))
    }
    rings.instanceMatrix.needsUpdate = true
    rings.instanceColor!.needsUpdate = true
  })
  return <group ref={root}>{herds.map(({ m, kind }) => <primitive key={kind} object={m} />)}<primitive object={rings} /></group>
}
