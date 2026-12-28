import { AREAS, type Filmed, MOMENTS, MOMENT_NAMES, type MomentInfo, REEL, type StudioState, bestOf, dayOf, reelSecs } from '@winter-fest/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { FilmNews } from '../film/FilmPage.tsx'
import type { Style } from '../film/shots.ts'
import { saveFile } from '../lib/save.ts'
import { type Call, nameOf, studioState, tell, theKey } from '../lib/studio.ts'
import { Sure, useTask } from './bits.tsx'
import { Watch } from './Watch.tsx'

const SHOW = ['All', 'Reels', 'Videos', 'Photos'] as const
const at = (ts: number) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(ts)
const dayName = (day: string) => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(`${day}T00:00Z`))
const titleOf = (f: Filmed) => (f.kind === 'reel' ? `Reel${f.day ? ` of ${dayName(f.day)}` : ''}` : f.moment ? MOMENT_NAMES[f.moment.kind] : 'Clip')
const SHOTS: Partial<Record<string, string>> = { portrait: 'Portrait', mid: 'Mid shot', wide: 'Wide shot', drone: 'Drone shot' } satisfies Partial<Record<Style, string>>
const underOf = (f: Filmed) => (f.kind === 'reel' ? `${f.secs} s, ${f.clips} clips` : f.moment ? `${f.style && SHOTS[f.style] ? `${SHOTS[f.style]}, ` : ''}${AREAS[f.moment.area]}, ${at(f.ts)}` : at(f.ts))
/** Whether this device could film if the server's browser fails. A phone gets hot, or runs out of memory. */
const strong = () => matchMedia('(pointer: fine)').matches && innerWidth > 800
/** How many tiles there are at first, and more with each press. */
const MORE = 48

interface Tile { f: Filmed; photo: boolean }

/** Videos and photos of the fest that make themselves, and reels out of them. */
export function Moments({ call, act }: { call: Call; act: (body: object, done?: string) => void }) {
  const [s, setS] = useState<StudioState | null>(null)
  const [error, setError] = useState('')
  const [show, setShow] = useState<(typeof SHOW)[number]>('All')
  const [most, setMost] = useState(MORE)
  const [open, setOpen] = useState<Tile | null>(null)
  /** Moments to look through one by one, filmed or not, and which one is on. */
  const [watch, setWatch] = useState<{ ids: number[]; id: number } | null>(null)
  /** Moments picked for a reel, in its order. */
  const [picks, setPicks] = useState<number[] | null>(null)
  /** Unfilmed moments picked to be filmed together. */
  const [batch, setBatch] = useState<number[] | null>(null)
  /** What is being filmed in this window. */
  const [here, setHere] = useState<{ src: string; part: number; note: string } | null>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const { busy, run, note, setError: fail } = useTask()

  const load = useCallback(async () => {
    try { setS(await studioState(call)); setError('') } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }, [call])
  useEffect(() => { void load(); const t = setInterval(() => { if (!document.hidden) void load() }, 6000); return () => clearInterval(t) }, [load])
  useEffect(() => {
    const hear = (e: MessageEvent<FilmNews>) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow || !e.data?.film) return
      const { part, note, end, error } = e.data
      if (!end) return setHere((h) => h && { ...h, part, note })
      setHere(null)
      if (error) fail(error)
      void load()
    }
    addEventListener('message', hear)
    return () => removeEventListener('message', hear)
  }, [load, fail])
  // From the wall of moments to one of them and back, both begin at the top
  const top = useRef<HTMLElement>(null)
  const watching = watch !== null
  const was = useRef(false)
  useEffect(() => { if (watching !== was.current) top.current?.scrollIntoView({ block: 'start' }); was.current = watching }, [watching])
  if (!s) return <p>{error || 'Loading…'}</p>

  const clipOf = new Map(s.filmed.flatMap((f) => (f.kind === 'clip' && f.moment ? [[f.moment.id, f] as const] : [])))
  const raw = s.moments.filter((m) => !clipOf.has(m.id))
  // Some may have been filmed, or have gone, since they were picked
  const chosen = (batch ?? []).filter((id) => raw.some((m) => m.id === id))
  const working = s.job?.state === 'running' ? s.job : null
  /** What the last job was about and is still there. */
  const again = (s.job?.ids ?? []).filter((id) => clipOf.has(id) || s.moments.some((m) => m.id === id))
  const film = (ids: number[], reel: boolean, inHere = false) => void run(async () => {
    const missing = ids.some((id) => !clipOf.has(id))
    if (missing && !inHere) {
      await tell('job', { ids, reel }, call)
      await load()
      setPicks(null)
      setBatch(null)
      return 'The server is on it. You can close this and come back.'
    }
    // Asks for a new key first if this one ran out
    await studioState(call)
    setHere({ src: `/?film=1#${new URLSearchParams({ k: theKey(), ids: ids.join(), level: 'ultra', dpr: '3', ...(reel && { reel: '1' }) })}`, part: 0, note: 'Starting' })
    setPicks(null)
  })
  /** Plays these, from this one on. */
  const look = (list: readonly MomentInfo[], id: number) => void run(async () => {
    // Asks for a new key first if this one ran out
    await studioState(call)
    setBatch(null)
    setWatch({ ids: list.map((m) => m.id), id })
  })
  const save = (t: Tile) => void run(async () => {
    const r = await fetch(t.photo ? t.f.still : t.f.video)
    if (!r.ok) throw new Error('That file is gone.')
    const name = t.f.kind === 'reel' ? `reel_${t.f.day ?? dayOf(t.f.ts)}_${t.f.id}` : t.f.moment ? `${nameOf(t.f.moment)}_${t.f.style}` : `clip_${t.f.id}`
    await saveFile(new File([await r.blob()], `${name}.${t.photo ? 'jpg' : 'mp4'}`, { type: t.photo ? 'image/jpeg' : 'video/mp4' }))
  })
  const post = (what: string, body: object, done?: string) => void run(async () => { await tell(what, body, call); await load(); return done })
  const pick = (id: number) => setPicks((now) => { const p = now ?? []; return  p.includes(id) ? p.filter((x) => x !== id) : p.length < REEL.most ? [...p, id] : p })

  const choose = (id: number) => setBatch((b) => { const now = (b ?? []).filter((x) => raw.some((m) => m.id === x)); return now.includes(id) ? now.filter((x) => x !== id) : now.length < REEL.batch ? [...now, id] : now })

  const tiles: Tile[] = s.filmed.flatMap((f): Tile[] => {
    const video = { f, photo: false }
    const photo = { f, photo: true }
    if (picks) return f.moment ? [video] : []
    if (f.kind === 'reel') return show === 'All' || show === 'Reels' ? [video] : []
    // The photo is also the video's cover, so All has it once
    return show === 'All' || show === 'Videos' ? [video] : show === 'Photos' ? [photo] : []
  })
  const i = open ? tiles.findIndex((t) => t.f.id === open.f.id) : -1

  const status = (here || working) && (
    <div className="mo-job" role="status">
      <p>{here ? `${here.note}. Keep this open.` : `${working!.note}. The server does this, so you can close this window.`}</p>
      <progress max={1} value={here ? here.part : working!.part} />
      <button className="btn" onClick={() => { if (here) setHere(null); else post('stop', {}) }}>Stop</button>
    </div>
  )
  const stage = here && <div className="mo-frame"><iframe ref={frame} src={here.src} title="The film while it is made" tabIndex={-1} /></div>

  if (open && !here) return (
    <section className="card mo-open">
      <div className="row"><button className="btn" onClick={() => setOpen(null)}>Back</button><p>{titleOf(open.f)}<small>{underOf(open.f)}</small></p></div>
      {open.photo ? <img key={open.f.still} src={open.f.still} alt={titleOf(open.f)} data-hold /> : <video key={open.f.video} src={open.f.video} poster={open.f.still} controls autoPlay loop playsInline />}
      {note}
      <div className="acts">
        <button className="btn" disabled={i < 1} onClick={() => setOpen(tiles[i - 1])}>Previous</button>
        <button className="btn primary" disabled={busy} onClick={() => save(open)}>{busy ? 'Getting it…' : open.photo ? 'Save photo' : 'Save video'}</button>
        <button className="btn" onClick={() => setOpen({ f: open.f, photo: !open.photo })}>{open.photo ? 'Show video' : 'Show photo'}</button>
        <button className="btn" disabled={i < 0 || i === tiles.length - 1} onClick={() => setOpen(tiles[i + 1])}>Next</button>
        <Sure label="Delete" ask={open.f.kind === 'clip' ? 'Delete the video and photo?' : 'Delete this reel?'} onClick={() => { post('drop', { id: open.f.id }); setOpen(null) }} />
      </div>
    </section>
  )

  const seen = watch && s.moments.find((m) => m.id === watch.id)
  if (watch && !here) {
    const k = watch.ids.indexOf(watch.id)
    const to = (by: number) => setWatch({ ...watch, id: watch.ids[k + by] })
    const n = picks?.indexOf(watch.id) ?? -1
    return (
      <section ref={top} className="card mo-open">
        <div className="row"><button className="btn" onClick={() => setWatch(null)}>Back</button><p>{seen ? MOMENT_NAMES[seen.kind] : 'This moment is gone'}<small>{seen && `${AREAS[seen.area]}, ${at(seen.ts)}, `}{k + 1} of {watch.ids.length}</small></p></div>
        {seen && <Watch m={seen} clip={clipOf.get(seen.id)} />}
        {note}
        <div className="acts">
          <button className="btn" disabled={k < 1} onClick={() => to(-1)}>Previous</button>
          <button className={n < 0 ? 'btn primary' : 'btn'} aria-pressed={n >= 0} disabled={!seen || (n < 0 && (picks?.length ?? 0) >= REEL.most)} onClick={() => pick(watch.id)}>{n < 0 ? 'Pick for the reel' : `Number ${n + 1}, take out`}</button>
          <button className="btn" disabled={k === watch.ids.length - 1} onClick={() => to(1)}>Next</button>
        </div>
        <div className="acts">
          {picks && picks.length > 0 && <button className="btn" disabled={busy || picks.length < REEL.least} onClick={() => { film(picks, true); setWatch(null) }}>{picks.length < REEL.least ? `${picks.length} picked, a reel needs ${REEL.least}` : `Make reel (${picks.length})`}</button>}
          {seen && !clipOf.has(seen.id) && <button className="btn" disabled={busy || !!working} onClick={() => film([seen.id], false)}>{working ? 'The server is filming' : 'Film only this'}</button>}
        </div>
      </section>
    )
  }

  const today = s.moments.filter((m) => dayOf(m.ts) === dayOf(Date.now()))
  const number = (id: number) => { const n = picks!.indexOf(id); return <i className={n < 0 ? 'mo-n' : 'mo-n on'}>{n < 0 ? '' : n + 1}</i> }
  const unfilmed = (m: MomentInfo) => (
    <button key={m.id} className="mo-raw" aria-pressed={batch ? chosen.includes(m.id) : picks ? picks.includes(m.id) : undefined} disabled={!picks && !batch && !!here} onClick={() => (batch ? choose(m.id) : picks ? pick(m.id) : look(raw, m.id))}>
      {batch ? <i className={chosen.includes(m.id) ? 'mo-n on' : 'mo-n'}>{chosen.includes(m.id) && '✓'}</i> : picks && number(m.id)}<b>{MOMENT_NAMES[m.kind]}</b><small>{AREAS[m.area]}<br />{at(m.ts)}</small>{!picks && !batch && <em>Play</em>}
    </button>
  )
  return (
    <>
      <section ref={top} className="card">
        {status}
        {stage}
        {note}
        {error && <p className="note bad" role="alert">{error}</p>}
        {!working && !here && s.job?.state === 'failed' && (
          <div className="note warn">
            <p>{s.job.day ? `Reel of ${dayName(s.job.day)}` : 'The last film'}: {s.job.note}</p>
            {strong() && again.length > 0 && <button className="btn" disabled={busy} onClick={() => film(again, s.job!.reel && again.length >= REEL.least, true)}>Do it on this computer</button>}
          </div>
        )}
        {picks ? (
          <>
            <div className="row"><p>Pick {REEL.least} to {REEL.most} clips, in the order you want them.{picks.length >= REEL.least && ` The reel will be ${Math.round(picks.length * reelSecs(picks.length))} seconds long.`}</p><button className="btn" onClick={() => setPicks(null)}>Cancel</button></div>
            <div className="acts">
              <button className="btn" disabled={!!here || !s.moments.length} onClick={() => look(s.moments, picks[0] ?? s.moments[0].id)}>Watch and pick</button>
              <button className="btn" onClick={() => setPicks(bestOf(s.moments.filter((m) => m.ts > Date.now() - 86_400_000)).map((m) => m.id))}>Pick the best of the last 24 hours</button>
              <button className="btn primary" disabled={busy || picks.length < REEL.least} onClick={() => film(picks, true)}>Make reel ({picks.length})</button>
            </div>
          </>
        ) : (
          <div className="acts">
            <button className="btn primary" disabled={!!here || raw.length + clipOf.size < REEL.least} onClick={() => { setBatch(null); setPicks([]) }}>Make a reel</button>
            <button className="btn" disabled={!!here || !!working || busy || today.length < REEL.least} onClick={() => post('job', {}, 'The server is on it. You can close this and come back.')}>Best of today, on the server</button>
          </div>
        )}
        {!picks && <div className="chips" role="group" aria-label="Show">{SHOW.map((x) => <button key={x} aria-pressed={x === show} onClick={() => { setShow(x); setMost(MORE) }}>{x}</button>)}</div>}
        {tiles.length ? (
          <div className="mo-grid">{tiles.slice(0, most).map((t) => (
            <button key={`${t.f.id}${t.photo}`} aria-label={`${t.photo ? 'Photo' : t.f.kind === 'reel' ? 'Reel' : 'Video'}: ${titleOf(t.f)}, ${underOf(t.f)}`} aria-pressed={picks ? picks.includes(t.f.moment!.id) : undefined} onClick={() => (picks ? pick(t.f.moment!.id) : setOpen(t))}>
              <img src={t.f.still} alt="" loading="lazy" />
              {picks ? number(t.f.moment!.id) : !t.photo && <i className="mo-play">{t.f.kind === 'reel' ? 'Reel' : 'Video'}</i>}
              <span><b>{titleOf(t.f)}</b><small>{underOf(t.f)}</small></span>
            </button>
          ))}</div>
        ) : <p className="small">{show === 'Reels' ? 'No reels yet.' : 'Nothing filmed yet.'} The server films new moments every hour.</p>}
        {tiles.length > most && <button className="btn" onClick={() => setMost(most + MORE)}>Show more</button>}
      </section>
      {raw.length > 0 && (
        <section className="card">
          <div className="row"><h2>Not filmed yet ({raw.length})</h2>{!picks && raw.length > 1 && <button className="btn" disabled={!!here} onClick={() => setBatch(batch ? null : [])}>{batch ? 'Cancel' : 'Select'}</button>}</div>
          {batch && (
            <div className="mo-bar">
              <p className="small">{working ? 'The server is filming. You can select now, and start when it is done.' : `Tap the ones to film, up to ${REEL.batch} at once.`}</p>
              <div className="acts">
                {chosen.length ? <button className="btn" onClick={() => setBatch([])}>Clear</button> : <button className="btn" onClick={() => setBatch(raw.slice(0, REEL.batch).map((m) => m.id))}>{raw.length > REEL.batch ? `Select the newest ${REEL.batch}` : 'Select all'}</button>}
                <button className="btn primary" disabled={!!here || !!working || busy || !chosen.length} onClick={() => film(chosen, false)}>Film {chosen.length || ''} {chosen.length === 1 ? 'clip' : 'clips'}</button>
              </div>
            </div>
          )}
          <div className="mo-grid">{raw.slice(0, most).map(unfilmed)}</div>
          {raw.length > most && tiles.length <= most && <button className="btn" onClick={() => setMost(most + MORE)}>Show more</button>}
        </section>
      )}
      <section className="card">
        <h2>How it works</h2>
        <p className="small">Any moment can be played at once, without filming it; only a clip or a reel to share has to be filmed. While people play, the server keeps ten seconds of whatever is most worth seeing, every 5 to 10 minutes, for {MOMENTS.keepDays} days. A browser at Cloudflare films the best new ones every hour, and just after midnight it joins the best {REEL.night} of the day into a reel of 30 to 60 seconds. Clips stay {REEL.keepClips} days, reels {REEL.keepReels}. Players' names are over their heads. There is no chat or sound in them.</p>
        <label className="field"><span>Clips a day, filmed by the server</span>
          <select value={s.perDay} onChange={(e) => post('auto', { n: Number(e.target.value) })}>{REEL.auto.map((n) => <option key={n} value={n}>{n ? `Up to ${n}` : 'Only those for the nightly reel'}</option>)}</select>
          <small>Browser time at Cloudflare this month: {s.used.toFixed(1)} hours. Workers Paid includes {REEL.free} a month, then an hour costs ${REEL.price}.{s.used > REEL.free && ` So far that is about $${((s.used - REEL.free) * REEL.price).toFixed(2)}.`}</small>
        </label>
        <div className="row"><p>The nightly reel is {s.night ? 'on' : 'off'}.</p><button className="btn" onClick={() => post('night', { on: !s.night })}>{s.night ? 'Turn off' : 'Turn on'}</button></div>
        <div className="row"><p>Keeping moments is {s.on ? 'on' : 'off'}.</p><button className="btn" onClick={() => { act({ action: 'moments', on: !s.on }); setTimeout(() => void load(), 600) }}>{s.on ? 'Turn off' : 'Turn on'}</button></div>
        <button className="btn" onClick={() => act({ action: 'momentNow' }, 'Keeping the next ten seconds.')}>Keep one now</button>
      </section>
    </>
  )
}
