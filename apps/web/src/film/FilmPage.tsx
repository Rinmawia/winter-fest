import { AREAS, MOMENT_NAMES, type MomentFilm, type MomentInfo, PARTY, ROOM } from '@winter-fest/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import { authToken } from '../lib/account.ts'
import { ADMIN_KEY } from '../lib/biz.ts'
import { loadLocal, saveLocal } from '../lib/cookies.ts'
import { GFX, type Quality } from '../lib/gfx.ts'
import { download } from '../lib/save.ts'
import { set } from '../lib/store.ts'
import { World } from '../scene/World.tsx'
import { giveClock, takeClock } from './clock.ts'
import { type Made, make } from './play.ts'
import type { Style } from './shots.ts'
import './film.css'

const API = `/parties/${PARTY}/${ROOM}`
const LEVELS = ['high', 'super', 'ultra'] as const satisfies readonly Quality[]
const STYLES = { auto: 'Mixed', regular: 'Regular', portrait: 'Portrait' } as const
/** How often a page that stays open asks for new ones. */
const AGAIN_MS = 60_000

async function call(path: string): Promise<Response> {
  const token = sessionStorage.getItem(ADMIN_KEY) || (await authToken())
  const r = await fetch(API + path, { headers: { authorization: `Bearer ${token ?? ''}` } })
  if (r.status === 401) throw new Error('This page is for admins. Open Admin, sign in, and come back from Fest, Moments.')
  if (!r.ok) throw new Error('The game server did not answer. Try again in a minute.')
  return r
}
const india = (ts: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', ...o }).format(ts)
const clock = (ts: number) => india(ts, { hour: 'numeric', minute: '2-digit', hour12: true })
const day = (ts: number) => india(ts, { weekday: 'short', day: 'numeric', month: 'short' })
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** Sorts by time in any folder: 2026-12-25_19-30_main-stage_dancing. */
const nameOf = (m: MomentInfo) => `${new Date(m.ts + 5.5 * 3_600_000).toISOString().slice(0, 16).replace('T', '_').replace(':', '-')}_${slug(AREAS[m.area])}_${slug(MOMENT_NAMES[m.kind])}`

/** Chrome and Edge on a computer can write straight into a folder. Elsewhere each file is a download. */
interface Folder { name: string; getFileHandle(name: string, o: { create: boolean }): Promise<{ createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }> }> }
type Picker = { showDirectoryPicker?: (o: { id: string; mode: 'readwrite'; startIn: string }) => Promise<Folder> }
const picker = (window as Picker).showDirectoryPicker?.bind(window)
async function keep(file: File, folder: Folder | null) {
  if (!folder) return download(file)
  const w = await (await folder.getFileHandle(file.name, { create: true })).createWritable()
  await w.write(file)
  await w.close()
}

/** Films the moments the server kept while nobody was looking, as upright videos and stills. Opened from Admin, Fest, Moments. */
export function FilmPage() {
  const [all, setAll] = useState<MomentInfo[] | null>(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState<number[]>(() => loadLocal('filmed', []))
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [style, setStyle] = useState<Style | 'auto'>('auto')
  const [level, setLevel] = useState<(typeof LEVELS)[number]>(() => { const l = loadLocal<string>('filmLevel', 'ultra'); return LEVELS.find((x) => x === l) ?? 'ultra' })
  const [stay, setStay] = useState(false)
  const [job, setJob] = useState<{ id: number; at: number; of: number; part: number } | null>(null)
  const [last, setLast] = useState<{ video: string; still: string } | null>(null)
  const [world, setWorld] = useState(false)
  const halt = useRef(false)
  const staying = useRef(stay)
  staying.current = stay

  const load = useCallback(async () => {
    try {
      const { moments } = await (await call('?moments')).json() as { moments?: MomentInfo[] }
      if (!moments) throw new Error('The game server does not keep moments yet. It needs the newest version.')
      setAll(moments)
      setError('')
      return moments
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); return null }
  }, [])
  useEffect(() => {
    void load().then((l) => l && setPicked(new Set(l.filter((m) => !loadLocal<number[]>('filmed', []).includes(m.id)).map((m) => m.id))))
  }, [load])

  const show = (made: Made) => setLast((was) => {
    if (was) for (const u of Object.values(was)) URL.revokeObjectURL(u)
    return { video: URL.createObjectURL(made.video), still: URL.createObjectURL(made.still) }
  })
  const run = async (list: MomentInfo[], folder: Folder | null) => {
    // Oldest first: the fest's clocks do not like to go back
    const queue = [...list].sort((a, b) => a.ts - b.ts)
    for (const [i, m] of queue.entries()) {
      if (halt.current) return
      setJob({ id: m.id, at: i + 1, of: queue.length, part: 0 })
      try {
        const film = await (await call(`?moment=${m.id}`)).json() as MomentFilm
        takeClock()
        const made = await make(film, nameOf(m), style === 'auto' ? undefined : style, (part) => setJob({ id: m.id, at: i + 1, of: queue.length, part }), () => halt.current).finally(giveClock)
        if (!made) return
        await keep(made.video, folder)
        await keep(made.still, folder)
        show(made)
        setDone((d) => { const all = [...new Set([...d, m.id])].slice(-3000); saveLocal('filmed', all); return all })
        setPicked((p) => { const n = new Set(p); n.delete(m.id); return n })
      } catch (e) {
        console.error('moment not filmed', m.id, e)
        setError(`${clock(m.ts)}, ${AREAS[m.area]}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
  }
  const start = async () => {
    let folder: Folder | null = null
    if (picker) {
      try { folder = await picker({ id: 'moments', mode: 'readwrite', startIn: 'videos' }) } catch { return }
    }
    halt.current = false
    setError('')
    setJob({ id: -1, at: 1, of: 1, part: 0 })
    if (!world) {
      set({ quality: level, level, names: false, phase: 'play', loading: false, popups: false, touring: false })
      setWorld(true)
      // The scene is built, its pictures and letters fetched
      await new Promise((r) => setTimeout(r, 4000))
    }
    await run((all ?? []).filter((m) => picked.has(m.id)), folder)
    let seen = new Set((all ?? []).map((m) => m.id))
    while (staying.current && !halt.current) {
      setJob({ id: 0, at: 0, of: 0, part: 0 })
      await new Promise((r) => setTimeout(r, AGAIN_MS))
      if (halt.current || !staying.current) break
      const list = await load()
      const fresh = list?.filter((m) => !seen.has(m.id)) ?? []
      if (list) seen = new Set(list.map((m) => m.id))
      await run(fresh, folder)
    }
    setJob(null)
  }

  const days: [string, MomentInfo[]][] = []
  for (const m of all ?? []) {
    const d = day(m.ts)
    if (days.at(-1)?.[0] !== d) days.push([d, []])
    days.at(-1)![1].push(m)
  }
  const flip = (ids: number[]) => setPicked((p) => { const n = new Set(p); const on = ids.every((i) => n.has(i)); for (const i of ids) if (on) n.delete(i); else n.add(i); return n })
  return (
    <div className="film">
      <div className="film-view">{world ? <World /> : <p>The film shows here while it is made.</p>}</div>
      <main>
        <h1>Moments</h1>
        <p>The game server keeps ten seconds of the fest every 5 to 10 minutes while people are playing. Here they become upright videos (7 seconds, no sound) and photos, 1080 by 1920, without names over heads.</p>
        {error && <p className="film-bad" role="alert">{error}</p>}
        <div className="film-set">
          <label>Style <select value={style} disabled={!!job} onChange={(e) => setStyle(e.target.value as Style | 'auto')}>{Object.entries(STYLES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label>Graphics <select value={level} disabled={world} onChange={(e) => { const l = e.target.value as typeof level; setLevel(l); saveLocal('filmLevel', l) }}>{LEVELS.map((l) => <option key={l} value={l}>{GFX[l].name}</option>)}</select></label>
          <label><input type="checkbox" checked={stay} onChange={(e) => setStay(e.target.checked)} /> Stay open and film new ones as they come</label>
        </div>
        {job ? (
          <div className="film-job" role="status">
            <p>{job.id < 0 ? 'Building the fest' : job.id ? `Filming ${job.at} of ${job.of}` : 'Waiting for the next moment'}</p>
            <progress max={1} value={job.of ? (job.at - 1 + job.part) / job.of : 0} />
            <button className="btn" onClick={() => { halt.current = true; if (!job.id) setJob(null) }}>Stop</button>
          </div>
        ) : <button className="btn primary" disabled={!picked.size && !stay} onClick={() => void start()}>{picker ? 'Choose a folder and film' : 'Film and download'} {picked.size ? `(${picked.size})` : ''}</button>}
        {last && <div className="film-last"><video src={last.video} controls loop muted autoPlay playsInline /><img src={last.still} alt="The newest photo" /></div>}
        {all?.length === 0 && <p>Nothing yet. The first one comes a few minutes after somebody starts to play.</p>}
        {days.map(([d, list]) => (
          <section key={d}>
            <h2>{d} <button className="btn" disabled={!!job} onClick={() => flip(list.map((m) => m.id))}>{list.every((m) => picked.has(m.id)) ? 'None' : 'All'}</button></h2>
            <ul>{list.map((m) => (
              <li key={m.id}><label>
                <input type="checkbox" disabled={!!job} checked={picked.has(m.id)} onChange={() => flip([m.id])} />
                <span><b>{MOMENT_NAMES[m.kind]}</b>, {AREAS[m.area]}<small>{clock(m.ts)}, {m.people} {m.people === 1 ? 'person' : 'people'} around{done.includes(m.id) && ', filmed'}</small></span>
              </label></li>
            ))}</ul>
          </section>
        ))}
      </main>
    </div>
  )
}
