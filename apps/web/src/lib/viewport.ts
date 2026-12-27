/**
 * Keeps the world filling the screen after a phone is turned.
 *
 * Phones, iPhones above all, can still report the old size when they say they have turned, and some
 * never send another event once the real size is in. Some keep the old width for good. So after every
 * change the page is measured again a few times until things have settled, a page that kept the wrong
 * shape is laid out afresh, and anything that listens for a resize gets to run again.
 */
const CHECKS = [60, 200, 450, 800, 1300, 2000, 3500]
/** Laying out afresh is only tried so often per turn: beside another app, the window has a shape of its own. */
const TRIES = 3
const root = document.documentElement
const vv = window.visualViewport
const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
const usual = meta?.content ?? ''
const phone = matchMedia('(pointer: coarse)').matches
const wide = matchMedia('(orientation: landscape)')

const scale = () => vv?.scale ?? 1
const zoomed = () => Math.abs(scale() - 1) > 0.01
const typing = () => !!document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')
/**
 * Whether the on-screen keyboard is up. A text box can keep the cursor long after the keyboard has gone, and
 * a page that kept its old height after a turn looks just as short, but then the width is off as well.
 */
export const keyboard = () => !!vv && typing() && innerHeight - vv.height * scale() > 100 && Math.abs(innerWidth - vv.width * scale()) < 2

/** Whether the phone is held sideways, by its own word and not by the size of the page. */
function sideways() {
  const angle = (window as { orientation?: number }).orientation
  // iPhones: 0 and 180 are upright, 90 and -90 sideways. Elsewhere 0 can be either, but the type is right
  const type = screen.orientation?.type
  return type ? type.startsWith('landscape') : angle !== undefined ? Math.abs(angle) === 90 : innerWidth > innerHeight
}

/** How wide the page should be. iPhones give the screen's upright size whichever way they are held. */
function due() {
  const [short, long] = [Math.min(screen.width, screen.height), Math.max(screen.width, screen.height)]
  return sideways() ? long : short
}

/** The window's width is still the one from before the turn. A camera notch and the system's buttons take up to a sixth of the long side. */
const outdated = () => phone && Math.abs(innerWidth - due()) > due() * 0.17

/** The page is not laid out for the way the phone is held, or the browser shows it shrunk or enlarged. */
function misshapen() {
  if (!phone || keyboard()) return false
  // Enlarged by the turn, not by somebody who wants to look closer
  if (scale() < 0.99 || (zoomed() && Date.now() - turnedAt < 5000)) return true
  return outdated()
}

/** Browsers only work out the page's width again when the viewport tag changes, so change it and put it back. */
function layOutAfresh() {
  if (!meta) return
  meta.content = usual.replace('device-width', String(due())).replace('initial-scale=1', 'initial-scale=1, minimum-scale=1')
  setTimeout(() => { meta.content = usual }, 50)
}

/** An empty layer that is only ever as big as the page lays it out. The visible ones get sizes of their own. */
const probe = document.createElement('div')
probe.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;z-index:-1'

let timers: number[] = []
let ours = false
let seen = ''
let tries = 0
let turnedAt = 0

/**
 * Opened from its icon, an iPhone lays the page out as if the status bar took room, but draws it from the very top,
 * so a strip as high as the bar stays empty at the bottom: always when upright, and sideways when it was opened that way.
 * A page made as tall as the screen fills it.
 */
function fillIcon() {
  if (!phone || !(navigator as { standalone?: boolean }).standalone) return
  const [short, long] = [Math.min(screen.width, screen.height), Math.max(screen.width, screen.height)]
  const high = sideways() ? short : long
  // The page takes its new shape up to a second before the phone says it has turned. The old height must be gone by then
  if (sideways() !== wide.matches || root.style.getPropertyValue('--tall') !== `${high}px`) {
    root.classList.remove('tall')
    root.style.removeProperty('--tall')
  }
  if (sideways() === wide.matches && !keyboard() && high - innerHeight > 2 && high - innerHeight <= 100) {
    root.style.setProperty('--tall', `${high}px`)
    root.classList.add('tall')
  }
}

/** The keyboard can leave the page scrolled after it closes, which shows as an empty strip. */
function unscroll() {
  if (!keyboard() && !zoomed() && (window.scrollX || window.scrollY)) window.scrollTo(0, 0)
}

/** Full-screen layers follow the page's own idea of its size; where that differs from the window, give them the window's. */
function stretch() {
  root.style.removeProperty('--full-w')
  root.style.removeProperty('--full-h')
  // An outdated window size is worse than none
  if (zoomed() || outdated()) return
  const box = probe.getBoundingClientRect()
  if (Math.abs(innerWidth - box.width) > 1) root.style.setProperty('--full-w', `${innerWidth}px`)
  if (!keyboard() && Math.abs(innerHeight - box.height) > 1) root.style.setProperty('--full-h', `${innerHeight}px`)
}

function sizes() {
  const box = probe.getBoundingClientRect()
  return [innerWidth, innerHeight, box.width, box.height, scale(), sideways()].join()
}

function check(ms: number) {
  // The first looks come while the phone is still turning, and some only say so after half a second
  if (ms >= 800 && tries < TRIES && misshapen()) { tries++; layOutAfresh() }
  fillIcon()
  unscroll()
  stretch()
  const now = sizes()
  // The last look always tells everyone, in case the canvas alone was measured too early
  if (now === seen && ms !== CHECKS.at(-1)) return
  seen = now
  ours = true
  dispatchEvent(new Event('resize'))
  ours = false
}

function settle() {
  if (ours) return
  timers.forEach(clearTimeout)
  timers = CHECKS.map((ms) => window.setTimeout(check, ms, ms))
}

function turned() {
  fillIcon()
  tries = 0
  turnedAt = Date.now()
  settle()
}

export function watchViewport() {
  document.body.append(probe)
  addEventListener('resize', settle)
  wide.addEventListener?.('change', fillIcon)
  addEventListener('orientationchange', turned)
  screen.orientation?.addEventListener?.('change', turned)
  vv?.addEventListener('resize', settle)
  // Turned while the page was in the background, or brought back from the browser's cache
  addEventListener('pageshow', turned)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) turned() })
  // The keyboard closing
  document.addEventListener('focusout', settle)
  // And for the browsers that change size without a word
  setInterval(() => { if (!document.hidden && seen && sizes() !== seen) settle() }, 1000)
  turned()
}
