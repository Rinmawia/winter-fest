import {
  inSchool, BOATS, CRAFTS, DOCKS, FISHING, RODS, type Caught, type ClientMsg, type CoinKind, type Dive, DIVES, DIVE, DIVE_ITEM, airOf, isDiveKit, depthAt, hill, type InBucket, type Craft, type FishId, type ItemId, type Pos, type RodItem, type ServerMsg, type StockItem,
  BUCKETS_FULL, type BucketItem, bucketRoom, fishWorth, kgText, FISH, castSpot, craftAt, fishy, isKayak, isRod, keepAfloat, launchSpot, luckyFish, inZone, pullOf, type Pull, luckyScoop, scoopSpot, SCOOP, zoneAt,
  type Cargo, type CraftKind, FLOATY, FLOATY_SLOTS, type FlowerItem, anchoredAt, LYING, STAND, type Stood, floatOf, fromCraft, holderAt, standSpot, canTake, isCargo, isFloaty, isFlower, isStock, isToy, ashore,
} from '@winter-fest/shared'

/** A craft without whose it is, and who put what into it. */
export const nameless = ({ owner: _, held: __, cargo, ...c }: Craft): Craft => ({ ...c, ...(cargo && { cargo: cargo.map((x) => x && { ...x, by: '', name: '' }) }) })
interface Who { id: string; uid: string; tag: string; name: string; p: Pos; hold: ItemId | null; bot?: unknown }
interface Host {
  sql: <T = Record<string, string | number | null>>(q: TemplateStringsArray, ...v: (string | number | null)[]) => T[]
  players: Map<string, Who>
  sendTo(id: string, m: ServerMsg): void
  sendAll(uid: string, m: ServerMsg): void
  all(m: ServerMsg): void
  stockOf(uid: string, item: StockItem): number
  book(uid: string, delta: number, kind: CoinKind, ref: string): boolean
  addStock(uid: string, item: StockItem, d: number, wilts?: number): void
  /** When the flower that is given away next wilts. */
  freshest(uid: string, item: FlowerItem): number | undefined
  /** Somebody's Bluetooth speaker onto a floaty, or off it and onto the bank. False when that cannot be. */
  speakerOn(me: Who, craft: number, at: { x: number; z: number; ry: number }): boolean
  speakerOff(craft: number, at: { x: number; z: number }, uid?: string): void
  /** How many buckets of a kind they have standing around, and what to do when the fish in them changed. */
  bucketsOut(uid: string, kind: BucketItem): number
  fishMoved(uid: string): void
}
/** A line in the water. `bite` is when something pulls. */
interface Line { rod: RodItem; at: [number, number]; from: [number, number]; bite: number; /** It landed among the school of big fish, which may have swum on by the time one bites. */ school: boolean; /** What is on the hook, and when they were told, from the bite on. */ on?: { fish: FishId; kg: number; pull: Pull; at: number } }
const r2 = (n: number) => Math.round(n * 100) / 100
const between = ([a, b]: readonly [number, number]) => a + Math.random() * (b - a)

/** What the server alone knows of something in a slot: the row it is kept in, so that a restart loses nothing. */
interface Load { row: number; uid: string; wilts: number | null }

/** The riverside: who fishes and what they catch, the fish in people's buckets, the kayaks, and the two boats with the line for them. */
export class River {
  private lines = new Map<string, Line>()
  /** Rods that stand and fish by themselves, by player, and when something bites next. */
  private stood = new Map<string, Stood & { next: number }>()
  private crafts = new Map<number, Craft>(DOCKS.map((d, id) => [id, { id, kind: 'boat', crew: [null, null, null, null], p: [d.x, d.z, d.ry] }]))
  /** Who waits for a boat, first come first served. */
  private line: string[] = []
  private next = BOATS.count
  /** Who is under water. `full` is what their tank held when they went down, `since` when that was, and `saved` when it was last written down. */
  private dives = new Map<string, Dive & { uid: string; since: number; full: number; saved: number }>()
  /** When each player last dipped their net scoop in. */
  private scoops = new Map<string, number>()
  /** Whose each floaty is, what is in its slots, and since when nobody is on it. */
  private floaties = new Map<number, { uid: string; loads: (Load | null)[]; empty: number }>()
  constructor(private h: Host) {}

  static tables(sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS fish (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, fish TEXT NOT NULL, kg REAL NOT NULL, at INTEGER NOT NULL)`)
    sql.exec(`CREATE INDEX IF NOT EXISTS fish_uid ON fish (uid)`)
    // The heaviest of each kind somebody ever caught, kept or not
    sql.exec(`CREATE TABLE IF NOT EXISTS fish_best (uid TEXT NOT NULL, fish TEXT NOT NULL, kg REAL NOT NULL, PRIMARY KEY (uid, fish))`)
    // What lies in the slots of floaties
    sql.exec(`CREATE TABLE IF NOT EXISTS floaty_cargo (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, item TEXT NOT NULL, wilts INTEGER)`)
    // Seconds of air in the gas tank somebody opened
    sql.exec(`CREATE TABLE IF NOT EXISTS tanks (uid TEXT PRIMARY KEY, air REAL NOT NULL)`)
  }
  /** A restart clears the river, so whatever lay on a floaty is back with whoever put it there. */
  start() {
    for (const c of this.h.sql<{ uid: string; item: string; wilts: number | null }>`SELECT uid, item, wilts FROM floaty_cargo`) if (isStock(c.item)) this.h.addStock(c.uid, c.item, 1, c.wilts ?? undefined)
    this.h.sql`DELETE FROM floaty_cargo`
  }
  welcome = (uid: string) => ({ crafts: this.list(), boatLine: this.line, lines: [...this.lines].map(([id, l]) => ({ id, at: l.at })), stood: this.standing(), bucket: this.bucket(uid), sellAt: this.sellAt(uid), dives: Object.fromEntries([...this.dives].map(([id, d]) => [id, { kit: d.kit, until: d.until }])), tank: this.tank(uid) })
  list = () => [...this.crafts.values()]
  /** The river as it looks now, for a moment to keep: without what would find somebody again. */
  look = () => ({ crafts: this.list().map((c) => nameless({ ...c, p: this.where(c) })), lines: [...this.lines].map(([id, l]) => ({ id, at: l.at })), stood: this.standing(), dives: Object.fromEntries([...this.dives].map(([id, d]) => [id, { kit: d.kit, until: d.until }])) })
  under = (id: string) => this.dives.has(id)
  casts = (id: string) => this.lines.has(id)
  bucket = (uid: string): Caught[] => this.h.sql<{ id: number; fish: string; kg: number; at: number }>`SELECT id, fish, kg, at FROM fish WHERE uid = ${uid} ORDER BY id DESC LIMIT ${BUCKETS_FULL}`.map((f) => ({ ...f, fish: f.fish as FishId }))
  private say = (id: string, text: string) => this.h.sendTo(id, { t: 'notice', text })

  // ---- Fishing ----

  cast(me: Who, m: Extract<ClientMsg, { t: 'cast' }>) {
    if (!isRod(me.hold) || this.h.stockOf(me.uid, me.hold) < 1 || this.stood.get(me.id)?.rod === me.hold) return
    // Out on the water from a kayak, and from a floaty once they sit up (Rin, 2026-12-28)
    const c = this.craftOf(me.id)
    if (c && (c.kind === 'boat' || (isFloaty(c.kind) && LYING.has(me.p[4])))) return
    const { x, z } = m
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x - me.p[0], z - me.p[2]) > FISHING.reach + 2 || !fishy(x, z) || !castSpot(me.p[0], me.p[2], Math.atan2(x - me.p[0], z - me.p[2]))) return
    this.lines.set(me.id, { rod: me.hold, at: [r2(x), r2(z)], from: [me.p[0], me.p[2]], bite: Date.now() + between(RODS[me.hold].wait) * 1000, school: inSchool(x, z, Date.now()) })
    this.h.all({ t: 'line', id: me.id, at: [r2(x), r2(z)] })
  }
  private wind(id: string) {
    if (this.lines.delete(id)) this.h.all({ t: 'line', id, at: null })
  }
  castOff = (me: Who) => this.wind(me.id)
  private standing = () => Object.fromEntries([...this.stood].map(([id, { next: _, ...s }]) => [id, s]))
  /** The rod in their hand goes on without them, or comes back into the bag. */
  stand(me: Who, on: unknown) {
    if (on !== true) return this.takeUp(me.id)
    const l = this.lines.get(me.id)
    if (!l || l.on) return
    const c = this.craftOf(me.id)
    const p = c ? holderAt(c, c.crew.indexOf(me.id)) : standSpot(me.p[0], me.p[1], me.p[2], l.at)
    if (!p) return
    const [x, z, ry] = c ? this.where(c) : [0, 0, 0]
    const at = c ? fromCraft({ x, z, ry }, ...l.at) : l.at
    this.wind(me.id)
    const s: Stood = { rod: l.rod, ...(c && { craft: c.id }), p: [r2(p[0]), r2(p[1]), r2(p[2])], at: [r2(at[0]), r2(at[1])] }
    this.stood.set(me.id, { ...s, next: Date.now() + between(RODS[l.rod].wait) * 1000 })
    this.h.all({ t: 'stood', id: me.id, s })
  }
  private takeUp(id: string) {
    if (this.stood.delete(id)) this.h.all({ t: 'stood', id, s: null })
  }
  /** Something nibbles at a rod that stands. Now and then it stays on, if there is room for it in a bucket. */
  private nibble(me: Who, s: Stood) {
    if (this.h.stockOf(me.uid, s.rod) < 1) return this.takeUp(me.id)
    if (Math.random() >= STAND.luck || !this.room(me.uid)) return
    const c = s.craft === undefined ? null : this.crafts.get(s.craft)
    const [x, z, ry] = c ? this.where(c) : [0, 0, 0]
    const at = floatOf(s, c ? { x, z, ry } : null)
    const { fish, kg } = luckyFish(s.rod, Math.random(), Math.random(), inSchool(at.x, at.z, Date.now()))
    this.h.all({ t: 'landed', id: me.id, fish, kg, ...this.keep(me, fish, kg), alone: true })
  }
  reel(me: Who, at: unknown) {
    const l = this.lines.get(me.id)
    if (!l) return
    this.wind(me.id)
    if (!l.on) return this.h.sendTo(me.id, { t: 'lost', why: 'early' })
    const { fish, kg, pull } = l.on
    // Their needle began a little after ours, and their word takes a moment to get here
    const gone = Date.now() - l.on.at
    if (typeof at !== 'number' || !(at >= 0 && at <= gone + 100 && at >= gone - 2500) || !inZone(pull, at)) return this.h.sendTo(me.id, { t: 'lost', why: 'slip' })
    this.h.all({ t: 'landed', id: me.id, fish, kg, ...this.keep(me, fish, kg) })
  }
  /** One sweep of the net scoop in the shallows. */
  scoop(me: Who, m: Extract<ClientMsg, { t: 'scoop' }>) {
    const now = Date.now()
    if (me.hold !== 'scoopNet' || this.h.stockOf(me.uid, 'scoopNet') < 1 || this.craftOf(me.id) || now - (this.scoops.get(me.id) ?? 0) < SCOOP.ms - 200) return
    const [x, y, z] = me.p
    if (!Number.isFinite(m.x) || !Number.isFinite(m.z)) return
    // A step may still be on its way, so the way they look is taken from the place itself
    const at = scoopSpot(x, y, z, Math.atan2(m.x - x, m.z - z))
    if (!at || Math.hypot(at.x - m.x, at.z - m.z) > 1.5) return
    this.scoops.set(me.id, now)
    const c = Math.random() < SCOOP.luck ? luckyScoop(Math.random(), Math.random()) : null
    this.h.all({ t: 'scooped', id: me.id, at: [r2(at.x), r2(at.z)], got: c && { ...c, ...this.keep(me, c.fish, c.kg) } })
  }
  private room = (uid: string) => this.bucket(uid).length < bucketRoom((b) => this.h.stockOf(uid, b) + this.h.bucketsOut(uid, b))
  /** A catch goes into the bucket if there is room, and into the list of the heaviest. */
  private keep(me: Who, fish: FishId, kg: number): { kept: boolean; best?: true } {
    const kept = this.room(me.uid)
    if (kept) {
      this.h.sql`INSERT INTO fish (uid, fish, kg, at) VALUES (${me.uid}, ${fish}, ${kg}, ${Date.now()})`
      this.fishNews(me.uid)
    }
    const was = this.h.sql<{ kg: number }>`SELECT kg FROM fish_best WHERE uid = ${me.uid} AND fish = ${fish}`[0]?.kg ?? 0
    if (kg > was) this.h.sql`INSERT INTO fish_best (uid, fish, kg) VALUES (${me.uid}, ${fish}, ${kg}) ON CONFLICT (uid, fish) DO UPDATE SET kg = ${kg}`
    return { kept, ...(was > 0 && kg > was && { best: true as const }) }
  }
  free(me: Who, id: unknown) {
    if (!Number.isInteger(id)) return
    this.h.sql`DELETE FROM fish WHERE id = ${id as number} AND uid = ${me.uid}`
    this.fishNews(me.uid)
  }
  /** One of somebody's fish out of their bucket and onto the spit, or null when they have no such fish. */
  take(uid: string, id: unknown): Omit<InBucket, 'id'> | null {
    const f = this.bucket(uid).find((b) => b.id === id)
    if (!f) return null
    this.h.sql`DELETE FROM fish WHERE id = ${f.id} AND uid = ${uid}`
    this.fishNews(uid)
    return { fish: f.fish, kg: f.kg }
  }
  /** And back, when it came off the fire raw. */
  putBack(uid: string, f: Omit<InBucket, 'id'>) {
    this.h.sql`INSERT INTO fish (uid, fish, kg, at) VALUES (${uid}, ${f.fish}, ${f.kg}, ${Date.now()})`
    this.fishNews(uid)
  }
  /** When the Store buys fish from somebody again: some time after the last ones. */
  private sellAt = (uid: string) => (this.h.sql<{ at: number | null }>`SELECT MAX(ts) AS at FROM ledger WHERE uid = ${uid} AND kind = 'fish'`[0]?.at ?? -FISHING.sellMs) + FISHING.sellMs
  /** The Store and the counter beside the dock buy fish, as many as they bring, and then not again for a while. */
  sell(me: Who, ids: unknown) {
    if (!Array.isArray(ids)) return
    const sold = this.bucket(me.uid).filter((f) => ids.includes(f.id))
    if (!sold.length) return
    const wait = this.sellAt(me.uid) - Date.now()
    if (wait > 0) return this.say(me.id, `You can sell fish again in ${Math.ceil(wait / 60_000)} min.`)
    const coins = fishWorth(sold)
    // No two fish ever have the same number, so nothing is paid for twice
    if (!this.h.book(me.uid, coins, 'fish', `${me.uid}:${sold[0].id}`)) return
    for (const f of sold) this.h.sql`DELETE FROM fish WHERE id = ${f.id} AND uid = ${me.uid}`
    this.fishNews(me.uid)
    const what = sold.length === 1 ? `the ${FISH[sold[0].fish].name.toLowerCase()} of ${kgText(sold[0].kg)}` : `${sold.length} fish`
    this.say(me.id, `Sold ${what} for ${coins} coins. You can sell again in ${FISHING.sellMs / 60_000} minutes.`)
  }
  private fishNews(uid: string) {
    this.h.sendAll(uid, { t: 'bucket', fish: this.bucket(uid), sellAt: this.sellAt(uid) })
    this.h.fishMoved(uid)
  }

  // ---- Under water ----

  private tank = (uid: string) => this.h.sql<{ air: number }>`SELECT air FROM tanks WHERE uid = ${uid}`[0]?.air ?? 0
  private fill = (uid: string, air: number) => this.h.sql`INSERT INTO tanks (uid, air) VALUES (${uid}, ${air}) ON CONFLICT (uid) DO UPDATE SET air = ${air}`
  /** What a diver's tank holds now. */
  private airLeft = (d: { since: number; full: number }, now: number) => Math.max(0, Math.round((d.full - (now - d.since) / 1000) * 10) / 10)
  dive(me: Who, kit: unknown) {
    if (kit === null) return this.surface(me.id)
    // Said no, the page has to know, as it waits for the answer
    const no = (text?: string) => { if (text) this.say(me.id, text); this.h.sendTo(me.id, { t: 'dive', id: me.id, dive: null, tank: this.tank(me.uid) }) }
    if (!isDiveKit(kit) || this.dives.has(me.id)) return
    const [x, , z] = me.p
    if (this.craftOf(me.id) || depthAt(x, z, hill(x, z)) < DIVE.deep - 0.4) return no('It is too shallow to dive here.')
    if (this.h.stockOf(me.uid, 'lifeJacket') < 1) return no('Get a life jacket from the Store to swim first.')
    let air = airOf(kit, (i) => this.h.stockOf(me.uid, i), this.tank(me.uid))
    if (!air) return no(kit === 'gear' && this.h.stockOf(me.uid, DIVE_ITEM.gear!) ? 'Your gas tank is empty. Get a new one from the Store.' : undefined)
    const now = Date.now()
    if (kit === 'gear') {
      // One tank is not breathed from twice, also with the same account on two phones
      if ([...this.dives.values()].some((d) => d.uid === me.uid && d.kit === 'gear')) return no('Your diving gear is in use on another device.')
      if (this.tank(me.uid) < DIVE.dregs) {
        this.h.addStock(me.uid, 'gasTank', -1)
        air = DIVES.gear.secs
        this.fill(me.uid, air)
      }
    }
    this.wind(me.id)
    const d = { kit, until: now + air * 1000, uid: me.uid, since: now, full: air, saved: now }
    this.dives.set(me.id, d)
    this.tellDive(me.id, d)
  }
  private tellDive(id: string, d: Dive | null) {
    const m = { t: 'dive' as const, id, dive: d && { kit: d.kit, until: d.until } }
    for (const p of this.h.players.values()) if (!p.bot) this.h.sendTo(p.id, p.id === id ? { ...m, tank: this.tank(p.uid) } : m)
  }
  /** The dive is over, on their own or because the air is. */
  private surface(id: string) {
    const d = this.dives.get(id)
    if (!d) return
    this.dives.delete(id)
    if (d.kit === 'gear') { const air = this.airLeft(d, Date.now()); this.fill(d.uid, air < DIVE.dregs ? 0 : air) }
    this.tellDive(id, null)
  }

  // ---- On the water ----

  private craftOf = (id: string) => this.list().find((c) => c.crew.includes(id))
  private put(c: Craft) {
    this.crafts.set(c.id, c)
    this.h.all({ t: 'craft', c })
  }
  /** Where a craft is now: with whoever steers it. */
  private where(c: Craft): Craft['p'] {
    if (c.anchor) { const a = anchoredAt(c, Date.now()); return [r2(a.x), r2(a.z), r2(a.ry)] }
    const p = c.crew[0] ? this.h.players.get(c.crew[0])?.p : null
    if (!p) return c.p
    const at = craftAt(c.kind, p[0], p[2], p[3])
    return [r2(at.x), r2(at.z), r2(p[3])]
  }
  private lineUp(to: string[]) {
    this.line = to
    this.h.all({ t: 'boatLine', ids: to })
  }
  act(me: Who, m: Extract<ClientMsg, { t: 'craft' }>) {
    const now = Date.now()
    const mine = this.craftOf(me.id)
    if (m.do === 'leave') { if (mine) this.off(me.id, mine); return }
    if (m.do === 'start') {
      if (mine?.kind === 'boat' && mine.crew[0] === me.id && !mine.until) this.put({ ...mine, startBy: undefined, until: now + BOATS.rideMs })
      return
    }
    if (m.do === 'line') {
      if (m.on !== true) { if (this.line.includes(me.id)) this.lineUp(this.line.filter((i) => i !== me.id)); return }
      if (!mine && !this.line.includes(me.id) && zoneAt(me.p[0], me.p[2]) === 'river') this.lineUp([...this.line, me.id])
      return
    }
    if (m.do === 'pack') {
      const c = this.crafts.get(m.id)
      if (c && isFloaty(c.kind) && this.floaties.get(c.id)?.uid === me.uid && !c.crew.some(Boolean)) this.home(c)
      return
    }
    if (mine) return isFloaty(mine.kind) ? this.aboard(me, mine, m) : undefined
    if (m.do === 'launch') {
      if (!(isKayak(m.kind) || isFloaty(m.kind)) || me.hold !== m.kind || this.h.stockOf(me.uid, m.kind) < 1) return
      const at = launchSpot(m.kind, me.p[0], me.p[2])
      if (!at) return this.say(me.id, 'Go down to the water first.')
      const p = { x: Number(m.x), z: Number(m.z) }
      if (!Number.isFinite(p.x + p.z) || Math.hypot(p.x - at.x, p.z - at.z) > 4) Object.assign(p, at)
      keepAfloat(p, m.kind)
      this.wind(me.id)
      const more: Partial<Craft> = {}
      if (isFloaty(m.kind)) {
        // One each: the one still anchored somewhere comes back first
        for (const c of this.list()) if (this.floaties.get(c.id)?.uid === me.uid) {
          if (c.crew.some(Boolean)) return this.say(me.id, 'Somebody is still on your other floaty.')
          this.home(c)
        }
        const { cups } = FLOATY_SLOTS[m.kind]
        this.floaties.set(this.next, { uid: me.uid, loads: cups.map(() => null), empty: 0 })
        this.aside(p, m.kind)
        Object.assign(more, { owner: me.tag, cargo: cups.map(() => null) })
      }
      return this.put({ ...more, id: this.next++, kind: m.kind, crew: CRAFTS[m.kind].seats.map((_, i) => (i ? null : me.id)), p: [r2(p.x), r2(p.z), r2(Number.isFinite(m.ry) ? m.ry : at.ry)] })
    }
    if (m.do !== 'board') return
    const c = this.crafts.get(m.id)
    if (!c) return
    const p = this.where(c)
    if (Math.hypot(p[0] - me.p[0], p[1] - me.p[2]) > BOATS.reach + 2) return this.say(me.id, 'That is too far away.')
    const seat = c.crew.indexOf(null)
    if (seat < 0) return this.say(me.id, 'No seat left.')
    if (c.kind === 'boat') {
      if (c.until) return this.say(me.id, 'That boat is out on the river. Wait for your turn.')
      if (c.held && c.held.id !== me.id && c.held.until > now) return this.say(me.id, `It is ${this.h.players.get(c.held.id)?.name ?? 'somebody else'}'s turn.`)
      if (!seat && !c.held && this.line.length && this.line[0] !== me.id) return this.say(me.id, 'Others were here first. Join the line.')
    }
    if (this.line.includes(me.id)) this.lineUp(this.line.filter((i) => i !== me.id))
    this.wind(me.id)
    const crew = c.crew.map((q, i) => (i === seat ? me.id : q))
    this.put({ ...c, crew, p: c.kind === 'boat' || c.anchor ? c.p : p, ...(c.kind === 'boat' && !seat && { held: undefined, startBy: now + BOATS.boardMs }) })
  }
  /** Off what floats there already, to the nearest free water, so that no two floaties go in on top of each other. */
  private aside(p: { x: number; z: number }, kind: CraftKind) {
    const others = this.list().map((c) => { const [x, z] = this.where(c); return { x, z, r: CRAFTS[c.kind].r } })
    const free = (x: number, z: number) => others.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + CRAFTS[kind].r)
    for (let far = 0; far <= 12; far += 1.5) for (let k = 0; k < (far ? 12 : 1); k++) {
      const q = { x: p.x + Math.sin((k * Math.PI) / 6) * far, z: p.z + Math.cos((k * Math.PI) / 6) * far }
      keepAfloat(q, kind)
      if (free(q.x, q.z)) return Object.assign(p, q)
    }
  }
  /** What somebody on a floaty does there. */
  private aboard(me: Who, c: Craft, m: Extract<ClientMsg, { t: 'craft' }>) {
    const { loads } = this.floaties.get(c.id)!
    const cargo = c.cargo ?? []
    const slot = 'slot' in m && Number.isInteger(m.slot) && m.slot >= 0 && m.slot < loads.length ? m.slot : -1
    if (m.do === 'anchor') {
      if (c.crew[0] !== me.id || !!c.anchor === (m.on === true)) return
      const p = this.where(c)
      if (m.on !== true) return this.put({ ...c, p, anchor: undefined })
      // Where they see it, which is a little further on than where they were last heard of
      if ([m.x, m.z, m.ry].every(Number.isFinite) && Math.hypot(m.x - p[0], m.z - p[1]) < 4) {
        const at = { x: m.x, z: m.z }
        keepAfloat(at, c.kind)
        p.splice(0, 3, r2(at.x), r2(at.z), r2(m.ry))
      }
      return this.put({ ...c, p, anchor: Date.now() })
    }
    if (m.do === 'speaker') {
      const [x, z, ry] = this.where(c)
      if (m.on !== true) return this.h.speakerOff(c.id, ashore(x, z), me.uid)
      return void this.h.speakerOn(me, c.id, { x, z, ry })
    }
    if (m.do === 'put') {
      const { item } = m
      if (slot < 0 || !isCargo(item)) return
      if (cargo[slot]) return this.say(me.id, 'Something is in that slot already.')
      let load: Load = { row: 0, uid: me.uid, wilts: null }
      if (!isToy(item)) {
        if (!isStock(item) || this.h.stockOf(me.uid, item) < 1) return
        const wilts = isFlower(item) ? this.h.freshest(me.uid, item) ?? null : null
        this.h.addStock(me.uid, item, -1)
        load = { ...load, wilts, row: this.h.sql<{ id: number }>`INSERT INTO floaty_cargo (uid, item, wilts) VALUES (${me.uid}, ${item}, ${wilts}) RETURNING id`[0].id }
      }
      loads[slot] = load
      const thing: Cargo = { item, by: me.tag, name: me.name }
      return this.put({ ...c, cargo: cargo.map((x, i) => (i === slot ? thing : x)) })
    }
    if (m.do === 'take') {
      const thing = slot < 0 ? null : cargo[slot]
      if (!thing || !canTake(thing.item, thing.by, me.tag)) return
      this.unload(c.id, slot, thing.item, me.uid)
      return this.put({ ...c, cargo: cargo.map((x, i) => (i === slot ? null : x)) })
    }
  }
  /** Out of a slot and into somebody's bag. */
  private unload(id: number, slot: number, item: ItemId, uid?: string) {
    const loads = this.floaties.get(id)?.loads
    const load = loads?.[slot]
    if (!loads || !load) return
    loads[slot] = null
    if (!load.row || !isStock(item)) return
    this.h.sql`DELETE FROM floaty_cargo WHERE id = ${load.row}`
    this.h.addStock(uid ?? load.uid, item, 1, load.wilts ?? undefined)
  }
  /** Whether this one only drifts along, so that where they are says nothing about whether they are there. */
  adrift = (id: string) => { const c = this.craftOf(id); return !!c && isFloaty(c.kind) }

  /** Out of a seat. Without somebody who steers the trip is over for all. */
  private off(id: string, c: Craft) {
    this.wind(id)
    if (this.stood.get(id)?.craft === c.id) this.takeUp(id)
    const crew = c.crew.map((q) => (q === id ? null : q))
    if (isFloaty(c.kind)) {
      const p = this.where(c)
      const next = crew.findIndex(Boolean)
      // Somebody else aboard takes over. With nobody left only an anchored one stays
      if (next > 0 && !crew[0]) { crew[0] = crew[next]; crew[next] = null }
      if (next < 0 && !c.anchor) return this.home({ ...c, p })
      if (next < 0) this.floaties.get(c.id)!.empty = Date.now()
      return this.put({ ...c, crew, ...(!c.anchor && { p }) })
    }
    if (c.kind === 'boat' && !c.until && !crew[0] && crew.some(Boolean)) {
      // Still at the jetty: the next one takes over
      const rest = crew.filter(Boolean)
      return this.put({ ...c, crew: crew.map((_, i) => rest[i] ?? null) })
    }
    if (crew[0]) return this.put({ ...c, crew })
    this.home(c)
  }
  /** Everybody out. A boat lies at the jetty again, a kayak is back in its owner's bag. */
  private home(c: Craft) {
    if (c.kind !== 'boat') {
      if (isFloaty(c.kind)) {
        c.cargo?.forEach((x, i) => { if (x) this.unload(c.id, i, x.item) })
        this.floaties.delete(c.id)
        // The music goes on, on the bank
        const [x, z] = this.where(c)
        this.h.speakerOff(c.id, ashore(x, z))
      }
      this.crafts.delete(c.id)
      return this.h.all({ t: 'craftGone', id: c.id })
    }
    const d = DOCKS[c.id]
    this.put({ id: c.id, kind: 'boat', crew: [null, null, null, null], p: [d.x, d.z, d.ry] })
  }
  left(p: Who) {
    this.scoops.delete(p.id)
    this.wind(p.id)
    this.takeUp(p.id)
    this.surface(p.id)
    const c = this.craftOf(p.id)
    if (c) this.off(p.id, c)
    if (this.line.includes(p.id)) this.lineUp(this.line.filter((i) => i !== p.id))
  }

  tick() {
    const now = Date.now()
    for (const [id, l] of this.lines) {
      const p = this.h.players.get(id)
      // On foot a step or two is enough. On the water one drifts about, so there the line only has to reach
      const [far, most] = !p ? [1, 0] : this.craftOf(id) ? [Math.hypot(p.p[0] - l.at[0], p.p[2] - l.at[1]), FISHING.reach + 3] : [Math.hypot(p.p[0] - l.from[0], p.p[2] - l.from[1]), 1.5]
      if (p?.hold !== l.rod || far > most) this.wind(id)
      else if (!l.on && now >= l.bite) {
        const got = luckyFish(l.rod, Math.random(), Math.random(), l.school || inSchool(...l.at, now))
        l.on = { ...got, pull: pullOf(l.rod, got.fish), at: now }
        this.h.all({ t: 'line', id, at: l.at, bite: true, pull: l.on.pull })
      }
      // Half a second more for the way there and back
      else if (l.on && now > l.on.at + FISHING.reelMs + 500) { this.wind(id); this.h.sendTo(id, { t: 'lost', why: 'late' }) }
    }
    for (const [id, s] of this.stood) {
      const p = this.h.players.get(id)
      if (!p || (s.craft !== undefined && this.craftOf(id)?.id !== s.craft)) { this.takeUp(id); continue }
      if (s.craft === undefined && Math.hypot(p.p[0] - s.p[0], p.p[2] - s.p[2]) > STAND.far) {
        this.takeUp(id)
        this.say(id, 'You went too far from your rod, so it is back in your bag.')
      } else if (now >= s.next) { s.next = now + between(RODS[s.rod].wait) * 1000; this.nibble(p, s) }
    }
    for (const [id, d] of this.dives) {
      const p = this.h.players.get(id)?.p
      // Out of the river, whichever way, one breathes again
      if (!p || now >= d.until || (now - d.since > 3000 && depthAt(p[0], p[2], hill(p[0], p[2])) < 0.4)) this.surface(id)
      else if (d.kit === 'gear' && now - d.saved > 10_000) { d.saved = now; this.fill(d.uid, this.airLeft(d, now)) }
    }
    for (const c of this.list()) {
      // Whoever steers was taken elsewhere: to a match, a ride, or by an admin
      if (isFloaty(c.kind)) {
        // As somebody who steers may be gone the next moment, it is always known where it was. The page works that out by itself
        if (!c.anchor && c.crew[0]) c.p = this.where(c)
        for (const id of c.crew) {
          const p = id && this.h.players.get(id)
          if (p && zoneAt(p.p[0], p.p[2]) !== 'river') { const on = this.crafts.get(c.id); if (on) this.off(p.id, on) }
        }
        if (!c.crew.some(Boolean) && now - this.floaties.get(c.id)!.empty > FLOATY.emptyMs) this.home(c)
        continue
      }
      const p = c.crew[0] && this.h.players.get(c.crew[0])
      if (p && zoneAt(p.p[0], p.p[2]) !== 'river') { this.home(c); continue }
      if (c.kind !== 'boat') continue
      if (c.until && now >= c.until) this.home(c)
      else if (c.startBy && now >= c.startBy) this.put({ ...c, startBy: undefined, until: now + BOATS.rideMs })
      else if (!c.crew[0] && c.held && now >= c.held.until) this.put({ ...c, held: undefined })
      else if (!c.crew[0] && !c.held && this.line.length) {
        const [id, ...rest] = this.line
        this.lineUp(rest)
        this.put({ ...c, held: { id, until: now + BOATS.holdMs } })
      }
    }
    // Who walked off gives up the place in line
    const here = this.line.filter((id) => { const p = this.h.players.get(id)?.p; return p && DOCKS.some((d) => Math.hypot(p[0] - d.x, p[2] - d.z) < BOATS.near) })
    if (here.length < this.line.length) this.lineUp(here)
  }
}
