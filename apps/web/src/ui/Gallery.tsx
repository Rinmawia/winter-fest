import { useState } from 'react'
import { type Shot, removeShot, useShots } from '../lib/gallery.ts'
import { savePhoto, sharePhoto } from '../lib/photo.ts'
import { Icon } from './Icon.tsx'
import { shareAsSnap } from './Snap.tsx'

type Show = 'all' | 'booth' | 'snap'
const when = (ts: number) => new Date(ts).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** Every photo taken on this device: snaps and photobooth prints, newest first. */
export function GalleryApp({ Bar }: { Bar: (p: { title: string }) => React.ReactNode }) {
  const shots = useShots()
  const [show, setShow] = useState<Show>('all')
  const [open, setOpen] = useState<Shot | null>(null)
  const [sure, setSure] = useState(false)
  const list = (shots ?? []).filter((s) => show === 'all' || s.kind === show)
  if (open) {
    return (
      <>
        <Bar title={when(open.ts)} />
        <div className="gallery-view">
          <img src={open.img} alt={open.kind === 'booth' ? 'Photobooth photo' : 'Snap'} />
          <div className="row">
            <button className="btn" onClick={() => { setOpen(null); setSure(false) }}><Icon n="back" size={18} />All photos</button>
            {open.kind === 'booth' && <button className="btn primary" onClick={() => void shareAsSnap(open.img)}><Icon n="snaps" size={18} />Share as snap</button>}
            <button className="btn" onClick={() => void sharePhoto(open.img, open.kind === 'booth' ? 'Photobooth photo at Winter Fest' : 'Snap from Winter Fest')}><Icon n="share" size={18} />Share photo</button>
            <button className="btn primary" onClick={() => void savePhoto(open.img)}><Icon n="save" size={18} />Download</button>
            <button className="btn danger" onClick={() => { if (!sure) return setSure(true); void removeShot(open.id); setOpen(null); setSure(false) }}>{sure ? 'Sure?' : 'Delete'}</button>
          </div>
        </div>
      </>
    )
  }
  return (
    <>
      <Bar title="Gallery" />
      <div className="seg gallery-tabs" role="tablist">
        {(['all', 'booth', 'snap'] as const).map((k) => <button key={k} role="tab" aria-selected={show === k} onClick={() => setShow(k)}>{k === 'all' ? 'All' : k === 'booth' ? 'Photobooth' : 'Snaps'}</button>)}
      </div>
      {shots && !list.length && <p className="empty-note">No photos yet. Take a snap with the camera, or an official photo on the photobooth platform.</p>}
      <ul className="gallery-grid">
        {list.map((s) => <li key={s.id}><button onClick={() => setOpen(s)} aria-label={`Open photo from ${when(s.ts)}`}><img src={s.img} alt="" loading="lazy" />{s.kind === 'booth' && <em>Booth</em>}</button></li>)}
      </ul>
    </>
  )
}
