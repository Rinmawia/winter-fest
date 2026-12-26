import { APPS, AREAS, DEEDS, type WellDay, indiaDay } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { send } from '../lib/net.ts'
import { useStore } from '../lib/store.ts'
import { Ranks, dayName, many, spell } from '../portal/charts.tsx'

const RANGES = { 1: 'Today', 7: '7 days', 30: '30 days' } as const
type Range = keyof typeof RANGES
/** Lists stop here until asked for the rest. */
const FEW = 5
const time = (ms: number) => (ms >= 60_000 ? spell(ms) : ms ? 'Under 1 min' : 'No time')
const add = <K extends string>(lists: [K, number][][]) => {
  const all = new Map<K, number>()
  for (const [k, n] of lists.flat()) all.set(k, (all.get(k) ?? 0) + n)
  return [...all].sort((a, b) => b[1] - a[1])
}
const longDay = (day: number) => new Date(day * 86_400_000).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })

/** My own screen time in the fest, and where it went. The game server counts it, see its visits.ts. */
export function Wellbeing() {
  const well = useStore((s) => s.well)
  const [range, setRange] = useState<Range>(1)
  const [picked, setPicked] = useState<number | null>(null)
  const [late, setLate] = useState(false)
  useEffect(() => {
    send({ t: 'wellbeing' })
    const t = setTimeout(() => setLate(true), 6000)
    return () => clearTimeout(t)
  }, [])
  if (!well) return <p className="hint" role="status">{late ? 'Your screen time did not load. Go back and open this page again.' : 'Loading…'}</p>

  const today = indiaDay(Date.now())
  const nameOf = (day: number) => (day === today ? 'Today' : day === today - 1 ? 'Yesterday' : longDay(day))
  const days = well.days.slice(-range)
  const one = range === 1 ? days[0] : days.find((d) => d.day === picked)
  const shown = one ? [one] : days
  const ms = shown.reduce((a, d) => a + d.ms, 0)
  const came = shown.filter((d) => d.ms > 0).length
  const visits = shown.reduce((a, d) => a + d.visits, 0)
  const areas = add(shown.map((d) => d.areas)).filter(([, n]) => n >= 1000)
  const apps = add(shown.map((d) => d.apps ?? [])).filter(([, n]) => n >= 1000)
  const appsDay = indiaDay(well.appsSince ?? Date.now())
  const deeds = add(shown.map((d) => d.deeds))
  const about = !ms ? (one && one.day < indiaDay(well.since) ? 'Visits were not counted yet.' : 'You were not at the fest.') : one ? many(visits, 'visit') : `${many(came, 'day')} at the fest, ${time(ms / came)} a day on average`
  return (
    <>
      <div className="seg" role="group" aria-label="Which days">{([1, 7, 30] as const).map((n) => <button key={n} aria-pressed={n === range} onClick={() => { setRange(n); setPicked(null) }}>{RANGES[n]}</button>)}</div>
      <div className="well-time" aria-live="polite"><span>{one ? nameOf(one.day) : `Last ${range} days`}</span><b>{time(ms)}</b><small>{about}</small></div>
      {range > 1 && <Days days={days} picked={picked} pick={(d) => setPicked(d === picked ? null : d)} nameOf={nameOf} />}
      {ms > 0 && (
        <>
          <h3>Apps you used</h3>
          <Top key={`p${range}${picked}`} none={shown[shown.length - 1].day < appsDay ? 'Time in apps was not counted yet.' : 'Nothing yet. Open an app on your phone, and it shows here.'} rows={apps.map(([k, n]) => ({ key: k, name: APPS[k] ?? k, n, says: spell(n) }))} />
          {apps.length > 0 && shown[0].day < appsDay && <p className="hint">Time in apps is counted since {dayName(appsDay)}.</p>}
          <h3>Where you were</h3>
          <Top key={`a${range}${picked}`} none="Nothing yet." rows={areas.map(([k, n]) => ({ key: k, name: AREAS[k] ?? k, n, says: spell(n) }))} />
          <h3>What you did</h3>
          <Top key={`d${range}${picked}`} none="Nothing yet. Play a game, send a snap or visit a stall, and it shows here." rows={deeds.map(([k, n]) => ({ key: k, name: (DEEDS[k] ?? k).replace('their', 'your'), n, says: many(n, 'time') }))} />
        </>
      )}
      <p className="hint">Counted since {dayName(indiaDay(well.since))}, by the day in India. Other players cannot see this.</p>
    </>
  )
}

function Top({ rows, none }: Parameters<typeof Ranks>[0]) {
  const [all, setAll] = useState(false)
  return <><Ranks rows={all ? rows : rows.slice(0, FEW)} none={none} />{rows.length > FEW && <button className="btn" onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${rows.length}`}</button>}</>
}

/** A bar a day. Tapping one shows that day below, and tapping it again goes back to all of them. */
function Days({ days, picked, pick, nameOf }: { days: WellDay[]; picked: number | null; pick: (day: number) => void; nameOf: (day: number) => string }) {
  const top = Math.max(1, ...days.map((d) => d.ms))
  const week = days.length <= 7
  return (
    <div className="well-days" role="group" aria-label="Time each day. Pick one to see only that day">{days.map((d, i) => (
      <button key={d.day} aria-pressed={d.day === picked} aria-label={`${nameOf(d.day)}: ${time(d.ms)}`} title={`${nameOf(d.day)}: ${time(d.ms)}`} onClick={() => pick(d.day)}>
        <span>{d.ms > 0 && <i style={{ height: `${(d.ms / top) * 100}%` }} />}</span>
        <small>{week ? new Date(d.day * 86_400_000).toLocaleDateString([], { weekday: 'short', timeZone: 'UTC' }) : (days.length - 1 - i) % 10 === 0 ? dayName(d.day) : ''}</small>
      </button>
    ))}</div>
  )
}
