/**
 * Top-ups settled from Telegram and from the admin page, against a stand-in for Supabase.
 * Starts its own server with an empty database. Run with `npm run test:topups`.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PORT = 8796
const API = 8797
process.env.HOST = `localhost:${PORT}`
const { TestPlayer } = await import('./client.ts')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

const supabase = createServer((req, res) => {
  const known = req.url === '/auth/v1/user' && req.headers.authorization?.slice(7) === 'ada'
  res.writeHead(known || req.url !== '/auth/v1/user' ? 200 : 401, { 'content-type': 'application/json' })
    .end(JSON.stringify(known ? { id: 'id-ada', email: 'ada@example.com', email_confirmed_at: 'now', user_metadata: { claim: '' } } : []))
}).listen(API)

const dir = mkdtempSync(join(tmpdir(), 'wf-top-'))
const vars = { ADMIN_TOKEN: 'dev', UPI_ID: 'test@upi', SUPABASE_URL: `http://127.0.0.1:${API}`, SUPABASE_KEY: 'x', TELEGRAM_BOT: 'x', TELEGRAM_CHAT: '7', TELEGRAM_WEBHOOK_SECRET: 'hook', TELEGRAM_APPROVAL_SECRET: 'x' }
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
const admin = async <T>(body?: object) => (await fetch(`${base}/parties/festival/main`, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer dev' }, body: body && JSON.stringify(body) })).json() as Promise<T>
const listed = async () => (await admin<{ topups: { id: string }[] }>()).topups.map((t) => t.id)
/** Presses a button under a Telegram alert, as Telegram's webhook would. */
const press = async (data: string) => assert.equal((await fetch(`${base}/api/telegram`, { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': 'hook', 'content-type': 'application/json' }, body: JSON.stringify({ callback_query: { id: '1', data, from: { id: 7 }, message: { chat: { id: 7 }, message_id: 1, text: 'x' } } }) })).status, 200)

const p = new TestPlayer('Ada', [0, 0, 40, 0, 0], 'a'.repeat(32), { auth: 'ada' })
await p.ready
p.send({ t: 'biz', do: 'admin', token: 'dev' })
await p.wait('adminAlert')
const start = p.welcome.coins

p.send({ t: 'topup', pack: 'c100' })
p.send({ t: 'topup', pack: 'c100' })
assert.match((await p.wait('notice')).text, /already have this top-up/)
const [first, ...more] = await listed()
assert.deepEqual([/^WF\w{6}$/.test(first), more], [true, []])
ok('asking twice for one pack keeps one code')

p.log = p.log.filter((m) => m.t !== 'adminAlert' && m.t !== 'coins')
await press(`wf:topup:approve:${first}`)
assert.equal((await p.wait('coins')).coins, start + 100)
assert.equal((await p.wait('adminAlert')).topups, 0)
assert.deepEqual(await listed(), [])
ok('approving on Telegram adds the coins and clears it from the admin page and the phone badge')

await press(`wf:topup:approve:${first}`)
assert.deepEqual(await admin({ action: 'topup', id: first, on: true }), { ok: false, error: 'that top-up is already settled' })
await wait(300)
assert.ok(!p.log.some((m) => m.t === 'coins'))
ok('approving it again, on either side, adds nothing')

p.send({ t: 'topup', pack: 'c100' })
await wait(300)
const next = await listed()
assert.equal(next.length, 1)
await admin({ action: 'topup', id: next[0], on: false })
await press(`wf:topup:approve:${next[0]}`)
await wait(300)
assert.ok(!p.log.some((m) => m.t === 'coins'))
ok('the same pack can be bought again afterwards, and a refused one stays refused on Telegram')

p.close()
supabase.close()
process.exit()
