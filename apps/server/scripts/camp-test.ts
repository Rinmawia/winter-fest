/** Camping on Sakawrhmuituai Tlang from the server's side. Needs `npm run dev` running on a fresh state, with ADMIN_TOKEN=dev. SLOW=1 also waits for the chicken and the tea (4 min). */
import assert from 'node:assert/strict'
import { Anim, CAMP, campFits, HIKE_BAG, type Camp, type Pos, STICKS, STOCK, TLANG_PEAK, bedOf, campSpot, fireOf, gearFits, hill, type StockItem } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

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
me.move([20, 0, 48, 0, 0])
await wait(300)
me.send({ t: 'buyStock', item: 'tent' })
await notice(me, /already have a 1 sleeper tent/)
me.move(at(TLANG_PEAK.x, TLANG_PEAK.z))
await wait(300)
ok('one tent of a size for each player')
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
me.move([20, 0, 48, 0, 0])
await wait(300)
me.log = []
me.send({ t: 'buyStock', item: 'tent' })
await notice(me, /already have a 1 sleeper tent/)
me.move(at(TLANG_PEAK.x, TLANG_PEAK.z))
await wait(300)
ok('also while it stands on the hill')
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
pal.send({ t: 'camp', id: c.id, do: 'out' })
await notice(pal, /Camper's camp/)
me.send({ t: 'camp', id: c.id, do: 'out' })
await camp(me, (x) => x.ends > 0 && x.ends <= Date.now() + 500)
ok('the fire can be put out, by its owner only')

// Somebody else lights it again, with a starter of their own, and feeds it
pal.send({ t: 'camp', id: c.id, do: 'light' })
await notice(pal, /need a bonfire starter/)
assert.equal(await buy(pal, 'fireStarter'), 1)
const twig = near[4]
pal.move(at(twig.x, twig.z))
await wait(350)
pal.send({ t: 'twig', i: twig.i })
assert.equal((await pal.wait('stock', (m) => m.item === 'sticks')).n, twig.n)
pal.move(at(fire.x + 0.9, fire.z))
await wait(400)
me.log = []
pal.send({ t: 'camp', id: c.id, do: 'light' })
c = await camp(me, (x) => x.ends > Date.now())
await notice(me, /Pal lit/)
assert.equal((await pal.wait('stock', (m) => m.item === 'fireStarter' && m.n === 0)).n, 0)
const theirsLit = c.ends
pal.send({ t: 'feed', id: c.id, n: 5 })
c = await camp(me, (x) => x.ends > theirsLit)
assert.deepEqual([c.ends - theirsLit, c.wood], [twig.n * CAMP.stickMs, have - 2])
ok('anybody lights the fire with their own starter and feeds it with their own wood')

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
me.send({ t: 'tentOut', id: c.id, tag: pal.tag })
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
// Everything at the camp moves with the tent, and tea is made at the fire
const spare = new TestPlayer('Brewer', at(0, 60))
await spare.ready
await fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify({ action: 'coins', id: spare.welcome.wallet, amount: 1000 }) })
await spare.wait('coins', (m) => m.why === 'admin')
spare.send({ t: 'unlock', item: HIKE_BAG })
assert.ok((await spare.wait('owned')).items.includes(HIKE_BAG))
for (const i of ['tent', 'fireStarter', 'kettle', 'teaLeaves', 'mug', 'lantern'] as const) assert.equal(await buy(spare, i), 1)
const theirs = campSpot(1, TLANG_PEAK.x + 8, TLANG_PEAK.z - 6, 1.9, [spot])!
const theirFire = fireOf(theirs)
spare.move(at(theirFire.x + 0.9, theirFire.z))
await wait(400)
spare.send({ t: 'pitch', ...theirs })
let b = await camp(spare, (x) => x.name === 'Brewer')
spare.send({ t: 'camp', id: b.id, do: 'brew' })
await notice(spare, /Light/)
spare.send({ t: 'camp', id: b.id, do: 'light' })
await camp(spare, (x) => x.id === b.id && x.ends > 0)
spare.send({ t: 'camp', id: b.id, do: 'brew' })
b = await camp(spare, (x) => x.id === b.id && x.kettle !== null)
assert.deepEqual([b.kettle!.by, b.kettle!.cups], [spare.tag, CAMP.cups])
spare.send({ t: 'pour', id: b.id, into: 'mug' })
await notice(spare, /not boiling/)
if (process.env.SLOW) {
  await wait(CAMP.boilMs + 500)
  spare.send({ t: 'pour', id: b.id, into: 'mug' })
  assert.equal((await spare.wait('stock', (m) => m.item === 'mugTea')).n, 1)
  b = await camp(spare, (x) => x.kettle?.cups === CAMP.cups - 1)
  spare.log = []
  spare.send({ t: 'eat', item: 'mugTea' })
  assert.equal((await spare.wait('stock', (m) => m.item === 'mug')).n, 1)
}
ok('a kettle goes on the fire, and nobody pours before it boils')
const other = [...Array(300).keys()].map((i) => ({ x: theirs.x + Math.cos(i) * i * 0.02, z: theirs.z + Math.sin(i) * i * 0.02, ry: 1 })).find((p) => Math.hypot(p.x - theirs.x, p.z - theirs.z) > 1.5 && campFits({ size: 1, ...p }, [spot]))!
const bad = [...Array(700).keys()].map((i) => ({ x: theirFire.x + Math.cos(i) * i * 0.01, z: theirFire.z + Math.sin(i) * i * 0.01, ry: 1 })).find((p) => !campFits({ size: 1, ...p }, [spot]))!
spare.send({ t: 'campMove', ...bad })
await notice(spare, /No room/)
spare.log = []
spare.send({ t: 'campMove', ...other })
const moved = await camp(spare, (x) => x.id === b.id)
assert.ok(Math.hypot(moved.x - other.x, moved.z - other.z) < 0.02 && moved.ends === b.ends && !!moved.kettle)
const lampAt = [...Array(300).keys()].map((i) => ({ x: theirFire.x + 0.9 + Math.cos(i) * i * 0.012, z: theirFire.z + Math.sin(i) * i * 0.012 })).filter((p) => gearFits('lantern', p.x, p.z, [spot, moved], []))
spare.send({ t: 'gear', kind: 'lantern', ...lampAt[0], ry: 0 })
const lamp = (await spare.wait('gear')).gear
pal.log = []
pal.move(at(lampAt[0].x, lampAt[0].z))
await wait(400)
pal.send({ t: 'gearMove', id: lamp.id, ...lampAt[0], ry: 0 })
await notice(pal, /Brewer's/)
const to = lampAt.find((p) => Math.hypot(p.x - lampAt[0].x, p.z - lampAt[0].z) > 0.6)!
spare.send({ t: 'gearMove', id: lamp.id, ...to, ry: 0 })
const now = (await spare.wait('gear', (m) => m.gear.id === lamp.id)).gear
assert.ok(Math.hypot(now.x - to.x, now.z - to.z) < 0.02)
pal.move(door())
ok('a tent moves with its fire and kettle, a lantern moves too, and only for their owners')
for (const i of ['sleepingBag', 'sleepingBag', 'bunting'] as const) { spare.log = []; await buy(spare, i) }
const byIt = at(fireOf(moved).x + 0.9, fireOf(moved).z)
for (const p of [spare, pal]) p.move(byIt)
await wait(300)
pal.send({ t: 'campDeco', id: b.id, item: 'bunting', on: true })
await notice(pal, /camp/)
let done = moved
for (const [item, on] of [['bunting', true], ['sleepingBag', true]] as const) { pal.log = []; spare.send({ t: 'campDeco', id: b.id, item, on }); done = await camp(pal, (k) => k.id === b.id) }
assert.deepEqual([done.deco, done.bags], [['bunting'], 1])
spare.log = []
spare.send({ t: 'campDeco', id: b.id, item: 'bunting', on: true })
await notice(spare, /already/)
spare.send({ t: 'campDeco', id: b.id, item: 'bunting', on: false })
assert.equal((await spare.wait('stock', (m) => m.item === 'bunting')).n, 1)
spare.send({ t: 'campDeco', id: b.id, item: 'bunting', on: true })
await wait(400)
ok('a tent takes decorations and sleeping bags, from its owner only, and gives them back')
spare.log = []
spare.send({ t: 'camp', id: b.id, do: 'pack' })
for (const i of ['tent', 'kettle', 'lantern', 'bunting'] as const) assert.equal((await spare.wait('stock', (m) => m.item === i)).n, 1)
assert.equal((await spare.wait('stock', (m) => m.item === 'sleepingBag')).n >= 1, true)
ok('the kettle packs up with the camp')
spare.close()

again.log = []
again.send({ t: 'camp', id: c.id, do: 'pack' })
await pal.wait('campGone', (m) => m.id === c.id)
assert.equal((await again.wait('stock', (m) => m.item === 'tent')).n, 1)
assert.equal((await again.wait('stock', (m) => m.item === 'sticks')).n, have - 2)
ok('the camp waits for its owner to come back, and packs into the bag')

pal.move(door())
await wait(400)
again.send({ t: 'give', to: pal.id, item: 'tent' })
await pal.wait('offer')
pal.send({ t: 'take', from: again.id, ok: true })
assert.equal((await pal.wait('stock', (m) => m.item === 'tent')).n, 1)
ok('a tent can be handed to a friend')

await fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify({ action: 'coins', id: again.welcome.wallet, amount: 1000 }) })
await again.wait('coins', (m) => m.why === 'admin')
again.log = []
assert.equal(await buy(again, 'tent'), 1)
again.move(door())
await wait(400)
again.send({ t: 'give', to: pal.id, item: 'tent' })
await notice(again, /Pal already has a 1 sleeper tent/)
ok('but not a second one of the same size')
process.exit(0)
