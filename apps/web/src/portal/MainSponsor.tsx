import { SPONSOR_LOGO_MAX, SPONSOR_NAME_MAX, type Sponsor, type SponsorEdit, sponsorLogo } from '@winter-fest/shared'
import { useState } from 'react'
import { Field, Sure } from './bits.tsx'

/**
 * Makes a picked logo ready for the banners: empty edges cut off, small enough to send, and any clear
 * background kept. Also says whether it needs a dark board, going by its colors.
 */
async function prepare(file: File): Promise<{ url: string; dark: boolean }> {
  const src = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = src
    await img.decode().catch(() => { throw new Error('That file is not a picture this browser can read. Try a PNG or JPG.') })
    // An SVG may not say how big it is
    const iw = img.naturalWidth || 1024
    const ih = img.naturalHeight || 1024
    const k = Math.min(1024 / Math.max(iw, ih), /svg/.test(file.type) ? Infinity : 1)
    const c = document.createElement('canvas')
    const w = (c.width = Math.max(1, Math.round(iw * k)))
    const h = (c.height = Math.max(1, Math.round(ih * k)))
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.drawImage(img, 0, 0, w, h)
    const px = g.getImageData(0, 0, w, h).data
    let [x0, y0, x1, y1, light, seen] = [w, h, -1, -1, 0, 0]
    const bright = (i: number) => (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      if (px[i + 3] < 16) continue
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
      light += bright(i)
      seen++
    }
    if (!seen) throw new Error('That picture is empty.')
    // A clear logo in light colors needs a dark board. One with its own background gets a board like it
    const clear = seen < w * h * 0.97
    const dark = clear ? light / seen > 0.72 : bright(0) < 0.4
    let [ow, oh] = [x1 - x0 + 1, y1 - y0 + 1]
    for (let max = 900; max >= 200; max *= 0.75) {
      const s = Math.min(1, max / Math.max(ow, oh))
      const o = document.createElement('canvas')
      o.width = Math.max(1, Math.round(ow * s))
      o.height = Math.max(1, Math.round(oh * s))
      const og = o.getContext('2d')!
      og.imageSmoothingQuality = 'high'
      og.drawImage(c, x0, y0, ow, oh, 0, 0, o.width, o.height)
      // Safari cannot write WebP and hands back a PNG, which is fine too
      const url = o.toDataURL('image/webp', 0.92)
      if (url.length <= SPONSOR_LOGO_MAX) return { url, dark }
    }
    throw new Error('That picture is too heavy. Try a simpler one.')
  } finally {
    URL.revokeObjectURL(src)
  }
}

/** Who the banners beside the main screen and across the fest are for. */
export function MainSponsor({ s, act }: { s: Sponsor | null; act: (body: object, done?: string) => void }) {
  const [name, setName] = useState(s?.name ?? '')
  const [dark, setDark] = useState(s?.dark ?? false)
  /** Undefined keeps the logo there is. */
  const [logo, setLogo] = useState<string | null | undefined>(undefined)
  const [error, setError] = useState('')
  const shown = logo === undefined ? sponsorLogo(s) : logo
  const pick = async (file: File | undefined) => {
    if (!file) return
    setError('')
    try {
      const p = await prepare(file)
      setLogo(p.url)
      setDark(p.dark)
    } catch (e) { setError((e as Error).message) }
  }
  const save = (sponsor: SponsorEdit | null, done: string) => act({ action: 'sponsor', sponsor }, done)
  return (
    <section className="card">
      <h2>Main sponsor</h2>
      <p className="small">Shown as “Sponsored by” and the logo on both sides of the main screen and on banners in the park, backstage, photobooth, arcade and carnival. {s ? `Now: ${s.name}.` : 'There is none now, so the banners say “Sponsor Winter Fest”.'}</p>
      <form className="bare" onSubmit={(e) => { e.preventDefault(); save({ name: name.trim(), dark, ...(logo !== undefined && { logo }) }, 'The main sponsor is on every banner.') }}>
        <Field label="Sponsor's name" value={name} onChange={(e) => setName(e.target.value)} maxLength={SPONSOR_NAME_MAX} required />
        <label className="field"><span>Logo <i>optional</i></span><input type="file" accept="image/*" onChange={(e) => void pick(e.target.files?.[0])} /><small>A PNG with a clear background looks best. Without a logo the banners show the name.</small></label>
        {error && <p className="note bad" role="alert">{error}</p>}
        <div className={`sponsor-try${dark ? ' dark' : ''}`}><small>Sponsored by</small>{shown ? <img src={shown} alt="" /> : <b>{name || 'Name'}</b>}</div>
        <label className="toggle"><span><b>Dark banner</b><small>For a white or light logo.</small></span><input type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} /></label>
        <div className="acts">
          <button className="btn primary">Save</button>
          {shown && <button type="button" className="btn" onClick={() => setLogo(null)}>Use the name only</button>}
          {s && <Sure label="Remove sponsor" ask="Tap to clear every banner" onClick={() => { setName(''); setLogo(undefined); setDark(false); save(null, 'The banners say “Sponsor Winter Fest” again.') }} />}
        </div>
      </form>
    </section>
  )
}
