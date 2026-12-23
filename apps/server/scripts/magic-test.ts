/** Lalruanga's spells and the other legends' powers: run against `wrangler dev` with COINS_DEMO and ADMIN_TOKEN=dev. */
import assert from 'node:assert/strict'
import { LEGENDS, type LegendId, POWERS, SPELL, legendKey, randomLook } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const HOST = process.env.HOST ?? '127.0.0.1:8790'
const admin = async (body: object) => (await fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify(body) })).json()
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)
const quiet = (p: TestPlayer) => assert.rejects(p.wait('spell', () => true, 500))

const a = new TestPlayer('Magician', [0, 0, 40, 0, 0])
const b = new TestPlayer('Friend', [3, 0, 40, 0, 0])
const c = new TestPlayer('Faraway', [40, 0, 40, 0, 0])
await Promise.all([a.ready, b.ready, c.ready])
const look = { ...randomLook(), legend: 'lalruanga' as const }

a.send({ t: 'look', name: 'Magician', look })
a.send({ t: 'spell', as: 'frog', to: b.id })
await quiet(b)
ok('without the skin there is no magic')

await admin({ action: 'coins', id: a.welcome.wallet, amount: 1000 })
await a.wait('coins', (m) => m.coins >= LEGENDS.lalruanga.price)
a.send({ t: 'unlock', item: legendKey('lalruanga') })
await a.wait('owned', (m) => m.items.includes(legendKey('lalruanga')))
a.send({ t: 'look', name: 'Magician', look })
await b.wait('look', (m) => m.id === a.id && m.look.includes('*'))
ok(`bought for ${LEGENDS.lalruanga.price} coins, and others see it`)

a.send({ t: 'spell', as: 'frog', to: c.id })
assert.equal((await a.wait('spellNo')).wait, 0)
ok('too far away does not count, and costs no waiting')

a.send({ t: 'spell', as: 'frog', to: b.id })
const hit = await c.wait('spell')
assert.deepEqual([hit.as, hit.by, hit.id, hit.ms], ['frog', a.id, b.id, SPELL.ms])
await a.wait('spell')
await b.wait('spell')
ok('everyone sees who became a frog')

a.send({ t: 'spell', as: 'bloom', p: [1, 0, 41] })
const no = await a.wait('spellNo')
assert.ok(no.wait > SPELL.every - 5000 && no.wait <= SPELL.every)
await quiet(b)
ok('the next spell has to wait')

await new Promise((r) => setTimeout(r, no.wait + 200))
a.send({ t: 'spell', as: 'rock', to: b.id })
assert.equal((await a.wait('spellNo')).wait, 0)
await quiet(b)
ok('nobody is enchanted twice in a row')

a.send({ t: 'spell', as: 'bloom', p: [1, 0, 41] })
assert.deepEqual((await b.wait('spell')).p, [1, 0, 41])
ok('the ground blooms for everyone')

// ---- The powers of the other skins ----

const wear = async (p: TestPlayer, id: LegendId) => {
  await admin({ action: 'coins', id: p.welcome.wallet, amount: LEGENDS[id].price })
  p.send({ t: 'unlock', item: legendKey(id) })
  await p.wait('owned', (m) => m.items.includes(legendKey(id)))
  p.send({ t: 'look', name: p.name, look: { ...randomLook(), legend: id } })
  await new Promise((r) => setTimeout(r, 300))
}
const noPower = (p: TestPlayer) => assert.rejects(p.wait('power', () => true, 500))
// Clear of the magician, who used up the peace of the friend above
const chief = new TestPlayer('Chief', [-20, 0, 40, 0, 0])
const near = new TestPlayer('Near', [-18, 0, 40, 0, 0])
const other = new TestPlayer('Other', [-20, 0, 43, 0, 0])
await Promise.all([chief.ready, near.ready, other.ready])
chief.send({ t: 'power' })
await noPower(near)
ok('without a skin there is no power')

await wear(chief, 'lal')
chief.send({ t: 'power' })
const call = await near.wait('power')
assert.deepEqual([call.as, call.by, [...call.ids].sort(), call.ms], ['lal', chief.id, [near.id, other.id].sort(), POWERS.lal!.ms])
assert.ok(!call.ids.includes(c.id))
await other.wait('power')
ok('the chief calls those nearby, and nobody far away')

chief.send({ t: 'power' })
await chief.wait('spellNo', (m) => m.wait > POWERS.lal!.every - 5000)
await noPower(other)
ok('the chief has to wait before the next call')

await wear(other, 'phung')
other.send({ t: 'power' })
const scare = await near.wait('power', (m) => m.as === 'phung')
assert.ok(!scare.ids.includes(near.id) && scare.ids.includes(chief.id))
ok('a roar holds the chief, but not someone who was just called')

await wear(near, 'khuavang')
near.send({ t: 'power' })
assert.deepEqual((await chief.wait('power', (m) => m.as === 'khuavang')).ids, [])
near.send({ t: 'chat', text: 'quiet please' })
await assert.rejects(chief.wait('mole', () => true, 500))
chief.send({ t: 'chat', text: 'what is this' })
assert.equal((await near.wait('mole')).id, chief.id)
await new Promise((r) => setTimeout(r, 1200))
other.send({ t: 'chat', text: 'me too' })
await assert.rejects(near.wait('mole', () => true, 600))
ok('the first to break the silence gets the mark, and only the first')

const hunter = new TestPlayer('Hunter', [-20, 0, 38, 0, 0])
await hunter.ready
await wear(hunter, 'vanapa')
hunter.send({ t: 'power' })
assert.ok((await near.wait('power', (m) => m.as === 'vanapa')).ids.length === 3)
ok('the pasaltha pushes everyone round him, called before or not')
for (const p of [a, b, c, chief, near, other, hunter]) p.ws.close()
console.log('all good')
process.exit(0)
