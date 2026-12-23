/** Checks the main sponsor: the admin action, what players get, and the logo's address. Needs `npm run dev` running. */
import assert from 'node:assert/strict'
import { SPONSOR_LOGO_MAX, sponsorLogo } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const admin = async (sponsor: unknown, key = 'dev') => { const r = await fetch(`http://${HOST}/parties/festival/main`, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ action: 'sponsor', sponsor }) }); return { status: r.status, ok: r.ok && ((await r.json()) as { ok: boolean }).ok } }
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

await admin(null)
const a = new TestPlayer('Ada', [0, 0, 40, 0, 0])
await a.ready
assert.equal(a.welcome.biz!.sponsor, null)
ok('without a sponsor the welcome says so')

assert.equal((await admin({ name: 'X', dark: false }, 'wrong')).status, 401)
assert.equal((await admin({ name: ' ', dark: false })).ok, false)
assert.equal((await admin({ name: 'X', dark: false, logo: 'data:image/svg+xml;base64,PHN2Zz4=' })).ok, false)
assert.equal((await admin({ name: 'X', dark: false, logo: `data:image/png;base64,${'A'.repeat(SPONSOR_LOGO_MAX)}` })).ok, false)
ok('only admins, only with a name, and only small PNG or WebP logos')

assert.equal((await admin({ name: 'Zo Coffee', dark: true, logo: png })).ok, true)
const s = (await a.wait('biz', (m) => !!m.sponsor)).sponsor!
assert.deepEqual([s.name, s.dark], ['Zo Coffee', true])
const r = await fetch(`http://${HOST}${sponsorLogo(s)}`)
assert.equal(r.headers.get('content-type'), 'image/png')
assert.equal(Buffer.from(await r.arrayBuffer()).toString('base64'), png.split(',')[1])
assert.equal((await fetch(`http://${HOST}/api/sponsor?v=${s.logo + 1}`)).status, 404)
ok('everyone gets the sponsor, and the logo comes as a picture')

assert.equal((await admin({ name: 'Zo Coffee House', dark: false })).ok, true)
assert.equal((await a.wait('biz', (m) => m.sponsor?.name === 'Zo Coffee House')).sponsor!.logo, s.logo)
assert.equal((await admin({ name: 'Zo Coffee House', dark: false, logo: null })).ok, true)
assert.equal((await a.wait('biz', (m) => m.sponsor?.logo === 0)).sponsor!.logo, 0)
assert.equal((await fetch(`http://${HOST}${sponsorLogo(s)}`)).status, 404)
ok('a new name keeps the logo, and the logo can be taken off')

assert.equal((await admin(null)).ok, true)
assert.equal((await a.wait('biz', (m) => m.sponsor === null)).sponsor, null)
ok('taking the sponsor down reaches everyone')
process.exit(0)
