import { CAFE_ITEMS, type Dish, FIREWORK, ITEMS, JOBS, type JobOffer, KAWNCHEI_GATES, KITCHEN, type MyJob, PLACES, type PlaceId, type RideTo, STOCK, type ToRate, ratingText, dishesCost, etaText, fareFor, gateFor, inArena, isLate, nightBonus, nightHours, metresOn, rideTo, spotAt, spotName, TLANG_OPENS, tlangGate, upTlang, wayTo } from '@winter-fest/shared'
import { useEffect, useMemo, useRef, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { MAX_PLACES, bearing, guide, hasPassenger, isPassenger, same, savePlaces, startWay, stopWay, working } from '../lib/jobs.ts'
import { send } from '../lib/net.ts'
import { openDmWith } from '../lib/dm.ts'
import { inMatch } from '../lib/actions.ts'
import { cam, me, serverNow } from '../lib/runtime.ts'
import { get, set, toast, useStore } from '../lib/store.ts'
import { FestMap, type Spot } from './FestMap.tsx'
import { Icon, type IconName, ItemIcon } from './Icon.tsx'

type Bar = React.ComponentType<{ title: string; back?: () => void }>
const plural = (n: number, one: string) => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`
const metres = (m: number) => `${Math.max(0, Math.round(m)).toLocaleString('en-IN')} m`
const menu = (d: Dish[] = []) => d.map((x) => `${x.n > 1 ? `${x.n} × ` : ''}${ITEMS[x.item].name}`).join(', ')
/** For the pill, where every letter counts. */
const short = (m: number) => { const s = m / JOBS.pace; return s < 50 ? 'under 1 min' : `${Math.max(1, Math.round(s / 60))} min` }

/** Where you stand, looked at every couple of seconds: prices follow you while an app is open. */
function useHere() {
  const [here, setHere] = useState({ x: me.pos.x, z: me.pos.z })
  useEffect(() => {
    const t = setInterval(() => setHere((h) => (Math.hypot(h.x - me.pos.x, h.z - me.pos.z) > 3 ? { x: me.pos.x, z: me.pos.z } : h)), 1500)
    return () => clearInterval(t)
  }, [])
  return here
}
/** Where a rider can come to or let you off: the spot itself, or the entrance while Ramhlun North is a No Vehicle Zone. */
function useMeet() {
  const zone = useStore((s) => s.noVehicles)
  return useMemo(() => <P extends { x: number; z: number }>(p: P) => gateFor(p, zone) ?? p, [zone])
}
/** Up on the hill while its gate is closed. */
const shut = (p: { z: number }) => upTlang(p.z) && !tlangGate.open
const CLOSED = `Sakawrhmuituai Tlang is closed. It opens at ${TLANG_OPENS}.`
/** Why the trip starts or ends at the entrance. */
const ZoneNote = ({ text }: { text: string }) => <p className="note">Ramhlun North is a No Vehicle Zone right now. {text}</p>
/** What a trip pays the rider, the late night bonus included. */
const pays = (j: { fare: number; bonus?: number }) => j.fare + (j.bonus ?? 0)
const Late = ({ n }: { n?: number }) => (n ? <small className="late"><Icon n="moon" size={15} />{n} of it is your late night bonus</small> : null)
const Coins = ({ n }: { n: number }) => <span className="fare"><Icon n="coin" size={16} />{n.toLocaleString('en-IN')}</span>

// ---- Taxi & food: for everybody ----

const TABS = [['food', 'Food'], ['ride', 'Ride']] as const
export function TaxiApp({ Bar }: { Bar: Bar }) {
  const job = useStore((s) => s.job)
  const riders = useStore((s) => s.riders)
  const rate = useStore((s) => s.rate)
  // While the card at the end of the trip is up, it asks
  const card = useStore((s) => s.jobDone?.role === 'customer')
  const [tab, setTab] = useState<(typeof TABS)[number][0]>(() => (get().dropOff ? 'ride' : 'food'))
  // Picked on the map with "Get a ride"
  const [to, setTo] = useState<Spot | null>(() => get().dropOff)
  useEffect(() => set({ dropOff: null }), [])
  const [map, setMap] = useState(false)
  if (map && !job) return <><Bar title="Drop-off" back={() => setMap(false)} /><PickOnMap done={(p) => { setTo(p); setMap(false); blip('tap') }} /></>
  return (
    <>
      <Bar title="Taxi & food" />
      <div className="jobs-app">
        {job?.role === 'customer' ? <Status job={job} /> : job ? <p className="note">You are on a job yourself. Finish it first, then order or ride.</p> : <>
          {rate && !card && <div className="job-card"><b>Your last {rate.kind === 'food' ? 'delivery' : 'ride'}</b><Rate key={rate.id} trip={rate} /></div>}
          <div className="seg" role="tablist">{TABS.map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => setTab(id)}>{name}</button>)}</div>
          <p className="duty-line"><i className={riders ? 'on' : ''} />{riders ? `${plural(riders, 'rider')} on duty` : `No riders on duty yet. Ask anyway: your coins come back if nobody takes it in ${JOBS.openMs / 60_000} minutes.`}</p>
          {tab === 'food' ? <Order /> : <Ride to={to} pick={setTo} map={() => { if (inArena(me.pos.z)) toast('Riders do not come into the arena.'); else setMap(true) }} />}
        </>}
      </div>
    </>
  )
}
function Order() {
  const [cart, setCart] = useState<Partial<Record<string, number>>>({})
  const coins = useStore((s) => s.coins)
  const stock = useStore((s) => s.stock)
  const here = useHere()
  const dishes = CAFE_ITEMS.flatMap((item): Dish[] => (cart[item] ? [{ item, n: cart[item]! }] : []))
  const count = dishes.reduce((n, d) => n + d.n, 0)
  const way = useMemo(() => wayTo(KITCHEN.x, KITCHEN.z), [])
  const meet = useMeet()
  const to = meet(here)
  const far = Math.round(metresOn(way, to.x, to.z))
  const total = dishesCost(dishes) + fareFor(far)
  const add = (item: string, d: number) => { setCart((c) => ({ ...c, [item]: Math.max(0, (c[item] ?? 0) + d) })); blip('tap') }
  return (
    <>
      {to !== here && <ZoneNote text="Your rider hands you the food at the entrance." />}
      {!count && to === here && <p className="hint">Mizo food from Thingpui Dawr, brought to wherever you are. You can walk on while you wait: the rider follows you.</p>}
      <ul className="guns menu-list">
        {CAFE_ITEMS.map((item) => {
          const n = cart[item] ?? 0
          const no = count >= JOBS.portions || (!n && dishes.length >= JOBS.dishes) || n + (stock[item] ?? 0) >= FIREWORK.most
          return (
            <li key={item} className={n ? 'picked' : undefined}>
              <ItemIcon item={item} size={40} />
              <div><b>{ITEMS[item].name}</b><Coins n={STOCK[item].price} /></div>
              <span className="job-count">
                {n > 0 && <><button className="btn icon" aria-label={`One ${ITEMS[item].name} less`} onClick={() => add(item, -1)}>−</button><b>{n}</b></>}
                <button className="btn icon" aria-label={`Add ${ITEMS[item].name}`} disabled={no} onClick={() => add(item, 1)}>+</button>
              </span>
            </li>
          )
        })}
      </ul>
      {count > 0 && (
        <div className="jobs-foot">
          <p><span>{plural(count, 'portion')}, {metres(far)} away</span><span>{dishesCost(dishes)} + {fareFor(far)} delivery</span></p>
          {coins < total ? <button className="btn primary" onClick={() => set({ phone: null, modal: { k: 'coins' } })}>Top up: {total} coins needed</button>
            : <button className="btn primary" onClick={() => send({ t: 'jobAsk', kind: 'food', dishes })}>Order for <Coins n={total} /></button>}
        </div>
      )}
    </>
  )
}
/** The signs of the fest first, then every stall and store somebody has. */
const SPOTS: RideTo[] = [...(Object.keys(PLACES) as PlaceId[]).map((id): RideTo => `place:${id}`), 'cafe', 'booth:jobs', 'booth:recharge', 'booth:store', 'booth:spin']
const round = (n: number) => Math.round(n * 10) / 10
/** Where to go, first choice first: a spot on the map, then your own places, then where you have been, then everywhere with a name. */
function Ride({ to, pick, map }: { to: Spot | null; pick: (p: Spot | null) => void; map: () => void }) {
  const [q, setQ] = useState('')
  const coins = useStore((s) => s.coins)
  const stalls = useStore((s) => s.stalls)
  const saved = useStore((s) => s.places)
  const recent = useStore((s) => s.recent)
  const here = useHere()
  const meet = useMeet()
  const [far, list] = useMemo(() => {
    const from = meet(here)
    const way = inArena(here.z) ? null : wayTo(from.x, from.z)
    const spots = way ? [...SPOTS.map((key) => rideTo(key)!), ...stalls.flatMap((s) => { const at = rideTo(`plot:${s.n}`); return at ? [{ ...at, name: s.name }] : [] })] : []
    return [(p: Spot) => { const e = meet(p); return way ? Math.round(metresOn(way, e.x, e.z)) : 0 }, spots] as const
  }, [here, stalls, meet])
  const shown = list.filter((x) => x.name.toLowerCase().includes(q.trim().toLowerCase()))
  const row = (p: Spot, icon?: IconName, extra?: React.ReactNode) => {
    const m = far(p)
    const close = m < JOBS.shortest
    const no = shut(p) ? `Opens at ${TLANG_OPENS}` : close ? 'Right here' : ''
    return <li key={`${p.name}:${p.x}:${p.z}`}><button aria-pressed={same(p, to)} disabled={!!no} onClick={() => { pick(p); blip('tap') }}>{icon && <Icon n={icon} size={18} />}<b>{p.name}</b><small>{no || metres(m)}</small>{!no && <Coins n={fareFor(m)} />}</button>{extra}</li>
  }
  const m = to ? far(to) : 0
  if (inArena(here.z)) return <p className="hint">Riders do not come into the arena.</p>
  return (
    <>
      {meet(here) !== here ? <ZoneNote text="Your driver picks you up at the entrance." /> : <p className="hint">Where to? A rider picks you up right here.</p>}
      <button className="btn primary on-map" onClick={map}><Icon n="map" size={20} />Select on map</button>
      <div className="spots-head"><h3>Saved places</h3>{saved.length < MAX_PLACES && !saved.some((p) => Math.hypot(p.x - here.x, p.z - here.z) < 4) && <SaveAs at={{ ...here, name: spotName(here.x, here.z) }} label="Save where I am" />}</div>
      {saved.length ? <ul className="spots">{saved.map((p) => row(p, 'heart', <button className="btn icon" aria-label={`Remove ${p.name}`} onClick={() => { savePlaces(saved.filter((x) => x !== p)); if (same(p, to)) pick(null) }}><Icon n="trash" size={18} /></button>))}</ul>
        : <p className="hint">Save your stall or a meeting spot, and it is one tap away next time.</p>}
      {recent.length > 0 && <><div className="spots-head"><h3>Recent</h3></div><ul className="spots">{recent.map((p) => row(p, 'clock'))}</ul></>}
      <div className="spots-head"><h3>All places</h3></div>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search places and stalls" aria-label="Search places and stalls" autoComplete="off" />
      <ul className="spots">
        {!shown.length && <li className="hint">No place has that name.</li>}
        {shown.map((p) => row(p))}
      </ul>
      {to && meet(to) !== to && <ZoneNote text="The ride ends at the entrance." />}
      {to && (
        <div className="jobs-foot">
          <p><span>To <b>{to.name}</b></span><span>{m < JOBS.shortest ? 'Right here' : metres(m)}</span></p>
          {saved.length < MAX_PLACES && !saved.some((p) => same(p, to)) && <SaveAs key={`${to.x}:${to.z}`} at={to} label="Save this place" />}
          {shut(to) ? <button className="btn primary" disabled>The hill opens at {TLANG_OPENS}</button>
            : m < JOBS.shortest ? <button className="btn primary" disabled>You can walk it</button>
            : coins < fareFor(m) ? <button className="btn primary" onClick={() => set({ phone: null, modal: { k: 'coins' } })}>Top up: {fareFor(m)} coins needed</button>
              : <button className="btn primary" onClick={() => send({ t: 'jobAsk', kind: 'ride', to: `at:${round(to.x)},${round(to.z)}` })}>Request ride for <Coins n={fareFor(m)} /></button>}
        </div>
      )}
    </>
  )
}
/** Keeps a spot under a name of your own, like Home. */
function SaveAs({ at, label }: { at: Spot; label: string }) {
  const [on, setOn] = useState(false)
  if (!on) return <button className="btn save-place" onClick={() => setOn(true)}><Icon n="plus" size={16} />{label}</button>
  return (
    <form className="save-as" onSubmit={(e) => {
      e.preventDefault()
      const name = String(new FormData(e.currentTarget).get('name')).trim() || at.name
      savePlaces([...get().places, { name, x: round(at.x), z: round(at.z) }])
      setOn(false)
      toast(`${name} is saved.`)
    }}><input name="name" defaultValue={at.name} maxLength={24} aria-label="Name of the place" autoFocus onFocus={(e) => e.currentTarget.select()} autoComplete="off" /><button className="btn primary">Save</button></form>
  )
}
/** Tap the map to say where the ride ends. */
function PickOnMap({ done }: { done: (p: Spot) => void }) {
  const here = useHere()
  const saved = useStore((s) => s.places)
  const meet = useMeet()
  const way = useMemo(() => { const from = meet(here); return wayTo(from.x, from.z) }, [here, meet])
  return (
    <FestMap near label="Map of the fest. Tap where you want to go." hint="Tap where you want to go. Pinch or scroll to zoom." find={spotAt} pins={saved}>{(p, clear) => {
      const end = meet(p)
      const m = Math.round(metresOn(way, end.x, end.z))
      return (
        <div className="map-go" role="dialog" aria-label="Drop-off">
          <span>{p.name}<small>{shut(p) ? CLOSED : m < JOBS.shortest ? 'Too close, you can walk it' : <>{metres(m)}{end !== p && ' to the entrance'} <Coins n={fareFor(m)} /></>}</small></span>
          <button className="btn primary" disabled={shut(p) || m < JOBS.shortest} onClick={() => done(p)}>Go here</button>
          <button className="btn icon" aria-label="Cancel" onClick={clear}><Icon n="close" /></button>
        </div>
      )
    }}</FestMap>
  )
}
/** The whole fest on the phone's full screen: tap a spot to be shown the way, or to be taken there. */
export function MapApp({ Bar }: { Bar: Bar }) {
  const here = useHere()
  const goal = useStore((s) => s.goal)
  const arena = inArena(here.z)
  const way = useMemo(() => (arena ? null : wayTo(here.x, here.z)), [here, arena])
  const meet = useMeet()
  const from = meet(here)
  const drive = useMemo(() => (arena || from === here ? way : wayTo(from.x, from.z)), [way, from, here, arena])
  const go = (p: Spot) => {
    if (isPassenger()) return toast('You are on the scooter. Your rider knows the way.')
    if (working()) return toast('You are on a job. Follow the arrow to the next stop first.')
    if (inMatch() || arena) return toast('You are in a match. Finish it first.')
    if (shut(p)) return toast(CLOSED)
    startWay(p)
  }
  const ride = (p: Spot) => {
    if (working()) return toast('You are on a job yourself. Finish it first.')
    if (inMatch() || arena) return toast('Riders do not come into the arena.')
    if (shut(p)) return toast(CLOSED)
    set({ dropOff: p, phone: 'taxi' })
    blip('tap')
  }
  return (
    <>
      <Bar title="Map" />
      <FestMap label="Map of the fest. Tap a spot for directions or a ride." hint="Tap a place for directions or a ride. Pinch or scroll to zoom." find={spotAt}>{(p, clear) => {
        const m = way ? Math.round(metresOn(way, p.x, p.z)) : 0
        const close = way !== null && m < JOBS.shortest
        const end = meet(p)
        const by = drive ? Math.round(metresOn(drive, end.x, end.z)) : 0
        const walk = drive !== null && by < JOBS.shortest
        return (
          <div className="map-go two" role="dialog" aria-label={p.name}>
            <span>{p.name}{way && <small>{metres(m)}{close && ', close enough to walk'}</small>}</span>
            <button className="btn icon" aria-label="Cancel" onClick={clear}><Icon n="close" /></button>
            {goal && same(goal, p) ? <button className="btn" onClick={stopWay}>Stop directions</button>
              : <button className="btn primary" onClick={() => go(p)}>Get directions</button>}
            <button className="btn" disabled={walk} onClick={() => ride(p)}>Get a ride{drive && !walk && <Coins n={fareFor(by)} />}</button>
          </div>
        )
      }}</FestMap>
    </>
  )
}
const STAGES: MyJob['stage'][] = ['open', 'pickup', 'drop']
const WORDS = ['', 'Bad', 'Not great', 'Okay', 'Good', 'Great!']
/** Stars for the rider, and a tip if they earned one. */
function Rate({ trip, later }: { trip: ToRate; later?: () => void }) {
  const coins = useStore((s) => s.coins)
  const [stars, setStars] = useState(0)
  const [tip, setTip] = useState(0)
  return (
    <section className="rate" aria-label={`Rate ${trip.name}`}>
      <p>How was {trip.name}? <span aria-live="polite">{WORDS[stars]}</span></p>
      <div className="stars" role="radiogroup" aria-label="Stars">{[1, 2, 3, 4, 5].map((n) => (
        <button key={n} role="radio" aria-checked={stars === n} aria-label={plural(n, 'star')} className={n <= stars ? 'on' : undefined} onClick={() => { setStars(n); blip('tap') }}><Icon n="star" size={34} /></button>
      ))}</div>
      {stars > 0 && <>
        <p>Add a tip? All of it goes to {trip.name}.</p>
        <div className="tips" role="radiogroup" aria-label="Tip">{[0, ...JOBS.tips].map((n) => (
          <button key={n} role="radio" aria-checked={tip === n} disabled={n > coins} onClick={() => { setTip(n); blip('tap') }}>{n ? <Coins n={n} /> : 'None'}</button>
        ))}</div>
      </>}
      <div className="rate-acts">
        {later && <button className="btn" onClick={later}>Later</button>}
        <button className="btn primary" disabled={!stars} onClick={() => send({ t: 'jobRate', id: trip.id, stars, tip })}>{tip ? <>Send with <Coins n={tip} /></> : 'Send'}</button>
      </div>
    </section>
  )
}
/** How your order or ride is doing, step by step. */
function Status({ job }: { job: MyJob }) {
  const food = job.kind === 'food'
  const who = job.other?.name ?? 'Your rider'
  const at = STAGES.indexOf(job.stage)
  const left = job.left ?? job.metres
  const steps = food
    ? ['Looking for a rider', `${who} is picking up your food`, `Food is on the way`]
    : ['Looking for a driver', `${who} is on the way to you`, `Riding to ${job.to.name}`]
  return (
    <>
      <div className="job-card">
        <b>{food ? menu(job.dishes) : `Ride to ${job.to.name}`}</b>
        <ol className="job-steps">{steps.map((t, i) => <li key={i} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>
          <span>{i > at && i === 1 ? (food ? 'Your food is picked up' : 'Your driver comes to you') : i > at ? (food ? 'It is brought to you' : `Ride to ${job.to.name}`) : t}</span>
          {i === at && <small>{i === 0 ? 'First rider to accept gets it' : `${food ? 'With you' : i === 1 ? 'With you' : 'There'} ${etaText(left)} · ${metres(left)}`}</small>}
        </li>)}</ol>
      </div>
      {job.rating && <p className="their-stars"><Icon n="star" size={18} /><b>{ratingText(job.rating)}</b><span>{job.rating.n ? `${who} has ${plural(job.rating.n, 'rating')}` : `${who} has no ratings yet`}</span></p>}
      {job.meet && <ZoneNote text={food ? `Get your order at the ${job.meet.name}. The arrow shows you where.` : `Meet your driver at the ${job.meet.name}. The arrow shows you where.`} />}
      {job.stage !== 'open' && !job.meet && <p className="hint">Look for the arrow over {food ? 'your rider' : 'your driver'}. The map shows them too.</p>}
      <Actions job={job} off={job.stage === 'open' || job.stage === 'pickup' ? 'Cancel, coins back' : food ? null : 'Get off here'} />
    </>
  )
}
function Actions({ job, off }: { job: MyJob; off: string | null }) {
  const [sure, setSure] = useState(false)
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t) }, [sure])
  useEffect(() => setSure(false), [job.stage])
  return (
    <div className="job-acts">
      {job.other?.id && <button className="btn" onClick={() => openDmWith(job.other!.id)}><Icon n="chat" size={18} />Message</button>}
      {off && <button className={sure ? 'btn danger' : 'btn'} onClick={() => { if (!sure) return setSure(true); send({ t: 'jobOff' }); setSure(false) }}>{sure ? 'Tap again to confirm' : off}</button>}
    </div>
  )
}

// ---- Hnaruak: for riders ----

function Stats() {
  const r = useStore((s) => s.rider)
  return <dl className="rider-stats">
    {([['Today', r.today], ['Earned', r.earned], ['Trips', r.done], ['Rating', r.rating.n ? `${ratingText(r.rating)} ★` : 'New']] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v.toLocaleString('en-IN')}</dd></div>)}
    {r.rating.n > 0 && <p>{plural(r.rating.n, 'rating')}{r.tips > 0 && <>, <Coins n={r.tips} /> earned in tips</>}</p>}
  </dl>
}
function Duty() {
  const duty = useStore((s) => s.rider.duty)
  return <button className="duty" role="switch" aria-checked={duty} onClick={() => { send({ t: 'jobDuty', on: !duty }); blip('tap') }}><span><b>{duty ? 'On duty' : 'Off duty'}</b><small>{duty ? 'New requests ring here' : 'No requests until you switch on'}</small></span><i /></button>
}
export function WorkApp({ Bar }: { Bar: Bar }) {
  const job = useStore((s) => s.job)
  const jobs = useStore((s) => s.jobs)
  const card = useStore((s) => s.rider)
  if (!card.signed) return <><Bar title="Hnaruak" /><p className="hint pad">Sign up at the Hnaruak stall, next to Thingpui Dawr, to get this app.</p></>
  return (
    <>
      <Bar title="Hnaruak" />
      <div className="jobs-app">
        <Stats />
        <Night />
        {job?.role === 'rider' ? <Task job={job} /> : <>
          <Duty />
          {job ? <p className="note">You have an order or ride of your own running. New requests wait until it is done.</p> : card.duty && <>
            <h3>Open requests</h3>
            {jobs.length ? <ul className="offers">{jobs.map((j) => <li key={j.id}><Offer job={j} /><button className="btn primary" onClick={() => send({ t: 'jobTake', id: j.id })}>Accept</button></li>)}</ul>
              : <p className="hint">Nothing right now. Keep the fest open: your phone rings as soon as somebody orders food or needs a ride.</p>}
          </>}
        </>}
      </div>
    </>
  )
}
/** When riders earn more, by the clock in India wherever they are. */
function Night() {
  const [on, setOn] = useState(() => isLate(serverNow()))
  useEffect(() => {
    const t = setInterval(() => setOn(isLate(serverNow())), 10_000)
    return () => clearInterval(t)
  }, [])
  const extra = Math.round(JOBS.night.extra * 100)
  return <p className={on ? 'night on' : 'night'}><Icon n="moon" size={18} />{on ? <span><b>Late night bonus is on.</b> {extra}% more on every trip you take until {nightHours().split(' to ')[1]}.</span> : <span>Late night bonus: {extra}% more from {nightHours()}, India time.</span>}</p>
}
/** What a request is about: what, from where to where, how far, and what it pays. */
function Offer({ job }: { job: JobOffer }) {
  // How far it is to the pick up, as the crow flies
  const to = Math.hypot(job.from.x - me.pos.x, job.from.z - me.pos.z)
  return (
    <div className="offer-info">
      <p><Icon n={job.kind === 'food' ? 'food' : 'taxi'} size={22} /><b>{job.kind === 'food' ? `Food for ${job.name}` : `Ride for ${job.name}`}</b><Coins n={pays(job)} /></p>
      <Late n={job.bonus} />
      {job.kind === 'food' && <small>{menu(job.dishes)}</small>}
      <small>{job.from.name} to {job.to.name} · {metres(job.metres)}</small>
      <small>Pick up is about {metres(to)} from you</small>
    </div>
  )
}
function Task({ job }: { job: MyJob }) {
  return (
    <>
      <div className="job-card">
        <b>{nextStop(job)}</b>
        {job.at && atGate(job.at) && <small>No Vehicle Zone: meet at the entrance and wait there.</small>}
        <p><span>{metres(job.left ?? 0)} to go</span><Coins n={pays(job)} /></p>
        <Late n={job.bonus} />
        {job.kind === 'food' && <small>{menu(job.dishes)}</small>}
        <small>{job.stage === 'pickup' ? 'Just ride into the yellow ring. It is picked up by itself.' : 'Ride into the yellow ring and it is done.'}</small>
      </div>
      <button className="btn primary" onClick={() => set({ phone: null })}>Show me the way</button>
      <Actions job={job} off="Give it up" />
    </>
  )
}
const atGate = (at: { x: number; z: number }) => get().noVehicles && KAWNCHEI_GATES.some((g) => g.x === at.x && g.z === at.z)
const nextStop = (job: MyJob) => job.kind === 'food'
  ? job.stage === 'pickup' ? 'Pick up at Thingpui Dawr' : `Deliver to ${job.other?.name ?? job.name}`
  : job.stage === 'pickup' ? `Pick up ${job.other?.name ?? job.name}` : `Take ${job.other?.name ?? job.name} to ${job.to.name}`

/** The stall: what the work is, and signing up for it. */
export function Hnaruak() {
  const card = useStore((s) => s.rider)
  const job = useStore(working)
  const [quit, setQuit] = useState(false)
  if (!card.signed) return (
    <div className="hnaruak">
      <p>We are hiring riders for two-wheeler delivery and taxi. Anyone can start right away, for free.</p>
      <ul className="perks">
        <li><ItemIcon item="bike" size={44} /><span><b>A scooter and a yellow helmet</b><small>They go in your bag. The helmet goes on by itself when you ride.</small></span></li>
        <li><Icon n="helmet" size={30} /><span><b>The Hnaruak app</b><small>Food orders and ride requests ring on your phone. The first rider to accept gets the job, and arrows show the way.</small></span></li>
        <li><Icon n="coin" size={30} /><span><b>Paid by distance</b><small>{JOBS.base} coins a trip, and {JOBS.per100} more for every 100 m. A {metres(150)} trip pays {fareFor(150)} coins. Good rides get stars and tips, and tips are all yours.</small></span></li>
        <li><Icon n="moon" size={30} /><span><b>Late night bonus</b><small>{Math.round(JOBS.night.extra * 100)}% more on every trip from {nightHours()}. That {metres(150)} trip pays {fareFor(150) + nightBonus(fareFor(150))} coins then.</small></span></li>
      </ul>
      <button className="btn primary" onClick={() => send({ t: 'jobSign', on: true })}>Sign up as a rider</button>
    </div>
  )
  return (
    <div className="hnaruak">
      <p>You are a rider. Stay on duty and requests ring wherever you are in the fest.</p>
      <Stats />
      <Night />
      <Duty />
      <button className="btn primary" onClick={() => set({ modal: null, phone: 'work' })}>Open the Hnaruak app</button>
      {!job && <button className={quit ? 'btn danger' : 'btn'} onClick={() => { if (!quit) return setQuit(true); send({ t: 'jobSign', on: false }); setQuit(false) }}>{quit ? 'Tap again to quit' : 'Quit the job'}</button>}
    </div>
  )
}

// ---- On screen while you play ----

/** New requests for a rider on duty, and how a trip ended. Lives in the stack of requests in the middle of the screen. */
export function JobCards() {
  const asks = useStore((s) => s.jobAsks)
  const jobs = useStore((s) => s.jobs)
  const done = useStore((s) => s.jobDone)
  const match = useStore(inMatch)
  const inApp = useStore((s) => s.phone === 'work')
  useEffect(() => {
    if (!asks.length && !done) return
    const t = setInterval(() => set((s) => ({ jobAsks: s.jobAsks.filter((a) => a.until > Date.now()), jobDone: s.jobDone && s.jobDone.until > Date.now() ? s.jobDone : null })), 1000)
    return () => clearInterval(t)
  }, [asks.length, done])
  const skip = (id: number) => set((s) => ({ jobAsks: s.jobAsks.filter((a) => a.id !== id) }))
  return (
    <>
      {done && (
        <div key={done.key} className="panel job-done" role="status">
          {done.role === 'rider' ? <>
            <p><b>{done.kind === 'food' ? `Delivered to ${done.name}.` : `${done.name} is there.`}</b> You earned <Coins n={pays(done)} /></p>
            <Late n={done.bonus} />
            <div className="one"><button className="btn primary" onClick={() => set({ jobDone: null })}>Nice</button></div>
          </> : <>
            <p>{done.kind === 'food' ? <><b>Your food is here!</b> It is in your bag.</> : <b>You are there!</b>}</p>
            <Rate key={done.id} trip={done} later={() => set({ jobDone: null })} />
          </>}
        </div>
      )}
      {!match && !inApp && asks.slice(-2).map((a) => {
        const job = jobs.find((j) => j.id === a.id)
        return job && (
          <div key={a.id} className="panel job-ask" role="alertdialog" aria-label="New request">
            <Offer job={job} />
            <div><button className="btn" onClick={() => skip(a.id)}>Skip</button><button className="btn primary" onClick={() => { send({ t: 'jobTake', id: a.id }); skip(a.id) }}>Accept</button></div>
          </div>
        )
      })}
    </>
  )
}
/** One line at the bottom while a job runs: a needle that points there, what is next, and how far. A tap opens the app. */
export function JobPill() {
  const job = useStore((s) => s.job)
  const full = useStore(hasPassenger)
  const needle = useRef<HTMLElement>(null)
  const dist = useRef<HTMLElement>(null)
  const on = job !== null && job.stage !== 'open'
  const mine = job?.role === 'customer'
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => {
      const b = bearing(cam.yaw)
      if (needle.current) { needle.current.style.rotate = `${b ?? 0}rad`; needle.current.style.visibility = b === null ? 'hidden' : '' }
      if (!mine && dist.current && guide.way) dist.current.textContent = metres(guide.left)
    }, 90)
    return () => clearInterval(t)
  }, [on, mine])
  if (!job) return null
  const who = job.other?.name ?? 'Your rider'
  const what = !mine ? nextStop(job) : job.stage === 'open' ? (job.kind === 'food' ? 'Looking for a rider' : 'Looking for a driver')
    : job.meet && job.left !== undefined && job.left < JOBS.nearby ? (job.kind === 'food' ? 'Get your order at the entrance' : 'Meet your driver at the entrance')
    : job.kind === 'food' ? (job.stage === 'pickup' ? `${who} is getting your food` : `${who} has your food`) : job.stage === 'pickup' ? `${who} is coming for you` : `Riding to ${job.to.name}`
  const left = job.left ?? job.metres
  return (
    <button className={`status job-pill${mine ? '' : ' work'}`} aria-label={`${what}. Open the app`} onClick={() => set({ phone: mine ? 'taxi' : 'work', bag: false })}>
      <span className="needle">{on ? <i ref={needle}><Icon n="needle" size={22} /></i> : <Icon n={job.kind === 'food' ? 'food' : 'taxi'} size={22} />}</span>
      <span><em>{what}</em><small>{on ? <><span ref={dist}>{metres(left)}</span>{mine ? ` · ${short(left)}` : full ? ' · Passenger on board' : ''}</> : 'Tap to see or cancel'}</small></span>
      {!mine && <Coins n={pays(job)} />}
    </button>
  )
}
/** The same for directions you asked for on the map. A tap opens the map, the cross ends them. */
export function WayPill() {
  const goal = useStore((s) => s.goal)
  const match = useStore(inMatch)
  const needle = useRef<HTMLElement>(null)
  const dist = useRef<HTMLElement>(null)
  const on = goal !== null && !match
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => {
      const b = bearing(cam.yaw, true)
      if (needle.current) { needle.current.style.rotate = `${b ?? 0}rad`; needle.current.style.visibility = b === null ? 'hidden' : '' }
      if (dist.current && guide.way) dist.current.textContent = metres(guide.left)
    }, 90)
    return () => clearInterval(t)
  }, [on])
  if (!goal || match) return null
  return (
    <div className="way-pill">
      <button className="status job-pill work" aria-label={`Directions to ${goal.name}. Open the map`} onClick={() => set({ phone: 'map', bag: false })}>
        <span className="needle"><i ref={needle}><Icon n="needle" size={22} /></i></span>
        <span><em>To {goal.name}</em><small ref={dist} /></span>
      </button>
      <button className="btn icon" aria-label="Stop directions" onClick={stopWay}><Icon n="close" size={18} /></button>
    </div>
  )
}
