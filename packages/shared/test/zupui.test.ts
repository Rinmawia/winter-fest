import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAFE_ITEMS, CAMP_ITEMS, FOODS, ITEMS, POTS, POT_ITEMS, STOCK, ZUPUI_IN, gearFits, goodPrice, inMug, isCounted, isGear, isPot, isRiceBeer } from '../src/index.ts'

test('the pots cost what Rin asked, and stand like the other camping gear', () => {
  assert.deepEqual([STOCK.zupui5.price, STOCK.zupui10.price, POTS.zupui5.refill, POTS.zupui10.refill], [200, 340, 80, 120])
  for (const p of POT_ITEMS) assert.ok(isPot(p) && isGear(p) && isCounted(p) && (CAMP_ITEMS as readonly string[]).includes(p) && goodPrice(p) === STOCK[p].price && ITEMS[p].name)
  assert.equal(gearFits('zupui10', 0, 0, [], []), false)
})
test('Zupui is rice beer, only comes out of a pot, and leaves you your mug', () => {
  for (const c of Object.values(ZUPUI_IN)) assert.ok(isRiceBeer(c) && FOODS[c] && goodPrice(c) === null && !(CAFE_ITEMS as readonly string[]).includes(c))
  assert.ok(isRiceBeer('riceBeer') && !isRiceBeer('mugTea') && inMug('mugZupui') && inMug('mugTea') && !inMug('cupZupui'))
})
