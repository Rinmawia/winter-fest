import { Anim, type BotMode, type ItemId, PIT_R, RIDES, collide, groundAt } from '@winter-fest/shared'

/** Test players that live inside the server. The admin page adds them; a server restart clears them. */
export interface Bot {
  goal: { x: number; z: number }
  pause: number
  kit: { item: ItemId | null; phone: number }
  talkAt: number
  shootAt: number
}
export interface Body { p: [number, number, number, number, number]; hold: ItemId | null; phone: number }

export const BOT_NAMES = ['Aspen', 'Juniper', 'Noel', 'Pip', 'Frost', 'Maple', 'Rudy', 'Clove', 'Wren', 'Basil', 'Ivy', 'Kit', 'Sleet', 'Marlow', 'Tansy', 'Bram']
export const BOT_LINES = ['this song!!', 'anyone want cocoa?', 'meet me at the tree', 'the drones are so good', 'who is winning at the arcade?', 'merry christmas everyone', 'snowball fight at the plaza', 'louder!!']
const KITS: Bot['kit'][] = [
  { item: null, phone: 0 }, { item: 'glowstick', phone: 0 }, { item: null, phone: 4 }, { item: 'skateboard', phone: 0 },
  { item: null, phone: 1 }, { item: 'scooter', phone: 0 }, { item: 'cocoa', phone: 0 }, { item: 'sparkler', phone: 0 },
]
export const rnd = (a: number, b: number) => a + Math.random() * (b - a)

export function newBot(i: number): { bot: Bot; p: Body['p'] } {
  const x = rnd(-16, 16)
  const z = rnd(24, 48)
  return { bot: { goal: { x, z }, pause: rnd(0, 3), kit: KITS[i % KITS.length], talkAt: Date.now() + rnd(5, 60) * 1000, shootAt: 0 }, p: [x, 0, z, Math.PI, Anim.idle] }
}

/**
 * One server tick of walking and posing. Returns the velocity of a gel shot when the bot fires one.
 * `foe` is the nearest real player, used only in a gel fight.
 */
export function stepBot(b: Bot, me: Body, mode: BotMode, foe: Body['p'] | null, dt: number): [number, number, number] | null {
  const [x, y, z] = me.p
  let goal = b.goal
  let face: number | null = null
  let rest: number = Anim.idle
  let speed = RIDES[me.hold!] ? 8 : 4.5
  let shot: [number, number, number] | null = null
  if (mode === 'still') goal = { x, z }
  else if (mode === 'fight') {
    speed = 4.5
    goal = { x, z }
    if (foe) {
      const dx = foe[0] - x
      const dz = foe[2] - z
      const d = Math.hypot(dx, dz) || 1
      face = Math.atan2(dx, dz)
      // Circle at shooting distance instead of piling up on the player
      if (d > 11) goal = { x: foe[0] - (dx / d) * 9, z: foe[2] - (dz / d) * 9 }
      else if (d < 5) goal = { x: x - (dx / d) * 4, z: z - (dz / d) * 4 }
      const now = Date.now()
      if (d < 18 && now > b.shootAt) {
        // Bursts of a few shots with a breather, and poor aim, so a fight stays fun
        b.shootAt = now + (Math.random() < 0.25 ? rnd(1200, 2600) : 260)
        const time = d / 24
        shot = [dx / time + rnd(-2.2, 2.2), (foe[1] - y) / time + 3.5 * time + rnd(-1.5, 1.2), dz / time + rnd(-2.2, 2.2)]
      }
    }
  } else if (Math.hypot(goal.x - x, goal.z - z) < 0.6) {
    if (b.pause <= 0) {
      b.pause = rnd(4, 12)
      const a = rnd(0.35, Math.PI - 0.35)
      const r = mode === 'gather' || Math.random() < 0.6 ? rnd(11, 25) : rnd(30, 58)
      b.goal = { x: Math.cos(a) * r, z: Math.sin(a) * r }
    }
    b.pause -= dt
    if (b.pause > 0) goal = { x, z }
    rest = b.kit.phone === 4 ? Anim.wave : [Anim.idle, Anim.dance, Anim.cheer, Anim.dance][Math.floor(b.goal.x * 10) & 3]
    if (Math.hypot(x, z) < PIT_R) face = Math.atan2(-x, -z)
  }
  const dx = goal.x - x
  const dz = goal.z - z
  const d = Math.hypot(dx, dz)
  if (b.pause > 0 && mode !== 'fight' && mode !== 'still' && d >= 0.6) b.pause = 0
  if (d < 0.6) {
    me.p = [x, y, z, face ?? me.p[3], rest]
    return shot
  }
  const step = Math.min(d, speed * dt)
  const body = { x: x + (dx / d) * step, y, z: z + (dz / d) * step }
  collide(body)
  body.y = groundAt(body.x, body.z, y)
  // Walked into something: settle for where we are
  if (Math.hypot(body.x - x, body.z - z) < step * 0.25) b.goal = { x: body.x, z: body.z }
  me.p = [body.x, body.y, body.z, face ?? Math.atan2(dx, dz), me.hold && RIDES[me.hold] ? Anim.ride : Anim.walk]
  return shot
}
