import { SNAP_IMG_MAX, ZONE_NAMES } from '@winter-fest/shared'
import festUrl from '../assets/winterfest.svg'
import tlangUrl from '../assets/tlangmi.svg'
import { FONT, wrap } from '../scene/prims.tsx'
import { saveFile } from './save.ts'
import { get, toast } from './store.ts'

/** How wide a saved photo is at least. */
const W = 1080

/** Whose photo it is, where and when. It travels inside the picture file, unseen, and is only drawn on copies that leave the fest. */
interface Mark { who: string; where: string; day: string }
const marks = new WeakMap<HTMLCanvasElement, Mark>()
const TAG = 'tlangmi:'

/** Remembers whose fresh photo this is. Nothing is drawn on it. */
export function signPhoto(c: HTMLCanvasElement) {
  void loadLogos()
  marks.set(c, {
    who: get().players[get().myId]?.name ?? get().me?.name ?? '',
    where: ZONE_NAMES[get().zone],
    day: new Date().toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }),
  })
}

/** `c` as a JPEG, with the mark of the photo it was made from, if that has one, in a comment at its start. */
export function jpegOf(c: HTMLCanvasElement, q: number, from = c): string {
  const url = c.toDataURL('image/jpeg', q)
  const mark = marks.get(from)
  if (!mark) return url
  let words = TAG + JSON.stringify(mark)
  let bytes = new TextEncoder().encode(words)
  // A multiple of three bytes, so the rest of the base64 stays as it is
  while ((bytes.length + 4) % 3) bytes = new TextEncoder().encode((words += ' '))
  const size = bytes.length + 2
  const start = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xfe, size >> 8, size & 255, ...bytes, 0xff))
  const comma = url.indexOf(',') + 1
  return url.slice(0, comma) + start + url.slice(comma + 4)
}

/** The mark inside a photo. Uploaded pictures, photobooth prints and photos from before this have none. */
async function markOf(src: string | HTMLCanvasElement): Promise<Mark | null> {
  if (typeof src !== 'string') return marks.get(src) ?? null
  try {
    const bytes = src.startsWith('data:')
      ? Uint8Array.from(atob(src.slice(src.indexOf(',') + 1).slice(0, 4000)), (x) => x.charCodeAt(0))
      : new Uint8Array(await (await fetch(src)).arrayBuffer())
    if (bytes[2] !== 0xff || bytes[3] !== 0xfe) return null
    const words = new TextDecoder().decode(bytes.subarray(6, 4 + bytes[4] * 256 + bytes[5]))
    if (!words.startsWith(TAG)) return null
    const m = JSON.parse(words.slice(TAG.length)) as Partial<Mark>
    const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 60) : '')
    return { who: text(m.who), where: text(m.where), day: text(m.day) }
  } catch { return null }
}

/** The two logo images, loaded once and shared by every photo. */
let logos: Promise<[HTMLImageElement, HTMLImageElement]> | null = null
const loadLogos = () => (logos ??= Promise.all([festUrl, tlangUrl].map((u) => new Promise<HTMLImageElement>((done) => {
  const i = new Image()
  i.onload = () => done(i)
  i.onerror = () => done(i)
  i.src = u
}))) as Promise<[HTMLImageElement, HTMLImageElement]>)

/** Draws the Winter Fest and Tlangmi logos, whose photo it is, where and when, bottom left. */
async function stamp(c: HTMLCanvasElement, mark: Mark) {
  const [fest, tlang] = await loadLogos()
  const g = c.getContext('2d')!
  const k = c.width / W
  const H = c.height / k
  g.save()
  g.scale(k, k)
  const shade = g.createLinearGradient(0, H - 520, 0, H)
  shade.addColorStop(0, 'rgba(5,9,14,0)')
  shade.addColorStop(1, 'rgba(5,9,14,.6)')
  g.fillStyle = shade
  g.fillRect(0, H - 520, W, 520)
  const x0 = 70
  const mid = H - 230
  // The logos are white, straight on the photo: only a soft shadow keeps them readable on snow
  g.shadowColor = 'rgba(0,0,0,.55)'
  g.shadowBlur = 18
  g.shadowOffsetY = 2
  let x = x0
  for (const [logo, h] of [[fest, 170], [tlang, 84]] as const) {
    if (!logo.naturalWidth) continue
    const w = (logo.naturalWidth * h) / logo.naturalHeight
    g.drawImage(logo, x, mid - h / 2, w, h)
    x += w + 30
  }
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#ffffff'
  g.font = `700 56px ${FONT}`
  g.fillText(mark.who, x0, mid - 133, W - x0 * 2)
  g.font = `500 34px ${FONT}`
  g.fillText([mark.where, mark.day].filter(Boolean).join(', '), x0, mid + 156, W - x0 * 2)
  g.restore()
}

/** A photo as it leaves the fest: full size, with the logos and name if it came from the camera. */
async function outgoing(src: string | HTMLCanvasElement): Promise<HTMLCanvasElement> {
  let from: HTMLImageElement | HTMLCanvasElement
  if (typeof src === 'string') {
    from = new Image()
    from.src = src
    await from.decode()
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
  const mark = await markOf(src)
  if (mark) await stamp(c, mark)
  return c
}

/** A kept photo as a canvas again, still knowing whose it is. */
export async function canvasOf(src: Blob | string): Promise<HTMLCanvasElement> {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src)
  try {
    const i = new Image()
    i.src = url
    await i.decode()
    const c = document.createElement('canvas')
    c.width = i.naturalWidth
    c.height = i.naturalHeight
    c.getContext('2d')!.drawImage(i, 0, 0)
    const mark = await markOf(url)
    if (mark) marks.set(c, mark)
    return c
  } finally { if (url !== src) URL.revokeObjectURL(url) }
}

/** A photo at its own size, for the gallery. */
export async function photoFile(c: HTMLCanvasElement): Promise<Blob> {
  const url = jpegOf(c, 0.88)
  return new Blob([Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (x) => x.charCodeAt(0))], { type: 'image/jpeg' })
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
    const url = jpegOf(s, q, c)
    if (url.length < SNAP_IMG_MAX) return url
  }
  return jpegOf(s, 0.2, c)
}

/** Sends a photo file to the device's share sheet, or downloads it when file sharing is unavailable. */
export async function sharePhoto(src: string | HTMLCanvasElement, title = 'Photo at Winter Fest') {
  if (!navigator.share) return savePhoto(src)
  try {
    const c = await outgoing(src)
    const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/jpeg', 0.92))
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

/** Saves a photo, with its caption, to the device, the way it allows. */
export async function savePhoto(src: string | HTMLCanvasElement, caption = '') {
  try {
    const c = await outgoing(src)
    const g = c.getContext('2d')!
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
    await saveFile(new File([blob], `winter-fest-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.jpg`, { type: 'image/jpeg' }))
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
    const url = jpegOf(s, q, c)
    if (url.length < SNAP_IMG_MAX) return url
  }
  return jpegOf(s, 0.2, c)
}
