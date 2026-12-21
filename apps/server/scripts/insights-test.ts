/** Stall insights: run against `wrangler dev` with ADMIN_TOKEN=dev and the mock Supabase (scripts/mock-supabase.mjs), as for biz-test. */
import assert from 'node:assert/strict'
import { TestPlayer } from './client.ts'

const B1 = '00000000-0000-4000-8000-0000000000b1'
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

const own = new TestPlayer('Owner', [0, 0, 40, 0, 0], undefined, { auth: 'tok-owner' })
const v = new TestPlayer('Visitor', [0, 0, 40, 0, 0])
await Promise.all([own.ready, v.ready])
await wait(1500) // the stall list comes from Supabase after start
own.send({ t: 'biz', do: 'mine', biz: B1 })
const before = (await own.wait('biz', (m) => m.mine?.biz === B1)).mine!.insights!
assert.ok(before, 'a live stall has insights')

v.send({ t: 'biz', do: 'visit', n: 4 })
assert.deepEqual((await v.wait('biz', (m) => !!m.liked)).liked, { n: 4, count: before.likes, mine: false })
v.send({ t: 'biz', do: 'visit', n: 4 })
await v.wait('biz', (m) => !!m.liked)
v.send({ t: 'biz', do: 'like', n: 4, on: true })
assert.deepEqual((await v.wait('biz', (m) => !!m.liked)).liked, { n: 4, count: before.likes + 1, mine: true })
v.send({ t: 'biz', do: 'view', n: 4, product: 'p1' })
v.send({ t: 'biz', do: 'view', n: 4, product: 'p1' })
own.send({ t: 'biz', do: 'visit', n: 4 })
await own.wait('biz', (m) => !!m.liked)
ok('a visitor can open, like and look at products in a stall')

own.send({ t: 'biz', do: 'mine', biz: B1 })
const after = (await own.wait('biz', (m) => m.mine?.biz === B1 && !!m.mine.insights)).mine!.insights!
assert.equal(after.visitors.today, before.visitors.today + 1, 'two visits on one day, and the owner, count once')
assert.equal(after.days[6], after.visitors.today)
assert.equal(after.likes, before.likes + 1)
assert.equal(after.views.p1.total, (before.views.p1?.total ?? 0) + 1)
ok(`the owner sees visitors, likes and product views: ${JSON.stringify(after)}`)

v.send({ t: 'biz', do: 'like', n: 4, on: false })
assert.equal((await v.wait('biz', (m) => !!m.liked)).liked!.mine, false)
ok('a like can be taken back')
own.ws.close(); v.ws.close()
console.log('all good')
process.exit(0)
