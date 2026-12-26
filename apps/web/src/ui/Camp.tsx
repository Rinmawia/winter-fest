import { CAMP, type Camp, TENTS, burning, roastOf, roasted, roomFor } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { freeBeds, isMine, light, sleepIn } from '../lib/camp.ts'
import { orderIn } from '../lib/jobs.ts'
import { send } from '../lib/net.ts'
import { serverNow } from '../lib/runtime.ts'
import { set, useStore } from '../lib/store.ts'
import { Icon, ItemIcon } from './Icon.tsx'

function useTick() {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t) }, [])
}
const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const wood = (n: number) => `${n} ${n === 1 ? 'stick' : 'sticks'}`
const toStore = () => orderIn('camping')
const act = (c: Camp, what: 'pack' | 'shut' | 'open' | 'out' | 'stack' | 'unstack' | 'cook' | 'serve') => { send({ t: 'camp', id: c.id, do: what }); blip('tap') }
const Bar = ({ k, c, label }: { k: number; c: string; label: string }) => <div className="camp-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(k * 100)}><i style={{ width: `${Math.max(0, Math.min(1, k)) * 100}%`, background: c }} /></div>

const DAY = 24 * 3600_000
const checkBy = (c: Camp) => {
  const at = new Date(c.seen + CAMP.checkMs)
  const days = Math.floor((at.getTime() - at.getTimezoneOffset() * 60_000) / DAY) - Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / DAY)
  return `${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} ${days > 0 ? 'tomorrow' : 'today'}`
}

/** At your own tent: its door and who may come in, the firewood beside it, the bonfire, and packing up. */
export function TentMenu({ id }: { id: number }) {
  useTick()
  const c = useStore((s) => s.camps.find((x) => x.id === id))
  const sticks = useStore((s) => s.stock.sticks)
  const starters = useStore((s) => s.stock.fireStarter)
  if (!c) return null
  const on = burning(c, serverNow())
  const free = freeBeds(c).length
  return (
    <div className="camp">
      <section>
        <header><ItemIcon item={TENTS[c.size].item} size={44} /><div><b>{c.size} sleeper tent</b><small>{c.shut ? 'The tent is closed. Nobody can ask to come in.' : c.size === 1 ? 'The tent is open. Room for you alone.' : `The tent is open. Room for you and ${c.size === 2 ? 'a friend, who asks' : 'three friends, who ask'} you first.`}</small></div></header>
        <div className="camp-row"><button className="btn primary" disabled={!free} onClick={() => sleepIn(c)}>{free ? 'Lie down inside' : 'Every place is taken'}</button><button className="btn" onClick={() => act(c, c.shut ? 'open' : 'shut')}>{c.shut ? 'Open the tent' : 'Close the tent'}</button></div>
        {c.guests.length > 0 && <>
          <p className="hint">You let these people in. They may come back until you change your mind{c.shut ? ', also while it is closed' : ''}.</p>
          <ul className="camp-guests">{c.guests.map((g) => <li key={g.tag}><span>{g.name}</span><button className="btn" aria-label={`Do not let ${g.name} in any more`} onClick={() => { send({ t: 'tentOut', tag: g.tag }); blip('tap') }}>Remove</button></li>)}</ul>
        </>}
      </section>
      <section>
        <header><ItemIcon item="sticks" size={44} /><div><b>Firewood beside your tent</b><small>{wood(c.wood)} of {CAMP.stack}. You carry {sticks} of {CAMP.carry}.</small></div></header>
        <div className="camp-row">
          <button className="btn primary" disabled={!sticks || c.wood >= CAMP.stack} onClick={() => act(c, 'stack')}>{sticks ? `Stack ${wood(Math.min(sticks, CAMP.stack - c.wood))}` : 'Nothing to stack'}</button>
          <button className="btn" disabled={!c.wood || sticks >= CAMP.carry} onClick={() => act(c, 'unstack')}>Take some</button>
        </div>
        <p className="hint">Twigs and branches lie all over the hill. New ones turn up all the time.</p>
      </section>
      <section>
        <header><ItemIcon item="fireStarter" size={44} /><div><b>Bonfire</b><small>{on ? `Burns for another ${clock(c.ends - serverNow())}` : starters ? `You have ${starters} bonfire ${starters === 1 ? 'starter' : 'starters'}.` : 'It takes a bonfire starter. Order one and it is brought up to you.'}</small></div></header>
        <div className="camp-row">{on ? <button className="btn" onClick={() => set({ modal: { k: 'bonfire', id } })}>Open the bonfire</button> : starters ? <button className="btn primary" onClick={() => { light(); set({ modal: { k: 'bonfire', id } }) }}>Light the bonfire</button> : <button className="btn primary" onClick={toStore}>Get a bonfire starter</button>}</div>
      </section>
      <button className="btn danger" onClick={() => act(c, 'pack')}>Pack up the camp</button>
      <p className="hint">The tent, your chairs and lanterns and up to {CAMP.carry} sticks go back into your bag. Come by your tent at least once a day, next time before {checkBy(c)}. Otherwise your whole camp is packed up for you. Leave the fest while you lie in your tent, and you wake up right there.</p>
    </div>
  )
}

/** At a bonfire: how long it still burns, more wood, the chicken over it, and putting it out. */
export function BonfireMenu({ id }: { id: number }) {
  useTick()
  const c = useStore((s) => s.camps.find((x) => x.id === id))
  const stock = useStore((s) => s.stock)
  const tag = useStore((s) => s.players[s.myId]?.tag)
  if (!c) return null
  const now = serverNow()
  const mine = isMine(c)
  const left = c.ends - now
  const on = left > 0
  const pile = mine ? c.wood : 0
  const have = pile + stock.sticks
  const room = roomFor(c, now)
  const feed = (n: number) => { send({ t: 'feed', id, n }); blip('tap') }
  const ms = roasted(c, now)
  const how = roastOf(ms)
  const cook = c.chicken && c.chicken.by === tag
  const cookName = useStore.getState().players[Object.keys(useStore.getState().players).find((k) => useStore.getState().players[k].tag === c.chicken?.by) ?? '']?.name
  return (
    <div className="camp">
      <section>
        <header><ItemIcon item="fireStarter" size={44} /><div><b>{on ? `Burns for another ${clock(left)}` : 'The fire is out'}</b><small>{on ? `Each stick adds ${CAMP.stickMs / 60_000} minute, up to ${CAMP.fireMs / 60_000} minutes.` : mine ? 'Light it again with a bonfire starter.' : `Only ${c.name} can light it again.`}</small></div></header>
        <Bar k={left / CAMP.fireMs} c={left < 60_000 ? '#e5533b' : '#ff9a2a'} label="How long the fire still burns" />
        {on ? <>
          <div className="camp-row">
            <button className="btn primary" disabled={!have || !room} onClick={() => feed(1)}>Add 1 stick</button>
            <button className="btn primary" disabled={have < 2 || room < 2} onClick={() => feed(5)}>Add {Math.max(2, Math.min(5, have, room))}</button>
          </div>
          <p className="hint">{!room ? 'The fire is as big as it gets.' : have ? `${mine ? `${wood(pile)} beside the tent, ` : ''}${stock.sticks} in your bag.` : 'No firewood left. Look for twigs and branches around the hill.'}</p>
        </> : mine && <div className="camp-row">{stock.fireStarter ? <button className="btn primary" onClick={light}>Light the bonfire</button> : <button className="btn primary" onClick={toStore}>Get a bonfire starter</button>}</div>}
      </section>
      <section>
        <header><ItemIcon item={c.chicken && how !== 'raw' ? 'arPumHem' : 'rawChicken'} size={44} /><div>
          <b>{!c.chicken ? 'Nothing over the fire' : how === 'raw' ? (on ? `Roasting, done in ${clock(CAMP.cookMs - ms)}` : 'Half raw, and the fire is out') : how === 'done' ? 'Done! Golden and smoky' : 'Burnt'}</b>
          <small>{!c.chicken ? (stock.rawChicken ? `You have ${stock.rawChicken} raw ${stock.rawChicken === 1 ? 'chicken' : 'chickens'}.` : 'Order a raw chicken and it is brought up to you.') : cook ? (how === 'done' && on ? `Take it off within ${clock(CAMP.cookMs + CAMP.burntMs - ms)}, or it burns.` : how === 'burnt' ? 'Take it off to roast another one.' : 'Your chicken') : `${cookName ?? 'Somebody'}'s chicken`}</small>
        </div></header>
        {c.chicken ? <><Bar k={ms / CAMP.cookMs} c={how === 'raw' ? '#e8a06a' : how === 'done' ? '#2fb58a' : '#4a3a34'} label="How far the chicken is done" />
          {(cook || (mine && how === 'burnt')) && <div className="camp-row"><button className={how === 'raw' ? 'btn' : 'btn primary'} onClick={() => act(c, 'serve')}>{how === 'burnt' ? 'Throw it away' : how === 'done' ? 'Take the chicken' : 'Take it off raw'}</button></div>}</>
          : <div className="camp-row">{stock.rawChicken ? <button className="btn primary" disabled={!on} onClick={() => act(c, 'cook')}>Add chicken</button> : <button className="btn" onClick={toStore}>Get a raw chicken</button>}</div>}
      </section>
      {mine && on && <button className="btn danger" onClick={() => act(c, 'out')}><Icon n="close" size={18} />Put out the fire</button>}
    </div>
  )
}
