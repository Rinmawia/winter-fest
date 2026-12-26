import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GHOST, STRETCHED, hill, haunts, onTlang, solidAt, zoneAt } from '../src/index.ts'

const T = Date.UTC(2026, 11, 26, 16)

test('ghosts stand on the hill where one can walk, clear of trees, and the same for everybody', () => {
  const kinds = new Set<string>()
  for (let i = 0; i < 200; i++) {
    const list = haunts(T + i * GHOST.everyMs, true)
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
  for (let i = 0; i < 4000; i++) if (haunts(T + i * GHOST.everyMs).length) some++
  assert.ok(some / 4000 > 0.35 && some / 4000 < 0.75, `${some / 4000}`)
})
