/** Lalruanga's spells: run against `wrangler dev` with COINS_DEMO and ADMIN_TOKEN=dev. */
import assert from 'node:assert/strict'
import { LEGENDS, SPELL, legendKey, randomLook } from '@winter-fest/shared'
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
for (const p of [a, b, c]) p.ws.close()
console.log('all good')
process.exit(0)
