/** Flowers: run against `wrangler dev` with COINS_DEMO and ADMIN_TOKEN=dev. */
import assert from 'node:assert/strict'
import { FLOWER, type Pos } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const admin = (body: object) => fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify(body) })
const DAY = 86_400_000
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const near = (at: number, days: number) => assert.ok(Math.abs(at - Date.now() - days * DAY) < 20_000, `${(at - Date.now()) / DAY} days, not ${days}`)
const here: Pos = [2, 0, 30, 0, 0]
const token = crypto.randomUUID()
const a = new TestPlayer('Giver', here, token)
const b = new TestPlayer('Friend', [3, 0, 30, 0, 0])
await Promise.all([a.ready, b.ready])
const roses = (p: TestPlayer, count: number) => p.wait('stock', (m) => m.item === 'rose' && m.n === count)

a.send({ t: 'hold', item: 'rose', phone: 0 })
assert.equal((await b.wait('hold', (m) => m.id === a.id)).item, null)
a.send({ t: 'buyStock', item: 'roseBouquet' })
await admin({ action: 'coins', id: a.welcome.wallet, amount: 200 })
const had = (await a.wait('coins', (m) => m.why === 'admin')).coins
a.send({ t: 'buyStock', item: 'rose' })
const one = await roses(a, 1)
assert.equal(one.wilts!.length, 1)
near(one.wilts![0], FLOWER.days)
await a.wait('coins', (m) => m.coins === had - 10)
ok('a rose costs 10 coins, lasts a week, and nobody holds one they do not have')

await admin({ action: 'ageFlowers', id: a.welcome.wallet, days: 3 })
a.send({ t: 'buyStock', item: 'rose' })
const two = await roses(a, 2)
near(two.wilts![0], 4)
near(two.wilts![1], 7)
ok('each flower has a week of its own')

a.send({ t: 'give', to: b.id, item: 'rose' })
await b.wait('offer', (m) => m.item === 'rose')
b.send({ t: 'take', from: a.id, ok: true })
near((await roses(b, 1)).wilts![0], 7)
near((await roses(a, 1)).wilts![0], 4)
await admin({ action: 'ageFlowers', id: b.welcome.wallet, days: 2 })
b.send({ t: 'give', to: a.id, item: 'rose' })
await a.wait('offer', (m) => m.item === 'rose')
a.send({ t: 'take', from: b.id, ok: true })
await roses(b, 0)
near((await roses(a, 2)).wilts![1], 5)
ok('a gift is the freshest one, and keeps the days it has left')

a.send({ t: 'hold', item: 'rose', phone: 0 })
assert.equal((await b.wait('hold', (m) => m.id === a.id && m.item !== null)).item, 'rose')
await admin({ action: 'ageFlowers', id: a.welcome.wallet, days: 4 })
near((await a.wait('stock', (m) => m.item === 'rose' && m.n === 1 && m.wilts!.length === 1 && m.wilts![0] < Date.now() + 2 * DAY)).wilts![0], 1)
await admin({ action: 'ageFlowers', id: a.welcome.wallet, days: 0.99 })
a.send({ t: 'buyStock', item: 'lily' })
await a.wait('stock', (m) => m.item === 'lily' && m.n === 1)
await admin({ action: 'ageFlowers', id: a.welcome.wallet, days: 0.02 })
await roses(a, 0)
await a.wait('notice', (m) => m.text.includes('wilted'))
assert.equal((await b.wait('hold', (m) => m.id === a.id && m.item === null)).item, null)
ok('after a week it is gone, out of the hand too')

a.close()
const back = new TestPlayer('Giver', here, token)
await back.ready
assert.equal(back.welcome.stock!.lily, 1)
assert.equal(back.welcome.stock!.rose, 0)
assert.deepEqual(Object.keys(back.welcome.wilts!), ['lily'])
near(back.welcome.wilts!.lily![0], 6.98)
ok('coming back, the flowers and their days are still there')
back.close(); b.close()
process.exit(0)
