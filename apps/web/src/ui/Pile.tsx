import { type AvatarLook, COLORS, DEFAULT_LOOK, type LegendId, type PileThing, type Slot, TINTS, legendOf, nameOf, pieceOf, priceOf } from '@winter-fest/shared'
import { type PointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { send } from '../lib/net.ts'
import { type MyPile, goneFrom, keepGone } from '../lib/pile.ts'
import { serverNow } from '../lib/runtime.ts'
import { buyFind } from '../lib/shop.ts'
import { set, useStore } from '../lib/store.ts'
import { LEGEND_LOOKS, tryOn } from './Editor.tsx'
import { Figure, Piece } from './Face.tsx'
import { Icon } from './Icon.tsx'

const off = (t: PileThing) => Math.round((1 - t.price! / priceOf(t.key)!) * 100)
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** The secondhand pile: swipe the clothes away, and buy what turns up in between. */
export function PileGame() {
  const pile = useStore((s) => s.pile)
  const [, tick] = useState(0)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!pile) { const t = setTimeout(() => setSlow(true), 4000); return () => clearTimeout(t) }
    const t = setTimeout(() => tick((n) => n + 1), Math.max(0, pile.next - serverNow()) + 300)
    return () => clearTimeout(t)
  }, [pile])
  if (!pile) return slow ? <button className="btn primary" onClick={() => { setSlow(false); send({ t: 'pile' }) }}>Try again</button> : <p>Rolling up your sleeves…</p>
  return <Dig key={pile.at} pile={pile} />
}

/** Where each thing lies in the heap, always the same for the same pile. */
function lay({ things, at }: MyPile) {
  let s = (at % 2147483646) + 1
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  r()
  return things.map((t, i) => {
    const a = i * 2.39996 + r()
    // The ones on top lie near the middle
    const out = Math.sqrt((i + 0.6) / things.length) * 33
    const slot = pieceOf(t.key)?.slot
    // A skin is hidden in a golden cloth, which is all you see of it in the heap
    const [show, id]: [Slot, string] = slot ? [slot, pieceOf(t.key)!.id] : ['outer', 'poncho']
    const color = !slot ? '#f2bf2f' : t.price ? DEFAULT_LOOK.colors[slot] : COLORS[slot] ? TINTS[Math.floor(r() * TINTS.length)] : undefined
    const look: AvatarLook = { ...DEFAULT_LOOK, colors: { ...DEFAULT_LOOK.colors, ...(color && { [show]: color }) } }
    return { x: 50 + Math.cos(a) * out, y: 52 + Math.sin(a) * out * 0.9, turn: Math.round(r() * 130 - 65), show, id, look }
  })
}

function Dig({ pile }: { pile: MyPile }) {
  const [gone, setGone] = useState(() => goneFrom(pile.at))
  const [found, setFound] = useState<number | null>(null)
  const coins = useStore((s) => s.coins)
  const spots = useMemo(() => lay(pile), [pile])
  const heap = useRef<HTMLDivElement>(null)
  const flying = useRef(new Set<number>())
  const drag = useRef<{ i: number; el: HTMLElement; x: number; y: number; at: number; dx: number; dy: number } | null>(null)
  const left = pile.things.length - gone.length
  const finds = pile.things.map((t, i) => ({ t, i })).filter(({ t, i }) => t.price && gone.includes(i) && i !== found)
  const over = pile.next <= serverNow()

  const toss = (i: number, el: HTMLElement, dx: number, dy: number) => {
    if (flying.current.has(i) || gone.includes(i)) return
    flying.current.add(i)
    const t = pile.things[i]
    const land = () => { flying.current.delete(i); setGone((g) => { const next = [...g, i]; keepGone(pile.at, next); return next }) }
    if (t.price) {
      const skin = legendOf(t.key)
      blip(skin ? 'jackpot' : 'good')
      navigator.vibrate?.(skin ? [30, 40, 60] : 25)
      setFound(i)
      return land()
    }
    blip('swoosh')
    const far = Math.max(1, Math.hypot(dx, dy))
    const go = heap.current!.clientWidth * 1.15
    const turn = `rotate(${spots[i].turn}deg)`
    const a = el.animate([{ transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) ${turn}` }, { transform: `translate(-50%, -50%) translate(${(dx / far) * go}px, ${(dy / far) * go}px) rotate(${spots[i].turn + (dx < 0 ? -160 : 160)}deg)` }], { duration: 300, easing: 'ease-out', fill: 'forwards' })
    a.onfinish = land
  }
  const down = (e: PointerEvent<HTMLButtonElement>, i: number) => {
    if (drag.current || flying.current.has(i)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { i, el: e.currentTarget, x: e.clientX, y: e.clientY, at: performance.now(), dx: 0, dy: 0 }
    e.currentTarget.classList.add('held')
    blip('rustle')
  }
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.el !== e.currentTarget) return
    d.dx = e.clientX - d.x
    d.dy = e.clientY - d.y
    d.el.style.transform = `translate(-50%, -50%) translate(${d.dx}px, ${d.dy}px) rotate(${spots[d.i].turn}deg)`
  }
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.el !== e.currentTarget) return
    drag.current = null
    d.el.classList.remove('held')
    const far = Math.hypot(d.dx, d.dy)
    d.el.style.transform = ''
    // A long pull or a quick flick
    if (e.type !== 'pointercancel' && (far > 70 || (far > 18 && far / (performance.now() - d.at) > 0.35))) toss(d.i, d.el, d.dx, d.dy)
  }
  const tossTop = () => {
    const i = pile.things.findIndex((_, k) => !gone.includes(k) && !flying.current.has(k))
    const el = heap.current?.querySelector<HTMLElement>(`[data-i="${i}"]`)
    if (el) toss(i, el, i % 2 ? 60 : -60, -20)
  }
  return (
    <>
      <div className="shop-top">
        <p className="pile-left">{found !== null ? 'Look what turned up!' : left ? 'Swipe the clothes away and see what turns up.' : 'That was the whole pile.'}</p>
        <button className="coin-chip" onClick={() => set({ modal: { k: 'coins' } })}><Icon n="coin" size={18} />{coins.toLocaleString('en-IN')}<b>Top up</b></button>
      </div>
      {(left > 0 || found !== null) && (
        <div ref={heap} className={found !== null ? 'heap open' : 'heap'}>
          {spots.map((p, i) => gone.includes(i) ? null : (
            <button key={i} data-i={i} className={pieceOf(pile.things[i].key) ? 'cloth' : 'cloth gold'} tabIndex={-1} aria-hidden="true" style={{ left: `${p.x}%`, top: `${p.y}%`, zIndex: pile.things.length - i, '--turn': `${p.turn}deg` } as React.CSSProperties}
              onPointerDown={(e) => down(e, i)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><Piece slot={p.show} id={p.id} look={p.look} flat /></button>
          ))}
          {found !== null && <Found t={pile.things[found]} next={() => { setFound(null); blip('tap') }} last={!left} />}
        </div>
      )}
      {left > 0 && found === null && <button className="btn" onClick={tossTop}>Toss the top one<small className="pile-n">{left} left</small></button>}
      {finds.length > 0 && found === null && (
        <section className="pile-finds"><h3>Your finds</h3>
          <ul>{finds.map(({ t, i }) => <li key={i}><Thing t={t} /><div><b>{nameOf(t.key)}</b><Price t={t} /></div><Take t={t} short /></li>)}</ul>
        </section>
      )}
      {found === null && (over ? <button className="btn primary" onClick={() => send({ t: 'pile' })}>Dig through a fresh pile</button>
        : <p className="hint">{left ? `Prices hold until ${clock(pile.next)}. Then a fresh pile comes in.` : `A fresh pile comes in at ${clock(pile.next)}. Your finds stay at this price until then.`}</p>)}
    </>
  )
}

const Thing = ({ t }: { t: PileThing }) => {
  const skin = legendOf(t.key)
  const p = pieceOf(t.key)
  return <span className="show">{skin ? <Figure look={LEGEND_LOOKS[skin as LegendId]} /> : <Piece slot={p!.slot} id={p!.id} look={DEFAULT_LOOK} />}</span>
}
const Price = ({ t }: { t: PileThing }) => <small className="pile-price"><s>{priceOf(t.key)}</s><strong><Icon n="coin" size={15} />{t.price}</strong><em>{off(t)}% off</em></small>

/** Two taps to buy, like in the store, so a swipe never spends coins. */
function Take({ t, short }: { t: PileThing; short?: boolean }) {
  const have = useStore((s) => s.owned.includes(t.key))
  const [sure, setSure] = useState(false)
  useEffect(() => {
    if (!sure) return
    const id = setTimeout(() => setSure(false), 4000)
    return () => clearTimeout(id)
  }, [sure])
  if (have) return <button className="btn" onClick={() => tryOn(t.key)}><Icon n="check" size={16} />Put it on</button>
  return <button className={sure ? 'btn primary sure' : 'btn primary'} aria-label={`Buy ${nameOf(t.key)} for ${t.price} coins`} onClick={() => { if (!sure) return setSure(true); setSure(false); buyFind(t.key, t.price!) }}><Icon n="coin" size={16} />{short ? (sure ? 'Sure?' : 'Buy') : sure ? `Buy for ${t.price}?` : `Buy for ${t.price}`}</button>
}
function Found({ t, next, last }: { t: PileThing; next: () => void; last: boolean }) {
  const skin = legendOf(t.key)
  return (
    <div className={skin ? 'pile-found gold' : 'pile-found'} role="status">
      <div className="pile-card">
        {skin && <em className="pile-rare">Rare find: a legend skin</em>}
        <Thing t={t} />
        <b>{nameOf(t.key)}</b>
        <Price t={t} />
        <Take t={t} />
        <button className="btn" onClick={next}>{last ? 'See your finds' : 'Keep digging'}</button>
      </div>
    </div>
  )
}
