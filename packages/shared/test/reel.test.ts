import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type MomentInfo, REEL, bestOf, dayOf, lookTakes, nextLook, nextReel, reelSecs } from '../src/index.ts'

const m = (id: number, score: number, more: Partial<MomentInfo> = {}): MomentInfo => ({ id, ts: Date.UTC(2026, 11, 25, 6) + id * 3_600_000, ms: 10_000, area: 'pit', kind: 'dance', who: `p${id}`, with: [], people: 1, score, ...more })

test('a reel is 30 to 60 seconds, whatever number of clips is allowed', () => {
  for (let n: number = REEL.least; n <= REEL.most; n++) {
    assert.ok(reelSecs(n) <= REEL.clip)
    assert.ok(n * reelSecs(n) >= 29.99 && n * reelSecs(n) <= 60)
  }
})
test('the best one opens, the others follow in time', () => {
  assert.deepEqual(bestOf([m(3, 5), m(1, 4), m(2, 9)]).map((x) => x.id), [2, 1, 3])
  assert.equal(bestOf(Array.from({ length: 30 }, (_, i) => m(i, 5))).length, REEL.night)
  assert.deepEqual(bestOf([]), [])
})
test('people and places take turns', () => {
  const same = [m(1, 9, { who: 'a' }), m(2, 8.9, { who: 'a' }), m(3, 5, { who: 'b', area: 'arcade', kind: 'pose' })]
  assert.deepEqual(bestOf(same, 2).map((x) => x.id), [1, 3])
})
test('nights go by India', () => {
  const late = Date.parse('2026-12-25T23:50:00+05:30')
  assert.equal(dayOf(late), '2026-12-25')
  assert.equal(nextReel(late), Date.parse('2026-12-26T00:10:00+05:30'))
  assert.equal(nextReel(nextReel(late)), Date.parse('2026-12-27T00:10:00+05:30'))
})
test('the server looks every hour, and the reel is one of those looks', () => {
  const at = Date.parse('2026-12-25T20:15:00+05:30')
  assert.equal(nextLook(at), Date.parse('2026-12-25T21:10:00+05:30'))
  assert.equal(nextLook(nextLook(at)), Date.parse('2026-12-25T22:10:00+05:30'))
  assert.equal(nextLook(Date.parse('2026-12-25T23:50:00+05:30')), nextReel(at))
})
test('no look and no day takes more than it may', () => {
  for (const day of REEL.auto) {
    let done = 0
    for (let h = 0; h < 24; h++) { const n = lookTakes(day, done); assert.ok(n >= 0 && n <= REEL.most); done += n }
    assert.ok(done <= day)
  }
  assert.equal(lookTakes(24, 0), 4)
  assert.equal(lookTakes(24, 30), 0)
})
