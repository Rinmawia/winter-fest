import { Anim, type BotMode, type ItemId, PIT, RIDES, BOOTHS, CABINETS, CAROUSEL, CLEARINGS, COASTER, FERRIS, GAME_BOOTHS, GATES, WISH_BOARD, before, collide, groundAt, inside, spot } from '@winter-fest/shared'

/** Test players that live inside the server. The admin page adds them; a server restart clears them. */
export interface Bot {
  goal: { x: number; z: number }
  route: { x: number; z: number }[]
  pause: number
  dwell: boolean
  activity: number
  face: number
  kit: { item: ItemId | null; phone: number }
  talkAt: number
  shootAt: number
}
export interface Body { p: [number, number, number, number, number]; hold: ItemId | null; phone: number }

export const BOT_NAMES = ['Aspen', 'Juniper', 'Noel', 'Pip', 'Frost', 'Maple', 'Rudy', 'Clove', 'Wren', 'Basil', 'Ivy', 'Kit', 'Sleet', 'Marlow', 'Tansy', 'Bram']
export const BOT_LINES = ['this song!!', 'anyone want cocoa?', 'meet me at the tree', 'the drones are so good', 'who is winning at the arcade?', 'merry christmas everyone', 'snowball fight at the plaza', 'louder!!', 'the wheel has prizes!', 'come try the carnival games', 'the coaster is so fun', 'check out the free items at the store', 'let’s take a picture by the stage', 'the park is lovely tonight']
const KITS: Bot['kit'][] = [
  { item: null, phone: 0 }, { item: 'glowstick', phone: 0 }, { item: null, phone: 4 }, { item: 'skateboard', phone: 0 },
  { item: null, phone: 1 }, { item: 'scooter', phone: 0 }, { item: 'cocoa', phone: 0 }, { item: 'sparkler', phone: 0 },
]
export const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const choose = <T,>(items: readonly T[]) => items[Math.floor(rnd(0, items.length))]!

interface Experience { x: number; z: number; face: number; activity: number }
function experience(): Experience {
  const n = Math.floor(rnd(0, 12))
  if (n === 0) {
    const x = rnd(-23, 23), z = rnd(18, 38)
    return { x, z, face: Math.atan2(-x, -z), activity: Anim.dance }
  }
  if (n === 1) {
    const p = spot(Math.random, 0.15)
    return { ...p, face: Math.atan2(-p.x, -p.z), activity: Anim.cheer }
  }
  if (n === 2) return { x: WISH_BOARD.x + 1.8, z: WISH_BOARD.z + 2.1, face: Math.atan2(-1.8, -2.1), activity: Anim.wave }
  if (n === 3) {
    const p = before(choose(CABINETS), 5.8)
    return { ...p, face: Math.atan2(-Math.sin(Math.PI), -Math.cos(Math.PI)), activity: Anim.cheer }
  }
  if (n === 4) return { x: -13 + rnd(-4, 4), z: 69 + rnd(0, 5), face: Math.PI, activity: Anim.wave }
  if (n === 5) {
    const booth = choose(BOOTHS)
    const p = before(booth, 5.5)
    return { ...p, face: Math.atan2(booth.x - p.x, booth.z - p.z), activity: Anim.wave }
  }
  if (n === 6) {
    const p = before(choose(GAME_BOOTHS), 5.4)
    return { ...p, face: Math.PI, activity: Anim.cheer }
  }
  if (n === 7) return { x: CAROUSEL.x, z: CAROUSEL.z + CAROUSEL.r + 2, face: Math.PI, activity: Anim.dance }
  if (n === 8) return { x: FERRIS.board.x + 3.5, z: FERRIS.board.z + 2, face: Math.atan2(-3.5, -2), activity: Anim.cheer }
  if (n === 9) return { x: COASTER.station.x, z: COASTER.station.z + 5, face: Math.PI, activity: Anim.cheer }
  const clearing = choose(CLEARINGS.filter((c) => c.x !== -74))
  const x = clearing.x + rnd(-1.5, 1.5), z = clearing.z + rnd(-1.5, 1.5)
  return { x, z, face: Math.atan2(clearing.x - x, clearing.z - z), activity: n === 10 ? Anim.wave : Anim.idle }
}

/** Cross the festival and park hedges through their gates instead of walking into the wall. */
function routeTo(from: { x: number; z: number }, to: { x: number; z: number }): { x: number; z: number }[] {
  const dir = Math.sign(to.x - from.x)
  if (!dir) return [to]
  const boundaries = [
    { x: -58, gates: GATES.fest.map(([a, b]) => (a + b) / 2) },
    { x: -104, gates: GATES.carnival.map(([a, b]) => (a + b) / 2) },
  ].filter((b) => (from.x - b.x) * (to.x - b.x) < 0).sort((a, b) => dir > 0 ? a.x - b.x : b.x - a.x)
  const route: { x: number; z: number }[] = []
  let here = from
  for (const wall of boundaries) {
    const z = wall.gates.reduce((best, gate) => {
      const cost = Math.hypot(here.x - wall.x, here.z - gate) + Math.hypot(to.x - wall.x, to.z - gate)
      const bestCost = Math.hypot(here.x - wall.x, here.z - best) + Math.hypot(to.x - wall.x, to.z - best)
      return cost < bestCost ? gate : best
    }, wall.gates[0]!)
    const entry = { x: wall.x - dir * 1.1, z }
    const exit = { x: wall.x + dir * 1.1, z }
    route.push(entry, exit)
    here = exit
  }
  route.push(to)
  return route
}

export function newBot(i: number): { bot: Bot; p: Body['p'] } {
  const x = rnd(-16, 16)
  const z = rnd(24, 48)
  return { bot: { goal: { x, z }, route: [], pause: 0, dwell: true, activity: Anim.idle, face: Math.PI, kit: KITS[i % KITS.length], talkAt: Date.now() + rnd(5, 60) * 1000, shootAt: 0 }, p: [x, 0, z, Math.PI, Anim.idle] }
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
  if (mode === 'wander' && Math.hypot(goal.x - x, goal.z - z) < 0.6) {
    if (b.route.length) {
      b.goal = b.route.shift()!
      goal = b.goal
    } else if (!b.dwell) {
      b.dwell = true
      b.pause = rnd(5, 11)
      me.p = [x, y, z, b.face, b.activity]
      return shot
    } else if (b.pause > 0) {
      b.pause -= dt
      if (b.pause > 0) {
        me.p = [x, y, z, b.face, b.activity]
        return shot
      }
    }
    if (!b.route.length && b.dwell && b.pause <= 0) {
      const next = experience()
      b.activity = next.activity
      b.face = next.face
      b.route = routeTo({ x, z }, next)
      b.goal = b.route.shift()!
      b.dwell = false
      b.pause = 0
      goal = b.goal
    }
  } else if (mode === 'still') goal = { x, z }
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
      b.goal = spot(Math.random, mode === 'gather' ? 1 : 0.6)
    }
    b.pause -= dt
    if (b.pause > 0) goal = { x, z }
    rest = b.kit.phone === 4 ? Anim.wave : [Anim.idle, Anim.dance, Anim.cheer, Anim.dance][Math.floor(b.goal.x * 10) & 3]
    if (inside(PIT, x, z)) face = Math.atan2(-x, -z)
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
