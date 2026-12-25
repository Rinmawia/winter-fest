import { type Weather, type WeatherDay, type WeatherHour, type WeatherKind, type WeatherNow, HOUR, TOWNS, istDay } from '@winter-fest/shared'

/**
 * The real weather in Mizoram, from MET Norway (api.met.no): free, also for a site that earns money, as long as we
 * say who we are, name them where it shows (the Weather app does) and never ask again before a forecast runs out.
 * The hub asks once for everybody, so players never talk to MET Norway themselves.
 */
export interface WeatherEnv { /** Only tests change it. */ WEATHER_API?: string }

/** Their rules want the site's name and where to reach it (Rin said yes, 2026-12-26). */
const WHO = 'tlangmi.co/1.0 https://tlangmi.co'
/** Not more often than this, whatever they say. */
const LEAST_MS = 30 * 60_000
/** After a failure. */
const RETRY_MS = 10 * 60_000

interface Details { air_temperature?: number; cloud_area_fraction?: number; relative_humidity?: number; wind_speed?: number; wind_from_direction?: number; fog_area_fraction?: number }
interface Period { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number; air_temperature_max?: number; air_temperature_min?: number } }
interface Step { time: string; data: { instant: { details: Details }; next_1_hours?: Period; next_6_hours?: Period; next_12_hours?: Period } }
export interface Forecast { properties?: { meta?: { updated_at?: string }; timeseries?: Step[] } }

/** Their picture's name, like `partlycloudy_night` or `heavyrainshowersandthunder_day`. */
export function kindOf(symbol: string | undefined): WeatherKind {
  const s = (symbol ?? '').replace(/_.*$/, '')
  if (s.includes('thunder')) return 'thunder'
  // Snow does not fall there. Should they ever say so, it is rain here
  if (/rain|sleet|snow/.test(s)) return s.startsWith('heavy') ? 'heavy' : s.startsWith('light') ? 'drizzle' : 'rain'
  if (s === 'fog') return 'fog'
  if (s === 'clearsky') return 'clear'
  if (s === 'fair') return 'fair'
  return s === 'partlycloudy' ? 'partly' : 'cloudy'
}
const RANK: WeatherKind[] = ['clear', 'fair', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'heavy', 'thunder']
const r1 = (n: number) => Math.round(n * 10) / 10

/** The step that `now` is in. */
const stepAt = (all: Step[], now: number) => all.findLast((s) => Date.parse(s.time) <= now) ?? all[0]
const near = ({ data: d }: Step) => d.next_1_hours ?? d.next_6_hours ?? d.next_12_hours

/** One town's forecast in the shape the page wants. Null when it makes no sense. */
export function read(f: Forecast | null, now: number): Omit<Weather, 'towns'> | null {
  const all = f?.properties?.timeseries?.filter((s) => Number.isFinite(Date.parse(s.time)) && Number.isFinite(s.data?.instant?.details?.air_temperature)) ?? []
  if (!all.length) return null
  const s = stepAt(all, now)
  const d = s.data.instant.details
  const hours: WeatherHour[] = all.filter((x) => x.data.next_1_hours && Date.parse(x.time) > now - HOUR).slice(0, 24).map((x) => ({
    at: Date.parse(x.time), kind: kindOf(near(x)?.summary?.symbol_code), temp: r1(x.data.instant.details.air_temperature!), rain: r1(x.data.next_1_hours!.details?.precipitation_amount ?? 0),
  }))
  const byDay = new Map<number, Step[]>()
  for (const x of all) { const at = istDay(Date.parse(x.time)); byDay.set(at, [...(byDay.get(at) ?? []), x]) }
  const days: WeatherDay[] = []
  for (const [at, steps] of byDay) {
    if (at < istDay(now)) continue
    const temps: number[] = []
    const seen = new Map<WeatherKind, number>()
    let rain = 0
    // Steps come every hour at first and every six later, and each counts for the time until the next
    for (const x of steps) {
      temps.push(x.data.instant.details.air_temperature!)
      const p = x.data.next_1_hours ?? x.data.next_6_hours
      if (!p) continue
      if (!x.data.next_1_hours) for (const t of [p.details?.air_temperature_max, p.details?.air_temperature_min]) if (Number.isFinite(t)) temps.push(t!)
      rain += p.details?.precipitation_amount ?? 0
      const h = new Date(Date.parse(x.time) + 5.5 * HOUR).getUTCHours()
      // What it is like while people are up
      if (h >= 5 && h < 20) { const k = kindOf(p.summary?.symbol_code); seen.set(k, (seen.get(k) ?? 0) + (x.data.next_1_hours ? 1 : 6)) }
    }
    // Too little of the last day is known, and by evening little of today is left
    if (steps.length < 3 && days.length) continue
    const kind = [...seen].sort((a, b) => b[1] - a[1] || RANK.indexOf(b[0]) - RANK.indexOf(a[0]))[0]?.[0] ?? kindOf(near(steps[0])?.summary?.symbol_code)
    days.push({ at, kind: rain >= 1 && RANK.indexOf(kind) < RANK.indexOf('drizzle') ? 'drizzle' : kind, low: Math.round(Math.min(...temps)), high: Math.round(Math.max(...temps)), rain: r1(rain) })
  }
  return {
    made: Date.parse(f?.properties?.meta?.updated_at ?? '') || now,
    now: {
      kind: kindOf(near(s)?.summary?.symbol_code), temp: r1(d.air_temperature!), cloud: Math.round(d.cloud_area_fraction ?? 30), humidity: Math.round(d.relative_humidity ?? 70),
      wind: r1((d.wind_speed ?? 0) * 3.6), windFrom: Math.round(d.wind_from_direction ?? 0), fog: Math.round(d.fog_area_fraction ?? 0), rain: r1(s.data.next_1_hours?.details?.precipitation_amount ?? 0),
    },
    hours, days: days.slice(0, 8),
  }
}

/** Kept in the hub's memory, one forecast for each town. */
export class WeatherDesk {
  private kept: { f: Forecast | null; until: number; since: string | null }[] = TOWNS.map(() => ({ f: null, until: 0, since: null }))
  private busy: Promise<unknown> | null = null
  private env: WeatherEnv
  constructor(env: WeatherEnv) { this.env = env }

  private async ask(i: number) {
    const mine = this.kept[i]
    const { lat, lon } = TOWNS[i]
    const r = await fetch(`${this.env.WEATHER_API || 'https://api.met.no'}/weatherapi/locationforecast/2.0/complete?lat=${lat}&lon=${lon}`, {
      headers: { 'user-agent': WHO, ...(mine.since && { 'if-modified-since': mine.since }) }, signal: AbortSignal.timeout(10_000),
    }).catch(() => null)
    const now = Date.now()
    if (r?.ok) {
      const f = (await r.json().catch(() => null)) as Forecast | null
      if (read(f, now)) { mine.f = f; mine.since = r.headers.get('last-modified') }
    } else if (r?.status !== 304) {
      console.error('MET Norway said', r?.status ?? 'nothing')
      mine.until = now + RETRY_MS
      return
    }
    // A bit later than allowed, and not every town at once the next time
    mine.until = Math.max(Date.parse(r.headers.get('expires') ?? '') || 0, now + LEAST_MS) + Math.random() * 5 * 60_000
  }

  /** Right now, as far as it is known without waiting. Asks again when it is time, for the next one who wants it. */
  now(): WeatherNow | undefined {
    void this.get()
    return read(this.kept[0].f, Date.now())?.now
  }

  async get(): Promise<Weather | null> {
    const due = this.kept.flatMap((k, i) => (Date.now() >= k.until ? [i] : []))
    if (due.length) await (this.busy ??= Promise.all(due.map((i) => this.ask(i))).finally(() => { this.busy = null }))
    const now = Date.now()
    const main = read(this.kept[0].f, now)
    if (!main) return null
    const towns = TOWNS.flatMap(({ name }, i) => { const w = read(this.kept[i].f, now); return w ? [{ name, kind: w.now.kind, temp: w.now.temp }] : [] })
    return { ...main, towns }
  }
}
