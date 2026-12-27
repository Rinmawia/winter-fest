import { BUILD, GROWS, MATERIALS, type Material, SHELTER, type Shelter, TENTS, TLANG, dice, hill, isBuilt, wearDay } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { farSight, reach } from '../lib/farSight.ts'
import { useStore } from '../lib/store.ts'
import { show, useLook } from './Areas.tsx'
import { Kit } from './kit.ts'
import { bakedMat } from './prims.tsx'

/**
 * Shelters built by hand, at every step and on each of their seven days, and the bamboo, leaves and vines they are made
 * of where those grow. The rules are in shared/shelter.ts. Each look is one shape, made when it is first seen.
 */
type V3 = [number, number, number]
const { lerp } = THREE.MathUtils
const shapes = new Map<string, THREE.BufferGeometry>()
const once = (key: string, make: (kit: Kit) => void) => {
  let g = shapes.get(key)
  if (!g) { const kit = new Kit(); make(kit); shapes.set(key, (g = kit.done())) }
  return g
}
const mix = (list: readonly string[], t: number) => {
  const at = Math.max(0, Math.min(0.999, t)) * (list.length - 1)
  const i = Math.floor(at)
  return `#${new THREE.Color(list[i]).lerp(new THREE.Color(list[i + 1]), at - i).getHexString()}`
}
/** From freshly cut to old and dry. */
const CANE = ['#7f9f45', '#a9a552', '#c0a45c', '#a48b5c', '#7f7362']
const LEAF = ['#3f8a35', '#5f9238', '#94943f', '#a8803c', '#8a6236', '#63492f']
const VINE = ['#4f7a30', '#7d7a3c', '#7a6040', '#5e4c3a']

/** A bamboo pole with its joints. */
function cane(kit: Kit, a: V3, b: V3, thick: number, old: number, k = 0) {
  kit.bar(a, b, thick, mix(CANE, old + (dice(k, 460) - 0.5) * 0.14), 0, true)
  const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const n = Math.max(1, Math.round(long / 0.42))
  for (let i = 1; i < n; i++) {
    const at = (t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
    kit.bar(at((i - 0.03 / long) / n), at((i + 0.03 / long) / n), thick * 1.22, mix(CANE, old + 0.22), 0, true)
  }
}
/** One broad leaf from its stem to its tip, folded a little along the middle. `side` is half its width, across it. */
function leaf(kit: Kit, stem: V3, tip: V3, side: V3, lift: V3, c: string) {
  const at = (t: number, s: number, up: number): V3 => [0, 1, 2].map((i) => lerp(stem[i], tip[i], t) + side[i] * s + lift[i] * up) as V3
  const mid = [at(0, 0, 0), at(0.35, 0, 1), at(0.75, 0, 0.8), at(1, 0, 0)]
  const pos: number[] = []
  for (const s of [-1, 1]) {
    const [p, q] = [at(0.3, s, 0.2), at(0.72, s * 0.8, 0.1)]
    const faces: V3[][] = [[mid[0], p, mid[1]], [mid[1], p, q], [mid[1], q, mid[2]], [mid[2], q, mid[3]]]
    for (const f of faces) for (const v of s > 0 ? f : [...f].reverse()) pos.push(...v)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  kit.add(g, new THREE.Matrix4(), c)
  g.dispose()
}
/** Vine wound round a joint, with an end that hangs down. */
function lash(kit: Kit, at: V3, size: number, old: number, hang: number) {
  const c = mix(VINE, old)
  for (let i = 0; i < 3; i++) kit.put('ring', [size, 0.035, size], [at[0], at[1] + (i - 1) * 0.035, at[2]], c, 0, { rx: (i - 1) * 0.5, rz: (i - 1) * 0.6 })
  if (hang) kit.line([at, [at[0] + 0.05, at[1] - hang * 0.5, at[2] + 0.05], [at[0] + 0.02, at[1] - hang, at[2] + 0.07]], 0.02, c, 0)
}

const { w: W, l: L, h: H } = TENTS[SHELTER.size]
/** What lies ready before the shelter, for the step it is at. */
function ready(kit: Kit, put: Shelter['put']) {
  const z = L + 0.75
  for (let i = 0; i < (put.bamboo ?? 0); i++) cane(kit, [-0.95, 0.06 + Math.floor(i / 4) * 0.09, z + (i % 4) * 0.12], [0.75, 0.06 + Math.floor(i / 4) * 0.09, z + (i % 4) * 0.12 + 0.05], 0.085, 0.05, i)
  for (let i = 0; i < (put.leaves ?? 0); i++) { const a = dice(i, 461) * 1.2 - 0.6; leaf(kit, [1.05, 0.04 + i * 0.022, z - 0.1], [1.05 + Math.sin(a) * 0.7, 0.05 + i * 0.022, z - 0.1 + Math.cos(a) * 0.7], [0.17, 0, 0], [0, 0.04, 0], mix(LEAF, dice(i, 462) * 0.15)) }
  for (let i = 0; i < (put.vine ?? 0); i++) kit.put('ring', [0.34 - i * 0.03, 0.05, 0.34 - i * 0.03], [-1.25, 0.05 + i * 0.05, z + 0.1], mix(VINE, 0.1 + i * 0.1))
}
/**
 * A shelter with `step` steps done. `day` runs from 0 to 6: the leaves go from green to brown, tear off and lie around,
 * the ridge sags, the vines come loose, and on its last days poles are broken or gone.
 */
function build(kit: Kit, step: number, day: number) {
  const old = day / (SHELTER.days - 1)
  if (!step) {
    // Marked out with pegs and a vine
    const at = ([[-W, -L], [W, -L], [W, L], [-W, L]] as const).map(([x, z]): V3 => [x, 0.24, z])
    for (const [x, , z] of at) cane(kit, [x, -0.1, z], [x, 0.36, z], 0.055, 0.1)
    kit.line(at, 0.02, mix(VINE, 0.1), 0, true)
    return
  }
  // It leans over, and the ridge sinks in the middle
  const lean = old * old * 0.2
  const top = (z: number): V3 => [lean * (0.7 + 0.3 * (z / L)), H - 0.1 - old * 0.1 - old * old * 0.2 * (1 - (z / L) ** 2), z]
  const foot = (k: number, z: number): V3 => [k * (W - 0.04), 0, z]
  /** A place on the slope, `u` from the ridge down to the ground and `out` off it. */
  const slope = (k: number, u: number, z: number, out = 0): V3 => {
    const [t, f] = [top(z), foot(k, z)]
    const sag = Math.sin(u * Math.PI) * old * 0.1
    return [lerp(t[0], f[0], u) + k * (out - sag) * 0.8, lerp(t[1], f[1], u) + (out - sag) * 0.6, z]
  }
  // Two crossed pairs, their ends past the ridge
  for (const z of [-L + 0.06, L - 0.06]) for (const k of [-1, 1]) {
    const [t, f] = [top(z), foot(k, z)]
    cane(kit, [f[0], -0.12, z + k * 0.04], [t[0] - (f[0] - t[0]) * 0.16, t[1] + t[1] * 0.16, z + k * 0.04], 0.1, old * 0.95, z > 0 ? k + 3 : k + 8)
  }
  const ridge = [-L - 0.18, -L * 0.4, L * 0.4, L + 0.28].map(top)
  for (let i = 1; i < ridge.length; i++) cane(kit, ridge[i - 1], ridge[i], 0.09, old * 0.95, 20 + i)
  if (step > 1) for (const z of [-L + 0.06, L - 0.06]) { lash(kit, top(z), 0.24, old, 0.22 + old * 0.5); if (day < 5 || z < 0) for (const k of [-1, 1]) lash(kit, [lerp(foot(k, z)[0], top(z)[0], 0.09), 0.14, z + k * 0.04], 0.17, old, 0) }
  if (step > 2) {
    for (const k of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const z = -L + 0.35 + (i * (L * 2 - 0.7)) / 3
        const j = i + (k > 0 ? 4 : 0)
        // One snaps on the sixth day, and one more on the last
        const broken = (day > 4 && j === 6) || (day > 5 && j === 1)
        if (broken) { cane(kit, slope(k, 0, z), slope(k, 0.42, z), 0.065, old, 30 + j); cane(kit, [k * (W + 0.25), 0.03, z - 0.3], [k * (W + 0.1), 0.5, z + 0.1], 0.065, old, 40 + j) }
        else cane(kit, slope(k, -0.06, z), slope(k, 1.02, z), 0.065, old, 30 + j)
      }
      for (const [i, u] of [0.34, 0.7].entries()) {
        // The lower one hangs from one end by the fifth day
        const loose = day > 3 && i === 1 && k > 0
        const [a, b] = [slope(k, u, -L - 0.04, 0.05), slope(k, u, L + 0.04, 0.05)]
        if (loose) b[1] = 0.05
        cane(kit, a, b, 0.055, old, 50 + i + k)
        if (day < 5) for (const z of [-L + 0.35, L - 0.35]) if (!loose || z < 0) lash(kit, slope(k, u, z, 0.03), 0.13, old, day > 2 ? 0.25 : 0)
      }
    }
  }
  if (step > 3) {
    // Rows from the ground up, each over the one below
    const rows = 5
    const across = 8
    for (const k of [-1, 1]) for (let r = 0; r < rows; r++) for (let i = 0; i < across; i++) {
      const id = r * across + i + (k > 0 ? 100 : 0)
      const gone = dice(id, 463) < old * 0.5
      const c = mix(LEAF, old * 0.95 + (dice(id, 464) - 0.4) * 0.22)
      const z = -L - 0.02 + ((i + 0.5 + (r % 2 ? 0.25 : -0.1)) * (L * 2 + 0.1)) / across
      if (gone) {
        // Some of them lie on the ground beside it
        if (dice(id, 465) < 0.55) {
          const [x, y] = [k * (W + 0.12 + dice(id, 466) * 0.75), dice(id, 467) * 6.3]
          leaf(kit, [x, 0.03, z], [x + Math.cos(y) * 0.5, 0.035, z + Math.sin(y) * 0.5], [Math.sin(y) * -0.13, 0, Math.cos(y) * 0.13], [0, 0.05, 0], mix(LEAF, old + 0.12))
        }
        continue
      }
      const u1 = 1.03 - (r * 0.98) / rows
      const u0 = Math.max(-0.02, u1 - 0.36)
      const [a, b] = [slope(k, u0, z, 0.075 + r * 0.004), slope(k, u1, z, 0.1 + r * 0.012)]
      // Dry ones curl up, hang askew and get narrow
      const slip = (dice(id, 468) - 0.5) * old * 0.5
      b[2] += slip
      b[1] = Math.max(0.02, b[1] - old * dice(id, 469) * 0.08)
      leaf(kit, a, b, [0, 0, 0.235 * (1 - old * 0.32 * dice(id, 470))], [k * 0.05, 0.05 + old * 0.05, 0], c)
    }
    // The back is closed with hanging leaves
    for (let i = 0; i < 7; i++) {
      if (dice(i, 471) < old * 0.6) continue
      const x = -W * 0.78 + (i * W * 1.56) / 6
      const y = (1 - Math.abs(x) / W) * (H - 0.2) + 0.12
      leaf(kit, [x + lean * (y / H), y, -L - 0.02], [x + (dice(i, 472) - 0.5) * old * 0.4, 0.03, -L - 0.1], [0.24 * (1 - old * 0.3), 0, 0], [0, 0, -0.05], mix(LEAF, old * 0.95 + (dice(i, 473) - 0.4) * 0.2))
    }
    // Over the ridge itself
    for (let i = 0; i < 7; i++) {
      if (dice(i, 474) < old * 0.6) continue
      const z = -L + 0.1 + (i * (L * 2 - 0.2)) / 6
      const t = top(z)
      for (const k of [-1, 1]) leaf(kit, [t[0], t[1] + 0.1, z], slope(k, 0.3, z, 0.13), [0, 0, 0.23], [k * 0.03, 0.05, 0], mix(LEAF, old * 0.95 + (dice(i, 475) - 0.3) * 0.2))
    }
  }
  if (step > 4) {
    for (let i = 0; i < 9; i++) { if (day > 4 && i === 7) continue; const x = -W + 0.24 + (i * (W * 2 - 0.48)) / 8; cane(kit, [x, 0.06, -L + 0.12], [x, 0.06 - (day > 3 && i % 3 === 0 ? 0.03 : 0), L - 0.08], 0.085, old * 0.9, 60 + i) }
    for (let i = 0; i < 26; i++) {
      if (dice(i, 476) < old * 0.45) continue
      const [x, z] = [(i % 2 ? 1 : -1) * (0.2 + dice(i, 477) * 0.55), -L + 0.2 + (Math.floor(i / 2) * (L * 2 - 0.75)) / 12]
      const a = (dice(i, 478) - 0.5) * 1.4
      leaf(kit, [x, 0.12, z], [x + Math.sin(a) * 0.55, 0.125, z + Math.cos(a) * 0.55], [0.17 * Math.cos(a), 0, -0.17 * Math.sin(a)], [0, 0.03, 0], mix(LEAF, 0.12 + old * 0.8 + (dice(i, 479) - 0.5) * 0.2))
    }
  }
}
/** How a shelter looks now. */
export function shelterShape(s: Shelter, now: number) {
  const day = wearDay(s, now)
  return once(`shelter${s.step}:${day}:${MATERIALS.map((m) => s.put[m] ?? 0)}`, (kit) => { build(kit, s.step, day); if (!isBuilt(s)) ready(kit, s.put) })
}
/** How high its top is, for what stands over it. */
export const shelterTop = (s: Shelter) => (s.step ? H + 0.15 : 0.5)
/** Said with a finished one, for each of its days. */
export const WEAR = ['Fresh and green.', 'The leaves begin to fade.', 'The leaves turn yellow.', 'The roof is drying out, and the first leaves fall.', 'The vines come loose, and the roof has holes.', 'Brown and leaning. A pole has snapped.', 'It hardly holds together any more.'] as const
export const stepName = (s: Shelter) => BUILD[s.step]?.name ?? ''

// ---- Where they grow ----

/** A clump of bamboo, or what is left of it for a while after somebody cut there. */
const clump = (cut: boolean) => once(`clump${cut}`, (kit) => {
  for (let i = 0; i < 11; i++) {
    const [a, r] = [i * 2.4, 0.08 + 0.055 * i]
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
    const h = cut && i % 3 ? 0.3 + dice(i, 480) * 0.25 : 2.8 + dice(i, 481) * 1.7
    const out = 0.1 + dice(i, 482) * 0.16
    const at = (t: number): V3 => [x + Math.cos(a) * out * h * t * t, h * t - 0.2 * (1 - t), z + Math.sin(a) * out * h * t * t]
    const tall = h > 1
    for (let j = 0; j < (tall ? 3 : 1); j++) cane(kit, at(j / (tall ? 3 : 1)), at((j + 1) / (tall ? 3 : 1)), 0.085 - j * 0.02, dice(i, 483) * 0.3, i * 5 + j)
    if (!tall) { kit.put('cyl', [0.07, 0.02, 0.07], [at(1)[0], h + 0.01, at(1)[2]], '#e6dcae'); continue }
    for (let j = 0; j < 11; j++) {
      const p = at(0.42 + (j / 11) * 0.6)
      const b = j * 2.1 + i
      const [far, down] = [0.45 + dice(i * 20 + j, 484) * 0.35, 0.12 + dice(i * 20 + j, 485) * 0.25]
      leaf(kit, p, [p[0] + Math.cos(b) * far, p[1] - down, p[2] + Math.sin(b) * far], [-Math.sin(b) * 0.055, 0, Math.cos(b) * 0.055], [0, 0.06, 0], ['#5d8f34', '#79a63f', '#4b7c2f'][j % 3])
    }
  }
})
/** A plant with broad leaves, like a wild banana. */
const broad = (cut: boolean) => once(`broad${cut}`, (kit) => {
  kit.bar([0, -0.3, 0], [0.04, 0.95, 0.02], 0.2, '#8a9a4a', 0, true)
  kit.bar([0.04, 0.9, 0.02], [0.05, 1.3, 0.03], 0.14, '#7ba043', 0, true)
  for (let i = 0; i < (cut ? 3 : 10); i++) {
    const a = i * 2.4
    const up = cut ? 0.75 : 0.25 + (i / 10) * 0.75
    const p: V3 = [0.05, 1.1 + up * 0.3, 0.03]
    const [far, y] = [1.25 - up * 0.45, 0.1 + up * 1.05]
    const bend: V3 = [p[0] + Math.cos(a) * far * 0.45, p[1] + y * 0.75, p[2] + Math.sin(a) * far * 0.45]
    const tip: V3 = [p[0] + Math.cos(a) * far * 1.15, p[1] + y * 0.45, p[2] + Math.sin(a) * far * 1.15]
    const c = ['#3f8a35', '#4f9a3a', '#5fa53f'][i % 3]
    kit.bar(p, bend, 0.035, '#a5bf62', 0, true)
    leaf(kit, [lerp(p[0], bend[0], 0.35), lerp(p[1], bend[1], 0.35), lerp(p[2], bend[2], 0.35)], tip, [-Math.sin(a) * 0.23, 0, Math.cos(a) * 0.23], [0, 0.3, 0], c)
  }
})
/** Vines wound round the trunk of a tree and hanging from it. */
const vines = () => once('vines', (kit) => {
  const wind: V3[] = Array.from({ length: 19 }, (_, i) => { const a = i * 0.75; const r = 0.2 - i * 0.003; return [Math.cos(a) * r, i * 0.13, Math.sin(a) * r] })
  kit.line(wind, 0.045, '#4f7a30', 0)
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05
    const [r, y, long] = [0.24 + dice(i, 486) * 0.2, 2 + dice(i, 487) * 0.5, 0.8 + dice(i, 488) * 0.7]
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
    kit.line([[x * 0.4, y + 0.15, z * 0.4], [x, y, z], [x * 1.1, y - long * 0.5, z * 1.05], [x * 1.05, y - long, z * 1.15]], 0.028, '#5d8a38', 0)
    for (let j = 0; j < 4; j++) { const b = a + j * 1.8; const q = y - (j * long) / 4; leaf(kit, [x, q, z], [x + Math.cos(b) * 0.17, q - 0.1, z + Math.sin(b) * 0.17], [-Math.sin(b) * 0.06, 0, Math.cos(b) * 0.06], [0, 0.03, 0], j % 2 ? '#6fa044' : '#4f8a35') }
  }
})
const PLANTS: Record<Material, (cut: boolean) => THREE.BufferGeometry> = { bamboo: clump, leaves: broad, vine: vines }
/** All of them near you, one draw for each kind and one for what was cut. */
export function Growing() {
  const cut = useStore((s) => s.cut)
  const all = useMemo(() => MATERIALS.flatMap((kind) => (kind === 'vine' ? [false] : [false, true]).map((gone) => {
    const m = new THREE.InstancedMesh(PLANTS[kind](gone), bakedMat, GROWS.filter((g) => g.kind === kind).length)
    m.frustumCulled = false
    m.castShadow = kind !== 'vine'
    m.count = 0
    return { kind, gone, m }
  })), [])
  useEffect(() => () => all.forEach(({ m }) => m.dispose()), [all])
  const seen = useRef('')
  useLook((eye) => {
    const near = eye.z < TLANG.z0 - 20 && !farSight() ? [] : GROWS.flatMap((g, i) => (Math.hypot(g.x - eye.x, g.z - eye.z) < reach(g.kind === 'vine' ? 34 : 70) ? [i] : []))
    const key = `${near.join()}|${cut.join()}`
    if (key === seen.current) return
    seen.current = key
    const o = new THREE.Object3D()
    for (const { kind, gone, m } of all) {
      const list = near.filter((i) => GROWS[i].kind === kind && cut.includes(i) === gone)
      list.forEach((i, n) => {
        const g = GROWS[i]
        o.position.set(g.x, hill(g.x, g.z) - (kind === 'vine' ? 0 : 0.1), g.z)
        o.rotation.y = g.ry
        o.scale.setScalar(kind === 'vine' ? 1 : 0.85 + dice(i, 489) * 0.35)
        o.updateMatrix()
        m.setMatrixAt(n, o.matrix)
      })
      m.count = list.length
      m.instanceMatrix.needsUpdate = true
      show(m, list.length > 0)
    }
  })
  return <>{all.map(({ kind, gone, m }) => <primitive key={`${kind}${gone}`} object={m} />)}</>
}
