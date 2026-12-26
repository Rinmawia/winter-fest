/**
 * The Bluetooth speaker: run against `wrangler dev` with COINS_DEMO, ADMIN_TOKEN=dev, YOUTUBE_KEY=x and
 * YOUTUBE_API=http://127.0.0.1:9998, which this script serves as a stand-in for the YouTube Data API.
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { ITEM_PRICE, type Pos, SPEAKER, hill, speakerGain, speakerOk } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const SECS: Record<string, number> = { SHORTsong01: 4, LONGsong001: 200, LONGsong002: 200, LONGsong003: 200, LONGsong004: 200, LONGsong005: 200, HOURsong001: 3600 }
const yt = createServer((req, res) => {
  const id = new URL(req.url!, 'http://x').searchParams.get('id') ?? ''
  const title = id === 'MEMEvideo01' ? 'Funniest meme compilation' : `Song ${id} (Official Video)`
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify({ items: SECS[id] || id === 'MEMEvideo01' ? [{ id, snippet: { title, channelTitle: 'Band', categoryId: '10', tags: [], liveBroadcastContent: 'none' }, contentDetails: { duration: `PT${SECS[id] ?? 100}S`, contentRating: {} }, status: { embeddable: true } }] : [] }))
}).listen(9998)

const HOST = process.env.HOST ?? '127.0.0.1:8790'
const admin = (body: object) => fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify(body) })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const on = (x: number, z: number): Pos => [x, hill(x, z), z, 0, 0]

// Where it may stand
for (const [x, z, yes] of [[-80, 45, true], [-130, 30, true], [0, -30, true], [-100, 120, true], [0, 20, false], [0, 54, false], [-45, 60, false], [0, -13, false], [0, -80, false]] as const) assert.equal(speakerOk(x, z), yes, `${x}, ${z}`)
assert.ok(speakerGain(0) === 1 && speakerGain(SPEAKER.far) === 0 && speakerGain(10) > speakerGain(20))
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

a.send({ t: 'speaker', do: 'add', id: a.tag, url: 'MEMEvideo01' })
assert.match((await a.wait('notice', (m) => /meme/.test(m.text))).text, /on a speaker/)
a.send({ t: 'speaker', do: 'add', id: a.tag, url: 'https://youtu.be/HOURsong001?si=x' })
await a.wait('notice', (m) => /under 10 minutes/.test(m.text))
await wait(5000)
a.send({ t: 'speaker', do: 'add', id: a.tag, url: 'https://www.youtube.com/watch?v=SHORTsong01&t=3s' })
const playing = (await b.wait('speaker', (m) => m.s.song !== null)).s
assert.equal(playing.song!.vid, 'SHORTsong01')
b.send({ t: 'speaker', do: 'add', id: a.tag, url: 'LONGsong002' })
const q = (await a.wait('speakerRoom', (m) => m.room.queue.length === 1)).room.queue[0]
assert.deepEqual([q.name, q.by], ['Guest', b.tag])
ok('songs only, up to 10 minutes; the first plays at once and a guest adds the next')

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
a.send({ t: 'speaker', do: 'skip' })
assert.equal((await b.wait('speaker')).s.song!.vid, 'LONGsong001')
ok('volume, pause and skip are the owner\'s alone, and a guest has at most 3 songs waiting')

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
for (const p of [a2, b, c]) p.ws.close()
yt.close()
console.log('all good')
process.exit(0)
