import { SNAP_IMG_MAX, ZONE_NAMES } from '@winter-fest/shared'
import { FONT, wrap } from '../scene/prims.tsx'
import { get, toast } from './store.ts'

const W = 1080
const H = 1920
/** Where the mark sits: high enough that no button ever covers it. */
const BASE = H - 270

/** Stamps the Winter Fest mark onto a fresh photo, bottom left. */
export function watermark(c: HTMLCanvasElement) {
  const g = c.getContext('2d')!
  const shade = g.createLinearGradient(0, H - 520, 0, H)
  shade.addColorStop(0, 'rgba(5,9,14,0)')
  shade.addColorStop(1, 'rgba(5,9,14,.6)')
  g.fillStyle = shade
  g.fillRect(0, H - 520, W, 520)
  g.save()
  g.translate(92, BASE - 6)
  g.strokeStyle = '#ffb84d'
  g.lineWidth = 8
  g.lineCap = 'round'
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3)
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(0, -42)
    g.moveTo(-13, -36)
    g.lineTo(0, -23)
    g.lineTo(13, -36)
    g.stroke()
  }
  g.restore()
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#ffffff'
  g.font = `900 66px ${FONT}`
  g.fillText('Winter Fest', 156, BASE)
  g.fillStyle = 'rgba(238,244,247,.85)'
  g.font = `500 34px ${FONT}`
  const day = new Date().toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
  g.fillText(`${ZONE_NAMES[get().zone]}, ${day}`, 158, BASE + 46)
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

/** Saves a photo, with its caption, straight to the device as a download. No share sheet. */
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

/** A small square print for the photobooth wall, cut from the middle of the photo. */
export function wallPrint(c: HTMLCanvasElement, max: number): string {
  const s = document.createElement('canvas')
  s.width = s.height = 360
  const side = Math.min(c.width, c.height)
  const g = s.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(c, (c.width - side) / 2, (c.height - side) / 2.4, side, side, 0, 0, 360, 360)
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
