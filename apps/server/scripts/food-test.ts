/** Thingpui Dawr food: run against `wrangler dev` with COINS_DEMO and ADMIN_TOKEN=dev. */
import assert from 'node:assert/strict'
import { STOCK } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const HOST = process.env.HOST ?? '127.0.0.1:8790'
const admin = async (body: object) => (await fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify(body) })).json()
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)

const a = new TestPlayer('Cook', [48, 0, 45, 0, 0])
const b = new TestPlayer('Friend', [48, 0, 45.5, 0, 0])
await Promise.all([a.ready, b.ready])
await admin({ action: 'coins', id: a.welcome.wallet, amount: 100 })
const start = (await a.wait('coins', (m) => m.why === 'admin')).coins
a.send({ t: 'buyStock', item: 'chhangban' })
assert.equal((await a.wait('stock', (m) => m.item === 'chhangban')).n, 1)
a.send({ t: 'buyStock', item: 'chhangban' })
assert.equal((await a.wait('stock', (m) => m.item === 'chhangban')).n, 2)
assert.equal((await a.wait('coins', (m) => m.coins === start - 2 * STOCK.chhangban.price)).coins, start - 20)
ok(`chhangban costs ${STOCK.chhangban.price} coins and is kept as a count`)

a.send({ t: 'eat', item: 'chhangban' })
assert.equal((await a.wait('stock', (m) => m.item === 'chhangban')).n, 1)
ok('eating one uses it up')

a.send({ t: 'give', to: b.id, item: 'chhangban' })
assert.equal((await b.wait('offer')).item, 'chhangban')
b.send({ t: 'take', from: a.id, ok: true })
assert.equal((await b.wait('stock', (m) => m.item === 'chhangban')).n, 1)
assert.equal((await a.wait('stock', (m) => m.item === 'chhangban')).n, 0)
assert.equal((await a.wait('gave')).item, 'chhangban')
ok('handing one to a friend moves it from your stock to theirs')

a.send({ t: 'give', to: b.id, item: 'chhangban' })
assert.equal((await a.wait('stock', (m) => m.item === 'chhangban')).n, 0)
b.send({ t: 'eat', item: 'chhangban' })
assert.equal((await b.wait('stock', (m) => m.item === 'chhangban')).n, 0)
ok('none left means nothing to give, and the friend can eat theirs')
const far = new TestPlayer('Far', [0, 0, 40, 0, 0])
await far.ready
far.send({ t: 'buyStock', item: 'chaw' })
await far.wait('notice', (m) => /Taxi & food/.test(m.text))
assert.ok(!far.log.some((m) => m.t === 'stock'))
ok('away from the counter food is only sold through Taxi & food')
far.ws.close(); a.ws.close(); b.ws.close()
console.log('all good')
process.exit(0)
