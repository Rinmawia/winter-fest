import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CARGO, CRAFTS, type Craft, FLOATIES, FLOATY, FLOATY_SLOTS, ITEMS, RIVER_ITEMS, STOCK, STREAM, anchoredAt, canTake, craftAt, craftSeat, driftAt, isCargo, keepAfloat, launchSpot, slotAt, toStream,
} from '../src/index.ts'

test('the current carries every floaty down the river, and none gets stuck on the way', () => {
  for (const kind of FLOATIES) for (let id = 2; id < 5; id++) for (const from of [0.95, 0.6, 0.35]) for (const side of [-0.7, 0, 0.7]) {
    const p0 = STREAM[Math.floor((STREAM.length - 1) * from)]
    const l = toStream(p0.x, p0.z)
    const p = { x: p0.x + l.uz * side * p0.half, z: p0.z - l.ux * side * p0.half }
    keepAfloat(p, kind)
    let t = id * 97
    const begin = t
    const dt = 0.4
    for (; t < begin + 1500 && toStream(p.x, p.z).s > 34; t += dt) {
      const v = driftAt(kind, id, p.x, p.z, t)
      assert.ok(Math.hypot(v.x, v.z) < 1.3)
      p.x += v.x * dt; p.z += v.z * dt
      keepAfloat(p, kind)
    }
    const s = toStream(p.x, p.z).s
    assert.ok(s <= 34, `${kind} ${id} from ${from} ${side} is stuck at ${p.x.toFixed(1)} ${p.z.toFixed(1)}`)
    // Down there it wanders about, but stays in the river
    const seen = [p.x, p.x]
    for (const end = t + 300; t < end; t += dt) {
      const v = driftAt(kind, id, p.x, p.z, t)
      p.x += v.x * dt; p.z += v.z * dt
      keepAfloat(p, kind)
      seen[0] = Math.min(seen[0], p.x); seen[1] = Math.max(seen[1], p.x)
    }
    assert.ok(toStream(p.x, p.z).out < -CRAFTS[kind].r + 0.2 && seen[1] - seen[0] > 0.5, `${kind} ${id}`)
  }
})
test('an anchored floaty swings a little where it was left', () => {
  const c: Craft = { id: 5, kind: 'floaty', crew: [null], p: [-44, 150, 1], anchor: 1000 }
  assert.deepEqual(anchoredAt(c, 1000), { x: -44, z: 150, ry: 1 })
  let far = 0
  for (let t = 0; t < 600_000; t += 700) { const a = anchoredAt(c, 1000 + t); far = Math.max(far, Math.hypot(a.x + 44, a.z - 150)) }
  assert.ok(far > 0.15 && far <= FLOATY.sway * 1.5, `${far}`)
})
test('seats and slots lie on the floaty, and nobody lies on a slot', () => {
  for (const kind of FLOATIES) {
    const k = CRAFTS[kind]
    const { speaker, cups } = FLOATY_SLOTS[kind]
    assert.equal(k.seats.length, { floaty: 1, floaty2: 2, floaty4: 4 }[kind])
    for (const [left, , ahead] of [speaker, ...cups]) assert.ok(Math.abs(left) < k.wide / 2 && Math.abs(ahead) < k.long / 2)
    for (const [ahead, left, turn = 0] of k.seats) {
      const head = ahead - Math.cos(turn) * 1.75
      assert.ok(Math.abs(ahead) < k.long / 2 && Math.abs(head) < k.long / 2, kind)
      for (const c of cups) assert.ok(Math.abs(c[0] - left) > 0.5)
    }
    const at = craftSeat(kind, 3, 4, 0.7, 0)
    const back = craftAt(kind, at.x, at.z, 0.7)
    assert.ok(Math.hypot(back.x - 3, back.z - 4) < 1e-9)
    assert.ok(RIVER_ITEMS.includes(kind) && STOCK[kind].price > 0 && ITEMS[kind].name === k.name)
    assert.ok(launchSpot(kind, -60, 187))
  }
  const s = slotAt({ x: 1, z: 2, ry: Math.PI / 2 }, [1, 0, 2])
  assert.ok(Math.hypot(s.x - 3, s.z - 1) < 1e-9)
})
test('drinks are for everybody aboard, and the rest for whoever put it there', () => {
  assert.ok(canTake('riceBeer', 'a', 'b') && !canTake('lantern', 'a', 'b') && canTake('lantern', 'a', 'a'))
  assert.ok(isCargo('mugTea') && isCargo('rose') && !isCargo('tent') && !isCargo('speaker'))
  assert.equal(new Set(CARGO).size, CARGO.length)
})
