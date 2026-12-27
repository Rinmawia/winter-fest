/** A shelter built by hand, from the server's side. Needs `npm run dev` running on a fresh state, with ADMIN_TOKEN=dev. */
import assert from 'node:assert/strict'
import { Anim, BUILD, type Camp, GROWS, MATERIALS, type Material, type Pos, SHELTER, TLANG_PEAK, bedOf, campSpot, fireOf, hill, inTent, isBuilt } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const at = (x: number, z: number): Pos => [x, Math.round(hill(x, z) * 100) / 100, z, 0, 0]
const token = process.env.TOKEN ?? crypto.randomUUID()
const me = new TestPlayer('Builder', at(TLANG_PEAK.x, TLANG_PEAK.z), token)
const pal = new TestPlayer('Pal', at(TLANG_PEAK.x, TLANG_PEAK.z))
await Promise.all([me.ready, pal.ready])
const camp = (p: TestPlayer, ok: (c: Camp) => boolean) => p.wait('camp', (m) => ok(m.camp)).then((m) => m.camp)
const notice = (p: TestPlayer, re: RegExp) => p.wait('notice', (m) => re.test(m.text))
const spot = campSpot(2, TLANG_PEAK.x, TLANG_PEAK.z, 1.9, [])!
const byIt = inTent(spot, 0, 2)
/** Goes from plant to plant until they carry that many. */
const used = new Set<number>()
const has = new Map<TestPlayer, Record<Material, number>>([[me, { bamboo: 0, leaves: 0, vine: 0 }], [pal, { bamboo: 0, leaves: 0, vine: 0 }]])
const gather = async (p: TestPlayer, m: Material, many: number) => {
  for (const [i, g] of GROWS.entries()) {
    if (has.get(p)![m] >= many) break
    if (g.kind !== m || used.has(i)) continue
    used.add(i)
    p.move(at(g.x, g.z))
    await wait(500)
    p.log = []
    p.send({ t: 'cut', i })
    has.get(p)![m] = (await p.wait('stock', (x) => x.item === m)).n
  }
  p.move(at(byIt.x, byIt.z))
  await wait(300)
}
me.send({ t: 'buyStock', item: 'bamboo' })
me.send({ t: 'shelter', x: spot.x, z: spot.z, ry: spot.ry })
await notice(me, /starts with bamboo/)
assert.ok(!me.log.some((m) => m.t === 'stock' && m.item === 'bamboo'))
ok('bamboo cannot be bought, and nothing is built without it')

await gather(me, 'bamboo', 2)
const first = [...used][0]
assert.ok(pal.log.some((m) => m.t === 'cut' && m.i === first && !m.up))
me.log = []
me.move(at(GROWS[first].x, GROWS[first].z))
await wait(500)
me.send({ t: 'cut', i: first })
await wait(400)
assert.ok(!me.log.some((m) => m.t === 'stock'))
me.move(at(byIt.x, byIt.z))
await wait(300)
ok('each plant is cut once, and everybody sees it')

me.send({ t: 'shelter', x: spot.x, z: spot.z, ry: spot.ry })
let c = await camp(pal, (x) => !!x.shelter)
assert.deepEqual([c.name, c.size, c.shelter], ['Builder', 2, { step: 0, put: { bamboo: 2 }, until: 0 }])
has.get(me)!.bamboo = 0
me.send({ t: 'shelter', x: spot.x + 6, z: spot.z, ry: spot.ry })
await notice(me, /have a shelter already/)
me.send({ t: 'build', id: c.id })
await notice(me, /still needs 3 bamboo/)
me.send({ t: 'camp', id: c.id, do: 'light' })
await notice(me, /Finish the shelter/)
await gather(pal, 'vine', 1)
pal.send({ t: 'build', id: c.id })
await notice(pal, /still needs 3 bamboo/)
ok('the first step takes bamboo and nothing else')

// Friends take turns until it is done
let turn = 0
while (!isBuilt(c.shelter!)) {
  const s = c.shelter!
  const p = [me, pal][turn++ % 2]
  const m = MATERIALS.find((k) => (BUILD[s.step].need[k] ?? 0) > (s.put[k] ?? 0))!
  await gather(p, m, Math.min(SHELTER.carry[m], BUILD[s.step].need[m]! - (s.put[m] ?? 0)))
  me.log = []
  p.log = []
  p.send({ t: 'build', id: c.id })
  c = await camp(me, (x) => x.id === c.id)
  for (const x of p.log) if (x.t === 'stock' && (MATERIALS as readonly string[]).includes(x.item)) has.get(p)![x.item as Material] = x.n
}
assert.ok(Math.abs(c.shelter!.until - Date.now() - 7 * 86_400_000) < 3000)
ok('both of them build it, step by step, and then it stands for seven days')

const b = bedOf(spot, 1)
const lie: Pos = [b.x, Math.round((hill(b.x, b.z) + 0.14) * 100) / 100, b.z, spot.ry, Anim.sleep]
pal.log = []
pal.move(lie)
assert.equal((await pal.wait('tentIn')).ok, false)
pal.move(at(byIt.x, byIt.z))
await wait(300)
pal.send({ t: 'tentAsk', id: c.id })
await me.wait('tentAsk')
me.send({ t: 'tentLet', from: pal.id, ok: true })
await pal.wait('tentIn', (m) => m.ok)
pal.log = []
pal.move(lie)
await wait(1500)
assert.ok(!pal.log.some((m) => m.t === 'tentIn'))
me.send({ t: 'tentOut', id: c.id, tag: pal.tag })
await pal.wait('tentIn', (m) => !m.ok)
ok('a friend lies down in it with the owner\'s yes only')

// A tent goes up as well, with a fire of its own, and packing it leaves the shelter alone
const buy = async (item: 'tent' | 'fireStarter') => { me.move([20, 0, 48, 0, 0]); await wait(300); me.log = []; me.send({ t: 'buyStock', item }); await me.wait('stock', (m) => m.item === item) }
await buy('tent')
await buy('fireStarter')
const tent = campSpot(1, spot.x + 6, spot.z - 3, 1.9, [spot])!
me.move(at(fireOf(tent).x, fireOf(tent).z))
await wait(400)
me.log = []
me.send({ t: 'pitch', ...tent })
const t = await camp(me, (x) => !x.shelter)
me.send({ t: 'camp', id: t.id, do: 'pack' })
await me.wait('campGone', (m) => m.id === t.id)
const f = fireOf(spot)
me.move(at(f.x + 0.9, f.z))
await wait(400)
me.send({ t: 'camp', id: c.id, do: 'light' })
await camp(me, (x) => x.id === c.id && x.ends > Date.now())
assert.ok(!me.log.some((m) => m.t === 'campGone' && m.id === c.id))
ok('a tent and a shelter stand side by side, and a bonfire burns at the shelter')
if (process.env.KEEP) { console.log(`kept ${c.id}`); process.exit(0) }

me.log = []
me.send({ t: 'camp', id: c.id, do: 'pack' })
await me.wait('campGone', (m) => m.id === c.id)
await wait(300)
assert.ok(!me.log.some((m) => m.t === 'stock' && m.item === 'bamboo'))
await gather(me, 'bamboo', 6)
me.log = []
me.send({ t: 'shelter', x: spot.x, z: spot.z, ry: spot.ry })
c = await camp(me, (x) => !!x.shelter && x.id !== c.id)
assert.equal(c.shelter!.step, 1)
assert.equal((await me.wait('stock', (m) => m.item === 'bamboo')).n, 1)
me.log = []
me.send({ t: 'camp', id: c.id, do: 'pack' })
assert.equal((await me.wait('stock', (m) => m.item === 'bamboo')).n, 6)
ok('taken down while it is being built, the bamboo comes back. A finished one is gone')
process.exit(0)
