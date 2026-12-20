/** Music requests: run against `wrangler dev` with COINS_DEMO and ADMIN_TOKEN=dev. Without YOUTUBE_KEY, videos are taken on trust. */
import assert from 'node:assert/strict'
import { MUSIC } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const HOST = process.env.HOST ?? '127.0.0.1:8790'
const admin = async (body?: object) => (await fetch(`http://${HOST}/parties/festival/main`, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer dev' }, body: body && JSON.stringify(body) })).json() as Promise<Record<string, unknown>>
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Start clean: skip anything left from an earlier run
for (let i = 0; i < 12; i++) await admin({ action: 'musicSkip' })
const a = new TestPlayer('Requester', [0, 0, 40, 0, 0])
await a.ready
assert.ok(a.welcome.music && Array.isArray(a.welcome.music.queue))
await admin({ action: 'coins', id: a.welcome.wallet, amount: 5000 })
const start = (await a.wait('coins', (m) => m.coins >= 5000)).coins
a.send({ t: 'music', url: 'https://example.com/watch?v=abc' })
assert.match((await a.wait('notice')).text, /does not look like a YouTube link/)
ok('a link that is not YouTube is refused')

a.send({ t: 'music', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s' })
const on = await a.wait('music', (m) => m.now?.vid === 'dQw4w9WgXcQ', 15000)
assert.equal(on.now!.name, 'Requester')
assert.ok(on.now!.until > on.now!.at)
assert.equal((await a.wait('coins', (m) => m.coins === start - MUSIC.price)).coins, start - MUSIC.price)
ok(`a full YouTube link is read, ${MUSIC.price} coins are paid and it goes on the screen`)

await wait(10500) // requests are rate limited: two at once, then one every 10 s
a.send({ t: 'music', url: 'youtu.be/9bZkp7q19f0?si=xyz' })
const queued = await a.wait('music', (m) => m.queue.some((t) => t.vid === '9bZkp7q19f0'), 15000)
assert.equal(queued.now!.vid, 'dQw4w9WgXcQ')
await wait(10500)
a.send({ t: 'music', url: 'https://youtube.com/shorts/aqz-KE-bpKQ' })
assert.match((await a.wait('notice', (m) => /already have/.test(m.text))).text, /already have 2 requests/)
ok('a second request waits its turn, and a third from the same player is refused')

assert.equal((await admin({ action: 'musicSkip' })).ok, true)
const next = await a.wait('music', (m) => m.now?.vid === '9bZkp7q19f0', 15000)
assert.equal(next.queue.length, 0)
assert.equal(((await admin()) as { music?: { now: { vid: string } | null } }).music?.now?.vid, '9bZkp7q19f0')
await admin({ action: 'musicSkip' })
assert.equal((await a.wait('music', (m) => m.now === null, 15000)).now, null)
ok('skipping moves to the next request, and the screen goes back to the regular show after the last')

assert.equal((await admin({ action: 'stream', id: 'https://youtu.be/dQw4w9WgXcQ' })).ok, true)
assert.equal((await a.wait('stream')).id, 'dQw4w9WgXcQ')
await admin({ action: 'stream' })
ok('admins can paste a full link to play')
a.ws.close()
console.log('all good')
process.exit(0)
