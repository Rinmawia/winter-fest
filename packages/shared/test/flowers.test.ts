import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BOUQUETS, FLOWER, FLOWERS, ITEMS, ITEM_PRICE, STOCK, STORE_STOCK, freshFor, goodPrice, isCounted, isFlower, isSingle } from '../src/index.ts'

const HOUR = 3_600_000
test('flowers cost 5 to 100 coins, bouquets more than single ones, and one can give them away', () => {
  const prices = FLOWERS.map((f) => STOCK[f].price)
  assert.deepEqual([Math.min(...prices), Math.max(...prices)], [5, 100])
  assert.ok(Math.min(...BOUQUETS.map((b) => STOCK[b].price)) > Math.max(...FLOWERS.filter(isSingle).map((f) => STOCK[f].price)))
  for (const f of FLOWERS) assert.ok(ITEMS[f].name && isCounted(f) && !ITEM_PRICE[f] && STORE_STOCK.includes(f) && goodPrice(f) === STOCK[f].price)
  assert.ok(!isFlower('flowerPots') && !isFlower('kite'))
})
test('they last a week, and say how long is left', () => {
  assert.equal(FLOWER.freshMs, 7 * 24 * HOUR)
  assert.deepEqual([FLOWER.freshMs, FLOWER.freshMs - 5000, 6.5 * 24 * HOUR, 24 * HOUR, 23.5 * HOUR, HOUR, 60_000, -5].map(freshFor), ['7 days', '7 days', '6 days', '1 day', '23 hours', '1 hour', 'less than an hour', 'less than an hour'])
})
