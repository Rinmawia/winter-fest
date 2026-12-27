import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { loadLocal, saveLocal } from '../lib/cookies.ts'
import { get, set, useStore } from '../lib/store.ts'
import { rectOf } from '../lib/rect.ts'

/**
 * First-time tour: one tip at a time, each pointing at a real button with a ring around it.
 * Next goes to the next tip, Skip jumps past the rest of a topic, Skip all ends it. Seen once per device,
 * and Settings can start it again.
 */
type Step = { topic: string; target?: string; title: string; text: (touch: boolean) => string; before?: () => void }

const TAP = (touch: boolean) => (touch ? 'Tap' : 'Click')
const STEPS: Step[] = [
  { topic: 'hi', title: 'Welcome to Winter Fest', text: () => 'Here is a quick look at the buttons. It takes less than a minute.' },
  { topic: 'move', title: 'Walking around', text: (t) => (t ? 'Move with the stick on the left and drag anywhere else to look around. The big round button jumps.' : 'Walk with WASD or the arrow keys, move the mouse to look around (at the side of the screen the view keeps turning), and press Space to jump.') },
  { topic: 'phone', target: 'phone', title: 'Your phone', before: () => set({ phone: null, bag: false, emotes: false }), text: (t) => `${TAP(t)} here to open your phone. Every app lives in it: map, camera, snaps, messages and more.` },
  { topic: 'phone', target: 'Settings', title: 'Settings', before: () => set({ phone: 'home' }), text: () => 'Sound, graphics, snow and light, name tags and the size of text: each has its own page in here.' },
  { topic: 'phone', target: 'graphics', title: 'Graphics', before: () => set({ phone: 'settings', settings: 'graphics' }), text: () => 'You can change graphics here. Auto picks what suits this device. Go lower if things feel choppy.' },
  { topic: 'phone', target: 'Avatar', title: 'Your avatar', before: () => set({ phone: 'home' }), text: () => 'You can edit your avatar here: face, hair and clothes. The Outfits tab has ready-made sets and your saved looks.' },
  { topic: 'phone', target: 'Camera', title: 'Camera and snaps', before: () => set({ phone: 'home' }), text: () => 'Take photos and selfies with the camera. Post them to Snaps for everyone at the fest to see.' },
  { topic: 'bag', target: 'bag', title: 'Your inventory', before: () => set({ phone: null }), text: (t) => `This is your inventory. Things you buy or win are kept here. ${TAP(t)} one to hold it or use it.` },
  { topic: 'emotes', target: 'emotes', title: 'Emotes', before: () => set({ phone: null, bag: false }), text: () => 'Wave, dance and pose here. You can find more emotes in the store.' },
  { topic: 'chat', target: 'chat', title: 'Chat', before: () => set({ emotes: false }), text: () => 'Talk to everyone at the fest. Messages to one person are in the phone.' },
  { topic: 'people', target: 'players', title: 'People here', text: () => 'See who is at the fest, message them, or save them to your contacts.' },
  { topic: 'me', target: 'me', title: 'You and your coins', text: () => 'Your name and coins. Open it for your account, daily coins and the store.' },
  { topic: 'end', title: 'You are all set', text: () => 'Have fun at the fest! You can see this tour again any time from Settings.' },
]

const KEY = 'tour1'
let kick: (() => void) | null = null
/** Starts the tour again, from Settings. */
export function startTour() { kick?.() }

type Box = { x: number; y: number; w: number; h: number }

export function Tour() {
  const touch = useStore((s) => s.touch)
  const online = useStore((s) => s.conn === 'online')
  const busy = useStore((s) => s.loading || s.modal !== null || s.festive !== null || s.card !== null || s.reveals.length > 0)
  const [step, setStep] = useState<number | null>(null)
  const [box, setBox] = useState<Box | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const [cardH, setCardH] = useState(170)

  useEffect(() => { set({ touring: step !== null }); return () => set({ touring: false }) }, [step])
  useEffect(() => { kick = () => setStep(0); return () => { kick = null } }, [])
  // First visit: wait until the fest has loaded and nothing else is on screen
  useEffect(() => {
    if (step !== null || !online || busy || loadLocal(KEY, false)) return
    const t = setTimeout(() => setStep(0), 1800)
    return () => clearTimeout(t)
  }, [online, busy, step])

  const end = () => {
    saveLocal(KEY, true)
    setStep(null)
    setBox(null)
    if (get().phone === 'settings' || get().phone === 'home') set({ phone: null })
  }
  const goTo = (i: number) => (i >= STEPS.length ? end() : setStep(i))
  const skipTopic = () => {
    if (step === null) return
    let i = step + 1
    while (i < STEPS.length && STEPS[i].topic === STEPS[step].topic) i++
    goTo(i)
  }

  // Follow the button the tip points at; a tip whose button is not on screen (in a match, say) passes by itself
  useEffect(() => {
    if (step === null) return
    const s = STEPS[step]
    s.before?.()
    setBox(null)
    if (!s.target) return
    const born = performance.now()
    let raf = 0
    let shown = false
    const look = () => {
      const el = [...document.querySelectorAll<HTMLElement>(`[data-tour="${s.target}"]`)].find((e) => e.offsetParent !== null || e.getClientRects().length)
      // Inside the phone the button may sit further down its list
      if (el && !shown) { shown = true; if (el.closest('.phone')) el.scrollIntoView({ block: 'center' }) }
      const r = el && rectOf(el)
      if (r && r.width > 0) {
        setBox((b) => (b && Math.abs(b.x - r.x) < 0.5 && Math.abs(b.y - r.y) < 0.5 && Math.abs(b.w - r.width) < 0.5 && Math.abs(b.h - r.height) < 0.5 ? b : { x: r.x, y: r.y, w: r.width, h: r.height }))
      } else if (performance.now() - born > 900) return goTo(step + 1)
      raf = requestAnimationFrame(look)
    }
    raf = requestAnimationFrame(look)
    return () => cancelAnimationFrame(raf)
  }, [step])

  useLayoutEffect(() => { if (card.current) setCardH(card.current.offsetHeight) }, [step, box])

  if (step === null) return null
  const s = STEPS[step]
  const last = step === STEPS.length - 1
  // The card is zoomed like the rest of the HUD; the ring and the maths are in screen pixels
  const z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1
  const vw = innerWidth
  const vh = innerHeight
  const W = Math.min(320 * z, vw - 24)
  const H = cardH * z
  const pad = 8
  let style: React.CSSProperties
  let arrow: 'up' | 'down' | null = null
  if (s.target && box) {
    const below = box.y + box.h + pad + 14 + H < vh - 8
    const above = box.y - pad - 14 - H > 8
    const top = below || !above ? Math.min(box.y + box.h + pad + 14, vh - H - 8) : box.y - pad - 14 - H
    arrow = below || !above ? 'up' : 'down'
    const left = Math.max(12, Math.min(vw - W - 12, box.x + box.w / 2 - W / 2))
    style = { top: top / z, left: left / z, width: W / z, '--ax': `${Math.max(18, Math.min(W - 18, box.x + box.w / 2 - left)) / z}px` } as React.CSSProperties
  } else style = { top: Math.max(12, vh / 2 - H / 2) / z, left: (vw - W) / 2 / z, width: W / z }
  if (s.target && !box) return null

  return (
    <div className="tour" role="dialog" aria-label="Tour">
      {box ? <div className="tour-ring" style={{ left: box.x - pad, top: box.y - pad, width: box.w + pad * 2, height: box.h + pad * 2 }} /> : <div className="tour-dim" />}
      <div ref={card} className={`tour-card panel${arrow ? ` arrow-${arrow}` : ''}`} style={style}>
        <small className="tour-count">{step + 1} of {STEPS.length}</small>
        <b>{s.title}</b>
        <p>{s.text(touch)}</p>
        <div className="tour-btns">
          {!last && <button className="btn line" onClick={end}>Skip all</button>}
          {!last && step > 0 && <button className="btn line" onClick={skipTopic}>Skip</button>}
          <button className="btn primary" onClick={() => goTo(step + 1)}>{last ? 'Let’s go' : step === 0 ? 'Show me' : 'Next'}</button>
        </div>
      </div>
    </div>
  )
}
