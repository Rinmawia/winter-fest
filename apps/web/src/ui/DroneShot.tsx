import { useEffect, useState } from 'react'
import { keepShot } from '../lib/gallery.ts'
import { saveFile } from '../lib/save.ts'
import { set, useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'

/** The drone's newest photo or video, at the side of the screen, and where it can go. It stays until something is chosen, and flying goes on meanwhile. */
export function DroneShot() {
  const shot = useStore((s) => s.droneShot)
  const [busy, setBusy] = useState(false)
  /** Already on the device. */
  const [down, setDown] = useState(false)
  const [sure, setSure] = useState(false)
  useEffect(() => { setBusy(false); setDown(false); setSure(false) }, [shot])
  if (!shot) return null
  const what = shot.file.type.startsWith('video') ? 'video' : 'photo'
  const close = () => set((s) => (s.droneShot === shot ? { droneShot: null } : {}))
  const keep = async () => {
    setBusy(true)
    if (await keepShot(shot.img, 'drone', shot.file)) close()
    else setBusy(false)
  }
  return (
    <section className="drone-shot panel" aria-label={`Your drone ${what}`} onClick={(e) => { if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur() }}>
      <div><img src={shot.img} alt={`Your drone ${what}`} />{what === 'video' && <b aria-hidden="true">▶</b>}</div>
      <button className="btn primary" disabled={busy} onClick={() => void keep()}><Icon n="gallery" size={18} />{busy ? 'Saving' : 'Save to Gallery'}</button>
      <button className="btn" onClick={() => { setDown(true); void saveFile(shot.file) }}><Icon n="save" size={18} />Download</button>
      <button className="btn" onClick={() => (down || sure ? close() : setSure(true))}>{down ? 'Done' : sure ? 'Sure?' : 'Discard'}</button>
    </section>
  )
}
