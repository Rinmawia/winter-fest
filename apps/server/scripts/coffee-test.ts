/** Coffee tables from the server's side. Needs `npm run dev` running, with ADMIN_TOKEN=dev. */
import assert from 'node:assert/strict'
import { COFFEE, COFFEE_GEAR, type Gear, type Method, type Pos, STEPS, type StockItem, TLANG_PEAK, gearFits, hill, needsFor } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const at = (x: number, z: number): Pos => [x, Math.round(hill(x, z) * 100) / 100, z, 0, 0]
const up = at(TLANG_PEAK.x, TLANG_PEAK.z)
const [host, pal] = ['Host', 'Pal'].map((name) => new TestPlayer(name, up))
await Promise.all([host.ready, pal.ready])
/** The next message like this, after what came before was forgotten. */
const after = async <T>(ps: TestPlayer[], go: () => void, get: () => Promise<T>) => { for (const p of ps) p.log = []; go(); return get() }
const buy = async (p: TestPlayer, ...items: StockItem[]) => {
  p.move([20, 0, 48, 0, 0])
  await wait(300)
  for (const item of items) { await after([p], () => p.send({ t: 'buyStock', item }), () => p.wait('stock', (m) => m.item === item)); await wait(500) }
  p.move(up)
  await wait(300)
}
const notice = (p: TestPlayer, re: RegExp) => p.wait('notice', (m) => re.test(m.text))
const table = (p: TestPlayer, test: (g: Gear) => boolean = () => true) => p.wait('gear', (m) => m.gear.kind === 'coffeeTable' && test(m.gear)).then((m) => m.gear)
const stock = (p: TestPlayer, item: StockItem, n: number) => p.wait('stock', (m) => m.item === item && m.n === n)
await fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify({ action: 'coins', id: host.welcome.wallet, amount: 900 }) })
await host.wait('coins', (m) => m.why === 'admin')

const spots = [...Array(400).keys()].map((i) => ({ x: up[0] + Math.cos(i) * i * 0.009, z: up[2] + Math.sin(i) * i * 0.009 })).filter((p) => gearFits('coffeeTable', p.x, p.z, host.welcome.camps ?? [], host.welcome.gear ?? []))
await buy(host, 'coffeeTable', 'coffeeTable', 'mug', 'coffeeBeans', 'coffeeBeans', 'coffeeBeans', ...COFFEE_GEAR)
await buy(pal, 'paperCup')
let g = await after([pal], () => host.send({ t: 'gear', kind: 'coffeeTable', ...spots[0], ry: 0 }), () => table(pal))
assert.deepEqual(g.coffee, { on: [], brew: null })
const far = spots.find((s) => Math.hypot(s.x - spots[0].x, s.z - spots[0].z) > 1)!
await after([host], () => host.send({ t: 'gear', kind: 'coffeeTable', ...far, ry: 0 }), () => notice(host, /1 coffee table standing/))
ok('a table stands there for everybody to see, one for each player')

const id = g.id
await after([host], () => host.send({ t: 'coffee', id, do: 'start', how: 'pourOver' }), () => notice(host, /takes more/))
await after([pal], () => pal.send({ t: 'coffeeSet', id, item: 'kettle', on: true }), () => notice(pal, /Host's coffee table/))
for (const item of COFFEE_GEAR) await after([pal, host], () => host.send({ t: 'coffeeSet', id, item, on: true }), async () => { await table(pal, (x) => x.coffee!.on.includes(item)); await stock(host, item, 0) })
await after([host], () => host.send({ t: 'coffeeSet', id, item: 'frenchPress', on: false }), () => stock(host, 'frenchPress', 1))
await after([pal], () => host.send({ t: 'coffeeSet', id, item: 'frenchPress', on: true }), () => table(pal, (x) => x.coffee!.on.length === COFFEE_GEAR.length))
ok('its owner alone puts gear on it and takes it back, and everybody sees it')

const make = async (how: Method, miss: boolean) => {
  g = await after([pal], () => host.send({ t: 'coffee', id, do: 'start', how }), () => table(pal, (x) => !!x.coffee!.brew))
  await after([pal], () => pal.send({ t: 'coffee', id, do: 'step', step: 0, at: 1 }), () => notice(pal, /Host's coffee table/))
  await after([host], () => host.send({ t: 'coffeeSet', id, item: needsFor(how)[1], on: false }), () => notice(host, /in the making/))
  for (const [i, s] of STEPS[how].entries()) {
    const b = g.coffee!.brew!
    const left = Math.max(b.next, s.hot ? b.hot : 0) - Date.now()
    if (left > 0) {
      // Too early, and out of turn: nothing happens
      pal.log = []
      host.send({ t: 'coffee', id, do: 'step', step: i, at: 1 })
      host.send({ t: 'coffee', id, do: 'step', step: i + 1, at: 1 })
      await wait(300)
      assert.ok(!pal.log.some((m) => m.t === 'gear'))
      await wait(left)
    }
    g = await after([pal, host], () => host.send({ t: 'coffee', id, do: 'step', step: i, at: miss ? 0.1 : s.zone ? (s.zone[0] + s.zone[1]) / 2 : 1 }), async () => { const x = await table(pal, (x) => x.coffee!.brew!.step === i + 1); if (s.key === 'grind') await stock(host, 'coffeeBeans', { pourOver: 2, frenchPress: 1, mokaPot: 0 }[how]); return x })
    await wait(400)
  }
  return g.coffee!.brew!
}
let b = await make('pourOver', false)
assert.deepEqual([b.cups, b.miss], [COFFEE.cups, 0])
await after([pal], () => pal.send({ t: 'coffeePour', id, into: 'paperCup' }), () => notice(pal, /no coffee ready/))
await wait(b.next - Date.now())
await after([pal], () => pal.send({ t: 'coffeePour', id, into: 'paperCup' }), () => stock(pal, 'cupCoffee', 1))
await after([pal], () => pal.send({ t: 'coffeePour', id, into: 'paperCup' }), () => notice(pal, /need a mug/))
for (let i = COFFEE.cups - 2; i >= 0; i--) {
  await after([host, pal], () => host.send({ t: 'coffeePour', id, into: 'mug' }), async () => { await stock(host, 'mugCoffee', 1); g = await table(pal, (x) => (x.coffee!.brew?.cups ?? 0) === i) })
  await after([host], () => host.send({ t: 'eat', item: 'mugCoffee' }), () => stock(host, 'mug', 1))
}
assert.equal(g.coffee!.brew, null)
ok('pour over: every step in turn, beans are used up once, anybody has a cup, and the mug comes back')

b = await make('frenchPress', true)
assert.deepEqual([b.cups, b.miss], [COFFEE.cups, 2])
await after([host], () => host.send({ t: 'coffee', id, do: 'start', how: 'pourOver' }), () => wait(300))
assert.ok(!host.log.some((m) => m.t === 'gear'))
await after([pal], () => host.send({ t: 'coffee', id, do: 'toss' }), () => table(pal, (x) => !x.coffee!.brew))
ok('French press: the green missed twice, and poured away')

// It boils its own water, so the kettle may leave the table
await after([host], () => host.send({ t: 'coffeeSet', id, item: 'kettle', on: false }), () => stock(host, 'kettle', 1))
b = await make('mokaPot', false)
assert.deepEqual([b.cups, b.miss, b.hot], [COFFEE.cups, 0, 0])
await after([host, pal], () => host.send({ t: 'coffeeSet', id, item: 'kettle', on: true }), () => table(pal, (x) => x.coffee!.on.length === COFFEE_GEAR.length))
await after([pal], () => host.send({ t: 'coffee', id, do: 'toss' }), () => table(pal, (x) => !x.coffee!.brew))
await after([host], () => host.send({ t: 'coffee', id, do: 'start', how: 'pourOver' }), () => notice(host, /need coffee beans/))
ok('moka pot: without a kettle, all six steps')

g = await after([pal], () => host.send({ t: 'gearMove', id, ...far, ry: 1 }), () => table(pal, (x) => x.x !== spots[0].x))
assert.equal(g.coffee!.on.length, COFFEE_GEAR.length)
await after([host, pal], () => host.send({ t: 'gearUp', id }), async () => { for (const item of COFFEE_GEAR) await stock(host, item, 1); await stock(host, 'coffeeTable', 2); await pal.wait('gearGone', (m) => m.ids.includes(id)) })
ok('moved it keeps all that is on it, and picked up everything is back in the bag')
process.exit(0)
