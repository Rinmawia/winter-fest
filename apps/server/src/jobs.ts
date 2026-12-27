import {
  Anim, type AdminTrip, RIDER_SORTS, type RiderSort, type RiderTrip, type RidersReport, type CoinKind, type Dish, FIREWORK, JOBS, KITCHEN, type JobKind, type JobOffer, type JobPoint, type JobStage, type Link, type MyJob, NO_CARD, type Pos, type Rating, type RiderCard, type ToRate,
  type ServerMsg, type StockItem, ZONE_NAMES, cleanDishes, dishesCost, etaText, fareFor, gateFor, indiaDay, inArena, inKawnchei, isLate, isStars, isTip, nightBonus, FREE_ITEMS, type ItemId, goodPrice, isOnce, isStock, nameOf, pickupOf, storeShut, ratingText, reachable, rideTo, routeMetres, zoneAt,
} from '@winter-fest/shared'
import { WALLET_LEN, walletId } from './biz.ts'

type Sql = <T = Record<string, string | number | boolean | null>>(strings: TemplateStringsArray, ...values: (string | number | boolean | null)[]) => T[]
/** Somebody here, as far as a job cares. */
export interface Who { id: string; uid: string; device?: string; name: string; p: Pos; bot?: unknown }
/** The parts of the hub this needs. */
export interface Host {
  sql: Sql
  players: Map<string, Who>
  links: Link[]
  book(uid: string, delta: number, kind: CoinKind, ref: string): boolean
  coins(uid: string): number
  stockOf(uid: string, item: StockItem): number
  addStock(uid: string, item: StockItem, d: number): void
  owned(uid: string): string[]
  /** Whether this would be a second tent of the same size. */
  tentTwice(uid: string, item: string): boolean
  give(uid: string, key: string): void
  sendTo(id: string, m: ServerMsg): void
  sendAll(uid: string, m: ServerMsg): void
  all(m: ServerMsg): void
  unlink(id: string): void
}

/** One side of a job. They keep their place for a while when their connection drops. */
interface Side { uid: string; id: string; name: string; x: number; y: number; z: number; anim: number; gone: number }
interface Trip {
  id: number
  kind: JobKind
  stage: JobStage
  customer: Side
  rider: Side | null
  dishes?: Dish[]
  /** What the things in it cost, on top of the fare. */
  food: number
  fare: number
  /** On top for the rider at night. Once a request shows it, it stays, however long the trip takes. */
  bonus: number
  metres: number
  from: JobPoint
  to: JobPoint
  until: number
  /** This leg cannot be done before then. */
  soonest: number
  /** How much longer the way is than a straight line, for this leg and for the one after it. */
  bend: number
  next: number
  /** When the customer asked. */
  ts: number
  told: { near?: boolean; seat?: boolean }
  /** Since when the rider stands at the entrance of the No Vehicle Zone and the customer is not there. */
  waits?: number
  /** Riders who gave it back, and are not asked again. */
  no: Set<string>
}

const STEP_MS = 500
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
const listOf = (d: Dish[]) => d.map((x) => `${x.n > 1 ? `${x.n} ` : ''}${nameOf(x.item)}`).join(', ')
const average = (stars: number, n: number): Rating => ({ avg: n ? Math.round((stars / n) * 10) / 10 : 0, n })
/** On a carnival ride, a swing or a gym bar. */
const UP: ReadonlySet<number> = new Set([Anim.seat, Anim.swing, Anim.slide, Anim.pullup, Anim.lift, Anim.fly])

/** Food runs and scooter rides between players: who asked, who took it, how far they are and what it pays. */
export class Jobs {
  trips = new Map<number, Trip>()
  stepAt = 0
  shown = -1
  /** The No Vehicle Zone: nobody rides into Ramhlun North, so riders and customers meet at its entrances. */
  zone = false
  constructor(private h: Host) {}

  static tables(sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS riders (uid TEXT PRIMARY KEY, name TEXT NOT NULL, signed INTEGER NOT NULL, duty INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, earned INTEGER NOT NULL DEFAULT 0, tips INTEGER NOT NULL DEFAULT 0, stars INTEGER NOT NULL DEFAULT 0, rated INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, uid TEXT NOT NULL, rider TEXT, what TEXT NOT NULL, paid INTEGER NOT NULL, fare INTEGER NOT NULL, metres INTEGER NOT NULL, status TEXT NOT NULL, day INTEGER NOT NULL, ts INTEGER NOT NULL, stars INTEGER NOT NULL DEFAULT 0, tip INTEGER NOT NULL DEFAULT 0)`)
    // For a copy of the fest that ran the first version of this
    const add = (table: string, col: string) => { if (!sql.exec(`PRAGMA table_info(${table})`).toArray().some((c) => c.name === col)) sql.exec(`ALTER TABLE ${table} ADD COLUMN ${col} INTEGER NOT NULL DEFAULT 0`) }
    for (const col of ['tips', 'stars', 'rated', 'barred', 'quits']) add('riders', col)
    // `wait` is how long it took to find a rider, `nobody` that there was none
    for (const col of ['stars', 'tip', 'wait', 'nobody', 'bonus']) add('jobs', col)
    sql.exec(`UPDATE jobs SET status = 'rated' WHERE status = 'thanked'`)
    sql.exec(`CREATE INDEX IF NOT EXISTS jobs_rider ON jobs (rider, day)`)
    sql.exec(`CREATE INDEX IF NOT EXISTS jobs_day ON jobs (day)`)
    sql.exec(`DELETE FROM jobs WHERE status != 'open' AND ts < ?`, Date.now() - 60 * 86_400_000)
  }
  /** Jobs live in memory, so whatever a restart cut short is paid back. */
  start() {
    for (const j of this.h.sql<{ id: number; uid: string; paid: number }>`SELECT id, uid, paid FROM jobs WHERE status = 'open'`) this.payBack(j.id, j.uid, j.paid)
  }
  private payBack(id: number, uid: string, n: number) {
    this.h.sql`UPDATE jobs SET status = 'back' WHERE id = ${id}`
    this.h.book(uid, n, 'jobBack', `job:${id}`)
  }

  // ---- Riders ----

  card(uid: string): RiderCard {
    const r = this.h.sql<{ signed: number; duty: number; done: number; earned: number; tips: number }>`SELECT signed * (1 - barred) AS signed, duty, done, earned, tips FROM riders WHERE uid = ${uid}`[0]
    if (!r) return NO_CARD
    const today = this.h.sql<{ n: number }>`SELECT COALESCE(SUM(fare + bonus + tip), 0) AS n FROM jobs WHERE rider = ${uid} AND day = ${indiaDay(Date.now())} AND status IN ('done', 'rated')`[0].n
    return { signed: r.signed > 0, duty: r.duty > 0, done: r.done, earned: r.earned, tips: r.tips, rating: this.rating(uid), today }
  }
  private rating(uid: string): Rating {
    const r = this.h.sql<{ stars: number; rated: number }>`SELECT stars, rated FROM riders WHERE uid = ${uid}`[0]
    return average(r?.stars ?? 0, r?.rated ?? 0)
  }
  signed = (uid: string) => this.h.sql`SELECT 1 AS x FROM riders WHERE uid = ${uid} AND signed = 1 AND barred = 0`.length > 0
  private barred = (uid: string) => this.h.sql`SELECT 1 AS x FROM riders WHERE uid = ${uid} AND barred = 1`.length > 0
  sign(me: Who, on: boolean) {
    if (on && this.barred(me.uid)) return this.h.sendTo(me.id, { t: 'notice', text: 'Hnaruak is not taking you back right now. Ask the fest team.' })
    if (on) this.h.sql`INSERT INTO riders (uid, name, signed, duty, ts) VALUES (${me.uid}, ${me.name}, 1, 1, ${Date.now()}) ON CONFLICT (uid) DO UPDATE SET signed = 1, duty = 1, name = excluded.name`
    else {
      if (this.of(me.uid)?.rider?.uid === me.uid) return this.h.sendTo(me.id, { t: 'notice', text: 'Finish the trip you are on first.' })
      this.h.sql`UPDATE riders SET signed = 0, duty = 0 WHERE uid = ${me.uid}`
    }
    this.h.sendAll(me.uid, { t: 'rider', card: this.card(me.uid) })
    this.tell()
  }
  duty(me: Who, on: boolean) {
    this.h.sql`UPDATE riders SET duty = ${on ? 1 : 0}, name = ${me.name} WHERE uid = ${me.uid} AND signed = 1`
    this.h.sendAll(me.uid, { t: 'rider', card: this.card(me.uid) })
    this.tell()
  }
  /** Everybody here who takes requests now, once for each tab. */
  private onDuty(): Who[] {
    const uids = new Set(this.h.sql<{ uid: string }>`SELECT uid FROM riders WHERE signed = 1 AND duty = 1 AND barred = 0`.map((r) => r.uid))
    return uids.size ? [...this.h.players.values()].filter((p) => !p.bot && uids.has(p.uid)) : []
  }
  riders = () => new Set(this.onDuty().map((p) => p.uid)).size

  // ---- What people see ----

  /** The job somebody is in, on either side. */
  of(uid: string): Trip | undefined {
    for (const t of this.trips.values()) if (t.customer.uid === uid || t.rider?.uid === uid) return t
  }
  private offer = (t: Trip): JobOffer => ({ id: t.id, kind: t.kind, name: t.customer.name, dishes: t.dishes, from: t.from, to: t.to, fare: t.fare, bonus: t.bonus, metres: t.metres, until: t.until })
  /** Requests this rider could take. */
  open(who: Who): JobOffer[] {
    if (this.of(who.uid)) return []
    return [...this.trips.values()].filter((t) => t.stage === 'open' && !t.no.has(who.uid)).map(this.offer)
  }
  mine(uid: string): MyJob | null {
    const t = this.of(uid)
    if (!t) return null
    const role = t.customer.uid === uid ? 'customer' : 'rider'
    const other = role === 'customer' ? t.rider : t.customer
    const go = this.goal(t)
    return {
      ...this.offer(t), role, stage: t.stage,
      ...(other && { other: { id: other.gone ? '' : other.id, name: other.name } }),
      ...(role === 'customer' && t.rider && { rating: this.rating(t.rider.uid) }),
      ...(t.rider && { at: role === 'customer' ? { x: t.rider.x, z: t.rider.z } : { x: go.x, z: go.z }, left: this.left(t, role) }),
      ...(role === 'customer' && { meet: this.meet(t) }),
    }
  }
  private news(t: Trip) {
    for (const s of [t.customer, t.rider]) if (s && !s.gone) this.h.sendAll(s.uid, { t: 'job', job: this.mine(s.uid) })
  }
  private say = (s: Side | null, text: string, good = true) => { if (s && !s.gone) this.h.sendAll(s.uid, { t: 'jobNews', text, good }) }
  /** Tells riders on duty what is waiting, and everybody how many riders there are. */
  tell() {
    const on = this.onDuty()
    for (const p of on) this.h.sendTo(p.id, { t: 'jobs', jobs: this.open(p) })
    const n = new Set(on.map((p) => p.uid)).size
    if (n === this.shown) return
    this.shown = n
    this.h.all({ t: 'riders', n })
  }

  /** The entrance where the customer has to come out to, as long as they are in the No Vehicle Zone and the rider is still to come to them. */
  private meet = (t: Trip): JobPoint | null => (t.kind === 'ride' && t.stage === 'drop' ? null : gateFor(t.customer, this.zone))
  /** Where the rider has to go now. */
  private goal(t: Trip): { x: number; z: number } {
    if (t.kind === 'food' && t.stage !== 'drop') return t.from
    if (t.kind === 'ride' && t.stage === 'drop') return t.to
    return this.meet(t) ?? t.customer
  }
  /** Metres still to go: the customer waits for the food, not for the rider to reach the kitchen. */
  private left(t: Trip, role: MyJob['role']): number {
    const here = dist(t.rider!, this.goal(t)) * t.bend
    return Math.round(here + (role === 'customer' && t.kind === 'food' && t.stage === 'pickup' ? dist(t.from, this.meet(t) ?? t.customer) * t.next : 0))
  }
  /** A new leg begins: how long it is, and the earliest it can be over. */
  private leg(t: Trip) {
    const go = this.goal(t)
    const m = routeMetres(t.rider!, go)
    t.bend = Math.max(1, m / Math.max(1, dist(t.rider!, go)))
    t.soonest = Date.now() + (Math.max(0, m - JOBS.reach) / JOBS.fastest) * 1000
    t.until = Date.now() + JOBS.legMs
    t.told = {}
    t.waits = undefined
  }
  /** The Admin turns the No Vehicle Zone on or off. Trips on their way go on, to and from the entrances. */
  setZone(on: boolean) {
    this.zone = on
    for (const t of this.trips.values()) {
      const gate = t.kind === 'ride' && gateFor(t.to, on)
      if (gate) t.to = gate
      if (t.rider) this.leg(t)
      this.news(t)
    }
    this.tell()
  }

  // ---- Asking and taking ----

  ask(me: Who, m: { kind?: unknown; dishes?: unknown; to?: unknown }) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    if (m.kind !== 'food' && m.kind !== 'ride') return
    if (!reachable(me.p[2])) return no('Riders do not come into the arena.')
    const now = this.of(me.uid)
    if (now) return no(now.customer.uid === me.uid ? 'You already have one on the way. One at a time.' : 'Finish the trip you are on first.')
    const here = { x: me.p[0], z: me.p[2] }
    const spot = (p: { x: number; z: number }): JobPoint => gateFor(p, this.zone) ?? { ...p, name: ZONE_NAMES[zoneAt(p.x, p.z)] }
    let trip: Pick<Trip, 'dishes' | 'food' | 'from' | 'to'>
    if (m.kind === 'food') {
      const dishes = cleanDishes(m.dishes)
      if (!dishes) return no(`Pick up to ${JOBS.portions} things.`)
      const full = dishes.find((d) => isStock(d.item) && this.h.stockOf(me.uid, d.item) + d.n > FIREWORK.most)
      if (full) return no(`Your bag has no room for more ${nameOf(full.item)}.`)
      const owned = this.h.owned(me.uid)
      const twice = dishes.find((d) => (isOnce(d.item) && owned.includes(d.item)) || this.h.tentTwice(me.uid, d.item))
      if (twice) return no(`You already have ${nameOf(twice.item)}.${isStock(twice.item) ? ' Each player can have one of each size.' : ''}`)
      trip = { dishes, food: dishesCost(dishes), from: pickupOf(dishes), to: spot(here) }
    } else {
      const to = rideTo(m.to)
      if (!to) return
      trip = { food: 0, from: spot(here), to: gateFor(to, this.zone) ?? to }
    }
    const metres = routeMetres(trip.from, trip.to)
    if (m.kind === 'ride' && metres < JOBS.shortest) return no(this.zone && inKawnchei(here.z) ? 'Vehicles stay out of Ramhlun North right now. You can walk it.' : 'That is right here. You can walk it.')
    const fare = fareFor(metres)
    const paid = fare + trip.food
    if (this.h.coins(me.uid) < paid) return no(`You need ${paid} coins for that.`)
    const { id } = this.h.sql<{ id: number }>`INSERT INTO jobs (kind, uid, what, paid, fare, metres, status, day, ts) VALUES (${m.kind}, ${me.uid}, ${trip.dishes ? listOf(trip.dishes) : trip.to.name}, ${paid}, ${fare}, ${metres}, 'open', ${indiaDay(Date.now())}, ${Date.now()}) RETURNING id`[0]
    this.h.book(me.uid, -paid, 'job', `job:${id}`)
    const t: Trip = { id, kind: m.kind, stage: 'open', customer: this.side(me), rider: null, ...trip, fare, bonus: isLate(Date.now()) ? nightBonus(fare) : 0, metres, until: Date.now() + JOBS.openMs, soonest: 0, bend: 1.3, next: metres / Math.max(1, dist(trip.from, trip.to)), ts: Date.now(), told: {}, no: new Set() }
    this.trips.set(id, t)
    this.news(t)
    this.tell()
  }
  private side = (p: Who): Side => ({ uid: p.uid, id: p.id, name: p.name, x: p.p[0], y: p.p[1], z: p.p[2], anim: p.p[4], gone: 0 })
  take(me: Who, id: unknown) {
    const no = (text: string) => { this.h.sendTo(me.id, { t: 'notice', text }); this.h.sendTo(me.id, { t: 'jobs', jobs: this.open(me) }) }
    const t = this.trips.get(Number(id))
    if (!this.signed(me.uid)) return no('Sign up at Hnaruak first.')
    if (this.of(me.uid)) return no('Finish the one you have first.')
    if (!t || t.stage !== 'open') return no('Another rider was faster. The next one is yours!')
    if (!reachable(me.p[2])) return no('Leave the arena first.')
    // Nobody pays themselves from a second tab or as a guest next to their ID
    if (me.device && this.h.players.get(t.customer.id)?.device === me.device) return no('That request is your own.')
    t.rider = this.side(me)
    t.stage = 'pickup'
    if (isLate(Date.now())) t.bonus = nightBonus(t.fare)
    this.h.sql`UPDATE jobs SET wait = ${Date.now() - t.ts} WHERE id = ${t.id} AND wait = 0`
    this.leg(t)
    const r = this.rating(me.uid)
    const who = r.n ? `${me.name} (${ratingText(r)} ★)` : me.name
    this.say(t.customer, t.kind === 'food' ? `Rider found! ${who} is off to ${t.from === KITCHEN ? '' : 'the '}${t.from.name}. Your order comes ${etaText(this.left(t, 'customer'))}.` : `Driver found! ${who} reaches you ${etaText(this.left(t, 'customer'))}. Look for the arrow.`)
    this.news(t)
    this.tell()
  }
  private quit(uid: string) { this.h.sql`UPDATE riders SET quits = quits + 1 WHERE uid = ${uid}` }
  /** Either side calls it off. */
  off(me: Who) {
    const t = this.of(me.uid)
    if (!t) return
    if (t.rider?.uid === me.uid) {
      t.no.add(me.uid)
      this.quit(me.uid)
      return this.reopen(t, `${me.name} had to give up your ${t.kind === 'food' ? 'order' : 'ride'}. Looking for another rider.`)
    }
    if (t.stage === 'drop') {
      if (t.kind === 'food') return this.h.sendTo(me.id, { t: 'notice', text: 'Your order is already on its way, so it can no longer be called off.' })
      // Getting off early is fine, but the rider did the work
      return this.finish(t)
    }
    this.refund(t, 'You called it off. Your coins are back.', `${t.customer.name} called it off. You are free for the next one.`)
  }
  /** The last trip this customer has not rated yet, if it was not long ago. */
  unrated(uid: string): ToRate | null {
    const j = this.h.sql<{ id: number; kind: JobKind; name: string; status: string }>`SELECT j.id, j.kind, j.status, r.name FROM jobs j JOIN riders r ON r.uid = j.rider WHERE j.uid = ${uid} AND j.status IN ('done', 'rated') AND j.ts > ${Date.now() - JOBS.rateMs} ORDER BY j.id DESC LIMIT 1`[0]
    return j?.status === 'done' ? { id: j.id, kind: j.kind, name: j.name } : null
  }
  /** Stars, and a tip that goes from the customer to the rider. Once for each trip. */
  rate(me: Who, m: { id?: unknown; stars?: unknown; tip?: unknown }) {
    const { stars, tip } = m
    const id = Number(m.id) || 0
    if (!isStars(stars) || !isTip(tip)) return
    if (tip && this.h.coins(me.uid) < tip) return this.h.sendTo(me.id, { t: 'notice', text: `You need ${tip} coins for that tip.` })
    const j = this.h.sql<{ rider: string }>`UPDATE jobs SET status = 'rated', stars = ${stars}, tip = ${tip} WHERE id = ${id} AND uid = ${me.uid} AND status = 'done' AND ts > ${Date.now() - JOBS.rateMs} RETURNING rider`[0]
    this.h.sendAll(me.uid, { t: 'jobRated', id })
    if (!j) return
    this.h.sql`UPDATE riders SET stars = stars + ${stars}, rated = rated + 1, tips = tips + ${tip}, earned = earned + ${tip} WHERE uid = ${j.rider}`
    if (tip) {
      this.h.book(me.uid, -tip, 'tip', `job:${id}`)
      this.h.book(j.rider, tip, 'tipPay', `job:${id}`)
    }
    this.h.sendAll(j.rider, { t: 'rider', card: this.card(j.rider) })
    // Who gave few stars stays between them and the fest
    const from = stars > 3 || tip ? `${me.name} gave you` : 'You got'
    this.h.sendAll(j.rider, { t: 'jobNews', text: `${from} ${stars} star${stars > 1 ? 's' : ''}${tip ? ` and a ${tip} coin tip` : ''}!`.replace(/!$/, stars > 3 || tip ? '!' : '.'), good: true })
  }

  // ---- How a job ends ----

  private close(t: Trip) {
    this.trips.delete(t.id)
    if (t.kind === 'ride' && t.rider) this.letOff(t)
    for (const s of [t.customer, t.rider]) if (s) this.h.sendAll(s.uid, { t: 'job', job: null })
  }
  private letOff(t: Trip) {
    if (this.h.links.some((l) => l.kind === 'ride' && l.follower === t.customer.id)) this.h.unlink(t.customer.id)
  }
  private refund(t: Trip, customer: string, rider = '') {
    this.close(t)
    this.payBack(t.id, t.customer.uid, t.fare + t.food)
    this.say(t.customer, customer, false)
    if (rider) this.say(t.rider, rider, false)
    this.tell()
  }
  /** The rider gave up or got lost: somebody else may have it, from where things stand now. */
  private reopen(t: Trip, why: string) {
    if (t.kind === 'ride') {
      this.letOff(t)
      t.from = gateFor(t.customer, this.zone) ?? { x: t.customer.x, z: t.customer.z, name: ZONE_NAMES[zoneAt(t.customer.x, t.customer.z)] }
    }
    const was = t.rider
    t.rider = null
    t.stage = 'open'
    t.until = Date.now() + JOBS.openMs
    t.told = {}
    t.waits = undefined
    if (was) this.h.sendAll(was.uid, { t: 'job', job: null })
    this.say(t.customer, why, false)
    this.news(t)
    this.tell()
  }
  /** Everything in the order goes to the customer. Returns the free things, which only their own page keeps. */
  private hand(t: Trip): ItemId[] {
    const { uid } = t.customer
    const owned = this.h.owned(uid)
    let back = 0
    for (const { item, n } of t.dishes ?? []) {
      // They got the same tent some other way while this was on its way
      if (this.h.tentTwice(uid, item)) back += goodPrice(item)! * n
      else if (isStock(item)) {
        this.h.addStock(uid, item, Math.min(n, Math.max(0, FIREWORK.most - this.h.stockOf(uid, item))))
        // The first tank comes with it, as in the Store
        if (item === 'divingGear') this.h.addStock(uid, 'gasTank', n)
      }
      else if (goodPrice(item)) {
        // Somebody gave them one while this was on its way
        if (owned.includes(item)) back += goodPrice(item)!
        else this.h.give(uid, item)
      }
    }
    if (back) {
      this.h.book(uid, back, 'jobBack', `job:${t.id}:twice`)
      this.say(t.customer, 'You already had part of your order, so those coins are back.')
    }
    return FREE_ITEMS.filter((i) => t.dishes?.some((d) => d.item === i))
  }
  /** No rider took it, and up on the hill there is no Store to go to instead. */
  private help(t: Trip) {
    this.close(t)
    const free = this.hand(t)
    this.h.sql`UPDATE jobs SET status = 'sent', nobody = 1 WHERE id = ${t.id}`
    this.h.sendAll(t.customer.uid, { t: 'jobDone', id: t.id, kind: t.kind, role: 'customer', name: 'The Store', fare: t.fare, free, helped: true })
    this.tell()
  }
  /** Done: the order goes in the bag, the rider gets paid. */
  private finish(t: Trip) {
    const r = t.rider!
    this.close(t)
    const free = this.hand(t)
    this.h.sql`UPDATE jobs SET status = 'done', rider = ${r.uid}, bonus = ${t.bonus}, day = ${indiaDay(Date.now())} WHERE id = ${t.id}`
    this.h.sql`UPDATE riders SET done = done + 1, earned = earned + ${t.fare + t.bonus}, name = ${r.name} WHERE uid = ${r.uid}`
    // What the customer paid went to the fest. The rider's pay comes from the fest, right away, and
    // there is no limit on trips. The late night bonus is the one part no customer paid: those are new coins
    this.h.book(r.uid, t.fare, 'fare', `job:${t.id}`)
    if (t.bonus) this.h.book(r.uid, t.bonus, 'late', `job:${t.id}`)
    this.h.sendAll(r.uid, { t: 'rider', card: this.card(r.uid) })
    this.h.sendAll(r.uid, { t: 'jobDone', id: t.id, kind: t.kind, role: 'rider', name: t.customer.name, fare: t.fare, bonus: t.bonus })
    this.h.sendAll(t.customer.uid, { t: 'jobDone', id: t.id, kind: t.kind, role: 'customer', name: r.name, fare: t.fare, free })
    this.tell()
  }

  // ---- For the Admin ----

  report(q: string, days: number, by: RiderSort): RidersReport {
    const today = indiaDay(Date.now())
    const from = today - days + 1
    const s = this.h.sql<{ asked: number; food: number; ride: number; nobody: number; off: number; fares: number; bonus: number; tips: number; metres: number; wait: number; workers: number; stars: number; rated: number }>`
      SELECT COUNT(*) AS asked, COALESCE(SUM(ok AND kind = 'food'), 0) AS food, COALESCE(SUM(ok AND kind = 'ride'), 0) AS ride, COALESCE(SUM(nobody), 0) AS nobody, COALESCE(SUM(status = 'back' AND nobody = 0), 0) AS off,
        COALESCE(SUM(ok * fare), 0) AS fares, COALESCE(SUM(bonus), 0) AS bonus, COALESCE(SUM(tip), 0) AS tips, COALESCE(SUM(ok * metres), 0) AS metres, COALESCE(AVG(NULLIF(wait, 0)), 0) AS wait, COUNT(DISTINCT CASE WHEN ok THEN rider END) AS workers,
        COALESCE(SUM(stars), 0) AS stars, COALESCE(SUM(stars > 0), 0) AS rated
      FROM (SELECT *, status IN ('done', 'rated') AS ok FROM jobs WHERE day >= ${from})`[0]
    const { stars, rated, ...sum } = s
    const by_day = new Map(this.h.sql<{ day: number; food: number; ride: number; coins: number }>`SELECT day, SUM(kind = 'food') AS food, SUM(kind = 'ride') AS ride, SUM(fare + bonus + tip) AS coins FROM jobs WHERE day >= ${from} AND status IN ('done', 'rated') GROUP BY day`.map((d) => [d.day, d]))
    const hours = Array<number>(24).fill(0)
    for (const h of this.h.sql<{ h: number; n: number }>`SELECT ((ts + 19800000) / 3600000) % 24 AS h, COUNT(*) AS n FROM jobs WHERE day >= ${from} GROUP BY h`) hours[h.h] = h.n
    const like = `%${q.toLowerCase().replace(/[\\%_]/g, '\\$&')}%`
    const here = new Set([...this.h.players.values()].map((p) => p.uid))
    const found = this.h.sql<{ n: number }>`SELECT COUNT(*) AS n FROM riders r LEFT JOIN accounts a ON a.uid = r.uid WHERE lower(r.name) LIKE ${like} ESCAPE '\\' OR a.email LIKE ${like} ESCAPE '\\'`[0].n
    const riders = this.h.sql<{ uid: string; name: string; email: string | null; signed: number; duty: number; barred: number; ts: number; last: number | null; done: number; earned: number; tips: number; stars: number; rated: number; quits: number; trips: number; pay: number }>`
      SELECT r.*, a.email, j.last, COALESCE(j.trips, 0) AS trips, COALESCE(j.pay, 0) AS pay FROM riders r LEFT JOIN accounts a ON a.uid = r.uid
        LEFT JOIN (SELECT rider, MAX(ts) AS last, SUM(day >= ${from}) AS trips, SUM(CASE WHEN day >= ${from} THEN fare + bonus + tip ELSE 0 END) AS pay FROM jobs WHERE status IN ('done', 'rated') GROUP BY rider) j ON j.rider = r.uid
      WHERE lower(r.name) LIKE ${like} ESCAPE '\\' OR a.email LIKE ${like} ESCAPE '\\'
      ORDER BY CASE ${by in RIDER_SORTS ? by : 'trips'} WHEN 'earned' THEN COALESCE(j.pay, 0) WHEN 'low' THEN CASE WHEN r.rated > 0 THEN -1.0 * r.stars / r.rated ELSE -9 END WHEN 'quits' THEN r.quits WHEN 'new' THEN r.ts ELSE COALESCE(j.trips, 0) END DESC, r.done DESC, r.ts DESC LIMIT 100`
    return {
      days,
      now: {
        duty: this.riders(), signed: this.h.sql<{ n: number }>`SELECT COUNT(*) AS n FROM riders WHERE signed = 1 AND barred = 0`[0].n,
        trips: [...this.trips.values()].map((t): AdminTrip => ({ id: t.id, kind: t.kind, what: t.dishes ? listOf(t.dishes) : t.to.name, customer: t.customer.name, rider: t.rider?.name ?? null, fare: t.fare, stage: t.stage, ts: t.ts })),
      },
      sum: { ...sum, rating: average(stars, rated) },
      daily: Array.from({ length: days }, (_, i) => by_day.get(from + i) ?? { day: from + i, food: 0, ride: 0, coins: 0 }),
      hours, found,
      riders: riders.map((r) => ({ wallet: walletId(r.uid), name: r.name, email: r.email, here: here.has(r.uid), duty: r.duty > 0, signed: r.signed > 0, barred: r.barred > 0, since: r.ts, last: r.last, done: r.done, earned: r.earned, tips: r.tips, rating: average(r.stars, r.rated), quits: r.quits, trips: r.trips, pay: r.pay })),
      pairs: this.h.sql<{ rider: string; customer: string; n: number; coins: number }>`SELECT r.name AS rider, COALESCE(p.name, 'Unknown') AS customer, COUNT(*) AS n, SUM(j.fare + j.bonus + j.tip) AS coins FROM jobs j JOIN riders r ON r.uid = j.rider LEFT JOIN people p ON p.uid = j.uid WHERE j.day >= ${from} AND j.status IN ('done', 'rated') GROUP BY j.rider, j.uid HAVING COUNT(*) >= 5 ORDER BY n DESC LIMIT 10`,
    }
  }
  /** A rider by the wallet the Admin shows. */
  find(wallet: string): string | undefined {
    const hex = wallet.toLowerCase().replace(/-/g, '')
    return this.h.sql<{ uid: string }>`SELECT uid FROM riders WHERE substr(uid, 1, ${WALLET_LEN}) = ${hex}`[0]?.uid
  }
  tripsOf(uid: string): RiderTrip[] {
    return this.h.sql<{ [K in keyof RiderTrip]: RiderTrip[K] }>`SELECT j.id, j.kind, j.what, COALESCE(p.name, 'Unknown') AS customer, j.fare, j.bonus, j.tip, j.stars, j.metres, j.ts FROM jobs j LEFT JOIN people p ON p.uid = j.uid WHERE j.rider = ${uid} AND j.status IN ('done', 'rated') ORDER BY j.ts DESC LIMIT 30`
  }
  /** Sends a rider home until they are let back. A trip they are on goes to somebody else. */
  bar(uid: string, on: boolean): boolean {
    if (!this.h.sql`UPDATE riders SET barred = ${on ? 1 : 0} WHERE uid = ${uid} RETURNING uid`.length) return false
    const t = this.of(uid)
    if (on && t?.rider?.uid === uid) {
      t.no.add(uid)
      this.reopen(t, `${t.rider.name} cannot finish your ${t.kind === 'food' ? 'order' : 'ride'}. Looking for another rider.`)
    }
    this.h.sendAll(uid, { t: 'rider', card: this.card(uid) })
    this.h.sendAll(uid, { t: 'notice', text: on ? 'Hnaruak has paused you as a rider. Ask the fest team if you think this is wrong.' : 'You can ride for Hnaruak again!' })
    this.tell()
    return true
  }
  /** Ends a trip that hangs, with the customer's coins back. */
  cancel(id: number): boolean {
    const t = this.trips.get(id)
    if (t) this.refund(t, 'The fest team called it off. Your coins are back.', 'The fest team called this trip off. You are free for the next one.')
    return t !== undefined
  }
  /** Takes back unfair stars. The tip stays with the rider. */
  unrate(id: number): boolean {
    const j = this.h.sql<{ rider: string; stars: number }>`SELECT rider, stars FROM jobs WHERE id = ${id} AND stars > 0`[0]
    if (!j) return false
    this.h.sql`UPDATE jobs SET stars = 0 WHERE id = ${id}`
    this.h.sql`UPDATE riders SET stars = stars - ${j.stars}, rated = rated - 1 WHERE uid = ${j.rider}`
    this.h.sendAll(j.rider, { t: 'rider', card: this.card(j.rider) })
    return true
  }

  // ---- Coming and going ----

  /** Somebody came in: a job that waited for them goes on. Called before their welcome is put together. */
  enter(me: Who) {
    const t = this.of(me.uid)
    if (t) for (const s of [t.customer, t.rider]) if (s?.uid === me.uid && !this.h.players.get(s.id)) {
      Object.assign(s, { ...this.side(me), x: s.x, y: s.y, z: s.z })
      const other = s === t.customer ? t.rider : t.customer
      if (other && !other.gone) this.h.sendAll(other.uid, { t: 'job', job: this.mine(other.uid) })
    }
  }
  /** Once they are in the list of players, as a rider or not. */
  came(uid: string) {
    if (this.signed(uid)) this.tell()
  }
  leave(me: Who) {
    const t = this.of(me.uid)
    if (t) for (const s of [t.customer, t.rider]) if (s?.id === me.id) {
      // Another tab of theirs carries on
      const tab = [...this.h.players.values()].find((p) => p.uid === me.uid && p.id !== me.id)
      if (tab) Object.assign(s, { id: tab.id })
      else s.gone = Date.now()
    }
    if (this.signed(me.uid)) this.tell()
  }

  tick() {
    const now = Date.now()
    if (now - this.stepAt < STEP_MS) return
    this.stepAt = now
    for (const t of [...this.trips.values()]) this.step(t, now)
  }
  private step(t: Trip, now: number) {
    const { customer: c, rider: r } = t
    for (const s of [c, r]) {
      const p = s && !s.gone && this.h.players.get(s.id)
      // In a match they stand far away behind the stage: what counts is where they went in
      if (p && !inArena(p.p[2])) { s.x = p.p[0]; s.y = p.p[1]; s.z = p.p[2]; s.anim = p.p[4] }
    }
    const lost = (s: Side) => s.gone > 0 && now - s.gone > JOBS.graceMs
    if (t.stage === 'open') {
      if (t.kind === 'food' && !c.gone && storeShut(c.x, c.z) && (now > t.until || (now - (t.until - JOBS.openMs) > JOBS.helpMs && !this.onDuty().some((p) => p.uid !== c.uid && !t.no.has(p.uid) && !this.of(p.uid))))) return this.help(t)
      if (now > t.until) this.h.sql`UPDATE jobs SET nobody = 1 WHERE id = ${t.id}`
      if (now > t.until || lost(c)) this.refund(t, 'No rider was free this time. Your coins are back.')
      return
    }
    if (!r) return
    if (lost(c)) {
      if (t.stage === 'drop') return this.finish(t)
      return this.refund(t, '', `${c.name} left the fest. You are free for the next one.`)
    }
    if (lost(r) || now > t.until) {
      this.say(r, 'That took too long, so the job went to somebody else.', false)
      t.no.add(r.uid)
      this.quit(r.uid)
      return this.reopen(t, `${r.name} did not make it. Looking for another rider.`)
    }
    if (c.gone || r.gone) return
    const left = this.left(t, 'customer')
    this.h.sendAll(c.uid, { t: 'jobAt', x: r.x, z: r.z, left, meet: this.meet(t) })
    const go = this.goal(t)
    this.h.sendAll(r.uid, { t: 'jobAt', x: go.x, z: go.z, left: this.left(t, 'rider') })
    const far = dist(r, go)
    // The passenger sits on the scooter, unless they came back from a lost connection
    if (t.kind === 'ride' && t.stage === 'drop' && !this.h.links.some((l) => l.kind === 'ride' && l.follower === c.id)) this.board(t)
    const meeting = t.kind === 'ride' ? t.stage === 'pickup' : t.stage === 'drop'
    if (meeting && !t.told.near && far < JOBS.nearby) {
      t.told.near = true
      this.say(c, t.kind === 'food' ? `${r.name} is close by with your order!${this.meet(t) ? ' Come out to the entrance to get it.' : ''}` : `${r.name} is close by. ${this.meet(t) ? 'Come out to the entrance' : 'Get ready'} to hop on!`)
    }
    if (far > JOBS.reach + (t.kind === 'ride' && t.stage === 'drop' ? 2 : 0) || now < t.soonest) return
    if (meeting && Math.abs(r.y - c.y) > 3) return
    if (!this.meet(t)) t.waits = undefined
    // At the entrance of the No Vehicle Zone the rider waits outside until the customer is there too
    if (meeting && this.zone && (dist(r, c) > JOBS.reach || inKawnchei(r.z))) {
      if (inKawnchei(r.z)) return
      if (!t.waits) {
        t.waits = now
        t.until = Math.max(t.until, now + JOBS.waitMs + 10_000)
        this.say(c, `${r.name} is waiting at the ${this.meet(t)?.name ?? 'entrance'} ${t.kind === 'food' ? 'with your order' : 'for you'}. Vehicles cannot come in.`)
        this.say(r, `Wait here for ${c.name}. They were told to come out.`)
      }
      if (now - t.waits < JOBS.waitMs) return
      // Nobody rides for nothing because their customer does not come
      if (t.kind === 'ride') return this.refund(t, 'You did not come to the entrance, so your driver left. Your coins are back.', `${c.name} did not come out. You are free for the next one.`)
      this.say(c, `${r.name} could not wait any longer and sent your order in with a friend.`)
    }
    if (t.kind === 'ride' && t.stage === 'pickup' && UP.has(c.anim)) {
      if (!t.told.seat) { t.told.seat = true; this.say(c, 'Your driver is here. Get up from where you are to hop on.'); this.say(r, `${c.name} is on a ride. They were told you are here.`) }
      return
    }
    if (t.stage === 'drop') return this.finish(t)
    t.stage = 'drop'
    this.leg(t)
    if (t.kind === 'food') {
      this.say(c, `Order picked up! ${r.name} is with you ${etaText(this.left(t, 'customer'))}.`)
      this.say(r, `You have the order. Bring it to ${c.name}.`)
    } else {
      this.board(t)
      this.say(c, `You are on! ${t.to.name} ${etaText(this.left(t, 'customer'))}.`)
      this.say(r, `${c.name} is on the back. Take them to ${t.to.name}.`)
    }
    this.news(t)
  }
  private board(t: Trip) {
    this.h.unlink(t.customer.id)
    this.h.unlink(t.rider!.id)
    const link: Link = { kind: 'ride', leader: t.rider!.id, follower: t.customer.id }
    this.h.links.push(link)
    this.h.all({ t: 'link', link })
  }
}
