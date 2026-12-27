/** The net scoop, from the server's side: only with the net in the hand, only in the shallows, one sweep at a time. Needs `npm run dev` running with ADMIN_TOKEN=dev. */
import assert from 'node:assert/strict'
import { ARM, Anim, type Pos, SCOOP, SCOOP_IDS, STREAM, type StockItem, hill, scoopSpot } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const at = (x: number, z: number, y = hill(x, z)): Pos => [x, Math.round(y * 100) / 100, z, 0, Anim.idle]
const FEST: Pos = [20, 0, 48, 0, 0]
const me = new TestPlayer('Scooper', FEST, crypto.randomUUID())
const pal = new TestPlayer('Friend', FEST)
await Promise.all([me.ready, pal.ready])
await fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify({ action: 'coins', id: me.welcome.wallet, amount: 200 }) })
for (const item of ['scoopNet', 'bucket'] as StockItem[]) { me.send({ t: 'buyStock', item }); assert.equal((await me.wait('stock', (m) => m.item === item)).n, 1) }
ok('bought in the Store')

const p = ARM[10]
const spot = scoopSpot(p.x, hill(p.x, p.z), p.z, 0)!
const sweep = () => me.send({ t: 'scoop', ...spot })
const got = () => me.log.filter((m) => m.t === 'scooped').length
me.move(at(p.x, p.z)); pal.move(at(p.x + 3, p.z))
await wait(400)
sweep()
await wait(500)
assert.equal(got(), 0)
me.send({ t: 'hold', item: 'scoopNet', phone: 0 })
await wait(300)
const deep = STREAM[30]
me.send({ t: 'scoop', x: deep.x, z: deep.z })
await wait(400)
assert.equal(got(), 0)
ok('nothing without the net in the hand, or far away')

sweep(); sweep(); sweep()
const first = await pal.wait('scooped', (m) => m.id === me.id)
await wait(400)
assert.equal(got(), 1)
assert.ok(Math.hypot(first.at[0] - spot.x, first.at[1] - spot.z) < 0.1)
ok('everybody sees it, and one sweep at a time')

for (let i = 0; i < 12; i++) { await wait(SCOOP.ms); sweep() }
await wait(500)
const all = me.log.flatMap((m) => (m.t === 'scooped' ? [m] : []))
const caught = all.flatMap((m) => (m.got ? [m.got] : []))
assert.equal(all.length, 13)
assert.ok(caught.length >= 2 && caught.every((c) => SCOOP_IDS.includes(c.fish)), JSON.stringify(caught))
const bucket = me.log.flatMap((m) => (m.t === 'bucket' ? [m.fish] : [])).at(-1)!
assert.equal(bucket.length, Math.min(10, caught.length))
assert.equal(caught.filter((c) => c.kept).length, bucket.length)
ok(`${caught.length} catches in 13 sweeps, ${bucket.length} in the bucket: ${caught.map((c) => c.fish).join(', ')}`)
process.exit(0)
