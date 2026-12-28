import { useEffect, useState } from 'react'
import { type Shot, removeShot } from '../lib/gallery.ts'
import { canShareFile, saveFile, shareFile } from '../lib/save.ts'
import { Icon } from './Icon.tsx'
import { ShareTray } from './PhotoTrays.tsx'

/** One video of the gallery, opened. */
export function GalleryVideo({ shot, onBack }: { shot: Shot; onBack: () => void }) {
  const [url, setUrl] = useState('')
  const [sure, setSure] = useState(false)
  const [tray, setTray] = useState(false)
  const blob = shot.file!
  useEffect(() => {
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  const type = blob.type.split(';')[0]
  const file = new File([blob], `winter-fest-drone-${new Date(shot.ts).toISOString().slice(0, 19).replace(/[T:]/g, '-')}.${type.includes('mp4') ? 'mp4' : 'webm'}`, { type })
  return (
    <div className="gallery-view">
      {url ? <video src={url} poster={shot.img} controls playsInline loop /> : <img src={shot.img} alt="Drone video" />}
      <div className="row">
        <button className={sure ? 'btn danger' : 'btn'} aria-label={sure ? 'Tap again to delete' : 'Delete'} onClick={() => { if (!sure) return setSure(true); void removeShot(shot.id); onBack() }}>{sure ? 'Delete?' : <Icon n="trash" size={20} />}</button>
        <button className="btn primary" onClick={() => setTray(true)}><Icon n="share" size={18} />Share</button>
      </div>
      {tray && <ShareTray onShare={canShareFile(file) ? () => void shareFile(file) : undefined} onDownload={() => void saveFile(file)} onClose={() => setTray(false)} />}
    </div>
  )
}
