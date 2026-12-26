import { DurableObject } from 'cloudflare:workers'
import { getServerByName } from 'partyserver'
import {
  type Entry, PARTY, POS_BYTES, PROTOCOL, ROOM, SHOT_BYTES, SNAP_IMG_MAX, type ServerMsg, type Shot, type Pos, inWorld, TLANG_FOOT, hill, tlangShut, packFrame, packPos, readFrame, unpackPos, unpackShot,
} from '@winter-fest/shared'
import type { Env } from './index.ts'

/**
 * How a shard and the hub talk. Both ways, binary messages are frames (see crowd.ts) and text is one
 * letter, an address, a line break and JSON, so neither side parses what it only passes on.
 *
 * To the hub: h<id>,<place> hello, c<id> any other message, b<id> gone.
 * To a shard: r everyone here, w<id> welcome, p<id> for one player, a<id> for all but that one,
 * n<id>,<x>,<z>,<metres> for those close by and the sender, x<id> close that connection.
 */
export const note = (kind: string, to: string, json = '') => `${kind}${to}\n${json}`
export const open = (s: string): [kind: string, to: string, json: string] => {
  const i = s.indexOf('\n')
  return [s[0], s.slice(1, i), s.slice(i + 1)]
}

interface Client {
  id: string
  ws: WebSocket
  /** Country, region and town by their address, see placeOf. Kept only for the visit numbers. */
  geo: string
  /** The player's number, or -1 until the hub has let them in. */
  n: number
  x: number
  z: number
  /** Queued news from before they came in, which their welcome already covers. */
  skip: number
  seen: number
  budget: Record<Kind, { n: number; at: number }>
}
/** [burst, per second]. Moves are sent five times a second, with room for bunching up on the way. */
const LIMITS = { move: [12, 7], ball: [8, 2.5], gel: [14, 13.5], text: [60, 20] } as const
type Kind = keyof typeof LIMITS

/** How often this shard's own movement goes to the hub. */
const UP_MS = 50
/** People standing in the same square get the same message, so it is made once. */
const CELL = 12
/** The nearest get every change, the next ones about 3 a second, everyone else 1 a second. */
const NEAREST = 100
const MIDDLE = 400
const EVERY = [1, 3, 10] as const
/** Nobody stays wrong for long: positions are repeated now and then, changed or not. */
const REPEAT = [20, 50, 50] as const
const SHOTS_M = 45
const SHOTS_MAX = 24
/** Clients say something at least every 25 seconds. Browsers slow hidden tabs down to once a minute. */
const SILENT_MS = 150_000
const LINGER_MS = 20_000

/**
 * Holds about a hundred players' connections. It knows where everybody is and works out who needs to
 * hear about whom; everything with rules or storage is passed on to the hub, the Festival object.
 */
export class Shard extends DurableObject<Env> {
  clients = new Map<string, Client>()
  hub: WebSocket | null = null
  opening: Promise<void> | null = null
  timer: ReturnType<typeof setInterval> | null = null
  emptyAt = 0
  heardAt = 0

  /** Everyone at the fest, by number. */
  roster = new Map<number, Entry>()
  numbers = new Map<string, number>()
  mine = new Set<number>()
  /** Where they are, packed as it is sent, and the tick it last changed. */
  pos = new DataView(new ArrayBuffer(0))
  xz = new Float32Array(0)
  changed = new Int32Array(0)
  tick = 0
  up = { moves: new Set<number>(), shots: [] as Shot[] }
  shots: Shot[] = []
  news: { json: string; not: string }[] = []
  reach = new Map<number, { near: number; middle: number; at: number }>()

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Not found', { status: 404 })
    try {
      await (this.opening ??= this.link(req.headers.get('x-shard') ?? '0'))
    } catch (e) {
      console.error('no hub', e)
      this.opening = null
      return new Response('Try again', { status: 503 })
    }
    const { 0: theirs, 1: ws } = new WebSocketPair()
    const now = Date.now()
    const full = (k: Kind) => ({ n: LIMITS[k][0] as number, at: now })
    const c: Client = { id: crypto.randomUUID().slice(0, 13).replace('-', ''), ws, geo: req.headers.get('x-geo') ?? '', n: -1, x: 0, z: 0, skip: 0, seen: now, budget: { move: full('move'), ball: full('ball'), gel: full('gel'), text: full('text') } }
    ws.accept()
    ws.binaryType = 'arraybuffer'
    this.clients.set(c.id, c)
    ws.addEventListener('message', (e) => this.heard(c, e.data as string | ArrayBuffer))
    ws.addEventListener('close', () => this.drop(c))
    ws.addEventListener('error', () => this.drop(c))
    return new Response(null, { status: 101, webSocket: theirs })
  }

  async link(name: string) {
    const stub = await getServerByName(this.env.Festival as never, ROOM) as unknown as DurableObjectStub
    const res = await stub.fetch(`https://hub/parties/${PARTY}/${ROOM}?_pk=${name}.${crypto.randomUUID().slice(0, 8)}`, { headers: { upgrade: 'websocket' } })
    const ws = res.webSocket
    if (!ws) throw new Error(`hub said ${res.status}`)
    ws.accept()
    ws.binaryType = 'arraybuffer'
    this.hub = ws
    this.heardAt = Date.now()
    this.emptyAt = Date.now()
    const gone = () => { if (this.hub === ws) this.unlink() }
    ws.addEventListener('close', gone)
    ws.addEventListener('error', gone)
    await new Promise<void>((resolve, reject) => {
      const late = setTimeout(() => { gone(); reject(new Error('the hub sent no roster')) }, 8000)
      ws.addEventListener('message', (e) => {
        if (this.hub !== ws) return
        this.heardAt = Date.now()
        if (typeof e.data !== 'string') return this.frame(e.data as ArrayBuffer)
        this.told(e.data)
        if (e.data[0] === 'r') {
          clearTimeout(late)
          resolve()
        }
      })
    })
    this.timer = setInterval(() => this.beat(), UP_MS)
  }
  /** Without the hub nothing works, so everyone reconnects and gets a fresh start. */
  unlink() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    const ws = this.hub
    this.hub = null
    this.opening = null
    try { ws?.close(1000) } catch { /* already closed */ }
    for (const c of this.clients.values()) try { c.ws.close(1012, 'restart') } catch { /* already closed */ }
    this.clients.clear()
    this.roster.clear()
    this.numbers.clear()
    this.mine.clear()
    this.up = { moves: new Set(), shots: [] }
    this.shots = []
    this.news = []
  }
  beat() {
    const now = Date.now()
    if (this.clients.size) this.emptyAt = now
    else if (now - this.emptyAt > LINGER_MS) return this.unlink()
    this.clearTlang()
    const { moves, shots } = this.up
    if (!moves.size && !shots.length) return
    this.up = { moves: new Set(), shots: [] }
    this.hub!.send(packFrame(shots, [...moves].map((n) => ({ n, v: this.pos, at: n * POS_BYTES }))))
  }

  /** Sakawrhmuituai Tlang closes at night. Pages bring their own player down, this is for those asleep in a background tab. */
  clearTlang() {
    for (const c of this.clients.values()) {
      if (c.n < 0 || !tlangShut(c.z)) continue
      c.x = TLANG_FOOT.x + (Math.random() - 0.5) * 5
      c.z = TLANG_FOOT.z - Math.random() * 1.5
      const v = new DataView(new ArrayBuffer(POS_BYTES))
      packPos(v, 0, [c.x, hill(c.x, c.z), c.z, Math.PI, 0])
      this.put(c.n, v, 0)
      this.up.moves.add(c.n)
    }
  }

  allow(c: Client, kind: Kind): boolean {
    const b = c.budget[kind]
    const now = Date.now()
    b.n = Math.min(LIMITS[kind][0], b.n + ((now - b.at) / 1000) * LIMITS[kind][1])
    b.at = now
    if (b.n < 1) return false
    b.n--
    return true
  }
  drop(c: Client) {
    if (!this.clients.delete(c.id)) return
    this.hub?.send(note('b', c.id))
  }
  heard(c: Client, data: string | ArrayBuffer) {
    if (!this.hub || this.clients.get(c.id) !== c) return
    c.seen = Date.now()
    if (typeof data === 'string') {
      if (data.length > SNAP_IMG_MAX + 4000 || !this.allow(c, 'text')) return
      if (!data.startsWith('{"t":"hello"')) return c.n < 0 ? undefined : this.hub.send(note('c', c.id, data))
      // A page from another update speaks another language. Older pages only know "full", which has a reload button,
      // and newer ones read v to say what is really going on.
      if (!data.startsWith(`{"t":"hello","v":${PROTOCOL},`)) return this.send(c, JSON.stringify({ t: 'full', v: PROTOCOL } satisfies ServerMsg))
      return this.hub.send(note('h', `${c.id},${c.geo}`, data))
    }
    if (c.n < 0) return
    if (data.byteLength === POS_BYTES) {
      if (!this.allow(c, 'move')) return
      const v = new DataView(data)
      const [x, , z] = unpackPos(v, 0)
      if (!inWorld(x, z) || tlangShut(z)) return
      c.x = x
      c.z = z
      this.put(c.n, v, 0)
      this.up.moves.add(c.n)
    } else if (data.byteLength === SHOT_BYTES) {
      const s: Shot = { n: c.n, ...unpackShot(new DataView(data), 0) }
      if (!this.allow(c, s.gel ? 'gel' : 'ball') || Math.hypot(...s.v) > 40 || Math.hypot(s.p[0] - c.x, s.p[2] - c.z) > 6 || Math.abs(s.p[1]) > 80) return
      this.shots.push(s)
      this.up.shots.push(s)
    }
  }
  put(n: number, v: DataView, at: number) {
    this.pos.setUint32(n * POS_BYTES, v.getUint32(at))
    this.pos.setUint16(n * POS_BYTES + 4, v.getUint16(at + 4))
    const [x, , z] = unpackPos(v, at)
    this.xz[n * 2] = x
    this.xz[n * 2 + 1] = z
    this.changed[n] = this.tick + 1
  }
  /** Makes room for a player number that is higher than any before. */
  grow(n: number) {
    if (n < this.changed.length) return
    const size = Math.max(256, (n + 1) * 2)
    const bytes = new Uint8Array(size * POS_BYTES)
    bytes.set(new Uint8Array(this.pos.buffer))
    this.pos = new DataView(bytes.buffer)
    const xz = new Float32Array(size * 2)
    xz.set(this.xz)
    this.xz = xz
    const changed = new Int32Array(size)
    changed.set(this.changed)
    this.changed = changed
  }
  enter(e: Entry) {
    const [n, id] = e
    this.grow(n)
    this.roster.set(n, e)
    this.numbers.set(id, n)
    const v = new DataView(new ArrayBuffer(POS_BYTES))
    // The position is the last five of the entry
    packPos(v, 0, e.slice(-5) as Pos)
    this.put(n, v, 0)
  }

  send(c: Client, data: string | ArrayBuffer) {
    try {
      c.ws.send(data)
    } catch {
      this.drop(c)
    }
  }
  told(s: string) {
    const [kind, to, json] = open(s)
    if (kind === 'r') for (const e of JSON.parse(json) as Entry[]) this.enter(e)
    else if (kind === 'a') this.tell(to, json)
    else if (kind === 'n') {
      const [id, x, z, m] = to.split(',')
      for (const c of this.clients.values()) if (c.n >= 0 && (c.id === id || Math.hypot(c.x - Number(x), c.z - Number(z)) <= Number(m))) this.send(c, json)
    } else {
      const c = this.clients.get(to)
      if (!c) return
      if (kind === 'p') this.send(c, json)
      else if (kind === 'w') this.welcome(c, json)
      else if (kind === 'x') {
        this.clients.delete(c.id)
        try { c.ws.close(4003, 'removed') } catch { /* already closed */ }
      }
    }
  }
  /** The hub's part of the welcome, plus everyone who is here. */
  welcome(c: Client, json: string) {
    const n = this.numbers.get(c.id)
    if (n === undefined) return
    c.n = n
    c.skip = this.news.length
    c.x = this.xz[n * 2]
    c.z = this.xz[n * 2 + 1]
    this.mine.add(n)
    const all = [...this.roster.values()].map((e) => JSON.stringify([...e.slice(0, -5), ...unpackPos(this.pos, e[0] * POS_BYTES)]))
    this.send(c, `{"t":"welcome","players":[${all.join()}],${json.slice(1)}`)
  }
  /** News for everyone waits for the next frame, so each player gets it in one message. */
  tell(not: string, json: string) {
    const m = JSON.parse(json) as ServerMsg
    const e = 'id' in m && typeof m.id === 'string' ? this.roster.get(this.numbers.get(m.id) ?? -1) : undefined
    if (m.t === 'join') this.enter(m.p)
    else if (m.t === 'leave' && e) {
      this.roster.delete(e[0])
      this.numbers.delete(e[1])
      this.mine.delete(e[0])
      this.up.moves.delete(e[0])
    } else if (m.t === 'look' && e) {
      e[3] = m.name
      e[4] = m.look
    } else if (m.t === 'hold' && e) {
      e[5] = m.item
      e[6] = m.phone
    } else if (m.t === 'pets' && e) e[7] = m.pets.join(',')
    else if (m.t === 'kit' && e) e[10] = m.kit
    else if (m.t === 'plate' && e) e[11] = m.plate
    this.news.push({ json, not })
  }

  /** The hub sends a frame ten times a second, and that is when players hear from us. */
  frame(buf: ArrayBuffer) {
    readFrame(buf, (s) => { if (!this.mine.has(s.n)) this.shots.push(s) }, (n, v, at) => { if (!this.mine.has(n) && this.roster.has(n)) this.put(n, v, at) })
    this.tick++
    const { news, shots } = this
    this.news = []
    this.shots = []
    const pack = (list: typeof news) => (list.length ? `{"t":"b","m":[${list.map((m) => m.json).join()}]}` : '')
    const whole = pack(news)
    const left = new Set(news.map((m) => m.not))
    const frames = new Map<number, ArrayBuffer>()
    const now = Date.now()
    for (const c of this.clients.values()) {
      if (now - c.seen > SILENT_MS) {
        this.drop(c)
        try { c.ws.close(1001, 'silent') } catch { /* already closed */ }
        continue
      }
      if (c.n < 0) continue
      const own = c.skip || left.has(c.id) ? pack(news.slice(c.skip).filter((m) => m.not !== c.id)) : whole
      if (own) this.send(c, own)
      c.skip = 0
      const cell = Math.floor((c.x + 84) / CELL) * 100 + Math.floor((c.z + 84) / CELL)
      let f = frames.get(cell)
      if (!f) frames.set(cell, (f = this.view(cell, shots)))
      if (f.byteLength > 1) this.send(c, f)
    }
  }
  /** What someone standing in this square should hear about now. */
  view(cell: number, shots: Shot[]): ArrayBuffer {
    const x = (Math.floor(cell / 100) + 0.5) * CELL - 84
    const z = ((cell % 100) + 0.5) * CELL - 84
    const { xz, changed, tick } = this
    let r = this.reach.get(cell)
    if (!r || tick - r.at >= 10) {
      r = { near: Infinity, middle: Infinity, at: tick }
      if (this.roster.size > NEAREST) {
        const d = new Float32Array(this.roster.size)
        let i = 0
        for (const n of this.roster.keys()) d[i++] = (xz[n * 2] - x) ** 2 + (xz[n * 2 + 1] - z) ** 2
        d.sort()
        r.near = d[NEAREST]
        if (d.length > MIDDLE) r.middle = d[MIDDLE]
      }
      this.reach.set(cell, r)
    }
    const moves: { n: number; v: DataView; at: number }[] = []
    for (const n of this.roster.keys()) {
      const d = (xz[n * 2] - x) ** 2 + (xz[n * 2 + 1] - z) ** 2
      const k = d <= r.near ? 0 : d <= r.middle ? 1 : 2
      // Taking turns by number spreads the slower ones evenly over the ticks
      const turn = tick + n
      if ((turn % EVERY[k] === 0 && changed[n] > tick - EVERY[k]) || turn % REPEAT[k] === 0) moves.push({ n, v: this.pos, at: n * POS_BYTES })
    }
    const close = shots.filter((s) => Math.hypot(s.p[0] - x, s.p[2] - z) < SHOTS_M)
    if (close.length > SHOTS_MAX) close.sort((a, b) => Math.hypot(a.p[0] - x, a.p[2] - z) - Math.hypot(b.p[0] - x, b.p[2] - z)).length = SHOTS_MAX
    return packFrame(close, moves)
  }
}
