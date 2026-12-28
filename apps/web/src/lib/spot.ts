import { byCliff, inWorld } from '@winter-fest/shared'

/**
 * Where you stood, kept in this tab, so a page that loads again (an update, a refresh) puts you back there.
 * Closing the tab or the app forgets it, and so does signing out: then you arrive somewhere new.
 */
export interface Spot { x: number; y: number; z: number; ry: number; yaw: number; pitch: number }
const KEY = 'wf_spot'
/** Browsers bring closed tabs back with what they kept. After this long it is a new visit. */
const KEEP_MS = 30 * 60_000
const EVERY_MS = 2000

function read(): Spot | null {
  try {
    const { at, ...s } = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Spot & { at: number }
    const ok = [at, s.x, s.y, s.z, s.ry, s.yaw, s.pitch].every((n) => Number.isFinite(n))
    // An update may have moved the edge of the world
    return ok && Date.now() - at < KEEP_MS && (inWorld(s.x, s.z) || byCliff(s.x, s.z)) ? s : null
  } catch {
    return null
  }
}
/** Where this tab left off, or null for a new visit. */
export const lastSpot = read()

export function forgetSpot() {
  try { sessionStorage.removeItem(KEY) } catch { /* nothing kept */ }
}
/** Keeps the spot up to date. `now` is null before going in. Every few seconds too, as a page that is killed says nothing. */
export function watchSpot(now: () => Spot | null) {
  const write = () => {
    const s = now()
    try { if (s) sessionStorage.setItem(KEY, JSON.stringify({ ...s, at: Date.now() })) } catch { /* no storage, no memory of it */ }
  }
  setInterval(() => { if (!document.hidden) write() }, EVERY_MS)
  document.addEventListener('visibilitychange', write)
  addEventListener('pagehide', write)
}
