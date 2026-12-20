/**
 * Accounts, free coins, paid items, UPI top-ups and the admin search, against a stand-in for Supabase.
 * Starts its own server with an empty database. Run with `npm run test:accounts`.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { COIN_PAISE, DEFAULT_LOOK, fromEntry } from '@winter-fest/shared'

const PORT = 8794
const API = 8795
process.env.HOST = `localhost:${PORT}`
const { TestPlayer } = await import('./client.ts')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

const users = new Map<string, { id: string; email: string; email_confirmed_at: string | null; user_metadata: object }>()
let down = false
createServer((req, res) => {
  const out = (code: number, v: unknown) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(v))
  if (req.url !== '/auth/v1/user') return out(200, [])
  if (down) return out(503, {})
  const u = users.get(req.headers.authorization!.slice(7))
  out(u ? 200 : 401, u ?? {})
}).listen(API)
const user = (token: string, claim = '', ok = true) => users.set(token, { id: `id-${token}`, email: `${token}@Example.com`, email_confirmed_at: ok ? 'now' : null, user_metadata: { claim } })

const dir = mkdtempSync(join(tmpdir(), 'wf-acc-'))
const vars = { ADMIN_TOKEN: 'dev', UPI_ID: 'test@upi', SUPABASE_URL: `http://127.0.0.1:${API}`, SUPABASE_KEY: 'x' }
const srv = spawn('wrangler', ['dev', '--port', String(PORT), '--inspector-port', '0', '--persist-to', dir, ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { stdio: 'ignore', detached: true })
process.on('exit', () => {
  try { process.kill(-srv.pid!) } catch { /* already gone */ }
  rmSync(dir, { recursive: true, force: true })
})
const base = `http://localhost:${PORT}`
for (let i = 0; i < 100; i++) {
  if (await fetch(`${base}/api/keep`).then((r) => r.status === 204, () => false)) break
  await wait(300)
}
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const admin = async <T>(q = '', body?: object) => (await fetch(`${base}/parties/festival/main${q}`, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer dev' }, body: body && JSON.stringify(body) })).json() as Promise<T>
type Found = { people: { wallet: string; name: string; email: string | null; here: boolean; coins: number }[] }
const join2 = async (name: string, token?: string, more = {}) => {
  const p = new TestPlayer(name, [0, 0, 40, 0, 0], token, more)
  await p.ready
  return p
}
const me = (p: InstanceType<typeof TestPlayer>) => fromEntry(p.welcome.players.find((e) => e[1] === p.id)!).info

const guestToken = 'a'.repeat(32)
const guest = await join2('Ada', guestToken, { look: DEFAULT_LOOK, items: ['glowstick', 'guitar', 'gelComet'] })
assert.deepEqual([guest.welcome.account, guest.welcome.coins, guest.welcome.daily, guest.welcome.shop], [null, 200, false, 'upi'])
assert.deepEqual(guest.welcome.items, ['glowstick', 'guitar'])
guest.send({ t: 'daily' })
assert.match((await guest.wait('notice')).text, /Sign up/)
guest.send({ t: 'topup', pack: 'c100' })
assert.match((await guest.wait('notice')).text, /Sign up/)
await admin('', { action: 'coins', id: guest.welcome.wallet, amount: 50 })
await guest.wait('coins')
ok('guests can play, but need an account for free coins and top-ups')

user('early', guest.welcome.claim, false)
const early = await join2('Early', 'e'.repeat(32), { auth: 'early' })
assert.equal(early.welcome.account, null)
assert.match((await early.wait('notice')).text, /Confirm your email/)
early.close()
ok('an unconfirmed email is still a guest')

// The email is opened in another browser, which has a wallet of its own
user('ada', guest.welcome.claim)
const ada = await join2('Someone', 'b'.repeat(32), { auth: 'ada', items: ['glowstick'] })
assert.deepEqual([ada.welcome.wallet, ada.welcome.coins, me(ada).name, me(ada).look], [guest.welcome.wallet, 350, 'Ada', DEFAULT_LOOK])
assert.deepEqual(ada.welcome.items, ['glowstick', 'guitar'])
assert.deepEqual(ada.welcome.account, { id: 'id-ada', email: 'ada@example.com' })
ok('signing up keeps coins, name, avatar and items, and adds 100 coins, even from another device')

user('thief', guest.welcome.claim)
const thief = await join2('Thief', 'c'.repeat(32), { auth: 'thief' })
assert.notEqual(thief.welcome.wallet, ada.welcome.wallet)
assert.equal(thief.welcome.coins, 300)
ok('a wallet that has an account cannot be claimed by another one')

ada.send({ t: 'look', name: 'Ada B', look: DEFAULT_LOOK })
ada.send({ t: 'bag', items: ['glowstick', 'gift'] })
await wait(300)
ada.close()
const again = await join2('Ada B', 'b'.repeat(32), { auth: 'ada', known: 'id-ada', items: ['glowstick', 'gift', 'guitar'] })
assert.equal(again.welcome.coins, 350)
assert.deepEqual(again.welcome.items, ['glowstick', 'gift', 'guitar'])
ok('the bonus is paid once, and a known device keeps its own changes')

again.send({ t: 'daily' })
const day = await again.wait('coins')
assert.deepEqual([day.coins, day.why], [450, 'daily'])
again.send({ t: 'daily' })
assert.match((await again.wait('notice')).text, /tomorrow/)
ok('daily coins come once a day')

again.send({ t: 'gameStart', game: 'gifts' })
again.send({ t: 'score', game: 'gifts', score: 5 })
assert.equal((await again.wait('coins')).why, 'record')
again.send({ t: 'gameStart', game: 'gifts' })
again.send({ t: 'score', game: 'gifts', score: 6 })
guest.send({ t: 'gameStart', game: 'gifts' })
guest.send({ t: 'score', game: 'gifts', score: 9 })
await wait(400)
assert.ok(!again.log.some((m) => m.t === 'coins'))
ok('a new top score pays once a day for each game, and only with an account')

again.send({ t: 'hold', item: 'gelScatter', phone: 0 })
assert.equal((await thief.wait('hold')).item, null)
again.send({ t: 'unlock', item: 'gelFrost' })
assert.match((await again.wait('notice')).text, /more coins/)
await admin('', { action: 'coins', id: again.welcome.wallet, amount: 500 })
assert.equal((await again.wait('coins')).coins, 1050)
again.send({ t: 'unlock', item: 'gelScatter' })
again.send({ t: 'unlock', item: 'gelScatter' })
assert.deepEqual((await again.wait('owned')).items, ['gelScatter'])
assert.equal((await again.wait('coins')).coins, 650)
again.send({ t: 'hold', item: 'gelScatter', phone: 0 })
assert.equal((await thief.wait('hold')).item, 'gelScatter')
again.send({ t: 'give', to: thief.id, item: 'gelScatter' })
assert.match((await again.wait('notice')).text, /stay with you/)
ok('paid items need coins, are paid for once, and cannot be held before or given away')

again.log = again.log.filter((m) => m.t !== 'topups')
again.send({ t: 'topup', pack: 'c300' })
const waiting = (await again.wait('topups')).topups
assert.deepEqual([waiting.length, waiting[0].coins, waiting[0].paise, waiting[0].status], [1, 300, 300 * COIN_PAISE, 'waiting'])
assert.match(waiting[0].id, /^WF\w{6}$/)
const list = await admin<{ topups: { id: string; email: string; wallet: string }[] }>()
assert.deepEqual([list.topups[0].id, list.topups[0].email, list.topups[0].wallet], [waiting[0].id, 'ada@example.com', again.welcome.wallet])
assert.deepEqual(await Promise.all([1, 2].map(async () => (await admin<{ ok: boolean }>('', { action: 'topup', id: waiting[0].id, on: true })).ok)), [true, false])
const paid = await again.wait('coins')
assert.deepEqual([paid.coins, paid.added, paid.why], [950, 300, 'buy'])
ok('a UPI top-up waits for an admin and is credited once')

for (const pack of ['c100', 'c100', 'c100', 'c100'] as const) again.send({ t: 'topup', pack })
await wait(400)
const open = (await admin<{ topups: { id: string }[] }>()).topups
assert.equal(open.length, 3)
await admin('', { action: 'topup', id: open[0].id, on: false })
await wait(200)
assert.ok(!again.log.some((m) => m.t === 'coins'))
ok('only three can wait, and a refused one gives nothing')

again.close()
await wait(300)
for (const q of ['ADA@exam', 'ada b', again.welcome.wallet]) {
  const { people } = await admin<Found>(`?people=${encodeURIComponent(q)}`)
  assert.deepEqual([people.length, people[0].wallet, people[0].email, people[0].here], [1, again.welcome.wallet, 'ada@example.com', true])
}
assert.equal((await admin<Found>('?people=%25')).people.length, 0)
guest.close()
await wait(300)
assert.equal((await admin<{ ok: boolean; coins: number }>('', { action: 'coins', id: again.welcome.wallet, amount: 25 })).coins, 975)
ok('admins find people by email, name or wallet and can give coins while they are away')

down = true
users.set('new', users.get('ada')!)
const lost = await join2('Lost', 'd'.repeat(32), { auth: 'new' })
assert.equal(lost.welcome.account, null)
assert.match((await lost.wait('notice')).text, /could not be reached/)
ok('if Supabase is down you come in as a guest and are told')

console.log('\nall good')
process.exit(0)
