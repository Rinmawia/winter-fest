/**
 * Who may see and change what in My stall and Admin: the rules Supabase kept in the database, now in shop.ts.
 * Starts its own server with an empty database. Run with `npm run test:shop`.
 */
import assert from 'node:assert/strict'

const PORT = 8800
process.env.HOST = `localhost:${PORT}`
const { TestPlayer } = await import('./client.ts')
const { start } = await import('./start.ts')
const { base, sql, people } = await start(PORT, { TELEGRAM_BOT: 'x', TELEGRAM_CHAT: '7', TELEGRAM_WEBHOOK_SECRET: 'hook' })
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)

const id = (x: string) => `${x.repeat(8)}-0000-4000-8000-000000000000`
const token = (x: string) => x.repeat(32)
sql(`${people([...'abcd'].map((x) => ({ id: id(x), token: token(x), email: `${x}@example.com`, verified: x !== 'd' })))}
INSERT INTO admins VALUES ('${id('c')}');
INSERT INTO session (id, userId, token, expiresAt, createdAt, updatedAt) VALUES ('gone', '${id('a')}', '${token('e')}', '2026-01-02T00:00:00.000Z', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`)
type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
const as = (who: string) => async (method: string, path: string, body?: object | Uint8Array<ArrayBuffer>): Promise<{ status: number; body: Any }> => {
  const r = await fetch(`${base}/api/shop/${path}`, { method, headers: who ? { authorization: `Bearer ${token(who)}` } : {}, body: body instanceof Uint8Array ? body : body && JSON.stringify(body) })
  return { status: r.status, body: await r.json() }
}
const [ann, ben, boss] = [as('a'), as('b'), as('c')]

for (const who of ['', 'd', 'e', 'f']) assert.equal((await as(who)('GET', 'mine')).status, 401, who)
ok('guests, unconfirmed emails and old sessions get nothing')

let r = await ann('POST', 'businesses', { name: 'Momo Hut', contact_name: 'Ann', address: 'Secret lane', status: 'approved', stall: 3, note: 'mine', owner: id('b'), id: 'x' })
const biz = r.body
assert.deepEqual([r.status, biz.owner, biz.status, biz.stall, biz.note, biz.color], [200, id('a'), 'pending', null, '', '#e5383b'])
r = await ann('POST', `businesses/${biz.id}`, { tagline: 'Hot', status: 'approved', stall: 3, owner: id('b') })
assert.deepEqual([r.body.tagline, r.body.owner, r.body.status, r.body.stall], ['Hot', id('a'), 'pending', null])
assert.equal((await ann('GET', 'mine')).body.businesses.length, 1)
ok('an owner fills in a profile, but not who owns it, its status or its stall')

assert.equal((await ben('POST', `businesses/${biz.id}`, { name: 'Taken over' })).status, 404)
assert.equal((await boss('POST', `businesses/${biz.id}`, { name: 'Taken over' })).status, 404)
assert.deepEqual((await ben('GET', 'mine')).body, { businesses: [], admin: false, lost: {} })
assert.equal((await ben('POST', 'products', { business: biz.id, name: 'Junk' })).status, 404)
assert.equal((await ben('GET', `products?business=${biz.id}`)).body.length, 0)
ok('nobody else sees or changes it')

for (const bad of [{ name: 'x' }, { name: 'y'.repeat(41) }, { color: 'red' }, { website: 'javascript:alert(1)' }, { phone: 'call me' }, { instagram: 'a b' }, { about: 'z'.repeat(601) }, { category: 'A1' }, { logo_path: `${id('b')}/x.jpg` }, { logo_path: '../x' }, { name: null }, { tagline: 5 }]) {
  assert.equal((await ann('POST', `businesses/${biz.id}`, bad)).status, 400, JSON.stringify(bad))
}
const product = (await ann('POST', 'products', { business: biz.id, name: 'Pork momo', price_paise: 12000, cta_kind: 'call', cta_label: 'Call', cta_url: '+91 98765 43210' })).body
assert.deepEqual([product.available, product.price_paise], [true, 12000])
for (const bad of [{ price_paise: -1 }, { price_paise: 1.5 }, { price_paise: '5' }, { available: 1 }, { cta_kind: 'sms' }, { name: ' ' }, { image_path: `${id('b')}/x.jpg` }]) assert.equal((await ann('POST', `products/${product.id}`, bad)).status, 400, JSON.stringify(bad))
ok('what does not fit is refused')

const hidden = (await ann('POST', 'products', { business: biz.id, name: 'Secret dish', available: false })).body
assert.equal((await ben('POST', `products/${product.id}`, { name: 'Junk' })).status, 404)
assert.equal((await ben('DELETE', `products/${product.id}`)).status, 404)
assert.equal((await ann('POST', `products/${product.id}`, { about: 'Ten pieces', business: 'x' })).body.about, 'Ten pieces')
ok('products belong to the owner of the business')

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
assert.equal((await ann('POST', 'pictures', new TextEncoder().encode('<svg onload=alert(1)>'))).status, 400)
assert.equal((await ann('POST', 'pictures', new Uint8Array(1024 * 1024 + 1).fill(0xff))).status, 413)
const path = (await ann('POST', 'pictures', jpeg)).body.path as string
assert.ok(path.startsWith(`${id('a')}/`))
const copy = (await ann('POST', 'copies', { path })).body.path as string
assert.notEqual(copy, path)
assert.equal((await ben('POST', 'copies', { path })).status, 403)
assert.equal((await ben('DELETE', `pictures?path=${path}`)).status, 403)
const shown = await fetch(`${base}/api/pic/${path}`)
assert.deepEqual([shown.status, shown.headers.get('content-type'), shown.headers.get('x-content-type-options'), new Uint8Array(await shown.arrayBuffer())], [200, 'image/jpeg', 'nosniff', jpeg])
assert.equal((await fetch(`${base}/api/pic/${path}`)).status, 200)
assert.equal((await fetch(`${base}/api/pic/${id('a')}/nothing.jpg`)).status, 404)
assert.equal((await ann('POST', `businesses/${biz.id}`, { logo_path: path })).body.logo_path, path)
assert.equal((await ann('DELETE', `pictures?path=${copy}`)).status, 200)
assert.equal((await fetch(`${base}/api/pic/${copy}`)).status, 404)
ok('pictures are JPEG, up to 1 MB, open to look at, and changed by their owner only')

const lost = async (who = ann) => (await who('GET', 'mine')).body.lost
assert.deepEqual(await lost(), {})
// Named in the database, but never brought along. Ben's names one of Ann's, which does not count as his
const bens = (await ben('POST', 'businesses', { name: 'Ben Bakes' })).body
sql(`UPDATE businesses SET logo_path = '${id('a')}/0000000000000000.jpg' WHERE id = '${biz.id}'; UPDATE products SET image_path = '${id('a')}/1111111111111111.jpg' WHERE business = '${biz.id}'; UPDATE businesses SET logo_path = '${path}' WHERE id = '${bens.id}'`)
assert.deepEqual([await lost(), await lost(ben)], [{ [biz.id]: { logo: true, photos: 2 } }, { [bens.id]: { logo: true, photos: 0 } }])
assert.equal((await ann('DELETE', `pictures?path=${id('a')}/0000000000000000.jpg`)).status, 200)
await ann('POST', `businesses/${biz.id}`, { logo_path: path })
assert.deepEqual(await lost(), { [biz.id]: { logo: false, photos: 2 } })
for (const p of [product, hidden]) await ann('POST', `products/${p.id}`, { image_path: (await ann('POST', 'pictures', jpeg)).body.path })
assert.deepEqual(await lost(), {})
sql(`DELETE FROM businesses WHERE id = '${bens.id}'; UPDATE products SET image_path = NULL`)
assert.deepEqual([await lost(), await lost(ben)], [{}, {}])
ok('owners hear which pictures did not come along, until they are uploaded again')

for (const [who, code] of [[ann, 403], [ben, 403], [as(''), 401]] as const) {
  assert.equal((await who('GET', 'all')).status, code)
  assert.equal((await who('POST', `review/${biz.id}`, { status: 'approved', stall: 3, note: '' })).status, code)
}
const v = new TestPlayer('Visitor', [0, 0, 40, 0, 0])
await v.ready
assert.equal(v.welcome.stalls.length, 0)
const all = (await boss('GET', 'all')).body
assert.deepEqual([all.length, all[0].address, all[0].products.length], [1, 'Secret lane', 2])
for (const [stall, code] of [[30, 409], [57, 409], [3, 200]]) assert.equal((await boss('POST', `review/${biz.id}`, { status: 'approved', stall, note: 'Welcome' })).status, code, String(stall))
const other = (await ben('POST', 'businesses', { name: 'Puan Corner' })).body
r = await boss('POST', `review/${other.id}`, { status: 'approved', stall: 3, note: '' })
assert.deepEqual([r.status, r.body.error], [409, 'Stall 3 is already taken.'])
ok('only admins see everything and give out stalls, one business to a stall')

await fetch(`${base}/parties/festival/main`, { method: 'POST', headers: { authorization: `Bearer ${token('c')}` }, body: JSON.stringify({ action: 'refreshStalls' }) }).then((x) => assert.equal(x.status, 200))
assert.equal((await fetch(`${base}/parties/festival/main`, { headers: { authorization: `Bearer ${token('a')}` } })).status, 401)
const [stall] = (await v.wait('stalls')).stalls
assert.deepEqual([stall.n, stall.name, stall.logo, stall.products.map((x) => x.name)], [2, 'Momo Hut', `/api/pic/${path}`, ['Pork momo']])
assert.ok(!/Secret|Ann|Welcome|aaaaaaaa-0000-4000-8000-000000000000"/.test(JSON.stringify(stall)))
assert.ok(hidden.id)
ok('players see approved stalls, without hidden products, the contact person, the address or the note')

/** Presses a button under a Telegram alert, as Telegram's webhook would. */
const press = async (data: string) => assert.equal((await fetch(`${base}/api/telegram`, { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': 'hook', 'content-type': 'application/json' }, body: JSON.stringify({ callback_query: { id: '1', data, from: { id: 7 }, message: { chat: { id: 7 }, message_id: 1, text: 'x' } } }) })).status, 200)
const now = () => sql<{ status: string; stall: number | null }>(`SELECT status, stall FROM businesses WHERE id = '${other.id}'`)[0]
await press(`wf:business:approve:${other.id}:3`)
assert.deepEqual(now(), { status: 'pending', stall: null })
await press(`wf:business:approve:${other.id}:31`)
assert.deepEqual(now(), { status: 'approved', stall: 31 })
await press(`wf:business:reject:${other.id}`)
assert.deepEqual(now(), { status: 'approved', stall: 31 })
assert.deepEqual(sql(`SELECT new_status, stall, reviewer_telegram_id AS by FROM telegram_business_reviews`), [{ new_status: 'approved', stall: 31, by: 7 }])
ok('Telegram buttons give out free stalls once, and it is written down')

const cafe = (await ben('POST', 'businesses', { name: 'Tea House' })).body
const owner = new TestPlayer('Ben', [0, 0, 40, 0, 0], undefined, { auth: token('b') })
await owner.ready
await fetch(`${base}/parties/festival/main`, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify({ action: 'coins', id: owner.welcome.wallet, amount: 50_000 }) })
const rich = (await owner.wait('coins', (m) => m.coins >= 50_000)).coins
owner.send({ t: 'biz', do: 'request', slot: 40, biz: cafe.id })
await owner.wait('coins', (m) => m.coins < rich)
await press(`wf:business:reject:${cafe.id}`)
await owner.wait('coins', (m) => m.coins === rich)
assert.equal(sql(`SELECT 1 FROM businesses WHERE id = '${cafe.id}' AND status = 'rejected' AND stall IS NULL`).length, 1)
owner.close()
ok('rejecting on Telegram gives the stall fee back')

const many = await Promise.all(Array.from({ length: 45 }, (_, i) => ben('POST', 'products', { business: other.id, name: `Thing ${i}` })))
assert.equal(many.filter((x) => x.status === 200).length, 40)
assert.equal((await ann('DELETE', `products/${product.id}`)).status, 200)
assert.equal((await ann('GET', `products?business=${biz.id}`)).body.length, 1)
ok('a business lists up to 40 products, also when they are added all at once')

v.close()
console.log('\nall good')
process.exit(0)
