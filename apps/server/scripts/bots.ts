/**
 * Fill the festival with wandering players: `npm run bots -- 12`.
 * Bots say yes to carry and hold hands, so you can try both on your own.
 */
import { Anim, PIT_R, type Pos, collide, groundAt } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const count = Number(process.argv[2] ?? 6)
const NAMES = ['Aspen', 'Juniper', 'Noel', 'Pip', 'Frost', 'Maple', 'Rudy', 'Clove', 'Wren', 'Basil', 'Ivy', 'Kit', 'Sleet', 'Marlow', 'Tansy', 'Bram']
const LINES = ['this song!!', 'anyone want cocoa?', 'meet me at the tree', 'the drones are so good', 'who is winning at the arcade?', 'merry christmas everyone', 'snowball fight at the plaza', 'louder!!']
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

for (let i = 0; i < count; i++) {
  const body = { x: rnd(-14, 14), y: 0, z: rnd(22, 46) }
  let ry = Math.PI
  const bot = new TestPlayer(NAMES[i % NAMES.length], [body.x, 0, body.z, ry, 0])
  let goal = { x: body.x, z: body.z }
  let pause = 0
  let anim: number = Anim.idle
  let linked = false
  bot.handlers.push((m) => {
    bot.log.length = 0
    if (m.t === 'ask') setTimeout(() => bot.send({ t: 'answer', from: m.from, ok: true }), 900)
    if (m.t === 'link' && m.link.follower === bot.id) linked = true
    if (m.t === 'unlink' && m.follower === bot.id) linked = false
    if (m.t === 'chat' && m.to === bot.id && m.id !== bot.id) setTimeout(() => bot.send({ t: 'chat', text: 'hey! come find me by the stage', to: m.id }), 1200)
  })
  bot.ready.then(() => {
    if (i % 2) bot.send({ t: 'hold', item: i % 4 === 1 ? 'glowstick' : 'sparkler' })
    setInterval(() => {
      if (linked) return
      const dx = goal.x - body.x
      const dz = goal.z - body.z
      const d = Math.hypot(dx, dz)
      if (d < 0.5 || pause > 0) {
        if (pause <= 0) {
          pause = rnd(3, 12)
          anim = [Anim.idle, Anim.dance, Anim.dance, Anim.cheer, Anim.wave][Math.floor(rnd(0, 5))]
          if (Math.hypot(body.x, body.z) < PIT_R) ry = Math.atan2(-body.x, -body.z)
        } else if ((pause -= 0.1) <= 0) {
          const a = rnd(-0.2, Math.PI + 0.2)
          const r = Math.random() < 0.7 ? rnd(12, 27) : rnd(30, 60)
          goal = { x: Math.cos(a) * r, z: Math.sin(a) * r }
        }
      } else {
        const before = { x: body.x, z: body.z }
        body.x += (dx / d) * 0.45
        body.z += (dz / d) * 0.45
        collide(body)
        body.y = groundAt(body.x, body.z, body.y)
        ry = Math.atan2(dx, dz)
        anim = Anim.walk
        if (Math.hypot(body.x - before.x, body.z - before.z) < 0.1) goal = { x: body.x, z: body.z }
      }
      bot.send({ t: 'm', p: [body.x, body.y, body.z, ry, anim] as Pos })
    }, 100)
    setInterval(() => Math.random() < 0.3 && bot.send({ t: 'chat', text: LINES[Math.floor(rnd(0, LINES.length))] }), rnd(15000, 30000))
  }, (e) => console.error(e.message))
}
console.log(`${count} bots joining. Ctrl+C to send them home.`)
