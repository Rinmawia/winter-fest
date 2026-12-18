import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stageNow } from '../src/stage.ts'

const videos = [{ id: 'a', secs: 100 }, { id: 'b', secs: 50 }]
test('the live stream comes first, then the latest videos in turn', () => {
  assert.deepEqual(stageNow({ live: { id: 'x', at: 0 }, videos }, 0), { id: 'x', at: null })
  assert.deepEqual(stageNow({ live: { id: 'x', at: 0 }, videos }, 0, ['x']), { id: 'a', at: 0 })
  assert.deepEqual(stageNow({ live: null, videos }, 99_900), { id: 'a', at: 99 })
  assert.deepEqual(stageNow({ live: null, videos }, 120_000), { id: 'b', at: 20 })
  assert.deepEqual(stageNow({ live: null, videos }, 150_000), { id: 'a', at: 0 })
  assert.deepEqual(stageNow({ live: null, videos }, 0, ['a']), { id: 'b', at: 0 })
  assert.equal(stageNow({ live: null, videos: [] }, 5), null)
  assert.equal(stageNow(null, 5), null)
})
