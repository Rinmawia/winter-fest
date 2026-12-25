import { type WeatherDay, type WeatherKind, WEATHER_NAMES, istDay, istHour, moonPhase, sunAt, sunTimes } from '@winter-fest/shared'
import { type ComponentType, type ReactNode, useEffect, useState } from 'react'
import { skyNow } from '../lib/sky.ts'
import { useStore } from '../lib/store.ts'

/** Drawn in color, as weather is read by its picture. */
export function WeatherIcon({ kind, night = false, size = 24 }: { kind: WeatherKind; night?: boolean; size?: number }) {
  const sun = (x: number, y: number, r: number) => night
    ? <path d={`M${x + r * 0.95} ${y + r * 0.3}a${r} ${r} 0 1 1 ${-r * 1.25} ${-r * 1.25}a${r * 0.8} ${r * 0.8} 0 0 0 ${r * 1.25} ${r * 1.25}z`} fill="#f7ecc0" />
    : <><circle cx={x} cy={y} r={r} fill="#ffc94a" />{Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return <path key={i} d={`M${x + Math.cos(a) * r * 1.35} ${y + Math.sin(a) * r * 1.35}L${x + Math.cos(a) * r * 1.75} ${y + Math.sin(a) * r * 1.75}`} stroke="#ffc94a" strokeWidth="1.5" strokeLinecap="round" /> })}</>
  const cloud = (fill: string, dy = 0) => <path transform={`translate(0 ${dy})`} d="M7 18.500a4 4 0 0 1-.4-8A5.500 5.500 0 0 1 17 9.700a4.400 4.400 0 0 1 .3 8.800z" fill={fill} />
  const drops = (n: number) => Array.from({ length: n }, (_, i) => <path key={i} d={`M${8 + i * (8 / (n - 1))} 18.300l-1.100 3`} stroke="#6fc3ff" strokeWidth="1.600" strokeLinecap="round" />)
  const art: Record<WeatherKind, ReactNode> = {
    clear: sun(12, 12, 5), fair: <>{sun(11, 10.5, 4.600)}<path d="M13.500 19a2.500 2.500 0 0 1 0-5 3.300 3.300 0 0 1 6.200.3 2.400 2.400 0 0 1-.2 4.700z" fill="#e6eef5" /></>,
    partly: <>{sun(8.500, 8, 3.700)}{cloud('#e6eef5', 1)}</>, cloudy: cloud('#cbd6e0'),
    fog: <>{cloud('#cbd6e0', -4)}<path d="M4 17.500h16M6.500 21h11" stroke="#cbd6e0" strokeWidth="1.700" strokeLinecap="round" /></>,
    drizzle: <>{cloud('#cbd6e0', -3)}{drops(2)}</>, rain: <>{cloud('#b4c2cf', -3)}{drops(3)}</>, heavy: <>{cloud('#93a3b3', -3)}{drops(5)}</>,
    thunder: <>{cloud('#93a3b3', -3)}<path d="M12.800 13l-3 5h2.500l-1 4.500 4-6h-2.600l1.600-3.500z" fill="#ffd34d" /></>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">{art[kind]}</svg>
}

const IN_INDIA = { timeZone: 'Asia/Kolkata' } as const
const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { ...IN_INDIA, hour: 'numeric', minute: '2-digit' })
const FROM = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']
const isNight = (at: number) => sunAt(at).alt < -0.8
function moonName(now: number) {
  const { lit, growing } = moonPhase(now)
  if (lit < 0.03) return 'New moon'
  if (lit > 0.97) return 'Full moon'
  if (lit > 0.45 && lit < 0.55) return growing ? 'First quarter' : 'Last quarter'
  return `${growing ? 'Waxing' : 'Waning'} ${lit < 0.5 ? 'crescent' : 'gibbous'}`
}
/** The page is as light as the sky over it. */
const sceneOf = (now: number, kind?: WeatherKind) => {
  const { alt } = sunAt(now)
  if (alt < -8) return 'night'
  if (alt < 6) return istHour(now) < 12 ? 'dawn' : 'dusk'
  return kind && ['cloudy', 'fog', 'drizzle', 'rain', 'heavy', 'thunder'].includes(kind) ? 'grey' : 'day'
}

export function WeatherApp({ Bar }: { Bar: ComponentType<{ title: string }> }) {
  const w = useStore((s) => s.weather)
  const [now, setNow] = useState(skyNow)
  useEffect(() => {
    const t = setInterval(() => setNow(skyNow()), 20_000)
    return () => clearInterval(t)
  }, [])
  const today = istDay(now)
  const sun = sunTimes(now)
  const days = w?.days.filter((d) => d.at >= today) ?? []
  const lows = Math.min(...days.map((d) => d.low))
  const span = Math.max(1, Math.max(...days.map((d) => d.high)) - lows)
  const name = (d: WeatherDay) => (d.at === today ? 'Today' : new Date(d.at).toLocaleDateString('en-IN', { ...IN_INDIA, weekday: 'short' }))
  return (
    <div className={`weather-app in-${sceneOf(now, w?.now.kind)}`}>
      <Bar title="Weather" />
      <div className="weather">
        <header>
          <h3>Aizawl</h3>
          {w ? (
            <>
              <strong>{Math.round(w.now.temp)}°</strong>
              <p><WeatherIcon kind={w.now.kind} night={isNight(now)} />{WEATHER_NAMES[w.now.kind]}</p>
              {days[0] && <small>Rest of today {days[0].low}° to {days[0].high}°</small>}
            </>
          ) : <p className="none">The forecast is not here yet. It comes by itself once the fest can reach the weather service.</p>}
        </header>
        {w && w.hours.length > 0 && (
          <ol className="wx-hours" aria-label="Hour by hour">
            {w.hours.map((h, i) => <li key={h.at}><small>{i ? new Date(h.at).toLocaleTimeString('en-IN', { ...IN_INDIA, hour: 'numeric' }) : 'Now'}</small><WeatherIcon kind={h.kind} night={isNight(h.at + 1_800_000)} /><b>{Math.round(h.temp)}°</b>{h.rain >= 0.1 && <em>{h.rain} mm</em>}</li>)}
          </ol>
        )}
        <section className="wx-sun">
          <SunPath now={now} rise={sun.rise} set={sun.set} />
          <p><span><small>Sunrise</small><b>{clock(sun.rise)}</b></span><span><small>Sunset</small><b>{clock(sun.set)}</b></span><span><small>Moon</small><b>{moonName(now)}</b></span></p>
        </section>
        {days.length > 0 && (
          <section><h4>Next days</h4>
            <ol className="wx-days">{days.map((d) => (
              <li key={d.at}><b>{name(d)}</b><WeatherIcon kind={d.kind} size={22} /><small>{d.low}°</small><i><u style={{ left: `${((d.low - lows) / span) * 100}%`, right: `${100 - ((d.high - lows) / span) * 100}%` }} /></i><span>{d.high}°</span></li>
            ))}</ol>
          </section>
        )}
        {w && (
          <section className="wx-facts">
            <p><small>Humidity</small><b>{w.now.humidity}%</b></p>
            <p><small>Wind</small><b>{Math.round(w.now.wind)} km/h</b><small>from the {FROM[Math.round(w.now.windFrom / 45) % 8]}</small></p>
            <p><small>Clouds</small><b>{w.now.cloud}%</b></p>
            <p><small>Rain this hour</small><b>{w.now.rain} mm</b></p>
          </section>
        )}
        {w && w.towns.length > 1 && (
          <section><h4>Around Mizoram</h4>
            <ul className="wx-towns">{w.towns.map((t) => <li key={t.name}><b>{t.name}</b><WeatherIcon kind={t.kind} night={isNight(now)} size={22} /><span>{Math.round(t.temp)}°</span></li>)}</ul>
          </section>
        )}
        <p className="wx-from">The sky over the fest follows this weather.{w && <> Forecast by <a href="https://api.met.no/" target="_blank" rel="noreferrer">MET Norway</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>), made at {clock(w.made)}.</>}</p>
      </div>
    </div>
  )
}

/** Where the sun is on its way over the day. */
function SunPath({ now, rise, set }: { now: number; rise: number; set: number }) {
  const y = (x: number) => 44 - Math.sin(((x - 20) / 200) * Math.PI) * 34
  const k = (now - rise) / (set - rise)
  const x = 20 + k * 200
  return (
    <svg viewBox="0 0 240 56" aria-hidden="true">
      <path d={`M20 44${Array.from({ length: 40 }, (_, i) => `L${25 + i * 5} ${y(25 + i * 5)}`).join('')}`} fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="2" strokeDasharray="3 4" />
      <path d="M4 44h232" stroke="#fff" strokeOpacity=".35" />
      {k > 0 && k < 1 && <><circle cx={x} cy={y(x)} r="11" fill="#ffd76a" opacity=".3" /><circle cx={x} cy={y(x)} r="6" fill="#ffd76a" /></>}
    </svg>
  )
}

/** For the phone's home screen, next to the date. */
export function WeatherLine() {
  const now = useStore((s) => s.weather?.now)
  return now ? <>, {Math.round(now.temp)}°</> : null
}
