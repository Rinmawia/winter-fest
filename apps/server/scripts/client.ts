import { type ClientMsg, PARTY, POS_BYTES, PROTOCOL, type Pos, ROOM, SHOT_BYTES, type ServerMsg, type Shot, fromEntry, packPos, packShot, randomLook, readFrame, unpackPos } from '@winter-fest/shared'

export const HOST = process.env.HOST ?? 'localhost:8790'
type Of<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>

/** A tiny headless player for bots and tests. */
export class TestPlayer {
  ws: WebSocket
  id = ''
  /** What others find you by, on every visit. */
  tag = ''
  welcome!: Of<'welcome'>
  /** Your own number, and where everyone was last seen, by number. */
  n = -1
  at = new Map<number, Pos>()
  shots: Shot[] = []
  log: ServerMsg[] = []
  handlers: ((m: ServerMsg) => void)[] = []
  ready: Promise<void>
  name: string
  constructor(name: string, p: Pos, token: string = crypto.randomUUID(), more: Partial<Extract<ClientMsg, { t: 'hello' }>> = {}) {
    this.name = name
    this.ws = new WebSocket(`ws://${HOST}/parties/${PARTY}/${ROOM}?_pk=${crypto.randomUUID()}`)
    this.ws.binaryType = 'arraybuffer'
    this.ws.onopen = () => this.send({ t: 'hello', v: PROTOCOL, token, name, look: randomLook(), p, ...more })
    this.ws.onmessage = (e) => {
      if (typeof e.data !== 'string') return readFrame(e.data as ArrayBuffer, (s) => void this.shots.push(s), (n, v, at) => void this.at.set(n, unpackPos(v, at)))
      const got = JSON.parse(e.data) as ServerMsg
      for (const m of got.t === 'b' ? got.m : [got]) {
        this.log.push(m)
        for (const h of this.handlers) h(m)
      }
    }
    this.ready = this.wait('welcome').then((w) => {
      this.welcome = w
      this.id = w.id
      for (const e of w.players) {
        const { info, p } = fromEntry(e)
        if (info.id === w.id) { this.n = info.n; this.tag = info.tag }
        this.at.set(info.n, p)
      }
    })
  }
  send(m: ClientMsg) {
    this.ws.send(JSON.stringify(m))
  }
  move(p: Pos) {
    const v = new DataView(new ArrayBuffer(POS_BYTES))
    packPos(v, 0, p)
    this.ws.send(v.buffer)
  }
  throw(s: Omit<Shot, 'n'>) {
    const v = new DataView(new ArrayBuffer(SHOT_BYTES))
    packShot(v, 0, s)
    this.ws.send(v.buffer)
  }
  /** Resolves with the next matching message, including ones already received and not yet waited for. */
  wait<T extends ServerMsg['t']>(t: T, ok: (m: Of<T>) => boolean = () => true, ms = 4000): Promise<Of<T>> {
    return new Promise((resolve, reject) => {
      const take = () => {
        const i = this.log.findIndex((m) => m.t === t && ok(m as Of<T>))
        if (i < 0) return false
        const [m] = this.log.splice(i, 1)
        clearTimeout(timer)
        this.handlers = this.handlers.filter((h) => h !== take)
        resolve(m as Of<T>)
        return true
      }
      const timer = setTimeout(() => {
        this.handlers = this.handlers.filter((h) => h !== take)
        reject(new Error(`${this.name}: no "${t}" within ${ms}ms. Heard: ${JSON.stringify(this.log.filter((m) => m.t === 'notice').slice(-3))}`))
      }, ms)
      if (!take()) this.handlers.push(take)
    })
  }
  close() {
    this.ws.close()
  }
}
