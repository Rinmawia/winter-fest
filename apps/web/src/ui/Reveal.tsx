import { isItem, legendOf, petOf, pieceOf } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { togglePet } from '../lib/fun.ts'
import { type Reveal, get, set, useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'
import { ThingIcon, wear } from './Inventory.tsx'

/** Wrapped gifts, wheel prizes and booth wins, one at a time, big and in the middle of the screen. */
export function Reveals() {
  const r = useStore((s) => s.reveals[0])
  return r ? <RevealCard key={r.id} r={r} /> : null
}

const TAPS = 3
const COLORS = ['#ff5d8f', '#ffd166', '#4cc9f0', '#80ed99', '#c77dff', '#ffffff', '#ff9f1c']

function RevealCard({ r }: { r: Reveal }) {
  const boxed = r.kind !== 'spin'
  const [stage, setStage] = useState<'box' | 'open'>(boxed ? 'box' : 'open')
  const [taps, setTaps] = useState(0)
  const [count, setCount] = useState(0)
  const fx = useRef<HTMLCanvasElement>(null)
  const pet = r.key ? petOf(r.key) : undefined
  const close = () => set({ reveals: get().reveals.slice(1) })
  const open = () => setStage('open')

  // Booth prizes come in a box that opens by itself; gifts wait for the receiver's taps
  useEffect(() => {
    if (r.kind !== 'booth') return
    blip('rustle')
    const t = setTimeout(() => { blip('pop'); open() }, 850)
    return () => clearTimeout(t)
  }, [r.kind])

  useEffect(() => {
    if (stage !== 'open') return
    blip(r.rare ? 'jackpot' : 'tada')
    const stop = confetti(fx.current!, r.rare ? 260 : 150, !!r.coins && !!r.rare)
    let raf = 0
    if (r.coins) {
      const t0 = performance.now()
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / 1300)
        setCount(Math.round(r.coins! * (1 - (1 - k) ** 3)))
        if (k < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }
    return () => { stop(); cancelAnimationFrame(raf) }
  }, [stage, r.rare, r.coins])

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      if (stage === 'open') close()
      else if (r.kind === 'gift') tapBox()
    }
    addEventListener('keydown', kd, true)
    return () => removeEventListener('keydown', kd, true)
  })

  const tapBox = () => {
    if (stage !== 'box' || r.kind !== 'gift') return
    const n = taps + 1
    setTaps(n)
    if (n < TAPS) return blip('rustle')
    blip('pop')
    setTimeout(open, 160)
  }

  const known = r.key && (isItem(r.key) || petOf(r.key) || pieceOf(r.key) || legendOf(r.key))
  const lead = r.kind === 'gift' ? 'You got' : r.kind === 'booth' ? 'You won' : r.rare ? 'Jackpot!' : 'The wheel gave you'
  return (
    <div
      className={`reveal ${stage}${r.rare ? ' rare' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={stage === 'box' ? 'A wrapped gift' : `${lead} ${r.title}`}
      onClick={stage === 'box' ? tapBox : close}
    >
      <canvas ref={fx} className="reveal-fx" />
      <div className="reveal-rays" aria-hidden="true" />
      <div className="reveal-stage">
        {boxed && (
          <div key={taps} className={`gift-box${taps ? ' shake' : ''}${r.kind === 'booth' && stage === 'box' ? ' wobble' : ''}`} style={{ '--shake': `${4 + taps * 5}deg` } as React.CSSProperties} aria-hidden="true">
            <i className="gb-body" /><i className="gb-ribbon" /><i className="gb-lid"><i className="gb-bow" /></i>
          </div>
        )}
        {stage === 'open' && (
          <div className="reveal-prize">
            {r.coins ? <span className="reveal-coins"><Icon n="coin" size={64} /><b>{count}</b></span> : known ? <ThingIcon k={r.key!} size={132} /> : <Icon n="smile" size={110} />}
          </div>
        )}
      </div>
      {stage === 'box' ? (
        <p className="reveal-hint">
          {r.kind === 'gift' ? <>{r.sub}<b>{taps === TAPS - 1 ? 'One more tap!' : 'Tap to open'}</b><span className="reveal-dots">{Array.from({ length: TAPS }, (_, i) => <i key={i} className={i < taps ? 'on' : ''} />)}</span></> : <b>Opening your prize…</b>}
        </p>
      ) : (
        <div className="reveal-text" onClick={(e) => e.stopPropagation()}>
          <small>{lead}</small>
          <b>{r.coins ? `${r.coins} coins` : r.title}</b>
          {r.sub && <span>{r.sub}</span>}
          <div className="row">
            {r.key && legendOf(r.key) && <button className="btn" onClick={() => { wear(r.key!); close() }}>Wear it now</button>}
            {pet && <button className="btn" onClick={() => { togglePet(pet); close() }}>Bring it along</button>}
            <button className="btn primary" onClick={close}>Nice!</button>
          </div>
        </div>
      )}
    </div>
  )
}

/** A burst of paper from the middle, with `coins` among it for a big win, falling with a little flutter. Returns a stop function. */
function confetti(c: HTMLCanvasElement, n: number, coins = false) {
  const dpr = Math.min(2, devicePixelRatio || 1)
  const w = (c.width = c.clientWidth * dpr)
  const h = (c.height = c.clientHeight * dpr)
  const g = c.getContext('2d')!
  const bits = Array.from({ length: n }, () => {
    const a = Math.random() * Math.PI * 2
    const v = (6 + Math.random() * 14) * dpr
    return { x: w / 2, y: h * 0.42, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 7 * dpr, s: (4 + Math.random() * 6) * dpr, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.5, c: COLORS[(Math.random() * COLORS.length) | 0], round: Math.random() < 0.3, coin: coins && Math.random() < 0.35 }
  })
  let raf = 0
  let last = performance.now()
  const frame = (t: number) => {
    const dt = Math.min(2, (t - last) / 16.7)
    last = t
    g.clearRect(0, 0, w, h)
    let alive = 0
    for (const b of bits) {
      b.vx *= 0.985 ** dt
      b.vy = b.vy * 0.985 ** dt + 0.32 * dpr * dt
      b.x += b.vx * dt + Math.sin(t / 180 + b.r) * 0.6 * dpr
      b.y += b.vy * dt
      b.r += b.vr * dt
      if (b.y > h + 20) continue
      alive++
      g.save()
      g.translate(b.x, b.y)
      g.rotate(b.r)
      g.fillStyle = b.c
      if (b.coin) {
        g.scale(Math.max(0.15, Math.abs(Math.cos(b.r * 1.5))), 1)
        g.fillStyle = '#e09a1a'
        g.beginPath(); g.arc(0, 0, b.s * 1.5, 0, Math.PI * 2); g.fill()
        g.fillStyle = '#ffd84d'
        g.beginPath(); g.arc(0, 0, b.s * 1.1, 0, Math.PI * 2); g.fill()
      } else if (b.round) { g.beginPath(); g.arc(0, 0, b.s / 2, 0, Math.PI * 2); g.fill() }
      else g.fillRect(-b.s / 2, -b.s / 4, b.s, (b.s / 2) * Math.abs(Math.cos(b.r * 2)) + 1)
      g.restore()
    }
    if (alive) raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
  return () => cancelAnimationFrame(raf)
}
