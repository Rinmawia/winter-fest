import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dayShares, indiaDay, indiaDayStart } from '../src/index.ts'

test('a visit past midnight is shared out over both days', () => {
  const day = indiaDay(Date.UTC(2026, 11, 26, 12))
  const twelve = indiaDayStart(day)
  assert.deepEqual([indiaDay(twelve), indiaDay(twelve - 1)], [day, day - 1])
  assert.deepEqual(dayShares(twelve - 600_000, twelve + 1_800_000), [{ day: day - 1, share: 0.25 }, { day, share: 0.75 }])
  assert.deepEqual(dayShares(twelve, twelve + 5000), [{ day, share: 1 }])
  assert.deepEqual(dayShares(twelve, twelve), [{ day, share: 1 }])
})
