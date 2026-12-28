/** The kite: run against `wrangler dev` with COINS_DEMO and ADMIN_TOKEN=dev. */
import assert from 'node:assert/strict'
import { Anim, KITE, PhoneBit, poseBits, poseOf, type Pos, TLANG_PEAK, fromEntry, hill, kiteUp, reelOf } from '@winter-fest/shared'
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
a.send({ t: 'buyStock', item: KITE })
assert.equal((await a.wait('stock', (m) => m.item === KITE)).n, 1)
await a.wait('coins', (m) => m.coins === had - 10)
a.send({ t: 'buyStock', item: KITE })
await a.wait('stock', (m) => m.item === KITE && m.n === 2)
ok('it costs 10 coins, nobody holds one they do not own, and one can own several')

a.send({ t: 'hold', item: KITE, phone: PhoneBit.kite })
const low = await b.wait('hold', (m) => m.id === a.id)
assert.deepEqual([low.item, low.phone], [KITE, 0])
ok('in the park it stays in the hand')

a.move(peak)
await wait(400)
a.send({ t: 'hold', item: KITE, phone: PhoneBit.kite + PhoneBit.light + 6 * PhoneBit.reel })
const up = await b.wait('hold', (m) => m.id === a.id)
assert.ok(kiteUp({ hold: up.item, phone: up.phone }) && up.phone & PhoneBit.light && reelOf(up.phone) === 6)
a.send({ t: 'hold', item: KITE, phone: PhoneBit.kite + PhoneBit.light + 6 * PhoneBit.reel + poseBits(Anim.kpeace) })
const posed = (await b.wait('hold', (m) => m.id === a.id && poseOf(m.phone) > 0)).phone
assert.ok(kiteUp({ hold: KITE, phone: posed }) && poseOf(posed) === Anim.kpeace && reelOf(posed) === 6)
ok('a selfie pose from the kite is seen by others, and changes nothing about the kite')
const c = new TestPlayer('Late', peak)
await c.ready
const seen = c.welcome.players.map((e) => fromEntry(e).info).find((p) => p.id === a.id)!
assert.ok(kiteUp(seen) && reelOf(seen.phone) === 6)
assert.equal(seen.tag, a.tag)
ok('on the peak it flies, and who comes later sees it too, on as long a string')

a.send({ t: 'hold', item: KITE, phone: 0 })
assert.equal((await b.wait('hold', (m) => m.id === a.id)).phone, 0)
ok('it comes down')

a.send({ t: 'hold', item: KITE, phone: PhoneBit.kite })
await b.wait('hold', (m) => m.id === a.id && kiteUp({ hold: m.item, phone: m.phone }))
await admin({ action: 'kiteOff', id: a.welcome.wallet })
assert.deepEqual(((m) => [m.id, m.no, m.left])(await b.wait('kiteOff')), [a.id, 1, 1])
const next = await b.wait('hold', (m) => m.id === a.id)
assert.deepEqual([next.item, next.phone], [KITE, PhoneBit.kiteNo])
assert.equal((await a.wait('stock', (m) => m.item === KITE && m.n === 1)).n, 1)
a.send({ t: 'hold', item: KITE, phone: PhoneBit.kite })
assert.equal((await b.wait('hold', (m) => m.id === a.id)).phone, PhoneBit.kite + PhoneBit.kiteNo)
await admin({ action: 'kiteOff', id: a.welcome.wallet })
assert.equal((await b.wait('hold', (m) => m.id === a.id && m.item === null)).phone, 0)
a.send({ t: 'hold', item: KITE, phone: PhoneBit.kite })
assert.equal((await b.wait('hold', (m) => m.id === a.id)).item, null)
ok('the string snaps: that kite is gone, the next one looks different, and after the last there is none')
for (const p of [a, b, c]) p.close()
process.exit(0)
