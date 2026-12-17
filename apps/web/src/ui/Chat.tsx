import { CHAT_MAX } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { send } from '../lib/net.ts'
import { type ChatLine, set, useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'

const HUES = ['#ff8f8f', '#ffc27a', '#ffe08a', '#8ff0c4', '#8fd6ff', '#b7b0ff', '#ff9fd6']
const hue = (id: string) => HUES[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length]

export function ChatLineView({ l }: { l: ChatLine }) {
  const myId = useStore((s) => s.myId)
  if (l.system) return <li className="sys">{l.text}</li>
  const mine = l.id === myId
  return (
    <li className={l.to ? 'dm' : undefined}>
      {l.to && <small>{mine ? `to ${l.toName}` : 'whisper'}</small>}
      <b style={{ color: hue(l.id) }}>{mine && l.to ? 'You' : l.name}</b> {l.text}
    </li>
  )
}

export function ChatBox({ to, onSent }: { to: string | null; onSent?: () => void }) {
  const [text, setText] = useState('')
  const name = useStore((s) => (to ? s.players[to]?.name : null))
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return (document.activeElement as HTMLElement)?.blur()
    send(to ? { t: 'chat', text: t, to } : { t: 'chat', text: t })
    setText('')
    onSent?.()
  }
  return (
    <form className="chat-box" onSubmit={submit}>
      <input id={onSent ? undefined : 'chat-input'} value={text} maxLength={CHAT_MAX} autoComplete="off" enterKeyHint="send" aria-label={name ? `Whisper to ${name}` : 'Say something to everyone'}
        placeholder={name ? `Whisper to ${name}` : 'Say something to everyone'} onChange={(e) => setText(e.target.value)} />
      <button aria-label="Send"><Icon n="send" size={18} /></button>
    </form>
  )
}

export function Chat() {
  const lines = useStore((s) => s.lines)
  const blocked = useStore((s) => s.blocked)
  const open = useStore((s) => s.chatOpen)
  const to = useStore((s) => s.chatTo)
  const players = useStore((s) => s.players)
  const myId = useStore((s) => s.myId)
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
        {shown.length ? shown.map((l) => <ChatLineView key={l.key} l={l} />) : <li className="sys">Say hi. Everyone here can read this.</li>}
      </ul>
      <div className="chat-to">
        <label>To
          <select value={to ?? ''} onChange={(e) => set({ chatTo: e.target.value || null })}>
            <option value="">Everyone</option>
            {Object.values(players).filter((p) => p.id !== myId).map((p) => <option key={p.id} value={p.id}>{p.name} (private)</option>)}
          </select>
        </label>
      </div>
      <ChatBox to={to} />
    </section>
  )
}
