/** Api's ice cream: run against `wrangler dev` with COINS_DEMO and ADMIN_TOKEN=dev. */
import assert from 'node:assert/strict'
import { API, type ApiSales, STOCK } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const HOST = process.env.HOST ?? '127.0.0.1:8790'
const URL_ = `http://${HOST}/parties/festival/main`
const headers = { authorization: 'Bearer dev' }
const admin = async (body: object) => (await fetch(URL_, { method: 'POST', headers, body: JSON.stringify(body) })).json()
const sales = async () => ((await (await fetch(URL_, { headers })).json()) as { biz: { api: ApiSales } }).biz.api
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)
const { price } = STOCK[API.item]
assert.equal(price, 500)

const a = new TestPlayer('Sweet tooth', [0, 0, 56, 0, 0])
const b = new TestPlayer('Broke', [0, 0, 56.5, 0, 0])
await Promise.all([a.ready, b.ready])
const before = await sales()
assert.deepEqual([b.welcome.biz?.apiSold, b.welcome.biz?.apiRaised], [before.sold, before.coins])
await admin({ action: 'coins', id: a.welcome.wallet, amount: 2 * price })
const start = (await a.wait('coins', (m) => m.coins >= 2 * price)).coins
a.send({ t: 'buyStock', item: API.item })
assert.equal((await a.wait('stock', (m) => m.item === API.item)).n, 1)
assert.equal((await a.wait('coins', (m) => m.coins === start - price)).coins, start - price)
assert.match((await a.wait('notice', (m) => /go to Api/.test(m.text))).text, /500 coins go to Api/)
a.send({ t: 'buyStock', item: API.item })
await a.wait('stock', (m) => m.item === API.item && m.n === 2)
await b.wait('biz', (m) => m.apiSold === before.sold + 2 && m.apiRaised === before.coins + 2 * price)
ok('an ice cream costs 500 coins and says where they go, and everyone sees the count and the amount raised go up')

b.send({ t: 'buyStock', item: API.item })
assert.match((await b.wait('notice', (m) => /more coins/.test(m.text))).text, /more coins/)
const now = await sales()
assert.equal(now.sold - before.sold, 2)
assert.equal(now.coins - before.coins, 2 * price)
assert.equal(now.coinsToday - before.coinsToday, 2 * price)
assert.equal(now.recent[0].name, 'Sweet tooth')
const mine = now.buyers.find((x) => x.wallet === a.welcome.wallet)
assert.deepEqual([mine?.sold, mine?.coins], [2, 2 * price])
assert.ok(!now.buyers.some((x) => x.wallet === b.welcome.wallet))
ok('admins see what was sold, for how much, and to whom; a refused purchase is not counted')

const cook = new TestPlayer('Cook', [48, 0, 45, 0, 0])
await cook.ready
await admin({ action: 'coins', id: cook.welcome.wallet, amount: 100 })
await cook.wait('coins', (m) => m.coins >= 100)
cook.send({ t: 'buyStock', item: 'chaw' })
await cook.wait('stock', (m) => m.item === 'chaw')
cook.ws.close()
assert.equal((await sales()).sold, now.sold)
ok('other food is not counted as hers')

a.send({ t: 'eat', item: API.item })
assert.equal((await a.wait('stock', (m) => m.item === API.item && m.n === 1)).n, 1)
a.send({ t: 'give', to: b.id, item: API.item })
assert.equal((await b.wait('offer')).item, API.item)
b.send({ t: 'take', from: a.id, ok: true })
assert.equal((await b.wait('stock', (m) => m.item === API.item)).n, 1)
assert.equal((await sales()).sold, now.sold)
ok('it can be eaten or handed to a friend, which is not a sale')
a.ws.close(); b.ws.close()
console.log('all good')
process.exit(0)
