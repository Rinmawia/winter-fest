import { MUSIC, type MusicTrack, showNow, youtubeId } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { send } from '../lib/net.ts'
import { serverNow } from '../lib/runtime.ts'
import { set, useStore } from '../lib/store.ts'

const thumb = (vid: string) => `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`
const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

function Track({ t, sub }: { t: MusicTrack; sub: string }) {
  return <li className="track"><img src={thumb(t.vid)} alt="" /><span><b>{t.title || 'A YouTube video'}</b><small>{sub}</small></span></li>
}

/** Paste a YouTube link, pay, and it plays on the big screen for everyone. Then the screen goes back to the regular show. */
export function MusicApp({ Bar }: { Bar: (p: { title: string }) => React.ReactNode }) {
  const music = useStore((s) => s.music)
  const coins = useStore((s) => s.coins)
  const onAir = useStore((s) => !!s.stage?.live)
  const shows = useStore((s) => s.shows)
  const show = showNow(shows, serverNow())
  const closed = onAir || show !== null
  const [url, setUrl] = useState('')
  const [sure, setSure] = useState(false)
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  const vid = youtubeId(url)
  const short = coins < MUSIC.price
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!vid || closed) return
    if (short) return set({ phone: null, modal: { k: 'coins' } })
    if (!sure) return setSure(true)
    send({ t: 'music', url })
    setUrl('')
    setSure(false)
  }
  const now = music.now
  const left = now ? now.until - serverNow() : 0
  return (
    <>
      <Bar title="Music" />
      <div className="music-app">
        <p className="hint">Put a song on the big screen for everyone. Paste a YouTube link: {MUSIC.price.toLocaleString('en-IN')} coins a request, up to {MUSIC.maxSecs / 60} minutes long. After it plays, the screen goes back to the regular show. Songs only: memes, pranks, rickrolls and upsetting videos are turned down before you pay.</p>
        {show ? <p className="note" role="status">{show.open ? 'A live show is on, so song requests are off. They open again when it ends' : `A ${show.live ? 'live show' : 'scheduled video'} is on, so song requests are off. They open again in ${clock(show.until - serverNow())}`}, and songs already waiting keep their place.</p> : onAir && <p className="note" role="status">The stage is live right now, so requests are closed. They open again when the show ends.</p>}
        {!closed && <form className="music-ask" onSubmit={submit}>
          <input value={url} onChange={(e) => { setUrl(e.target.value); setSure(false) }} inputMode="url" autoComplete="off" spellCheck={false} aria-label="YouTube link" placeholder="https://youtu.be/…" />
          {url.trim() && !vid && <p className="hint bad" role="status">That does not look like a YouTube link. Copy it from the Share button on YouTube.</p>}
          {vid && <img src={thumb(vid)} alt="The video you picked" />}
          <button className="btn primary" disabled={!vid}>{short ? `Top up: ${MUSIC.price.toLocaleString('en-IN')} coins needed` : sure ? `Pay ${MUSIC.price.toLocaleString('en-IN')} coins?` : `Request it for ${MUSIC.price.toLocaleString('en-IN')} coins`}</button>
        </form>}
        <h3>On the big screen</h3>
        <ul className="tracks">{show ? <li className="track"><img src={thumb(show.vid)} alt="" /><span><b>{show.title || 'A YouTube video'}</b><small>{show.live ? 'Live, picked by the organisers' : 'Scheduled by the organisers'}</small></span></li> : now ? <Track t={now} sub={`Requested by ${now.name}${left > 0 ? `, ${clock(left)} left` : ''}`} /> : <li className="hint">No request playing. The regular show is on.</li>}</ul>
        {music.queue.length > 0 && <>
          <h3>Up next</h3>
          <ul className="tracks">{music.queue.map((t, i) => <Track key={i} t={t} sub={`Requested by ${t.name}`} />)}</ul>
        </>}
        <p className="hint">While an organiser has picked a video, requests wait their turn.</p>
      </div>
    </>
  )
}
