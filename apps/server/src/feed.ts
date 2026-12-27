import {
  FEED, type FeedClientMsg, type FeedComment, type FeedNews, type FeedPost, type FeedServerMsg, type FeedWho, type NewsKind, POST_SHAPE, type PeopleOf, type ServerMsg, cleanAndCensor, packLook, sanitizeLook,
} from '@winter-fest/shared'
import type { Dms } from './dms.ts'

type Value = string | number | boolean | null
type Sql = <T = Record<string, Value>>(strings: TemplateStringsArray, ...values: Value[]) => T[]
/** Somebody here, as far as the feed cares. */
export interface Poster { id: string; uid: string; tag: string; name: string; bot?: unknown }
/** The parts of the hub this needs. */
export interface Host {
  sql: Sql
  players: Map<string, Poster>
  dms: Dms
  sendTo(id: string, m: ServerMsg): void
  sendAll(uid: string, m: ServerMsg): void
  all(m: ServerMsg, except?: string): void
  hushed(me: Poster): boolean
  /** Where the pictures are kept. */
  pics(): R2Bucket
  later(work: Promise<unknown>): void
}
type PostRow = { id: number; uid: string; pic: string; ratio: number; caption: string; ts: number; likes: number; liked: number; comments: number }
type CommentRow = { id: number; post: number; uid: string; text: string; ts: number; re: number | null; to_uid: string | null }
type NewsRow = { id: number; uid: string; kind: NewsKind; by_uid: string; post: number | null; comment: number | null; ts: number; pic: string | null; text: string | null }
type Ask<K extends FeedClientMsg['do']> = Extract<FeedClientMsg, { do: K }>

const idOf = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0)
const keyOf = (v: unknown) => String(v ?? '').slice(0, 40)
/** The same person doing the same thing again and again is told once in this long. */
const TELL_MS = 60 * 60_000

/** Posts, likes, comments, followers and the notifications about them. */
export class Feed {
  constructor(private h: Host) {}
  sql: Sql = (q, ...v) => this.h.sql(q, ...v)
  /** Who was told what, and when. */
  private told = new Map<string, number>()

  static tables(sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, k TEXT NOT NULL, pic TEXT NOT NULL, ratio REAL NOT NULL, caption TEXT NOT NULL, ts INTEGER NOT NULL, UNIQUE (uid, k))`)
    sql.exec(`CREATE INDEX IF NOT EXISTS posts_uid ON posts (uid, id)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS post_likes (post INTEGER NOT NULL, uid TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (post, uid))`)
    // `re` is the comment an answer stands under, `to_uid` whom it answers
    sql.exec(`CREATE TABLE IF NOT EXISTS post_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, post INTEGER NOT NULL, uid TEXT NOT NULL, k TEXT NOT NULL, text TEXT NOT NULL, re INTEGER, to_uid TEXT, ts INTEGER NOT NULL, UNIQUE (uid, k))`)
    sql.exec(`CREATE INDEX IF NOT EXISTS post_comments_post ON post_comments (post, re, id)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS follows (uid TEXT NOT NULL, other TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (uid, other))`)
    sql.exec(`CREATE INDEX IF NOT EXISTS follows_other ON follows (other)`)
    // `seen` is the newest notification they have looked at
    sql.exec(`CREATE TABLE IF NOT EXISTS profiles (uid TEXT PRIMARY KEY, bio TEXT NOT NULL DEFAULT '', seen INTEGER NOT NULL DEFAULT 0)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS feed_news (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, kind TEXT NOT NULL, by_uid TEXT NOT NULL, post INTEGER, comment INTEGER, ts INTEGER NOT NULL)`)
    sql.exec(`CREATE INDEX IF NOT EXISTS feed_news_uid ON feed_news (uid, id)`)
    sql.exec(`CREATE INDEX IF NOT EXISTS feed_news_post ON feed_news (post)`)
  }
  /** Whoever the fest has forgotten (guests who stayed away) leaves nothing here either. */
  start() {
    const { sql } = this
    for (const { id } of sql<{ id: number }>`SELECT id FROM posts WHERE uid NOT IN (SELECT uid FROM people)`) this.drop(id)
    for (const { id } of sql<{ id: number }>`SELECT id FROM post_comments WHERE uid NOT IN (SELECT uid FROM people)`) this.dropComment(id)
    sql`DELETE FROM post_likes WHERE uid NOT IN (SELECT uid FROM people)`
    sql`DELETE FROM follows WHERE uid NOT IN (SELECT uid FROM people) OR other NOT IN (SELECT uid FROM people)`
    sql`DELETE FROM profiles WHERE uid NOT IN (SELECT uid FROM people)`
    sql`DELETE FROM feed_news WHERE uid NOT IN (SELECT uid FROM people) OR by_uid NOT IN (SELECT uid FROM people)`
  }

  onMessage(me: Poster, m: FeedClientMsg): void | Promise<void> {
    if (me.bot) return
    switch (m.do) {
      case 'post': return this.post(me, m)
      case 'unpost': {
        const id = idOf(m.id)
        if (this.sql`SELECT 1 AS x FROM posts WHERE id = ${id} AND uid = ${me.uid}`.length) this.remove(id)
        return
      }
      case 'page': return this.page(me, m)
      case 'one': {
        const post = this.one(me, idOf(m.id))
        return this.tell(me, { t: 'social', is: 'one', id: idOf(m.id), post: post ? this.show(me, post) : null, who: this.who(me, [post?.uid]) })
      }
      case 'profile': return this.profile(me, m)
      case 'bio': {
        if (this.h.hushed(me)) return
        const bio = cleanAndCensor(m.text, FEED.bio)
        this.sql`INSERT INTO profiles (uid, bio) VALUES (${me.uid}, ${bio}) ON CONFLICT (uid) DO UPDATE SET bio = excluded.bio`
        return this.numbers(me, me.uid)
      }
      case 'follow': return this.follow(me, m)
      case 'like': return this.like(me, m)
      case 'comments': return this.comments(me, m)
      case 'comment': return this.comment(me, m)
      case 'uncomment': {
        const c = this.sql<CommentRow & { owner: string }>`SELECT c.*, p.uid AS owner FROM post_comments c JOIN posts p ON p.id = c.post WHERE c.id = ${idOf(m.id)}`[0]
        if (c && (c.uid === me.uid || c.owner === me.uid)) this.removeComment(c.id)
        return
      }
      case 'people': return this.people(me, m)
      case 'news': return this.news(me, m)
    }
  }
  private tell(me: Poster, m: FeedServerMsg) { this.h.sendTo(me.id, m) }
  /** Neither of the two has blocked the other. */
  private free = (a: string, b: string) => a === b || !(this.h.dms.isBlocked(a, b) || this.h.dms.isBlocked(b, a))
  private uidOf(me: Poster, tag: unknown): string | null {
    if (typeof tag !== 'string' || !tag || tag.length > 40) return null
    if (tag === me.tag) return me.uid
    const uid = this.sql<{ uid: string }>`SELECT uid FROM people WHERE tag = ${tag} LIMIT 1`[0]?.uid
    return uid && this.free(me.uid, uid) ? uid : null
  }
  private tagOf = (uid: string) => this.sql<{ tag: string | null }>`SELECT tag FROM people WHERE uid = ${uid}`[0]?.tag ?? ''
  /** Everybody by their wallets, as this player sees them. */
  private who(me: { uid: string }, uids: (string | null | undefined)[]): FeedWho[] {
    const ids = [...new Set(uids.filter((u): u is string => !!u))]
    if (!ids.length) return []
    return this.sql<{ tag: string | null; name: string; look: string; on: number }>`SELECT tag, name, look, EXISTS (SELECT 1 FROM follows f WHERE f.uid = ${me.uid} AND f.other = people.uid) AS "on" FROM people WHERE uid IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`
      .map((p) => {
        let look: string | null = null
        try { look = packLook(sanitizeLook(JSON.parse(p.look))) } catch { /* no face then */ }
        return { tag: p.tag ?? '', name: p.name, look, ...(p.on > 0 && { on: true }) }
      })
  }
  private show(me: { uid: string }, r: PostRow): FeedPost {
    return { id: r.id, by: this.tagOf(r.uid), pic: r.pic, ratio: r.ratio, caption: r.caption, ts: r.ts, likes: r.likes, liked: r.liked > 0, comments: r.comments, mine: r.uid === me.uid }
  }
  private one(me: { uid: string }, id: number): PostRow | undefined {
    const r = this.sql<PostRow>`SELECT p.*, (SELECT COUNT(*) FROM post_likes WHERE post = p.id) AS likes, (SELECT COUNT(*) FROM post_likes WHERE post = p.id AND uid = ${me.uid}) AS liked, (SELECT COUNT(*) FROM post_comments WHERE post = p.id) AS comments FROM posts p WHERE p.id = ${id}`[0]
    return r && this.free(me.uid, r.uid) ? r : undefined
  }

  async post(me: Poster, m: Ask<'post'>) {
    const k = keyOf(m.k)
    const done = (ok: boolean, text?: string) => {
      if (text) this.h.sendTo(me.id, { t: 'notice', text })
      this.tell(me, { t: 'social', is: 'done', k, ok })
    }
    if (!k || this.h.hushed(me)) return done(false)
    const [, data] = (typeof m.img === 'string' && m.img.length <= FEED.img && m.img.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/)) || []
    let bytes: Uint8Array | null = null
    try { if (data) bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) } catch { /* refused below */ }
    if (!bytes || bytes[0] !== 0xff || bytes[1] !== 0xd8) return done(false, 'That photo could not be posted.')
    // Sent again because the answer got lost
    if (this.sql`SELECT 1 AS x FROM posts WHERE uid = ${me.uid} AND k = ${k}`.length) return done(true)
    if (this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM posts WHERE uid = ${me.uid}`[0].n >= FEED.posts) return done(false, `You have ${FEED.posts} posts, which is the most there can be. Delete some old ones first.`)
    const ratio = Math.round(Math.min(POST_SHAPE.most, Math.max(POST_SHAPE.least, Number(m.ratio) || POST_SHAPE.usual)) * 1000) / 1000
    const caption = cleanAndCensor(m.caption, FEED.caption)
    const pic = `${crypto.randomUUID()}/post.jpg`
    try {
      await this.h.pics().put(pic, bytes, { httpMetadata: { contentType: 'image/jpeg' } })
    } catch (e) {
      console.error('post not kept', e)
      return done(false, 'That could not be posted just now. Try again in a minute.')
    }
    const id = this.sql<{ id: number }>`INSERT INTO posts (uid, k, pic, ratio, caption, ts) VALUES (${me.uid}, ${k}, ${pic}, ${ratio}, ${caption}, ${Date.now()}) ON CONFLICT DO NOTHING RETURNING id`[0]?.id
    // The same one came in twice while the picture was on its way
    if (!id) this.h.later(this.h.pics().delete(pic))
    else this.h.all({ t: 'social', is: 'new', id, by: me.tag })
    done(true)
  }
  /** Takes a post down for everyone. */
  remove(id: number) {
    if (this.drop(id)) this.h.all({ t: 'social', is: 'gone', id })
  }
  private drop(id: number): boolean {
    const { sql } = this
    const was = sql<{ pic: string }>`DELETE FROM posts WHERE id = ${id} RETURNING pic`[0]
    if (!was) return false
    const told = sql<{ uid: string }>`SELECT DISTINCT uid FROM feed_news WHERE post = ${id}`
    sql`DELETE FROM post_likes WHERE post = ${id}`
    sql`DELETE FROM post_comments WHERE post = ${id}`
    sql`DELETE FROM feed_news WHERE post = ${id}`
    for (const { uid } of told) this.recount(uid)
    this.h.later(this.h.pics().delete(was.pic).catch((e) => console.error('picture not deleted', e)))
    return true
  }

  page(me: Poster, m: Ask<'page'>) {
    const all = m.show !== 'following'
    const before = idOf(m.before)
    const rows = this.sql<PostRow>`SELECT p.*, (SELECT COUNT(*) FROM post_likes WHERE post = p.id) AS likes, (SELECT COUNT(*) FROM post_likes WHERE post = p.id AND uid = ${me.uid}) AS liked, (SELECT COUNT(*) FROM post_comments WHERE post = p.id) AS comments
      FROM posts p WHERE p.id < ${before || Number.MAX_SAFE_INTEGER} AND (${all ? 1 : 0} = 1 OR p.uid = ${me.uid} OR p.uid IN (SELECT other FROM follows WHERE uid = ${me.uid}))
      AND NOT EXISTS (SELECT 1 FROM dm_chats b WHERE b.blocked = 1 AND ((b.uid = ${me.uid} AND b.other = p.uid) OR (b.uid = p.uid AND b.other = ${me.uid})))
      ORDER BY p.id DESC LIMIT ${FEED.page + 1}`
    const posts = rows.slice(0, FEED.page)
    this.tell(me, { t: 'social', is: 'page', show: all ? 'all' : 'following', ...(before && { before }), posts: posts.map((r) => this.show(me, r)), more: rows.length > FEED.page, who: this.who(me, posts.map((r) => r.uid)) })
  }

  private numbersOf(me: { uid: string }, uid: string, tag: string) {
    const n = this.sql<{ bio: string | null; posts: number; followers: number; following: number; back: number }>`SELECT (SELECT bio FROM profiles WHERE uid = ${uid}) AS bio, (SELECT COUNT(*) FROM posts WHERE uid = ${uid}) AS posts, (SELECT COUNT(*) FROM follows WHERE other = ${uid}) AS followers, (SELECT COUNT(*) FROM follows WHERE uid = ${uid}) AS following, (SELECT COUNT(*) FROM follows WHERE uid = ${uid} AND other = ${me.uid}) AS back`[0]
    return { tag, bio: n.bio ?? '', posts: n.posts, followers: n.followers, following: n.following, mine: uid === me.uid, back: n.back > 0 }
  }
  /** Bio and counts again, without the posts. */
  private numbers(me: Poster, uid: string) {
    const tag = this.tagOf(uid)
    this.tell(me, { t: 'social', is: 'profile', tag, profile: this.numbersOf(me, uid, tag), who: this.who(me, [uid]) })
  }
  profile(me: Poster, m: Ask<'profile'>) {
    const uid = this.uidOf(me, m.tag)
    const tag = String(m.tag).slice(0, 40)
    if (!uid) return this.tell(me, { t: 'social', is: 'profile', tag, profile: null, who: [] })
    const before = idOf(m.before)
    const rows = this.sql<PostRow>`SELECT p.*, (SELECT COUNT(*) FROM post_likes WHERE post = p.id) AS likes, (SELECT COUNT(*) FROM post_likes WHERE post = p.id AND uid = ${me.uid}) AS liked, (SELECT COUNT(*) FROM post_comments WHERE post = p.id) AS comments
      FROM posts p WHERE p.uid = ${uid} AND p.id < ${before || Number.MAX_SAFE_INTEGER} ORDER BY p.id DESC LIMIT ${FEED.grid + 1}`
    this.tell(me, { t: 'social', is: 'profile', tag, profile: this.numbersOf(me, uid, tag), ...(before && { before }), posts: rows.slice(0, FEED.grid).map((r) => this.show(me, r)), more: rows.length > FEED.grid, who: this.who(me, [uid]) })
  }

  follow(me: Poster, m: Ask<'follow'>) {
    const uid = this.uidOf(me, m.tag)
    if (!uid || uid === me.uid) return
    if (m.on === true) {
      if (this.sql`INSERT INTO follows (uid, other, ts) VALUES (${me.uid}, ${uid}, ${Date.now()}) ON CONFLICT DO NOTHING RETURNING uid`.length) this.note(uid, me, 'follow')
    } else {
      this.sql`DELETE FROM follows WHERE uid = ${me.uid} AND other = ${uid}`
      this.sql`DELETE FROM feed_news WHERE uid = ${uid} AND kind = 'follow' AND by_uid = ${me.uid}`
      this.recount(uid)
    }
    this.numbers(me, uid)
    this.numbers(me, me.uid)
  }
  /** One blocked the other: they no longer follow each other, nor hear of each other. */
  part(a: string, b: string) {
    for (const [x, y] of [[a, b], [b, a]]) {
      this.sql`DELETE FROM follows WHERE uid = ${x} AND other = ${y}`
      this.sql`DELETE FROM feed_news WHERE uid = ${x} AND by_uid = ${y}`
      this.recount(x)
    }
  }

  like(me: Poster, m: Ask<'like'>) {
    const post = this.one(me, idOf(m.id))
    if (!post) return this.tell(me, { t: 'social', is: 'gone', id: idOf(m.id) })
    if (m.on === true) {
      if (this.sql`INSERT INTO post_likes (post, uid, ts) VALUES (${post.id}, ${me.uid}, ${Date.now()}) ON CONFLICT DO NOTHING RETURNING uid`.length) this.note(post.uid, me, 'like', post.id)
    } else {
      this.sql`DELETE FROM post_likes WHERE post = ${post.id} AND uid = ${me.uid}`
      this.sql`DELETE FROM feed_news WHERE uid = ${post.uid} AND kind = 'like' AND by_uid = ${me.uid} AND post = ${post.id}`
      this.recount(post.uid)
    }
    const { n } = this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM post_likes WHERE post = ${post.id}`[0]
    this.h.sendAll(me.uid, { t: 'social', is: 'likes', id: post.id, likes: n, liked: m.on === true })
    if (post.uid !== me.uid) this.h.sendAll(post.uid, { t: 'social', is: 'likes', id: post.id, likes: n })
  }

  private seen(uid: string, owner: string, c: CommentRow): FeedComment {
    return { id: c.id, by: this.tagOf(c.uid), text: c.text, ts: c.ts, ...(c.re && { re: c.re }), ...(c.to_uid && { to: this.tagOf(c.to_uid) }), del: c.uid === uid || owner === uid }
  }
  comments(me: Poster, m: Ask<'comments'>) {
    const post = this.one(me, idOf(m.id))
    if (!post) return this.tell(me, { t: 'social', is: 'gone', id: idOf(m.id) })
    const before = idOf(m.before)
    const heads = this.sql<CommentRow>`SELECT * FROM post_comments WHERE post = ${post.id} AND re IS NULL AND id < ${before || Number.MAX_SAFE_INTEGER} ORDER BY id DESC LIMIT ${FEED.comments + 1}`
    const more = heads.length > FEED.comments
    const rows = heads.slice(0, FEED.comments).flatMap((c) => [c, ...this.sql<CommentRow>`SELECT * FROM (SELECT * FROM post_comments WHERE post = ${post.id} AND re = ${c.id} ORDER BY id DESC LIMIT ${FEED.replies}) ORDER BY id`])
    const ok = new Map<string, boolean>()
    const list = rows.filter((c) => ok.get(c.uid) ?? (ok.set(c.uid, this.free(me.uid, c.uid)), ok.get(c.uid)))
    this.tell(me, { t: 'social', is: 'comments', id: post.id, ...(before && { before }), list: list.map((c) => this.seen(me.uid, post.uid, c)), more, who: this.who(me, list.flatMap((c) => [c.uid, c.to_uid])) })
  }
  comment(me: Poster, m: Ask<'comment'>) {
    const k = keyOf(m.k)
    const done = (ok: boolean, text?: string) => {
      if (text) this.h.sendTo(me.id, { t: 'notice', text })
      this.tell(me, { t: 'social', is: 'done', k, ok })
    }
    const text = cleanAndCensor(m.text, FEED.comment)
    if (!k || !text || this.h.hushed(me)) return done(false)
    if (this.sql`SELECT 1 AS x FROM post_comments WHERE uid = ${me.uid} AND k = ${k}`.length) return done(true)
    const post = this.one(me, idOf(m.id))
    if (!post) {
      this.tell(me, { t: 'social', is: 'gone', id: idOf(m.id) })
      return done(false, 'That post is gone.')
    }
    if (post.comments >= FEED.talk) return done(false, 'This post has as many comments as it can hold.')
    const re = m.re === undefined ? undefined : this.sql<CommentRow>`SELECT * FROM post_comments WHERE id = ${idOf(m.re)} AND post = ${post.id}`[0]
    if (m.re !== undefined && !(re && this.free(me.uid, re.uid))) return done(false, 'That comment is gone.')
    // Answers to an answer stand under the same comment
    const head = re ? (re.re ?? re.id) : null
    const c = this.sql<CommentRow>`INSERT INTO post_comments (post, uid, k, text, re, to_uid, ts) VALUES (${post.id}, ${me.uid}, ${k}, ${text}, ${head}, ${re?.uid ?? null}, ${Date.now()}) RETURNING *`[0]
    const out = (uid: string): FeedServerMsg => ({ t: 'social', is: 'comment', id: post.id, c: this.seen(uid, post.uid, c), comments: post.comments + 1, who: this.who({ uid }, [c.uid, c.to_uid]) })
    for (const uid of new Set([me.uid, post.uid, ...(re ? [re.uid] : [])])) this.h.sendAll(uid, out(uid))
    if (re) this.note(re.uid, me, 'reply', post.id, c.id)
    if (post.uid !== re?.uid) this.note(post.uid, me, 'comment', post.id, c.id)
    done(true)
  }
  /** Deletes a comment and the answers under it. */
  removeComment(id: number) {
    const c = this.sql<{ post: number; owner: string }>`SELECT c.post, p.uid AS owner FROM post_comments c JOIN posts p ON p.id = c.post WHERE c.id = ${id}`[0]
    if (!c) return
    const gone = this.dropComment(id)
    const { n } = this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM post_comments WHERE post = ${c.post}`[0]
    this.h.all({ t: 'social', is: 'uncomment', id: c.post, ids: gone, comments: n })
  }
  private dropComment(id: number): number[] {
    const ids = this.sql<{ id: number }>`DELETE FROM post_comments WHERE id = ${id} OR re = ${id} RETURNING id`.map((r) => r.id)
    const list = JSON.stringify(ids)
    const told = this.sql<{ uid: string }>`DELETE FROM feed_news WHERE comment IN (SELECT value FROM json_each(${list})) RETURNING uid`
    for (const uid of new Set(told.map((r) => r.uid))) this.recount(uid)
    return ids
  }

  people(me: Poster, m: Ask<'people'>) {
    const key = String(m.key).slice(0, 40)
    const of: PeopleOf = m.of === 'likes' || m.of === 'following' ? m.of : 'followers'
    let uids: { uid: string }[] = []
    if (of === 'likes') {
      const post = this.one(me, idOf(Number(key)))
      if (post) uids = this.sql<{ uid: string }>`SELECT uid FROM post_likes WHERE post = ${post.id} ORDER BY ts DESC LIMIT ${FEED.people}`
    } else {
      const uid = this.uidOf(me, key)
      if (uid) uids = of === 'followers' ? this.sql<{ uid: string }>`SELECT uid FROM follows WHERE other = ${uid} ORDER BY ts DESC LIMIT ${FEED.people}` : this.sql<{ uid: string }>`SELECT other AS uid FROM follows WHERE uid = ${uid} ORDER BY ts DESC LIMIT ${FEED.people}`
    }
    this.tell(me, { t: 'social', is: 'people', of, key, who: this.who(me, uids.map((r) => r.uid).filter((u) => this.free(me.uid, u))) })
  }

  unread = (uid: string) => this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM feed_news WHERE uid = ${uid} AND id > COALESCE((SELECT seen FROM profiles WHERE uid = ${uid}), 0)`[0].n
  /** Something they had been told about is undone. */
  private recount(uid: string) { this.h.sendAll(uid, { t: 'social', is: 'unread', n: this.unread(uid) }) }
  private item(r: NewsRow, seen: number): FeedNews {
    return { id: r.id, kind: r.kind, by: this.tagOf(r.by_uid), ts: r.ts, fresh: r.id > seen, ...(r.post && { post: r.post }), ...(r.pic && { pic: r.pic }), ...(r.comment && { comment: r.comment }), ...(r.text && { text: r.text }) }
  }
  private seenOf = (uid: string) => this.sql<{ seen: number }>`SELECT seen FROM profiles WHERE uid = ${uid}`[0]?.seen ?? 0
  private note(uid: string, by: Poster, kind: NewsKind, post: number | null = null, comment: number | null = null) {
    if (uid === by.uid) return
    const { id } = this.sql<{ id: number }>`INSERT INTO feed_news (uid, kind, by_uid, post, comment, ts) VALUES (${uid}, ${kind}, ${by.uid}, ${post}, ${comment}, ${Date.now()}) RETURNING id`[0]
    this.sql`DELETE FROM feed_news WHERE uid = ${uid} AND id <= (SELECT id FROM feed_news WHERE uid = ${uid} ORDER BY id DESC LIMIT 1 OFFSET ${FEED.keep})`
    // A heart given, taken back and given again pops up once
    const now = Date.now()
    const key = `${uid}|${by.uid}|${kind}|${post}|${comment}`
    const again = now - (this.told.get(key) ?? 0) < TELL_MS
    this.told.set(key, now)
    if (this.told.size > 5000) for (const [k, at] of this.told) if (now - at > TELL_MS || this.told.size > 5000) this.told.delete(k)
    const r = this.sql<NewsRow>`SELECT n.*, p.pic, c.text FROM feed_news n LEFT JOIN posts p ON p.id = n.post LEFT JOIN post_comments c ON c.id = n.comment WHERE n.id = ${id}`[0]
    this.h.sendAll(uid, { t: 'social', is: 'unread', n: this.unread(uid), ...(!again && { news: this.item(r, 0), who: this.who({ uid }, [by.uid]) }) })
  }
  /** The first page is what they look at when they open it, so everything counts as seen then. */
  news(me: Poster, m: Ask<'news'>) {
    const before = idOf(m.before)
    const seen = this.seenOf(me.uid)
    const rows = this.sql<NewsRow>`SELECT n.*, p.pic, c.text FROM feed_news n LEFT JOIN posts p ON p.id = n.post LEFT JOIN post_comments c ON c.id = n.comment WHERE n.uid = ${me.uid} AND n.id < ${before || Number.MAX_SAFE_INTEGER} ORDER BY n.id DESC LIMIT ${FEED.news + 1}`
    const list = rows.slice(0, FEED.news)
    this.tell(me, { t: 'social', is: 'news', ...(before && { before }), list: list.map((r) => this.item(r, seen)), more: rows.length > FEED.news, who: this.who(me, list.map((r) => r.by_uid)) })
    if (before || !list.length || list[0].id <= seen) return
    this.sql`INSERT INTO profiles (uid, seen) VALUES (${me.uid}, ${list[0].id}) ON CONFLICT (uid) DO UPDATE SET seen = excluded.seen`
    this.recount(me.uid)
  }

  /** The newest posts and comments, for admins to look over. */
  overview() {
    return {
      posts: this.sql<{ id: number; name: string; caption: string; pic: string; ts: number }>`SELECT p.id, COALESCE(w.name, 'Someone') AS name, p.caption, p.pic, p.ts FROM posts p LEFT JOIN people w ON w.uid = p.uid ORDER BY p.id DESC LIMIT 60`,
      comments: this.sql<{ id: number; name: string; text: string; ts: number }>`SELECT c.id, COALESCE(w.name, 'Someone') AS name, c.text, c.ts FROM post_comments c LEFT JOIN people w ON w.uid = c.uid ORDER BY c.id DESC LIMIT 60`,
    }
  }
}
