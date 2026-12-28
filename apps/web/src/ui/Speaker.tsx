import { ITEM_PRICE, PROJECTOR, type Planted, SPEAKER, SPEAKER_WHERE, type Speaker, type SpeakerSong, plantedId, plantedKind, soundOf, speakerOk, ownList, youtubeId, youtubeList } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { useAdminWaiting } from '../lib/biz.ts'
import { me } from '../lib/runtime.ts'
import { type Aim, aimProjector, answerSpeaker, openPlanted, openSpeaker, plantMine, secsIn, seekMine, speakersOff, tell, useSpeakers } from '../lib/speakers.ts'
import { placeVideo, unlockSpeaker } from '../lib/stallMusic.ts'
import { openStore } from '../lib/jobs.ts'
import { useStore } from '../lib/store.ts'
import { unlockFilm } from '../scene/projectorPlayer.ts'
import { Face } from './Face.tsx'
import { Icon, ItemIcon } from './Icon.tsx'
import { usePeople } from './people.tsx'

const thumb = (vid: string) => `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`
const clock = (s: number) => {
  const t = Math.floor(Math.max(0, s))
  const two = (n: number) => String(n).padStart(2, '0')
  return t < 3600 ? `${Math.floor(t / 60)}:${two(t % 60)}` : `${Math.floor(t / 3600)}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}`
}
/** What each one's app calls things. */
const SAY = {
  speaker: { title: 'Speaker', one: 'track', many: 'tracks', limit: `Music, podcasts, movies, news and more, up to ${SPEAKER.maxSecs / 3600} hours each. No live streams.`, pitch: 'Play what you like', about: `Plant a Bluetooth speaker in ${SPEAKER_WHERE}, play music, podcasts and movies from YouTube for everyone around, and invite friends to add theirs.`, then: 'Set it down on the ground, then pick what to play here.' },
  projector: { title: 'Projector', one: 'video', many: 'videos', limit: `Movies, shows, short films and songs, up to ${PROJECTOR.maxSecs / 3600} hours each. Some movies on YouTube can only be watched on YouTube itself.`, pitch: 'Movie night, in the air', about: `Plant a projector in ${SPEAKER_WHERE} and show movies and music videos from YouTube to everyone around. The sound comes out of your own Bluetooth speaker beside it.`, then: 'Set it down facing where the picture should hang, then pick a video here.' },
} as const
const unlock = (id: string) => (plantedKind(id) === 'projector' ? unlockFilm() : unlockSpeaker())
/** One tap back or forward, in seconds. */
const HOP = 10
/** This much of the queue is listed until somebody wants all of it. */
const SHOWN = 8

/** The song's own video while you hear it, so a browser that wants a tap before it plays sound gets one. Its picture otherwise. */
function Video({ s }: { s: Speaker }) {
  const ref = useRef<HTMLDivElement>(null)
  const kind = plantedKind(s.id)
  const hear = useSpeakers((x) => x.hear === s.id)
  const blocked = useSpeakers((x) => x.blocked)
  useEffect(() => {
    // A projector's hangs in the air already
    if (!hear || kind === 'projector') return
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
      <div ref={ref} className="spk-video">{s.song ? <img src={thumb(s.song.vid)} alt="" /> : <ItemIcon item={kind} size={84} />}</div>
      {hear && blocked && <button className="btn primary" onClick={() => unlock(s.id)}><Icon n="music" size={18} />{kind === 'projector' ? 'Turn the sound on' : 'Turn the sound on, or tap the video'}</button>}
    </>
  )
}

/** How far it is. Its owner can go to another place in it. */
function Progress({ s, seek }: { s: Speaker; seek?: boolean }) {
  const [to, setTo] = useState<number | null>(null)
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Once the slider rests: browsers do not agree on what comes last, the change or the release
  const drag = (n: number) => {
    setTo(n)
    clearTimeout(wait.current)
    wait.current = setTimeout(() => { seekMine(plantedKind(s.id), n); setTo(null) }, 250)
  }
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  const at = to ?? secsIn(s)
  return <div className="spk-time">{seek && s.song ? <input type="range" aria-label={`Place in the ${SAY[plantedKind(s.id)].one}`} aria-valuetext={`${clock(at)} of ${clock(s.song.secs)}`} min={0} max={Math.max(1, s.song.secs - 1)} step={s.song.secs > 1200 ? 5 : 1} value={at} onChange={(e) => drag(Number(e.target.value))} /> : <i style={{ '--k': s.song ? at / s.song.secs : 0 } as React.CSSProperties} />}<small>{clock(at)}</small><small>{clock(s.song?.secs ?? 0)}</small></div>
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
  const found = youtubeList(url)
  // Next to a video, a mix nobody else can read is not worth asking about
  const list = found && !(vid && ownList(found)) ? found : null
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    // A link with both is for the playlist, unless the other button says otherwise
    if (list) tell({ do: 'add', id, url: `https://www.youtube.com/playlist?list=${list}` })
    else if (vid) tell({ do: 'add', id, url: vid })
    else return
    setUrl('')
  }
  return (
    <form className="music-ask" onSubmit={submit}>
      <div className="spk-add">
        <input value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" autoComplete="off" spellCheck={false} aria-label="YouTube video or playlist link" placeholder="YouTube link" />
        <button className="btn primary" disabled={!vid && !list}><Icon n="plus" size={18} />{list ? 'Add playlist' : 'Add'}</button>
      </div>
      {list && vid && <button type="button" className="btn" onClick={() => { tell({ do: 'add', id, url: vid }); setUrl('') }}>Add only this video</button>}
      {url.trim() && !vid && !list && <p className="hint bad" role="status">That does not look like a YouTube link. Copy it from the Share button on YouTube.</p>}
    </form>
  )
}

function Song({ q, drop }: { q: SpeakerSong; drop?: () => void }) {
  return <li className="track"><img src={thumb(q.vid)} alt="" loading="lazy" /><span><b>{q.title || 'A video'}</b><small>{clock(q.secs)} · added by {q.name}</small></span>{drop && <button className="btn icon" aria-label={`Remove ${q.title}`} onClick={drop}><Icon n="close" size={16} /></button>}</li>
}

function Clear({ kind }: { kind: Planted }) {
  const [sure, setSure] = useState(false)
  useEffect(() => {
    if (!sure) return
    const t = setTimeout(() => setSure(false), 4000)
    return () => clearTimeout(t)
  }, [sure])
  return <button className="btn" onClick={() => { if (sure) tell({ do: 'clear', kind }); setSure(!sure) }}>{sure ? 'Clear all of it?' : 'Clear the queue'}</button>
}

function Invites({ kind, guests }: { kind: Planted; guests: { tag: string; name: string }[] }) {
  const { list, search } = usePeople()
  const [asked, setAsked] = useState<string[]>([])
  const inside = new Set(guests.map((g) => g.tag))
  const people = list.filter((p) => p.tag && !inside.has(p.tag))
  return (
    <>
      <h3>Who can add {SAY[kind].many}</h3>
      {guests.length > 0 && <ul className="spk-people">{guests.map((g) => <li key={g.tag}><span>{g.name}</span><button className="btn" onClick={() => tell({ do: 'uninvite', kind, tag: g.tag })}>Remove</button></li>)}</ul>}
      {search}
      <ul className="spk-people">
        {!people.length && <li className="hint">{guests.length ? 'Nobody else to invite right now.' : 'Nobody else is here yet.'}</li>}
        {people.slice(0, 12).map((p) => <li key={p.id}><Face name={p.name} look={p.look} size={30} /><span>{p.name}</span><button className="btn" disabled={asked.includes(p.id)} onClick={() => { tell({ do: 'invite', kind, to: p.id }); setAsked([...asked, p.id]); setTimeout(() => setAsked((a) => a.filter((x) => x !== p.id)), SPEAKER.askMs) }}>{asked.includes(p.id) ? 'Invited' : 'Invite'}</button></li>)}
      </ul>
    </>
  )
}

const DEG = 180 / Math.PI
/** One thing about the picture: a slider for the rough of it, and buttons for one small step at a time. */
function Fine({ name, show, v, lo, hi, step, set, round }: { name: string; show: string; v: number; lo: number; hi: number; step: number; set: (n: number) => void; /** Past the end it goes on at the other. */ round?: boolean }) {
  const to = (n: number) => {
    const s = Math.round(n / step) * step
    set(round ? (s > hi ? s - (hi - lo) : s < lo ? s + (hi - lo) : s) : Math.min(hi, Math.max(lo, s)))
  }
  return (
    <div className="field slide spk-fine"><span>{name}<b>{show}</b></span>
      <button className="btn icon" aria-label={`${name}: less`} onClick={() => to(v - step)}>−</button>
      <input type="range" aria-label={name} min={lo} max={hi} step={step} value={v} onChange={(e) => to(Number(e.target.value))} />
      <button className="btn icon" aria-label={`${name}: more`} onClick={() => to(v + step)}>+</button>
    </div>
  )
}
/** Where a projector's picture hangs and how large it is, for its owner. */
function Picture({ p }: { p: Speaker }) {
  const { ry } = p
  const up = p.up ?? PROJECTOR.up
  const size = p.size ?? 1
  const aim = (v: Partial<Aim>) => aimProjector({ ry, up, size, ...v })
  // -180 to 180, whichever way round it was planted
  const turn = Math.round(Math.atan2(Math.sin(ry), Math.cos(ry)) * DEG)
  const same = up === PROJECTOR.up && size === 1
  return (
    <>
      <h3>Picture</h3>
      <Fine name="Rotation" show={`${turn}°`} v={turn} lo={-180} hi={180} step={1} round set={(n) => aim({ ry: n / DEG })} />
      <Fine name="Height" show={`${up.toFixed(2)} m`} v={up} lo={PROJECTOR.ups[0]} hi={PROJECTOR.ups[1]} step={0.05} set={(n) => aim({ up: n })} />
      <Fine name="Size" show={`${Math.round(size * 100)}%`} v={size} lo={PROJECTOR.sizes[0]} hi={PROJECTOR.sizes[1]} step={0.05} set={(n) => aim({ size: n })} />
      {!same && <button className="btn" onClick={() => aim({ up: PROJECTOR.up, size: 1 })}>Usual height and size</button>}
    </>
  )
}

/** Where a projector's sound comes from, or what is missing for it. */
function Sound({ p, mine }: { p: Speaker; mine: boolean }) {
  const list = useSpeakers((s) => s.list)
  const have = useStore((s) => s.owned.includes(SPEAKER.item))
  const from = soundOf(p, list)
  if (!mine) return from ? null : <p className="hint">No sound: {p.name} has no speaker beside it.</p>
  const planted = list.some((s) => plantedId('projector', s.id) === p.id)
  if (from) return <><p className="hint">The sound comes out of your Bluetooth speaker. Stand within {SPEAKER.far} m of it to hear it.</p><Volume vol={from.vol} /></>
  return (
    <div className="spk-need">
      <ItemIcon item={SPEAKER.item} size={44} />
      <span><b>No sound yet</b><small>{have ? `${planted ? 'Move' : 'Plant'} your Bluetooth speaker within ${PROJECTOR.link} m of the projector.` : 'The sound needs a Bluetooth speaker beside it.'}</small></span>
      {have ? <button className="btn primary" onClick={() => plantMine('speaker')}>{planted ? 'Move here' : 'Plant here'}</button> : <button className="btn primary" onClick={() => openStore('fun')}>Get one</button>}
    </div>
  )
}

function Panel({ s, mine }: { s: Speaker; mine: boolean }) {
  const kind = plantedKind(s.id)
  const say = SAY[kind]
  const film = useSpeakers((x) => (kind === 'speaker' ? x.list.find((p) => p.id === plantedId('projector', s.id) && p.song && p.held === undefined && soundOf(p, [s])) : undefined))
  const room = useSpeakers((x) => x.rooms.find((r) => r.id === s.id))
  const hear = useSpeakers((x) => x.hear === s.id)
  const off = useSpeakers((x) => x.off)
  const tag = useStore((x) => x.players[x.myId]?.tag)
  const zone = useStore((x) => x.zone)
  const admin = useAdminWaiting() !== null
  const [whole, setWhole] = useState(false)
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
      <div className="spk-now"><b>{s.song?.title ?? 'Nothing is playing'}</b><small>{s.song ? `Added by ${s.song.name}${s.held !== undefined ? ', paused' : ''}` : film ? `${film.song!.title} is on the projector.` : room ? `Add a ${say.one} and it starts right away.` : `${s.name} has not picked a ${say.one} yet.`}</small></div>
      {s.song && <Progress s={s} seek={mine && !film} />}
      {mine && s.song && !film && <div className="spk-keys">
        <button className="btn" aria-label={`Back ${HOP} seconds`} onClick={() => seekMine(kind, secsIn(s) - HOP)}>−{HOP} s</button>
        <button className="btn primary" onClick={() => tell({ do: 'pause', kind, on: s.held === undefined })}>{s.held === undefined ? 'Pause' : 'Play'}</button>
        <button className="btn" aria-label={`Forward ${HOP} seconds`} onClick={() => seekMine(kind, secsIn(s) + HOP)}>+{HOP} s</button>
        <button className="btn" onClick={() => tell({ do: 'skip', kind })}>{queue.length ? `Next ${say.one}` : 'Stop'}</button>
      </div>}
      {film && <p className="hint">It is playing the sound of {mine ? 'your' : `${s.name}'s`} projector now. Its own tracks go on after that.</p>}
      {kind === 'projector' && <Sound p={s} mine={mine} />}
      {kind === 'speaker' && s.song && !hear && !off && s.held === undefined && s.vol > 0 && <p className="hint" key={zone}>{here ? 'You are too far away to hear it. Walk closer.' : 'Speakers are not heard here at the fest. Walk over to it to listen.'}</p>}
      {mine && kind === 'speaker' && <Volume vol={s.vol} />}
      {room ? <>
        <AddSong id={s.id} />
        <h3>Up next{queue.length ? ` (${queue.length})` : ''}</h3>
        <ul className="tracks">
          {!queue.length && <li className="hint">The queue is empty.</li>}
          {(whole ? queue : queue.slice(0, SHOWN)).map((q) => <Song key={q.id} q={q} drop={mine || q.by === tag ? () => tell({ do: 'remove', id: s.id, song: q.id }) : undefined} />)}
        </ul>
        {queue.length > SHOWN && <button className="btn" onClick={() => setWhole(!whole)}>{whole ? 'Show less' : `Show all ${queue.length}`}</button>}
        {mine && queue.length > 1 && <Clear kind={kind} />}
        <p className="hint">{say.limit} A link to a public playlist adds all of it, up to {SPEAKER.queue}.{!mine && ` You can have ${SPEAKER.each} waiting at once.`}</p>
      </> : <p className="hint">Ask {s.name} to invite you if you want to add {say.many}.</p>}
      {mine && kind === 'projector' && <Picture p={s} />}
      {mine && room && <Invites kind={kind} guests={room.guests} />}
      {mine ? <div className="spk-keys">
        <button className="btn" onClick={() => plantMine(kind)} disabled={!here}>Move it to me</button>
        <button className="btn" onClick={() => { if (!sure) return setSure(true); tell({ do: 'pack', kind }) }}>{sure ? 'Pack up and clear?' : 'Pack up'}</button>
      </div> : <div className="spk-keys">
        {room && <button className="btn" onClick={() => tell({ do: 'leave', id: s.id })}>Leave this {kind}</button>}
        {admin && <button className="btn" onClick={() => { if (!sure) return setSure(true); tell({ do: 'pack', id: s.id }) }}>{sure ? 'Take it away?' : 'Admin: take it away'}</button>}
      </div>}
    </>
  )
}

/** Your own one before it stands anywhere: first buy it, then plant it, then pick what plays. */
function Start({ kind }: { kind: Planted }) {
  const have = useStore((s) => s.owned.includes(kind))
  // Read again when you walk into another area
  useStore((s) => s.zone)
  const here = speakerOk(me.pos.x, me.pos.z)
  return (
    <div className="spk-start">
      <ItemIcon item={kind} size={96} />
      {have ? <>
        <b>Plant your {kind} first</b>
        <p>{SAY[kind].then} It works in {SPEAKER_WHERE}.</p>
        <button className="btn primary" disabled={!here} onClick={() => plantMine(kind)}>{here ? 'Plant it here' : 'Not allowed here'}</button>
      </> : <>
        <b>{SAY[kind].pitch}</b>
        <p>{SAY[kind].about}</p>
        <button className="btn primary" onClick={() => openStore('fun')}><Icon n="coin" size={18} />Get one for {ITEM_PRICE[kind]!.toLocaleString('en-IN')} coins</button>
      </>}
    </div>
  )
}

/** The app of your speaker, and the one of your projector. */
export function SpeakerApp({ kind, Bar }: { kind: Planted; Bar: (p: { title: string }) => React.ReactNode }) {
  const all = useSpeakers((s) => s.list)
  const list = all.filter((s) => plantedKind(s.id) === kind)
  const rooms = useSpeakers((s) => s.rooms)
  const hear = useSpeakers((s) => s.hear)
  const view = useSpeakers((s) => s.view)
  const off = useSpeakers((s) => s.off)
  const tag = plantedId(kind, useStore((s) => s.players[s.myId]?.tag) ?? '')
  // Mine, the ones I was invited to, and the one I hear or tapped
  const tabs = list.filter((s) => s.id !== tag && (rooms.some((r) => r.id === s.id) || s.id === hear || s.id === view))
  const mine = list.find((s) => s.id === tag)
  const on = view === 'mine' ? mine : list.find((s) => s.id === view) ?? mine ?? tabs[0]
  const own = !on || on === mine
  return (
    <>
      <Bar title={SAY[kind].title} />
      <div className="music-app spk">
        {tabs.length > 0 && <div className="seg" role="tablist" aria-label={`${SAY[kind].title}s`}>
          <button role="tab" aria-selected={own} onClick={() => openPlanted(kind, 'mine')}>Mine</button>
          {tabs.slice(0, 3).map((s) => <button key={s.id} role="tab" aria-selected={s === on} onClick={() => openSpeaker(s.id)}>{s.name}</button>)}
        </div>}
        {on ? <Panel key={on.id} s={on} mine={own} /> : <Start kind={kind} />}
        <label className="toggle"><span><b>Mute all speakers</b><small>Only for you{kind === 'projector' && ', projectors too'}</small></span><input type="checkbox" checked={off} onChange={(e) => speakersOff(e.target.checked)} /></label>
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
    <div key={`s${a.id}`} className="panel" role="alertdialog" aria-label={`${SAY[plantedKind(a.id)].title} invitation`}>
      <p className="offer"><ItemIcon item={plantedKind(a.id)} size={44} /><span><b>{a.name}</b> invites you to add {SAY[plantedKind(a.id)].many} to their {plantedKind(a.id)}.</span></p>
      <div><button className="btn" onClick={() => answerSpeaker(a, false)}>No thanks</button><button className="btn primary" onClick={() => answerSpeaker(a, true)}>Accept</button></div>
    </div>
  ))
}
/** Shown when the browser holds back the sound of the speaker or projector beside you. */
export function SpeakerSound() {
  const id = useSpeakers((s) => (s.blocked ? s.hear : null))
  const app = useStore((s) => s.phone === 'speaker' || s.phone === 'projector')
  if (!id || app) return null
  return <button className="btn primary tap-sound" onClick={() => { unlock(id); if (plantedKind(id) === 'speaker') openSpeaker(id) }}>Hear the {plantedKind(id)}</button>
}
