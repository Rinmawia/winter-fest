import {
  DM_KEEP, DM_MAX, DM_PAGE, DM_PHOTOS, DM_PINS, type DmChat, type DmClientMsg, type DmMsg, SNAP_IMG_MAX, type ServerMsg, cleanAndCensor, isReaction, packLook, sanitizeLook,
} from '@winter-fest/shared'

type Sql = <T = Record<string, string | number | boolean | null>>(strings: TemplateStringsArray, ...values: (string | number | boolean | null)[]) => T[]
/** Somebody here, as far as a chat cares. */
export interface Who { id: string; uid: string; tag: string; name: string; bot?: unknown }
/** The parts of the hub this needs. */
export interface Host {
  sql: Sql
  players: Map<string, Who>
  sendTo(id: string, m: ServerMsg): void
  sendAll(uid: string, m: ServerMsg): void
  hushed(me: Who): boolean
}
/** The other person in a chat, here or not. */
interface Them { uid: string; tag: string; name: string }
interface Row { id: number; uid: string; text: string; ratio: number | null; re: number | null; ra: string | null; rb: string | null; gone: number; ts: number
  ruid: string | null; rtext: string | null; rratio: number | null; rgone: number | null }
interface ChatRow { other: string; tag: string; name: string; last: number; unread: number; pinned: number; cleared: number; blocked: number; look: string | null; now: string | null; theirs: number | null }

const pairOf = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
/** Bots have no wallet of their own. */
const uidOf = (p: Who) => (p.bot ? `bot:${p.id}` : p.uid)
const tagOf = (p: Who) => p.tag || p.id
const idOf = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0)

/** `ra` is the reaction of whoever wrote it, `rb` that of the other one. */
function seen(r: Row, uid: string): DmMsg {
  const mine = r.uid === uid
  const [my, their] = mine ? [r.ra, r.rb] : [r.rb, r.ra]
  if (r.gone) return { id: r.id, mine, text: '', ts: r.ts, gone: true }
  return {
    id: r.id, mine, text: r.text, ts: r.ts, ...(r.ratio && { img: r.ratio }), ...(my && { my }), ...(their && { their }),
    ...(r.re && r.ruid !== null && { re: { id: r.re, mine: r.ruid === uid, text: (r.rtext ?? '').slice(0, 120), ...(r.rratio && { img: true }), ...(r.rgone && { gone: true }) } }),
  }
}

/** Private chats: who wrote what to whom, what is unread, pinned, deleted or blocked. */
export class Dms {
  constructor(private h: Host) {}
  /** The hub's, free to be passed around. */
  sql: Sql = (q, ...v) => this.h.sql(q, ...v)

  static tables(sql: SqlStorage) {
    // `only` is set when the other one had blocked the writer: nobody but the writer ever sees it
    sql.exec(`CREATE TABLE IF NOT EXISTS dm_msgs (id INTEGER PRIMARY KEY AUTOINCREMENT, pair TEXT NOT NULL, uid TEXT NOT NULL, k TEXT NOT NULL, text TEXT NOT NULL, ratio REAL, re INTEGER, ra TEXT, rb TEXT, gone INTEGER NOT NULL DEFAULT 0, only_uid TEXT, ts INTEGER NOT NULL)`)
    sql.exec(`CREATE INDEX IF NOT EXISTS dm_msgs_pair ON dm_msgs (pair, id)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS dm_imgs (msg INTEGER PRIMARY KEY, img TEXT NOT NULL)`)
    // One row for each of the two. Everything up to `cleared` was deleted by this one
    sql.exec(`CREATE TABLE IF NOT EXISTS dm_chats (uid TEXT NOT NULL, other TEXT NOT NULL, tag TEXT NOT NULL, name TEXT NOT NULL, last INTEGER NOT NULL DEFAULT 0, unread INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0, cleared INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (uid, other))`)
    if (!sql.exec(`PRAGMA table_info(people)`).toArray().some((c) => c.name === 'tag')) sql.exec(`ALTER TABLE people ADD COLUMN tag TEXT`)
    sql.exec(`CREATE INDEX IF NOT EXISTS people_tag ON people (tag)`)
    // Bots are gone after a restart, and so is what they said
    sql.exec(`DELETE FROM dm_msgs WHERE pair LIKE 'bot:%' OR pair LIKE '%|bot:%'`)
    sql.exec(`DELETE FROM dm_chats WHERE other LIKE 'bot:%' OR uid LIKE 'bot:%'`)
    sql.exec(`DELETE FROM dm_imgs WHERE msg NOT IN (SELECT id FROM dm_msgs)`)
  }

  /** Someone you have a chat with, who is here, or who was here before. */
  find(me: Who, tag: unknown): Them | null {
    if (typeof tag !== 'string' || !tag || tag.length > 40) return null
    const { sql } = this
    const had = sql<{ other: string; tag: string; name: string }>`SELECT other, tag, name FROM dm_chats WHERE uid = ${me.uid} AND tag = ${tag}`[0]
    if (had) return { uid: had.other, tag, name: had.name }
    for (const p of this.h.players.values()) if (tagOf(p) === tag) return uidOf(p) === me.uid ? null : { uid: uidOf(p), tag, name: p.name }
    const was = sql<{ uid: string; name: string }>`SELECT uid, name FROM people WHERE tag = ${tag} LIMIT 1`[0]
    return was && was.uid !== me.uid ? { uid: was.uid, tag, name: was.name } : null
  }

  chats(uid: string, other?: string): DmChat[] {
    const rows = other === undefined
      ? this.sql<ChatRow>`SELECT c.*, p.name AS now, p.look AS look, o.seen AS theirs FROM dm_chats c LEFT JOIN people p ON p.uid = c.other LEFT JOIN dm_chats o ON o.uid = c.other AND o.other = c.uid WHERE c.uid = ${uid} AND (c.last > c.cleared OR c.blocked = 1) ORDER BY c.pinned DESC, c.last DESC LIMIT 200`
      : this.sql<ChatRow>`SELECT c.*, p.name AS now, p.look AS look, o.seen AS theirs FROM dm_chats c LEFT JOIN people p ON p.uid = c.other LEFT JOIN dm_chats o ON o.uid = c.other AND o.other = c.uid WHERE c.uid = ${uid} AND c.other = ${other}`
    return rows.map((c) => {
      const last = c.last > c.cleared ? this.row(c.last) : undefined
      let look: string | null = null
      try { if (c.look) look = packLook(sanitizeLook(JSON.parse(c.look))) } catch { /* no face then */ }
      return { tag: c.tag, name: c.now ?? c.name, look, last: last ? seen(last, uid) : null, unread: c.unread, pinned: c.pinned > 0, blocked: c.blocked > 0, read: c.theirs ?? 0 }
    })
  }
  row(id: number): (Row & { pair: string; only_uid: string | null }) | undefined {
    return this.sql<Row & { pair: string; only_uid: string | null }>`SELECT m.*, r.uid AS ruid, r.text AS rtext, r.ratio AS rratio, r.gone AS rgone FROM dm_msgs m LEFT JOIN dm_msgs r ON r.id = m.re WHERE m.id = ${id}`[0]
  }
  /** A message this person may see, and who the other one is. */
  mine(uid: string, v: unknown) {
    const id = idOf(v)
    const r = id ? this.row(id) : undefined
    if (!r || (r.only_uid && r.only_uid !== uid)) return null
    const [a, b] = r.pair.split('|')
    if (a !== uid && b !== uid) return null
    const other = a === uid ? b : a
    const chat = this.sql<{ cleared: number; tag: string }>`SELECT cleared, tag FROM dm_chats WHERE uid = ${uid} AND other = ${other}`[0]
    return chat && chat.cleared < id ? { r, other, tag: chat.tag } : null
  }
  isBlocked = (uid: string, other: string) => this.sql`SELECT 1 AS x FROM dm_chats WHERE uid = ${uid} AND other = ${other} AND blocked = 1`.length > 0

  onMessage(me: Who, m: DmClientMsg) {
    switch (m.t) {
      case 'dm': return this.write(me, m)
      case 'dmGet': return this.page(me, m)
      case 'dmImg': {
        const it = this.mine(me.uid, m.id)
        const img = it && !it.r.gone ? this.sql<{ img: string }>`SELECT img FROM dm_imgs WHERE msg = ${it.r.id}`[0]?.img : undefined
        return this.h.sendTo(me.id, { t: 'dmImg', id: idOf(m.id), img: img ?? null })
      }
      case 'dmRead': {
        const to = this.find(me, m.tag)
        if (to) this.read(me.uid, tagOf(me), to, idOf(m.id))
        return
      }
      case 'dmReact': {
        const it = this.mine(me.uid, m.id)
        if (!it || it.r.gone || (m.emoji !== null && !isReaction(m.emoji))) return
        if (it.r.uid === me.uid) this.sql`UPDATE dm_msgs SET ra = ${m.emoji} WHERE id = ${it.r.id}`
        else this.sql`UPDATE dm_msgs SET rb = ${m.emoji} WHERE id = ${it.r.id}`
        return this.changed(me, it.r.id, it.other, it.tag, it.r.uid === it.other && m.emoji !== null && m.emoji !== it.r.rb)
      }
      case 'dmUnsend': {
        const it = this.mine(me.uid, m.id)
        if (!it || it.r.gone || it.r.uid !== me.uid) return
        this.sql`UPDATE dm_msgs SET gone = 1, text = '', ratio = NULL, ra = NULL, rb = NULL WHERE id = ${it.r.id}`
        this.sql`DELETE FROM dm_imgs WHERE msg = ${it.r.id}`
        return this.changed(me, it.r.id, it.other, it.tag)
      }
      case 'dmType': {
        const to = this.find(me, m.tag)
        if (to && !this.isBlocked(to.uid, me.uid)) this.h.sendAll(to.uid, { t: 'dmType', tag: tagOf(me) })
        return
      }
      case 'dmChat': return this.manage(me, m)
    }
  }

  write(me: Who, m: Extract<DmClientMsg, { t: 'dm' }>) {
    const { sql } = this
    const k = String(m.k ?? '').slice(0, 40)
    const no = (text?: string) => {
      if (text) this.h.sendTo(me.id, { t: 'notice', text })
      this.h.sendTo(me.id, { t: 'dmNo', k })
    }
    const text = cleanAndCensor(m.text, DM_MAX)
    const img = typeof m.img === 'string' ? m.img : null
    if (img && (img.length > SNAP_IMG_MAX || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(img))) return no('That photo could not be sent.')
    if (!k || (!text && !img)) return no()
    if (this.h.hushed(me)) return no()
    const to = this.find(me, m.to)
    if (!to) return no('That player has not been here for a long time.')
    if (this.isBlocked(me.uid, to.uid)) return no(`You blocked ${to.name}. Unblock them to write.`)
    const pair = pairOf(me.uid, to.uid)
    // Sent again because the answer got lost
    if (sql`SELECT 1 AS x FROM (SELECT k, uid FROM dm_msgs WHERE pair = ${pair} ORDER BY id DESC LIMIT 100) WHERE k = ${k} AND uid = ${me.uid}`.length) return this.h.sendTo(me.id, { t: 'dm', chat: this.chats(me.uid, to.uid)[0], k })
    const re = this.mine(me.uid, m.re)
    const only = this.isBlocked(to.uid, me.uid) ? me.uid : null
    const ratio = img ? Math.min(2.5, Math.max(0.4, Number(m.ratio) || 1)) : null
    const { id } = sql<{ id: number }>`INSERT INTO dm_msgs (pair, uid, k, text, ratio, re, only_uid, ts) VALUES (${pair}, ${me.uid}, ${k}, ${text}, ${ratio}, ${re?.r.pair === pair ? re.r.id : null}, ${only}, ${Date.now()}) RETURNING id`[0]
    if (img) sql`INSERT INTO dm_imgs (msg, img) VALUES (${id}, ${img})`
    // Whoever writes has read what came before
    this.read(me.uid, tagOf(me), to, id - 1)
    sql`INSERT INTO dm_chats (uid, other, tag, name, last, seen) VALUES (${me.uid}, ${to.uid}, ${to.tag}, ${to.name}, ${id}, ${id}) ON CONFLICT (uid, other) DO UPDATE SET last = excluded.last, seen = excluded.seen, unread = 0`
    if (!only) sql`INSERT INTO dm_chats (uid, other, tag, name, last, unread) VALUES (${to.uid}, ${me.uid}, ${tagOf(me)}, ${me.name}, ${id}, 1) ON CONFLICT (uid, other) DO UPDATE SET last = excluded.last, unread = unread + 1, tag = excluded.tag, name = excluded.name`
    if (id % 20 === 0) this.trim(pair)
    const chat = this.chats(me.uid, to.uid)[0]
    for (const p of this.h.players.values()) if (p.uid === me.uid && !p.bot) this.h.sendTo(p.id, { t: 'dm', chat, ...(p.id === me.id && { k }) })
    if (!only) this.h.sendAll(to.uid, { t: 'dm', chat: this.chats(to.uid, me.uid)[0] })
    if (to.uid.startsWith('bot:')) this.botAnswers(me, to, id)
  }
  /** Bots read it, type for a moment and say hello. */
  botAnswers(me: Who, to: Them, id: number) {
    setTimeout(() => {
      this.read(to.uid, to.tag, { uid: me.uid, tag: tagOf(me), name: me.name }, id)
      this.h.sendAll(me.uid, { t: 'dmType', tag: to.tag })
    }, 700)
    setTimeout(() => {
      const bot = this.h.players.get(to.tag)
      if (bot) this.write({ id: bot.id, uid: to.uid, tag: '', name: bot.name }, { t: 'dm', to: tagOf(me), text: 'hey! come find me by the stage', k: `bot${id}` })
    }, 2400)
  }
  /** Old messages go, those both have deleted first of all. */
  trim(pair: string) {
    const { sql } = this
    const [a, b] = pair.split('|')
    const gone = sql<{ n: number; c: number }>`SELECT COUNT(*) AS c, MIN(cleared) AS n FROM dm_chats WHERE (uid = ${a} AND other = ${b}) OR (uid = ${b} AND other = ${a})`[0]
    const old = sql<{ id: number }>`SELECT id FROM dm_msgs WHERE pair = ${pair} ORDER BY id DESC LIMIT 1 OFFSET ${DM_KEEP}`[0]?.id ?? 0
    const upTo = Math.max(old, gone.c === 2 ? gone.n : 0)
    if (upTo) {
      sql`DELETE FROM dm_imgs WHERE msg IN (SELECT id FROM dm_msgs WHERE pair = ${pair} AND id <= ${upTo})`
      sql`DELETE FROM dm_msgs WHERE pair = ${pair} AND id <= ${upTo}`
    }
    const last = sql<{ msg: number }>`SELECT msg FROM dm_imgs ORDER BY msg DESC LIMIT 1 OFFSET ${DM_PHOTOS}`[0]?.msg
    if (last) sql`DELETE FROM dm_imgs WHERE msg <= ${last}`
  }

  page(me: Who, m: Extract<DmClientMsg, { t: 'dmGet' }>) {
    const to = this.find(me, m.tag)
    const before = idOf(m.before)
    if (!to) return this.h.sendTo(me.id, { t: 'dmPage', tag: String(m.tag).slice(0, 40), ...(before && { before }), msgs: [], more: false })
    const cleared = this.sql<{ cleared: number }>`SELECT cleared FROM dm_chats WHERE uid = ${me.uid} AND other = ${to.uid}`[0]?.cleared ?? 0
    const rows = this.sql<Row>`SELECT m.*, r.uid AS ruid, r.text AS rtext, r.ratio AS rratio, r.gone AS rgone FROM dm_msgs m LEFT JOIN dm_msgs r ON r.id = m.re
      WHERE m.pair = ${pairOf(me.uid, to.uid)} AND m.id > ${cleared} AND m.id < ${before || Number.MAX_SAFE_INTEGER} AND (m.only_uid IS NULL OR m.only_uid = ${me.uid}) ORDER BY m.id DESC LIMIT ${DM_PAGE + 1}`
    const more = rows.length > DM_PAGE
    this.h.sendTo(me.id, { t: 'dmPage', tag: to.tag, ...(before && { before }), msgs: rows.slice(0, DM_PAGE).reverse().map((r) => seen(r, me.uid)), more })
  }
  /** `uid` has read what `to` wrote, up to `id`. */
  read(uid: string, tag: string, to: Them, id: number) {
    const c = this.sql<{ seen: number; last: number; unread: number }>`SELECT seen, last, unread FROM dm_chats WHERE uid = ${uid} AND other = ${to.uid}`[0]
    if (!c) return
    const upTo = Math.min(id, c.last)
    if (upTo <= c.seen) return
    this.sql`UPDATE dm_chats SET seen = ${upTo} WHERE uid = ${uid} AND other = ${to.uid}`
    if (c.unread) this.count(uid, to.uid)
    this.h.sendAll(uid, { t: 'dmRead', tag: to.tag, id: upTo, mine: true })
    if (c.unread && !this.isBlocked(uid, to.uid)) this.h.sendAll(to.uid, { t: 'dmRead', tag, id: upTo })
  }
  count(uid: string, other: string) {
    this.sql`UPDATE dm_chats SET unread = (SELECT COUNT(*) FROM dm_msgs m WHERE m.pair = ${pairOf(uid, other)} AND m.id > MAX(dm_chats.seen, dm_chats.cleared) AND m.uid = ${other} AND m.gone = 0 AND m.only_uid IS NULL) WHERE uid = ${uid} AND other = ${other}`
  }
  /** Tells both sides about a message that changed. `reacted`: `me` just reacted to what the other one wrote. */
  changed(me: Who, id: number, other: string, tag: string, reacted = false) {
    const r = this.row(id)
    if (!r) return
    this.h.sendAll(me.uid, { t: 'dmMsg', tag, msg: seen(r, me.uid) })
    if (r.only_uid) return
    const theirs = this.sql<{ cleared: number; blocked: number }>`SELECT cleared, blocked FROM dm_chats WHERE uid = ${other} AND other = ${me.uid}`[0]
    if (!theirs || theirs.cleared >= id) return
    this.h.sendAll(other, { t: 'dmMsg', tag: tagOf(me), msg: seen(r, other), ...(reacted && !theirs.blocked && { reacted }) })
    if (!r.gone) return
    // One taken back before it was read no longer counts
    this.count(other, me.uid)
    this.h.sendAll(other, { t: 'dmChats', chats: this.chats(other) })
  }
  manage(me: Who, m: Extract<DmClientMsg, { t: 'dmChat' }>) {
    const { sql } = this
    const to = this.find(me, m.tag)
    if (!to) return
    if (m.do === 'block') {
      sql`INSERT INTO dm_chats (uid, other, tag, name, blocked) VALUES (${me.uid}, ${to.uid}, ${to.tag}, ${to.name}, 1) ON CONFLICT (uid, other) DO UPDATE SET blocked = 1`
    } else if (m.do === 'unblock') sql`UPDATE dm_chats SET blocked = 0 WHERE uid = ${me.uid} AND other = ${to.uid}`
    else if (m.do === 'unpin') sql`UPDATE dm_chats SET pinned = 0 WHERE uid = ${me.uid} AND other = ${to.uid}`
    else if (m.do === 'pin') {
      if (sql<{ n: number }>`SELECT COUNT(*) AS n FROM dm_chats WHERE uid = ${me.uid} AND pinned > 0 AND last > cleared AND other <> ${to.uid}`[0].n >= DM_PINS) return this.h.sendTo(me.id, { t: 'notice', text: `You can pin up to ${DM_PINS} chats. Unpin one first.` })
      sql`UPDATE dm_chats SET pinned = ${Date.now()} WHERE uid = ${me.uid} AND other = ${to.uid}`
    } else if (m.do === 'delete') {
      sql`UPDATE dm_chats SET cleared = last, seen = last, unread = 0, pinned = 0 WHERE uid = ${me.uid} AND other = ${to.uid}`
      this.trim(pairOf(me.uid, to.uid))
    } else return
    this.h.sendAll(me.uid, { t: 'dmChats', chats: this.chats(me.uid) })
  }
}
