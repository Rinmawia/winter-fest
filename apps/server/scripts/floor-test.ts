/** The dance floor: run against `wrangler dev` with COINS_DEMO and ADMIN_TOKEN=dev, on a fresh state. */
import assert from 'node:assert/strict'
import { Anim, FLOOR } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const HOST = process.env.HOST ?? '127.0.0.1:8790'
const admin = async (body: object) => (await fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify(body) })).json()
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)

const token = crypto.randomUUID()
const beside: [number, number, number, number, number] = [FLOOR.x, 0, FLOOR.z - 7, 0, 0]
const a = new TestPlayer('Dancer', beside, token)
const b = new TestPlayer('Fan', beside)
await Promise.all([a.ready, b.ready])
assert.deepEqual(a.welcome.floor, [])
a.send({ t: 'floor', on: true })
await a.wait('floorOver', (m) => /closed/.test(m.text))
await admin({ action: 'noVehicles', on: true })
a.send({ t: 'floor', on: true })
await a.wait('floorOver', (m) => /Walk onto/.test(m.text))
a.move([FLOOR.x, 0, FLOOR.z, 0, Anim.cheraw])
await wait(700)
const began = Date.now()
a.send({ t: 'floor', on: true })
const turn = (await b.wait('floor', (m) => m.on.length === 1)).on[0]
assert.equal(turn.id, a.id)
assert.ok(Math.abs(turn.until - Date.now() - FLOOR.turnMs) < 1500)
const late = new TestPlayer('Late', beside)
await late.ready
assert.equal(late.welcome.floor.length, 1)
late.close()
ok('walking on starts a turn of 30 seconds that everybody sees, also who comes later')

for (const p of [a, b]) await admin({ action: 'coins', id: p.welcome.wallet, amount: 500 })
const had = [(await a.wait('coins', (m) => m.why === 'admin')).coins, (await b.wait('coins', (m) => m.why === 'admin')).coins]
b.send({ t: 'floorGive', to: a.id, coins: 50 })
assert.equal((await b.wait('coins', (m) => m.why === 'cheer')).coins, had[1] - 50)
assert.equal((await a.wait('coins', (m) => m.why === 'cheerPay')).coins, had[0] + 50)
assert.deepEqual((({ to, coins, got }) => ({ to, coins, got }))(await b.wait('floorGift')), { to: a.id, coins: 50, got: 50 })
ok('coins go from the one who gives to the dancer')

const twin = new TestPlayer('Twin', beside, token)
await twin.ready
await wait(500)
twin.send({ t: 'floorGive', to: a.id, coins: 10 })
await twin.wait('notice', (m) => /yourself/.test(m.text))
a.send({ t: 'floorGive', to: b.id, coins: 10 })
await a.wait('notice', (m) => /over/.test(m.text))
for (const bad of [7, -50, 5000, 0.5]) b.send({ t: 'floorGive', to: a.id, coins: bad })
await wait(2500)
b.send({ t: 'floorGive', to: a.id, coins: 50 })
await b.wait('floorGift', (m) => m.got === 100)
await wait(700)
b.send({ t: 'floorGive', to: a.id, coins: 5 })
await b.wait('notice', (m) => /100 coins in one turn/.test(m.text))
ok('no coins to yourself, to nobody, in odd amounts or over the limit')

const over = await a.wait('floorOver', (m) => !m.text, 34_000)
assert.ok(Math.abs(Date.now() - began - FLOOR.turnMs) < 2500, `${Date.now() - began}`)
assert.equal(over.got, 100)
a.send({ t: 'floor', on: true })
await a.wait('floorOver', (m) => /breath/.test(m.text))
await wait(over.again - Date.now() + 300)
a.send({ t: 'floor', on: true })
await b.wait('floor', (m) => m.on.length === 1)
ok('after 30 seconds the turn ends, and the next one needs a short break')
await admin({ action: 'noVehicles', on: false })
await a.wait('floorOver', (m) => /closed/.test(m.text))
ok('the floor closes with the No Vehicle Zone')
process.exit(0)
