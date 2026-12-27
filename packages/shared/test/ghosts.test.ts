import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GHOST, type Haunt, type Met, STRETCHED, hill, haunts, mayMeet, onTlang, solidAt, tonight, zoneAt } from '../src/index.ts'

/** The river has its own, see river.test.ts. */
const onTheHill = (h: Haunt) => !h.id.includes('.r')
const T = Date.UTC(2026, 11, 26, 16)

test('ghosts stand on the hill where one can walk, clear of trees, and the same for everybody', () => {
  const kinds = new Set<string>()
  for (let i = 0; i < 200; i++) {
    const list = haunts(T + i * GHOST.everyMs, true).filter(onTheHill)
    assert.ok(list.length >= STRETCHED - 1, `${list.length}`)
    for (const h of list) {
      kinds.add(h.kind)
      assert.ok(onTlang(h.x, h.z), `${h.x}, ${h.z}`)
      assert.equal(zoneAt(h.x, h.z), 'tlang')
      assert.ok(!solidAt(h.x, hill(h.x, h.z) + 1, h.z), `inside something at ${h.x}, ${h.z}`)
    }
  }
  assert.deepEqual([...kinds].sort(), ['laugh', 'scream'])
  const a = JSON.stringify(haunts(T))
  haunts(T + 10 * GHOST.everyMs)
  assert.equal(JSON.stringify(haunts(T + 100)), a)
})

test('one meets them now and then, not on every walk', () => {
  let some = 0
  for (let i = 0; i < 4000; i++) if (haunts(T + i * GHOST.everyMs).filter(onTheHill).length) some++
  assert.ok(some / 4000 > 0.35 && some / 4000 < 0.75, `${some / 4000}`)
})

test('nobody meets more than three in a night, some meet none, and only from 11 PM to 3 AM in India', () => {
  const counts: number[] = []
  // 11 PM on the 26th in India, and the same a day later
  const eleven = Date.UTC(2026, 11, 26, 17, 30)
  const day = 24 * 3_600_000
  for (const roll of [0, 0.29, 0.31, 0.6, 0.999]) {
    let met: Met | null = null
    let [count, last] = [0, -Infinity]
    // From noon to noon, always ready to meet one
    for (let t = eleven - 11 * 3_600_000; t < eleven + 13 * 3_600_000; t += 10_000) {
      met = tonight(met, t, roll)
      if (!mayMeet(met, t)) continue
      assert.ok(t >= eleven && t < eleven + 4 * 3_600_000, new Date(t).toISOString())
      assert.ok(t - last >= GHOST.restMs)
      met = { ...met, count: met.count + 1, at: t }
      last = t
      count++
    }
    counts.push(count)
    // The next night is drawn anew
    assert.ok(mayMeet(tonight(met, eleven + day, 0.5), eleven + day))
  }
  assert.deepEqual(counts, [0, 0, 1, 2, 3])
})
