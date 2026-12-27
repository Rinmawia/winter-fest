import { type FestiveCard, type FestiveId, teamOf } from '@winter-fest/shared'
import { useEffect, useMemo, useRef, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { send } from '../lib/net.ts'
import { set, useStore } from '../lib/store.ts'
import { rectOf } from '../lib/rect.ts'

/** The words are Rin's. */
const WORDS: Record<FestiveId, { hi?: string; text: string; from: string }> = {
  christmas: { hi: 'Krismas Chibai,', text: 'nang leh i chhungten he hun hi dam taka in hman theih nan duhsakna kan hlan a che,', from: '- tlangmi.co team' },
  newYear: { text: 'Tun kum hi nang leh i chhungte tan kum tha ber a nih theih nan duhsakna kan hlan a che,', from: '- tlangmi.co team' },
}
/** A moment to look around first. */
const SETTLE_MS = 1200
/** How long the letter takes to rise out of the envelope and come forward. */
const RISE_MS = 700
const RISE_AT = 850
const FULL_MS = 650
/** The coins are safe on the server until they are taken, so a lost connection only means later. */
const PATIENCE_MS = 8000

/**
 * The card for Christmas Day or New Year's Day. It waits until the player is standing in the fest
 * with nothing else going on. The coins come from the server once the letter was read, and
 * gotCoins (lib/shop.ts) then shows them in a gift box.
 */
export function Festive() {
  const due = useStore((s) => s.festive)
  const card = useStore((s) => s.card)
  const free = useStore((s) => s.phase === 'play' && !s.loading && s.conn === 'online' && !s.editing && !s.hideUi && !s.modal && !s.phone && !s.drone && !s.touring && !s.reveals.length && teamOf(s.war, s.myId) < 0)
  useEffect(() => {
    if (!due || card || !free) return
    const t = setTimeout(() => set({ card: due }), SETTLE_MS)
    return () => clearTimeout(t)
  }, [due, card, free])
  return card && <Card key={card.id} card={card} />
}

function Card({ card }: { card: FestiveCard }) {
  const due = useStore((s) => s.festive)
  const online = useStore((s) => s.conn === 'online')
  const [open, setOpen] = useState(false)
  const [read, setRead] = useState(false)
  const [asked, setAsked] = useState(false)
  const [slow, setSlow] = useState(false)
  const letter = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const words = WORDS[card.id]
  const sky = useMemo(() => Array.from({ length: 26 }, () => ({ '--x': `${Math.random() * 100}%`, '--y': `${Math.random() * 100}%`, '--s': `${3 + Math.random() * 5}px`, '--d': `${7 + Math.random() * 8}s`, '--w': `${-Math.random() * 14}s` }) as React.CSSProperties), [])

  useEffect(() => { blip('ping') }, [])

  // The letter is laid out at full size, so its way out of the envelope is worked out from where it ends up
  useEffect(() => {
    if (!open) return
    blip('rustle')
    const el = letter.current!
    const env = box.current!.querySelector('.envelope')!
    const z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1
    const to = rectOf(el)
    const from = rectOf(env)
    const small = Math.min((from.width * 0.9) / to.width, (from.height * 0.9) / to.height)
    const x = (from.x + from.width / 2 - to.x - to.width / 2) / z
    const y = (from.y + from.height / 2 - to.y - to.height / 2) / z
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const inside = `translate(${x}px, ${y}px) scale(${small})`
    // Only what has come past the envelope's top edge shows, as the letter is drawn over the envelope
    const eh = from.height / z
    const h = (to.height / z) * small
    const lift = eh / 2 + h * 0.35
    const above = `translate(${x}px, ${y - lift}px) scale(${small})`
    const clip = (up: number) => `inset(-20% -20% ${(1 - (up + (h - eh) / 2) / h) * 100}% -20%)`
    const total = RISE_MS + FULL_MS
    const cut = RISE_MS / total
    const run = el.animate(still ? [{ opacity: 0 }, { opacity: 1 }] : [
      { transform: inside, clipPath: clip(0), easing: 'ease-in-out' },
      { transform: above, clipPath: clip(lift), offset: cut, easing: 'cubic-bezier(.3,1.2,.5,1)' },
      { transform: 'none', clipPath: 'inset(-20% -20% -20% -20%)' },
    ], { duration: still ? 200 : total, delay: still ? 0 : RISE_AT, fill: 'backwards' })
    const swish = setTimeout(() => blip('swoosh'), still ? 0 : RISE_AT)
    const done = setTimeout(() => setRead(true), still ? 200 : RISE_AT + total + 500)
    return () => { run.cancel(); clearTimeout(swish); clearTimeout(done) }
  }, [open])

  const close = () => set({ card: null })
  // Asks again after a dropped connection. Once nothing is due any more the coins have come, here or in another tab.
  useEffect(() => {
    if (!asked) return
    if (!due) return close()
    if (online) send({ t: 'festive' })
  }, [asked, due, online])
  useEffect(() => {
    if (!asked) return
    const t = setTimeout(() => setSlow(true), PATIENCE_MS)
    return () => clearTimeout(t)
  }, [asked])
  const next = () => (!open ? setOpen(true) : read && !asked ? setAsked(true) : undefined)

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) next()
    }
    addEventListener('keydown', kd, true)
    return () => removeEventListener('keydown', kd, true)
  })

  return (
    <div className={`festive ${card.id} ${open ? 'open' : 'sealed'}`} role="dialog" aria-modal="true" aria-label={open ? 'A letter from tlangmi.co' : 'A gift from tlangmi.co'}>
      <div className="festive-sky" aria-hidden="true">{sky.map((s, i) => <i key={i} style={s} />)}</div>
      <div className="festive-box" ref={box}>
        <div className="festive-say"><small>You have mail</small><b>A gift from tlangmi.co</b></div>
        <button className="envelope" aria-label="Open the envelope" disabled={open} onClick={next}>
          <i className="env-back" /><i className="env-front" /><i className="env-flap" /><i className="env-seal"><Star id={card.id} /></i>
        </button>
        <div className="festive-say"><span className="festive-tap">Tap to open</span></div>
        {open && (
          <div className="festive-letter">
            <div className="letter" ref={letter}>
              {card.id === 'christmas' ? <Tree /> : <b className="letter-year">{card.year}</b>}
              {words.hi && <p className="hi">{words.hi}</p>}
              <p>{words.text}</p>
              <footer>{words.from}</footer>
            </div>
            <div className={`festive-next${read ? '' : ' wait'}`}>
              {slow && due ? <><span>The connection is slow. Your gift will be here when you come back.</span><button className="btn" onClick={close}>Later</button></>
                : <button className="btn primary" disabled={!read || asked} onClick={next}>{asked ? 'Getting your gift…' : 'Open your surprise'}</button>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** On the wax seal: a snowflake, or a burst for the new year. */
function Star({ id }: { id: FestiveId }) {
  const arms = id === 'christmas' ? 6 : 8
  return (
    <svg viewBox="-20 -20 40 40" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
      {Array.from({ length: arms }, (_, i) => <path key={i} transform={`rotate(${(i * 360) / arms})`} d={id === 'christmas' ? 'M0 0V-16M-5 -14L0 -9L5 -14' : i % 2 ? 'M0 -6V-11' : 'M0 -4V-17'} />)}
    </svg>
  )
}

function Tree() {
  return (
    <svg className="letter-art" viewBox="0 0 64 64" aria-hidden="true">
      <path fill="#8a5a2b" d="M28 52h8v8h-8z" />
      <path fill="currentColor" d="M32 8 46 26h-6l11 14h-7l10 13H10l10-13h-7l11-14h-6z" />
      <path fill="#f2b632" d="m32 1 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L32 14.4l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z" />
      <g fill="#c83313"><circle cx="27" cy="28" r="2.6" /><circle cx="38" cy="37" r="2.6" /><circle cx="24" cy="46" r="2.6" /></g>
      <g fill="#f2b632"><circle cx="35" cy="22" r="2" /><circle cx="28" cy="38" r="2" /><circle cx="40" cy="48" r="2" /></g>
    </svg>
  )
}
