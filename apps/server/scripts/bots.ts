/**
 * Fill the festival with wandering players: `npm run bots -- 12`.
 * Bots say yes to carry, hold hands and gifts, so you can try them on your own.
 */
import { Anim, type ItemId, PIT_R, type Pos, collide, groundAt } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const count = Number(process.argv[2] ?? 6)
const NAMES = ['Aspen', 'Juniper', 'Noel', 'Pip', 'Frost', 'Maple', 'Rudy', 'Clove', 'Wren', 'Basil', 'Ivy', 'Kit', 'Sleet', 'Marlow', 'Tansy', 'Bram']
const LINES = ['this song!!', 'anyone want cocoa?', 'meet me at the tree', 'the drones are so good', 'who is winning at the arcade?', 'merry christmas everyone', 'snowball fight at the plaza', 'louder!!']
const KITS: { item: ItemId | null; phone: number }[] = [
  { item: null, phone: 0 }, { item: 'glowstick', phone: 0 }, { item: null, phone: 4 }, { item: 'skateboard', phone: 0 },
  { item: null, phone: 1 }, { item: 'scooter', phone: 0 }, { item: 'gelBlaster', phone: 0 }, { item: 'sparkler', phone: 0 },
]
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

for (let i = 0; i < count; i++) {
  const body = { x: rnd(-14, 14), y: 0, z: rnd(22, 46) }
  let ry = Math.PI
  const bot = new TestPlayer(NAMES[i % NAMES.length], [body.x, 0, body.z, ry, 0])
  let goal = { x: body.x, z: body.z }
  let pause = 0
  let anim: number = Anim.idle
  let linked = false
  let sent = ''
  let beat = 0
  bot.handlers.push((m) => {
    bot.log.length = 0
    if (m.t === 'ask') setTimeout(() => bot.send({ t: 'answer', from: m.from, ok: true }), 900)
    if (m.t === 'offer') setTimeout(() => {
      bot.send({ t: 'take', from: m.from, ok: true })
      bot.send({ t: 'hold', item: m.item, phone: 0 })
    }, 900)
    if (m.t === 'link' && m.link.follower === bot.id) linked = true
    if (m.t === 'unlink' && m.follower === bot.id) linked = false
    if (m.t === 'chat' && m.to === bot.id && m.id !== bot.id) setTimeout(() => bot.send({ t: 'chat', text: 'hey! come find me by the stage', to: m.id }), 1200)
  })
  bot.ready.then(() => {
    const kit = KITS[i % KITS.length]
    if (kit.item || kit.phone) bot.send({ t: 'hold', item: kit.item, phone: kit.phone })
    const rides = kit.item === 'skateboard' || kit.item === 'scooter'
    setInterval(() => {
      if (linked) return
      const dx = goal.x - body.x
      const dz = goal.z - body.z
      const d = Math.hypot(dx, dz)
      if (d < 0.5 || pause > 0) {
        if (pause <= 0) {
          pause = rnd(3, 12)
          anim = kit.phone === 4 ? Anim.wave : [Anim.idle, Anim.dance, Anim.dance, Anim.cheer, Anim.wave][Math.floor(rnd(0, 5))]
          if (Math.hypot(body.x, body.z) < PIT_R) ry = Math.atan2(-body.x, -body.z)
        } else if ((pause -= 0.1) <= 0) {
          const a = rnd(-0.2, Math.PI + 0.2)
          const r = Math.random() < 0.7 ? rnd(12, 27) : rnd(30, 60)
          goal = { x: Math.cos(a) * r, z: Math.sin(a) * r }
        }
      } else {
        const before = { x: body.x, z: body.z }
        const step = Math.min(d, rides ? 0.9 : 0.45)
        body.x += (dx / d) * step
        body.z += (dz / d) * step
        collide(body)
        body.y = groundAt(body.x, body.z, body.y)
        ry = Math.atan2(dx, dz)
        anim = rides ? Anim.ride : Anim.walk
        if (Math.hypot(body.x - before.x, body.z - before.z) < 0.1) goal = { x: body.x, z: body.z }
      }
      if (++beat % 2) return
      const p = [body.x, body.y, body.z, ry, anim] as Pos
      if (p.join() === sent) return
      sent = p.join()
      bot.move(p)
    }, 100)
    setInterval(() => bot.ws.send(new Uint8Array(1)), 20_000)
    setInterval(() => Math.random() < 0.3 && bot.send({ t: 'chat', text: LINES[Math.floor(rnd(0, LINES.length))], near: true }), rnd(15000, 30000))
  }, (e) => console.error(e.message))
}
console.log(`${count} bots joining. Ctrl+C to send them home.`)
