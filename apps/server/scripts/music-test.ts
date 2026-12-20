/**
 * Music requests: run against `wrangler dev` with COINS_DEMO, ADMIN_TOKEN=dev, YOUTUBE_KEY=x and
 * YOUTUBE_API=http://127.0.0.1:9998, which this script serves as a stand-in for the YouTube Data API.
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { MUSIC, notASong } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const fake: Record<string, { title: string; channelTitle: string; categoryId: string; tags?: string[]; adult?: boolean; secs?: number }> = {
  GOODsong001: { title: 'Artist - Winter Song (Official Video)', channelTitle: 'ArtistVEVO', categoryId: '10' },
  GOODsong002: { title: 'Mizo hla thar 2026', channelTitle: 'Zaithiam', categoryId: '22' },
  GOODsong003: { title: 'Snow (Lyrics)', channelTitle: 'Band', categoryId: '10' },
  dQw4w9WgXcQ: { title: 'Rick Astley - Never Gonna Give You Up (Official Music Video)', channelTitle: 'Rick Astley', categoryId: '10' },
}
createServer((req, res) => {
  const id = new URL(req.url!, 'http://x').searchParams.get('id') ?? ''
  const v = fake[id]
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify({ items: v ? [{ id, snippet: { title: v.title, channelTitle: v.channelTitle, categoryId: v.categoryId, tags: v.tags ?? [], liveBroadcastContent: 'none' }, contentDetails: { duration: `PT${v.secs ?? 200}S`, contentRating: v.adult ? { ytRating: 'ytAgeRestricted' } : {} }, status: { embeddable: true } }] : [] }))
}).listen(9998)

// The songs-only rules by themselves
const song = (title: string, category?: string, extra: object = {}) => notASong({ id: 'x0000000000', title, author: 'Someone', category, ...extra })
assert.equal(song('Artist - Song (Official Video)', '10'), null)
assert.equal(song('Mizo hla thar', '22'), null)
assert.equal(song('Kawl eng (Lyrics)'), null)
assert.match(song('Never gonna give you up', '10')!, /Rickroll/)
assert.match(notASong({ id: 'dQw4w9WgXcQ', title: 'totally a song', category: '10' })!, /Rickroll/)
assert.match(song('Funniest meme compilation 2026', '10')!, /meme/)
assert.match(song('Scary jumpscare prank', '24')!, /meme/)
assert.match(song('Official music video', '10', { adult: true })!, /Age-restricted/)
assert.match(song('My day at the fest vlog', '22')!, /Pick a music video/)
assert.match(song('Best goals of the season', '17')!, /Pick a music video/)
assert.match(song('My day at the fest')!, /Pick a music video/)
console.log('ok 0 songs-only rules')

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
assert.match((await a.wait('notice', undefined, 15000)).text, /Rickrolls are not allowed/)
ok('a rickroll is refused before any coins move')

await wait(10500)
a.send({ t: 'music', url: 'https://www.youtube.com/watch?v=GOODsong001&t=42s' })
const on = await a.wait('music', (m) => m.now?.vid === 'GOODsong001', 15000)
assert.equal(on.now!.name, 'Requester')
assert.match((await a.wait('announce', (m) => m.kind === 'music' && /requested song/.test(m.text))).text, /^Requester requested song Artist - Winter Song \(Official Video\)$/)
assert.ok(on.now!.until > on.now!.at)
assert.equal((await a.wait('coins', (m) => m.coins === start - MUSIC.price)).coins, start - MUSIC.price)
ok(`a full YouTube link is read, ${MUSIC.price} coins are paid and it goes on the screen`)

await wait(10500) // requests are rate limited: two at once, then one every 10 s
a.send({ t: 'music', url: 'youtu.be/GOODsong002?si=xyz' })
const queued = await a.wait('music', (m) => m.queue.some((t) => t.vid === 'GOODsong002'), 15000)
assert.equal(queued.now!.vid, 'GOODsong001')
await wait(10500)
a.send({ t: 'music', url: 'https://youtube.com/shorts/GOODsong003' })
assert.match((await a.wait('notice', (m) => /already have/.test(m.text))).text, /already have 2 requests/)
ok('a second request waits its turn, and a third from the same player is refused')

assert.equal((await admin({ action: 'musicSkip' })).ok, true)
const next = await a.wait('music', (m) => m.now?.vid === 'GOODsong002', 15000)
assert.equal(next.queue.length, 0)
assert.equal(((await admin()) as { music?: { now: { vid: string } | null } }).music?.now?.vid, 'GOODsong002')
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
