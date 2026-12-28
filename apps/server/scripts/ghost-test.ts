/** Coming back takes the place of a connection that died without a word: run against `wrangler dev`. */
import assert from 'node:assert/strict'
import { TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const id = () => crypto.randomUUID().replaceAll('-', '')
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)
const token = crypto.randomUUID()
const come = async (more: { page?: string; gone?: string[] }, name = 'Rin') => { const p = new TestPlayer(name, [0, 0, 40, 0, 0], token, more); await p.ready; return p }
const rins = (p: TestPlayer) => p.welcome.players.filter((e) => e[1] !== p.id && e[3] === 'Rin').length

const watcher = new TestPlayer('Watcher', [3, 0, 40, 0, 0])
await watcher.ready
const [one, two] = [id(), id()]

// The old socket is never closed here, as when the network goes
const a = await come({ page: one })
let shut = false
a.ws.addEventListener('close', () => { shut = true })
const b = await come({ page: one })
await watcher.wait('leave', (m) => m.id === a.id)
assert.equal(rins(b), 0)
await wait(300)
assert.ok(shut)
ok('the same page again: the older self is gone and its connection closed')

const c = await come({ page: two })
assert.equal(rins(c), 1)
ok('another open tab stays')

const d = await come({ page: id(), gone: [one, 'nonsense'] })
await watcher.wait('leave', (m) => m.id === b.id)
assert.equal(rins(d), 1)
ok('a closed page is cleared after a refresh, and only that one')

const page = id()
const tries = [1, 2, 3].map(() => new TestPlayer('Quick', [0, 0, 40, 0, 0], token, { page }))
tries.forEach((t) => t.ready.catch(() => {}))
await wait(1500)
const last = new TestPlayer('Counter', [0, 0, 40, 0, 0])
await last.ready
assert.equal(last.welcome.players.filter((e) => e[3] === 'Quick').length, 1)
ok('several tries at once leave one')

const old1 = await come({}, 'Old')
await come({}, 'Old')
await old1.wait('join', (m) => m.p[3] === 'Old')
ok('pages without an id work as before')
process.exit(0)
