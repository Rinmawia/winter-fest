import type { CarnivalGame } from '@winter-fest/shared'

/**
 * The four carnival games, drawn on a 480 x 320 board. Each one reads the pointer (mouse or finger),
 * keeps its own score and says when it is won or lost. Prizes are decided by the server.
 */
export const CW = 480
export const CH = 320
export interface Touch { x: number; y: number; down: boolean; pressed: boolean; released: boolean }
export interface Booth {
  status: string
  sound: 'good' | 'bad' | 'tap' | 'big' | null
  end: '' | 'won' | 'lost'
  step(dt: number, p: Touch): void
  draw(g: CanvasRenderingContext2D): void
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const BRIGHT = ['#ff5d8f', '#ffd166', '#5fd3ff', '#5ff0b0', '#ff8f3d', '#b06bff']

/** Sparks, splats and confetti, shared by every booth. */
class Bits {
  list: { x: number; y: number; vx: number; vy: number; life: number; c: string; r: number; g: number }[] = []
  burst(x: number, y: number, c: string | string[], n = 14, speed = 160, grav = 300) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2)
      const v = rnd(0.3, 1) * speed
      this.list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, life: rnd(0.5, 1), c: Array.isArray(c) ? c[i % c.length] : c, r: rnd(2, 4.5), g: grav })
    }
  }
  step(dt: number) {
    for (const b of this.list) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += b.g * dt; b.life -= dt }
    this.list = this.list.filter((b) => b.life > 0)
  }
  draw(g: CanvasRenderingContext2D) {
    for (const b of this.list) { g.globalAlpha = clamp(b.life * 2, 0, 1); g.fillStyle = b.c; g.fillRect(b.x - b.r / 2, b.y - b.r / 2, b.r, b.r) }
    g.globalAlpha = 1
  }
}
/** Floating "+2" style words. */
class Pops {
  list: { x: number; y: number; t: number; text: string; c: string }[] = []
  add(x: number, y: number, text: string, c = '#fff') { this.list.push({ x, y, t: 0, text, c }) }
  step(dt: number) { for (const p of this.list) p.t += dt; this.list = this.list.filter((p) => p.t < 1) }
  draw(g: CanvasRenderingContext2D) {
    g.textAlign = 'center'
    g.font = '800 20px system-ui, sans-serif'
    for (const p of this.list) { g.globalAlpha = 1 - p.t; g.fillStyle = p.c; g.fillText(p.text, p.x, p.y - p.t * 40) }
    g.globalAlpha = 1
  }
}

/** The inside of a booth: a striped back wall, a row of bulbs and the counter. */
function backdrop(g: CanvasRenderingContext2D, t: number, a: string, b: string) {
  const grd = g.createLinearGradient(0, 0, 0, CH)
  grd.addColorStop(0, '#1a1030')
  grd.addColorStop(1, '#0d1f2a')
  g.fillStyle = grd
  g.fillRect(0, 0, CW, CH)
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? a : b; g.globalAlpha = 0.18; g.fillRect(i * 40, 0, 40, CH) }
  g.globalAlpha = 1
  // Awning
  for (let i = 0; i < 12; i++) {
    g.fillStyle = i % 2 ? a : '#fff6e8'
    g.beginPath(); g.moveTo(i * 40, 0); g.lineTo(i * 40 + 40, 0); g.lineTo(i * 40 + 40, 16); g.quadraticCurveTo(i * 40 + 20, 30, i * 40, 16); g.fill()
  }
  for (let i = 0; i < 16; i++) {
    const on = Math.sin(t * 6 + i * 0.9) > -0.2
    g.fillStyle = on ? '#fff1b8' : '#7a6a4a'
    g.beginPath(); g.arc(15 + i * 30, 34, 3.4, 0, 7); g.fill()
    if (on) { g.globalAlpha = 0.25; g.beginPath(); g.arc(15 + i * 30, 34, 8, 0, 7); g.fill(); g.globalAlpha = 1 }
  }
}
function hud(g: CanvasRenderingContext2D, left: string, right: string) {
  g.font = '700 14px system-ui, sans-serif'
  g.fillStyle = '#0008'
  g.fillRect(0, CH - 26, CW, 26)
  g.fillStyle = '#fff'
  g.textAlign = 'left'; g.fillText(left, 10, CH - 8)
  g.textAlign = 'right'; g.fillText(right, CW - 10, CH - 8)
}

/**
 * Ring Toss: flick up to throw. How hard you flick sets how far it flies, the wind pushes it sideways,
 * and a ring only counts if it drops right over a bottle neck. Gold bottles count twice.
 */
function rings(): Booth {
  const bits = new Bits()
  const pops = new Pops()
  let t = 0
  let left = 7
  let score = 0
  let wind = rnd(-1, 1)
  let flick: { x: number; y: number; t: number } | null = null
  let ring: { x0: number; dx: number; depth: number; k: number } | null = null
  const ROWS = [0.35, 0.6, 0.85]
  const depthY = (d: number) => 230 - d * 130
  const depthS = (d: number) => 1 - d * 0.5
  const bottles = ROWS.flatMap((d, r) => Array.from({ length: 5 - r }, (_, i) => ({ d, x: CW / 2 + (i - (4 - r) / 2) * (78 - r * 12), gold: Math.random() < 0.18, on: 0 })))
  const b: Booth = {
    status: 'Flick up to throw. Need 4 points.', sound: null, end: '',
    step(dt, p) {
      t += dt
      bits.step(dt); pops.step(dt)
      if (!ring && left > 0) {
        if (p.pressed) flick = { x: p.x, y: p.y, t }
        if (p.released && flick) {
          const dy = flick.y - p.y
          const dur = Math.max(0.05, t - flick.t)
          if (dy > 20) {
            const power = clamp((dy / dur) / 1400, 0.1, 1.1)
            ring = { x0: flick.x, dx: (p.x - flick.x) * 0.9 + wind * 55, depth: power, k: 0 }
            left--
            b.sound = 'tap'
          }
          flick = null
        }
      }
      if (ring) {
        ring.k += dt / 0.75
        if (ring.k >= 1) {
          const x = ring.x0 + ring.dx
          const hit = bottles.find((o) => Math.abs(o.d - ring!.depth) < 0.09 && Math.abs(o.x - x) < 15 * depthS(o.d))
          if (hit) {
            const pts = hit.gold ? 2 : 1
            score += pts; hit.on++
            bits.burst(x, depthY(hit.d) - 40, hit.gold ? ['#ffd166', '#fff'] : BRIGHT, 18)
            pops.add(x, depthY(hit.d) - 60, `+${pts}`, hit.gold ? '#ffd166' : '#fff')
            b.sound = 'good'
          } else {
            bits.burst(x, depthY(clamp(ring.depth, 0, 1)) - 10, '#c9a24a', 8, 90)
            pops.add(x, depthY(clamp(ring.depth, 0, 1)) - 30, ring.depth > 1 ? 'Too far' : 'Clink', '#cfd8e0')
            b.sound = 'tap'
          }
          ring = null
          wind = rnd(-1, 1)
          if (score >= 4) b.end = 'won'
          else if (left <= 0) b.end = 'lost'
        }
      }
      b.status = `Points ${score} of 4. Rings left ${left}`
    },
    draw(g) {
      backdrop(g, t, '#ff5d8f', '#2c1c40')
      // Shelves
      for (const d of [...ROWS].reverse()) { g.fillStyle = '#5a3a28'; g.fillRect(40 + d * 60, depthY(d) + 2, CW - 80 - d * 120, 8 * depthS(d)) }
      for (const o of [...bottles].sort((a, c) => c.d - a.d)) {
        const s = depthS(o.d)
        const y = depthY(o.d)
        g.fillStyle = o.gold ? '#f2bf2f' : '#2f8f5f'
        g.fillRect(o.x - 12 * s, y - 48 * s, 24 * s, 48 * s)
        g.fillRect(o.x - 5 * s, y - 70 * s, 10 * s, 24 * s)
        g.fillStyle = '#ffffff55'
        g.fillRect(o.x - 8 * s, y - 44 * s, 4 * s, 36 * s)
        for (let i = 0; i < o.on; i++) { g.strokeStyle = BRIGHT[i % 6]; g.lineWidth = 4 * s; g.beginPath(); g.ellipse(o.x, y - 30 * s - i * 6 * s, 16 * s, 5 * s, 0, 0, 7); g.stroke() }
      }
      // Wind flag
      g.fillStyle = '#fff'
      g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'center'
      g.fillText('Wind', CW - 48, 62)
      g.strokeStyle = '#5fd3ff'; g.lineWidth = 4
      g.beginPath(); g.moveTo(CW - 48, 80); g.lineTo(CW - 48 + wind * 34, 80); g.stroke()
      g.beginPath(); g.moveTo(CW - 48 + wind * 34, 80); g.lineTo(CW - 48 + wind * 26, 74); g.moveTo(CW - 48 + wind * 34, 80); g.lineTo(CW - 48 + wind * 26, 86); g.stroke()
      if (ring) {
        const d = ring.depth * ring.k
        const x = ring.x0 + ring.dx * ring.k
        const y = depthY(d) - 40 - Math.sin(ring.k * Math.PI) * 120
        const s = depthS(clamp(d, 0, 1.2))
        g.strokeStyle = '#ffd166'; g.lineWidth = 6 * s
        g.beginPath(); g.ellipse(x, y, 20 * s, 7 * s + Math.abs(Math.sin(ring.k * 18)) * 6 * s, ring.k * 3, 0, 7); g.stroke()
      } else if (left > 0) {
        g.strokeStyle = '#ffd166'; g.lineWidth = 6
        g.beginPath(); g.ellipse(flick ? flick.x : CW / 2, 278, 22, 8, 0, 0, 7); g.stroke()
      }
      bits.draw(g); pops.draw(g)
      hud(g, `Points ${score} / 4`, `Rings ${left}`)
    },
  }
  return b
}

/**
 * Duck Shoot: three lanes of ducks swim both ways at different speeds. Gold ducks are worth three,
 * penguins cost you two. Twelve gel shots, then a short reload.
 */
function ducks(): Booth {
  const bits = new Bits()
  const pops = new Pops()
  let t = 0
  let score = 0
  let ammo = 12
  let reload = 0
  let combo = 0
  const time = 30
  const LANES = [{ y: 112, v: 70, dir: 1 }, { y: 172, v: 110, dir: -1 }, { y: 232, v: 150, dir: 1 }]
  type Target = { lane: number; x: number; kind: 'duck' | 'gold' | 'peng'; hit: number }
  const targets: Target[] = []
  const spawn = (lane: number, x?: number) => {
    const r = Math.random()
    targets.push({ lane, x: x ?? (LANES[lane].dir > 0 ? -40 : CW + 40), kind: r < 0.12 ? 'gold' : r < 0.3 ? 'peng' : 'duck', hit: 0 })
  }
  for (let l = 0; l < 3; l++) for (let i = 0; i < 4; i++) spawn(l, i * 130 + l * 40)
  const b: Booth = {
    status: '', sound: null, end: '',
    step(dt, p) {
      t += dt
      bits.step(dt); pops.step(dt)
      if (reload > 0 && (reload -= dt) <= 0) ammo = 12
      for (const o of targets) {
        const L = LANES[o.lane]
        o.x += L.dir * L.v * (1 + t / 40) * dt
        if (o.hit) o.hit += dt
      }
      for (let i = targets.length - 1; i >= 0; i--) {
        const o = targets[i]
        if (o.x < -60 || o.x > CW + 60 || o.hit > 0.5) { targets.splice(i, 1); spawn(o.lane) }
      }
      if (p.pressed) {
        if (ammo <= 0) { b.sound = 'tap'; return }
        ammo--
        if (!ammo) reload = 1.2
        const o = targets.find((x) => !x.hit && Math.hypot(x.x - p.x, LANES[x.lane].y - 8 - p.y) < 26)
        if (o) {
          o.hit = 0.001
          const pts = o.kind === 'gold' ? 3 : o.kind === 'peng' ? -2 : 1
          combo = pts > 0 ? combo + 1 : 0
          const bonus = combo >= 4 ? 1 : 0
          score = Math.max(0, score + pts + bonus)
          bits.burst(o.x, LANES[o.lane].y - 8, o.kind === 'peng' ? ['#fff', '#1b1c20'] : ['#5ff0b0', '#bdf8e4', '#ffd166'], 16)
          pops.add(o.x, LANES[o.lane].y - 30, pts < 0 ? `${pts}` : `+${pts + bonus}${bonus ? ' combo' : ''}`, pts < 0 ? '#ff6b6b' : o.kind === 'gold' ? '#ffd166' : '#fff')
          b.sound = pts < 0 ? 'bad' : 'good'
        } else { combo = 0; bits.burst(p.x, p.y, '#5ff0b0', 6, 60, 100); b.sound = 'tap' }
      }
      const rest = time - t
      if (score >= 14) b.end = 'won'
      else if (rest <= 0) b.end = 'lost'
      b.status = `Score ${score} of 14. ${Math.ceil(Math.max(0, rest))}s left`
    },
    draw(g) {
      backdrop(g, t, '#ffd166', '#1c2c40')
      LANES.forEach((L, i) => {
        // Water in front of each lane
        g.fillStyle = ['#2c6fa8', '#2a63a0', '#245a95'][i]
        g.beginPath(); g.moveTo(0, L.y + 6)
        for (let x = 0; x <= CW; x += 20) g.lineTo(x, L.y + 6 + Math.sin(x / 30 + t * 3 * L.dir + i) * 4)
        g.lineTo(CW, L.y + 30); g.lineTo(0, L.y + 30); g.fill()
      })
      for (const o of targets) {
        const L = LANES[o.lane]
        const bob = Math.sin(t * 5 + o.x / 40) * 3
        const flip = o.hit ? Math.min(1, o.hit * 4) : 0
        g.save(); g.translate(o.x, L.y - 8 + bob); g.scale(L.dir, 1 - flip)
        if (o.kind === 'peng') {
          g.fillStyle = '#1b1c20'; g.beginPath(); g.ellipse(0, 0, 16, 22, 0, 0, 7); g.fill()
          g.fillStyle = '#fff'; g.beginPath(); g.ellipse(2, 4, 10, 15, 0, 0, 7); g.fill()
          g.fillStyle = '#ff8f3d'; g.fillRect(8, -8, 10, 4)
        } else {
          g.fillStyle = o.kind === 'gold' ? '#f2bf2f' : '#ffe066'
          g.beginPath(); g.ellipse(0, 4, 24, 14, 0, 0, 7); g.fill()
          g.beginPath(); g.arc(16, -12, 10, 0, 7); g.fill()
          g.fillStyle = '#ff8f3d'; g.fillRect(24, -14, 10, 5)
          g.fillStyle = '#1b1c20'; g.fillRect(18, -15, 3, 3)
          if (o.kind === 'gold') { g.strokeStyle = '#fff6c4'; g.lineWidth = 2; g.stroke() }
        }
        g.restore()
      }
      bits.draw(g); pops.draw(g)
      // Ammo
      for (let i = 0; i < 12; i++) { g.fillStyle = i < ammo ? '#5ff0b0' : '#ffffff22'; g.beginPath(); g.arc(14 + i * 13, 62, 4.5, 0, 7); g.fill() }
      if (reload > 0) { g.fillStyle = '#fff'; g.font = '700 13px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('Reloading…', 180, 66) }
      hud(g, `Score ${score} / 14${combo >= 3 ? `  Combo x${combo}` : ''}`, `${Math.ceil(Math.max(0, time - t))}s`)
    },
  }
  return b
}

/**
 * Balloon Pop: the aim sways. Hold to steady it while your breath lasts, let go to throw. Star
 * balloons pop the ones next to them, and some balloons drift.
 */
function darts(): Booth {
  const bits = new Bits()
  const pops = new Pops()
  let t = 0
  let left = 9
  let popped = 0
  let breath = 1
  let holding = false
  let ax = CW / 2
  let ay = 150
  let fly: { x: number; y: number; k: number } | null = null
  const balloons = Array.from({ length: 15 }, (_, i) => ({ x0: 80 + (i % 5) * 80, y: 92 + Math.floor(i / 5) * 62, c: BRIGHT[i % 6], star: Math.random() < 0.14, drift: Math.random() < 0.3 ? rnd(-1, 1) : 0, pop: 0 }))
  const at = (o: (typeof balloons)[number]) => o.x0 + Math.sin(t * 0.9 + o.y) * 24 * o.drift
  const popOne = (o: (typeof balloons)[number]) => { o.pop = 1; popped++; bits.burst(at(o), o.y, [o.c, '#fff'], 14, 140) }
  const b: Booth = {
    status: '', sound: null, end: '',
    step(dt, p) {
      t += dt
      bits.step(dt); pops.step(dt)
      if (p.pressed && !fly && left > 0) holding = true
      const steady = holding && breath > 0
      if (holding) breath = Math.max(0, breath - dt * 0.55)
      else breath = Math.min(1, breath + dt * 0.35)
      const sway = steady ? 0.18 : 1
      ax = CW / 2 + (Math.sin(t * 1.3) * 170 + Math.sin(t * 3.7) * 30) * sway + (steady ? (p.x - CW / 2) * 0.6 : 0)
      ay = 150 + (Math.cos(t * 1.9) * 70 + Math.sin(t * 5.1) * 12) * sway
      if (p.released && holding) {
        holding = false
        if (!fly && left > 0) { fly = { x: ax, y: ay, k: 0 }; left--; b.sound = 'tap' }
      }
      if (fly) {
        fly.k += dt / 0.3
        if (fly.k >= 1) {
          const y = fly.y + 6
          const o = balloons.find((x) => !x.pop && Math.hypot(at(x) - fly!.x, x.y - y) < 26)
          if (o) {
            popOne(o)
            let n = 1
            if (o.star) for (const q of balloons) if (!q.pop && Math.hypot(at(q) - at(o), q.y - o.y) < 90) { popOne(q); n++ }
            pops.add(at(o), o.y - 30, n > 1 ? `Star! +${n}` : '+1', o.star ? '#ffd166' : '#fff')
            b.sound = n > 1 ? 'big' : 'good'
          } else { pops.add(fly.x, y, 'Thunk', '#cfd8e0'); b.sound = 'tap' }
          fly = null
          if (popped >= 9) b.end = 'won'
          else if (left <= 0) b.end = 'lost'
        }
      }
      b.status = `Popped ${popped} of 9. Darts ${left}`
    },
    draw(g) {
      backdrop(g, t, '#5fd3ff', '#1a2440')
      g.fillStyle = '#8a5a36'; g.fillRect(40, 56, CW - 80, 216)
      g.fillStyle = '#6b4330'; for (let i = 0; i < 8; i++) g.fillRect(40, 60 + i * 28, CW - 80, 2)
      for (const o of balloons) {
        if (o.pop) continue
        const x = at(o)
        g.fillStyle = o.c
        g.beginPath(); g.ellipse(x, o.y, 22, 27, 0, 0, 7); g.fill()
        g.fillStyle = '#ffffff66'; g.beginPath(); g.ellipse(x - 7, o.y - 9, 5, 8, -0.4, 0, 7); g.fill()
        if (o.star) { g.fillStyle = '#fff'; g.font = '700 16px system-ui'; g.textAlign = 'center'; g.fillText('★', x, o.y + 6) }
        g.strokeStyle = '#ffffff88'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, o.y + 27); g.lineTo(x + 3, o.y + 40); g.stroke()
      }
      if (fly) {
        const s = 1.6 - fly.k * 0.8
        g.fillStyle = '#e8edf5'; g.fillRect(fly.x - 2 * s, fly.y - 2 * s + (1 - fly.k) * 60, 4 * s, 18 * s)
        g.fillStyle = '#ff5d8f'; g.fillRect(fly.x - 5 * s, fly.y + 12 * s + (1 - fly.k) * 60, 10 * s, 6 * s)
      } else if (left > 0) {
        g.strokeStyle = holding && breath > 0 ? '#5ff0b0' : '#fff'
        g.lineWidth = 3
        g.beginPath(); g.arc(ax, ay, 13, 0, 7); g.moveTo(ax - 22, ay); g.lineTo(ax - 8, ay); g.moveTo(ax + 8, ay); g.lineTo(ax + 22, ay); g.moveTo(ax, ay - 22); g.lineTo(ax, ay - 8); g.moveTo(ax, ay + 8); g.lineTo(ax, ay + 22); g.stroke()
      }
      // Breath bar
      g.fillStyle = '#ffffff22'; g.fillRect(CW - 130, 52, 110, 8)
      g.fillStyle = breath > 0.3 ? '#5ff0b0' : '#ff6b6b'; g.fillRect(CW - 130, 52, 110 * breath, 8)
      bits.draw(g); pops.draw(g)
      hud(g, `Popped ${popped} / 9   Hold to steady, let go to throw`, `Darts ${left}`)
    },
  }
  return b
}

/**
 * High Striker: first stop the swinging marker in the gold for a clean hit, then tap as fast as you
 * can to put your weight behind it. Clean hit times power sends the puck up. Ring the bell to win.
 */
function strike(): Booth {
  const bits = new Bits()
  const pops = new Pops()
  let t = 0
  let left = 3
  let phase: 'aim' | 'power' | 'fly' = 'aim'
  let aim = 0
  let clean = 0
  let taps = 0
  let powerT = 0
  let puck = 0
  let target = 0
  let flyT = 0
  const WORDS = ['Wimpy', 'Not bad', 'Strong', 'Mighty', 'HERO']
  const b: Booth = {
    status: '', sound: null, end: '',
    step(dt, p) {
      t += dt
      bits.step(dt); pops.step(dt)
      if (phase === 'aim') {
        aim = Math.sin(t * (2.6 + (3 - left) * 0.7))
        if (p.pressed) { clean = clamp(1 - Math.abs(aim) * 1.25, 0, 1); phase = 'power'; powerT = 1.6; taps = 0; b.sound = 'tap' }
      } else if (phase === 'power') {
        if (p.pressed) { taps++; b.sound = 'tap' }
        if ((powerT -= dt) <= 0) {
          target = clamp((0.35 + 0.65 * clean) * clamp(taps / 11, 0.2, 1), 0, 1)
          phase = 'fly'; flyT = 0; puck = 0
        }
      } else {
        flyT += dt
        const k = Math.sin(clamp(flyT / 0.9, 0, 1) * Math.PI)
        puck = target * (flyT < 0.45 ? Math.sin((flyT / 0.45) * Math.PI / 2) : k)
        if (flyT >= 0.45 && flyT - dt < 0.45) {
          const word = WORDS[Math.min(4, Math.floor(target * 4.99))]
          pops.add(CW / 2 + 90, 270 - target * 220, word, target > 0.97 ? '#ffd166' : '#fff')
          if (target > 0.97) { bits.burst(CW / 2, 42, ['#ffd166', '#ff5d8f', '#5fd3ff', '#fff'], 40, 240); b.sound = 'big' } else b.sound = 'bad'
        }
        if (flyT > 1.1) {
          left--
          if (target > 0.97) b.end = 'won'
          else if (left <= 0) b.end = 'lost'
          phase = 'aim'; puck = 0
        }
      }
      b.status = phase === 'aim' ? `Tap when the marker is in the gold. Swings ${left}` : phase === 'power' ? `Tap tap tap! ${taps}` : `Swings ${left}`
    },
    draw(g) {
      backdrop(g, t, '#ff8f3d', '#241c30')
      const x = CW / 2
      // Tower with marks
      g.fillStyle = '#2b2f36'; g.fillRect(x - 18, 50, 36, 230)
      for (let i = 0; i < 5; i++) { const y = 270 - (i / 4) * 210; g.fillStyle = BRIGHT[i]; g.fillRect(x - 18, y - 2, 36, 4); g.fillStyle = '#fff'; g.font = '600 11px system-ui'; g.textAlign = 'right'; g.fillText(WORDS[i], x - 26, y + 4) }
      g.fillStyle = '#f2bf2f'; g.beginPath(); g.arc(x, 38, 18, Math.PI, 0); g.lineTo(x + 18, 44); g.lineTo(x - 18, 44); g.fill()
      g.fillStyle = '#c83313'; g.fillRect(x - 14, 270 - puck * 222, 28, 12)
      // Base and mallet
      g.fillStyle = '#5a3a28'; g.fillRect(x - 50, 280, 100, 12)
      if (phase === 'aim') {
        g.fillStyle = '#ffffff22'; g.fillRect(x + 70, 120, 26, 140)
        g.fillStyle = '#f2bf2f'; g.fillRect(x + 70, 180, 26, 20)
        g.fillStyle = '#fff'; g.fillRect(x + 64, 190 + aim * 68 - 2, 38, 5)
      } else if (phase === 'power') {
        g.fillStyle = '#ffffff22'; g.fillRect(x + 70, 120, 26, 140)
        g.fillStyle = '#ff5d8f'; g.fillRect(x + 70, 260 - clamp(taps / 11, 0, 1) * 140, 26, clamp(taps / 11, 0, 1) * 140)
        g.fillStyle = '#fff'; g.font = '800 18px system-ui'; g.textAlign = 'center'; g.fillText('TAP!', x + 83, 110)
      }
      bits.draw(g); pops.draw(g)
      hud(g, phase === 'aim' ? 'Stop the marker in the gold' : phase === 'power' ? 'Tap fast for power' : '', `Swings ${left}`)
    },
  }
  return b
}

export const BOOTHS: Record<CarnivalGame, () => Booth> = { rings, ducks, darts, strike }
export const BOOTH_HOW: Record<CarnivalGame, string> = {
  rings: 'Flick up from the ring to throw it. A harder flick goes further back, and watch the wind. Gold bottles count twice. Get 4 points with 7 rings.',
  ducks: 'Tap the ducks to splat them. Gold ducks are worth 3, penguins take 2 away, and four hits in a row earn a bonus. Score 14 in 30 seconds.',
  darts: 'The aim sways. Hold to steady it while your breath lasts and let go to throw. Star balloons pop their neighbours. Pop 9 with 9 darts.',
  strike: 'Stop the marker in the gold for a clean hit, then tap as fast as you can. Ring the bell in 3 swings.',
}
