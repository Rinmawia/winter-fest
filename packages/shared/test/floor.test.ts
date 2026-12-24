import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ANIM_MAX, DANCES, FLOOR, FLOOR_MOVES, RN, RN_LAP, floorFar } from '../src/index.ts'

test('the dance floor is found on every lap of the street', () => {
  for (const lap of [-2, -1, 0, 1, 2]) {
    assert.ok(floorFar(FLOOR.x + lap * RN_LAP, FLOOR.z) < 0)
    assert.ok(Math.abs(floorFar(FLOOR.x + lap * RN_LAP + FLOOR.w / 2 + 3, FLOOR.z) - 3) < 1e-9)
  }
  assert.ok(FLOOR.x - FLOOR.w / 2 > RN.x0 && FLOOR.x + FLOOR.w / 2 < RN.x1)
})
test('its moves fit the wire and go on until you walk', () => {
  assert.equal(new Set(FLOOR_MOVES.map((m) => m.code)).size, FLOOR_MOVES.length)
  for (const m of FLOOR_MOVES) { assert.ok(m.code <= ANIM_MAX && ANIM_MAX < 64); assert.ok(DANCES.includes(m.code), m.name) }
})
