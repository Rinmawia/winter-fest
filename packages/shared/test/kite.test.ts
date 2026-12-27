import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CREST, DIP, ITEM_PRICE, KITE, KITE_KINDS, KITE_PATTERNS, KITE_SHAPES, PhoneBit, REELS, REEL_START, STOCK, isCounted, kiteSeed, kiteSeedOf, reelOf, snapChance, TLANG_FOOT, TLANG_PEAK, hill, kiteAt, kiteDesign, kiteOk, kiteUp } from '../src/index.ts'

const tags = Array.from({ length: 400 }, (_, i) => (i * 7919).toString(16).padStart(12, '0'))
test('a kite costs 10 coins, each', () => { assert.equal(STOCK[KITE].price, 10); assert.ok(isCounted(KITE) && !ITEM_PRICE[KITE]) })
test('everybody has a kite of their own, always the same one', () => {
  assert.deepEqual(kiteDesign('a1b2c3d4e5f6'), kiteDesign('a1b2c3d4e5f6'))
  const all = tags.map(kiteDesign)
  assert.equal(new Set(all.map((d) => JSON.stringify(d))).size, tags.length)
  for (const d of all) for (const c of d.colors) assert.match(c, /^#[0-9a-f]{6}$/)
  assert.equal(new Set(all.map((d) => d.shape)).size, KITE_SHAPES.length)
  assert.equal(new Set(all.map((d) => d.pattern)).size, KITE_PATTERNS.length)
})
test('it flies on the peak only', () => {
  for (const p of [TLANG_PEAK, DIP, { x: CREST.x1, z: CREST.z1 }, { x: TLANG_PEAK.x + 10, z: TLANG_PEAK.z }]) assert.ok(kiteOk(p.x, p.z), `${p.x} ${p.z}`)
  for (const [x, z] of [[0, 0], [TLANG_FOOT.x, TLANG_FOOT.z], [-96.5, 151], [TLANG_PEAK.x - 40, TLANG_PEAK.z]]) assert.ok(!kiteOk(x, z), `${x} ${z}`)
})
test('it is up only while it is held', () => {
  assert.ok(kiteUp({ hold: KITE, phone: PhoneBit.kite }))
  assert.ok(kiteUp({ hold: KITE, phone: PhoneBit.kite + PhoneBit.look }))
  assert.ok(!kiteUp({ hold: null, phone: PhoneBit.kite }) && !kiteUp({ hold: KITE, phone: PhoneBit.light }) && !kiteUp(undefined))
})
test('it stays downwind, over the ground, and moves gently', () => {
  for (const tag of tags.slice(0, 40)) for (const { x, z } of [TLANG_PEAK, DIP, { x: CREST.x1, z: CREST.z1 }]) for (const reel of REELS) for (let t = 0; t < 120_000; t += 5300) {
    const k = kiteAt(tag, t, reel)
    assert.ok(k.x > reel * 0.5, 'east of the hand')
    assert.ok(hill(x, z) + 1.4 + k.y > hill(x + k.x, z + k.z) + reel * 0.25, 'clear of the ground')
    const n = kiteAt(tag, t + 100, reel)
    assert.ok(Math.hypot(n.x - k.x, n.y - k.y, n.z - k.z) < 1.2)
  }
})
test('the next kite after a lost one looks different', () => {
  const all = Array.from({ length: KITE_KINDS }, (_, i) => JSON.stringify(kiteDesign(kiteSeed('a1b2c3d4e5f6', i))))
  assert.equal(new Set(all).size, KITE_KINDS)
})
test('the string and the kite fit into one number beside the phone', () => {
  for (let reel = 0; reel < REELS.length; reel++) for (const no of [0, 1, 31]) {
    const phone = PhoneBit.light + PhoneBit.kite + reel * PhoneBit.reel + no * PhoneBit.kiteNo
    assert.equal(reelOf(phone), reel)
    assert.equal(kiteSeedOf({ tag: 'abc', phone }), kiteSeed('abc', no))
    assert.ok(phone & PhoneBit.light && !(phone & 3) && kiteUp({ hold: KITE, phone }))
  }
})
test('a longer string snaps sooner', () => {
  REELS.forEach((_, i) => assert.ok(!i || snapChance(i) > snapChance(i - 1)))
  assert.ok(Math.abs(snapChance(0) - 0.01) < 1e-9 && Math.abs(snapChance(REELS.length - 1) - 0.15) < 1e-9 && snapChance(REEL_START) < 0.06)
})
