import { useEffect, useState } from 'react'
import { type Shot, removeShot } from '../lib/gallery.ts'
import { canShareFile, saveFile, shareFile } from '../lib/save.ts'
import { Icon } from './Icon.tsx'

/** One video of the gallery, opened. */
export function GalleryVideo({ shot, onBack }: { shot: Shot; onBack: () => void }) {
  const [url, setUrl] = useState('')
  const [sure, setSure] = useState(false)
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
        <button className="btn" onClick={onBack}><Icon n="back" size={18} />All photos</button>
        {canShareFile(file) && <button className="btn" onClick={() => void shareFile(file)}><Icon n="share" size={18} />Share video</button>}
        <button className="btn primary" onClick={() => void saveFile(file)}><Icon n="save" size={18} />Download</button>
        <button className="btn danger" onClick={() => { if (!sure) return setSure(true); void removeShot(shot.id); onBack() }}>{sure ? 'Sure?' : 'Delete'}</button>
      </div>
    </div>
  )
}
