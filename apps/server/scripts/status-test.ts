/** The status line under a name stays until its player changes it. Starts its own server. Run with `npm run test:status`. */
import assert from 'node:assert/strict'
import { fromEntry, randomLook } from '@winter-fest/shared'

const PORT = 8797
process.env.HOST = `localhost:${PORT}`
const { TestPlayer } = await import('./client.ts')
const { start, wait } = await import('./start.ts')
const { sql, people, again } = await start(PORT, {})

type Player = InstanceType<typeof TestPlayer>
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const join = async (token: string, more = {}) => { const p = new TestPlayer('Ada', [0, 0, 40, 0, 0], token, more); await p.ready; return p }
const of = (p: Player, id = p.id) => fromEntry(p.welcome.players.find((e) => e[1] === id)!).info.status
const say = async (p: Player, text: string) => { p.send({ t: 'status', text }); return (await p.wait('status', (m) => m.id === p.id)).status }
const leave = async (p: Player) => { p.close(); await wait(400) }
const [phone, laptop] = ['a'.repeat(32), 'b'.repeat(32)]

let a = await join(phone)
assert.equal(of(a), '')
assert.equal(await say(a, 'Vibing at the pit'), 'Vibing at the pit')
await leave(a)
a = await join(phone)
assert.equal(of(a), 'Vibing at the pit')
const b = await join('c'.repeat(32))
assert.equal(of(b, a.id), 'Vibing at the pit')
await leave(b)
ok('a guest who comes back still has it, and others see it')

a.send({ t: 'look', name: 'Ada', look: randomLook() })
await a.wait('look', (m) => m.id === a.id)
await leave(a)
a = await join(phone)
assert.equal(of(a), 'Vibing at the pit')
ok('a new avatar leaves it alone')

const claim = a.welcome.claim
await leave(a)
await again()
a = await join(phone)
assert.equal(of(a), 'Vibing at the pit')
ok('it is still there after the server restarts')
await leave(a)

sql(people([{ id: 'id-ada', token: 'ada', email: 'ada@example.com', claim }]))
a = await join(phone, { auth: 'ada' })
assert.equal(of(a), 'Vibing at the pit')
await leave(a)
const l = await join(laptop, { auth: 'ada' })
assert.equal(of(l), 'Vibing at the pit')
assert.equal(await say(l, 'On my laptop'), 'On my laptop')
await leave(l)
// This device has met the account before
a = await join(phone, { auth: 'ada', known: 'id-ada' })
assert.equal(of(a), 'On my laptop')
ok('signing in keeps it, on every device')

assert.equal(await say(a, ''), '')
await leave(a)
a = await join(phone, { auth: 'ada', known: 'id-ada' })
assert.equal(of(a), '')
ok('once cleared it stays empty')
process.exit(0)
