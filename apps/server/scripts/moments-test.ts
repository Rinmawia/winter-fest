/** Moments kept for the film page: run against `npm run dev` on a fresh state. */
import assert from 'node:assert/strict'
import { Anim, MOMENTS, type MomentFilm, type MomentInfo, type Pos, fromEntry, momentBar, readFrame, unpackPos } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const API = `http://${HOST}/parties/festival/main`
const auth = { authorization: 'Bearer dev' }
const get = async (q: string, headers: Record<string, string> = auth) => fetch(API + q, { headers })
const post = async (body: object) => (await fetch(API, { method: 'POST', headers: auth, body: JSON.stringify(body) })).json() as Promise<{ ok: boolean }>
const list = async () => (await get('?moments')).json() as Promise<{ on: boolean; moments: MomentInfo[] }>
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)

assert.equal(momentBar(MOMENTS.soon - 1), Infinity)
assert.ok(momentBar(MOMENTS.soon) > momentBar(MOMENTS.late) && momentBar(MOMENTS.late * 3) === 1)
assert.equal((await get('?moments', {})).status, 401)
assert.equal((await get('?moment=1', {})).status, 401)
ok('only admins see them, and the bar comes down with time')

const a = new TestPlayer('Dancer', [0, 0, 20, 0, Anim.dance])
const b = new TestPlayer('Walker', [2, 0, 21, 0, 0])
const far = new TestPlayer('Far', [-140, 0, 40, 0, 0])
await Promise.all([a.ready, b.ready, far.ready])
a.send({ t: 'status', text: 'my secret status' })
let x = 0
const walk = setInterval(() => b.move([2 + (x += 0.3), 0, 21, 1.5, Anim.walk]), 200)
await wait(500)
const had = (await list()).moments.length
assert.ok((await post({ action: 'momentNow' })).ok)
await wait(3000)
b.send({ t: 'chat', text: 'nobody may read this later' })
a.send({ t: 'hold', item: 'glowstick' as never, phone: 1 })
await wait(MOMENTS.ms - 2000)
clearInterval(walk)
const { moments } = await list()
assert.equal(moments.length, had + 1)
const [m] = moments
assert.equal(m.who, a.id)
assert.equal(m.kind, 'dance')
assert.deepEqual(m.with, [b.id])
const raw = await (await get(`?moment=${m.id}`)).text()
const film = JSON.parse(raw) as MomentFilm
assert.deepEqual(film.players.map((e) => fromEntry(e).info.name).sort(), ['Dancer', 'Walker'])
const seen: Pos[] = []
for (const [, f] of film.frames) readFrame(Uint8Array.from(atob(f), (c) => c.charCodeAt(0)).buffer, () => {}, (who, v, at) => { if (who === b.n) seen.push(unpackPos(v, at)) })
assert.ok(seen.length > 30 && seen.at(-1)![0] - seen[0][0] > 9)
ok(`ten seconds with the people nearby and how they moved (${Math.round(raw.length / 1024)} KB)`)
assert.ok(film.news.some(([, x]) => x.t === 'hold' && x.id === a.id))
for (const secret of ['nobody may read', 'my secret status', a.tag, a.welcome.wallet, a.welcome.claim]) assert.ok(!raw.includes(secret), secret)
ok('what was in their hands is in it; chat, status lines, tags and wallets are not')

assert.ok((await post({ action: 'moments', on: false })).ok)
assert.equal((await list()).on, false)
await post({ action: 'moments', on: true })
await post({ action: 'momentDrop', id: m.id })
assert.equal((await get(`?moment=${m.id}`)).status, 404)
ok('it can be turned off, and a moment thrown away')

// Walker wants out: taken out of the one there is, also while it is being taken, and not in the next
const film2 = async (id: number) => { const r = await get(`?moment=${id}`); return r.status === 200 ? await r.json() as MomentFilm : null }
const names = (f: MomentFilm | null) => f?.players.map((e) => fromEntry(e).info.name).sort()
const moves = (f: MomentFilm | null, who: number) => f!.frames.reduce((k, [, x]) => { readFrame(Uint8Array.from(atob(x), (c) => c.charCodeAt(0)).buffer, () => {}, (m) => { if (m === who) k++ }); return k }, 0)
assert.equal(b.welcome.noMoments, false)
// A new one each time, as people take turns
let star = a
const dancer = async () => { star.close(); star = new TestPlayer('Dancer', [0, 0, 20, 0, Anim.dance]); await star.ready; await wait(500) }
far.close()
await dancer()
const step = setInterval(() => b.move([2 + (x += 0.1), 0, 21, 1.5, Anim.walk]), 200)
await post({ action: 'momentNow' })
await wait(MOMENTS.ms + 1000)
const [k] = (await list()).moments
assert.deepEqual(names(await film2(k.id)), ['Dancer', 'Walker'])
assert.ok(moves(await film2(k.id), b.n) > 10)
await dancer()
await post({ action: 'momentNow' })
await wait(3000)
b.send({ t: 'moments', on: false })
assert.equal((await b.wait('moments')).on, false)
const cut = await film2(k.id)
assert.deepEqual(names(cut), ['Dancer'])
assert.deepEqual(cut!.info.with, [])
assert.equal(moves(cut, b.n), 0)
await wait(MOMENTS.ms - 2000)
const [k2] = (await list()).moments
assert.notEqual(k2.id, k.id)
assert.deepEqual(names(await film2(k2.id)), ['Dancer'])
await dancer()
await post({ action: 'momentNow' })
await wait(MOMENTS.ms + 1000)
const [k3] = (await list()).moments
assert.deepEqual(names(await film2(k3.id)), ['Dancer'])
clearInterval(step)
ok('somebody who wants out is in no old, running or new moment')
b.send({ t: 'moments', on: true })
assert.equal((await b.wait('moments')).on, true)
assert.deepEqual(names(await film2(k.id)), ['Dancer'])
star.send({ t: 'moments', on: false })
assert.equal((await star.wait('moments')).on, false)
assert.equal(await film2(k3.id), null)
assert.deepEqual(names(await film2(k.id)), ['Dancer'])
star.send({ t: 'moments', on: true })
await star.wait('moments', (m) => m.on)
ok('ones about them are gone for good, and coming back only counts for new ones')

const had2 = (await list()).moments.length
await post({ action: 'momentNow' })
await wait(MOMENTS.least + 1000)
for (const p of [star, b]) p.close()
await wait(1500)
assert.equal((await list()).moments.length, had2 + 1)
ok('one that was cut short because everybody left is kept if it is long enough')
const again = new TestPlayer('Out', [0, 0, 20, 0, 0], 'a'.repeat(32))
await again.ready
again.send({ t: 'moments', on: false })
await again.wait('moments')
again.close()
await wait(300)
const back = new TestPlayer('Out', [0, 0, 20, 0, 0], 'a'.repeat(32))
await back.ready
assert.equal(back.welcome.noMoments, true)
await post({ action: 'momentNow' })
await wait(500)
back.close()
ok('it is remembered for the next visit')
process.exit(0)
