import { useEffect, useState } from 'react'
import logo from '../assets/winterfest.svg'
import { progress } from '../lib/loading.ts'
import { set, useStore } from '../lib/store.ts'
import { Sky } from './Home.tsx'

const TIPS = [
  'Your phone holds every app: map, camera, snaps, messages and more.',
  'Things you buy or win are kept in your inventory.',
  'Wave, dance and pose from the emotes button.',
  'Post your photos to Snaps for everyone at the fest to see.',
  'Come back every day for your daily coins.',
  'If things feel choppy, pick lower graphics in Settings.',
  'Four real cats live at the fest. Go and say hello.',
  'Clover the bulldog wanders the hill, and loves to play fetch.',
  'Save people you meet to your contacts to find them again.',
]
const TIP_MS = 4500
/** Long enough to be read as a screen and not a flicker, on devices that are ready at once. */
const LEAST_MS = 1200
const FADE_MS = 450
/** index.html has the same row of bulbs, for while the page itself loads. */
const BULBS = 13

/**
 * Covers the fest from the tap on Enter until it is drawn, running smoothly and connected.
 * `onShown` is called once this is on screen. Building the world holds the page up for a moment,
 * so it must not start before then, or the first page would just freeze.
 */
export function Loading({ onShown }: { onShown: () => void }) {
  const loading = useStore((s) => s.loading)
  const [gone, setGone] = useState(false)
  const [now, setNow] = useState({ done: 0, text: 'Setting up the fest grounds…' })
  const [tip, setTip] = useState(() => Math.floor(Math.random() * TIPS.length))

  useEffect(() => {
    const since = performance.now()
    // Two frames: the first one draws this screen, the second one comes after it. A hidden tab draws none.
    let raf = requestAnimationFrame(() => { raf = requestAnimationFrame(onShown) })
    const hidden = setTimeout(onShown, 400)
    const poll = setInterval(() => {
      const t = performance.now()
      const p = progress(t, since)
      const ready = p.ready && t - since > LEAST_MS
      setNow((was) => {
        const done = ready ? 1 : Math.max(was.done, p.done)
        return was.done === done && was.text === p.text ? was : { done, text: p.text }
      })
      if (!ready) return
      clearInterval(poll)
      set({ loading: false })
    }, 100)
    const tips = setInterval(() => setTip((i) => (i + 1) % TIPS.length), TIP_MS)
    return () => { cancelAnimationFrame(raf); clearTimeout(hidden); clearInterval(poll); clearInterval(tips) }
  }, [onShown])

  useEffect(() => {
    if (loading) return
    const t = setTimeout(() => setGone(true), FADE_MS)
    return () => clearTimeout(t)
  }, [loading])

  if (gone) return null
  return (
    <div className={`loading${loading ? '' : ' out'}`}>
      <Sky />
      <div className="loading-box">
        <img src={logo} alt="Winter Fest" />
        <div className="load-lights" role="progressbar" aria-label="Loading the fest" aria-valuenow={Math.round(now.done * 100)}>
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 2Q50 38 100 2" /></svg>
          {Array.from({ length: BULBS }, (_, i) => <i key={i} className={(i + 1) / BULBS <= now.done + 0.001 ? 'on' : ''} style={{ '--x': i / (BULBS - 1) } as React.CSSProperties} />)}
        </div>
        <p role="status">{now.text}</p>
        <p className="load-tip" key={tip}>{TIPS[tip]}</p>
      </div>
    </div>
  )
}
