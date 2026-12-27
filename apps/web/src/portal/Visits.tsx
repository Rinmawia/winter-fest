import { AREAS, type CoinKind, DEEDS, type FestStats, VISIT_KEEP_DAYS, VISIT_LENGTHS, VISIT_RANGES, type VisitDay, type VisitLog, type VisitReport, type VisitRow } from '@winter-fest/shared'
import { useCallback, useEffect, useState } from 'react'
import { Bars, HeatMap, Ranks, Week, dayName, hourName, many, num, percent, spell, when } from './charts.tsx'

type Call = (path: string, init?: RequestInit) => Promise<Response>
const POLL_MS = 15_000
const RANGES: Record<(typeof VISIT_RANGES)[number], string> = { 1: 'Today', 7: '7 days', 30: '30 days', 90: '90 days' }
const DEVICE_NAMES: Record<string, string> = { phone: 'Phone', tablet: 'Tablet', computer: 'Computer' }
const COINS: Record<CoinKind, string> = {
  buy: 'Top-ups', super: 'Super chats', superBack: 'Super chats given back', refund: 'Refunds', admin: 'Given or taken by an admin', join: 'First visit gift', signup: 'Making an ID', daily: 'Daily coins', record: 'High scores', blast: 'Block Blast hourly prize',
  item: 'Items, outfits and pets', war: 'Gel Blaster War', spin: 'Prize wheel', stall: 'Stall fees', stallBack: 'Stall fees given back', ad: 'Ads', adBack: 'Ads given back', decor: 'Stall decorations', social: 'Discord, sharing and Instagram', charity: 'Thanks for donating', music: 'Song requests',
  api: 'Api’s ice cream', job: 'Food orders and rides', jobBack: 'Orders and rides given back', fare: 'Rider pay', late: 'Late night bonus', tip: 'Tips given', tipPay: 'Tips received', cheer: 'Coins given to dancers', cheerPay: 'Coins dancers got', fish: 'Fish sold to the Store', festive: 'Christmas and New Year gift', thleng: 'Dawhthlak Zan gifts',
}
let regions: Intl.DisplayNames | null = null
const countryName = (code: string) => { try { return (regions ??= new Intl.DisplayNames('en', { type: 'region' })).of(code) ?? code } catch { return code } }
const lengthName = (i: number) => (i === 0 ? 'Under 1 min' : i === VISIT_LENGTHS.length ? `Over ${VISIT_LENGTHS[i - 1]} min` : `${VISIT_LENGTHS[i - 1]} to ${VISIT_LENGTHS[i]} min`)

type Page = 'Overview' | 'People' | 'Places' | 'Activity' | 'Every visit'

/** Who comes to the fest, when, from where, and what they do there. */
export function Visits({ sub, call, stats }: { sub: Page; call: Call; stats?: FestStats }) {
  const [days, setDays] = useState<number>(7)
  const [r, setR] = useState<VisitReport | null>(null)
  const [old, setOld] = useState(false)
  const every = sub === 'Every visit'
  useEffect(() => {
    if (every) return
    let on = true
    const load = async () => {
      const x = await call(`?visits=${days}`).catch(() => null)
      const v = x?.ok ? await x.json() as VisitReport : null
      if (!on) return
      // A server older than this page answers with the overview
      setOld(!v?.sum)
      if (v?.sum) setR(v)
    }
    void load()
    const t = setInterval(() => { if (!document.hidden) void load() }, POLL_MS)
    return () => { on = false; clearInterval(t) }
  }, [call, days, every])
  if (every) return <Every call={call} />
  if (!r) return <p>{old ? 'The game server did not send any numbers. It may need the newest version.' : 'Loading…'}</p>
  return (
    <>
      <div className="seg four" role="group" aria-label="Which days">{VISIT_RANGES.map((n) => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>{RANGES[n]}</button>)}</div>
      {sub === 'Overview' ? <Overview r={r} /> : sub === 'People' ? <People r={r} /> : sub === 'Places' ? <Places r={r} /> : <Activity r={r} stats={stats} />}
      <p className="small">Counted since {when(r.since)}, by the day in India. Admins and bots are left out. One person is one ID, or one browser for guests. Records are deleted after {VISIT_KEEP_DAYS} days.</p>
    </>
  )
}

function Tiles({ all }: { all: (readonly [string, string, string?])[] }) {
  return <dl className="stats">{all.map(([k, v, more]) => <div key={k}><dt>{k}</dt><dd>{v}</dd>{more && <small>{more}</small>}</div>)}</dl>
}
const tick = (i: number, n: number) => (n - 1 - i) % Math.ceil(n / 4) === 0
const daysAre = (list: VisitDay[], parts: (d: VisitDay) => number[], tip: (d: VisitDay) => string) => list.map((d, i) => ({ key: d.day, name: dayName(d.day), parts: parts(d), tip: `${dayName(d.day)}: ${tip(d)}`, tick: tick(i, list.length) }))

function Overview({ r }: { r: VisitReport }) {
  const { sum, was } = r
  const ago = r.days === 1 ? 'yesterday' : `the ${r.days} days before`
  // Today is not over, so it is not held against a whole yesterday
  const than = (now: number, then?: number) => (!then || r.days === 1 ? undefined : now === then ? `Same as ${ago}` : `${now > then ? '▲' : '▼'} ${Math.abs(Math.round(((now - then) / then) * 100))}% on ${ago}`)
  const each = (s: VisitReport['sum']) => (s.visits ? s.ms / s.visits : 0)
  return (
    <>
      <section className="card">
        <h2>{r.days === 1 ? 'Today' : `Last ${r.days} days`}</h2>
        <Tiles all={[
          ['People', num(sum.people), than(sum.people, was?.people)], ['Visits', num(sum.visits), than(sum.visits, was?.visits)], ['New people', num(sum.fresh), than(sum.fresh, was?.fresh)],
          ['Average visit', spell(each(sum)), was ? than(each(sum), each(was)) : undefined], ['Typical visit', spell(sum.middle), 'Half stayed longer'], ['Time inside, all together', spell(sum.ms), than(sum.ms, was?.ms)],
          ['Most at once', num(sum.peak), than(sum.peak, was?.peak)], ['Left within a minute', percent(sum.short, sum.visits), `${num(sum.short)} of ${many(sum.visits, 'visit')}`], ['Signed in with an ID', percent(sum.ids, sum.people), many(sum.ids, 'person', 'people')],
        ]} />
      </section>
      <div className="cols">
        <section className="card">
          <h2>Here right now</h2>
          <p className="small">{many(r.now.people, 'person', 'people')} inside, by where they are.</p>
          <Ranks none="Nobody is inside." rows={r.now.areas.map((a) => ({ key: a.id, name: AREAS[a.id], n: a.people, says: num(a.people) }))} />
        </section>
        <section className="card">
          <h2>From the page to the fest</h2>
          <p className="small">Browser tabs that opened tlangmi.co, and those that went inside.</p>
          <Ranks rows={sum.opens ? [{ key: 'o', name: 'Opened the page', n: sum.opens, says: num(sum.opens) }, { key: 'w', name: 'Went inside', n: sum.went, says: `${num(sum.went)}, ${percent(Math.min(sum.went, sum.opens), sum.opens)}` }] : []} />
        </section>
        {r.days === 1 ? (
          <section className="card"><h2>Most people at once, by hour</h2>
            <Bars label="Most people at once, by hour" bars={r.today.map((n, h) => ({ key: h, name: hourName(h), parts: [n], tip: `${hourName(h)}: ${many(n, 'person', 'people')} at once`, tick: h % 6 === 0 }))} /></section>
        ) : (
          <>
            <section className="card"><h2>People each day</h2>
              <p className="legend"><span><i className="s0" />Been before</span><span><i className="s1" />New</span></p>
              <Bars label="People each day" bars={daysAre(r.daily, (d) => [Math.max(0, d.people - d.fresh), d.fresh], (d) => `${many(d.people, 'person', 'people')}, ${num(d.fresh)} new, ${many(d.visits, 'visit')}`)} /></section>
            <section className="card"><h2>Average visit each day</h2>
              <Bars label="Average visit each day" bars={daysAre(r.daily, (d) => [d.visits ? d.ms / d.visits : 0], (d) => (d.visits ? `${spell(d.ms / d.visits)} a visit` : 'no visits'))} /></section>
            <section className="card"><h2>Most people at once</h2>
              <Bars label="Most people at once each day" bars={daysAre(r.daily, (d) => [d.peak], (d) => `${many(d.peak, 'person', 'people')} at once`)} /></section>
          </>
        )}
        {r.days > 1 && <section className="card"><h2>When people are here</h2><p className="small">Each square is one hour of the week, India time. Brighter means more people inside.</p><Week rows={r.week} /></section>}
      </div>
      {r.days > 1 && <section className="card"><details><summary>Every day as a table</summary><div className="wide-table"><table><thead><tr>{['Day', 'People', 'New', 'Visits', 'Average', 'At once', 'Opened', 'Went in'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{[...r.daily].reverse().map((d) => <tr key={d.day}><td>{dayName(d.day)}</td><td>{num(d.people)}</td><td>{num(d.fresh)}</td><td>{num(d.visits)}</td><td>{d.visits ? spell(d.ms / d.visits) : '–'}</td><td>{num(d.peak)}</td><td>{num(d.opens)}</td><td>{num(d.went)}</td></tr>)}</tbody></table></div></details></section>}
    </>
  )
}

function People({ r }: { r: VisitReport }) {
  const all = r.sum.people
  const share = (list: { name: string; people: number }[], name = (s: string) => s) => list.map((x) => ({ key: x.name, name: name(x.name), n: x.people, says: `${num(x.people)}, ${percent(x.people, all)}` }))
  const today = Math.floor((Date.now() + 5.5 * 3_600_000) / 86_400_000)
  return (
    <div className="cols">
      <section className="card"><h2>What brought them</h2><p className="small">The site or app they came from. Direct is a typed address, a saved page, or an app that does not say. To tell posts apart, share links like tlangmi.co/?utm_source=poster.</p>
        <Ranks rows={r.sources.map((s) => ({ key: s.name, name: s.name, n: s.people, says: many(s.people, 'person', 'people'), more: s.opens ? `Opened ${many(s.opens, 'time')}, went inside ${num(s.went)}` : undefined }))} /></section>
      <section className="card"><h2>How often they come</h2><p className="small">People by how many different days they came{r.days === 1 ? '. Pick more days to see this' : ` in the last ${r.days} days`}.</p>
        <Ranks rows={all && r.days > 1 ? ['1 day', '2 days', '3 or 4 days', '5 days or more'].map((name, i) => ({ key: name, name, n: r.often[i], says: `${num(r.often[i])}, ${percent(r.often[i], all)}` })) : []} /></section>
      <section className="card"><h2>Do new people come back?</h2><p className="small">Of everyone who came for the first time on a day, how many were here again.</p>
        {r.back.length ? <table><thead><tr><th>First came</th><th>New</th><th>Next day</th><th>Within 7 days</th></tr></thead><tbody>{r.back.map((b) => <tr key={b.day}><td>{dayName(b.day)}</td><td>{num(b.fresh)}</td><td>{b.day < today ? `${num(b.next)}, ${percent(b.next, b.fresh)}` : '–'}</td><td>{b.day < today ? `${num(b.week)}, ${percent(b.week, b.fresh)}${b.day + 7 >= today ? ' so far' : ''}` : '–'}</td></tr>)}</tbody></table> : <p className="small">Nobody new in these days.</p>}</section>
      {r.days > 1 && <section className="card"><h2>New people each day</h2><p className="small">Counted by the first visit gift, so this also covers the days before visits were counted.</p>
        <Bars label="New people each day" bars={r.joins.map((d, i) => ({ key: d.day, name: dayName(d.day), parts: [d.people], tip: `${dayName(d.day)}: ${many(d.people, 'new person', 'new people')}`, tick: tick(i, r.joins.length) }))} /></section>}
      <section className="card"><h2>Countries</h2><p className="small">Worked out from the connection, so a VPN shows another country.</p><Ranks rows={share(r.countries, countryName)} /></section>
      <section className="card"><h2>Towns</h2><p className="small">Only a rough guess. Mobile networks often show the city their network runs through.</p><Ranks rows={share(r.towns)} /></section>
      <section className="card"><h2>Devices</h2><Ranks rows={share(r.devices, (n) => DEVICE_NAMES[n] ?? n)} /><p className="small">{many(r.app, 'person', 'people')} opened it from the home screen, like an app.</p></section>
      <section className="card"><h2>Systems and browsers</h2><Ranks rows={share(r.systems)} /><h3>Browsers</h3><Ranks rows={share(r.browsers)} /></section>
    </div>
  )
}

function Places({ r }: { r: VisitReport }) {
  const time = r.areas.reduce((a, x) => a + x.ms, 0)
  return (
    <>
      <section className="card"><h2>Where people spend their time</h2><p className="small">The whole fest from above. Brighter squares had people in them for longer. Tap one to see what it is.</p><HeatMap cells={r.heat} /></section>
      <div className="cols">
        <section className="card"><h2>Time in each place</h2><Ranks rows={r.areas.map((a) => ({ key: a.id, name: AREAS[a.id] ?? a.id, n: a.ms, says: spell(a.ms), more: `${percent(a.ms, time)} of all time, ${many(a.people, 'person', 'people')}, ${spell(a.ms / Math.max(1, a.people))} each` }))} /></section>
        <section className="card"><h2>Stalls people opened</h2><p className="small">Everyone who opened a stall, except its owner.</p><Ranks rows={r.stalls.map((s, i) => ({ key: s.name + i, name: s.name, n: s.people, says: many(s.people, 'person', 'people') }))} /></section>
      </div>
    </>
  )
}

function Activity({ r, stats: st }: { r: VisitReport; stats?: FestStats }) {
  const used = r.coins.filter((c) => c.used).sort((a, b) => b.used - a.used)
  const got = r.coins.filter((c) => c.got).sort((a, b) => b.got - a.got)
  return (
    <>
      <div className="cols">
        <section className="card"><h2>What people do</h2><p className="small">How many people did each thing at least once.</p>
          <Ranks rows={r.deeds.map((d) => ({ key: d.id, name: DEEDS[d.id] ?? d.id, n: d.people, says: `${num(d.people)}, ${percent(d.people, r.sum.people)}`, more: many(d.times, 'time') }))} /></section>
        <section className="card"><h2>How long they stay</h2>
          <Ranks rows={r.sum.visits ? r.lengths.map((n, i) => ({ key: String(i), name: lengthName(i), n, says: `${many(n, 'visit')}, ${percent(n, r.sum.visits)}` })) : []} /></section>
        <section className="card"><h2>What coins were used for</h2><Ranks rows={used.map((c) => ({ key: c.kind, name: COINS[c.kind] ?? c.kind, n: c.used, says: num(c.used) }))} /></section>
        <section className="card"><h2>Where coins came from</h2><Ranks rows={got.map((c) => ({ key: c.kind, name: COINS[c.kind] ?? c.kind, n: c.got, says: num(c.got) }))} /></section>
      </div>
      {st && <section className="card"><h2>The fest so far</h2><p className="small">The same numbers as the stats board by the entrance, with admins in them.</p>
        <Tiles all={([['Here now', st.online], ['Most today', st.peak], ['Came today', st.today], ['Have ever come', st.visitors], ['IDs', st.accounts], ['Wishes', st.wishes], ['Wishes today', st.wishesToday], ['Super chats today', st.supersToday], ['Live stalls', st.stalls]] as const).map(([k, v]) => [k, num(v)] as const)} /></section>}
    </>
  )
}

/** One line for each visit, newest first, with where they went and what they did. */
function Every({ call }: { call: Call }) {
  const [q, setQ] = useState('')
  const [log, setLog] = useState<VisitLog | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)
  const get = useCallback(async (before = 0) => {
    const x = await call(`?visits=log&q=${encodeURIComponent(q)}&before=${before}`).catch(() => null)
    const v = x?.ok ? await x.json() as VisitLog : null
    return v?.rows ? v : null
  }, [call, q])
  useEffect(() => {
    let on = true
    // Not a request for every letter typed
    const t = setTimeout(() => void get().then((v) => { if (on) { setFailed(!v); if (v) setLog(v) } }), 250)
    return () => { on = false; clearTimeout(t) }
  }, [get])
  const more = async () => {
    const v = await get(log!.rows.at(-1)!.id)
    setFailed(!v)
    if (v) setLog((l) => l && { rows: [...l.rows, ...v.rows], more: v.more })
  }
  return (
    <section className="card">
      <h2>Every visit</h2>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email or wallet ID" aria-label="Search visits by name, email or wallet ID" />
      {failed ? <p className="small">The game server did not send the visits. It may need the newest version.</p> : !log && <p className="small">Loading…</p>}
      {log && !log.rows.length && <p className="small">{q ? 'No visits by anybody like that.' : 'No visits counted yet.'}</p>}
      <ul className="list">{log?.rows.map((v) => <Visit key={v.id} v={v} open={open === v.id} toggle={() => setOpen(open === v.id ? null : v.id)} all={() => { setOpen(null); setQ(v.wallet) }} />)}</ul>
      {log?.more && <button className="btn" onClick={() => void more()}>Show older visits</button>}
    </section>
  )
}
function Visit({ v, open, toggle, all }: { v: VisitRow; open: boolean; toggle: () => void; all: () => void }) {
  const on = [DEVICE_NAMES[v.dev], [v.os, v.br].filter(Boolean).join(', '), v.app && 'opened as an app', v.src !== 'Direct' && `from ${v.src}`].filter(Boolean).join(' · ')
  return (
    <li>
      <div><b>{v.name}</b>{v.here && <em className="on">Here now</em>}{v.first && <em className="off-duty">First visit</em>}
        <small>{when(v.start)}, stayed {spell(v.ms)}</small>
        {on && <small>{on}</small>}
        {!open && v.areas.length > 0 && <small>{v.areas.slice(0, 3).map(([a]) => AREAS[a] ?? a).join(', ')}</small>}</div>
      <button className="btn" aria-expanded={open} onClick={toggle}>{open ? 'Less' : 'More'}</button>
      {open && <div className="visit">
        <h3>Where they were</h3><Ranks none="Not counted yet." rows={v.areas.map(([a, ms]) => ({ key: a, name: AREAS[a] ?? a, n: ms, says: spell(ms) }))} />
        <h3>What they did</h3><Ranks none="Only looked around." rows={v.deeds.map(([d, n]) => ({ key: d, name: DEEDS[d] ?? d, n, says: many(n, 'time') }))} />
        <small>{v.email ?? 'No ID, plays as a guest'} · wallet {v.wallet}</small>
        <button className="btn" onClick={all}>All their visits</button>
      </div>}
    </li>
  )
}
