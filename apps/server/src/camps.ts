import { Anim, CAMP, type Camp, type ClientMsg, type Pos, SLEEPERS, STICKS, type ServerMsg, type StockItem, TENTS, bedOf, burning, campFits, fireOf, pileOf, roastOf, roasted, roomFor } from '@winter-fest/shared'

interface Who { id: string; uid: string; tag: string; name: string; p: Pos; bot?: unknown }
interface Host {
  sql: <T = Record<string, string | number | null>>(q: TemplateStringsArray, ...v: (string | number | null)[]) => T[]
  players: Map<string, Who>
  sendTo(id: string, m: ServerMsg): void
  all(m: ServerMsg): void
  stockOf(uid: string, item: StockItem): number
  addStock(uid: string, item: StockItem, d: number): void
}
interface Kept extends Camp { uid: string; /** Whose chicken it is. */ cook: string; /** Since when its owner is away, 0 while they are here. */ gone: number; /** Who sleeps on which mat, by their wallet. It stays when they leave, so that they wake up there. */ asleep: Record<string, number> }

/** Camping on Sakawrhmuituai Tlang: the tents, their bonfires and firewood, and the twigs lying around. */
export class Camps {
  /** By the owner's wallet: one camp each. */
  private camps = new Map<string, Kept>()
  /** Places in STICKS where nothing lies, and when something does again. */
  private taken = new Map<number, number>()
  /** Who came back a moment ago, and until when they count as asleep: their page still has to lie down. */
  private waking = new Map<string, number>()
  private next = 0
  private at = 0
  constructor(private h: Host) {}

  static tables(sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS camps (uid TEXT PRIMARY KEY, data TEXT NOT NULL)`)
  }
  start() {
    for (const { data } of this.h.sql<{ data: string }>`SELECT data FROM camps`) {
      const c = JSON.parse(data) as Kept
      // Everybody has to come back first
      this.camps.set(c.uid, { ...c, size: c.size ?? 1, asleep: c.asleep ?? {}, gone: c.gone || Date.now() })
      this.next = Math.max(this.next, c.id)
    }
  }
  private seen = ({ uid: _u, cook: _c, gone: _g, asleep: _a, ...c }: Kept): Camp => c
  list = (): Camp[] => [...this.camps.values()].map(this.seen)
  bare = (): number[] => [...this.taken.keys()]

  private keep(c: Kept) {
    this.h.sql`INSERT INTO camps (uid, data) VALUES (${c.uid}, ${JSON.stringify(c)}) ON CONFLICT (uid) DO UPDATE SET data = excluded.data`
  }
  private changed(c: Kept) {
    this.keep(c)
    this.h.all({ t: 'camp', camp: this.seen(c) })
  }
  /** The tent, the firewood and whatever hangs over the fire go back to whom they belong to. */
  private clear(c: Kept) {
    this.camps.delete(c.uid)
    this.h.sql`DELETE FROM camps WHERE uid = ${c.uid}`
    this.h.addStock(c.uid, TENTS[c.size].item, 1)
    const more = Math.min(c.wood, CAMP.carry - this.h.stockOf(c.uid, 'sticks'))
    if (more > 0) this.h.addStock(c.uid, 'sticks', more)
    this.unhang(c)
    this.h.all({ t: 'campGone', id: c.id })
  }
  /** Takes the chicken off the fire. Burnt ones are thrown away. */
  private unhang(c: Kept) {
    if (!c.chicken) return
    const how = roastOf(roasted(c, Date.now()))
    if (how !== 'burnt') this.h.addStock(c.cook, how === 'done' ? 'arPumHem' : 'rawChicken', 1)
    c.chicken = null
    c.cook = ''
    return how
  }

  pitch(me: Who, m: Extract<ClientMsg, { t: 'pitch' }>) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    if (![m.x, m.z, m.ry].every((n) => typeof n === 'number' && Number.isFinite(n)) || Math.hypot(m.x - me.p[0], m.z - me.p[2]) > 9 || !SLEEPERS.includes(m.size)) return
    const { item } = TENTS[m.size]
    if (this.h.stockOf(me.uid, item) < 1) return this.h.sendTo(me.id, { t: 'stock', item, n: 0 })
    if (this.camps.has(me.uid)) return no('Your tent is already up. Pack it up first to move it.')
    if (this.camps.size >= CAMP.most) {
      // Whoever has slept elsewhere the longest makes room for somebody who is here
      const old = [...this.camps.values()].filter((c) => c.gone && Date.now() - c.gone > CAMP.waitMs).sort((a, b) => a.gone - b.gone)[0]
      if (old) this.clear(old)
    }
    if (this.camps.size >= CAMP.most) return no('The hill is full of tents right now. Try again a little later.')
    const r = (n: number) => Math.round(n * 100) / 100
    const at = { size: m.size, x: r(m.x), z: r(m.z), ry: r(m.ry) }
    if (!campFits(at, this.list())) return no('No room for a tent there. Try a few steps further.')
    this.h.addStock(me.uid, item, -1)
    const c: Kept = { id: ++this.next, uid: me.uid, by: me.tag, name: me.name, ...at, wood: 0, ends: 0, chicken: null, cook: '', gone: 0, asleep: {} }
    this.camps.set(me.uid, c)
    this.changed(c)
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
    // Whoever hung a chicken up takes it off again. All else is up to whose camp it is
    if (!mine && m.do !== 'cook' && m.do !== 'serve') return no(`This is ${c.name}'s camp.`)
    switch (m.do) {
      case 'pack':
        this.clear(c)
        return no('Your camp is packed up and back in your bag.')
      case 'light': {
        if (burning(c, now)) return
        if (this.h.stockOf(me.uid, 'fireStarter') < 1) return no('You need a bonfire starter. The Store has them, under Camping.')
        this.h.addStock(me.uid, 'fireStarter', -1)
        // A half done chicken roasts on from where it was
        if (c.chicken) c.chicken = { ...c.chicken, had: roasted(c, now), at: now }
        c.ends = now + CAMP.startMs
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
        const n = Math.min(c.wood, CAMP.carry - this.h.stockOf(me.uid, 'sticks'))
        if (n < 1) return
        c.wood -= n
        this.h.addStock(me.uid, 'sticks', n)
        return this.changed(c)
      }
      case 'cook':
        if (c.chicken) return no('There is a chicken over the fire already.')
        if (!burning(c, now)) return no('Light the bonfire first.')
        if (this.h.stockOf(me.uid, 'rawChicken') < 1) return no('You need a raw chicken. The Store has them, under Camping.')
        this.h.addStock(me.uid, 'rawChicken', -1)
        c.chicken = { by: me.tag, had: 0, at: now }
        c.cook = me.uid
        return this.changed(c)
      case 'serve': {
        if (!c.chicken) return
        if (c.cook !== me.uid && !(mine && roastOf(roasted(c, now)) === 'burnt')) return no('That chicken is somebody else\'s.')
        const how = this.unhang(c)
        this.changed(c)
        return no(how === 'done' ? 'Golden and smoky! Your roast chicken is in your bag. Eat it, or hand it to a friend.' : how === 'burnt' ? 'Burnt to a crisp. Take the next one off a little sooner.' : 'Still raw. It is back in your bag.')
      }
    }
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
    if (has >= CAMP.carry) return this.h.sendTo(me.id, { t: 'notice', text: `You can carry ${CAMP.carry} sticks at most. Stack them beside your tent.` })
    this.taken.set(i as number, Date.now() + CAMP.regrowMs)
    this.h.addStock(me.uid, 'sticks', Math.min(s.n, CAMP.carry - has))
    this.h.all({ t: 'twig', i: i as number, up: false })
  }

  /** The mat somebody lies on right now. */
  private bedBy(p: Who): { c: Kept; bed: number } | undefined {
    if (p.p[4] !== Anim.sleep) return
    for (const c of this.camps.values()) {
      const bed = TENTS[c.size].beds.findIndex((_, i) => { const b = bedOf(c, i); return Math.hypot(b.x - p.p[0], b.z - p.p[2]) < 0.4 })
      if (bed >= 0) return { c, bed }
    }
  }
  /** Keeps track of who sleeps where. */
  private nap(p: Who) {
    const at = this.bedBy(p)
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
    if (!this.camps.size) return
    const people = [...this.h.players.values()].filter((p) => !p.bot)
    for (const p of people) this.nap(p)
    const here = new Set(people.map((p) => p.uid))
    for (const c of [...this.camps.values()]) {
      if (here.has(c.uid)) { if (c.gone) { c.gone = 0; this.keep(c) } continue }
      if (!c.gone) { c.gone = now; this.keep(c) } else if (now - c.gone > (Object.keys(c.asleep).length ? CAMP.napMs : CAMP.waitMs)) this.clear(c)
    }
  }
}
