import { type Connection, Server, type WSMessage, getServerByName, routePartykitRequest } from 'partyserver'
import {
  ANIM_MAX, CAPTION_MAX, CHAT_MAX, type ClientMsg, GAMES, type Entry, type GameId, type Link, NAME_MAX, NEAR_M, PARTY, POS_BYTES, REPLY_MAX, type Shot, SMALL_CROWD, type SnapReply, type PlayerInfo, type Pos, SNAP_IMG_MAX, SNAP_TTL_MS,
  SPAWN, SUPER_MAX, SUPER_TIERS, type Score, type Scores, type ServerMsg, type SnapMeta, type SuperChat, TICK_MS, WISH_MAX, WORLD_R, type Wish,
  type Stage, BOT_MODES, type BotMode, MAX_BOTS, STALLS, type StallInfo, randomLook,
  packFrame, packLook, packPos, readFrame, toEntry, unpackPos,
  CLOTH_COLORS, COIN_PACKS, ITEMS, type ItemId, COIN_PAISE, ROOM, type ShopMode, cleanAndCensor, isItem, paiseFor, sanitizeLook,
} from '@winter-fest/shared'
import { BOT_LINES, BOT_NAMES, type Bot, newBot, rnd, stepBot } from './bots.ts'
import { type SupabaseEnv, isAdmin, loadStalls, supabase, testStall } from './stalls.ts'
import { type YoutubeEnv, loadStage } from './youtube.ts'
import { type Shard, note, open } from './shard.ts'
import { type Payment, Razorpay, type RazorpayEnv, type Refund } from './razorpay.ts'

export interface Env extends RazorpayEnv, SupabaseEnv, YoutubeEnv {
  Festival: DurableObjectNamespace<Festival>
  Shard: DurableObjectNamespace<Shard>
  /** How many shards there are and how many players each one takes. Set in wrangler.jsonc. */
  SHARD_COUNT?: string
  SHARD_SIZE?: string
  /** Where new shards start, such as apac or weur. They stay there. */
  SHARD_REGION?: DurableObjectLocationHint
  ADMIN_TOKEN?: string
  /** "true" gives out free coins while there are no Razorpay keys. Only `npm run dev` sets it. */
  COINS_DEMO?: string
}

interface Player extends PlayerInfo {
  /** Stable across visits and secret-derived; never sent to other players. */
  uid: string
  p: Pos
  /** The shard that holds their connection. Bots have none. */
  at?: Connection
  budget: Map<string, { n: number; at: number }>
  asks: Map<string, { kind: Link['kind']; at: number }>
  offers: Map<string, { item: ItemId; at: number }>
  game?: { id: GameId; at: number }
  muted: boolean
  /** Set for test players, who have no connection. */
  bot?: Bot
}

/** [burst, refill seconds per action] */
const LIMITS = {
  chat: [1, 0.95], world: [3, 4], wish: [2, 15], snap: [3, 8], snapGet: [40, 0.2], snapReply: [4, 4], super: [3, 5], buy: [4, 10], paid: [4, 5], ask: [4, 4], give: [5, 3], look: [4, 3], other: [20, 0.25],
} as const
/** Messages to everyone, from all players together: burst, and how many a second after that. */
const WORLD_CHAT = [12, 5] as const
/** A place kept for someone who was sent to a shard and has not said hello yet. */
const HELD_MS = 10_000
const ASK_TTL = 20_000
const ASK_RANGE = 8
/** How often stalls are read again while people are here. Admins can do it at once. */
const STALLS_MS = 60_000
const ADMIN_MS = 60_000
/** How often we look whether the YouTube channel went live, while people are here. */
const STAGE_MS = 60_000
/** How long a live stream stays up when YouTube stops telling us about it. */
const STAGE_KEEP_MS = 5 * 60_000
/** How long after checkout opened we still look for a payment we were not told about. */
const ORDER_CHECK_MS = 3 * 24 * 60 * 60 * 1000

const hash = async (s: string) => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * The hub: one object that owns the rules and everything worth keeping, in its SQLite. Players are
 * connected to shards (shard.ts), which pass on what players say and get back one merged frame of
 * everybody's movement per tick. It stays in memory (no hibernation) while people are here.
 */
export class Festival extends Server<Env & Cloudflare.Env> {
  players = new Map<string, Player>()
  links: Link[] = []
  /** Connected shards. An id is the shard's number, a dot and something random. */
  shards = new Map<string, Connection>()
  /** Connections that said hello and have not left, so nobody appears after leaving. */
  here = new Set<string>()
  held: { shard: number; at: number }[] = []
  byNumber: (Player | undefined)[] = []
  spare: number[] = []
  moved = new Map<number, ArrayBuffer>()
  shots: Shot[] = []
  worldChat = { n: WORLD_CHAT[0] as number, at: 0 }
  timer: ReturnType<typeof setInterval> | null = null
  botMode: BotMode = 'wander'
  /** From Supabase; test stalls fill in around them. */
  booked: StallInfo[] = []
  stallsAt = 0
  shownStalls = '[]'
  /** What the YouTube channel has on. Kept in kv, so the first visitor after a restart has a picture too. */
  stage: Stage | null = null
  stageAt = 0
  liveSeen = 0
  adminOk = new Map<string, number>()

  onStart() {
    const sql = this.ctx.storage.sql
    sql.exec(`CREATE TABLE IF NOT EXISTS wishes (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT, name TEXT, text TEXT, color TEXT, ts INTEGER)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS scores (game TEXT, uid TEXT, name TEXT, score INTEGER, ts INTEGER, PRIMARY KEY (game, uid))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS snaps (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT, name TEXT, caption TEXT, img TEXT, aud TEXT, ts INTEGER)`)
    if (!sql.exec(`PRAGMA table_info(snaps)`).toArray().some((c) => c.name === 'names')) sql.exec(`ALTER TABLE snaps ADD COLUMN names TEXT`)
    sql.exec(`CREATE TABLE IF NOT EXISTS snap_views (snap INTEGER, uid TEXT, PRIMARY KEY (snap, uid))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS snap_replies (id INTEGER PRIMARY KEY AUTOINCREMENT, snap INTEGER, uid TEXT, name TEXT, text TEXT, ts INTEGER)`)
    sql.exec(`CREATE INDEX IF NOT EXISTS snap_replies_snap ON snap_replies (snap)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS supers (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT, name TEXT, text TEXT, tier TEXT, status TEXT, start_at INTEGER, ts INTEGER)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, uid TEXT, coins INTEGER, paise INTEGER, payment TEXT, ts INTEGER)`)
    // A balance is the sum of its ledger rows. (kind, ref) is unique, so nothing is ever credited or charged twice.
    sql.exec(`CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, delta INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, ts INTEGER NOT NULL, UNIQUE (kind, ref))`)
    sql.exec(`CREATE INDEX IF NOT EXISTS ledger_uid ON ledger (uid)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS bans (uid TEXT, kind TEXT, name TEXT, ts INTEGER, PRIMARY KEY (uid, kind))`)
    this.shownStalls = JSON.stringify(this.stalls())
    this.stage = JSON.parse(this.kv('stage') ?? 'null') as Stage | null
  }

  sendTo(id: string, m: ServerMsg) {
    this.players.get(id)?.at?.send(note('p', id, JSON.stringify(m)))
  }
  all(m: ServerMsg, without = '') {
    const s = note('a', without, JSON.stringify(m))
    for (const c of this.shards.values()) c.send(s)
  }
  near(p: Player, m: ServerMsg) {
    const s = note('n', `${p.id},${p.p[0]},${p.p[2]},${NEAR_M}`, JSON.stringify(m))
    for (const c of this.shards.values()) c.send(s)
  }

  get shardCount() {
    return Math.max(1, Math.floor(Number(this.env.SHARD_COUNT)) || 10)
  }
  get shardSize() {
    return Math.max(1, Math.floor(Number(this.env.SHARD_SIZE)) || 100)
  }
  /**
   * Which shard the next player goes to, or -1 when the ground is full. Shards cost money while they
   * run, so a new one opens once the others are three quarters full; until then, least full first.
   */
  place(): number {
    const now = Date.now()
    this.held = this.held.filter((h) => now - h.at < HELD_MS)
    const load = Array.from({ length: this.shardCount }, () => 0)
    for (const p of this.players.values()) if (p.at) load[shardOf(p.at)]++
    for (const h of this.held) load[h.shard]++
    const least = (list: number[]) => list.reduce((a, b) => (load[b] < load[a] ? b : a), list[0] ?? -1)
    const all = [...load.keys()]
    const open = all.filter((i) => load[i] > 0)
    let shard = least(open)
    if (shard < 0 || load[shard] >= this.shardSize * 0.75) shard = least(all)
    if (load[shard] >= this.shardSize) return -1
    this.held.push({ shard, at: now })
    return shard
  }

  onConnect(c: Connection) {
    // A shard that restarted comes back before its old connection is seen to close
    for (const old of [...this.shards.values()]) if (shardOf(old) === shardOf(c)) this.lose(old)
    this.shards.set(c.id, c)
    c.send(note('r', '', JSON.stringify([...this.players.values()].map(toEntry) satisfies Entry[])))
  }
  onClose(c: Connection) {
    this.lose(c)
  }
  onError(c: Connection) {
    this.lose(c)
  }
  lose(c: Connection) {
    if (!this.shards.delete(c.id)) return
    for (const p of [...this.players.values()]) if (p.at === c) this.drop(p.id)
    try { c.close(1000) } catch { /* already closed */ }
  }
  enter(p: Omit<Player, 'n'>): Player {
    // Numbers rest for a while before they are used again, so late positions cannot move the wrong person
    const n = this.spare.length > 200 ? this.spare.shift()! : this.byNumber.length
    const me: Player = { ...p, n }
    this.byNumber[n] = me
    this.players.set(me.id, me)
    this.all({ t: 'join', p: toEntry(me) })
    return me
  }
  drop(id: string) {
    this.here.delete(id)
    const p = this.players.get(id)
    if (!p) return
    this.players.delete(id)
    this.byNumber[p.n] = undefined
    this.spare.push(p.n)
    this.moved.delete(p.n)
    this.unlink(id)
    this.all({ t: 'leave', id })
    if (!this.humans && this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  /** Real players. Bots take no one's place. */
  get humans() {
    let n = 0
    for (const p of this.players.values()) if (!p.bot) n++
    return n
  }

  tick() {
    this.stepBots()
    if (Date.now() - this.stallsAt > STALLS_MS) void this.refreshStalls()
    if (Date.now() - this.stageAt > STAGE_MS) void this.refreshStage()
    // Sent even when nothing moved: shards talk to their players when it arrives
    const frame = packFrame(this.shots, [...this.moved].map(([n, b]) => ({ n, v: new DataView(b), at: 0 })))
    this.moved.clear()
    this.shots = []
    for (const c of this.shards.values()) c.send(frame)
  }

  allow(p: Player, key: keyof typeof LIMITS): boolean {
    const [burst, refill] = LIMITS[key]
    const now = Date.now()
    const b = p.budget.get(key) ?? { n: burst, at: now }
    b.n = Math.min(burst, b.n + (now - b.at) / 1000 / refill)
    b.at = now
    p.budget.set(key, b)
    if (b.n < 1) return false
    b.n -= 1
    return true
  }

  async onMessage(c: Connection, raw: WSMessage) {
    if (!this.shards.has(c.id)) return
    if (typeof raw !== 'string') {
      return readFrame(raw as ArrayBuffer, (s) => void this.shots.push(s), (n, v, at) => {
        const p = this.byNumber[n]
        if (p?.at !== c) return
        p.p = unpackPos(v, at)
        this.moved.set(n, v.buffer.slice(at, at + POS_BYTES) as ArrayBuffer)
      })
    }
    const [kind, id, json] = open(raw)
    if (kind === 'b') return this.drop(id)
    let m: ClientMsg
    try {
      m = JSON.parse(json)
    } catch {
      return
    }
    if (!m || typeof m !== 'object') return
    if (kind === 'h') return m.t === 'hello' ? this.hello(c, id, m) : undefined
    const me = this.players.get(id)
    if (!me || me.at !== c) return
    if (!this.allow(me, m.t in LIMITS ? (m.t as keyof typeof LIMITS) : 'other')) return this.sendTo(me.id, { t: 'notice', text: 'Slow down a little.' })
    switch (m.t) {
      case 'look':
        if (!me.muted) me.name = cleanAndCensor(m.name, NAME_MAX) || me.name
        me.look = sanitizeLook(m.look)
        return this.all({ t: 'look', id: me.id, name: me.name, look: packLook(me.look) })
      case 'hold':
        me.hold = isItem(m.item) ? m.item : null
        me.phone = Number.isInteger(m.phone) && m.phone >= 0 && m.phone <= 7 ? m.phone : 0
        return this.all({ t: 'hold', id: me.id, item: me.hold, phone: me.phone }, me.id)
      // Items are free toys that live in each player's browser, so the server only makes sure that
      // both people are here and that the other one said yes. Coins can never be given.
      case 'give': {
        const to = this.players.get(String(m.to))
        if (!to || to.id === me.id || !isItem(m.item)) return
        if (Math.hypot(to.p[0] - me.p[0], to.p[2] - me.p[2]) > ASK_RANGE) return this.sendTo(me.id, { t: 'notice', text: `Get closer to ${to.name} first.` })
        to.offers.set(me.id, { item: m.item, at: Date.now() })
        if (to.bot) {
          setTimeout(() => {
            this.take(to, me.id, true)
            to.hold = m.item
            to.phone = 0
            this.all({ t: 'hold', id: to.id, item: to.hold, phone: 0 })
          }, 900)
          return
        }
        return this.sendTo(to.id, { t: 'offer', from: me.id, item: m.item })
      }
      case 'take':
        return this.take(me, String(m.from), m.ok === true, m.has === true)
      case 'chat': {
        const text = cleanAndCensor(m.text, CHAT_MAX)
        if (!text || this.hushed(me)) return
        if (m.to === undefined) {
          if (this.kv('chatOff')) return this.sendTo(me.id, { t: 'notice', text: 'Public chat is paused right now.' })
          if (m.near === true) {
            const line: ServerMsg = { t: 'chat', id: me.id, name: me.name, text, near: true }
            return this.players.size <= SMALL_CROWD ? this.all(line) : this.near(me, line)
          }
          if (!this.allow(me, 'world')) return this.sendTo(me.id, { t: 'notice', text: 'Easy on the messages to everyone. You can still talk to people nearby.' })
          const now = Date.now()
          const w = this.worldChat
          w.n = Math.min(WORLD_CHAT[0], w.n + ((now - w.at) / 1000) * WORLD_CHAT[1])
          w.at = now
          if (w.n < 1) return this.sendTo(me.id, { t: 'notice', text: 'Everyone is talking at once. Try people nearby, or wait a moment.' })
          w.n--
          return this.all({ t: 'chat', id: me.id, name: me.name, text })
        }
        const to = this.players.get(String(m.to))
        if (!to) return this.sendTo(me.id, { t: 'notice', text: 'That player has left.' })
        const out: ServerMsg = { t: 'chat', id: me.id, name: me.name, text, to: to.id, toName: to.name }
        this.sendTo(to.id, out)
        if (to.id !== me.id) this.sendTo(me.id, out)
        if (to.bot) setTimeout(() => this.sendTo(me.id, { t: 'chat', id: to.id, name: to.name, text: 'hey! come find me by the stage', to: me.id, toName: me.name }), 1200)
        return
      }
      case 'ask': {
        const to = this.players.get(String(m.to))
        if (!to || to.id === me.id || (m.kind !== 'carry' && m.kind !== 'hands')) return
        if (Math.hypot(to.p[0] - me.p[0], to.p[2] - me.p[2]) > ASK_RANGE) return this.sendTo(me.id, { t: 'notice', text: `Get closer to ${to.name} first.` })
        if (this.linked(me.id) || this.linked(to.id)) return this.sendTo(me.id, { t: 'notice', text: 'One of you is already holding on to someone.' })
        to.asks.set(me.id, { kind: m.kind, at: Date.now() })
        if (to.bot) return void setTimeout(() => this.answer(to, me.id, true), 900)
        return this.sendTo(to.id, { t: 'ask', from: me.id, kind: m.kind })
      }
      case 'answer':
        return this.answer(me, String(m.from), m.ok === true)
      case 'unlink':
        return this.unlink(me.id)
      case 'wish': {
        const text = cleanAndCensor(m.text, WISH_MAX)
        if (!text || this.hushed(me)) return
        const color = (CLOTH_COLORS as readonly string[]).includes(m.color) ? m.color : CLOTH_COLORS[0]
        const row = this.sql<{ id: number }>`INSERT INTO wishes (uid, name, text, color, ts) VALUES (${me.uid}, ${me.name}, ${text}, ${color}, ${Date.now()}) RETURNING id`[0]
        return this.all({ t: 'wish', wish: { id: row.id, name: me.name, text, color } })
      }
      case 'gameStart':
        if (GAMES.some((g) => g.id === m.game)) me.game = { id: m.game, at: Date.now() }
        return
      case 'score':
        return this.score(me, m.game, m.score)
      case 'snap':
        return this.hushed(me) ? undefined : this.snap(me, m)
      case 'snapGet': {
        const row = this.sql<{ img: string; aud: string; uid: string }>`SELECT img, aud, uid FROM snaps WHERE id = ${Number(m.id) || 0} AND ts > ${Date.now() - SNAP_TTL_MS}`[0]
        const ok = row && canSee(row, me.uid)
        this.sendTo(me.id, { t: 'snapImg', id: Number(m.id) || 0, img: ok ? row.img : null })
        if (ok && row.uid !== me.uid) this.viewed(Number(m.id), row.uid, me.uid)
        return
      }
      case 'snapReply':
        return this.reply(me, Number(m.id) || 0, m.text)
      case 'super': {
        const text = cleanAndCensor(m.text, SUPER_MAX)
        const tier = SUPER_TIERS.find((t) => t.id === m.tier)
        if (!text || !tier || this.hushed(me)) return
        if (this.coins(me.uid) < tier.coins) return this.sendTo(me.id, { t: 'notice', text: 'You need more coins for that.' })
        // No await between the balance check and the charge, so two messages cannot spend the same coins
        const { id } = this.sql<{ id: number }>`INSERT INTO supers (uid, name, text, tier, status, start_at, ts) VALUES (${me.uid}, ${me.name}, ${text}, ${tier.id}, ${'pending'}, ${0}, ${Date.now()}) RETURNING id`[0]
        this.book(me.uid, -tier.coins, 'super', String(id))
        this.approve(id)
        return
      }
      case 'buy':
        return this.buy(me, m.pack)
      case 'paid': {
        const order = String(m.order)
        if (!this.rzp || !(await this.rzp.checkoutOk(order, String(m.payment), String(m.sig)))) return
        await this.settle(order)
        return
      }
    }
  }

  answer(me: Player, fromId: string, ok: boolean) {
    const from = this.players.get(fromId)
    const ask = me.asks.get(fromId)
    me.asks.delete(fromId)
    // Consent is checked here: no link without a live request that this player accepted.
    if (!from || !ask || !this.players.has(me.id) || Date.now() - ask.at > ASK_TTL) return
    if (!ok) return this.sendTo(from.id, { t: 'notice', text: `${me.name} said no thanks.` })
    if (this.linked(me.id) || this.linked(from.id)) return
    const link: Link = { kind: ask.kind, leader: from.id, follower: me.id }
    this.links.push(link)
    this.all({ t: 'link', link })
  }
  take(me: Player, fromId: string, ok: boolean, has = false) {
    const from = this.players.get(fromId)
    const offer = me.offers.get(fromId)
    me.offers.delete(fromId)
    if (!from || !offer || Date.now() - offer.at > ASK_TTL) return
    if (ok) return this.sendTo(from.id, { t: 'gave', to: me.id, item: offer.item })
    this.sendTo(from.id, { t: 'notice', text: has ? `${me.name} already has a ${ITEMS[offer.item].name.toLowerCase()}.` : `${me.name} said no thanks.` })
  }
  /** True, with a notice, when a moderator has muted this player. */
  hushed(me: Player) {
    if (me.muted) this.sendTo(me.id, { t: 'notice', text: 'A moderator has muted you, so others cannot see what you post.' })
    return me.muted
  }
  kv = (k: string) => this.sql<{ v: string }>`SELECT v FROM kv WHERE k = ${k}`[0]?.v ?? null
  put(k: string, v: string | null) {
    if (v === null) this.sql`DELETE FROM kv WHERE k = ${k}`
    else this.sql`INSERT INTO kv (k, v) VALUES (${k}, ${v}) ON CONFLICT (k) DO UPDATE SET v = excluded.v`
  }

  addBots(n: number) {
    const have = this.players.size - this.humans
    for (let i = have; i < Math.min(MAX_BOTS, have + n); i++) {
      const { bot, p } = newBot(i)
      const fight = this.botMode === 'fight'
      this.enter({
        id: `bot${crypto.randomUUID().slice(0, 8)}`, uid: 'bot', name: BOT_NAMES[i % BOT_NAMES.length] + (i >= BOT_NAMES.length ? ` ${Math.floor(i / BOT_NAMES.length) + 1}` : ''), look: randomLook(),
        hold: fight ? 'gelBlaster' : bot.kit.item, phone: fight ? 0 : bot.kit.phone, p, budget: new Map(), asks: new Map(), offers: new Map(), muted: false, bot,
      })
    }
  }
  setBotMode(mode: BotMode) {
    this.botMode = mode
    for (const p of this.players.values()) {
      if (!p.bot) continue
      p.hold = mode === 'fight' ? 'gelBlaster' : p.bot.kit.item
      p.phone = mode === 'fight' ? 0 : p.bot.kit.phone
      this.all({ t: 'hold', id: p.id, item: p.hold, phone: p.phone })
    }
  }
  stepBots() {
    const now = Date.now()
    const people = [...this.players.values()].filter((p) => !p.bot)
    for (const b of this.players.values()) {
      if (!b.bot) continue
      const link = this.links.find((l) => l.follower === b.id)
      const leader = link && this.players.get(link.leader)
      if (leader) {
        // Carried or led: stay with them, so being let go does not jump back
        b.p = [leader.p[0], leader.p[1], leader.p[2], leader.p[3], 0]
        b.bot.goal = { x: b.p[0], z: b.p[2] }
        this.carry(b)
        continue
      }
      let foe: Player | null = null
      let best = 45
      if (this.botMode === 'fight')
        for (const p of people) {
          const d = Math.hypot(p.p[0] - b.p[0], p.p[2] - b.p[2])
          if (d < best) { best = d; foe = p }
        }
      const v = stepBot(b.bot, b, this.botMode, foe?.p ?? null, TICK_MS / 1000)
      this.carry(b)
      if (v && Math.hypot(...v) < 40) {
        const [x, y, z, r] = b.p
        this.shots.push({ n: b.n, p: [x + Math.sin(r) - Math.cos(r) * 0.3, y + 1.45, z + Math.cos(r) + Math.sin(r) * 0.3], v, gel: true })
      }
      if (now > b.bot.talkAt) {
        b.bot.talkAt = now + rnd(40, 120) * 1000
        if (!this.kv('chatOff')) this.near(b, { t: 'chat', id: b.id, name: b.name, text: BOT_LINES[Math.floor(rnd(0, BOT_LINES.length))], near: true })
      }
    }
  }

  /** Puts a bot's position in the next frame. */
  carry(b: Player) {
    const buf = new ArrayBuffer(POS_BYTES)
    packPos(new DataView(buf), 0, b.p)
    this.moved.set(b.n, buf)
  }

  testStalls = (): number[] => JSON.parse(this.kv('testStalls') ?? '[]') as number[]
  /** Booked stalls, with test ones in the places nobody has. */
  stalls(): StallInfo[] {
    const taken = new Set(this.booked.map((s) => s.n))
    return [...this.booked, ...this.testStalls().filter((n) => !taken.has(n)).map(testStall)].sort((a, b) => a.n - b.n)
  }
  showStalls() {
    const s = JSON.stringify(this.stalls())
    if (s === this.shownStalls) return
    this.shownStalls = s
    this.all({ t: 'stalls', stalls: this.stalls() })
  }
  async refreshStalls(): Promise<boolean> {
    this.stallsAt = Date.now()
    const list = await loadStalls(this.env)
    if (list) this.booked = list
    this.showStalls()
    return list !== null
  }

  async refreshStage() {
    this.stageAt = Date.now()
    const got = await loadStage(this.env)
    if (!got) return console.error('YouTube did not answer')
    const { stage, sure } = got
    if (stage.live) this.liveSeen = Date.now()
    else if (!sure && this.stage?.live && Date.now() - this.liveSeen < STAGE_KEEP_MS) stage.live = this.stage.live
    // A failed feed is no reason to forget the videos we know
    if (!stage.videos.length && this.stage) stage.videos = this.stage.videos
    const s = JSON.stringify(stage)
    if (s === JSON.stringify(this.stage)) return
    this.stage = stage
    this.put('stage', s)
    this.all({ t: 'stage', stage })
  }

  async hello(c: Connection, id: string, m: Extract<ClientMsg, { t: 'hello' }>) {
    if (this.here.has(id)) return
    this.here.add(id)
    const i = this.held.findIndex((h) => h.shard === shardOf(c))
    if (i >= 0) this.held.splice(i, 1)
    const token = typeof m.token === 'string' && m.token.length >= 16 && m.token.length <= 64 ? m.token : crypto.randomUUID()
    const uid = await hash(token)
    // They may have left, or their shard gone down, in the meantime
    if (!this.here.has(id) || !this.shards.has(c.id)) return void this.here.delete(id)
    const no = (why: ServerMsg) => {
      this.here.delete(id)
      c.send(note('p', id, JSON.stringify(why)))
      c.send(note('x', id))
    }
    if (this.sql`SELECT 1 AS x FROM bans WHERE uid = ${uid} AND kind = 'ban'`.length) return no({ t: 'removed', banned: true })
    if (this.humans >= this.shardCount * this.shardSize) return no({ t: 'full' })
    const me = this.enter({
      id, uid, name: cleanAndCensor(m.name, NAME_MAX) || 'Guest', look: sanitizeLook(m.look), hold: null, phone: 0,
      p: cleanPos(m.p) ?? [SPAWN.x, 0, SPAWN.z, Math.PI, 0], at: c, budget: new Map(), asks: new Map(), offers: new Map(),
      muted: this.sql`SELECT 1 AS x FROM bans WHERE uid = ${uid} AND kind = 'mute'`.length > 0,
    })
    this.timer ??= setInterval(() => this.tick(), TICK_MS)
    const now = Date.now()
    this.sql`DELETE FROM snaps WHERE ts < ${now - SNAP_TTL_MS}`
    this.sql`DELETE FROM snap_views WHERE snap NOT IN (SELECT id FROM snaps)`
    this.sql`DELETE FROM snap_replies WHERE snap NOT IN (SELECT id FROM snaps)`
    // The shard adds the list of players
    const welcome: Omit<Extract<ServerMsg, { t: 'welcome' }>, 't' | 'players'> = {
      id: me.id, now,
      links: this.links,
      wishes: this.sql<Wish & Record<string, string | number>>`SELECT id, name, text, color FROM wishes ORDER BY id DESC LIMIT 150`.reverse(),
      scores: Object.fromEntries(GAMES.map((g) => [g.id, this.top(g.id)])) as unknown as Scores,
      snaps: this.sql<{ id: number; uid: string; name: string; caption: string; aud: string; names: string | null; ts: number; views: number }>`SELECT id, uid, name, caption, aud, names, ts, (SELECT COUNT(*) FROM snap_views WHERE snap = snaps.id) AS views FROM snaps WHERE ts > ${now - SNAP_TTL_MS} AND (aud = 'all' OR uid = ${uid} OR instr(aud, ${uid}) > 0) ORDER BY id DESC LIMIT 60`
        .reverse().map((s): SnapMeta => ({ id: s.id, from: s.name, caption: s.caption, everyone: s.aud === 'all', ts: s.ts, ...(s.uid === uid && { mine: { views: s.views, to: s.names ?? '', replies: this.replies(s.id) } }) })),
      supers: this.sql<{ id: number; name: string; text: string; tier: string; start_at: number }>`SELECT id, name, text, tier, start_at FROM supers WHERE status = 'approved' ORDER BY start_at DESC LIMIT 12`
        .reverse().map(toSuper),
      stalls: this.stalls(), stream: this.kv('stream') || null, stage: this.stage,
      coins: this.coins(uid), wallet: walletId(uid), shop: this.shop,
    }
    c.send(note('w', me.id, JSON.stringify(welcome)))
    // Paying in a UPI app can drop the connection before the result reaches us, so look for it on the way back in
    if (this.rzp)
      for (const o of this.sql<{ id: string }>`SELECT id FROM orders WHERE uid = ${uid} AND payment IS NULL AND ts > ${now - ORDER_CHECK_MS} ORDER BY ts DESC LIMIT 5`) await this.settle(o.id)
  }

  /** Wallet id as shown to the player, or a Razorpay payment id. Wallets are known once they have connected with or held coins. */
  findWallet(q: string): string | undefined {
    if (/^pay_\w+$/.test(q)) return this.sql<{ uid: string }>`SELECT uid FROM orders WHERE payment = ${q}`[0]?.uid
    const hex = q.toLowerCase().replace(/[^0-9a-f]/g, '')
    if (hex.length !== WALLET_LEN) return
    const here = [...this.players.values()].find((p) => p.uid.startsWith(hex))
    return here?.uid ?? this.sql<{ uid: string }>`SELECT uid FROM ledger WHERE substr(uid, 1, ${WALLET_LEN}) = ${hex} LIMIT 1`[0]?.uid
  }

  linked = (id: string) => this.links.some((l) => l.leader === id || l.follower === id)
  unlink(id: string) {
    for (const l of this.links.filter((l) => l.leader === id || l.follower === id)) this.all({ t: 'unlink', follower: l.follower })
    this.links = this.links.filter((l) => l.leader !== id && l.follower !== id)
  }

  top = (game: GameId) => this.sql<Score & Record<string, string | number>>`SELECT name, score FROM scores WHERE game = ${game} ORDER BY score DESC, ts ASC LIMIT 8`
  score(me: Player, game: GameId, score: number) {
    const g = GAMES.find((x) => x.id === game)
    const run = me.game
    me.game = undefined
    if (!g || !run || run.id !== game || !Number.isInteger(score) || score <= 0) return
    // The games run in the browser, so this is a sanity check on pace, not real anti-cheat.
    if (score > ((Date.now() - run.at) / 1000 + 2) * g.maxPerSec) return
    this.sql`INSERT INTO scores (game, uid, name, score, ts) VALUES (${game}, ${me.uid}, ${me.name}, ${score}, ${Date.now()})
      ON CONFLICT (game, uid) DO UPDATE SET score = excluded.score, name = excluded.name, ts = excluded.ts WHERE excluded.score > scores.score`
    this.all({ t: 'scores', game, top: this.top(game) })
  }

  snap(me: Player, m: Extract<ClientMsg, { t: 'snap' }>) {
    if (typeof m.img !== 'string' || m.img.length > SNAP_IMG_MAX || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.img)) return
    const now = Date.now()
    const everyone = m.to === 'all'
    const to = Array.isArray(m.to) ? [...new Set(m.to)].map((id) => this.players.get(String(id))).filter((p) => p !== undefined) : []
    if (!everyone && !to.length) return this.sendTo(me.id, { t: 'notice', text: 'Those players have left.' })
    const caption = cleanAndCensor(m.caption, CAPTION_MAX)
    this.sql`DELETE FROM snaps WHERE ts < ${now - SNAP_TTL_MS} OR id <= (SELECT COALESCE(MAX(id), 0) - 400 FROM snaps)`
    const names = everyone ? 'Everyone' : to.map((p) => p.name).join(', ').slice(0, 200)
    const aud = everyone ? 'all' : JSON.stringify(to.map((p) => p.uid))
    const { id } = this.sql<{ id: number }>`INSERT INTO snaps (uid, name, caption, img, aud, names, ts) VALUES (${me.uid}, ${me.name}, ${caption}, ${m.img}, ${aud}, ${names}, ${now}) RETURNING id`[0]
    const out: ServerMsg = { t: 'snap', snap: { id, from: me.name, caption, everyone, ts: now } }
    if (everyone) this.all(out, me.id)
    else for (const p of to) if (p.id !== me.id) this.sendTo(p.id, out)
    this.sendTo(me.id, { t: 'snap', snap: { ...out.snap, mine: { views: 0, to: names, replies: [] } } })
    if (!everyone) this.sendTo(me.id, { t: 'notice', text: `Snap sent to ${to.length === 1 ? to[0].name : `${to.length} players`}.` })
  }

  /** A private answer to a snap. It lives as long as the snap does. */
  reply(me: Player, id: number, raw: string) {
    const text = cleanAndCensor(raw, REPLY_MAX)
    if (!text || this.hushed(me)) return
    const row = this.sql<{ uid: string; aud: string }>`SELECT uid, aud FROM snaps WHERE id = ${id} AND ts > ${Date.now() - SNAP_TTL_MS}`[0]
    if (!row || row.uid === me.uid || !canSee(row, me.uid)) return this.sendTo(me.id, { t: 'notice', text: 'This snap is gone.' })
    const ts = Date.now()
    const r = this.sql<{ id: number }>`INSERT INTO snap_replies (snap, uid, name, text, ts) VALUES (${id}, ${me.uid}, ${me.name}, ${text}, ${ts}) RETURNING id`[0]
    for (const p of this.players.values()) if (p.uid === row.uid) this.sendTo(p.id, { t: 'snapReply', id, reply: { id: r.id, from: me.name, text, ts, pid: me.id } })
    this.sendTo(me.id, { t: 'notice', text: 'Reply sent.' })
  }
  replies(snap: number): SnapReply[] {
    return this.sql<{ id: number; uid: string; name: string; text: string; ts: number }>`SELECT id, uid, name, text, ts FROM snap_replies WHERE snap = ${snap} ORDER BY id DESC LIMIT 50`
      .reverse().map(({ uid, name, ...r }) => ({ ...r, from: name, pid: [...this.players.values()].find((p) => p.uid === uid)?.id }))
  }

  /** Counts each person once and tells the sender. */
  viewed(id: number, owner: string, uid: string) {
    if (!this.sql`INSERT INTO snap_views (snap, uid) VALUES (${id}, ${uid}) ON CONFLICT DO NOTHING RETURNING snap`.length) return
    const { n } = this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM snap_views WHERE snap = ${id}`[0]
    for (const p of this.players.values()) if (p.uid === owner) this.sendTo(p.id, { t: 'snapViews', id, views: n })
  }

  get rzp() {
    return Razorpay.from(this.env)
  }
  get shop(): ShopMode {
    return this.rzp?.mode ?? (this.env.COINS_DEMO === 'true' ? 'demo' : 'off')
  }
  coins = (uid: string) => this.sql<{ n: number }>`SELECT COALESCE(SUM(delta), 0) AS n FROM ledger WHERE uid = ${uid}`[0].n
  /** Adds one ledger row and tells the player. False if this (kind, ref) was already booked. */
  book(uid: string, delta: number, kind: 'buy' | 'super' | 'superBack' | 'refund' | 'admin', ref: string, payment?: string): boolean {
    const done = this.sql`INSERT INTO ledger (uid, delta, kind, ref, ts) VALUES (${uid}, ${delta}, ${kind}, ${ref}, ${Date.now()}) ON CONFLICT DO NOTHING RETURNING id`.length > 0
    if (done) for (const p of this.players.values()) if (p.uid === uid) this.sendTo(p.id, { t: 'coins', coins: this.coins(uid), ...(kind === 'buy' && { added: delta, payment }) })
    return done
  }

  async buy(me: Player, packId: string) {
    const pack = COIN_PACKS.find((p) => p.id === packId)
    const fail = () => { this.sendTo(me.id, { t: 'buyFailed' }) }
    if (!pack || this.shop === 'off') return fail()
    if (!this.rzp) return void this.book(me.uid, pack.coins, 'buy', `demo_${crypto.randomUUID()}`)
    const paise = paiseFor(pack.coins)
    try {
      const id = await this.rzp.createOrder(paise, { coins: String(pack.coins), wallet: walletId(me.uid) })
      this.sql`INSERT INTO orders (id, uid, coins, paise, ts) VALUES (${id}, ${me.uid}, ${pack.coins}, ${paise}, ${Date.now()})`
      this.sendTo(me.id, { t: 'order', order: id, key: this.rzp.key, paise, coins: pack.coins })
    } catch (e) {
      console.error('razorpay order failed', e)
      fail()
    }
  }

  /** The only way bought coins are credited: ask Razorpay what was really paid for one of our orders. */
  async settle(orderId: string): Promise<boolean> {
    const order = this.sql<{ uid: string; coins: number; paise: number; payment: string | null }>`SELECT uid, coins, paise, payment FROM orders WHERE id = ${orderId}`[0]
    if (!order || !this.rzp) return false
    if (order.payment) return true
    try {
      const good = (p: Payment) => p.order_id === orderId && p.amount === order.paise && p.currency === 'INR'
      const list = (await this.rzp.payments(orderId)).filter(good)
      if (list.some((p) => p.status === 'refunded')) return true
      // Razorpay refunds payments that stay authorized, so capture here in case auto-capture is off
      let paid = list.find((p) => p.status === 'captured')
      const held = list.find((p) => p.status === 'authorized')
      if (!paid && held) paid = await this.rzp.capture(held)
      if (!paid || !good(paid) || paid.status !== 'captured') return false
      this.sql`UPDATE orders SET payment = ${paid.id} WHERE id = ${orderId}`
      this.book(order.uid, order.coins, 'buy', orderId, paid.id)
      return true
    } catch (e) {
      console.error('razorpay settle failed', orderId, e)
      return false
    }
  }

  /** Takes back the coins a refund paid for, as far as they are still unspent. */
  refunded(r: Refund) {
    const order = this.sql<{ uid: string }>`SELECT uid FROM orders WHERE payment = ${r.payment_id}`[0]
    if (!order) return
    const back = Math.max(0, Math.min(this.coins(order.uid), Math.round(r.amount / COIN_PAISE)))
    this.book(order.uid, -back, 'refund', r.id)
  }

  async webhook(req: Request): Promise<Response> {
    const raw = await req.text()
    if (!(await Razorpay.webhookOk(this.env, raw, req.headers.get('x-razorpay-signature')))) return new Response('Bad signature', { status: 401 })
    const { event, payload } = JSON.parse(raw) as { event: string; payload: { payment?: { entity: Payment }; refund?: { entity: Refund } } }
    if (event === 'refund.processed' && payload.refund) this.refunded(payload.refund.entity)
    const order = payload.payment?.entity.order_id
    const ours = order && this.sql`SELECT id FROM orders WHERE id = ${order}`.length > 0
    // Razorpay sends the event again later when it gets an error back
    if ((event === 'payment.captured' || event === 'order.paid') && ours && !(await this.settle(order))) return new Response('Try again', { status: 503 })
    return Response.json({ ok: true })
  }

  /** Takes a super chat out of the sky and returns its coins. */
  removeSuper(id: number): boolean {
    const row = this.sql<{ uid: string }>`UPDATE supers SET status = 'rejected' WHERE id = ${id} AND status != 'rejected' RETURNING uid`[0]
    if (!row) return false
    const paid = this.sql<{ delta: number }>`SELECT delta FROM ledger WHERE kind = 'super' AND ref = ${String(id)}`[0]
    if (paid) this.book(row.uid, -paid.delta, 'superBack', String(id))
    this.all({ t: 'unsuper', id })
    return true
  }

  /** Puts a paid super chat at the end of the drone queue. */
  approve(id: number): boolean {
    const row = this.sql<{ id: number; name: string; text: string; tier: string }>`SELECT id, name, text, tier FROM supers WHERE id = ${id} AND status = 'pending'`[0]
    if (!row) return false
    const last = this.sql<{ tier: string; start_at: number }>`SELECT tier, start_at FROM supers WHERE status = 'approved' ORDER BY start_at DESC LIMIT 1`[0]
    const free = last ? last.start_at + toSuper({ ...row, ...last }).seconds * 1000 + 1500 : 0
    const start_at = Math.max(Date.now() + 1500, free)
    this.sql`UPDATE supers SET status = 'approved', start_at = ${start_at} WHERE id = ${id}`
    this.all({ t: 'super', sc: toSuper({ ...row, start_at }) })
    return true
  }

  /** The ADMIN_TOKEN secret, or the session of a Supabase account in the admins table. */
  async admin(req: Request): Promise<boolean> {
    const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
    if (!token) return false
    if (this.env.ADMIN_TOKEN && token === this.env.ADMIN_TOKEN) return true
    if (token.split('.').length !== 3) return false
    const key = await hash(token)
    if ((this.adminOk.get(key) ?? 0) > Date.now()) return true
    if (!(await isAdmin(this.env, token))) return false
    this.adminOk.clear()
    this.adminOk.set(key, Date.now() + ADMIN_MS)
    return true
  }
  /** Sends every tab of one browser out, and keeps it out if banned. */
  remove(uid: string, name: string, banned: boolean) {
    if (banned) this.sql`INSERT INTO bans (uid, kind, name, ts) VALUES (${uid}, 'ban', ${name}, ${Date.now()}) ON CONFLICT DO NOTHING`
    for (const p of [...this.players.values()]) {
      if (p.uid !== uid) continue
      this.sendTo(p.id, { t: 'removed', banned })
      p.at?.send(note('x', p.id))
      this.drop(p.id)
    }
  }
  /** `q` narrows the list of players to names that contain it. */
  overview(q = '') {
    const want = q.toLowerCase()
    const people = [...this.players.values()].filter((p) => !p.bot)
    const found = people.filter((p) => p.name.toLowerCase().includes(want))
    return {
      found: found.length, places: this.shardCount * this.shardSize, shards: new Set(people.map((p) => p.at)).size,
      online: this.humans, shop: this.shop, supabase: supabase(this.env) !== null, stream: this.kv('stream') || null, live: this.stage?.live != null, chatOff: this.kv('chatOff') !== null,
      bots: this.players.size - this.humans, botMode: this.botMode, testStalls: this.testStalls(), stalls: this.stalls().map(({ n, name, test, products }) => ({ n, name, test: test === true, products: products.length })),
      players: found.slice(0, 100).map((p) => ({ id: p.id, name: p.name, muted: p.muted, wallet: walletId(p.uid), coins: this.coins(p.uid) })),
      bans: this.sql<{ uid: string; kind: string; name: string; ts: number }>`SELECT uid, kind, name, ts FROM bans ORDER BY ts DESC LIMIT 200`.map(({ uid, ...b }) => ({ ...b, wallet: walletId(uid) })),
      wishes: this.sql`SELECT id, name, text, ts FROM wishes ORDER BY id DESC LIMIT 60`,
      snaps: this.sql`SELECT id, name, caption, ts FROM snaps WHERE aud = 'all' AND ts > ${Date.now() - SNAP_TTL_MS} ORDER BY id DESC LIMIT 40`,
      supers: this.sql`SELECT id, name, text, tier, status, ts FROM supers ORDER BY id DESC LIMIT 50`,
    }
  }

  /**
   * Razorpay's webhook, and the admin API (see README). GET lists recent super chats, or with
   * ?find=<wallet or payment id> one wallet; POST takes {action, id, amount, text, on}.
   */
  async onRequest(req: Request): Promise<Response> {
    const url = new URL(req.url)
    if (req.method === 'POST' && url.pathname.endsWith('/razorpay')) return this.webhook(req)
    if (!(await this.admin(req))) return new Response('Unauthorized', { status: 401 })
    if (req.method === 'GET') {
      const find = url.searchParams.get('find')
      const snap = url.searchParams.get('snap')
      // Private snaps stay private, from admins too
      if (snap) return Response.json({ img: this.sql<{ img: string }>`SELECT img FROM snaps WHERE id = ${Number(snap) || 0} AND aud = 'all'`[0]?.img ?? null })
      if (!find) return Response.json(this.overview(url.searchParams.get('q') ?? ''))
      const uid = this.findWallet(find)
      if (!uid) return Response.json({ ok: false, error: 'no wallet found' }, { status: 404 })
      return Response.json({
        wallet: walletId(uid), coins: this.coins(uid),
        orders: this.sql`SELECT id, payment, coins, paise, ts FROM orders WHERE uid = ${uid} ORDER BY ts DESC LIMIT 50`,
        ledger: this.sql`SELECT delta, kind, ref, ts FROM ledger WHERE uid = ${uid} ORDER BY id DESC LIMIT 50`,
      })
    }
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
    const body = (await req.json().catch(() => ({}))) as { action?: string; id?: string | number; amount?: number; text?: string; on?: boolean }
    const id = Number(body.id)
    const target = this.players.get(String(body.id))
    const done = Response.json({ ok: true })
    const no = (error: string) => Response.json({ ok: false, error }, { status: 400 })
    switch (body.action) {
      case 'approve':
        return Response.json({ ok: this.approve(id) })
      case 'removeSuper':
        return Response.json({ ok: this.removeSuper(id) })
      case 'coins': {
        const uid = this.findWallet(String(body.id ?? ''))
        const n = Number(body.amount)
        if (!uid || !Number.isInteger(n) || !n || this.coins(uid) + n < 0) return Response.json({ ok: false, error: 'needs a known wallet and an amount it can cover' }, { status: 400 })
        this.book(uid, n, 'admin', crypto.randomUUID())
        return Response.json({ ok: true, coins: this.coins(uid) })
      }
      case 'removeWish':
        this.sql`DELETE FROM wishes WHERE id = ${id}`
        this.all({ t: 'unwish', id })
        return Response.json({ ok: true })
      case 'removeSnap':
        this.sql`DELETE FROM snaps WHERE id = ${id}`
        this.all({ t: 'unsnap', id })
        return Response.json({ ok: true })
      case 'stream': {
        // Without an id the stage goes back to the channel
        const v = String(body.id ?? '')
        if (v && !/^[\w-]{11}$/.test(v)) return Response.json({ ok: false, error: 'id must be an 11 character YouTube video id' }, { status: 400 })
        this.put('stream', v)
        this.all({ t: 'stream', id: v || null })
        return done
      }
      case 'bots':
        this.addBots(Math.max(0, Math.min(MAX_BOTS, Math.floor(Number(body.amount)) || 0)))
        return done
      case 'clearBots':
        for (const p of [...this.players.values()]) if (p.bot) this.drop(p.id)
        return done
      case 'botMode':
        if (!BOT_MODES.includes(body.id as BotMode)) return no('unknown bot mode')
        this.setBotMode(body.id as BotMode)
        return done
      case 'testStall': {
        // id is a stall number from 1, or "all"
        const list = body.id === 'all' ? STALLS.map((_, n) => n) : [id - 1]
        if (!list.every((n) => Number.isInteger(n) && n >= 0 && n < STALLS.length)) return no('there is no such stall')
        const now = this.testStalls()
        this.put('testStalls', JSON.stringify(body.on === false ? now.filter((n) => !list.includes(n)) : [...new Set([...now, ...list])]))
        this.showStalls()
        return done
      }
      case 'refreshStalls':
        return (await this.refreshStalls()) ? done : Response.json({ ok: false, error: 'Supabase did not answer' }, { status: 502 })
      case 'testSuper': {
        const text = cleanAndCensor(String(body.text ?? ''), SUPER_MAX)
        if (!text) return no('write a message first')
        const row = this.sql<{ id: number }>`INSERT INTO supers (uid, name, text, tier, status, start_at, ts) VALUES ('admin', 'Winter Fest', ${text}, ${SUPER_TIERS[0].id}, 'pending', 0, ${Date.now()}) RETURNING id`[0]
        return Response.json({ ok: this.approve(row.id) })
      }
      case 'announce': {
        const text = cleanAndCensor(String(body.text ?? ''), CHAT_MAX)
        if (!text) return no('write a message first')
        this.all({ t: 'announce', text })
        return done
      }
      case 'chat':
        this.put('chatOff', body.on === false ? '1' : null)
        this.all({ t: 'announce', text: body.on === false ? 'Public chat is paused.' : 'Public chat is back.' })
        return done
      case 'kick':
      case 'ban':
        if (!target) return no('that player has left')
        if (target.bot) this.drop(target.id)
        else this.remove(target.uid, target.name, body.action === 'ban')
        return done
      case 'mute':
        if (!target || target.bot) return no('that player has left')
        if (body.on === false) this.sql`DELETE FROM bans WHERE uid = ${target.uid} AND kind = 'mute'`
        else this.sql`INSERT INTO bans (uid, kind, name, ts) VALUES (${target.uid}, 'mute', ${target.name}, ${Date.now()}) ON CONFLICT DO NOTHING`
        for (const p of this.players.values()) if (p.uid === target.uid) p.muted = body.on !== false
        return done
      case 'unban': {
        // id is the wallet id shown in the list; this lifts a ban and a mute
        const hex = String(body.id ?? '').toLowerCase().replace(/[^0-9a-f]/g, '')
        if (hex.length !== WALLET_LEN) return no('unknown player')
        this.sql`DELETE FROM bans WHERE substr(uid, 1, ${WALLET_LEN}) = ${hex}`
        for (const p of this.players.values()) if (p.uid.startsWith(hex)) p.muted = false
        return done
      }
    }
    return Response.json({ ok: false, error: 'unknown action' }, { status: 400 })
  }
}

const WALLET_LEN = 12
const walletId = (uid: string) => uid.slice(0, WALLET_LEN).toUpperCase().replace(/(.{4})(?=.)/g, '$1-')
const shardOf = (c: Connection) => parseInt(c.id, 10)
const canSee = (snap: { uid: string; aud: string }, uid: string) => snap.aud === 'all' || snap.uid === uid || (JSON.parse(snap.aud) as string[]).includes(uid)
const toSuper = (r: { id: number; name: string; text: string; tier: string; start_at: number }): SuperChat => {
  const tier = SUPER_TIERS.find((t) => t.id === r.tier) ?? SUPER_TIERS[0]
  return { id: r.id, name: r.name, text: r.text, tier: tier.id, startAt: r.start_at, seconds: tier.seconds }
}
const r2 = (n: number) => Math.round(n * 100) / 100
function cleanPos(p: unknown): Pos | null {
  if (!Array.isArray(p) || p.length !== 5 || !p.every((n) => Number.isFinite(n))) return null
  const [x, y, z, r, a] = p as Pos
  if (Math.hypot(x, z) > WORLD_R + 1 || y < -1 || y > 30) return null
  return [r2(x), r2(y), r2(z), r2(r), a >= 0 && a <= ANIM_MAX ? Math.floor(a) : 0]
}

/** Sends a player to a shard. Nobody outside can reach the hub's own socket, since every upgrade ends up here. */
async function join(request: Request, env: Env): Promise<Response> {
  const hub = await getServerByName(env.Festival as never, ROOM) as unknown as DurableObjectStub<Festival>
  const shard = await hub.place()
  if (shard < 0) {
    const { 0: theirs, 1: ws } = new WebSocketPair()
    ws.accept()
    ws.send(JSON.stringify({ t: 'full' } satisfies ServerMsg))
    ws.close(4001, 'full')
    return new Response(null, { status: 101, webSocket: theirs })
  }
  const stub = env.Shard.get(env.Shard.idFromName(`shard-${shard}`), { locationHint: env.SHARD_REGION || undefined })
  const headers = new Headers(request.headers)
  headers.set('x-shard', String(shard))
  return stub.fetch(new Request(request, { headers }))
}

export { Shard } from './shard.ts'
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/razorpay') {
      const room = await getServerByName(env.Festival as never, ROOM) as unknown as DurableObjectStub
      return room.fetch(new Request(new URL(`/parties/festival/${ROOM}/razorpay`, request.url), request))
    }
    if (pathname === '/api/keep') {
      // Safari drops cookies written by scripts after a week. Sent back by the server, the one holding the coins lasts a year.
      const token = request.headers.get('cookie')?.match(/(?:^|; )wf_token=([0-9a-f]{32})(?:;|$)/)?.[1]
      const secure = request.url.startsWith('https:') ? '; Secure' : ''
      return new Response(null, { status: 204, headers: token ? { 'set-cookie': `wf_token=${token}; Max-Age=31536000; Path=/; SameSite=Lax${secure}` } : {} })
    }
    if (request.headers.get('upgrade')?.toLowerCase() === 'websocket') return pathname === `/parties/${PARTY}/${ROOM}` ? join(request, env) : new Response('Not found', { status: 404 })
    // The admin API and the webhook. Shards are not for anyone to call.
    if (pathname !== `/parties/${PARTY}/${ROOM}` && pathname !== `/parties/${PARTY}/${ROOM}/razorpay`) return new Response('Not found', { status: 404 })
    return (await routePartykitRequest(request, env as never)) ?? new Response('Not found', { status: 404 })
  },
} satisfies ExportedHandler<Env>
