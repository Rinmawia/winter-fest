/**
 * Coins and payments against a stand-in for Razorpay. Starts its own server with an empty database,
 * so it never touches real keys or your local game. Run with `npm run test:pay`.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHmac, randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { COIN_PACKS, COIN_PAISE, type PackId } from '@winter-fest/shared'

const PORT = 8792
const API = 8793
process.env.HOST = `localhost:${PORT}`
const { TestPlayer } = await import('./client.ts')
const SECRET = 'stand-in-secret'
const HOOK = 'stand-in-hook'
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const sign = (key: string, s: string) => createHmac('sha256', key).update(s).digest('hex')

// --- Stand-in for api.razorpay.com
interface Pay { id: string; order_id: string; amount: number; currency: string; status: string }
const orders = new Map<string, { amount: number; pays: Pay[] }>()
let captures = 0
let down = false
const api = createServer(async (req, res) => {
  let raw = ''
  for await (const c of req) raw += c
  const out = (code: number, v: object) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(v))
  if (req.url === '/auth/v1/user') {
    const id = req.headers.authorization!.slice(7)
    return out(200, { id, email: `${id}@example.com`, email_confirmed_at: 'now', user_metadata: {} })
  }
  if (req.url!.startsWith('/rest/')) return out(200, [])
  if (down) return out(500, { error: 'down' })
  if (req.headers.authorization !== `Basic ${Buffer.from(`rzp_test_x:${SECRET}`).toString('base64')}`) return out(401, {})
  const [, , what, id, sub] = req.url!.split('/')
  if (what === 'orders' && !id) {
    const { amount, currency } = JSON.parse(raw)
    assert.equal(currency, 'INR')
    const oid = `order_${randomBytes(7).toString('hex')}`
    orders.set(oid, { amount, pays: [] })
    return out(200, { id: oid, amount })
  }
  if (what === 'orders' && sub === 'payments') return out(200, { items: orders.get(id)!.pays })
  if (what === 'payments' && sub === 'capture') {
    const p = [...orders.values()].flatMap((o) => o.pays).find((x) => x.id === id)!
    p.status = 'captured'
    captures++
    return out(200, p)
  }
  out(404, {})
}).listen(API)
const pay = (order: string, over: Partial<Pay> = {}): Pay => {
  const o = orders.get(order)!
  const p = { id: `pay_${randomBytes(7).toString('hex')}`, order_id: order, amount: o.amount, currency: 'INR', status: 'captured', ...over }
  o.pays.push(p)
  return p
}

// --- The real server, pointed at it
const dir = mkdtempSync(join(tmpdir(), 'wf-pay-'))
const vars = { RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: SECRET, RAZORPAY_WEBHOOK_SECRET: HOOK, RAZORPAY_API: `http://127.0.0.1:${API}`, ADMIN_TOKEN: 'dev', SUPABASE_URL: `http://127.0.0.1:${API}`, SUPABASE_KEY: 'x' }
const srv = spawn('wrangler', ['dev', '--port', String(PORT), '--inspector-port', '0', '--persist-to', dir, ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { stdio: 'ignore', detached: true })
const stop = () => {
  try { process.kill(-srv.pid!) } catch { /* already gone */ }
  rmSync(dir, { recursive: true, force: true })
}
process.on('exit', stop)
const base = `http://localhost:${PORT}`
for (let i = 0; i < 100; i++) {
  if (await fetch(`${base}/api/keep`).then((r) => r.status === 204, () => false)) break
  await wait(300)
}
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const hook = (event: string, payload: object, key = HOOK) => {
  const raw = JSON.stringify({ event, payload })
  return fetch(`${base}/api/razorpay`, { method: 'POST', body: raw, headers: { 'x-razorpay-signature': sign(key, raw) } }).then((r) => r.status)
}
const admin = (q = '', body?: object) =>
  fetch(`${base}/parties/festival/main${q}`, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer dev' }, body: body && JSON.stringify(body) }).then((r) => r.json()) as Promise<Record<string, never>>

const token = randomBytes(16).toString('hex')
const a = new TestPlayer('Ada', [0, 0, 40, 0, 0], token, { auth: 'ada' })
const b = new TestPlayer('Bo', [0, 0, 40, 0, 0])
await Promise.all([a.ready, b.ready])
assert.equal(a.welcome.coins, 300)
b.log = b.log.filter((m) => m.t !== 'coins')
// The sign-up bonus would be in the way of the sums below
a.log = a.log.filter((m) => m.t !== 'coins')
assert.deepEqual(await admin('', { action: 'coins', id: a.welcome.wallet, amount: -300 }), { ok: true, coins: 0 })
assert.equal((await a.wait('coins')).coins, 0)
b.send({ t: 'buy', pack: 'c100' })
await b.wait('buyFailed')
assert.equal(a.welcome.shop, 'test')
const order = async (p = a, pack: PackId = 'c100') => {
  p.send({ t: 'buy', pack })
  return p.wait('order')
}
const quiet = async (p = a) => { await wait(400); assert.ok(!p.log.some((m) => m.t === 'coins'), 'no coins expected') }

const o1 = await order()
assert.deepEqual([o1.paise, o1.coins, o1.key], [100 * COIN_PAISE, 100, 'rzp_test_x'])
ok(`100 coins cost ${100 * COIN_PAISE} paise`)
assert.deepEqual(COIN_PACKS.map(({ coins }) => coins), [100, 300, 500, 1000, 2000, 5000, 10000])
const large = await order(a, 'c10000')
assert.deepEqual([large.paise, large.coins], [10000 * COIN_PAISE, 10000])
ok('all seven packs, including 10,000 coins, use ₹0.10 per coin')

const unpaid = sign(SECRET, `${o1.order}|pay_fake`)
a.send({ t: 'paid', order: o1.order, payment: 'pay_fake', sig: 'f'.repeat(64) })
a.send({ t: 'paid', order: o1.order, payment: 'pay_fake', sig: unpaid })
await quiet()
ok('a forged or unpaid result gives nothing')

pay(o1.order, { status: 'failed' })
pay(o1.order, { amount: 100 })
pay(o1.order, { currency: 'USD' })
a.send({ t: 'paid', order: o1.order, payment: 'pay_fake', sig: unpaid })
await quiet()
ok('failed, short or foreign-currency payments give nothing')

const p1 = pay(o1.order)
b.send({ t: 'paid', order: o1.order, payment: p1.id, sig: sign(SECRET, `${o1.order}|${p1.id}`) })
const got = await a.wait('coins')
assert.deepEqual([got.coins, got.added, got.payment], [100, 100, p1.id])
await quiet(b)
ok('coins go to the wallet that ordered them, whoever reports the payment')

a.send({ t: 'paid', order: o1.order, payment: p1.id, sig: sign(SECRET, `${o1.order}|${p1.id}`) })
assert.equal(await hook('payment.captured', { payment: { entity: p1 } }), 200)
assert.equal(await hook('order.paid', { payment: { entity: p1 } }), 200)
await quiet()
ok('the same payment is never credited twice')

const o2 = await order(a, 'c300')
const p2 = pay(o2.order, { status: 'authorized' })
assert.equal(await hook('payment.captured', { payment: { entity: p2 } }, 'wrong'), 401)
await quiet()
down = true
assert.equal(await hook('payment.captured', { payment: { entity: p2 } }), 503)
down = false
assert.equal(await hook('payment.captured', { payment: { entity: p2 } }), 200)
assert.equal((await a.wait('coins')).coins, 400)
assert.equal(captures, 1)
assert.equal(await hook('payment.captured', { payment: { entity: { ...p2, order_id: 'order_someoneelse' } } }), 200)
ok('the webhook needs its signature, retries after an outage, and captures held payments')

const o3 = await order(a, 'c300')
a.close()
await b.wait('leave')
pay(o3.order)
const a2 = new TestPlayer('Ada', [0, 0, 40, 0, 0], token, { auth: 'ada' })
await a2.ready
assert.equal(a2.welcome.coins, 400)
assert.equal((await a2.wait('coins')).coins, 700)
ok('a payment finished while disconnected is found on return')

a2.send({ t: 'super', text: 'first', tier: 'aurora' })
a2.send({ t: 'super', text: 'second', tier: 'aurora' })
assert.equal((await a2.wait('coins')).coins, 100)
assert.match((await a2.wait('notice')).text, /more coins/)
const sc = (await b.wait('super')).sc
await wait(200)
assert.ok(!b.log.some((m) => m.t === 'super'))
ok('coins cannot be spent twice')

await admin('', { action: 'removeSuper', id: sc.id })
await admin('', { action: 'removeSuper', id: sc.id })
assert.equal((await a2.wait('coins')).coins, 700)
await b.wait('unsuper')
await quiet(a2)
ok('a removed super chat returns its coins once')

const refund = { id: 'rfnd_1', payment_id: p1.id, amount: 100 * COIN_PAISE }
assert.equal(await hook('refund.processed', { payment: { entity: p1 }, refund: { entity: refund } }), 200)
assert.equal((await a2.wait('coins')).coins, 600)
await hook('refund.processed', { payment: { entity: p1 }, refund: { entity: refund } })
await quiet(a2)
ok('a refund takes its coins back once')

const found = await admin(`?find=${p1.id}`) as unknown as { wallet: string; coins: number }
assert.deepEqual([found.wallet, found.coins], [a2.welcome.wallet, 600])
assert.equal((await admin('', { action: 'coins', id: found.wallet, amount: -900 }) as { ok: boolean }).ok, false)
await admin('', { action: 'coins', id: found.wallet, amount: -600 })
await admin('', { action: 'coins', id: b.welcome.wallet, amount: 400 })
assert.equal((await a2.wait('coins')).coins, 0)
assert.equal((await b.wait('coins')).coins, 600)
ok('support can look up a payment and move coins to a new wallet')

down = true
a2.send({ t: 'buy', pack: 'c100' })
await a2.wait('buyFailed')
ok('if Razorpay is down the player is told')

const kept = await fetch(`${base}/api/keep`, { method: 'POST', headers: { cookie: `x=1; wf_token=${token}` } })
assert.match(kept.headers.get('set-cookie') ?? '', new RegExp(`^wf_token=${token}; Max-Age=31536000`))
assert.equal((await fetch(`${base}/api/keep`, { headers: { cookie: 'wf_token=nope' } })).headers.get('set-cookie'), null)
ok('the wallet cookie is renewed by the server')

console.log('\nall good')
process.exit(0)
