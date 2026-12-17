/** End-to-end check of the realtime server. Needs `npm run dev` running. */
import assert from 'node:assert/strict'
import { HOST, TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const admin = (body?: object, token = 'dev') =>
  fetch(`http://${HOST}/parties/festival/main`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) })

const tokenB = crypto.randomUUID()
const a = new TestPlayer('Ada', [0, 0, 40, 0, 0])
await a.ready
const b = new TestPlayer('Shit Bo', [2, 0, 40, 0, 0], tokenB)
await b.ready
const c = new TestPlayer('Cy', [40, 0, 40, 0, 0])
await c.ready
assert.equal((await a.wait('join', (m) => m.player.id === b.id)).player.name, '**** Bo')
ok('join is announced and names are censored')

a.send({ t: 'm', p: [1, 0, 39, 0.5, 1] })
const s = await b.wait('s', (m) => m.p.some((p) => p[0] === a.id))
assert.deepEqual(s.p.find((p) => p[0] === a.id), [a.id, 1, 0, 39, 0.5, 1])
a.send({ t: 'm', p: [9999, 0, 0, 0, 0] })
ok('positions are broadcast')

a.send({ t: 'chat', text: 'oh fuck  hello' })
assert.equal((await c.wait('chat')).text, 'oh **** hello')
a.send({ t: 'chat', text: 'secret', to: b.id })
assert.equal((await b.wait('chat', (m) => !!m.to)).text, 'secret')
await wait(200)
assert.ok(!c.log.some((m) => m.t === 'chat' && m.to))
ok('global chat is censored, private chat stays private')

b.send({ t: 'answer', from: a.id, ok: true })
await wait(150)
assert.ok(!a.log.some((m) => m.t === 'link'))
a.send({ t: 'ask', kind: 'carry', to: c.id })
assert.match((await a.wait('notice')).text, /closer/)
a.send({ t: 'ask', kind: 'carry', to: b.id })
await b.wait('ask')
b.send({ t: 'answer', from: a.id, ok: false })
assert.match((await a.wait('notice')).text, /no thanks/)
a.send({ t: 'ask', kind: 'hands', to: b.id })
await b.wait('ask')
b.send({ t: 'answer', from: a.id, ok: true })
assert.deepEqual((await c.wait('link')).link, { kind: 'hands', leader: a.id, follower: b.id })
b.send({ t: 'unlink' })
await c.wait('unlink')
ok('carry and hands need an accepted request')

const img = `data:image/jpeg;base64,${'A'.repeat(2000)}`
a.send({ t: 'snap', img, caption: 'just us', to: [b.id] })
const snap = (await b.wait('snap')).snap
c.send({ t: 'snapGet', id: snap.id })
assert.equal((await c.wait('snapImg')).img, null)
b.send({ t: 'snapGet', id: snap.id })
assert.equal((await b.wait('snapImg')).img, img)
assert.ok(!c.log.some((m) => m.t === 'snap'))
a.send({ t: 'snap', img: 'data:text/html;base64,AAAA', caption: '', to: 'all' })
await wait(150)
assert.ok(!c.log.some((m) => m.t === 'snap'))
ok('private snaps only open for their recipients')

a.send({ t: 'wish', text: 'snow tomorrow', color: '#ffd166' })
const wish = (await b.wait('wish')).wish
assert.equal(wish.text, 'snow tomorrow')
a.send({ t: 'score', game: 'gifts', score: 5 })
a.send({ t: 'gameStart', game: 'gifts' })
a.send({ t: 'score', game: 'gifts', score: 99999 })
await wait(200)
assert.ok(!b.log.some((m) => m.t === 'scores'))
a.send({ t: 'gameStart', game: 'gifts' })
a.send({ t: 'score', game: 'gifts', score: 7 })
await b.wait('scores', (m) => m.game === 'gifts')
ok('wishes and plausible scores are stored and shared')

const before = a.welcome.coins
a.send({ t: 'super', text: 'too poor', tier: 'aurora' })
await a.wait('notice', (m) => /more coins/.test(m.text))
for (const p of [a, b]) {
  p.send({ t: 'buy', pack: 'c100' })
  assert.equal((await p.wait('coins')).added, 100)
}
a.send({ t: 'super', text: 'hello sky', tier: 'spark' })
assert.equal((await a.wait('coins')).coins, before)
b.send({ t: 'super', text: 'second in line', tier: 'spark' })
const s1 = (await c.wait('super')).sc
const s2 = (await c.wait('super')).sc
assert.ok(s2.startAt >= s1.startAt + s1.seconds * 1000)
ok('super chats queue without overlapping')

assert.equal((await admin(undefined, 'wrong')).status, 401)
assert.equal((await admin()).status, 200)
assert.equal((await admin({ action: 'stream', id: '"><script>' })).status, 400)
await admin({ action: 'removeWish', id: wish.id })
await c.wait('unwish')
ok('admin API needs the token')

b.close()
await a.wait('leave', (m) => m.id === b.id)
const b2 = new TestPlayer('Bo', [0, 0, 40, 0, 0], tokenB)
await b2.ready
assert.ok(b2.welcome.snaps.some((x) => x.id === snap.id))
ok('a returning player still has their private snaps')
for (const p of [a, b2, c]) p.close()
console.log('\nall good')
setTimeout(() => process.exit(0), 200)
