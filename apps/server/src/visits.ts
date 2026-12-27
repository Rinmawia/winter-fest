import {
  APPS, type AppId, type Area, type CameFrom, type ClientMsg, type CoinKind, type Deed, HEAT, type Pos, VISIT_GAP_MS, VISIT_KEEP_DAYS, VISIT_LENGTHS, type VisitDay, type VisitLog, type VisitReport, type VisitRow, type VisitSum, WELL_DAYS, type WellDay, type Wellbeing,
  areaAt, cleanFrom, dayShares, heatCell, indiaDay, indiaDayStart, plotFull,
} from '@winter-fest/shared'
import { WALLET_LEN, walletId } from './biz.ts'
import { bizAt, owners } from './stalls.ts'

type Sql = <T = Record<string, string | number | boolean | null>>(strings: TemplateStringsArray, ...values: (string | number | boolean | null)[]) => T[]
interface Who { id: string; uid: string; name: string; p: Pos; account: string | null; admin?: boolean; bot?: unknown }
interface Host {
  sql: Sql
  kv(k: string): string | null
  put(k: string, v: string | null): void
  players: Map<string, Who>
  stalls(): { n: number; name: string }[]
}
/** A visit that is going on. */
interface Open { id: number; at: number; end: number; ms: number; areas: Record<string, number>; deeds: Record<string, number>; apps: Record<string, number>; adm: boolean; acct: boolean; dirty: boolean; /** The phone app that is open, and since when it is not counted yet. */ app: AppId | null; appAt: number }

const STEP_MS = 5000
/** What is counted in memory is written this often, and when somebody leaves. */
const SAVE_MS = 60_000
const SLOT_MS = 5 * 60_000
const DAY_MS = 86_400_000
const INDIA_MS = 5.5 * 3_600_000
const PAGE = 40
// Numbers put into a query arrive as floats, so whole days and hours need a CAST
/** Page opens counted a minute, and different sources a day, so nobody can fill the table by calling the address. */
const OPENS_MOST = 600
const SOURCES_MOST = 60
const NEW_MS = 15_000

const clean = (s: string) => { try { return decodeURIComponent(s).replace(/[\u0000-\u001f<>]/g, '').slice(0, 60) } catch { return '' } }
const sorted = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1])
const startOf = indiaDayStart

/** What a message says about the visit. Counted when they try, also if it is then refused. */
function deedOf(m: ClientMsg): Deed | null {
  switch (m.t) {
    case 'chat': case 'dm': case 'snap': case 'carnival': case 'pile': case 'wish': case 'super': case 'music': case 'look': case 'topup': return m.t
    case 'social': return m.do === 'post' ? 'post' : null
    case 'hang': return 'booth'
    case 'pod': return m.do === 'start' ? 'booth' : null
    case 'gameStart': case 'invNew': case 'invJoin': return 'arcade'
    case 'war': return m.on ? 'war' : null
    case 'spin': return 'wheel'
    case 'floor': return m.on ? 'dance' : null
    case 'speaker': return m.do === 'add' ? 'music' : null
    case 'unlock': case 'pileBuy': return 'buy'
    case 'eat': return 'food'
    case 'firework': case 'plant': return 'firework'
    case 'jobAsk': return 'order'
    case 'jobTake': return 'job'
    case 'ask': return 'hands'
    case 'contact': return m.on ? 'contact' : null
    case 'biz': return m.do === 'visit' ? 'stall' : m.do === 'view' ? 'product' : null
    default: return null
  }
}

/**
 * Visits for the admin page. One row a visit, a count of page opens without anything about who, how
 * many people were inside every five minutes, and a map of where they spent the time. Admins are left
 * out of all of it: they test, and are never sent out for standing still.
 */
export class Visits {
  private open = new Map<string, Open>()
  private at = 0
  private savedAt = 0
  private slot = { ts: 0, most: 0, ms: 0 }
  private heat = new Map<number, number>()
  private opens = { minute: 0, n: 0 }
  private made = new Map<number, { at: number; r: VisitReport }>()
  constructor(private h: Host) {}

  static tables(sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS visits (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, day INTEGER NOT NULL, start INTEGER NOT NULL, end INTEGER NOT NULL, ms INTEGER NOT NULL DEFAULT 0, first INTEGER NOT NULL, acct INTEGER NOT NULL, adm INTEGER NOT NULL DEFAULT 0,
      src TEXT NOT NULL, dev TEXT NOT NULL, os TEXT NOT NULL, br TEXT NOT NULL, app INTEGER NOT NULL, country TEXT NOT NULL, region TEXT NOT NULL, town TEXT NOT NULL, areas TEXT NOT NULL DEFAULT '{}', deeds TEXT NOT NULL DEFAULT '{}')`)
    if (!sql.exec(`PRAGMA table_info(visits)`).toArray().some((c) => c.name === 'apps')) sql.exec(`ALTER TABLE visits ADD COLUMN apps TEXT NOT NULL DEFAULT '{}'`)
    sql.exec(`CREATE INDEX IF NOT EXISTS visits_day ON visits (day)`)
    sql.exec(`CREATE INDEX IF NOT EXISTS visits_uid ON visits (uid, id)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS page_opens (day INTEGER NOT NULL, src TEXT NOT NULL, opens INTEGER NOT NULL, went INTEGER NOT NULL, PRIMARY KEY (day, src))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS presence (slot INTEGER PRIMARY KEY, most INTEGER NOT NULL, ms INTEGER NOT NULL)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS heat (day INTEGER NOT NULL, cell INTEGER NOT NULL, ms INTEGER NOT NULL, PRIMARY KEY (day, cell))`)
    sql.exec(`CREATE INDEX IF NOT EXISTS ledger_ts ON ledger (ts)`)
  }
  start() {
    if (!this.h.kv('visitsSince')) this.h.put('visitsSince', String(Date.now()))
    if (!this.h.kv('appsSince')) this.h.put('appsSince', String(Date.now()))
    this.forget()
  }
  private forget() {
    const day = indiaDay(Date.now()) - VISIT_KEEP_DAYS
    this.h.sql`DELETE FROM visits WHERE day < ${day}`
    this.h.sql`DELETE FROM page_opens WHERE day < ${day}`
    this.h.sql`DELETE FROM presence WHERE slot < ${startOf(day)}`
    this.h.sql`DELETE FROM heat WHERE day < ${day}`
  }

  private count(from: CameFrom, col: 'opens' | 'went') {
    const day = indiaDay(Date.now())
    let src = from.src
    if (!this.h.sql`SELECT 1 AS x FROM page_opens WHERE day = ${day} AND src = ${src}`.length && this.h.sql<{ n: number }>`SELECT COUNT(*) AS n FROM page_opens WHERE day = ${day}`[0].n >= SOURCES_MOST) src = 'Other'
    const [o, w] = col === 'opens' ? [1, 0] : [0, 1]
    this.h.sql`INSERT INTO page_opens (day, src, opens, went) VALUES (${day}, ${src}, ${o}, ${w}) ON CONFLICT (day, src) DO UPDATE SET opens = opens + ${o}, went = went + ${w}`
  }
  /** A tab opened the page. Nothing about who is kept. */
  opened(v: unknown) {
    const from = cleanFrom(v)
    const minute = Math.floor(Date.now() / 60_000)
    if (this.opens.minute !== minute) this.opens = { minute, n: 0 }
    if (from && this.opens.n++ < OPENS_MOST) this.count(from, 'opens')
  }

  came(me: Who, first: boolean, v: unknown, geo: string) {
    const now = Date.now()
    const from = cleanFrom(v)
    if (from?.first) this.count(from, 'went')
    if (this.open.has(me.uid)) return
    // Back after a dropped connection or a server update: the same visit goes on
    const last = this.h.sql<{ id: number; end: number; ms: number; areas: string; deeds: string; apps: string; adm: number }>`SELECT id, end, ms, areas, deeds, apps, adm FROM visits WHERE uid = ${me.uid} ORDER BY id DESC LIMIT 1`[0]
    if (last && now - last.end < VISIT_GAP_MS) {
      this.open.set(me.uid, { id: last.id, at: now, end: now, ms: last.ms, areas: JSON.parse(last.areas), deeds: JSON.parse(last.deeds), apps: JSON.parse(last.apps), app: null, appAt: now, adm: last.adm === 1, acct: me.account !== null, dirty: true })
      return
    }
    const [country = '', region = '', town = ''] = geo.split('/').map(clean)
    const f = from ?? { src: 'Direct', dev: '', os: '', br: '', app: false }
    const id = this.h.sql<{ id: number }>`INSERT INTO visits (uid, day, start, end, first, acct, src, dev, os, br, app, country, region, town)
      VALUES (${me.uid}, ${indiaDay(now)}, ${now}, ${now}, ${first ? 1 : 0}, ${me.account ? 1 : 0}, ${f.src}, ${f.dev}, ${f.os}, ${f.br}, ${f.app ? 1 : 0}, ${country}, ${region}, ${town}) RETURNING id`[0].id
    this.open.set(me.uid, { id, at: now, end: now, ms: 0, areas: {}, deeds: {}, apps: {}, app: null, appAt: now, adm: false, acct: me.account !== null, dirty: false })
  }
  /** Called once they are off the list of players. */
  left(me: Who) {
    const v = this.open.get(me.uid)
    if (!v) return
    this.spend(v, me)
    // Another tab of theirs may stay, but this one's phone is gone
    v.app = null
    for (const p of this.h.players.values()) if (p.uid === me.uid && !p.bot) return
    this.save(v)
    this.open.delete(me.uid)
    if (!this.open.size) this.saveRest()
  }
  /** Their visits stop counting, also the ones from before we knew. */
  isAdmin(uid: string) {
    const v = this.open.get(uid)
    if (v) v.adm = true
    this.h.sql`UPDATE visits SET adm = 1 WHERE uid = ${uid} AND adm = 0`
  }
  did(me: Who, m: ClientMsg) {
    const d = deedOf(m)
    const v = d && this.open.get(me.uid)
    if (!v) return
    v.deeds[d] = (v.deeds[d] ?? 0) + 1
    v.dirty = true
  }

  /** They opened another app on their phone, or put it away. */
  using(me: Who, app: unknown) {
    const v = this.open.get(me.uid)
    if (!v) return
    this.inApp(v, Date.now())
    v.app = typeof app === 'string' && Object.hasOwn(APPS, app) ? app as AppId : null
  }
  private inApp(v: Open, now: number) {
    if (v.app) {
      v.apps[v.app] = (v.apps[v.app] ?? 0) + now - v.appAt
      v.dirty = true
    }
    v.appAt = now
  }

  /** Adds the time since the last look to where they are. */
  private spend(v: Open, p: Who) {
    const now = Date.now()
    const ms = Math.min(now - v.at, STEP_MS * 3)
    v.at = v.end = now
    this.inApp(v, now)
    if (ms <= 0) return
    const [x, y, z] = p.p
    const a = areaAt(x, y, z)
    v.ms += ms
    v.areas[a] = (v.areas[a] ?? 0) + ms
    v.dirty = true
    if (v.adm) return
    this.slot.ms += ms
    const cell = heatCell(x, z)
    if (cell >= 0) this.heat.set(cell, (this.heat.get(cell) ?? 0) + ms)
  }
  tick() {
    const now = Date.now()
    if (now - this.at < STEP_MS) return
    this.at = now
    const ts = Math.floor(now / SLOT_MS) * SLOT_MS
    if (ts !== this.slot.ts) {
      this.saveRest()
      if (this.slot.ts && indiaDay(ts) !== indiaDay(this.slot.ts)) this.forget()
      this.slot = { ts, most: 0, ms: 0 }
    }
    // Someone with two tabs open is one person, in the place of the first
    const seen = new Set<string>()
    let n = 0
    for (const p of this.h.players.values()) {
      const v = !p.bot && !seen.has(p.uid) && this.open.get(p.uid)
      if (!v) continue
      seen.add(p.uid)
      this.spend(v, p)
      if (!v.adm) n++
    }
    this.slot.most = Math.max(this.slot.most, n)
    if (now - this.savedAt < SAVE_MS) return
    this.savedAt = now
    for (const v of this.open.values()) if (v.dirty) this.save(v)
    this.saveRest()
  }
  private save(v: Open) {
    v.dirty = false
    this.h.sql`UPDATE visits SET end = ${v.end}, ms = ${v.ms}, acct = MAX(acct, ${v.acct ? 1 : 0}), areas = ${JSON.stringify(v.areas)}, deeds = ${JSON.stringify(v.deeds)}, apps = ${JSON.stringify(v.apps)} WHERE id = ${v.id}`
  }
  private saveRest() {
    const { ts, most, ms } = this.slot
    if (ts && ms) this.h.sql`INSERT INTO presence (slot, most, ms) VALUES (${ts}, ${most}, ${ms}) ON CONFLICT (slot) DO UPDATE SET most = MAX(most, excluded.most), ms = ms + excluded.ms`
    this.slot.ms = 0
    if (!this.heat.size) return
    this.h.sql`INSERT INTO heat (day, cell, ms) SELECT ${indiaDay(Date.now())}, json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(${JSON.stringify([...this.heat])}) WHERE true ON CONFLICT (day, cell) DO UPDATE SET ms = ms + excluded.ms`
    this.heat.clear()
  }

  private sum(from: number, to: number): VisitSum {
    const s = this.h.sql<Omit<VisitSum, 'middle' | 'peak' | 'opens' | 'went'>>`SELECT COUNT(*) AS visits, COUNT(DISTINCT uid) AS people, COUNT(DISTINCT CASE WHEN first THEN uid END) AS fresh, COUNT(DISTINCT CASE WHEN acct THEN uid END) AS ids, COALESCE(SUM(ms), 0) AS ms, COALESCE(SUM(ms < 60000), 0) AS short
      FROM visits WHERE day BETWEEN ${from} AND ${to} AND adm = 0`[0]
    return {
      ...s,
      middle: this.h.sql<{ ms: number }>`SELECT ms FROM visits WHERE day BETWEEN ${from} AND ${to} AND adm = 0 ORDER BY ms LIMIT 1 OFFSET ${Math.floor(s.visits / 2)}`[0]?.ms ?? 0,
      peak: this.h.sql<{ n: number }>`SELECT COALESCE(MAX(most), 0) AS n FROM presence WHERE slot >= ${startOf(from)} AND slot < ${startOf(to + 1)}`[0].n,
      ...this.h.sql<{ opens: number; went: number }>`SELECT COALESCE(SUM(opens), 0) AS opens, COALESCE(SUM(went), 0) AS went FROM page_opens WHERE day BETWEEN ${from} AND ${to}`[0],
    }
  }
  report(days: number): VisitReport {
    const now = Date.now()
    const had = this.made.get(days)
    if (had && now - had.at < NEW_MS) return had.r
    for (const v of this.open.values()) if (v.dirty) this.save(v)
    this.saveRest()
    const sql: Sql = (strings, ...values) => this.h.sql(strings, ...values)
    const today = indiaDay(now)
    const from = today - days + 1
    const since = Number(this.h.kv('visitsSince')) || now
    const here = new Map<string, Area>()
    for (const p of this.h.players.values()) if (!p.bot && !this.open.get(p.uid)?.adm) here.set(p.uid, areaAt(p.p[0], p.p[1], p.p[2]))
    const inArea = new Map<Area, number>()
    for (const a of here.values()) inArea.set(a, (inArea.get(a) ?? 0) + 1)

    const by = <T extends { day: number }>(rows: T[]) => new Map(rows.map((r) => [r.day, r]))
    const visits = by(sql<{ day: number; people: number; fresh: number; visits: number; ms: number }>`SELECT day, COUNT(DISTINCT uid) AS people, COUNT(DISTINCT CASE WHEN first THEN uid END) AS fresh, COUNT(*) AS visits, SUM(ms) AS ms FROM visits WHERE day >= ${from} AND adm = 0 GROUP BY day`)
    const peaks = by(sql<{ day: number; peak: number }>`SELECT CAST((slot + ${INDIA_MS}) / ${DAY_MS} AS INTEGER) AS day, MAX(most) AS peak FROM presence WHERE slot >= ${startOf(from)} GROUP BY 1`)
    const opens = by(sql<{ day: number; opens: number; went: number }>`SELECT day, SUM(opens) AS opens, SUM(went) AS went FROM page_opens WHERE day >= ${from} GROUP BY day`)
    const daily = Array.from({ length: days }, (_, i): VisitDay => ({ people: 0, fresh: 0, visits: 0, ms: 0, peak: 0, opens: 0, went: 0, ...peaks.get(from + i), ...opens.get(from + i), ...visits.get(from + i), day: from + i }))

    const hours = Array<number>(24).fill(0)
    for (const r of sql<{ h: number; n: number }>`SELECT CAST((slot - ${startOf(today)}) / 3600000 AS INTEGER) AS h, MAX(most) AS n FROM presence WHERE slot >= ${startOf(today)} GROUP BY 1`) hours[r.h] = r.n
    // Time spent in each hour of the week, shared out over the time that hour was counted for
    const spent = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
    const counted = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
    // Day 0 was a Thursday
    const spot = (ts: number) => { const h = Math.floor((ts + INDIA_MS) / 3_600_000); return [(Math.floor(h / 24) + 4) % 7, h % 24] as const }
    for (const r of sql<{ h: number; ms: number }>`SELECT slot / 1800000 AS h, SUM(ms) AS ms FROM presence WHERE slot >= ${startOf(from)} GROUP BY 1`) { const [d, h] = spot(r.h * 1_800_000); spent[d][h] += r.ms }
    for (let t = Math.max(startOf(from), Math.floor(since / 1_800_000) * 1_800_000); t < now; t += 1_800_000) { const [d, h] = spot(t); counted[d][h] += Math.min(t + 1_800_000, now) - Math.max(t, since) }

    const lengths = Array<number>(VISIT_LENGTHS.length + 1).fill(0)
    for (const r of sql<{ m: number; n: number }>`SELECT ms / 60000 AS m, COUNT(*) AS n FROM visits WHERE day >= ${from} AND adm = 0 GROUP BY 1`) { const i = VISIT_LENGTHS.findIndex((x) => r.m < x); lengths[i < 0 ? VISIT_LENGTHS.length : i] += r.n }
    const often = [0, 0, 0, 0]
    for (const r of sql<{ d: number; n: number }>`SELECT d, COUNT(*) AS n FROM (SELECT COUNT(DISTINCT day) AS d FROM visits WHERE day >= ${from} AND adm = 0 GROUP BY uid) GROUP BY d`) often[r.d < 3 ? r.d - 1 : r.d < 5 ? 2 : 3] += r.n

    type N = { name: string; people: number }
    const src = new Map(sql<N>`SELECT src AS name, COUNT(DISTINCT uid) AS people FROM visits WHERE day >= ${from} AND adm = 0 GROUP BY src`.map((r) => [r.name, r.people]))
    const cameBy = new Map(sql<{ name: string; opens: number; went: number }>`SELECT src AS name, SUM(opens) AS opens, SUM(went) AS went FROM page_opens WHERE day >= ${from} GROUP BY src`.map((r) => [r.name, r]))
    const names = new Map(this.h.stalls().map((s) => [s.n, s.name]))
    const plot = new Map([...owners].map(([n, sub]) => [bizAt.get(n) ?? sub, n]))
    const r: VisitReport = {
      days, since,
      now: { people: here.size, areas: [...inArea].map(([id, people]) => ({ id, people })).sort((a, b) => b.people - a.people) },
      sum: this.sum(from, today), was: since <= startOf(from - days) ? this.sum(from - days, from - 1) : null,
      daily, today: hours, week: spent.map((row, d) => row.map((ms, h) => (counted[d][h] ? Math.round((ms / counted[d][h]) * 10) / 10 : -1))), lengths, often,
      areas: sql<{ id: Area; ms: number; people: number }>`SELECT j.key AS id, SUM(j.value) AS ms, COUNT(DISTINCT v.uid) AS people FROM visits v, json_each(v.areas) j WHERE v.day >= ${from} AND v.adm = 0 GROUP BY j.key ORDER BY ms DESC`,
      heat: sql<{ cell: number; ms: number }>`SELECT cell, SUM(ms) AS ms FROM heat WHERE day >= ${from} AND cell < ${HEAT.cols * HEAT.rows} GROUP BY cell`.map((c) => [c.cell, c.ms]),
      stalls: sql<{ biz: string; people: number }>`SELECT biz, COUNT(DISTINCT uid) AS people FROM stall_visits WHERE day >= ${from} GROUP BY biz ORDER BY people DESC LIMIT 20`.map((s) => { const n = plot.get(s.biz); return { name: n === undefined ? 'A stall that closed' : `${names.get(n) ?? 'Stall'}, ${plotFull(n)}`, people: s.people } }),
      deeds: sql<{ id: Deed; people: number; times: number }>`SELECT j.key AS id, COUNT(DISTINCT v.uid) AS people, SUM(j.value) AS times FROM visits v, json_each(v.deeds) j WHERE v.day >= ${from} AND v.adm = 0 GROUP BY j.key ORDER BY people DESC, times DESC`,
      sources: [...new Set([...cameBy.keys(), ...src.keys()])].map((name) => ({ name, opens: cameBy.get(name)?.opens ?? 0, went: cameBy.get(name)?.went ?? 0, people: src.get(name) ?? 0 })).sort((a, b) => b.people - a.people || b.opens - a.opens).slice(0, 20),
      devices: sql<N>`SELECT dev AS name, COUNT(DISTINCT uid) AS people FROM visits WHERE day >= ${from} AND adm = 0 AND dev <> '' GROUP BY 1 ORDER BY 2 DESC`,
      systems: sql<N>`SELECT os AS name, COUNT(DISTINCT uid) AS people FROM visits WHERE day >= ${from} AND adm = 0 AND os <> '' GROUP BY 1 ORDER BY 2 DESC`,
      browsers: sql<N>`SELECT br AS name, COUNT(DISTINCT uid) AS people FROM visits WHERE day >= ${from} AND adm = 0 AND br <> '' GROUP BY 1 ORDER BY 2 DESC`,
      countries: sql<N>`SELECT country AS name, COUNT(DISTINCT uid) AS people FROM visits WHERE day >= ${from} AND adm = 0 AND country <> '' GROUP BY 1 ORDER BY 2 DESC LIMIT 12`,
      towns: sql<N>`SELECT town || CASE WHEN region NOT IN ('', town) THEN ', ' || region ELSE '' END AS name, COUNT(DISTINCT uid) AS people FROM visits WHERE day >= ${from} AND adm = 0 AND town <> '' GROUP BY 1 ORDER BY 2 DESC LIMIT 15`,
      app: sql<{ n: number }>`SELECT COUNT(DISTINCT uid) AS n FROM visits WHERE day >= ${from} AND adm = 0 AND app = 1`[0].n,
      coins: sql<{ kind: CoinKind; got: number; used: number }>`SELECT kind, SUM(MAX(delta, 0)) AS got, SUM(MAX(-delta, 0)) AS used FROM ledger WHERE ts >= ${startOf(from)} GROUP BY kind`,
      joins: this.joins(from, days),
      back: sql<{ day: number; fresh: number; next: number; week: number }>`SELECT f.day, COUNT(*) AS fresh, SUM(EXISTS (SELECT 1 FROM visits v WHERE v.uid = f.uid AND v.day = f.day + 1)) AS next, SUM(EXISTS (SELECT 1 FROM visits v WHERE v.uid = f.uid AND v.day BETWEEN f.day + 1 AND f.day + 7)) AS week
        FROM (SELECT uid, MIN(day) AS day FROM visits WHERE first = 1 AND adm = 0 AND day >= ${from} GROUP BY uid) f GROUP BY f.day ORDER BY f.day DESC LIMIT 30`,
    }
    this.made.set(days, { at: now, r })
    return r
  }
  private joins(from: number, days: number) {
    const by = new Map(this.h.sql<{ day: number; n: number }>`SELECT CAST((ts + ${INDIA_MS}) / ${DAY_MS} AS INTEGER) AS day, COUNT(*) AS n FROM ledger WHERE ts >= ${startOf(from)} AND kind = 'join' GROUP BY 1`.map((r) => [r.day, r.n]))
    return Array.from({ length: days }, (_, i) => ({ day: from + i, people: by.get(from + i) ?? 0 }))
  }

  /** One player's own days, for Settings, Wellbeing. Admins can see theirs too. */
  mine(uid: string): Wellbeing {
    const now = Date.now()
    const v = this.open.get(uid)
    if (v) { this.inApp(v, now); this.save(v) }
    const from = indiaDay(now) - WELL_DAYS + 1
    const days = Array.from({ length: WELL_DAYS }, (_, i) => ({ day: from + i, ms: 0, visits: 0, areas: {} as Record<string, number>, deeds: {} as Record<string, number>, apps: {} as Record<string, number> }))
    const add = (to: Record<string, number>, more: Record<string, number>, part = 1) => { for (const [k, n] of Object.entries(more)) to[k] = (to[k] ?? 0) + n * part }
    for (const r of this.h.sql<{ start: number; end: number; ms: number; areas: string; deeds: string; apps: string }>`SELECT start, end, ms, areas, deeds, apps FROM visits WHERE uid = ${uid} AND end >= ${startOf(from)}`) {
      const shares = dayShares(r.start, r.end)
      for (const { day, share } of shares) {
        const d = days[day - from]
        if (!d) continue
        d.ms += r.ms * share
        d.visits++
        add(d.areas, JSON.parse(r.areas), share)
        add(d.apps, JSON.parse(r.apps), share)
      }
      // When in the visit they did something is not kept, so it goes to the day with most of it
      const most = days[shares.reduce((a, b) => (b.share > a.share ? b : a)).day - from]
      if (most) add(most.deeds, JSON.parse(r.deeds))
    }
    const whole = (o: Record<string, number>) => sorted(o).map(([k, n]) => [k, Math.round(n)])
    return { since: Number(this.h.kv('visitsSince')) || now, appsSince: Number(this.h.kv('appsSince')) || now, days: days.map((d): WellDay => ({ ...d, ms: Math.round(d.ms), areas: whole(d.areas) as [Area, number][], deeds: whole(d.deeds) as [Deed, number][], apps: whole(d.apps) as [AppId, number][] })) }
  }

  /** Single visits, newest first. `q` is part of a name or email, or a wallet. */
  log(q: string, before: number): VisitLog {
    for (const v of this.open.values()) if (v.dirty) this.save(v)
    const like = `%${q.toLowerCase().replace(/[\\%_]/g, '\\$&')}%`
    const hex = q.toLowerCase().replace(/-/g, '')
    const wallet = hex.length === WALLET_LEN && /^[0-9a-f]+$/.test(hex) ? hex : null
    const here = new Set([...this.open.values()].map((v) => v.id))
    const rows = this.h.sql<{ id: number; uid: string; name: string | null; email: string | null; first: number; start: number; end: number; ms: number; src: string; dev: string; os: string; br: string; app: number; areas: string; deeds: string }>`
      SELECT v.id, v.uid, p.name, a.email, v.first, v.start, v.end, v.ms, v.src, v.dev, v.os, v.br, v.app, v.areas, v.deeds FROM visits v LEFT JOIN people p ON p.uid = v.uid LEFT JOIN accounts a ON a.uid = v.uid
      WHERE v.adm = 0 AND (${before} = 0 OR v.id < ${before}) AND (${q} = '' OR substr(v.uid, 1, ${WALLET_LEN}) = ${wallet} OR lower(p.name) LIKE ${like} ESCAPE '\\' OR a.email LIKE ${like} ESCAPE '\\')
      ORDER BY v.id DESC LIMIT ${PAGE + 1}`
    return {
      more: rows.length > PAGE,
      rows: rows.slice(0, PAGE).map(({ uid, ...r }): VisitRow => ({
        ...r, name: r.name ?? 'No name', wallet: walletId(uid), here: here.has(r.id), first: r.first === 1, app: r.app === 1,
        areas: sorted(JSON.parse(r.areas)) as [Area, number][], deeds: sorted(JSON.parse(r.deeds)) as [Deed, number][],
      })),
    }
  }
}
