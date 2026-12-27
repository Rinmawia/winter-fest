/** Playing fetch with Clover: run against `wrangler dev`. */
import assert from 'node:assert/strict'
import { type Pos, TLANG_PEAK, type XZ, fetchTimes, hill } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const on = (x: number, z: number): Pos => [x, hill(x, z), z, 0, 0]
const { x, z } = TLANG_PEAK
const from: XZ = [x, z]
const dog: XZ = [x + 1, z + 1]
const to: XZ = [x + 2, z + 4]
const a = new TestPlayer('Thrower', on(x, z))
const b = new TestPlayer('Watcher', on(x + 1, z + 3))
const far = new TestPlayer('Far', on(-78, 44))
await Promise.all([a.ready, b.ready, far.ready])

far.send({ t: 'fetch', from, to, dog })
a.send({ t: 'fetch', from, to: [x - 45, z], dog })
a.send({ t: 'fetch', from, to: 'x' as never, dog })
await wait(500)
assert.ok(!b.log.some((m) => m.t === 'fetch'))
ok('nobody throws from elsewhere, or off the hill')

await wait(3000)
a.send({ t: 'fetch', from, to, dog })
const f = (await b.wait('fetch')).f!
assert.deepEqual([f.id, f.from, f.to, f.dog], [a.id, from, to, dog])
const late = new TestPlayer('Late', on(x, z + 2))
await late.ready
assert.deepEqual(late.welcome.fetch, f)
ok('everybody sees the throw, whoever comes later too')

b.send({ t: 'fetch', from: [x + 1, z + 3], to, dog })
assert.match((await b.wait('notice')).text, /Thrower's stick/)
ok('one stick at a time')

await wait(fetchTimes(f).back + 100)
b.send({ t: 'fetch', from: [x + 1, z + 3], to, dog })
assert.equal((await a.wait('fetch', (m) => m.f?.id === b.id)).f!.id, b.id)
a.send({ t: 'fetchEnd' })
await wait(300)
b.log.length = 0
b.send({ t: 'fetchEnd' })
assert.equal((await b.wait('fetch')).f, null)
ok('once it is back the next one may throw, and only they end their game')

await wait(1000)
a.send({ t: 'fetch', from, to, dog })
await b.wait('fetch', (m) => m.f?.id === a.id)
b.log.length = 0
a.ws.close()
assert.equal((await b.wait('fetch', () => true)).f, null)
ok('it is over when the thrower leaves')
process.exit(0)
