import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLOVER, CREST, TLANG_PEAK, type XZ, cloverAt, cloverLap, cloverPath, fetchOk, fetchTimes, onTlang, openWay, pathAt, pathNear, stickLands, toGlade, toTrail } from '../src/index.ts'

const LAP = cloverLap()
const LENGTH = cloverPath().at(-1)!.s
const places = Array.from({ length: Math.floor(LENGTH / 0.5) }, (_, i) => pathAt(i / 2))
test('the walk stays on the hill and takes in the road up, the camp site and the peak', () => {
  for (const p of places) assert.ok(onTlang(p.x, p.z, -0.2), `${p.x} ${p.z}`)
  assert.ok(places.some((p) => p.z < 95), 'the road up')
  assert.ok(places.filter((p) => toGlade(p.x, p.z).out < -1 && toTrail(p.x, p.z).out > 1).length > 30, 'the camp site')
  assert.ok(places.some((p) => Math.hypot(p.x - TLANG_PEAK.x, p.z - TLANG_PEAK.z) < 9) && places.some((p) => p.z > CREST.z1 - 8), 'the peak')
  assert.ok(places.some((p) => toTrail(p.x, p.z).east > 2), 'the camping ground on the crest')
})
test('Clover never jumps, and strolls at the pace of a bulldog', () => {
  let was = pathAt(cloverAt(0).s)
  for (let t = 200; t < LAP * 1.1; t += 200) {
    const p = pathAt(cloverAt(t).s)
    assert.ok(Math.hypot(p.x - was.x, p.z - was.z) < CLOVER.stroll * 0.2 + 0.02, `${t}`)
    was = p
  }
  const does = new Set(Array.from({ length: 2000 }, (_, i) => cloverAt((i * LAP) / 2000).does))
  assert.deepEqual([...does].sort(), ['flop', 'sit', 'sniff', 'walk'])
})
test('a stick never leaves the hill, wherever it is thrown from', () => {
  let [cut, whole] = [0, 0]
  for (let i = 0; i < places.length; i += 9) for (let a = 0; a < 6.28; a += 0.4) for (const power of [0, 0.5, 1]) {
    const from: XZ = [places[i].x, places[i].z]
    const l = stickLands(from, a, power)
    assert.ok(onTlang(...l.to, 0), `${from} ${a} ${power}`)
    assert.ok(Math.hypot(l.to[0] - from[0], l.to[1] - from[1]) <= CLOVER.most + 1.4)
    assert.ok(openWay(l.to, from) || Math.hypot(l.to[0] - from[0], l.to[1] - from[1]) < 25)
    assert.ok(fetchOk({ from, to: l.to, dog: from }, from))
    l.cut ? cut++ : whole++
  }
  assert.ok(cut > 20 && whole > 20)
})
test('a throw off the hill, from far away or too far is refused', () => {
  const at: XZ = [TLANG_PEAK.x, TLANG_PEAK.z]
  const good = { from: at, to: [at[0] + 3, at[1] + 5] as XZ, dog: at }
  assert.ok(fetchOk(good, at))
  assert.ok(!fetchOk({ ...good, to: [at[0] - 40, at[1]] }, at))
  assert.ok(!fetchOk({ ...good, to: [-96.5, 151] }, at))
  assert.ok(!fetchOk(good, [0, 0]) && !fetchOk(good, [at[0], at[1] + 9]))
  assert.ok(!fetchOk({ ...good, to: [NaN, 1] }, at))
})
test('Clover gets there after the stick and is back soon', () => {
  const t = fetchTimes({ from: [0, 0], to: [0, 20], dog: [1, 1] })
  assert.ok(t.fly < t.there && t.there < t.picked && t.picked < t.back && t.back < 14_000)
})
test('after a game Clover finds a way back to the walk', () => {
  for (let i = 0; i < places.length; i += 25) {
    const l = stickLands([places[i].x, places[i].z], i, 1).to
    const s = pathNear(l[0], l[1], i / 2)
    const p = pathAt(s)
    assert.ok(openWay(l, [p.x, p.z]), `${l} to ${p.x} ${p.z}`)
  }
})
