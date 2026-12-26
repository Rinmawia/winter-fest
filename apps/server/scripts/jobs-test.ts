/** Rider jobs: run against `wrangler dev` with COINS_DEMO and ADMIN_TOKEN=dev, on a fresh state. SLOW=1 also waits for the timeouts. */
import assert from 'node:assert/strict'
import { isLate, nightBonus, KAWNCHEI_GATES, PLOTS, STALL_HALF, before, gateFor, type RiderTrip, type RidersReport, JOBS, KITCHEN, PLACES, STOCK, TLANG_FOOT, TLANG_PEAK, fareFor, hill, routeMetres, tlangLeft, tlangOpen } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const HOST = process.env.HOST ?? '127.0.0.1:8790'
const admin = async (body: object) => (await fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify(body) })).json()
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)
const none = async (p: TestPlayer, t: string, ms = 700) => { p.log = p.log.filter((m) => m.t !== t); await wait(ms); assert.ok(!p.log.some((m) => m.t === t), `${p.name} should hear no ${t}`) }

const tokens = { r1: crypto.randomUUID(), c: crypto.randomUUID() }
const c = new TestPlayer('Cust', [30, 0, 50, 0, 0], tokens.c)
const r1 = new TestPlayer('Rider1', [45, 0, 45, 0, 0], tokens.r1)
const r2 = new TestPlayer('Rider2', [45, 0, 50, 0, 0])
await Promise.all([c.ready, r1.ready, r2.ready])
assert.equal(c.welcome.rider?.signed, false)
let coins = c.welcome.coins

r1.send({ t: 'jobTake', id: 1 })
await r1.wait('notice', (m) => /Sign up/.test(m.text))
r1.send({ t: 'hold', item: 'bike', phone: 0 })
assert.equal((await c.wait('hold', (m) => m.id === r1.id)).item, null)
for (const r of [r1, r2]) { r.send({ t: 'jobSign', on: true }); assert.deepEqual([(await r.wait('rider')).card.duty], [true]) }
await c.wait('riders', (m) => m.n === 2)
r1.send({ t: 'hold', item: 'bike', phone: 0 })
assert.equal((await c.wait('hold', (m) => m.id === r1.id)).item, 'bike')
ok('signing up gives the scooter, and nobody else can have it')

// Food
const dishes = [{ item: 'chaw' as const, n: 2 }, { item: 'thingpui' as const, n: 1 }]
const fare = fareFor(routeMetres(KITCHEN, { x: 30, z: 50 }))
// Half as much again from the fest at night, set when it is asked for
const extra = isLate(Date.now()) ? nightBonus : () => 0
const cost = fare + 2 * STOCK.chaw.price + STOCK.thingpui.price
c.send({ t: 'jobAsk', kind: 'food', dishes })
const job = (await c.wait('job')).job!
assert.equal(job.fare, fare)
assert.equal((await c.wait('coins', (m) => m.why === 'job')).coins, (coins -= cost))
const [o1, o2] = await Promise.all([r1.wait('jobs', (m) => m.jobs.length === 1), r2.wait('jobs', (m) => m.jobs.length === 1)])
assert.equal(o1.jobs[0].id, o2.jobs[0].id)
c.send({ t: 'jobAsk', kind: 'ride', to: 'place:carnival' })
await c.wait('notice', (m) => /One at a time/.test(m.text))
c.send({ t: 'jobTake', id: job.id })
await c.wait('notice', (m) => /Sign up/.test(m.text))
ok(`an order costs the food and ${fare} coins for the way, and every rider hears of it`)

r1.send({ t: 'jobTake', id: job.id })
r2.send({ t: 'jobTake', id: job.id })
assert.equal((await r1.wait('job')).job!.role, 'rider')
await r2.wait('notice', (m) => /faster/.test(m.text))
await c.wait('jobNews', (m) => /Rider found! Rider1/.test(m.text))
await r2.wait('jobs', (m) => m.jobs.length === 0)
ok('the first rider gets it')

r1.move([KITCHEN.x, 0, KITCHEN.z, 0, 0])
await c.wait('jobNews', (m) => /picked up/.test(m.text))
const at = await c.wait('jobAt', (m) => Math.abs(m.x - KITCHEN.x) < 0.5)
assert.ok(at.left > 10)
c.send({ t: 'jobOff' })
await c.wait('notice', (m) => /already on its way/.test(m.text))
// They walk off, so the food follows them
c.move([20, 0, 50, 0, 0])
await r1.wait('jobAt', (m) => Math.abs(m.x - 20) < 0.5)
r1.move([22, 0, 50, 0, 0])
await c.wait('jobNews', (m) => /close by/.test(m.text))
const done = await c.wait('jobDone', undefined, 6000)
assert.equal((await c.wait('stock', (m) => m.item === 'chaw')).n, 2)
assert.equal((await r1.wait('coins', (m) => m.why === 'fare')).added ?? fare, fare)
const card = (await r1.wait('rider', (m) => m.card.done === 1)).card
assert.deepEqual([card.earned, card.today], [fare + extra(fare), fare + extra(fare)])
ok(`the food lands in the bag and the rider earns ${fare}`)

// Stars and a tip
c.send({ t: 'jobRate', id: done.id, stars: 6, tip: 0 })
c.send({ t: 'jobRate', id: done.id, stars: 5, tip: 7 })
r2.send({ t: 'jobRate', id: done.id, stars: 1, tip: 0 })
await none(r1, 'rider')
c.send({ t: 'jobRate', id: done.id, stars: 5, tip: 10 })
c.send({ t: 'jobRate', id: done.id, stars: 1, tip: 50 })
assert.equal((await c.wait('coins', (m) => m.why === 'tip')).coins, (coins -= 10))
assert.equal((await r1.wait('coins', (m) => m.why === 'tipPay')).added, 10)
await r1.wait('jobNews', (m) => m.text === 'Cust gave you 5 stars and a 10 coin tip!')
assert.deepEqual((({ tips, earned, rating }) => ({ tips, earned, rating }))((await r1.wait('rider')).card), { tips: 10, earned: fare + extra(fare) + 10, rating: { avg: 5, n: 1 } })
await none(r1, 'rider')
ok('a trip is rated once, by its customer only, and a tip goes from them to the rider')

// Ride
c.send({ t: 'jobAsk', kind: 'ride', to: 'place:arcade' })
const ride = (await c.wait('job', (m) => m.job?.kind === 'ride')).job!
coins -= ride.fare
r2.send({ t: 'jobTake', id: ride.id })
await c.wait('jobNews', (m) => /Driver found! Rider2/.test(m.text))
r2.send({ t: 'jobOff' })
await c.wait('jobNews', (m) => /give up/.test(m.text))
await r1.wait('jobs', (m) => m.jobs.some((j) => j.id === ride.id))
await wait(700)
assert.equal(r2.log.filter((m) => m.t === 'jobs').at(-1)?.jobs.length ?? 0, 0)
ok('a rider can give a job back, and it goes to the others')
r1.send({ t: 'jobTake', id: ride.id })
await r1.wait('job', (m) => m.job?.stage === 'pickup')
r1.move([20, 0, 48, 0, 0])
const link = (await c.wait('link', undefined, 6000)).link
assert.deepEqual(link, { kind: 'ride', leader: r1.id, follower: c.id })
await wait(300)
r1.move([PLACES.arcade.x, 0, PLACES.arcade.z - 2, 0, 0])
await c.wait('unlink', (m) => m.follower === c.id, 6000)
await c.wait('jobDone', (m) => m.kind === 'ride')
await r1.wait('jobDone', (m) => m.kind === 'ride' && m.fare === ride.fare && m.bonus === extra(ride.fare))
c.send({ t: 'jobRate', id: ride.id, stars: 2, tip: 0 })
await r1.wait('jobNews', (m) => m.text === 'You got 2 stars.')
assert.deepEqual((await r1.wait('rider', (m) => m.card.rating.n === 2)).card.rating, { avg: 3.5, n: 2 })
ok('a ride picks up, carries and lets off by itself')

// Calling it off
c.move([20, 0, 50, 0, 0])
c.send({ t: 'jobAsk', kind: 'ride', to: 'plot:3' })
const off = (await c.wait('job', (m) => m.job?.kind === 'ride' && m.job.stage === 'open' && m.job.id !== ride.id)).job!
r1.send({ t: 'jobTake', id: off.id })
assert.equal((await c.wait('job', (m) => m.job?.id === off.id && m.job.stage === 'pickup')).job!.rating?.avg, 3.5)
c.send({ t: 'jobOff' })
assert.equal((await c.wait('coins', (m) => m.why === 'jobBack')).coins, coins)
await r1.wait('job', (m) => m.job === null)
ok('calling it off before the pick up gives every coin back')

// Any spot on the map
c.send({ t: 'jobAsk', kind: 'ride', to: 'at:0,-90' })
c.send({ t: 'jobAsk', kind: 'ride', to: 'at:44.5,60.5' })
const spot = (await c.wait('job', (m) => (m.job?.id ?? 0) > off.id)).job!
assert.deepEqual([spot.to.x, spot.to.z, spot.id], [44.5, 60.5, off.id + 1])
assert.ok(spot.to.name)
c.log = []
c.send({ t: 'jobOff' })
await c.wait('coins', (m) => m.why === 'jobBack')
ok('a ride can go to any spot on the map, but not into the arena')


// As many trips as they like, for the same customer too, each paid the moment it ends
c.move([40, 0, 49, 0, 0])
await wait(300)
await admin({ action: 'coins', id: c.welcome.wallet, amount: 400 })
for (let i = 0; i < 6; i++) {
  r1.log = r1.log.filter((m) => m.t !== 'coins')
  // Asking again and again is slowed down, riding is not
  await wait(3200)
  c.send({ t: 'jobAsk', kind: 'food', dishes: [{ item: 'chaw', n: 1 }] })
  const j = (await c.wait('job', (m) => (m.job?.id ?? 0) > spot.id + i)).job!
  r1.send({ t: 'jobTake', id: j.id })
  await r1.wait('job', (m) => m.job?.id === j.id)
  r1.move([48, 0, 45.2, 0, 0])
  await r1.wait('job', (m) => m.job?.id === j.id && m.job.stage === 'drop', 6000)
  r1.move([40, 0, 48, 0, 0])
  await r1.wait('jobDone', (m) => m.id === j.id, 6000)
  assert.equal((await r1.wait('coins', (m) => m.why === 'fare', 200)).added, j.fare)
  if (extra(j.fare)) assert.equal((await r1.wait('coins', (m) => m.why === 'late', 200)).added, extra(j.fare))
  if (i < 5) { c.send({ t: 'jobRate', id: j.id, stars: 5, tip: 50 }); assert.equal((await r1.wait('coins', (m) => m.why === 'tipPay' && m.added === 50, 2000)).added, 50); r1.log = r1.log.filter((m) => !(m.t === 'coins' && m.why === 'tipPay')) }
}
coins = c.log.filter((m) => m.t === 'coins').at(-1)!.coins
ok('six more trips for the same customer all pay at once, and tips have no daily limit')
c.move([20, 0, 50, 0, 0])
await wait(300)

// The Admin's page
const report = async (q = 'riders=') => (await fetch(`http://${HOST}/parties/festival/main?${q}`, { headers: { authorization: 'Bearer dev' } })).json() as Promise<any>
const all = await report('riders=&days=7&sort=trips') as RidersReport
assert.deepEqual([all.sum.food, all.sum.ride, all.sum.off, all.sum.nobody, all.sum.tips, all.sum.workers, all.sum.rating], [7, 1, 2, 0, 260, 1, { avg: 4.6, n: 7 }])
assert.deepEqual([all.daily.length, all.daily[6].food, all.daily[6].ride, all.hours.reduce((a, b) => a + b), all.sum.asked], [7, 7, 1, 10, 10])
assert.deepEqual(all.pairs.map((x) => [x.rider, x.customer, x.n]), [['Rider1', 'Cust', 8]])
const row = all.riders[0]
assert.deepEqual([row.name, row.trips, row.done, row.quits, row.here, row.duty, row.pay], ['Rider1', 8, 8, 0, true, true, row.earned])
assert.equal(all.riders.find((x) => x.name === 'Rider2')?.quits, 1)
assert.ok(all.sum.wait > 0 && all.sum.wait < 20_000)
assert.deepEqual((await report('riders=rider2')).riders.map((x: { name: string }) => x.name), ['Rider2'])
assert.equal((await report('riders=%25')).found, 0)
assert.equal((await fetch(`http://${HOST}/parties/festival/main?riders=`)).status, 401)
ok('admins see trips, coins, ratings, busy hours and every rider')
const theirs = (await report(`rider=${row.wallet}`)).trips as RiderTrip[]
assert.equal(theirs.length, 8)
const low = theirs.find((x) => x.stars === 2)!
r1.log = []
assert.equal((await admin({ action: 'unrate', id: low.id }) as { ok: boolean }).ok, true)
assert.deepEqual((await r1.wait('rider')).card.rating, { avg: 5, n: 6 })
assert.equal((await admin({ action: 'unrate', id: low.id }) as { ok: boolean }).ok, false)
await wait(3000)
c.send({ t: 'jobAsk', kind: 'ride', to: 'place:stage' })
const stop = (await c.wait('job', (m) => (m.job?.id ?? 0) > spot.id + 6)).job!
r1.send({ t: 'jobTake', id: stop.id })
await r1.wait('job', (m) => m.job?.id === stop.id)
r1.log = []
await admin({ action: 'riderBar', id: row.wallet, on: true })
assert.equal((await r1.wait('rider')).card.signed, false)
await r1.wait('job', (m) => m.job === null)
await c.wait('jobNews', (m) => /cannot finish/.test(m.text))
r1.send({ t: 'jobTake', id: stop.id })
await r1.wait('notice', (m) => /Sign up/.test(m.text))
r1.send({ t: 'jobSign', on: true })
await r1.wait('notice', (m) => /not taking you back/.test(m.text))
const busy = await report() as RidersReport
assert.deepEqual(busy.now.trips.map((x) => [x.id, x.stage, x.rider]), [[stop.id, 'open', null]])
c.log = []
await admin({ action: 'jobCancel', id: stop.id })
assert.equal((await c.wait('coins', (m) => m.why === 'jobBack')).coins, coins)
await admin({ action: 'riderBar', id: row.wallet, on: false })
await r1.wait('rider', (m) => m.card.signed)
ok('admins can take stars back, pause a rider in the middle of a trip, and call a trip off')
await wait(3000)

// Up Sakawrhmuituai Tlang
let climbs = 0
c.log = c.log.filter((m) => m.t !== 'job' && m.t !== 'jobNews')
r1.log = r1.log.filter((m) => m.t !== 'job')
c.move([TLANG_FOOT.x, hill(TLANG_FOOT.x), TLANG_FOOT.z, 0, 0])
await wait(300)
c.send({ t: 'jobAsk', kind: 'ride', to: 'place:peak' })
if (tlangOpen(Date.now()) && tlangLeft(Date.now()) > JOBS.hillMs) {
  const up = (await c.wait('job', (m) => m.job?.kind === 'ride')).job!
  assert.equal(up.to.name, 'Sakawrhmuituai Tlang peak')
  assert.equal(up.fare, fareFor(routeMetres(TLANG_FOOT, TLANG_PEAK)))
  coins -= up.fare
  r1.move([TLANG_FOOT.x + 2, hill(TLANG_FOOT.x), TLANG_FOOT.z, 0, 0])
  r1.send({ t: 'jobTake', id: up.id })
  await r1.wait('job', (m) => m.job?.stage === 'drop', 6000)
  const y = hill(TLANG_PEAK.x, TLANG_PEAK.z)
  r1.move([TLANG_PEAK.x, y, TLANG_PEAK.z, 0, 0])
  c.move([TLANG_PEAK.x, y, TLANG_PEAK.z, 0, 0])
  await c.wait('jobDone', (m) => m.id === up.id, 20_000)
  climbs++
  ok(`a ride goes up the hill to the peak for ${up.fare}`)
} else {
  await c.wait('notice', (m) => /opens at/.test(m.text))
  ok('no ride goes up the hill while it is closed')
}
r1.move([20, 0, 48, 0, 0])
await wait(3000)

// The No Vehicle Zone: everything on wheels meets its customer at the entrance
const [gate] = KAWNCHEI_GATES
const zoneJob = async (ask: Parameters<typeof c.send>[0]) => {
  await wait(3000)
  c.log = []
  r2.log = []
  c.send(ask)
  const j = (await c.wait('job', (m) => !!m.job)).job!
  coins -= j.fare + (j.dishes ?? []).reduce((n, d) => n + d.n * STOCK[d.item].price, 0)
  r2.send({ t: 'jobTake', id: j.id })
  await r2.wait('job', (m) => m.job?.stage === 'pickup')
  return j
}
c.move([-44.8, 0, -38, 0, 0])
r2.move([-40, 0, 0, 0, 0])
await wait(700)
await admin({ action: 'noVehicles', on: true })
assert.equal((await c.wait('noVehicles')).on, true)
const late = new TestPlayer('Late', [30, 0, 50, 0, 0])
await late.ready
assert.equal(late.welcome.noVehicles, true)
late.ws.close()
const snack = await zoneJob({ t: 'jobAsk', kind: 'food', dishes: [{ item: 'thingpui', n: 1 }] })
assert.deepEqual([snack.to, snack.fare], [gate, fareFor(routeMetres(KITCHEN, gate))])
r2.move([KITCHEN.x, 0, KITCHEN.z, 0, 0])
await r2.wait('job', (m) => m.job?.stage === 'drop', 12000)
assert.deepEqual((({ x, z }) => [x, z])((await r2.wait('jobAt', (m) => m.x === gate.x))), [gate.x, gate.z])
assert.deepEqual((await c.wait('jobAt')).meet, gate)
await wait(8000)
// Riding in to them does not count
r2.move([-44.8, 0, -37, 0, 0])
await none(c, 'jobDone', 1500)
r2.move([gate.x, 0, gate.z, 0, 0])
await c.wait('jobNews', (m) => /waiting at the Ramhlun North main entrance with your order/.test(m.text), 9000)
await none(c, 'jobDone', 1200)
c.move([gate.x, 0, gate.z - 4, 0, 0])
await c.wait('jobDone')
ok('in the No Vehicle Zone the food waits at the entrance until the customer comes out')
c.move([-20, 0, -38, 0, 0])
await wait(700)
const plot = PLOTS.length - 26
const shop = before(PLOTS[plot], STALL_HALF + 1.4)
const out = await zoneJob({ t: 'jobAsk', kind: 'ride', to: 'place:stage' })
assert.deepEqual(out.from, gate)
c.move([gate.x, 0, gate.z, 0, 0])
await c.wait('link', undefined, 9000)
r2.move([PLACES.stage.x, 0, PLACES.stage.z, 0, 0])
c.move([PLACES.stage.x, 0, PLACES.stage.z, 0, 0])
await c.wait('jobDone', undefined, 9000)
// Too far away to pick them up before it is called off
r2.move([-40, 0, 0, 0, 0])
await wait(700)
const into = await zoneJob({ t: 'jobAsk', kind: 'ride', to: `plot:${plot}` })
assert.deepEqual(into.to, gateFor(shop, true))
// Switched off and on again in the middle of a trip, it still ends at the entrance
await admin({ action: 'noVehicles', on: false })
await admin({ action: 'noVehicles', on: true })
assert.deepEqual((await r2.wait('job', (m) => !!m.job)).job!.to, into.to)
c.send({ t: 'jobOff' })
coins += into.fare
assert.equal((await c.wait('coins', (m) => m.why === 'jobBack')).coins, coins)
await admin({ action: 'noVehicles', on: false })
c.move([30, 0, 50, 0, 0])
await wait(3000)
c.log = []
ok('rides begin and end at the entrance as long as the zone is on')

// Losing the connection
c.send({ t: 'jobAsk', kind: 'ride', to: 'place:stage' })
const lost = (await c.wait('job', (m) => (m.job?.id ?? 0) > stop.id)).job!
r1.send({ t: 'jobTake', id: lost.id })
await c.wait('job', (m) => m.job?.id === lost.id && m.job.stage === 'pickup')
r1.ws.close()
await c.wait('leave')
const back = new TestPlayer('Rider1', [45, 0, 45, 0, 0], tokens.r1)
await back.ready
assert.deepEqual([back.welcome.job?.id, back.welcome.job?.role, back.welcome.rider?.done], [lost.id, 'rider', 8 + climbs])
assert.equal((await c.wait('job', (m) => m.job?.other?.id === back.id)).job!.stage, 'pickup')
ok('a rider who drops out for a moment still has the job')

if (process.env.SLOW) {
  // A connection with nothing to say is closed after a while
  setInterval(() => { for (const p of [c, r2]) p.ws.send(new Uint8Array(1)) }, 20_000)
  back.ws.close()
  await c.wait('jobNews', (m) => /did not make it/.test(m.text), JOBS.graceMs + 5000)
  await c.wait('jobNews', (m) => /No rider was free/.test(m.text), JOBS.openMs + 5000)
  assert.equal((await c.wait('coins', (m) => m.why === 'jobBack')).coins, coins)
  ok('a rider who stays away loses the job, and a request nobody takes is paid back')
}
r2.send({ t: 'jobSign', on: false })
assert.equal((await r2.wait('rider', (m) => !m.card.signed)).card.duty, false)
ok('riders can quit')
process.exit(0)
