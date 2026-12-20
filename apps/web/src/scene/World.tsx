import { Canvas, useFrame } from '@react-three/fiber'
import { useRef, useState } from 'react'
import type * as THREE from 'three'
import { useHeld } from '../lib/actions.ts'
import { useControls } from '../lib/input.ts'
import { cam } from '../lib/runtime.ts'
import { GFX } from '../lib/gfx.ts'
import { get, uiBusy, useStore } from '../lib/store.ts'
import { fine } from './clay.ts'
import { FirstPersonGun } from './FirstPerson.tsx'
import { LaserSight } from './Laser.tsx'
import { CameraRig } from './CameraRig.tsx'
import { Drones } from './Drones.tsx'
import { FestInfo, StallDressing } from './BizScene.tsx'
import { Beams, Fire, Lasers, Smoke, Snow, StageLights } from './Effects.tsx'
import { AutoResolution, MainScreen, RenderLoop } from './MainScreen.tsx'
import { Players } from './Players.tsx'
import { SideScreens } from './SideScreens.tsx'
import { Snowballs } from './Snowballs.tsx'
import { Fireworks } from './Fireworks.tsx'
import { Stage } from './Stage.tsx'
import { Carnival } from './Carnival.tsx'
import { Park } from './Park.tsx'
import { Skyline } from './Skyline.tsx'
import { PromptPin } from './PromptPin.tsx'
import { Backyard } from './Backyard.tsx'
import { Signposts } from './Signposts.tsx'
import { Cats } from './Cats.tsx'
import { Arcade, Arena, Booths, Cafe, Christmas, Ground, NearLamp, Photobooth, Pickups, Pods, Proximity, Stalls } from './Zones.tsx'

const NIGHT = '#081a1c'

/**
 * Sky and moon. While you frame a photo the moonlight swings round behind the camera, as a fill light
 * for selfies and as the flash, so neither needs an extra lamp.
 */
function Sky() {
  const sky = useRef<THREE.HemisphereLight>(null!)
  const moon = useRef<THREE.DirectionalLight>(null!)
  useFrame(({ camera }) => {
    const flash = cam.photo && get().light
    const fill = cam.photo && (cam.selfie || flash)
    sky.current.intensity = flash ? 1.55 : 1.45
    moon.current.intensity = flash ? 1.9 : fill ? 1.6 : 0.9
    moon.current.color.set(fill ? '#fff1de' : '#bcd2ff')
    if (fill) camera.getWorldDirection(moon.current.position).multiplyScalar(-50)
    else moon.current.position.set(-30, 50, 20)
  }, -1)
  return (
    <>
      <hemisphereLight ref={sky} args={['#c3d3f2', '#34435c', 1.45]} />
      <directionalLight ref={moon} />
    </>
  )
}

export function World() {
  const quality = useStore((s) => s.quality)
  const cssHost = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  fine.q = GFX[quality].fine
  // Smooth edges are fixed once the canvas exists. A new canvas would restart the stage video.
  const [smooth] = useState(() => GFX[quality].aa)
  useControls(surface)
  return (
    <div className="world">
      <div ref={cssHost} className="css-layer" />
      <div ref={surface} className="gl-layer">
        <Canvas
          flat
          gl={{ alpha: true, antialias: smooth, powerPreference: 'high-performance' }}
          onPointerMissed={(e) => {
            // A plain click on the world uses whatever is in your hand
            if (e.type === 'click' && !uiBusy() && !get().phone && (e as PointerEvent).pointerType !== 'touch') useHeld()
          }}
        >
          <color attach="background" args={[NIGHT]} />
          <fog attach="fog" args={[NIGHT, 55, 190]} />
          <Sky />
          <Skyline />
          <mesh position={[-110, 120, -190]}><sphereGeometry args={[9, 20, 14]} /><meshBasicMaterial color="#f3f0dc" fog={false} /></mesh>
          <Players />
          <CameraRig />
          <FirstPersonGun />
          <LaserSight />
          <Ground />
          <Stage />
          <MainScreen />
          <SideScreens />
          <StallDressing />
          <FestInfo />
          <StageLights />
          <Beams />
          {GFX[quality].lasers && <Lasers />}
          <Fire />
          <Smoke />
          <Stalls />
          <Arcade />
          <Christmas />
          <Booths />
          <Cafe />
          <Park />
          <Carnival />
          <Backyard />
          <Signposts />
          <Cats />
          <Photobooth />
          <Arena />
          <Pods />
          <NearLamp />
          <Pickups />
          <Snowballs />
          <Fireworks />
          <Snow />
          <Drones />
          <Proximity />
          <PromptPin />
          <AutoResolution max={GFX[quality].dpr} />
          <RenderLoop cssHost={cssHost} />
        </Canvas>
      </div>
    </div>
  )
}
