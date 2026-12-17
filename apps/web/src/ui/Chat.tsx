import { CHAT_MAX, SMALL_CROWD } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { send } from '../lib/net.ts'
import { type ChatLine, set, useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'
import { usePeople } from './people.tsx'

const HUES = ['#ff8f8f', '#ffc27a', '#ffe08a', '#8ff0c4', '#8fd6ff', '#b7b0ff', '#ff9fd6']
const hue = (id: string) => HUES[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length]

export function ChatLineView({ l }: { l: ChatLine }) {
  const myId = useStore((s) => s.myId)
  if (l.system) return <li className="sys">{l.text}</li>
  const mine = l.id === myId
  return (
    <li className={l.to ? 'dm' : undefined}>
      {l.to ? <small>{mine ? `to ${l.toName}` : 'whisper'}</small> : !l.near && <small className="all">everyone</small>}
      <b style={{ color: hue(l.id) }}>{mine && l.to ? 'You' : l.name}</b> {l.text}
    </li>
  )
}

export function ChatBox({ to, onSent }: { to: string | null; onSent?: () => void }) {
  const [text, setText] = useState('')
  const name = useStore((s) => (to ? s.players[to]?.name : null))
  const near = useStore((s) => s.chatNear)
  const label = to ? `Whisper to ${name ?? 'them'}` : near ? 'Talk to people nearby' : 'Say something to everyone'
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return (document.activeElement as HTMLElement)?.blur()
    send(to ? { t: 'chat', text: t, to } : near ? { t: 'chat', text: t, near } : { t: 'chat', text: t })
    setText('')
    onSent?.()
  }
  return (
    <form className="chat-box" onSubmit={submit}>
      <input id={onSent ? undefined : 'chat-input'} value={text} maxLength={CHAT_MAX} autoComplete="off" enterKeyHint="send" aria-label={label}
        placeholder={label} onChange={(e) => setText(e.target.value)} />
      <button aria-label="Send"><Icon n="send" size={18} /></button>
    </form>
  )
}

function ChatTo() {
  const to = useStore((s) => s.chatTo)
  const near = useStore((s) => s.chatNear)
  const name = useStore((s) => (s.chatTo ? s.players[s.chatTo]?.name : undefined))
  const small = useStore((s) => s.online <= SMALL_CROWD)
  const { list } = usePeople()
  const some = list.slice(0, 12).filter((p) => p.id !== to)
  return (
    <div className="chat-to">
      <label>To
        <select value={to ?? (near ? 'near' : 'all')} onChange={(e) => { const v = e.target.value; set(v === 'near' || v === 'all' ? { chatTo: null, chatNear: v === 'near' } : { chatTo: v }) }}>
          <option value="near">{small ? 'People here' : 'People nearby'}</option>
          <option value="all">Everyone</option>
          {to && <option value={to}>{name ?? 'Left the fest'} (private)</option>}
          {some.map((p) => <option key={p.id} value={p.id}>{p.name} (private)</option>)}
        </select>
      </label>
    </div>
  )
}

export function Chat() {
  const lines = useStore((s) => s.lines)
  const blocked = useStore((s) => s.blocked)
  const open = useStore((s) => s.chatOpen)
  const to = useStore((s) => s.chatTo)
  const list = useRef<HTMLUListElement>(null)
  const stick = useRef(true)
  useEffect(() => {
    if (list.current && stick.current) list.current.scrollTop = list.current.scrollHeight
  }, [lines, open])
  const shown = lines.filter((l) => !blocked.includes(l.id))
  // Collapsed, the last few lines still float over the world
  if (!open) return <ul className="chat-peek" aria-live="polite">{shown.slice(-3).map((l) => <ChatLineView key={l.key} l={l} />)}</ul>
  return (
    <section className="chat panel" aria-label="Chat">
      <ul ref={list} onScroll={(e) => { const t = e.currentTarget; stick.current = t.scrollHeight - t.scrollTop - t.clientHeight < 30 }}>
        {shown.length ? shown.map((l) => <ChatLineView key={l.key} l={l} />) : <li className="sys">Say hi to the people around you, or pick Everyone below.</li>}
      </ul>
      <ChatTo />
      <ChatBox to={to} />
    </section>
  )
}
