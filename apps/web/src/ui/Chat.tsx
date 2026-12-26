import { CHAT_MAX } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { inMatch } from '../lib/actions.ts'
import { useAdminWaiting } from '../lib/biz.ts'
import { chatSent, noteChatTyping, send } from '../lib/net.ts'
import { type ChatLine, isBare, set, useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'

const HUES = ['#ff8f8f', '#ffc27a', '#ffe08a', '#8ff0c4', '#8fd6ff', '#b7b0ff', '#ff9fd6']
const hue = (id: string) => HUES[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length]

/** `pinnable` lists let admins pin a line for everyone. */
export function ChatLineView({ l, pinnable }: { l: ChatLine; pinnable?: boolean }) {
  const admin = useAdminWaiting((s) => s !== null)
  const pin = pinnable && admin && <button className="pin-it" aria-label="Pin for everyone" title="Pin for everyone" onClick={() => send({ t: 'pin', text: l.text, name: l.system ? '' : l.name })}><Icon n="pin" size={14} /></button>
  if (l.system) return <li className={l.tone ? `sys tone tone-${l.tone}` : 'sys'}>{l.text}{pin}</li>
  return <li><b style={{ color: hue(l.id) }}>{l.name}</b> {l.text}{pin}</li>
}

/** The message an admin pinned, on top of the chat for everyone. Admins can take it down from the open chat. */
function PinBar({ peek }: { peek?: boolean }) {
  const pin = useStore((s) => s.pin)
  const admin = useAdminWaiting((s) => s !== null)
  if (!pin) return null
  return (
    <div className={peek ? 'chat-pin peek' : 'chat-pin'} role="note" aria-label="Pinned message">
      <Icon n="pin" size={15} />
      <p>{pin.name && <b>{pin.name} </b>}{pin.text}</p>
      {admin && !peek && <button aria-label="Unpin for everyone" title="Unpin" onClick={() => send({ t: 'pin', text: null })}><Icon n="close" size={14} /></button>}
    </div>
  )
}

/** The box for the global chat. Private chats have their own, in Messages.tsx. */
export function ChatBox({ onSent, id, autoFocus }: { onSent?: () => void; id?: string; autoFocus?: boolean }) {
  const [text, setText] = useState('')
  const label = 'Say something'
  useEffect(() => () => noteChatTyping(false), [])
  const write = (t: string) => {
    setText(t)
    // An admin's /pin is not something they are about to say
    noteChatTyping(!!t.trim() && !(useAdminWaiting.getState() && t.startsWith('/')))
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return (document.activeElement as HTMLElement)?.blur()
    // Admins: "/pin message" pins it for everyone, "/unpin" takes it down
    const cmd = useAdminWaiting.getState() && t.match(/^\/(pin|unpin)\b\s*([\s\S]*)$/i)
    if (cmd) send({ t: 'pin', text: cmd[1].toLowerCase() === 'unpin' ? null : cmd[2].trim() || null })
    else {
      send({ t: 'chat', text: t })
      chatSent()
    }
    setText('')
    onSent?.()
  }
  return (
    <form className="chat-box" onSubmit={submit}>
      <input id={id} autoFocus={autoFocus} value={text} maxLength={CHAT_MAX} autoComplete="off" enterKeyHint="send" aria-label={label}
        placeholder={label} onChange={(e) => write(e.target.value)} onBlur={() => noteChatTyping(false)} />
      <button aria-label="Send"><Icon n="send" size={18} /></button>
    </form>
  )
}

/** Global chat only. Private chats live in the Messages app. */
function useGlobal() {
  const lines = useStore((s) => s.lines)
  const blocked = useStore((s) => s.blocked)
  return lines.filter((l) => !blocked.includes(l.id))
}

/** `open` keeps the list and its box up whatever the chat button says, as over the drone's view. */
export function Chat({ open: always }: { open?: boolean } = {}) {
  const shown = useGlobal()
  const open = useStore((s) => s.chatOpen) || !!always
  const touch = useStore((s) => s.touch)
  const overlay = useStore((s) => s.chatOverlay)
  const war = useStore((s) => inMatch(s))
  const bare = useStore(isBare)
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
  if (touch) return overlay ? <><PinBar peek /><ul className={war ? 'chat-peek war-peek' : 'chat-peek'} aria-live="polite">{shown.slice(war ? -4 : -7).map((l) => <ChatLineView key={l.key} l={l} />)}</ul></> : null
  if (!open) return <><PinBar peek /><ul className="chat-peek desk" aria-live="polite">{shown.slice(-12).map((l) => <ChatLineView key={l.key} l={l} />)}</ul></>
  return (
    // With the buttons hidden the box is only there while you write
    <section className="chat panel" aria-label="Chat" onBlur={(e) => bare && !always && !e.currentTarget.contains(e.relatedTarget) && set({ chatOpen: false })}>
      <PinBar />
      <ul ref={list} onScroll={(e) => { const t = e.currentTarget; stick.current = t.scrollHeight - t.scrollTop - t.clientHeight < 30 }}>
        {shown.length ? shown.map((l) => <ChatLineView key={l.key} l={l} pinnable />) : <li className="sys">Say hi to everyone at the fest. Private chats are in the Messages app on your phone.</li>}
      </ul>
      <ChatBox id="chat-input" onSent={() => (document.activeElement as HTMLElement)?.blur()} />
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
        <PinBar />
        <ul ref={list}>{shown.length ? shown.slice(-40).map((l) => <ChatLineView key={l.key} l={l} pinnable />) : <li className="sys">Say hi to everyone at the fest.</li>}</ul>
        <div className="touch-chat-bar">
          <ChatBox id="chat-input" autoFocus />
          <button className="icon-btn" aria-label="Close chat" onClick={() => set({ typing: false })}><Icon n="close" size={18} /></button>
        </div>
      </section>
    </div>
  )
}
