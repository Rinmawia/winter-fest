import { useEffect, useState } from 'react'
import { type Shot, isVideo, removeShot, useShots } from '../lib/gallery.ts'
import { canvasOf, savePhoto, sharePhoto } from '../lib/photo.ts'
import { toast } from '../lib/store.ts'
import { GalleryVideo } from './GalleryVideo.tsx'
import { Icon } from './Icon.tsx'
import { SendTray, ShareTray } from './PhotoTrays.tsx'
import { sendPhoto } from './Snap.tsx'

type Show = 'all' | 'booth' | 'snap' | 'drone'
const whole = (s: Shot) => s.file ?? s.img
const out = async (s: Shot, how: typeof savePhoto, words?: string) => {
  try { await how(await canvasOf(whole(s)), words) } catch { toast('That photo could not be opened.') }
}
const when = (ts: number) => new Date(ts).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** The photo at its own size, once it is off the disk; the small one until then. */
function Photo({ s }: { s: Shot }) {
  const [url, setUrl] = useState(s.img)
  useEffect(() => {
    if (!s.file) return
    const u = URL.createObjectURL(s.file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [s])
  return <img src={url} alt={s.kind === 'booth' ? 'Photobooth photo' : s.kind === 'drone' ? 'Drone photo' : 'Snap'} />
}

/** What is kept on this device: photos, videos and photobooth prints, newest first. */
export function GalleryApp({ Bar }: { Bar: (p: { title: string; back?: () => void }) => React.ReactNode }) {
  const shots = useShots()
  const [show, setShow] = useState<Show>('all')
  const [open, setOpen] = useState<Shot | null>(null)
  const [sure, setSure] = useState(false)
  const [tray, setTray] = useState<'send' | 'share' | null>(null)
  const list = (shots ?? []).filter((s) => show === 'all' || s.kind === show)
  if (open && isVideo(open)) return <><Bar title={when(open.ts)} back={() => setOpen(null)} /><GalleryVideo shot={open} onBack={() => setOpen(null)} /></>
  if (open) {
    const close = () => { setOpen(null); setSure(false); setTray(null) }
    return (
      <>
        <Bar title={when(open.ts)} back={close} />
        <div className="gallery-view">
          <Photo s={open} />
          <div className="row">
            <button className={sure ? 'btn danger' : 'btn'} aria-label={sure ? 'Tap again to delete' : 'Delete'} onClick={() => { if (!sure) return setSure(true); void removeShot(open.id); close() }}>{sure ? 'Delete?' : <Icon n="trash" size={20} />}</button>
            <button className="btn" onClick={() => setTray('share')}><Icon n="share" size={18} />Share</button>
            <button className="btn primary" onClick={() => setTray('send')}><Icon n="send" size={18} />Send</button>
          </div>
          {tray === 'send' && <SendTray onPick={(as) => void sendPhoto(whole(open), 'gallery', as)} onClose={() => setTray(null)} />}
          {tray === 'share' && <ShareTray onShare={() => void out(open, sharePhoto, open.kind === 'booth' ? 'Photobooth photo at Winter Fest' : 'Photo at Winter Fest')} onDownload={() => void out(open, savePhoto)} onClose={() => setTray(null)} />}
        </div>
      </>
    )
  }
  return (
    <>
      <Bar title="Gallery" />
      <div className="seg gallery-tabs" role="tablist">
        {(['all', 'booth', 'snap', 'drone'] as const).map((k) => <button key={k} role="tab" aria-selected={show === k} onClick={() => setShow(k)}>{k === 'all' ? 'All' : k === 'booth' ? 'Booth' : k === 'drone' ? 'Drone' : 'Snaps'}</button>)}
      </div>
      {shots && !list.length && <p className="empty-note">No photos yet. Take one with the camera and press Save to gallery, film with the drone, or have an official photo taken on the photobooth platform.</p>}
      <ul className="gallery-grid">
        {list.map((s) => <li key={s.id}><button onClick={() => setOpen(s)} aria-label={`Open ${isVideo(s) ? 'video' : 'photo'} from ${when(s.ts)}`}><img src={s.img} alt="" loading="lazy" />{s.kind === 'booth' && <em>Booth</em>}{isVideo(s) && <b aria-hidden="true">▶</b>}</button></li>)}
      </ul>
    </>
  )
}
