import { Grill } from './Grill.tsx'
import { Bonfires } from './Bonfire.tsx'
import { Canvas, useFrame } from '@react-three/fiber'
import { memo, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useHeld } from '../lib/actions.ts'
import { useControls } from '../lib/input.ts'
import { cam } from '../lib/runtime.ts'
import { filming } from '../lib/filming.ts'
import { GFX } from '../lib/gfx.ts'
import { arrival, drewFrame } from '../lib/loading.ts'
import { get, toast, uiBusy, useStore } from '../lib/store.ts'
import { fine } from './clay.ts'
import { Cull } from './Cull.tsx'
import { FirstPersonGun } from './FirstPerson.tsx'
import { LaserSight } from './Laser.tsx'
import { CameraRig } from './CameraRig.tsx'
import { Drones } from './Drones.tsx'
import { FestInfo, StallDressing } from './BizScene.tsx'
import { Beams, Fire, FireLamp, Lasers, Smoke, Snow, StageLights } from './Effects.tsx'
import { AutoResolution, MainScreen, RenderLoop } from './MainScreen.tsx'
import { Players } from './Players.tsx'
import { SponsorBanners } from './Sponsor.tsx'
import { Thleng } from './Thleng.tsx'
import { Ruai } from './Ruai.tsx'
import { SideScreens } from './SideScreens.tsx'
import { Snowballs } from './Snowballs.tsx'
import { Fireworks } from './Fireworks.tsx'
import { Stage } from './Stage.tsx'
import { Carnival } from './Carnival.tsx'
import { Park } from './Park.tsx'
import { Skyline } from './Skyline.tsx'
import { PromptPin, StallTunes } from './PromptPin.tsx'
import { setLook } from './prims.tsx'
import { RealShadows, aimMoon, useTooSlow } from './Real.tsx'
import { shrinkTextures } from './texSize.ts'
import { Backyard } from './Backyard.tsx'
import { Fest } from './Areas.tsx'
import { StreetOtb, Strollers, ZoneSigns } from './Kawnchei.tsx'
import { SecondhandPile } from './Pile.tsx'
import { DanceFloor } from './DanceFloor.tsx'
import { Ramhlun } from './Ramhlun.tsx'
import { Signposts } from './Signposts.tsx'
import { JobGuide } from './JobGuide.tsx'
import { Cats } from './Cats.tsx'
import { Api } from './Api.tsx'
import { Arcade, Arena, Booths, Cafe, Christmas, Ground, NearLamp, Photobooth, Pickups, Pods, Proximity, Stalls } from './Zones.tsx'

const NIGHT = '#081a1c'

/**
 * Sky and moon. While you frame a photo the moonlight swings round behind the camera, as a fill light
 * for selfies and as the flash, so neither needs an extra lamp.
 */
function Sky() {
  // Without lamps the sky has to light the ground by itself
  const real = useStore((s) => GFX[s.quality].real)
  // Shadows need the moon to be stronger than the sky
  const base = useStore((s) => GFX[s.quality].lamps) ? (real ? 0.95 : 1.45) : 2
  const sky = useRef<THREE.HemisphereLight>(null!)
  const moon = useRef<THREE.DirectionalLight>(null!)
  useFrame(({ camera }) => {
    const flash = cam.photo && get().light
    const fill = cam.photo && (cam.selfie || flash)
    // As bright as this player likes it
    const bright = get().scene.light / 100
    sky.current.intensity = (flash ? base + 0.1 : base) * bright
    moon.current.intensity = (flash ? 1.9 : fill ? 1.6 : real ? 1.6 : 0.9) * bright
    moon.current.color.set(fill ? '#fff1de' : '#bcd2ff')
    if (fill) camera.getWorldDirection(from).negate()
    else from.set(-30, 50, 20).normalize()
    // A flash right behind the camera would only throw shadows nobody sees
    if (real) aimMoon(moon.current, camera, from, !fill)
    else {
      moon.current.position.copy(from).multiplyScalar(50)
      moon.current.target.position.set(0, 0, 0)
      moon.current.target.updateMatrixWorld()
    }
  }, -1)
  return (
    <>
      <hemisphereLight ref={sky} args={['#c3d3f2', '#34435c', 1.45]} />
      <directionalLight ref={moon} castShadow={real} />
    </>
  )
}

const from = new THREE.Vector3()
function TooSlow() {
  useTooSlow(() => toast('Realistic graphics is a lot for this device. Pick Super or High in Settings for a smoother picture.'))
  return null
}

/** So far off that it keeps its place in the sky, wherever you walk. */
function Moon() {
  const ball = useRef<THREE.Mesh>(null!)
  useFrame(({ camera }) => ball.current.position.set(camera.position.x - 110, camera.position.y + 118, camera.position.z - 190), -1)
  return <mesh ref={ball}><sphereGeometry args={[9, 20, 14]} /><meshBasicMaterial color="#f3f0dc" fog={false} /></mesh>
}

/** Tells the loading screen how far the first picture is. Runs after RenderLoop has drawn. */
function Arrival() {
  useEffect(() => { arrival.built = true }, [])
  const warm = useRef(false)
  useFrame(({ gl, scene, camera }) => {
    drewFrame(performance.now())
    if (warm.current) return
    // What is out of view would be prepared when you first turn to it, and the picture would stop for that
    warm.current = true
    gl.compile(scene, camera)
  }, 2)
  return null
}

/** Everything in the canvas. On its own, so a change of sharpness does not run through all of it. */
const Scene = memo(function Scene({ setDpr }: { setDpr: (dpr: number) => void }) {
  const quality = useStore((s) => s.quality)
  const zone = useStore((s) => s.noVehicles)
  const beams = useStore((s) => s.scene.beams)
  const lasers = useStore((s) => s.scene.lasers)
  const smoke = useStore((s) => s.scene.smoke)
  const gfx = GFX[quality]
  fine.q = gfx.fine
  setLook(gfx.lite, gfx.real)
  useEffect(shrinkTextures, [gfx.tex])
  return (
    <>
      <color attach="background" args={[NIGHT]} />
      <fog key={quality} attach="fog" args={[NIGHT, ...gfx.fog]} />
      <Sky />
      <Skyline />
      <Moon />
      <Players />
      <CameraRig />
      <FirstPersonGun />
      <LaserSight />
      <Ground />
      {/* Lamps stay outside: with another number of them, every material would have to be made again */}
      <StageLights />
      <FireLamp />
      <Fest>
        <Stage />
        <MainScreen />
        <SideScreens />
        <Thleng />
        <Ruai />
        <StallDressing />
        <FestInfo />
        <SponsorBanners />
        {beams && <Beams />}
        {gfx.lasers && lasers && <Lasers />}
        <Fire />
        {!gfx.lite && smoke && <Smoke />}
        <Stalls />
        <Arcade />
        <Cafe />
        <Backyard />
        <Signposts />
        <Cats />
        <Pods />
        <Drones />
      </Fest>
      <Fest off>
        <Park />
        <Bonfires />
        <Carnival />
        <Christmas />
        <Booths />
        <Api />
        <Photobooth />
        <Pickups />
      </Fest>
      <Ramhlun />
      <Grill />
      {zone && <><Strollers /><StreetOtb /><SecondhandPile /><DanceFloor /><ZoneSigns /></>}
      <Arena />
      {gfx.lamps > 0 && <NearLamp />}
      <Snowballs />
      <Fireworks />
      <Snow />
      {/* What is there for a player, and not in a film */}
      {!filming.on && <><JobGuide /><Proximity /><PromptPin /><StallTunes /></>}
      {gfx.lite && <Cull fog={gfx.fog[1]} />}
      {gfx.real && <><RealShadows />{!filming.on && <TooSlow />}</>}
      {!filming.on && <AutoResolution max={gfx.dpr} setDpr={setDpr} />}
      <RenderLoop />
      <Arrival />
    </>
  )
})

export function World() {
  const surface = useRef<HTMLDivElement>(null)
  // Smooth edges are fixed once the canvas exists. A new canvas would restart the stage video.
  const [smooth] = useState(() => GFX[get().quality].aa)
  // The canvas goes back to this whenever the window changes size, so AutoResolution sets it here and not inside
  const [dpr, setDpr] = useState(() => (filming.on ? filming.dpr : Math.min(GFX[get().quality].dpr, devicePixelRatio)))
  useControls(surface)
  return (
    <div className="world">
      <div ref={surface} className="gl-layer">
        <Canvas
          flat
          dpr={dpr}
          gl={{ alpha: true, antialias: smooth, powerPreference: 'high-performance' }}
          // Asking after every program whether it came out well makes the page wait for the graphics card
          onCreated={({ gl }) => { gl.debug.checkShaderErrors = import.meta.env.DEV }}
          onPointerMissed={(e) => {
            // A plain click on the world uses whatever is in your hand
            if (e.type === 'click' && !uiBusy() && !get().phone && (e as PointerEvent).pointerType !== 'touch') useHeld()
          }}
        >
          <Scene setDpr={setDpr} />
        </Canvas>
      </div>
    </div>
  )
}
