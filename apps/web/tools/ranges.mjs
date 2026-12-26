/**
 * Makes src/scene/ranges.bin, the real land round Sakawrhmuituai Tlang from 1 to 42 km out, for Ranges.tsx.
 * Run it with `node apps/web/tools/ranges.mjs`. The heights come from the open terrain tiles on AWS (SRTM).
 *
 * The file is a round grid: WAYS steps round from north by way of east, and in each of them RINGS heights from near
 * to far, every ring the same share further out. Sixteen bits each, in tenths of a metre above the sea.
 */
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

const LAT = 23.8592604, LON = 92.7395258
const WAYS = 768, RINGS = 112, NEAR = 1000, FAR = 42000

/** The pixels of a PNG with 8 bits a channel, as r, g, b. */
function png(b) {
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), ch = b[25] === 6 ? 4 : 3
  const parts = []
  for (let p = 8; p < b.length;) {
    const n = b.readUInt32BE(p)
    if (b.toString('latin1', p + 4, p + 8) === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + n))
    p += n + 12
  }
  const raw = inflateSync(Buffer.concat(parts)), row = w * ch, out = new Uint8Array(row * h)
  for (let y = 0, q = 0; y < h; y++) {
    const kind = raw[q++]
    for (let x = 0; x < row; x++, q++) {
      const i = y * row + x
      const l = x >= ch ? out[i - ch] : 0, u = y ? out[i - row] : 0, c = x >= ch && y ? out[i - row - ch] : 0
      const e = l + u - c, dl = Math.abs(e - l), du = Math.abs(e - u), dc = Math.abs(e - c)
      out[i] = raw[q] + [0, l, u, (l + u) >> 1, dl <= du && dl <= dc ? l : du <= dc ? u : c][kind]
    }
  }
  return { w, ch, px: out }
}

/** Heights at one zoom level: how high it is so many metres east and north of the peak. */
async function level(z, reach) {
  const n = 2 ** z, rad = (LAT * Math.PI) / 180
  const x0 = ((LON + 180) / 360) * n, y0 = ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * n
  const tile = (40075017 * Math.cos(rad)) / n, r = reach / tile + 0.02
  const got = new Map(), jobs = []
  for (let x = Math.floor(x0 - r); x <= x0 + r; x++) for (let y = Math.floor(y0 - r); y <= y0 + r; y++) jobs.push([x, y])
  await Promise.all(jobs.map(async ([x, y]) => {
    const a = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`)
    if (!a.ok) throw new Error(`${z}/${x}/${y}: ${a.status}`)
    got.set(`${x} ${y}`, png(Buffer.from(await a.arrayBuffer())))
  }))
  const cell = (i, j) => {
    const { w, ch, px } = got.get(`${i >> 8} ${j >> 8}`)
    const k = ((j & 255) * w + (i & 255)) * ch
    return px[k] * 256 + px[k + 1] + px[k + 2] / 256 - 32768
  }
  return (east, north) => {
    const x = (x0 + east / tile) * 256, y = (y0 - north / tile) * 256, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j
    return (cell(i, j) * (1 - u) + cell(i + 1, j) * u) * (1 - v) + (cell(i, j + 1) * (1 - u) + cell(i + 1, j + 1) * u) * v
  }
}

const [fine, wide] = await Promise.all([level(12, 17000), level(10, FAR)])
const out = Buffer.alloc(WAYS * RINGS * 2)
for (let w = 0; w < WAYS; w++) for (let r = 0; r < RINGS; r++) {
  const far = NEAR * (FAR / NEAR) ** (r / (RINGS - 1)), a = (w / WAYS) * 2 * Math.PI
  const h = (far < 17000 ? fine : wide)(Math.sin(a) * far, Math.cos(a) * far)
  out.writeUInt16LE(Math.round(Math.max(0, h) * 10), (w * RINGS + r) * 2)
}
writeFileSync(new URL('../src/scene/ranges.bin', import.meta.url), out)
console.log(`${out.length} bytes, sha256 ${createHash('sha256').update(out).digest('hex')}`)
