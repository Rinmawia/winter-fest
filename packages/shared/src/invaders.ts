/**
 * Frost Invaders, the arcade's space shooter, alone or with a crew of up to four.
 *
 * Where every invader is follows from the wave, a seed and the time since the wave began, so nobody
 * has to send positions around: each browser works them out and they agree. Only health is shared.
 * The server keeps it for a crew; alone, the browser keeps it with the same functions.
 */
export const INV_W = 360
export const INV_H = 480
export const INV_CREW = 4
export const INV_LIVES = 3
/** Between one wave and the next. */
export const INV_GAP_MS = 2600
/** A crew member who sends nothing for this long during a run has gone. */
export const INV_SILENT_MS = 15_000
/** The most one message may take off one invader: a snow bomb and some shots. */
export const INV_HIT_MAX = 80
/** How long an invite is good for. */
export const INV_ASK_MS = 60_000

export type InvKind = 'march' | 'snake' | 'swirl' | 'rocks' | 'cross' | 'boss'
const ORDER: readonly InvKind[] = ['march', 'snake', 'swirl', 'rocks', 'cross', 'boss']
const COUNT: Record<InvKind, number> = { march: 24, snake: 18, swirl: 20, rocks: 26, cross: 20, boss: 1 }

/** One game. `at` is when the wave starts, in ms; `hp` is what each invader has left. */
export interface InvRun { seed: number; wave: number; at: number; hp: number[] }
export interface InvResult { id: string; name: string; score: number }
export interface InvCrew { host: string; members: string[]; run: InvRun | null; /** How the last run went, best first. */ last: { wave: number; list: InvResult[] } | null }
/** A crew member as the others see them: place, gun, lives, score. */
export interface InvShip { id: string; x: number; y: number; p: number; l: number; s: number }

export const invKind = (wave: number): InvKind => ORDER[(wave - 1) % ORDER.length]
/** How many times round all the kinds of wave; everything gets tougher each time. */
export const invLoop = (wave: number) => Math.floor((wave - 1) / ORDER.length)

/** A steady random number from 0 to 1 for these. */
export function invRnd(seed: number, a: number, b = 0) {
  let h = Math.imul(seed ^ Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263), 1274126177)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32
}

/** The wave's invaders at full health, more of it for a bigger crew. */
export function invHp(wave: number, crew: number): number[] {
  const kind = invKind(wave)
  const loop = invLoop(wave)
  const base = kind === 'boss' ? 130 + loop * 130 : kind === 'rocks' ? 2 + loop : 2 + loop * 3
  return Array<number>(COUNT[kind]).fill(Math.round(base * (1 + 0.6 * (Math.max(1, crew) - 1))))
}
export const invStart = (seed: number, crew: number, now: number): InvRun => ({ seed, wave: 1, at: now + INV_GAP_MS, hp: invHp(1, crew) })
export function invNext(run: InvRun, crew: number, now: number): InvRun {
  return { seed: run.seed, wave: run.wave + 1, at: now + INV_GAP_MS, hp: invHp(run.wave + 1, crew) }
}
/** Takes health off an invader. True if there was any to take. */
export function invHit(run: InvRun, i: number, d: number): boolean {
  if (!Number.isInteger(i) || !(run.hp[i] > 0) || !Number.isFinite(d) || d <= 0) return false
  run.hp[i] = Math.max(0, run.hp[i] - Math.min(INV_HIT_MAX, Math.ceil(d)))
  return true
}

const rockGap = (wave: number) => Math.max(0.3, 0.55 - invLoop(wave) * 0.06)
const rockSpeed = (seed: number, wave: number, i: number) => 95 + invLoop(wave) * 18 + invRnd(seed, wave * 100 + i, 2) * 75
/** Rocks fall past; the field is behind you once the slowest is through. */
const rocksEnd = (wave: number) => COUNT.rocks * rockGap(wave) + (INV_H + 80) / (95 + invLoop(wave) * 18)
/** Everything shot down, or every rock gone by. */
export function invCleared(run: InvRun, now: number): boolean {
  if (run.hp.every((h) => h <= 0)) return true
  return invKind(run.wave) === 'rocks' && now - run.at > rocksEnd(run.wave) * 1000
}

const TAU = Math.PI * 2
const mod = (a: number, n: number) => ((a % n) + n) % n
/** How big an invader is, as a radius. */
export const invSize = (run: InvRun, i: number) => {
  const kind = invKind(run.wave)
  return kind === 'boss' ? 46 : kind === 'rocks' ? 13 + invRnd(run.seed, run.wave * 100 + i, 3) * 11 : 16
}
/** Where invader `i` is `t` seconds into the wave, or null when it is not on the board. */
export function invSpot(run: InvRun, i: number, t: number): { x: number; y: number } | null {
  const { seed, wave } = run
  const kind = invKind(wave)
  const loop = invLoop(wave)
  if (t < 0) return null
  if (kind === 'rocks') {
    const age = t - i * rockGap(wave)
    if (age < 0) return null
    const y = -30 + age * rockSpeed(seed, wave, i)
    if (y > INV_H + 30) return null
    return { x: 20 + invRnd(seed, wave * 100 + i) * (INV_W - 40) + (invRnd(seed, wave * 100 + i, 1) - 0.5) * 44 * age, y }
  }
  if (kind === 'boss') {
    const inn = Math.min(1, t / 2)
    // Every 8 seconds it comes down at you
    const s = mod(t, 8) - 5.2
    const swoop = t > 4 && s > 0 && s < 2.6 ? Math.sin((s / 2.6) * Math.PI) * 225 : 0
    return { x: INV_W / 2 + Math.sin(t * 0.62) * 108, y: -60 + (1 - (1 - inn) ** 3) * 165 + Math.sin(t * 1.3) * 16 + swoop }
  }
  const n = COUNT[kind]
  let x: number
  let y: number
  if (kind === 'march') {
    x = 57 + (i % 6) * 49.2 + Math.sin(t * 0.7) * 32
    y = 62 + Math.floor(i / 6) * 41 + Math.sin(t * 2 + (i % 6)) * 4 + Math.min(50, t * 0.9)
  } else if (kind === 'snake') {
    const u = t * 0.62 - i * 0.3
    x = INV_W / 2 + Math.sin(u) * 142
    y = 138 + Math.sin(u * 2) * 62 + Math.cos(u * 0.4) * 16
  } else if (kind === 'swirl') {
    const out = i >= 8
    const a = out ? ((i - 8) / 12) * TAU + t * 0.55 : (i / 8) * TAU - t * 0.85
    const r = (out ? 104 : 54) + Math.sin(t * 0.9) * 8
    x = INV_W / 2 + Math.sin(t * 0.45) * 44 + Math.cos(a) * r
    y = 152 + Math.sin(a) * r
  } else {
    const row = Math.floor(i / 5)
    x = mod((i % 5) * 84 + row * 30 + (row % 2 ? -1 : 1) * t * (46 + loop * 6), 420) - 30
    y = 62 + row * 44 + Math.sin(t * 1.6 + i) * 6
  }
  // They fly in from above, one after the other
  const k = Math.max(0, Math.min(1, (t - i * 0.05) / 1.3))
  y += (1 - k) ** 2 * -(y + 40)
  // Then, in turn, one after another dives at you and flies back. 7 shares no factor with the counts, so nobody is picked twice at once
  const every = Math.max(0.9, 2.7 - wave * 0.09)
  const long = 3.2
  for (let s = Math.floor((t - 4) / every); s >= 0 && t - 4 - s * every < long; s--) {
    if ((Math.floor(invRnd(seed, wave) * n) + s * 7) % n !== i) continue
    const u = (t - 4 - s * every) / long
    y += Math.sin(u * Math.PI) ** 1.5 * (INV_H - 36 - y)
    if (kind !== 'cross') x += Math.sin(u * TAU) * 56 * (invRnd(seed, wave, s) < 0.5 ? -1 : 1)
    break
  }
  return { x, y }
}

/** Seconds between the invaders' shots. The first comes 2.5 seconds in. */
export const invShotGap = (wave: number) => (invKind(wave) === 'boss' ? Math.max(0.8, 1.5 - invLoop(wave) * 0.15) : Math.max(0.35, 1.25 - wave * 0.05))

/** What an invader leaves behind when it bursts. The same for everybody, and everybody can catch their own. */
export type InvDrop = 'snack' | 'power' | 'shield' | 'life'
export function invDrops(run: InvRun, i: number): InvDrop[] {
  const kind = invKind(run.wave)
  if (kind === 'boss') return ['life', 'power', 'snack', 'snack', 'snack', 'snack', 'snack', 'snack']
  const r = invRnd(run.seed, run.wave * 100 + i, 7)
  return r < 0.07 ? ['power'] : r < 0.09 ? ['shield'] : r < 0.55 ? ['snack'] : []
}
