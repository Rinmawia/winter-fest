/**
 * The Bluetooth speaker: run against `wrangler dev` with COINS_DEMO, ADMIN_TOKEN=dev, YOUTUBE_KEY=x and
 * YOUTUBE_API=http://127.0.0.1:9998, which this script serves as a stand-in for the YouTube Data API.
 * With RESTART, a shell command that restarts that server on the same state, it also checks what outlives that.
 */
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { createServer } from 'node:http'
import { ITEM_PRICE, PROJECTOR, type Pos, SPEAKER, hill, speakerGain, speakerOk } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const SECS: Record<string, number> = { SHORTsong01: 4, LONGsong001: 200, LONGsong002: 200, LONGsong003: 200, LONGsong004: 200, LONGsong005: 200, HOURsong001: 3600, FULLmovie01: 7200, LONGmovie01: 5 * 3600, VLOGvideo01: 300, PODCASTep01: 3 * 3600, LONGcast001: 7 * 3600, AWAYmovie01: 6000 }
const yt = createServer((req, res) => {
  const q = new URL(req.url!, 'http://x').searchParams
  res.setHeader('content-type', 'application/json')
  if (req.url!.startsWith('/playlistItems')) {
    // Two pages: 50 and 40, with a private one, a lewd one and one of 7 hours among them
    const all = [...['LONGsong002', 'GONEvideo01', 'LEWDvideo01', 'LONGcast001', 'LONGsong003'], ...Array.from({ length: 85 }, (_, i) => `LISTsong${String(i).padStart(3, '0')}`)]
    const from = Number(q.get('pageToken') ?? 0)
    if (q.get('playlistId') !== 'PLtest') { res.statusCode = 404; return res.end('{}') }
    return res.end(JSON.stringify({ items: all.slice(from, from + 50).map((videoId) => ({ contentDetails: { videoId } })), ...(from === 0 && { nextPageToken: '50' }) }))
  }
  res.end(JSON.stringify({ items: (q.get('id') ?? '').split(',').flatMap(item) }))
}).listen(9998)
function item(id: string) {
  const movie = id.includes('movie')
  const title = id === 'MEMEvideo01' ? 'Funniest meme compilation' : id === 'LEWDvideo01' ? 'NSFW clip' : movie ? `Haunted Hills ${id} | Full Horror Movie` : id === 'VLOGvideo01' ? 'What I had for lunch' : `Song ${id} (Official Video)`
  return id.startsWith('LISTsong') || SECS[id] || id === 'MEMEvideo01' || id === 'LEWDvideo01' ? [{ id, snippet: { title, channelTitle: 'Band', categoryId: movie ? '1' : id === 'VLOGvideo01' ? '19' : '10', tags: [], liveBroadcastContent: 'none' }, contentDetails: { duration: `PT${SECS[id] ?? 100}S`, contentRating: {}, ...(id === 'AWAYmovie01' && { regionRestriction: { allowed: ['US'] } }) }, status: { embeddable: true } }] : []
}

const HOST = process.env.HOST ?? '127.0.0.1:8790'
const admin = (body: object) => fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify(body) })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const on = (x: number, z: number): Pos => [x, hill(x, z), z, 0, 0]

// Where it may stand
for (const [x, z, yes] of [[-80, 45, true], [-130, 30, true], [0, -30, true], [-100, 120, true], [0, 20, false], [0, 54, false], [-45, 60, false], [0, -13, false], [0, -80, false]] as const) assert.equal(speakerOk(x, z), yes, `${x}, ${z}`)
assert.ok(speakerGain(0) === 1 && speakerGain(SPEAKER.far) === 0 && speakerGain(6) > speakerGain(8))
ok('park, carnival, kawnchei and hill are open to speakers, the fest, the back yard and the arena are not')

const token = crypto.randomUUID()
const a = new TestPlayer('Owner', on(0, 20), token)
const b = new TestPlayer('Guest', on(-78, 44))
await Promise.all([a.ready, b.ready])
a.send({ t: 'speaker', do: 'plant' })
assert.match((await a.wait('notice')).text, /from the Store first/)
await admin({ action: 'coins', id: a.welcome.wallet, amount: 5000 })
const had = (await a.wait('coins', (m) => m.coins >= 5000)).coins
a.send({ t: 'unlock', item: 'speaker' })
await a.wait('owned', (m) => m.items.includes('speaker'))
await a.wait('coins', (m) => m.coins === had - ITEM_PRICE.speaker!)
ok(`it costs ${ITEM_PRICE.speaker} coins, and nobody plants one they do not own`)

a.send({ t: 'speaker', do: 'add', id: a.tag, url: 'LONGsong001' })
assert.match((await a.wait('notice')).text, /gone/)
a.send({ t: 'speaker', do: 'plant' })
assert.match((await a.wait('notice')).text, /No speakers here/)
a.move(on(-80, 44))
await wait(400)
a.send({ t: 'speaker', do: 'plant' })
const s = (await b.wait('speaker')).s
assert.deepEqual([s.id, s.vol, s.song], [a.tag, SPEAKER.volume, null])
assert.ok(Math.hypot(s.p[0] + 80, s.p[2] - 44) < 2)
assert.deepEqual((await a.wait('speakerRoom')).room, { id: a.tag, queue: [], guests: [] })
ok('no music before it is planted, not in the pit, and in the park everybody sees it')

b.send({ t: 'speaker', do: 'add', id: a.tag, url: 'LONGsong001' })
assert.match((await b.wait('notice')).text, /owner invited/)
b.send({ t: 'speaker', do: 'join', id: a.tag })
assert.match((await b.wait('notice')).text, /ran out/)
a.send({ t: 'speaker', do: 'invite', to: b.id })
assert.equal((await b.wait('speakerAsk')).name, 'Owner')
b.send({ t: 'speaker', do: 'join', id: a.tag })
assert.deepEqual((await b.wait('speakerRoom')).room.guests, [{ tag: b.tag, name: 'Guest' }])
await a.wait('speakerRoom', (m) => m.room.guests.length === 1)
ok('only invited people get in')

a.send({ t: 'speaker', do: 'add', id: a.tag, url: 'LEWDvideo01' })
await a.wait('notice', (m) => /not for everybody/.test(m.text))
a.send({ t: 'speaker', do: 'add', id: a.tag, url: 'https://youtu.be/LONGcast001?si=x' })
await a.wait('notice', (m) => /under 6 hours/.test(m.text))
await wait(5000)
a.send({ t: 'speaker', do: 'add', id: a.tag, url: 'https://www.youtube.com/watch?v=SHORTsong01&t=3s' })
const playing = (await b.wait('speaker', (m) => m.s.song !== null)).s
assert.equal(playing.song!.vid, 'SHORTsong01')
b.send({ t: 'speaker', do: 'add', id: a.tag, url: 'LONGsong002' })
const q = (await a.wait('speakerRoom', (m) => m.room.queue.length === 1)).room.queue[0]
assert.deepEqual([q.name, q.by], ['Guest', b.tag])
ok('nothing lewd, up to 6 hours; the first plays at once and a guest adds the next')

const second = (await b.wait('speaker', (m) => m.s.song?.vid === 'LONGsong002', 9000)).s
assert.ok(second.at >= playing.at + 4000)
ok('the next song starts when the first is over')

for (const vid of ['LONGsong001', 'LONGsong003', 'LONGsong004']) { b.send({ t: 'speaker', do: 'add', id: a.tag, url: vid }); await wait(300) }
await a.wait('speakerRoom', (m) => m.room.queue.length === 3)
await wait(4200)
b.send({ t: 'speaker', do: 'add', id: a.tag, url: 'LONGsong005' })
await b.wait('notice', (m) => /already have 3/.test(m.text))
a.log.length = b.log.length = 0
b.send({ t: 'speaker', do: 'volume', vol: 5 })
b.send({ t: 'speaker', do: 'skip' })
b.send({ t: 'speaker', do: 'pack', id: a.tag })
await wait(300)
assert.ok(!a.log.some((m) => m.t === 'speaker' || m.t === 'speakerGone'))
a.send({ t: 'speaker', do: 'volume', vol: 40 })
assert.equal((await b.wait('speaker')).s.vol, 40)
a.send({ t: 'speaker', do: 'pause', on: true })
const held = (await b.wait('speaker')).s.held!
assert.ok(held > 0)
await wait(1000)
a.send({ t: 'speaker', do: 'pause', on: false })
const again = (await b.wait('speaker')).s
assert.ok(again.held === undefined && Math.abs(Date.now() - again.at - held) < 400)
b.send({ t: 'speaker', do: 'seek', to: 5 })
a.send({ t: 'speaker', do: 'seek', to: 90 })
assert.ok(Math.abs(Date.now() - (await b.wait('speaker')).s.at - 90_000) < 400)
a.send({ t: 'speaker', do: 'skip' })
assert.equal((await b.wait('speaker')).s.song!.vid, 'LONGsong001')
ok('volume, pause, skip and the place in the song are the owner\'s alone, and a guest has at most 3 songs waiting')

await wait(1500)
const room = (await b.wait('speakerRoom', (m) => m.room.queue.length === 2)).room
b.send({ t: 'speaker', do: 'remove', id: a.tag, song: room.queue[0].id })
assert.equal((await a.wait('speakerRoom', (m) => m.room.queue.length === 1)).room.queue[0].id, room.queue[1].id)
a.send({ t: 'speaker', do: 'remove', id: a.tag, song: room.queue[1].id })
await a.wait('speakerRoom', (m) => m.room.queue.length === 0)
a.send({ t: 'speaker', do: 'uninvite', tag: b.tag })
await b.wait('speakerOut')
ok('guests take back their own songs, the owner any, and a guest can be taken off the list')

const c = new TestPlayer('Late', on(-80, 47))
await c.ready
assert.deepEqual([c.welcome.speakers!.length, c.welcome.speakers![0].song!.vid, c.welcome.speakerRooms], [1, 'LONGsong001', []])
a.ws.close()
await c.wait('leave')
const a2 = new TestPlayer('Owner', on(-130, 30), token)
await a2.ready
assert.equal(a2.welcome.speakerRooms![0].id, a2.tag)
a2.send({ t: 'speaker', do: 'plant' })
const moved = (await c.wait('speaker')).s
assert.ok(moved.p[0] < -125 && moved.song!.vid === 'LONGsong001')
ok('newcomers see it, it outlives a lost connection, and planting it again moves it with its music')

a2.send({ t: 'gift', to: c.id, key: 'speaker' })
await c.wait('gift')
c.send({ t: 'takeGift', from: a2.id, ok: true })
await c.wait('speakerGone')
await c.wait('owned', (m) => m.items.includes('speaker'))
c.send({ t: 'speaker', do: 'plant' })
await b.wait('speaker', (m) => m.s.id === c.tag)
c.send({ t: 'speaker', do: 'pack' })
await b.wait('speakerGone', (m) => m.id === c.tag)
ok('given away it is packed up, and works for its new owner')

// The projector: Owner has the coins for one, and Late has the speaker now
a2.move(on(-80, 44))
await wait(400)
await admin({ action: 'coins', id: a2.welcome.wallet, amount: 10000 })
await a2.wait('coins', (m) => m.coins >= 6500)
for (const item of ['projector', 'speaker'] as const) { a2.send({ t: 'unlock', item }); await a2.wait('owned', (m) => m.items.includes(item)) }
a2.log.length = b.log.length = 0
const film = `p:${a2.tag}`
a2.send({ t: 'speaker', do: 'plant', kind: 'projector' })
assert.deepEqual([(await b.wait('speaker')).s.id, ITEM_PRICE.projector], [film, 4000])
a2.send({ t: 'speaker', do: 'invite', kind: 'projector', to: b.id })
assert.equal((await b.wait('speakerAsk')).id, film)
b.send({ t: 'speaker', do: 'join', id: film })
await a2.wait('speakerRoom', (m) => m.room.id === film && m.room.guests.length === 1)
for (const [vid, why] of [['MEMEvideo01', /meme/], ['VLOGvideo01', /Only movies, shows/], ['LONGmovie01', /under 4 hours/], ['AWAYmovie01', /in India/]] as const) {
  a2.send({ t: 'speaker', do: 'add', kind: 'projector', id: film, url: vid })
  await a2.wait('notice', (m) => why.test(m.text))
  await wait(1500)
}
a2.send({ t: 'speaker', do: 'plant' })
await b.wait('speaker', (m) => m.s.id === a2.tag)
a2.send({ t: 'speaker', do: 'add', id: a2.tag, url: 'PODCASTep01' })
assert.equal((await b.wait('speaker', (m) => m.s.id === a2.tag && m.s.song !== null)).s.song!.secs, 3 * 3600)
for (const url of ['FULLmovie01', 'VLOGvideo01']) { await wait(4200); a2.send({ t: 'speaker', do: 'add', id: a2.tag, url }) }
const waiting = (await a2.wait('speakerRoom', (m) => m.room.id === a2.tag && m.room.queue.length === 2)).room.queue
assert.deepEqual(waiting.map((x) => x.vid), ['FULLmovie01', 'VLOGvideo01'])
for (const x of waiting) a2.send({ t: 'speaker', do: 'remove', id: a2.tag, song: x.id })
await wait(3000)
a2.send({ t: 'speaker', do: 'skip' })
await b.wait('speaker', (m) => m.s.id === a2.tag && m.s.song === null)
a2.send({ t: 'speaker', do: 'add', id: a2.tag, url: 'LONGsong001' })
await b.wait('speaker', (m) => m.s.id === a2.tag && m.s.song !== null)
ok('a projector shows movies and songs that play in India and nothing else, and a speaker podcasts, movies and vlogs too')

b.log.length = 0
b.send({ t: 'speaker', do: 'add', id: film, url: 'FULLmovie01' })
const shown = (await b.wait('speaker', (m) => m.s.id === film)).s
assert.deepEqual([shown.song!.vid, shown.song!.secs], ['FULLmovie01', 7200])
await b.wait('speaker', (m) => m.s.id === a2.tag && m.s.held !== undefined)
a2.send({ t: 'speaker', do: 'pause', on: false })
await a2.wait('notice', (m) => /Pause the projector first/.test(m.text))
b.log.length = 0
b.send({ t: 'speaker', do: 'seek', kind: 'projector', to: 60 })
a2.send({ t: 'speaker', do: 'seek', kind: 'projector', to: 3600 })
const far = (await b.wait('speaker', (m) => m.s.id === film)).s
assert.ok(Math.abs(Date.now() - far.at - 3600_000) < 500)
b.log.length = 0
b.send({ t: 'speaker', do: 'aim', kind: 'projector', ry: 1, up: 1, size: 1 })
a2.send({ t: 'speaker', do: 'aim', ry: 1, up: 1, size: 1 })
a2.send({ t: 'speaker', do: 'aim', kind: 'projector', ry: 1.5, up: 99, size: 0 })
const aimed = (await b.wait('speaker')).s
assert.deepEqual([aimed.id, aimed.ry, aimed.up, aimed.size], [film, 1.5, PROJECTOR.ups[1], PROJECTOR.sizes[0]])
await wait(1500)
a2.send({ t: 'speaker', do: 'pause', kind: 'projector', on: true })
await b.wait('speaker', (m) => m.s.id === a2.tag && m.s.held === undefined)
ok('while the movie plays the speaker beside it lends its sound and its song waits, and only the owner moves the movie along and adjusts the picture')

a2.send({ t: 'speaker', do: 'pause', kind: 'projector', on: false })
await b.wait('speaker', (m) => m.s.id === a2.tag && m.s.held !== undefined)
b.log.length = 0
a2.move(on(-80 + PROJECTOR.link + 6, 44))
await wait(400)
a2.send({ t: 'speaker', do: 'plant' })
await b.wait('speaker', (m) => m.s.id === a2.tag && m.s.held === undefined)
a2.send({ t: 'speaker', do: 'pack', kind: 'projector' })
await b.wait('speakerGone', (m) => m.id === film)
ok('too far from the projector the speaker goes back to its own song, and packing up the projector leaves the speaker')

// Playlists: Owner's speaker is on a song, Guest may add 3
a2.send({ t: 'speaker', do: 'invite', to: b.id })
await b.wait('speakerAsk')
b.send({ t: 'speaker', do: 'join', id: a2.tag })
await wait(4200)
const LIST = 'https://www.youtube.com/playlist?list='
a2.log.length = b.log.length = 0
b.send({ t: 'speaker', do: 'add', id: a2.tag, url: `${LIST}PLtest` })
await b.wait('notice', (m) => /Added 3 tracks .*no room for the rest\. 2 cannot play/.test(m.text))
b.send({ t: 'speaker', do: 'clear' })
a2.send({ t: 'speaker', do: 'add', id: a2.tag, url: `${LIST}PLnone` })
await a2.wait('notice', (m) => /no public playlist/.test(m.text))
a2.send({ t: 'speaker', do: 'add', id: a2.tag, url: `${LIST}RDabc` })
await a2.wait('notice', (m) => /just for you/.test(m.text))
await wait(4200)
a2.send({ t: 'speaker', do: 'add', id: a2.tag, url: `${LIST}PLtest` })
await a2.wait('notice', (m) => /Added 87 tracks from the playlist\. 2 cannot play/.test(m.text))
const full = (await a2.wait('speakerRoom', (m) => m.room.queue.length === 90)).room.queue
assert.deepEqual([full[0].vid, full[2].vid, full[3].vid, full[5].vid, full[89].vid], ['LONGsong002', 'LISTsong000', 'LONGsong002', 'LISTsong000', 'LISTsong084'])
a2.send({ t: 'speaker', do: 'clear' })
await b.wait('speakerRoom', (m) => m.room.id === a2.tag && m.room.queue.length === 0)
ok('a playlist goes on the queue in its order without what cannot play, a guest gets 3 of it, and the owner clears the queue')

if (process.env.RESTART) {
  await wait(4000)
  a2.send({ t: 'speaker', do: 'plant', kind: 'projector' })
  a2.send({ t: 'speaker', do: 'invite', kind: 'projector', to: b.id })
  await b.wait('speakerAsk')
  b.send({ t: 'speaker', do: 'join', id: film })
  for (const url of ['FULLmovie01', 'LONGsong002', 'LONGsong003']) { a2.send({ t: 'speaker', do: 'add', id: film, url }); await wait(4200) }
  a2.send({ t: 'speaker', do: 'seek', kind: 'projector', to: 1800 })
  a2.send({ t: 'speaker', do: 'aim', kind: 'projector', ry: 1.5, up: 3, size: 1.4 })
  a2.send({ t: 'speaker', do: 'volume', vol: 35 })
  await wait(1500)
  // A newcomer sees what is there. `held` differs from nothing by a missing key
  const see = async () => { const p = new TestPlayer('Eye', on(-80, 47)); await p.ready; const l = p.welcome.speakers!; p.ws.close(); return l.sort((x, y) => x.id.localeCompare(y.id)) }
  const before = await see()
  assert.equal(before.length, 2)
  execSync(process.env.RESTART, { stdio: 'ignore' })
  assert.deepEqual(await see(), before)
  const back = new TestPlayer('Owner', on(-80, 44), token)
  await back.ready
  const queue = back.welcome.speakerRooms!.find((x) => x.id === film)!
  assert.deepEqual([queue.queue.map((x) => x.vid), queue.guests], [['LONGsong002', 'LONGsong003'], [{ tag: b.tag, name: 'Guest' }]])
  back.send({ t: 'speaker', do: 'skip', kind: 'projector' })
  assert.equal((await back.wait('speaker', (m) => m.s.id === film)).s.song!.vid, 'LONGsong002')
  back.send({ t: 'speaker', do: 'pack', kind: 'projector' })
  back.send({ t: 'speaker', do: 'pack' })
  await back.wait('speakerGone', (m) => m.id === back.tag)
  execSync(process.env.RESTART, { stdio: 'ignore' })
  assert.deepEqual(await see(), [])
  ok('after a restart both stand where they stood, as far along, with their queues and guests, and what was packed up stays packed up')
}
for (const p of [a2, b, c]) p.ws.close()
yt.close()
console.log('all good')
process.exit(0)
