/**
 * Signing up, confirming, signing in, new passwords, and people who come over from Supabase, against stand-ins
 * for Brevo and Supabase. Starts its own server with an empty database. Run with `npm run test:login`.
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

const PORT = 8798
const API = 8799
process.env.HOST = `localhost:${PORT}`
const { TestPlayer } = await import('./client.ts')
const { start } = await import('./start.ts')

interface Sent { to: { email: string }[]; subject: string; textContent: string; key: string }
const mails: Sent[] = []
let brevoDown = false
/** Supabase logins by refresh token. Each works once. */
const old = new Map<string, string>()
let supabaseDown = false
createServer(async (req, res) => {
  let raw = ''
  for await (const c of req) raw += c
  const out = (code: number, v: object) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(v))
  if (req.url === '/v3/smtp/email') {
    if (brevoDown) return out(402, { message: 'no credits left' })
    mails.push({ ...JSON.parse(raw), key: req.headers['api-key'] })
    return out(201, { messageId: 'x' })
  }
  if (supabaseDown) return out(503, {})
  const { refresh_token } = JSON.parse(raw)
  const id = old.get(refresh_token)
  old.delete(refresh_token)
  out(id ? 200 : 400, id ? { user: { id } } : { code: 'refresh_token_not_found' })
}).listen(API)

const { base, sql, people } = await start(PORT, { BREVO_KEY: 'brevo', BREVO_API: `http://127.0.0.1:${API}`, SUPABASE_URL: `http://127.0.0.1:${API}` })
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)

/** A browser: keeps its cookies, and says where it comes from. */
class Browser {
  jar = new Map<string, string>()
  origin = base
  async go(path: string, body?: object) {
    const r = await fetch(path.startsWith('http') ? path : `${base}/api/auth${path}`, {
      method: body ? 'POST' : 'GET', redirect: 'manual', body: body && JSON.stringify(body),
      headers: { ...(body && { 'content-type': 'application/json', origin: this.origin }), cookie: [...this.jar].map((c) => c.join('=')).join('; ') },
    })
    for (const c of r.headers.getSetCookie()) {
      const [k, v] = c.split(';')[0].split(/=(.*)/)
      if (v) this.jar.set(k, v); else this.jar.delete(k)
    }
    const text = await r.text()
    return { status: r.status, to: r.headers.get('location') ?? '', cookies: r.headers.getSetCookie(), body: text.startsWith('{') || text === 'null' ? JSON.parse(text) : text }
  }
  session = async () => (await this.go('/get-session')).body as { session: { token: string }; user: { id: string; email: string } } | null
  signIn = (email: string, password: string) => this.go('/sign-in/email', { email, password, callbackURL: '/?confirmed' })
  signUp = (email: string, password: string, claim?: string) => this.go('/sign-up/email', { email, password, name: '', callbackURL: '/?confirmed', claim })
}
const link = (m: Sent) => m.textContent.match(/http\S+/)![0]
/** As if a minute went by for the emails. */
const later = () => sql('DELETE FROM mails')

const ada = new Browser()
const claim = 'c'.repeat(24)
let r = await ada.signUp('Ada@Example.com', 'first password', claim)
assert.equal(r.status, 200)
assert.deepEqual([mails.length, mails[0].to[0].email, mails[0].subject, mails[0].key, await ada.session()], [1, 'ada@example.com', 'Confirm your email', 'brevo', null])
r = await ada.signIn('ada@example.com', 'first password')
assert.deepEqual([r.status, r.body.code, mails.length], [403, 'EMAIL_NOT_VERIFIED', 1])
ok('a new ID gets one email and cannot sign in before it is confirmed')

// Within the minute, so the second email is held back and the first link has to do
await ada.signUp('ada@example.com', 'second password', claim)
assert.equal(mails.length, 1)
const good = new URL(link(mails[0]))
const [head, payload, sign] = good.searchParams.get('token')!.split('.')
for (const bad of [`${head}.${payload}.${sign[0] === 'A' ? 'B' : 'A'}${sign.slice(1)}`, 'nonsense']) {
  const forged = new URL(good)
  forged.searchParams.set('token', bad)
  assert.match((await ada.go(forged.href)).to, /\?confirmed&error=/)
}
assert.equal(await ada.session(), null)
r = await ada.go(good.href)
assert.equal(r.to, '/?confirmed')
assert.ok(r.cookies.some((c) => /HttpOnly/i.test(c) && /SameSite=Lax/i.test(c)))
const me = (await ada.session())!
assert.equal(me.user.email, 'ada@example.com')
assert.match(me.user.id, /^[0-9a-f-]{36}$/)
assert.match(me.session.token, /^[A-Za-z0-9]{32}$/)
assert.notEqual((await new Browser().signIn('ada@example.com', 'first password')).status, 200)
assert.equal((await new Browser().signIn('ADA@example.com', 'second password')).status, 200)
assert.equal((await new Browser().go(good.href)).to, '/?confirmed')
ok('signing up again before confirming starts over, and the link signs you in')

later()
const twice = new Browser()
await twice.signUp('twice@example.com', 'first password')
later()
await twice.signUp('twice@example.com', 'second password')
assert.equal(mails.length, 3)
assert.equal((await twice.go(link(mails[1]))).to, '/?confirmed')
assert.equal((await twice.session())!.user.email, 'twice@example.com')
assert.equal((await new Browser().go(link(mails[2]))).to, '/?confirmed')
assert.notEqual((await new Browser().signIn('twice@example.com', 'first password')).status, 200)
assert.equal((await new Browser().signIn('twice@example.com', 'second password')).status, 200)
mails.length = 2
ok('with two emails, the link in either one works')

const p = new TestPlayer('Ada', [0, 0, 40, 0, 0], 'a'.repeat(32), { auth: me.session.token })
await p.ready
assert.deepEqual(p.welcome.account, { id: me.user.id, email: 'ada@example.com' })
p.close()
ok('the game knows who the session belongs to')

later()
const thief = new Browser()
r = await thief.signUp('ada@example.com', 'thief password')
assert.deepEqual([r.status, mails.length], [200, 2])
assert.notEqual(r.body.user.id, me.user.id)
assert.notEqual((await thief.signIn('ada@example.com', 'thief password')).status, 200)
r = await thief.signIn('ada@example.com', 'wrong password')
const nobody = await thief.signIn('nobody@example.com', 'wrong password')
assert.deepEqual([r.status, r.body], [nobody.status, nobody.body])
ok('a taken address looks like any other, and its password stays')

assert.equal((await ada.go('/request-password-reset', { email: 'nobody@example.com', redirectTo: '/' })).status, 200)
assert.equal(mails.length, 2)
await ada.go('/request-password-reset', { email: 'ada@example.com', redirectTo: '/?open=shop' })
const reset = new URL(link(mails[2]))
assert.deepEqual([reset.origin, reset.pathname, reset.searchParams.get('open')], [base, '/', 'shop'])
const token = reset.searchParams.get('reset')!
assert.equal((await thief.go('/request-password-reset', { email: 'ada@example.com', redirectTo: 'https://evil.example/' })).status, 403)
assert.equal((await thief.go('/reset-password', { token, newPassword: 'short' })).status, 400)
assert.equal((await thief.go('/reset-password', { token, newPassword: 'third password' })).status, 200)
assert.equal((await thief.go('/reset-password', { token, newPassword: 'fourth password' })).status, 400)
assert.equal(await ada.session(), null)
assert.notEqual((await ada.signIn('ada@example.com', 'second password')).status, 200)
assert.equal((await ada.signIn('ada@example.com', 'third password')).status, 200)
ok('a reset link works once, only leads back here, and signs everyone else out')

// Made by Supabase's kind of bcrypt (Postgres crypt() with gen_salt('bf', 10)), for the password below
const HASH = '$2a$10$gVuopCOjBzXRsIxFW/wYCuTf81et8UWkwIRC2QN0ylE00.Eg0ALYa'
const WORD = 'Krismas chibai 2026'
const [a, b, c] = ['a', 'b', 'c'].map((x) => `${x.repeat(8)}-0000-4000-8000-000000000000`)
sql(people([{ id: a, token: 'x1', email: 'old-a@example.com' }, { id: b, token: 'x2', email: 'old-b@example.com' }, { id: c, token: 'x3', email: 'old-c@example.com', verified: false }]))
sql(`INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES ('${a}', '${a}', 'credential', '${a}', '${HASH}', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`)
const back = new Browser()
assert.notEqual((await back.signIn('old-a@example.com', `${WORD}x`)).status, 200)
assert.equal((await back.signIn('old-a@example.com', WORD)).status, 200)
assert.equal((await back.session())!.user.id, a)
ok('a password that came over from Supabase still works, for the same ID')

old.set('r-b', b).set('r-c', c).set('r-new', 'dddddddd-0000-4000-8000-000000000000')
const kept = new Browser()
supabaseDown = true
assert.equal((await kept.go('/carry', { refresh: 'r-b' })).status, 503)
supabaseDown = false
assert.equal((await kept.go('/carry', { refresh: 'r-b' })).status, 200)
assert.equal((await kept.session())!.user.id, b)
for (const refresh of ['r-b', 'r-c', 'r-new', 'made up']) assert.equal((await new Browser().go('/carry', { refresh })).status, 401, refresh)
ok('someone still signed in with Supabase stays signed in, and nobody else gets in that way')

r = await kept.go('/sign-out', {})
assert.deepEqual([r.status, await kept.session()], [200, null])
assert.equal(sql(`SELECT 1 FROM session WHERE userId = '${b}' AND token <> 'x2'`).length, 0)
ok('signing out ends the session on the server too')

brevoDown = true
const eve = new Browser()
r = await eve.signUp('eve@example.com', 'eve password')
assert.deepEqual([r.status, /could not be sent/.test(r.body.message)], [502, true])
brevoDown = false
assert.equal((await eve.signUp('eve@example.com', 'eve password')).status, 200)
assert.equal(mails.at(-1)!.to[0].email, 'eve@example.com')
ok('when the email cannot be sent they are told, and can try again at once')

const evil = new Browser()
evil.jar = new Map(ada.jar)
evil.origin = 'https://evil.example'
assert.equal((await evil.go('/sign-out', {})).status, 403)
assert.ok(await ada.session())
for (const path of ['/update-user', '/change-email', '/delete-user', '/change-password', '/send-verification-email', '/revoke-sessions']) assert.equal((await ada.go(path, { email: 'x@example.com', name: 'x', newEmail: 'x@example.com' })).status, 404, path)
assert.equal((await ada.go('/list-sessions')).status, 404)
r = await ada.signUp('boss@example.com', 'boss password')
assert.equal((await ada.go('/sign-up/email', { email: 'boss2@example.com', password: 'boss password', name: '', emailVerified: true, id: b })).body.user?.emailVerified ?? false, false)
assert.equal(sql(`SELECT 1 FROM "user" WHERE email = 'boss2@example.com' AND emailVerified = 1`).length, 0)
ok('other sites, and everything the fest does not use, are shut out')

let blocked = 0
for (let i = 0; i < 40; i++) if ((await thief.signIn('nobody@example.com', 'guess number x')).status === 429) blocked++
assert.ok(blocked > 5, `blocked ${blocked}`)
ok('guessing passwords is slowed down')

console.log('\nall good')
process.exit(0)
