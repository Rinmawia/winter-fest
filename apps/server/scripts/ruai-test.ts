/**
 * Krismas Ruai: the counters' hours, filling a plate, eating it and what others see of it. Starts its own server
 * with an empty database, at different times. Run with `npm run test:ruai`.
 */
import assert from 'node:assert/strict'
import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { RUAI_PLATE, fromEntry } from '@winter-fest/shared'

const PORT = 8798
process.env.HOST = `localhost:${PORT}`
const { TestPlayer } = await import('./client.ts')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const dir = mkdtempSync(join(tmpdir(), 'wf-ruai-'))
let srv: ChildProcess | undefined
const stop = () => { try { if (srv) process.kill(-srv.pid!) } catch { /* already gone */ } srv = undefined }
process.on('exit', () => { stop(); rmSync(dir, { recursive: true, force: true }) })
const up = () => fetch(`http://localhost:${PORT}/api/keep`).then((r) => r.status === 204, () => false)
async function on(at: string) {
  stop()
  for (let i = 0; i < 100 && await up(); i++) await wait(200)
  srv = spawn('wrangler', ['dev', '--port', String(PORT), '--inspector-port', '0', '--persist-to', dir, '--var', `FESTIVE_AT:${at}`], { stdio: 'ignore', detached: true })
  for (let i = 0; i < 100; i++) { if (await up()) return; await wait(300) }
  throw new Error('no server')
}
const come = async (name: string, token: string, x: number) => {
  const p = new TestPlayer(name, [x, 0, 8, 0, 0], token)
  await p.ready
  return p
}
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const A = 'a'.repeat(32)

await on('2026-12-25T23:00+05:30')
let a = await come('Ada', A, 28)
assert.equal(a.welcome.ruai, null)
a.send({ t: 'ruai', do: 'take', plate: 3 })
assert.match((await a.wait('notice')).text, /26 December/)
ok('nothing on the 25th')

await on('2026-12-26T15:00+05:30')
a = await come('Ada', A, 28)
assert.equal(a.welcome.ruai, 'set')
a.send({ t: 'ruai', do: 'take', plate: 3 })
assert.match((await a.wait('notice')).text, /from 4 PM/)
ok('tables but no food before 4 PM')

await on('2026-12-26T16:00+05:30')
a = await come('Ada', A, 28)
const b = await come('Bea', 'b'.repeat(32), 0)
assert.equal(a.welcome.ruai, 'open')
b.send({ t: 'ruai', do: 'take', plate: 3 })
assert.match((await b.wait('notice')).text, /Come to a/)
a.send({ t: 'hold', item: RUAI_PLATE, phone: 0 })
assert.equal((await b.wait('hold', (m) => m.id === a.id)).item, null)
ok('no plate from afar, or out of thin air')
a.send({ t: 'ruai', do: 'take', plate: 1 | 2 | 1024 })
assert.equal((await b.wait('plate')).plate, 1027)
a.send({ t: 'hold', item: RUAI_PLATE, phone: 0 })
assert.equal((await b.wait('hold', (m) => m.id === a.id)).item, RUAI_PLATE)
const c = await come('Cy', 'c'.repeat(32), 0)
const seen = c.welcome.players.map(fromEntry).find((p) => p.info.id === a.id)!
assert.deepEqual([seen.info.plate, seen.info.hold, Math.round(seen.p[0])], [1027, RUAI_PLATE, 28])
ok('everyone sees the plate, also those who come later')
a.send({ t: 'give', to: b.id, item: RUAI_PLATE })
assert.match((await a.wait('notice')).text, /their own plate/)
a.send({ t: 'ruai', do: 'eat' })
assert.equal((await b.wait('plate')).plate, 1025)
a.close()
await wait(500)
a = await come('Ada', A, 28)
assert.equal(a.welcome.players.map(fromEntry).find((p) => p.info.id === a.id)!.info.plate, 1025)
ok('one dish at a time, and the rest is still there after a lost connection')
a.send({ t: 'ruai', do: 'eat' })
a.send({ t: 'ruai', do: 'eat' })
assert.equal((await b.wait('plate', (m) => m.plate === 1024)).id, a.id)
assert.equal((await b.wait('plate', (m) => m.plate === 0)).id, a.id)
a.send({ t: 'ruai', do: 'take', plate: 4096 })
a.send({ t: 'ruai', do: 'take', plate: 4 })
assert.equal((await b.wait('plate')).plate, 4)
assert.equal(a.log.filter((m) => m.t === 'coins').length, 0)
ok('seconds, for free, and no made-up dishes')
process.exit(0)
