import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BOULDERS, CLIMB, FALLS, POS_BYTES, STEP, WATER, boulderStones, boulderTop, byCliff, canClimb, collide, footAt, gripAt, groundAt, hill, inFromRim, inStone, inWorld, packPos, unpackPos } from '../src/index.ts'

const middle = (i: number) => { const s = boulderStones[i]; return { x: s.x, z: s.z, y: boulderTop(s.x, s.z, 99)! } }
/** Up as far as it goes, 5 cm at a time. */
function climb(x: number, z: number, ry: number) {
  const p = { x, y: hill(x, z), z }
  collide(p)
  p.y = hill(p.x, p.z)
  const start = canClimb(p.x, p.y, p.z, ry)
  if (!start) return null
  const foot = footAt(p.x, p.z)
  let [at, y, out] = [start, p.y, 0]
  for (let i = 0; i < 300; i++) {
    const next = gripAt(at.x, y + 0.05, at.z, at.ry, foot)
    if (!next) break
    out = Math.max(out, Math.hypot(next.x - at.x, next.z - at.z))
    at = next
    y += 0.05
  }
  return { kind: start.kind, x: at.x, y, z: at.z, ry: at.ry, foot, step: out }
}

test('one can stand on the boulders, and nobody sinks into them or is thrown off', () => {
  let stood = 0
  BOULDERS.forEach((_, i) => {
    const m = middle(i)
    if (m.y === null) return
    stood++
    assert.ok(inStone(boulderStones[i], m.x, m.y - 0.05, m.z) && !inStone(boulderStones[i], m.x, m.y + 0.05, m.z), `top of ${i}`)
    assert.ok(Math.abs(groundAt(m.x, m.z, m.y) - m.y) < 0.01)
    const p = { ...m }
    collide(p)
    // Those at the edge of the valley only have a part one can be on
    if (Math.hypot(p.x - m.x, p.z - m.z) > 0.01) assert.ok(i < 9, `${i} throws one off`)
    // From below it is a rock, not a step
    const low = { x: m.x + 0.2, y: Math.min(hill(m.x, m.z), m.y - 0.6), z: m.z }
    if (low.y + STEP < m.y - 0.3) { collide(low); assert.ok(Math.hypot(low.x - m.x, low.z - m.z) > 0.3, `walked into ${i}`) }
  })
  assert.ok(stood > 40, `${stood}`)
})
test('stepping off a boulder is smooth, without a jump to the side', () => {
  for (const i of [3, 8, 34, 46]) {
    const p = inFromRim(middle(i))
    for (let k = 0; k < 120; k++) {
      const was = { ...p }
      p.x += 0.05
      collide(p)
      p.y = Math.max(groundAt(p.x, p.z, p.y), p.y - 0.12)
      assert.ok(Math.hypot(p.x - was.x, p.z - was.z) < 0.3, `${i} moved ${Math.hypot(p.x - was.x, p.z - was.z)}`)
    }
  }
})
test('a boulder can be climbed to its top', () => {
  const up = climb(13.2, 259.6, 0.15)
  assert.ok(up && up.kind === 'boulder')
  assert.ok(up.y > middle(7).y - 1.4, `${up.y} of ${middle(7).y}`)
  assert.ok(up.step < 0.6, `${up.step}`)
})
test('a cliff can be climbed a little way, and the server still hears of whoever is up there', () => {
  const up = climb(-9.6, 255.5, -1.2)
  assert.ok(up && up.kind === 'cliff')
  assert.ok(up.y - up.foot > CLIMB.cliff - 0.6 && up.y - up.foot < CLIMB.cliff + 0.1, `${up.y - up.foot}`)
  assert.ok(byCliff(up.x, up.z))
  const v = new DataView(new ArrayBuffer(POS_BYTES))
  packPos(v, 0, [up.x, up.y, up.z, up.ry, 9])
  const got = unpackPos(v, 0)
  assert.ok(byCliff(got[0], got[2], 0.3) && Math.abs(got[1] - up.y) < 0.12, `${got}`)
  assert.ok(!byCliff(-9, 285, 0.3) && !inWorld(-9, 285))
})
test('nothing to climb on flat ground, on a gentle bank, or in the falling water', () => {
  for (const [x, z] of [[0, 40], [-28, 150], [-60, 196], [-85, 45]]) for (let a = 0; a < 6.28; a += 0.5) assert.ok(canClimb(x, hill(x, z), z, a)?.kind !== 'cliff', `${x} ${z} ${a}`)
  assert.equal(gripAt(FALLS.x, WATER, FALLS.z - 1, 0, WATER), null)
})
