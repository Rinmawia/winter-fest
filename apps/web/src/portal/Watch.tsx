import { AREAS, type Filmed, MOMENT_NAMES, type MomentInfo } from '@winter-fest/shared'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import type { WatchNews, WatchWish } from '../film/FilmPage.tsx'
import { filming } from '../lib/filming.ts'
import { get } from '../lib/store.ts'
import { theKey } from '../lib/studio.ts'

/** The film page is always this wide inside. */
const WIDE = 360

/**
 * One moment, played at once and as it would be filmed: the film page draws it live in a frame, which stays for the next one,
 * so only the first takes a while. A clip that is filmed already is simply shown.
 */
export function Watch({ m, clip, children }: { m: MomentInfo; clip?: Filmed; children?: ReactNode }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(1)
  const [ready, setReady] = useState(false)
  const [news, setNews] = useState<WatchNews | null>(null)
  // A light picture is enough to choose by. The game's own world is still in memory behind it
  const [src] = useState(() => {
    const { quality, touch } = get()
    return `/?film=1#${new URLSearchParams({ k: theKey(), watch: '1', level: touch ? (quality === 'low' ? 'low' : 'mid') : quality === 'ultra' ? 'super' : quality, dpr: touch ? '1.5' : '2' })}`
  })
  const ask = (play: number) => frame.current?.contentWindow?.postMessage({ play } satisfies WatchWish, location.origin)
  useEffect(() => {
    filming.over = true
    return () => { filming.over = false }
  }, [])
  useEffect(() => {
    const hear = (e: MessageEvent<WatchNews>) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow || typeof e.data?.watch !== 'number') return
      if (e.data.state === 'ready') setReady(true)
      else setNews(e.data)
    }
    addEventListener('message', hear)
    return () => removeEventListener('message', hear)
  }, [])
  const live = !clip
  // Not before the frame says that it listens
  useEffect(() => { if (ready) ask(live ? m.id : 0) }, [ready, live, m.id])
  useEffect(() => {
    const fit = new ResizeObserver(([e]) => setSize(e.contentRect.width / WIDE))
    fit.observe(box.current!)
    return () => fit.disconnect()
  }, [])
  const now = news?.watch === m.id ? news : null
  const part = now?.state === 'end' ? 1 : now?.part ?? 0
  return (
    <>
      <div className="mo-live" ref={box}>
        {/* Made with the first one that needs it, and then kept */}
        {(live || ready) && <iframe ref={frame} src={src} title={`${MOMENT_NAMES[m.kind]}, ${AREAS[m.area]}`} tabIndex={-1} style={{ transform: `scale(${size})`, visibility: live ? undefined : 'hidden' }} />}
        {clip && <video key={clip.video} src={clip.video} poster={clip.still} controls autoPlay loop playsInline />}
        {live && now?.state !== 'on' && now?.state !== 'end' && <p className="mo-veil" role="status">{now?.state === 'bad' ? now.error : ready ? 'Getting it ready…' : 'Building the fest…'}</p>}
        {live && (now?.state === 'end' || now?.state === 'bad') && <button className="mo-again" onClick={() => ask(m.id)}>Play again</button>}
        {live && <i className="mo-part" style={{ transform: `scaleX(${part})` }} />}
      </div>
      {children}
    </>
  )
}
