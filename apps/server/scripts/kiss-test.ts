/** A kiss that everybody sees, and lying down: run against `wrangler dev`. */
import assert from 'node:assert/strict'
import { Anim } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)

const a = new TestPlayer('Mawia', [0, 0, 40, 0, Anim.sit])
const b = new TestPlayer('Mawii', [0.7, 0, 40, 0, Anim.sit])
const c = new TestPlayer('Watcher', [3, 0, 40, 0, 0])
await Promise.all([a.ready, b.ready, c.ready])

a.send({ t: 'kiss', to: b.id, how: 'kiss' })
await a.wait('notice', (m) => /Hold hands first/.test(m.text))
ok('no kiss without holding hands')

a.send({ t: 'ask', to: b.id, kind: 'hands' })
await b.wait('ask')
b.send({ t: 'answer', from: a.id, ok: true })
await c.wait('link')
a.send({ t: 'kiss', to: b.id, how: 'kiss' })
await b.wait('kissAsk')
b.send({ t: 'kissAnswer', from: a.id, ok: false })
await a.wait('notice', (m) => /not now/.test(m.text))
await wait(300)
assert.ok(!c.log.some((m) => m.t === 'kissing'))
ok('a no is a no, and nobody else hears of it')

a.send({ t: 'kiss', to: b.id, how: 'kiss' })
await b.wait('kissAsk')
b.send({ t: 'kissAnswer', from: a.id, ok: true })
for (const p of [a, b, c]) {
  const m = await p.wait('kissing')
  assert.deepEqual([m.a, m.b].sort(), [a.id, b.id].sort())
}
assert.equal((await a.wait('kiss')).with, b.id)
assert.equal((await b.wait('kiss')).with, a.id)
ok('a yes reaches both of them, and everyone who looks on')

b.send({ t: 'kissEnd' })
for (const p of [a, b, c]) assert.equal((await p.wait('kissing', (m) => !!m.end)).end, true)
ok('either one can end it, and everyone hears')
c.send({ t: 'kissEnd' })
await wait(300)
assert.ok(!a.log.some((m) => m.t === 'kissing'))
ok('nobody else can')

// Asking again and again is held back for a moment
await wait(4200)
a.send({ t: 'kiss', to: b.id, how: 'hug' })
assert.equal((await b.wait('kissAsk')).how, 'hug')
b.send({ t: 'kissAnswer', from: a.id, ok: true })
assert.equal((await c.wait('kissing', (m) => !m.end)).how, 'hug')
assert.equal((await a.wait('kiss')).how, 'hug')
ok('a hug is asked for in the same way')

c.send({ t: 'lean', on: true })
await c.wait('notice', (m) => /Hold hands first/.test(m.text))
b.send({ t: 'lean', on: true })
assert.equal((await c.wait('lean')).lean, b.id)
const after = new TestPlayer('After', [3, 0, 40, 0, 0])
await after.ready
assert.equal(after.welcome.links.find((l) => l.lean)?.lean, b.id)
a.send({ t: 'lean', on: false })
assert.equal((await c.wait('lean')).lean, undefined)
after.close()
ok('leaning needs no yes, and either one can end it')

a.move([0, 0, 40, 0, Anim.lie])
b.move([0.7, 0, 40, 0, Anim.point])
await wait(900)
const late = new TestPlayer('Late', [3, 0, 40, 0, 0])
await late.ready
assert.equal(late.at.get(a.n)?.[4], Anim.lie)
assert.equal(late.at.get(b.n)?.[4], Anim.point)
ok('lying down and pointing at the sky are seen by who comes later')
for (const p of [a, b, c, late]) p.close()
process.exit(0)
