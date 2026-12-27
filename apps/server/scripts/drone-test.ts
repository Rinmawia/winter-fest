/** Players' drones as others are told of them, from the server's side. Needs `npm run dev` running. */
import assert from 'node:assert/strict'
import { type DroneAt, hill as ground } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const join = async (name: string, x: number, z: number) => { const p = new TestPlayer(name, [x, 0, z, 0, 0]); await p.ready; return p }
const heard = (p: TestPlayer) => p.log.filter((m) => m.t === 'drone').length
const at = (x: number, y: number, z: number, rec: 0 | 1 = 0): DroneAt => [x, y, z, 0.5, 0.2, rec]

const pilot = await join('Pilot', 0, 40)
const near = await join('Near', 10, 30)
const hill = new TestPlayer('Hill', [-60, ground(-60, 262), 262, 0, 0])
await hill.ready
await wait(300)

pilot.send({ t: 'drone', p: at(3, 12.345, 38, 1) })
assert.deepEqual(await near.wait('drone'), { t: 'drone', id: pilot.id, p: [3, 12.35, 38, 0.5, 0.2, 1] })
await wait(300)
assert.equal(heard(hill), 0)
ok('people near the drone are told, those far off are not')

pilot.send({ t: 'drone', p: at(-40, 200, 262) })
assert.equal((await hill.wait('drone')).p?.[1], 200)
await wait(200)
assert.equal(heard(near), 0)
ok('it goes by where the drone is, not by where its pilot stands, up to 250 m high')

hill.send({ t: 'drone', p: at(5, 10, 40) })
await wait(200)
near.log.length = hill.log.length = 0
pilot.send({ t: 'drone', p: at(8, 10, 40) })
await hill.wait('drone')
await near.wait('drone')
await wait(200)
assert.equal(heard(near) + heard(hill), 0)
ok('another pilot whose drone is there is told once, wherever they stand')

pilot.send({ t: 'drone', p: null })
assert.equal((await near.wait('drone')).p, null)
near.log.length = 0
pilot.send({ t: 'drone', p: null })
await wait(200)
assert.equal(heard(near), 0)
ok('landing is told, and only once')

for (const p of [[1, 2, 3], [1, null, 3, 0, 0, 0], ['1', 2, 3, 0, 0, 0], at(5000, 5, 0), at(0, 900, 0), 'x', undefined]) pilot.send({ t: 'drone', p: p as never })
await wait(300)
assert.equal(heard(near), 0)
for (let i = 0; i < 60; i++) pilot.send({ t: 'drone', p: at(i / 10, 5, 38) })
await wait(400)
assert.ok(heard(near) > 0 && heard(near) <= 15, `${heard(near)} got through`)
assert.equal(pilot.log.filter((m) => m.t === 'notice').length, 0)
ok('nonsense is dropped, and a flood is thinned out without a warning')

const [west, east] = [await join('West', -150, -35), await join('East', 50, -35)]
await wait(2500)
west.send({ t: 'drone', p: at(-150, 60, -35) })
await east.wait('drone')
ok('both ends of Ramhlun North are next to each other')

for (const p of [pilot, near, hill, west, east]) p.close()
process.exit(0)
