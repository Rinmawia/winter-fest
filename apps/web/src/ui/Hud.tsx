import { Anim, ITEMS, ZONE_NAMES } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { equip, follow, letGo, playEmote, useHeld } from '../lib/actions.ts'
import { send } from '../lib/net.ts'
import { get, set, useStore } from '../lib/store.ts'
import { unlockStream } from '../scene/MainScreen.tsx'
import { Chat } from './Chat.tsx'
import { Icon, ItemIcon } from './Icon.tsx'
import { TouchControls } from './Joysticks.tsx'
import { Modals } from './Modals.tsx'
import { Phone } from './Phone.tsx'

const EMOTES = [['Wave', Anim.wave], ['Dance', Anim.dance], ['Cheer', Anim.cheer], ['Sit', Anim.sit]] as const

export function Hud() {
  const touch = useStore((s) => s.touch)
  const photo = useStore((s) => s.phone === 'camera')
  const phone = useStore((s) => s.phone)
  const chatOpen = useStore((s) => s.chatOpen)
  const unread = useStore((s) => s.unreadDm)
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
            <button className="icon-btn" aria-label="Phone" title="Phone (P)" aria-pressed={phone !== null} onClick={() => set({ phone: phone ? null : 'home', bag: false })}><Icon n="phone" />{unread > 0 && <em>{unread}</em>}</button>
            <button className="icon-btn" aria-label="Bag" title="Bag (B)" aria-pressed={bag} onClick={() => set({ bag: !bag, phone: null })}><Icon n="bag" /></button>
            <button className="icon-btn" aria-label="Emotes" title="Emotes" aria-pressed={emotes} onClick={() => setEmotes(!emotes)}><Icon n="smile" /></button>
            <button className="icon-btn sky" aria-label="Super chat" title="Super chat" onClick={() => set({ modal: { k: 'super' } })}><Icon n="sky" /></button>
            <button className="coin-pill" aria-label={`${coins} coins. Open the coin shop`} onClick={() => set({ modal: { k: 'coins' } })}><Icon n="coin" size={20} />{coins.toLocaleString('en-IN')}</button>
            {emotes && <div className="emotes panel">{EMOTES.map(([label, code]) => <button key={label} className="btn" onClick={() => { playEmote(code); setEmotes(false) }}>{label}</button>)}</div>}
          </nav>
        </>
      )}
      {touch && <TouchControls />}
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
          {items.slice(0, 5).map((id, i) => (
            <button key={id} aria-pressed={hold === id} title={ITEMS[id].name} aria-label={ITEMS[id].name} onClick={() => equip(id)}><kbd>{i + 1}</kbd><ItemIcon item={id} /></button>
          ))}
        </div>
      )}
    </div>
  )
}

function Bag() {
  const items = useStore((s) => s.items)
  const hold = useStore((s) => s.hold)
  const total = Object.keys(ITEMS).length
  return (
    <section className="bag panel" aria-label="Bag">
      <header><h2>Bag</h2><span>{items.length} of {total} found</span><button className="icon-btn" aria-label="Close bag" onClick={() => set({ bag: false })}><Icon n="close" /></button></header>
      <ul>{items.map((id) => <li key={id}><button aria-pressed={hold === id} onClick={() => equip(id)}><ItemIcon item={id} size={40} /><b>{ITEMS[id].name}</b><small>{ITEMS[id].hint}</small></button></li>)}</ul>
      {hold ? <button className="btn primary" onClick={useHeld}>{ITEMS[hold].use}</button> : <p className="hint">Pick something to hold. More items are hidden around the ground.</p>}
    </section>
  )
}

function Asks() {
  const asks = useStore((s) => s.asks)
  const players = useStore((s) => s.players)
  useEffect(() => {
    if (!asks.length) return
    const t = setInterval(() => set((s) => ({ asks: s.asks.filter((a) => a.until > Date.now()) })), 1000)
    return () => clearInterval(t)
  }, [asks.length])
  const answer = (from: string, ok: boolean) => {
    send({ t: 'answer', from, ok })
    set({ asks: get().asks.filter((a) => a.from !== from) })
  }
  return (
    <div className="asks">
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
  if (conn === 'full')
    return <div className="scrim"><section className="sheet panel"><h2>The ground is full</h2><p>Every spot is taken right now. Try again in a minute.</p><button className="btn primary" onClick={() => location.reload()}>Try again</button></section></div>
  return <p className="conn" role="status">{conn === 'connecting' ? 'Joining the fest…' : 'Connection lost. Reconnecting…'}</p>
}
