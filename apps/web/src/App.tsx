import { useEffect, useState } from 'react'
import { Tour } from './ui/Tour.tsx'
import { setUi } from './lib/fit.ts'
import { GFX } from './lib/gfx.ts'
import { UI_SIZES, useStore } from './lib/store.ts'
import { World } from './scene/World.tsx'
import { cssLayer } from './scene/MainScreen.tsx'
import { Editor } from './ui/Editor.tsx'
import { Home } from './ui/Home.tsx'
import { DroneHud } from './ui/DroneHud.tsx'
import { Hud, Toasts } from './ui/Hud.tsx'
import { Modals } from './ui/Modals.tsx'
import { Reveals } from './ui/Reveal.tsx'
import { SaveSheet } from './ui/SaveSheet.tsx'

export function App() {
  const phase = useStore((s) => s.phase)
  const editing = useStore((s) => s.editing)
  const drone = useStore((s) => s.drone)
  const ui = useStore((s) => s.ui)
  const quality = useStore((s) => s.quality)
  const [entered, setEntered] = useState(false)
  useEffect(() => { if (phase === 'play') setEntered(true) }, [phase])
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
      {(entered || phase === 'play') && <World />}
      {phase === 'play' ? !editing && (drone ? <DroneHud /> : <Hud />) : <Home />}
      {editing && <Editor />}
      <Modals />
      {phase === 'play' && !editing && !drone && <Tour />}
      <Reveals />
      <SaveSheet />
      <Toasts />
    </>
  )
}
