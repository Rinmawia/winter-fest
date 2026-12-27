/** Diving, from the server's side: how long the air lasts with each kit, who may dive, and the gas tank. Needs `npm run dev` running with ADMIN_TOKEN=dev. SLOW=1 also breathes a whole tank empty (3 min). */
import assert from 'node:assert/strict'
import { Anim, DIVES, type DiveKit, type Pos, STOCK, STREAM, SWIM_Y, type StockItem, WATER, depthAt, hill } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const FEST: Pos = [20, 0, 48, 0, 0]
const deep = STREAM.reduce((a, b) => (hill(a.x, a.z) < hill(b.x, b.z) ? a : b))
const shallow = (() => {
  for (const p of STREAM) for (let k = 0; k < 1; k += 0.02) { const [x, z] = [p.x + p.half * k, p.z]; const d = depthAt(x, z, hill(x, z)); if (d > 0.8 && d < 1.4) return { x, z } }
  throw Error('no shallow water')
})()
const swim = (s: { x: number; z: number }, y = SWIM_Y): Pos => [s.x, y, s.z, 0, Anim.swim]
const tokens = { gear: crypto.randomUUID() }
const [breath, snorkel, gear, pal] = [new TestPlayer('Breath', FEST), new TestPlayer('Snorkel', FEST), new TestPlayer('Gear', FEST, tokens.gear), new TestPlayer('Friend', FEST)]
await Promise.all([breath, snorkel, gear, pal].map((p) => p.ready))
const coins = (p: TestPlayer, amount: number) => fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify({ action: 'coins', id: p.welcome.wallet, amount }) })
const buy = async (p: TestPlayer, item: StockItem) => { p.send({ t: 'buyStock', item }); return (await p.wait('stock', (m) => m.item === item)).n }
const mine = (p: TestPlayer, on: boolean) => p.wait('dive', (m) => m.id === p.id && !!m.dive === on)
const down = async (p: TestPlayer, kit: DiveKit) => { p.log = p.log.filter((m) => m.t !== 'dive'); p.send({ t: 'dive', kit }); return mine(p, true) }
const no = async (p: TestPlayer, kit: DiveKit, why: RegExp) => { p.log = p.log.filter((m) => m.t !== 'dive' && m.t !== 'notice'); p.send({ t: 'dive', kit }); await p.wait('notice', (m) => why.test(m.text)); await mine(p, false) }
await Promise.all([breath, snorkel, gear].map((p) => coins(p, 2000)))

breath.move(swim(deep))
await wait(300)
await no(breath, 'breath', /life jacket/)
ok('no dive without a life jacket')
breath.move(FEST)
await wait(300)
for (const p of [breath, snorkel, gear]) assert.equal(await buy(p, 'lifeJacket'), 1)
assert.equal(await buy(snorkel, 'snorkel'), 1)
assert.equal(await buy(gear, 'divingGear'), 1)
assert.equal((await gear.wait('stock', (m) => m.item === 'gasTank')).n, 1)
ok('a full gas tank comes with the diving gear')

breath.move(swim(shallow))
await wait(300)
await no(breath, 'breath', /shallow/)
ok('too shallow to dive')

for (const p of [breath, snorkel, gear, pal]) p.move(swim(deep))
await wait(300)
const start = Date.now()
const dives = await Promise.all([down(breath, 'breath'), down(snorkel, 'snorkel'), down(gear, 'gear')])
dives.forEach((m, i) => assert.ok(Math.abs(m.dive!.until - start - DIVES[(['breath', 'snorkel', 'gear'] as const)[i]].secs * 1000) < 1500))
ok('30 seconds on a breath, 60 with a snorkel, 180 with the gear')
await pal.wait('dive', (m) => m.id === gear.id && m.dive?.kit === 'gear')
const late = new TestPlayer('Late', FEST)
await late.ready
assert.equal(late.welcome.dives![snorkel.id].kit, 'snorkel')
ok('others see who dives, also those who come later')
for (const p of [breath, snorkel, gear]) p.move(swim(deep, WATER - 3))
await wait(500)
assert.ok(Math.abs(pal.at.get(gear.n)![1] - (WATER - 3)) < 0.1)
ok('and how deep they are')

// Eight seconds from the tank, and the rest is still there after a new visit
await wait(8000 - (Date.now() - start))
gear.send({ t: 'dive', kit: null })
const tank = (await mine(gear, false)).tank!
assert.ok(tank > 170 && tank < 173.5, `${tank}`)
gear.ws.close()
await wait(500)
const again = new TestPlayer('Gear', FEST, tokens.gear)
await again.ready
assert.equal(again.welcome.tank, tank)
assert.equal(again.welcome.stock!.gasTank ?? 0, 0)
ok('what is left in a tank stays in it')
again.move(swim(deep))
await wait(300)
const second = await down(again, 'gear')
assert.ok(Math.abs(second.dive!.until - Date.now() - tank * 1000) < 1500)
ok('the next dive goes on with the opened tank')

const over = async (p: TestPlayer, secs: number) => {
  p.log = p.log.filter((m) => m.t !== 'dive')
  await p.wait('dive', (m) => m.id === p.id && !m.dive, secs * 1000 + 3000 - (Date.now() - start))
  const took = (Date.now() - start) / 1000
  assert.ok(took > secs - 1 && took < secs + 2, `${took}`)
}
await Promise.all([over(breath, 30).then(() => ok('up again by themselves after 30 seconds')), over(snorkel, 60).then(() => ok('and after a minute with the snorkel'))])

if (process.env.SLOW) {
  // The server lets go of whoever says nothing for long, and a page always says where it is
  const still = setInterval(() => again.move(swim(deep, WATER - 3)), 5000)
  assert.equal((await again.wait('dive', (m) => m.id === again.id && !m.dive, 180_000)).tank, 0)
  clearInterval(still)
  await wait(300)
  await no(again, 'gear', /tank is empty/)
  ok('an empty tank is gone')
  again.move(FEST)
  await wait(300)
  again.log = again.log.filter((m) => m.t !== 'stock')
  assert.equal(await buy(again, 'gasTank'), 1)
  again.move(swim(deep))
  await wait(300)
  const third = await down(again, 'gear')
  assert.ok(Math.abs(third.dive!.until - Date.now() - 180_000) < 1500)
  assert.equal(third.tank, 180)
  ok(`a new one for ${STOCK.gasTank.price} coins gives three minutes again`)
}
for (const p of [breath, snorkel, again, pal, late]) p.ws.close()
console.log('all good')
