/** Fishing, kayaks and the two boats at the riverside, from the server's side. Needs `npm run dev` running with ADMIN_TOKEN=dev. It takes a boat for its whole minute, so about 2 minutes. */
import assert from 'node:assert/strict'
import { Anim, BOATS, DOCKS, FISH, JETTY, type Craft, type Pos, STOCK, type StockItem, STREAM, castSpot, craftSeat, gearFits, groundAt, launchSpot, toStream, zoneAt } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const at = (x: number, z: number, ry = 0, a: number = Anim.idle): Pos => [x, Math.round(groundAt(x, z, 0) * 100) / 100, z, ry, a]
const jetty = (i: number) => at(JETTY.x1 - 5 + i * 0.6, JETTY.z)
const token = crypto.randomUUID()
const people = ['Rower', 'Friend', 'Third', 'Waiter', 'Next'].map((name, i) => new TestPlayer(name, jetty(i), i ? undefined : token))
const [me, pal, third, fourth, fifth] = people
await Promise.all(people.map((p) => p.ready))
const craft = (p: TestPlayer, ok: (c: Craft) => boolean, ms?: number) => p.wait('craft', (m) => ok(m.c), ms).then((m) => m.c)
const notice = (p: TestPlayer, re: RegExp) => p.wait('notice', (m) => re.test(m.text))
const quiet = async (p: TestPlayer, t: string) => { p.log = p.log.filter((m) => m.t !== t); await wait(500); assert.ok(!p.log.some((m) => m.t === t), `no ${t}`) }

assert.equal(me.welcome.crafts?.filter((c) => c.kind === 'boat').length, 2)
assert.deepEqual([me.welcome.boatLine, me.welcome.bucket], [[], []])
assert.equal(zoneAt(...([me.at.get(me.n)![0], me.at.get(me.n)![2]] as const)), 'river')
ok('two boats lie at the jetty')

const admin = (body: object) => fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify(body) })
const buy = async (p: TestPlayer, item: StockItem) => {
  p.move([20, 0, 48, 0, 0])
  await wait(300)
  p.send({ t: 'buyStock', item })
  const got = await p.wait('stock', (m) => m.item === item)
  return got.n
}
assert.equal(await buy(me, 'rod'), 1)
assert.equal(await buy(me, 'bucket'), 1)
assert.ok(me.welcome.coins >= STOCK.rod.price + STOCK.bucket.price, 'somebody new can pay for a rod and a bucket')
ok('a newcomer can pay for the first rod and a bucket')

// ---- Fishing ----
const bank = (() => {
  for (const p of STREAM.slice(8, -8)) for (const side of [-1, 1]) for (let k = 0; k < 8; k++) {
    const [x, z] = [p.x + side * (p.half + 1.2), p.z]
    const c = castSpot(x, z, (k * Math.PI) / 4)
    if (c && toStream(x, z).out > 0.5) return { x, z, ry: (k * Math.PI) / 4, c }
  }
  throw Error('nowhere to fish')
})()
me.move(at(bank.x, bank.z, bank.ry))
await wait(300)
me.send({ t: 'cast', ...bank.c })
await quiet(pal, 'line')
me.send({ t: 'hold', item: 'rod', phone: 0 })
await wait(300)
const cast = async () => { me.send({ t: 'cast', x: bank.c.x, z: bank.c.z }); await pal.wait('line', (m) => m.id === me.id && !!m.at) }
await cast()
me.send({ t: 'reel' })
assert.equal((await me.wait('lost')).why, 'early')
ok('no line without a rod in the hand, and whoever reels in too early has nothing')
// The bucket stands on the bank, where everybody sees what is in it, and whoever fishes sits (Rin, 2026-12-27)
const stand = Array.from({ length: 400 }, (_, i) => ({ x: bank.x + Math.cos(i) * i * 0.009, z: bank.z + Math.sin(i) * i * 0.009 })).find((p) => gearFits('bucket', p.x, p.z, [], []))!
me.send({ t: 'gear', kind: 'bucket', ...stand, ry: 0 })
const bucket = (await pal.wait('gear', (m) => m.gear.kind === 'bucket')).gear
assert.deepEqual([bucket.by, bucket.fish], [me.tag, []])
assert.equal((await me.wait('stock', (m) => m.item === 'bucket' && m.n === 0)).n, 0)
me.move(at(bank.x, bank.z, bank.ry, Anim.sit))
let caught = 0
let slipped = 0
let tries = 0
const until = Date.now() + 75_000
while (!caught && Date.now() < until) {
  me.log = me.log.filter((m) => !['line', 'lost', 'landed', 'bucket'].includes(m.t))
  me.send({ t: 'cast', x: bank.c.x, z: bank.c.z })
  const { pull } = await me.wait('line', (m) => m.id === me.id && !!m.bite, 19_500)
  // The first one is missed: the needle at the end of its bar. Then one said to be in the middle before it can be there
  const mid = pull!.ms / 4
  if (tries++ > 1) await wait(mid)
  me.send({ t: 'reel', at: tries === 1 ? 0 : mid })
  const got = await Promise.race([me.wait('landed', (m) => m.id === me.id).catch(() => null), me.wait('lost').then(() => null, () => null)])
  if (!got) { slipped++; continue }
  caught++
  assert.ok(got.fish in FISH && got.kg > 0 && got.kept)
  const { fish } = await me.wait('bucket')
  assert.equal(fish.length, 1)
  assert.equal(fish[0].fish, got.fish)
  assert.deepEqual((await pal.wait('gear', (m) => m.gear.id === bucket.id && m.gear.fish!.length > 0)).gear.fish, [{ id: fish[0].id, fish: got.fish, kg: got.kg }])
  const late = new TestPlayer('Late', jetty(0))
  await late.ready
  assert.equal(late.welcome.gear?.find((g) => g.id === bucket.id)?.fish?.length, 1)
  late.close()
  me.send({ t: 'fishFree', id: fish[0].id })
  assert.equal((await me.wait('bucket')).fish.length, 0)
}
assert.ok(caught, `nothing in ${slipped} bites`)
await pal.wait('gear', (m) => m.gear.id === bucket.id && !m.gear.fish!.length)
ok(`a fish after ${slipped} that got away, caught sitting, seen by all in the bucket on the bank, and let go again`)
me.send({ t: 'gearUp', id: bucket.id })
await pal.wait('gearGone', (m) => m.ids.includes(bucket.id))
assert.equal((await me.wait('stock', (m) => m.item === 'bucket' && m.n === 1)).n, 1)
ok('the bucket goes back into the bag')

// ---- Boats ----
me.send({ t: 'hold', item: null, phone: 0 })
people.forEach((p, i) => p.move(jetty(i)))
await wait(400)
for (const p of people) p.log = p.log.filter((m) => m.t !== 'craft')
me.send({ t: 'craft', do: 'board', id: 0 })
let boat = await craft(pal, (c) => c.id === 0 && c.crew[0] === me.id)
assert.ok(boat.startBy! > Date.now() + BOATS.boardMs - 4000 && !boat.until)
pal.send({ t: 'craft', do: 'board', id: 0 })
await craft(me, (c) => c.id === 0 && c.crew[1] === pal.id)
third.send({ t: 'craft', do: 'board', id: 1 })
await craft(me, (c) => c.id === 1 && c.crew[0] === third.id)
fourth.send({ t: 'craft', do: 'line', on: true })
await me.wait('boatLine', (m) => m.ids[0] === fourth.id)
fifth.send({ t: 'craft', do: 'line', on: true })
await me.wait('boatLine', (m) => m.ids.length === 2)
ok('the first one in rows, friends get in, and the others wait in line')
pal.send({ t: 'craft', do: 'start' })
await quiet(me, 'craft')
me.send({ t: 'craft', do: 'start' })
boat = await craft(pal, (c) => c.id === 0 && !!c.until)
const began = Date.now()
fourth.send({ t: 'craft', do: 'board', id: 0 })
await notice(fourth, /out on the river/)
ok('only who rows starts the minute, and nobody gets into a boat that is out')
const row = craftSeat('boat', DOCKS[0].x + 8, DOCKS[0].z, Math.PI / 2, 0)
me.move([row.x, -7, row.z, Math.PI / 2, Anim.paddle])

// The other boat meanwhile
third.send({ t: 'craft', do: 'leave' })
const held = await craft(fourth, (c) => c.id === 1 && !!c.held)
assert.equal(held.held!.id, fourth.id)
fifth.send({ t: 'craft', do: 'board', id: 1 })
await notice(fifth, /turn/)
fourth.send({ t: 'craft', do: 'board', id: 1 })
await craft(fifth, (c) => c.id === 1 && c.crew[0] === fourth.id && !c.held)
ok('a free boat is kept for whoever is first in line')
fourth.ws.close()
await craft(fifth, (c) => c.id === 1 && !c.crew.some(Boolean), 25_000)
ok('a boat goes back when who rows it is gone')
boat = await craft(pal, (c) => c.id === 0 && !c.until && !c.crew.some(Boolean), BOATS.rideMs + 3000)
assert.ok(Math.abs(Date.now() - began - BOATS.rideMs) < 2500, `${Date.now() - began} ms`)
assert.deepEqual(boat.p.slice(0, 2), [DOCKS[0].x, DOCKS[0].z].map((v) => Math.round(v * 100) / 100))
ok('after one minute the boat lies at the jetty again, and everybody is out')

// ---- Kayak ----
me.log = me.log.filter((m) => m.t !== 'stock')
await admin({ action: 'coins', id: me.welcome.wallet, amount: 500 })
await me.wait('coins', (m) => m.why === 'admin')
assert.equal(await buy(me, 'kayak'), 1)
me.move(at(bank.x, bank.z))
await wait(300)
const spot = launchSpot('kayak', bank.x, bank.z)!
me.send({ t: 'craft', do: 'launch', kind: 'kayak', ...spot })
await quiet(pal, 'craft')
me.send({ t: 'hold', item: 'kayak', phone: 0 })
await wait(300)
me.send({ t: 'craft', do: 'launch', kind: 'kayak', ...spot })
const k = await craft(pal, (c) => c.kind === 'kayak')
me.send({ t: 'craft', do: 'leave' })
await pal.wait('craftGone', (m) => m.id === k.id)
ok('a kayak goes in from the hand, and back into the bag')
for (const p of people) p.close()
process.exit(0)
