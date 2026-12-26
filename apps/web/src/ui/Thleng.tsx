import { ITEM_PRICE, THLENG, type ThlengGift, nameOf } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { openStore } from '../lib/jobs.ts'
import { send } from '../lib/net.ts'
import { announce, useStore } from '../lib/store.ts'
import { Icon, ItemIcon } from './Icon.tsx'
import { ThingIcon } from './Inventory.tsx'

const said = (g: ThlengGift) => (g.key ? nameOf(g.key) : `${g.coins} coins`)

/** At the tables by the stage: put your plate down, and open what is on it the day after. */
export function ThlengTable() {
  const { phase, left } = useStore((s) => s.thleng)
  const mine = useStore((s) => s.myThleng)
  const have = useStore((s) => s.owned.includes(THLENG))
  const online = useStore((s) => s.conn === 'online')
  const [asked, setAsked] = useState(false)
  // An answer that got lost on the way can be asked for again
  useEffect(() => {
    if (!asked) return
    const t = setTimeout(() => setAsked(false), 4000)
    return () => clearTimeout(t)
  }, [asked])
  const ask = (what: 'place' | 'open') => { setAsked(true); send({ t: 'thleng', do: what }) }
  const n = left[0] + left[1]
  return (
    <>
      {/* The words are Rin's, for the evening of the 24th */}
      {phase === 'place' && <p lang="lus">Dawr atang thleng lei la, thleng rawn dawh ve rawh le. Naktuk ah enge i dawhthlak i rawn en dawn nia.</p>}
      <ul className="guns">
        <li>
          {mine?.gift?.key ? <ThingIcon k={mine.gift.key} size={52} /> : <ItemIcon item={mine && !mine.gift && phase === 'open' ? 'gift' : THLENG} size={52} />}
          <div>{phase === 'place'
            ? mine ? <><b>Your plate is on the table</b><small>Come back on 25 December, from midnight India time, to see what is on it.</small></>
              : have ? <><b>You have a Thleng</b><small>Put it on the table and come back on 25 December.</small></>
              : <><b>You need a Thleng</b><small>{ITEM_PRICE[THLENG]} coins in the Store, one for each player.</small></>
            : mine?.gift ? <><b>You got {said(mine.gift)}</b><small>Your plate is back in your bag.</small></>
              : mine ? <><b>There is a gift on your plate</b><small>Open it before 25 December ends, India time.</small></>
              : <><b>No plate of yours here</b><small>Plates were put down on 24 December.</small></>}</div>
        </li>
      </ul>
      {phase === 'place' && !mine && (have
        ? <button className="btn primary" disabled={asked || !online} onClick={() => ask('place')}>Place my plate</button>
        : <button className="btn primary" onClick={() => openStore('fun')}><Icon n="bag" size={18} />Get a Thleng from the Store</button>)}
      {phase === 'open' && mine && !mine.gift && <button className="btn primary" disabled={asked || !online} onClick={() => ask('open')}>Open my gift</button>}
      {n > 0 && <p className="hint">{n.toLocaleString('en-IN')} {n === 1 ? 'plate' : 'plates'} on the tables{phase === 'open' ? ' with a gift waiting' : ''}.</p>}
    </>
  )
}

/** Says that a gift is waiting, once a visit, and only after the Christmas card and its coins are out of the way. */
export function ThlengNews() {
  const told = useRef(false)
  const due = useStore((s) => s.thleng.phase === 'open' && !!s.myThleng && !s.myThleng.gift)
  const free = useStore((s) => s.phase === 'play' && !s.loading && s.conn === 'online' && !s.festive && !s.card && !s.reveals.length && !s.modal && !s.touring)
  useEffect(() => {
    if (!due || !free || told.current) return
    const t = setTimeout(() => {
      told.current = true
      announce('There is a gift on your Thleng! Open it at the Dawhthlak Thleng tables by the stage.')
    }, 2500)
    return () => clearTimeout(t)
  }, [due, free])
  return null
}
