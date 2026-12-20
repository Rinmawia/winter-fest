import {
  AD_MS, AD_TEXT_MAX, AD_TIERS, type Ad, type AdTier, type BizAction, type BizState, type CoinKind, DECOR, DONATION_DEFAULT, type DecorId, type Donation, type DonationClaim, DONATE_MAX, DONATE_MIN, DONATE_OPEN, donationCoins, type FestStats, type ServerMsg,
  SOCIAL_KINDS, SOCIAL_REWARD, type SocialKind, isSocial, stallFee, type StallRequest, cleanAndCensor, discordOk, indiaDay, isDecor, stallOk,
} from '@winter-fest/shared'
import { owners } from './stalls.ts'
import type { TelegramAction } from './notify.ts'

type Sql = <T = Record<string, string | number | boolean | null>>(strings: TemplateStringsArray, ...values: (string | number | boolean | null)[]) => T[]
/** The parts of the hub this needs. */
export interface Host {
  sql: Sql
  kv(k: string): string | null
  put(k: string, v: string | null): void
  book(uid: string, delta: number, kind: CoinKind, ref: string): boolean
  coins(uid: string): number
  all(m: ServerMsg): void
  sendTo(id: string, m: ServerMsg): void
  sendAll(uid: string, m: ServerMsg): void
  notify(text: string, action?: TelegramAction): void
  humans: number
}
export interface Who { id: string; uid: string; account: string | null }

/** How often the stats board is worked out again while people are here. */
const STATS_MS = 15_000
const dayStart = (now: number) => indiaDay(now) * 86_400_000 - 5.5 * 3_600_000

/**
 * Stall requests, ads, decorations, social rewards, the stats board and the charity booth. Lives in
 * the hub, next to the ledger, so every coin goes through the same book.
 */
export class Biz {
  statsAt = 0
  shown = { stats: '', decor: '' }
  constructor(private h: Host) {}

  static tables(sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS stall_requests (sub TEXT PRIMARY KEY, uid TEXT NOT NULL, slot INTEGER NOT NULL, paid INTEGER NOT NULL, ref TEXT NOT NULL, status TEXT NOT NULL, ts INTEGER NOT NULL)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS ads (id INTEGER PRIMARY KEY AUTOINCREMENT, sub TEXT NOT NULL, uid TEXT NOT NULL, tier TEXT NOT NULL, text TEXT NOT NULL, from_ts INTEGER NOT NULL, until INTEGER NOT NULL, status TEXT NOT NULL, ts INTEGER NOT NULL)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS decor (sub TEXT NOT NULL, item TEXT NOT NULL, lit INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (sub, item))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS donations (id TEXT PRIMARY KEY, uid TEXT NOT NULL, name TEXT NOT NULL, rupees INTEGER NOT NULL, ref TEXT NOT NULL, status TEXT NOT NULL, ts INTEGER NOT NULL)`)
    if (!sql.exec(`PRAGMA table_info(donations)`).toArray().some((c) => c.name === 'anon')) sql.exec(`ALTER TABLE donations ADD COLUMN anon INTEGER NOT NULL DEFAULT 0`)
    if (!sql.exec(`PRAGMA table_info(supers)`).toArray().some((c) => c.name === 'img')) sql.exec(`ALTER TABLE supers ADD COLUMN img TEXT`)
  }

  stallOf(sub: string | null): number | null {
    if (!sub) return null
    for (const [n, s] of owners) if (s === sub) return n
    return null
  }
  subAt = (n: number) => owners.get(n) ?? null

  ads(): Ad[] {
    const now = Date.now()
    const out: Ad[] = []
    for (const a of this.h.sql<{ id: number; sub: string; tier: string; text: string; from_ts: number; until: number }>`SELECT id, sub, tier, text, from_ts, until FROM ads WHERE status = 'on' AND until > ${now} ORDER BY from_ts LIMIT 200`) {
      const n = this.stallOf(a.sub)
      if (n !== null) out.push({ id: a.id, n, tier: a.tier as AdTier, text: a.text, from: a.from_ts, until: a.until })
    }
    return out
  }
  decor(): Record<number, DecorId[]> {
    const out: Record<number, DecorId[]> = {}
    for (const d of this.h.sql<{ sub: string; item: string }>`SELECT sub, item FROM decor WHERE lit = 1`) {
      const n = this.stallOf(d.sub)
      if (n !== null && isDecor(d.item)) (out[n] ??= []).push(d.item)
    }
    return out
  }
  donation(): Donation {
    return { ...DONATION_DEFAULT, ...(JSON.parse(this.h.kv('donation') ?? '{}') as Partial<Donation>) }
  }
  discord = () => this.h.kv('discord') ?? ''
  claimed = (uid: string): SocialKind[] => this.h.sql<{ ref: string }>`SELECT ref FROM ledger WHERE kind = 'social' AND uid = ${uid}`.map((r) => r.ref.split(':')[0] as SocialKind).filter((k) => SOCIAL_KINDS.includes(k))
  request(sub: string): StallRequest | null {
    const r = this.h.sql<{ slot: number; paid: number; status: string; ts: number }>`SELECT slot, paid, status, ts FROM stall_requests WHERE sub = ${sub}`[0]
    return r ? { slot: r.slot, paid: r.paid, status: r.status as StallRequest['status'], ts: r.ts } : null
  }
  mine(sub: string): BizState['mine'] {
    const n = this.stallOf(sub)
    const decor = Object.fromEntries(this.h.sql<{ item: string; lit: number }>`SELECT item, lit FROM decor WHERE sub = ${sub}`.map((d) => [d.item, d.lit === 1]))
    return { stall: n === null ? null : n + 1, request: this.request(sub), decor }
  }

  stats(): FestStats {
    const now = Date.now()
    const day = dayStart(now)
    const n = <T>(rows: T[]) => Number((rows[0] as { n?: number } | undefined)?.n ?? 0)
    let peak = JSON.parse(this.h.kv('peak') ?? '{"day":0,"n":0}') as { day: number; n: number }
    if (peak.day !== indiaDay(now)) peak = { day: indiaDay(now), n: 0 }
    if (this.h.humans > peak.n) {
      peak.n = this.h.humans
      this.h.put('peak', JSON.stringify(peak))
    }
    return {
      online: this.h.humans, peak: peak.n,
      today: n(this.h.sql`SELECT COUNT(*) AS n FROM people WHERE seen >= ${day}`),
      visitors: n(this.h.sql`SELECT COUNT(*) AS n FROM people`),
      accounts: n(this.h.sql`SELECT COUNT(*) AS n FROM accounts`),
      wishes: n(this.h.sql`SELECT COUNT(*) AS n FROM wishes`),
      wishesToday: n(this.h.sql`SELECT COUNT(*) AS n FROM wishes WHERE ts >= ${day}`),
      wishColors: this.h.sql<{ color: string; n: number }>`SELECT color, COUNT(*) AS n FROM wishes GROUP BY color ORDER BY n DESC LIMIT 5`.map((r) => [r.color, r.n]),
      lastWish: this.h.sql<{ text: string }>`SELECT text FROM wishes ORDER BY id DESC LIMIT 1`[0]?.text ?? '',
      snapsToday: n(this.h.sql`SELECT COUNT(*) AS n FROM snaps WHERE ts >= ${day}`),
      supersToday: n(this.h.sql`SELECT COUNT(*) AS n FROM supers WHERE status = 'approved' AND ts >= ${day}`),
      stalls: owners.size,
    }
  }

  /** What a player gets on the way in. */
  welcome(uid: string, sub: string | null): Partial<BizState> {
    return { ads: this.ads(), decor: this.decor(), stats: this.stats(), donation: this.donation(), discord: this.discord(), claimed: this.claimed(uid), donations: this.donations(uid), mine: sub ? this.mine(sub) : null }
  }
  donations = (uid: string): DonationClaim[] => this.h.sql<{ id: string; rupees: number; ref: string; status: string; ts: number; anon: number }>`SELECT id, rupees, ref, status, ts, anon FROM donations WHERE uid = ${uid} ORDER BY ts DESC LIMIT 10`.map((r) => ({ ...r, anon: r.anon === 1 })) as DonationClaim[]

  /** Every tick of the hub. Cheap until the board is due. */
  tick() {
    if (Date.now() - this.statsAt < STATS_MS) return
    this.statsAt = Date.now()
    const stats = this.stats()
    const s = JSON.stringify(stats)
    if (s !== this.shown.stats) {
      this.shown.stats = s
      this.h.all({ t: 'biz', stats })
    }
  }
  /** After the stall list was read again: decorations and ads follow stalls that moved or closed. */
  stallsChanged() {
    const decor = this.decor()
    const ads = this.ads()
    // Ads count too: a stall that just went live brings back the ads its owner bought
    const d = JSON.stringify([decor, ads])
    if (d === this.shown.decor) return
    this.shown.decor = d
    this.h.all({ t: 'biz', decor, ads })
  }

  onMessage(me: Who, m: BizAction) {
    const tell = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const sub = me.account
    if (m.do === 'social') {
      const kind = isSocial(m.kind) ? m.kind : null
      if (!kind) return
      if (!sub) return tell(`Create an ID to collect ${SOCIAL_REWARD} coins.`)
      if (kind === 'discord' && !this.discord()) return
      if (this.h.book(me.uid, SOCIAL_REWARD, 'social', `${kind}:${me.uid}`)) tell(`${SOCIAL_REWARD} coins added. Thank you!`)
      return this.h.sendAll(me.uid, { t: 'biz', claimed: this.claimed(me.uid) })
    }
    if (m.do === 'donate') {
      if (!sub) return tell('Create an ID first, so the coins for your gift have somewhere to go.')
      const rupees = Math.floor(Number(m.rupees))
      if (!Number.isFinite(rupees) || rupees < DONATE_MIN || rupees > DONATE_MAX) return tell(`Enter an amount from ₹${DONATE_MIN} to ₹${DONATE_MAX.toLocaleString('en-IN')}.`)
      const ref = String(m.ref ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 40)
      if (ref.length < 6) return tell('Add the UPI reference (UTR) from your payment app, so we can find your gift.')
      if (this.h.sql`SELECT 1 AS x FROM donations WHERE uid = ${me.uid} AND status = 'waiting'`.length >= DONATE_OPEN) return tell('You already have gifts waiting to be checked. Thank you! We will get to them soon.')
      if (this.h.sql`SELECT 1 AS x FROM donations WHERE ref = ${ref} AND status != 'refused'`.length) return tell('That UPI reference was already sent.')
      const id = `DN${[...crypto.getRandomValues(new Uint8Array(5))].map((b) => b.toString(36).padStart(2, '0').slice(-2)).join('').toUpperCase()}`
      const name = this.h.sql<{ name: string }>`SELECT name FROM people WHERE uid = ${me.uid}`[0]?.name ?? 'Someone'
      const anon = m.anon === true
      this.h.sql`INSERT INTO donations (id, uid, name, rupees, ref, status, ts, anon) VALUES (${id}, ${me.uid}, ${name}, ${rupees}, ${ref}, 'waiting', ${Date.now()}, ${anon ? 1 : 0})`
      tell(`Thank you! We will check your ₹${rupees.toLocaleString('en-IN')} gift and add ${donationCoins(rupees).toLocaleString('en-IN')} coins.`)
      this.h.notify(`Charity gift ${id}: ${name}${anon ? ' (wants to stay anonymous)' : ''} says they gave ₹${rupees} (UPI ref ${ref}). Check the bank app, then approve it in Admin → Coins.`, { kind: 'charity', id })
      return this.h.sendAll(me.uid, { t: 'biz', donations: this.donations(me.uid) })
    }
    if (!sub) return tell('Sign in with your business ID first.')
    const mine = () => this.h.sendAll(me.uid, { t: 'biz', mine: this.mine(sub) })
    if (m.do === 'mine') return mine()
    if (m.do === 'request') {
      if (!stallOk(m.slot)) return
      const holder = this.subAt(m.slot - 1)
      if (holder && holder !== sub) return tell(`Stall ${m.slot} is taken. Pick a free one.`)
      if (this.stallOf(sub) !== null) return tell('You already have a stall. Ask us if you want to move.')
      const old = this.request(sub)
      const fee = stallFee(m.slot)
      if (old?.status === 'paid') {
        // Moving the request settles the difference: pay more for a dearer stall, get some back for a cheaper one
        const diff = fee - old.paid
        const at = Date.now()
        if (diff > 0) {
          if (this.h.coins(me.uid) < diff) return tell(`Stall ${m.slot} is ${fee.toLocaleString('en-IN')} coins, ${diff.toLocaleString('en-IN')} more than you paid. Top up first.`)
          if (!this.h.book(me.uid, -diff, 'stall', `fee:${sub}:${old.ts}:+${at}`)) return
        } else if (diff < 0) this.h.book(me.uid, -diff, 'stallBack', `fee:${sub}:${old.ts}:-${at}`)
        this.h.sql`UPDATE stall_requests SET slot = ${m.slot}, paid = ${fee} WHERE sub = ${sub}`
        tell(`You asked for stall ${m.slot} instead.${diff > 0 ? ` ${diff.toLocaleString('en-IN')} more coins paid.` : diff < 0 ? ` ${(-diff).toLocaleString('en-IN')} coins back.` : ''}`)
        return mine()
      }
      if (this.h.coins(me.uid) < fee) return tell(`Stall ${m.slot} is ${fee.toLocaleString('en-IN')} coins. Top up first.`)
      const now = Date.now()
      const ref = `fee:${sub}:${now}`
      if (!this.h.book(me.uid, -fee, 'stall', ref)) return
      this.h.sql`INSERT INTO stall_requests (sub, uid, slot, paid, ref, status, ts) VALUES (${sub}, ${me.uid}, ${m.slot}, ${fee}, ${ref}, 'paid', ${now})
        ON CONFLICT (sub) DO UPDATE SET uid = excluded.uid, slot = excluded.slot, paid = excluded.paid, ref = excluded.ref, status = 'paid', ts = excluded.ts`
      tell(`Paid. We will look at your request for stall ${m.slot} soon.`)
      const email = this.h.sql<{ email: string | null }>`SELECT email FROM accounts WHERE sub = ${sub}`[0]?.email
      this.h.notify(`Stall request: ${email ?? sub} paid ${fee} coins for stall ${m.slot}. Review it in Admin → Shops.`, { kind: 'stall', owner: sub, slot: m.slot })
      return mine()
    }
    const n = this.stallOf(sub)
    if (n === null) return tell('This opens once your stall is live.')
    if (m.do === 'ad') {
      const tier = AD_TIERS.find((t) => t.id === m.tier)
      if (!tier) return
      const text = cleanAndCensor(String(m.text ?? ''), AD_TEXT_MAX)
      if (this.h.coins(me.uid) < tier.coins) return tell(`A ${tier.label.toLowerCase()} ad is ${tier.coins} coins. Top up first.`)
      const now = Date.now()
      // A second ad of the same kind starts when the one running ends
      const last = this.h.sql<{ until: number }>`SELECT MAX(until) AS until FROM ads WHERE sub = ${sub} AND tier = ${tier.id} AND status = 'on'`[0]?.until ?? 0
      const from = Math.max(now, last)
      const { id } = this.h.sql<{ id: number }>`INSERT INTO ads (sub, uid, tier, text, from_ts, until, status, ts) VALUES (${sub}, ${me.uid}, ${tier.id}, ${text}, ${from}, ${from + AD_MS}, 'on', ${now}) RETURNING id`[0]
      this.h.book(me.uid, -tier.coins, 'ad', String(id))
      tell(from > now ? 'Booked. It starts when your current ad ends.' : 'Your ad is on.')
      return this.h.all({ t: 'biz', ads: this.ads() })
    }
    if (m.do === 'decor') {
      if (!isDecor(m.id)) return
      const has = this.h.sql`SELECT 1 AS x FROM decor WHERE sub = ${sub} AND item = ${m.id}`.length > 0
      if (has) this.h.sql`UPDATE decor SET lit = ${m.on === false ? 0 : 1} WHERE sub = ${sub} AND item = ${m.id}`
      else {
        if (m.on === false) return
        const price = DECOR[m.id].coins
        if (this.h.coins(me.uid) < price) return tell(`${DECOR[m.id].name} is ${price} coins. Top up first.`)
        if (!this.h.book(me.uid, -price, 'decor', `${sub}:${m.id}`)) return
        this.h.sql`INSERT INTO decor (sub, item, lit, ts) VALUES (${sub}, ${m.id}, 1, ${Date.now()})`
      }
      this.shown.decor = ''
      this.stallsChanged()
      return mine()
    }
  }

  /** For the admin page. */
  overview() {
    const reqs = this.h.sql<{ sub: string; uid: string; slot: number; paid: number; status: string; ts: number; name: string | null; email: string | null }>`SELECT r.sub, r.uid, r.slot, r.paid, r.status, r.ts, p.name, a.email FROM stall_requests r LEFT JOIN people p ON p.uid = r.uid LEFT JOIN accounts a ON a.sub = r.sub ORDER BY r.ts DESC LIMIT 200`
    const ads = this.h.sql<{ id: number; sub: string; tier: string; text: string; from_ts: number; until: number }>`SELECT id, sub, tier, text, from_ts, until FROM ads WHERE status = 'on' AND until > ${Date.now()} ORDER BY from_ts LIMIT 200`
    return {
      requests: reqs.map(({ uid: _, ...r }) => r),
      ads: ads.map((a) => { const n = this.stallOf(a.sub); return { id: a.id, tier: a.tier, text: a.text, from: a.from_ts, until: a.until, stall: n === null ? null : n + 1 } }),
      discord: this.discord(), donation: this.donation(), stats: this.stats(),
      gifts: this.h.sql`SELECT id, name, rupees, ref, status, ts, anon FROM donations ORDER BY (status = 'waiting') DESC, ts DESC LIMIT 100`,
      // Everyone whose gift was approved, biggest givers first. Admins see names even for anonymous gifts.
      donors: this.h.sql`SELECT uid, name, SUM(rupees) AS rupees, COUNT(*) AS gifts, SUM(anon) AS anon, MAX(ts) AS ts FROM donations WHERE status = 'done' GROUP BY uid ORDER BY rupees DESC LIMIT 300`,
    }
  }

  /** Admin actions this file owns. Null when it is somebody else's. */
  admin(body: { action?: string; id?: string | number; text?: string; on?: boolean; donation?: Partial<Donation> }): Response | null {
    const done = Response.json({ ok: true })
    const no = (error: string) => Response.json({ ok: false, error }, { status: 400 })
    switch (body.action) {
      case 'stallFee': {
        // id is the owner's account; on: true marks the fee used by an approval, false gives it back
        const sub = String(body.id ?? '')
        const r = this.h.sql<{ uid: string; paid: number; ref: string; status: string }>`SELECT uid, paid, ref, status FROM stall_requests WHERE sub = ${sub}`[0]
        if (!r) return body.on === true ? done : no('this business has not paid a stall fee')
        if (r.status !== 'paid') return (body.on === true && r.status === 'used') || (body.on === false && r.status === 'refunded') ? done : no('that fee is already settled')
        if (body.on === false) this.h.book(r.uid, r.paid, 'stallBack', r.ref)
        this.h.sql`UPDATE stall_requests SET status = ${body.on === false ? 'refunded' : 'used'} WHERE sub = ${sub}`
        this.h.sendAll(r.uid, { t: 'biz', mine: this.mine(sub) })
        this.h.notify('')
        return done
      }
      case 'removeAd': {
        const id = Number(body.id)
        const r = this.h.sql<{ uid: string; tier: string; from_ts: number }>`UPDATE ads SET status = 'off' WHERE id = ${id} AND status = 'on' RETURNING uid, tier, from_ts`[0]
        if (!r) return no('that ad is not running')
        // Back in full if it has not started, otherwise for the hours left
        const paid = this.h.sql<{ delta: number }>`SELECT delta FROM ledger WHERE kind = 'ad' AND ref = ${String(id)}`[0]?.delta ?? 0
        const used = Math.max(0, Math.min(1, (Date.now() - r.from_ts) / AD_MS))
        const back = Math.round(-paid * (1 - used))
        if (back > 0) this.h.book(r.uid, back, 'adBack', String(id))
        this.h.all({ t: 'biz', ads: this.ads() })
        return done
      }
      case 'discord': {
        const url = String(body.text ?? '').trim()
        if (url && !discordOk(url)) return no('use a Discord invite link, such as https://discord.gg/abc123')
        this.h.put('discord', url || null)
        this.h.all({ t: 'biz', discord: url })
        return done
      }
      case 'donate': {
        // on: true once the money is seen in the bank app
        const g = this.h.sql<{ uid: string; name: string; rupees: number; anon: number }>`UPDATE donations SET status = ${body.on === true ? 'done' : 'refused'} WHERE id = ${String(body.id ?? '')} AND status = 'waiting' RETURNING uid, name, rupees, anon`[0]
        if (!g) return no('that gift is already settled')
        if (body.on === true) {
          this.h.book(g.uid, donationCoins(g.rupees), 'charity', String(body.id))
          const d = this.donation()
          const next = { ...d, raised: d.raised + g.rupees, donors: d.donors + 1 }
          this.h.put('donation', JSON.stringify(next))
          this.h.all({ t: 'biz', donation: next })
          this.h.all({ t: 'announce', kind: 'charity', cam: 'charity', text: g.anon ? `Someone donated ₹${g.rupees.toLocaleString('en-IN')} to charity. Thank you!` : `${g.name} donated ₹${g.rupees.toLocaleString('en-IN')} to charity. Thank you!` })
        }
        this.h.sendAll(g.uid, { t: 'biz', donations: this.donations(g.uid) })
        this.h.notify('')
        return done
      }
      case 'donation': {
        const d = body.donation ?? {}
        const now = this.donation()
        const num = (v: unknown, old: number) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v)) : old)
        const upi = String(d.upi ?? now.upi).trim()
        if (!/^[\w.-]{2,64}@[A-Za-z]{2,32}$/.test(upi)) return no('that UPI ID does not look right')
        const next: Donation = {
          cause: cleanAndCensor(String(d.cause ?? now.cause), 60) || now.cause, about: cleanAndCensor(String(d.about ?? now.about), 200),
          raised: num(d.raised, now.raised), goal: Math.max(1, num(d.goal, now.goal)), donors: num(d.donors, now.donors), upi, payee: cleanAndCensor(String(d.payee ?? now.payee), 60) || now.payee,
        }
        this.h.put('donation', JSON.stringify(next))
        this.h.all({ t: 'biz', donation: next })
        return done
      }
    }
    return null
  }
}

