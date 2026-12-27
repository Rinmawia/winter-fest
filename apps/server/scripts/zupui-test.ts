/** Pots of Zupui from the server's side. Needs `npm run dev` running, with ADMIN_TOKEN=dev. */
import assert from 'node:assert/strict'
import { BEER, type Pos, POTS, STOCK, type StockItem, TLANG_PEAK, gearFits, hill, type Gear } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const at = (x: number, z: number): Pos => [x, Math.round(hill(x, z) * 100) / 100, z, 0, 0]
const up = at(TLANG_PEAK.x, TLANG_PEAK.z)
const [host, pal, rich] = ['Host', 'Pal', 'Rich'].map((name) => new TestPlayer(name, up))
await Promise.all([host.ready, pal.ready, rich.ready])
/** The next message like this, after what came before was forgotten. */
const after = async <T>(ps: TestPlayer[], go: () => void, get: () => Promise<T>) => { for (const p of ps) p.log = []; go(); return get() }
const buy = async (p: TestPlayer, item: StockItem) => {
  p.move([20, 0, 48, 0, 0])
  await wait(300)
  const { n } = await after([p], () => p.send({ t: 'buyStock', item }), () => p.wait('stock', (m) => m.item === item))
  p.move(up)
  await wait(300)
  return n
}
const notice = (p: TestPlayer, re: RegExp) => p.wait('notice', (m) => re.test(m.text))
const pot = (p: TestPlayer, test: (g: Gear) => boolean) => p.wait('gear', (m) => test(m.gear)).then((m) => m.gear)
const purse = new Map<TestPlayer, number>()
for (const p of [host, rich]) {
  await fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify({ action: 'coins', id: p.welcome.wallet, amount: 500 }) })
  purse.set(p, (await p.wait('coins', (m) => m.why === 'admin')).coins)
}

const spots = [...Array(400).keys()].map((i) => ({ x: up[0] + Math.cos(i) * i * 0.009, z: up[2] + Math.sin(i) * i * 0.009 })).filter((p) => gearFits('zupui5', p.x, p.z, host.welcome.camps ?? [], host.welcome.gear ?? []))
const [a, b] = [spots[0], spots.find((s) => Math.hypot(s.x - spots[0].x, s.z - spots[0].z) > 0.8)!]
assert.equal(await buy(host, 'zupui5'), 1)
let g = await after([pal], () => host.send({ t: 'gear', kind: 'zupui5', ...a, ry: 0 }), () => pot(pal, (g) => g.kind === 'zupui5'))
assert.deepEqual([g.cups, g.guests, g.name], [POTS.zupui5.cups, [], 'Host'])
assert.ok(!('let' in g) && !('uid' in g))
ok('a pot comes full and stands there for everybody to see, without anybody\'s wallet')

assert.equal(await buy(pal, 'paperCup'), 1)
await after([pal], () => pal.send({ t: 'potPour', id: g.id, into: 'paperCup' }), () => notice(pal, /Ask Host first/))
const ask = () => after([host, pal], () => pal.send({ t: 'potAsk', id: g.id }), () => host.wait('potAsk'))
await ask()
await after([pal], () => host.send({ t: 'potLet', id: g.id, from: pal.id, ok: false }), () => pal.wait('potIn', (m) => !m.ok))
await after([pal], () => pal.send({ t: 'potPour', id: g.id, into: 'paperCup' }), () => notice(pal, /Ask Host first/))
// Neither a yes nobody asked for, nor one from somebody else
pal.log = []
host.send({ t: 'potLet', id: g.id, from: pal.id, ok: true })
await wait(300)
assert.ok(!pal.log.some((m) => m.t === 'potIn' || m.t === 'gear'))
await wait(3000)
await ask()
pal.send({ t: 'potLet', id: g.id, from: pal.id, ok: true })
await wait(300)
assert.ok(!pal.log.some((m) => m.t === 'potIn'))
await after([pal], () => host.send({ t: 'potLet', id: g.id, from: pal.id, ok: true }), () => pal.wait('potIn', (m) => m.ok))
ok('others need the owner\'s yes to drink')

g = await after([pal], () => pal.send({ t: 'potPour', id: g.id, into: 'paperCup' }), () => pot(pal, (x) => x.cups !== 20))
assert.equal(g.cups, 19)
assert.equal((await pal.wait('stock', (m) => m.item === 'cupZupui')).n, 1)
await after([host], () => pal.send({ t: 'eat', item: 'cupZupui' }), () => host.wait('drunk', (m) => m.id === pal.id))
await after([pal], () => pal.send({ t: 'potPour', id: g.id, into: 'paperCup' }), () => notice(pal, /need a mug/))
ok('a cup is needed, it is used up, and the drink works like rice beer')

assert.equal(await buy(host, 'mug'), 1)
for (let i = 1; i <= BEER.max + 1; i++) {
  await after([host], () => host.send({ t: 'potPour', id: g.id, into: 'mug' }), () => host.wait('stock', (m) => m.item === 'mugZupui' && m.n === 1))
  await after([host, pal], () => host.send({ t: 'eat', item: 'mugZupui' }), () => host.wait('stock', (m) => m.item === 'mug' && m.n === 1))
  await pal.wait(i > BEER.max ? 'passOut' : 'drunk', (m) => m.id === host.id)
  await wait(500)
}
ok('the mug is yours again, and one too many knocks you out')

const coins = (p: TestPlayer) => after([p], () => p.send({ t: 'potFill', id: g.id }), () => p.wait('coins')).then((m) => m.coins)
const had = purse.get(rich)!
host.log = []
assert.equal(await coins(rich), had - POTS.zupui5.refill)
await notice(host, /Rich filled up/)
g = await pot(host, (x) => x.cups === POTS.zupui5.cups)
await after([rich], () => rich.send({ t: 'potFill', id: g.id }), () => notice(rich, /full already/))
ok('anybody can fill it up, for 80 coins, but not a full one')

pal.send({ t: 'revive', id: host.id })
await wait(500)
await after([host], () => host.send({ t: 'potPour', id: g.id, into: 'mug' }), () => host.wait('stock', (m) => m.item === 'mugZupui' && m.n === 1))
await after([pal], () => host.send({ t: 'potOut', id: g.id, tag: pal.tag }), () => pot(pal, (x) => !x.guests!.length))
await after([host], () => host.send({ t: 'gearMove', id: g.id, ...b, ry: 1 }), () => pot(host, (x) => x.cups === 19 && x.x !== g.x))
await after([host], () => host.send({ t: 'gearUp', id: g.id }), () => notice(host, /19 of 20 cups/))
// Handed over it is not full again either
await after([pal], () => host.send({ t: 'give', to: pal.id, item: 'zupui5' }), () => pal.wait('offer'))
await after([pal], () => pal.send({ t: 'take', from: host.id, ok: true }), () => pal.wait('stock', (m) => m.item === 'zupui5' && m.n === 1))
g = await after([pal], () => pal.send({ t: 'gear', kind: 'zupui5', ...a, ry: 0 }), () => pot(pal, (x) => x.kind === 'zupui5'))
assert.deepEqual([g.cups, g.name], [19, 'Pal'])
ok('moved, packed up or given away, the pot keeps what is in it')
await after([pal], () => pal.send({ t: 'gearUp', id: g.id }), () => notice(pal, /back in your bag/))
assert.equal(STOCK.zupui10.price, 340)
process.exit(0)
