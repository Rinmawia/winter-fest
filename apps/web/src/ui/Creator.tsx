import { Canvas, useFrame } from '@react-three/fiber'
import { ACCESSORIES, type Accessory, type AvatarLook, CLOTH_COLORS, DEFAULT_LOOK, HAIRS, HAIR_COLORS, HEADWEAR, NAME_MAX, OUTFITS, SKINS, cleanText, randomLook } from '@winter-fest/shared'
import { useMemo, useRef, useState } from 'react'
import type * as THREE from 'three'
import { startAudio } from '../lib/audio.ts'
import { loadCharacter, saveCharacter } from '../lib/cookies.ts'
import { connect, send } from '../lib/net.ts'
import { newPose } from '../lib/runtime.ts'
import { get, set } from '../lib/store.ts'
import { Avatar } from '../scene/Avatar.tsx'
import { Box, Cone, Cyl } from '../scene/prims.tsx'
import { Icon } from './Icon.tsx'
import { PolicyLinks } from './Coins.tsx'

const LABEL: Record<string, string> = {
  none: 'None', short: 'Short', spiky: 'Spiky', bob: 'Bob', long: 'Long', bun: 'Bun', afro: 'Afro', tee: 'Tee', hoodie: 'Hoodie', puffer: 'Puffer', santa: 'Santa', dress: 'Dress', suit: 'Suit',
  santaHat: 'Santa hat', beanie: 'Beanie', antlers: 'Antlers', headphones: 'Headphones', glasses: 'Glasses', scarf: 'Scarf', backpack: 'Backpack', wings: 'Wings',
}

export function Creator() {
  const saved = useMemo(() => get().me ?? loadCharacter(), [])
  const editing = get().me !== null
  const [name, setName] = useState(saved?.name ?? '')
  const [look, setLook] = useState<AvatarLook>(saved?.look ?? DEFAULT_LOOK)
  const [missing, setMissing] = useState(false)
  const put = (v: Partial<AvatarLook>) => setLook((l) => ({ ...l, ...v }))
  const toggle = (a: Accessory) =>
    put({ accessories: look.accessories.includes(a) ? look.accessories.filter((x) => x !== a) : [...look.accessories.filter((x) => !(HEADWEAR.includes(a) && HEADWEAR.includes(x))), a] })

  const enter = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = cleanText(name, NAME_MAX)
    if (!clean) {
      setMissing(true)
      document.getElementById('avatar-name')?.focus()
      return
    }
    const me = { name: clean, look }
    saveCharacter(me)
    // This tap is the user gesture that lets audio start
    startAudio()
    set({ me, phase: 'play', ...(get().wants && { phone: get().wants, wants: null }) })
    if (editing) send({ t: 'look', name: clean, look })
    else connect()
  }

  return (
    <form className="creator" onSubmit={enter}>
      <div className="creator-stage"><Preview look={look} /></div>
      <div className="creator-panel">
        <header>
          <h1>Winter Fest</h1>
          <p>{editing ? 'Change your look, then head back in.' : saved ? `Welcome back, ${saved.name}. Your avatar is how you left it.` : 'Tonight, live. Make your avatar and come in.'}</p>
          {get().wants && <p className="note">Go in and your phone opens {get().wants === 'admin' ? 'Admin' : 'My shop'}.</p>}
        </header>
        <div className="creator-scroll">
          <label className="field">
            <span>Your name</span>
            <input id="avatar-name" value={name} maxLength={NAME_MAX} autoComplete="nickname" placeholder="Shown above your head" aria-invalid={missing}
              onChange={(e) => { setName(e.target.value); setMissing(false) }} />
            {missing && <em>Pick a name to go in.</em>}
          </label>
          <Swatches label="Skin" list={SKINS} value={look.skin} onPick={(skin) => put({ skin })} />
          <Chips label="Hair" list={HAIRS} on={(h) => look.hair === h} onPick={(hair) => put({ hair })} />
          {look.hair !== 'none' && <Swatches label="Hair color" list={HAIR_COLORS} value={look.hairColor} onPick={(hairColor) => put({ hairColor })} />}
          <Chips label="Outfit" list={OUTFITS} on={(o) => look.outfit === o} onPick={(outfit) => put({ outfit })} />
          {look.outfit !== 'santa' && <Swatches label={look.outfit === 'suit' ? 'Tie' : look.outfit === 'dress' ? 'Dress' : 'Top'} list={CLOTH_COLORS} value={look.top} onPick={(top) => put({ top })} />}
          {!['santa', 'suit', 'dress'].includes(look.outfit) && <Swatches label="Bottoms" list={CLOTH_COLORS} value={look.bottom} onPick={(bottom) => put({ bottom })} />}
          <Chips label="Accessories" list={ACCESSORIES} on={(a) => look.accessories.includes(a)} onPick={toggle} />
        </div>
        <footer>
          <button type="button" className="btn" onClick={() => setLook(randomLook())}><Icon n="dice" />Surprise me</button>
          <button type="submit" className="btn primary grow">{editing ? 'Save avatar' : 'Enter the fest'}</button>
        </footer>
        <PolicyLinks />
      </div>
    </form>
  )
}

function Swatches({ label, list, value, onPick }: { label: string; list: readonly string[]; value: string; onPick: (c: string) => void }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="swatches">
        {list.map((c, i) => <button key={c} type="button" style={{ background: c }} aria-label={`${label} ${i + 1}`} aria-pressed={c === value} onClick={() => onPick(c)} />)}
      </div>
    </fieldset>
  )
}
function Chips<T extends string>({ label, list, on, onPick }: { label: string; list: readonly T[]; on: (v: T) => boolean; onPick: (v: T) => void }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="chips">{list.map((v) => <button key={v} type="button" aria-pressed={on(v)} onClick={() => onPick(v)}>{LABEL[v]}</button>)}</div>
    </fieldset>
  )
}

function Preview({ look }: { look: AvatarLook }) {
  return (
    <Canvas flat dpr={[1, 2]} camera={{ position: [0, 1.5, 4.4], fov: 34 }} onCreated={({ camera }) => camera.lookAt(0, 1, 0)}>
      <color attach="background" args={['#12283f']} />
      <hemisphereLight args={['#cfe2ff', '#31415c', 2.1]} />
      <directionalLight position={[3, 5, 5]} intensity={1.6} color="#ffe3bd" />
      <Turntable look={look} />
      <Cyl s={[2.2, 0.3, 2.2]} at={[0, -0.15, 0]} c="#eef4f7" />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.3}><circleGeometry args={[30, 32]} /><meshBasicMaterial color="#1b3a58" /></mesh>
      {[[-3.4, -5, 4], [3.6, -6, 5], [-6, -9, 6], [6.6, -10, 6.5], [0.6, -12, 5.5]].map(([x, z, h]) => (
        <group key={x} position={[x, -0.3, z]}>
          <Cone s={[h * 0.6, h * 0.7, h * 0.6]} at={[0, h * 0.4, 0]} c="#1f6b50" />
          <Cone s={[h * 0.42, h * 0.55, h * 0.42]} at={[0, h * 0.72, 0]} c="#2a8465" />
          <Box s={[0.2, 0.2, 0.2]} at={[0, h * 1.01, 0]} c="#ffd166" glow={1} />
        </group>
      ))}
    </Canvas>
  )
}
function Turntable({ look }: { look: AvatarLook }) {
  const ref = useRef<THREE.Group>(null!)
  const pose = useMemo(() => newPose(), [])
  const drag = useRef({ on: false, yaw: 0.35 })
  useFrame(({ clock }) => {
    if (!drag.current.on) drag.current.yaw += Math.sin(clock.elapsedTime * 0.5) * 0.003
    ref.current.rotation.y = drag.current.yaw
  })
  return (
    <group
      ref={ref}
      onPointerDown={(e) => { drag.current.on = true; (e.target as Element).setPointerCapture(e.pointerId) }}
      onPointerUp={() => { drag.current.on = false }}
      onPointerMove={(e) => { if (drag.current.on) drag.current.yaw += e.nativeEvent.movementX * 0.012 }}
    >
      <Avatar look={look} pose={pose} hold={null} />
    </group>
  )
}
