/** The kite: run against `wrangler dev` with COINS_DEMO and ADMIN_TOKEN=dev. */
import assert from 'node:assert/strict'
import { KITE, PhoneBit, type Pos, TLANG_PEAK, fromEntry, hill, kiteUp } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const admin = (body: object) => fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify(body) })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const on = (x: number, z: number): Pos => [x, hill(x, z), z, 0, 0]
const peak = on(TLANG_PEAK.x, TLANG_PEAK.z)

const a = new TestPlayer('Flyer', on(-78, 44))
const b = new TestPlayer('Watcher', on(-78, 46))
await Promise.all([a.ready, b.ready])
a.send({ t: 'hold', item: KITE, phone: PhoneBit.kite })
const none = await b.wait('hold', (m) => m.id === a.id)
assert.deepEqual([none.item, none.phone], [null, 0])
await admin({ action: 'coins', id: a.welcome.wallet, amount: 100 })
const had = (await a.wait('coins', (m) => m.why === 'admin')).coins
a.send({ t: 'unlock', item: KITE })
await a.wait('owned', (m) => m.items.includes(KITE))
await a.wait('coins', (m) => m.coins === had - 10)
ok('it costs 10 coins, and nobody holds one they do not own')

a.send({ t: 'hold', item: KITE, phone: PhoneBit.kite })
const low = await b.wait('hold', (m) => m.id === a.id)
assert.deepEqual([low.item, low.phone], [KITE, 0])
ok('in the park it stays in the hand')

a.move(peak)
await wait(400)
a.send({ t: 'hold', item: KITE, phone: PhoneBit.kite + PhoneBit.light })
const up = await b.wait('hold', (m) => m.id === a.id)
assert.ok(kiteUp({ hold: up.item, phone: up.phone }) && up.phone & PhoneBit.light)
const c = new TestPlayer('Late', peak)
await c.ready
const seen = c.welcome.players.map((e) => fromEntry(e).info).find((p) => p.id === a.id)!
assert.ok(kiteUp(seen))
assert.equal(seen.tag, a.tag)
ok('on the peak it flies, and who comes later sees it too')

a.send({ t: 'hold', item: KITE, phone: 0 })
assert.equal((await b.wait('hold', (m) => m.id === a.id)).phone, 0)
ok('it comes down')
for (const p of [a, b, c]) p.close()
process.exit(0)
