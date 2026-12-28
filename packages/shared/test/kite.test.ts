import assert from 'node:assert/strict'
import { test } from 'node:test'
import { POSES, poseBits, poseOf, CREST, DIP, ITEM_PRICE, KITE, KITE_KINDS, KITE_PATTERNS, KITE_SHAPES, KITE_SNAP, PhoneBit, REELS, STOCK, isCounted, kiteSeed, kiteSeedOf, reelOf, snapAfter, TLANG_FOOT, TLANG_PEAK, hill, kiteAt, kiteDesign, kiteOk, kiteUp } from '../src/index.ts'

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
test('the string snaps in 5 of 100 flights, and never right away', () => {
  const all = Array.from({ length: 1000 }, (_, i) => snapAfter(i / 1000, (i % 7) / 7))
  const gone = all.filter(Number.isFinite)
  assert.equal(gone.length, 50)
  assert.ok(gone.every((ms) => ms >= KITE_SNAP.from && ms <= KITE_SNAP.to))
})

test('a selfie pose shares the number with everything else the phone does', () => {
  for (const code of [0, ...POSES.map((p) => p.code)]) for (const no of [0, KITE_KINDS - 1]) {
    const phone = PhoneBit.selfie + PhoneBit.light + PhoneBit.kite + 7 * PhoneBit.reel + no * PhoneBit.kiteNo + poseBits(code)
    assert.equal(poseOf(phone), code)
    assert.ok((phone & 3) === PhoneBit.selfie && phone & PhoneBit.light && kiteUp({ hold: KITE, phone }) && reelOf(phone) === 7)
    assert.equal(kiteSeedOf({ tag: 'a', phone }), kiteSeed('a', no))
  }
  assert.equal(poseOf(PhoneBit.selfie), 0)
})
