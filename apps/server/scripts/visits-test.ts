/** Visit numbers for the admin page. Starts its own server with an empty database. Run with `npm run test:visits`. */
import assert from 'node:assert/strict'
import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type CameFrom, PARTY, type Pos, ROOM, SPAWN, TREE, type VisitLog, type VisitReport, WELL_DAYS } from '@winter-fest/shared'

const PORT = 8797
process.env.HOST = `localhost:${PORT}`
const { TestPlayer } = await import('./client.ts')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const dir = mkdtempSync(join(tmpdir(), 'wf-visits-'))
let srv: ChildProcess | undefined
const stop = () => { try { if (srv) process.kill(-srv.pid!) } catch { /* already gone */ } srv = undefined }
process.on('exit', () => { stop(); rmSync(dir, { recursive: true, force: true }) })
const base = `http://localhost:${PORT}`
const up = () => fetch(`${base}/api/keep`).then((r) => r.status === 204, () => false)
async function start() {
  stop()
  for (let i = 0; i < 100 && await up(); i++) await wait(200)
  srv = spawn('wrangler', ['dev', '--port', String(PORT), '--inspector-port', '0', '--persist-to', dir, '--var', 'ADMIN_TOKEN:dev'], { stdio: 'ignore', detached: true })
  for (let i = 0; i < 100; i++) { if (await up()) return; await wait(300) }
  throw new Error('no server')
}
const get = async <T>(q: string, token = 'dev') => {
  const r = await fetch(`${base}/parties/${PARTY}/${ROOM}?${q}`, { headers: { authorization: `Bearer ${token}` } })
  return r.ok ? await r.json() as T : r.status
}
const report = async (days: number) => await get<VisitReport>(`visits=${days}`) as VisitReport
const log = async (q = '') => await get<VisitLog>(`visits=log&q=${encodeURIComponent(q)}`) as VisitLog
const open = (from: unknown, origin = base) => fetch(`${base}/api/open`, { method: 'POST', headers: { origin }, body: JSON.stringify(from) })
const come = async (name: string, token: string, p: Pos, from?: CameFrom) => { const x = new TestPlayer(name, p, token, { from }); await x.ready; return x }
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const [A, B, C] = ['a', 'b', 'c'].map((x) => x.repeat(32))
const phone: CameFrom = { src: 'l.instagram.com', dev: 'phone', os: 'Android', br: 'Instagram', first: true }
const TREE_AT: Pos = [TREE.x + 6, 0, TREE.z, 0, 0]

await start()
assert.equal(await get('visits=7', 'nope'), 401)
ok('only admins see the numbers')

for (let i = 0; i < 3; i++) await open(phone)
await open({ src: '<script>', dev: 'fridge' })
await open(phone, 'https://elsewhere.example')
let a = await come('Ada', A, TREE_AT, phone)
const a2 = await come('Ada', A, TREE_AT, { ...phone, first: false })
const b = await come('Bo', B, [SPAWN.x, 0, SPAWN.z, 0, 0])
const c = await come('Boss', C, [SPAWN.x, 0, SPAWN.z, 0, 0], phone)
c.send({ t: 'biz', do: 'admin', token: 'dev' })
a.send({ t: 'wish', text: 'Snow for everyone', color: '#ff5d8f' })
a.send({ t: 'gameStart', game: 'blocks' })
await wait(6500)
b.move([-130, 0, 30, 0, 0])
await wait(5500)

let r = await report(7)
assert.equal(r.now.people, 2)
assert.deepEqual([r.sum.visits, r.sum.people, r.sum.fresh, r.sum.peak], [2, 2, 2, 2], 'two tabs are one visit, and the admin is not counted')
assert.deepEqual([r.sum.opens, r.sum.went], [4, 2])
assert.deepEqual(r.sources.find((s) => s.name === 'Instagram'), { name: 'Instagram', opens: 3, went: 2, people: 1 })
assert.deepEqual(r.devices, [{ name: 'phone', people: 1 }])
assert.equal(r.daily.at(-1)!.people, 2)
assert.equal(r.joins.at(-1)!.people, 3, 'the first visit gift counts everybody')
assert.equal(r.was, null, 'nothing to compare with yet')
ok('people, visits, sources and page opens are counted, admins left out')

const tree = r.areas.find((x) => x.id === 'christmas')!
assert.ok(tree.people === 1 && tree.ms > 9000 && tree.ms < 20_000, `one person by the tree for as long as they were there: ${tree.ms}`)
assert.ok(r.areas.some((x) => x.id === 'entrance') && r.areas.some((x) => x.id === 'carnival'))
const heat = r.heat.reduce((s, [, ms]) => s + ms, 0)
assert.ok(r.heat.length === 3 && Math.abs(heat - r.sum.ms) < 1500, `the map holds the same time: ${heat} and ${r.sum.ms}`)
assert.deepEqual(r.deeds.map((d) => [d.id, d.people, d.times]).sort(), [['arcade', 1, 1], ['wish', 1, 1]])
assert.ok(r.week.flat().some((x) => x > 0) && r.week.flat().filter((x) => x >= 0).length <= 2, 'only the hour that was counted')
const today = (await report(1)).today
assert.equal(Math.max(...today), 2)
ok('time in each place, the map, what they did and the hours add up')

a.ws.close(); a2.ws.close(); b.ws.close(); c.ws.close()
await wait(1000)
let rows = (await log()).rows
assert.deepEqual(rows.map((v) => [v.name, v.here, v.first]).sort(), [['Ada', false, true], ['Bo', false, true]])
const before = rows.find((v) => v.name === 'Ada')!
await start()
a = await come('Ada', A, TREE_AT, { ...phone, first: false })
await wait(5500)
r = await report(30)
assert.deepEqual([r.sum.visits, r.now.people], [2, 1], 'back within minutes, and after a server update, is the same visit')
rows = (await log('ad')).rows
assert.equal(rows.length, 1)
assert.ok(rows[0].id === before.id && rows[0].here && rows[0].ms > before.ms + 4000)
assert.equal(rows[0].deeds.length, 2, 'what they did before is still there')
assert.equal((await log(rows[0].wallet)).rows.length, 1)
assert.equal((await log('%')).rows.length, 0)
ok('a dropped connection carries the visit on, and visits can be searched')
a.send({ t: 'app', app: 'music' })
await wait(2000)
a.send({ t: 'app', app: 'map' })
await wait(1000)
a.send({ t: 'app', app: 'constructor' as 'map' })
await wait(500)
a.send({ t: 'wellbeing' })
const { days } = (await a.wait('wellbeing')).well
const mine = days.at(-1)!
assert.equal(days.length, WELL_DAYS)
assert.ok(mine.visits === 1 && Math.abs(mine.ms - rows[0].ms) < 6000, `the same time as Admin shows: ${mine.ms} and ${rows[0].ms}`)
assert.ok(mine.areas.length === 1 && mine.areas[0][0] === 'christmas', 'only their own places')
assert.deepEqual(mine.deeds.map(([k]) => k).sort(), ['arcade', 'wish'])
assert.ok(days.slice(0, -1).every((d) => !d.ms))
assert.deepEqual(mine.apps.map(([k]) => k), ['music', 'map'], 'only apps that exist')
assert.ok(Math.abs(mine.apps[0][1] - 2000) < 400 && Math.abs(mine.apps[1][1] - 1000) < 400, `time in apps: ${JSON.stringify(mine.apps)}`)
ok('players can read their own time and activities')
a.ws.close()
console.log('all good')
process.exit(0)
