import { useRef, useState } from 'react'
import { lookOf, openDm, say, tagOf, useDm } from '../lib/dm.ts'
import { shrinkAny } from '../lib/photo.ts'
import { get, set, toast } from '../lib/store.ts'
import { Face } from './Face.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { Tray, useHere } from './Messages.tsx'
import { usePeople } from './people.tsx'

export type SendAs = 'snap' | 'dm' | 'post'

/** Where a photo can go inside the fest. */
export function SendTray({ onPick, onClose }: { onPick: (as: SendAs) => void; onClose: () => void }) {
  const row = (as: SendAs, icon: IconName, name: string, about: string) => (
    <button onClick={() => { onClose(); onPick(as) }}><Icon n={icon} size={22} /><span><b>{name}</b><small>{about}</small></span></button>
  )
  return (
    <Tray label="Send" onClose={onClose}>
      {row('snap', 'snaps', 'Snap', 'To your story, or to people who can open it once')}
      {row('dm', 'chat', 'DM', 'In a private chat, where it stays')}
      {row('post', 'plus', 'Post', 'In the feed, with a caption')}
    </Tray>
  )
}

/** How a photo or video leaves the fest. */
export function ShareTray({ onShare, onDownload, onClose }: { onShare?: () => void; onDownload: () => void; onClose: () => void }) {
  return (
    <Tray label="Share" onClose={onClose}>
      {onShare && <button onClick={() => { onClose(); onShare() }}><Icon n="share" size={22} />Share</button>}
      <button onClick={() => { onClose(); onDownload() }}><Icon n="save" size={22} />Download</button>
    </Tray>
  )
}

/** More at once would run into the server's pace for messages. */
const MOST = 5

/** Who gets a photo in their private chat: people you talk with first, then whoever is here. */
export function DmTo({ full, words, onBack }: { full: HTMLCanvasElement; words: string; onBack: () => void }) {
  const chats = useDm((s) => s.chats)
  const here = useHere()
  const { list, search, q } = usePeople()
  const [to, setTo] = useState<string[]>([])
  const sent = useRef(false)
  const blocked = new Set(chats.filter((c) => c.blocked).map((c) => c.tag))
  const talks = chats.filter((c) => c.last && !c.blocked).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.last!.id - a.last!.id)
    .map((c) => ({ tag: c.tag, name: here.get(c.tag)?.name ?? c.name, look: here.get(c.tag)?.look ?? lookOf(c.look), about: here.has(c.tag) ? 'At the fest' : 'Sees it when they are back' }))
  const want = q.trim().toLowerCase()
  const known = new Set(talks.map((p) => p.tag))
  const rows = [...talks.filter((p) => !want || p.name.toLowerCase().includes(want)), ...list.filter((p) => p.id !== get().myId && !known.has(tagOf(p)) && !blocked.has(tagOf(p))).map((p) => ({ tag: tagOf(p), name: p.name, look: p.look, about: 'At the fest' }))]
  const tap = (tag: string) => {
    if (to.includes(tag)) return setTo(to.filter((t) => t !== tag))
    if (to.length >= MOST) return toast(`You can send it to ${MOST} people at once.`)
    setTo([...to, tag])
  }
  const go = () => {
    if (sent.current || !to.length) return
    sent.current = true
    const img = shrinkAny(full)
    const ratio = Math.round((full.width / full.height) * 1000) / 1000
    for (const tag of to) say(tag, { text: words.trim(), img, ratio })
    if (to.length === 1) return openDm(to[0])
    toast(`Sent to ${to.length} people`)
    set({ phone: 'messages' })
  }
  return (
    <section className="send-to" aria-label="Send in a private chat">
      <header><button aria-label="Back to photo" onClick={onBack}><Icon n="back" /></button><h2>DM to</h2></header>
      {search}
      <ul>
        {rows.map((p) => <li key={p.tag}><button aria-pressed={to.includes(p.tag)} onClick={() => tap(p.tag)}><Face name={p.name} look={p.look} size={40} /><span><b>{p.name}</b><small>{p.about}</small></span><i /></button></li>)}
      </ul>
      {!rows.length && <p className="empty-note">Nobody to write to yet.</p>}
      <button className="pill go wide" disabled={!to.length} onClick={go}>Send<Icon n="send" size={18} /></button>
    </section>
  )
}
