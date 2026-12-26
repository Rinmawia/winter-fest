import { ITEM_PRICE, SPEAKER, SPEAKER_WHERE, type Speaker, type SpeakerSong, speakerOk, youtubeId } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { useAdminWaiting } from '../lib/biz.ts'
import { me, serverNow } from '../lib/runtime.ts'
import { answerSpeaker, openSpeaker, plantSpeaker, speakersOff, tell, useSpeakers } from '../lib/speakers.ts'
import { placeVideo, unlockSpeaker } from '../lib/stallMusic.ts'
import { set, useStore } from '../lib/store.ts'
import { Face } from './Face.tsx'
import { Icon, ItemIcon } from './Icon.tsx'
import { usePeople } from './people.tsx'

const thumb = (vid: string) => `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`
const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`
const secsIn = (s: Speaker) => (s.song ? Math.min(s.song.secs, Math.max(0, (s.held ?? serverNow() - s.at) / 1000)) : 0)

/** The song's own video while you hear it, so a browser that wants a tap before it plays sound gets one. Its picture otherwise. */
function Video({ s }: { s: Speaker }) {
  const ref = useRef<HTMLDivElement>(null)
  const hear = useSpeakers((x) => x.hear === s.id)
  const blocked = useSpeakers((x) => x.blocked)
  useEffect(() => {
    if (!hear) return
    let raf = 0
    const step = () => {
      raf = requestAnimationFrame(step)
      const el = ref.current
      if (!el) return
      const r = el.getBoundingClientRect()
      // The phone is zoomed with the UI size. Older Safari leaves that out of these numbers
      const ui = Number(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1
      const k = Math.abs(r.width / (el.offsetWidth || 1) - ui) < 0.03 ? 1 : ui
      // It lies over the page, so what is scrolled out of the app has to be cut off
      const app = el.closest('.spk')!.getBoundingClientRect()
      placeVideo({ x: r.x * k, y: r.y * k, w: r.width * k, h: r.height * k, over: Math.max(0, app.top - r.top) * k, under: Math.max(0, r.bottom - app.bottom) * k })
    }
    step()
    return () => { cancelAnimationFrame(raf); placeVideo(null) }
  }, [hear])
  return (
    <>
      <div ref={ref} className="spk-video">{s.song ? <img src={thumb(s.song.vid)} alt="" /> : <ItemIcon item={SPEAKER.item} size={84} />}</div>
      {hear && blocked && <button className="btn primary" onClick={unlockSpeaker}><Icon n="music" size={18} />Turn the sound on, or tap the video</button>}
    </>
  )
}

function Progress({ s }: { s: Speaker }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  const at = secsIn(s)
  return <div className="spk-time"><i style={{ '--k': s.song ? at / s.song.secs : 0 } as React.CSSProperties} /><small>{clock(at)}</small><small>{clock(s.song?.secs ?? 0)}</small></div>
}

function Volume({ vol }: { vol: number }) {
  const [v, setV] = useState(vol)
  const sent = useRef(0)
  useEffect(() => setV(vol), [vol])
  const say = (n: number, now = false) => {
    if (!now && performance.now() - sent.current < 600) return
    sent.current = performance.now()
    tell({ do: 'volume', vol: n })
  }
  return (
    <label className="field slide"><span>Volume<b>{v ? `${v}%` : 'Off'}</b></span>
      <input type="range" min={0} max={100} step={5} value={v} onChange={(e) => { const n = Number(e.target.value); setV(n); say(n) }} onPointerUp={() => say(v, true)} onKeyUp={() => say(v, true)} onBlur={() => { if (v !== vol) say(v, true) }} />
    </label>
  )
}

function AddSong({ id }: { id: string }) {
  const [url, setUrl] = useState('')
  const vid = youtubeId(url)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!vid) return
    tell({ do: 'add', id, url: vid })
    setUrl('')
  }
  return (
    <form className="music-ask" onSubmit={submit}>
      <div className="spk-add">
        <input value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" autoComplete="off" spellCheck={false} aria-label="YouTube link" placeholder="YouTube link" />
        <button className="btn primary" disabled={!vid}><Icon n="plus" size={18} />Add</button>
      </div>
      {url.trim() && !vid && <p className="hint bad" role="status">That does not look like a YouTube link. Copy it from the Share button on YouTube.</p>}
    </form>
  )
}

function Song({ q, drop }: { q: SpeakerSong; drop?: () => void }) {
  return <li className="track"><img src={thumb(q.vid)} alt="" /><span><b>{q.title || 'A song'}</b><small>{clock(q.secs)} · added by {q.name}</small></span>{drop && <button className="btn icon" aria-label={`Remove ${q.title}`} onClick={drop}><Icon n="close" size={16} /></button>}</li>
}

function Invites({ guests }: { guests: { tag: string; name: string }[] }) {
  const { list, search } = usePeople()
  const [asked, setAsked] = useState<string[]>([])
  const inside = new Set(guests.map((g) => g.tag))
  const people = list.filter((p) => p.tag && !inside.has(p.tag))
  return (
    <>
      <h3>Who can add songs</h3>
      {guests.length > 0 && <ul className="spk-people">{guests.map((g) => <li key={g.tag}><span>{g.name}</span><button className="btn" onClick={() => tell({ do: 'uninvite', tag: g.tag })}>Remove</button></li>)}</ul>}
      {search}
      <ul className="spk-people">
        {!people.length && <li className="hint">{guests.length ? 'Nobody else to invite right now.' : 'Nobody else is here yet.'}</li>}
        {people.slice(0, 12).map((p) => <li key={p.id}><Face name={p.name} look={p.look} size={30} /><span>{p.name}</span><button className="btn" disabled={asked.includes(p.id)} onClick={() => { tell({ do: 'invite', to: p.id }); setAsked([...asked, p.id]); setTimeout(() => setAsked((a) => a.filter((x) => x !== p.id)), SPEAKER.askMs) }}>{asked.includes(p.id) ? 'Invited' : 'Invite'}</button></li>)}
      </ul>
    </>
  )
}

function Panel({ s, mine }: { s: Speaker; mine: boolean }) {
  const room = useSpeakers((x) => x.rooms.find((r) => r.id === s.id))
  const hear = useSpeakers((x) => x.hear === s.id)
  const off = useSpeakers((x) => x.off)
  const tag = useStore((x) => x.players[x.myId]?.tag)
  const zone = useStore((x) => x.zone)
  const admin = useAdminWaiting() !== null
  const [sure, setSure] = useState(false)
  useEffect(() => {
    if (!sure) return
    const t = setTimeout(() => setSure(false), 4000)
    return () => clearTimeout(t)
  }, [sure])
  const here = speakerOk(me.pos.x, me.pos.z)
  const queue = room?.queue ?? []
  return (
    <>
      <Video s={s} />
      <div className="spk-now"><b>{s.song?.title ?? 'Nothing is playing'}</b><small>{s.song ? `Added by ${s.song.name}${s.held !== undefined ? ', paused' : ''}` : room ? 'Add a song and it starts right away.' : `${s.name} has not picked a song yet.`}</small></div>
      {s.song && <Progress s={s} />}
      {s.song && !hear && !off && s.held === undefined && s.vol > 0 && <p className="hint" key={zone}>{here ? 'You are too far away to hear it. Walk closer.' : 'Speakers are not heard here at the fest. Walk over to it to listen.'}</p>}
      {mine && s.song && <div className="spk-keys">
        <button className="btn primary" onClick={() => tell({ do: 'pause', on: s.held === undefined })}>{s.held === undefined ? 'Pause' : 'Play'}</button>
        <button className="btn" onClick={() => tell({ do: 'skip' })}>{queue.length ? 'Next song' : 'Stop'}</button>
      </div>}
      {mine && <Volume vol={s.vol} />}
      {room ? <>
        <AddSong id={s.id} />
        <h3>Up next{queue.length ? ` (${queue.length})` : ''}</h3>
        <ul className="tracks">
          {!queue.length && <li className="hint">The queue is empty.</li>}
          {queue.map((q) => <Song key={q.id} q={q} drop={mine || q.by === tag ? () => tell({ do: 'remove', id: s.id, song: q.id }) : undefined} />)}
        </ul>
        <p className="hint">Songs only, up to {SPEAKER.maxSecs / 60} minutes each.{!mine && ` You can have ${SPEAKER.each} waiting at once.`}</p>
      </> : <p className="hint">Ask {s.name} to invite you if you want to add songs.</p>}
      {mine && room && <Invites guests={room.guests} />}
      {mine ? <div className="spk-keys">
        <button className="btn" onClick={plantSpeaker} disabled={!here}>Move it to me</button>
        <button className="btn" onClick={() => { if (!sure) return setSure(true); tell({ do: 'pack' }) }}>{sure ? 'Pack up and clear?' : 'Pack up'}</button>
      </div> : <div className="spk-keys">
        {room && <button className="btn" onClick={() => tell({ do: 'leave', id: s.id })}>Leave this speaker</button>}
        {admin && <button className="btn" onClick={() => { if (!sure) return setSure(true); tell({ do: 'pack', id: s.id }) }}>{sure ? 'Take it away?' : 'Admin: take it away'}</button>}
      </div>}
    </>
  )
}

/** Your own speaker before it stands anywhere: first buy it, then plant it, then the music. */
function Start() {
  const have = useStore((s) => s.owned.includes(SPEAKER.item))
  // Read again when you walk into another area
  useStore((s) => s.zone)
  const here = speakerOk(me.pos.x, me.pos.z)
  return (
    <div className="spk-start">
      <ItemIcon item={SPEAKER.item} size={96} />
      {have ? <>
        <b>Plant your speaker first</b>
        <p>Set it down on the ground, then pick the music here. It works in {SPEAKER_WHERE}.</p>
        <button className="btn primary" disabled={!here} onClick={plantSpeaker}>{here ? 'Plant it here' : 'Not allowed here'}</button>
      </> : <>
        <b>Play your own music</b>
        <p>Plant a Bluetooth speaker in {SPEAKER_WHERE}, play songs from YouTube for everyone around, and invite friends to add theirs.</p>
        <button className="btn primary" onClick={() => set({ phone: null, modal: { k: 'store', tab: 'fun' } })}><Icon n="coin" size={18} />Get one for {ITEM_PRICE[SPEAKER.item]!.toLocaleString('en-IN')} coins</button>
      </>}
    </div>
  )
}

export function SpeakerApp({ Bar }: { Bar: (p: { title: string }) => React.ReactNode }) {
  const list = useSpeakers((s) => s.list)
  const rooms = useSpeakers((s) => s.rooms)
  const hear = useSpeakers((s) => s.hear)
  const view = useSpeakers((s) => s.view)
  const off = useSpeakers((s) => s.off)
  const tag = useStore((s) => s.players[s.myId]?.tag)
  // Mine, the ones I was invited to, and the one I hear or tapped
  const tabs = list.filter((s) => s.id !== tag && (rooms.some((r) => r.id === s.id) || s.id === hear || s.id === view))
  const mine = list.find((s) => s.id === tag)
  const on = view === 'mine' ? mine : list.find((s) => s.id === view) ?? mine ?? tabs[0]
  const own = !on || on === mine
  return (
    <>
      <Bar title="Speaker" />
      <div className="music-app spk">
        {tabs.length > 0 && <div className="seg" role="tablist" aria-label="Speakers">
          <button role="tab" aria-selected={own} onClick={() => openSpeaker('mine')}>Mine</button>
          {tabs.slice(0, 3).map((s) => <button key={s.id} role="tab" aria-selected={s === on} onClick={() => openSpeaker(s.id)}>{s.name}</button>)}
        </div>}
        {on ? <Panel key={on.id} s={on} mine={own} /> : <Start />}
        <label className="toggle"><span><b>Mute all speakers</b><small>Only for you</small></span><input type="checkbox" checked={off} onChange={(e) => speakersOff(e.target.checked)} /></label>
      </div>
    </>
  )
}

/** Invitations to add songs, with the other requests. */
export function SpeakerAsks() {
  const asks = useSpeakers((s) => s.asks)
  useEffect(() => {
    if (!asks.length) return
    const t = setInterval(() => { if (useSpeakers.getState().asks.some((a) => a.until <= Date.now())) useSpeakers.setState((s) => ({ asks: s.asks.filter((a) => a.until > Date.now()) })) }, 1000)
    return () => clearInterval(t)
  }, [asks])
  return asks.map((a) => (
    <div key={`s${a.id}`} className="panel" role="alertdialog" aria-label="Speaker invitation">
      <p className="offer"><ItemIcon item={SPEAKER.item} size={44} /><span><b>{a.name}</b> invites you to add songs to their speaker.</span></p>
      <div><button className="btn" onClick={() => answerSpeaker(a, false)}>No thanks</button><button className="btn primary" onClick={() => answerSpeaker(a, true)}>Accept</button></div>
    </div>
  ))
}
/** Shown when the browser holds back the sound of the speaker beside you. */
export function SpeakerSound() {
  const id = useSpeakers((s) => (s.blocked ? s.hear : null))
  const app = useStore((s) => s.phone === 'speaker')
  if (!id || app) return null
  return <button className="btn primary tap-sound" onClick={() => { unlockSpeaker(); openSpeaker(id) }}>Hear the speaker</button>
}
