import { ITEMS, RIDES, ZONE_NAMES } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { EMOTES, aiming, scoped, equip, follow, letGo, playEmote, useHeld, waveLight } from '../lib/actions.ts'
import { send } from '../lib/net.ts'
import { cam, marks, me } from '../lib/runtime.ts'
import { collect, get, set, useStore } from '../lib/store.ts'
import { blip } from '../lib/audio.ts'
import { unlockStream } from '../scene/MainScreen.tsx'
import { Chat } from './Chat.tsx'
import { Icon, ItemIcon } from './Icon.tsx'
import { PhoneButton, ScopeButton, TouchControls } from './Joysticks.tsx'
import { Modals } from './Modals.tsx'
import { Phone } from './Phone.tsx'


export function Hud() {
  const touch = useStore((s) => s.touch)
  const photo = useStore((s) => s.phone === 'camera' || s.phone === 'edit')
  const phone = useStore((s) => s.phone)
  const chatOpen = useStore((s) => s.chatOpen)
  const zone = useStore((s) => s.zone)
  const online = useStore((s) => Object.keys(s.players).length)
  const toasts = useStore((s) => s.toasts)
  const bag = useStore((s) => s.bag)
  const needsTap = useStore((s) => s.needsTap)
  const coins = useStore((s) => s.coins)
  const [emotes, setEmotes] = useState(false)
  return (
    <div className={`hud${touch ? ' touch' : ''}${photo ? ' photo' : ''}`}>
      {!photo && (
        <>
          <div className="top-left">
            <div className="top-row">
              <button className="icon-btn" aria-label={chatOpen ? 'Hide chat' : 'Open chat'} aria-pressed={chatOpen} onClick={() => set({ chatOpen: !chatOpen })}><Icon n="chat" /></button>
              <p className="place"><b>{ZONE_NAMES[zone]}</b><span>{online} here</span></p>
            </div>
            <Chat />
          </div>
          <nav className="top-right" aria-label="Menu">
            <button className="icon-btn" aria-label="Bag" title="Bag (B)" aria-pressed={bag} onClick={() => set({ bag: !bag, phone: null })}><Icon n="bag" /></button>
            <button className="icon-btn" aria-label="Emotes" title="Emotes" aria-pressed={emotes} onClick={() => setEmotes(!emotes)}><Icon n="smile" /></button>
            <button className="icon-btn sky" aria-label="Super chat" title="Super chat" onClick={() => set({ modal: { k: 'super' } })}><Icon n="sky" /></button>
            <button className="coin-pill" aria-label={`${coins} coins. Open the coin shop`} onClick={() => set({ modal: { k: 'coins' } })}><Icon n="coin" size={20} />{coins.toLocaleString('en-IN')}</button>
            {emotes && <div className="emotes panel">{EMOTES.map(({ label, code }) => <button key={label} className="btn" onClick={() => { playEmote(code); setEmotes(false) }}>{label}</button>)}<button className="btn flash" onClick={() => { waveLight(); setEmotes(false) }}>Wave phone flash</button></div>}
          </nav>
        </>
      )}
      <Announce />
      <Splats />
      <Crosshair />
      {touch ? <TouchControls /> : !phone && <div className="desk-phone"><ScopeButton /><PhoneButton /></div>}
      {!photo && <Bottom touch={touch} />}
      <Asks />
      <div className="toasts" role="status">{toasts.map((t) => <p key={t.key}>{t.text}</p>)}</div>
      {needsTap && !photo && <button className="btn primary tap-sound" onClick={unlockStream}>Turn on stage sound</button>}
      {bag && <Bag />}
      <Phone />
      <Modals />
      <Connection />
    </div>
  )
}

/** Opens up with each shot, and shows a cross when one lands on somebody. */
function Crosshair() {
  const on = useStore(aiming)
  const scope = useStore(scoped)
  const power = useRef<HTMLSpanElement>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!on) return
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const now = performance.now()
      ref.current!.style.setProperty('--gap', `${5 + 7 * Math.max(0, 1 - (now - me.pose.shot) / 180)}px`)
      ref.current!.classList.toggle('hit', now - marks.hit < 170)
      if (power.current) power.current.textContent = `${cam.zoom.toFixed(1)}x`
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [on])
  return on ? <>{scope && <div className="scope" aria-hidden="true"><i /><i /><span ref={power} /></div>}<div ref={ref} className={scope ? 'crosshair in-scope' : 'crosshair'} aria-hidden="true"><i /><i /><i /><i /><b /></div></> : null
}
function Announce() {
  const a = useStore((s) => s.announce)
  return a ? <p key={a.key} className="announce" role="status"><Icon n="sky" />{a.text}</p> : null
}
function Splats() {
  const splats = useStore((s) => s.splats)
  return (
    <div className="splats" aria-hidden="true">
      {splats.map((s) => (
        <svg key={s.key} viewBox="0 0 100 100" fill={s.color} style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.size, rotate: `${s.key * 67}deg` }}>
          <path d="M50 12c9 0 8 12 17 15s20-6 23 3-11 12-10 21 13 13 8 22-17 0-24 5-6 17-15 16-7-13-15-17-20 4-24-5 10-12 9-21-14-14-9-22 17 0 24-4 7-13 16-13z" /><circle cx="14" cy="22" r="5" /><circle cx="90" cy="90" r="4" /><circle cx="84" cy="12" r="3" />
        </svg>
      ))}
    </div>
  )
}

function Bottom({ touch }: { touch: boolean }) {
  const prompt = useStore((s) => s.prompt)
  const items = useStore((s) => s.items)
  const hold = useStore((s) => s.hold)
  const following = useStore((s) => s.following && s.players[s.following]?.name)
  const myId = useStore((s) => s.myId)
  const link = useStore((s) => s.links.find((l) => l.leader === s.myId || l.follower === s.myId))
  const other = useStore((s) => link && s.players[link.leader === myId ? link.follower : link.leader]?.name)
  return (
    <div className="bottom">
      {link && <button className="status" onClick={letGo}>{link.kind === 'hands' ? `Holding hands with ${other}` : link.leader === myId ? `Carrying ${other}` : `${other} is carrying you`}<b>Let go</b></button>}
      {following && <button className="status" onClick={() => follow(null)}>Following {following}<b>Stop</b></button>}
      {prompt && <button className="prompt" onClick={() => prompt.run()}>{!touch && <kbd>E</kbd>}{prompt.label}</button>}
      {!touch && (
        <div className="hotbar">
          {items.slice(0, 9).map((id, i) => (
            <button key={id} aria-pressed={hold === id} title={ITEMS[id].name} aria-label={ITEMS[id].name} onClick={() => equip(id)}><kbd>{i + 1}</kbd><ItemIcon item={id} /></button>
          ))}
        </div>
      )}
    </div>
  )
}

function Bag() {
  return (
    <section className="bag panel" aria-label="Bag">
      <BagItems onClose={() => set({ bag: false })} title />
    </section>
  )
}
/** Also the Bag app on the phone. */
export function BagItems({ onClose, title }: { onClose: () => void; title?: boolean }) {
  const items = useStore((s) => s.items)
  const hold = useStore((s) => s.hold)
  const total = Object.keys(ITEMS).length
  return (
    <>
      {title ? <header><h2>Bag</h2><span>{items.length} of {total} found</span><button className="icon-btn" aria-label="Close bag" onClick={onClose}><Icon n="close" /></button></header> : <p className="hint">{items.length} of {total} found</p>}
      <ul>{items.map((id) => <li key={id}><button aria-pressed={hold === id} onClick={() => equip(id)}><ItemIcon item={id} size={40} /><b>{ITEMS[id].name}</b><small>{ITEMS[id].hint}</small></button></li>)}</ul>
      {hold ? (
        <footer>
          <button className="btn primary grow" onClick={() => { useHeld(); if (!title || RIDES[hold] || hold === 'gelBlaster') onClose() }}>{ITEMS[hold].use}</button>
          <button className="btn" onClick={() => { onClose(); set({ modal: { k: 'give', item: hold } }) }}><Icon n="give" size={20} />Give</button>
        </footer>
      ) : <p className="hint">Pick something to hold. More items are hidden around the ground.</p>}
    </>
  )
}

function Asks() {
  const asks = useStore((s) => s.asks)
  const offers = useStore((s) => s.offers)
  const players = useStore((s) => s.players)
  useEffect(() => {
    if (!asks.length && !offers.length) return
    const t = setInterval(() => set((s) => ({ asks: s.asks.filter((a) => a.until > Date.now()), offers: s.offers.filter((a) => a.until > Date.now()) })), 1000)
    return () => clearInterval(t)
  }, [asks.length, offers.length])
  const answer = (from: string, ok: boolean) => {
    send({ t: 'answer', from, ok })
    set({ asks: get().asks.filter((a) => a.from !== from) })
  }
  const take = ({ from, item }: (typeof offers)[number], ok: boolean) => {
    send({ t: 'take', from, ok })
    set({ offers: get().offers.filter((a) => a.from !== from) })
    if (!ok) return
    collect(item)
    if (get().hold !== item) equip(item)
    blip('good')
  }
  return (
    <div className="asks">
      {offers.map((a) => (
        <div key={`o${a.from}`} className="panel" role="alertdialog" aria-label="Gift">
          <p className="offer"><ItemIcon item={a.item} size={44} /><span><b>{players[a.from]?.name}</b> wants to give you a {ITEMS[a.item].name.toLowerCase()}.</span></p>
          <div><button className="btn" onClick={() => take(a, false)}>No thanks</button><button className="btn primary" onClick={() => take(a, true)}>Take it</button></div>
        </div>
      ))}
      {asks.map((a) => (
        <div key={a.from} className="panel" role="alertdialog" aria-label="Request">
          <p><b>{players[a.from]?.name}</b> wants to {a.kind === 'carry' ? 'carry you' : 'hold your hand'}.</p>
          <div><button className="btn" onClick={() => answer(a.from, false)}>No thanks</button><button className="btn primary" onClick={() => answer(a.from, true)}>Accept</button></div>
        </div>
      ))}
    </div>
  )
}

function Connection() {
  const conn = useStore((s) => s.conn)
  if (conn === 'online') return null
  if (conn === 'removed' || conn === 'banned')
    return <div className="scrim"><section className="sheet panel" role="alertdialog" aria-label="You were removed"><h2>{conn === 'banned' ? 'You cannot come in' : 'You were sent out'}</h2><p>{conn === 'banned' ? 'A moderator has banned this browser from the fest.' : 'A moderator removed you. Please keep it friendly if you come back.'} If you think this is a mistake, <a href="/contact">write to us</a>.</p>{conn === 'removed' && <button className="btn primary" onClick={() => location.reload()}>Come back in</button>}</section></div>
  if (conn === 'full')
    return <div className="scrim"><section className="sheet panel"><h2>The ground is full</h2><p>Every spot is taken right now. Try again in a minute.</p><button className="btn primary" onClick={() => location.reload()}>Try again</button></section></div>
  return <p className="conn" role="status">{conn === 'connecting' ? 'Joining the fest…' : 'Connection lost. Reconnecting…'}</p>
}
