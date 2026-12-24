import { Anim, FLOOR, type AvatarLook, type ItemId, PILE, PhoneBit, RN, RN_LAP, RN_ROAD, RN_SPOTS, RN_STORES, STALL_HALF, collide, groundAt, hill, randomLook } from '@winter-fest/shared'

/**
 * The people who fill Ramhlun North while it is a No Vehicle Zone. They are not players: nobody hears of
 * them from the server, so they are not in the online list, cannot chat and cannot be tapped. Everybody
 * works out the same people on the same routes from a fixed seed and the server's clock. Each group walks
 * the whole street, end to end and round again, and stops on the way to look at the stores and the lights.
 */
const NORTH = RN_ROAD.z - RN_ROAD.half - RN_ROAD.walk
const SOUTH = RN_ROAD.z + RN_ROAD.half + RN_ROAD.walk
/**
 * OTB's own space on the south half of the road, between the wall of flowers and the lit shepherds, where
 * there are no stores. They face north. Nobody of the crowd walks through it, and many stop before it.
 */
export const OTB_SPACE = { x: -19.7, z: -36.3, w: 10.4, d: 4.2 }
/** What some of the crowd stops for, and where they stand: this far to either side, and between these. Only players can dig in the pile. */
const SIGHTS = [
  { ...OTB_SPACE, side: 6, z0: -43.4, z1: -39.6, skip: 0.35, ms: [14_000, 26_000], acts: [[0.3, Anim.cheer], [0.55, Anim.dance], [0.65, Anim.wave]] },
  { ...FLOOR, side: 5, z0: -42.6, z1: -39.8, skip: 0.45, ms: [9000, 16_000], acts: [[0.25, Anim.cheer], [0.5, Anim.dance], [0.6, Anim.bounce]] },
  { ...PILE, side: 4, z0: -42.6, z1: -40.6, skip: 0.7, ms: [5000, 9000], acts: [[0.08, Anim.cheer]] },
] as const
/** Nobody of the crowd comes in here. */
const SPACES = [OTB_SPACE, PILE, FLOOR]
/** The strip of road that is free from one end to the other: past the parked cars, OTB and the pile. */
const MID = -40
const OPEN = 1.05
/** How far out of a store the owner's stands reach. */
const STANDS = 1.3
/** People walk the street at about this pace, in metres a second, and move their legs this much slower than somebody running about. */
const PACE = [1.05, 1.55] as const
export const GAIT = 0.55

function rng(seed: number) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

interface Leg { ms: number; x0: number; z0: number; x1: number; z1: number; ry: number; /** What they do here, or -1 while they walk. */ act: number }
interface Group { legs: Leg[]; ms: number; shift: number; /** Which leg they were last seen on. */ at: number; ry: number; seen: number }
export interface Stroller {
  group: number
  look: AvatarLook
  hold: ItemId | null
  phone: number
  size: number
  /** Their place in the group: to the side, and behind. */
  side: number
  back: number
  // Where they are now, on the lap next to you
  x: number; y: number; z: number; ry: number; anim: number
}

const CELL = 0.5
const COLS = Math.floor(RN_LAP / CELL)
const ROWS = Math.ceil((SOUTH - NORTH) / CELL)
let free: Uint8Array | null = null
const lapped = (x: number) => ((((x - RN.x0) % RN_LAP) + RN_LAP) % RN_LAP) + RN.x0
/** Room for somebody to walk, clear of poles, cars, rails, platforms and the goods before the stores. */
function clear(x: number, z: number): boolean {
  if (!free) {
    free = new Uint8Array(COLS * ROWS)
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const px = RN.x0 + (c + 0.5) * CELL
      const pz = NORTH + (r + 0.5) * CELL
      const p = { x: px, y: hill(px), z: pz }
      collide(p, 0.45)
      const stand = RN_STORES.some((s) => Math.abs(px - s.x) < s.w / 2 && Math.abs(pz - s.z) < STALL_HALF + STANDS + 0.3)
      const kept = SPACES.some((s) => Math.abs(px - s.x) < s.w / 2 + 0.3 && Math.abs(pz - s.z) < s.d / 2 + 0.3)
      free[r * COLS + c] = !stand && !kept && Math.hypot(p.x - px, p.z - pz) < 0.01 && groundAt(px, pz, p.y) - p.y < 0.05 && pz > NORTH + 0.7 && pz < SOUTH - 0.7 ? 1 : 0
    }
  }
  const r = Math.floor((z - NORTH) / CELL)
  return r >= 0 && r < ROWS && free[r * COLS + Math.min(COLS - 1, Math.floor((lapped(x) - RN.x0) / CELL))] === 1
}
function lineClear(ax: number, az: number, bx: number, bz: number, wide: number) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4)
  for (let i = 1; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n
    const z = az + ((bz - az) * i) / n
    if (!clear(x, z - wide) || !clear(x, z + wide)) return false
  }
  return true
}

/** Once round the whole street, so the end of it is the beginning of the next one. */
function plan(r: () => number, wide: number): Group {
  const dir = r() < 0.5 ? -1 : 1
  const speed = PACE[0] + r() * (PACE[1] - PACE[0])
  const start = { x: RN.x0 + r() * RN_LAP, z: MID + (r() * 2 - 1) * (OPEN - wide) }
  const end = { x: start.x + dir * RN_LAP, z: start.z }
  const legs: Leg[] = []
  let { x, z } = start
  const walk = (tx: number, tz: number) => {
    legs.push({ ms: (Math.hypot(tx - x, tz - z) / speed) * 1000, x0: x, z0: z, x1: tx, z1: tz, ry: Math.atan2(tx - x, tz - z), act: -1 })
    x = tx
    z = tz
  }
  const seen = SIGHTS.map((s) => r() < s.skip)
  while ((end.x - x) * dir > 26) {
    const i = SIGHTS.findIndex((s, k) => !seen[k] && Math.abs(lapped(x) - s.x) < 17)
    if (i >= 0) {
      const s = SIGHTS[i]
      const tx = x - lapped(x) + s.x + (r() * 2 - 1) * s.side
      const tz = s.z0 + r() * (s.z1 - s.z0)
      if (lineClear(x, z, tx, tz, wide)) {
        seen[i] = true
        walk(tx, tz)
        const k = r()
        legs.push({ ms: s.ms[0] + r() * s.ms[1], x0: x, z0: z, x1: x, z1: z, ry: Math.atan2(s.x - lapped(x), s.z - z), act: s.acts.find(([p]) => k < p)?.[1] ?? Anim.idle })
        continue
      }
    }
    // Now and then a few steps back to something they walked past
    let to: { x: number; z: number } | null = null
    for (let i = 0; i < 14 && !to; i++) {
      const tx = x + dir * (r() < 0.08 ? -2 - r() * 5 : 4 + r() * 18)
      // Close by the stores about half of the time, and anywhere on the street otherwise
      const k = r()
      const tz = k < 0.28 ? NORTH + 2.1 : k < 0.56 ? SOUTH - 2.1 : NORTH + 0.8 + r() * (SOUTH - NORTH - 1.6)
      if (lineClear(x, z, tx, tz, wide)) to = { x: tx, z: tz }
    }
    if (!to) {
      // Off the pavement by the shortest way, then on along the road
      const tz = MID + (r() * 2 - 1) * (OPEN - wide)
      const away = Math.abs(z - MID) > OPEN
      const tx = (away ? [1.5, 0, 3, -1.5, 5, -3] : [8, 5, 3]).map((d) => x + d * dir).find((tx) => lineClear(x, z, tx, tz, wide))
      to = { x: tx ?? x + dir * 4, z: tz }
    }
    walk(to.x, to.z)
    if (r() < 0.5) {
      const band = Math.abs(lapped(x) - (RN_SPOTS.band.x0 + RN_SPOTS.band.x1) / 2) < 9
      const k = r()
      const act = band ? (k < 0.5 ? Anim.cheer : Anim.dance) : k < 0.08 ? Anim.wave : k < 0.13 ? Anim.cheer : k < 0.17 ? Anim.dance : Anim.idle
      // They turn to the nearer side of the street
      legs.push({ ms: 3000 + r() * 11_000, x0: x, z0: z, x1: x, z1: z, ry: (z < RN_ROAD.z ? Math.PI : 0) + (r() - 0.5) * 0.9, act })
    }
  }
  const mid = MID + (r() * 2 - 1) * (OPEN - wide)
  const across = [0, 2, -2, 4, -4, 6].map((d) => x + d * dir).find((tx) => lineClear(x, z, tx, mid, wide))
  walk(across ?? x, mid)
  walk(end.x, end.z)
  const ms = legs.reduce((a, l) => a + l.ms, 0)
  return { legs, ms, shift: r() * ms, at: 0, ry: 0, seen: 0 }
}

/** What people carry on a Christmas walk. Most of them carry nothing. */
const CARRY: (ItemId | null)[] = [null, null, null, null, null, 'cocoa', 'cottonCandy', 'candyCane', 'glowstick', 'balloon', 'popcorn', 'sparkler']
const groups: Group[] = []
export const strollers: Stroller[] = []
/** Makes sure there are at least this many. The first ones are the same people for everybody, however many there are. */
export function gather(n: number) {
  while (strollers.length < n) {
    const r = rng(7001 + groups.length * 131)
    r()
    const many = [1, 1, 2, 2, 2, 3, 3, 4][Math.floor(r() * 8)]
    // In rows of two, so nobody walks along the walls
    const wide = many > 1 ? 0.42 : 0
    const group = groups.push(plan(r, wide)) - 1
    for (let i = 0; i < many; i++) {
      const kid = many > 2 && i === many - 1
      const look = randomLook(r)
      const hold = kid && r() < 0.6 ? 'balloon' : CARRY[Math.floor(r() * CARRY.length)]
      strollers.push({
        group, look, hold, phone: !hold && r() < 0.12 ? PhoneBit.look : PhoneBit.away, size: kid ? 0.62 + r() * 0.1 : 0.94 + r() * 0.1,
        side: many === 1 ? 0 : (i % 2 ? 1 : -1) * wide + (r() - 0.5) * 0.12, back: Math.floor(i / 2) * 0.85 + r() * 0.2, x: 0, y: 0, z: 0, ry: 0, anim: 0,
      })
    }
  }
}

const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
/** Puts the first `n` where they are at this moment, on the lap that is nearest to `eye`. */
export function stroll(n: number, now: number, dt: number, eye: number) {
  let last = -1
  let leg!: Leg
  let gx = 0
  let gz = 0
  let ry = 0
  for (let i = 0; i < n; i++) {
    const s = strollers[i]
    const g = groups[s.group]
    if (s.group !== last) {
      last = s.group
      const time = (now + g.shift) % g.ms
      if (time < g.seen) g.at = 0
      if (g.at === 0) g.seen = 0
      // `seen` is when the leg they are on began
      while (time >= g.seen + g.legs[g.at].ms && g.at < g.legs.length - 1) g.seen += g.legs[g.at++].ms
      leg = g.legs[g.at]
      const k = Math.min(1, (time - g.seen) / leg.ms)
      gx = leg.x0 + (leg.x1 - leg.x0) * k
      gz = leg.z0 + (leg.z1 - leg.z0) * k
      g.ry += turnTo(g.ry, leg.ry) * (dt > 0.3 ? 1 : 1 - Math.exp(-3 * dt))
      ry = g.ry
    }
    const sin = Math.sin(ry)
    const cos = Math.cos(ry)
    const x = lapped(gx + cos * s.side - sin * s.back)
    const laps = Math.round((eye - x) / RN_LAP)
    s.x = x + laps * RN_LAP
    s.y = hill(x) - laps * (hill(RN.x0) - hill(RN.x1))
    s.z = gz - sin * s.side - cos * s.back
    s.ry = ry
    s.anim = leg.act < 0 ? Anim.walk : leg.act
  }
}
