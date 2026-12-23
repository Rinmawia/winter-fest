import { SPELL, SPELLS, SPELL_IDS, type SpellId } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { inMatch } from '../lib/actions.ts'
import { castSpell, isMagician, spellTarget, spellWait, toggleFly } from '../lib/magic.ts'
import { get, set, useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'

const ART: Record<SpellId, React.ReactNode> = {
  rock: <><path d="M3 18.5l2.4-8 5-4.5 6.6 1.6 4 6.4-1 4.5z" fill="#7d8694" /><path d="M5.4 10.5l5-4.5 6.6 1.6-3 2.6-4.4-.8z" fill="#f4f9ff" /></>,
  frog: <><ellipse cx="12" cy="14.5" rx="8" ry="5.5" fill="#58b858" /><circle cx="8" cy="8.5" r="2.7" fill="#63c763" /><circle cx="16" cy="8.5" r="2.7" fill="#63c763" /><circle cx="8" cy="8.3" r="1.2" fill="#16181d" /><circle cx="16" cy="8.3" r="1.2" fill="#16181d" /><path d="M8 15.5c2.4 1.7 5.6 1.7 8 0" fill="none" stroke="#2e6e34" strokeWidth="1.3" strokeLinecap="round" /></>,
  rat: <><path d="M4 17c0-4.6 3.4-7 7.4-7 4.4 0 7 2.6 9.6 6.4L18.5 18H6z" fill="#a09aa5" /><circle cx="14.2" cy="8.6" r="2.5" fill="#f3b3bf" /><circle cx="17.2" cy="14" r="1" fill="#16181d" /><circle cx="21" cy="16.4" r="1" fill="#ff9fb0" /><path d="M4.6 17.4C1.5 17 1.6 13.4 3.6 12.4" fill="none" stroke="#e8a5b0" strokeWidth="1.4" strokeLinecap="round" /></>,
  tree: <><path d="M10.7 17h2.6v4.5h-2.6z" fill="#7a5236" /><path d="M12 2.5l5 6.5h-2.6l4 5h-2.7L19 18H5l3.3-4H5.6l4-5H7z" fill="#348a5f" /><path d="M12 2.5l2.7 3.5c-1.8 1-3.6 1-5.4 0z" fill="#eef7ff" /></>,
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

/** Lalruanga's buttons, while the skin is on: Fly, and the spells with who they would hit. */
export function MagicDock() {
  const on = useStore((s) => isMagician(s) && !inMatch(s) && !s.phone && !s.editing && !s.spelled[s.myId])
  return on ? <Dock /> : null
}
function Dock() {
  const fly = useStore((s) => s.fly)
  const open = useStore((s) => s.spells)
  const touch = useStore((s) => s.touch)
  const armed = useStore((s) => s.armed)
  useTick(true)
  const wait = spellWait()
  const secs = Math.ceil(wait / 1000)
  const near = open ? spellTarget() : null
  const name = near && get().players[near.id]?.name
  const size = touch ? 'round small' : 'round'
  // The weapons take the same edge of a phone's screen
  if (touch && armed) return null
  return (
    <div className={`magic-dock${touch ? ' on-touch' : ''}`}>
      {open && (
        <div className="spells panel" role="toolbar" aria-label="Spells">
          <p>{wait > 0 ? `Your magic is back in ${secs} s` : name ? <>Aimed at <b>{name}</b></> : 'Nobody in reach. Bloom works anywhere.'}</p>
          <div>
            {SPELL_IDS.map((id, i) => (
              <button key={id} disabled={wait > 0 || (id !== 'bloom' && !near)} onClick={() => castSpell(id)}>
                {!touch && <kbd>{i + 1}</kbd>}<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">{ART[id]}</svg><span>{SPELLS[id]}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <button className={`${size} fly-btn`} aria-label={fly ? 'Land' : 'Fly'} title={fly ? 'Land (Y)' : 'Fly (Y)'} aria-pressed={fly} onClick={toggleFly}><Icon n="wing" size={touch ? 22 : 26} />{!touch && <kbd>Y</kbd>}</button>
      <button className={`${size} spell-btn`} aria-label={wait > 0 ? `Spells, ready in ${secs} seconds` : 'Spells'} title="Spells (J)" aria-pressed={open} style={{ '--wait': wait / SPELL.every } as React.CSSProperties} onClick={() => set({ spells: !open })}>
        {wait > 0 ? <b>{secs}</b> : <Icon n="wand" size={touch ? 22 : 26} />}{!touch && <kbd>J</kbd>}
      </button>
    </div>
  )
}

const NOW: Record<Exclude<SpellId, 'bloom'>, [string, string]> = {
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
