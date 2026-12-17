/**
 * Fills the fest with light players over real sockets and measures what they get:
 * `npm run load -- 1000 20` is a thousand players for twenty seconds. Run it against a local server,
 * or set HOST. One in five walks at any time, the rest stand and dance, as a concert crowd does;
 * add `all` to keep everybody moving, which is the worst case.
 */
import { NEAR_M, type Pos } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const count = Number(process.argv[2] ?? 500)
const secs = Number(process.argv[3] ?? 15)
const walking = process.argv[4] === 'all' ? 1 : 0.2
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const JOIN_MS = Number(process.env.JOIN_MS ?? 15)

let bytes = 0
let messages = 0
let measuring = false
const joinTimes: number[] = []
const lag: number[] = []
/** When each player last took a step of their own number, to time it on the other side. */
const sent = new Map<number, { x: number; at: number }>()
const people: { p: TestPlayer; x: number; z: number }[] = []
const dead = new Set<string>()

for (let i = 0; i < count; i++) {
  setTimeout(() => {
    const a = Math.random() * Math.PI
    const r = Math.random() < 0.7 ? 8 + Math.random() * 22 : 30 + Math.random() * 35
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    const t0 = Date.now()
    const p = new TestPlayer(`Load ${i}`, [x, 0, z, 0, 0])
    const me = { p, x, z }
    const on = p.ws.onmessage!
    p.ws.onmessage = (e: MessageEvent) => {
      if (measuring) {
        messages++
        bytes += typeof e.data === 'string' ? e.data.length : (e.data as ArrayBuffer).byteLength
      }
      on.call(p.ws, e as never)
      p.log.length = 0
      p.shots.length = 0
    }
    p.ws.onclose = () => dead.add(p.name)
    p.ready.then(() => {
      joinTimes.push(Date.now() - t0)
      people.push(me)
      const phase = Math.random()
      let step = 0
      setInterval(() => {
        step++
        if ((Math.floor(step / 25) * 0.618 + phase) % 1 > walking) return
        me.x = x + Math.cos(step / 8 + phase * 9) * 1.5
        me.z = z + Math.sin(step / 8 + phase * 9) * 1.5
        const pos: Pos = [me.x, 0, me.z, step / 8, 1]
        p.move(pos)
        sent.set(p.n, { x: me.x, at: Date.now() })
      }, 200)
      setInterval(() => p.ws.send(new Uint8Array(1)), 20_000)
      // Some talk to their neighbours, a few to everyone
      setInterval(() => { if (Math.random() < 0.05) p.send({ t: 'chat', text: 'what a night', ...(Math.random() < 0.9 && { near: true }) }) }, 3000)
    }, () => dead.add(p.name))
  }, i * JOIN_MS)
}
await wait(count * JOIN_MS + 4000)
console.log(`${people.length} of ${count} players in at ${HOST}`)

// How old a neighbour's step is when it reaches someone, checked by a few of them
for (const { p, x, z } of people.slice(0, 12)) {
  const set = p.at.set.bind(p.at)
  p.at.set = (n, pos) => {
    const s = sent.get(n)
    // Positions are repeated now and then; only a new one counts
    const fresh = p.at.get(n)?.[0] !== pos[0]
    if (fresh && measuring && s && n !== p.n && Math.hypot(pos[0] - x, pos[2] - z) < NEAR_M && Math.abs(s.x - pos[0]) < 0.011) lag.push(Date.now() - s.at)
    return set(n, pos)
  }
}
measuring = true
await wait(secs * 1000)
measuring = false
const pick = (list: number[], q: number) => list.sort((a, b) => a - b)[Math.floor(list.length * q)] ?? 0
const each = people.length * secs
console.log(`per player: ${(bytes / 1024 / each).toFixed(1)} KB/s in ${(messages / each).toFixed(1)} messages/s`)
console.log(`joining took ${pick(joinTimes, 0.5)} ms, slowest 5% over ${pick(joinTimes, 0.95)} ms`)
console.log(`a step reaches people nearby after ${pick(lag, 0.5)} ms, slowest 5% over ${pick(lag, 0.95)} ms (${lag.length} measured)`)

// Does everybody know where everybody is? Stand still, let the slow tiers catch up, compare
const ok = people.filter((x) => x.p.ws.readyState === WebSocket.OPEN)
console.log(`${dead.size} connections lost`)
const frozen = new Map(ok.map((x) => [x.p.n, { x: x.x, z: x.z }]))
let wrong = 0
let missing = 0
for (const { p } of ok.slice(0, 30)) for (const [n, w] of frozen) {
  const at = p.at.get(n)
  if (!at) missing++
  else if (n !== p.n && Math.hypot(at[0] - w.x, at[2] - w.z) > 6) wrong++
}
console.log(`${missing} players unknown to others, ${wrong} shown far from where they are`)
process.exit(0)
