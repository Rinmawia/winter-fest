/** What becomes of a catch, from the server's side: roasted over a bonfire, or sold to the Store. Needs `npm run dev` running with ADMIN_TOKEN=dev. SLOW=1 also waits until the fish is done (2 min). */
import assert from 'node:assert/strict'
import { Anim, CAMP, FISHING, FISH_STAND, type Camp, type Pos, STREAM, type StockItem, campSpot, castSpot, fireOf, fishWorth, gearFits, groundAt, toStream } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const at = (x: number, z: number, ry = 0, a: number = Anim.idle): Pos => [x, Math.round(groundAt(x, z, 0) * 100) / 100, z, ry, a]
const FEST: Pos = [20, 0, 48, 0, 0]
const token = crypto.randomUUID()
const me = new TestPlayer('Angler', FEST, token)
const pal = new TestPlayer('Friend', FEST)
await Promise.all([me.ready, pal.ready])
const notice = async (p: TestPlayer, re: RegExp) => { await p.wait('notice', (m) => re.test(m.text)); p.log = p.log.filter((m) => m.t !== 'notice') }
const camp = (p: TestPlayer, yes: (c: Camp) => boolean) => p.wait('camp', (m) => yes(m.camp)).then((m) => m.camp)
await fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify({ action: 'coins', id: me.welcome.wallet, amount: 1000 }) })
for (const item of ['rod3', 'bucket', 'bigBucket', 'tent', 'fireStarter'] as StockItem[]) {
  me.send({ t: 'buyStock', item })
  assert.equal((await me.wait('stock', (m) => m.item === item)).n, 1)
}

const bank = (() => {
  for (const p of STREAM.slice(8, -8)) for (const side of [-1, 1]) for (let k = 0; k < 8; k++) {
    const [x, z] = [p.x + side * (p.half + 1.2), p.z]
    const c = castSpot(x, z, (k * Math.PI) / 4)
    if (c && toStream(x, z).out > 0.5) return { x, z, ry: (k * Math.PI) / 4, c }
  }
  throw Error('nowhere to fish')
})()
me.move(at(bank.x, bank.z, bank.ry))
me.send({ t: 'hold', item: 'rod3', phone: 0 })
await wait(400)
let fish = me.welcome.bucket!
const until = Date.now() + 90_000
while (fish.length < 3 && Date.now() < until) {
  me.log = me.log.filter((m) => !['line', 'lost', 'landed', 'bucket'].includes(m.t))
  me.send({ t: 'cast', ...bank.c })
  const { pull } = await me.wait('line', (m) => m.id === me.id && !!m.bite, 12_000)
  await wait(pull!.ms / 4)
  me.send({ t: 'reel', at: pull!.ms / 4 })
  const got = await Promise.race([me.wait('landed', (m) => m.id === me.id).catch(() => null), me.wait('lost').then(() => null, () => null)])
  if (got) fish = (await me.wait('bucket')).fish
}
assert.equal(fish.length, 3)
ok('three fish in the bucket')
me.send({ t: 'cast', ...bank.c })
await pal.wait('line', (m) => m.id === me.id && !!m.at)
me.send({ t: 'rodStand', on: true })
const stood = (await pal.wait('stood', (m) => !!m.s)).s!
assert.ok(Math.hypot(stood.p[0] - bank.x, stood.p[2] - bank.z) <= 1 && Math.hypot(stood.at[0] - bank.c.x, stood.at[1] - bank.c.z) < 0.1)
me.move(FEST)
await notice(me, /back in your bag/)
await pal.wait('stood', (m) => m.id === me.id && !m.s)
me.move(at(bank.x, bank.z, bank.ry))
await wait(300)
ok('a rod stands on the bank for all to see, and is back in the bag of who goes too far')
const spotFor = (() => { for (let i = 0; i < 400; i++) { const [x, z] = [bank.x + Math.cos(i) * i * 0.008, bank.z + Math.sin(i) * i * 0.008]; if (gearFits('bigBucket', x, z, [], [])) return { x, z } } throw Error('no room') })()
me.send({ t: 'gear', kind: 'bigBucket', ...spotFor, ry: 0 })
const tub = (await pal.wait('gear', (m) => m.gear.kind === 'bigBucket')).gear
assert.equal(tub.fish!.length, 3)
me.send({ t: 'gearUp', id: tub.id })
assert.equal((await me.wait('stock', (m) => m.item === 'bigBucket' && m.n === 1)).n, 1)
ok('the big bucket stands there with the fish in it, for all to see')
const bucket = async (len: number) => { const b = await me.wait('bucket', (m) => m.fish.length === len); me.log = me.log.filter((m) => m.t !== 'bucket'); return b }
me.log = me.log.filter((m) => m.t !== 'bucket' && m.t !== 'coins')

// ---- Over the fire ----
const spot = (() => {
  for (let i = 0; i < 4000; i++) {
    const s = campSpot(1, bank.x + Math.cos(i) * i * 0.012, bank.z + Math.sin(i) * i * 0.012, 0, [])
    if (s) return s
  }
  throw Error('nowhere to camp')
})()
const fire = fireOf(spot)
for (const p of [me, pal]) p.move(at(fire.x + 0.9, fire.z))
await wait(400)
me.send({ t: 'pitch', ...spot, size: 1 })
let c = await camp(pal, (x) => x.by === me.tag)
me.send({ t: 'camp', id: c.id, do: 'cook', fish: fish[0].id })
await notice(me, /Light/)
me.send({ t: 'camp', id: c.id, do: 'light' })
await camp(pal, (x) => x.id === c.id && x.ends > Date.now())
pal.send({ t: 'camp', id: c.id, do: 'cook', fish: fish[0].id })
await notice(pal, /not in your bucket/)
me.send({ t: 'camp', id: c.id, do: 'cook', fish: fish[0].id })
c = await camp(pal, (x) => !!x.chicken)
assert.deepEqual([c.chicken!.by, c.chicken!.fish], [me.tag, { fish: fish[0].fish, kg: fish[0].kg }])
assert.ok(!(await bucket(2)).fish.some((f) => f.id === fish[0].id))
me.send({ t: 'camp', id: c.id, do: 'cook', fish: fish[1].id })
await notice(me, /There is a fish/)
pal.send({ t: 'camp', id: c.id, do: 'serve' })
await notice(pal, /fish is somebody else/)
me.send({ t: 'camp', id: c.id, do: 'serve' })
await notice(me, /back in your bucket/)
fish = (await bucket(3)).fish
assert.ok(!me.log.some((m) => m.t === 'stock' && (m.item === 'rawChicken' || m.item === 'roastFish')))
ok('a fish out of the bucket hangs over the fire for all to see, and goes back when it is still raw')
if (process.env.SLOW) {
  me.send({ t: 'camp', id: c.id, do: 'cook', fish: fish[2].id })
  fish = (await bucket(2)).fish
  await wait(CAMP.cookMs + 1000)
  me.send({ t: 'camp', id: c.id, do: 'serve' })
  await notice(me, /roast fish is in your bag/)
  assert.equal((await me.wait('stock', (m) => m.item === 'roastFish')).n, 1)
  me.send({ t: 'eat', item: 'roastFish' })
  assert.equal((await me.wait('stock', (m) => m.item === 'roastFish' && m.n === 0)).n, 0)
  ok('after two minutes it is done, and can be eaten')
}

// ---- To the Store ----
me.send({ t: 'fishSell', ids: [fish[0].id] })
await notice(me, /closed up here/)
me.move(at(FISH_STAND.x + Math.sin(FISH_STAND.ry) * 1.5, FISH_STAND.z + Math.cos(FISH_STAND.ry) * 1.5))
pal.move(FEST)
await wait(400)
pal.send({ t: 'fishSell', ids: [fish[0].id] })
const pair = [fish[0], fish[1]]
me.send({ t: 'fishSell', ids: pair.map((f) => f.id) })
assert.equal((await me.wait('coins', (m) => m.why === 'fish')).added, fishWorth(pair))
const left = await bucket(fish.length - 2)
const again30 = (at?: number) => assert.ok(Math.abs(at! - Date.now() - FISHING.sellMs) < 20_000, `${at}`)
again30(left.sellAt)
assert.ok(!pal.log.some((m) => m.t === 'coins' && m.why === 'fish'))
me.log = me.log.filter((m) => m.t !== 'coins' && m.t !== 'notice')
ok('the counter beside the dock buys several at once, and only from whom they belong to')
me.move(FEST)
await wait(400)
me.send({ t: 'fishSell', ids: left.fish.map((f) => f.id) })
await notice(me, /again in (29|30) min/)
assert.ok(!me.log.some((m) => m.t === 'coins' && m.why === 'fish'))
me.close()
const again = new TestPlayer('Angler', FEST, token)
await again.ready
again30(again.welcome.sellAt)
assert.equal(again.welcome.bucket!.length, left.fish.length)
ok('then nobody buys again for 30 minutes, also after coming back')
again.close()
pal.close()
process.exit(0)
