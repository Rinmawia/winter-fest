import { type Show, SHOWS, youtubeId } from '@winter-fest/shared'
import { useState } from 'react'
import { Field, Sure } from './bits.tsx'

const when = (ts: number) => new Date(ts).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const time = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
/** What a datetime-local box wants, in this device's own time. */
const local = (ts: number) => new Date(ts - new Date(ts).getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
const QUARTER = 15 * 60_000

/** YouTube videos with a time on the big screen. */
export function Shows({ shows, act }: { shows?: Show[]; act: (body: object, done?: string) => void }) {
  if (!shows) return <section className="card"><h2>Scheduled videos</h2><p className="small">The game server is older than this page. Deploy again to see this.</p></section>
  const now = Date.now()
  // A live show without a set end has its own card
  const list = shows.filter((s) => !s.open)
  return (
    <section className="card">
      <h2>Scheduled videos</h2>
      <p className="small">Any public YouTube video, at the time you pick. It takes over the big screen for everyone, even from a live stream, and the screens beside the stage show what is on and what is coming up in the next day. Song requests are off while it plays, and songs already paid for wait and play after it.</p>
      {/* A video that just went in empties the form */}
      <Add key={shows.reduce((n, s) => Math.max(n, s.id), 0)} act={act} />
      {!list.length && <p className="small">Nothing scheduled.</p>}
      <ul className="list">{list.map((s) => {
        const on = now >= s.at && now < s.until
        return <li key={s.id}><img src={`https://i.ytimg.com/vi/${s.vid}/mqdefault.jpg`} alt="" /><div><b>{s.title || s.vid}</b>{on && <em className="on">On now</em>}<small>{when(s.at)} to {time(s.until)}{s.live ? ', live stream' : ''}</small></div><Sure label={on ? 'Stop' : 'Remove'} ask={on ? 'Tap to stop it' : 'Tap to remove'} onClick={() => act({ action: 'showRemove', id: s.id }, on ? 'Stopped. The regular show is back.' : 'Taken off the schedule.')} /></li>
      })}</ul>
    </section>
  )
}

/** Any public live stream, from any channel, on the big screen now and until it ends. */
export function Live({ shows, act }: { shows?: Show[]; act: (body: object, done?: string) => void }) {
  const [url, setUrl] = useState('')
  if (!shows) return null
  const now = Date.now()
  const on = shows.find((s) => s.open)
  const over = shows.find((s) => !s.open && now >= s.at && now < s.until)
  return (
    <section className="card">
      <h2>Live from YouTube</h2>
      <p className="small">Any public live video, from any channel. It goes on the big screen for everyone right away and stays until the live ends or you stop it. Song requests are off the whole time, and songs already paid for play after it.</p>
      {on && <ul className="list"><li><img src={`https://i.ytimg.com/vi/${on.vid}/mqdefault.jpg`} alt="" /><div><b>{on.title || on.vid}</b><em className="on">{over ? 'Back after the scheduled video' : 'On now'}</em><small>Since {when(on.at)}</small></div><Sure label="Stop" ask="Tap to stop it" onClick={() => act({ action: 'showRemove', id: on.id }, 'Stopped. The regular show is back, and song requests are open.')} /></li></ul>}
      <form className="bare" onSubmit={(e) => { e.preventDefault(); act({ action: 'liveAdd', id: url }, 'It is on the big screen for everyone.') }}>
        <Field label={on ? 'Change to another live' : 'Link of the live video'} value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" autoComplete="off" placeholder="https://youtube.com/live/…" required hint={url.trim() && !youtubeId(url) ? 'Open the live video itself and copy its Share link. A channel link does not work.' : undefined} />
        <button className="btn primary" disabled={!youtubeId(url)}>Go live</button>
      </form>
    </section>
  )
}

function Add({ act }: { act: (body: object, done?: string) => void }) {
  const [url, setUrl] = useState('')
  const [first] = useState(() => local(Math.ceil((Date.now() + 60_000) / QUARTER) * QUARTER))
  return (
    <form className="bare" onSubmit={(e) => {
      e.preventDefault()
      const f = new FormData(e.currentTarget)
      const at = new Date(String(f.get('at'))).getTime()
      act({ action: 'showAdd', id: url, amount: at, mins: Number(f.get('mins')) || 0 }, `Scheduled for ${when(at)}.`)
    }}>
      <Field label="YouTube link" name="url" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" autoComplete="off" placeholder="https://youtube.com/watch?v=…" required hint={url.trim() && !youtubeId(url) ? 'That does not look like a YouTube link yet.' : undefined} />
      <div className="two">
        <Field label="Starts, in your time" name="at" type="datetime-local" defaultValue={first} required />
        <Field label="Minutes to play" name="mins" type="number" min={1} max={SHOWS.maxMins} step={1} hint="Leave empty for the whole video. Live streams need it." />
      </div>
      <button className="btn primary" disabled={!youtubeId(url)}>Schedule it</button>
    </form>
  )
}
