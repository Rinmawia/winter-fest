// Rice beer: blurred, swaying, glitching view and a wobbly walk, wearing off over about 10 s
const RISE_MS = 1500
const CLEAR_MS = 10_000
const ALL_MS = RISE_MS + CLEAR_MS
const MOST_PX = 6

let start = -1e9
let running = false
let glitchUntil = 0
let glitchDx = 0
let badge: HTMLDivElement | null = null

/** How drunk you are right now, 0..1 */
export function drunk(now = performance.now()) {
  const t = now - start
  if (t < 0 || t > ALL_MS) return 0
  return t < RISE_MS ? t / RISE_MS : 1 - (t - RISE_MS) / CLEAR_MS
}

function showBadge(left: number) {
  if (!badge) {
    badge = document.createElement('div')
    badge.className = 'tipsy-badge'
    Object.assign(badge.style, {
      position: 'fixed', bottom: 'calc(env(safe-area-inset-bottom, 0px) + 104px)', left: '50%', transform: 'translateX(-50%)',
      padding: '4px 10px', borderRadius: '999px', background: 'rgba(20,16,40,.55)', backdropFilter: 'blur(6px)',
      color: '#ffe9a8', font: '600 12px/1.2 system-ui, sans-serif', zIndex: '40', pointerEvents: 'none',
    } satisfies Partial<CSSStyleDeclaration>)
    document.body.appendChild(badge)
  }
  badge.textContent = `🍶 Tipsy ${left}s`
}

const layers = () => [...document.querySelectorAll<HTMLElement>('.gl-layer, .css-layer')]

function stop() {
  for (const el of layers()) { el.style.filter = ''; el.style.transform = '' }
  badge?.remove(); badge = null
  running = false
}

import { me } from './runtime.ts'

export const DRUNK_MS = ALL_MS

let outBadge: HTMLDivElement | null = null
let outTimer = 0
/** Your own pass-out: a countdown in the middle of the screen, gone when you wake or are saved (ms 0). */
export function passOut(ms: number) {
  clearInterval(outTimer)
  outBadge?.remove(); outBadge = null
  if (!ms) return
  const end = performance.now() + ms
  outBadge = document.createElement('div')
  Object.assign(outBadge.style, {
    position: 'fixed', top: '38%', left: '50%', transform: 'translate(-50%, -50%)', padding: '12px 18px', borderRadius: '16px',
    background: 'rgba(20,16,40,.7)', backdropFilter: 'blur(6px)', color: '#ffe9a8', font: '600 15px/1.4 system-ui, sans-serif',
    textAlign: 'center', zIndex: '40', pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>)
  document.body.appendChild(outBadge)
  const draw = () => {
    const left = Math.ceil((end - performance.now()) / 1000)
    if (left <= 0 || !outBadge) return passOut(0)
    outBadge.innerHTML = ''
    const a = document.createElement('div'); a.style.fontSize = '20px'; a.textContent = `💤 Passed out ${left}s`
    const b = document.createElement('div'); b.style.opacity = '.85'; b.textContent = 'Too much rice beer. Wait it out, or ask a friend to save you.'
    outBadge.append(a, b)
  }
  draw()
  outTimer = window.setInterval(draw, 250)
}

export function tipsy() {
  start = performance.now()
  me.pose.drunkUntil = start + ALL_MS
  if (running) return
  running = true
  const step = () => {
    const now = performance.now()
    const els = layers()
    const t = now - start
    if (!els.length || t > ALL_MS) return stop()
    const k = drunk(now)
    showBadge(Math.ceil((ALL_MS - t) / 1000))
    // Now and then the picture jumps and the colours tear for a moment
    if (now > glitchUntil + 250 && Math.random() < 0.035 * k) {
      glitchUntil = now + 60 + Math.random() * 120
      glitchDx = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 18) * k
    }
    const glitch = now < glitchUntil
    const px = MOST_PX * k ** 1.3 * (1 + 0.15 * Math.sin(t / 380))
    let filter = px > 0.05 ? `blur(${px.toFixed(2)}px) saturate(${(1 + 0.3 * k).toFixed(2)})` : ''
    if (glitch) filter += ` hue-rotate(${Math.round(60 + Math.random() * 240)}deg) contrast(1.4)`
    // The world sways, a little zoomed so the edges never show
    const rot = k * (2.2 * Math.sin(t / 900) + 0.8 * Math.sin(t / 310))
    const sx = k * 10 * Math.sin(t / 1300) + (glitch ? glitchDx : 0)
    const sy = k * 6 * Math.sin(t / 1700)
    const transform = k > 0.01 ? `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(${(1 + 0.08 * k).toFixed(3)})` : ''
    for (const el of els) { el.style.filter = filter; el.style.transform = transform }
    requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
