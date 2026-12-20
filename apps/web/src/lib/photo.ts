import { SNAP_IMG_MAX, ZONE_NAMES } from '@winter-fest/shared'
import festUrl from '../assets/winterfest.svg'
import tlangUrl from '../assets/tlangmi.svg'
import { FONT, wrap } from '../scene/prims.tsx'
import { get, toast } from './store.ts'

const W = 1080
const H = 1920
/** Where the mark sits: high enough that no button ever covers it. */
const BASE = H - 270

/** The two logo images, loaded once and shared by every photo. */
let logos: Promise<[HTMLImageElement, HTMLImageElement]> | null = null
const loadLogos = () => (logos ??= Promise.all([festUrl, tlangUrl].map((u) => new Promise<HTMLImageElement>((done) => {
  const i = new Image()
  i.onload = () => done(i)
  i.onerror = () => done(i)
  i.src = u
}))) as Promise<[HTMLImageElement, HTMLImageElement]>)

/** Stamps the Winter Fest and Tlangmi logos onto a fresh photo, bottom left. */
export async function watermark(c: HTMLCanvasElement) {
  const g = c.getContext('2d')!
  const shade = g.createLinearGradient(0, H - 520, 0, H)
  shade.addColorStop(0, 'rgba(5,9,14,0)')
  shade.addColorStop(1, 'rgba(5,9,14,.6)')
  g.fillStyle = shade
  g.fillRect(0, H - 520, W, 520)
  const [fest, tlang] = await loadLogos()
  const fh = 170
  const fw = fest.naturalWidth ? (fest.naturalWidth * fh) / fest.naturalHeight : fh
  const th = 84
  const tw = tlang.naturalWidth ? (tlang.naturalWidth * th) / tlang.naturalHeight : th * 3
  const pad = 30
  const x0 = 70
  const y1 = BASE + 40
  const y0 = y1 - fh - pad * 2
  // The logos are white, straight on the photo: only a soft shadow keeps them readable on snow
  g.save()
  g.shadowColor = 'rgba(0,0,0,.55)'
  g.shadowBlur = 18
  g.shadowOffsetY = 2
  g.drawImage(fest, x0, y0, fw, fh)
  g.drawImage(tlang, x0 + fw + pad, y0 + (fh - th) / 2, tw, th)
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#ffffff'
  // Whose photo it is, over the logos
  const who = get().players[get().myId]?.name ?? get().me?.name
  if (who) {
    g.font = `700 56px ${FONT}`
    g.fillText(who, x0, y0 - 18, W - x0 * 2)
  }
  g.restore()
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#ffffff'
  g.font = `500 34px ${FONT}`
  const day = new Date().toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
  g.fillText(`${ZONE_NAMES[get().zone]}, ${day}`, x0, y1 + 56)
}

/** Small enough to send, as sharp as the limit allows. */
export function shrink(c: HTMLCanvasElement): string {
  const s = document.createElement('canvas')
  s.width = 540
  s.height = 960
  const g = s.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(c, 0, 0, s.width, s.height)
  for (let q = 0.86; q > 0.2; q -= 0.08) {
    const url = s.toDataURL('image/jpeg', q)
    if (url.length < SNAP_IMG_MAX) return url
  }
  return s.toDataURL('image/jpeg', 0.2)
}

/** Sends a photo file to the device's share sheet, or downloads it when file sharing is unavailable. */
export async function sharePhoto(src: string | HTMLCanvasElement, title = 'Photo at Winter Fest') {
  if (!navigator.share) return savePhoto(src)
  try {
    let blob: Blob | null
    if (typeof src === 'string') {
      const img = new Image()
      img.src = src
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      c.getContext('2d')!.drawImage(img, 0, 0)
      blob = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.92))
    } else blob = await new Promise((resolve) => src.toBlob(resolve, 'image/jpeg', 0.92))
    if (!blob) throw new Error('no image')
    const file = new File([blob], `winter-fest-${Date.now()}.jpg`, { type: 'image/jpeg' })
    const data: ShareData = { files: [file], title, text: title }
    if (navigator.canShare && !navigator.canShare({ files: [file] })) return savePhoto(src)
    await navigator.share(data)
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return
    console.warn('share failed', e)
    await savePhoto(src)
  }
}

/** Saves a photo, with its caption, straight to the device as a download. */
export async function savePhoto(src: string | HTMLCanvasElement, caption = '') {
  try {
    let from: HTMLImageElement | HTMLCanvasElement
    if (typeof src === 'string') {
      const img = new Image()
      img.src = src
      await img.decode()
      from = img
    } else from = src
    const w = from instanceof HTMLImageElement ? from.naturalWidth : from.width
    const h = from instanceof HTMLImageElement ? from.naturalHeight : from.height
    // Small copies are drawn back up to full size
    const k = Math.max(1, W / w)
    const c = document.createElement('canvas')
    c.width = Math.round(w * k)
    c.height = Math.round(h * k)
    const g = c.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(from, 0, 0, c.width, c.height)
    if (caption.trim()) {
      g.font = `500 50px ${FONT}`
      const lines = wrap(g, caption.trim(), c.width - 100)
      const bh = lines.length * 64 + 44
      const y = c.height * 0.66
      g.fillStyle = 'rgba(0,0,0,.6)'
      g.fillRect(0, y, c.width, bh)
      g.fillStyle = '#ffffff'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      lines.forEach((l, i) => g.fillText(l, c.width / 2, y + 54 + i * 64, c.width - 60))
    }
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92))
    if (!blob) throw new Error('no image')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `winter-fest-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.jpg`
    a.rel = 'noopener'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 30_000)
    toast('Photo downloaded')
  } catch (e) {
    console.warn('save failed', e)
    toast('Could not save that photo. Try again.')
  }
}

/** A print for the photobooth wall: a square cut from the middle of a photo, or a strip kept tall. */
export function wallPrint(c: HTMLCanvasElement, max: number): string {
  const tall = c.height > c.width * 1.5
  const w = 360
  const h = tall ? Math.min(900, Math.round((c.height / c.width) * w)) : 360
  const s = document.createElement('canvas')
  s.width = w
  s.height = h
  const g = s.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  if (tall) g.drawImage(c, 0, 0, w, h)
  else {
    const side = Math.min(c.width, c.height)
    g.drawImage(c, (c.width - side) / 2, (c.height - side) / 2.4, side, side, 0, 0, w, h)
  }
  for (let q = 0.82; q > 0.2; q -= 0.08) {
    const url = s.toDataURL('image/jpeg', q)
    if (url.length < max) return url
  }
  return s.toDataURL('image/jpeg', 0.2)
}

/** Any size, as sharp as the snap limit allows. */
export function shrinkAny(c: HTMLCanvasElement, maxW = 720): string {
  const k = Math.min(1, maxW / c.width)
  const s = document.createElement('canvas')
  s.width = Math.round(c.width * k)
  s.height = Math.round(c.height * k)
  const g = s.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(c, 0, 0, s.width, s.height)
  for (let q = 0.86; q > 0.2; q -= 0.08) {
    const url = s.toDataURL('image/jpeg', q)
    if (url.length < SNAP_IMG_MAX) return url
  }
  return s.toDataURL('image/jpeg', 0.2)
}
