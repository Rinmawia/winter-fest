/**
 * The Christmas and New Year cards and their coins. Starts its own server with an empty database,
 * and again on later days. Run with `npm run test:festive`.
 */
import assert from 'node:assert/strict'
import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FESTIVE_COINS } from '@winter-fest/shared'

const PORT = 8796
process.env.HOST = `localhost:${PORT}`
const { TestPlayer } = await import('./client.ts')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const dir = mkdtempSync(join(tmpdir(), 'wf-festive-'))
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

await on('2026-12-24T23:00+05:30')
let a = await join2('Ada', A)
assert.deepEqual([a.welcome.festive, a.welcome.coins], [null, 200])
a.send({ t: 'festive' })
assert.equal((await a.wait('festive')).card, null)
ok('no card and no coins the evening before')

await on('2026-12-25T00:00+05:30')
a = await join2('Ada', A)
const twin = await join2('Ada', A)
assert.deepEqual(a.welcome.festive, { id: 'christmas', year: 2026 })
a.send({ t: 'festive' })
twin.send({ t: 'festive' })
const got = await a.wait('coins')
assert.deepEqual([got.coins, got.added, got.why], [200 + FESTIVE_COINS, FESTIVE_COINS, 'festive'])
await wait(500)
const b = await join2('Ada', A)
assert.deepEqual([b.welcome.festive, b.welcome.coins], [null, 200 + FESTIVE_COINS])
const c = await join2('Bea', 'b'.repeat(32))
assert.equal(c.welcome.festive?.id, 'christmas')
ok('Christmas coins come once, even from two tabs, and to each player')

await on('2026-12-26T05:00+05:30')
const d = await join2('Bea', 'b'.repeat(32))
assert.equal(d.welcome.festive, null)
d.send({ t: 'festive' })
assert.equal((await d.wait('coins')).coins, 200 + FESTIVE_COINS)
ok('a card opened just after the day still pays, but no new one comes')

await on('2027-01-01T12:00+05:30')
a = await join2('Ada', A)
assert.deepEqual(a.welcome.festive, { id: 'newYear', year: 2027 })
a.send({ t: 'festive' })
assert.equal((await a.wait('coins')).coins, 200 + 2 * FESTIVE_COINS)
ok('and again on New Year\'s Day')
process.exit(0)
