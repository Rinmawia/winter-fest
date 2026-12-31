/**
 * New Year fireworks: the announcement as the hour begins, and fireworks lying at every place on the map
 * through it, to pick up like any other. Starts its own server with an empty database at the New Year hour.
 * Run with `npm run test:nye`.
 */
import assert from 'node:assert/strict'
import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hill, solidAt, zoneAt } from '@winter-fest/shared'

const PORT = 8801
process.env.HOST = `localhost:${PORT}`
const { TestPlayer } = await import('./client.ts')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const dir = mkdtempSync(join(tmpdir(), 'wf-nye-'))
let srv: ChildProcess | undefined
const stop = () => { try { if (srv) process.kill(-srv.pid!) } catch { /* already gone */ } srv = undefined }
process.on('exit', () => { stop(); rmSync(dir, { recursive: true, force: true }) })
const up = () => fetch(`http://localhost:${PORT}/api/keep`).then((r) => r.status === 204, () => false)

srv = spawn('wrangler', ['dev', '--port', String(PORT), '--inspector-port', '0', '--persist-to', dir, '--var', 'FESTIVE_AT:2027-01-01T00:00:30+05:30'], { stdio: 'ignore', detached: true })
for (let i = 0; i < 100; i++) { if (await up()) break; await wait(300) }
assert.ok(await up(), 'no server')

let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)

const a = new TestPlayer('Ada', [-2, 0, 54.5, Math.PI, 0], 'a'.repeat(32))
await a.ready

const an = await a.wait('announce', (m) => /firework/i.test(m.text), 5000)
assert.match(an.text, /Happy New Year/i)
ok('announces the New Year fireworks as the hour begins')

// During the New Year hour fireworks lie all over the map, one place after another: wait for the first 15.
const spots = (await a.wait('fireworkSpots', (m) => m.spots.length >= 15, 45000)).spots
assert.equal(spots.length, 15)
for (const s of spots) {
  assert.equal(typeof s.y, 'number', `no height on spot ${s.id}`)
  assert.ok(Math.abs(s.y! - hill(s.x, s.z)) < 0.02, `height at ${s.x},${s.z}`)
  assert.equal(solidAt(s.x, s.y! + 0.6, s.z), false, `solid at ${s.x},${s.z}`)
  assert.ok(['firework', 'fountain', 'bomb'].includes(s.item!), `spot ${s.id} is a ${s.item}`)
}
const fireworks = spots.filter((s) => s.item === 'firework').length
assert.ok(fireworks >= 4, `only ${fireworks} of 15 New Year spots were fireworks`)
const zones = new Set(spots.map((s) => zoneAt(s.x, s.z)))
for (const z of ['pit', 'plaza', 'stalls', 'christmas', 'photo', 'rewards', 'backyard', 'park', 'carnival', 'ramhlun', 'drive'])
  assert.ok(zones.has(z), 'no New Year firework in the ' + z + ' zone')
ok(`fireworks lie at every place (${[...zones].join(', ')})`)

// Stand where the first one lies and pick it up.
const spot = spots[0]
a.move([spot.x, spot.y!, spot.z, 0, 0])
await wait(250)
a.send({ t: 'pickFirework', id: spot.id })
const found = await a.wait('notice', (m) => /found a/i.test(m.text), 4000)
assert.match(found.text, /found a/i)
const stock = await a.wait('stock', (m) => m.n >= 1 && ['firework', 'fountain', 'bomb'].includes(m.item), 3000)
assert.ok(stock.n >= 1)
ok(`a ${stock.item} lying on the new ground is picked up`)

// Light it (when it is a firework or bomb; a fountain is planted).
if (stock.item !== 'fountain') {
  a.send({ t: 'firework', p: [spot.x, spot.y! + 1.4, spot.z], v: [0, 22, 0] })
  const lit = await a.wait('firework', (m) => m.id === a.id, 4000)
  assert.ok(Math.hypot(...lit.v) <= 26 * 1.2)
  ok('and lit: the firework goes up for everyone')
} else {
  a.send({ t: 'plant', item: 'fountain', p: [spot.x, spot.y!, spot.z] })
  await a.wait('planted', (m) => m.id === a.id, 4000)
  ok('and planted: the fountain goes off for everyone')
}

stop()
