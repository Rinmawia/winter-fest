import { Anim, type Craft, type Doing, KISS_MS, MOMENTS, MOMENT_NEWS, type MomentData, type MomentFilm, type MomentInfo, type MomentKind, type MomentWorld, type Link, type Pos, type ServerMsg, type Shot, type War, actOf, areaAt, fromEntry, momentBar, type Runner, chases, kiteUp, packFrame, readFrame, teamOf, toEntry, type PlayerInfo, veiled } from '@winter-fest/shared'
import type { Host as BizHost } from './biz.ts'
import { nameless } from './river.ts'

interface Who extends PlayerInfo { uid: string; device?: string; p: Pos; active: number; bot?: unknown }
interface Host extends Pick<BizHost, 'sql' | 'kv' | 'put'> {
  players: Map<string, Who>
  links: Link[]
  war: War
  momentWorld(): MomentWorld
  momentFest(): MomentFilm['fest']
  /** What only the river, the jobs and the camps know of somebody. */
  momentDoing(p: { id: string; uid: string; p: Pos }): Pick<Doing, 'under' | 'line' | 'trip' | 'camp' | 'aboard'>
}
interface Take { at: number; until: number; data: MomentData; ns: Set<number>; ids: Set<string>; /** Whose they are: [uid, device] by id. Never leaves the server. */ whose: Record<string, string[]> }

/** Stands where somebody's uid was, once they wanted to be out of it. */
const OUT = 'out'
/** How often it looks round for something good. */
const LOOK_MS = 2000
/** And how often at who runs where: people turn. */
const RUN_MS = 800
/** People this near belong to the same scene. */
const TOGETHER = 5
/** How long a firework or a spell makes somebody worth filming. */
const HOT_MS = 2500
/** A thrown snowball counts as a fight for so long, and somebody who wrote something as talking. */
const THREW_MS = 4000
const TALK_MS = 45_000
/** People this near who talk do it with each other. So many lines in TALK_MS, from two or more of them, make it a hot topic. */
const EARSHOT = 9
const LINES = 4
/** How many of the last ones are looked at, so that places and people take turns. */
const TURNS = 4

/** The two people news about a pair is about. */
const pairOf = (m: ServerMsg) => (m.t === 'link' ? [m.link.leader, m.link.follower] : m.t === 'kissing' ? [m.a, m.b] : m.t === 'lean' ? [m.leader, m.follower] : [])
/** A tent or a thing beside it, without whose it is and who may come in. */
const unowned = <T>(x: T): T => JSON.parse(JSON.stringify(x, (k, v: unknown) => (k === 'by' || k === 'tag' || k === 'name' ? '' : v))) as T
const withOnly = (c: Craft, stays: (id: string) => boolean): Craft => ({ ...c, crew: c.crew.map((id) => (id && stays(id) ? id : null)) })
/** Takes everybody else off the river. */
function keepOnly(w: MomentWorld, stays: (id: string) => boolean) {
  w.crafts = w.crafts?.map((c) => withOnly(c, stays))
  w.lines = w.lines?.filter((l) => stays(l.id))
  w.dives = w.dives && Object.fromEntries(Object.entries(w.dives).filter(([id]) => stays(id)))
}
const b64 = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b)
  let s = ''
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192))
  return btoa(s)
}
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer
const squeeze = async (s: string) => b64(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())
const unsqueeze = (s: string) => new Response(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text()

/** Keeps a few seconds of the fest every 5 to 10 minutes, for the film page. See moments.ts in shared. */
export class Moments {
  private take: Take | null = null
  private lookedAt = 0
  private ranAt = 0
  private last = Date.now()
  private hot = new Map<string, number>()
  /** Who began a kiss, and when. Sitting or lying it does not show in what they do. */
  private kissed = new Map<string, number>()
  /** When everybody last threw a snowball, and when they wrote something in the open chat. Never what. */
  private threw = new Map<number, number>()
  private talked = new Map<string, number[]>()
  private runs = new Map<string, Runner & { at: number; after: string | null }>()
  private lately: { uid: string; area: string; kind: MomentKind }[] = []
  /** Who does not want to be in any: their uid, and that of their device, as signing in may change it. */
  private out = new Set<string>()
  constructor(private h: Host) {}

  static tables(sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS moments (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, info TEXT NOT NULL, data TEXT NOT NULL)`)
    // Whom it is about, and everybody in it. Empty in the first ones
    if (!sql.exec(`PRAGMA table_info(moments)`).toArray().some((c) => c.name === 'whose')) {
      sql.exec(`ALTER TABLE moments ADD COLUMN star TEXT`)
      sql.exec(`ALTER TABLE moments ADD COLUMN whose TEXT`)
    }
    sql.exec(`CREATE TABLE IF NOT EXISTS no_moments (uid TEXT PRIMARY KEY, ts INTEGER NOT NULL)`)
  }
  start() {
    this.last = Number(this.h.kv('momentAt')) || Date.now() - MOMENTS.soon
    for (const { uid } of this.h.sql<{ uid: string }>`SELECT uid FROM no_moments`) this.out.add(uid)
  }
  isOut(p: { uid: string; device?: string }) { return this.out.has(p.uid) || (!!p.device && this.out.has(p.device)) }
  /**
   * Somebody wants to be in them, or not any more. Then they are taken out of the ones there are, for good, and those
   * about them are deleted. Gives back which ones changed, as clips of them show too much.
   */
  want(p: { uid: string; device?: string }, on: boolean): number[] {
    const mine = [...new Set([p.uid, p.device ?? p.uid])]
    for (const uid of mine) {
      if (on) { this.out.delete(uid); this.h.sql`DELETE FROM no_moments WHERE uid = ${uid}` }
      else { this.out.add(uid); this.h.sql`INSERT INTO no_moments (uid, ts) VALUES (${uid}, ${Date.now()}) ON CONFLICT DO NOTHING` }
    }
    if (on) return []
    const ids = new Set<number>()
    for (const uid of mine) {
      for (const r of this.h.sql<{ id: number }>`DELETE FROM moments WHERE star = ${uid} RETURNING id`) ids.add(r.id)
      for (const r of this.h.sql<{ id: number }>`UPDATE moments SET whose = replace(whose, ${uid}, ${OUT}) WHERE instr(whose, ${uid}) > 0 RETURNING id`) ids.add(r.id)
    }
    return [...ids]
  }
  get on() { return this.h.kv('momentsOff') !== 'true' }

  /** Every message to everyone goes by here. */
  heard(m: ServerMsg) {
    if (m.t === 'firework' || m.t === 'planted') this.hot.set(m.id, Date.now())
    else if (m.t === 'power' || m.t === 'spell') this.hot.set(m.by, Date.now())
    else if (m.t === 'kissing') for (const id of [m.a, m.b]) { if (m.end) this.kissed.delete(id); else this.kissed.set(id, Date.now()) }
    else if (m.t === 'chat') this.talked.set(m.id, [...(this.talked.get(m.id) ?? []), Date.now()].slice(-LINES))
    const t = this.take
    if (!t || !MOMENT_NEWS.has(m.t)) return
    // Somebody who is not in it, or came later
    if ('id' in m && typeof m.id === 'string' && !t.ids.has(m.id)) return
    if ('by' in m && typeof m.by === 'string' && !t.ids.has(m.by)) return
    if (!pairOf(m).every((id) => t.ids.has(id))) return
    t.data.news.push([Date.now() - t.at, m.t === 'craft' ? { t: 'craft', c: withOnly(nameless(m.c), (id) => t.ids.has(id)) } : m.t === 'camp' || m.t === 'gear' ? unowned(m) : m])
  }

  /** Every tick, with everything that moved in it. */
  tick(moved: ReadonlyMap<number, ArrayBuffer>, shots: readonly Shot[]) {
    const now = Date.now()
    for (const s of shots) if (!s.gel) this.threw.set(s.n, now)
    const t = this.take
    if (t) {
      const some = [...moved].filter(([n]) => t.ns.has(n)).map(([n, b]) => ({ n, v: new DataView(b), at: 0 }))
      const thrown = shots.filter((s) => t.ns.has(s.n))
      if (some.length || thrown.length) t.data.frames.push([now - t.at, b64(packFrame(thrown, some))])
      if (now >= t.until) this.finish()
      return
    }
    if (now - this.ranAt >= RUN_MS) { this.ranAt = now; this.watchRuns(now) }
    if (now - this.lookedAt < LOOK_MS) return
    this.lookedAt = now
    for (const [id, at] of this.hot) if (now - at > HOT_MS) this.hot.delete(id)
    for (const [id, at] of this.kissed) if (now - at > KISS_MS) this.kissed.delete(id)
    for (const [n, at] of this.threw) if (now - at > THREW_MS) this.threw.delete(n)
    for (const [id, at] of this.talked) if (now - at.at(-1)! > TALK_MS) this.talked.delete(id)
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

  /** Who runs which way since the last look, and after whom. */
  private watchRuns(now: number) {
    const runs = new Map<string, Runner & { at: number; after: string | null }>()
    for (const p of this.h.players.values()) {
      if (p.bot || this.isOut(p)) continue
      const was = this.runs.get(p.id)
      const s = was ? Math.max(0.1, (now - was.at) / 1000) : 1
      const [x, , z] = p.p
      runs.set(p.id, { x, z, vx: was ? (x - was.x) / s : 0, vz: was ? (z - was.z) / s : 0, at: now, after: null })
    }
    const quick = [...runs].filter(([, r]) => Math.hypot(r.vx, r.vz) > 2.5)
    for (const [, r] of quick) r.after = quick.find(([, o]) => o !== r && chases(r, o))?.[0] ?? null
    this.runs = runs
  }
  /** How many people talk with each other round here, or 0 when it is no more than a word or two. */
  private talk(me: Who): number {
    if (!this.talked.has(me.id)) return 0
    const now = Date.now()
    let [people, lines] = [0, 0]
    for (const [id, at] of this.talked) {
      const p = this.h.players.get(id)
      if (!p || p.bot || this.isOut(p) || Math.hypot(p.p[0] - me.p[0], p.p[2] - me.p[2]) > EARSHOT || Math.abs(p.p[1] - me.p[1]) > 4) continue
      people++
      lines += at.filter((t) => now - t < TALK_MS).length
    }
    return people > 1 && lines >= LINES ? people : 0
  }

  /** Real players only, who do not mind; bots may walk through the picture. */
  private best(now: number) {
    const linked = new Set(this.h.links.flatMap((l) => [l.leader, l.follower]))
    const all = [...this.h.players.values()].filter((p) => !this.isOut(p)).map((p) => ({
      p, ...actOf({ anim: now - (this.kissed.get(p.id) ?? 0) < KISS_MS ? Anim.kiss : p.p[4], still: now - p.active, linked: linked.has(p.id), fighting: this.h.war.phase === 'play' && teamOf(this.h.war, p.id) >= 0, hot: this.hot.has(p.id),
        // A bot is only there to walk through
        ...(!p.bot && { ...this.h.momentDoing(p), area: areaAt(p.p[0], p.p[1], p.p[2]), kite: kiteUp(p), threw: this.threw.has(p.n), chased: [...this.runs.values()].some((r) => r.after === p.id), talk: this.talk(p) }) }),
    }))
    let best: { who: Who; with: string[]; kind: MomentKind; score: number; area: MomentInfo['area'] } | null = null
    for (const { p, kind, score } of all) {
      if (p.bot || !score) continue
      const [x, y, z] = p.p
      const near = kind === 'chase' ? 12 : kind === 'chat' ? EARSHOT : TOGETHER
      const round = all.filter((o) => o.p !== p && Math.abs(o.p.p[0] - x) < near && Math.abs(o.p.p[2] - z) < near && Math.abs(o.p.p[1] - y) < 3)
      const area = areaAt(x, y, z)
      let sum = score + Math.min(6, round.reduce((n, o) => n + (o.p.bot ? 0.2 : 0.5) * Math.min(3, o.score), 0))
      // Not the same people, place and doings again and again
      for (const l of this.lately) sum *= (l.uid === p.uid ? 0.5 : 1) * (l.area === area ? 0.6 : 1) * (l.kind === kind ? 0.75 : 1)
      if (best && sum <= best.score) continue
      best = { who: p, score: sum, area, with: round.map((o) => o.p.id), kind: kind === 'calm' && round.length > 1 ? 'group' : kind }
    }
    return best
  }

  private begin(b: NonNullable<ReturnType<Moments['best']>>, now: number) {
    const [x, , z] = b.who.p
    const far = (p: Who) => Math.hypot(p.p[0] - x, p.p[2] - z)
    const people = [...this.h.players.values()].filter((p) => far(p) < MOMENTS.reach && !this.isOut(p)).sort((a, c) => far(a) - far(c)).slice(0, MOMENTS.most)
    const ids = new Set(people.map((p) => p.id))
    this.last = now
    this.h.put('momentAt', String(now))
    this.lately = [{ uid: b.who.uid, area: b.area, kind: b.kind }, ...this.lately].slice(0, TURNS)
    const world = structuredClone(this.h.momentWorld())
    Object.assign(world, { camps: unowned(world.camps), gear: unowned(world.gear) })
    keepOnly(world, (id) => ids.has(id))
    this.take = {
      at: now, until: now + MOMENTS.ms, ids, ns: new Set(people.map((p) => p.n)),
      whose: Object.fromEntries(people.flatMap((p) => (p.bot ? [] : [[p.id, [p.uid, p.device ?? p.uid]]]))),
      data: {
        info: { id: 0, ts: now, ms: MOMENTS.ms, area: b.area, kind: b.kind, who: b.who.id, with: b.with.filter((id) => ids.has(id)).slice(0, 12), people: people.length, score: Math.round(b.score * 10) / 10 },
        // Without what would find them again, and what they wrote about themselves
        players: people.map((p) => toEntry({ ...p, tag: kiteUp(p) ? veiled(p.tag) : '', status: '' })),
        links: this.h.links.filter((l) => ids.has(l.leader) && ids.has(l.follower)),
        world, frames: [], news: [],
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
    return this.keep(t).catch((e) => console.error('moment not kept', e))
  }
  private async keep({ data, whose }: Take) {
    const packed = await squeeze(JSON.stringify(data))
    const { ts, who } = data.info
    // Somebody may have changed their mind while it was taken
    if (whose[who].some((uid) => this.out.has(uid))) return
    const left = Object.fromEntries(Object.entries(whose).map(([id, uids]) => [id, uids.some((uid) => this.out.has(uid)) ? [OUT] : uids]))
    this.h.sql`INSERT INTO moments (ts, info, data, star, whose) VALUES (${ts}, ${JSON.stringify(data.info)}, ${packed}, ${whose[who][0]}, ${JSON.stringify(left)})`
    this.h.sql`DELETE FROM moments WHERE ts < ${ts - MOMENTS.keepDays * 86_400_000} OR id <= (SELECT MAX(id) FROM moments) - ${MOMENTS.keepMost}`
  }

  list() {
    return {
      on: this.on, last: this.last,
      moments: this.h.sql<{ id: number; info: string }>`SELECT id, info FROM moments ORDER BY id DESC`.map((r): MomentInfo => ({ ...(JSON.parse(r.info) as MomentInfo), id: r.id })),
    }
  }
  async film(id: number): Promise<MomentFilm | null> {
    const row = this.h.sql<{ data: string; whose: string | null }>`SELECT data, whose FROM moments WHERE id = ${id}`[0]
    if (!row) return null
    const data = JSON.parse(await unsqueeze(row.data)) as MomentData
    const gone = new Set(Object.entries(JSON.parse(row.whose ?? '{}') as Record<string, string[]>).flatMap(([who, uids]) => (uids.includes(OUT) ? [who] : [])))
    if (gone.size) {
      const stays = (...ids: unknown[]) => !ids.some((x) => gone.has(x as string))
      const ns = new Set(data.players.filter((e) => gone.has(fromEntry(e).info.id)).map((e) => fromEntry(e).info.n))
      data.players = data.players.filter((e) => stays(fromEntry(e).info.id))
      data.links = data.links.filter((l) => stays(l.leader, l.follower))
      data.info.with = data.info.with.filter((x) => stays(x))
      keepOnly(data.world, (x) => !gone.has(x))
      data.news = data.news.filter(([, m]) => stays('id' in m && m.id, 'by' in m && m.by, ...pairOf(m))).map(([at, m]) => [at, m.t === 'craft' ? { t: 'craft', c: withOnly(m.c, (x) => !gone.has(x)) } : m])
      data.frames = data.frames.map(([at, f]) => {
        const shots: Shot[] = []
        const moved: { n: number; v: DataView; at: number }[] = []
        readFrame(bytes(f), (s) => void (ns.has(s.n) || shots.push(s)), (n, v, off) => void (ns.has(n) || moved.push({ n, v, at: off })))
        return [at, b64(packFrame(shots, moved))]
      })
    }
    return { ...data, info: { ...data.info, id }, fest: this.h.momentFest() }
  }
  drop(id: number) { this.h.sql`DELETE FROM moments WHERE id = ${id}` }
  turn(on: boolean) { this.h.put('momentsOff', on ? null : 'true') }
}
