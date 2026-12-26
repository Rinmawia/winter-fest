import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BENCHES, CREST, DIP, HOUR, POS_BYTES, TLANG, TLANG_BENCHES, TLANG_FOOT, TLANG_GATE, TLANG_LADDER, TLANG_PEAK, TLANG_POLE, TLANG_TIMES, TRAIL, collide, hill, inWorld, istDay, onTlang, packPos, tlangGate, tlangLeft, tlangOpen, tlangShut, toTrail, unpackPos, zoneAt, type Pos } from '../src/index.ts'

/** Walks in a straight line in steps like the page's own. */
function walk(p: { x: number; y: number; z: number }, to: { x: number; z: number }) {
  for (let i = 0; i < 1400; i++) {
    const d = Math.hypot(to.x - p.x, to.z - p.z)
    if (d < 0.3) return true
    p.x += ((to.x - p.x) / d) * 0.1
    p.z += ((to.z - p.z) / d) * 0.1
    collide(p, 0.3)
  }
  return false
}
const CREST_END = { x: CREST.x1, z: CREST.z1 }
const at = (h: number) => istDay(1_798_270_000_000) + h * HOUR

test('Sakawrhmuituai Tlang is open from 4 AM to 9 PM in India', () => {
  assert.equal(TLANG_TIMES, '4 AM to 9 PM')
  assert.deepEqual([3.99, 4, 12, 20.99, 21, 23.9, 0].map((h) => tlangOpen(at(h))), [false, true, true, true, false, false, false])
  assert.equal(Math.round(tlangLeft(at(20.75)) / 60_000), 15)
  // A few seconds to get down, and nobody in the park is ever meant
  assert.equal(tlangShut(150, at(21) + 5000), false)
  assert.equal(tlangShut(150, at(21) + 9000), true)
  assert.equal(tlangShut(TLANG_FOOT.z, at(23)), false)
})
test('the trail leads from the park to the top, and nowhere off it', () => {
  const p = { ...TLANG_FOOT, y: 0 }
  for (const t of TRAIL.filter((_, i) => i % 4 === 0)) if (t.z > TLANG_FOOT.z) assert.ok(walk(p, t), `stuck at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`)
  assert.ok(walk(p, TLANG_PEAK))
  assert.equal(zoneAt(p.x, p.z), 'tlang')
  // Over the cliff in the west and into the woods in the east
  for (const x of [-160, -20]) {
    const q = { x: -96.5, y: 0, z: 160 }
    walk(q, { x, z: 160 })
    assert.ok(onTlang(q.x, q.z, 0.1) && inWorld(q.x, q.z), `${q.x}`)
  }
  let steep = 0
  for (let i = 1; i < TRAIL.length; i++) steep = Math.max(steep, Math.abs(hill(TRAIL[i].x, TRAIL[i].z) - hill(TRAIL[i - 1].x, TRAIL[i - 1].z)) / Math.max(0.1, TRAIL[i].s - TRAIL[i - 1].s))
  assert.ok(steep < 0.9, `${steep}`)
})
test('the crest runs as the real one does, takes 100 to 140 m to walk and has a dip in it', () => {
  const real = Math.atan2((92.740106 - 92.739414) * 101_830, (23.859968 - 23.858609) * 110_760)
  assert.ok(Math.abs(Math.atan2(CREST.x1 - CREST.x0, CREST.z1 - CREST.z0) - real) < 0.02)
  const up = TRAIL.filter((p) => p.z >= CREST.z0)
  const long = up[up.length - 1].s - up[0].s
  assert.ok(long > 110 && long < 130, `${long}`)
  const top = (from: number, to: number) => Math.max(...up.filter((p) => p.z > from && p.z < to).map((p) => p.y))
  const low = hill(DIP.x, DIP.z)
  assert.ok(top(CREST.z0, DIP.z) - low > 5 && top(DIP.z, CREST.z1) - low > 5, `${low}`)
})
test('only the gate leads up, and at night not even that', () => {
  const beside = { x: TLANG_GATE.x + 8, y: 0, z: 79 }
  assert.equal(walk(beside, { x: TLANG_GATE.x + 8, z: 95 }), false)
  tlangGate.open = false
  const p = { ...TLANG_FOOT, y: 0 }
  assert.equal(walk(p, { x: TLANG_GATE.x, z: 95 }), false)
  assert.ok(p.z < TLANG.z0 + 1, `${p.z}`)
  tlangGate.open = true
})
test('the cliff is in the west, and the benches look over it', () => {
  for (const z of [145, 155, 165, 180, 195, 210, 229, 250, 270]) {
    const t = toTrail(TRAIL.find((q) => q.z >= z)!.x, z)
    assert.ok(hill(t.x, z) - hill(t.x - t.half - 10, z) > 8, `z ${z}`)
  }
  assert.equal(BENCHES.filter((b) => b.tlang && !b.one).length, TLANG_BENCHES.length)
  for (const b of TLANG_BENCHES) assert.ok(onTlang(b.x, b.z) && Math.sin(b.ry) < -0.8)
})
test('the signpost and its ladder stand on the second hump, with the way past them free', () => {
  assert.ok(BENCHES.includes(TLANG_LADDER))
  for (const p of [TLANG_POLE, TLANG_LADDER]) {
    assert.ok(onTlang(p.x, p.z) && p.z > DIP.z + 15)
    assert.ok(toTrail(p.x, p.z).d > 2.5)
  }
  // Getting down puts you beside it, not in it
  const p = { x: TLANG_LADDER.x + Math.sin(TLANG_LADDER.ry) * 1.1, y: 0, z: TLANG_LADDER.z + Math.cos(TLANG_LADDER.ry) * 1.1 }
  collide(p, 0.3)
  assert.ok(onTlang(p.x, p.z) && p.y < 0.1, `${p.y}`)
  assert.ok(walk(p, CREST_END))
})
test('places on the hill survive the trip', () => {
  const v = new DataView(new ArrayBuffer(POS_BYTES))
  for (const t of TRAIL) {
    const p: Pos = [t.x, hill(t.x, t.z) + 0.5, t.z, 1, 0]
    packPos(v, 0, p)
    const q = unpackPos(v, 0)
    assert.ok(Math.hypot(p[0] - q[0], p[2] - q[2]) < 0.04 && Math.abs(p[1] - q[1]) < 0.12, `${p} ${q}`)
  }
})
