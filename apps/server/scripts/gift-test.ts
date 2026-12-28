/** Skins as gifts: run against `wrangler dev` with COINS_DEMO and ADMIN_TOKEN=dev. */
import assert from 'node:assert/strict'
import { LEGENDS, legendKey, randomLook } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const admin = (body: object) => fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify(body) })
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const a = new TestPlayer('Giver', [2, 0, 30, 0, 0])
const b = new TestPlayer('Friend', [3, 0, 30, 0, 0])
const c = new TestPlayer('Third', [4, 0, 30, 0, 0])
await Promise.all([a.ready, b.ready, c.ready])
const phung = legendKey('phung')
const lal = legendKey('lal')
const notice = (p: TestPlayer, has: string) => p.wait('notice', (m) => m.text.includes(has))
const give = (to: TestPlayer, key: string, more: { wrap?: boolean; buy?: boolean } = {}) => a.send({ t: 'gift', to: to.id, key, ...more })
/** The rate limit lets five gifts through at once. */
const rest = () => new Promise((r) => setTimeout(r, 6500))

give(b, phung, { buy: true })
await notice(a, 'more coins')
give(b, phung)
await notice(a, 'not yours')
await assert.rejects(b.wait('gift', () => true, 400))
ok('no gift without the coins, or without owning it')

await admin({ action: 'coins', id: a.welcome.wallet, amount: 2000 })
const had = (await a.wait('coins', (m) => m.why === 'admin')).coins
await rest()
give(b, 'hat.bow', { buy: true })
await assert.rejects(b.wait('gift', () => true, 400))
ok('only skins are bought as gifts')
// Whatever else came in for joining is not what is counted below
a.log = a.log.filter((m) => m.t !== 'coins')

give(b, phung, { buy: true })
assert.deepEqual(await b.wait('gift'), { t: 'gift', from: a.id, key: phung, buy: true })
b.send({ t: 'takeGift', from: a.id, ok: false })
await notice(a, 'not charged')
await assert.rejects(a.wait('coins', () => true, 400))
ok('saying no costs nothing')

give(b, phung, { buy: true, wrap: true })
assert.equal((await b.wait('gift')).key, '')
b.send({ t: 'takeGift', from: a.id, ok: true })
await b.wait('owned', (m) => m.items.includes(phung))
assert.equal((await b.wait('unwrap')).key, phung)
assert.equal((await a.wait('gifted')).paid, LEGENDS.phung.price)
const left = had - LEGENDS.phung.price
assert.equal((await a.wait('coins')).coins, left)
b.send({ t: 'takeGift', from: a.id, ok: true })
await assert.rejects(a.wait('coins', () => true, 400))
assert.ok(!a.log.some((m) => m.t === 'owned' && m.items.includes(phung)))
ok('a wrapped skin is paid once, by the giver, and only the friend has it')

b.send({ t: 'look', name: 'Friend', look: { ...randomLook(), legend: 'phung' } })
await c.wait('look', (m) => m.id === b.id && m.look.includes('*'))
ok('the friend can wear it')

await rest()
give(b, phung, { buy: true })
await notice(a, 'already has a Phung skin')
// Two offers, and the coins for only one of them
give(b, lal, { buy: true })
give(c, legendKey('lalruanga'), { buy: true })
await b.wait('gift'); await c.wait('gift')
c.send({ t: 'takeGift', from: a.id, ok: true })
assert.equal((await a.wait('coins')).coins, left - LEGENDS.lalruanga.price)
b.send({ t: 'takeGift', from: a.id, ok: true })
await notice(b, 'no longer available')
await notice(a, 'no longer have enough')
ok('one they have is refused, and the same coins are never spent twice')

b.send({ t: 'gift', to: c.id, key: phung })
await c.wait('gift', (m) => m.key === phung && !m.buy)
c.send({ t: 'takeGift', from: b.id, ok: true })
await c.wait('owned', (m) => m.items.includes(phung))
await b.wait('owned', (m) => !m.items.includes(phung))
await c.wait('look', (m) => m.id === b.id && !m.look.includes('*'))
ok('a skin of your own can be passed on, and comes off you')
a.close(); b.close(); c.close()
process.exit(0)
