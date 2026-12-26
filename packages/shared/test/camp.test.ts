import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAMP, CAMP_ITEMS, CREST, RIDGE_Z, STICKS, STOCK, TLANG_FOOT, TRAIL, campFits, campSpot, collide, fireOf, isCounted, onTlang, roastOf, roasted, roomFor, toTrail } from '../src/index.ts'

test('a tent can be set up from anywhere on the peak, and leaves the trail free', () => {
  const crest = TRAIL.filter((p) => p.z >= CREST.z0)
  for (const p of crest) for (const ry of [0, 1.57, 3.14, -1.57]) {
    const at = campSpot(p.x, p.z, ry, [])
    assert.ok(at, `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`)
    assert.ok(toTrail(at.x, at.z).d > CAMP.tentR + 1)
    const f = fireOf(at)
    assert.ok(onTlang(at.x, at.z) && onTlang(f.x, f.z))
  }
  // Not in the park, nor on the narrow way up
  assert.equal(campSpot(TLANG_FOOT.x, TLANG_FOOT.z, 0, []), null)
  const way = TRAIL.find((p) => p.z > RIDGE_Z - 20)!
  assert.equal(campSpot(way.x, way.z, 0, []), null)
})
test('camps keep apart, and there is room for as many as are allowed', () => {
  const camps: { x: number; z: number; ry: number }[] = []
  for (let k = 0; k < 12 && camps.length < CAMP.most; k++) for (const p of TRAIL) {
    if (p.z < CREST.z0 || camps.length >= CAMP.most) continue
    const x = p.x + 0.906 * k * 1.6
    const z = p.z - 0.424 * k * 1.6
    const at = campSpot(x, z, 1.9, camps)
    if (!at) continue
    assert.ok(campFits(at, camps))
    camps.push(at)
  }
  assert.ok(camps.length >= 30, `${camps.length}`)
})
test('the chicken roasts only while the fire burns, and burns if nobody takes it', () => {
  const c = { ends: 100_000, chicken: { by: 'a', had: 10_000, at: 50_000 } }
  assert.equal(roasted(c, 60_000), 20_000)
  assert.equal(roasted(c, 900_000), 60_000)
  assert.deepEqual([0, CAMP.cookMs, CAMP.cookMs + CAMP.burntMs].map(roastOf), ['raw', 'done', 'burnt'])
  assert.equal(roomFor({ ends: 0 }, 5), 0)
  assert.equal(roomFor({ ends: CAMP.fireMs }, 0), 0)
  assert.equal(roomFor({ ends: CAMP.fireMs - 3 * CAMP.stickMs }, 0), 3)
})
test('twigs lie where one can get to them, all the way up', () => {
  assert.ok(STICKS.length >= 60, `${STICKS.length}`)
  assert.ok(STICKS.some((s) => s.z < 130) && STICKS.filter((s) => s.z > CREST.z0).length > 30)
  for (const s of STICKS) {
    const p = { x: s.x, y: 0, z: s.z }
    collide(p, 0.3)
    assert.ok(onTlang(s.x, s.z) && Math.hypot(p.x - s.x, p.z - s.z) < 1, `${s.x} ${s.z}`)
  }
})
test('firewood is not for sale', () => {
  assert.equal(STOCK.sticks.price, 0)
  for (const i of CAMP_ITEMS) assert.ok(STOCK[i].price > 0 && isCounted(i))
  assert.ok(isCounted('sticks') && isCounted('arPumHem') && !isCounted('firework'))
})
