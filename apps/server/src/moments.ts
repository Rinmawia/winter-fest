import { MOMENTS, MOMENT_NEWS, type MomentData, type MomentFilm, type MomentInfo, type MomentKind, type MomentWorld, type Link, type Pos, type ServerMsg, type Shot, type War, actOf, areaAt, momentBar, packFrame, teamOf, toEntry, type PlayerInfo } from '@winter-fest/shared'
import type { Host as BizHost } from './biz.ts'

interface Who extends PlayerInfo { uid: string; p: Pos; active: number; bot?: unknown }
interface Host extends Pick<BizHost, 'sql' | 'kv' | 'put'> {
  players: Map<string, Who>
  links: Link[]
  war: War
  momentWorld(): MomentWorld
  momentFest(): MomentFilm['fest']
}
interface Take { at: number; until: number; data: MomentData; ns: Set<number>; ids: Set<string> }

/** How often it looks round for something good. */
const LOOK_MS = 2000
/** People this near belong to the same scene. */
const TOGETHER = 5
/** How long a firework or a spell makes somebody worth filming. */
const HOT_MS = 2500
/** How many of the last ones are looked at, so that places and people take turns. */
const TURNS = 4

const b64 = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b)
  let s = ''
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192))
  return btoa(s)
}
const squeeze = async (s: string) => b64(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())
const unsqueeze = (s: string) => new Response(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text()

/** Keeps a few seconds of the fest every 5 to 10 minutes, for the film page. See moments.ts in shared. */
export class Moments {
  private take: Take | null = null
  private lookedAt = 0
  private last = Date.now()
  private hot = new Map<string, number>()
  private lately: { uid: string; area: string; kind: MomentKind }[] = []
  constructor(private h: Host) {}

  static tables(sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS moments (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, info TEXT NOT NULL, data TEXT NOT NULL)`)
  }
  start() { this.last = Number(this.h.kv('momentAt')) || Date.now() - MOMENTS.soon }
  get on() { return this.h.kv('momentsOff') !== 'true' }

  /** Every message to everyone goes by here. */
  heard(m: ServerMsg) {
    if (m.t === 'firework' || m.t === 'planted') this.hot.set(m.id, Date.now())
    else if (m.t === 'power' || m.t === 'spell') this.hot.set(m.by, Date.now())
    const t = this.take
    if (!t || !MOMENT_NEWS.has(m.t)) return
    // Somebody who is not in it, or came later
    if ('id' in m && typeof m.id === 'string' && !t.ids.has(m.id)) return
    if (m.t === 'link' && !(t.ids.has(m.link.leader) && t.ids.has(m.link.follower))) return
    t.data.news.push([Date.now() - t.at, m])
  }

  /** Every tick, with everything that moved in it. */
  tick(moved: ReadonlyMap<number, ArrayBuffer>, shots: readonly Shot[]) {
    const now = Date.now()
    const t = this.take
    if (t) {
      const some = [...moved].filter(([n]) => t.ns.has(n)).map(([n, b]) => ({ n, v: new DataView(b), at: 0 }))
      const thrown = shots.filter((s) => t.ns.has(s.n))
      if (some.length || thrown.length) t.data.frames.push([now - t.at, b64(packFrame(thrown, some))])
      if (now >= t.until) this.finish()
      return
    }
    if (now - this.lookedAt < LOOK_MS) return
    this.lookedAt = now
    for (const [id, at] of this.hot) if (now - at > HOT_MS) this.hot.delete(id)
    const bar = momentBar(now - this.last)
    if (bar === Infinity || !this.on) return
    const best = this.best(now)
    if (best && best.score >= bar) this.begin(best, now)
  }

  /** An admin wants one right now. False: there is nobody here to film. */
  now(): boolean {
    if (this.take) return true
    const best = this.best(Date.now())
    if (best) this.begin(best, Date.now())
    return !!best
  }

  /** Real players only; bots may walk through the picture. */
  private best(now: number) {
    const linked = new Set(this.h.links.flatMap((l) => [l.leader, l.follower]))
    const all = [...this.h.players.values()].map((p) => ({
      p, ...actOf({ anim: p.p[4], still: now - p.active, linked: linked.has(p.id), fighting: this.h.war.phase === 'play' && teamOf(this.h.war, p.id) >= 0, hot: this.hot.has(p.id) }),
    }))
    let best: { who: Who; with: string[]; kind: MomentKind; score: number; area: MomentInfo['area'] } | null = null
    for (const { p, kind, score } of all) {
      if (p.bot || !score) continue
      const [x, y, z] = p.p
      const round = all.filter((o) => o.p !== p && Math.abs(o.p.p[0] - x) < TOGETHER && Math.abs(o.p.p[2] - z) < TOGETHER && Math.abs(o.p.p[1] - y) < 3)
      const area = areaAt(x, y, z)
      let sum = score + Math.min(6, round.reduce((n, o) => n + (o.p.bot ? 0.2 : 0.5) * Math.min(3, o.score), 0))
      // Not the same people, place and doings again and again
      for (const l of this.lately) sum *= (l.uid === p.uid ? 0.5 : 1) * (l.area === area ? 0.6 : 1) * (l.kind === kind ? 0.85 : 1)
      if (best && sum <= best.score) continue
      best = { who: p, score: sum, area, with: round.map((o) => o.p.id), kind: kind === 'calm' && round.length > 1 ? 'group' : kind }
    }
    return best
  }

  private begin(b: NonNullable<ReturnType<Moments['best']>>, now: number) {
    const [x, , z] = b.who.p
    const far = (p: Who) => Math.hypot(p.p[0] - x, p.p[2] - z)
    const people = [...this.h.players.values()].filter((p) => far(p) < MOMENTS.reach).sort((a, c) => far(a) - far(c)).slice(0, MOMENTS.most)
    const ids = new Set(people.map((p) => p.id))
    this.last = now
    this.h.put('momentAt', String(now))
    this.lately = [{ uid: b.who.uid, area: b.area, kind: b.kind }, ...this.lately].slice(0, TURNS)
    this.take = {
      at: now, until: now + MOMENTS.ms, ids, ns: new Set(people.map((p) => p.n)),
      data: {
        info: { id: 0, ts: now, ms: MOMENTS.ms, area: b.area, kind: b.kind, who: b.who.id, with: b.with.filter((id) => ids.has(id)).slice(0, 12), people: people.length, score: Math.round(b.score * 10) / 10 },
        // Without what would find them again, and what they wrote about themselves
        players: people.map((p) => toEntry({ ...p, tag: '', status: '' })),
        links: this.h.links.filter((l) => ids.has(l.leader) && ids.has(l.follower)),
        world: structuredClone(this.h.momentWorld()), frames: [], news: [],
      },
    }
  }

  /** Also called when the last player leaves, as the clock stops then. */
  finish() {
    const t = this.take
    this.take = null
    if (!t) return
    t.data.info.ms = Math.min(MOMENTS.ms, Date.now() - t.at)
    if (t.data.info.ms < MOMENTS.least) return
    return this.keep(t.data).catch((e) => console.error('moment not kept', e))
  }
  private async keep(data: MomentData) {
    const packed = await squeeze(JSON.stringify(data))
    const { ts } = data.info
    this.h.sql`INSERT INTO moments (ts, info, data) VALUES (${ts}, ${JSON.stringify(data.info)}, ${packed})`
    this.h.sql`DELETE FROM moments WHERE ts < ${ts - MOMENTS.keepDays * 86_400_000} OR id <= (SELECT MAX(id) FROM moments) - ${MOMENTS.keepMost}`
  }

  list() {
    return {
      on: this.on, last: this.last,
      moments: this.h.sql<{ id: number; info: string }>`SELECT id, info FROM moments ORDER BY id DESC`.map((r): MomentInfo => ({ ...(JSON.parse(r.info) as MomentInfo), id: r.id })),
    }
  }
  async film(id: number): Promise<MomentFilm | null> {
    const row = this.h.sql<{ data: string }>`SELECT data FROM moments WHERE id = ${id}`[0]
    if (!row) return null
    const data = JSON.parse(await unsqueeze(row.data)) as MomentData
    return { ...data, info: { ...data.info, id }, fest: this.h.momentFest() }
  }
  drop(id: number) { this.h.sql`DELETE FROM moments WHERE id = ${id}` }
  turn(on: boolean) { this.h.put('momentsOff', on ? null : 'true') }
}
