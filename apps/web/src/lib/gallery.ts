import { useEffect, useState } from 'react'
import { toast } from './store.ts'

/**
 * The gallery, kept on this device in IndexedDB: photobooth prints, and the photos and videos players choose to keep.
 * Nothing here is sent anywhere by itself; the gallery app reads it back.
 */
export interface Shot {
  id: number
  /** A small JPEG as a data URL: what the grid shows, and the whole photo if there is no `file`. For a video, one of its pictures. */
  img: string
  kind: 'snap' | 'booth' | 'drone'
  ts: number
  /** The full-size photo, or the video. A blob stays on the disk until it is looked at, unlike `img`. */
  file?: Blob
}
export const isVideo = (s: Shot) => !!s.file?.type.startsWith('video')

const DB = 'winter-fest'
const STORE = 'gallery'
/** Oldest photos go once there are more than this. */
const KEEP = 300
/** No more full-size photos and videos than this together. Nothing is thrown away for a new one: it is refused. */
const BYTES = 600e6
let db: Promise<IDBDatabase> | null = null
const open = () => (db ??= new Promise((ok, fail) => {
  const r = indexedDB.open(DB, 1)
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true })
  r.onsuccess = () => ok(r.result)
  r.onerror = () => fail(r.error)
}))
const done = (t: IDBTransaction) => new Promise<void>((ok, fail) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => fail(t.error) })

const listeners = new Set<() => void>()
const changed = () => { for (const f of listeners) f() }

/** Keeps a photo or video. `full` means there is no room for it until something is deleted. */
export async function addShot(img: string, kind: Shot['kind'], file?: Blob): Promise<'kept' | 'full' | 'failed'> {
  try {
    if (file && (await allShots()).reduce((n, s) => n + (s.file?.size ?? 0), file.size) > BYTES) return 'full'
    const d = await open()
    const t = d.transaction(STORE, 'readwrite')
    const s = t.objectStore(STORE)
    s.add({ img, kind, ts: Date.now(), ...(file && { file }) })
    const count = await new Promise<number>((ok) => { const r = s.count(); r.onsuccess = () => ok(r.result) })
    if (count > KEEP) {
      const cur = s.openCursor()
      let drop = count - KEEP
      cur.onsuccess = () => { const c = cur.result; if (c && drop-- > 0) { c.delete(); c.continue() } }
    }
    await done(t)
    changed()
    return 'kept'
  } catch (e) {
    console.warn('gallery save failed', e)
    return e instanceof DOMException && e.name === 'QuotaExceededError' ? 'full' : 'failed'
  }
}
/** The same, and says how it went. */
export async function keepShot(img: string, kind: Shot['kind'], file?: Blob) {
  const how = await addShot(img, kind, file)
  toast(how === 'kept' ? 'Saved to your gallery' : how === 'full' ? 'Your gallery is full. Delete something there first.' : 'Could not save that to your gallery.')
  return how === 'kept'
}
export async function removeShot(id: number) {
  const d = await open()
  const t = d.transaction(STORE, 'readwrite')
  t.objectStore(STORE).delete(id)
  await done(t)
  changed()
}
export async function allShots(): Promise<Shot[]> {
  try {
    const d = await open()
    const r = d.transaction(STORE).objectStore(STORE).getAll()
    const list = await new Promise<Shot[]>((ok, fail) => { r.onsuccess = () => ok(r.result as Shot[]); r.onerror = () => fail(r.error) })
    return list.reverse()
  } catch {
    return []
  }
}
/** The gallery, newest first, kept current while the component is open. */
export function useShots() {
  const [list, setList] = useState<Shot[] | null>(null)
  useEffect(() => {
    let live = true
    const load = () => void allShots().then((l) => live && setList(l))
    load()
    listeners.add(load)
    return () => { live = false; listeners.delete(load) }
  }, [])
  return list
}
