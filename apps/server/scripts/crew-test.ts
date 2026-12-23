/** End-to-end check of Frost Invaders crews. Needs `npm run dev` running. */
import assert from 'node:assert/strict'
import { INV_CREW, INV_LIVES, type InvCrew } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const [a, b, c, d, e] = ['Ada', 'Bo', 'Cy', 'Di', 'Ed'].map((name, i) => new TestPlayer(name, [i, 0, 40, 0, 0]))
const all = [a, b, c, d, e]
for (const p of all) await p.ready
/** The crew each was last told of. `wait` takes messages out of the log, so this is kept apart. */
const latest = new Map<TestPlayer, InvCrew | null>()
for (const p of all) p.handlers.push((m) => { if (m.t === 'invCrew') latest.set(p, m.crew) })
const crew = (p: TestPlayer) => latest.get(p) ?? null
const ship = (w: number, more: object = {}) => ({ t: 'inv' as const, w, x: 100, y: 400, p: 1, l: INV_LIVES, s: 0, ...more })

a.send({ t: 'invNew' })
await a.wait('invCrew')
assert.deepEqual(crew(a), { host: a.id, members: [a.id], run: null, last: null })
b.send({ t: 'invJoin', from: a.id })
assert.match((await b.wait('notice', (m) => /ran out/.test(m.text))).text, /ran out/)
for (const p of [b, c, d]) {
  a.send({ t: 'invAsk', to: p.id })
  await p.wait('invAsk', (m) => m.from === a.id)
  p.send({ t: 'invJoin', from: a.id })
  await p.wait('invCrew')
}
await wait(200)
assert.equal(crew(a)!.members.length, INV_CREW)
a.send({ t: 'invAsk', to: e.id })
await a.wait('notice', (m) => /full/.test(m.text))
assert.ok(!e.log.some((m) => m.t === 'invCrew' || m.t === 'invAsk'))
ok('a crew is by invitation only, and no bigger than it should be')

b.send({ t: 'invGo' })
await wait(200)
assert.equal(crew(a)!.run, null)
a.send({ t: 'invGo' })
const run = (await b.wait('invCrew', (m) => !!m.crew?.run)).crew!.run!
assert.equal(run.wave, 1)
b.send(ship(1, { h: [[0, 1], [99, 5], [1, -3], ['x', null]] }))
const hurt = await a.wait('inv', (m) => !!m.hp || !!m.all)
assert.equal(hurt.hp?.find(([i]) => i === 0)?.[1] ?? hurt.all![0], run.hp[0] - 1)
b.send(ship(7, { h: [[1, 80]] }))
await wait(1700)
assert.equal((await a.wait('inv', (m) => !!m.all)).all![1], run.hp[1])
ok('only the host starts; hits are shared, and nonsense or another wave\'s hits are not')

d.close()
await wait(400)
assert.deepEqual(crew(a)!.members, [a.id, b.id, c.id])
a.send({ t: 'invLeave' })
await a.wait('invCrew', (m) => m.crew === null)
await wait(200)
assert.equal(crew(b)!.host, b.id)
ok('people can leave in the middle, and the host is passed on')

b.send(ship(1, { l: 0 }))
await wait(300)
for (let from = 0; from < run.hp.length; from += 12) c.send(ship(1, { h: run.hp.slice(from, from + 12).map((_, i) => [from + i, 80]) }))
const two = (await b.wait('invCrew', (m) => m.crew?.run?.wave === 2)).crew!.run!
assert.ok(two.at > run.at && two.hp.every((h) => h > 0))
await wait(300)
assert.ok(crew(b)!.run)
b.send(ship(2, { l: 0, s: 40 }))
c.send(ship(2, { l: 0, s: 90 }))
await b.wait('invCrew', (m) => !!m.crew?.last)
assert.deepEqual(crew(b)!.last, { wave: 2, list: [{ id: c.id, name: 'Cy', score: 90 }, { id: b.id, name: 'Bo', score: 40 }] })
ok('a cleared wave brings the next and whoever was out; the run ends when all are out')

b.send({ t: 'invGo' })
await c.wait('invCrew', (m) => m.crew?.run?.wave === 1)
const beat = setInterval(() => b.send(ship(1)), 500)
c.log.length = 0
await wait(16_500)
clearInterval(beat)
assert.equal(crew(c), null)
assert.deepEqual(crew(b)!.members, [b.id])
ok('somebody who has gone quiet no longer holds up the crew')

const board = (score: number) => a.wait('scores', (m) => m.game === 'invaders' && m.top.some((t) => t.name === 'Cy' && t.score === score))
const token = crypto.randomUUID()
let cy = new TestPlayer('Cy', [0, 0, 40, 0, 0], token)
await cy.ready
cy.send({ t: 'gameStart', game: 'invaders' })
cy.send({ t: 'score', game: 'invaders', score: 1e6 })
await wait(1500)
const best = a.welcome.scores.invaders[0]?.score ?? 0
const room = 3.5 * 120
const steps = best < room - 60 ? [best + 10, best + 20, best + 30] : null
if (steps) {
  cy.send({ t: 'score', game: 'invaders', score: steps[0] })
  await board(steps[0])
  cy.send({ t: 'score', game: 'invaders', score: steps[1] })
  await board(steps[1])
  cy.close()
  await wait(400)
  cy = new TestPlayer('Cy', [0, 0, 40, 0, 0], token)
  await cy.ready
  cy.send({ t: 'score', game: 'invaders', score: steps[2], final: true })
  await board(steps[2])
  cy.send({ t: 'score', game: 'invaders', score: steps[2] + 1 })
  await wait(300)
  assert.ok(!a.log.some((m) => m.t === 'scores' && m.top.some((t) => t.name === 'Cy' && t.score > steps[2])))
  ok('the board follows a run, also across a lost connection, and stops at the final score')
} else console.log('skipped the board: start with a fresh .wrangler/state')
cy.close()

// Two people on one line. Fresh players, so their line is new; scores stay low to pass the pace check
const tokens = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
const [f, g, h] = ['Fela', 'Gina', 'Hma'].map((name, i) => new TestPlayer(name, [i, 0, 40, 0, 0], tokens[i]))
for (const p of [f, g, h]) await p.ready
let lines: { name: string; score: number }[] = f.welcome.scores.invaders
f.handlers.push((m) => { if (m.t === 'scores' && m.game === 'invaders') lines = m.top })
const floor = lines[7]?.score ?? 0
const invite = async (from: TestPlayer, to: TestPlayer) => { from.send({ t: 'invAsk', to: to.id }); await to.wait('invAsk'); to.send({ t: 'invJoin', from: from.id }); await to.wait('invCrew') }
const line = (names: string) => lines.filter((l) => l.name === names).map((l) => l.score)
if (floor < 300) {
  f.send({ t: 'invNew' })
  await f.wait('invCrew')
  await invite(f, g)
  f.send({ t: 'invGo' })
  await g.wait('invCrew', (m) => !!m.crew?.run)
  f.send({ t: 'gameStart', game: 'invaders' })
  f.send(ship(1, { s: 200 }))
  g.send(ship(1, { s: 160 }))
  await wait(3600)
  f.send({ t: 'score', game: 'invaders', score: 210, final: true })
  await wait(200)
  assert.deepEqual([line('Fela & Gina'), line('Fela'), line('Gina')], [[360], [], []])
  await invite(g, h)
  h.send(ship(1, { s: 10 }))
  await wait(3300)
  assert.deepEqual([line('Fela, Gina & Hma'), line('Fela & Gina')], [[370], []])
  for (const [p, s] of [[f, 220], [g, 170], [h, 30]] as const) p.send(ship(1, { l: 0, s }))
  await f.wait('invCrew', (m) => !!m.crew?.last)
  await wait(200)
  assert.deepEqual(line('Fela, Gina & Hma'), [420])
  ok('a crew has one line on the board, with all their names and what they made together')
} else console.log('skipped the crew line: start with a fresh .wrangler/state')
for (const p of [f, g, h]) p.close()
for (const p of all) p.close()
console.log('\nall good')
setTimeout(() => process.exit(0), 200)
