import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BUILD, CAMP, FOUND, GROWS, HIKE_BAG, MATERIALS, type Shelter, SHELTER, STOCK, added, canAdd, collide, wearDay, inValley, isBuilt, isCampItem, isCounted, livable, materialCarry, missing, onTlang, spent } from '../src/index.ts'

test('a camp nobody checks on goes after 12 hours', () => {
  assert.equal(CAMP.checkMs, 12 * 3600_000)
  assert.ok(CAMP.roomMs < CAMP.checkMs)
})
test('a shelter is built step by step, each with what it needs and no more', () => {
  let s: Shelter = { step: 0, put: {}, until: 0 }
  assert.deepEqual(missing(s), { bamboo: 5 })
  assert.ok(!livable({ shelter: s }) && livable({}))
  // Leaves are of no use yet, and too much bamboo stays with whoever carries it
  assert.deepEqual(canAdd(s, () => 0), {})
  assert.deepEqual(canAdd(s, (m) => (m === 'leaves' ? 9 : 2)), { bamboo: 2 })
  s = added(s, { bamboo: 2 }, 0)
  assert.deepEqual([s.step, s.put, missing(s)], [0, { bamboo: 2 }, { bamboo: 3 }])
  assert.deepEqual(canAdd(s, () => 9), { bamboo: 3 })
  s = added(s, { bamboo: 3 }, 0)
  assert.deepEqual([s.step, s.put], [1, {}])
  s = added(s, { vine: 1 }, 0)
  assert.deepEqual(spent(s), { bamboo: 5, leaves: 0, vine: 1 })
  while (!isBuilt(s)) s = added(s, canAdd(s, () => 99), 1000)
  assert.equal(s.until, 1000 + 7 * 86_400_000)
  assert.deepEqual([missing(s), livable({ shelter: s })], [{}, true])
})
test('it looks a little worse on each of its seven days', () => {
  const s: Shelter = { step: BUILD.length, put: {}, until: SHELTER.lastMs }
  assert.deepEqual([0, 0.99, 1, 3.5, 6.2, 7, 9].map((d) => wearDay(s, d * 86_400_000)), [0, 0, 1, 3, 6, 6, 6])
})
test('all of it grows at both camping grounds, within reach of where one can walk', () => {
  for (const river of [false, true]) for (const m of MATERIALS) assert.ok(GROWS.filter((g) => g.kind === m && inValley(g.x, g.z, 1.2) === river).length >= 5, `${m} ${river}`)
  for (const g of GROWS) {
    const p = { x: g.x, y: 0, z: g.z }
    collide(p, 0.3)
    assert.ok(Math.hypot(p.x - g.x, p.z - g.z) < 2, `${g.kind} ${g.x} ${g.z}`)
    if (g.kind !== 'vine') assert.ok(!onTlang(g.x, g.z) && !inValley(g.x, g.z))
  }
})
test('it is found, never bought, and one can carry enough for any step in a trip or two', () => {
  for (const m of FOUND) assert.ok(STOCK[m].price === 0 && isCounted(m) && isCampItem(m))
  for (const m of MATERIALS) {
    assert.ok(materialCarry([HIKE_BAG], m) > materialCarry([], m))
    for (const b of BUILD) assert.ok((b.need[m] ?? 0) <= materialCarry([], m) * 2)
  }
})
