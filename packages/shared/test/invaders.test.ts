import assert from 'node:assert/strict'
import { test } from 'node:test'
import { INV_GAP_MS, INV_H, INV_W, invCleared, invHit, invHp, invKind, invNext, invSize, invSpot, invStart } from '../src/index.ts'

test('invaders fly the same path for everybody, without jumps, and come into reach', () => {
  let run = invStart(12345, 1, 0)
  for (let wave = 1; wave <= 18; wave++) {
    const kind = invKind(wave)
    for (let i = 0; i < run.hp.length; i++) {
      let was = invSpot(run, i, 0)
      let seen = 0
      for (let t = 0; t < 40; t += 1 / 30) {
        const at = invSpot(run, i, t)
        assert.deepEqual(at, invSpot(run, i, t))
        if (at && was) {
          assert.ok(Number.isFinite(at.x) && Number.isFinite(at.y))
          // Crossing lanes wrap round, but only out of sight
          const jump = Math.hypot(at.x - was.x, at.y - was.y)
          if (jump > 26) assert.ok(kind === 'cross' && Math.min(at.x, was.x) < -10 && Math.max(at.x, was.x) > INV_W + 10, `wave ${wave} ${kind} invader ${i} jumps ${jump} at ${t}`)
        }
        if (at && at.x > 0 && at.x < INV_W && at.y > 0 && at.y < INV_H) seen++
        was = at
      }
      assert.ok(seen > 30, `wave ${wave} invader ${i} hardly shows`)
      assert.ok(invSize(run, i) > 10)
    }
    run = invNext(run, 1, 0)
  }
})
test('a wave is over when all are gone, and rocks also when they have passed', () => {
  const run = invStart(1, 2, 0)
  assert.equal(run.at, INV_GAP_MS)
  assert.ok(invHp(1, 4)[0] > invHp(1, 1)[0])
  assert.equal(invHit(run, 99, 1), false)
  assert.equal(invHit(run, 0, -5), false)
  assert.equal(invHit(run, 0, Number.NaN), false)
  assert.equal(invCleared(run, 1e9), false)
  run.hp.forEach((_, i) => assert.ok(invHit(run, i, 50)))
  assert.equal(invHit(run, 0, 1), false)
  assert.ok(invCleared(run, 0))
  const rocks = { ...run, wave: 4, hp: invHp(4, 1), at: 0 }
  assert.equal(invKind(4), 'rocks')
  assert.equal(invCleared(rocks, 10_000), false)
  assert.ok(invCleared(rocks, 60_000))
})
