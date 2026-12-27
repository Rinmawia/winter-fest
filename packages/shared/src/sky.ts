/**
 * The sky over the fest is the one over Aizawl (Rin, 2026-12-26): the sun and the moon stand where they do
 * there right now, and the weather is the real one. Everything here follows from the server's clock, so
 * everybody sees the same sky at the same moment.
 */
export const AIZAWL = { lat: 23.7307, lon: 92.7173 }

const RAD = Math.PI / 180
const DAY = 86_400_000
export const HOUR = 3_600_000
/** India is this far ahead of UTC, all year. */
export const IST = 5.5 * HOUR
/** Hours since midnight in India, with the minutes behind the point. */
export const istHour = (now: number) => ((((now + IST) % DAY) + DAY) % DAY) / HOUR
/** Midnight in India at the start of that day. */
export const istDay = (now: number) => Math.floor((now + IST) / DAY) * DAY - IST

/** Where something stands in the sky, in degrees: above the horizon, and from north by way of east. */
export interface InSky { alt: number; az: number }

const { sin, cos, tan, asin, atan2, acos } = Math
const TILT = 23.4397 * RAD
const daysOf = (now: number) => now / DAY - 0.5 + 2440588 - 2451545
const sidereal = (d: number, lon: number) => (280.16 + 360.9856235 * d + lon) * RAD
/** From the ecliptic to right ascension and declination. */
const toEquator = (l: number, b: number) => ({
  ra: atan2(sin(l) * cos(TILT) - tan(b) * sin(TILT), cos(l)),
  dec: asin(sin(b) * cos(TILT) + cos(b) * sin(TILT) * sin(l)),
})
function stand(now: number, { ra, dec }: { ra: number; dec: number }, at: { lat: number; lon: number }): InSky {
  const phi = at.lat * RAD
  const h = sidereal(daysOf(now), at.lon) - ra
  return {
    alt: asin(sin(phi) * sin(dec) + cos(phi) * cos(dec) * cos(h)) / RAD,
    az: (atan2(sin(h), cos(h) * sin(phi) - tan(dec) * cos(phi)) / RAD + 180 + 360) % 360,
  }
}
function sunPlace(d: number) {
  const m = (357.5291 + 0.98560028 * d) * RAD
  const l = m + (1.9148 * sin(m) + 0.02 * sin(2 * m) + 0.0003 * sin(3 * m)) * RAD + 102.9372 * RAD + Math.PI
  return toEquator(l, 0)
}
function moonPlace(d: number) {
  const m = (134.963 + 13.064993 * d) * RAD
  const f = (93.272 + 13.22935 * d) * RAD
  return toEquator((218.316 + 13.176396 * d) * RAD + 6.289 * RAD * sin(m), 5.128 * RAD * sin(f))
}
/** Good to about a tenth of a degree. */
export const sunAt = (now: number, at = AIZAWL) => stand(now, sunPlace(daysOf(now)), at)
/** Good to about a degree, which is less than its own size in our sky. */
export const moonAt = (now: number, at = AIZAWL) => stand(now, moonPlace(daysOf(now)), at)
/** A fixed place among the stars, in degrees of right ascension and declination. */
export const starAt = (now: number, ra: number, dec: number, at = AIZAWL) => stand(now, { ra: ra * RAD, dec: dec * RAD }, at)
/** How much of the moon is lit, 0 to 1, and whether that is still growing. */
export function moonPhase(now: number): { lit: number; growing: boolean } {
  const d = daysOf(now)
  const s = sunPlace(d)
  const m = moonPlace(d)
  const apart = acos(Math.max(-1, Math.min(1, sin(s.dec) * sin(m.dec) + cos(s.dec) * cos(m.dec) * cos(s.ra - m.ra))))
  return { lit: (1 - cos(apart)) / 2, growing: sin(m.ra - s.ra) > 0 }
}

/** The sun's middle is this low when its upper edge touches the horizon, as the air lifts its picture. */
const EDGE = -0.833
/** Sunrise and sunset on the day in India that `now` is in. */
export function sunTimes(now: number, at = AIZAWL): { rise: number; set: number } {
  const from = istDay(now)
  const cross = (a: number, b: number) => {
    const up = sunAt(b, at).alt > EDGE
    for (let i = 0; i < 24; i++) {
      const mid = (a + b) / 2
      if (sunAt(mid, at).alt > EDGE === up) b = mid
      else a = mid
    }
    return Math.round((a + b) / 2)
  }
  const noon = from + 11.8 * HOUR
  return { rise: cross(from, noon), set: cross(noon, from + 23.9 * HOUR) }
}

/** A number from 0 to 1 that is the same for everybody. */
export function dice(n: number, salt = 0): number {
  let t = (Math.imul(n | 0, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const smooth = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** How misty mornings are, month by month: most in winter, when clear nights cool the valleys. */
const MISTY = [1, 0.9, 0.6, 0.4, 0.35, 0.4, 0.4, 0.4, 0.5, 0.7, 0.9, 1]
/** When the mist has gone, in hours after midnight. Nights are longest and it stays longest in December. */
const GONE = [9.5, 9.2, 8.5, 8, 7.5, 7.5, 7.5, 7.5, 8, 8.3, 8.8, 10]
/**
 * Morning mist, 0 to 1. The nearest airport with ten winters of fog on record is Agartala (IMD, Mausam):
 * there it mostly forms between 3:30 and 6:30 in India and clears by 8:30 in November, 9:30 in January and
 * February, and 10:30 in December. No such record was found for Mizoram itself. Some mornings have less.
 */
export function morningMist(now: number): number {
  const day = new Date(now + IST)
  const month = day.getUTCMonth()
  const h = istHour(now)
  const gone = GONE[month]
  const luck = 0.6 + 0.4 * dice(Math.floor((now + IST) / DAY), 5)
  return MISTY[month] * luck * smooth(h, 3.5, 6.2) * (1 - smooth(h, gone - 2, gone + 0.3))
}

/** What the sky is doing. */
export type WeatherKind = 'clear' | 'fair' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'heavy' | 'thunder'
export const WEATHER_NAMES: Record<WeatherKind, string> = {
  clear: 'Clear', fair: 'Mostly clear', partly: 'Partly cloudy', cloudy: 'Cloudy', fog: 'Fog', drizzle: 'Light rain', rain: 'Rain', heavy: 'Heavy rain', thunder: 'Thunderstorm',
}
export const isWeather = (k: unknown): k is WeatherKind => typeof k === 'string' && Object.hasOwn(WEATHER_NAMES, k)
/** Weather an admin put over the fest instead of the real one. The time of day stays the real one. */
export interface SkyPick { kind: WeatherKind; /** When the real weather comes back, or null for not by itself. */ until: number | null }
export const pickOn = (p: SkyPick | null | undefined, now: number): SkyPick | null => (p && (p.until === null || now < p.until) ? p : null)
/** The longest an admin can set it for, other than until it is changed. */
export const PICK_MAX_MIN = 24 * 60
export interface WeatherNow {
  kind: WeatherKind
  /** °C, percent, percent, km/h, degrees the wind comes from, percent, and mm in the hour. */
  temp: number
  cloud: number
  humidity: number
  wind: number
  windFrom: number
  fog: number
  rain: number
}
export interface WeatherHour { at: number; kind: WeatherKind; temp: number; rain: number }
/** `at` is midnight in India. */
export interface WeatherDay { at: number; kind: WeatherKind; low: number; high: number; rain: number }
export interface Weather {
  /** When the forecast was made. */
  made: number
  now: WeatherNow
  hours: WeatherHour[]
  days: WeatherDay[]
  towns: { name: string; kind: WeatherKind; temp: number }[]
}
/** The first is the one whose sky the fest has. */
export const TOWNS = [
  { name: 'Aizawl', ...AIZAWL },
  { name: 'Lunglei', lat: 22.8833, lon: 92.7333 },
  { name: 'Champhai', lat: 23.4566, lon: 93.3282 },
  { name: 'Serchhip', lat: 23.3417, lon: 92.8502 },
  { name: 'Kolasib', lat: 24.2246, lon: 92.676 },
  { name: 'Mamit', lat: 23.9254, lon: 92.49 },
  { name: 'Lawngtlai', lat: 22.531, lon: 92.895 },
  { name: 'Siaha', lat: 22.487, lon: 92.976 },
] as const

/** What crosses the sky now and then. One of each kind at a time, the same for everybody. */
export interface Crossing { /** 0 to 1 on its way over. */ k: number; seed: number }
const crossing = (every: number, takes: number, chance: number, salt: number) => (now: number): Crossing | null => {
  const n = Math.floor(now / every)
  if (dice(n, salt) > chance) return null
  const from = dice(n, salt + 1) * (every - takes)
  const k = (now - n * every - from) / takes
  return k >= 0 && k < 1 ? { k, seed: n } : null
}
/** One about every two and a half minutes. */
export const shootingStar = crossing(100_000, 1100, 0.65, 20)
/** Many more of them far from the town's lights, up on Sakawrhmuituai Tlang: one about every 12 seconds, somewhere in the sky (Rin). */
export const hillStar = crossing(9000, 1100, 0.75, 25)
/** One about every six minutes. */
export const airplane = crossing(300_000, 75_000, 0.85, 30)
/** One about every minute and a half, near enough to hear their wings. */
export const flock = crossing(80_000, 42_000, 0.85, 40)

/**
 * The airliner over the peak of Sakawrhmuituai Tlang: at every quarter of an hour, day and night (Rin, 2026-12-27).
 * How long it takes from one end of the sky to the other, and how long a piece of its trails lasts.
 */
export const PEAK_PLANE = { every: 15 * 60_000, takes: 210_000, trail: 240_000 }
/** `age` is how long ago it came up, in ms; its trails are still there for a while after it has gone. */
export function peakPlane(now: number): { age: number; seed: number } | null {
  const seed = Math.floor(now / PEAK_PLANE.every)
  const age = now - seed * PEAK_PLANE.every
  return age < PEAK_PLANE.takes + PEAK_PLANE.trail ? { age, seed } : null
}
