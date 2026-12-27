import { type SkyPick, WEATHER_NAMES, type WeatherKind, sunAt } from '@winter-fest/shared'
import { useState } from 'react'
import { WeatherIcon } from '../ui/WeatherIcon.tsx'

const KINDS = Object.keys(WEATHER_NAMES) as WeatherKind[]
const LONG = [[0, 'Until I change it'], [30, '30 minutes'], [60, '1 hour'], [180, '3 hours'], [360, '6 hours'], [720, '12 hours']] as const
const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** Puts another weather over the fest for everybody. The time of day is left alone. */
export function SkyWeather({ o, act }: { o: { skyPick?: SkyPick | null; weather?: WeatherKind | null }; act: (body: object, done?: string) => void }) {
  const [mins, setMins] = useState(0)
  const pick = o.skyPick ?? null
  const night = sunAt(Date.now()).alt < -0.8
  const real = o.weather ? WEATHER_NAMES[o.weather].toLowerCase() : null
  return (
    <section className="card">
      <h2>Weather</h2>
      <p className="small">Changes the sky for everyone in the fest, over about half a minute. Day and night, the sun and the moon stay on the real time. Choose how long, then tap the weather.</p>
      <p>{pick ? `You set ${WEATHER_NAMES[pick.kind].toLowerCase()}${pick.until ? ` until ${clock(pick.until)}` : ''}.` : 'The fest has the real weather of Aizawl.'}{real && ` In Aizawl it is ${real}.`}</p>
      <label className="field"><span>How long</span><select value={mins} onChange={(e) => setMins(Number(e.target.value))}>{LONG.map(([m, name]) => <option key={m} value={m}>{name}</option>)}</select></label>
      <div className="stalls skies" role="group" aria-label="Weather over the fest">
        {KINDS.map((k) => <button key={k} aria-pressed={pick?.kind === k} onClick={() => act({ action: 'weather', id: k, mins }, `The weather is changing to ${WEATHER_NAMES[k].toLowerCase()}.`)}><WeatherIcon kind={k} night={night} size={28} />{WEATHER_NAMES[k]}</button>)}
      </div>
      <button className="btn" disabled={!pick} onClick={() => act({ action: 'weather' }, 'The real weather is coming back.')}>Back to the real weather</button>
    </section>
  )
}
