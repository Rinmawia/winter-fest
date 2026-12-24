/**
 * Scheduled videos: run against `wrangler dev` with COINS_DEMO, ADMIN_TOKEN=dev, YOUTUBE_KEY=x and
 * YOUTUBE_API=http://127.0.0.1:9998, which this script serves as a stand-in for the YouTube Data API.
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { TestPlayer } from './client.ts'

const fake: Record<string, { title: string; secs?: number; live?: boolean; soon?: boolean; adult?: boolean; closed?: boolean }> = {
  SHOWshort01: { title: 'A short film', secs: 14 },
  SHOWlong001: { title: 'A long film', secs: 3600 },
  SHOWlive001: { title: 'Someone live', live: true },
  SHOWsoon001: { title: 'Starts later', soon: true },
  SHOWadult01: { title: 'Not for the fest', adult: true },
  SHOWclosed1: { title: 'Only on YouTube', closed: true },
  SONGsong001: { title: 'Artist - Winter Song (Official Video)' },
}
createServer((req, res) => {
  const id = new URL(req.url!, 'http://x').searchParams.get('id') ?? ''
  const v = fake[id]
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify({ items: v ? [{ id, snippet: { title: v.title, channelTitle: 'Someone', categoryId: '10', liveBroadcastContent: v.live ? 'live' : v.soon ? 'upcoming' : 'none' }, ...(v.live && { liveStreamingDetails: { actualStartTime: '2026-12-24T10:00:00Z' } }), contentDetails: { duration: v.live ? 'P0D' : `PT${v.secs ?? 200}S`, contentRating: v.adult ? { ytRating: 'ytAgeRestricted' } : {} }, status: { embeddable: !v.closed } }] : [] }))
}).listen(9998)

const HOST = process.env.HOST ?? '127.0.0.1:8790'
type Shown = { id: number; vid: string; at: number; until: number; live: boolean; open?: boolean; began?: number; title: string }
const admin = async (body?: object) => (await fetch(`http://${HOST}/parties/festival/main`, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer dev' }, body: body && JSON.stringify(body) })).json() as Promise<{ ok?: boolean; error?: string; shows: Shown[] }>
const add = (id: string, at: number, mins?: number) => admin({ action: 'showAdd', id, amount: at, mins })
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const HOUR = 3_600_000

// Start clean
for (const s of (await admin()).shows) await admin({ action: 'showRemove', id: s.id })
for (let i = 0; i < 12; i++) await admin({ action: 'musicSkip' })
const a = new TestPlayer('Requester', [0, 0, 40, 0, 0])
await a.ready
assert.deepEqual(a.welcome.shows, [])
await admin({ action: 'coins', id: a.welcome.wallet, amount: 5000 })
await a.wait('coins', (m) => m.coins >= 5000)

const t = Date.now()
assert.match((await add('https://example.com/x', t + HOUR)).error!, /does not look like a YouTube link/)
assert.match((await add('NOTthere001', t + HOUR)).error!, /no public video/)
assert.match((await add('SHOWadult01', t + HOUR)).error!, /age-restricted/)
assert.match((await add('SHOWclosed1', t + HOUR)).error!, /outside YouTube/)
assert.match((await add('SHOWlong001', t - HOUR)).error!, /not passed/)
assert.match((await add('SHOWlong001', NaN)).error!, /not passed/)
assert.match((await add('SHOWlive001', t + HOUR)).error!, /how many minutes/)
ok('links, times and videos that cannot play are refused')

assert.equal((await add('https://youtu.be/SHOWlong001?si=a', t + 5 * HOUR)).ok, true)
assert.match((await add('SHOWlong001', t + 5.5 * HOUR)).error!, /overlaps with "A long film"/)
assert.equal((await add('SHOWlive001', t + 3 * HOUR, 30)).ok, true)
assert.equal((await add('SHOWlong001', t + 8 * HOUR, 10)).ok, true)
const list = (await admin()).shows
assert.deepEqual(list.map((s) => [s.vid, s.at - t, s.until - s.at, s.live]), [['SHOWlive001', 3 * HOUR, HOUR / 2, true], ['SHOWlong001', 5 * HOUR, HOUR, false], ['SHOWlong001', 8 * HOUR, HOUR / 6, false]])
for (const s of list) assert.equal((await admin({ action: 'showRemove', id: s.id })).ok, true)
assert.equal((await admin({ action: 'showRemove', id: list[0].id })).ok, false)
await a.wait('shows', (m) => m.shows.length === 0)
ok('the schedule is kept in order, takes a set length, never overlaps, and lets go')

a.send({ t: 'music', url: 'SONGsong001' })
await a.wait('music', (m) => m.now?.vid === 'SONGsong001', 15000)
a.log.length = 0
assert.equal((await add('SHOWshort01', Date.now())).ok, true)
await a.wait('announce', (m) => /Now on the big screen: A short film/.test(m.text), 15000)
await a.wait('music', (m) => m.now === null && m.queue[0]?.vid === 'SONGsong001', 15000)
ok('a scheduled video starts on time, and the song it cut off goes back to the front of the list')

a.send({ t: 'music', url: 'SONGsong001' })
assert.match((await a.wait('notice', undefined, 15000)).text, /off while a scheduled video/)
ok('song requests are off while it plays')

a.log.length = 0
await a.wait('shows', (m) => m.shows.length === 0, 25000)
await a.wait('music', (m) => m.now?.vid === 'SONGsong001', 15000)
ok('when it ends the song plays again, without paying twice')

await admin({ action: 'musicSkip' })
await add('SHOWlong001', Date.now() + 100_000)
await wait(8000) // requests are rate limited
a.log.length = 0
a.send({ t: 'music', url: 'SONGsong001' })
await a.wait('music', (m) => m.queue.length === 1, 15000)
await wait(2500)
assert.ok(!a.log.some((m) => m.t === 'music' && m.now))
await admin({ action: 'showRemove', id: (await admin()).shows[0].id })
await a.wait('music', (m) => m.now?.vid === 'SONGsong001', 15000)
ok('a song that would run into a scheduled video waits for it')
await admin({ action: 'musicSkip' })

await add('SHOWlong001', Date.now())
await wait(4000)
assert.equal((await admin({ action: 'stream', id: 'SONGsong001' })).ok, true)
assert.equal((await admin()).shows.length, 0)
await admin({ action: 'stream' })
ok('an admin who plays something else now ends the scheduled video')

const live = (id: string) => admin({ action: 'liveAdd', id })
assert.match((await live('https://www.youtube.com/@SomeChannel')).error!, /does not look like a YouTube link/)
assert.match((await live('SHOWlong001')).error!, /not live right now/)
assert.match((await live('SHOWsoon001')).error!, /not started yet/)
ok('only a video that is live right now can go on as a live show')

await wait(10500) // requests are rate limited
a.log.length = 0
a.send({ t: 'music', url: 'SONGsong001' })
await a.wait('music', (m) => m.now?.vid === 'SONGsong001', 15000)
a.log.length = 0
assert.equal((await live('https://www.youtube.com/live/SHOWlive001?si=a')).ok, true)
const [on] = (await admin()).shows
assert.deepEqual([on.vid, on.open, on.live, on.began], ['SHOWlive001', true, true, Date.parse('2026-12-24T10:00:00Z')])
await a.wait('music', (m) => m.now === null && m.queue[0]?.vid === 'SONGsong001', 15000)
a.send({ t: 'music', url: 'SONGsong001' })
assert.match((await a.wait('notice', undefined, 15000)).text, /off while a live show/)
assert.equal((await add('SHOWlong001', Date.now() + HOUR)).ok, true)
await admin({ action: 'showRemove', id: (await admin()).shows.find((s) => !s.open)!.id })
ok('a live show goes on at once, cuts off the song, closes requests, and leaves room for the schedule')

fake.SHOWlive001.live = false
a.log.length = 0
await a.wait('announce', (m) => /live show is over/.test(m.text), 90000)
await a.wait('music', (m) => m.now?.vid === 'SONGsong001', 15000)
assert.equal((await admin()).shows.length, 0)
ok('when the live ends on YouTube the screen goes back by itself and the song plays again')

fake.SHOWlive001.live = true
await live('SHOWlive001')
await admin({ action: 'showRemove', id: (await admin()).shows[0].id })
assert.equal((await admin()).shows.length, 0)
await admin({ action: 'musicSkip' })
ok('an admin can stop it')
a.ws.close()
console.log('all good')
process.exit(0)
