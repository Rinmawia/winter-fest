import { type ClientMsg, PARTY, type Pos, ROOM, type ServerMsg, randomLook } from '@winter-fest/shared'

export const HOST = process.env.HOST ?? 'localhost:8790'
type Of<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>

/** A tiny headless player for bots and tests. */
export class TestPlayer {
  ws: WebSocket
  id = ''
  welcome!: Of<'welcome'>
  log: ServerMsg[] = []
  handlers: ((m: ServerMsg) => void)[] = []
  ready: Promise<void>
  name: string
  constructor(name: string, p: Pos, token: string = crypto.randomUUID()) {
    this.name = name
    this.ws = new WebSocket(`ws://${HOST}/parties/${PARTY}/${ROOM}?_pk=${crypto.randomUUID()}`)
    this.ws.onopen = () => this.send({ t: 'hello', token, name, look: randomLook(), p })
    this.ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as ServerMsg
      this.log.push(m)
      for (const h of this.handlers) h(m)
    }
    this.ready = this.wait('welcome').then((w) => {
      this.welcome = w
      this.id = w.id
    })
  }
  send(m: ClientMsg) {
    this.ws.send(JSON.stringify(m))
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
        reject(new Error(`${this.name}: no "${t}" within ${ms}ms`))
      }, ms)
      if (!take()) this.handlers.push(take)
    })
  }
  close() {
    this.ws.close()
  }
}
