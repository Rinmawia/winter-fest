import type { GameId } from '@winter-fest/shared'

/**
 * Three arcade games on a 360 x 480 board. Pointer, arrows and space all work. Scores stay under the
 * rate the server allows for each game (GAMES maxPerSec), so bonuses are spaced out on purpose.
 */
export const GW = 360
export const GH = 480
export interface Pad { x: number | null; left: boolean; right: boolean; tap: boolean }
export interface Game { score: number; sound: 'good' | 'bad' | 'tap' | null; step(dt: number, p: Pad): boolean; draw(g: CanvasRenderingContext2D): void }

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const steer = (x: number, p: Pad, dt: number, speed: number) => {
  if (p.x !== null) x += Math.max(-speed * 1.6 * dt, Math.min(speed * 1.6 * dt, p.x - x))
  return Math.max(24, Math.min(GW - 24, x + ((p.right ? 1 : 0) - (p.left ? 1 : 0)) * speed * dt))
}
/** Sparks and floating words, shared by the games. */
function fx() {
  const bits: { x: number; y: number; vx: number; vy: number; life: number; c: string }[] = []
  const words: { x: number; y: number; t: number; text: string; c: string }[] = []
  return {
    burst(x: number, y: number, c: string[], n = 12) { for (let i = 0; i < n; i++) { const a = rnd(0, 7); const v = rnd(40, 170); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: rnd(0.4, 0.9), c: c[i % c.length] }) } },
    say(x: number, y: number, text: string, c = '#fff') { words.push({ x, y, t: 0, text, c }) },
    step(dt: number) {
      for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 260 * dt; b.life -= dt }
      for (let i = bits.length - 1; i >= 0; i--) if (bits[i].life <= 0) bits.splice(i, 1)
      for (const w of words) w.t += dt
      for (let i = words.length - 1; i >= 0; i--) if (words[i].t > 0.9) words.splice(i, 1)
    },
    draw(g: CanvasRenderingContext2D) {
      for (const b of bits) { g.globalAlpha = Math.min(1, b.life * 2); g.fillStyle = b.c; g.fillRect(b.x - 2, b.y - 2, 4, 4) }
      g.textAlign = 'center'; g.font = '800 18px system-ui, sans-serif'
      for (const w of words) { g.globalAlpha = 1 - w.t; g.fillStyle = w.c; g.fillText(w.text, w.x, w.y - w.t * 40) }
      g.globalAlpha = 1
    },
  }
}
const snowfall = Array.from({ length: 40 }, () => ({ x: rnd(0, GW), y: rnd(0, GH), v: rnd(20, 60), r: rnd(1, 2.6) }))
function snow(g: CanvasRenderingContext2D, dt: number, dy = 1) {
  g.fillStyle = '#ffffffaa'
  for (const s of snowfall) { s.y = (s.y + s.v * dt * dy + GH) % GH; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill() }
}

/**
 * Gift Grab: catch presents, dodge coal. Gold gifts count 3, a heart gives a life back, and a magnet
 * pulls presents in for a few seconds. Ten in a row without a miss and the catches start counting double.
 */
function gifts(): Game {
  const f = fx()
  let x = GW / 2
  let t = 0
  let next = 0.5
  let lives = 3
  let streak = 0
  let magnet = 0
  let shake = 0
  let lastDt = 0
  type Drop = { x: number; y: number; v: number; kind: 'gift' | 'gold' | 'coal' | 'heart' | 'magnet'; c: string; spin: number }
  const drops: Drop[] = []
  const C = ['#e5383b', '#38a3ff', '#5ff0b0', '#ffd166', '#b06bff']
  const game: Game = {
    score: 0, sound: null,
    step(dt, p) {
      t += dt; lastDt = dt
      f.step(dt)
      shake = Math.max(0, shake - dt * 3)
      magnet = Math.max(0, magnet - dt)
      x = steer(x, p, dt, 440)
      if ((next -= dt) < 0) {
        next = Math.max(0.32, 0.85 - t * 0.011)
        const r = Math.random()
        const kind: Drop['kind'] = r < Math.min(0.38, 0.14 + t * 0.005) ? 'coal' : r < 0.5 ? 'gift' : r < 0.9 ? 'gift' : r < 0.95 ? 'gold' : r < 0.975 ? 'heart' : 'magnet'
        drops.push({ x: 24 + Math.random() * (GW - 48), y: -20, v: 130 + t * 4 + Math.random() * 50, kind, c: C[Math.floor(Math.random() * C.length)], spin: rnd(-2, 2) })
      }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i]
        d.y += d.v * dt
        if (magnet > 0 && d.kind !== 'coal' && d.y > GH * 0.4) d.x += Math.max(-300 * dt, Math.min(300 * dt, x - d.x))
        if (d.y > GH - 66 && d.y < GH - 24 && Math.abs(d.x - x) < 42) {
          drops.splice(i, 1)
          if (d.kind === 'coal') { lives--; streak = 0; shake = 1; game.sound = 'bad'; f.burst(d.x, d.y, ['#333', '#777']) }
          else if (d.kind === 'heart') { lives = Math.min(3, lives + 1); f.say(d.x, d.y - 20, 'Life', '#ff8fb8'); game.sound = 'good' }
          else if (d.kind === 'magnet') { magnet = 5; f.say(d.x, d.y - 20, 'Magnet', '#5fd3ff'); game.sound = 'good' }
          else {
            streak++
            const pts = (d.kind === 'gold' ? 3 : 1) * (streak >= 10 ? 2 : 1)
            game.score += pts
            f.burst(d.x, d.y, d.kind === 'gold' ? ['#ffd166', '#fff'] : [d.c, '#fff'])
            f.say(d.x, d.y - 20, `+${pts}`, d.kind === 'gold' ? '#ffd166' : '#fff')
            game.sound = 'good'
          }
        } else if (d.y > GH + 20) {
          drops.splice(i, 1)
          if (d.kind === 'gift' || d.kind === 'gold') { lives--; streak = 0; shake = 0.6; game.sound = 'bad' }
        }
      }
      return lives > 0
    },
    draw(g) {
      g.save()
      if (shake) g.translate(rnd(-4, 4) * shake, rnd(-4, 4) * shake)
      const sky = g.createLinearGradient(0, 0, 0, GH)
      sky.addColorStop(0, '#0b1a2e'); sky.addColorStop(1, '#1d3550')
      g.fillStyle = sky; g.fillRect(-10, -10, GW + 20, GH + 20)
      snow(g, lastDt)
      g.fillStyle = '#eef4f7'; g.fillRect(0, GH - 18, GW, 18)
      for (const d of drops) {
        g.save(); g.translate(d.x, d.y); g.rotate(d.y * 0.01 * d.spin)
        if (d.kind === 'coal') { g.fillStyle = '#10141a'; g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill(); g.strokeStyle = '#ff6b3d'; g.lineWidth = 2; g.stroke() }
        else if (d.kind === 'heart') { g.fillStyle = '#ff5d8f'; g.font = '28px system-ui'; g.textAlign = 'center'; g.fillText('♥', 0, 10) }
        else if (d.kind === 'magnet') { g.strokeStyle = '#5fd3ff'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 11, Math.PI, 0); g.stroke(); g.fillStyle = '#fff'; g.fillRect(-14, 0, 7, 8); g.fillRect(7, 0, 7, 8) }
        else {
          g.fillStyle = d.kind === 'gold' ? '#f2bf2f' : d.c
          g.fillRect(-14, -14, 28, 28)
          g.fillStyle = d.kind === 'gold' ? '#fff6c4' : '#fff'
          g.fillRect(-3, -14, 6, 28); g.fillRect(-14, -3, 28, 6)
          g.beginPath(); g.ellipse(-6, -17, 6, 4, -0.5, 0, 7); g.ellipse(6, -17, 6, 4, 0.5, 0, 7); g.fill()
        }
        g.restore()
      }
      // Sack
      if (magnet > 0) { g.strokeStyle = `rgba(95,211,255,${0.3 + 0.2 * Math.sin(t * 12)})`; g.lineWidth = 3; g.beginPath(); g.arc(x, GH - 40, 56, Math.PI, 0); g.stroke() }
      g.fillStyle = '#c2272f'; g.beginPath(); g.moveTo(x - 36, GH - 52); g.lineTo(x + 36, GH - 52); g.lineTo(x + 30, GH - 18); g.lineTo(x - 30, GH - 18); g.fill()
      g.fillStyle = '#ffd166'; g.fillRect(x - 40, GH - 56, 80, 8)
      for (let i = 0; i < 3; i++) { g.fillStyle = i < lives ? '#ff5d8f' : '#ffffff33'; g.font = '18px system-ui'; g.textAlign = 'center'; g.fillText('♥', GW - 20 - i * 22, 26) }
      if (streak >= 10) { g.fillStyle = '#ffd166'; g.font = '700 14px system-ui'; g.textAlign = 'left'; g.fillText(`Double! ${streak} in a row`, 12, 26) }
      f.draw(g)
      g.restore()
    },
  }
  return game
}

/**
 * Sled Dash: swerve between the trees. Ramps launch you over everything for a moment, and stars along
 * the way are worth 5. The hill gets faster the longer you last.
 */
function sled(): Game {
  const f = fx()
  let x = GW / 2
  let t = 0
  let next = 0.6
  let nextStar = 1.4
  let air = 0
  let dist = 0
  let stars = 0
  let lastDt = 0
  const things: { x: number; y: number; w: number; kind: 'tree' | 'rock' | 'ramp' | 'star'; got?: boolean }[] = []
  const trail: { x: number; y: number }[] = []
  const game: Game = {
    score: 0, sound: null,
    step(dt, p) {
      t += dt; lastDt = dt
      f.step(dt)
      x = steer(x, p, dt, 330)
      const v = 210 + t * 8
      air = Math.max(0, air - dt)
      if ((next -= dt) < 0) {
        next = Math.max(0.24, 0.62 - t * 0.009)
        const r = Math.random()
        things.push({ x: Math.random() * GW, y: GH + 30, w: 16 + Math.random() * 12, kind: r < 0.08 ? 'ramp' : r < 0.25 ? 'rock' : 'tree' })
      }
      if ((nextStar -= dt) < 0) { nextStar = rnd(1.5, 2.6); things.push({ x: rnd(30, GW - 30), y: GH + 30, w: 12, kind: 'star' }) }
      for (const r of things) r.y -= v * dt
      while (things[0]?.y < -40) things.shift()
      dist += dt * 7
      for (const r of things) {
        if (Math.abs(r.y - 96) > 22 || Math.abs(r.x - x) > r.w * 0.6 + 10) continue
        if (r.kind === 'star' && !r.got) { r.got = true; stars++; f.burst(r.x, r.y, ['#ffd166', '#fff']); f.say(r.x, r.y - 10, '+5', '#ffd166'); game.sound = 'good' }
        else if (r.kind === 'ramp' && !air) { air = 0.9; f.say(x, 60, 'Air!', '#5fd3ff'); game.sound = 'good' }
        else if ((r.kind === 'tree' || r.kind === 'rock') && !air) { game.sound = 'bad'; f.burst(x, 96, ['#fff', '#c3d5e8'], 20); return false }
      }
      game.score = Math.floor(dist) + stars * 5
      trail.push({ x, y: 96 }); for (const s of trail) s.y -= v * dt
      while (trail.length > 40) trail.shift()
      return true
    },
    draw(g) {
      g.fillStyle = '#dbe8f5'; g.fillRect(0, 0, GW, GH)
      g.strokeStyle = '#c3d5e8'; g.lineWidth = 3
      g.beginPath(); trail.forEach((s, i) => (i ? g.lineTo(s.x - 6, s.y) : g.moveTo(s.x - 6, s.y))); g.stroke()
      g.beginPath(); trail.forEach((s, i) => (i ? g.lineTo(s.x + 6, s.y) : g.moveTo(s.x + 6, s.y))); g.stroke()
      for (const r of things) {
        if (r.kind === 'tree') {
          g.fillStyle = '#1f6b50'; g.beginPath(); g.moveTo(r.x, r.y - 30); g.lineTo(r.x + r.w, r.y + 14); g.lineTo(r.x - r.w, r.y + 14); g.fill()
          g.fillStyle = '#fff'; g.beginPath(); g.moveTo(r.x, r.y - 30); g.lineTo(r.x + r.w * 0.45, r.y - 10); g.lineTo(r.x - r.w * 0.45, r.y - 10); g.fill()
          g.fillStyle = '#4a2c1a'; g.fillRect(r.x - 4, r.y + 14, 8, 9)
        } else if (r.kind === 'rock') { g.fillStyle = '#6b7684'; g.beginPath(); g.ellipse(r.x, r.y, r.w * 0.8, r.w * 0.55, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(r.x - 2, r.y - r.w * 0.35, r.w * 0.5, r.w * 0.2, 0, 0, 7); g.fill() }
        else if (r.kind === 'ramp') { g.fillStyle = '#5fd3ff'; g.beginPath(); g.moveTo(r.x - 22, r.y + 10); g.lineTo(r.x + 22, r.y + 10); g.lineTo(r.x + 16, r.y - 10); g.lineTo(r.x - 16, r.y - 10); g.fill(); g.fillStyle = '#fff'; g.fillRect(r.x - 14, r.y - 4, 28, 3) }
        else if (!r.got) { g.fillStyle = '#f2bf2f'; g.font = '24px system-ui'; g.textAlign = 'center'; g.fillText('★', r.x, r.y + 8) }
      }
      snow(g, lastDt, -2)
      const lift = air ? Math.sin((air / 0.9) * Math.PI) * 16 : 0
      g.fillStyle = '#00000022'; g.beginPath(); g.ellipse(x, 112, 16, 6, 0, 0, 7); g.fill()
      g.save(); g.translate(x, 96 - lift); g.scale(1 + lift / 60, 1 + lift / 60)
      g.fillStyle = '#8a5535'; g.fillRect(-13, -18, 4, 42); g.fillRect(9, -18, 4, 42)
      g.fillStyle = '#e5383b'; g.fillRect(-11, -14, 22, 28)
      g.fillStyle = '#dda374'; g.fillRect(-7, -8, 14, 14)
      g.fillStyle = '#5ff0b0'; g.fillRect(-9, -16, 18, 5)
      g.restore()
      g.fillStyle = '#1b2b4a'; g.font = '700 14px system-ui'; g.textAlign = 'left'; g.fillText(`★ ${stars}`, 12, 24)
      f.draw(g)
    },
  }
  return game
}

/**
 * Snow Stack: drop each block on the one below. A perfect drop scores 3, and three perfect drops in a
 * row grow the block back a little. The swing speeds up as the tower grows.
 */
function stack(): Game {
  const f = fx()
  const H = 30
  const blocks: { x: number; w: number }[] = [{ x: GW / 2 - 80, w: 160 }]
  const falling: { x: number; y: number; w: number; v: number }[] = []
  let cur = { x: 0, w: 160 }
  let dir = 1
  let camY = 0
  let flash = 0
  let run = 0
  let t = 0
  const hue = (i: number) => `hsl(${(195 + i * 9) % 360} 70% ${78 - (i % 2) * 8}%)`
  const game: Game = {
    score: 0, sound: null,
    step(dt, p) {
      t += dt
      f.step(dt)
      flash = Math.max(0, flash - dt * 3)
      const speed = 150 + blocks.length * 9 + Math.sin(t * 2) * blocks.length * 1.5
      cur.x += dir * speed * dt
      if (cur.x < -20) { cur.x = -20; dir = 1 }
      if (cur.x + cur.w > GW + 20) { cur.x = GW + 20 - cur.w; dir = -1 }
      for (const b of falling) { b.v += 900 * dt; b.y += b.v * dt }
      while (falling[0]?.y > GH + 200) falling.shift()
      if (p.tap) {
        const top = blocks[blocks.length - 1]
        const perfect = Math.abs(cur.x - top.x) < 5
        let x0 = perfect ? top.x : Math.max(cur.x, top.x)
        let x1 = perfect ? top.x + top.w : Math.min(cur.x + cur.w, top.x + top.w)
        if (x1 - x0 < 4) { game.sound = 'bad'; return false }
        const y = GH - 40 - blocks.length * H + camY
        if (!perfect) {
          if (cur.x < x0) falling.push({ x: cur.x, y, w: x0 - cur.x, v: 0 })
          if (cur.x + cur.w > x1) falling.push({ x: x1, y, w: cur.x + cur.w - x1, v: 0 })
        }
        run = perfect ? run + 1 : 0
        if (run >= 3) { const grow = Math.min(14, 200 - (x1 - x0)); x0 -= grow / 2; x1 += grow / 2; f.say(GW / 2, y - 10, 'Wider!', '#5ff0b0'); run = 0 }
        blocks.push({ x: x0, w: x1 - x0 })
        game.score += perfect ? 3 : 1
        game.sound = perfect ? 'good' : 'tap'
        if (perfect) { flash = 1; f.burst((x0 + x1) / 2, y, ['#ffd166', '#fff'], 16); f.say((x0 + x1) / 2, y - 10, 'Perfect +3', '#ffd166') }
        cur = { x: dir > 0 ? -20 : GW + 20 - (x1 - x0), w: x1 - x0 }
      }
      camY += (Math.max(0, (blocks.length - 7) * H) - camY) * Math.min(1, dt * 6)
      return true
    },
    draw(g) {
      const sky = g.createLinearGradient(0, 0, 0, GH)
      sky.addColorStop(0, `hsl(${230 + Math.min(60, blocks.length * 2)} 45% 14%)`); sky.addColorStop(1, '#1b2b4a')
      g.fillStyle = sky; g.fillRect(0, 0, GW, GH)
      const y = (i: number) => GH - 40 - i * H + camY
      blocks.forEach((b, i) => { g.fillStyle = hue(i); g.fillRect(b.x, y(i), b.w, H - 2); g.fillStyle = '#ffffff55'; g.fillRect(b.x, y(i), b.w, 4) })
      const top = blocks[blocks.length - 1]
      if (flash) { g.fillStyle = `rgba(255,209,102,${flash})`; g.fillRect(top.x - 4, y(blocks.length - 1) - 4, top.w + 8, H + 6) }
      for (const b of falling) { g.fillStyle = '#b9d6ee88'; g.fillRect(b.x, b.y, b.w, H - 2) }
      g.fillStyle = hue(blocks.length); g.fillRect(cur.x, y(blocks.length), cur.w, H - 2)
      g.fillStyle = '#fff'; g.font = '700 14px system-ui'; g.textAlign = 'left'; g.fillText(`Height ${blocks.length - 1}`, 12, 24)
      if (run) { g.fillStyle = '#ffd166'; g.fillText(`${run} perfect`, 12, 44) }
      f.draw(g)
    },
  }
  return game
}

export const MAKE: Record<GameId, () => Game> = { gifts, sled, stack }
export const HOWTO: Record<GameId, string> = {
  gifts: 'Slide or use the arrow keys. Gold gifts count 3, hearts give a life, magnets pull gifts in. Ten in a row counts double. Three misses and you are out.',
  sled: 'Slide or use the arrow keys. Ramps jump you over trees, stars are worth 5. One crash ends it.',
  stack: 'Tap or press space to drop. A perfect drop scores 3, and three in a row make the block wider.',
}
