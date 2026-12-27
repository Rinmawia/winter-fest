import '@fontsource-variable/inter'
import { hill } from '@winter-fest/shared'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { wake } from './lib/account.ts'
import { filming } from './lib/filming.ts'
import { watchCrash } from './lib/crash.ts'
import { seat } from './lib/fun.ts'
import { cam, me } from './lib/runtime.ts'
import { watchSpot } from './lib/spot.ts'
import { useStore } from './lib/store.ts'
import { watchUpdates } from './lib/update.ts'
import { pageOpened } from './lib/visit.ts'
import { keyboard, watchViewport } from './lib/viewport.ts'
import './styles.css'

// Cookies are per host, so a wallet bought on www would be missing without it
if (location.hostname === 'www.tlangmi.co') location.replace(location.href.replace('//www.', '//'))

// Whoever is signed in, or comes from a sign-up or password email
else {
  void wake()
  // Filming is not a visit
  if (!filming.on) pageOpened()
}

// The on-screen keyboard covers the bottom of the page on iOS, and on Android browsers that ignore
// interactive-widget. --kb is how much it covers, so a chat box can sit right above it.
const vv = window.visualViewport
if (vv) {
  const fit = () => {
    const kb = keyboard() ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0
    document.documentElement.style.setProperty('--kb', `${Math.round(kb)}px`)
    // iOS scrolls the whole fixed page up to show the box; keep it in place
    if (kb > 0 && window.scrollY) window.scrollTo(0, 0)
  }
  vv.addEventListener('resize', fit)
  vv.addEventListener('scroll', fit)
  // Also run by watchViewport once a turn has settled
  addEventListener('resize', fit)
  fit()
}

watchViewport()

const noteLevel = watchCrash(() => { const s = useStore.getState(); return s.phase === 'play' ? s.quality : null })
useStore.subscribe((s, was) => { if (s.phase !== was.phase || s.quality !== was.quality) noteLevel() })

// Off a ride or a bench you stand next to it, as nobody is in a seat when the page opens
if (!filming.on) watchSpot(() => {
  if (useStore.getState().phase !== 'play') return null
  const { x, z } = seat.on?.exit ?? me.pos
  return { x, y: seat.on ? hill(x, z) : me.pos.y, z, ry: me.ry, yaw: cam.yaw, pitch: cam.pitch }
})
watchUpdates()

// No browser menus in the way: long-press and right-click menus, text selection, dragging pictures out,
// and pinch zoom on iOS. Text boxes keep their own menus so copy and paste still work,
// and so does a photo that is there to be pressed and saved.
const menus = (t: EventTarget | null) => t instanceof Element && !!t.closest('input, textarea, select, [contenteditable="true"], [data-hold]')
for (const kind of ['contextmenu', 'selectstart'] as const) document.addEventListener(kind, (e) => { if (!menus(e.target)) e.preventDefault() })
// Only things we made draggable (the bag's reordering) can be dragged
document.addEventListener('dragstart', (e) => { if (!(e.target instanceof Element && e.target.closest('[draggable="true"]'))) e.preventDefault() })
for (const kind of ['gesturestart', 'gesturechange'] as const) document.addEventListener(kind, (e) => e.preventDefault())

// Signs and name tags are drawn to canvases, which need the font up front
void Promise.race([document.fonts.load('800 40px "Inter Variable"'), new Promise((r) => setTimeout(r, 2500))]).finally(async () => {
  const root = createRoot(document.getElementById('root')!)
  if (!filming.on) return root.render(<App />)
  const [{ FilmPage }, { installClock }] = await Promise.all([import('./film/FilmPage.tsx'), import('./film/clock.ts')])
  installClock()
  root.render(<FilmPage />)
})
