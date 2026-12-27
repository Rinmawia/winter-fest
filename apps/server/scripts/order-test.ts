/** Orders from the Store, brought by a rider or, up on the hill, by the Store itself. Needs `npm run dev` on a fresh state with COINS_DEMO, and nobody else connected. Takes a good minute. */
import assert from 'node:assert/strict'
import { ITEM_PRICE, JOBS, KITCHEN, type Pos, STOCK, STORE_DOOR, TLANG_PEAK, fareFor, hill, routeMetres } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const at = (x: number, z: number): Pos => [x, Math.round(hill(x, z) * 100) / 100, z, 0, 0]
const home = { x: 40, z: 60 }
const c = new TestPlayer('Cust', at(home.x, home.z))
const r = new TestPlayer('Rider', at(45, 60))
await Promise.all([c.ready, r.ready])
r.send({ t: 'jobSign', on: true })
await r.wait('rider', (m) => m.card.duty)
await fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify({ action: 'coins', id: c.welcome.wallet, amount: 1000 }) })
const had = (await c.wait('coins', (m) => m.why === 'admin')).coins

const skates = ITEM_PRICE.skates!
c.send({ t: 'jobAsk', kind: 'food', dishes: [{ item: 'tent', n: 2 }, { item: 'tent2', n: 1 }, { item: 'skates', n: 1 }, { item: 'popcorn', n: 1 }] })
const job = (await c.wait('job', (m) => m.job !== null)).job!
assert.deepEqual([job.from, job.fare], [STORE_DOOR, fareFor(routeMetres(STORE_DOOR, home))])
const coins = had - (job.fare + STOCK.tent.price + STOCK.tent2.price + skates)
await c.wait('coins', (m) => m.coins === coins)
r.send({ t: 'jobTake', id: job.id })
await c.wait('jobNews', (m) => /off to the Store/.test(m.text))
r.move(at(STORE_DOOR.x, STORE_DOOR.z))
await c.wait('job', (m) => m.job?.stage === 'drop', 8000)
// The 2 sleeper is bought in the Store meanwhile, so the one in the order is paid back
c.send({ t: 'buyStock', item: 'tent2' })
await c.wait('stock', (m) => m.item === 'tent2' && m.n === 1)
c.log = []
r.move(at(home.x + 1, home.z))
const done = await c.wait('jobDone', () => true, 12_000)
assert.deepEqual([done.free, done.helped], [['popcorn'], undefined])
assert.equal((await c.wait('stock', (m) => m.item === 'tent')).n, 1)
assert.ok((await c.wait('owned')).items.includes('skates'))
assert.ok(!c.log.some((m) => m.t === 'stock' && m.item === 'tent2'))
assert.equal((await c.wait('coins', (m) => m.why === 'jobBack')).coins, coins)
ok('a rider brings a tent, skates and free popcorn from the Store, and a second tent of a size is paid back')
c.send({ t: 'jobAsk', kind: 'food', dishes: [{ item: 'tent', n: 1 }] })
await c.wait('notice', (m) => /already have 1 sleeper tent/.test(m.text))
ok('a tent one has cannot be ordered again')

c.send({ t: 'jobAsk', kind: 'food', dishes: [{ item: 'skates', n: 1 }] })
await c.wait('notice', (m) => /already have Roller skates/.test(m.text))
ok('nothing one has for good can be ordered twice')

c.move(at(TLANG_PEAK.x, TLANG_PEAK.z))
await wait(400)
c.send({ t: 'buyStock', item: 'rawChicken' })
await c.wait('notice', (m) => /closed up on the hill/.test(m.text))
c.send({ t: 'unlock', item: 'hoverboard' })
await c.wait('notice', (m) => /closed up on the hill/.test(m.text))
ok('the Store sells nothing up on the hill')

c.log = []
c.send({ t: 'jobAsk', kind: 'food', dishes: [{ item: 'rawChicken', n: 1 }, { item: 'thingpui', n: 1 }] })
const up = (await c.wait('job', (m) => m.job !== null)).job!
assert.deepEqual([up.from, up.fare], [KITCHEN, fareFor(routeMetres(KITCHEN, TLANG_PEAK))])
await wait(JOBS.helpMs + 2500)
assert.ok(!c.log.some((m) => m.t === 'jobDone'))
ok('with a rider on duty the order waits for them')
r.send({ t: 'jobDuty', on: false })
const sent = await c.wait('jobDone')
assert.equal(sent.helped, true)
assert.equal((await c.wait('stock', (m) => m.item === 'rawChicken')).n, 1)
assert.equal((await c.wait('stock', (m) => m.item === 'thingpui')).n, 1)
assert.ok(!c.log.some((m) => m.t === 'coins' && m.why === 'jobBack'))
ok('without one, the Store sends the order up itself')

c.log = []
c.move(at(home.x, home.z))
await wait(400)
c.send({ t: 'jobAsk', kind: 'food', dishes: [{ item: 'rawChicken', n: 1 }] })
await c.wait('job', (m) => m.job !== null)
c.send({ t: 'jobOff' })
await c.wait('coins', (m) => m.why === 'jobBack')
c.send({ t: 'buyStock', item: 'rawChicken' })
await c.wait('notice', (m) => /^Got a/.test(m.text))
ok('back down at the fest the Store is open again')
process.exit(0)
