import { useEffect, useState } from 'react'
import { useStore } from './lib/store.ts'
import { World } from './scene/World.tsx'
import { Creator } from './ui/Creator.tsx'
import { Hud } from './ui/Hud.tsx'

export function App() {
  const phase = useStore((s) => s.phase)
  const [entered, setEntered] = useState(false)
  useEffect(() => { if (phase === 'play') setEntered(true) }, [phase])
  return (
    <>
      {/* The world stays up while the avatar is being edited */}
      {(entered || phase === 'play') && <World />}
      {phase === 'play' ? <Hud /> : <Creator />}
    </>
  )
}
