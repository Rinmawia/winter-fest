import { useEffect, useState } from 'react'
import { type Saving, canShareFile, shareFile } from '../lib/save.ts'
import { set, useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'

/** The photo with every way left to save it, for phones where one way is not sure to work. */
export function SaveSheet() {
  const saving = useStore((s) => s.saving)
  return saving && <Sheet saving={saving} />
}

const close = () => set({ saving: null })

function Sheet({ saving: { file, how } }: { saving: Saving }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      close()
    }
    addEventListener('keydown', kd, true)
    return () => removeEventListener('keydown', kd, true)
  }, [])
  const video = file.type.startsWith('video')
  const what = video ? 'video' : 'photo'
  const share = canShareFile(file)
  return (
    <div className="scrim" onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <section className="sheet panel save-sheet" role="dialog" aria-label={`Save ${what}`}>
        <header><h2>{how === 'download' ? 'Check your Downloads' : `Save your ${what}`}</h2><button className="icon-btn" aria-label="Close" onClick={close}><Icon n="close" /></button></header>
        {url && (video ? <video src={url} controls playsInline /> : <img src={url} alt="Your photo" data-hold />)}
        {how === 'download' && <p>Your {what} should be in Downloads, or in your gallery app. Not there?{!video && ' Press and hold the picture to save it'}{share && (video ? ' Send it to another app.' : ', or send it to another app')}{!video && '.'}</p>}
        {how === 'share' && <p>{share && <>Tap the button, then <b>{video ? 'Save Video' : 'Save Image'}</b>. </>}{!video && <>{share ? 'You can also press' : 'Press'} and hold the picture, then tap <b>Save to Photos</b>.</>}</p>}
        {how === 'inapp' && <p>You are inside another app, and its browser can block saving. Press and hold the picture to try. If nothing happens, take a screenshot. Next time, open <b>tlangmi.co</b> in Chrome.</p>}
        {share && <button className="btn primary" onClick={() => void shareFile(file).then((ok) => { if (ok) close() })}><Icon n={how === 'share' ? 'save' : 'share'} size={18} />{how === 'share' ? `Save ${what}` : 'Send to another app'}</button>}
      </section>
    </div>
  )
}
