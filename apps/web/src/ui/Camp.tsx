import { CAMP, isTable, POTS, isPotGear, potName, FISH, ITEMS, kgText, TENT_DECO, type TentThing, decoFits, type Camp, TENTS, boiled, burning, carryOf, teaReady, roastOf, roasted, roomFor } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { CAMP_LOW, type Near, askIn, askPot, brew, decorate, freeBeds, inside, isMine, light, mayDrink, mayEnter, nearSeat, offFire, pour, pourPot, sleepIn, startMove } from '../lib/camp.ts'
import { useAdminWaiting } from '../lib/biz.ts'
import { leaveSeat } from '../lib/fun.ts'
import { orderIn } from '../lib/jobs.ts'
import { send } from '../lib/net.ts'
import { serverNow } from '../lib/runtime.ts'
import { set, useStore } from '../lib/store.ts'
import { Icon, ItemIcon } from './Icon.tsx'
import { Fish } from './River.tsx'
import { ShelterMenu } from './Shelter.tsx'

function useTick() {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t) }, [])
}
const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600); return `${h ? `${h}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const wood = (n: number) => `${n} ${n === 1 ? 'stick' : 'sticks'}`
const toStore = () => orderIn('camping')
const act = (c: Camp, what: 'pack' | 'shut' | 'open' | 'out' | 'stack' | 'unstack' | 'cook' | 'serve' | 'kettleOff') => { send({ t: 'camp', id: c.id, do: what }); blip('tap') }
const Bar = ({ k, c, label }: { k: number; c: string; label: string }) => <div className="camp-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(k * 100)}><i style={{ width: `${Math.max(0, Math.min(1, k)) * 100}%`, background: c }} /></div>

const DAY = 24 * 3600_000
const checkBy = (c: Camp) => {
  const at = new Date(c.seen + CAMP.checkMs)
  const days = Math.floor((at.getTime() - at.getTimezoneOffset() * 60_000) / DAY) - Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / DAY)
  return `${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} ${days > 0 ? 'tomorrow' : 'today'}`
}

/** While you sit at your camp: the tent, the fire and whatever else of yours stands near, each one tap away. */
export function NearBar() {
  const [near, setNear] = useState(nearSeat)
  useEffect(() => {
    // Polled, as where you are and what you do live outside the store
    const id = (l: Near[]) => l.map((n) => n.key + n.label).join()
    const t = setInterval(() => setNear((was) => { const now = nearSeat(); return id(now) === id(was) ? was : now }), 250)
    return () => clearInterval(t)
  }, [])
  if (!near.length) return null
  return (
    <div className="near-bar" role="group" aria-label="Your camp, from where you sit">
      {near.map((n) => <button key={n.key} className="status" onClick={() => { blip('tap'); n.run() }}><ItemIcon item={n.item} size={24} /><span>{n.label}</span></button>)}
    </div>
  )
}

/** Sleeping bags and decorations: what is in or on the tent, and what you could add. */
function Cosy({ c }: { c: Camp }) {
  const stock = useStore((s) => s.stock)
  const mats = TENTS[c.size].beds.length
  const off = (item: TentThing) => { send({ t: 'campDeco', id: c.id, item, on: false }); blip('tap') }
  const missing = (['sleepingBag', ...TENT_DECO] as const).some((d) => decoFits(c, d) && !stock[d])
  const rows = (['sleepingBag', ...TENT_DECO] as const).filter((d) => stock[d] > 0 || (d === 'sleepingBag' ? c.bags > 0 : c.deco.includes(d)))
  return (
    <section>
      <header><ItemIcon item="sleepingBag" size={44} /><div><b>Make it cosy</b><small>Sleeping bags on {c.bags} of {mats} {mats === 1 ? 'mat' : 'mats'}, {c.deco.length} of {TENT_DECO.length} decorations.</small></div></header>
      {rows.length > 0 && <ul className="camp-guests">{rows.map((d) => {
        const up = d === 'sleepingBag' ? c.bags > 0 : c.deco.includes(d)
        return (
          <li key={d}><span>{ITEMS[d].name}{d === 'sleepingBag' && c.bags > 1 ? ` × ${c.bags}` : ''}</span>
            {stock[d] > 0 && decoFits(c, d) && <button className="btn primary" aria-label={`${ITEMS[d].use}: ${ITEMS[d].name}`} onClick={() => decorate(d)}>{ITEMS[d].use}</button>}
            {up && <button className="btn" aria-label={`Take back: ${ITEMS[d].name}`} onClick={() => off(d)}>Take back</button>}
          </li>
        )
      })}</ul>}
      {missing && <div className="camp-row"><button className="btn" onClick={toStore}>Get decorations and sleeping bags</button></div>}
    </section>
  )
}

/** At your own tent: its door and who may come in, the firewood beside it, the bonfire, and packing up. */
export function TentMenu({ id }: { id: number }) {
  useTick()
  const c = useStore((s) => s.camps.find((x) => x.id === id))
  const sticks = useStore((s) => s.stock.sticks)
  const starters = useStore((s) => s.stock.fireStarter)
  const carry = useStore((s) => carryOf(s.owned))
  const admin = useAdminWaiting((s) => !!s)
  const [sure, setSure] = useState(false)
  if (!c) return null
  if (c.shelter) return <ShelterMenu c={c} />
  if (!isMine(c)) {
    const free = freeBeds(c).length
    const enter = mayEnter(c)
    return (
      <div className="camp">
        <section>
          <header><ItemIcon item={TENTS[c.size].item} size={44} /><div><b>{c.name}'s {c.size} sleeper tent</b><small>{c.shut ? 'The tent is closed.' : 'The tent is open.'} {wood(c.wood)} beside it.</small></div></header>
          <div className="camp-row">
            {!enter ? <button className="btn" onClick={() => { askIn(c); set({ modal: null }) }}>{c.shut ? 'Tent is closed' : `Ask ${c.name} to let you in`}</button>
              : <button className="btn primary" disabled={!free} onClick={() => sleepIn(c)}>{free ? 'Lie down inside' : 'Every place is taken'}</button>}
          </div>
        </section>
        {admin && <div className="camp-row"><button className="btn danger" onClick={() => (sure ? act(c, 'pack') : setSure(true))}>{sure ? `Tap again to pack up ${c.name}'s camp` : `Pack up ${c.name}'s camp`}</button></div>}
        {admin && <p className="hint">Admin: packs up the tent and standing gear back into {c.name}'s bag.</p>}
      </div>
    )
  }
  const on = burning(c, serverNow())
  const free = freeBeds(c).length
  return (
    <div className="camp">
      <section>
        <header><ItemIcon item={TENTS[c.size].item} size={44} /><div><b>{c.size} sleeper tent</b><small>{c.shut ? 'The tent is closed. Nobody can ask to come in.' : c.size === 1 ? 'The tent is open. Room for you alone.' : `The tent is open. Room for you and ${c.size === 2 ? 'a friend, who asks' : 'three friends, who ask'} you first.`}</small></div></header>
        <div className="camp-row">{inside(c) ? <button className="btn primary" onClick={() => { leaveSeat(true); set({ modal: null }) }}>Get up</button> : <button className="btn primary" disabled={!free} onClick={() => sleepIn(c)}>{free ? 'Lie down inside' : 'Every place is taken'}</button>}<button className="btn" onClick={() => act(c, c.shut ? 'open' : 'shut')}>{c.shut ? 'Open the tent' : 'Close the tent'}</button></div>
        {c.guests.length > 0 && <>
          <p className="hint">You let these people in. They may come back until you change your mind{c.shut ? ', also while it is closed' : ''}.</p>
          <ul className="camp-guests">{c.guests.map((g) => <li key={g.tag}><span>{g.name}</span><button className="btn" aria-label={`Do not let ${g.name} in any more`} onClick={() => { send({ t: 'tentOut', id: c.id, tag: g.tag }); blip('tap') }}>Remove</button></li>)}</ul>
        </>}
      </section>
      <Cosy c={c} />
      <section>
        <header><ItemIcon item="sticks" size={44} /><div><b>Firewood beside your tent</b><small>{wood(c.wood)} of {CAMP.stack}. You carry {sticks} of {carry}.</small></div></header>
        <div className="camp-row">
          <button className="btn primary" disabled={!sticks || c.wood >= CAMP.stack} onClick={() => act(c, 'stack')}>{sticks ? `Stack ${wood(Math.min(sticks, CAMP.stack - c.wood))}` : 'Nothing to stack'}</button>
          <button className="btn" disabled={!c.wood || sticks >= carry} onClick={() => act(c, 'unstack')}>Take some</button>
        </div>
        <p className="hint">Twigs and branches lie all over the hill. New ones turn up all the time.</p>
      </section>
      <section>
        <header><ItemIcon item="fireStarter" size={44} /><div><b>Bonfire</b><small>{on ? `Burns for another ${clock(c.ends - serverNow())}` : starters ? `You have ${starters} bonfire ${starters === 1 ? 'starter' : 'starters'}.` : 'It takes a bonfire starter. Order one and it is brought up to you.'}</small></div></header>
        <div className="camp-row">{on ? <button className="btn" onClick={() => set({ modal: { k: 'bonfire', id } })}>Open the bonfire</button> : starters ? <button className="btn primary" onClick={() => { light(c); set({ modal: { k: 'bonfire', id } }) }}>Light the bonfire</button> : <button className="btn primary" onClick={toStore}>Get a bonfire starter</button>}</div>
      </section>
      <div className="camp-row"><button className="btn" onClick={() => startMove('tent', c.id)}>Move the tent</button><button className="btn danger" onClick={() => act(c, 'pack')}>Pack up the camp</button></div>
      <p className="hint">Move the tent, and its bonfire and firewood come along. Pack up, and the tent, your chairs, lanterns, coffee table, buckets and pots and up to {carry} sticks go back into your bag. Come by your tent at least every {CAMP.checkMs / 3600_000} hours, next time before {checkBy(c)}. Otherwise your whole camp is packed up for you. Leave the fest while you lie in your tent, and you wake up right there.</p>
    </div>
  )
}

/** At a bonfire: how long it still burns, more wood, the chicken over it, and putting it out. */
export function BonfireMenu({ id }: { id: number }) {
  useTick()
  const c = useStore((s) => s.camps.find((x) => x.id === id))
  const stock = useStore((s) => s.stock)
  const tag = useStore((s) => s.players[s.myId]?.tag)
  const caught = useStore((s) => s.bucket)
  const [pick, setPick] = useState(false)
  if (!c) return null
  const now = serverNow()
  const mine = isMine(c)
  const left = c.ends - now
  const on = left > 0
  const pile = mine ? c.wood : 0
  const have = pile + stock.sticks
  const room = roomFor(c, now)
  const feed = (n: number) => { if (offFire(c)) return; send({ t: 'feed', id, n }); blip('tap') }
  const ms = roasted(c, now)
  const how = roastOf(ms)
  const cook = c.chicken && c.chicken.by === tag
  const fish = c.chicken?.fish
  const what = fish ? 'fish' : 'chicken'
  const cookName = useStore.getState().players[Object.keys(useStore.getState().players).find((k) => useStore.getState().players[k].tag === c.chicken?.by) ?? '']?.name
  return (
    <div className="camp">
      <section>
        <header><ItemIcon item="fireStarter" size={44} /><div><b>{on ? `Burns for another ${clock(left)}` : 'The fire is out'}</b><small>{on ? `Each stick adds ${CAMP.stickMs / 60_000} minutes, up to an hour and a half.` : `${mine ? 'Light' : 'Anybody can light'} it again with a bonfire starter.`}</small></div></header>
        <Bar k={left / CAMP.fireMs} c={left < CAMP_LOW ? '#e5533b' : '#ff9a2a'} label="How long the fire still burns" />
        {on ? <>
          <div className="camp-row">
            <button className="btn primary" disabled={!have || !room} onClick={() => feed(1)}>Add 1 stick</button>
            <button className="btn primary" disabled={have < 2 || room < 2} onClick={() => feed(5)}>Add {Math.max(2, Math.min(5, have, room))}</button>
            {Math.min(have, room) > 5 && <button className="btn primary" onClick={() => feed(Math.min(have, room))}>Add {Math.min(have, room)}</button>}
          </div>
          <p className="hint">{!room ? 'The fire is as big as it gets.' : have ? `${mine ? `${wood(pile)} beside the tent, ` : ''}${stock.sticks} in your bag.` : 'No firewood left. Look for twigs and branches around the hill.'}</p>
        </> : <div className="camp-row">{stock.fireStarter ? <button className="btn primary" onClick={() => light(c)}>Light the bonfire</button> : <button className="btn primary" onClick={toStore}>Get a bonfire starter</button>}</div>}
      </section>
      <section>
        <header><ItemIcon item={fish ? 'roastFish' : c.chicken && how !== 'raw' ? 'arPumHem' : 'rawChicken'} size={44} /><div>
          <b>{!c.chicken ? 'Nothing over the fire' : how === 'raw' ? (on ? `Roasting, done in ${clock(CAMP.cookMs - ms)}` : 'Half raw, and the fire is out') : how === 'done' ? 'Done! Golden and smoky' : 'Burnt'}</b>
          <small>{!c.chicken ? (stock.rawChicken ? `You have ${stock.rawChicken} raw ${stock.rawChicken === 1 ? 'chicken' : 'chickens'}.` : caught.length ? 'Roast a chicken, or a fish from your bucket.' : 'Order a raw chicken and it is brought to you, or roast a fish you caught at the Riverside.') : cook ? (how === 'done' && on ? `Take it off within ${clock(CAMP.cookMs + CAMP.burntMs - ms)}, or it burns.` : how === 'burnt' ? 'Take it off to roast another one.' : fish ? `Your ${FISH[fish.fish].name.toLowerCase()} of ${kgText(fish.kg)}` : 'Your chicken') : `${cookName ?? 'Somebody'}'s ${what}`}</small>
        </div></header>
        {c.chicken ? <><Bar k={ms / CAMP.cookMs} c={how === 'raw' ? '#e8a06a' : how === 'done' ? '#2fb58a' : '#4a3a34'} label={`How far the ${what} is done`} />
          {(cook || (mine && how === 'burnt')) && <div className="camp-row"><button className={how === 'raw' ? 'btn' : 'btn primary'} onClick={() => act(c, 'serve')}>{how === 'burnt' ? 'Throw it away' : how === 'done' ? `Take the ${what}` : 'Take it off raw'}</button></div>}</>
          : <div className="camp-row">{stock.rawChicken ? <button className="btn primary" disabled={!on} onClick={() => act(c, 'cook')}>Add chicken</button> : <button className="btn" onClick={toStore}>Get a raw chicken</button>}
            {caught.length > 0 && <button className={stock.rawChicken ? 'btn' : 'btn primary'} disabled={!on} aria-expanded={pick} onClick={() => setPick(!pick)}>Add a fish</button>}</div>}
        {!c.chicken && on && pick && <ul className="guns fish-list">{caught.map((f) => (
          <li key={f.id}><Fish f={f} /><button className="btn primary" aria-label={`Roast the ${FISH[f.fish].name}`} onClick={() => { send({ t: 'camp', id, do: 'cook', fish: f.id }); setPick(false); blip('tap') }}>Roast</button></li>
        ))}</ul>}
      </section>
      <TeaTime c={c} on={on} now={now} cook={!!c.kettle && c.kettle.by === tag} />
      {mine && on && <button className="btn danger" onClick={() => act(c, 'out')}><Icon n="close" size={18} />Put out the fire</button>}
    </div>
  )
}

/** The kettle at the fire: on with it, a cup for whoever has one, and off again. `cook` is whether it is your kettle. */
function TeaTime({ c, on, now, cook }: { c: Camp; on: boolean; now: number; cook: boolean }) {
  const stock = useStore((s) => s.stock)
  const k = c.kettle
  const ready = teaReady(c, now)
  const wait = CAMP.boilMs - boiled(c, now)
  const cup = stock.mug || stock.paperCup
  const away = useStore((s) => !s.stock.kettle && s.gear.some((g) => isTable(g) && isMine(g) && g.coffee.on.includes('kettle')))
  const need = !k && !stock.kettle ? 'a kettle' : !stock.teaLeaves ? 'tea leaves' : null
  return (
    <section>
      <header><ItemIcon item="kettle" size={44} /><div>
        <b>{!k ? 'No kettle on the fire' : !k.cups ? 'The kettle is empty' : ready ? 'Tea is ready' : on ? `Boiling, tea in ${clock(wait)}` : 'Not boiled yet, and the fire is out'}</b>
        <small>{!k ? (need ? `You need ${need} to make tea.${need === 'a kettle' && away ? ' Yours is on your coffee table.' : ''}` : `One packet of tea leaves makes ${CAMP.cups} cups.`) : ready ? `${k.cups} ${k.cups === 1 ? 'cup' : 'cups'} left for anybody with a mug or a disposable cup.` : k.cups ? `Enough for ${CAMP.cups}.` : cook ? 'Add tea leaves to make more.' : 'Whose kettle it is can make more.'}</small>
      </div></header>
      {k && k.cups > 0 && !ready && <Bar k={1 - wait / CAMP.boilMs} c="#7cc0bd" label="How far the water is" />}
      <div className="camp-row">
        {(!k || (cook && !k.cups)) && (need ? <button className="btn" onClick={toStore}>Get {need}</button> : <button className="btn primary" disabled={!on} onClick={() => { brew(c); blip('tap') }}>{k ? 'Make more tea' : 'Make tea'}</button>)}
        {ready && (cup ? <>
          {stock.mug > 0 && <button className="btn primary" onClick={() => pour(c, 'mug')}>Fill your mug</button>}
          {stock.paperCup > 0 && <button className="btn primary" onClick={() => pour(c, 'paperCup')}>Fill a disposable cup</button>}
        </> : <button className="btn" onClick={toStore}>Get a mug or cups</button>)}
        {k && (cook || isMine(c)) && <button className="btn" onClick={() => act(c, 'kettleOff')}>Take the kettle off</button>}
      </div>
    </section>
  )
}

/** At a pot of Zupui: how much is left, a drink for who may, asking its owner, and filling it up again. */
export function PotMenu({ id }: { id: number }) {
  const g = useStore((s) => s.gear.filter(isPotGear).find((x) => x.id === id))
  const stock = useStore((s) => s.stock)
  const coins = useStore((s) => s.coins)
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    if (!asked) return
    const t = setTimeout(() => setAsked(false), 15_000)
    return () => clearTimeout(t)
  }, [asked])
  if (!g) return null
  const { litres, cups, refill } = POTS[g.kind]
  const mine = isMine(g)
  const may = mayDrink(g)
  const cup = stock.mug || stock.paperCup
  const drink = (into: 'mug' | 'paperCup') => { pourPot(g, into); set({ modal: null }) }
  return (
    <div className="camp">
      <section>
        <header><ItemIcon item={g.kind} size={44} /><div><b>{mine ? `Your ${potName(g.kind)}` : `${g.name}'s ${potName(g.kind)}`}</b><small>{g.cups ? `${g.cups} of ${cups} cups left.` : 'The pot is empty.'} {mine ? 'Others ask you before they drink from it.' : may ? `${g.name} lets you drink from it.` : `Ask ${g.name} for a drink.`}</small></div></header>
        <Bar k={g.cups / cups} c="#dca468" label="How full the pot is" />
        <div className="camp-row">
          {!may ? <button className="btn primary" disabled={asked} onClick={() => { askPot(g); setAsked(true) }}>{asked ? `Waiting for ${g.name}` : 'Ask for a drink'}</button>
            : cup ? <>
              {stock.mug > 0 && <button className="btn primary" disabled={!g.cups} onClick={() => drink('mug')}>Fill your mug</button>}
              {stock.paperCup > 0 && <button className="btn primary" disabled={!g.cups} onClick={() => drink('paperCup')}>Fill a disposable cup</button>}
            </> : <button className="btn primary" onClick={toStore}>Get a mug or cups</button>}
        </div>
        <p className="hint">{may && !cup ? 'You need a mug or a disposable cup to drink. ' : ''}It is rice beer: more than five cups in a row and you pass out.</p>
      </section>
      <section>
        <header><ItemIcon item="riceBeer" size={44} /><div><b>Fill it up again</b><small>Anybody can. It costs {refill} coins to fill all {litres} litres, however much is left.</small></div></header>
        <div className="camp-row"><button className="btn" disabled={g.cups >= cups || coins < refill} onClick={() => { send({ t: 'potFill', id }); blip('tap') }}>{g.cups >= cups ? 'The pot is full' : coins < refill ? `You need ${refill} coins` : <><Icon n="coin" size={16} />Fill it up · {refill}</>}</button></div>
      </section>
      {mine && <>
        {g.guests.length > 0 && <section>
          <p className="hint">You let these people drink from it. They may until you change your mind.</p>
          <ul className="camp-guests">{g.guests.map((x) => <li key={x.tag}><span>{x.name}</span><button className="btn" aria-label={`Do not let ${x.name} drink any more`} onClick={() => { send({ t: 'potOut', id, tag: x.tag }); blip('tap') }}>Remove</button></li>)}</ul>
        </section>}
        <div className="camp-row"><button className="btn" onClick={() => startMove(g.kind, g.id)}>Move or pick up the pot</button></div>
      </>}
    </div>
  )
}
