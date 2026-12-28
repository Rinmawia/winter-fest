import { useCallback, useEffect, useState } from 'react'
import { Tour } from './ui/Tour.tsx'
import { setUi } from './lib/fit.ts'
import { GFX } from './lib/gfx.ts'
import { UI_SIZES, useStore } from './lib/store.ts'
import { World } from './scene/World.tsx'
import { cssLayer } from './scene/MainScreen.tsx'
import { Editor } from './ui/Editor.tsx'
import { Home } from './ui/Home.tsx'
import { DroneHud, DroneLink } from './ui/DroneHud.tsx'
import { DroneShot } from './ui/DroneShot.tsx'
import { Festive } from './ui/Festive.tsx'
import { RuaiNews } from './ui/Ruai.tsx'
import { ThlengNews } from './ui/Thleng.tsx'
import { Hud, Toasts } from './ui/Hud.tsx'
import { Loading } from './ui/Loading.tsx'
import { Modals } from './ui/Modals.tsx'
import { Reveals } from './ui/Reveal.tsx'
import { SaveSheet } from './ui/SaveSheet.tsx'

export function App() {
  const phase = useStore((s) => s.phase)
  const editing = useStore((s) => s.editing)
  const drone = useStore((s) => s.drone)
  const flying = useStore((s) => s.drone || s.droneMini)
  const ui = useStore((s) => s.ui)
  const quality = useStore((s) => s.quality)
  // The world is built once the loading screen covers it
  const [entered, setEntered] = useState(false)
  const covered = useCallback(() => setEntered(true), [])
  useEffect(() => {
    const root = document.documentElement
    setUi(UI_SIZES[ui])
    // Blurring what is behind every panel is more than small phones can do at full speed
    root.classList.toggle('clear', GFX[quality].fine < 1)
  }, [ui, quality])
  return (
    <>
      {/* Up from the first page, as the stage player is made there and must never move */}
      <div ref={cssLayer} className="css-layer" />
      {/* The world stays up while the avatar is being edited */}
      {entered && <World />}
      {phase === 'play' ? entered && !editing && (drone ? <DroneHud /> : <Hud />) : <Home />}
      {phase === 'play' && flying && <DroneLink />}
      {editing && <Editor />}
      <Modals />
      {phase === 'play' && !editing && !drone && <Tour />}
      <Festive />
      <ThlengNews />
      <RuaiNews />
      <Reveals />
      {phase === 'play' && !editing && <DroneShot />}
      <SaveSheet />
      <Toasts />
      {phase === 'play' && <Loading onShown={covered} />}
    </>
  )
}
