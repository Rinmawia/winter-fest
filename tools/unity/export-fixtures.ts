/**
 * Writes parity fixtures for the Unity C# port: exact outputs of the shared collision, terrain and
 * wire codec, sampled deterministically, so the edit-mode Unity tests can assert the port matches.
 *
 * Slice scope: z <= 82, where the ground is the park slope (no Tlang SRTM / river carving yet).
 *
 * Usage: npm run unity:fixtures (node --experimental-strip-types --no-warnings tools/unity/export-fixtures.ts)
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as S from '../../packages/shared/src/index.ts'

function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rnd = rng(0x7a11)

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

// ---- packPos / unpackPos -------------------------------------------------------
const pos: { p: number[]; hex: string; unpacked: number[] }[] = []
for (let i = 0; i < 200; i++) {
  const p: number[] = [
    -180 + rnd() * 482,
    -1 + rnd() * 30,
    -106 + rnd() * 188,
    rnd() * 14 - 7,
    Math.floor(rnd() * 64),
  ]
  const buf = new ArrayBuffer(S.POS_BYTES)
  const dv = new DataView(buf)
  S.packPos(dv, 0, p as any)
  const back = S.unpackPos(dv, 0)
  pos.push({ p: p.map((v) => +v.toFixed(6)), hex: hex(new Uint8Array(buf)), unpacked: back as number[] })
}
// A few fixed corners, including quantisation edges and negative headings.
for (const p of [
  [-180, -1, -106, 0, 0],
  [302, 29, 82, 0, 63],
  [-2, 0, 54.5, Math.PI, 0],
  [0, 1.5, 4, -Math.PI / 2, 14],
  [-62.5, 0.9, 40.25, 7, 63],
]) {
  const buf = new ArrayBuffer(S.POS_BYTES)
  const dv = new DataView(buf)
  S.packPos(dv, 0, p as any)
  pos.push({ p, hex: hex(new Uint8Array(buf)), unpacked: S.unpackPos(dv, 0) as number[] })
}

// ---- collide -------------------------------------------------------------------
const collide: { i: number[]; r: number; open: boolean; o: number[] }[] = []
const runCollide = (x: number, y: number, z: number, open = true) => {
  const p = { x, y, z }
  S.collide(p, S.PLAYER_R, open)
  collide.push({ i: [x, y, z], r: S.PLAYER_R, open, o: [p.x, p.y, p.z] })
}
for (let i = 0; i < 500; i++) {
  const x = -155 + rnd() * 212
  const z = -53 + rnd() * 133
  const y = i % 3 === 0 ? [0, 0.5, 1, 1.5, 2, 3.5][i % 6] : rnd() * 8
  runCollide(x, y, z)
}
for (let i = 0; i < 100; i++) {
  const x = -155 + rnd() * 212
  const z = -53 + rnd() * 133
  runCollide(x, 0, z, false)
}
const targeted: [number, number, number][] = [
  [0, 0, 0], [0, 0, -3], [18.5, 0, 3.9], [0, 1.2, 0], [0, 1.3, 0], [0, 1.5, 0], [0, 0, 10], [3.1, 0, 13.2],
  [0, 0, -6], [15.1, 0, -5.6], [25, 0, -3], [27, 0, 0], [10, 0, 6.4], [16.6, 0, 2],
  [-37.9, 0, -2.1], [-34.1, 0, -2.1], [37.9, 0, 7.7], [52.6, 0, 60], [52.6, 0, 45.2],
  [-29, 0, 70], [2.5, 0, 70], [-13.6, 0, 77.5], [8.2, 0, 75.2], [30.4, 0, 75], [20, 0, 77.9],
  [-58, 0, -5], [-58, 0, 60], [-104, 0, 30], [-131, 0, 10],
  [0, 0, 16], [0, 0, 18.5], [0, 0.8, 14], [1.9, 0, 19],
  [-45.6, 0, 68.6], [-45.6, 0, 68.6 + 3.5], [-55.5, 0, 61],
  [-155, 0, 0], [57, 0, 0], [0, 0, -53], [0, 0, 80.5], [57.5, 0, 0], [-2, 0, 54.5],
  [0, 0, -30], [-100, 0, -40], [57.5, 0, -40], [57.5, 0, 10], [57.5, 0, 20], [-90, 0, 72.6],
]
for (const [x, y, z] of targeted) runCollide(x, y, z)

// ---- groundAt ------------------------------------------------------------------
const groundAt: { x: number; z: number; y: number; out: number }[] = []
const runGround = (x: number, z: number, y: number) => groundAt.push({ x, z, y, out: S.groundAt(x, z, y) })
for (let i = 0; i < 150; i++) runGround(-155 + rnd() * 212, -53 + rnd() * 133, rnd() * 10)
for (const [x, y, z] of [
  [0, 0, 0], [0, 1, 0], [0, 1.2, 0], [0, 1.5, 0], [0, 2, 0], [0, 0, 16], [0, 0.4, 16], [0, 1.6, 14],
  [-37.9, 0, -2.1], [-37.9, 3.4, -2.1], [-130, 0, 30], [-100, 0, 30], [-90, 0, 50], [-70, 0, 20],
  [0, 0.1, 19], [1.5, 0.4, 18], [10, 0, 80],
]) runGround(x, z, y)

// ---- solidAt -------------------------------------------------------------------
const solidAt: { x: number; y: number; z: number; out: boolean }[] = []
const runSolid = (x: number, y: number, z: number) => solidAt.push({ x, y, z, out: S.solidAt(x, y, z) })
for (let i = 0; i < 150; i++) runSolid(-155 + rnd() * 212, rnd() * 15, -53 + rnd() * 133)
for (const [x, y, z] of [
  [0, 0.1, 0], [0, 2, 0], [0, 5, 0], [-45.6, 5, 68.6], [0, 0, 54.5], [-90, 4.1, 30], [-90, 3.9, 30],
  [-37.9, 1, -2.1], [-37.9, 4.4, -2.1], [-58, 1, -5],
]) runSolid(x, y, z)

// ---- zoneAt --------------------------------------------------------------------
const zoneAt: { x: number; z: number; out: string }[] = []
const runZone = (x: number, z: number) => zoneAt.push({ x, z, out: S.zoneAt(x, z) })
for (let i = 0; i < 300; i++) runZone(-156 + rnd() * 214, -54 + rnd() * 136)
for (const [x, z] of [[-2, 54.5], [0, 20], [0, 60], [21, 74], [-13.6, 70], [-45.6, 68.6], [-80, 40], [-130, 30], [40, 60], [40, 40], [0, -5], [0, -30], [60, 10]]) runZone(x, z)

// ---- hill ----------------------------------------------------------------------
const hill: { x: number; z: number; out: number }[] = []
for (let i = 0; i < 100; i++) {
  const x = -186 + rnd() * 286
  const z = -54 + rnd() * 136
  hill.push({ x, z, out: S.hill(x, z) })
}
for (const x of [-100, -99.9, -90, -81, -62, -61.9, -62.0001, 0, 50]) for (const z of [-20, 0, 54, 82]) hill.push({ x, z, out: S.hill(x, z) })

// ---- lapsTo (Ramhlun wrap) -----------------------------------------------------
const laps: { x: number; to: number; out: number }[] = []
for (let i = 0; i < 40; i++) {
  const x = -156 + rnd() * 214
  const to = -156 + rnd() * 214
  laps.push({ x, to, out: S.lapsTo(x, to) })
}

const outDir = fileURLToPath(new URL('../../Tlangmi/Assets/WinterFest/Tests/Fixtures/', import.meta.url))
mkdirSync(outDir, { recursive: true })
writeFileSync(outDir + 'parity.json', JSON.stringify({ pos, collide, groundAt, solidAt, zoneAt, hill, laps }, null, 0) + '\n')

console.log(`parity.json: ${pos.length} pos, ${collide.length} collide, ${groundAt.length} groundAt, ${solidAt.length} solidAt, ${zoneAt.length} zoneAt, ${hill.length} hill, ${laps.length} laps`)
