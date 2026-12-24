/** The dots over the head of someone typing, from the server's side. Needs `npm run dev` running. */
import assert from 'node:assert/strict'
import { HOST, TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const join = async (name: string, z: number) => { const p = new TestPlayer(name, [0, 0, z, 0, 0]); await p.ready; return p }
const heard = (p: TestPlayer) => p.log.filter((m) => m.t === 'typing').length
const act = (body: object) => fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify(body) })

const a = await join('Writer', 40)
const near = await join('Near', 10)
const far = await join('Far', -8)
await wait(300)

a.send({ t: 'typing', on: true })
assert.deepEqual(await near.wait('typing'), { t: 'typing', id: a.id, on: true })
await a.wait('typing')
a.send({ t: 'typing', on: false })
assert.equal((await near.wait('typing')).on, false)
await wait(300)
assert.equal(heard(far), 0)
ok('people within sight are told when someone types and stops, people further off are not')

near.log.length = a.log.length = 0
for (let i = 0; i < 30; i++) a.send({ t: 'typing', on: true })
await wait(400)
assert.ok(heard(near) > 0 && heard(near) <= 7, `${heard(near)} got through`)
assert.equal(a.log.filter((m) => m.t === 'notice').length, 0)
ok('a flood is thinned out without a warning')

await wait(3000)
near.log.length = 0
await act({ action: 'mute', id: a.id })
a.send({ t: 'typing', on: true })
await wait(300)
assert.equal(heard(near), 0)
await act({ action: 'mute', id: a.id, on: false })
await act({ action: 'chat', on: false })
a.send({ t: 'typing', on: true })
await wait(300)
assert.equal(heard(near), 0)
await act({ action: 'chat', on: true })
a.send({ t: 'typing', on: true })
await near.wait('typing')
ok('no dots for someone muted, or while the chat is paused')

for (const p of [a, near, far]) p.close()
process.exit(0)
