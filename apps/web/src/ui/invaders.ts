import { INV_CREW, INV_H as H, INV_LIVES, INV_W as W, type InvDrop, type InvRun, type InvShip, invCleared, invDrops, invHit, invHp, invKind, invLoop, invNext, invRnd, invShotGap, invSize, invSpot, invStart } from '@winter-fest/shared'
import type { Blip } from '../lib/audio.ts'
import { fx, rnd } from './games.ts'

/** What the player is doing. `x`/`y` is the pointer on the board, null while the keys steer. */
export interface InvPad { x: number | null; y: number | null; touch: boolean; left: boolean; right: boolean; up: boolean; down: boolean; bomb: boolean }
/** What a crew member tells the others, ten times a second. */
export interface InvSent { w: number; x: number; y: number; p: number; l: number; s: number; h?: [number, number][] }
interface Mate extends InvShip { tx: number; ty: number; fire: number }
interface Bolt { x: number; y: number; vx: number; mine: boolean }
interface Ball { x: number; y: number; vx: number; vy: number; ice: boolean }
interface Item { x: number; y: number; vy: number; vx: number; kind: InvDrop }

/** Each place in a crew has its own color. */
export const CREW_COLORS = ['#ff5d5d', '#5fd3ff', '#ffd166', '#b58cff'] as const
const FUR = ['#8fd6ff', '#ff9fd0', '#a6f0b8', '#ffc27a']
const POWER_MAX = 8
export const SNACKS_FOR_BOMB = 20
const FIRE_S = 0.2
const TOP_SPEED = 900
const WAVE_NAME = { march: 'They come in rows', snake: 'The snow snake', swirl: 'The snow globe', rocks: 'Ice field: dodge or blast', cross: 'Crossing lanes', boss: 'The Great Yeti' } as const

/** Drawn once at double size and stamped from then on. */
const stamps = new Map<string, HTMLCanvasElement>()
function stamp(key: string, r: number, paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  let c = stamps.get(key)
  if (!c) {
    c = document.createElement('canvas')
    c.width = c.height = r * 4
    const g = c.getContext('2d')!
    g.scale(2, 2)
    g.translate(r, r)
    paint(g)
    stamps.set(key, c)
  }
  return c
}
const put = (g: CanvasRenderingContext2D, c: HTMLCanvasElement, x: number, y: number, k = 1) => { const s = (c.width / 2) * k; g.drawImage(c, x - s / 2, y - s / 2, s, s) }
const blob = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry = rx, a = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill() }

/** A ball of fur with little horns, stubby wings and a scarf. */
function furry(g: CanvasRenderingContext2D, r: number, fur: string, flap: boolean, boss = false) {
  g.fillStyle = '#ffffffd0'
  for (const s of [-1, 1]) blob(g, s * r * 1.12, flap ? -r * 0.35 : r * 0.25, r * 0.55, r * 0.26, s * (flap ? -0.6 : 0.5))
  g.fillStyle = '#e8d9b0'
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * r * 0.35, -r * 0.75); g.quadraticCurveTo(s * r * 0.95, -r * 0.95, s * r * 0.85, -r * 1.45); g.quadraticCurveTo(s * r * 0.45, -r * 1.25, s * r * 0.1, -r * 0.85); g.fill() }
  g.fillStyle = fur
  g.beginPath()
  const n = 18
  for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2; const k = i % 2 ? r : r * 0.88; g.lineTo(Math.cos(a) * k, Math.sin(a) * k) }
  g.fill()
  g.fillStyle = '#ffffff55'
  blob(g, -r * 0.3, -r * 0.45, r * 0.35, r * 0.2, -0.5)
  g.fillStyle = '#f7fbff'
  blob(g, 0, -r * 0.02, r * 0.62, r * 0.46)
  g.fillStyle = '#1b2233'
  for (const s of [-1, 1]) blob(g, s * r * 0.26, -r * 0.08, r * 0.12, r * 0.15)
  g.fillStyle = '#fff'
  for (const s of [-1, 1]) blob(g, s * r * 0.26 + r * 0.04, -r * 0.13, r * 0.04)
  g.strokeStyle = '#1b2233'
  g.lineWidth = r * 0.08
  if (boss) {
    // Cross eyebrows and two teeth
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * r * 0.44, -r * 0.36); g.lineTo(s * r * 0.12, -r * 0.22); g.stroke() }
    g.fillStyle = '#1b2233'; blob(g, 0, r * 0.24, r * 0.26, r * 0.13)
    g.fillStyle = '#fff'
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * r * 0.18, r * 0.13); g.lineTo(s * r * 0.06, r * 0.13); g.lineTo(s * r * 0.12, r * 0.28); g.fill() }
  } else { g.beginPath(); g.arc(0, r * 0.1, r * 0.16, 0.2, Math.PI - 0.2); g.stroke() }
  g.fillStyle = '#e5383b'
  g.beginPath(); g.ellipse(0, r * 0.66, r * 0.68, r * 0.17, 0, 0, 7); g.fill()
  g.fillRect(r * 0.22, r * 0.66, r * 0.24, r * 0.5)
}
/** A sleigh with a rocket under it, seen from above. */
function sleigh(g: CanvasRenderingContext2D, c: string) {
  g.fillStyle = '#c9d6e4'
  for (const s of [-1, 1]) { g.beginPath(); g.roundRect(s * 14 - 2, -10, 4, 26, 2); g.fill() }
  g.fillStyle = c
  g.beginPath(); g.moveTo(0, -20); g.quadraticCurveTo(11, -10, 11, 6); g.lineTo(18, 15); g.lineTo(-18, 15); g.lineTo(-11, 6); g.quadraticCurveTo(-11, -10, 0, -20); g.fill()
  g.fillStyle = '#ffffff44'
  g.beginPath(); g.moveTo(-2, -16); g.quadraticCurveTo(-8, -8, -8, 6); g.lineTo(-4, 6); g.fill()
  g.fillStyle = '#10243a'; blob(g, 0, -3, 5.5, 7.5)
  g.fillStyle = '#9fe4ff'; blob(g, -1.5, -5.5, 2.2, 3.4)
  g.fillStyle = '#fff6e0'; g.fillRect(-13, 10, 26, 4)
}
const invader = (i: number, flap: boolean) => stamp(`f${i % 4}${flap}`, 30, (g) => furry(g, 16, FUR[i % 4], flap))
const yeti = (flap: boolean) => stamp(`boss${flap}`, 84, (g) => furry(g, 46, '#dfeaf7', flap, true))
const ship = (n: number) => stamp(`ship${n}`, 24, (g) => sleigh(g, CREW_COLORS[n % INV_CREW]))
const rock = (n: number) => stamp(`rock${n}`, 30, (g) => {
  g.fillStyle = '#7fb0d6'
  g.beginPath()
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const k = 20 + invRnd(n, i) * 9; g.lineTo(Math.cos(a) * k, Math.sin(a) * k) }
  g.fill()
  g.fillStyle = '#c4e4fa'; g.beginPath(); g.moveTo(-14, -8); g.lineTo(2, -18); g.lineTo(9, -4); g.lineTo(-5, 5); g.fill()
  g.fillStyle = '#5a8db5'; blob(g, 8, 10, 5, 3.5); blob(g, -8, 13, 3, 2)
})
const item = (kind: InvDrop) => stamp(kind, 16, (g) => {
  if (kind === 'snack') {
    // A momo
    g.fillStyle = '#fff3dd'; g.beginPath(); g.moveTo(-10, 5); g.quadraticCurveTo(-10, -6, 0, -9); g.quadraticCurveTo(10, -6, 10, 5); g.quadraticCurveTo(0, 9, -10, 5); g.fill()
    g.strokeStyle = '#d9b98a'; g.lineWidth = 1.2
    for (const s of [-6, -2, 2, 6]) { g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(s * 0.8, -4, s, 2); g.stroke() }
    return
  }
  g.fillStyle = kind === 'power' ? '#2fb58a' : kind === 'shield' ? '#3a86ff' : '#ff5d8f'
  g.beginPath(); g.roundRect(-12, -12, 24, 24, 7); g.fill()
  g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke()
  g.fillStyle = '#fff'
  if (kind === 'power') { g.beginPath(); g.moveTo(2, -9); g.lineTo(-6, 2); g.lineTo(-1, 2); g.lineTo(-2, 9); g.lineTo(6, -2); g.lineTo(1, -2); g.fill() }
  else if (kind === 'shield') { g.beginPath(); g.moveTo(0, -8); g.lineTo(7, -5); g.quadraticCurveTo(7, 5, 0, 9); g.quadraticCurveTo(-7, 5, -7, -5); g.fill() }
  else { g.beginPath(); g.moveTo(0, 7); g.bezierCurveTo(-13, -2, -5, -10, 0, -4); g.bezierCurveTo(5, -10, 13, -2, 0, 7); g.fill() }
})
let sky: HTMLCanvasElement | null = null
function backdrop() {
  if (sky) return sky
  sky = document.createElement('canvas')
  sky.width = W; sky.height = H
  const g = sky.getContext('2d')!
  const a = g.createLinearGradient(0, 0, 0, H)
  a.addColorStop(0, '#080b1f'); a.addColorStop(0.65, '#131a3c'); a.addColorStop(1, '#22365c')
  g.fillStyle = a; g.fillRect(0, 0, W, H)
  for (const [x, y, c] of [[80, 120, '#2fb58a'], [290, 200, '#6b4bd6'], [150, 330, '#2a6fb5']] as const) {
    const r = g.createRadialGradient(x, y, 0, x, y, 170)
    r.addColorStop(0, `${c}40`); r.addColorStop(1, `${c}00`)
    g.fillStyle = r; g.fillRect(0, 0, W, H)
  }
  return sky
}

export interface Invaders {
  score: number; lives: number; bombs: number; power: number; snacks: number; wave: number
  /** Out of lives. In a crew you are back with the next wave. */
  out: boolean
  sound: Blip | null
  /** One frame. False when a solo game is over. */
  step(dt: number, p: InvPad): boolean
  draw(g: CanvasRenderingContext2D): void
  /** For a crew: the run as the server has it, news of the others, and what to send. */
  setRun(run: InvRun): void
  news(m: { w: number; ships: InvShip[]; hp?: [number, number][]; all?: number[] }): void
  take(): InvSent
}

/**
 * A game of Frost Invaders. Alone it keeps its own clock and moves to the next wave by itself. In a
 * crew, `crew` gives the server's clock and who is who, and the waves come in with setRun.
 */
export function invaders(crew?: { me: string; now(): number; place(id: string): number; name(id: string): string }): Invaders {
  const f = fx()
  let clock = 0
  const now = () => (crew ? crew.now() : clock)
  let run: InvRun | null = crew ? null : invStart(Math.floor(Math.random() * 2 ** 31), 1, 0)
  let x = W / 2
  let y = H - 60
  let shield = 2.5
  let fire = 0
  let flash = 0
  let shake = 0
  let anim = 0
  let volley = 0
  /** A solo game opens its first wave on the first frame; a crew's comes with setRun. */
  let begun = crew !== undefined
  /** The next of the invaders' shots, counted from the wave's start. */
  let slot = 0
  let banner: { text: string; sub: string; t: number } | null = null
  let spots: ({ x: number; y: number } | null)[] = []
  const hurt: number[] = []
  /** Full counts in a row where the server still has one that is gone here. */
  const doubt: number[] = []
  const bolts: Bolt[] = []
  const balls: Ball[] = []
  const items: Item[] = []
  const mates = new Map<string, Mate>()
  const hits = new Map<number, number>()
  const stars = Array.from({ length: 46 }, () => ({ x: rnd(0, W), y: rnd(0, H), z: rnd(0.3, 1.3) }))

  function begin() {
    slot = 0
    hurt.length = doubt.length = 0
    hits.clear()
    balls.length = 0
    spots = []
    const kind = invKind(run!.wave)
    banner = { text: kind === 'boss' ? 'Watch out!' : `Wave ${run!.wave}`, sub: WAVE_NAME[kind], t: 0 }
    game.wave = run!.wave
    if (game.out && crew) {
      game.out = false
      game.lives = 1
      shield = 4
      x = W / 2; y = H - 60
    }
  }
  /** An invader bursts, whoever got it. */
  function burst(i: number, at: { x: number; y: number }, mine: boolean) {
    const kind = invKind(run!.wave)
    const boss = kind === 'boss'
    const pts = boss ? 250 : kind === 'rocks' ? 5 : 10
    f.burst(at.x, at.y, kind === 'rocks' ? ['#c4e4fa', '#7fb0d6'] : [FUR[i % 4], '#fff'], boss ? 60 : 10)
    if (mine) { game.score += pts; if (boss) f.say(at.x, at.y, `+${pts}`, '#ffd166') }
    for (const k of invDrops(run!, i)) items.push({ x: at.x + (boss ? rnd(-50, 50) : 0), y: at.y + (boss ? rnd(-20, 20) : 0), vy: rnd(-90, -40), vx: rnd(-24, 24), kind: k })
    if (boss) { balls.length = 0; shake = 1; game.sound = 'tada' } else game.sound ??= 'splat'
  }
  /** My damage. It counts here at once; the server hears of it with the next message. */
  function strike(i: number, d: number) {
    const at = spots[i]
    if (!at || !invHit(run!, i, d)) return
    if (crew) hits.set(i, (hits.get(i) ?? 0) + d)
    hurt[i] = 0.1
    if (run!.hp[i] <= 0) burst(i, at, true)
  }
  function lose() {
    if (shield > 0 || game.out) return
    game.lives--
    game.power = Math.max(1, game.power - 2)
    shake = 1
    game.sound = 'bad'
    f.burst(x, y, ['#ffd166', '#ff5d5d', '#fff'], 40)
    if (game.lives <= 0) { game.lives = 0; game.out = true; return }
    shield = 2.6
  }
  function bomb() {
    if (!game.bombs || game.out || !run) return
    game.bombs--
    flash = 1; shake = 1
    game.sound = 'bonk'
    for (const b of balls) f.burst(b.x, b.y, ['#fff'], 2)
    balls.length = 0
    spots.forEach((s, i) => { if (s && s.y > -10) strike(i, invKind(run!.wave) === 'boss' ? 40 : 12) })
  }
  /** Where a gun of this power fires: offsets and slants. */
  const guns = (p: number) => Array.from({ length: Math.min(p, 6) }, (_, k) => k - (Math.min(p, 6) - 1) / 2)
  function shoot(sx: number, sy: number, p: number, mine: boolean) {
    for (const k of guns(p)) bolts.push({ x: sx + k * 8, y: sy - 18 + Math.abs(k) * 3, vx: k * 22, mine })
  }

  const game: Invaders = {
    score: 0, lives: INV_LIVES, bombs: 1, power: 1, snacks: 0, wave: 1, out: false, sound: null,
    setRun(next) {
      // The same wave again, because someone came or went: the health here is as good or newer
      if (run?.at === next.at) return
      if (run && next.wave > run.wave && !game.out) game.score += 50
      run = { ...next, hp: [...next.hp] }
      begin()
    },
    news(m) {
      const seen = new Set<string>()
      for (const s of m.ships) {
        if (s.id === crew?.me) continue
        seen.add(s.id)
        const old = mates.get(s.id)
        if (old && old.l > 0 && s.l < old.l) f.burst(old.x, old.y, ['#ffd166', '#fff'], 24)
        mates.set(s.id, old ? Object.assign(old, { tx: s.x, ty: s.y, p: s.p, l: s.l, s: s.s }) : { ...s, tx: s.x, ty: s.y, fire: 0 })
      }
      for (const id of mates.keys()) if (!seen.has(id)) mates.delete(id)
      if (!run || m.w !== run.wave) return
      const set = (i: number, left: number) => {
        if (left >= run!.hp[i]) return
        const alive = run!.hp[i] > 0
        run!.hp[i] = left
        hurt[i] = 0.1
        const at = spots[i]
        if (alive && left <= 0 && at) burst(i, at, false)
      }
      for (const [i, left] of m.hp ?? []) set(i, left)
      m.all?.forEach((left, i) => {
        set(i, left)
        // A hit that never arrived: after a while the server is right, and it comes back
        doubt[i] = left > run!.hp[i] ? (doubt[i] ?? 0) + 1 : 0
        if (doubt[i] >= 2) { run!.hp[i] = left; doubt[i] = 0 }
      })
    },
    take() {
      const m: InvSent = { w: run?.wave ?? 0, x: Math.round(x), y: Math.round(y), p: game.power, l: game.lives, s: game.score }
      if (hits.size) { m.h = [...hits]; hits.clear() }
      return m
    },
    step(dt, p) {
      clock += dt * 1000
      anim += dt
      f.step(dt)
      shake = Math.max(0, shake - dt * 3)
      flash = Math.max(0, flash - dt * 2.5)
      shield = Math.max(0, shield - dt)
      if (banner && (banner.t += dt) > 2.4) banner = null
      for (const s of stars) { s.y += s.z * 46 * dt; if (s.y > H) { s.y = 0; s.x = rnd(0, W) } }
      if (!run) return true
      if (!begun) { begun = true; begin() }
      const t = (now() - run.at) / 1000
      spots = run.hp.map((h, i) => (h > 0 ? invSpot(run!, i, t) : null))

      // My ship
      if (!game.out) {
        const kx = (p.right ? 1 : 0) - (p.left ? 1 : 0)
        const ky = (p.down ? 1 : 0) - (p.up ? 1 : 0)
        const slant = kx && ky ? 0.72 : 1
        x += kx * 300 * slant * dt
        y += ky * 260 * slant * dt
        if (p.x !== null && p.y !== null) {
          // Under a finger you could not see it, so it flies a little ahead
          const dx = p.x - x
          const dy = p.y - (p.touch ? 48 : 0) - y
          const far = Math.hypot(dx, dy)
          const k = far > TOP_SPEED * dt ? (TOP_SPEED * dt) / far : 1
          x += dx * k; y += dy * k
        }
        x = Math.max(16, Math.min(W - 16, x))
        y = Math.max(H * 0.35, Math.min(H - 24, y))
        if (p.bomb) bomb()
        if ((fire -= dt) <= 0) { fire = FIRE_S; if (t > -0.5) { shoot(x, y, game.power, true); if (++volley % 2) game.sound ??= 'hush' } }
      }
      p.bomb = false
      for (const m of mates.values()) {
        const k = Math.min(1, dt * 12)
        m.x += (m.tx - m.x) * k; m.y += (m.ty - m.y) * k
        if (m.l > 0 && t > -0.5 && (m.fire -= dt) <= 0) { m.fire = FIRE_S; shoot(m.x, m.y, m.p, false) }
      }

      // Bolts against invaders. The others' bolts only look the part: their browsers count those hits
      for (let b = bolts.length - 1; b >= 0; b--) {
        const s = bolts[b]
        s.y -= 520 * dt; s.x += s.vx * dt
        let gone = s.y < -10 || s.x < -10 || s.x > W + 10
        for (let i = 0; !gone && i < spots.length; i++) {
          const e = spots[i]
          if (!e || run.hp[i] <= 0) continue
          const r = invSize(run, i) + 4
          if ((e.x - s.x) ** 2 + (e.y - s.y) ** 2 > r * r) continue
          gone = true
          // Past six barrels, every bolt hits harder
          if (s.mine) strike(i, game.power > 6 ? game.power - 5 : 1)
        }
        if (gone) bolts.splice(b, 1)
      }

      // The invaders' shots come at set moments, so a crew sees much the same ones
      const kind = invKind(run.wave)
      const gap = invShotGap(run.wave)
      while (kind !== 'rocks' && t >= 2.5 + slot * gap) {
        const k = slot++
        // Back from a hidden tab: what was missed stays missed
        if (t - (2.5 + k * gap) > 0.5) continue
        const from = spots.flatMap((s, i) => (s && run!.hp[i] > 0 && s.y > 0 && s.y < H * 0.6 ? [s] : []))
        if (!from.length) continue
        const v = 125 + run.wave * 5
        if (kind === 'boss') {
          const e = from[0]
          const ring = k % 3 === 2
          const n = ring ? 12 + invLoop(run.wave) * 2 : 5
          const aim = Math.atan2(H - 60 - e.y, W * invRnd(run.seed, run.wave, k) - e.x)
          for (let j = 0; j < n; j++) { const a = ring ? (j / n) * Math.PI * 2 + k : aim + (j - 2) * 0.24; balls.push({ x: e.x, y: e.y + 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ice: ring }) }
        } else {
          const e = from[Math.floor(invRnd(run.seed, run.wave * 1000 + k, 5) * from.length)]
          balls.push({ x: e.x, y: e.y + 12, vx: 0, vy: v + invRnd(run.seed, k, 6) * 40, ice: false })
        }
      }
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i]
        b.x += b.vx * dt; b.y += b.vy * dt
        if (!game.out && Math.hypot(b.x - x, b.y - y) < 15) { balls.splice(i, 1); f.burst(b.x, b.y, ['#fff'], 6); lose() }
        else if (b.y > H + 10 || b.y < -20 || b.x < -10 || b.x > W + 10) balls.splice(i, 1)
      }
      if (!game.out) spots.forEach((e, i) => {
        if (!e || run!.hp[i] <= 0 || shield > 0 || Math.hypot(e.x - x, e.y - y) > invSize(run!, i) + 10) return
        lose()
        strike(i, 10)
      })

      for (let i = items.length - 1; i >= 0; i--) {
        const d = items[i]
        d.vy = Math.min(105, d.vy + 260 * dt)
        d.y += d.vy * dt
        d.x = Math.max(10, Math.min(W - 10, d.x + d.vx * dt))
        if (!game.out && Math.hypot(d.x - x, d.y - y) < 28) {
          items.splice(i, 1)
          if (d.kind === 'snack') {
            game.score += 5
            game.sound = 'tap'
            if (++game.snacks >= SNACKS_FOR_BOMB) { game.snacks = 0; game.bombs++; f.say(x, y - 26, 'Snow bomb!', '#9fe4ff'); game.sound = 'good' }
          } else {
            game.sound = 'good'
            if (d.kind === 'power') { f.say(x, y - 26, game.power < POWER_MAX ? 'Power up' : '+25', '#5ff0b0'); if (game.power < POWER_MAX) game.power++; else game.score += 25 }
            else if (d.kind === 'shield') { shield = Math.max(shield, 8); f.say(x, y - 26, 'Shield', '#8fb8ff') }
            else { game.lives = Math.min(5, game.lives + 1); f.say(x, y - 26, 'Extra life', '#ff8fb8') }
          }
        } else if (d.y > H + 16) items.splice(i, 1)
      }
      for (let i = 0; i < hurt.length; i++) if (hurt[i] > 0) hurt[i] -= dt

      if (crew) return true
      if (game.out) return false
      if (invCleared(run, clock)) { game.score += 50; run = invNext(run, 1, clock); begin() }
      return true
    },
    draw(g) {
      g.save()
      if (shake) g.translate(rnd(-4, 4) * shake, rnd(-4, 4) * shake)
      g.drawImage(backdrop(), -6, -6, W + 12, H + 12)
      g.fillStyle = '#fff'
      for (const s of stars) { g.globalAlpha = 0.25 + s.z * 0.45; g.fillRect(s.x, s.y, s.z * 1.8, s.z * 1.8) }
      g.globalAlpha = 1
      const kind = run ? invKind(run.wave) : 'march'
      for (const d of items) put(g, item(d.kind), d.x, d.y, d.kind === 'snack' ? 1 : 1 + Math.sin(anim * 6) * 0.06)
      for (const b of bolts) {
        g.globalAlpha = b.mine ? 1 : 0.4
        g.fillStyle = '#5ff0b0'; g.fillRect(b.x - 2, b.y - 7, 4, 14)
        g.fillStyle = '#eafff6'; g.fillRect(b.x - 1, b.y - 7, 2, 10)
      }
      g.globalAlpha = 1
      if (run) spots.forEach((e, i) => {
        if (!e || run!.hp[i] <= 0) return
        const flap = Math.floor(anim * 6 + i) % 2 === 0
        const k = hurt[i] > 0 ? 1.12 : 1
        if (kind === 'rocks') { g.save(); g.translate(e.x, e.y); g.rotate(anim * (invRnd(run!.seed, i, 9) - 0.5) * 3); put(g, rock(i % 5), 0, 0, (invSize(run!, i) / 24) * k); g.restore() }
        else if (kind === 'boss') {
          put(g, yeti(flap), e.x, e.y, k)
          const full = invHp(run!.wave, crew ? mates.size + 1 : 1)[0]
          g.fillStyle = '#00000066'; g.fillRect(60, 34, W - 120, 8)
          g.fillStyle = '#ff5d5d'; g.fillRect(60, 34, (W - 120) * Math.min(1, run!.hp[0] / full), 8)
        } else put(g, invader(Math.floor(i / (kind === 'march' ? 6 : 5)) + run!.wave, flap), e.x, e.y, k)
      })
      for (const b of balls) {
        g.fillStyle = b.ice ? '#9fe4ff' : '#fff'
        blob(g, b.x, b.y, 6)
        g.strokeStyle = '#ff7aa8'; g.lineWidth = 1.5; g.stroke()
      }
      for (const m of mates.values()) {
        if (m.l <= 0) continue
        put(g, ship(crew!.place(m.id)), m.x, m.y)
        g.fillStyle = '#ffffffcc'; g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'center'
        g.fillText(crew!.name(m.id), m.x, m.y + 28, 90)
      }
      if (!game.out) {
        g.fillStyle = '#ffb84d'; blob(g, x, y + 19 + Math.sin(anim * 40) * 2, 4, 8)
        // It blinks while nothing can hurt it, faster near the end
        if (shield > 0) { g.strokeStyle = `rgba(143,216,255,${0.45 + 0.35 * Math.sin(anim * (shield < 1.2 ? 26 : 9))})`; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 25, 0, 7); g.stroke() }
        put(g, ship(crew ? crew.place(crew.me) : 0), x, y)
      }
      f.draw(g)
      if (flash) { g.fillStyle = `rgba(235,248,255,${flash * 0.8})`; g.fillRect(-10, -10, W + 20, H + 20) }
      // Lives, gun, and the way to the next bomb
      g.textAlign = 'left'; g.font = '16px system-ui, sans-serif'; g.fillStyle = '#ff5d8f'
      g.fillText('♥'.repeat(game.lives), 10, 22)
      g.textAlign = 'right'; g.font = '700 13px system-ui, sans-serif'; g.fillStyle = '#fff'
      g.fillText(`Wave ${game.wave}`, W - 10, 21)
      g.textAlign = 'left'
      for (let i = 0; i < POWER_MAX; i++) { g.fillStyle = i < game.power ? '#5ff0b0' : '#ffffff26'; g.fillRect(10 + i * 8, H - 12, 6, 5) }
      if (banner) {
        g.globalAlpha = Math.min(1, banner.t * 5, (2.4 - banner.t) * 3)
        g.textAlign = 'center'; g.fillStyle = '#fff'; g.strokeStyle = '#0b1029'; g.lineWidth = 5
        g.font = '900 34px system-ui, sans-serif'; g.strokeText(banner.text, W / 2, H * 0.44); g.fillText(banner.text, W / 2, H * 0.44)
        g.font = '700 16px system-ui, sans-serif'; g.strokeText(banner.sub, W / 2, H * 0.44 + 26); g.fillStyle = '#ffd166'; g.fillText(banner.sub, W / 2, H * 0.44 + 26)
        g.globalAlpha = 1
      }
      if (game.out && crew) {
        g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '800 20px system-ui, sans-serif'
        g.fillText('You are out', W / 2, H * 0.62)
        g.font = '600 14px system-ui, sans-serif'; g.fillText('You fly again when this wave is cleared', W / 2, H * 0.62 + 22)
      }
      g.restore()
    },
  }
  return game
}
