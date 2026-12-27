import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAFE_ITEMS, HIKE_BAG, boiled, carryOf, goodPrice, teaReady, CAMP, CAMP_ITEMS, CREST, GLADE, RIDGE_Z, SLEEPERS, STICKS, STOCK, TENTS, TLANG_FOOT, TLANG_GROVE, TRAIL, campFits, campSpot, bedOf, collide, fireOf, isCounted, onTlang, roastOf, roasted, roomFor, toTrail , inValley } from '../src/index.ts'

test('every tent can be set up from anywhere on the peak, and leaves the trail free', () => {
  // The biggest one wants the wider ground a few steps on
  const crest = TRAIL.filter((p) => p.z >= CREST.z0)
  for (const size of SLEEPERS) for (const p of crest) if (size < 4 || p.z > 192) for (const ry of [0, 1.57, 3.14, -1.57]) {
    const at = campSpot(size, p.x, p.z, ry, [])
    assert.ok(at, `${size} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`)
    assert.ok(toTrail(at.x, at.z).d > TENTS[size].r + 1)
    const f = fireOf(at)
    assert.ok(onTlang(at.x, at.z) && onTlang(f.x, f.z))
  }
  // Not in the park, nor on the narrow way up
  assert.equal(campSpot(1, TLANG_FOOT.x, TLANG_FOOT.z, 0, []), null)
  const way = TRAIL.find((p) => p.z > RIDGE_Z - 20)!
  assert.equal(campSpot(1, way.x, way.z, 0, []), null)
})
test('camps keep apart, and there is room for as many as are allowed', () => {
  const camps: NonNullable<ReturnType<typeof campSpot>>[] = []
  for (let k = 0; k < 12 && camps.length < CAMP.most; k++) for (const p of TRAIL) {
    if (p.z < CREST.z0 || camps.length >= CAMP.most) continue
    const x = p.x + 0.906 * k * 1.6
    const z = p.z - 0.424 * k * 1.6
    const at = campSpot(SLEEPERS[camps.length % 3], x, z, 1.9, camps)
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
  assert.ok(STICKS.length >= 140, `${STICKS.length}`)
  // The starter and 20 sticks make the longest fire, an hour and a half
  assert.equal(CAMP.startMs + 20 * CAMP.stickMs, 90 * 60_000)
  assert.ok(STICKS.some((s) => s.z < 130) && STICKS.filter((s) => s.z > CREST.z0).length > 30)
  for (const s of STICKS) {
    const p = { x: s.x, y: 0, z: s.z }
    collide(p, 0.3)
    assert.ok((onTlang(s.x, s.z) || inValley(s.x, s.z)) && Math.hypot(p.x - s.x, p.z - s.z) < 1, `${s.x} ${s.z}`)
  }
})
test('firewood is not for sale', () => {
  assert.equal(STOCK.sticks.price, 0)
  for (const i of CAMP_ITEMS) assert.ok(STOCK[i].price > 0 && isCounted(i))
  assert.ok(isCounted('sticks') && isCounted('arPumHem') && !isCounted('firework'))
})
test('as many mats as sleepers, all inside the tent and none on another', () => {
  for (const size of SLEEPERS) {
    const { beds, w } = TENTS[size]
    assert.equal(beds.length, size)
    beds.forEach((x, i) => {
      assert.ok(Math.abs(x) + 0.3 < w)
      beds.forEach((y, k) => assert.ok(i === k || Math.abs(x - y) > 0.8))
    })
    const c = { size, x: 5, z: 7, ry: 0.8 }
    const f = fireOf(c)
    // The feet point at the door
    for (let i = 0; i < size; i++) { const b = bedOf(c, i); assert.ok(Math.hypot(b.x - f.x, b.z - f.z) < Math.hypot(c.x - f.x, c.z - f.z)) }
  }
})
test('trees stand on the camping ground, with room for tents between them', () => {
  assert.ok(TLANG_GROVE.length >= 14, `${TLANG_GROVE.length}`)
  for (const t of TLANG_GROVE) assert.ok(onTlang(t.x, t.z) && toTrail(t.x, t.z).east > 1)
})
test('tea boils only while the fire burns, and stays ready when it goes out', () => {
  const c = { ends: 100_000, kettle: { by: 'a', had: 0, at: 40_000, cups: 4 } }
  assert.equal(boiled(c, 900_000), 60_000)
  assert.ok(!teaReady(c, 900_000))
  assert.ok(teaReady({ ...c, ends: 200_000 }, 40_000 + CAMP.boilMs) && teaReady({ ...c, ends: 140_000 }, 900_000))
  assert.ok(!teaReady({ ends: 200_000, kettle: { ...c.kettle, cups: 0 } }, 190_000))
})
test('riders bring all of it, but not the tea itself', () => {
  for (const i of ['kettle', 'teaLeaves', 'mug', 'paperCup', HIKE_BAG]) assert.ok(goodPrice(i)! > 0, i)
  assert.ok(goodPrice('mugTea') === null && goodPrice('cupTea') === null && !(CAFE_ITEMS as string[]).includes('mugTea'))
  assert.deepEqual([carryOf([]), carryOf([HIKE_BAG])], [CAMP.carry, CAMP.carryHiking])
})
test('the camp site on the way up takes every tent, and several at once', () => {
  for (const size of SLEEPERS) for (const p of GLADE.slice(5)) assert.ok(campSpot(size, p.x, p.z, 0, []), `${size} at ${p.x} ${p.z}`)
  const camps: NonNullable<ReturnType<typeof campSpot>>[] = []
  for (let k = 0; k < 6; k++) for (const p of GLADE) for (const ry of [1.57, -1.57]) { const at = campSpot(SLEEPERS[camps.length % 2], p.x, p.z, ry, camps); if (at && at.z < RIDGE_Z) { assert.ok(toTrail(at.x, at.z).out > 0); camps.push(at) } }
  assert.ok(camps.length >= 5, `${camps.length}`)
  assert.ok(STICKS.filter((s) => toTrail(s.x, s.z).out > 0).length >= 5)
})
