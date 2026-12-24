/**
 * Dawhthlak Zan: buying a plate, putting it down, and the gift on it. Starts its own server with an empty database,
 * and again on later days. Run with `npm run test:thleng`.
 */
import assert from 'node:assert/strict'
import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FESTIVE_COINS, ITEM_PRICE, THLENG } from '@winter-fest/shared'

const PORT = 8797
process.env.HOST = `localhost:${PORT}`
const { TestPlayer } = await import('./client.ts')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const dir = mkdtempSync(join(tmpdir(), 'wf-thleng-'))
let srv: ChildProcess | undefined
const stop = () => { try { if (srv) process.kill(-srv.pid!) } catch { /* already gone */ } srv = undefined }
process.on('exit', () => { stop(); rmSync(dir, { recursive: true, force: true }) })
const up = () => fetch(`http://localhost:${PORT}/api/keep`).then((r) => r.status === 204, () => false)
/** The server, on another day. */
async function on(at: string) {
  stop()
  for (let i = 0; i < 100 && await up(); i++) await wait(200)
  srv = spawn('wrangler', ['dev', '--port', String(PORT), '--inspector-port', '0', '--persist-to', dir, '--var', `FESTIVE_AT:${at}`], { stdio: 'ignore', detached: true })
  for (let i = 0; i < 100; i++) { if (await up()) return; await wait(300) }
  throw new Error('no server')
}
const join2 = async (name: string, token: string) => {
  const p = new TestPlayer(name, [0, 0, 40, 0, 0], token)
  await p.ready
  return p
}
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const A = 'a'.repeat(32)

const PRICE = ITEM_PRICE[THLENG]!

await on('2026-12-23T23:00+05:30')
let a = await join2('Ada', A)
assert.equal(a.welcome.thleng?.phase, null)
a.send({ t: 'unlock', item: THLENG })
assert.match((await a.wait('notice')).text, /only sold/)
ok('not for sale the day before')

await on('2026-12-24T21:00+05:30')
a = await join2('Ada', A)
let b = await join2('Bea', 'b'.repeat(32))
assert.deepEqual([a.welcome.thleng, a.welcome.myThleng], [{ phase: 'place', left: [0, 0] }, null])
a.send({ t: 'thleng', do: 'place' })
assert.match((await a.wait('notice')).text, /from the Store/)
ok('no plate to put down without one')
a.send({ t: 'unlock', item: THLENG })
assert.ok((await a.wait('owned')).items.includes(THLENG))
a.send({ t: 'thleng', do: 'open' })
assert.equal((await a.wait('myThleng')).mine, null)
a.send({ t: 'thleng', do: 'place' })
assert.deepEqual((await a.wait('myThleng')).mine, { side: 1 })
assert.deepEqual((await b.wait('thleng')).state.left, [0, 1])
ok('a bought plate goes on the table, and everyone sees it')
a.send({ t: 'unlock', item: THLENG })
assert.match((await a.wait('notice')).text, /already on the table/)
await wait(2500)
a.send({ t: 'thleng', do: 'open' })
assert.deepEqual((await a.wait('myThleng')).mine, { side: 1 })
let again = await join2('Ada', A)
assert.deepEqual([again.welcome.coins, again.welcome.owned.includes(THLENG), again.welcome.myThleng], [200 - PRICE, false, { side: 1 }])
ok('one plate each, and nothing to open before the 25th')

await on('2026-12-25T00:00+05:30')
a = await join2('Ada', A)
again = await join2('Ada', A)
b = await join2('Bea', 'b'.repeat(32))
assert.deepEqual([a.welcome.thleng, a.welcome.myThleng, b.welcome.myThleng], [{ phase: 'open', left: [0, 1] }, { side: 1 }, null])
b.send({ t: 'unlock', item: THLENG })
assert.match((await b.wait('notice')).text, /only sold/)
b.send({ t: 'thleng', do: 'open' })
assert.equal((await b.wait('myThleng')).mine, null)
const had = a.welcome.owned
a.send({ t: 'thleng', do: 'open' })
again.send({ t: 'thleng', do: 'open' })
await wait(3000)
const c = await join2('Ada', A)
const gift = c.welcome.myThleng?.gift
assert.ok(gift && (gift.coins || gift.key))
assert.equal(c.welcome.coins, 200 - PRICE + (gift.coins ?? 0))
assert.deepEqual([...c.welcome.owned].sort(), [...had, THLENG, ...(gift.key ? [gift.key] : [])].sort())
assert.deepEqual(c.welcome.thleng!.left, [0, 0])
c.send({ t: 'festive' })
assert.equal((await c.wait('coins')).added, FESTIVE_COINS)
ok(`one gift from two tabs (${JSON.stringify(gift)}), the plate comes back, and the Christmas coins come too`)

await on('2026-12-26T00:00+05:30')
a = await join2('Ada', A)
assert.deepEqual([a.welcome.thleng?.phase, a.welcome.myThleng], [null, null])
assert.ok(a.welcome.owned.includes(THLENG))
ok('all over when the 25th ends, and the plate is kept')
process.exit(0)
