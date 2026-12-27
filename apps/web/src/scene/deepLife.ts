import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** The bodies of what lives in the river, see Deep.tsx. All of them are a metre long and look along +z. */
type V3 = [number, number, number]
/** A ring round a body: where it is along it, its half height and half width there, and how high its middle is. */
type Ring = [z: number, tall: number, wide: number, y?: number]
/** What color a body has at `z`, and at `up` from its belly (-1) to its back (1). `n` tells one spot from the next. */
type Paint = (z: number, up: number, n: number) => THREE.Color

const colors = new Map<string, THREE.Color>()
const hex = (c: string) => colors.get(c) ?? colors.set(c, new THREE.Color(c)).get(c)!
const mix = (a: string, b: string, k: number) => hex(a).clone().lerp(hex(b), Math.max(0, Math.min(1, k)))
const step = (x: number, a: number, b: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k) }
/** The same rough number every time. */
const rough = (n: number) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5; return s - Math.floor(s) }

function finish(at: number[], color: number[], index: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
/** One smooth body through these rings, closed at both ends. */
function body(rings: Ring[], paint: Paint, steps: number, round: number): THREE.BufferGeometry {
  const line = (k: 1 | 2 | 3) => new THREE.CatmullRomCurve3(rings.map((r) => new THREE.Vector3(r[0], r[k] ?? 0, 0)), false, 'centripetal')
  const [tall, wide, mid] = [line(1), line(2), line(3)]
  const [at, color, index]: number[][] = [[], [], []]
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const [h, w, m] = [tall.getPoint(t), wide.getPoint(t), mid.getPoint(t)]
    for (let j = 0; j < round; j++) {
      const a = (j / round) * Math.PI * 2
      at.push(Math.cos(a) * Math.max(0, w.y), m.y + Math.sin(a) * Math.max(0, h.y), h.x)
      const c = paint(h.x, Math.sin(a), i * (round + 1) + Math.min(j, (round / 2 - j + round) % round))
      color.push(c.r, c.g, c.b)
      if (i < steps) { const [p, q] = [i * round + j, i * round + ((j + 1) % round)]; index.push(p, p + round, q, q, p + round, q + round) }
    }
  }
  return finish(at, color, index)
}
/** A thin fin between its root and its edge, with rays in it. */
function web(root: V3[], edge: V3[], from: string, to: string): THREE.BufferGeometry {
  const [at, color, index]: number[][] = [[], [], []]
  const n = edge.length
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * (root.length - 1)
    const k = Math.min(root.length - 2, Math.floor(t))
    at.push(...root[k].map((v, d) => v + (root[k + 1][d] - v) * (t - k)), ...edge[i])
    const dark = i % 2 ? 0.78 : 1
    for (const c of [hex(from), hex(to)]) color.push(c.r * dark, c.g * dark, c.b * dark)
    if (i < n - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
  }
  return finish(at, color, index)
}
const both = (f: (k: number) => THREE.BufferGeometry[]) => [-1, 1].flatMap(f)
const dot = (c: string, at: V3, size: V3) => {
  const g = new THREE.SphereGeometry(0.5, 8, 6).scale(...size).translate(...at)
  g.deleteAttribute('uv')
  const { r, g: green, b } = hex(c)
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [r, green, b]).flat(), 3))
  return g
}
/** Eyes with a pale ring and a glint. */
const eyes = (x: number, y: number, z: number, r: number, ring?: string) => both((k) => [
  ...(ring ? [dot(ring, [k * x, y, z], [r * 0.5, r, r])] : []), dot('#07090c', [k * (x + r * 0.12), y, z + r * 0.05], [r * 0.5, r * 0.68, r * 0.68]), dot('#ffffff', [k * (x + r * 0.33), y + r * 0.16, z + r * 0.14], [r * 0.16, r * 0.2, r * 0.2]),
])

/** The fins of a common fish: a forked tail, one on the back, one behind the belly, and two pairs below. */
interface Fins { h: number; from: string; to: string; tail: number; fork: number; back: [z0: number, z1: number, tall: number]; anal: [z0: number, z1: number, tall: number]; root: number; w: number; top: (z: number) => number }
function fins(f: Fins): THREE.BufferGeometry[] {
  const { h, from, to, top } = f
  const line = (z0: number, z1: number, s: number): V3[] => [0, 0.5, 1].map((k) => { const z = z0 + (z1 - z0) * k; return [0, s * top(z) * 0.94, z] })
  const sail = (z0: number, z1: number, tall: number, s: number): V3[] => [0, 1, 2, 3, 4, 5].map((i) => { const k = i / 5; const z = z0 + (z1 - z0) * k; return [0, s * (top(z) + tall * Math.sin(Math.min(1, (1 - k) * 2.6) * 1.57) * (0.45 + 0.55 * k)), z - 0.07 * (1 - k * 0.6)] })
  return [
    web([[0, -f.root, -0.36], [0, 0, -0.35], [0, f.root, -0.36]], [-1, -0.72, -0.42, -0.14, 0.14, 0.42, 0.72, 1].map((y): V3 => [0, y * f.tail, -0.5 + f.fork * (1 - Math.abs(y)) - 0.012 * Math.abs(y)]), from, to),
    web(line(...(f.back.slice(0, 2) as [number, number]), 1), sail(...f.back, 1), from, to),
    web(line(...(f.anal.slice(0, 2) as [number, number]), -1), sail(...f.anal, -1), from, to),
    ...both((k) => [
      web([[k * f.w * 0.92, -h * 0.35, 0.2], [k * f.w * 0.9, -h * 0.55, 0.17]], [0, 1, 2, 3].map((i): V3 => [k * (f.w + 0.05 + 0.02 * i), -h * (0.55 + 0.28 * i), 0.07 + 0.012 * i]), from, to),
      web([[k * f.w * 0.5, -h * 0.86, -0.02], [k * f.w * 0.42, -h * 0.9, -0.05]], [0, 1, 2].map((i): V3 => [k * f.w * (0.7 + 0.1 * i), -h * (1.2 + 0.2 * i), -0.12 + 0.01 * i]), from, to),
    ]),
  ]
}
/** How high a body is at `z`, for where its fins grow. */
const heights = (rings: Ring[]) => (z: number) => {
  const i = Math.max(0, Math.min(rings.length - 2, rings.findIndex((r) => r[0] < z) - 1))
  const [a, b] = [rings[i], rings[i + 1]]
  const k = Math.max(0, Math.min(1, (a[0] - z) / (a[0] - b[0])))
  return a[1] + (b[1] - a[1]) * k
}
const fishRings = (h: number, w: number, root: number): Ring[] => [[0.5, 0.004, 0.004, -0.01], [0.485, h * 0.24, w * 0.34, -0.008], [0.42, h * 0.56, w * 0.72], [0.31, h * 0.86, w * 0.98], [0.15, h, w], [-0.05, h * 0.9, w * 0.86], [-0.22, h * 0.56, w * 0.5], [-0.33, root * 1.05, w * 0.24], [-0.39, root, w * 0.12]]

/** Rows of scales: every other spot a little darker, less so on the belly and none on the head. */
const scales = (c: THREE.Color, z: number, up: number, n: number, k: number) => (z < 0.27 && up > -0.7 ? c.multiplyScalar(1 - k * (n % 2) * step(up, -0.8, 0) - k * 0.4 * rough(n)) : c)

function barb() {
  const [h, w, root] = [0.2, 0.085, 0.06]
  const r = fishRings(h, w, root)
  return mergeGeometries([
    body(r, (z, up) => {
      const bar = Math.max(1 - Math.abs(z - 0.22) / 0.05, 1 - Math.abs(z + 0.02) / 0.055, 1 - Math.abs(z + 0.27) / 0.045)
      return mix('#ffd9a6', '#f2673c', step(up, -0.75, 0.1)).lerp(hex('#c23a26'), step(up, 0.5, 1)).lerp(hex('#231a24'), step(bar, 0.1, 0.6) * step(up, -0.9, -0.3))
    }, 18, 8),
    ...fins({ h, w, root, from: '#7c1f1c', to: '#ff7a4a', tail: 0.17, fork: 0.09, back: [-0.13, 0.09, 0.12], anal: [-0.25, -0.1, 0.09], top: heights(r) }), ...eyes(w * 0.74, 0.03, 0.385, 0.06, '#ffe2a0'),
  ])
}
/** Slim and silver, with blue bars down its sides. */
function trout() {
  const [h, w, root] = [0.115, 0.058, 0.035]
  const r = fishRings(h, w, root)
  return mergeGeometries([
    body(r, (z, up) => mix('#f4fbff', '#a9cbd8', step(up, -0.5, 0.1)).lerp(hex('#3f6f86'), step(up, 0.35, 0.9)).lerp(hex('#1f5f9a'), z < 0.3 ? step(Math.sin(z * 44), 0.1, 0.7) * step(up, -0.35, 0.1) * 0.8 : 0), 20, 8),
    ...fins({ h, w, root, from: '#d98c3a', to: '#ffd58a', tail: 0.12, fork: 0.1, back: [-0.15, 0.0, 0.08], anal: [-0.27, -0.1, 0.07], top: heights(r) }), ...eyes(w * 0.74, 0.02, 0.4, 0.045, '#fff3c0'),
  ])
}
function mahseer(gold: boolean) {
  const [h, w, root] = [0.15, 0.082, 0.05]
  const r = fishRings(h, w, root)
  const [belly, side, back] = gold ? ['#fff0b4', '#eaa92c', '#8a5a16'] : ['#e6c9a0', '#94603c', '#43281a']
  const [from, to] = gold ? ['#c4501c', '#ff9a3c'] : ['#5c2f1e', '#c8743e']
  return mergeGeometries([
    body(r, (z, up, n) => scales(mix(belly, side, step(up, -0.7, -0.1)).lerp(hex(back), step(up, 0.3, 0.95)).lerp(hex(belly), z > 0.44 ? 0.35 : 0), z, up, n, gold ? 0.3 : 0.34), 26, 12),
    ...fins({ h, w, root, from, to, tail: 0.17, fork: 0.11, back: [-0.08, 0.1, 0.12], anal: [-0.25, -0.13, 0.1], top: heights(r) }), ...eyes(w * 0.72, 0.028, 0.4, 0.042, gold ? '#ffd860' : '#e8b070'),
    // Whiskers beside the thick lips
    ...both((k) => [web([[k * 0.03, -0.035, 0.47], [k * 0.034, -0.045, 0.465]], [[k * 0.07, -0.1, 0.43], [k * 0.072, -0.105, 0.43]], back, side)]), dot(gold ? '#ffcf8a' : '#c08a5a', [0, -0.022, 0.482], [0.05, 0.04, 0.045]),
  ])
}
/** Its back is a hump, and one long fin runs from its belly into the point of its tail. */
function featherback() {
  const r: Ring[] = [[0.5, 0.004, 0.004, -0.02], [0.47, 0.035, 0.024, -0.015], [0.38, 0.075, 0.04, 0.005], [0.22, 0.145, 0.05, 0.02], [0.05, 0.155, 0.048, 0.01], [-0.15, 0.11, 0.034, -0.015], [-0.34, 0.055, 0.016, -0.04], [-0.48, 0.012, 0.004, -0.055]]
  const low = (z: number): number => -0.13 + step(z, 0.05, -0.48) * 0.075
  return mergeGeometries([
    body(r, (z, up) => {
      const spot = Math.max(...[-0.3, -0.2, -0.1, 0].map((c, i) => 1 - Math.hypot(z - c, (up * 0.1) - 0.0 - i * 0.004) / 0.034))
      return mix('#f2f6f8', '#b4c2cc', step(up, -0.6, 0.3)).lerp(hex('#5d6c7a'), step(up, 0.55, 1)).lerp(hex('#10141a'), step(spot, 0.05, 0.4))
    }, 34, 12),
    web(Array.from({ length: 9 }, (_, i): V3 => { const z = 0.1 - i * 0.0725; return [0, low(z) + 0.03, z] }), Array.from({ length: 19 }, (_, i): V3 => { const k = i / 18; const z = 0.08 - k * 0.58; return [0, low(z) - 0.085 * Math.sin(Math.min(1, k * 5) * 1.57) + k * 0.03, z - 0.02] }), '#8896a4', '#dfe8ee'),
    web([[0, 0.14, -0.02], [0, 0.125, -0.07]], [[0, 0.24, -0.09], [0, 0.23, -0.11], [0, 0.2, -0.125]], '#8896a4', '#dfe8ee'),
    ...both((k) => [web([[k * 0.04, -0.03, 0.26], [k * 0.04, -0.05, 0.25]], [[k * 0.08, -0.03, 0.12], [k * 0.09, -0.07, 0.12], [k * 0.08, -0.1, 0.15]], '#8896a4', '#dfe8ee')]), ...eyes(0.034, 0.02, 0.405, 0.04, '#ffe9b0'),
  ])
}
/** Long and round like a branch, blotched, with a fin all along its back. */
function snakehead() {
  const r: Ring[] = [[0.5, 0.004, 0.01, 0], [0.48, 0.032, 0.045, 0], [0.4, 0.058, 0.066, 0], [0.28, 0.074, 0.072], [0.05, 0.078, 0.068], [-0.18, 0.066, 0.05], [-0.34, 0.044, 0.024], [-0.4, 0.038, 0.01]]
  const long = (z0: number, z1: number, s: number, tall: number) => web([0, 1, 2, 3].map((i): V3 => { const z = z0 + ((z1 - z0) * i) / 3; return [0, s * heights(r)(z) * 0.92, z] }), Array.from({ length: 13 }, (_, i): V3 => { const k = i / 12; const z = z0 + (z1 - z0) * k; return [0, s * (heights(r)(z) + tall * Math.sin(Math.min(1, k * 6, (1 - k) * 8 + 0.4) * 1.57)), z - 0.025] }), '#3a3a28', '#c98a4a')
  return mergeGeometries([
    body(r, (z, up) => mix('#e8dcae', '#7d7a4c', step(up, -0.7, -0.15)).lerp(hex('#3b3c26'), step(up, 0.25, 0.9)).lerp(hex('#1c1d12'), z < 0.34 ? step(Math.sin(z * 38 + Math.abs(up) * 2.4), 0.25, 0.7) * step(up, -0.6, 0) * 0.85 : 0), 32, 12),
    long(0.22, -0.34, 1, 0.055), long(0.02, -0.34, -1, 0.045), web([[0, -0.036, -0.39], [0, 0.036, -0.39]], [-0.05, -0.062, -0.04, 0, 0.04, 0.062, 0.05].map((y, i): V3 => [0, y, [-0.42, -0.47, -0.495, -0.5, -0.495, -0.47, -0.42][i]]), '#3a3a28', '#c98a4a'),
    ...both((k) => [web([[k * 0.066, -0.01, 0.25], [k * 0.066, -0.035, 0.24]], [[k * 0.12, 0, 0.15], [k * 0.13, -0.03, 0.135], [k * 0.12, -0.065, 0.15]], '#3a3a28', '#e09a50')]), ...eyes(0.046, 0.03, 0.43, 0.03, '#ff9a3c'),
  ])
}
/** A spiny eel: a pointed nose, eye spots along its sides, a seam of fin above and below. */
function eel() {
  const r: Ring[] = [[0.5, 0.002, 0.002, -0.006], [0.46, 0.012, 0.009, -0.002], [0.4, 0.026, 0.02], [0.25, 0.036, 0.027], [-0.05, 0.036, 0.024], [-0.3, 0.025, 0.013], [-0.48, 0.006, 0.003]]
  const seam = (z0: number, s: number) => web(Array.from({ length: 6 }, (_, i): V3 => [0, s * 0.02, z0 + ((-0.49 - z0) * i) / 5]), Array.from({ length: 17 }, (_, i): V3 => { const k = i / 16; return [0, s * (0.05 - 0.02 * k), z0 - 0.02 + (-0.49 - z0) * k] }), '#5c3f22', '#c99a58')
  return mergeGeometries([
    body(r, (z, up) => {
      const spot = 1 - Math.hypot(((z + 0.5) % 0.1) - 0.05, up * 0.035 - 0.008) / 0.026
      return mix('#ecd3a0', '#a87a44', step(up, -0.6, 0.1)).lerp(hex('#5c3f22'), step(up, 0.4, 0.95)).lerp(hex('#1d130a'), step(spot, 0.05, 0.45) * step(-z, -0.36, -0.3))
    }, 44, 8),
    seam(0.1, 1), seam(-0.02, -1), ...both((k) => [web([[k * 0.024, -0.004, 0.3], [k * 0.024, -0.014, 0.295]], [[k * 0.045, 0, 0.26], [k * 0.05, -0.012, 0.255], [k * 0.045, -0.024, 0.262]], '#5c3f22', '#c99a58')]), ...eyes(0.013, 0.012, 0.43, 0.016, '#ffe0a0'),
  ])
}
/** A flat broad head with whiskers, and a mottled body that tapers away. */
function goonch() {
  const r: Ring[] = [[0.5, 0.012, 0.04, -0.03], [0.49, 0.034, 0.1, -0.026], [0.42, 0.058, 0.152, -0.016], [0.28, 0.082, 0.155], [0.12, 0.094, 0.125, 0.008], [-0.08, 0.075, 0.082, 0.012], [-0.26, 0.046, 0.042, 0.014], [-0.38, 0.032, 0.018, 0.014]]
  const c: [string, string] = ['#2e2418', '#9a7a4c']
  return mergeGeometries([
    body(r, (z, up) => mix('#cdb58a', '#7a6242', step(up, -0.5, 0.1)).lerp(hex('#33281a'), Math.max(step(Math.sin(z * 17 + 0.6) + 0.35 * Math.sin(z * 41 + up * 5), 0.35, 0.9), 0) * step(up, -0.3, 0.3) * 0.85), 34, 14),
    web([[0, 0.012 - 0.03, -0.37], [0, 0.044, -0.37]], [[0, -0.15, -0.53], [0, -0.09, -0.48], [0, -0.03, -0.44], [0, 0.05, -0.44], [0, 0.11, -0.48], [0, 0.17, -0.53]], ...c),
    web([[0, 0.1, 0.1], [0, 0.088, 0.0]], [[0, 0.23, 0.02], [0, 0.2, -0.03], [0, 0.14, -0.055]], ...c), web([[0, 0.05, -0.2], [0, 0.044, -0.3]], [[0, 0.1, -0.27], [0, 0.09, -0.31], [0, 0.06, -0.335]], ...c), web([[0, -0.03, -0.16], [0, -0.016, -0.28]], [[0, -0.12, -0.24], [0, -0.09, -0.29], [0, -0.05, -0.31]], ...c),
    ...both((k) => [
      web([[k * 0.13, -0.03, 0.26], [k * 0.11, -0.035, 0.16]], [[k * 0.3, -0.06, 0.16], [k * 0.29, -0.065, 0.1], [k * 0.24, -0.065, 0.06], [k * 0.17, -0.06, 0.05]], ...c), web([[k * 0.07, -0.05, -0.02], [k * 0.06, -0.05, -0.08]], [[k * 0.17, -0.075, -0.09], [k * 0.15, -0.075, -0.13], [k * 0.1, -0.07, -0.14]], ...c),
      // Whiskers
      ...([[0.11, -0.02, 0.45, 0.32, 0.01, 0.37], [0.07, -0.045, 0.47, 0.17, -0.09, 0.52], [0.035, -0.05, 0.47, 0.07, -0.1, 0.5]] as const).map(([x, y, z, a, b, d]) => web([[k * x, y, z], [k * x, y - 0.008, z - 0.012]], [[k * a, b, d], [k * a, b - 0.002, d - 0.003]], '#4a3a26', '#8a6e46')),
    ]), ...eyes(0.08, 0.04, 0.38, 0.026, '#d8b060'),
  ])
}
/** The river dolphin of the Ganges and the Brahmaputra: a long thin beak, tiny eyes, broad flippers and a low hump. */
function dolphin() {
  const r: Ring[] = [[0.5, 0.004, 0.004, -0.03], [0.49, 0.013, 0.012, -0.03], [0.36, 0.016, 0.015, -0.026], [0.325, 0.034, 0.03, -0.016], [0.285, 0.07, 0.056, 0.002], [0.22, 0.088, 0.076, 0.002], [0.08, 0.114, 0.103, 0], [-0.08, 0.1, 0.086, 0.002], [-0.25, 0.055, 0.04, 0.008], [-0.38, 0.026, 0.016, 0.008], [-0.44, 0.012, 0.012, 0.008]]
  const c: [string, string] = ['#76828e', '#99a5b0']
  return mergeGeometries([
    body(r, (z, up) => mix('#ecd5d0', '#9aa6b0', step(up, -0.75, -0.05)).lerp(hex('#6d7a86'), step(up, 0.35, 1)).lerp(hex('#d3bcb6'), z > 0.33 ? 0.55 : 0).lerp(hex('#4a4442'), z > 0.33 && Math.abs(up) < 0.1 ? 0.7 : 0), 40, 14),
    web([[0, 0.1, 0.03], [0, 0.09, -0.06], [0, 0.066, -0.17]], [[0, 0.108, 0.02], [0, 0.128, -0.05], [0, 0.138, -0.1], [0, 0.11, -0.15], [0, 0.07, -0.18]], ...c),
    ...both((k) => [
      web([[k * 0.085, -0.05, 0.2], [k * 0.08, -0.055, 0.1]], [[k * 0.18, -0.1, 0.16], [k * 0.25, -0.125, 0.09], [k * 0.25, -0.125, 0.04], [k * 0.2, -0.11, 0.02], [k * 0.13, -0.085, 0.04]], ...c),
      web([[k * 0.004, 0.008, -0.38], [k * 0.004, 0.008, -0.45]], [[k * 0.07, 0.008, -0.42], [k * 0.15, 0.008, -0.5], [k * 0.14, 0.008, -0.515], [k * 0.07, 0.008, -0.495], [0, 0.008, -0.47]], ...c),
    ]), ...eyes(0.05, 0.006, 0.29, 0.016),
  ])
}
function otter() {
  const r: Ring[] = [[0.5, 0.012, 0.018, 0.0], [0.485, 0.03, 0.036, 0.0], [0.44, 0.046, 0.054, 0.006], [0.38, 0.056, 0.064, 0.012], [0.31, 0.05, 0.056, 0.004], [0.2, 0.066, 0.068], [0.04, 0.078, 0.082, -0.002], [-0.1, 0.066, 0.07], [-0.2, 0.036, 0.04, 0.004], [-0.36, 0.02, 0.024, 0.004], [-0.5, 0.004, 0.005, 0.004]]
  return mergeGeometries([
    body(r, (z, up, n) => mix('#e2cdb0', '#7a5538', step(up, -0.55, -0.1) * (z > 0.1 ? 1 : step(up, -1.4, -0.4))).lerp(hex('#4a3120'), step(up, 0.1, 0.9)).lerp(hex('#e2cdb0'), z > 0.42 ? step(-up, -0.35, 0.3) * 0.8 : 0).multiplyScalar(0.9 + 0.2 * rough(n)), 38, 12),
    dot('#17100d', [0, 0.012, 0.498], [0.034, 0.026, 0.02]),
    ...both((k) => [
      dot('#5a3d28', [k * 0.056, 0.05, 0.355], [0.03, 0.034, 0.018]), dot('#5a3d28', [k * 0.078, -0.05, 0.19], [0.045, 0.045, 0.1]), dot('#3a2618', [k * 0.09, -0.08, 0.14], [0.06, 0.018, 0.08]), dot('#5a3d28', [k * 0.072, -0.04, -0.1], [0.05, 0.055, 0.12]), dot('#3a2618', [k * 0.085, -0.06, -0.19], [0.065, 0.018, 0.1]),
      ...[0, 1, 2].map((i) => web([[k * 0.03, -0.004 - i * 0.006, 0.475], [k * 0.03, -0.007 - i * 0.006, 0.472]], [[k * 0.1, 0.012 - i * 0.018, 0.46], [k * 0.1, 0.0115 - i * 0.018, 0.459]], '#f4ead8', '#f4ead8')),
    ]), ...eyes(0.04, 0.032, 0.445, 0.02),
  ])
}
/** A softshell: flat, leathery, with a long neck and a snout like a snorkel. Its shader rows with whatever is further out than the shell. */
function turtle() {
  const shell: Ring[] = [[0.3, 0.004, 0.02, 0.01], [0.285, 0.022, 0.12, 0.012], [0.2, 0.05, 0.24, 0.02], [0.02, 0.078, 0.31, 0.026], [-0.2, 0.066, 0.285, 0.02], [-0.36, 0.03, 0.18, 0.012], [-0.42, 0.004, 0.04, 0.006]]
  const neck: Ring[] = [[0.58, 0.01, 0.012, 0.05], [0.53, 0.016, 0.017, 0.05], [0.505, 0.036, 0.04, 0.046], [0.45, 0.05, 0.056, 0.044], [0.38, 0.042, 0.046, 0.034], [0.24, 0.044, 0.05, 0.022]]
  const skin = (z: number, up: number, n: number) => mix('#d8d2a0', '#7d8c56', step(up, -0.6, 0)).lerp(hex('#4c5a36'), step(up, 0.3, 1) * 0.7).lerp(hex('#e8c65a'), z > 0.36 && n % 5 === 0 ? 0.6 : 0)
  const c: [string, string] = ['#66743f', '#9aa86a']
  return mergeGeometries([
    // Four dark eyes on the shell, each in a yellow ring, and a pale rim
    body(shell, (z, up, n) => {
      const x = Math.sqrt(Math.max(0, 1 - up * up)) * 0.3
      const eye = Math.min(Math.hypot(x - 0.13, z - 0.06), Math.hypot(x - 0.12, z + 0.17))
      const top = step(up, 0, 0.12)
      return mix('#e6ddb0', '#5f7040', top).lerp(hex('#8a9a58'), top * 0.35 * rough(n)).lerp(hex('#d9b64a'), top * step(-eye, -0.085, -0.066)).lerp(hex('#1f2616'), top * step(-eye, -0.06, -0.045)).lerp(hex('#c8c07a'), Math.abs(up) < 0.1 ? 0.7 : 0)
    }, 30, 24),
    body(neck, skin, 16, 10),
    ...both((k) => [
      web([[k * 0.2, 0.0, 0.24], [k * 0.27, 0.0, 0.1]], [[k * 0.4, 0, 0.34], [k * 0.52, 0, 0.27], [k * 0.55, 0, 0.18], [k * 0.5, 0, 0.1], [k * 0.38, 0, 0.06]], ...c), web([[k * 0.24, 0.0, -0.24], [k * 0.15, 0.0, -0.36]], [[k * 0.4, 0, -0.32], [k * 0.44, 0, -0.42], [k * 0.38, 0, -0.5], [k * 0.28, 0, -0.5], [k * 0.18, 0, -0.42]], ...c),
    ]), web([[-0.02, 0.005, -0.4], [0.02, 0.005, -0.4]], [[-0.004, 0.005, -0.49], [0.004, 0.005, -0.49]], ...c), ...eyes(0.045, 0.062, 0.492, 0.026, '#f0d060'),
  ])
}
export const BODIES = { barb, trout, featherback, mahseer: () => mahseer(false), golden: () => mahseer(true), snakehead, eel, goonch, turtle, otter, dolphin }
