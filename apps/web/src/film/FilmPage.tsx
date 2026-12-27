import { AREAS, type Filmed, MOMENT_NAMES, type MomentFilm, dayOf, reelSecs } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { filming } from '../lib/filming.ts'
import { type Quality } from '../lib/gfx.ts'
import { set } from '../lib/store.ts'
import { keepFilm, momentFilm, nameOf, setKey, studioState, tell } from '../lib/studio.ts'
import { World } from '../scene/World.tsx'
import { giveClock, takeClock } from './clock.ts'
import { SIZE } from './encode.ts'
import { join } from './join.ts'
import { make, play } from './play.ts'
import './film.css'

const LEVELS: readonly Quality[] = ['high', 'super', 'ultra']
/** What a phone can have on top of the game itself. */
const WATCH: readonly Quality[] = ['low', 'mid', 'high', 'super']
/** The server's browser is given up on when it says nothing for minutes. */
const BEAT_MS = 10_000
/** What the gallery hears while this page works inside it. */
export interface FilmNews { film: true; part: number; note: string; end?: boolean; error?: string }
/** What the gallery tells it, and hears, while it only plays. `play` is the moment to show, 0 for none. */
export interface WatchWish { play: number }
export interface WatchNews { watch: number; state: 'ready' | 'wait' | 'on' | 'end' | 'bad'; part?: number; error?: string }

/** Plays whatever the gallery asks for, until it asks for something else. */
function watch() {
  const say = (n: WatchNews) => parent.postMessage(n, location.origin)
  let wish = 0
  /** Goes up with every wish, so that the same moment can be asked for again. */
  let turn = 0
  let busy = false
  let first = true
  const got = new Map<number, Promise<MomentFilm>>()
  const fetched = (id: number) => {
    let f = got.get(id)
    if (!f) { got.set(id, (f = momentFilm(id))); f.catch(() => got.delete(id)) }
    return f
  }
  const go = async () => {
    if (busy) return
    busy = true
    while (wish) {
      const [id, mine] = [wish, turn]
      const stop = () => turn !== mine
      say({ watch: id, state: 'wait' })
      try {
        const film = await fetched(id)
        if (first) await new Promise((r) => setTimeout(r, 1500)) // The scene is built
        if (stop()) continue
        takeClock()
        const all = await play(film, (part) => say({ watch: id, state: 'on', part }), stop, first)
        first = false
        if (all) say({ watch: id, state: 'end' })
      } catch (e) {
        console.error('moment not played', id, e)
        if (!stop()) say({ watch: id, state: 'bad', error: e instanceof Error ? e.message : String(e) })
      }
      if (!stop()) wish = 0
    }
    busy = false
  }
  addEventListener('message', (e: MessageEvent<WatchWish>) => {
    if (e.origin !== location.origin || e.source !== parent || typeof e.data?.play !== 'number') return
    wish = e.data.play
    turn++
    void go()
  })
  say({ watch: 0, state: 'ready' })
}

/**
 * Films moments the server kept as upright videos and photos, and joins clips into a reel. Nobody uses this page by hand: the
 * gallery in Admin, Fest, Moments has it in a frame, and the server's browser opens it at night (apps/server/src/studio.ts).
 * After the # come a key (k), the moments (ids, in the reel's order), reel=1, level and dpr. With watch=1 it films nothing,
 * and plays what the gallery asks for, one moment after another.
 */
export function FilmPage() {
  const [world, setWorld] = useState(false)
  const [note, setNote] = useState('Starting')
  const began = useRef(false)
  useEffect(() => {
    if (began.current) return
    began.current = true
    const q = new URLSearchParams(location.hash.slice(1))
    setKey(q.get('k') ?? '')
    const ids = (q.get('ids') ?? '').split(',').map(Number).filter((n) => n > 0)
    const reel = q.has('reel')
    if (q.has('watch')) {
      const level = WATCH.find((l) => l === q.get('level')) ?? 'low'
      filming.dpr = Math.min(3, Math.max(1, Number(q.get('dpr')) || 1))
      set({ quality: level, level, names: true, phase: 'play', loading: false, popups: false, touring: false })
      setWorld(true)
      setNote('')
      return watch()
    }
    const level = LEVELS.find((l) => l === q.get('level')) ?? 'high'
    filming.dpr = Math.min(3, Math.max(1, Number(q.get('dpr')) || 3))

    let beatAt = 0
    let last = ''
    const say = (part: number, text: string, more?: Partial<FilmNews>) => {
      if (parent !== window) parent.postMessage({ film: true, part, note: text, ...more } satisfies FilmNews, location.origin)
      if (text !== last) { last = text; setNote(text) }
      // Real time: the page's own clock may be stopped
      const now = new Date().getTime()
      if (now - beatAt < BEAT_MS) return
      beatAt = now
      void tell('beat', { part, note: text }).catch(() => {})
    }
    const work = async () => {
      say(0, 'Starting')
      // Without a decoder clips can only be joined as they are, so the same encoder has to have made them all
      const reads = typeof VideoDecoder !== 'undefined' && !!(await VideoDecoder.isConfigSupported({ codec: 'avc1.640028' }).catch(() => null))?.supported
      const { moments, filmed } = await studioState()
      const clip = (id: number, all: Filmed[]) => all.find((f) => f.kind === 'clip' && f.moment?.id === id && (!reel || reads || f.soft))
      const todo = ids.filter((id) => !clip(id, filmed)).flatMap((id) => moments.find((m) => m.id === id) ?? []).sort((a, b) => a.ts - b.ts) // The fest's clocks do not like to go back
      const share = reel ? 0.95 : 1
      let failed = ''
      if (todo.length) {
        set({ quality: level, level, names: true, phase: 'play', loading: false, popups: false, touring: false })
        setWorld(true)
        say(0, 'Building the fest')
        // The scene is built, its pictures and letters fetched
        await new Promise((r) => setTimeout(r, 4000))
      }
      for (const [i, m] of todo.entries()) {
        const text = `Filming ${i + 1} of ${todo.length}: ${MOMENT_NAMES[m.kind].toLowerCase()}, ${AREAS[m.area]}`
        const at = (part: number) => say(((i + part) / todo.length) * share, text)
        at(0)
        try {
          const film = await momentFilm(m.id)
          takeClock()
          const made = await make(film, nameOf(m), undefined, at, () => false).finally(giveClock)
          if (made) await keepFilm(made.video, made.still, { kind: 'clip', moment: m, style: made.style, secs: made.secs, soft: made.soft })
        } catch (e) {
          console.error('moment not filmed', m.id, e)
          failed = e instanceof Error ? e.message : String(e)
        }
      }
      if (!reel) { if (failed) throw new Error(failed); return }
      say(share, 'Putting the reel together')
      const now = (await studioState()).filmed
      const clips = ids.flatMap((id) => clip(id, now) ?? [])
      if (clips.length < 2) throw new Error(failed || 'Too few of the clips could be filmed.')
      const secs = reelSecs(clips.length)
      const get = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error('A clip could not be read.'); return r.blob() }
      const blobs: Blob[] = []
      for (const c of clips) blobs.push(await get(c.video))
      const name = `reel_${dayOf(clips[0].ts)}`
      const video = await join(blobs, secs, `${name}.mp4`, (p) => say(share + p * 0.03, 'Putting the reel together'))
      const still = new File([await get(clips[0].still)], `${name}.jpg`, { type: 'image/jpeg' })
      say(0.98, 'Saving the reel')
      await keepFilm(video, still, { kind: 'reel', secs: Math.round(clips.reduce((s, c) => s + Math.min(secs, c.secs), 0)), clips: clips.length })
    }
    work().then(() => '', (e) => { console.error('film', e); return e instanceof Error ? e.message : String(e) }).then(async (error) => {
      await tell('end', { error }).catch(() => {})
      say(1, error || 'Done', { end: true, error: error || undefined })
    })
  }, [])
  return <div className="film"><div className="film-view" style={{ width: SIZE[0] / 3, height: SIZE[1] / 3 }}>{world && <World />}</div><p>{note}</p></div>
}
