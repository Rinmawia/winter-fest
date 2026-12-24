/** The secondhand pile, and paying again for a store item that was given away: run against `wrangler dev` with COINS_DEMO and ADMIN_TOKEN=dev, on a fresh state. */
import assert from 'node:assert/strict'
import { PILE, legendOf, priceOf } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const HOST = process.env.HOST ?? '127.0.0.1:8790'
const admin = async (body: object) => (await fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify(body) })).json()
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)

const token = crypto.randomUUID()
const a = new TestPlayer('Digger', [48, 0, 45, 0, 0], token)
const b = new TestPlayer('Friend', [48, 0, 45, 0, 0])
await Promise.all([a.ready, b.ready])
a.send({ t: 'pile' })
await a.wait('notice', (m) => /over for now/.test(m.text))
await admin({ action: 'noVehicles', on: true })
a.send({ t: 'pile' })
await a.wait('notice', (m) => /Walk up/.test(m.text))
ok('no digging while the zone is off, or from far away')

for (const p of [a, b]) p.move([PILE.x, 0, PILE.z - 3, 0, 0])
await wait(2300)
a.send({ t: 'pile' })
const pile = await a.wait('pile')
assert.equal(pile.things.length, PILE.count)
assert.equal(pile.next - pile.at, PILE.everyMs)
const finds = pile.things.filter((x) => x.price)
assert.ok(finds.length >= PILE.finds[0])
a.send({ t: 'pile' })
assert.deepEqual((await a.wait('pile')).things, pile.things)
const again = new TestPlayer('Digger', [PILE.x, 0, PILE.z - 3, 0, 0], token)
await again.ready
again.send({ t: 'pile' })
assert.deepEqual((await again.wait('pile')).things, pile.things)
ok('digging again or coming back gives the same pile')

const find = finds.find((x) => !legendOf(x.key))!
await admin({ action: 'coins', id: a.welcome.wallet, amount: -a.welcome.coins })
a.send({ t: 'pileBuy', item: find.key })
await a.wait('notice', (m) => /more coins/.test(m.text))
await admin({ action: 'coins', id: a.welcome.wallet, amount: 5000 })
const had = (await a.wait('coins', (m) => m.why === 'admin' && m.coins >= 5000)).coins
await wait(2100)
a.send({ t: 'pileBuy', item: find.key })
assert.equal((await a.wait('coins', (m) => m.why === 'item')).coins, had - find.price!)
assert.ok((await a.wait('owned')).items.includes(find.key))
ok(`a find that is ${priceOf(find.key)} in the store costs ${find.price}`)

const junk = pile.things.find((x) => !x.price)!
await wait(2100)
a.send({ t: 'pileBuy', item: junk.key })
await a.wait('notice', (m) => /gone/.test(m.text))
await wait(2100)
a.send({ t: 'pileBuy', item: 'legend.nobody' })
await a.wait('notice', (m) => /gone/.test(m.text))
await wait(2100)
b.send({ t: 'pileBuy', item: finds[0].key })
await b.wait('notice', (m) => /gone/.test(m.text))
ok('only finds out of your own pile are for sale')

a.send({ t: 'gift', to: b.id, key: find.key })
await b.wait('gift')
b.send({ t: 'takeGift', from: a.id, ok: true })
await a.wait('gifted')
await wait(2100)
a.log = a.log.filter((m) => m.t !== 'coins')
a.send({ t: 'pileBuy', item: find.key })
await a.wait('notice', (m) => /already bought/.test(m.text))
assert.ok(!a.log.some((m) => m.t === 'coins'))
ok('each find is sold once, also after it was given away')

// From the store: bought, given away, bought again
const price = priceOf('skates')!
const buy = async () => {
  a.send({ t: 'unlock', item: 'skates' })
  assert.ok((await a.wait('owned', (m) => m.items.includes('skates'))).items)
  return (await a.wait('coins', (m) => m.why === 'item')).coins
}
const first = await buy()
a.log = a.log.filter((m) => m.t !== 'owned')
a.send({ t: 'gift', to: b.id, key: 'skates' })
await b.wait('gift')
b.send({ t: 'takeGift', from: a.id, ok: true })
await a.wait('gifted')
a.log = a.log.filter((m) => m.t !== 'owned')
assert.equal(await buy(), first - price)
await wait(1000)
a.send({ t: 'unlock', item: 'skates' })
await wait(1000)
assert.ok(!a.log.some((m) => m.t === 'coins'))
ok('a store item given away and bought again is paid for again, and never twice while you have it')
await admin({ action: 'noVehicles', on: false })
process.exit(0)
