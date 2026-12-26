/** Camping on Sakawrhmuituai Tlang from the server's side. Needs `npm run dev` running on a fresh state. SLOW=1 also waits for the chicken (3 min). */
import assert from 'node:assert/strict'
import { Anim, CAMP, type Camp, type Pos, STICKS, STOCK, TLANG_PEAK, bedOf, campSpot, fireOf, gearFits, hill, type StockItem } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const at = (x: number, z: number): Pos => [x, Math.round(hill(x, z) * 100) / 100, z, 0, 0]
const token = crypto.randomUUID()
const me = new TestPlayer('Camper', at(TLANG_PEAK.x, TLANG_PEAK.z), token)
const pal = new TestPlayer('Pal', at(TLANG_PEAK.x, TLANG_PEAK.z))
await Promise.all([me.ready, pal.ready])
assert.deepEqual(me.welcome.camps, [])
const coins = me.welcome.coins
// The Store is closed on the hill, so they go down for it and come back up
const buy = async (p: TestPlayer, item: StockItem) => {
  p.move([20, 0, 48, 0, 0])
  await wait(300)
  p.send({ t: 'buyStock', item })
  const { n } = await p.wait('stock', (m) => m.item === item)
  p.move(at(TLANG_PEAK.x, TLANG_PEAK.z))
  await wait(300)
  return n
}
const camp = (p: TestPlayer, ok: (c: Camp) => boolean) => p.wait('camp', (m) => ok(m.camp)).then((m) => m.camp)
const notice = (p: TestPlayer, re: RegExp) => p.wait('notice', (m) => re.test(m.text))

me.send({ t: 'buyStock', item: 'sticks' })
await wait(400)
assert.ok(!me.log.some((m) => m.t === 'stock'))
ok('firewood cannot be bought')
for (const i of ['tent', 'fireStarter', 'rawChicken'] as const) assert.equal(await buy(me, i), 1)
assert.ok(coins >= STOCK.tent.price + STOCK.fireStarter.price + STOCK.rawChicken.price)
ok('the store sells the tent, the starter and the raw chicken down at the fest')

const spot = campSpot(1, TLANG_PEAK.x, TLANG_PEAK.z, 1.9, [])!
me.send({ t: 'pitch', size: 1, x: TLANG_PEAK.x, z: TLANG_PEAK.z, ry: 0 })
await notice(me, /No room/)
me.send({ t: 'pitch', ...spot, size: 4 })
assert.equal((await me.wait('stock', (m) => m.item === 'tent4')).n, 0)
me.send({ t: 'pitch', ...spot })
let c = await camp(pal, () => true)
assert.equal((await me.wait('stock', (m) => m.item === 'tent')).n, 0)
assert.deepEqual([c.name, c.by, c.size, c.wood, c.ends], ['Camper', me.tag, 1, 0, 0])
ok('a tent goes up for everybody to see, but not on the trail, nor one that was not bought')

const near = STICKS.map((s, i) => ({ ...s, i })).sort((a, b) => Math.hypot(a.x - spot.x, a.z - spot.z) - Math.hypot(b.x - spot.x, b.z - spot.z))
me.send({ t: 'twig', i: near[near.length - 1].i })
let have = 0
for (const s of near.slice(0, 4)) {
  me.move(at(s.x, s.z))
  await wait(350)
  me.send({ t: 'twig', i: s.i })
  have = (await me.wait('stock', (m) => m.item === 'sticks')).n
  await pal.wait('twig', (m) => m.i === s.i && !m.up)
  me.send({ t: 'twig', i: s.i })
}
await wait(400)
assert.equal(have, near.slice(0, 4).reduce((a, s) => a + s.n, 0))
assert.ok(!me.log.some((m) => m.t === 'stock' && m.item === 'sticks'))
ok(`twigs are picked up once, and only from close by: ${have} sticks`)

const fire = fireOf(spot)
for (const p of [me, pal]) p.move(at(fire.x + 0.9, fire.z))
await wait(400)
pal.send({ t: 'camp', id: c.id, do: 'stack' })
await notice(pal, /Camper's camp/)
me.send({ t: 'camp', id: c.id, do: 'stack' })
c = await camp(me, (x) => x.wood > 0)
assert.equal(c.wood, have)
me.send({ t: 'feed', id: c.id, n: 1 })
await notice(me, /out/)
me.send({ t: 'camp', id: c.id, do: 'cook' })
await notice(me, /Light/)
me.send({ t: 'camp', id: c.id, do: 'light' })
c = await camp(me, (x) => x.ends > 0)
const lit = c.ends
assert.ok(Math.abs(lit - Date.now() - CAMP.startMs) < 3000)
me.send({ t: 'feed', id: c.id, n: 2 })
c = await camp(me, (x) => x.ends > lit)
assert.deepEqual([c.ends - lit, c.wood], [2 * CAMP.stickMs, have - 2])
ok('firewood is stacked by the tent and keeps the bonfire burning')

me.send({ t: 'camp', id: c.id, do: 'cook' })
c = await camp(pal, (x) => x.chicken !== null)
assert.equal(c.chicken!.by, me.tag)
pal.send({ t: 'camp', id: c.id, do: 'serve' })
await notice(pal, /somebody else/)
if (process.env.SLOW) {
  await wait(CAMP.cookMs + 1000)
  me.send({ t: 'camp', id: c.id, do: 'serve' })
  await notice(me, /Golden/)
  assert.equal((await me.wait('stock', (m) => m.item === 'arPumHem')).n, 1)
  me.send({ t: 'eat', item: 'arPumHem' })
  assert.equal((await me.wait('stock', (m) => m.item === 'arPumHem')).n, 0)
  ok('after two minutes the chicken is done, and can be eaten')
} else {
  me.send({ t: 'camp', id: c.id, do: 'serve' })
  await notice(me, /Still raw/)
  ok('the chicken is only its owner\'s, and comes off raw when it is too soon')
}
me.send({ t: 'camp', id: c.id, do: 'out' })
await camp(me, (x) => x.ends > 0 && x.ends <= Date.now() + 500)
ok('the fire can be put out')

// Coming in only with the owner's yes, and not at all while the tent is closed
const door = () => at(fire.x + 0.9, fire.z)
const lie = (): Pos => { const b = bedOf(spot, 0); return [b.x, Math.round((hill(b.x, b.z) + 0.14) * 100) / 100, b.z, spot.ry, Anim.sleep] }
pal.move(lie())
assert.equal((await pal.wait('tentIn', (m) => m.id === c.id)).ok, false)
pal.move(door())
pal.send({ t: 'camp', id: c.id, do: 'shut' })
await notice(pal, /Camper's camp/)
me.send({ t: 'camp', id: c.id, do: 'shut' })
await camp(pal, (x) => x.shut)
pal.send({ t: 'tentAsk', id: c.id })
await notice(pal, /closed/)
me.send({ t: 'camp', id: c.id, do: 'open' })
await camp(pal, (x) => !x.shut)
me.send({ t: 'tentLet', from: pal.id, ok: true })
await wait(300)
assert.ok(!pal.log.some((m) => m.t === 'tentIn' && m.ok), 'a yes nobody asked for')
pal.send({ t: 'tentAsk', id: c.id })
assert.equal((await me.wait('tentAsk')).from, pal.id)
me.send({ t: 'tentLet', from: pal.id, ok: true })
c = await camp(pal, (x) => x.guests.length > 0)
assert.deepEqual(c.guests, [{ tag: pal.tag, name: 'Pal' }])
assert.equal((await pal.wait('tentIn', (m) => m.ok)).id, c.id)
pal.log = []
pal.move(lie())
await wait(1500)
assert.ok(!pal.log.some((m) => m.t === 'tentIn'))
me.send({ t: 'tentOut', tag: pal.tag })
await pal.wait('tentIn', (m) => !m.ok)
pal.move(door())
ok('others come into a tent only when its owner says yes, and nobody asks at a closed one')

// Chairs and lanterns
const sitter = new TestPlayer('Sitter', at(0, 60))
await sitter.ready
for (const i of ['campChair', 'lantern'] as const) assert.equal(await buy(sitter, i), 1)
const free = [...Array(400).keys()].map((i) => ({ x: fire.x + Math.cos(i) * i * 0.02, z: fire.z + Math.sin(i) * i * 0.02 })).filter((p) => gearFits('campChair', p.x, p.z, [spot], []))[0]
sitter.move(at(free.x, free.z))
await wait(400)
sitter.send({ t: 'gear', kind: 'campChair', x: fire.x, z: fire.z, ry: 0 })
await notice(sitter, /No room/)
sitter.send({ t: 'gear', kind: 'campChair', ...free, ry: 1 })
const chair = (await pal.wait('gear')).gear
assert.deepEqual([chair.kind, chair.name, chair.by], ['campChair', 'Sitter', sitter.tag])
assert.equal((await sitter.wait('stock', (m) => m.item === 'campChair' && m.n === 0)).n, 0)
pal.move(at(free.x, free.z))
await wait(400)
pal.send({ t: 'gearUp', id: chair.id })
await notice(pal, /Sitter's/)
sitter.send({ t: 'gearUp', id: chair.id })
assert.deepEqual((await pal.wait('gearGone')).ids, [chair.id])
assert.equal((await sitter.wait('stock', (m) => m.item === 'campChair' && m.n === 1)).n, 1)
sitter.close()
pal.move(door())
ok('a camping chair stands on the hill for all, and only its owner folds it up')

// Asleep in the tent, then gone, and back again
const bed = bedOf(spot, 0)
me.move([bed.x, Math.round((hill(bed.x, bed.z) + 0.14) * 100) / 100, bed.z, spot.ry, Anim.sleep])
await wait(600)
me.close()
await wait(600)
const awake = new TestPlayer('Camper', at(0, 60), token)
await awake.ready
assert.deepEqual(awake.welcome.nap, { id: c.id, bed: 0 })
// Lies down again for a moment, gets up and leaves
awake.move([bed.x, Math.round((hill(bed.x, bed.z) + 0.14) * 100) / 100, bed.z, spot.ry, Anim.sleep])
await wait(1500)
awake.move(at(fire.x + 0.9, fire.z))
await wait(600)
awake.close()
ok('who leaves asleep in a tent wakes up there')
await wait(600)
const again = new TestPlayer('Camper', at(fire.x + 0.9, fire.z), token)
await again.ready
assert.equal(again.welcome.camps!.length, 1)
assert.equal(again.welcome.nap, undefined)
again.log = []
again.send({ t: 'camp', id: c.id, do: 'pack' })
await pal.wait('campGone', (m) => m.id === c.id)
assert.equal((await again.wait('stock', (m) => m.item === 'tent')).n, 1)
assert.equal((await again.wait('stock', (m) => m.item === 'sticks')).n, have - 2)
ok('the camp waits for its owner to come back, and packs into the bag')

again.send({ t: 'give', to: pal.id, item: 'tent' })
await pal.wait('offer')
pal.send({ t: 'take', from: again.id, ok: true })
assert.equal((await pal.wait('stock', (m) => m.item === 'tent')).n, 1)
ok('a tent can be handed to a friend')
process.exit(0)
