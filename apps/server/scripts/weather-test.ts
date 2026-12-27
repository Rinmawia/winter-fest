/**
 * Checks the weather: what is asked of MET Norway, how often, and what players get. It serves a made-up forecast on
 * :9997, so run the server with `npm run dev -w @winter-fest/server -- --var WEATHER_API:http://127.0.0.1:9997`.
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { HOUR, TOWNS, type Weather, istDay } from '@winter-fest/shared'
import { type Forecast, kindOf, read } from '../src/weather.ts'
import { HOST, TestPlayer } from './client.ts'

let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)

assert.deepEqual(['clearsky_night', 'fair_day', 'partlycloudy_day', 'cloudy', 'fog', 'lightrain', 'rainshowers_day', 'heavyrain', 'heavyrainandthunder', undefined].map(kindOf),
  ['clear', 'fair', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'heavy', 'thunder', 'cloudy'])
ok('every picture name has a kind')

/** Hourly for two and a half days, then every six hours, as theirs is. */
function forecast(now: number): Forecast {
  const start = Math.floor(now / HOUR) * HOUR
  const times = [...Array.from({ length: 60 }, (_, i) => start + i * HOUR), ...Array.from({ length: 28 }, (_, i) => (Math.ceil((start + 60 * HOUR) / (6 * HOUR)) + i) * 6 * HOUR)]
  return { properties: { meta: { updated_at: new Date(now - 0.5 * HOUR).toISOString() }, timeseries: times.map((t, i) => {
    const h = ((t + 5.5 * HOUR) % (24 * HOUR)) / HOUR
    const symbol = h > 4 && h < 9 ? 'fog' : 'fair_day'
    return { time: new Date(t).toISOString(), data: {
      instant: { details: { air_temperature: 14 - 5 * Math.cos(((h - 2) / 24) * 2 * Math.PI), cloud_area_fraction: 22.4, relative_humidity: 81.2, wind_speed: 1.5, wind_from_direction: 48, fog_area_fraction: symbol === 'fog' ? 70 : 0 } },
      ...(i < 60 && { next_1_hours: { summary: { symbol_code: symbol }, details: { precipitation_amount: 0 } } }),
      next_6_hours: { summary: { symbol_code: 'fair_day' }, details: { precipitation_amount: 0, air_temperature_max: 20.2, air_temperature_min: 8.6 } },
    } }
  }) } }
}
const w = read(forecast(Date.now()), Date.now())!
assert.equal(w.hours.length, 24)
assert.ok(w.days.length >= 7 && w.days[0].at === istDay(Date.now()))
assert.ok(w.days.every((d, i) => d.low < d.high && (!i || d.at - w.days[i - 1].at === 24 * HOUR)))
assert.equal(read({ properties: { timeseries: [] } }, Date.now()), null)
assert.equal(read(null, Date.now()), null)
ok('a forecast turns into now, 24 hours and a week')

const asked: { url: string; who: string }[] = []
const theirs = createServer((q, r) => {
  asked.push({ url: q.url!, who: q.headers['user-agent'] ?? '' })
  r.writeHead(200, { 'content-type': 'application/json', expires: new Date(Date.now() + 30 * 60_000).toUTCString(), 'last-modified': new Date().toUTCString() })
  r.end(JSON.stringify(forecast(Date.now())))
}).listen(9997)
const get = async () => (await (await fetch(`http://${HOST}/api/weather`)).json()) as Weather
const [a] = await Promise.all([get(), get(), get()])
assert.deepEqual(a.towns.map((t) => t.name), TOWNS.map((t) => t.name))
assert.deepEqual([a.now.cloud, a.now.wind, a.now.humidity], [22, 5.4, 81])
await get()
assert.equal(asked.length, TOWNS.length)
assert.ok(asked.every((q) => q.who === 'tlangmi.co/1.0 https://tlangmi.co' && /lat=\d+\.\d{1,4}&lon=\d+\.\d{1,4}$/.test(q.url)))
ok('each town is asked for once however many look, signed with our name')

const url = `http://${HOST}/parties/festival/main`
const headers = { authorization: 'Bearer dev' }
const admin = async (body: object) => (await (await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) })).json()) as { ok: boolean }
const overview = async () => (await (await fetch(url, { headers })).json()) as { skyPick: unknown; weather: string }
await admin({ action: 'weather' })
const a1 = new TestPlayer('Early', [0, 0, 20, 0, 0])
await a1.ready
assert.equal(a1.welcome.skyPick, null)
assert.ok((await admin({ action: 'weather', id: 'heavy' })).ok)
assert.deepEqual((await a1.wait('skyPick')).pick, { kind: 'heavy', until: null })
const late = new TestPlayer('Late', [0, 0, 20, 0, 0])
await late.ready
assert.deepEqual(late.welcome.skyPick, { kind: 'heavy', until: null })
const o = await overview()
assert.deepEqual([o.skyPick, o.weather], [{ kind: 'heavy', until: null }, a.now.kind])
assert.equal((await get()).now.kind, a.now.kind)
ok('an admin picks the weather for everybody, also who comes later, and the forecast stays the real one')
assert.ok((await admin({ action: 'weather', id: 'fog', mins: 0.02 })).ok)
assert.ok(Math.abs((await a1.wait('skyPick', (m) => m.pick?.kind === 'fog')).pick!.until! - Date.now() - 1200) < 1000)
await new Promise((r) => setTimeout(r, 1500))
assert.equal((await overview()).skyPick, null)
ok('it ends by itself when its time is over')
assert.equal((await admin({ action: 'weather', id: 'toString' })).ok, false)
assert.equal((await admin({ action: 'weather', id: 'rain', mins: 99999 })).ok, false)
assert.equal((await fetch(url, { method: 'POST', body: JSON.stringify({ action: 'weather', id: 'rain' }) })).status, 401)
await admin({ action: 'weather', id: 'rain' })
await admin({ action: 'weather' })
await a1.wait('skyPick', (m) => m.pick === null)
ok('nonsense and strangers are refused, and the real weather can be brought back')
a1.close()
late.close()
theirs.close()
