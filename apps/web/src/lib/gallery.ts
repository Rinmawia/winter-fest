import { useEffect, useState } from 'react'

/**
 * Every photo you take, kept on this device in IndexedDB: camera snaps and photobooth prints.
 * Nothing here is sent anywhere; the gallery app reads it back.
 */
export interface Shot { id: number; img: string; kind: 'snap' | 'booth'; ts: number }

const DB = 'winter-fest'
const STORE = 'gallery'
/** Oldest photos go once there are more than this. */
const KEEP = 300
let db: Promise<IDBDatabase> | null = null
const open = () => (db ??= new Promise((ok, fail) => {
  const r = indexedDB.open(DB, 1)
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true })
  r.onsuccess = () => ok(r.result)
  r.onerror = () => fail(r.error)
}))
const done = (t: IDBTransaction) => new Promise<void>((ok, fail) => { t.oncomplete = () => ok(); t.onerror = () => fail(t.error) })

const listeners = new Set<() => void>()
const changed = () => { for (const f of listeners) f() }

export async function addShot(img: string, kind: Shot['kind']) {
  try {
    const d = await open()
    const t = d.transaction(STORE, 'readwrite')
    const s = t.objectStore(STORE)
    s.add({ img, kind, ts: Date.now() })
    const count = await new Promise<number>((ok) => { const r = s.count(); r.onsuccess = () => ok(r.result) })
    if (count > KEEP) {
      const cur = s.openCursor()
      let drop = count - KEEP
      cur.onsuccess = () => { const c = cur.result; if (c && drop-- > 0) { c.delete(); c.continue() } }
    }
    await done(t)
    changed()
  } catch (e) {
    console.warn('gallery save failed', e)
  }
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
