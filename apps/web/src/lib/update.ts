/** The script a page starts with. Its name changes with every version. */
const ENTRY = /<script[^>]+src="([^"]+)"/
const mine = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src')

/** Is there another version of the page than this one? */
async function pageIsNew(): Promise<boolean> {
  try {
    const r = await fetch('/', { cache: 'no-store', signal: AbortSignal.timeout(8000) })
    const src = r.ok ? ENTRY.exec(await r.text())?.[1] : undefined
    return !!mine && !!src && src !== mine
  } catch {
    return false
  }
}

let waiting = false
/**
 * The game server is already on the next version, and the new page can be some seconds behind it. Reloading
 * too soon would bring the old page back, so wait until it is there. The tab remembers where the player stood.
 * Spread out, so a crowd does not load it all at once.
 */
export async function reloadWhenNew() {
  if (waiting) return
  waiting = true
  for (let wait = 1500; ; wait = Math.min(wait * 1.5, 15_000)) {
    await new Promise((r) => setTimeout(r, wait * (0.3 + Math.random() * 0.7)))
    if (await pageIsNew()) return location.reload()
  }
}

/** A part of the page that was not loaded yet is gone after an update. */
export function watchUpdates() {
  addEventListener('vite:preloadError', () => void pageIsNew().then((yes) => { if (yes) location.reload() }))
}
