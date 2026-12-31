import {
  type StallInsights, type Sponsor, type SponsorEdit, SPONSOR_LOGO_MAX, SPONSOR_NAME_MAX,
  paiseFor, rupees as inr,
  type ApiSales, AD_MS, AD_TEXT_MAX, AD_TIERS, type Ad, type AdTier, type BizAction, type BizState, type CoinKind, DECOR, DONATION_DEFAULT, OLD_DONATION_WORDS, type DecorId, type Donation, type DonationClaim, DONATE_MAX, DONATE_MIN, DONATE_OPEN, donationCoins, type FestStats, type ServerMsg,
  SOCIAL_KINDS, SOCIAL_REWARD, type SocialKind, isSocial, stallFee, type StallRequest, cleanAndCensor, discordOk, indiaDay, isDecor, stallOk, plotFull, slotText,
  DRONE_FRAME_MS, DRONE_SEQUENCE, SUPER_TIERS, camAd, droneSlot, screenAd, newYearShow,
} from '@winter-fest/shared'
import { bizAt, owners } from './stalls.ts'
import type { TelegramAction } from './notify.ts'

/** How much of a wallet admins see, enough to tell people apart. */
export const WALLET_LEN = 12
export const walletId = (uid: string) => uid.slice(0, WALLET_LEN).toUpperCase().replace(/(.{4})(?=.)/g, '$1-')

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
  festiveNow(): number
}
export interface Who { id: string; uid: string; account: string | null; device?: string }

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
  /** Running ads and whether a super chat is in the sky, read again every few seconds for the ad counter. */
  live = { at: 0, ads: [] as Ad[], superUntil: 0 }
  /** The ad last seen on each surface, so each time one comes on counts once. */
  onAir: Record<'drones' | 'screen' | 'cam', number | null> = { drones: null, screen: null, cam: null }
  constructor(private h: Host) {}

  static tables(sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS stall_requests (sub TEXT PRIMARY KEY, uid TEXT NOT NULL, slot INTEGER NOT NULL, paid INTEGER NOT NULL, ref TEXT NOT NULL, status TEXT NOT NULL, ts INTEGER NOT NULL)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS ads (id INTEGER PRIMARY KEY AUTOINCREMENT, sub TEXT NOT NULL, uid TEXT NOT NULL, tier TEXT NOT NULL, text TEXT NOT NULL, from_ts INTEGER NOT NULL, until INTEGER NOT NULL, status TEXT NOT NULL, ts INTEGER NOT NULL)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS decor (sub TEXT NOT NULL, item TEXT NOT NULL, lit INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (sub, item))`)
    // One account can run several stalls, so requests, ads and decorations belong to a business (its
    // account id). Rows from before that are keyed by the owner's account and get their business
    // once it is known (claim()).
    const fresh = !sql.exec(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'stall_reqs'`).toArray().length
    sql.exec(`CREATE TABLE IF NOT EXISTS stall_reqs (biz TEXT PRIMARY KEY, sub TEXT NOT NULL, uid TEXT NOT NULL, slot INTEGER NOT NULL, paid INTEGER NOT NULL, ref TEXT NOT NULL, status TEXT NOT NULL, ts INTEGER NOT NULL)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS stall_tunes (biz TEXT PRIMARY KEY, sub TEXT NOT NULL, video TEXT NOT NULL, ts INTEGER NOT NULL)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS stall_decor (biz TEXT NOT NULL, sub TEXT NOT NULL, item TEXT NOT NULL, lit INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (biz, item))`)
    if (fresh) {
      sql.exec(`INSERT OR IGNORE INTO stall_reqs SELECT sub, sub, uid, slot, paid, ref, status, ts FROM stall_requests`)
      sql.exec(`INSERT OR IGNORE INTO stall_decor SELECT sub, sub, item, lit, ts FROM decor`)
    }
    const adCols = sql.exec(`PRAGMA table_info(ads)`).toArray().map((c) => c.name)
    if (!adCols.includes('biz')) {
      sql.exec(`ALTER TABLE ads ADD COLUMN biz TEXT NOT NULL DEFAULT ''`)
      sql.exec(`UPDATE ads SET biz = sub`)
    }
    if (!adCols.includes('shows')) sql.exec(`ALTER TABLE ads ADD COLUMN shows INTEGER NOT NULL DEFAULT 0`)
    sql.exec(`CREATE TABLE IF NOT EXISTS donations (id TEXT PRIMARY KEY, uid TEXT NOT NULL, name TEXT NOT NULL, rupees INTEGER NOT NULL, ref TEXT NOT NULL, status TEXT NOT NULL, ts INTEGER NOT NULL)`)
    if (!sql.exec(`PRAGMA table_info(donations)`).toArray().some((c) => c.name === 'anon')) sql.exec(`ALTER TABLE donations ADD COLUMN anon INTEGER NOT NULL DEFAULT 0`)
    if (!sql.exec(`PRAGMA table_info(supers)`).toArray().some((c) => c.name === 'img')) sql.exec(`ALTER TABLE supers ADD COLUMN img TEXT`)
    // Stall insights: one row per person per day for visits and product views, and one per person for likes
    sql.exec(`CREATE TABLE IF NOT EXISTS stall_visits (biz TEXT NOT NULL, uid TEXT NOT NULL, day INTEGER NOT NULL, PRIMARY KEY (biz, uid, day))`)
    // Which browser collected which social reward, so making a fresh ID on the same browser does not pay again
    sql.exec(`CREATE TABLE IF NOT EXISTS social_devices (kind TEXT NOT NULL, device TEXT NOT NULL, uid TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (kind, device))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS stall_likes (biz TEXT NOT NULL, uid TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (biz, uid))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS product_views (biz TEXT NOT NULL, product TEXT NOT NULL, uid TEXT NOT NULL, day INTEGER NOT NULL, PRIMARY KEY (biz, product, uid, day))`)
  }

  stallOf(sub: string | null): number | null {
    if (!sub) return null
    for (const [n, s] of owners) if (s === sub) return n
    return null
  }
  subAt = (n: number) => owners.get(n) ?? null
  /** The stall a business has, counting from 0. A key that is still the owner's account means their only one. */
  stallOfBiz(biz: string, sub: string): number | null {
    for (const [n, b] of bizAt) if (b === biz) return n
    return biz === sub ? this.stallOf(sub) : null
  }
  /** The businesses an account has live, by stall. */
  liveOf = (sub: string) => [...owners].filter(([, s]) => s === sub).map(([n]) => ({ n, biz: bizAt.get(n) ?? sub }))
  /** Which business a message is about: the one it names, or else the account's first live one. */
  pick(sub: string, biz: unknown): string {
    if (typeof biz === 'string' && /^[0-9a-f-]{36}$/i.test(biz)) return biz
    return this.liveOf(sub)[0]?.biz ?? sub
  }
  /** Rows from before several stalls: an account with one live business gives them to it. */
  claim() {
    const by = new Map<string, string[]>()
    for (const [n, s] of owners) { const b = bizAt.get(n); if (b) by.set(s, [...(by.get(s) ?? []), b]) }
    for (const [s, list] of by) {
      if (list.length !== 1) continue
      const b = list[0]
      this.h.sql`UPDATE stall_reqs SET biz = ${b} WHERE biz = ${s} AND NOT EXISTS (SELECT 1 FROM stall_reqs WHERE biz = ${b})`
      this.h.sql`UPDATE OR IGNORE stall_decor SET biz = ${b} WHERE biz = ${s}`
      this.h.sql`UPDATE ads SET biz = ${b} WHERE biz = ${s}`
    }
  }

  ads(): Ad[] {
    const now = Date.now()
    const out: Ad[] = []
    for (const a of this.h.sql<{ id: number; sub: string; biz: string; tier: string; text: string; from_ts: number; until: number; shows: number }>`SELECT id, sub, biz, tier, text, from_ts, until, shows FROM ads WHERE status = 'on' AND until > ${now} ORDER BY from_ts LIMIT 200`) {
      const n = this.stallOfBiz(a.biz, a.sub)
      if (n !== null) out.push({ id: a.id, n, tier: a.tier as AdTier, text: a.text, from: a.from_ts, until: a.until, shows: a.shows })
    }
    return out
  }
  tunes(): Record<number, string> {
    const out: Record<number, string> = {}
    for (const t of this.h.sql<{ biz: string; sub: string; video: string }>`SELECT biz, sub, video FROM stall_tunes`) {
      const n = this.stallOfBiz(t.biz, t.sub)
      if (n !== null && t.video) out[n] = t.video
    }
    return out
  }
  decor(): Record<number, DecorId[]> {
    const out: Record<number, DecorId[]> = {}
    for (const d of this.h.sql<{ biz: string; sub: string; item: string }>`SELECT biz, sub, item FROM stall_decor WHERE lit = 1`) {
      const n = this.stallOfBiz(d.biz, d.sub)
      if (n !== null && isDecor(d.item)) (out[n] ??= []).push(d.item)
    }
    return out
  }
  donation(): Donation {
    const saved = JSON.parse(this.h.kv('donation') ?? '{}') as Partial<Donation>
    // Rin turned the charity booth into one that supports tlangmi.co: old default words give way, an admin's own stay
    if (saved.cause === OLD_DONATION_WORDS.cause) delete saved.cause
    if (saved.about === OLD_DONATION_WORDS.about) delete saved.about
    return { ...DONATION_DEFAULT, ...saved }
  }
  discord = () => this.h.kv('discord') ?? ''
  sponsor = () => JSON.parse(this.h.kv('sponsor') ?? 'null') as Sponsor | null
  /** The logo as a data URL, if `v` is still the one in use. It is kept apart, so it only travels as a picture. */
  sponsorLogo = (v: number) => (v && this.sponsor()?.logo === v ? this.h.kv('sponsorLogo') : null)
  claimed = (uid: string): SocialKind[] => this.h.sql<{ ref: string }>`SELECT ref FROM ledger WHERE kind = 'social' AND uid = ${uid}`.map((r) => r.ref.split(':')[0] as SocialKind).filter((k) => SOCIAL_KINDS.includes(k))
  request(sub: string, biz: string): StallRequest | null {
    let r = this.h.sql<{ slot: number; paid: number; status: string; ts: number }>`SELECT slot, paid, status, ts FROM stall_reqs WHERE biz = ${biz}`[0]
    // A request paid before several stalls were possible belongs to the business that asks about it first
    if (!r && biz !== sub && this.stallOf(sub) === null && this.h.sql`UPDATE stall_reqs SET biz = ${biz} WHERE biz = ${sub} RETURNING biz`.length) return this.request(sub, biz)
    return r ? { slot: r.slot, paid: r.paid, status: r.status as StallRequest['status'], ts: r.ts } : null
  }
  mine(sub: string, biz = this.pick(sub, null)): BizState['mine'] {
    const n = this.stallOfBiz(biz, sub)
    const decor = Object.fromEntries(this.h.sql<{ item: string; lit: number }>`SELECT item, lit FROM stall_decor WHERE biz = ${biz}`.map((d) => [d.item, d.lit === 1]))
    const seen = new Set<string>()
    const pastAds: NonNullable<BizState['mine']>['pastAds'] = []
    for (const a of this.h.sql<{ id: number; tier: string; text: string; until: number; shows: number }>`SELECT id, tier, text, until, shows FROM ads WHERE biz = ${biz} AND status = 'on' AND until <= ${Date.now()} ORDER BY until DESC LIMIT 40`) {
      const k = `${a.tier}|${a.text}`
      if (seen.has(k) || pastAds.length >= 8) continue
      seen.add(k)
      pastAds.push({ id: a.id, tier: a.tier as AdTier, text: a.text, until: a.until, shows: a.shows })
    }
    const tune = this.h.sql<{ video: string }>`SELECT video FROM stall_tunes WHERE biz = ${biz}`[0]?.video
    return { biz: biz === sub ? null : biz, stall: n === null ? null : n + 1, request: this.request(sub, biz), decor, tune, insights: n === null ? null : this.insights(biz), pastAds }
  }
  /** The business behind stall `n` (counting from 0), the key its ads and insights are kept under. */
  bizOn = (n: number) => bizAt.get(n) ?? owners.get(n) ?? null
  insights(biz: string): StallInsights {
    const today = indiaDay(Date.now())
    const week = today - 6
    const n = (rows: { n: number }[]) => rows[0]?.n ?? 0
    const byDay = new Map(this.h.sql<{ day: number; n: number }>`SELECT day, COUNT(*) AS n FROM stall_visits WHERE biz = ${biz} AND day >= ${week} GROUP BY day`.map((r) => [r.day, r.n]))
    const days = Array.from({ length: 7 }, (_, i) => byDay.get(week + i) ?? 0)
    const views: StallInsights['views'] = {}
    for (const r of this.h.sql<{ product: string; total: number; week: number }>`SELECT product, COUNT(*) AS total, SUM(CASE WHEN day >= ${week} THEN 1 ELSE 0 END) AS week FROM product_views WHERE biz = ${biz} GROUP BY product`) views[r.product] = { total: r.total, week: r.week }
    return {
      visitors: { today: days[6], week: n(this.h.sql<{ n: number }>`SELECT COUNT(DISTINCT uid) AS n FROM stall_visits WHERE biz = ${biz} AND day >= ${week}`), total: n(this.h.sql<{ n: number }>`SELECT COUNT(DISTINCT uid) AS n FROM stall_visits WHERE biz = ${biz}`) },
      days,
      likes: n(this.h.sql<{ n: number }>`SELECT COUNT(*) AS n FROM stall_likes WHERE biz = ${biz}`),
      likesWeek: n(this.h.sql<{ n: number }>`SELECT COUNT(*) AS n FROM stall_likes WHERE biz = ${biz} AND ts >= ${Date.now() - 7 * 86_400_000}`),
      views,
      adShows: n(this.h.sql<{ n: number }>`SELECT COALESCE(SUM(shows), 0) AS n FROM ads WHERE biz = ${biz}`),
    }
  }
  liked(n: number, uid: string): BizState['liked'] {
    const biz = this.bizOn(n)
    if (!biz) return null
    return { n, count: this.h.sql<{ n: number }>`SELECT COUNT(*) AS n FROM stall_likes WHERE biz = ${biz}`[0]?.n ?? 0, mine: this.h.sql`SELECT 1 AS x FROM stall_likes WHERE biz = ${biz} AND uid = ${uid}`.length > 0 }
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
    return { ads: this.ads(), decor: this.decor(), tunes: this.tunes(), stats: this.stats(), donation: this.donation(), ...this.apiTotals(), sponsor: this.sponsor(), discord: this.discord(), claimed: this.claimed(uid), donations: this.donations(uid), mine: sub ? this.mine(sub) : null }
  }
  donations = (uid: string): DonationClaim[] => this.h.sql<{ id: string; rupees: number; ref: string; status: string; ts: number; anon: number }>`SELECT id, rupees, ref, status, ts, anon FROM donations WHERE uid = ${uid} ORDER BY ts DESC LIMIT 10`.map((r) => ({ ...r, anon: r.anon === 1 })) as DonationClaim[]

  /** Every tick of the hub. Cheap until the board is due. */
  tick() {
    this.countAds()
    if (Date.now() - this.statsAt < STATS_MS) return
    this.statsAt = Date.now()
    const stats = this.stats()
    const s = JSON.stringify(stats)
    if (s !== this.shown.stats) {
      this.shown.stats = s
      this.h.all({ t: 'biz', stats })
    }
  }
  /**
   * Works out which ads the drones and the two side screens show right now, the same way the game
   * does, and tells the owner each time theirs comes on. A super chat in the sky takes the drones and
   * the ad screen, so those do not count then.
   */
  countAds() {
    const now = Date.now()
    if (now - this.live.at > 5000) {
      const last = this.h.sql<{ tier: string; start_at: number }>`SELECT tier, start_at FROM supers WHERE status = 'approved' AND start_at <= ${now} ORDER BY start_at DESC LIMIT 1`[0]
      this.live = { at: now, ads: this.ads(), superUntil: last ? last.start_at + (SUPER_TIERS.find((t) => t.id === last.tier) ?? SUPER_TIERS[0]).seconds * 1000 : 0 }
    }
    const running = this.live.ads.filter((a) => now >= a.from && now < a.until)
    const sky = now < this.live.superUntil
    const pro = running.filter((a) => AD_TIERS.some((t) => t.id === a.tier && t.drones))
    // In the New Year hour the drones fly only the year's greetings, so no ad is on the sky then (see newyear.ts)
    const drone = sky || newYearShow(this.h.festiveNow()) ? null : droneSlot(now, DRONE_FRAME_MS, DRONE_SEQUENCE.length, pro.length)
    const screen = sky ? null : screenAd(now, running.length)
    const cam = camAd(now, running.length)
    const on = {
      drones: drone && 'ad' in drone ? pro[drone.ad] : null,
      screen: screen === null ? null : running[screen],
      cam: cam === null ? null : running[cam],
    }
    const where = { drones: 'on the drone show', screen: 'on the ad screen by the stage', cam: 'on the stage camera screen' }
    for (const k of ['drones', 'screen', 'cam'] as const) {
      const a = on[k]
      if ((a?.id ?? null) === this.onAir[k]) continue
      this.onAir[k] = a?.id ?? null
      if (!a) continue
      const row = this.h.sql<{ uid: string; shows: number }>`UPDATE ads SET shows = shows + 1 WHERE id = ${a.id} RETURNING uid, shows`[0]
      if (!row) continue
      a.shows = row.shows
      this.h.sendAll(row.uid, { t: 'notice', quiet: true, text: `${plotFull(a.n)} ad on ${where[k].replace(/^on (the )?/, '')} · shown ${row.shows.toLocaleString('en-IN')}×` })
    }
  }
  /** After the stall list was read again: decorations and ads follow stalls that moved or closed. */
  stallsChanged() {
    this.claim()
    this.live.at = 0
    const decor = this.decor()
    const ads = this.ads()
    const tunes = this.tunes()
    // Ads count too: a stall that just went live brings back the ads its owner bought
    const d = JSON.stringify([decor, ads, tunes])
    if (d === this.shown.decor) return
    this.shown.decor = d
    this.h.all({ t: 'biz', decor, ads, tunes })
  }

  /** `checked`: for 'tune', the video id the hub already checked with YouTube ('' for none). */
  onMessage(me: Who, m: BizAction, checked?: string) {
    const tell = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const sub = me.account
    if (m.do === 'visit' || m.do === 'like' || m.do === 'view') {
      const n = Number(m.n)
      const biz = Number.isInteger(n) ? this.bizOn(n) : null
      if (!biz) return
      // The owner looking at their own stall does not count
      const own = sub !== null && owners.get(n) === sub
      const day = indiaDay(Date.now())
      if (m.do === 'visit' && !own) this.h.sql`INSERT OR IGNORE INTO stall_visits (biz, uid, day) VALUES (${biz}, ${me.uid}, ${day})`
      if (m.do === 'view') {
        const product = String(m.product ?? '').slice(0, 64)
        if (product && !own) this.h.sql`INSERT OR IGNORE INTO product_views (biz, product, uid, day) VALUES (${biz}, ${product}, ${me.uid}, ${day})`
        return
      }
      if (m.do === 'like' && !own) {
        if (m.on === true) this.h.sql`INSERT OR IGNORE INTO stall_likes (biz, uid, ts) VALUES (${biz}, ${me.uid}, ${Date.now()})`
        else this.h.sql`DELETE FROM stall_likes WHERE biz = ${biz} AND uid = ${me.uid}`
      }
      return this.h.sendTo(me.id, { t: 'biz', liked: this.liked(n, me.uid) })
    }
    if (m.do === 'social') {
      const kind = isSocial(m.kind) ? m.kind : null
      if (!kind) return
      if (!sub) return tell(`Create an ID to collect ${SOCIAL_REWARD} coins.`)
      if (kind === 'discord' && !this.discord()) return
      // Once per ID (the ledger keeps one row per reward and wallet), and once per browser across IDs
      const dev = me.device ?? ''
      const other = dev && this.h.sql<{ uid: string }>`SELECT uid FROM social_devices WHERE kind = ${kind} AND device = ${dev}`[0]?.uid
      if (other && other !== me.uid) return tell('This reward was already collected on this device with another ID.')
      if (this.h.book(me.uid, SOCIAL_REWARD, 'social', `${kind}:${me.uid}`)) {
        if (dev) this.h.sql`INSERT OR IGNORE INTO social_devices (kind, device, uid, ts) VALUES (${kind}, ${dev}, ${me.uid}, ${Date.now()})`
        tell(`${SOCIAL_REWARD} coins added. Thank you!`)
      }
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
      this.h.notify(`Donation ${id}: ${name}${anon ? ' (wants to stay anonymous)' : ''} says they gave ₹${rupees} (UPI ref ${ref}). Check the bank app, then approve it in Admin → Money → Donations.`, { kind: 'charity', id })
      return this.h.sendAll(me.uid, { t: 'biz', donations: this.donations(me.uid) })
    }
    if (!sub) return tell('Sign in with your business ID first.')
    if (m.do === 'admin') return
    const biz = this.pick(sub, m.biz)
    const mine = () => this.h.sendAll(me.uid, { t: 'biz', mine: this.mine(sub, biz) })
    if (m.do === 'mine') return mine()
    if (m.do === 'request') {
      if (!stallOk(m.slot)) return
      const holder = bizAt.get(m.slot - 1) ?? this.subAt(m.slot - 1)
      if (holder && holder !== biz) return tell(`${plotFull(m.slot - 1)} is taken. Pick a free one.`)
      if (this.stallOfBiz(biz, sub) !== null) return tell('This business already has a stall. Ask us if you want to move.')
      const old = this.request(sub, biz)
      const fee = stallFee(m.slot)
      if (old?.status === 'paid') {
        // Moving the request settles the difference: pay more for a dearer stall, get some back for a cheaper one
        const diff = fee - old.paid
        const at = Date.now()
        if (diff > 0) {
          if (this.h.coins(me.uid) < diff) return tell(`${plotFull(m.slot - 1)} is ${fee.toLocaleString('en-IN')} coins, ${diff.toLocaleString('en-IN')} more than you paid. Top up first.`)
          if (!this.h.book(me.uid, -diff, 'stall', `fee:${biz}:${old.ts}:+${at}`)) return
        } else if (diff < 0) this.h.book(me.uid, -diff, 'stallBack', `fee:${biz}:${old.ts}:-${at}`)
        this.h.sql`UPDATE stall_reqs SET slot = ${m.slot}, paid = ${fee} WHERE biz = ${biz}`
        tell(`You asked for ${slotText(m.slot)} instead.${diff > 0 ? ` ${diff.toLocaleString('en-IN')} more coins paid.` : diff < 0 ? ` ${(-diff).toLocaleString('en-IN')} coins back.` : ''}`)
        return mine()
      }
      if (this.h.coins(me.uid) < fee) return tell(`${plotFull(m.slot - 1)} is ${fee.toLocaleString('en-IN')} coins. Top up first.`)
      const now = Date.now()
      const ref = `fee:${biz}:${now}`
      if (!this.h.book(me.uid, -fee, 'stall', ref)) return
      this.h.sql`INSERT INTO stall_reqs (biz, sub, uid, slot, paid, ref, status, ts) VALUES (${biz}, ${sub}, ${me.uid}, ${m.slot}, ${fee}, ${ref}, 'paid', ${now})
        ON CONFLICT (biz) DO UPDATE SET sub = excluded.sub, uid = excluded.uid, slot = excluded.slot, paid = excluded.paid, ref = excluded.ref, status = 'paid', ts = excluded.ts`
      tell(`Paid. We will look at your request for ${slotText(m.slot)} soon.`)
      const email = this.h.sql<{ email: string | null }>`SELECT email FROM accounts WHERE sub = ${sub}`[0]?.email
      this.h.notify(`Stall request: ${email ?? sub} paid ${fee} coins for ${slotText(m.slot)}. Review it in Admin → Shops.`, { kind: 'stall', owner: sub, slot: m.slot, ...(biz !== sub && { biz }) })
      return mine()
    }
    const n = this.stallOfBiz(biz, sub)
    if (n === null || owners.get(n) !== sub) return tell('This opens once your stall is live.')
    if (m.do === 'ad') {
      const tier = AD_TIERS.find((t) => t.id === m.tier)
      if (!tier) return
      const text = cleanAndCensor(String(m.text ?? ''), AD_TEXT_MAX)
      if (this.h.coins(me.uid) < tier.coins) return tell(`A ${tier.label.toLowerCase()} ad is ${tier.coins.toLocaleString('en-IN')} coins (${inr(paiseFor(tier.coins))}). Top up first.`)
      const now = Date.now()
      // A second ad of the same kind starts when the one running ends
      const last = this.h.sql<{ until: number }>`SELECT MAX(until) AS until FROM ads WHERE biz = ${biz} AND tier = ${tier.id} AND status = 'on'`[0]?.until ?? 0
      const from = Math.max(now, last)
      const { id } = this.h.sql<{ id: number }>`INSERT INTO ads (sub, biz, uid, tier, text, from_ts, until, status, ts) VALUES (${sub}, ${biz}, ${me.uid}, ${tier.id}, ${text}, ${from}, ${from + AD_MS}, 'on', ${now}) RETURNING id`[0]
      this.live.at = 0
      this.h.book(me.uid, -tier.coins, 'ad', String(id))
      tell(from > now ? 'Booked. It starts when your current ad ends.' : 'Your ad is on.')
      this.h.all({ t: 'biz', ads: this.ads() })
      return mine()
    }
    if (m.do === 'tune') {
      if (checked === undefined) return
      if (checked) this.h.sql`INSERT INTO stall_tunes (biz, sub, video, ts) VALUES (${biz}, ${sub}, ${checked}, ${Date.now()}) ON CONFLICT (biz) DO UPDATE SET video = excluded.video, ts = excluded.ts`
      else this.h.sql`DELETE FROM stall_tunes WHERE biz = ${biz}`
      tell(checked ? 'Your stall music is on. People hear it when they come close.' : 'Your stall music is off.')
      this.shown.decor = ''
      this.stallsChanged()
      return mine()
    }
    if (m.do === 'decor') {
      if (!isDecor(m.id)) return
      const has = this.h.sql`SELECT 1 AS x FROM stall_decor WHERE biz = ${biz} AND item = ${m.id}`.length > 0
      if (has) this.h.sql`UPDATE stall_decor SET lit = ${m.on === false ? 0 : 1} WHERE biz = ${biz} AND item = ${m.id}`
      else {
        if (m.on === false) return
        const price = DECOR[m.id].coins
        if (this.h.coins(me.uid) < price) return tell(`${DECOR[m.id].name} is ${price} coins. Top up first.`)
        if (!this.h.book(me.uid, -price, 'decor', `${biz}:${m.id}`)) return
        this.h.sql`INSERT INTO stall_decor (biz, sub, item, lit, ts) VALUES (${biz}, ${sub}, ${m.id}, 1, ${Date.now()})`
      }
      this.shown.decor = ''
      this.stallsChanged()
      return mine()
    }
  }

  private apiSum = (since: number) => this.h.sql<{ sold: number; coins: number }>`SELECT COUNT(*) AS sold, COALESCE(-SUM(delta), 0) AS coins FROM ledger WHERE kind = 'api' AND ts >= ${since}`[0]
  /** What everyone sees at her stand. */
  apiTotals() {
    const { sold, coins } = this.apiSum(0)
    return { apiSold: sold, apiRaised: coins }
  }
  /** Api's ice cream, straight from the ledger. */
  apiSales(): ApiSales {
    const from = indiaDay(Date.now()) * 86_400_000 - 5.5 * 3_600_000
    const all = this.apiSum(0)
    const today = this.apiSum(from)
    return {
      ...all, soldToday: today.sold, coinsToday: today.coins,
      buyers: this.h.sql<ApiSales['buyers'][number]>`SELECT l.uid AS wallet, p.name, COUNT(*) AS sold, -SUM(l.delta) AS coins, MAX(l.ts) AS ts FROM ledger l LEFT JOIN people p ON p.uid = l.uid WHERE l.kind = 'api' GROUP BY l.uid ORDER BY coins DESC, ts DESC LIMIT 300`.map((b) => ({ ...b, wallet: walletId(b.wallet) })),
      recent: this.h.sql<ApiSales['recent'][number]>`SELECT l.id, p.name, -l.delta AS coins, l.ts FROM ledger l LEFT JOIN people p ON p.uid = l.uid WHERE l.kind = 'api' ORDER BY l.id DESC LIMIT 30`,
    }
  }
  /** For the admin page. */
  overview() {
    const reqs = this.h.sql<{ biz: string; sub: string; uid: string; slot: number; paid: number; status: string; ts: number; name: string | null; email: string | null }>`SELECT r.biz, r.sub, r.uid, r.slot, r.paid, r.status, r.ts, p.name, a.email FROM stall_reqs r LEFT JOIN people p ON p.uid = r.uid LEFT JOIN accounts a ON a.sub = r.sub ORDER BY r.ts DESC LIMIT 200`
    const ads = this.h.sql<{ id: number; sub: string; biz: string; tier: string; text: string; from_ts: number; until: number; shows: number }>`SELECT id, sub, biz, tier, text, from_ts, until, shows FROM ads WHERE status = 'on' AND until > ${Date.now()} ORDER BY from_ts LIMIT 200`
    return {
      requests: reqs.map(({ uid: _, ...r }) => r),
      ads: ads.map((a) => { const n = this.stallOfBiz(a.biz, a.sub); return { id: a.id, tier: a.tier, text: a.text, from: a.from_ts, until: a.until, shows: a.shows, stall: n === null ? null : n + 1 } }),
      sponsor: this.sponsor(), discord: this.discord(), donation: this.donation(), stats: this.stats(), api: this.apiSales(),
      gifts: this.h.sql`SELECT id, name, rupees, ref, status, ts, anon FROM donations ORDER BY (status = 'waiting') DESC, ts DESC LIMIT 100`,
      // Everyone whose gift was approved, biggest givers first. Admins see names even for anonymous gifts.
      donors: this.h.sql`SELECT uid, name, SUM(rupees) AS rupees, COUNT(*) AS gifts, SUM(anon) AS anon, MAX(ts) AS ts FROM donations WHERE status = 'done' GROUP BY uid ORDER BY rupees DESC LIMIT 300`,
    }
  }

  /** Admin actions this file owns. Null when it is somebody else's. */
  admin(body: { action?: string; id?: string | number; owner?: string; text?: string; on?: boolean; donation?: Partial<Donation>; sponsor?: SponsorEdit | null }): Response | null {
    const done = Response.json({ ok: true })
    const no = (error: string) => Response.json({ ok: false, error }, { status: 400 })
    switch (body.action) {
      case 'stallFee': {
        // id is the business (or, for a fee paid before several stalls, the owner's account), with
        // the owner's account as a fallback; on: true marks the fee used by an approval, false gives it back
        const row = (k: string) => this.h.sql<{ biz: string; sub: string; uid: string; paid: number; ref: string; status: string }>`SELECT biz, sub, uid, paid, ref, status FROM stall_reqs WHERE biz = ${k}`[0]
        const r = row(String(body.id ?? '')) ?? (body.owner ? row(String(body.owner)) : undefined)
        if (!r) return body.on === true ? done : no('this business has not paid a stall fee')
        if (r.status !== 'paid') return (body.on === true && r.status === 'used') || (body.on === false && r.status === 'refunded') ? done : no('that fee is already settled')
        if (body.on === false) this.h.book(r.uid, r.paid, 'stallBack', r.ref)
        this.h.sql`UPDATE stall_reqs SET status = ${body.on === false ? 'refunded' : 'used'} WHERE biz = ${r.biz}`
        this.h.sendAll(r.uid, { t: 'biz', mine: this.mine(r.sub, r.biz) })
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
        this.live.at = 0
        this.h.all({ t: 'biz', ads: this.ads() })
        return done
      }
      case 'discordPop': {
        if (!this.discord()) return no('save a Discord link first')
        this.h.all({ t: 'discordPop' })
        return done
      }
      case 'sponsor': {
        const now = this.sponsor()
        const e = body.sponsor
        let next: Sponsor | null = null
        if (e) {
          const name = cleanAndCensor(String(e.name ?? ''), SPONSOR_NAME_MAX)
          if (!name) return no('type the name of the sponsor')
          if (e.logo && (typeof e.logo !== 'string' || e.logo.length > SPONSOR_LOGO_MAX || !/^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(e.logo))) return no('that logo does not work. Try a smaller PNG or JPG')
          next = { name, dark: e.dark === true, logo: e.logo === undefined ? (now?.logo ?? 0) : e.logo ? Math.max(Date.now(), (now?.logo ?? 0) + 1) : 0 }
          if (e.logo !== undefined) this.h.put('sponsorLogo', e.logo || null)
        } else this.h.put('sponsorLogo', null)
        this.h.put('sponsor', next && JSON.stringify(next))
        this.h.all({ t: 'biz', sponsor: next })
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
          this.h.all({ t: 'announce', kind: 'charity', cam: 'charity', text: g.anon ? `Someone donated ₹${g.rupees.toLocaleString('en-IN')} to keep tlangmi.co running. Thank you!` : `${g.name} donated ₹${g.rupees.toLocaleString('en-IN')} to keep tlangmi.co running. Thank you!` })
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

