import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PILE, dealPile, legendOf, pileFar, pilePrice, priceOf, RN_LAP } from '../src/index.ts'

test('a pile holds a few cheap finds between old clothes', () => {
  let skins = 0
  for (let i = 0; i < 4000; i++) {
    const pile = dealPile([])
    assert.equal(pile.length, PILE.count)
    assert.equal(new Set(pile.map((p) => p.key)).size, PILE.count)
    const finds = pile.filter((p) => p.price)
    const skin = finds.filter((p) => legendOf(p.key))
    skins += skin.length
    assert.ok(finds.length - skin.length >= PILE.finds[0] && finds.length - skin.length <= PILE.finds[1])
    assert.ok(!pile[0].price && !pile[1].price)
    for (const f of finds) assert.ok(f.price! <= priceOf(f.key)! * (legendOf(f.key) ? 0.5 : 0.3) + 5, f.key)
    for (const p of pile) if (!p.price) assert.ok(!priceOf(p.key), `${p.key} is a store piece without a price`)
  }
  assert.ok(Math.abs(skins / 4000 - PILE.skin) < 0.025, `${skins}`)
})
test('nothing they own turns up, and someone who owns it all still gets a pile', () => {
  const all = Array.from({ length: 3000 }, () => dealPile([])).flat().filter((p) => p.price).map((p) => p.key)
  const pile = dealPile([...new Set(all)])
  assert.ok(pile.length > 10)
  assert.ok(pile.every((p) => !all.includes(p.key)))
})
test('prices and distance', () => {
  assert.equal(pilePrice(400, 80), 80)
  assert.equal(pilePrice(1000, 50), 500)
  assert.equal(pileFar(PILE.x + RN_LAP * 2 + 3, PILE.z), 3)
})
