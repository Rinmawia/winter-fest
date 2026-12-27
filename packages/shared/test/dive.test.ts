import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DIVE, DIVES, STREAM, type StockItem, WATER, airOf, hill, isDiveKit } from '../src/index.ts'

const bag = (have: Partial<Record<StockItem, number>>) => (i: StockItem) => have[i] ?? 0

test('how long the air lasts', () => {
  assert.equal(airOf('breath', bag({}), 0), 30)
  assert.equal(airOf('snorkel', bag({}), 0), 0)
  assert.equal(airOf('snorkel', bag({ snorkel: 1 }), 0), 60)
  assert.equal(airOf('gear', bag({ gasTank: 1 }), 100), 0)
  assert.equal(airOf('gear', bag({ divingGear: 1, gasTank: 1 }), 0), DIVES.gear.secs)
})
test('an opened tank is breathed empty before the next one, and an empty one is no use', () => {
  assert.equal(airOf('gear', bag({ divingGear: 1, gasTank: 2 }), 42), 42)
  assert.equal(airOf('gear', bag({ divingGear: 1 }), 42), 42)
  assert.equal(airOf('gear', bag({ divingGear: 1 }), DIVE.dregs - 1), 0)
})
test('only real kits', () => {
  assert.ok(isDiveKit('gear'))
  for (const x of ['toString', '', null, 3]) assert.ok(!isDiveKit(x))
})
test('there is room to dive in most of the river', () => {
  const deep = STREAM.filter((p) => WATER - hill(p.x, p.z) >= DIVE.deep).length
  assert.ok(deep > STREAM.length * 0.6, `${deep} of ${STREAM.length}`)
})
