import { Canvas } from '@react-three/fiber'
import { useRef } from 'react'
import { useHeld } from '../lib/actions.ts'
import { useControls } from '../lib/input.ts'
import { uiBusy, useStore } from '../lib/store.ts'
import { CameraRig } from './CameraRig.tsx'
import { Drones } from './Drones.tsx'
import { Beams, Fire, Lasers, Smoke, Snow, StageLights } from './Effects.tsx'
import { MainScreen, RenderLoop } from './MainScreen.tsx'
import { Players } from './Players.tsx'
import { SideScreens } from './SideScreens.tsx'
import { Snowballs } from './Snowballs.tsx'
import { Stage } from './Stage.tsx'
import { Arcade, Christmas, Ground, Pickups, Proximity, Stalls } from './Zones.tsx'

const NIGHT = '#0a1626'

export function World() {
  const quality = useStore((s) => s.quality)
  const cssHost = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  useControls(surface)
  return (
    <div className="world">
      <div ref={cssHost} className="css-layer" />
      <div ref={surface} className="gl-layer">
        <Canvas
          flat
          dpr={quality === 'high' ? [1, 1.75] : [0.75, 1.25]}
          gl={{ alpha: true, antialias: quality === 'high', powerPreference: 'high-performance' }}
          onPointerMissed={(e) => {
            // A plain click on the world uses whatever is in your hand
            if (e.type === 'click' && !uiBusy() && (e as PointerEvent).pointerType !== 'touch') useHeld()
          }}
        >
          <color attach="background" args={[NIGHT]} />
          <fog attach="fog" args={[NIGHT, 45, 150]} />
          <hemisphereLight args={['#c3d3f2', '#34435c', 1.45]} />
          <directionalLight position={[-30, 50, 20]} color="#bcd2ff" intensity={0.9} />
          <mesh position={[-90, 95, -150]}><sphereGeometry args={[9, 20, 14]} /><meshBasicMaterial color="#f3f0dc" fog={false} /></mesh>
          <Players />
          <CameraRig />
          <Ground />
          <Stage />
          <MainScreen />
          <SideScreens />
          <StageLights />
          <Beams />
          <Lasers />
          <Fire />
          <Smoke />
          <Stalls />
          <Arcade />
          <Christmas />
          <Pickups />
          <Snowballs />
          <Snow />
          <Drones />
          <Proximity />
          <RenderLoop cssHost={cssHost} />
        </Canvas>
      </div>
    </div>
  )
}
