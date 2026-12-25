import { RUAI_ALL, RUAI_FROM, RUAI_MENU } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { send } from '../lib/net.ts'
import { askedPlate } from '../lib/ruai.ts'
import { announce, useStore } from '../lib/store.ts'
import { Icon, foodIcon } from './Icon.tsx'

const FROM = `${RUAI_FROM - 12} PM`

/** At a food and plate counter: pick what goes on your plate. Everything is on it to start with. */
export function RuaiCounter() {
  const open = useStore((s) => s.ruai === 'open')
  const online = useStore((s) => s.conn === 'online')
  const [plate, setPlate] = useState(RUAI_ALL)
  const [asked, setAsked] = useState(false)
  // An answer that got lost on the way can be asked for again
  useEffect(() => {
    if (!asked) return
    const t = setTimeout(() => setAsked(false), 3000)
    return () => clearTimeout(t)
  }, [asked])
  return (
    <>
      <p className="hint">{open ? 'Free for everyone until midnight. Take a plate, pick your dishes and sit down at a table with your friends. Come back for more as often as you like.' : `The counters open at ${FROM} India time and serve until midnight. Here is what is cooking.`}</p>
      <ul className="ruai-menu">
        {RUAI_MENU.map((d, i) => {
          const on = (plate & (1 << i)) !== 0
          return <li key={d.name}><button aria-pressed={open ? on : undefined} disabled={!open} onClick={() => { setPlate(plate ^ (1 << i)); blip('tap') }}>
            <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true">{foodIcon(d)}</svg>
            <b lang="lus">{d.name}</b><small>{d.hint}</small>
            {open && on && <i><Icon n="check" size={14} /></i>}
          </button></li>
        })}
      </ul>
      {open && <div className="ruai-go">
        <button className="btn" onClick={() => setPlate(plate === RUAI_ALL ? 0 : RUAI_ALL)}>{plate === RUAI_ALL ? 'Clear' : 'Everything'}</button>
        <button className="btn primary" disabled={!plate || asked || !online} onClick={() => { setAsked(true); askedPlate(); send({ t: 'ruai', do: 'take', plate }) }}>Fill my plate</button>
      </div>}
    </>
  )
}

/** Tells everyone about the feast once a visit, and again when the counters open. */
export function RuaiNews() {
  const told = useRef<string | null>(null)
  const ruai = useStore((s) => s.ruai)
  const free = useStore((s) => s.phase === 'play' && !s.loading && s.conn === 'online' && !s.festive && !s.card && !s.reveals.length && !s.modal && !s.touring)
  useEffect(() => {
    if (!ruai || !free || told.current === ruai) return
    const t = setTimeout(() => {
      told.current = ruai
      announce(ruai === 'open' ? 'Krismas Ruai is open! Fill a plate at the counters beside the stage and sit down with friends. It is free, until midnight.' : `Krismas Ruai is today! The tables are ready in the pit, and the food counters open at ${FROM} India time.`)
    }, 2500)
    return () => clearTimeout(t)
  }, [ruai, free])
  return null
}
