import { CRAFTS, RIVER, SWIM_Y, WATER, isFloaty } from '@winter-fest/shared'
import * as THREE from 'three'
import { GFX } from './gfx.ts'
import { craftNow } from './river.ts'
import { type Ent, ents, me, serverNow } from './runtime.ts'
import { get } from './store.ts'

/**
 * Waves on the river round whoever swims or wades, and behind boats, kayaks and floaties (Rin, 2026-12-28). A small
 * square of water ahead of the camera is worked out as a grid: every body presses its shape into it and lets go of the
 * water where it was, and from there the waves run on by themselves. So a swimmer has a bow wave, a boat a wake that
 * spreads behind it, and two of them cross. Everybody works it out alone, as nothing depends on it. The
 * water in River.tsx and its mirror in Real.tsx read it as a picture.
 */
const SIZE = 38
const GRID = { lite: 112, full: 176 }
const HZ = 40
/** Metres a second. Whoever is quicker pulls a wake in the shape of a V. */
const SPEED = 1.7
/** What the picture can hold, up and down: the slope, and the height in metres. */
const SLOPE = 0.5
const HIGH = 0.16

let n = 0
let cell = 1
let high = new Float32Array(0)
let fast = new Float32Array(0)
let edge = new Float32Array(0)
let spare = new Float32Array(0)
let pic = new Uint8Array(0)
/** The grid's first corner, in cells of the world. */
const at = { i: 0, k: 0 }
let left = 0
/** The highest wave there is, to rest when the river does. */
let calm = true

const blank = () => new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1)
/** The picture, and where it lies: its middle, one over its size, and 0 while there are no waves. */
export const waves = { map: { value: blank() as THREE.DataTexture }, at: { value: new THREE.Vector4() } }
/** `ripples(p)`: the slope there along x and z, and the height. */
export const WAVES_GLSL = `
      uniform sampler2D tWaves; uniform vec4 wavesAt;
      vec3 ripples(vec2 p) {
        vec2 q = (p - wavesAt.xy) * wavesAt.z, e = smoothstep(.5, .4, abs(q));
        return wavesAt.w > 0. ? (texture2D(tWaves, q + .5).xyz - 128. / 255.) * 2. * e.x * e.y * vec3(${SLOPE.toFixed(2)}, ${SLOPE.toFixed(2)}, ${HIGH.toFixed(2)}) : vec3(0.);
      }`

function setUp(size: number) {
  n = size
  cell = SIZE / n
  ;[high, fast, spare, edge] = [0, 1, 2, 3].map(() => new Float32Array(n * n))
  // Out at the sides they run out and do not come back
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) edge[k * n + i] = 0.984 - 0.12 * Math.max(0, 1 - Math.min(i, k, n - 1 - i, n - 1 - k) / 9)
  pic = new Uint8Array(n * n * 4).fill(128)
  waves.map.value.dispose()
  const t = new THREE.DataTexture(pic, n, n)
  t.magFilter = t.minFilter = THREE.LinearFilter
  waves.map.value = t
  bodies.clear()
  calm = true
}
/** The grid goes along with the camera, and the waves stay where they are. */
function follow(x: number, z: number) {
  const [i, k] = [Math.round(x / cell - n / 2), Math.round(z / cell - n / 2)]
  const [di, dk] = [i - at.i, k - at.k]
  if (Math.abs(di) < 8 && Math.abs(dk) < 8) return
  at.i = i
  at.k = k
  if (calm) return
  for (const a of [high, fast]) {
    spare.fill(0)
    for (let r = Math.max(0, -dk); r < Math.min(n, n - dk); r++) {
      const from = Math.max(0, di)
      const to = Math.min(n, n + di)
      if (from < to) spare.set(a.subarray((r + dk) * n + from, (r + dk) * n + to), r * n + from - di)
    }
    a.set(spare)
  }
}
/** Presses a round, soft shape into the water. */
function press(x: number, z: number, r: number, by: number) {
  const [cx, cz, R] = [x / cell - at.i, z / cell - at.k, Math.max(r / cell, 1.3)]
  for (let k = Math.max(1, Math.ceil(cz - R)); k <= Math.min(n - 2, cz + R); k++) for (let i = Math.max(1, Math.ceil(cx - R)); i <= Math.min(n - 2, cx + R); i++) {
    const d = 1 - ((i - cx) ** 2 + (k - cz) ** 2) / (R * R)
    if (d > 0) high[k * n + i] -= by * d * d
  }
}
/** A body in the water: where it was last, and how deep it pressed. */
interface Body { x: number; z: number; ry: number; by: number; seen: number; beat: number }
const bodies = new Map<string, Body>()
let turn = 0
function body(id: string, x: number, z: number, ry: number, deep: number, bob: number, r: number, long: number, strokes: number, now: number) {
  let b = bodies.get(id)
  if (b && Math.hypot(b.x - x, b.z - z) > 1.5) { bodies.delete(id); b = undefined }
  if (!b) bodies.set(id, (b = { x, z, ry, by: 0, seen: turn, beat: 0 }))
  b.seen = turn
  const by = b.by + (deep - b.by) * 0.12 + (bob ? bob * Math.cos(now / 260 + x) * 0.15 : 0)
  if (Math.hypot(b.x - x, b.z - z) < 1e-4 && Math.abs(by - b.by) < 1e-5) return
  const reach = Math.max(0, long / 2 - r)
  const parts = Math.max(1, Math.ceil((reach * 2) / (r * 0.8)) + 1)
  for (let p = 0; p < parts; p++) {
    const a = parts > 1 ? (p / (parts - 1)) * 2 * reach - reach : 0
    press(b.x + Math.sin(b.ry) * a, b.z + Math.cos(b.ry) * a, r, -b.by)
    press(x + Math.sin(ry) * a, z + Math.cos(ry) * a, r, by)
  }
  // An arm, an oar or a paddle goes in, on one side and then on the other
  const beat = Math.floor(now / 480)
  if (strokes && beat !== b.beat) {
    const s = beat % 2 ? strokes : -strokes
    press(x + Math.cos(ry) * s + Math.sin(ry) * 0.3, z - Math.sin(ry) * s + Math.cos(ry) * 0.3, 0.34, 0.05)
  }
  Object.assign(b, { x, z, ry, by, beat })
  calm = false
}
const inside = (x: number, z: number) => { const [i, k] = [x / cell - at.i, z / cell - at.k]; return i > 2 && k > 2 && i < n - 3 && k < n - 3 }
function pressAll() {
  const now = serverNow() % 1e8
  const { crafts } = get()
  turn++
  const aboard = new Set<string | null>()
  for (const c of crafts) {
    for (const id of c.crew) aboard.add(id)
    const q = craftNow(c)
    if (!inside(q.x, q.z)) continue
    const k = CRAFTS[c.kind]
    const manned = c.crew.some(Boolean)
    const id = `c${c.id}`
    const b = bodies.get(id)
    const going = !!b && Math.hypot(b.x - q.x, b.z - q.z) * HZ > 0.5
    if (isFloaty(c.kind)) body(id, q.x, q.z, q.ry, 0.1, manned ? 0.05 : 0, k.wide * 0.5, k.long, manned && going ? k.wide / 2 + 0.2 : 0, now)
    else body(id, q.x, q.z, q.ry, 0.14, manned ? 0.02 : 0, k.wide * 0.55, k.long, going ? k.wide * 0.5 + 0.7 : 0, now)
  }
  const one = (id: string, e: Ent) => {
    const { x, y, z } = e.pos
    if (y > WATER - 0.08 || y < SWIM_Y - 0.4 || e.pose.under || aboard.has(id) || !inside(x, z)) return
    const swims = y < WATER - 0.4
    const b = bodies.get(id)
    const going = !!b && Math.hypot(b.x - x, b.z - z) * HZ > 0.4
    body(id, x, z, e.ry, swims ? 0.065 : 0.05, swims ? 0.045 : 0, swims ? 0.5 : 0.36, 0, swims && going ? 0.45 : 0, now)
  }
  one(me.id, me)
  for (const [id, e] of ents) one(id, e)
  // Out of the water: it closes behind them
  for (const [id, b] of bodies) if (b.seen !== turn) { if (inside(b.x, b.z)) press(b.x, b.z, 0.45, -b.by); bodies.delete(id); calm = false }
}
function step() {
  const k = (SPEED / HZ / cell) ** 2
  for (let r = 1; r < n - 1; r++) for (let i = r * n + 1, end = r * n + n - 1; i < end; i++)
    fast[i] = (fast[i] + (high[i - 1] + high[i + 1] + high[i - n] + high[i + n] - 4 * high[i]) * k) * edge[i]
  let most = 0
  for (let i = 0; i < high.length; i++) {
    const h = (high[i] = (high[i] + fast[i]) * 0.997)
    if (h > most) most = h
    else if (-h > most) most = -h
  }
  if (most < 0.0012) { calm = true; high.fill(0); fast.fill(0) }
}
function draw() {
  const s = 127 / (2 * cell * SLOPE)
  const t = 127 / HIGH
  const byte = (v: number) => (v < -127 ? 1 : v > 127 ? 255 : v + 128.5)
  for (let r = 1; r < n - 1; r++) for (let i = r * n + 1, end = r * n + n - 1; i < end; i++) {
    const p = i * 4
    pic[p] = byte((high[i + 1] - high[i - 1]) * s)
    pic[p + 1] = byte((high[i + n] - high[i - n]) * s)
    pic[p + 2] = byte(high[i] * t)
  }
  waves.map.value.needsUpdate = true
}
const look = new THREE.Vector3()
/** Each frame, while the river is in view. */
export function stepWaves(camera: THREE.Camera, dt: number) {
  const { x, y, z } = camera.position
  if (y > WATER + 24 || x < RIVER.x0 - 20 || x > RIVER.x1 + 20 || z < RIVER.z0 - 20 || z > RIVER.z1 + 20) { waves.at.value.w = 0; if (!calm) { calm = true; high.fill(0); fast.fill(0); bodies.clear() } return }
  const size = GFX[get().quality].lite ? GRID.lite : GRID.full
  if (size !== n) setUp(size)
  camera.getWorldDirection(look)
  const flat = Math.hypot(look.x, look.z) || 1
  follow(x + (look.x / flat) * 13, z + (look.z / flat) * 13)
  left = Math.min(left + dt, 3 / HZ)
  let went = false
  for (; left >= 1 / HZ; left -= 1 / HZ) {
    pressAll()
    if (!calm) step()
    went = true
  }
  if (went && !(calm && !waves.at.value.w)) draw()
  waves.at.value.set((at.i + n / 2) * cell, (at.k + n / 2) * cell, 1 / SIZE, calm ? 0 : 1)
}
