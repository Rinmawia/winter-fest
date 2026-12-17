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

/** Saves a photo with its caption to the device. Phones get their share sheet, which can save to Photos. */
export async function savePhoto(src: string | HTMLCanvasElement, caption: string) {
  try {
    let from: CanvasImageSource
    if (typeof src === 'string') {
      const img = new Image()
      img.src = src
      await img.decode()
      from = img
    } else from = src
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const g = c.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(from, 0, 0, W, H)
    if (caption.trim()) {
      g.font = `500 50px ${FONT}`
      const lines = wrap(g, caption.trim(), W - 100)
      const h = lines.length * 64 + 44
      const y = H * 0.66
      g.fillStyle = 'rgba(0,0,0,.6)'
      g.fillRect(0, y, W, h)
      g.fillStyle = '#ffffff'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      lines.forEach((l, i) => g.fillText(l, W / 2, y + 54 + i * 64, W - 60))
    }
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92))
    if (!blob) throw new Error('no image')
    const name = `winter-fest-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.jpg`
    const file = new File([blob], name, { type: 'image/jpeg' })
    if (get().touch && navigator.canShare?.({ files: [file] })) {
      try {
        return await navigator.share({ files: [file] })
      } catch (e) {
        // Closing the sheet is a choice; anything else falls through to a plain download
        if ((e as Error).name === 'AbortError') return
      }
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 20_000)
    toast('Photo downloaded')
  } catch (e) {
    console.warn('save failed', e)
    toast('Could not save that photo. Try again.')
  }
}
