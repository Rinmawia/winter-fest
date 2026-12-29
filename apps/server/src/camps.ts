import { AREA_MOST, AREA_NAMES, Anim, CAMP, campArea, IN_TENT, decoFits, isTentThing, BUCKETS, type BucketItem, isBucket, type Camp, type Caught, type ClientMsg, type CoinKind, type InBucket, type Gear, type GearKind, type Pos, SLEEPERS, STICKS, type ServerMsg, type StockItem, type TentItem, TENTS, bedOf, burning, campFits, fireOf, gearFits, isGear, pileOf, BUILD, GROWS, MATERIALS, type Material, SHELTER, added, canAdd, isBuilt, livable, materialCarry, missing, spent, roastOf, roasted, roomFor, boiled, carryOf, gearOf, teaReady, POT, POTS, COFFEE_GEAR, COFFEE_IN, METHODS, coffeeReady, freshBrew, isCoffeeGear, isMethod, isTable, needsFor, stepOf, stepped, type Brew, type CoffeeSet, type PotItem, ZUPUI_IN, isCup, isPot } from '@winter-fest/shared'

interface Who { id: string; uid: string; tag: string; name: string; p: Pos; bot?: unknown; admin?: boolean }
interface Host {
  sql: <T = Record<string, string | number | null>>(q: TemplateStringsArray, ...v: (string | number | null)[]) => T[]
  players: Map<string, Who>
  sendTo(id: string, m: ServerMsg): void
  all(m: ServerMsg): void
  stockOf(uid: string, item: StockItem): number
  addStock(uid: string, item: StockItem, d: number): void
  owned(uid: string): string[]
  /** What somebody has in their fish buckets. */
  fishOf(uid: string): Caught[]
  /** One of those onto the spit, and back again when it is still raw. */
  takeFish(uid: string, id: unknown): Omit<InBucket, 'id'> | null
  fishBack(uid: string, f: Omit<InBucket, 'id'>): void
  coins(uid: string): number
  book(uid: string, delta: number, kind: CoinKind, ref: string): boolean
}
interface Stood extends Gear { uid: string; /** The wallets of those in `guests`, in the same order. */ let?: string[] }
interface Kept extends Camp { uid: string; /** Whose chicken or fish it is, and whose kettle. */ cook: string; brewer: string; /** The wallets of those in `guests`, in the same order. */ let: string[]; /** Who sleeps on which mat, by their wallet. It stays when they leave, so that they wake up there. */ asleep: Record<string, number> }

/** Where a camp is kept: a tent under its owner's wallet, and their shelter beside it. */
const SHELTERS = '#shelter'
const keyOf = (c: Pick<Kept, 'uid' | 'shelter'>) => (c.shelter ? c.uid + SHELTERS : c.uid)
/** Needs nobody to look after it: a shelter that is finished. */
const stands = (c: Kept) => !!c.shelter && isBuilt(c.shelter)
const WORDS: Record<Material, string> = { bamboo: 'bamboo', leaves: 'broad leaves', vine: 'vines' }

/** Camping on Sakawrhmuituai Tlang: the tents, their bonfires and firewood, and the twigs lying around. */
export class Camps {
  /** One tent and one shelter for each player, by `keyOf`. */
  private camps = new Map<string, Kept>()
  /** Places in STICKS where nothing lies, and when something does again. */
  private taken = new Map<number, number>()
  /** The same for GROWS. */
  private felled = new Map<number, number>()
  /** Who came back a moment ago, and until when they count as asleep: their page still has to lie down. */
  private waking = new Map<string, number>()
  /** Chairs, lanterns, fish buckets and pots of Zupui that stand around. */
  private stood = new Map<number, Stood>()
  /** What swims in each bucket that stands around. */
  private inside = new Map<number, InBucket[]>()
  /** When each owner last came by their things. */
  private checked = new Map<string, number>()
  /** Who asked to come into which camp, by their wallet and its id, and when. */
  private asked = new Map<string, number>()
  private next = 0
  private at = 0
  constructor(private h: Host) {}

  static tables(sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS camps (uid TEXT PRIMARY KEY, data TEXT NOT NULL)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS camp_gear (id INTEGER PRIMARY KEY, data TEXT NOT NULL)`)
    // The cups left in each pot in somebody's bag that is not full
    sql.exec(`CREATE TABLE IF NOT EXISTS camp_pots (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, item TEXT NOT NULL, cups INTEGER NOT NULL)`)
    // Whose shelter fell apart, until they have been told
    sql.exec(`CREATE TABLE IF NOT EXISTS camp_fallen (uid TEXT PRIMARY KEY)`)
    // `cleared` once nobody checked for too long, until the owner has been told
    sql.exec(`CREATE TABLE IF NOT EXISTS camp_checks (uid TEXT PRIMARY KEY, at INTEGER NOT NULL, cleared INTEGER NOT NULL DEFAULT 0)`)
  }
  start() {
    for (const { data } of this.h.sql<{ data: string }>`SELECT data FROM camps`) {
      const c = JSON.parse(data) as Kept
      this.camps.set(keyOf(c), { ...c, size: c.size ?? 1, asleep: c.asleep ?? {}, shut: c.shut ?? false, kettle: c.kettle ?? null, brewer: c.brewer ?? '', guests: c.guests ?? [], let: c.let ?? [], deco: c.deco ?? [], bags: c.bags ?? 0 })
      this.next = Math.max(this.next, c.id)
    }
    for (const { data } of this.h.sql<{ data: string }>`SELECT data FROM camp_gear`) {
      const g = JSON.parse(data) as Stood
      this.stood.set(g.id, g)
      this.next = Math.max(this.next, g.id)
    }
    for (const { uid, at } of this.h.sql<{ uid: string; at: number }>`SELECT uid, at FROM camp_checks WHERE cleared = 0`) this.checked.set(uid, at)
    for (const uid of new Set([...this.stood.values()].filter((g) => isBucket(g.kind)).map((g) => g.uid))) this.fill(uid)
    // Camps from before there were checks
    for (const uid of this.owners()) if (!this.checked.has(uid)) this.check(uid)
  }
  private seen = ({ uid, cook: _c, brewer: _b, let: _l, asleep: _a, ...c }: Kept): Camp => ({ ...c, seen: this.checked.get(uid) ?? 0 })
  private shown = ({ uid: _u, let: _l, ...g }: Stood): Gear => (isBucket(g.kind) ? { ...g, fish: this.inside.get(g.id) ?? [] } : g)
  gear = (): Gear[] => [...this.stood.values()].map(this.shown)
  private bucketsOf = (uid: string) => [...this.stood.values()].filter((g) => g.uid === uid && isBucket(g.kind)).sort((a, b) => a.id - b.id)
  /** How many buckets of a kind somebody has standing around. */
  buckets = (uid: string, kind: BucketItem) => this.bucketsOf(uid).filter((g) => g.kind === kind).length
  /** Shares somebody's fish out: the first caught into the bucket that stood there first, and what is left stays in those they carry. */
  private fill(uid: string) {
    const fish = this.h.fishOf(uid).map(({ id, fish, kg }) => ({ id, fish, kg })).sort((a, b) => a.id - b.id)
    for (const g of this.bucketsOf(uid)) if (isBucket(g.kind)) this.inside.set(g.id, fish.splice(0, BUCKETS[g.kind].holds))
  }
  /** Somebody caught a fish or let one go: everybody sees it in the buckets that stand there. */
  showFish(uid: string) {
    const ids = (g: Stood) => (this.inside.get(g.id) ?? []).map((f) => f.id).join()
    const had = new Map(this.bucketsOf(uid).map((g) => [g, ids(g)]))
    if (!had.size) return
    this.fill(uid)
    for (const [g, was] of had) if (ids(g) !== was) this.h.all({ t: 'gear', gear: this.shown(g) })
  }
  /** Everybody with something that has to be checked on. A finished shelter stands for its seven days whether or not anybody comes by. */
  private owners = () => new Set([...[...this.camps.values()].filter((c) => !stands(c)).map((c) => c.uid), ...[...this.stood.values()].map((g) => g.uid)])
  private check(uid: string) {
    const at = Date.now()
    this.checked.set(uid, at)
    this.h.sql`INSERT INTO camp_checks (uid, at) VALUES (${uid}, ${at}) ON CONFLICT (uid) DO UPDATE SET at = excluded.at, cleared = 0`
  }
  /** Whether somebody has a tent of this size, in the bag or standing. */
  hasTent(uid: string, item: TentItem) {
    const up = this.camps.get(uid)
    return this.h.stockOf(uid, item) > 0 || (!!up && TENTS[up.size].item === item)
  }
  list = (): Camp[] => [...this.camps.values()].map(this.seen)
  bare = (): number[] => [...this.taken.keys()]
  cuts = (): number[] => [...this.felled.keys()]

  private keep(c: Kept) {
    this.h.sql`INSERT INTO camps (uid, data) VALUES (${keyOf(c)}, ${JSON.stringify(c)}) ON CONFLICT (uid) DO UPDATE SET data = excluded.data`
  }
  private changed(c: Kept) {
    this.keep(c)
    this.h.all({ t: 'camp', camp: this.seen(c) })
  }
  /** The tent and everything else somebody has standing on the hill goes back into their bag. */
  private strike(uid: string) {
    const c = this.camps.get(uid)
    if (c) this.clear(c)
    this.takeUp([...this.stood.values()].filter((g) => g.uid === uid))
    // A shelter they are still building stays, and still has to be checked on
    if (this.owners().has(uid)) return
    this.checked.delete(uid)
    this.h.sql`DELETE FROM camp_checks WHERE uid = ${uid}`
  }
  /** Nobody came by for too long: all of it is packed up, and the owner hears about it when they are back. */
  private lapse(uid: string) {
    const site = this.camps.get(uid + SHELTERS)
    if (site && !stands(site)) this.clear(site)
    this.strike(uid)
    this.h.sql`INSERT INTO camp_checks (uid, at, cleared) VALUES (${uid}, ${Date.now()}, 1)`
    for (const p of this.h.players.values()) if (p.uid === uid) this.news(p)
  }
  /** Tells somebody that their camp was packed up while they were away. */
  news(p: Pick<Who, 'id' | 'uid'>) {
    if (this.h.sql`SELECT 1 FROM camp_fallen WHERE uid = ${p.uid}`.length) {
      this.h.sql`DELETE FROM camp_fallen WHERE uid = ${p.uid}`
      this.h.sendTo(p.id, { t: 'notice', text: `Your shelter stood for ${SHELTER.days} days and has fallen apart. You can build a new one.` })
    }
    if (!this.h.sql`SELECT 1 FROM camp_checks WHERE uid = ${p.uid} AND cleared = 1`.length) return
    this.h.sql`DELETE FROM camp_checks WHERE uid = ${p.uid}`
    this.h.sendTo(p.id, { t: 'notice', text: 'Nobody checked on your camp for too long, so it was packed up. Your things are back in your bag.' })
  }
  private takeUp(list: Stood[]) {
    if (!list.length) return
    for (const g of list) {
      this.stood.delete(g.id)
      this.inside.delete(g.id)
      this.h.sql`DELETE FROM camp_gear WHERE id = ${g.id}`
      this.h.addStock(g.uid, g.kind, 1)
      if (isPot(g.kind)) this.packPot(g.uid, g.kind, g.cups ?? 0)
      for (const item of g.coffee?.on ?? []) this.h.addStock(g.uid, item, 1)
    }
    this.h.all({ t: 'gearGone', ids: list.map((g) => g.id) })
    for (const uid of new Set(list.map((g) => g.uid))) this.showFish(uid)
  }
  /** How much bamboo, leaves or vines somebody still has room for. */
  private roomOf = (uid: string, m: Material) => Math.max(0, materialCarry(this.h.owned(uid), m) - this.h.stockOf(uid, m))
  /** How much firewood somebody still has room for. */
  private room = (uid: string) => Math.max(0, carryOf(this.h.owned(uid)) - this.h.stockOf(uid, 'sticks'))
  /** The tent, the firewood and whatever hangs over the fire go back to whom they belong to. So does what went into a shelter that is not finished, as much of it as they can carry. */
  private clear(c: Kept) {
    this.camps.delete(keyOf(c))
    this.h.sql`DELETE FROM camps WHERE uid = ${keyOf(c)}`
    if (!c.shelter) this.h.addStock(c.uid, TENTS[c.size].item, 1)
    else if (!isBuilt(c.shelter)) {
      const back = spent(c.shelter)
      for (const m of MATERIALS) { const n = Math.min(back[m] ?? 0, this.roomOf(c.uid, m)); if (n > 0) this.h.addStock(c.uid, m, n) }
    }
    const more = Math.min(c.wood, this.room(c.uid))
    if (more > 0) this.h.addStock(c.uid, 'sticks', more)
    for (const d of c.deco) this.h.addStock(c.uid, d, 1)
    if (c.bags) this.h.addStock(c.uid, 'sleepingBag', c.bags)
    this.unhang(c)
    this.kettleOff(c)
    this.h.all({ t: 'campGone', id: c.id })
  }
  /** Takes the chicken or the fish off the fire. Burnt ones are thrown away. */
  private unhang(c: Kept) {
    if (!c.chicken) return
    const how = roastOf(roasted(c, Date.now()))
    const fish = c.chicken.fish
    if (fish && how === 'raw') this.h.fishBack(c.cook, fish)
    else if (how !== 'burnt') this.h.addStock(c.cook, how === 'raw' ? 'rawChicken' : fish ? 'roastFish' : 'arPumHem', 1)
    c.chicken = null
    c.cook = ''
    return how
  }

  /** The kettle goes back to whom it belongs to, and so do leaves that never boiled. */
  private kettleOff(c: Kept) {
    if (!c.kettle) return
    this.h.addStock(c.brewer, 'kettle', 1)
    if (c.kettle.cups && !teaReady(c, Date.now())) this.h.addStock(c.brewer, 'teaLeaves', 1)
    c.kettle = null
    c.brewer = ''
  }

  /** The tents where this place is, or the shelters: on the hill, or by the river. */
  private around = (at: { x: number; z: number }, shelters = false) => [...this.camps.values()].filter((c) => campArea(c) === campArea(at) && !!c.shelter === shelters)
  /** Whether one more tent may stand there. When it is full, the one nobody checked the longest makes room. */
  private makeRoom(at: { x: number; z: number }): boolean {
    const most = AREA_MOST[campArea(at)]
    const there = this.around(at)
    if (there.length < most) return true
    const since = (c: Kept) => this.checked.get(c.uid) ?? 0
    const old = there.sort((a, b) => since(a) - since(b))[0]
    if (Date.now() - since(old) > CAMP.roomMs) this.lapse(old.uid)
    return this.around(at).length < most
  }
  pitch(me: Who, m: Extract<ClientMsg, { t: 'pitch' }>) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const to = this.place(me, m, 9)
    if (!to || !SLEEPERS.includes(m.size)) return
    const { item } = TENTS[m.size]
    if (this.h.stockOf(me.uid, item) < 1) return this.h.sendTo(me.id, { t: 'stock', item, n: 0 })
    if (this.camps.has(me.uid)) return no('Your tent is already up. Choose Move the tent at it to put it somewhere else.')
    const at = { size: m.size, ...to }
    if (!this.makeRoom(at)) return no(`${AREA_NAMES[campArea(at)]} is full of tents right now. Try again a little later.`)
    if (!campFits(at, this.list(), this.gear())) return no('No room for a tent there. Try a few steps further.')
    this.h.addStock(me.uid, item, -1)
    const c: Kept = { id: ++this.next, uid: me.uid, by: me.tag, name: me.name, ...at, wood: 0, ends: 0, chicken: null, cook: '', kettle: null, brewer: '', asleep: {}, shut: false, guests: [], let: [], deco: [], bags: 0, seen: 0 }
    this.camps.set(me.uid, c)
    this.check(me.uid)
    this.changed(c)
  }

  // ---- A shelter built by hand, see shelter.ts ----

  /** Bamboo, leaves or vines from where they grow. */
  cut(me: Who, i: unknown) {
    const g = typeof i === 'number' ? GROWS[i] : undefined
    if (!g || this.felled.has(i as number) || Math.hypot(g.x - me.p[0], g.z - me.p[2]) > 4) return
    const room = this.roomOf(me.uid, g.kind)
    if (!room) return this.h.sendTo(me.id, { t: 'notice', text: `You cannot carry more ${WORDS[g.kind]}. Use what you have for a shelter first.` })
    this.felled.set(i as number, Date.now() + SHELTER.regrowMs)
    this.h.addStock(me.uid, g.kind, Math.min(SHELTER.each[g.kind], room))
    this.h.all({ t: 'cut', i: i as number, up: false })
  }
  /** Marks out where somebody's shelter goes, and lays down what they carry for its first step. */
  markOut(me: Who, m: Extract<ClientMsg, { t: 'shelter' }>) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const to = this.place(me, m, 9)
    if (!to) return
    if (this.camps.has(me.uid + SHELTERS)) return no('You have a shelter already. Each player can have one at a time.')
    if (this.h.stockOf(me.uid, 'bamboo') < 1) return no('A shelter starts with bamboo. Cut some first.')
    const at = { size: SHELTER.size, ...to }
    if (this.around(at, true).length >= SHELTER.most) return no(`${AREA_NAMES[campArea(at)]} is full of shelters right now. Try again on another day.`)
    if (!campFits(at, this.list(), this.gear())) return no('No room for a shelter there. Try a few steps further.')
    const c: Kept = { id: ++this.next, uid: me.uid, by: me.tag, name: me.name, ...at, wood: 0, ends: 0, chicken: null, cook: '', kettle: null, brewer: '', asleep: {}, shut: false, guests: [], let: [], deco: [], bags: 0, seen: 0, shelter: { step: 0, put: {}, until: 0 } }
    this.camps.set(keyOf(c), c)
    this.check(me.uid)
    this.add(me, c)
  }
  /** Anybody may help with a shelter: what they carry goes into the step it is at. */
  build(me: Who, id: unknown) {
    const c = this.find(me, id, (x) => [x, fireOf(x), pileOf(x)])
    if (!c?.shelter || isBuilt(c.shelter)) return
    if (this.add(me, c)) return
    const need = missing(c.shelter)
    this.h.sendTo(me.id, { t: 'notice', text: `This step still needs ${MATERIALS.filter((m) => need[m]).map((m) => `${need[m]} ${WORDS[m]}`).join(' and ')}.` })
  }
  private add(me: Who, c: Kept): boolean {
    const more = canAdd(c.shelter!, (m) => this.h.stockOf(me.uid, m))
    if (!Object.keys(more).length) return false
    for (const m of MATERIALS) if (more[m]) this.h.addStock(me.uid, m, -more[m])
    const { step } = c.shelter!
    c.shelter = added(c.shelter!, more, Date.now())
    this.changed(c)
    if (c.shelter.step > step && me.uid !== c.uid) for (const p of this.h.players.values()) if (p.uid === c.uid) this.h.sendTo(p.id, { t: 'notice', text: isBuilt(c.shelter) ? `${me.name} finished your shelter with you.` : `${me.name} helped with your shelter: ${BUILD[step].name.toLowerCase()}, done.` })
    return true
  }
  /** Its seven days are over. */
  private fall(c: Kept) {
    this.clear(c)
    this.h.sql`INSERT INTO camp_fallen (uid) VALUES (${c.uid}) ON CONFLICT DO NOTHING`
    for (const p of this.h.players.values()) if (p.uid === c.uid) this.news(p)
  }

  /** The owner's tent to another place, and the fire with everything at it comes along (Rin, 2026-12-26). */
  move(me: Who, m: Extract<ClientMsg, { t: 'campMove' }>) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const c = this.camps.get(me.uid)
    const at = c && this.place(me, m, 9)
    if (!c || !at) return
    if ([...this.h.players.values()].some((p) => this.bedBy(p)?.c === c)) return no('Somebody is lying in your tent. Wait until they are up.')
    if (!campFits({ size: c.size, ...at }, this.list().filter((x) => x.id !== c.id), this.gear())) return no('No room for the tent there. Try a few steps further.')
    // Carried from the hill down to the river, or up again
    if (campArea(c) !== campArea(at) && !this.makeRoom(at)) return no(`${AREA_NAMES[campArea(at)]} is full of tents right now. Try again a little later.`)
    Object.assign(c, at)
    this.check(me.uid)
    this.changed(c)
  }
  /** A place somebody sent, in whole centimetres, or undefined when it is none or out of their reach. */
  private place(me: Who, m: { x: number; z: number; ry: number }, reach: number) {
    if (![m.x, m.z, m.ry].every((n) => typeof n === 'number' && Number.isFinite(n)) || Math.hypot(m.x - me.p[0], m.z - me.p[2]) > reach) return
    const r = (n: number) => Math.round(n * 100) / 100
    return { x: r(m.x), z: r(m.z), ry: r(m.ry) }
  }

  private find(me: Who, id: unknown, where: (c: Kept) => { x: number; z: number }[]): Kept | undefined {
    const c = [...this.camps.values()].find((x) => x.id === id)
    return c && where(c).some((p) => Math.hypot(p.x - me.p[0], p.z - me.p[2]) < CAMP.reach + 1.5) ? c : undefined
  }
  act(me: Who, m: Extract<ClientMsg, { t: 'camp' }>) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const c = this.find(me, m.id, (x) => [x, fireOf(x), pileOf(x)])
    if (!c) return
    const now = Date.now()
    const mine = c.uid === me.uid
    // Anybody may light the fire with their own starter (Rin, 2026-12-27), and whoever hung a chicken or a kettle up takes
    // it off again. All else is up to whose camp it is
    if (!mine && !(me.admin && m.do === 'pack') && !['light', 'cook', 'serve', 'brew', 'kettleOff'].includes(m.do)) return no(`This is ${c.name}'s camp.`)
    if (!livable(c) && m.do !== 'pack') return no('Finish the shelter first.')
    switch (m.do) {
      case 'pack':
        if (c.shelter) {
          const built = isBuilt(c.shelter)
          this.clear(c)
          if (!mine) for (const p of this.h.players.values()) if (p.uid === c.uid) this.h.sendTo(p.id, { t: 'notice', text: 'An admin took down your shelter.' })
          return no(mine ? (built ? 'Your shelter is taken down.' : 'Your shelter is taken down. You have back what you can carry of it.') : `Took down ${c.name}'s shelter.`)
        }
        this.strike(c.uid)
        if (!mine) for (const p of this.h.players.values()) if (p.uid === c.uid) this.h.sendTo(p.id, { t: 'notice', text: 'An admin packed up your camp. Your things are back in your bag.' })
        return no(mine ? 'Your camp is packed up and back in your bag.' : `Packed up ${c.name}'s camp.`)
      case 'shut':
      case 'open':
        if (c.shut === (m.do === 'shut')) return
        c.shut = !c.shut
        return this.changed(c)
      case 'light': {
        if (burning(c, now)) return
        if (this.h.stockOf(me.uid, 'fireStarter') < 1) return no('You need a bonfire starter. Order one in Taxi & food.')
        this.h.addStock(me.uid, 'fireStarter', -1)
        // A half done chicken roasts on from where it was, and the kettle is still warm
        if (c.chicken) c.chicken = { ...c.chicken, had: roasted(c, now), at: now }
        if (c.kettle) c.kettle = { ...c.kettle, had: boiled(c, now), at: now }
        c.ends = now + CAMP.startMs
        if (!mine) for (const p of this.h.players.values()) if (p.uid === c.uid) this.h.sendTo(p.id, { t: 'notice', text: `${me.name} lit the bonfire at your tent.` })
        return this.changed(c)
      }
      case 'out':
        if (!burning(c, now)) return
        c.ends = now
        return this.changed(c)
      case 'stack': {
        const n = Math.min(this.h.stockOf(me.uid, 'sticks'), CAMP.stack - c.wood)
        if (n < 1) return no(c.wood >= CAMP.stack ? 'The pile is as high as it gets.' : 'You carry no firewood. Look for twigs and branches around the hill.')
        this.h.addStock(me.uid, 'sticks', -n)
        c.wood += n
        return this.changed(c)
      }
      case 'unstack': {
        const n = Math.min(c.wood, this.room(me.uid))
        if (n < 1) return
        c.wood -= n
        this.h.addStock(me.uid, 'sticks', n)
        return this.changed(c)
      }
      case 'cook':
        if (c.chicken) return no(`There is a ${c.chicken.fish ? 'fish' : 'chicken'} over the fire already.`)
        if (!burning(c, now)) return no('Light the bonfire first.')
        if (m.fish !== undefined) {
          const fish = this.h.takeFish(me.uid, m.fish)
          if (!fish) return no('That fish is not in your bucket any more.')
          c.chicken = { by: me.tag, had: 0, at: now, fish }
        } else {
          if (this.h.stockOf(me.uid, 'rawChicken') < 1) return no('You need a raw chicken. Order one in Taxi & food.')
          this.h.addStock(me.uid, 'rawChicken', -1)
          c.chicken = { by: me.tag, had: 0, at: now }
        }
        c.cook = me.uid
        return this.changed(c)
      case 'brew': {
        if (!burning(c, now)) return no('Light the bonfire first.')
        if (c.kettle && c.brewer !== me.uid) return no('There is a kettle at this fire already.')
        if (c.kettle?.cups) return no('There is still tea in the kettle.')
        if (!c.kettle && this.h.stockOf(me.uid, 'kettle') < 1) return no('You need a kettle. Order one in Taxi & food.')
        if (this.h.stockOf(me.uid, 'teaLeaves') < 1) return no('You need tea leaves. Order some in Taxi & food.')
        if (!c.kettle) this.h.addStock(me.uid, 'kettle', -1)
        this.h.addStock(me.uid, 'teaLeaves', -1)
        c.kettle = { by: me.tag, had: 0, at: now, cups: CAMP.cups }
        c.brewer = me.uid
        return this.changed(c)
      }
      case 'kettleOff': {
        if (!c.kettle) return
        if (c.brewer !== me.uid && !mine) return no('That kettle is somebody else\'s.')
        const yours = c.brewer === me.uid
        this.kettleOff(c)
        this.changed(c)
        return no(yours ? 'The kettle is back in your bag.' : 'The kettle went back to whom it belongs to.')
      }
      case 'serve': {
        if (!c.chicken) return
        if (c.cook !== me.uid && !(mine && roastOf(roasted(c, now)) === 'burnt')) return no(`That ${c.chicken.fish ? 'fish' : 'chicken'} is somebody else's.`)
        const fish = c.chicken.fish
        const how = this.unhang(c)
        this.changed(c)
        return no(how === 'done' ? `Golden and smoky! Your roast ${fish ? 'fish' : 'chicken'} is in your bag. Eat it, or hand it to a friend.` : how === 'burnt' ? 'Burnt to a crisp. Take the next one off a little sooner.' : fish ? 'Still raw. It is back in your bucket.' : 'Still raw. It is back in your bag.')
      }
    }
  }
  /** A sleeping bag or a decoration into the owner's tent, or back into their bag. */
  deco(me: Who, m: Extract<ClientMsg, { t: 'campDeco' }>) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const c = this.find(me, m.id, (x) => [x, fireOf(x)])
    if (!c || !isTentThing(m.item)) return
    if (c.uid !== me.uid) return no(`This is ${c.name}'s camp.`)
    if (c.shelter) return no('That only goes into a tent.')
    const { item } = m
    if (m.on === true) {
      if (!decoFits(c, item)) return no(item === 'sleepingBag' ? 'There is a sleeping bag on every mat already.' : 'Your tent has that already.')
      if (this.h.stockOf(me.uid, item) < 1) return this.h.sendTo(me.id, { t: 'stock', item, n: 0 })
      this.h.addStock(me.uid, item, -1)
      if (item === 'sleepingBag') c.bags++
      else c.deco.push(item)
    } else {
      if (item === 'sleepingBag' ? !c.bags : !c.deco.includes(item)) return
      if (item === 'sleepingBag') c.bags--
      else c.deco = c.deco.filter((d) => d !== item)
      this.h.addStock(me.uid, item, 1)
    }
    this.changed(c)
  }
  /** Tea is for everybody at the fire who has something to drink it from. */
  pour(me: Who, m: Extract<ClientMsg, { t: 'pour' }>) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const c = this.find(me, m.id, (x) => [fireOf(x)])
    if (!c?.kettle || (m.into !== 'mug' && m.into !== 'paperCup')) return
    if (!c.kettle.cups) return no('The kettle is empty.')
    if (!teaReady(c, Date.now())) return no('The water is not boiling yet.')
    if (this.h.stockOf(me.uid, m.into) < 1) return no('You need a mug or a disposable cup. Order one in Taxi & food.')
    c.kettle = { ...c.kettle, cups: c.kettle.cups - 1 }
    this.h.addStock(me.uid, m.into, -1)
    this.h.addStock(me.uid, m.into === 'mug' ? 'mugTea' : 'cupTea', 1)
    this.changed(c)
  }
  // ---- Coming in: only with the owner's yes ----

  private mayLie = (c: Kept, uid: string) => livable(c) && (c.uid === uid || c.let.includes(uid))
  ask(me: Who, id: unknown) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const c = this.find(me, id, (x) => [x, fireOf(x)])
    if (!c || !livable(c) || this.mayLie(c, me.uid)) return
    if (c.shut) return no(`${c.name}'s ${c.shelter ? 'shelter' : 'tent'} is closed.`)
    const owners = [...this.h.players.values()].filter((p) => p.uid === c.uid)
    if (!owners.length) return no(`${c.name} is not at the fest right now, so nobody can let you in.`)
    this.asked.set(`${me.uid} ${c.id}`, Date.now())
    for (const p of owners) this.h.sendTo(p.id, { t: 'tentAsk', from: me.id })
    no(`You asked ${c.name} to let you in.`)
  }
  answer(me: Who, from: unknown, ok: boolean) {
    const who = this.h.players.get(String(from))
    // Their tent or their shelter, whichever was asked for
    const c = who && [this.camps.get(me.uid), this.camps.get(me.uid + SHELTERS)].find((x) => x && this.asked.has(`${who.uid} ${x.id}`))
    if (!c || !who) return
    const key = `${who.uid} ${c.id}`
    const at = this.asked.get(key) ?? 0
    this.asked.delete(key)
    if (Date.now() - at > 60_000) return
    if (ok && !c.let.includes(who.uid)) {
      if (c.let.length >= CAMP.guests) { c.let.shift(); c.guests.shift() }
      c.let.push(who.uid)
      c.guests.push({ tag: who.tag, name: who.name })
      this.changed(c)
    }
    this.h.sendTo(who.id, { t: 'tentIn', id: c.id, ok })
  }
  /** The owner takes their yes back. Whoever lies there has to get up, see `nap`. */
  out(me: Who, m: Extract<ClientMsg, { t: 'tentOut' }>) {
    const c = [...this.camps.values()].find((x) => x.id === m.id && x.uid === me.uid)
    const i = c?.guests.findIndex((g) => g.tag === m.tag) ?? -1
    if (!c || i < 0) return
    delete c.asleep[c.let[i]]
    c.guests.splice(i, 1)
    c.let.splice(i, 1)
    this.changed(c)
  }

  // ---- Chairs and lanterns ----

  put(me: Who, m: Extract<ClientMsg, { t: 'gear' }>) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const at = this.place(me, m, 4)
    if (!at || !isGear(m.kind)) return
    const kind: GearKind = m.kind
    if (this.h.stockOf(me.uid, kind) < 1) return this.h.sendTo(me.id, { t: 'stock', item: kind, n: 0 })
    const most = gearOf(this.h.owned(me.uid), kind)
    if ([...this.stood.values()].filter((g) => g.uid === me.uid && g.kind === kind).length >= most) return no(`You can have ${most} ${{ campChair: 'chairs', lantern: 'lanterns', bucket: 'fish buckets', bigBucket: 'big fish bucket', zupui5: '5 litre pots', zupui10: '10 litre pots', coffeeTable: 'coffee table' }[kind]} standing at most. Pick one up first.`)
    if ([...this.stood.values()].filter((g) => campArea(g) === campArea(at)).length >= CAMP.gearMost) return no(`${AREA_NAMES[campArea(at)]} is full of chairs, lanterns, tables, buckets and pots right now. Try again a little later.`)
    if (!gearFits(kind, at.x, at.z, this.list(), this.gear())) return no('No room for it there. Try a step further.')
    const pot = isPot(kind) && { cups: this.unpackPot(me.uid, kind), guests: [], let: [] }
    this.h.addStock(me.uid, kind, -1)
    const g: Stood = { id: ++this.next, uid: me.uid, kind, by: me.tag, name: me.name, ...at, ...pot, ...(kind === 'coffeeTable' && { coffee: { on: [], brew: null } }) }
    this.stand(g)
  }
  private stand(g: Stood) {
    this.stood.set(g.id, g)
    this.h.sql`INSERT INTO camp_gear (id, data) VALUES (${g.id}, ${JSON.stringify(g)}) ON CONFLICT (id) DO UPDATE SET data = excluded.data`
    this.check(g.uid)
    if (isBucket(g.kind)) this.fill(g.uid)
    this.h.all({ t: 'gear', gear: this.shown(g) })
  }
  /** One of your own chairs, lanterns, buckets or pots to another place. */
  shift(me: Who, m: Extract<ClientMsg, { t: 'gearMove' }>) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const g = this.stood.get(m.id)
    const at = this.place(me, m, 4)
    if (!g || !at) return
    if (g.uid !== me.uid) return no(`That is ${g.name}'s.`)
    if (g.kind === 'campChair' && [...this.h.players.values()].some((p) => p.id !== me.id && p.p[4] === Anim.sit && Math.hypot(p.p[0] - g.x, p.p[2] - g.z) < 0.4)) return no('Somebody is sitting on it.')
    if (!gearFits(g.kind, at.x, at.z, this.list(), this.gear().filter((x) => x.id !== g.id))) return no('No room for it there. Try a step further.')
    this.stand({ ...g, ...at })
  }
  pick(me: Who, id: unknown) {
    const g = typeof id === 'number' ? this.stood.get(id) : undefined
    if (!g || Math.hypot(g.x - me.p[0], g.z - me.p[2]) > CAMP.reach + 1.5) return
    const mine = g.uid === me.uid
    if (!mine && !(me.admin && isBucket(g.kind))) return this.h.sendTo(me.id, { t: 'notice', text: `That is ${g.name}'s.` })
    this.takeUp([g])
    if (!mine) {
      for (const p of this.h.players.values()) if (p.uid === g.uid) this.h.sendTo(p.id, { t: 'notice', text: 'An admin picked up your fish bucket. It is back in your bag.' })
      return this.h.sendTo(me.id, { t: 'notice', text: `Put ${g.name}'s fish bucket back in their bag.` })
    }
    if (isPot(g.kind)) this.h.sendTo(me.id, { t: 'notice', text: `Your Zupui is back in your bag, with ${g.cups} of ${POTS[g.kind].cups} cups in it.` })
    if (g.coffee?.on.length) this.h.sendTo(me.id, { t: 'notice', text: 'Your coffee table and all that was on it are back in your bag.' })
  }

  // ---- Zupui: pots of rice beer ----

  /** A pot goes into somebody's bag with this many cups in it. Call it once it counts in their stock. */
  packPot(uid: string, item: PotItem, cups: number) {
    if (cups < POTS[item].cups) this.h.sql`INSERT INTO camp_pots (uid, item, cups) VALUES (${uid}, ${item}, ${cups})`
  }
  /** How much is in the pot they take out of their bag, the fullest one. Call it while it still counts in their stock. */
  unpackPot(uid: string, item: PotItem): number {
    const open = this.h.sql<{ id: number; cups: number }>`SELECT id, cups FROM camp_pots WHERE uid = ${uid} AND item = ${item} ORDER BY cups DESC`
    if (!open.length || this.h.stockOf(uid, item) > open.length) return POTS[item].cups
    this.h.sql`DELETE FROM camp_pots WHERE id = ${open[0].id}`
    return open[0].cups
  }
  private potBy(me: Who, id: unknown) {
    const g = typeof id === 'number' ? this.stood.get(id) : undefined
    return g && isPot(g.kind) && Math.hypot(g.x - me.p[0], g.z - me.p[2]) < CAMP.reach + 1.5 ? { g, kind: g.kind, cups: g.cups ?? 0, let: g.let ?? [], guests: g.guests ?? [] } : undefined
  }
  private standsChanged(g: Stood) {
    this.stood.set(g.id, g)
    this.h.sql`UPDATE camp_gear SET data = ${JSON.stringify(g)} WHERE id = ${g.id}`
    this.h.all({ t: 'gear', gear: this.shown(g) })
  }
  potAsk(me: Who, id: unknown) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const pot = this.potBy(me, id)
    if (!pot || pot.g.uid === me.uid || pot.let.includes(me.uid)) return
    const { g } = pot
    const owners = [...this.h.players.values()].filter((p) => p.uid === g.uid)
    if (!owners.length) return no(`${g.name} is not at the fest right now, so nobody can say yes.`)
    this.asked.set(`${me.uid} pot${g.id}`, Date.now())
    for (const p of owners) this.h.sendTo(p.id, { t: 'potAsk', from: me.id, id: g.id })
    no(`You asked ${g.name} for a drink.`)
  }
  potLet(me: Who, m: Extract<ClientMsg, { t: 'potLet' }>) {
    const g = typeof m.id === 'number' ? this.stood.get(m.id) : undefined
    const who = this.h.players.get(String(m.from))
    if (!g || g.uid !== me.uid || !isPot(g.kind) || !who) return
    const key = `${who.uid} pot${g.id}`
    const at = this.asked.get(key) ?? 0
    this.asked.delete(key)
    if (Date.now() - at > 60_000) return
    const ok = m.ok === true
    // The first ones make room when there are too many
    if (ok && !g.let?.includes(who.uid)) this.standsChanged({ ...g, let: [...(g.let ?? []), who.uid].slice(-POT.guests), guests: [...(g.guests ?? []), { tag: who.tag, name: who.name }].slice(-POT.guests) })
    this.h.sendTo(who.id, { t: 'potIn', id: g.id, ok })
  }
  /** The owner takes their yes back. */
  potOut(me: Who, m: Extract<ClientMsg, { t: 'potOut' }>) {
    const g = typeof m.id === 'number' ? this.stood.get(m.id) : undefined
    const i = g?.guests?.findIndex((x) => x.tag === m.tag) ?? -1
    if (!g || g.uid !== me.uid || i < 0) return
    this.standsChanged({ ...g, let: g.let?.filter((_, k) => k !== i), guests: g.guests?.filter((_, k) => k !== i) })
  }
  potPour(me: Who, m: Extract<ClientMsg, { t: 'potPour' }>) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const pot = this.potBy(me, m.id)
    if (!pot || !isCup(m.into)) return
    if (pot.g.uid !== me.uid && !pot.let.includes(me.uid)) return no(`Ask ${pot.g.name} first.`)
    if (!pot.cups) return no('The pot is empty. Anybody can fill it up again.')
    if (this.h.stockOf(me.uid, m.into) < 1) return no('You need a mug or a disposable cup. Order one in Taxi & food.')
    this.h.addStock(me.uid, m.into, -1)
    this.h.addStock(me.uid, ZUPUI_IN[m.into], 1)
    this.standsChanged({ ...pot.g, cups: pot.cups - 1 })
  }
  /** Anybody may pay to fill a pot up to the brim again (Rin, 2026-12-27). */
  potFill(me: Who, id: unknown) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const pot = this.potBy(me, id)
    if (!pot) return
    const { cups, refill } = POTS[pot.kind]
    if (pot.cups >= cups) return no('The pot is full already.')
    if (this.h.coins(me.uid) < refill) return no('You need more coins for that.')
    if (!this.h.book(me.uid, -refill, 'item', `${me.uid}:refill:${pot.kind}:${crypto.randomUUID()}`)) return
    this.standsChanged({ ...pot.g, cups })
    no('The pot is full again.')
    if (pot.g.uid !== me.uid) for (const p of this.h.players.values()) if (p.uid === pot.g.uid) this.h.sendTo(p.id, { t: 'notice', text: `${me.name} filled up your Zupui.` })
  }

  // ---- Coffee made by hand, see coffee.ts ----

  private tableBy(me: Who, id: unknown) {
    const g = typeof id === 'number' ? this.stood.get(id) : undefined
    return g && isTable(g) && Math.hypot(g.x - me.p[0], g.z - me.p[2]) < CAMP.reach + 1.5 ? (g as Stood & { coffee: CoffeeSet }) : undefined
  }
  private brewed(g: Stood & { coffee: CoffeeSet }, brew: Brew | null) { this.standsChanged({ ...g, coffee: { ...g.coffee, brew } }) }
  /** Gear out of the owner's bag onto their table, or back. */
  coffeeSet(me: Who, m: Extract<ClientMsg, { t: 'coffeeSet' }>) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const g = this.tableBy(me, m.id)
    if (!g || !isCoffeeGear(m.item)) return
    const { item } = m
    if (g.uid !== me.uid) return no(`This is ${g.name}'s coffee table.`)
    const { on, brew } = g.coffee
    if (m.on === true) {
      if (on.includes(item)) return
      if (this.h.stockOf(me.uid, item) < 1) return this.h.sendTo(me.id, { t: 'stock', item, n: 0 })
      this.h.addStock(me.uid, item, -1)
      return this.standsChanged({ ...g, coffee: { on: COFFEE_GEAR.filter((x) => x === item || on.includes(x)), brew } })
    }
    if (!on.includes(item)) return
    if (brew && needsFor(brew.how).includes(item)) return no('There is coffee in the making with it. Finish it or pour it away first.')
    this.h.addStock(me.uid, item, 1)
    this.standsChanged({ ...g, coffee: { on: on.filter((x) => x !== item), brew } })
  }
  /** Only whose table it is makes coffee there, step by step. */
  coffee(me: Who, m: Extract<ClientMsg, { t: 'coffee' }>) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const g = this.tableBy(me, m.id)
    if (!g) return
    if (g.uid !== me.uid) return no(`This is ${g.name}'s coffee table.`)
    const { on, brew } = g.coffee
    switch (m.do) {
      case 'start':
        if (!isMethod(m.how) || brew) return
        if (!needsFor(m.how).every((x) => on.includes(x))) return no(`${METHODS[m.how]} takes more than what is on your table.`)
        if (this.h.stockOf(me.uid, 'coffeeBeans') < 1) return no('You need coffee beans. Order some in Taxi & food.')
        return this.brewed(g, freshBrew(m.how))
      case 'step': {
        if (!brew || brew.step !== m.step) return
        // The beans are used up once they are ground
        const grind = stepOf(brew)?.key === 'grind'
        if (grind && this.h.stockOf(me.uid, 'coffeeBeans') < 1) return no('You need coffee beans. Order some in Taxi & food.')
        const after = stepped(brew, typeof m.at === 'number' ? m.at : 0, Date.now())
        if (!after) return
        if (grind) this.h.addStock(me.uid, 'coffeeBeans', -1)
        return this.brewed(g, after)
      }
      case 'toss':
        if (brew) this.brewed(g, null)
    }
  }
  /** Coffee is for everybody who has something to drink it from, like the tea. */
  coffeePour(me: Who, m: Extract<ClientMsg, { t: 'coffeePour' }>) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const g = this.tableBy(me, m.id)
    if (!g || !isCup(m.into)) return
    const { brew } = g.coffee
    if (!coffeeReady(brew, Date.now())) return no('There is no coffee ready here.')
    if (this.h.stockOf(me.uid, m.into) < 1) return no('You need a mug or a disposable cup. Order one in Taxi & food.')
    this.h.addStock(me.uid, m.into, -1)
    this.h.addStock(me.uid, COFFEE_IN[m.into], 1)
    // The last cup leaves the gear clean for the next one
    this.brewed(g, brew.cups > 1 ? { ...brew, cups: brew.cups - 1 } : null)
  }

  /** Anybody may keep a fire going with their own firewood. The pile by the tent is only for its owner to use. */
  feed(me: Who, id: unknown, n: unknown) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const c = this.find(me, id, (x) => [fireOf(x)])
    const now = Date.now()
    if (!c || !Number.isInteger(n) || (n as number) < 1) return
    if (!burning(c, now)) return no('The fire is out. Light it again first.')
    const pile = c.uid === me.uid ? c.wood : 0
    const bag = this.h.stockOf(me.uid, 'sticks')
    const put = Math.min(n as number, pile + bag, roomFor(c, now))
    if (put < 1) return no(pile + bag ? 'The fire is as big as it gets.' : 'You have no firewood. Look for twigs and branches around the hill.')
    const fromPile = Math.min(pile, put)
    c.wood -= fromPile
    if (put > fromPile) this.h.addStock(me.uid, 'sticks', fromPile - put)
    c.ends += put * CAMP.stickMs
    this.changed(c)
  }
  twig(me: Who, i: unknown) {
    const s = typeof i === 'number' ? STICKS[i] : undefined
    if (!s || this.taken.has(i as number) || Math.hypot(s.x - me.p[0], s.z - me.p[2]) > 4) return
    const has = this.h.stockOf(me.uid, 'sticks')
    const most = carryOf(this.h.owned(me.uid))
    if (has >= most) return this.h.sendTo(me.id, { t: 'notice', text: `You can carry ${most} sticks at most. Stack them beside your tent${most === CAMP.carry ? ', or get a hiking bag' : ''}.` })
    this.taken.set(i as number, Date.now() + CAMP.regrowMs)
    this.h.addStock(me.uid, 'sticks', Math.min(s.n, most - has))
    this.h.all({ t: 'twig', i: i as number, up: false })
  }

  /** The mat somebody lies on right now. */
  private bedBy(p: Who): { c: Kept; bed: number } | undefined {
    if (!IN_TENT.has(p.p[4])) return
    for (const c of this.camps.values()) {
      const bed = TENTS[c.size].beds.findIndex((_, i) => { const b = bedOf(c, i); return Math.hypot(b.x - p.p[0], b.z - p.p[2]) < 0.4 })
      if (bed >= 0) return { c, bed }
    }
  }
  /** Keeps track of who sleeps where. */
  private nap(p: Who) {
    let at = this.bedBy(p)
    // Lying there without a yes: up again
    if (at && !this.mayLie(at.c, p.uid)) { this.h.sendTo(p.id, { t: 'tentIn', id: at.c.id, ok: false }); at = undefined }
    if (at) this.waking.delete(p.uid)
    else if ((this.waking.get(p.uid) ?? 0) > Date.now()) return
    for (const c of this.camps.values()) {
      const bed = at?.c === c ? at.bed : undefined
      if (c.asleep[p.uid] === bed) continue
      if (bed === undefined) delete c.asleep[p.uid]
      else c.asleep[p.uid] = bed
      this.keep(c)
    }
  }
  /** Where somebody who comes in was asleep when they left. */
  napOf(uid: string): { id: number; bed: number } | undefined {
    const c = [...this.camps.values()].find((x) => x.asleep[uid] !== undefined)
    if (!c) return
    this.waking.set(uid, Date.now() + 60_000)
    return { id: c.id, bed: c.asleep[uid] }
  }
  left(p: Who) {
    if (this.camps.size) this.nap(p)
    this.waking.delete(p.uid)
  }

  tick() {
    const now = Date.now()
    if (now - this.at < 1000) return
    this.at = now
    for (const [i, back] of this.taken) if (now >= back) { this.taken.delete(i); this.h.all({ t: 'twig', i, up: true }) }
    for (const [i, back] of this.felled) if (now >= back) { this.felled.delete(i); this.h.all({ t: 'cut', i, up: true }) }
    for (const [k, t] of this.asked) if (now - t > 60_000) this.asked.delete(k)
    if (!this.camps.size && !this.stood.size) return
    for (const c of [...this.camps.values()]) if (c.shelter && isBuilt(c.shelter) && now >= c.shelter.until) this.fall(c)
    const people = [...this.h.players.values()].filter((p) => !p.bot)
    for (const p of people) this.nap(p)
    // Coming by one's own things counts as checking on them. Noted every few minutes
    for (const p of people) {
      const at = this.checked.get(p.uid)
      if (at === undefined || now - at < 5 * 60_000) continue
      const own = [this.camps.get(p.uid), this.camps.get(p.uid + SHELTERS)].filter((c) => c && !stands(c)) as Kept[]
      const near = (o: { x: number; z: number }) => Math.hypot(o.x - p.p[0], o.z - p.p[2]) < CAMP.checkR
      if (!own.some(near) && ![...this.stood.values()].some((g) => g.uid === p.uid && near(g))) continue
      this.check(p.uid)
      own.forEach((c) => this.changed(c))
    }
    for (const uid of this.owners()) if (now - (this.checked.get(uid) ?? 0) > CAMP.checkMs) this.lapse(uid)
  }
}
