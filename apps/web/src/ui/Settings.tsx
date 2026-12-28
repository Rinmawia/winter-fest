import { STATUS_MAX } from '@winter-fest/shared'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { setMaster, setStageVolume } from '../lib/audio.ts'
import { loadLocal, saveLocal } from '../lib/cookies.ts'
import { autoLevel } from '../lib/crash.ts'
import { block, tagOf } from '../lib/dm.ts'
import { GFX, LEVELS, canReal, type Level } from '../lib/gfx.ts'
import { send } from '../lib/net.ts'
import { type Check, checkSpeaker, testSound } from '../lib/speakerCheck.ts'
import { MIRROR_LOOKS, SCENE, type SceneLook, setScene } from '../lib/scene.ts'
import { type SettingsPage, UI_SIZES, type UiSize, get, set, setBare, setPopups, useStore } from '../lib/store.ts'
import { stageSound, turnOnStageSound } from '../scene/MainScreen.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { startTour } from './Tour.tsx'
import { Wellbeing } from './Wellbeing.tsx'

type BarOf = (p: { title: string; back?: () => void }) => ReactNode

const TITLES: Record<SettingsPage, string> = { you: 'You', sound: 'Sound', graphics: 'Graphics', scene: 'Scene', controls: 'Display and controls', alerts: 'Names and alerts', privacy: 'Privacy', wellbeing: 'Wellbeing' }
const open = (settings: SettingsPage | null) => set({ settings })
const sizeName = (v: UiSize) => (v === 'xsmall' ? 'Extra small' : v[0].toUpperCase() + v.slice(1))

/** A short list first, so a setting is found by what it is about. Each line opens a page of its own. */
export function SettingsApp({ Bar }: { Bar: BarOf }) {
  const page = useStore((s) => s.settings)
  const Page = page && { you: You, sound: Sound, graphics: Graphics, scene: SceneLooks, controls: Controls, alerts: Alerts, privacy: Privacy, wellbeing: Wellbeing }[page]
  if (!Page) return <><Bar title="Settings" /><List /></>
  return <><Bar title={TITLES[page]} back={() => open(null)} /><div className="settings" key={page}><Page /></div></>
}

function Line({ n, name, now, onClick }: { n: IconName; name: string; now?: string; onClick: () => void }) {
  return <button onClick={onClick}><i><Icon n={n} size={19} /></i><span><b>{name}</b>{now && <small>{now}</small>}</span><Icon n="back" size={16} /></button>
}
function List() {
  const name = useStore((s) => s.players[s.myId]?.name ?? s.draft.name)
  const status = useStore((s) => s.players[s.myId]?.status)
  const volume = useStore((s) => s.volume)
  const level = useStore((s) => s.level)
  const quality = useStore((s) => s.quality)
  const scene = useStore((s) => s.scene)
  const ui = useStore((s) => s.ui)
  const popups = useStore((s) => s.popups)
  const touch = useStore((s) => s.touch)
  const login = useStore((s) => s.login)
  const moments = useStore((s) => s.moments)
  const changed = (Object.keys(SCENE) as (keyof SceneLook)[]).some((k) => scene[k] !== SCENE[k])
  return (
    <div className="settings lines">
      <div><Line n="user" name={name || 'You'} now={status || 'Status line and avatar'} onClick={() => open('you')} /></div>
      <div>
        <Line n="bolt" name="Graphics" now={level === 'auto' ? `Auto, ${GFX[quality].name}` : GFX[level].name} onClick={() => open('graphics')} />
        <Line n="moon" name="Scene" now={changed ? 'Your own look' : 'Snow, light and effects'} onClick={() => open('scene')} />
        <Line n="music" name="Sound" now={volume ? `Volume ${volume}%` : 'Off'} onClick={() => open('sound')} />
      </div>
      <div>
        <Line n={touch ? 'text' : 'mouse'} name={TITLES.controls} now={`${sizeName(ui)} buttons and text`} onClick={() => open('controls')} />
        <Line n="bell" name={TITLES.alerts} now={popups ? 'Pop-ups on' : 'Pop-ups off'} onClick={() => open('alerts')} />
        <Line n="shield" name={TITLES.privacy} now={moments ? 'In daily moments' : 'Not in daily moments'} onClick={() => open('privacy')} />
        <Line n="clock" name={TITLES.wellbeing} now="Screen time and app usage" onClick={() => open('wellbeing')} />
      </div>
      <div>
        <Line n="lock" name={login ? 'Your account' : 'Create ID or sign in'} onClick={() => set({ modal: { k: 'account' }, phone: null })} />
        <Line n="eye" name="Show the tour again" onClick={() => { set({ phone: null }); setBare(false); startTour() }} />
        {/* Only on a device that has signed in to Admin once (the /admin page sets this) */}
        {loadLocal('admin', false) && <Line n="shield" name="Admin" onClick={() => set({ phone: 'admin' })} />}
      </div>
    </div>
  )
}

function Pick<T extends string>({ label, all, now, pick, name, tour }: { label: string; all: readonly T[]; now: T; pick: (v: T) => void; name: (v: T) => string; tour?: string }) {
  return <><span className="label">{label}</span><div className="seg" data-tour={tour}>{all.map((v) => <button key={v} aria-pressed={v === now} onClick={() => pick(v)}>{name(v)}</button>)}</div></>
}
function Slide({ name, now, max = 100, min = 0, step = 5, to }: { name: string; now: number; min?: number; max?: number; step?: number; to: (v: number) => void }) {
  return <label className="field slide"><span>{name}<b>{now ? `${now}%` : 'Off'}</b></span><input type="range" min={min} max={max} step={step} value={now} onChange={(e) => to(Number(e.target.value))} /></label>
}
function Switch({ name, about, on, to }: { name: string; about?: string; on: boolean; to: (on: boolean) => void }) {
  return <label className="toggle"><span><b>{name}</b>{about && <small>{about}</small>}</span><input type="checkbox" checked={on} onChange={(e) => to(e.target.checked)} /></label>
}

function You() {
  const mine = useStore((s) => s.players[s.myId]?.status ?? '')
  // What is typed and not kept yet. Without it the field follows the server, which may still be on its way
  const [typed, setTyped] = useState<string | null>(null)
  useEffect(() => setTyped(null), [mine])
  const keep = useRef(() => {})
  keep.current = () => { const v = typed?.trim(); if (v !== undefined && v !== mine) send({ t: 'status', text: v }) }
  // Closing the phone while still in the field keeps it too
  useEffect(() => () => keep.current(), [])
  return (
    <>
      <label className="field"><span>Status line</span>
        <input maxLength={STATUS_MAX} value={typed ?? mine} placeholder="Shown under your name tag" onChange={(e) => setTyped(e.target.value)} onBlur={() => keep.current()} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
        <small className="hint">It stays until you change it.</small>
      </label>
      <button className="btn" onClick={() => set({ editing: true, phone: null })}><Icon n="hanger" size={18} />Edit avatar</button>
    </>
  )
}

function Graphics() {
  const level = useStore((s) => s.level)
  const quality = useStore((s) => s.quality)
  return (
    <>
      <Pick label="Level" tour="graphics" all={['auto', ...LEVELS.filter((q) => q !== 'ultra' || quality === 'ultra' || canReal())] as Level[]} now={level} pick={(v) => { set({ level: v, quality: v === 'auto' ? autoLevel() : v }); saveLocal('level', v) }} name={(v) => (v === 'auto' ? 'Auto' : GFX[v].name)} />
      <p className="hint">{level === 'auto' ? `Picked for this device: ${GFX[quality].name}. It steps down by itself if the picture gets choppy.` : level === 'ultra' ? 'Moon shadows, light rays in the air, a soft glow and film colors. For very strong computers and phones: it uses more battery and makes the device warm.' : level === 'super' ? 'Everything on. For strong computers and phones.' : level === 'low' ? 'For older phones. Simple shapes and lighting, no haze, smaller pictures on signs, and fewer people in full detail.' : 'Auto picks this for you.'}</p>
      <button className="btn" onClick={() => open('scene')}><Icon n="moon" size={18} />Snow, light and effects</button>
    </>
  )
}

function SceneLooks() {
  const scene = useStore((s) => s.scene)
  const gfx = useStore((s) => GFX[s.quality])
  const slide = (k: 'light' | 'snow' | 'shadows' | 'rays' | 'corners' | 'glow' | 'film' | 'reflect' | 'bumps' | 'creep', name: string, max = 100, min = 0) => <Slide name={name} now={scene[k]} max={max} min={min} to={(v) => setScene({ [k]: v })} />
  const flip = (k: 'beams' | 'lasers' | 'smoke', name: string) => <Switch name={name} on={scene[k]} to={(on) => setScene({ [k]: on })} />
  return (
    <>
      {slide('light', 'Moonlight', 150, 50)}
      {slide('snow', 'Falling snow')}
      {flip('beams', 'Light beams')}
      {gfx.lasers && flip('lasers', 'Stage lasers')}
      {!gfx.lite && flip('smoke', 'Stage smoke')}
      {gfx.real ? (
        <>
          <h3>Realistic</h3>
          {slide('shadows', 'Shadows')}
          {slide('reflect', 'Reflections')}
          {scene.reflect > 0 && <Pick label="Reflection quality" all={MIRROR_LOOKS} now={scene.mirrors} pick={(v) => setScene({ mirrors: v })} name={(v) => v[0].toUpperCase() + v.slice(1)} />}
          {scene.reflect > 0 && <p className="hint">{{ low: 'Softer, and only shows what is on your screen.', medium: 'Sharp, and only shows what is on your screen.', high: 'Water also mirrors the sky and trees above your screen.', best: 'The sharpest. Heavy, for very strong graphics cards.' }[scene.mirrors]}</p>}
          {slide('bumps', 'Bumpy ground')}
          {slide('creep', 'Light through skin and leaves')}
          {slide('rays', 'Light rays in the air', 200)}
          {slide('glow', 'Glow around lights', 200)}
          {slide('corners', 'Darker corners')}
          {slide('film', 'Film colors')}
        </>
      ) : canReal() && <p className="hint">With Realistic graphics you can also change shadows, light rays, glow and colors here.</p>}
      <button className="btn" onClick={() => setScene(SCENE)}>Reset the scene</button>
      <p className="hint">Only you see these changes. They are kept in this browser.</p>
    </>
  )
}

function Sound() {
  const volume = useStore((s) => s.volume)
  const stageVolume = useStore((s) => s.stageVolume)
  return (
    <>
      <Slide name="Volume" now={volume} step={1} to={(v) => { set({ volume: v }); setMaster(v); saveLocal('volume', v) }} />
      <Slide name="Stage sound" now={stageVolume} step={1} to={(v) => { set({ stageVolume: v }); setStageVolume(v); saveLocal('stageVolume', v) }} />
      <StageSoundButton />
      <SpeakerCheck />
    </>
  )
}
/** For players who do not hear a Bluetooth speaker: finds what is in the way and offers to put it right. It looks again every second, so a fix shows at once. */
function SpeakerCheck() {
  const [found, setFound] = useState<Check[] | null>(null)
  const on = found !== null
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => setFound(checkSpeaker()), 1000)
    return () => clearInterval(t)
  }, [on])
  const last = found?.at(-1)
  return (
    <>
      <h3>Bluetooth speaker</h3>
      {!found ? <>
        <p className="hint">Can't hear a speaker or projector? This finds out why.</p>
        <button className="btn" onClick={() => setFound(checkSpeaker())}><Icon n="check" size={18} />Check speaker sound</button>
      </> : <>
        <ul className="sound-check" role="status">
          {found.map((c) => <li key={c.name} data-how={c.how}><Icon n={c.how === 'ok' ? 'check' : c.how === 'bad' ? 'close' : 'clock'} size={18} /><span><b>{c.name}</b><small>{c.say}</small></span>
            {c.fix && <button className="btn primary" onClick={() => { c.fix!.run(); setFound(checkSpeaker()) }}>{c.fix.label}</button>}
          </li>)}
        </ul>
        {last?.how === 'ok' && <>
          <p className="hint">Everything is right in the game. If you still hear nothing, play the test sound. When that is silent too, turn up your device, switch off silent mode, and check that this browser tab is not muted and which headphones or speaker your device is connected to.</p>
          <button className="btn" onClick={testSound}><Icon n="music" size={18} />Play a test sound</button>
        </>}
      </>}
    </>
  )
}
/**
 * For players whose browser still holds the stage sound back. The tap itself turns the sound on, as
 * browsers only allow sound from a tap, and the line under it says how the sound is doing.
 */
function StageSoundButton() {
  const [state, setState] = useState(stageSound)
  useEffect(() => {
    const t = setInterval(() => setState(stageSound()), 1000)
    return () => clearInterval(t)
  }, [])
  const turnOn = () => {
    // A slider at 0 would make the button look broken, so bring it back up too
    if (get().volume === 0) { set({ volume: 80 }); setMaster(80); saveLocal('volume', 80) }
    if (get().stageVolume === 0) { set({ stageVolume: 80 }); setStageVolume(80); saveLocal('stageVolume', 80) }
    turnOnStageSound()
    setTimeout(() => setState(stageSound()), 600)
  }
  return (
    <>
      <button className={state === 'on' ? 'btn' : 'btn primary'} data-sound onClick={turnOn}><Icon n="music" size={18} />{state === 'on' ? 'Stage sound is on' : 'Turn on stage sound'}</button>
      <p className="hint">{state === 'on' ? 'Walk up to the stage to hear it. Tap again if you still hear nothing.' : state === 'blocked' ? 'Your browser is holding the stage sound back. Tap the button to let it play.' : 'Nothing is playing on the stage screen right now. Tap to start it.'}</p>
    </>
  )
}

function Controls() {
  const ui = useStore((s) => s.ui)
  const mouseSpeed = useStore((s) => s.mouseSpeed)
  const touch = useStore((s) => s.touch)
  return (
    <>
      <Pick label="Size of buttons and text" all={Object.keys(UI_SIZES) as UiSize[]} now={ui} pick={(v) => { set({ ui: v }); saveLocal('ui2', v) }} name={sizeName} />
      {!touch && <Slide name="Mouse sensitivity" now={mouseSpeed} min={20} max={300} step={10} to={(v) => { set({ mouseSpeed: v }); saveLocal('mouseSpeed', v) }} />}
    </>
  )
}

function Alerts() {
  const names = useStore((s) => s.names)
  const colorContacts = useStore((s) => s.colorContacts)
  const popups = useStore((s) => s.popups)
  return (
    <>
      <Switch name="Show names over heads" about="Your own too. In Gel Blaster War the others' names stay on, in team colors." on={names} to={(on) => { set({ names: on }); saveLocal('names', on) }} />
      <Switch name="Color names for contacts" about="People you saved get a colorful name. Everyone else stays white." on={colorContacts} to={(on) => { set({ colorContacts: on }); saveLocal('colorContacts', on) }} />
      <Switch name="Pop-up notifications" about="Announcement banners and alerts like new snaps, hearts and messages. Off, announcements still show in chat." on={popups} to={setPopups} />
    </>
  )
}

function Privacy() {
  const moments = useStore((s) => s.moments)
  const blocked = useStore((s) => s.blocked)
  const players = useStore((s) => s.players)
  return (
    <>
      <Switch name="Show me in daily moments" about="The fest films short clips of what goes on and shares the best ones online, with names over heads." on={moments} to={(on) => send({ t: 'moments', on })} />
      <p className="hint">{moments ? 'Turn this off and you are left out of new clips, and taken out of the ones we still have. Reels that are already finished stay as they are.' : 'You are left out of all new clips. Friends next to you can still be in them, without you.'}</p>
      {blocked.length > 0 && <><span className="label">Blocked players</span><div className="chips">{blocked.map((id) => <button key={id} onClick={() => { const p = players[id]; if (p) block(tagOf(p), false, p.name); else set({ blocked: blocked.filter((b) => b !== id) }) }}>Unblock {players[id]?.name ?? 'player'}</button>)}</div></>}
    </>
  )
}
