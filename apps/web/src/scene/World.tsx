import { Grill } from './Grill.tsx'
import { Camps } from './Camps.tsx'
import { Bonfires } from './Bonfire.tsx'
import { Canvas, useFrame } from '@react-three/fiber'
import { memo, useEffect, useRef, useState } from 'react'
import { useHeld } from '../lib/actions.ts'
import { useControls } from '../lib/input.ts'
import { filming } from '../lib/filming.ts'
import { GFX } from '../lib/gfx.ts'
import { arrival, drewFrame } from '../lib/loading.ts'
import { get, toast, uiBusy, useStore } from '../lib/store.ts'
import { filmRatio } from '../lib/video.ts'
import { fine } from './clay.ts'
import { crispBehind, crispLayer } from './crisp.ts'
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
import { Flyers } from './Flyers.tsx'
import { Kites } from './Kites.tsx'
import { Projectors } from './Projectors.tsx'
import { Speakers } from './Speakers.tsx'
import { Ruai } from './Ruai.tsx'
import { SideScreens } from './SideScreens.tsx'
import { Snowballs } from './Snowballs.tsx'
import { Fireworks } from './Fireworks.tsx'
import { Stage } from './Stage.tsx'
import { Carnival } from './Carnival.tsx'
import { Park } from './Park.tsx'
import { MilkyWay } from './MilkyWay.tsx'
import { PeakPlane } from './PeakPlane.tsx'
import { Torch } from './Torch.tsx'
import { Airplane, Birds, Dome, Rain, ShootingStars, SkyLight, Stars } from './Sky.tsx'
import { Ranges } from './Ranges.tsx'
import { Driveway } from './Driveway.tsx'
import { Ghosts } from './Ghosts.tsx'
import { Tlang } from './Tlang.tsx'
import { Skyline } from './Skyline.tsx'
import { PromptPin, StallTunes } from './PromptPin.tsx'
import { setLook } from './prims.tsx'
import { RealShadows, useTooSlow } from './Real.tsx'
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
import { Clover } from './Clover.tsx'
import { Api } from './Api.tsx'
import { River } from './River.tsx'
import { Arcade, Arena, Booths, Cafe, Christmas, Ground, NearLamp, Photobooth, Pickups, Pods, Proximity, Stalls } from './Zones.tsx'

/** Until the first picture, see Sky.tsx. */
const NIGHT = '#081a1c'

function TooSlow() {
  useTooSlow(() => toast((get().drone || get().droneMini) && get().level !== 'ultra' ? 'Realistic graphics is a lot for this device. Switch it off in the drone\'s buttons for a smoother picture.' : 'Realistic graphics is a lot for this device. Pick Super or High in Settings for a smoother picture.'))
  return null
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
      <SkyLight />
      <Dome />
      <Stars />
      <MilkyWay />
      <Skyline />
      <Ranges />
      <ShootingStars />
      <Airplane />
      <PeakPlane />
      <Birds />
      <Players />
      <CameraRig />
      <FirstPersonGun />
      <LaserSight />
      <Ground />
      {/* Lamps stay outside: with another number of them, every material would have to be made again */}
      <StageLights />
      <FireLamp />
      <Torch />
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
      <Tlang />
      <River />
      <Driveway />
      <Speakers />
      <Projectors />
      <Camps />
      <Kites />
      <Flyers />
      <Clover />
      <Ramhlun />
      <Grill />
      {zone && <><Strollers /><StreetOtb /><SecondhandPile /><DanceFloor /><ZoneSigns /></>}
      <Arena />
      {gfx.lamps > 0 && <NearLamp />}
      <Snowballs />
      <Fireworks />
      <Snow />
      <Rain />
      {/* What is there for a player, and not in a film */}
      {!filming.on && <><Ghosts /><JobGuide /><Proximity /><PromptPin /><StallTunes /></>}
      <Cull key={String(gfx.lite)} fog={gfx.fog[1]} always={gfx.lite} />
      {gfx.real && <><RealShadows />{!filming.on && <TooSlow />}</>}
      {!filming.on && <AutoResolution max={gfx.dpr} setDpr={setDpr} />}
      <RenderLoop />
      <Arrival />
    </>
  )
})

/** Computers with good graphics draw a full HD video larger than it is, so that signs and thin lines come out clean. */
const FINER = 4 / 3

export function World() {
  const surface = useRef<HTMLDivElement>(null)
  // Smooth edges are fixed once the canvas exists. A new canvas would restart the stage video.
  // Films in Realistic smooth theirs before the picture gets there, and doing it twice takes long without a graphics card
  const [smooth] = useState(() => GFX[get().quality].aa && !(filming.on && GFX[get().quality].real))
  // The canvas goes back to this whenever the window changes size, so AutoResolution sets it here and not inside
  const [dpr, setDpr] = useState(() => (filming.on ? filming.dpr : Math.min(GFX[get().quality].dpr, devicePixelRatio)))
  // A drone's video has its size whatever the graphics level or the screen
  const recording = useStore((s) => s.droneRec)
  const strong = useStore((s) => GFX[s.quality].aa && !s.touch)
  const full = useStore((s) => s.droneHd)
  const [least, setLeast] = useState(0)
  useEffect(() => {
    const el = surface.current
    if (!recording || !el) return setLeast(0)
    const fit = () => { if (el.clientWidth && el.clientHeight) setLeast(filmRatio(el.clientWidth, el.clientHeight, full) * (full && strong ? FINER : 1)) }
    fit()
    const seen = new ResizeObserver(fit)
    seen.observe(el)
    return () => seen.disconnect()
  }, [recording, full, strong])
  useControls(surface)
  return (
    <div className="world">
      <div ref={surface} className="gl-layer">
        <Canvas
          flat
          dpr={Math.max(dpr, least)}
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
        {/* In here, so rice beer blurs and sways the names with the rest */}
        <div ref={crispLayer} className="crisp-names" aria-hidden />
        <div ref={crispBehind} className="crisp-names behind" aria-hidden />
      </div>
    </div>
  )
}
