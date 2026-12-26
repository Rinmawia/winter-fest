import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BENCHES, CREST, DIP, GLADE, POS_BYTES, TLANG_BENCHES, TLANG_FOOT, TLANG_GATE, TLANG_LADDER, TLANG_PEAK, TLANG_POLE, TRAIL, collide, hill, inWorld, istDay, HOUR, tlangLampsOn, onTlang, packPos, toGlade, toTrail, unpackPos, zoneAt, type Pos } from '../src/index.ts'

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
test('only the gate leads up', () => {
  const beside = { x: TLANG_GATE.x + 8, y: 0, z: 79 }
  assert.equal(walk(beside, { x: TLANG_GATE.x + 8, z: 95 }), false)
})
test('east of the crest there is room to camp, on ground that falls away gently', () => {
  for (const z of [215, 225, 235, 245, 258]) {
    const t = TRAIL.find((q) => q.z >= z)!
    const p = { x: t.x, y: 0, z: t.z }
    assert.ok(walk(p, { x: t.x + 0.906 * (t.half + 11), z: t.z - 0.424 * (t.half + 11) }), `z ${z}`)
    assert.ok(onTlang(p.x, p.z) && inWorld(p.x, p.z))
    assert.ok(t.y - hill(p.x, p.z) > 0.5 && t.y - hill(p.x, p.z) < 2, `${t.y - hill(p.x, p.z)}`)
    assert.ok(toTrail(t.x - t.half - 1, t.z + 0.4).out > 0, 'not wider in the west')
  }
  // No steps in the ground, to walk over or to see
  for (let x = -100; x < -44; x += 0.5) for (let z = 190; z < 290; z += 0.5) if (toTrail(x, z).east > 0 && toTrail(x + 0.25, z).out < 0) assert.ok(Math.abs(hill(x, z) - hill(x + 0.25, z)) < 0.3, `${x} ${z}: ${hill(x, z) - hill(x + 0.25, z)}`)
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
test('halfway up a level camp site opens beside the road, and the drop round it holds people back', () => {
  const p = { ...TLANG_FOOT, y: 0 }
  for (const t of TRAIL.filter((q, i) => i % 4 === 0 && q.z > TLANG_FOOT.z && q.z < 129)) assert.ok(walk(p, t))
  // In by its mouth and to its far end, and all over it
  for (const g of GLADE) assert.ok(walk(p, g), `stuck at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`)
  for (const [x, z] of [[-125, 112], [-70, 108], [-93, 85]]) {
    const q = { x: -92, y: 0, z: 112 }
    assert.equal(walk(q, { x, z }), false)
    assert.ok(onTlang(q.x, q.z, 0.1) && toGlade(q.x, q.z).out < 0.1 && inWorld(q.x, q.z), `${q.x} ${q.z}`)
  }
  // No steps in the ground, there or where it meets the trail
  for (let x = -104; x < -76; x += 0.5) for (let z = 96; z < 138; z += 0.5) for (const [a, b] of [[0.25, 0], [0, 0.25]]) if (onTlang(x, z, -0.2) && onTlang(x + a, z + b, -0.2) && toGlade(x, z).out < 2) assert.ok(Math.abs(hill(x, z) - hill(x + a, z + b)) < 0.25, `${x} ${z}: ${hill(x, z) - hill(x + a, z + b)}`)
})

test('the lanterns on the hill are out from 9 PM until day', () => {
  const at = (h: number) => tlangLampsOn(istDay(Date.now()) + h * HOUR)
  assert.deepEqual([17.5, 20.99, 21, 23.9, 0, 5.5].map(at), [true, true, false, false, false, false])
})
