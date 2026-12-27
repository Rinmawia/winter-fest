import { type InSky, type Weather, type WeatherKind, HOUR, IST, dice, istDay, moonAt, moonPhase, morningMist, pickOn, sunAt } from '@winter-fest/shared'
import * as THREE from 'three'
import { filming } from './filming.ts'
import { serverNow } from './runtime.ts'
import { get, set } from './store.ts'

/**
 * What the sky over the fest is like right now: where the sun is over Aizawl, how light it is, the colors,
 * mist, clouds and rain. Worked out a few times a second by stepSky and read by everything that is lit.
 */
const ask = new URLSearchParams(location.search)
/** To see another time or weather, on your own screen only: `?sky=16:35` (that time in India, today) and `?weather=rain`. */
const wanted = /^(\d{1,2}):(\d{2})$/.exec(ask.get('sky') ?? '')
const asked = ask.get('weather') as WeatherKind | null
let shift: number | null = null
export function skyNow(): number {
  const now = serverNow()
  if (!wanted) return now
  shift ??= istDay(now) + (Number(wanted[1]) + Number(wanted[2]) / 60) * HOUR - now
  return now + shift
}

const { smoothstep: smooth, lerp } = THREE.MathUtils
const srgb = (c: string) => { const n = parseInt(c.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255) }

/** The colors by how high the sun stands. Dusk goes the way it does over the hills of Mizoram: gold, then orange and pink, then violet. */
const KEYS = [
  // sun, straight up, a third up, the horizon, the horizon under the sun, the air at the ground, clouds towards the sun and away from it, light from the sky and from the ground
  [-16, '#081a1c', '#0d1c30', '#3a2f45', '#3a2f45', '#081a1c', '#2a2f45', '#141c2c', '#c3d3f2', '#34435c'],
  [-9, '#0b1c38', '#27305e', '#5a3f6c', '#94495c', '#161f34', '#6a4560', '#262a48', '#c0c6ee', '#3a4260'],
  [-4.5, '#1d3266', '#5b4c8e', '#b2617e', '#ff7440', '#4b3f5e', '#ff7f5c', '#5a4a78', '#cdb4dc', '#5a4a62'],
  [-0.5, '#36558f', '#9c7aa6', '#ee9478', '#ff9636', '#a27c86', '#ffa467', '#8f7396', '#f0c6c0', '#7a6468'],
  [4, '#4877b4', '#b9a9bb', '#f8c592', '#ffc050', '#cdb2a4', '#ffdaa6', '#a99cae', '#fbe0cb', '#8a7a70'],
  [12, '#4486cc', '#9fc3e0', '#e6e0d2', '#fff0c8', '#ccd8de', '#fffaf0', '#c3ccd8', '#e6effb', '#90908a'],
  [32, '#2f78c8', '#84b8e6', '#cfe3f1', '#e6f1f8', '#c9dcea', '#ffffff', '#cdd7e2', '#dcebff', '#93958e'],
].map(([alt, ...c]) => ({ alt: alt as number, c: (c as string[]).map(srgb) }))
const NAMES = ['top', 'mid', 'low', 'glow', 'fog', 'cloudLit', 'cloudDark', 'above', 'below'] as const
type Colors = Record<(typeof NAMES)[number], THREE.Vector3>

/** Where the little light falls from while the moon is down: high over the right shoulder of someone who faces the stage. */
const NIGHT_LIGHT = new THREE.Vector3(-30, 50, 20).normalize()
/** Lower than this the shadows would run across the whole ground. */
const LOWEST = 9
const LIGHTS = [[0, srgb('#ff8a48')], [7, srgb('#ffc88a')], [24, srgb('#fff3df')]] as const
const MOONLIGHT = srgb('#bcd2ff')

export const sky = {
  /** Degrees above the horizon. */
  alt: -60,
  /** The ways to the sun and the moon. North is behind the stage. */
  sun: new THREE.Vector3(0, -1, 0),
  moon: new THREE.Vector3(0, 1, 0),
  /** 1 at night, when lamps show, to 0 by day. */
  dark: 1,
  /** 0 at night to 1 by day. */
  day: 0,
  /** The one light that throws shadows, sun or moon: where it comes from, how strong, 0 to 1, and its color. */
  from: NIGHT_LIGHT.clone(),
  sunny: 0,
  moony: 1,
  light: MOONLIGHT.clone(),
  cloud: 0.3,
  mist: 0,
  /** Mist down in the valleys, which stays longer than up here on the ridge. */
  valley: 0,
  rain: 0,
  thunder: 0,
  /** Km/h. */
  wind: 5,
  /** As they are on screen, not in linear light. */
  color: Object.fromEntries(NAMES.map((n) => [n, new THREE.Vector3()])) as Colors,
}
if (import.meta.env.DEV) (window as unknown as { sky: typeof sky }).sky = sky

const RAD = Math.PI / 180
export const toward = (out: THREE.Vector3, { alt, az }: InSky) =>
  out.set(Math.sin(az * RAD) * Math.cos(alt * RAD), Math.sin(alt * RAD), -Math.cos(az * RAD) * Math.cos(alt * RAD))

/** Clouds, rain and thunder for each kind of weather, for when the forecast's own numbers are not there. */
const KINDS: Record<WeatherKind, [cloud: number, rain: number, fog: number]> = {
  clear: [0.05, 0, 0], fair: [0.25, 0, 0], partly: [0.5, 0, 0], cloudy: [0.9, 0, 0], fog: [0.5, 0, 0.9], drizzle: [0.85, 0.25, 0], rain: [0.95, 0.6, 0], heavy: [1, 1, 0], thunder: [1, 0.9, 0],
}
/** The weather for the sky: what an admin picked, else the real one, or a quiet winter day while it is not known. Old news counts for three hours. */
function weather(now: number) {
  const w = get().weather
  const real = w && Math.abs(serverNow() - w.made) < 3 * HOUR ? w.now : null
  const pick = asked && asked in KINDS ? null : pickOn(get().skyPick, serverNow())
  const kind = asked && asked in KINDS ? asked : (pick?.kind ?? real?.kind)
  if (!kind) return { cloud: 0.15 + 0.3 * dice(Math.floor((now + IST) / HOUR / 24), 9), rain: 0, fog: 0, thunder: 0, wind: 5, picked: false }
  const [cloud, rain, fog] = KINDS[kind]
  const own = !asked && !pick && real
  return { cloud: own ? own.cloud / 100 : cloud, rain, fog: Math.max(fog, own ? own.fog / 100 : 0), thunder: kind === 'thunder' ? 1 : 0, wind: own ? own.wind : 8, picked: pick !== null }
}

const EVERY_MS = 200
/** The light only moves in steps, or the edges of shadows would never lie still. */
const LIGHT_MS = 10_000
let last = -Infinity
let lit = -Infinity
/** For the film page, which goes from one day to another: what comes next is there at once, not over half a minute. */
export function jumpSky() { last = lit = -Infinity }
const grey = new THREE.Vector3()
const white = new THREE.Vector3()
export function stepSky() {
  const t = performance.now()
  if (t - last < EVERY_MS) return
  const first = last === -Infinity
  // Weather comes in over about half a minute
  const k = first ? 1 : Math.min(1, (t - last) / 12_000)
  last = t
  const now = skyNow()
  const s = sunAt(now)
  const alt = (sky.alt = s.alt)
  toward(sky.sun, s)
  const m = moonAt(now)
  toward(sky.moon, m)

  const w = weather(now)
  const calm = lerp(1, 0.5, smooth(w.wind, 8, 25)) * (1 - 0.5 * w.rain)
  // Picked weather is just that: morning mist only comes with the real one
  const mist = (at: number) => (w.picked ? 0 : morningMist(at))
  const morning = mist(now)
  sky.cloud += (w.cloud - sky.cloud) * k
  sky.rain += (w.rain - sky.rain) * k
  sky.wind += (w.wind - sky.wind) * k
  sky.mist += (Math.max(morning * calm, w.fog * 0.9) - sky.mist) * k
  sky.valley += (Math.max(Math.min(1, morning * 1.5), mist(now - 0.75 * HOUR), w.fog, w.rain * 0.5) - sky.valley) * k
  sky.thunder = w.thunder

  sky.day = smooth(alt, -8, 10)
  sky.dark = 1 - smooth(alt, -8, 1)
  const open = 1 - 0.75 * smooth(sky.cloud, 0.45, 1)
  sky.sunny = smooth(alt, -1.5, 14) * open * (1 - 0.6 * sky.mist)
  // Moonlight is as the moon is tonight: weak while it stands low, thin or behind clouds. The stars and the towns always give a little
  sky.moony = smooth(-alt, 3, 10) * (0.22 + 0.78 * smooth(m.alt, -1, 16) * moonPhase(now).lit ** 1.5 * open * (1 - 0.6 * sky.mist))
  if (first || t - lit > LIGHT_MS) {
    lit = t
    if (alt < -2.5) toward(sky.from, { alt: Math.max(m.alt, LOWEST), az: m.az }).lerp(NIGHT_LIGHT, 1 - smooth(m.alt, -3, 5)).normalize()
    else toward(sky.from, { alt: Math.max(alt, LOWEST), az: s.az })
  }
  if (alt < -2.5) sky.light.copy(MOONLIGHT)
  else {
    const [a, b, c] = LIGHTS
    if (alt < b[0]) sky.light.copy(a[1]).lerp(b[1], smooth(alt, a[0], b[0]))
    else sky.light.copy(b[1]).lerp(c[1], smooth(alt, b[0], c[0]))
  }

  let i = 0
  while (i < KEYS.length - 2 && alt > KEYS[i + 1].alt) i++
  const [a, b] = [KEYS[i], KEYS[i + 1]]
  const f = Math.max(0, Math.min(1, (alt - a.alt) / (b.alt - a.alt)))
  // Under a closed cover there is not much color left
  const dull = 0.85 * smooth(sky.cloud, 0.55, 1)
  NAMES.forEach((n, j) => {
    const c = sky.color[n].copy(a.c[j]).lerp(b.c[j], f)
    const l = c.x * 0.3 + c.y * 0.55 + c.z * 0.15
    const by = n === 'above' || n === 'below' ? dull * 0.6 : n === 'fog' ? dull * 0.7 * sky.day : dull
    // Rain clouds are darker by day. At night the town lights them from below
    c.lerp(grey.set(l * 0.96, l, l * 1.05).multiplyScalar(1 - 0.22 * sky.rain * sky.day), by)
  })
  // Mist is as white as the light that falls into it
  const lightIn = lerp(0.16, 0.9, smooth(alt, -9, 6))
  white.set(lightIn * 0.98, lightIn, lightIn * 1.03).lerp(sky.color.low, 0.22)
  sky.color.fog.lerp(white, 0.9 * smooth(sky.mist, 0, 0.6))
}

/** Asks for the weather now and every quarter of an hour, while the page is in view. The film page shows moments from other days. */
const AGAIN_MS = 15 * 60_000
export function followWeather(): () => void {
  if (filming.on) return () => {}
  let had = -Infinity
  const load = async () => {
    if (document.hidden || performance.now() - had < AGAIN_MS - 1000) return
    had = performance.now()
    const r = await fetch('/api/weather').catch(() => null)
    const w = r?.ok ? ((await r.json().catch(() => null)) as Weather | null) : null
    if (w?.now) set({ weather: w })
    // Try again sooner
    else had -= AGAIN_MS - 120_000
  }
  void load()
  const timer = setInterval(() => void load(), 60_000)
  document.addEventListener('visibilitychange', load)
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', load) }
}
