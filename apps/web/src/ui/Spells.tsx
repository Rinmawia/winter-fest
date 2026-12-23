import { SPELL, SPELLS, SPELL_IDS, type SpellId } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { inMatch } from '../lib/actions.ts'
import { aim, chooseSpell, isMagician, myPower, spellTargets, spellWait, spotAt, toggleFly, usePower } from '../lib/magic.ts'
import { get, set, useStore } from '../lib/store.ts'
import { Icon, type IconName } from './Icon.tsx'

const ART: Record<SpellId, React.ReactNode> = {
  rock: <><path d="M3 18.5l2.4-8 5-4.5 6.6 1.6 4 6.4-1 4.5z" fill="#7d8694" /><path d="M5.4 10.5l5-4.5 6.6 1.6-3 2.6-4.4-.8z" fill="#f4f9ff" /></>,
  frog: <><ellipse cx="12" cy="14.5" rx="8" ry="5.5" fill="#58b858" /><circle cx="8" cy="8.5" r="2.7" fill="#63c763" /><circle cx="16" cy="8.5" r="2.7" fill="#63c763" /><circle cx="8" cy="8.3" r="1.2" fill="#16181d" /><circle cx="16" cy="8.3" r="1.2" fill="#16181d" /><path d="M8 15.5c2.4 1.7 5.6 1.7 8 0" fill="none" stroke="#2e6e34" strokeWidth="1.3" strokeLinecap="round" /></>,
  rat: <><path d="M4 17c0-4.6 3.4-7 7.4-7 4.4 0 7 2.6 9.6 6.4L18.5 18H6z" fill="#a09aa5" /><circle cx="14.2" cy="8.6" r="2.5" fill="#f3b3bf" /><circle cx="17.2" cy="14" r="1" fill="#16181d" /><circle cx="21" cy="16.4" r="1" fill="#ff9fb0" /><path d="M4.6 17.4C1.5 17 1.6 13.4 3.6 12.4" fill="none" stroke="#e8a5b0" strokeWidth="1.4" strokeLinecap="round" /></>,
  tree: <><path d="M10.7 17h2.6v4.5h-2.6z" fill="#7a5236" /><path d="M12 2.5l5 6.5h-2.6l4 5h-2.7L19 18H5l3.3-4H5.6l4-5H7z" fill="#348a5f" /><path d="M12 2.5l2.7 3.5c-1.8 1-3.6 1-5.4 0z" fill="#eef7ff" /></>,
  lift: <><circle cx="12" cy="5.2" r="2.4" fill="#ffd9b0" /><path d="M12 8v5.5M12 9.5L6.8 7M12 9.5l5.2-2.5M12 13.5l-2.6 3.6M12 13.5l2.6 3.6" stroke="#b9a8ff" strokeWidth="2" strokeLinecap="round" fill="none" /><path d="M4.5 21c4.6 1.6 10.4 1.6 15 0M7 18.6c3 .9 7 .9 10 0" stroke="#6ff5cf" strokeWidth="1.5" strokeLinecap="round" fill="none" /></>,
  bloom: <><path d="M12 13v8.5" stroke="#4fae74" strokeWidth="1.6" fill="none" />{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="12" cy="5.6" rx="2.3" ry="3.3" fill="#ff9ed8" transform={`rotate(${a} 12 9.4)`} />)}<circle cx="12" cy="9.4" r="1.9" fill="#ffcf4d" /></>,
}

/** Redraws a few times a second while something here is counting. */
function useTick(on: boolean) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => tick((n) => n + 1), 200)
    return () => clearInterval(t)
  }, [on])
}

/** The buttons of the skin you wear: Fly and the spells for Lalruanga, the one power for the others. */
export function MagicDock() {
  const free = useStore((s) => !inMatch(s) && !s.phone && !s.editing && !s.spelled[s.myId])
  const magic = useStore(isMagician)
  const power = useStore((s) => !!myPower(s))
  return <>{free && magic ? <Dock /> : free && power ? <PowerDock /> : null}<Hush /></>
}
/** The round button with the wait running round its edge. */
function WaitButton({ every, label, name, hint, icon, on, press }: { every: number; label: string; name?: string; hint: string; icon: IconName; on?: boolean; press: () => void }) {
  const touch = useStore((s) => s.touch)
  useTick(true)
  const wait = spellWait()
  const secs = Math.ceil(wait / 1000)
  return (
    <button className={`${touch ? 'round small' : 'round'} spell-btn`} aria-label={wait > 0 ? `${label}, ready in ${secs} seconds` : label} title={`${hint} (J)`} aria-pressed={on} style={{ '--wait': Math.min(1, wait / every) } as React.CSSProperties} onClick={press}>
      {wait > 0 ? <b>{secs}</b> : <Icon n={icon} size={touch ? 22 : 26} />}{!touch && <kbd>J</kbd>}{name && <span className="power-name">{name}</span>}
    </button>
  )
}
function PowerDock() {
  const w = useStore(myPower)
  const touch = useStore((s) => s.touch)
  const armed = useStore((s) => s.armed)
  if (!w || (touch && armed)) return null
  return <div className={`magic-dock${touch ? ' on-touch' : ''}`}><WaitButton every={w.every} label={w.name} name={w.name} hint={w.hint} icon="wand" press={usePower} /></div>
}
function Dock() {
  const fly = useStore((s) => s.fly)
  const open = useStore((s) => s.spells)
  const wand = useStore((s) => s.wand)
  const touch = useStore((s) => s.touch)
  const armed = useStore((s) => s.armed)
  useTick(open)
  useEffect(() => () => set({ wand: null }), [])
  const wait = spellWait()
  const near = open ? spellTargets().length : 0
  // The weapons take the same edge of a phone's screen
  if (touch && armed) return null
  return (
    <>
      <div className={`magic-dock${touch ? ' on-touch' : ''}`}>
        {open && !wand && (
          <div className="spells panel" role="toolbar" aria-label="Spells">
            <p>{wait > 0 ? `Your magic is back in ${Math.ceil(wait / 1000)} s` : near ? `Pick a spell, then ${touch ? 'tap' : 'click'} a player. ${near} in reach` : 'Nobody in reach. Bloom works anywhere.'}</p>
            <div>
              {SPELL_IDS.map((id, i) => (
                <button key={id} disabled={wait > 0 || (id !== 'bloom' && !near)} onClick={() => chooseSpell(id)}>
                  {!touch && <kbd>{i + 1}</kbd>}<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">{ART[id]}</svg><span>{SPELLS[id]}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <button className={`${touch ? 'round small' : 'round'} fly-btn`} aria-label={fly ? 'Land' : 'Fly'} title={fly ? 'Land (Y)' : 'Fly (Y)'} aria-pressed={fly} onClick={toggleFly}><Icon n="wing" size={touch ? 22 : 26} />{!touch && <kbd>Y</kbd>}</button>
        <WaitButton every={SPELL.every} label="Spells" hint="Spells" icon="wand" on={open} press={() => set({ spells: !open, wand: null })} />
      </div>
      {wand && <Wand as={wand} touch={touch} />}
    </>
  )
}

/** With a spell in hand: what to do at the top, and on a computer a sight round the mouse that closes on whoever is under it. */
function Wand({ as, touch }: { as: SpellId; touch: boolean }) {
  const sight = useRef<HTMLDivElement>(null)
  const [who, setWho] = useState<string | null>(null)
  const [none, setNone] = useState(false)
  useEffect(() => {
    const at = { x: innerWidth / 2, y: innerHeight / 2, on: false }
    const move = (e: PointerEvent) => { if (e.pointerType === 'mouse') { at.x = e.clientX; at.y = e.clientY; at.on = (e.target as Element | null)?.tagName === 'CANVAS' || !(e.target as Element | null)?.closest?.('button, input, .panel') } }
    addEventListener('pointermove', move)
    let raf = 0
    const step = () => {
      raf = requestAnimationFrame(step)
      setNone(aim.spots.length === 0)
      if (touch || !sight.current) return
      const id = at.on ? spotAt(at.x, at.y, 22) : null
      aim.over = id
      setWho(id)
      const t = id && aim.spots.find((q) => q.id === id)
      const el = sight.current.style
      const zoom = Number(getComputedStyle(sight.current).zoom) || 1
      // It jumps onto the player and takes their size, or just follows the mouse
      const r = t ? Math.max(26, Math.min(150, t.r * 1.15)) : 24
      el.width = el.height = `${(r * 2) / zoom}px`
      el.translate = `${((t ? t.x : at.x) - r) / zoom}px ${((t ? t.y : at.y) - r) / zoom}px`
      el.opacity = at.on ? '1' : '0'
    }
    raf = requestAnimationFrame(step)
    document.body.classList.add('wand-out')
    return () => { removeEventListener('pointermove', move); cancelAnimationFrame(raf); document.body.classList.remove('wand-out'); aim.over = null }
  }, [touch])
  const name = who && get().players[who]?.name
  return (
    <>
      {!touch && <div ref={sight} className="wand-sight" data-on={!!who} aria-hidden="true"><i /><i /><i /><i /><svg width="26" height="26" viewBox="0 0 24 24">{ART[as]}</svg>{name && <b>{name}</b>}</div>}
      <div className="wand-tip" role="status">
        <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">{ART[as]}</svg>
        <span><b>{SPELLS[as]}</b><small>{none ? 'Nobody in view. Look round or step nearer.' : `${touch ? 'Tap' : 'Click'} a player with a ring`}</small></span>
        <button className="btn" onClick={() => set({ wand: null })}>Cancel{!touch && <kbd>Esc</kbd>}</button>
      </div>
    </>
  )
}

/** The view while Khuavang's silence is round you. */
function Hush() {
  const on = useStore((s) => s.inHush)
  return on ? <div className="hush" role="status"><p><b>Khuavang kal lai</b><small>Khuavang is walking among you. Whoever speaks first gets its mark.</small></p></div> : null
}

const NOW: Record<Exclude<SpellId, 'bloom'>, [string, string]> = {
  lift: ['up in the air', 'Enjoy the view until it wears off.'],
  rock: ['a rock', 'You can only sit there and look solid.'],
  frog: ['a frog', 'Hop about until it wears off.'],
  rat: ['a rat', 'Scurry about until it wears off.'],
  tree: ['a tree', 'You can only stand there and look green.'],
}
/** What you have been turned into, and for how much longer. */
export function Spelled() {
  const as = useStore((s) => s.spelled[s.myId])
  useTick(!!as)
  if (!as || as === 'bloom') return null
  const left = Math.max(1, Math.ceil((get().spelledUntil - performance.now()) / 1000))
  return <div className="spelled" role="status"><svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true">{ART[as]}</svg><span><b>You are {NOW[as][0]} for {left} s</b><small>{NOW[as][1]}</small></span></div>
}
