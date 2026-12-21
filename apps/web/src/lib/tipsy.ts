/**
 * Rice beer blurs your view (Rin, 2026-12-21): it comes on over a second and a half while you sip, then
 * clears slowly, gone about 10 seconds later. Only your own screen; another sip starts it again.
 */
const RISE_MS = 1500
const CLEAR_MS = 10_000
const MOST_PX = 6
let start = 0
let running = false

export function tipsy() {
  start = performance.now()
  if (running) return
  running = true
  const step = () => {
    const el = document.querySelector<HTMLElement>('.gl-layer')
    const t = performance.now() - start
    if (!el || t > RISE_MS + CLEAR_MS) {
      if (el) el.style.filter = ''
      running = false
      return
    }
    // Up quickly, then an ease-out back to clear, with a gentle sway in how strong it is
    const k = t < RISE_MS ? t / RISE_MS : 1 - (t - RISE_MS) / CLEAR_MS
    const px = MOST_PX * k ** 1.3 * (1 + 0.15 * Math.sin(t / 380))
    el.style.filter = px > 0.05 ? `blur(${px.toFixed(2)}px) saturate(${(1 + 0.3 * k).toFixed(2)})` : ''
    requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
