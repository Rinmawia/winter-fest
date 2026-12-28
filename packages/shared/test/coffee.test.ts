import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAFE_ITEMS, CAMP_ITEMS, COFFEE, COFFEE_GEAR, COFFEE_IN, FOODS, type Method, STEPS, STOCK, coffeeReady, freshBrew, gearFits, gearOf, goodPrice, inMug, isCounted, isGear, needsFor, readyAt, stepOf, stepped, tasteOf } from '../src/index.ts'

const HOWS = Object.keys(STEPS) as Method[]
/** Makes a coffee, letting go at `at` of the green each time: 0.5 is its middle. */
const make = (how: Method, at: number) => {
  let b = freshBrew(how)
  let now = 1000
  for (let s = stepOf(b); s; s = stepOf(b)) {
    now = Math.max(now, readyAt(b))
    b = stepped(b, s.zone ? s.zone[0] + (s.zone[1] - s.zone[0]) * at : 1, now)!
  }
  return { b, now }
}
test('the table and the gear are sold with the camping things, and the coffee itself is not', () => {
  for (const i of ['coffeeTable', 'coffeeBeans', ...COFFEE_GEAR] as const) assert.ok((CAMP_ITEMS as readonly string[]).includes(i) && isCounted(i) && goodPrice(i) === STOCK[i].price && STOCK[i].price > 0, i)
  for (const c of Object.values(COFFEE_IN)) assert.ok(FOODS[c] && goodPrice(c) === null && !(CAFE_ITEMS as readonly string[]).includes(c))
  assert.ok(inMug('mugCoffee') && !inMug('cupCoffee') && isGear('coffeeTable') && gearOf([], 'coffeeTable') === 1)
})
test('both ways take every step in turn, and end with four cups', () => {
  for (const how of HOWS) {
    assert.deepEqual(needsFor(how), how === 'mokaPot' ? ['grinder', how] : ['kettle', 'grinder', how])
    const { b, now } = make(how, 0.5)
    assert.deepEqual([b.cups, tasteOf(b), stepOf(b)], [COFFEE.cups, 'perfect', undefined])
    assert.ok(coffeeReady(b, Math.max(now, b.next)) && now >= 1000 + 18_000)
    assert.equal(stepped(b, 1, now + 1e6), null)
    assert.equal(tasteOf(make(how, 1.4).b), 'a little bitter')
  }
})
test('no water before it boils, and no next step while the coffee still blooms', () => {
  let b = stepped(stepped(freshBrew('pourOver'), 1, 1000)!, 1, 2000)!
  assert.equal(stepOf(b)!.key, 'rinse')
  assert.equal(stepped(b, 1, 1000 + COFFEE.boilMs - 1), null)
  b = stepped(stepped(b, 1, 1000 + COFFEE.boilMs)!, 0.6, 30_000)!
  assert.equal(stepped(b, 0.9, 30_001), null)
  assert.ok(stepped(b, 0.9, 30_000 + 8000)!.next === 48_000)
})
test('every green can be hit and missed on both sides', () => {
  for (const s of HOWS.flatMap((h) => STEPS[h])) if (s.act === 'hold') assert.ok(s.zone![0] > 0.1 && s.zone![1] < 1 && (s.zone![1] - s.zone![0]) * s.secs! > 0.4, s.key)
})
test('a table wants more room than a chair', () => {
  const at = [...Array(4000).keys()].map((i) => ({ x: -93 + Math.cos(i) * i * 0.004, z: 200 + Math.sin(i) * i * 0.004 })).find((p) => gearFits('coffeeTable', p.x, p.z, [], []))!
  assert.ok(at)
  assert.ok(gearFits('campChair', at.x, at.z, [], [{ kind: 'lantern', x: at.x + 0.6, z: at.z }]))
  assert.ok(!gearFits('coffeeTable', at.x, at.z, [], [{ kind: 'lantern', x: at.x + 0.6, z: at.z }]))
})
