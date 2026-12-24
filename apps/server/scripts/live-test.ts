/** End-to-end check of the realtime server. Needs `npm run dev` running. */
import assert from 'node:assert/strict'
import { DEFAULT_LOOK, WAR, fromEntry, unpackLook } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const admin = (body?: object, token = 'dev') =>
  fetch(`http://${HOST}/parties/festival/main`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) })

const tokenB = crypto.randomUUID()
const tokenA = crypto.randomUUID()
const a = new TestPlayer('Ada', [0, 0, 40, 0, 0], tokenA)
await a.ready
const b = new TestPlayer('Shit Bo', [2, 0, 40, 0, 0], tokenB)
await b.ready
const c = new TestPlayer('Cy', [40, 0, 40, 0, 0])
await c.ready
assert.equal(fromEntry((await a.wait('join', (m) => m.p[1] === b.id)).p).info.name, '**** Bo')
ok('join is announced and names are censored')

a.move([1, 0, 39, 0.5, 1])
await wait(300)
const [x, y, z, , anim] = b.at.get(a.n)!
assert.deepEqual([x, z, anim], [1, 39, 1])
assert.ok(Math.abs(y) < 0.02)
a.move([80, 0, 0, 0, 0])
await wait(300)
assert.equal(b.at.get(a.n)![0], 1)
ok('positions are broadcast, and stay on the ground')

a.send({ t: 'chat', text: 'oh fuck  hello' })
assert.equal((await c.wait('chat')).text, 'oh **** hello')
await wait(1000)
a.send({ t: 'dm', to: b.tag, text: 'secret', k: 'k1' })
assert.equal((await b.wait('dm')).chat.last!.text, 'secret')
await wait(200)
assert.ok(!c.log.some((m) => m.t === 'dm'))
ok('global chat is censored, private chat stays private')

const dyed = { ...DEFAULT_LOOK, skin: '#7fd0a1', colors: { ...DEFAULT_LOOK.colors, top: '#12ab9f', hair: '#ff00aa' } }
a.send({ t: 'look', name: 'Ada', look: dyed })
assert.deepEqual(unpackLook((await b.wait('look', (m) => m.id === a.id)).look), dyed)
const newcomer = new TestPlayer('Di', [4, 0, 40, 0, 0])
await newcomer.ready
assert.deepEqual(newcomer.welcome.players.map((e) => fromEntry(e).info).find((p) => p.id === a.id)!.look, dyed)
newcomer.ws.close()
ok('colors of your own reach everyone, also those who come later')

a.send({ t: 'hold', item: 'skateboard', phone: 4 })
assert.deepEqual(await b.wait('hold'), { t: 'hold', id: a.id, item: 'skateboard', phone: 4 })
a.send({ t: 'give', to: c.id, item: 'skateboard' })
assert.match((await a.wait('notice')).text, /closer/)
b.send({ t: 'take', from: a.id, ok: true })
await wait(150)
assert.ok(!a.log.some((m) => m.t === 'gave'))
a.send({ t: 'give', to: b.id, item: 'skateboard' })
assert.equal((await b.wait('offer')).item, 'skateboard')
b.send({ t: 'take', from: a.id, ok: true })
assert.deepEqual(await a.wait('gave'), { t: 'gave', to: b.id, item: 'skateboard' })
a.send({ t: 'give', to: b.id, item: 'cocoa' })
await b.wait('offer')
b.send({ t: 'take', from: a.id, ok: false, has: true })
assert.match((await a.wait('notice')).text, /already has/)
ok('gifts need someone close by who accepts')

a.throw({ p: [30, 1, 0], v: [1, 0, 0], gel: 'gelBlaster' })
a.throw({ p: [1, 1, 39], v: [0, 1, 20], gel: 'gelBlaster' })
await wait(300)
assert.deepEqual(b.shots, [{ n: a.n, p: [1, 1, 39], v: [0, 1, 20], gel: 'gelBlaster' }])
ok('gel and snowballs only start next to the thrower')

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
// Boarding a ride while holding hands brings the partner along, and nobody else
a.send({ t: 'rideWith', to: b.id, ride: 'coaster', pad: 1, spot: 0, at: 123 })
assert.deepEqual(await b.wait('rideWith'), { t: 'rideWith', from: a.id, ride: 'coaster', pad: 1, spot: 0, at: 123 })
a.send({ t: 'rideWith', to: b.id, ride: 'bench', pad: 2, spot: 0, at: 5 })
assert.equal((await b.wait('rideWith', (m) => m.ride === 'bench')).pad, 2)
a.send({ t: 'rideWith', to: c.id, ride: 'ferris', pad: 0, spot: 0, cabin: 3, at: 1 })
await wait(200)
assert.ok(!c.log.some((m) => m.t === 'rideWith'))
// The photobooth too: stepping in brings the hand you hold
a.send({ t: 'pod', do: 'enter' })
assert.deepEqual((await c.wait('pod', (m) => !!m.pod?.members.includes(b.id))).pod?.members, [a.id, b.id])
a.send({ t: 'pod', do: 'leave' })
b.send({ t: 'pod', do: 'leave' })
await c.wait('pod', (m) => m.pod === null)
b.send({ t: 'unlink' })
await c.wait('unlink')
ok('carry and hands need an accepted request, and hand holders board rides and the photobooth together')

// Asked by b, since a has used up its asks for now
b.send({ t: 'ask', kind: 'dance', to: a.id })
assert.equal((await a.wait('ask', (m) => m.kind === 'dance')).from, b.id)
a.send({ t: 'answer', from: b.id, ok: true })
assert.deepEqual((await c.wait('link', (m) => m.link.kind === 'dance')).link, { kind: 'dance', leader: b.id, follower: a.id })
a.move([1, 0, 39, 0.5, 22])
await wait(300)
assert.equal(b.at.get(a.n)![4], 22)
a.send({ t: 'unlink' })
await c.wait('unlink', (m) => m.follower === a.id)
ok('dancing together needs a yes, and dance moves travel with positions')

const img = `data:image/jpeg;base64,${'A'.repeat(2000)}`
a.send({ t: 'snap', img, caption: 'just us', to: [b.id] })
const snap = (await b.wait('snap')).snap
c.send({ t: 'snapGet', id: snap.id })
assert.equal((await c.wait('snapImg')).img, null)
assert.deepEqual((await a.wait('snap')).snap.mine, { views: 0, to: '**** Bo', replies: [] })
for (const want of [img, null]) {
  b.send({ t: 'snapGet', id: snap.id })
  assert.equal((await b.wait('snapImg')).img, want)
}
for (let i = 0; i < 2; i++) {
  a.send({ t: 'snapGet', id: snap.id })
  assert.equal((await a.wait('snapImg')).img, img)
}
assert.equal((await a.wait('snapViews')).views, 1)
await wait(100)
assert.ok(!a.log.some((m) => m.t === 'snapViews'))
assert.ok(!c.log.some((m) => m.t === 'snap'))
a.send({ t: 'snap', img: 'data:text/html;base64,AAAA', caption: '', to: 'all' })
await wait(150)
assert.ok(!c.log.some((m) => m.t === 'snap'))
a.send({ t: 'snap', img, caption: 'for all', to: 'all' })
const open = (await b.wait('snap')).snap
await a.wait('snap')
for (let i = 0; i < 2; i++) {
  b.send({ t: 'snapGet', id: open.id })
  assert.equal((await b.wait('snapImg')).img, img)
}
await a.wait('snapViews')
await c.wait('snap')
ok('private snaps open once, only for their recipients, and public ones as often as you like')

b.send({ t: 'snapReply', id: snap.id, text: 'love this shit' })
const answer = await a.wait('snapReply')
assert.deepEqual([answer.id, answer.reply.from, answer.reply.text, answer.reply.pid], [snap.id, '**** Bo', 'love this ****', b.id])
c.send({ t: 'snapReply', id: snap.id, text: 'let me in' })
assert.match((await c.wait('notice')).text, /gone/)
a.send({ t: 'snapReply', id: snap.id, text: 'my own' })
await a.wait('notice', (m) => /gone/.test(m.text))
assert.ok(!c.log.some((m) => m.t === 'snapReply'))
ok('replies to a snap reach only the person who posted it')

a.send({ t: 'wish', text: 'snow tomorrow', color: '#ffd166' })
const wish = (await b.wait('wish')).wish
assert.equal(wish.text, 'snow tomorrow')
a.send({ t: 'score', game: 'sled', score: 5 })
a.send({ t: 'gameStart', game: 'sled' })
a.send({ t: 'score', game: 'sled', score: 99999 })
await wait(200)
assert.ok(!b.log.some((m) => m.t === 'scores'))
a.send({ t: 'gameStart', game: 'sled' })
a.send({ t: 'score', game: 'sled', score: 7 })
await b.wait('scores', (m) => m.game === 'sled')
ok('wishes and plausible scores are stored and shared')

const before = a.welcome.coins
// Newcomers start with join coins, so this asks for more than they have
a.send({ t: 'super', text: 'too poor', tier: 'aurora' })
await a.wait('notice', (m) => /more coins/.test(m.text))
for (const p of [a, b]) {
  await admin({ action: 'coins', id: p.welcome.wallet, amount: 100 })
  assert.equal((await p.wait('coins', (m) => m.added === 100)).added, 100)
}
a.send({ t: 'super', text: 'hello sky', tier: 'spark' })
assert.equal((await a.wait('coins')).coins, before)
b.send({ t: 'super', text: 'second in line', tier: 'spark' })
const s1 = (await c.wait('super')).sc
const s2 = (await c.wait('super')).sc
assert.ok(s2.startAt >= s1.startAt + s1.seconds * 1000)
ok('super chats queue without overlapping')

await admin({ action: 'coins', id: a.welcome.wallet, amount: 200 })
await a.wait('coins', (m) => m.added === 200)
a.send({ t: 'unlock', item: 'hat.bow' })
assert.ok((await a.wait('owned', (m) => m.items.includes('hat.bow'))).items.includes('hat.bow'))
a.send({ t: 'gift', to: b.id, key: 'hat.santa' })
assert.match((await a.wait('notice', (m) => /not yours/.test(m.text))).text, /not yours/)
a.send({ t: 'gift', to: b.id, key: 'hat.bow' })
assert.equal((await b.wait('gift')).key, 'hat.bow')
b.send({ t: 'takeGift', from: a.id, ok: true })
assert.deepEqual(await a.wait('gifted'), { t: 'gifted', to: b.id, key: 'hat.bow' })
assert.ok(!(await a.wait('owned', (m) => !m.items.includes('hat.bow'))).items.includes('hat.bow'))
assert.ok((await b.wait('owned', (m) => m.items.includes('hat.bow'))).items.includes('hat.bow'))
b.send({ t: 'takeGift', from: a.id, ok: true })
await wait(150)
assert.ok(!a.log.some((m) => m.t === 'gifted'))
ok('bought things can be gifted once, and move to the new owner')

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
assert.deepEqual([snap.id, open.id].map((id) => b2.welcome.snaps.find((x) => x.id === id)!.opened), [true, undefined])
ok('a returning player still has their private snaps, marked as opened')
const a2 = new TestPlayer('Ada', [0, 0, 40, 0, 0], tokenA)
await a2.ready
assert.deepEqual(a2.welcome.snaps.find((x) => x.id === snap.id)!.mine!.replies.map((r) => [r.text, r.pid]), [['love this ****', b2.id]])
a2.close()
ok('replies are still there after coming back')

const act = async (body: object) => (await (await admin(body)).json()) as { ok: boolean }
interface Seen { bots: number; players: { id: string; name: string; muted: boolean; wallet: string }[]; bans: { wallet: string }[] }
const look = async () => (await (await admin()).json()) as Seen
await act({ action: 'clearBots' })
await wait(100)
a.log.length = 0
await act({ action: 'botMode', id: 'still' })
await act({ action: 'bots', amount: 3 })
const { info: bot, p: botAt } = fromEntry((await a.wait('join')).p)
assert.equal((await look()).bots, 3)
a.move([botAt[0], botAt[1], botAt[2], 0, 0])
await wait(250)
a.send({ t: 'give', to: bot.id, item: 'cocoa' })
assert.equal((await a.wait('gave')).to, bot.id)
a.send({ t: 'ask', kind: 'hands', to: bot.id })
assert.equal((await a.wait('link')).link.follower, bot.id)
a.send({ t: 'unlink' })
await a.wait('unlink')
await act({ action: 'botMode', id: 'fight' })
a.shots.length = 0
await wait(3000)
assert.ok(a.shots.some((s) => s.n === bot.n && s.gel))
await act({ action: 'botMode', id: 'wander' })
await act({ action: 'clearBots' })
await a.wait('leave', (m) => m.id === bot.id)
assert.equal((await look()).bots, 0)
ok('bots join, accept gifts and hands, shoot back and leave')

// A stall far down the street, so a business booked on the real list does not take its place
await act({ action: 'testStall', id: 12 })
assert.ok((await a.wait('stalls')).stalls.some((x) => x.n === 11 && x.test))
// 30 is the cafe, and from 31 on they are the stores in Ramhlun North
assert.equal((await act({ action: 'testStall', id: 30 })).ok, false)
assert.equal((await act({ action: 'testStall', id: 57 })).ok, false)
await act({ action: 'testStall', id: 12, on: false })
assert.ok(!(await a.wait('stalls')).stalls.some((x) => x.n === 11))
await act({ action: 'announce', text: 'doors open' })
assert.equal((await c.wait('announce', (m) => m.text === 'doors open')).text, 'doors open')
// Pinned chat: players can't pin, admins can from the game or the admin page, and late joiners see it
c.send({ t: 'pin', text: 'not allowed' })
await wait(300)
assert.ok(!a.log.some((m) => m.t === 'pin'))
await act({ action: 'pin', text: 'Live music at 7' })
assert.equal((await a.wait('pin')).pin?.text, 'Live music at 7')
const late = new TestPlayer('Late', [3, 0, 40, 0, 0])
await late.ready
assert.equal(late.welcome.pin?.text, 'Live music at 7')
c.send({ t: 'biz', do: 'admin', token: 'dev' })
await c.wait('adminAlert')
c.send({ t: 'pin', text: 'hello all', name: 'Cy' })
assert.equal((await late.wait('pin', (m) => m.pin?.text === 'hello all')).pin!.name, 'Cy')
c.send({ t: 'pin', text: null })
assert.equal((await late.wait('pin', (m) => m.pin === null)).pin, null)
late.close()
await act({ action: 'testSuper', text: 'free one' })
assert.equal((await c.wait('super', (m) => m.sc.text === 'free one')).sc.name, 'Winter Fest')
ok('admins can fill stalls, announce, pin a chat message and test the drones')

// The first to sit down hosts, the whole fest hears about it, and only the host starts early
a.log.length = c.log.length = 0
a.send({ t: 'war', on: true, pod: 0, side: 0 })
assert.match((await c.wait('announce', (m) => m.text.includes('Gel Blaster'))).text, /is hosting a 2v2 Gel Blaster match/)
c.send({ t: 'war', on: true, pod: 0, side: 1 })
const pod = (await a.wait('war', (m) => m.war.lobbies[0].sides[1].includes(c.id))).war.lobbies[0]
assert.equal(pod.host, a.id)
assert.deepEqual(pod.sides[0], [a.id])
c.send({ t: 'warVote', map: 2 })
await a.wait('war', (m) => m.war.lobbies[0].votes[c.id] === 2)
// One on each team: the countdown runs by itself
assert.ok(pod.startAt > Date.now() + WAR.autoMs - 5000, 'the countdown starts once each team has a player')
c.send({ t: 'warGo' })
await wait(300)
assert.ok(!a.log.some((m) => m.t === 'war' && m.war.lobbies[0].startAt > 0 && m.war.lobbies[0].startAt < pod.startAt), 'only the host starts early')
// Anyone on the pod can ask to wait longer
c.send({ t: 'warWait' })
const waited = (await a.wait('war', (m) => m.war.lobbies[0].startAt > pod.startAt)).war.lobbies[0]
assert.equal(waited.startAt, pod.startAt + WAR.waitMs)
assert.match((await a.wait('notice', (m) => m.text.includes('asked to wait'))).text, /Cy|wait/)
a.send({ t: 'warGo' })
const game = (await a.wait('war', (m) => m.war.phase === 'play', 15_000)).war
assert.deepEqual(game.teams, [[a.id], [c.id]])
assert.equal(game.map, 2)
assert.match((await c.wait('announce', (m) => m.text.startsWith('Gel Blaster match'))).text, /\(2v2\) is on/)
// Free to enter: nobody is charged
assert.ok(!a.log.some((m) => m.t === 'coins'))
a.send({ t: 'hold', item: 'gelBlaster', phone: 0 })
// Nobody can be hit before the round starts
await a.wait('war', (m) => m.war.stage === 'fight', WAR.readyMs + 3000)
for (let i = 0; i < 15 && !c.log.some((m) => m.t === 'warHit' && m.left === 0); i++) { a.send({ t: 'warHit', to: c.id }); await wait(130) }
const round = (await c.wait('war', (m) => m.war.phase === 'play' && m.war.score[0] === 1)).war
assert.equal(round.tally[a.id], 1)
c.log.length = 0
a.send({ t: 'warHit', to: c.id })
await wait(300)
assert.ok(!c.log.some((m) => m.t === 'warHit'), 'a splatted player is out until the next round')
c.send({ t: 'war', on: false })
assert.equal((await a.wait('war', (m) => m.war.phase === 'over')).war.roundWin, 0)
assert.match((await a.wait('announce', (m) => m.text.startsWith('Team A won'))).text, /the other team left/)
await wait(300)
assert.ok(!a.log.some((m) => m.t === 'coins'))
const reset = (await a.wait('war', (m) => m.war.phase === 'idle', WAR.overMs + 3000)).war
assert.equal(reset.teams.flat().includes(a.id), false, 'players are removed from the finished match')
ok('the first on a pod hosts and is announced, maps are voted, the countdown runs by itself, anyone can ask to wait, only the host starts early, a match is free, counts a splat as a round, spares whoever is out, and pays nothing when the rival walks off')

c.log.length = 0
await act({ action: 'chat', on: false })
await wait(1000)
a.send({ t: 'chat', text: 'anyone there' })
await a.wait('notice', (m) => /paused/.test(m.text))
await act({ action: 'chat', on: true })
await act({ action: 'mute', id: a.id })
await wait(1000)
a.send({ t: 'chat', text: 'muted words' })
await a.wait('notice', (m) => /muted/.test(m.text))
a.send({ t: 'wish', text: 'muted wish', color: '#ffd166' })
await wait(150)
assert.ok(!c.log.some((m) => m.t === 'chat' || m.t === 'wish'))
await act({ action: 'mute', id: a.id, on: false })
await wait(1000)
a.send({ t: 'chat', text: 'back again' })
assert.equal((await c.wait('chat')).text, 'back again')
ok('chat can be paused and players muted')

const wallet = (await look()).players.find((p) => p.id === b2.id)!.wallet
await act({ action: 'kick', id: b2.id })
assert.equal((await b2.wait('removed')).banned, false)
const b3 = new TestPlayer('Bo', [0, 0, 40, 0, 0], tokenB)
await b3.ready
await act({ action: 'ban', id: b3.id })
assert.equal((await b3.wait('removed')).banned, true)
const b4 = new TestPlayer('Bo', [0, 0, 40, 0, 0], tokenB)
b4.ready.catch(() => {})
assert.equal((await b4.wait('removed')).banned, true)
assert.ok((await look()).bans.some((x) => x.wallet === wallet))
await act({ action: 'unban', id: wallet })
const b5 = new TestPlayer('Bo', [0, 0, 40, 0, 0], tokenB)
await b5.ready
ok('a kicked player can return, a banned one only after it is lifted')
for (const p of [a, b5, c]) p.close()
console.log('\nall good')
setTimeout(() => process.exit(0), 200)
