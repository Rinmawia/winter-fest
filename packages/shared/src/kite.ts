/**
 * The kite (Rin, 2026-12-27): 10 coins in the Store, flown on the peak of Sakawrhmuituai Tlang. Every player's kite
 * has a shape, colors and a pattern of its own, made from their tag and how many they lost before it. So it is the
 * same on every visit and for everybody who sees it, until the string snaps: the next one looks different.
 */
import type { ItemId } from './items.ts'
import { PhoneBit, type PlayerInfo } from './protocol.ts'
import { CREST, onTlang } from './tlang.ts'

export const KITE = 'kite' satisfies ItemId
/** How high it stands over the hand, in radians, how long it takes to go up and come down, and how fast it is reeled, in metres a second. */
export const KITE_FLY = { rise: 0.6, upMs: 4500, downMs: 700, reel: 7 } as const
/** How far the string can be let out, in metres, before each kite's own share. It goes up with the one at `REEL_START`. */
export const REELS = [8, 12, 17, 23, 30, 38, 47, 57] as const
export const REEL_START = 3
/**
 * In 5 of 100 flights the string snaps (Rin, 2026-12-27), some time between `from` and `to` ms after the kite went up.
 * It is settled as it goes up, so a longer flight or string is no riskier.
 */
export const KITE_SNAP = { chance: 0.05, from: 20_000, to: 180_000 } as const
/** How long after going up the string of this flight snaps, or never. */
export const snapAfter = (roll = Math.random(), when = Math.random()) => (roll < KITE_SNAP.chance ? KITE_SNAP.from + when * (KITE_SNAP.to - KITE_SNAP.from) : Infinity)
/** Along the crest of the hill and over its camping ground: the wind only carries a kite up there. */
export const kiteOk = (x: number, z: number, slack = 0.3) => z > CREST.z0 - 2 && onTlang(x, z, slack)
export const kiteUp = (p: Pick<PlayerInfo, 'hold' | 'phone'> | undefined) => p?.hold === KITE && (p.phone & PhoneBit.kite) !== 0
/** Which of `REELS` is out. */
export const reelOf = (phone: number) => Math.floor(phone / PhoneBit.reel) % REELS.length
/** So many kites of one player look different before the first one comes round again. */
export const KITE_KINDS = 32
const kiteNoOf = (phone: number) => Math.floor(phone / PhoneBit.kiteNo) % KITE_KINDS
/** What a kite's looks are made from: whose it is, and how many they lost before it. */
export const kiteSeed = (tag: string, no: number) => (no % KITE_KINDS ? `${tag}#${no % KITE_KINDS}` : tag)
export const kiteSeedOf = (p: Pick<PlayerInfo, 'tag' | 'phone'>) => kiteSeed(p.tag, kiteNoOf(p.phone))

/** Stands for a tag without telling it: the same kites come out of it. For what is kept of the fest, see moments.ts. */
export const veiled = (tag: string) => `~${seedOf(tag).toString(36)}`
const seedOf = (tag: string) => {
  const [, from, rest] = /^~([0-9a-z]+)(.*)$/.exec(tag) ?? []
  let h = from ? parseInt(from, 36) | 0 : 2166136261
  for (const c of from ? rest : tag) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}
/** Numbers from 0 to 1, always the same ones for a seed. */
function rolls(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const KITE_SHAPES = ['diamond', 'delta', 'rokkaku', 'barn'] as const
export type KiteShape = (typeof KITE_SHAPES)[number]
/** `puan` is the zigzag of woven Mizo cloth. */
export const KITE_PATTERNS = ['quarters', 'stripes', 'chevrons', 'rays', 'rings', 'checks', 'dots', 'puan', 'scales', 'waves'] as const
export type KitePattern = (typeof KITE_PATTERNS)[number]
export const KITE_MARKS = ['none', 'star', 'sun', 'eyes', 'heart'] as const
export type KiteMark = (typeof KITE_MARKS)[number]
export interface KiteDesign {
  shape: KiteShape
  pattern: KitePattern
  mark: KiteMark
  /** Three bright colors, one nearly white and one dark, as #rrggbb. */
  colors: [string, string, string, string, string]
  /** How many times the pattern repeats, and which way it lies, in radians. */
  count: number
  turn: number
  border: boolean
  /** Bows on its tail. */
  bows: number
}
function hsl(h: number, s: number, l: number): string {
  const f = (n: number) => { const k = (n + h * 12) % 12; return Math.round((l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0') }
  return `#${f(0)}${f(8)}${f(4)}`
}
/** Which colors go together, as steps round the color wheel from the first one. */
const HARMONIES = [[0, 0.5, 0.08], [0, 0.33, 0.67], [0, 0.08, 0.16], [0, 0.42, 0.58], [0, 0.25, 0.5]]
/** `seed` is from kiteSeed. */
export function kiteDesign(seed: string): KiteDesign {
  const r = rolls(seedOf(seed))
  const pick = <T>(all: readonly T[]) => all[Math.floor(r() * all.length)]
  const h = r()
  const [a, b, c] = pick(HARMONIES).map((d, i) => hsl((h + d) % 1, 0.78 + r() * 0.2, [0.52, 0.56, 0.62][i] + r() * 0.06))
  return {
    colors: [a, b, c, hsl(h, 0.6, 0.94), hsl((h + 0.55) % 1, 0.5, 0.16)],
    shape: pick(KITE_SHAPES), pattern: pick(KITE_PATTERNS), mark: r() < 0.4 ? 'none' : pick(KITE_MARKS),
    count: 3 + Math.floor(r() * 4), turn: pick([0, 0.25, 0.5, 0.75]) * Math.PI, border: r() < 0.6, bows: 5 + Math.floor(r() * 5),
  }
}

export interface KitePlace { x: number; y: number; z: number; /** Leaning to a side, in radians. */ roll: number }
const ways = new Map<string, { s: number; side: number; share: number }>()
/**
 * Where a kite is from the hand that holds it. The wind blows out of the west, so it stands in the east. `now` is the
 * server's clock, so that everybody sees it at the same place; `reel` is the string in metres, and `out` how far the
 * kite has gone up on it, 0 to 1.
 */
export function kiteAt(tag: string, now: number, reel: number = REELS[REEL_START], out = 1): KitePlace {
  let w = ways.get(tag)
  if (!w) {
    const r = rolls(seedOf(tag) ^ 0x5bd1e995)
    ways.set(tag, (w = { s: r() * 100, side: (r() - 0.5) * 0.7, share: 0.88 + r() * 0.3 }))
  }
  // Within a day, or a sine of so large a number would go in steps
  const t = (now % 86_400_000) / 1000 + w.s
  const side = w.side + 0.16 * Math.sin(t * 0.31) + 0.07 * Math.sin(t * 0.83 + 1)
  // Low over the ground at first, then it climbs
  const rise = KITE_FLY.rise * (0.35 + 0.65 * out) + 0.07 * Math.sin(t * 0.47 + 2) + 0.025 * Math.sin(t * 1.3)
  const line = 1 + (reel * w.share - 1) * out
  return {
    x: line * Math.cos(rise) * Math.cos(side), y: line * Math.sin(rise), z: line * Math.cos(rise) * Math.sin(side),
    roll: 0.2 * Math.cos(t * 0.31) + 0.14 * Math.cos(t * 0.83 + 1) + 0.05 * Math.sin(t * 2.1),
  }
}
