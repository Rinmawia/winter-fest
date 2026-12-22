/**
 * Keeps the world filling the screen after a phone is turned.
 *
 * Phones, iPhones above all, can still report the old size when they say they have turned, and some
 * never send another event once the real size is in. So after every change the page is measured again
 * a few times until things have settled, and anything that listens for a resize gets to run again.
 */
const CHECKS = [60, 200, 450, 800, 1300, 2000]
const root = document.documentElement
const vv = window.visualViewport

const typing = () => !!document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')
const zoomed = () => !!vv && Math.abs(vv.scale - 1) > 0.01

/** An empty layer that is only ever as big as the page lays it out. The visible ones get sizes of their own. */
const probe = document.createElement('div')
probe.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;z-index:-1'

let timers: number[] = []
let ours = false
let seen = ''

/** The keyboard can leave the page scrolled after it closes, which shows as an empty strip. */
function unscroll() {
  if (!typing() && !zoomed() && (window.scrollX || window.scrollY)) window.scrollTo(0, 0)
}

/** Full-screen layers follow the page's own idea of its size; where that falls short of the window, give them the window's. */
function stretch() {
  root.style.removeProperty('--full-w')
  root.style.removeProperty('--full-h')
  const box = probe.getBoundingClientRect()
  if (zoomed() || typing()) return
  if (innerWidth - box.width > 1) root.style.setProperty('--full-w', `${innerWidth}px`)
  if (innerHeight - box.height > 1) root.style.setProperty('--full-h', `${innerHeight}px`)
}

function check(last: boolean) {
  unscroll()
  stretch()
  const box = probe.getBoundingClientRect()
  const now = [innerWidth, innerHeight, box.width, box.height].join()
  // The last look always tells everyone, in case the canvas alone was measured too early
  if (now === seen && !last) return
  seen = now
  ours = true
  dispatchEvent(new Event('resize'))
  ours = false
}

function settle() {
  if (ours) return
  timers.forEach(clearTimeout)
  timers = CHECKS.map((ms, i) => window.setTimeout(check, ms, i === CHECKS.length - 1))
}

export function watchViewport() {
  document.body.append(probe)
  addEventListener('resize', settle)
  addEventListener('orientationchange', settle)
  screen.orientation?.addEventListener?.('change', settle)
  vv?.addEventListener('resize', settle)
  // Turned while the page was in the background, or brought back from the browser's cache
  addEventListener('pageshow', settle)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) settle() })
  // The keyboard closing
  document.addEventListener('focusout', settle)
}
