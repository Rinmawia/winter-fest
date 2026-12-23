/** Checks the business, ads, stats and charity parts of the server. Needs `npm run dev` running. */
import assert from 'node:assert/strict'
import { PLOTS, RN_FEE_MAX, RN_STORES, SOCIAL_REWARD, donationCoins, stallFee } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const admin = async (body?: object) => (await fetch(`http://${HOST}/parties/festival/main`, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer dev' }, body: body && JSON.stringify(body) })).json() as Promise<Record<string, unknown>>

const a = new TestPlayer('Ada', [0, 0, 40, 0, 0])
await a.ready
const biz = a.welcome.biz!
assert.ok(biz.donation && Array.isArray(biz.ads) && biz.stats && biz.stats.online >= 1)
ok('the welcome carries ads, stats and the charity booth')

a.send({ t: 'biz', do: 'social', kind: 'share' })
assert.match((await a.wait('notice')).text, /Create an ID/)
a.send({ t: 'biz', do: 'request', slot: 12 })
assert.match((await a.wait('notice')).text, /business ID/)
ok('guests get no social coins and cannot rent a stall')

assert.equal((await admin({ action: 'discord', text: 'https://evil.example/x' })).ok, false)
assert.equal((await admin({ action: 'discord', text: 'https://discord.gg/winterfest' })).ok, true)
assert.equal((await a.wait('biz', (m) => m.discord !== undefined)).discord, 'https://discord.gg/winterfest')
ok('only Discord invites go on the banner, and everyone gets the new one')

assert.equal((await admin({ action: 'donation', donation: { raised: 1200, donors: 7, goal: 5000, upi: 'not a upi' } })).ok, false)
assert.equal((await admin({ action: 'donation', donation: { raised: 1200, donors: 7, goal: 5000 } })).ok, true)
const d = (await a.wait('biz', (m) => !!m.donation)).donation!
assert.deepEqual([d.raised, d.donors, d.goal], [1200, 7, 5000])
ok('admins update the charity totals')

const tiny = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q=='
await admin({ action: 'coins', id: a.welcome.wallet, amount: 1000 })
a.send({ t: 'super', text: 'hello sky', tier: 'blaze' })
assert.match((await a.wait('notice', (m) => /picture/.test(m.text))).text, /picture/)
a.send({ t: 'super', text: 'hello sky', tier: 'blaze', img: tiny })
const sc = (await a.wait('super')).sc
assert.equal(sc.img, tiny)
a.send({ t: 'super', text: 'just words', tier: 'spark', img: tiny })
assert.equal((await a.wait('super', (m) => m.sc.text === 'just words')).sc.img, undefined)
// Super chats are limited to three in a row, so wait for the next one
await wait(5200)
a.send({ t: 'super', text: 'say it out loud', tier: 'aurora' })
assert.equal((await a.wait('super', (m) => m.sc.text === 'say it out loud')).sc.img, undefined)
ok('picture super chats need a picture, voice ones may skip it, and text ones drop it')

const o = await admin() as { biz?: { stats: { online: number }; donation: { raised: number } } }
assert.equal(o.biz?.donation.raised, 1200)
assert.ok((o.biz?.stats.online ?? 0) >= 1)
assert.equal((await admin({ action: 'removeAd', id: 999999 })).ok, false)
assert.equal((await admin({ action: 'stallFee', id: 'nobody', on: false })).ok, false)
ok('the admin overview has the fest numbers')

a.send({ t: 'biz', do: 'admin', token: 'wrong' })
a.send({ t: 'biz', do: 'admin', token: 'dev' })
const counts = await a.wait('adminAlert')
assert.equal(typeof counts.topups, 'number')
assert.equal(typeof counts.stalls, 'number')
ok('admins playing the game get the waiting top-ups and stall requests on their phone')

a.send({ t: 'biz', do: 'donate', rupees: 200, ref: 'UTR123456' })
assert.match((await a.wait('notice', (m) => /ID/.test(m.text))).text, /Create an ID/)
// Needs a signed-in player: with the mock Supabase in scripts/mock-supabase.mjs, the token tok-owner works
const g = new TestPlayer('Giver', [0, 0, 40, 0, 0], undefined, { auth: 'tok-owner' })
await g.ready
if (g.welcome.account) {
  const ref = `UTR${Date.now()}`
  g.send({ t: 'biz', do: 'donate', rupees: 200, ref })
  assert.match((await g.wait('notice', (m) => /Thank you/.test(m.text))).text, /₹200/)
  const mine = (await g.wait('biz', (m) => !!m.donations?.length)).donations!
  assert.equal(mine[0].status, 'waiting')
  const gifts = ((await admin()) as { biz: { gifts: { id: string; ref: string }[] } }).biz.gifts
  const id = gifts.find((x) => x.ref === ref)!.id
  const raised = ((await admin()) as { biz: { donation: { raised: number } } }).biz.donation.raised
  const coins = g.welcome.coins
  assert.equal((await admin({ action: 'donate', id, on: true })).ok, true)
  assert.match((await g.wait('announce', (m) => /donated ₹200 to keep tlangmi.co running/.test(m.text))).text, /Giver|Owner/)
  assert.equal((await g.wait('coins', (m) => m.coins > coins)).coins, coins + donationCoins(200))
  assert.equal((await g.wait('biz', (m) => !!m.donation)).donation!.raised, raised + 200)
  assert.equal((await admin({ action: 'donate', id, on: true })).ok, false)
  ok('an approved charity gift is announced, counted on the booth and pays coins once')
  // An anonymous gift is announced without the name, and admins still see who gave in the donor list
  const ref2 = `UTR${Date.now()}A`
  g.send({ t: 'biz', do: 'donate', rupees: 150, ref: ref2, anon: true })
  await g.wait('biz', (m) => !!m.donations?.some((x) => x.anon && x.status === 'waiting'))
  const all = ((await admin()) as { biz: { gifts: { id: string; ref: string; anon: number }[] } }).biz.gifts
  const id2 = all.find((x) => x.ref === ref2)!
  assert.equal(id2.anon, 1)
  assert.equal((await admin({ action: 'donate', id: id2.id, on: true })).ok, true)
  assert.equal((await g.wait('announce', (m) => /donated ₹150 to keep/.test(m.text))).text, 'Someone donated ₹150 to keep tlangmi.co running. Thank you!')
  const donors = ((await admin()) as { biz: { donors: { name: string; rupees: number; gifts: number; anon: number }[] } }).biz.donors
  assert.ok(donors.some((d) => d.rupees >= 350 && d.anon >= 1 && d.gifts >= 2))
  ok('an anonymous gift is announced without a name, and the donor list still shows who gave')
} else console.log('skip: no Supabase login here, charity gifts need an ID')
if (g.welcome.account) {
  // Each banner pays once: a second claim, or a claim on a later run, adds nothing
  const had = g.welcome.biz!.claimed.includes('instagram')
  g.log.length = 0
  g.send({ t: 'biz', do: 'social', kind: 'instagram' })
  assert.ok((await g.wait('biz', (m) => !!m.claimed)).claimed!.includes('instagram'))
  assert.equal(g.log.some((m) => m.t === 'notice' && m.text === `${SOCIAL_REWARD} coins added. Thank you!`), !had)
  g.log.length = 0
  g.send({ t: 'biz', do: 'social', kind: 'instagram' })
  await g.wait('biz', (m) => !!m.claimed)
  assert.ok(!g.log.some((m) => m.t === 'notice' && /coins added/.test(m.text)))
  ok(`following on Instagram pays ${SOCIAL_REWARD} coins once`)
}
{
  // A fresh ID on the same browser cannot collect the same banner again
  const token = crypto.randomUUID()
  const one = new TestPlayer('Sharer', [0, 0, 40, 0, 0], token, { auth: 'tok-owner' })
  await one.ready
  if (one.welcome.account) {
    one.send({ t: 'biz', do: 'social', kind: 'share' })
    await one.wait('biz', (m) => !!m.claimed?.includes('share'))
    one.ws.close()
    const two = new TestPlayer('Sharer two', [0, 0, 40, 0, 0], token, { auth: 'tok-new' })
    await two.ready
    if (!two.welcome.biz!.claimed.includes('share')) {
      two.send({ t: 'biz', do: 'social', kind: 'share' })
      assert.match((await two.wait('notice', (m) => /coins added|already collected/.test(m.text))).text, /already collected on this device/)
      ok('a second ID on the same browser cannot collect a banner again')
    } else console.log('skip: tok-new already has the share reward from an earlier run')
    two.ws.close()
  }
}
// One account, two businesses at stalls 5 and 9 (see mock-supabase.mjs): each has its own stall, decorations and ads
g.ws.close()
const own = new TestPlayer('Owner', [0, 0, 40, 0, 0], undefined, { auth: 'tok-owner' })
await own.ready
if (own.welcome.account) {
  const B1 = '00000000-0000-4000-8000-0000000000b1'
  const B2 = '00000000-0000-4000-8000-0000000000b2'
  own.send({ t: 'biz', do: 'mine', biz: B2 })
  assert.equal((await own.wait('biz', (m) => m.mine?.biz === B2)).mine!.stall, 9)
  own.send({ t: 'biz', do: 'mine', biz: B1 })
  assert.equal((await own.wait('biz', (m) => m.mine?.biz === B1)).mine!.stall, 5)
  own.send({ t: 'biz', do: 'request', slot: 9, biz: '00000000-0000-4000-8000-0000000000b3' })
  assert.match((await own.wait('notice', (m) => /taken/.test(m.text))).text, /Stall 9 is taken/)
  own.send({ t: 'biz', do: 'request', slot: 12, biz: B1 })
  assert.match((await own.wait('notice', (m) => /already has a stall/.test(m.text))).text, /already has a stall/)
  await admin({ action: 'coins', id: own.welcome.wallet, amount: 8000 })
  await own.wait('coins', (m) => m.coins >= 8000)
  own.send({ t: 'biz', do: 'decor', id: 'lights', biz: B2 })
  const lit = (await own.wait('biz', (m) => !!m.decor?.[8]?.includes('lights'))).decor!
  assert.ok(!lit[4]?.includes('lights'), 'stall 5 stays as it was')
  own.send({ t: 'biz', do: 'ad', tier: 'pro', text: 'Shawls tonight', biz: B2 })
  const ads = (await own.wait('biz', (m) => !!m.ads?.some((x) => x.text === 'Shawls tonight'))).ads!
  assert.equal(ads.find((x) => x.text === 'Shawls tonight')!.n, 8)
  ok('one account runs two stalls, each with its own decorations and ads')
  const note = await own.wait('notice', (m) => /Stall 9 ad on/.test(m.text), 45_000)
  assert.match(note.text, /shown 1×/)
  assert.equal(note.quiet, true)
  ok(`stall owners hear each time their ad comes on: "${note.text}"`)
}
own.ws.close()

const nb = new TestPlayer('Newbiz', [0, 0, 40, 0, 0], undefined, { auth: 'tok-new' })
await nb.ready
if (nb.welcome.account) {
  const [near, far] = [stallFee(15), stallFee(25)]
  assert.ok(near > far, `fees ${near} ${far}`)
  await admin({ action: 'coins', id: nb.welcome.wallet, amount: near + 1000 })
  const start = (await nb.wait('coins', (m) => m.coins >= near + 1000)).coins
  nb.send({ t: 'biz', do: 'request', slot: 15 })
  assert.equal((await nb.wait('coins', (m) => m.coins === start - near)).coins, start - near)
  nb.send({ t: 'biz', do: 'request', slot: 25 })
  assert.equal((await nb.wait('coins', (m) => m.coins === start - far)).coins, start - far)
  // Plot 30 is the cafe: nothing is paid. Then a store in Ramhlun North, by its number after the stalls
  nb.send({ t: 'biz', do: 'request', slot: 30 })
  const store = PLOTS.length - RN_STORES.length + 9
  assert.ok(stallFee(store) === RN_FEE_MAX)
  await admin({ action: 'coins', id: nb.welcome.wallet, amount: RN_FEE_MAX })
  nb.send({ t: 'biz', do: 'request', slot: store })
  assert.match((await nb.wait('notice', (m) => /instead/.test(m.text) && /store/.test(m.text))).text, /store 9 in Ramhlun North/)
  nb.send({ t: 'biz', do: 'request', slot: 25 })
  await nb.wait('notice', (m) => /stall 25 instead/.test(m.text))
  await admin({ action: 'coins', id: nb.welcome.wallet, amount: -RN_FEE_MAX })
  assert.equal((await admin({ action: 'stallFee', id: 'u-new', on: false })).ok, true)
  assert.equal((await nb.wait('coins', (m) => m.coins === start)).coins, start)
  ok('stalls cost more near the entrance, moving a request settles the difference, and a refusal pays it all back')
} else console.log('skip: no Supabase login here, stall fees need an ID')
nb.ws.close()

a.ws.close()
await wait(100)
console.log('all good')
process.exit(0)
