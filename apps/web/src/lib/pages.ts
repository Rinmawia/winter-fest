import { loadLocal, saveLocal } from './cookies.ts'

/**
 * A connection that dies silently, on a train or with a phone put away, looks alive to the server for minutes.
 * Whoever came back meanwhile would stand next to their older self. So every page has an id of its own, and says
 * which other pages of this browser are gone. Another tab that is still open is left alone: it holds its lock.
 */
export const pageId = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
const KEY = 'pages'
const lock = (id: string) => `wf-page-${id}`
/** Only over https, and in browsers that have them. Then only this page's own older connections are known to be gone. */
const locks = navigator.locks as LockManager | undefined
const known = () => { const v = loadLocal<unknown>(KEY, []); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [] }

/** Held until the page goes, however it goes. */
let holding: Promise<void> | undefined
const hold = () => (holding ??= new Promise((done) => {
  if (!locks) return done()
  locks.request(lock(pageId), () => { saveLocal(KEY, [...known().slice(-9), pageId]); done(); return new Promise(() => {}) }).catch(() => done())
}))

/** Pages of this browser that are no longer open. */
export async function gonePages(): Promise<string[]> {
  try {
    await hold()
    if (!locks) return []
    const open = new Set((await locks.query()).held?.map((l) => l.name))
    return known().filter((id) => id !== pageId && !open.has(lock(id)))
  } catch {
    return []
  }
}
/** The server has heard of them. */
export const forgetPages = (ids: string[]) => { if (ids.length) saveLocal(KEY, known().filter((id) => !ids.includes(id))) }
