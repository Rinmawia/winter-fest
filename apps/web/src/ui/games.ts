import type { GameId } from '@winter-fest/shared'

/** Three tiny canvas games on a 360 x 480 board. Pointer, arrows and space all work. */
export const GW = 360
export const GH = 480
export interface Pad { x: number | null; left: boolean; right: boolean; tap: boolean }
export interface Game { score: number; sound: 'good' | 'bad' | 'tap' | null; step(dt: number, p: Pad): boolean; draw(g: CanvasRenderingContext2D): void }

const bg = (g: CanvasRenderingContext2D, c: string) => { g.fillStyle = c; g.fillRect(0, 0, GW, GH) }
const steer = (x: number, p: Pad, dt: number, speed: number) => {
  if (p.x !== null) x += Math.max(-speed * 1.6 * dt, Math.min(speed * 1.6 * dt, p.x - x))
  return Math.max(24, Math.min(GW - 24, x + ((p.right ? 1 : 0) - (p.left ? 1 : 0)) * speed * dt))
}

function gifts(): Game {
  let x = GW / 2
  let t = 0
  let next = 0.5
  let lives = 3
  const drops: { x: number; y: number; v: number; coal: boolean; c: string }[] = []
  const C = ['#e5383b', '#38a3ff', '#5ff0b0', '#ffd166']
  const game: Game = {
    score: 0, sound: null,
    step(dt, p) {
      t += dt
      x = steer(x, p, dt, 420)
      if ((next -= dt) < 0) {
        next = Math.max(0.3, 0.85 - t * 0.011)
        drops.push({ x: 24 + Math.random() * (GW - 48), y: -20, v: 130 + t * 4 + Math.random() * 50, coal: Math.random() < Math.min(0.4, 0.15 + t * 0.005), c: C[Math.floor(Math.random() * 4)] })
      }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i]
        d.y += d.v * dt
        if (d.y > GH - 66 && d.y < GH - 24 && Math.abs(d.x - x) < 40) {
          drops.splice(i, 1)
          if (d.coal) { lives--; game.sound = 'bad' } else { game.score++; game.sound = 'good' }
        } else if (d.y > GH + 20) {
          drops.splice(i, 1)
          if (!d.coal) { lives--; game.sound = 'bad' }
        }
      }
      return lives > 0
    },
    draw(g) {
      bg(g, '#10243a')
      g.fillStyle = '#eef4f7'
      g.fillRect(0, GH - 18, GW, 18)
      for (const d of drops) {
        g.fillStyle = d.coal ? '#05090e' : d.c
        g.fillRect(d.x - 14, d.y - 14, 28, 28)
        if (d.coal) { g.strokeStyle = '#5a6b7d'; g.lineWidth = 2; g.strokeRect(d.x - 14, d.y - 14, 28, 28) }
        else { g.fillStyle = '#fff'; g.fillRect(d.x - 3, d.y - 14, 6, 28); g.fillRect(d.x - 14, d.y - 3, 28, 6) }
      }
      g.fillStyle = '#c2272f'
      g.fillRect(x - 34, GH - 52, 68, 34)
      g.fillStyle = '#ffd166'
      g.fillRect(x - 38, GH - 56, 76, 8)
      for (let i = 0; i < lives; i++) { g.fillStyle = '#e5383b'; g.fillRect(GW - 26 - i * 22, 12, 14, 14) }
    },
  }
  return game
}

function sled(): Game {
  let x = GW / 2
  let t = 0
  let next = 0.6
  const rocks: { x: number; y: number; w: number }[] = []
  const game: Game = {
    score: 0, sound: null,
    step(dt, p) {
      t += dt
      x = steer(x, p, dt, 330)
      const v = 210 + t * 8
      if ((next -= dt) < 0) {
        next = Math.max(0.24, 0.62 - t * 0.009)
        rocks.push({ x: Math.random() * GW, y: GH + 30, w: 16 + Math.random() * 12 })
      }
      for (const r of rocks) r.y -= v * dt
      while (rocks[0]?.y < -40) rocks.shift()
      const before = Math.floor(game.score / 50)
      game.score = Math.floor(t * 10)
      if (Math.floor(game.score / 50) > before) game.sound = 'good'
      if (rocks.some((r) => Math.abs(r.x - x) < r.w * 0.6 + 9 && Math.abs(r.y - 96) < 24)) { game.sound = 'bad'; return false }
      return true
    },
    draw(g) {
      bg(g, '#dbe8f5')
      g.fillStyle = '#c3d5e8'
      for (let i = 0; i < 7; i++) g.fillRect(((i * 97) % GW), ((i * 140 - t * 260) % (GH + 60) + GH + 60) % (GH + 60) - 30, 4, 34)
      for (const r of rocks) {
        g.fillStyle = '#1f6b50'
        g.beginPath(); g.moveTo(r.x, r.y - 30); g.lineTo(r.x + r.w, r.y + 14); g.lineTo(r.x - r.w, r.y + 14); g.fill()
        g.fillStyle = '#4a2c1a'
        g.fillRect(r.x - 4, r.y + 14, 8, 9)
      }
      g.fillStyle = '#8a5535'
      g.fillRect(x - 13, 78, 4, 42); g.fillRect(x + 9, 78, 4, 42)
      g.fillStyle = '#e5383b'
      g.fillRect(x - 11, 82, 22, 28)
      g.fillStyle = '#dda374'
      g.fillRect(x - 7, 88, 14, 14)
    },
  }
  return game
}

function stack(): Game {
  const H = 30
  const blocks: { x: number; w: number }[] = [{ x: GW / 2 - 80, w: 160 }]
  let cur = { x: 0, w: 160 }
  let dir = 1
  let camY = 0
  let flash = 0
  const game: Game = {
    score: 0, sound: null,
    step(dt, p) {
      flash = Math.max(0, flash - dt * 3)
      cur.x += dir * (150 + blocks.length * 9) * dt
      if (cur.x < -20) { cur.x = -20; dir = 1 }
      if (cur.x + cur.w > GW + 20) { cur.x = GW + 20 - cur.w; dir = -1 }
      if (p.tap) {
        const top = blocks[blocks.length - 1]
        const perfect = Math.abs(cur.x - top.x) < 5
        const x0 = perfect ? top.x : Math.max(cur.x, top.x)
        const x1 = perfect ? top.x + top.w : Math.min(cur.x + cur.w, top.x + top.w)
        if (x1 - x0 < 4) { game.sound = 'bad'; return false }
        blocks.push({ x: x0, w: x1 - x0 })
        game.score += perfect ? 3 : 1
        game.sound = perfect ? 'good' : 'tap'
        if (perfect) flash = 1
        cur = { x: dir > 0 ? -20 : GW + 20 - (x1 - x0), w: x1 - x0 }
      }
      camY += (Math.max(0, (blocks.length - 7) * H) - camY) * Math.min(1, dt * 6)
      return true
    },
    draw(g) {
      bg(g, '#1b2b4a')
      const y = (i: number) => GH - 40 - i * H + camY
      blocks.forEach((b, i) => { g.fillStyle = i % 2 ? '#eef4f7' : '#b9d6ee'; g.fillRect(b.x, y(i), b.w, H - 2) })
      const t = blocks[blocks.length - 1]
      if (flash) { g.fillStyle = `rgba(255,209,102,${flash})`; g.fillRect(t.x - 4, y(blocks.length - 1) - 4, t.w + 8, H + 6) }
      g.fillStyle = '#5ff0b0'
      g.fillRect(cur.x, y(blocks.length), cur.w, H - 2)
    },
  }
  return game
}

export const MAKE: Record<GameId, () => Game> = { gifts, sled, stack }
export const HOWTO: Record<GameId, string> = {
  gifts: 'Slide or use the arrow keys. Three misses and you are out.',
  sled: 'Slide or use the arrow keys to steer between the trees.',
  stack: 'Tap or press space to drop. A perfect drop scores 3.',
}
