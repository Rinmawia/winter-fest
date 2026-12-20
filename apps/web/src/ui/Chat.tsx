import { CHAT_MAX } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { inMatch } from '../lib/actions.ts'
import { send } from '../lib/net.ts'
import { type ChatLine, set, useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'

const HUES = ['#ff8f8f', '#ffc27a', '#ffe08a', '#8ff0c4', '#8fd6ff', '#b7b0ff', '#ff9fd6']
const hue = (id: string) => HUES[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length]

export function ChatLineView({ l }: { l: ChatLine }) {
  const myId = useStore((s) => s.myId)
  if (l.system) return <li className={l.tone ? `sys tone tone-${l.tone}` : 'sys'}>{l.text}</li>
  const mine = l.id === myId
  return <li className={l.to ? 'dm' : undefined}><b style={{ color: hue(l.id) }}>{mine && l.to ? 'You' : l.name}</b> {l.text}</li>
}

/** One box for the global chat, or for a private chat inside the Messages app when `to` is given. */
export function ChatBox({ to, onSent, id, autoFocus }: { to: string | null; onSent?: () => void; id?: string; autoFocus?: boolean }) {
  const [text, setText] = useState('')
  const name = useStore((s) => (to ? s.players[to]?.name : null))
  const label = to ? `Message ${name ?? 'them'}` : 'Say something'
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
      <input id={id} autoFocus={autoFocus} value={text} maxLength={CHAT_MAX} autoComplete="off" enterKeyHint="send" aria-label={label}
        placeholder={label} onChange={(e) => setText(e.target.value)} />
      <button aria-label="Send"><Icon n="send" size={18} /></button>
    </form>
  )
}

/** Global chat only. Private chats live in the Messages app. */
function useGlobal() {
  const lines = useStore((s) => s.lines)
  const blocked = useStore((s) => s.blocked)
  return lines.filter((l) => !l.to && !blocked.includes(l.id))
}

export function Chat() {
  const shown = useGlobal()
  const open = useStore((s) => s.chatOpen)
  const touch = useStore((s) => s.touch)
  const overlay = useStore((s) => s.chatOverlay)
  const war = useStore((s) => inMatch(s))
  const list = useRef<HTMLUListElement>(null)
  const stick = useRef(true)
  const latest = shown.at(-1)?.key
  useEffect(() => {
    if (!open) {
      stick.current = true
      return
    }
    if (list.current && stick.current) list.current.scrollTop = list.current.scrollHeight
  }, [latest, open])
  // Collapsed, the last few lines still float over the world. On touch screens the chat opens at the bottom instead.
  // Phones show more of the conversation, smaller, with the oldest lines fading out
  // In a Gel Blaster match a phone keeps only the last few, so the fight stays in view
  if (touch) return overlay ? <ul className={war ? 'chat-peek war-peek' : 'chat-peek'} aria-live="polite">{shown.slice(war ? -4 : -7).map((l) => <ChatLineView key={l.key} l={l} />)}</ul> : null
  if (!open) return <ul className="chat-peek desk" aria-live="polite">{shown.slice(-12).map((l) => <ChatLineView key={l.key} l={l} />)}</ul>
  return (
    <section className="chat panel" aria-label="Chat">
      <ul ref={list} onScroll={(e) => { const t = e.currentTarget; stick.current = t.scrollHeight - t.scrollTop - t.clientHeight < 30 }}>
        {shown.length ? shown.map((l) => <ChatLineView key={l.key} l={l} />) : <li className="sys">Say hi to everyone at the fest. Private chats are in the Messages app on your phone.</li>}
      </ul>
      <ChatBox to={null} id="chat-input" onSent={() => (document.activeElement as HTMLElement)?.blur()} />
    </section>
  )
}

/** On phones and tablets: the chat list and a box above the keyboard, opened from the chat button. */
export function TouchChat() {
  const typing = useStore((s) => s.typing)
  const shown = useGlobal()
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight }, [shown.length, typing])
  if (!typing) return null
  return (
    <div className="touch-chat" onPointerDown={(e) => e.target === e.currentTarget && set({ typing: false })}>
      <section className="panel" aria-label="Chat">
        <ul ref={list}>{shown.length ? shown.slice(-40).map((l) => <ChatLineView key={l.key} l={l} />) : <li className="sys">Say hi to everyone at the fest.</li>}</ul>
        <div className="touch-chat-bar">
          <ChatBox to={null} id="chat-input" autoFocus />
          <button className="icon-btn" aria-label="Close chat" onClick={() => set({ typing: false })}><Icon n="close" size={18} /></button>
        </div>
      </section>
    </div>
  )
}
