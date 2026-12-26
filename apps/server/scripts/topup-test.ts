/**
 * Top-ups settled from Telegram and from the admin page.
 * Starts its own server with an empty database. Run with `npm run test:topups`.
 */
import assert from 'node:assert/strict'

const PORT = 8796
process.env.HOST = `localhost:${PORT}`
const { TestPlayer } = await import('./client.ts')
const { start, wait } = await import('./start.ts')

const { base, sql, people } = await start(PORT, { UPI_ID: 'test@upi', TELEGRAM_BOT: 'x', TELEGRAM_CHAT: '7', TELEGRAM_WEBHOOK_SECRET: 'hook' })
sql(people([{ id: 'id-ada', token: 'ada', email: 'ada@example.com' }]))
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
const had = p.welcome.coins

p.send({ t: 'topup', pack: 'c100' })
p.send({ t: 'topup', pack: 'c100' })
assert.match((await p.wait('notice')).text, /already have this top-up/)
const [first, ...more] = await listed()
assert.deepEqual([/^WF\w{6}$/.test(first), more], [true, []])
ok('asking twice for one pack keeps one code')

p.log = p.log.filter((m) => m.t !== 'adminAlert' && m.t !== 'coins')
await press(`wf:topup:approve:${first}`)
assert.equal((await p.wait('coins')).coins, had + 100)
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
process.exit()
