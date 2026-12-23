/**
 * Stall music: run against `wrangler dev` with mock-supabase.mjs, SUPABASE_URL=http://127.0.0.1:9999,
 * YOUTUBE_KEY=x and YOUTUBE_API=http://127.0.0.1:9998, which this script serves like music-test does.
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { TestPlayer } from './client.ts'

const fake: Record<string, { title: string; channelTitle: string; categoryId: string }> = {
  GOODsong001: { title: 'Mizo hla thar 2026', channelTitle: 'Zaithiam', categoryId: '10' },
  dQw4w9WgXcQ: { title: 'Rick Astley - Never Gonna Give You Up (Official Music Video)', channelTitle: 'Rick Astley', categoryId: '10' },
}
const yt = createServer((req, res) => {
  const id = new URL(req.url!, 'http://x').searchParams.get('id') ?? ''
  const v = fake[id]
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify({ items: v ? [{ id, snippet: { title: v.title, channelTitle: v.channelTitle, categoryId: v.categoryId, tags: [], liveBroadcastContent: 'none' }, contentDetails: { duration: 'PT200S', contentRating: {} }, status: { embeddable: true } }] : [] }))
}).listen(9998)

let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const B1 = '00000000-0000-4000-8000-0000000000b1'
const own = new TestPlayer('Owner', [0, 0, 40, 0, 0], undefined, { auth: 'tok-owner' })
const guest = new TestPlayer('Guest', [0, 0, 40, 0, 0])
await own.ready
await guest.ready
assert.ok(own.welcome.account, 'needs mock-supabase.mjs')
// The stall list comes from Supabase a little after the server starts
for (let i = 0; i < 30 && !guest.log.some((m) => m.t === 'stalls' || (m.t === 'welcome' && m.stalls.length)); i++) await new Promise((r) => setTimeout(r, 1000))

own.send({ t: 'biz', do: 'tune', url: 'https://youtu.be/dQw4w9WgXcQ', biz: B1 })
assert.match((await own.wait('notice', (m) => /Rickroll/.test(m.text))).text, /at a stall|Rickroll/)
ok('a rickroll is refused for stall music')

own.send({ t: 'biz', do: 'tune', url: 'https://www.youtube.com/watch?v=GOODsong001', biz: B1 })
assert.equal((await own.wait('biz', (m) => m.mine?.tune === 'GOODsong001')).mine!.tune, 'GOODsong001')
const heard = await guest.wait('biz', (m) => !!m.tunes && Object.values(m.tunes).includes('GOODsong001'))
assert.equal(heard.tunes![4], 'GOODsong001')
ok('an owner sets a song and everyone learns it plays at stall 5')

own.send({ t: 'biz', do: 'tune', url: '', biz: B1 })
await guest.wait('biz', (m) => !!m.tunes && !(4 in m.tunes))
ok('turning the music off reaches everyone')

own.ws.close()
guest.ws.close()
yt.close()
console.log('all good')
