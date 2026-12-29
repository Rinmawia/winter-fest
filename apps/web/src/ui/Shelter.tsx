import { BUILD, CAMP, type Camp, ITEMS, MATERIALS, type Material, SHELTER, burning, canAdd, carryOf, isBuilt, materialCarry, missing, wearDay } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { addTo, askIn, freeBeds, inside, isMine, light, markOut, mayEnter, myShelter, sleepIn } from '../lib/camp.ts'
import { useAdminWaiting } from '../lib/biz.ts'
import { leaveSeat } from '../lib/fun.ts'
import { orderIn } from '../lib/jobs.ts'
import { send } from '../lib/net.ts'
import { serverNow } from '../lib/runtime.ts'
import { set, useStore } from '../lib/store.ts'
import { WEAR } from '../scene/Shelter.tsx'
import { Icon, ItemIcon } from './Icon.tsx'

const WHERE: Record<Material, string> = { bamboo: 'Tall clumps at the edge of the camping grounds.', leaves: 'Big leafy plants, also along the edge.', vine: 'On the trees where people camp.' }
const left = (ms: number) => { const h = Math.max(1, Math.ceil(ms / 3600_000)); const d = Math.floor(h / 24); return d ? `${d} ${d === 1 ? 'day' : 'days'}${h % 24 ? ` ${h % 24} h` : ''}` : `${h} ${h === 1 ? 'hour' : 'hours'}` }

/** What you carry, and where to find more. */
function Carrying() {
  const stock = useStore((s) => s.stock)
  const owned = useStore((s) => s.owned)
  return <ul className="mats">{MATERIALS.map((m) => <li key={m}><ItemIcon item={m} size={34} /><span><b>{ITEMS[m].name}: {stock[m]} of {materialCarry(owned, m)}</b><small>{WHERE[m]}</small></span></li>)}</ul>
}
/** The five steps, with what each one takes. `c` is the shelter they are for, if it was begun. */
function Recipe({ c }: { c?: Camp }) {
  const at = c?.shelter?.step ?? 0
  return (
    <ol className="recipe">{BUILD.map((b, i) => (
      <li key={b.name} className={i < at ? 'done' : i === at ? 'now' : undefined} aria-current={i === at ? 'step' : undefined}>
        <i>{i < at ? <Icon n="check" size={16} /> : i + 1}</i>
        <span><b>{b.name}</b><small>{b.about}</small></span>
        <em aria-label={MATERIALS.filter((m) => b.need[m]).map((m) => `${b.need[m]} ${ITEMS[m].name}`).join(', ')}>{MATERIALS.filter((m) => b.need[m]).map((m) => <span key={m}><ItemIcon item={m} size={20} />{i < at ? b.need[m] : i === at ? `${c?.shelter?.put[m] ?? 0}/${b.need[m]}` : b.need[m]}</span>)}</em>
      </li>
    ))}</ol>
  )
}

/** Before there is one: how it is built, and marking out the place. */
export function ShelterPlan() {
  const bamboo = useStore((s) => s.stock.bamboo)
  const mine = useStore(() => myShelter())
  if (mine) return <ShelterMenu c={mine} />
  return (
    <div className="camp">
      <section>
        <header><ItemIcon item="bamboo" size={44} /><div><b>Build a shelter by hand</b><small>It costs no coins. Two can sleep in it, and it has its own bonfire. It stands for {SHELTER.days} days, looks older on each of them, and then falls apart.</small></div></header>
        <Recipe />
      </section>
      <section><Carrying /></section>
      <div className="camp-row"><button className="btn primary" disabled={!bamboo} onClick={markOut}>{bamboo ? 'Start building here' : 'Cut some bamboo first'}</button></div>
      <p className="hint">Build on the hill or by the river, beside a tent if you have one. Friends can add what they carry too.</p>
    </div>
  )
}

/** At a shelter: the steps while it is being built, and once it is finished what a tent has too. */
export function ShelterMenu({ c }: { c: Camp }) {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t) }, [])
  const stock = useStore((s) => s.stock)
  const carry = useStore((s) => carryOf(s.owned))
  const admin = useAdminWaiting((s) => !!s)
  const [sure, setSure] = useState(false)
  const s = c.shelter
  if (!s) return null
  const mine = isMine(c)
  const act = (what: 'pack' | 'stack' | 'unstack') => { send({ t: 'camp', id: c.id, do: what }); blip('tap') }
  const down = (mine || admin) && <div className="camp-row"><button className="btn danger" onClick={() => (sure ? act('pack') : setSure(true))}>{sure ? 'Tap again to take it down' : mine ? 'Take down the shelter' : `Take down ${c.name}'s shelter`}</button></div>
  if (!isBuilt(s)) {
    const some = Object.keys(canAdd(s, (m) => stock[m])).length > 0
    const need = missing(s)
    return (
      <div className="camp">
        <section>
          <header><ItemIcon item="bamboo" size={44} /><div><b>Step {s.step + 1} of {BUILD.length}: {BUILD[s.step].name}</b><small>Still needs {MATERIALS.filter((m) => need[m]).map((m) => `${need[m]} ${ITEMS[m].name.toLowerCase()}`).join(' and ')}.</small></div></header>
          <Recipe c={c} />
          <div className="camp-row"><button className="btn primary" disabled={!some} onClick={() => addTo(c)}>{some ? 'Add what you carry' : 'Nothing with you for this step'}</button></div>
        </section>
        <section><Carrying /></section>
        {mine && <p className="hint">Come by at least every {CAMP.checkMs / 3600_000} hours while you are building. Once it is finished it stands for {SHELTER.days} days by itself.</p>}
        {down}
      </div>
    )
  }
  const now = serverNow()
  const day = wearDay(s, now)
  const on = burning(c, now)
  const free = freeBeds(c).length
  return (
    <div className="camp">
      <section>
        <header><ItemIcon item="bamboo" size={44} /><div><b>Day {day + 1} of {SHELTER.days}</b><small>{WEAR[day]} It stands for another {left(s.until - now)}.</small></div></header>
        <div className="camp-bar" role="progressbar" aria-label="How long the shelter still stands" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(((s.until - now) / SHELTER.lastMs) * 100)}><i style={{ width: `${Math.max(0, Math.min(1, (s.until - now) / SHELTER.lastMs)) * 100}%`, background: ['#5f9238', '#79963c', '#a3a043', '#b58f3f', '#b57a3a', '#a86236', '#e5533b'][day] }} /></div>
        <div className="camp-row">{inside(c) ? <button className="btn primary" onClick={() => { leaveSeat(true); set({ modal: null }) }}>Get up</button> : !mine && !mayEnter(c) ? <button className="btn" onClick={() => { askIn(c); set({ modal: null }) }}>{`Ask ${c.name} to let you in`}</button> : <button className="btn primary" disabled={!free} onClick={() => sleepIn(c)}>{free ? 'Lie down inside' : 'Every place is taken'}</button>}</div>
        {mine && c.guests.length > 0 && <>
          <p className="hint">You let these people in. They may come back until you change your mind.</p>
          <ul className="camp-guests">{c.guests.map((g) => <li key={g.tag}><span>{g.name}</span><button className="btn" aria-label={`Do not let ${g.name} in any more`} onClick={() => { send({ t: 'tentOut', id: c.id, tag: g.tag }); blip('tap') }}>Remove</button></li>)}</ul>
        </>}
      </section>
      {mine && <>
        <section>
          <header><ItemIcon item="sticks" size={44} /><div><b>Firewood beside it</b><small>{c.wood} of {CAMP.stack} sticks. You carry {stock.sticks} of {carry}.</small></div></header>
          <div className="camp-row">
            <button className="btn primary" disabled={!stock.sticks || c.wood >= CAMP.stack} onClick={() => act('stack')}>{stock.sticks ? 'Stack your firewood' : 'Nothing to stack'}</button>
            <button className="btn" disabled={!c.wood || stock.sticks >= carry} onClick={() => act('unstack')}>Take some</button>
          </div>
        </section>
        <section>
          <header><ItemIcon item="fireStarter" size={44} /><div><b>Bonfire</b><small>{on ? 'It is burning.' : stock.fireStarter ? `You have ${stock.fireStarter} bonfire ${stock.fireStarter === 1 ? 'starter' : 'starters'}.` : 'It takes a bonfire starter. Order one and it is brought up to you.'}</small></div></header>
          <div className="camp-row">{on ? <button className="btn" onClick={() => set({ modal: { k: 'bonfire', id: c.id } })}>Open the bonfire</button> : stock.fireStarter ? <button className="btn primary" onClick={() => { light(c); set({ modal: { k: 'bonfire', id: c.id } }) }}>Light the bonfire</button> : <button className="btn primary" onClick={() => orderIn('camping')}>Get a bonfire starter</button>}</div>
        </section>
      </>}
      {down}
      {mine ? <p className="hint">Nobody has to check on a finished shelter. When it falls apart, your firewood and kettle go back into your bag, and you can build a new one.</p>
        : admin && <p className="hint">Admin: takes down {c.name}'s shelter.</p>}
    </div>
  )
}
