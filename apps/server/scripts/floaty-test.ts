/** Floaties on the river, from the server's side: seats, the anchor, slots for the speaker, drinks and other things. Needs `npm run dev` running with ADMIN_TOKEN=dev. About 20 seconds. */
import assert from 'node:assert/strict'
import { Anim, type Craft, FLOATY_SLOTS, JETTY, type Pos, type StockItem, WATER, anchoredAt, castSpot, craftSeat, floatOf, groundAt, launchSpot, toStream } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const at = (x: number, z: number, ry = 0, a: number = Anim.idle): Pos => [x, Math.round(groundAt(x, z, 0) * 100) / 100, z, ry, a]
const bank = at(JETTY.x1 - 5, JETTY.z)
const people = ['Lazy', 'Friend', 'Third'].map((name) => new TestPlayer(name, bank))
const [me, pal, third] = people
await Promise.all(people.map((p) => p.ready))
const craft = (p: TestPlayer, ok: (c: Craft) => boolean) => p.wait('craft', (m) => ok(m.c)).then((m) => m.c)
const quiet = async (p: TestPlayer, t: string) => { p.log = p.log.filter((m) => m.t !== t); await wait(500); assert.ok(!p.log.some((m) => m.t === t), `no ${t}`) }
const admin = (body: object) => fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify(body) })
const notice = (p: TestPlayer, re: RegExp) => p.wait('notice', (m) => re.test(m.text))
const stock = (p: TestPlayer, item: StockItem, n: number) => p.wait('stock', (m) => m.item === item && m.n === n)

await admin({ action: 'coins', id: me.welcome.wallet, amount: 5000 })
me.move([20, 0, 48, 0, 0])
await wait(300)
for (const item of ['floaty', 'floaty2', 'apiIce', 'rose'] as StockItem[]) { me.send({ t: 'buyStock', item }); await me.wait('stock', (m) => m.item === item && m.n > 0) }
me.send({ t: 'unlock', item: 'speaker' })
await me.wait('owned', (m) => m.items.includes('speaker'))
ok('floaties, an ice cream and a flower from the Store')

me.move(bank)
await wait(300)
const spot = launchSpot('floaty2', bank[0], bank[2])!
me.send({ t: 'craft', do: 'launch', kind: 'floaty2', ...spot })
await quiet(pal, 'craft')
me.send({ t: 'hold', item: 'floaty2', phone: 0 })
await wait(200)
me.send({ t: 'craft', do: 'launch', kind: 'floaty2', ...spot })
let c = await craft(pal, (c) => c.crew[0] === me.id)
assert.deepEqual([c.kind, c.owner, c.cargo], ['floaty2', me.tag, FLOATY_SLOTS.floaty2.cups.map(() => null)])
const id = c.id
pal.send({ t: 'craft', do: 'board', id })
await craft(me, (c) => c.id === id && c.crew[1] === pal.id)
third.send({ t: 'craft', do: 'board', id })
await notice(third, /No seat/)
ok('it goes in out of the hand only, a friend lies down beside, and it is full with two')

// ---- What lies on it ----
me.send({ t: 'craft', do: 'put', slot: 0, item: 'apiIce' })
c = await craft(pal, (c) => c.id === id && !!c.cargo![0])
assert.deepEqual(c.cargo![0], { item: 'apiIce', by: me.tag, name: 'Lazy' })
await stock(me, 'apiIce', 0)
me.send({ t: 'craft', do: 'put', slot: 1, item: 'rose' })
await craft(pal, (c) => c.id === id && !!c.cargo![1])
pal.send({ t: 'craft', do: 'put', slot: 1, item: 'cocoa' })
await notice(pal, /already/)
pal.send({ t: 'craft', do: 'put', slot: 2, item: 'apiIce' })
pal.send({ t: 'craft', do: 'put', slot: 9, item: 'cocoa' })
pal.send({ t: 'craft', do: 'put', slot: 2, item: 'rod' })
pal.send({ t: 'craft', do: 'take', slot: 1 })
third.send({ t: 'craft', do: 'take', slot: 0 })
await quiet(me, 'craft')
pal.send({ t: 'craft', do: 'take', slot: 0 })
await craft(me, (c) => c.id === id && !c.cargo![0])
await stock(pal, 'apiIce', 1)
pal.send({ t: 'craft', do: 'put', slot: 2, item: 'plush' })
await craft(me, (c) => c.id === id && c.cargo![2]?.item === 'plush')
ok('food and drinks are for everybody aboard, a flower only goes back to its owner, and nothing comes from nowhere')

// ---- The speaker ----
pal.send({ t: 'craft', do: 'speaker', on: true })
await notice(pal, /Store first/)
me.send({ t: 'craft', do: 'speaker', on: true })
const s = (await pal.wait('speaker', (m) => m.s.on === id)).s
assert.equal(s.name, 'Lazy')
me.send({ t: 'craft', do: 'speaker', on: false })
const off = (await pal.wait('speaker', (m) => m.s.id === s.id && m.s.on === undefined)).s
assert.ok(toStream(off.p[0], off.p[2]).out > 0, 'on dry ground')
me.send({ t: 'craft', do: 'speaker', on: true })
await pal.wait('speaker', (m) => m.s.on === id)
ok('the speaker rides along, and stands on the bank when it is taken off')

// ---- The anchor ----
const drift = { x: spot.x + 0.6, z: spot.z + 0.4, ry: spot.ry }
const seat = craftSeat('floaty2', drift.x, drift.z, drift.ry, 0)
me.move([seat.x, WATER + 0.2, seat.z, drift.ry, Anim.lie])
await wait(400)
pal.send({ t: 'craft', do: 'anchor', on: true, ...drift })
await quiet(me, 'craft')
me.send({ t: 'craft', do: 'anchor', on: true, ...drift })
c = await craft(pal, (c) => c.id === id && !!c.anchor)
assert.ok(Math.hypot(c.p[0] - drift.x, c.p[1] - drift.z) < 0.3)
const sway = anchoredAt(c, Date.now() + 60_000)
assert.ok(Math.hypot(sway.x - c.p[0], sway.z - c.p[1]) < 0.5)
ok('only who steers drops the anchor, and it stays about there')
me.send({ t: 'craft', do: 'leave' })
c = await craft(pal, (c) => c.id === id && !c.crew.includes(me.id))
assert.equal(c.crew[0], pal.id)
pal.send({ t: 'craft', do: 'leave' })
c = await craft(me, (c) => c.id === id && !c.crew.some(Boolean))
assert.ok(c.anchor)
pal.send({ t: 'craft', do: 'pack', id })
await quiet(me, 'craftGone')
ok('the friend takes over, and an anchored one waits with nobody on it')
third.move([20, 0, 48, 0, 0])
await wait(300)
await admin({ action: 'coins', id: third.welcome.wallet, amount: 500 })
await third.wait('coins')
third.send({ t: 'buyStock', item: 'floaty2' })
await stock(third, 'floaty2', 1)
third.move(bank)
third.send({ t: 'hold', item: 'floaty2', phone: 0 })
await wait(300)
third.send({ t: 'craft', do: 'launch', kind: 'floaty2', x: c.p[0], z: c.p[1], ry: 0 })
const other = await craft(pal, (x) => x.crew[0] === third.id)
assert.ok(Math.hypot(other.p[0] - c.p[0], other.p[1] - c.p[1]) > 2.5)
third.send({ t: 'craft', do: 'leave' })
await pal.wait('craftGone', (m) => m.id === other.id)
ok('another one goes in beside it, not on top')
me.send({ t: 'craft', do: 'pack', id })
await pal.wait('craftGone', (m) => m.id === id)
await stock(me, 'rose', 1)
await pal.wait('speaker', (m) => m.s.id === s.id && m.s.on === undefined)
ok('packed up, everything is back in the bag and the speaker plays on ashore')

// ---- Fishing from the water ----
await admin({ action: 'coins', id: me.welcome.wallet, amount: 5000 })
me.move([20, 0, 48, 0, 0])
await wait(300)
for (const item of ['rod3', 'kayak'] as StockItem[]) { me.send({ t: 'buyStock', item }); await stock(me, item, 1) }
for (const kind of ['floaty', 'kayak'] as const) {
  me.move(bank)
  me.send({ t: 'hold', item: kind, phone: 0 })
  await wait(400)
  const p = launchSpot(kind, bank[0], bank[2])!
  me.send({ t: 'craft', do: 'launch', kind, ...p })
  const on = await craft(pal, (x) => x.kind === kind && x.crew[0] === me.id)
  me.send({ t: 'hold', item: 'rod3', phone: 0 })
  const sit = craftSeat(kind, p.x, p.z, p.ry, 0)
  const pose = (a: number, dx = 0): Pos => [sit.x + dx, WATER + 0.2, sit.z, p.ry, a]
  const to = [0, 1, 2, 3, 4, 5].map((k) => castSpot(sit.x, sit.z, k)).find(Boolean)!
  if (kind === 'floaty') {
    me.move(pose(Anim.lie))
    await wait(400)
    me.send({ t: 'cast', ...to })
    await quiet(pal, 'line')
  }
  const up = kind === 'floaty' ? Anim.sit : Anim.paddle
  me.move(pose(up))
  await wait(400)
  me.send({ t: 'cast', ...to })
  await pal.wait('line', (m) => m.id === me.id && !!m.at)
  me.send({ t: 'rodStand', on: true })
  const { s: rod } = await pal.wait('stood', (m) => m.id === me.id && !!m.s)
  assert.equal(rod!.craft, on.id)
  const lies = floatOf(rod!, { x: p.x, z: p.z, ry: p.ry })
  assert.ok(Math.hypot(lies.x - to.x, lies.z - to.z) < 0.6, 'the float stays where it was')
  pal.log = pal.log.filter((m) => m.t !== 'line' && m.t !== 'stood')
  me.send({ t: 'cast', ...to })
  await quiet(pal, 'line')
  me.send({ t: 'rodStand', on: false })
  await pal.wait('stood', (m) => m.id === me.id && !m.s)
  me.send({ t: 'cast', ...to })
  await pal.wait('line', (m) => m.id === me.id && !!m.at)
  const away = Math.sign(sit.x - to.x) || 1
  me.move(pose(up, away * 2))
  await quiet(pal, 'line')
  me.send({ t: 'craft', do: 'leave' })
  await pal.wait('line', (m) => m.id === me.id && !m.at)
  await pal.wait('craftGone', (m) => m.id === on.id)
  pal.log = pal.log.filter((m) => m.t !== 'line')
}
ok('a rod stands in its holder on both, and until it is taken up again that one cannot be cast')
ok('a line goes out from a kayak and from a floaty once they sit up, drifting a little is fine, and getting off winds it in')

// ---- Gone for good ----
me.move(bank)
me.send({ t: 'hold', item: 'floaty', phone: 0 })
await wait(200)
me.send({ t: 'craft', do: 'launch', kind: 'floaty', ...launchSpot('floaty', bank[0], bank[2])! })
c = await craft(pal, (c) => c.kind === 'floaty' && c.crew[0] === me.id)
me.send({ t: 'craft', do: 'put', slot: 0, item: 'rose' })
await craft(pal, (x) => x.id === c.id && !!x.cargo![0])
me.close()
await pal.wait('craftGone', (m) => m.id === c.id, 40_000)
ok('one whose rider is gone does not stay behind')
people.forEach((p) => p.close())
process.exit(0)
