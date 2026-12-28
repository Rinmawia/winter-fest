import puppeteer, { type BrowserWorker } from '@cloudflare/puppeteer'
import { type Filmed, PIECE, REEL, ROOM, type ReelJob, type StudioState, bestOf, dayOf, lookTakes, nextLook, nextReel } from '@winter-fest/shared'
import { DurableObject } from 'cloudflare:workers'
import { getServerByName } from 'partyserver'
import type { Env, Festival } from './index.ts'

export const studioOf = (env: Env) => env.Studio.get(env.Studio.idFromName('main'))

const MIN = 60_000
/** Keys open the studio only, for this long. */
const KEY_MS = 12 * 60 * MIN
/** How often the running browser is looked at. It closes by itself after KEEP_MS without that. */
const LOOK_MS = MIN
const KEEP_MS = 10 * MIN
/** Nothing heard from the page for this long: something broke, so it starts again and goes on where it stopped. */
const SILENT_MS = 8 * MIN
const TRIES = 3
/** What the hourly look chooses from. More than an hour, for when one was missed. */
const FRESH_MS = 130 * MIN
/** Browser time costs money past what the plan has, so no job goes on longer than this, or than so much for each clip when there are many. */
const LONGEST_MS = 75 * MIN
const CLIP_MS = 12 * MIN
const FILE = /^[0-9a-f-]{36}$/
const TYPES = { mp4: 'video/mp4', jpg: 'image/jpeg' } as const

/** What is only of interest here. */
interface Job extends ReelJob { key: string; session?: string; beat: number; tries: number; triedAt: number }
type Row = { id: number; info: string; video: string; still: string }

/**
 * Keeps the filmed clips and reels, and has a browser of Cloudflare's film the best of the day every night.
 * That browser opens the film page (apps/web/src/film), as an admin's does, and the page does all the work and
 * sends the files here. Apart from the hub, so that big files never hold up the game.
 */
export class Studio extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    const { sql } = ctx.storage
    sql.exec(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS keys (k TEXT PRIMARY KEY, until INTEGER NOT NULL)`)
    // A file is `pieces` of PIECE bytes, the last one shorter
    sql.exec(`CREATE TABLE IF NOT EXISTS pieces (f TEXT NOT NULL, n INTEGER NOT NULL, ts INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (f, n))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS filmed (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, moment INTEGER, ts INTEGER NOT NULL, bytes INTEGER NOT NULL, info TEXT NOT NULL, video TEXT NOT NULL, still TEXT NOT NULL)`)
  }
  private kv(k: string) { return this.ctx.storage.sql.exec<{ v: string }>(`SELECT v FROM kv WHERE k = ?`, k).toArray()[0]?.v ?? null }
  private put(k: string, v: string | null) {
    if (v === null) this.ctx.storage.sql.exec(`DELETE FROM kv WHERE k = ?`, k)
    else this.ctx.storage.sql.exec(`INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v`, k, v)
  }
  private get job(): Job | null { return JSON.parse(this.kv('job') ?? 'null') as Job | null }
  private set job(j: Job | null) { this.put('job', j && JSON.stringify(j)) }
  /** Only its fetch: a local server has no more than that, and this way both work alike. */
  private browsers() { const b = this.env.BROWSER!; return { fetch: b.fetch.bind(b) } as BrowserWorker }
  private hub() { return getServerByName<Env, Festival>(this.env.Festival as never, ROOM) }

  /** The hub calls this as it starts, so that there is an alarm from the first time on. */
  async wake() { if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(nextLook(Date.now())) }
  private get perDay() { const n = this.kv('perDay'); return n === null ? REEL.usual : Number(n) }
  /** A number that starts again with each day or month. */
  private tally(k: string, when: string, add = 0): number {
    const was = JSON.parse(this.kv(k) ?? 'null') as { when: string; n: number } | null
    const n = (was?.when === when ? was.n : 0) + add
    if (add) this.put(k, JSON.stringify({ when, n }))
    return n
  }
  /** A key for whoever the hub knows as an admin, or for the browser below. */
  mint(): string {
    const { sql } = this.ctx.storage
    const k = crypto.randomUUID()
    sql.exec(`DELETE FROM keys WHERE until < ?`, Date.now())
    sql.exec(`INSERT INTO keys (k, until) VALUES (?, ?)`, k, Date.now() + KEY_MS)
    return k
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const [what, arg = ''] = url.pathname.slice('/api/studio/'.length).split('/')
    const { sql } = this.ctx.storage
    // The address of a file cannot be guessed, and a video tag cannot send a key
    if (what === 'file' && (req.method === 'GET' || req.method === 'HEAD')) return this.file(req, arg)
    const key = req.headers.get('x-key') ?? ''
    if (!sql.exec(`SELECT 1 FROM keys WHERE k = ? AND until > ?`, key, Date.now()).toArray().length) return new Response('Unauthorized', { status: 401 })
    const no = (error: string, status = 400) => Response.json({ ok: false, error }, { status })
    if (req.method === 'GET') {
      if (what === 'state') return Response.json(await this.state())
      if (what === 'moment') {
        const film = await (await this.hub()).momentFilm(Number(arg) || 0)
        return film === 'null' ? no('that moment is gone', 404) : new Response(film, { headers: { 'content-type': 'application/json' } })
      }
      return no('unknown', 404)
    }
    if (req.method !== 'POST') return no('unknown', 405)
    if (what === 'piece') {
      const n = Number(url.searchParams.get('n'))
      const data = await req.arrayBuffer()
      if (!FILE.test(arg) || !Number.isInteger(n) || n < 0 || n > 200 || !data.byteLength || data.byteLength > PIECE) return no('bad piece')
      if (sql.exec(`SELECT 1 FROM filmed WHERE video = ? OR still = ?`, arg, arg).toArray().length) return no('that file is finished')
      sql.exec(`INSERT INTO pieces (f, n, ts, data) VALUES (?, ?, ?, ?) ON CONFLICT (f, n) DO UPDATE SET data = excluded.data`, arg, n, Date.now(), data)
      return Response.json({ ok: true })
    }
    const body = await req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>))
    const job = this.job
    // Only the browser that has the job may speak for it
    const mine = job?.state === 'running' && job.key === key ? job : null
    switch (what) {
      case 'filmed': return this.add(body, mine)
      case 'beat':
        if (mine) this.job = { ...mine, beat: Date.now(), part: Math.max(0, Math.min(1, Number(body.part) || 0)), note: String(body.note ?? '').slice(0, 200) }
        return Response.json({ ok: !!mine })
      case 'end':
        if (mine) await this.end(mine, body.error ? String(body.error).slice(0, 300) : '')
        return Response.json({ ok: !!mine })
      case 'drop':
        this.drop(Number(body.id))
        return Response.json({ ok: true })
      case 'dropMoment':
        await (await this.hub()).momentDrop(Number(body.id))
        return Response.json({ ok: true })
      case 'night':
        this.put('nightOff', body.on === true ? null : 'true')
        await this.wake()
        return Response.json({ ok: true })
      case 'auto':
        if (!(REEL.auto as readonly unknown[]).includes(body.n)) return no('unknown number')
        this.put('perDay', String(body.n))
        return Response.json({ ok: true })
      case 'stop':
        if (job?.state === 'running') await this.end(job, 'Stopped.')
        return Response.json({ ok: true })
      case 'job': {
        if (job?.state === 'running') return no('A film is being made already. Wait for it to finish.', 409)
        if (!this.env.BROWSER) return no('This server has no browser to film with.')
        let ids = Array.isArray(body.ids) ? [...new Set(body.ids.map(Number).filter((n) => n > 0))].slice(0, body.reel === true ? REEL.most : REEL.batch) : []
        const { moments } = await (await this.hub()).momentList()
        const today = dayOf(Date.now())
        // Nothing picked: the best of today so far
        const day = ids.length ? undefined : today
        if (day) ids = bestOf(moments.filter((m) => dayOf(m.ts) === day)).map((m) => m.id)
        const reel = body.reel === true || !!day
        if (reel && ids.length < REEL.least) return no(day ? `Today has ${ids.length} moments so far, and a reel needs ${REEL.least}.` : `Pick at least ${REEL.least}.`)
        if (!ids.length) return no('Pick something first.')
        await this.begin(ids, reel, day)
        return Response.json({ ok: true })
      }
    }
    return no('unknown', 404)
  }

  private async state(): Promise<StudioState> {
    const { on, last, moments } = await (await this.hub()).momentList()
    const job = this.job
    return {
      on, last, moments: moments as StudioState['moments'], night: this.kv('nightOff') === null, next: nextReel(Date.now()), perDay: this.perDay, used: this.tally('used', dayOf(Date.now()).slice(0, 7)) / (60 * MIN),
      filmed: this.ctx.storage.sql.exec<Row>(`SELECT id, info, video, still FROM filmed ORDER BY ts DESC`).toArray().map((r) => ({ ...(JSON.parse(r.info) as Filmed), id: r.id, video: `/api/studio/file/${r.video}.mp4`, still: `/api/studio/file/${r.still}.jpg` })),
      job: job && { id: job.id, ids: job.ids, reel: job.reel, day: job.day, startedAt: job.startedAt, state: job.state, part: job.part, note: job.note, auto: job.auto },
    }
  }

  /** The page has sent every piece of a video and its picture. */
  private add(b: Record<string, unknown>, job: Job | null): Response {
    const { sql } = this.ctx.storage
    const size = (f: string) => sql.exec<{ n: number | null }>(`SELECT SUM(LENGTH(data)) AS n FROM pieces WHERE f = ?`, f).one().n ?? 0
    const [video, still] = [String(b.video), String(b.still)]
    const bytes = size(video) + size(still)
    if (!size(video) || !size(still) || bytes !== Number(b.bytes)) return Response.json({ ok: false, error: 'not all of it arrived' }, { status: 400 })
    const kind = b.kind === 'reel' ? 'reel' : 'clip'
    const moment = b.moment as Filmed['moment']
    const info: Partial<Filmed> = { kind, ts: kind === 'clip' && moment ? moment.ts : Date.now(), secs: Number(b.secs) || 0, bytes }
    if (kind === 'clip') Object.assign(info, { moment, style: String(b.style), soft: b.soft === true })
    else Object.assign(info, { clips: Number(b.clips) || 0, day: job?.day })
    // Filmed again: the new one takes its place
    if (moment) for (const r of sql.exec<{ id: number }>(`SELECT id FROM filmed WHERE moment = ?`, moment.id).toArray()) this.drop(r.id)
    sql.exec(`INSERT INTO filmed (kind, moment, ts, bytes, info, video, still) VALUES (?, ?, ?, ?, ?, ?, ?)`, kind, moment?.id ?? null, info.ts!, bytes, JSON.stringify(info), video, still)
    this.tidy()
    return Response.json({ ok: true })
  }
  private drop(id: number) {
    const { sql } = this.ctx.storage
    sql.exec(`DELETE FROM pieces WHERE f IN (SELECT video FROM filmed WHERE id = ?1 UNION SELECT still FROM filmed WHERE id = ?1)`, id)
    sql.exec(`DELETE FROM filmed WHERE id = ?`, id)
  }
  /** Somebody in these moments does not want to be filmed any more: their clips go, and one being made starts again without them. */
  async forget(moments: number[]) {
    const { sql } = this.ctx.storage
    for (const { id } of sql.exec<{ id: number }>(`SELECT id FROM filmed WHERE kind = 'clip' AND moment IN (SELECT value FROM json_each(?))`, JSON.stringify(moments)).toArray()) this.drop(id)
    const job = this.job
    if (job?.state !== 'running' || !job.ids.some((id) => moments.includes(id))) return
    // The page that has them loaded can send nothing more
    sql.exec(`DELETE FROM keys WHERE k = ?`, job.key)
    this.job = { ...job, key: this.mint(), beat: 0, tries: Math.max(0, job.tries - 1) }
    await this.ctx.storage.setAlarm(Date.now())
  }
  private tidy() {
    const { sql } = this.ctx.storage
    const now = Date.now()
    for (const { id } of sql.exec<{ id: number }>(`SELECT id FROM filmed WHERE ts < CASE kind WHEN 'reel' THEN ? ELSE ? END`, now - REEL.keepReels * 1440 * MIN, now - REEL.keepClips * 1440 * MIN).toArray()) this.drop(id)
    let all = sql.exec<{ n: number | null }>(`SELECT SUM(bytes) AS n FROM filmed`).one().n ?? 0
    if (all > REEL.room) for (const r of sql.exec<{ id: number; bytes: number }>(`SELECT id, bytes FROM filmed ORDER BY kind = 'reel', ts`).toArray()) {
      if (all <= REEL.room) break
      this.drop(r.id)
      all -= r.bytes
    }
    // Uploads that never finished
    sql.exec(`DELETE FROM pieces WHERE ts < ? AND f NOT IN (SELECT video FROM filmed UNION SELECT still FROM filmed)`, now - 180 * MIN)
  }

  /** Whole, or the part a player asks for: Safari does not play a video from a server that cannot do that. */
  private file(req: Request, name: string): Response {
    const { sql } = this.ctx.storage
    const [f, ext] = name.split('.')
    const type = TYPES[ext as keyof typeof TYPES]
    const row = type && FILE.test(f) ? sql.exec<{ n: number; last: number }>(`SELECT COUNT(*) AS n, COALESCE((SELECT LENGTH(data) FROM pieces WHERE f = ?1 ORDER BY n DESC LIMIT 1), 0) AS last FROM pieces WHERE f = ?1`, f).one() : null
    if (!row?.n) return new Response('Not found', { status: 404 })
    const size = (row.n - 1) * PIECE + row.last
    const m = req.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/)
    const part = m && (m[1] || m[2]) ? m : null
    const from = !part ? 0 : part[1] ? Number(part[1]) : Math.max(0, size - Number(part[2]))
    const to = part?.[1] && part[2] ? Math.min(size - 1, Number(part[2])) : size - 1
    if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } })
    let at = from
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        if (at > to) return c.close()
        const n = Math.floor(at / PIECE)
        const piece = sql.exec<{ data: ArrayBuffer }>(`SELECT data FROM pieces WHERE f = ? AND n = ?`, f, n).toArray()[0]
        if (!piece) return c.error(new Error('gone'))
        const bytes = new Uint8Array(piece.data).subarray(at - n * PIECE, Math.min(PIECE, to + 1 - n * PIECE))
        at += bytes.length
        c.enqueue(bytes)
      },
    })
    const headers: Record<string, string> = { 'content-type': type, 'content-length': String(to - from + 1), 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=604800, immutable', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' }
    if (part) headers['content-range'] = `bytes ${from}-${to}/${size}`
    return new Response(req.method === 'HEAD' ? null : body, { status: part ? 206 : 200, headers })
  }

  private async begin(ids: number[], reel: boolean, day?: string, auto?: boolean) {
    const now = Date.now()
    this.job = { id: now, ids, reel, day, auto, startedAt: now, state: 'running', part: 0, note: 'Starting', key: this.mint(), beat: now, tries: 0, triedAt: 0 }
    await this.ctx.storage.setAlarm(now)
  }
  private async end(job: Job, error: string) {
    this.job = { ...job, state: error ? 'failed' : 'done', part: error ? job.part : 1, note: error, session: undefined }
    this.ctx.storage.sql.exec(`DELETE FROM keys WHERE k = ?`, job.key)
    // What a browser was open for, as that is what is paid for
    if (job.tries) this.tally('used', dayOf(Date.now()).slice(0, 7), Date.now() - job.startedAt)
    // Looks whether the nightly one came due meanwhile, and sets the clock for the next
    await this.ctx.storage.setAlarm(Date.now() + 5000)
    if (error) console.error('reel', error)
    this.ctx.waitUntil(this.close(job))
  }
  private async close(job: Job) {
    if (job.session) await puppeteer.connect(this.browsers(), job.session).then((b) => b.close()).catch(() => {})
  }

  async alarm() {
    const now = Date.now()
    const job = this.job
    if (job?.state === 'running') return this.look(job, now)
    const night = nextReel(now) - 1440 * MIN
    // The day that ended, once, also when the alarm is late
    const day = dayOf(night - 3_600_000)
    if (this.kv('nightOff') === null && this.kv('night') !== day && now - night < 6 * 60 * MIN) {
      this.put('night', day)
      const { moments } = await (await this.hub()).momentList()
      const ids = bestOf(moments.filter((m) => dayOf(m.ts) === day) as StudioState['moments']).map((m) => m.id)
      if (ids.length >= REEL.least && this.env.BROWSER) return this.begin(ids, true, day, true)
      this.job = { id: now, ids, reel: true, day, auto: true, startedAt: now, state: 'failed', part: 0, note: `The day had ${ids.length} moments, and a reel needs ${REEL.least}.`, key: '', beat: now, tries: 0, triedAt: 0 }
    }
    this.tidy()
    await this.ctx.storage.setAlarm(nextLook(now))
    // The best new ones, once an hour. Somebody who only stands there can wait for an admin to ask
    const hour = String(nextLook(now))
    if (this.kv('looked') === hour || !this.env.BROWSER) return
    this.put('looked', hour)
    const today = dayOf(now)
    const take = lookTakes(this.perDay, this.tally('auto', today))
    if (!take) return
    const have = new Set(this.ctx.storage.sql.exec<{ moment: number }>(`SELECT moment FROM filmed WHERE moment IS NOT NULL`).toArray().map((r) => r.moment))
    const { moments } = await (await this.hub()).momentList()
    const ids = bestOf(moments.filter((m) => m.ts > now - FRESH_MS && m.kind !== 'calm' && !have.has(m.id)) as StudioState['moments'], take).map((m) => m.id)
    if (!ids.length) return
    this.tally('auto', today, ids.length)
    await this.begin(ids, false, undefined, true)
  }

  /** Starts the browser, or tells it that somebody still wants it. */
  private async look(job: Job, now: number) {
    await this.ctx.storage.setAlarm(now + LOOK_MS)
    if (now - job.startedAt > Math.max(LONGEST_MS, job.ids.length * CLIP_MS)) return this.end(job, 'It took too long. What was filmed is kept, so try again to go on from there.')
    if (job.session && now - job.beat < SILENT_MS) {
      try {
        const b = await puppeteer.connect(this.browsers(), job.session)
        await b.version()
        await b.disconnect()
        return
      } catch (e) { console.warn('reel browser gone', e) }
      // It may have finished in the meantime
      if (this.job?.id !== job.id || this.job.state !== 'running') return
    }
    if (job.tries >= TRIES) return this.end(job, `The browser stopped ${TRIES} times.${job.note ? ` Last: ${job.note}` : ''}`)
    await this.close(job)
    this.job = { ...job, session: undefined, tries: job.tries + 1, triedAt: now, beat: now, note: 'Opening the fest' }
    try {
      // Only lab sessions have WebGL, since 2026-12-14; they draw without a graphics card
      const browser = await puppeteer.launch(this.browsers(), { keep_alive: KEEP_MS, lab: true })
      this.job = { ...this.job!, session: browser.sessionId() }
      const page = await browser.newPage()
      await page.setViewport({ width: 720, height: 720 })
      // After the #, so that the key is in no log
      const spec = new URLSearchParams({ k: job.key, ids: job.ids.join(), level: 'ultra', dpr: '3', ...(job.reel && { reel: '1' }) })
      await page.goto(`${this.env.SITE ?? 'https://tlangmi.co'}/?film#${spec}`, { waitUntil: 'domcontentloaded', timeout: MIN })
      await browser.disconnect()
    } catch (e) {
      const now = this.job
      if (now?.id === job.id && now.state === 'running') this.job = { ...now, note: `The browser did not open: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200), beat: 0 }
    }
  }
}
