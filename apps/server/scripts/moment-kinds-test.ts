/** What the moments are about, one scene after another: run against `npm run dev`. Takes two minutes. */
import assert from 'node:assert/strict'
import { Anim, KITE, KITCHEN, MOMENTS, type MomentFilm, type MomentInfo, type MomentKind, PhoneBit, type Pos, STREAM, SWIM_Y, type StockItem, TLANG_PEAK, WATER, campSpot, chases, fromEntry, hill, kiteDesign, kiteSeedOf, veiled } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const API = `http://${HOST}/parties/festival/main`
const headers = { authorization: 'Bearer dev' }
const admin = (body: object) => fetch(API, { method: 'POST', headers, body: JSON.stringify(body) })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)
const on = (x: number, z: number, ry = 0, anim: number = 0): Pos => [x, hill(x, z), z, ry, anim]

const run = (x: number, vx: number) => ({ x, z: 0, vx, vz: 0 })
assert.ok(chases(run(0, 5), run(4, 5)))
assert.ok(!chases(run(4, 5), run(0, 5)) && !chases(run(0, 5), run(4, -5)) && !chases(run(0, 5), run(4, 1)) && !chases(run(0, 5), run(30, 5)))
for (const tag of ['abc123', 'ffee00112233']) assert.deepEqual(kiteDesign(kiteSeedOf({ tag: veiled(tag), phone: 3 * PhoneBit.kiteNo })), kiteDesign(kiteSeedOf({ tag, phone: 3 * PhoneBit.kiteNo })))
ok('who runs after whom, and a kite looks the same without telling whose it is')

const people = async (...all: [string, Pos][]) => { const ps = all.map(([name, p]) => new TestPlayer(name, p)); await Promise.all(ps.map((p) => p.ready)); return ps }
const buy = async (p: TestPlayer, ...items: StockItem[]) => {
  await admin({ action: 'coins', id: p.welcome.wallet, amount: 3000 })
  for (const item of items) { p.send({ t: 'buyStock', item }); await p.wait('stock', (m) => m.item === item) }
}
/** Keeps ten seconds of what goes on now, with `step` ten times a second, and gives them back. */
const keep = async (kind: MomentKind, ps: TestPlayer[], step: (s: number) => void = () => {}, meanwhile?: () => void) => {
  const at = Date.now()
  const t = setInterval(() => step((Date.now() - at) / 1000), 100)
  await wait(4500) // Two looks round
  await admin({ action: 'momentNow' })
  await wait(1500)
  meanwhile?.()
  await wait(MOMENTS.ms - 1000)
  clearInterval(t)
  const { moments } = await (await fetch(`${API}?moments`, { headers })).json() as { moments: MomentInfo[] }
  const raw = await (await fetch(`${API}?moment=${moments[0].id}`, { headers })).text()
  assert.equal(moments[0].kind, kind)
  for (const p of ps) assert.ok(!raw.includes(p.tag), 'tag')
  for (const p of ps) p.close()
  await wait(400)
  console.log(`   moment ${moments[0].id}: ${kind}`)
  return { film: JSON.parse(raw) as MomentFilm, raw }
}

{
  const ps = await people(['Runner', [6, 0, 24, 0, Anim.run]], ['Chaser', [6, 0, 21, 0, Anim.run]])
  const { film } = await keep('chase', ps, (s) => ps.forEach((p, i) => { const a = s * 0.6 - i * 0.45; p.move([Math.cos(a) * 7, 0, 24 + Math.sin(a) * 7, -a, Anim.run]) }))
  assert.equal(film.info.who, ps[0].id)
  assert.deepEqual(film.info.with, [ps[1].id])
  ok('a chase is about whoever is in front, with the other one in it')
}
{
  const ps = await people(['Zova', [-1, 0, 24, Math.PI / 2, 0]], ['Mami', [1, 0, 24, -Math.PI / 2, 0]], ['Kima', [0, 0, 22.6, 0, 0]])
  const say = (i: number) => ps[i % 3].send({ t: 'chat', text: `nobody may read line ${i}` })
  for (let i = 0; i < 6; i++) { say(i); await wait(700) }
  const { film, raw } = await keep('chat', ps, undefined, () => { ps[1].send({ t: 'typing', on: true }); say(1); setTimeout(() => ps[1].send({ t: 'typing', on: false }), 3000) })
  assert.ok(!raw.includes('nobody may read'))
  assert.equal(film.news.filter(([, m]) => m.t === 'typing').length, 2)
  assert.equal(film.info.with.length, 2)
  ok('several people who chat are a hot topic: dots over their heads, and not a word of it')
}
{
  const ps = await people(['Kiter', on(20, 48)])
  await buy(ps[0], 'kite' as StockItem).catch(() => {})
  ps[0].move(on(TLANG_PEAK.x, TLANG_PEAK.z, Math.PI / 2))
  await wait(400)
  ps[0].send({ t: 'hold', item: KITE, phone: PhoneBit.kite + 3 * PhoneBit.reel })
  const { film } = await keep('kite', ps)
  assert.equal(fromEntry(film.players[0]).info.tag, veiled(ps[0].tag))
  ok('a kite up on the peak')
}
{
  const deep = STREAM.reduce((a, b) => (hill(a.x, a.z) < hill(b.x, b.z) ? a : b))
  const ps = await people(['Diver', on(20, 48)], ['Swimmer', on(20, 48)])
  await buy(ps[0], 'lifeJacket', 'divingGear')
  await buy(ps[1], 'lifeJacket')
  const swim = (dx: number, dz: number, y: number): Pos => [deep.x + dx, y, deep.z + dz, dz > 0 ? 0 : Math.PI, Anim.swim]
  ps.forEach((p, i) => p.move(swim(i, 0, SWIM_Y)))
  await wait(400)
  ps[0].send({ t: 'dive', kit: 'gear' })
  await ps[0].wait('dive', (m) => !!m.dive)
  const { film } = await keep('dive', ps, (s) => ps[0].move(swim(0, Math.sin(s * 0.5) * 2.5, WATER - 1.5)))
  assert.equal(film.world.dives![ps[0].id].kit, 'gear')
  assert.ok(film.world.crafts!.length >= 2 && film.world.crafts!.every((c) => !c.owner))
  ok('a dive, with the gear and the boats of the river in it')
}
{
  const ps = await people(['Camper', on(20, 48)], ['Guest', on(20, 48)])
  await buy(ps[0], 'tent', 'fireStarter')
  ps[0].move(on(TLANG_PEAK.x, TLANG_PEAK.z))
  await wait(300)
  const spot = campSpot(1, TLANG_PEAK.x + 3, TLANG_PEAK.z + 8, 0, ps[0].welcome.camps!)!
  ps[0].move(on(spot.x, spot.z + 3))
  await wait(300)
  ps[0].send({ t: 'pitch', ...spot, size: 1 } as never)
  const { camp } = await ps[0].wait('camp')
  ps[0].send({ t: 'camp', id: camp.id, do: 'light' })
  ps.forEach((p, i) => p.move(on(camp.x + (i ? 1.8 : -1.8), camp.z + 3.4, i ? -Math.PI / 2 : Math.PI / 2, Anim.sit)))
  const { film } = await keep('camp', ps)
  assert.ok(film.world.camps.some((c) => c.id === camp.id))
  ok('sitting by a tent is camping')
}
{
  const ps = await people(['Rider', [KITCHEN.x + 6, 0, KITCHEN.z + 6, 0, 0]], ['Hungry', [-20, 0, 48, 0, 0]])
  await buy(ps[1])
  ps[0].send({ t: 'jobSign', on: true })
  await ps[0].wait('rider')
  ps[1].send({ t: 'jobAsk', kind: 'food', dishes: [{ item: 'chaw', n: 1 }] })
  const { jobs } = await ps[0].wait('jobs', (m) => m.jobs.length > 0)
  ps[0].send({ t: 'jobTake', id: jobs[0].id })
  ps[0].send({ t: 'hold', item: 'bike', phone: 0 })
  await keep('delivery', ps, (s) => ps[0].move([12 - s * 1.5, 0, 28, -Math.PI / 2, Anim.ride]))
  ok('a rider with an order')
}
{
  const ps = await people(['Dreamer', [4, 0, 27, 0, Anim.sit]])
  await keep('chill', ps)
  ok('sitting down is chilling')
}
process.exit(0)
