import type { GameId } from '@winter-fest/shared'

/**
 * The arcade games, on a 360 x 480 board. Pointer, arrows and space all work. Scores stay under the
 * rate the server allows for each game (GAMES maxPerSec), so bonuses are spaced out on purpose.
 */
export const GW = 360
export const GH = 480
/** `y` and `down` follow the pointer too, for the games you drag in. */
export interface Pad { x: number | null; y: number | null; down: boolean; left: boolean; right: boolean; tap: boolean }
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

/**
 * Frost Fit: drag ice blocks onto an 8 by 8 grid. A full row or column melts away. Melting lines on
 * placements close together builds a streak that scores more, and three placements without a melt
 * end it. The game is over when none of the blocks in the tray fits anywhere.
 */
const ICE = ['#7cc8ff', '#b48cff', '#ff7aa8', '#5ff0b0', '#ffd166', '#ff9a5c', '#8fe3ff']
/** Each shape as rows of cells, '#' for ice. */
const SHAPES = [
  '#', '##', '#|#', '###', '#|#|#', '####', '#|#|#|#', '#####', '#|#|#|#|#',
  '##|##', '###|###|###', '##|##|##', '###|###',
  '#.|##', '.#|##', '##|#.', '##|.#',
  '#..|###', '..#|###', '###|#..', '###|..#', '##|#.|#.', '##|.#|.#', '#.|#.|##', '.#|.#|##',
  '###|.#.', '.#.|###', '#.|##|#.', '.#|##|.#',
  '##.|.##', '.##|##.', '#.|##|.#', '.#|##|#.',
  '#..|#..|###', '..#|..#|###', '###|#..|#..', '###|..#|..#',
].map((s) => s.split('|').flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '#' ? [[r, c] as [number, number]] : []))))

function frost(): Game {
  const f = fx()
  const N = 8
  const C = 40
  const X0 = (GW - N * C) / 2
  const Y0 = 70
  const TRAY = 404
  const LIFT = 64
  type Piece = { cells: [number, number][]; w: number; h: number; color: string }
  const grid: (string | null)[][] = Array.from({ length: N }, () => Array<string | null>(N).fill(null))
  const melting: { r: number; c: number; color: string; t: number }[] = []
  let tray: (Piece | null)[] = []
  let drag: { i: number; x: number; y: number } | null = null
  let was = false
  let streak = 0
  let dry = 0
  let over = 0
  let t = 0
  let dt0 = 0
  let pop = 0

  const make = (cells: [number, number][]): Piece => ({ cells, w: Math.max(...cells.map((x) => x[1])) + 1, h: Math.max(...cells.map((x) => x[0])) + 1, color: ICE[Math.floor(Math.random() * ICE.length)] })
  const fits = (p: Piece, r: number, c: number) => p.cells.every(([dr, dc]) => r + dr >= 0 && r + dr < N && c + dc >= 0 && c + dc < N && !grid[r + dr][c + dc])
  const fitsAnywhere = (p: Piece) => { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (fits(p, r, c)) return true; return false }
  /** Three new blocks. Big ones are rarer, and at least one of them fits if any shape can. */
  function deal() {
    for (let tries = 0; tries < 30; tries++) {
      tray = Array.from({ length: 3 }, () => {
        const big = Math.random() < 0.25
        const pool = SHAPES.filter((s) => (big ? s.length >= 5 : s.length <= 5))
        return make(pool[Math.floor(Math.random() * pool.length)])
      })
      if (tray.some((p) => p && fitsAnywhere(p))) return
    }
  }
  deal()
  /** Where a dragged block would land, as its top left cell. */
  const spot = (p: Piece, x: number, y: number) => ({ r: Math.round((y - LIFT - Y0) / C - p.h / 2), c: Math.round((x - X0) / C - p.w / 2) })
  /** The rows and columns that are full, or would be with the block in. */
  function full(extra?: { p: Piece; r: number; c: number }) {
    const has = (r: number, c: number) => grid[r][c] !== null || (extra !== undefined && extra.p.cells.some(([dr, dc]) => extra.r + dr === r && extra.c + dc === c))
    const rows: number[] = []
    const cols: number[] = []
    for (let i = 0; i < N; i++) {
      if (Array.from({ length: N }, (_, k) => has(i, k)).every(Boolean)) rows.push(i)
      if (Array.from({ length: N }, (_, k) => has(k, i)).every(Boolean)) cols.push(i)
    }
    return { rows, cols }
  }
  function place(p: Piece, r: number, c: number) {
    for (const [dr, dc] of p.cells) grid[r + dr][c + dc] = p.color
    game.score += p.cells.length
    const { rows, cols } = full()
    const lines = rows.length + cols.length
    if (lines) {
      streak++
      dry = 0
      const gain = lines * 10 + (lines - 1) * 10 + (streak - 1) * 5
      game.score += gain
      const hit = new Set<string>()
      for (const rr of rows) for (let k = 0; k < N; k++) hit.add(`${rr},${k}`)
      for (const cc of cols) for (let k = 0; k < N; k++) hit.add(`${k},${cc}`)
      for (const key of hit) {
        const [rr, cc] = key.split(',').map(Number)
        melting.push({ r: rr, c: cc, color: grid[rr][cc] ?? '#fff', t: 0 })
        grid[rr][cc] = null
      }
      const cx = X0 + (c + p.w / 2) * C
      const cy = Y0 + (r + p.h / 2) * C
      f.burst(cx, cy, ['#ffffff', '#bfefff', p.color], 18 + lines * 6)
      f.say(cx, cy - 10, lines > 1 ? `${lines} lines +${gain}` : `+${gain}`, '#ffffff')
      if (streak > 1) f.say(GW / 2, Y0 + 4 * C, `Streak x${streak}`, '#ffd166')
      if (grid.every((row) => row.every((x) => !x))) { game.score += 50; f.say(GW / 2, Y0 + 3 * C, 'Clean sweep +50', '#5ff0b0') }
      pop = 1
      game.sound = 'good'
    } else {
      if (++dry >= 3) streak = 0
      game.sound = 'tap'
    }
  }
  function block(g: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, alpha = 1) {
    const m = Math.max(1, s * 0.05)
    g.globalAlpha = alpha
    const grad = g.createLinearGradient(x, y, x, y + s)
    grad.addColorStop(0, color)
    grad.addColorStop(1, shade(color, -0.32))
    g.fillStyle = grad
    g.beginPath(); g.roundRect(x + m, y + m, s - m * 2, s - m * 2, s * 0.18); g.fill()
    // Frost: a bright edge on top, and a sheen in one corner
    g.fillStyle = '#ffffff59'
    g.beginPath(); g.roundRect(x + m * 2, y + m * 2, s - m * 4, s * 0.16, s * 0.08); g.fill()
    g.fillStyle = '#ffffff2e'
    g.beginPath(); g.moveTo(x + m * 2, y + s * 0.3); g.lineTo(x + s * 0.42, y + m * 2); g.lineTo(x + s * 0.6, y + m * 2); g.lineTo(x + m * 2, y + s * 0.5); g.fill()
    g.strokeStyle = '#ffffff40'; g.lineWidth = 1
    g.beginPath(); g.roundRect(x + m + 0.5, y + m + 0.5, s - m * 2 - 1, s - m * 2 - 1, s * 0.18); g.stroke()
    g.globalAlpha = 1
  }
  const slot = (i: number) => ({ x: GW / 6 + (i * GW) / 3, y: TRAY + 38 })
  const traySize = (p: Piece) => Math.min(20, 84 / Math.max(p.w, p.h))

  const game: Game = {
    score: 0, sound: null,
    step(dt, p) {
      t += dt
      dt0 = dt
      f.step(dt)
      pop = Math.max(0, pop - dt * 3)
      for (const m of melting) m.t += dt
      while (melting.length && melting[0].t > 0.45) melting.shift()
      if (over) return (over += dt) < 1.4
      const down = p.down && p.x !== null && p.y !== null
      if (down && !was && p.y! > TRAY - 30) {
        // Pick up the block under the finger
        const i = Math.max(0, Math.min(2, Math.floor(p.x! / (GW / 3))))
        if (tray[i]) drag = { i, x: p.x!, y: p.y! }
      }
      if (down && drag) { drag.x = p.x!; drag.y = p.y! }
      if (!down && was && drag) {
        const pc = tray[drag.i]!
        const at = spot(pc, drag.x, drag.y)
        if (fits(pc, at.r, at.c)) {
          place(pc, at.r, at.c)
          tray[drag.i] = null
          if (tray.every((x) => !x)) deal()
          if (!tray.some((x) => x && fitsAnywhere(x))) { over = 0.001; game.sound = 'bad'; f.say(GW / 2, Y0 + 4 * C, 'No room left', '#ff7aa8') }
        }
        drag = null
      }
      was = down
      return true
    },
    draw(g) {
      const bg = g.createLinearGradient(0, 0, 0, GH)
      bg.addColorStop(0, '#0d1838'); bg.addColorStop(1, '#173a5c')
      g.fillStyle = bg; g.fillRect(0, 0, GW, GH)
      // An aurora that grows with the streak
      if (streak > 1) {
        const a = g.createLinearGradient(0, 0, GW, 0)
        const k = Math.min(0.35, streak * 0.06)
        a.addColorStop(0, `rgba(95,240,176,${k})`); a.addColorStop(0.5, `rgba(124,200,255,${k * 0.6})`); a.addColorStop(1, `rgba(180,140,255,${k})`)
        g.fillStyle = a
        g.beginPath(); g.moveTo(0, 30 + Math.sin(t) * 6)
        for (let x = 0; x <= GW; x += 30) g.lineTo(x, 30 + Math.sin(t * 1.3 + x / 50) * 10)
        g.lineTo(GW, 0); g.lineTo(0, 0); g.fill()
      }
      snow(g, dt0, 0.4)
      g.fillStyle = '#fff'; g.font = '800 26px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'
      g.fillText(String(game.score), X0, 46)
      g.font = '600 11px system-ui, sans-serif'; g.fillStyle = '#9fc4e8'; g.fillText('SCORE', X0, 20)
      if (streak > 1) { g.textAlign = 'right'; g.font = '800 16px system-ui, sans-serif'; g.fillStyle = '#ffd166'; g.fillText(`Streak x${streak}`, GW - X0, 44) }
      // The board
      g.fillStyle = '#081129cc'
      g.beginPath(); g.roundRect(X0 - 6, Y0 - 6, N * C + 12, N * C + 12, 14); g.fill()
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const x = X0 + c * C
        const y = Y0 + r * C
        if (grid[r][c]) block(g, x, y, C, grid[r][c]!)
        else { g.fillStyle = '#ffffff0c'; g.beginPath(); g.roundRect(x + 2, y + 2, C - 4, C - 4, 7); g.fill() }
      }
      // Where the dragged block would go, and what it would melt
      const pc = drag ? tray[drag.i] : null
      if (drag && pc) {
        const at = spot(pc, drag.x, drag.y)
        if (fits(pc, at.r, at.c)) {
          const { rows, cols } = full({ p: pc, r: at.r, c: at.c })
          g.fillStyle = '#ffffff22'
          for (const r of rows) g.fillRect(X0, Y0 + r * C, N * C, C)
          for (const c of cols) g.fillRect(X0 + c * C, Y0, C, N * C)
          for (const [dr, dc] of pc.cells) block(g, X0 + (at.c + dc) * C, Y0 + (at.r + dr) * C, C, pc.color, 0.4)
        }
      }
      for (const m of melting) {
        const k = 1 - m.t / 0.45
        const s = C * (0.4 + k * 0.6)
        block(g, X0 + m.c * C + (C - s) / 2, Y0 + m.r * C + (C - s) / 2 - (1 - k) * 8, s, m.color, k)
      }
      if (pop) { g.strokeStyle = `rgba(255,255,255,${pop * 0.7})`; g.lineWidth = 3; g.beginPath(); g.roundRect(X0 - 6, Y0 - 6, N * C + 12, N * C + 12, 14); g.stroke() }
      // The tray
      tray.forEach((p, i) => {
        if (!p || (drag && drag.i === i)) return
        const s = traySize(p)
        const { x, y } = slot(i)
        const dim = !fitsAnywhere(p)
        for (const [dr, dc] of p.cells) block(g, x + (dc - p.w / 2) * s, y + (dr - p.h / 2) * s, s, dim ? '#5b6b80' : p.color, dim ? 0.6 : 1)
      })
      // The dragged block, held above the finger so it can be seen
      if (drag && pc) for (const [dr, dc] of pc.cells) block(g, drag.x + (dc - pc.w / 2) * C, drag.y - LIFT + (dr - pc.h / 2) * C, C, pc.color, 0.95)
      if (over) { g.fillStyle = `rgba(8,17,41,${Math.min(0.6, over)})`; g.fillRect(0, 0, GW, GH) }
      f.draw(g)
    },
  }
  return game
}
/** A color made lighter (k > 0) or darker (k < 0). */
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)
  return `rgb(${ch(n >> 16)}, ${ch((n >> 8) & 255)}, ${ch(n & 255)})`
}

/**
 * Block Blast: drag candy blocks onto an 8 by 8 grid. Any full row or column pops at once, and pops
 * in a row build a combo that scores more. The game is over when none of the blocks in the tray fits.
 */
const CANDY = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#b197fc', '#f783ac', '#3bc9db']
/** Every block shape, as rows of cells, '#' for a cell. Singles and pairs come round most. */
const BLAST_SHAPES = [
  '#', '##', '#|#', '###', '#|#|#', '####', '#|#|#|#',
  '##|##', '###|###', '##|##|##',
  '#.|##', '.#|##', '##|#.', '##|.#',
  '#..|###', '..#|###', '###|#..', '###|..#', '##|#.|#.', '##|.#|.#', '#.|#.|##', '.#|.#|##',
  '###|.#.', '.#.|###', '#.|##|#.', '.#|##|.#',
  '##.|.##', '.##|##.',
  '#..|#..|###', '..#|..#|###', '###|#..|#..', '###|..#|..#',
].map((s) => s.split('|').flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '#' ? [[r, c] as [number, number]] : []))))

function blocks(): Game {
  const f = fx()
  const N = 8
  const C = 40
  const X0 = (GW - N * C) / 2
  const Y0 = 70
  const TRAY = 404
  const LIFT = 64
  type Piece = { cells: [number, number][]; w: number; h: number; color: string }
  const grid: (string | null)[][] = Array.from({ length: N }, () => Array<string | null>(N).fill(null))
  const popping: { r: number; c: number; color: string; t: number }[] = []
  let tray: (Piece | null)[] = []
  let drag: { i: number; x: number; y: number } | null = null
  let was = false
  let combo = 0
  let over = 0
  let t = 0
  let dt0 = 0
  let pop = 0
  let shake = 0

  const make = (cells: [number, number][]): Piece => ({ cells, w: Math.max(...cells.map((x) => x[1])) + 1, h: Math.max(...cells.map((x) => x[0])) + 1, color: CANDY[Math.floor(Math.random() * CANDY.length)] })
  const fits = (p: Piece, r: number, c: number) => p.cells.every(([dr, dc]) => r + dr >= 0 && r + dr < N && c + dc >= 0 && c + dc < N && !grid[r + dr][c + dc])
  const fitsAnywhere = (p: Piece) => { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (fits(p, r, c)) return true; return false }
  /** Three new blocks. Small ones are common, and at least one of them fits if any shape can. */
  function deal() {
    for (let tries = 0; tries < 30; tries++) {
      tray = Array.from({ length: 3 }, () => {
        const r = Math.random()
        const pool = BLAST_SHAPES.filter((s) => (r < 0.5 ? s.length <= 2 : r < 0.85 ? s.length <= 4 : s.length >= 4))
        return make(pool[Math.floor(Math.random() * pool.length)])
      })
      if (tray.some((p) => p && fitsAnywhere(p))) return
    }
  }
  deal()
  /** Where a dragged block would land, as its top left cell. */
  const spot = (p: Piece, x: number, y: number) => ({ r: Math.round((y - LIFT - Y0) / C - p.h / 2), c: Math.round((x - X0) / C - p.w / 2) })
  /** The rows and columns that are full, or would be with the block in. */
  function full(extra?: { p: Piece; r: number; c: number }) {
    const has = (r: number, c: number) => grid[r][c] !== null || (extra !== undefined && extra.p.cells.some(([dr, dc]) => extra.r + dr === r && extra.c + dc === c))
    const rows: number[] = []
    const cols: number[] = []
    for (let i = 0; i < N; i++) {
      if (Array.from({ length: N }, (_, k) => has(i, k)).every(Boolean)) rows.push(i)
      if (Array.from({ length: N }, (_, k) => has(k, i)).every(Boolean)) cols.push(i)
    }
    return { rows, cols }
  }
  function place(p: Piece, r: number, c: number) {
    for (const [dr, dc] of p.cells) grid[r + dr][c + dc] = p.color
    game.score += p.cells.length
    const { rows, cols } = full()
    const lines = rows.length + cols.length
    if (lines) {
      combo++
      const gain = lines * 10 + Math.min(30, (combo - 1) * 5)
      game.score += gain
      const hit = new Set<string>()
      for (const rr of rows) for (let k = 0; k < N; k++) hit.add(`${rr},${k}`)
      for (const cc of cols) for (let k = 0; k < N; k++) hit.add(`${k},${cc}`)
      for (const key of hit) {
        const [rr, cc] = key.split(',').map(Number)
        popping.push({ r: rr, c: cc, color: grid[rr][cc] ?? '#fff', t: 0 })
        grid[rr][cc] = null
      }
      const cx = X0 + (c + p.w / 2) * C
      const cy = Y0 + (r + p.h / 2) * C
      f.burst(cx, cy, ['#ffffff', p.color, '#ffd43b'], 16 + lines * 8)
      f.say(cx, cy - 10, lines > 1 ? `${lines} lines +${gain}` : `+${gain}`, '#ffffff')
      if (combo > 1) f.say(GW / 2, Y0 + 4 * C, `Combo x${combo}`, '#ffd43b')
      if (grid.every((row) => row.every((x) => !x))) { game.score += 50; f.say(GW / 2, Y0 + 3 * C, 'Board clear +50', '#69db7c') }
      pop = 1
      shake = Math.min(1, lines * 0.25)
      game.sound = 'good'
    } else {
      combo = 0
      game.sound = 'tap'
    }
  }
  function cell(g: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, alpha = 1) {
    const m = Math.max(1, s * 0.06)
    g.globalAlpha = alpha
    const grad = g.createLinearGradient(x, y, x, y + s)
    grad.addColorStop(0, shade(color, 0.18))
    grad.addColorStop(1, shade(color, -0.28))
    g.fillStyle = grad
    g.beginPath(); g.roundRect(x + m, y + m, s - m * 2, s - m * 2, s * 0.2); g.fill()
    // A glossy top edge and a soft shine, like the candy blocks of the original
    g.fillStyle = '#ffffff66'
    g.beginPath(); g.roundRect(x + m * 1.6, y + m * 1.6, s - m * 3.2, s * 0.18, s * 0.1); g.fill()
    g.fillStyle = '#ffffff24'
    g.beginPath(); g.ellipse(x + s * 0.3, y + s * 0.32, s * 0.2, s * 0.12, -0.6, 0, 7); g.fill()
    g.globalAlpha = 1
  }
  const slot = (i: number) => ({ x: GW / 6 + (i * GW) / 3, y: TRAY + 38 })
  const traySize = (p: Piece) => Math.min(20, 84 / Math.max(p.w, p.h))

  const game: Game = {
    score: 0, sound: null,
    step(dt, p) {
      t += dt
      dt0 = dt
      f.step(dt)
      pop = Math.max(0, pop - dt * 3)
      shake = Math.max(0, shake - dt * 2)
      for (const m of popping) m.t += dt
      while (popping.length && popping[0].t > 0.4) popping.shift()
      if (over) return (over += dt) < 1.4
      const down = p.down && p.x !== null && p.y !== null
      if (down && !was && p.y! > TRAY - 30) {
        // Pick up the block under the finger
        const i = Math.max(0, Math.min(2, Math.floor(p.x! / (GW / 3))))
        if (tray[i]) drag = { i, x: p.x!, y: p.y! }
      }
      if (down && drag) { drag.x = p.x!; drag.y = p.y! }
      if (!down && was && drag) {
        const pc = tray[drag.i]!
        const at = spot(pc, drag.x, drag.y)
        if (fits(pc, at.r, at.c)) {
          place(pc, at.r, at.c)
          tray[drag.i] = null
          if (tray.every((x) => !x)) deal()
          if (!tray.some((x) => x && fitsAnywhere(x))) { over = 0.001; game.sound = 'bad'; f.say(GW / 2, Y0 + 4 * C, 'No room left', '#ff6b6b') }
        }
        drag = null
      }
      was = down
      return true
    },
    draw(g) {
      g.save()
      if (shake) g.translate(rnd(-3, 3) * shake, rnd(-3, 3) * shake)
      const bg = g.createLinearGradient(0, 0, 0, GH)
      bg.addColorStop(0, '#161a2e'); bg.addColorStop(1, '#2d1f3d')
      g.fillStyle = bg; g.fillRect(-10, -10, GW + 20, GH + 20)
      snow(g, dt0, 0.35)
      g.fillStyle = '#fff'; g.font = '800 26px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'
      g.fillText(String(game.score), X0, 46)
      g.font = '600 11px system-ui, sans-serif'; g.fillStyle = '#b8a9d8'; g.fillText('SCORE', X0, 20)
      if (combo > 1) { g.textAlign = 'right'; g.font = '800 16px system-ui, sans-serif'; g.fillStyle = '#ffd43b'; g.fillText(`Combo x${combo}`, GW - X0, 44) }
      // The board
      g.fillStyle = '#141226cc'
      g.beginPath(); g.roundRect(X0 - 6, Y0 - 6, N * C + 12, N * C + 12, 14); g.fill()
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const x = X0 + c * C
        const y = Y0 + r * C
        if (grid[r][c]) cell(g, x, y, C, grid[r][c]!)
        else { g.fillStyle = '#ffffff0d'; g.beginPath(); g.roundRect(x + 2, y + 2, C - 4, C - 4, 7); g.fill() }
      }
      // Where the dragged block would go, and what it would pop
      const pc = drag ? tray[drag.i] : null
      if (drag && pc) {
        const at = spot(pc, drag.x, drag.y)
        if (fits(pc, at.r, at.c)) {
          const { rows, cols } = full({ p: pc, r: at.r, c: at.c })
          g.fillStyle = '#ffffff22'
          for (const r of rows) g.fillRect(X0, Y0 + r * C, N * C, C)
          for (const c of cols) g.fillRect(X0 + c * C, Y0, C, N * C)
          for (const [dr, dc] of pc.cells) cell(g, X0 + (at.c + dc) * C, Y0 + (at.r + dr) * C, C, pc.color, 0.4)
        }
      }
      for (const m of popping) {
        const k = 1 - m.t / 0.4
        const s = C * (0.3 + k * 0.7)
        cell(g, X0 + m.c * C + (C - s) / 2, Y0 + m.r * C + (C - s) / 2 - (1 - k) * 6, s, m.color, k)
      }
      if (pop) { g.strokeStyle = `rgba(255,255,255,${pop * 0.7})`; g.lineWidth = 3; g.beginPath(); g.roundRect(X0 - 6, Y0 - 6, N * C + 12, N * C + 12, 14); g.stroke() }
      // The tray
      tray.forEach((p, i) => {
        if (!p || (drag && drag.i === i)) return
        const s = traySize(p)
        const { x, y } = slot(i)
        const dim = !fitsAnywhere(p)
        for (const [dr, dc] of p.cells) cell(g, x + (dc - p.w / 2) * s, y + (dr - p.h / 2) * s, s, dim ? '#5a5a6e' : p.color, dim ? 0.55 : 1)
      })
      // The dragged block, held above the finger so it can be seen
      if (drag && pc) for (const [dr, dc] of pc.cells) cell(g, drag.x + (dc - pc.w / 2) * C, drag.y - LIFT + (dr - pc.h / 2) * C, C, pc.color, 0.95)
      if (over) { g.fillStyle = `rgba(18,16,36,${Math.min(0.6, over)})`; g.fillRect(0, 0, GW, GH) }
      f.draw(g)
      g.restore()
    },
  }
  return game
}

export const MAKE: Record<GameId, () => Game> = { gifts, sled, stack, frost, blocks }
export const HOWTO: Record<GameId, string> = {
  gifts: 'Slide or use the arrow keys. Gold gifts count 3, hearts give a life, magnets pull gifts in. Ten in a row counts double. Three misses and you are out.',
  sled: 'Slide or use the arrow keys. Ramps jump you over trees, stars are worth 5. One crash ends it.',
  stack: 'Tap or press space to drop. A perfect drop scores 3, and three in a row make the block wider.',
  frost: 'Drag a block from the tray onto the grid. Fill a row or column to melt it, melt several at once for more, and keep melting to build a streak. It ends when nothing fits.',
  blocks: 'Drag a block onto the grid. Any full row or column pops at once. Pop on several turns in a row to build a combo. It ends when nothing fits.',
}
