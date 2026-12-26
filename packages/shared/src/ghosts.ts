import { HOUR, IST, dice, istHour } from './sky.ts'
import { GLADE, TLANG_BENCHES, TLANG_DISCS, TLANG_GATE, TLANG_MAST, TRAIL, onTlang, toTrail } from './tlang.ts'

/**
 * The ghosts of Sakawrhmuituai Tlang (Rin, 2026-12-26). After dark some places along the hill road and the crest are
 * haunted for a while, and then others are. Which ones follows from the server's clock, so friends who walk together
 * meet the same ghost at the same spot, and the server has nothing to do with it. What it does then is in the page.
 */
export const GHOST = {
  /** How long the same places stay haunted. */
  everyMs: 90_000,
  /** They are about from 11 PM to 3 AM in India. Some nights somebody meets none at all, this often, and otherwise one to three (Rin, 2026-12-27), but not one right after the other. */
  from: 23, to: 3, none: 0.3, most: 3, restMs: 20 * 60_000,
  /** The hill is cut into stretches this long, each haunted this often: whoever walks from the gate to the end of the crest meets one about every other time. */
  stretch: 55, chance: 0.13,
  /** It shows itself to somebody this near who looks its way, and nearer than `touch` to anybody. */
  near: 9, touch: 3,
  /** How far one must run for it to count as running away, and how long its voice then hangs in the hills. */
  fled: 6, echoMs: 20_000,
}
export type GhostKind = 'scream' | 'laugh'
export interface Haunt { id: string; x: number; z: number; kind: GhostKind }

/** What it must not stand in. */
const THINGS = [...TLANG_DISCS, ...TLANG_BENCHES, TLANG_MAST]
const LAST = TRAIL[TRAIL.length - 1].s
const FIRST = TRAIL.find((p) => p.z > TLANG_GATE.z + 12)!.s
/** How many stretches there are, the camp site halfway up being the last. */
export const STRETCHED = Math.ceil((LAST - FIRST) / GHOST.stretch) + 1
let had: { n: number; all: boolean; list: Haunt[] } | null = null
/** The ghosts one player has met: in which night, how many it can be in that night, how many it was, and when the last one came. */
export interface Met { night: number; most: number; count: number; at: number }
/** A night goes on past midnight: it is another one from noon in India. */
const nightOf = (now: number) => Math.floor((now + IST - 12 * HOUR) / (24 * HOUR))
/** What they have met tonight. In a new night that is nothing yet, and `roll`, 0 to 1, says how many it can be. */
export function tonight(met: Met | null, now: number, roll: number): Met {
  const night = nightOf(now)
  return met?.night === night ? met : { night, most: roll < GHOST.none ? 0 : 1 + Math.min(GHOST.most - 1, Math.floor(((roll - GHOST.none) / (1 - GHOST.none)) * GHOST.most)), count: 0, at: 0 }
}
const ghostHour = (now: number) => istHour(now) >= GHOST.from || istHour(now) < GHOST.to
export const mayMeet = (met: Met, now: number) => ghostHour(now) && met.count < met.most && now - met.at >= GHOST.restMs
/** The haunted places at this moment. `all` is for trying it out: every stretch has one. */
export function haunts(now: number, all = false): Haunt[] {
  const n = Math.floor(now / GHOST.everyMs)
  if (had?.n === n && had.all === all) return had.list
  const list: Haunt[] = []
  for (let i = 0; i < STRETCHED; i++) {
    const seed = n * 31 + i
    if (!all && dice(seed, 500) > GHOST.chance) continue
    const kind = dice(seed, 501) < 0.5 ? 'scream' : 'laugh'
    // A few tries, as there may be a tree or a bench
    for (let k = 0; k < 6; k++) {
      const [a, b] = [dice(seed, 510 + k), dice(seed, 520 + k) * 2 - 1]
      let [x, z] = [0, 0]
      if (i === STRETCHED - 1) {
        const p = GLADE[Math.floor(a * GLADE.length)]
        ;[x, z] = [p.x + b * p.half * 0.7, p.z]
      } else {
        const s = Math.min(LAST - 1, FIRST + (i + a) * GHOST.stretch)
        const j = Math.max(1, TRAIL.findIndex((p) => p.s >= s))
        const [p, q] = [TRAIL[j - 1], TRAIL[j]]
        const l = Math.hypot(q.x - p.x, q.z - p.z)
        // To the left on the way up lies the camping ground on the crest, so there it may stand further out
        const east = toTrail(q.x + 0.906 * (q.half + 3), q.z - 0.424 * (q.half + 3)).east > 2
        const off = b * q.half * 0.7 - (east && b < 0 ? 5 * -b : 0)
        ;[x, z] = [q.x - ((q.z - p.z) / l) * off, q.z + ((q.x - p.x) / l) * off]
      }
      if (!onTlang(x, z, -0.5) || THINGS.some((t) => Math.hypot(t.x - x, t.z - z) < 1.3)) continue
      list.push({ id: `${n}.${i}`, x, z, kind })
      break
    }
  }
  had = { n, all, list }
  return list
}
