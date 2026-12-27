import { filming } from './filming.ts'
import { LEVELS, type Quality, detect, lower } from './gfx.ts'

/**
 * A phone that runs out of memory closes the page and loads it again without a word, so the player is back
 * on the first page. While someone plays with the page on screen a note stays in this tab. Leaving, reloading
 * or switching apps takes it away, so finding it at the start means the page was killed.
 */
const NOTE = 'wf_playing'
const CAP = 'wf_cap'
const CAP_MS = 30 * 24 * 60 * 60_000

/** The page was killed while playing. Going straight back in could kill it again and again. */
export let killed = false
/** The highest level Auto may pick, after a page that was killed on a higher one. */
function readCap(): Quality | null {
  // It runs inside the game's own page, whose note this is
  if (filming.on) return null
  try {
    const died = sessionStorage.getItem(NOTE) as Quality | null
    sessionStorage.removeItem(NOTE)
    killed = died !== null
    // Picked by hand, but it would be killed again and again
    if (died === 'ultra' && localStorage.getItem('wf_level') === '"ultra"') localStorage.removeItem('wf_level')
    if (died) localStorage.setItem(CAP, JSON.stringify({ q: lower(died), at: Date.now() }))
    const cap = JSON.parse(localStorage.getItem(CAP) ?? 'null') as { q: Quality; at: number } | null
    return cap && Date.now() - cap.at < CAP_MS ? cap.q : null
  } catch {
    return null
  }
}
export const cap = readCap()

/** Keeps the note while playing. `now` is the level being drawn, or null before going in. */
export function watchCrash(now: () => Quality | null) {
  if (filming.on) return () => {}
  const write = () => {
    try {
      const q = document.hidden ? null : now()
      if (q) sessionStorage.setItem(NOTE, q)
      else sessionStorage.removeItem(NOTE)
    } catch { /* no storage, no memory of it */ }
  }
  document.addEventListener('visibilitychange', write)
  addEventListener('pageshow', write)
  addEventListener('pagehide', () => { try { sessionStorage.removeItem(NOTE) } catch { /* as above */ } })
  return write
}

/** What Auto draws at: the hardware's level, or less if that was too much for this device before. */
export function autoLevel(): Quality {
  const q = detect()
  return cap && LEVELS.indexOf(cap) < LEVELS.indexOf(q) ? cap : q
}
