import { type AdminRider, RIDER_SORTS, type RiderSort, type RiderTrip, type RidersReport, ratingText } from '@winter-fest/shared'
import { useCallback, useEffect, useState } from 'react'
import { Sure, useTask } from './bits.tsx'

const POLL_MS = 10_000
const DAYS = [[1, 'Today'], [7, '7 days'], [30, '30 days']] as const
const STAGES = { open: 'Looking for a rider', pickup: 'On the way to pick up', drop: 'On the way there' }
const num = (n: number) => n.toLocaleString('en-IN')
const many = (n: number, one: string, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`
const when = (ts: number) => new Date(ts).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
/** The server counts days in India from 1970. */
const dayName = (day: number) => new Date(day * 86_400_000).toLocaleDateString([], { day: 'numeric', month: 'short', timeZone: 'UTC' })
const hourName = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
const lasted = (ms: number) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.round(ms / 60_000)} min`)

type Call = (path: string, init?: RequestInit) => Promise<Response>
type Do = (body: object, done: string) => void

/** Hnaruak's delivery and taxi riders: how the work is going, who does it, and the tools to step in. */
export function Riders({ call, action }: { call: Call; action: (body: object) => Promise<void> }) {
  const [r, setR] = useState<RidersReport | null>(null)
  const [days, setDays] = useState<number>(7)
  const [sort, setSort] = useState<RiderSort>('trips')
  const [q, setQ] = useState('')
  const [old, setOld] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const { busy, run, note } = useTask()
  const load = useCallback(async () => {
    const x = await call(`?riders=${encodeURIComponent(q)}&days=${days}&sort=${sort}`).catch(() => null)
    const v = x?.ok ? await x.json() as RidersReport : null
    // A server older than this page answers with the overview
    setOld(!v?.sum)
    if (v?.sum) setR(v)
  }, [call, q, days, sort])
  useEffect(() => {
    // Not a request for every letter typed
    const first = setTimeout(() => void load(), 200)
    const t = setInterval(() => { if (!document.hidden) void load() }, POLL_MS)
    return () => { clearTimeout(first); clearInterval(t) }
  }, [load])
  const act: Do = (body, done) => void run(async () => { await action(body); await load(); return done })
  if (!r) return <p>{old ? 'The game server did not send any numbers. It may need the newest version.' : 'Loading…'}</p>
  const { sum, now } = r
  const trips = sum.food + sum.ride
  const over = trips + sum.nobody + sum.off
  return (
    <>
      {note}
      <div className="seg three" role="group" aria-label="Which days">{DAYS.map(([n, label]) => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>{label}</button>)}</div>
      <section className="card">
        <h2>How it is going</h2>
        <dl className="stats">{([
          ['Trips done', num(trips)], ['Coins to riders', num(sum.fares + sum.tips)], ['From tips', num(sum.tips)],
          ['Average rating', sum.rating.n ? `${ratingText(sum.rating)} ★` : '–'], ['Finished', over ? `${Math.round((trips / over) * 100)}%` : '–'], ['Time to find a rider', sum.wait ? lasted(sum.wait) : '–'],
          ['No rider found', num(sum.nobody)], ['Called off', num(sum.off)], ['Riders who worked', num(sum.workers)],
        ] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <p className="small">{many(now.duty, 'rider')} on duty now, {num(now.signed)} signed up. Fares are paid by customers, so they are not new coins.</p>
      </section>
      <div className="cols">
        {days > 1 && <section className="card"><h2>Trips each day</h2><Daily list={r.daily} /></section>}
        <section className="card"><h2>Busy hours</h2><p className="small">When people ask for food or a ride, India time.</p>
          <Bars label="Requests by hour" bars={r.hours.map((n, h) => ({ key: h, name: hourName(h), parts: [n], tip: `${hourName(h)}: ${many(n, 'request')}`, tick: h % 6 === 0 }))} /></section>
      </div>
      <section className="card">
        <h2>On the road now</h2>
        {!now.trips.length && <p className="small">No trips right now.</p>}
        <ul className="list">{now.trips.map((t) => (
          <li key={t.id}><div><b>{t.kind === 'food' ? t.what : `Ride to ${t.what}`}</b><small>For {t.customer}{t.rider ? `, with ${t.rider}` : ''} · {num(t.fare)} coins</small><small>{STAGES[t.stage]} · asked {lasted(Date.now() - t.ts)} ago</small></div>
            <div className="acts"><Sure label="Call off" ask="Tap to call off and refund" onClick={() => act({ action: 'jobCancel', id: t.id }, 'Trip called off. The customer has their coins back.')} /></div></li>
        ))}</ul>
      </section>
      <section className="card">
        <h2>Riders</h2>
        <div className="two">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email" aria-label="Search riders" />
          <select value={sort} onChange={(e) => setSort(e.target.value as RiderSort)} aria-label="Sort riders">{Object.entries(RIDER_SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </div>
        {!r.riders.length && <p className="small">{q ? 'No rider has that name.' : 'Nobody has signed up at Hnaruak yet.'}</p>}
        {r.found > r.riders.length && <p className="small">Showing {r.riders.length} of {num(r.found)}. Search to find someone.</p>}
        <fieldset disabled={busy} className="bare"><ul className="list">{r.riders.map((x) => (
          <Rider key={x.wallet} x={x} days={days} act={act} open={open === x.wallet} toggle={() => setOpen(open === x.wallet ? null : x.wallet)} call={call} />
        ))}</ul></fieldset>
      </section>
      <section className="card">
        <h2>Same two people often</h2>
        <p className="small">Riders with 5 or more trips for the same customer. It is allowed, but it can also be friends passing coins to each other.</p>
        {!r.pairs.length && <p className="small">None in these days.</p>}
        <ul className="list">{r.pairs.map((p) => <li key={p.rider + p.customer + p.n + p.coins}><div><b>{p.rider} for {p.customer}</b><small>{many(p.n, 'trip')}, {num(p.coins)} coins</small></div></li>)}</ul>
      </section>
    </>
  )
}

function Rider({ x, days, act, open, toggle, call }: { x: AdminRider; days: number; act: Do; open: boolean; toggle: () => void; call: Call }) {
  return (
    <li>
      <div><b>{x.name}</b>{x.barred ? <em>Paused</em> : !x.signed ? <em className="off-duty">Quit</em> : x.here && x.duty ? <em className="on">On duty</em> : x.here && <em className="off-duty">Here, off duty</em>}
        <small>{x.rating.n ? `${ratingText(x.rating)} ★ from ${many(x.rating.n, 'rating')}` : 'No ratings yet'} · {many(x.trips, 'trip')} and {num(x.pay)} coins {days === 1 ? 'today' : `in ${days} days`}</small>
        <small>In all {many(x.done, 'trip')}, {num(x.earned)} coins with {num(x.tips)} in tips{x.quits > 0 && `, gave up ${num(x.quits)}`}</small>
        <small>{x.email ?? 'No ID, plays as a guest'} · wallet {x.wallet}</small>
        <small>Since {when(x.since)}{x.last ? `, last trip ${when(x.last)}` : ''}</small></div>
      <div className="acts">
        <button className="btn" aria-expanded={open} onClick={toggle}>{open ? 'Hide trips' : 'See trips'}</button>
        {x.barred ? <button className="btn" onClick={() => act({ action: 'riderBar', id: x.wallet, on: false }, `${x.name} can ride again.`)}>Let back</button>
          : <Sure label="Pause rider" ask="Tap to pause" onClick={() => act({ action: 'riderBar', id: x.wallet, on: true }, `${x.name} cannot take trips until you let them back.`)} />}
      </div>
      {open && <>
        <form className="line" onSubmit={(e) => { e.preventDefault(); const n = Number(new FormData(e.currentTarget).get('n')); if (n) act({ action: 'coins', id: x.wallet, amount: n }, `${num(n)} coins for ${x.name}.`); e.currentTarget.reset() }}><input name="n" type="number" step={1} aria-label={`Coins for ${x.name}`} placeholder="Bonus coins, minus to take" required /><button className="btn">Give</button></form>
        <Trips x={x} call={call} act={act} />
      </>}
    </li>
  )
}

function Trips({ x, call, act }: { x: AdminRider; call: Call; act: Do }) {
  const [list, setList] = useState<RiderTrip[] | null>(null)
  // Again when they finish one, or stars come in or go
  useEffect(() => { void call(`?rider=${encodeURIComponent(x.wallet)}`).then(async (r) => { if (r.ok) setList((await r.json() as { trips: RiderTrip[] }).trips) }, () => {}) }, [call, x.wallet, x.done, x.rating.n])
  if (!list) return <p className="small">Loading…</p>
  if (!list.length) return <p className="small">No trips in the last 60 days.</p>
  return (
    <ul className="list trips">{list.map((t) => (
      <li key={t.id}><div><b>{t.kind === 'food' ? t.what : `Ride to ${t.what}`}</b><small>For {t.customer}, {num(t.metres)} m · {when(t.ts)}</small><small>{num(t.fare)} coins{t.tip > 0 && ` and a ${t.tip} coin tip`} · {t.stars ? `${t.stars} ★` : 'not rated'}</small></div>
        {t.stars > 0 && <Sure label="Remove stars" ask="Tap to remove" onClick={() => act({ action: 'unrate', id: t.id }, 'Those stars no longer count.')} />}</li>
    ))}</ul>
  )
}

function Daily({ list }: { list: RidersReport['daily'] }) {
  const every = Math.ceil(list.length / 4)
  return (
    <>
      <p className="legend"><span><i className="s0" />Food</span><span><i className="s1" />Rides</span></p>
      <Bars label="Trips each day" bars={list.map((d, i) => ({ key: d.day, name: dayName(d.day), parts: [d.food, d.ride], tip: `${dayName(d.day)}: ${num(d.food)} food, ${many(d.ride, 'ride')}, ${num(d.coins)} coins`, tick: (list.length - 1 - i) % every === 0 }))} />
      <details><summary>As a table</summary><table><thead><tr><th>Day</th><th>Food</th><th>Rides</th><th>Coins</th></tr></thead><tbody>{[...list].reverse().map((d) => <tr key={d.day}><td>{dayName(d.day)}</td><td>{num(d.food)}</td><td>{num(d.ride)}</td><td>{num(d.coins)}</td></tr>)}</tbody></table></details>
    </>
  )
}

interface Bar { key: number; name: string; parts: number[]; tip: string; tick: boolean }
/** Stacked bars. Hovering, tapping or tabbing to one says what it is on the line above. */
function Bars({ bars, label }: { bars: Bar[]; label: string }) {
  const [at, setAt] = useState<number | null>(null)
  const total = (b: Bar) => b.parts.reduce((a, n) => a + n, 0)
  const top = Math.max(1, ...bars.map(total))
  const best = bars.reduce((a, b) => (total(b) > total(a) ? b : a), bars[0])
  const said = bars.find((b) => b.key === at)
  return (
    <figure className="bars" onPointerLeave={() => setAt(null)}>
      <figcaption>{said?.tip ?? (total(best) ? `Most: ${best.tip}` : 'Nothing in these days.')}</figcaption>
      <div role="group" aria-label={label}>{bars.map((b) => (
        <button type="button" key={b.key} aria-label={b.tip} className={b.key === at ? 'at' : undefined} onPointerEnter={() => setAt(b.key)} onFocus={() => setAt(b.key)} onBlur={() => setAt(null)} onClick={() => setAt(b.key)}>
          <span>{b.parts.map((n, i) => n > 0 && <i key={i} className={`s${i}`} style={{ height: `${(n / top) * 100}%` }} />)}</span>
          <small>{b.tick && b.name}</small>
        </button>
      ))}</div>
    </figure>
  )
}
