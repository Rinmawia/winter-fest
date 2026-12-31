/**
 * New Year fireworks (Rin, 2026-12-30): for the first hour of 1 January 2027 a show goes up across the fest,
 * from behind the stage, along the hedge between the park and the carnival, and from the crest around the
 * peak of Sakawrhmuituai Tlang. Everybody works the show out from the server's clock, like the drones and
 * the rides, so all see the same one. Fireworks lie around every place on the map to pick up as well.
 * All by the clock in India.
 */
import { hill } from './park.ts'
import { RN, RN_ROAD } from './ramhlun.ts'
import { RIVER_PATH, WATER } from './river.ts'
import { HOUR, IST, dice } from './sky.ts'
import { TLANG_PEAK, TRAIL } from './tlang.ts'
import { inArena, solidAt } from './world.ts'

/** Midnight in India, 1 January 2027, and the hour the show runs. */
export const NEW_YEAR_SHOW = {
  at: Date.UTC(2027, 0, 1) - IST,
  ms: HOUR,
  /** A beat is one step of the show: one shell, a volley now and then, and every last beat in the last minute. */
  beatMs: 700,
  /** The last minute goes out with a volley on every beat. */
  finaleMs: 60_000,
} as const

export const newYearShow = (now: number) => now >= NEW_YEAR_SHOW.at && now < NEW_YEAR_SHOW.at + NEW_YEAR_SHOW.ms

export interface ShowSpot {
  x: number
  y: number
  z: number
}

export interface ShowSite {
  id: 'stage' | 'divide' | 'peak'
  name: string
  spots: ShowSpot[]
  /** Upward speed of the shells, m/s. The shell bursts where the client's fuse runs out, about 0.7 to 1 s up. */
  up: [number, number]
  /** How far a shell may lean to the side, m/s. */
  lean: number
}

const round2 = (x: number) => Math.round(x * 100) / 100
const round1 = (x: number) => Math.round(x * 10) / 10

/** Behind the stage: a line across the back yard, clear of the zip line landing and the back fence. */
const STAGE_SPOTS: ShowSpot[] = [
  [-15, -12.8], [-10, -13.5], [-5, -12.3], [0, -13.8], [5, -12.4], [10, -13.2], [15, -12.9],
].map(([x, z]) => ({ x, y: 0.4, z }))

/**
 * Between the park and the carnival: just over the hedge that runs along x = -104, leaving the two gates at
 * z 1–7 and 47.5–53.5 clear. The hedge is 1.3 m high on the 4 m hill, so 2.2 m above the ground clears it.
 */
const DIVIDE_SPOTS: ShowSpot[] = [12, 20, 28, 36, 44, 60, 68, 76].map((z) => ({ x: -104, y: round2(hill(-104, z) + 2.2), z }))

/** Around the peak of Sakawrhmuituai Tlang: a ring 4 m out, clear of the mast just to the east. */
const PEAK_SPOTS: ShowSpot[] = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2
  const x = round2(TLANG_PEAK.x + Math.cos(a) * 4)
  const z = round2(TLANG_PEAK.z + Math.sin(a) * 4)
  return { x, y: round2(hill(x, z) + 0.5), z }
})

export const NEW_YEAR_SITES: ShowSite[] = [
  { id: 'stage', name: 'Behind the stage', spots: STAGE_SPOTS, up: [24, 26.5], lean: 3 },
  { id: 'divide', name: 'Between the park and the carnival', spots: DIVIDE_SPOTS, up: [23, 25.5], lean: 3.5 },
  { id: 'peak', name: 'Around the Tlang peak', spots: PEAK_SPOTS, up: [25, 28], lean: 2.5 },
]

export interface ShowRocket {
  /** Where the shell leaves from, and how fast it goes (m/s), as the firework message carries them. */
  p: [number, number, number]
  v: [number, number, number]
  hue: number
  style: number
}

function showRocket(site: ShowSite, beat: number, j: number): ShowRocket {
  const r = (salt: number) => dice(beat * 31 + j, salt)
  const spot = site.spots[Math.min(site.spots.length - 1, Math.floor(r(1) * site.spots.length))]
  // A little scatter round the spot, unless that would put the shell in something solid or into a slope; it leaves from the spot itself then
  const jx = round2(spot.x + (r(5) - 0.5) * 0.6)
  const jz = round2(spot.z + (r(6) - 0.5) * 0.6)
  const jy = round2(Math.max(spot.y, hill(jx, jz) + 0.5))
  const clear = !solidAt(jx, jy, jz)
  const up = site.up[0] + r(2) * (site.up[1] - site.up[0])
  const a = r(3) * Math.PI * 2
  const lean = site.lean * r(4)
  return {
    p: clear ? [jx, jy, jz] : [spot.x, spot.y, spot.z],
    v: [round2(Math.cos(a) * lean), round2(up), round2(Math.sin(a) * lean)],
    hue: Math.floor(r(7) * 360),
    style: Math.floor(r(8) * 4),
  }
}

const FINALE_BEAT = Math.ceil((NEW_YEAR_SHOW.ms - NEW_YEAR_SHOW.finaleMs) / NEW_YEAR_SHOW.beatMs)
const OPENING_BEATS = 4

/**
 * The rockets of beat `i` of the show, 0 being the first beat at midnight: one shell from the beat's site,
 * five on every 16th beat, six from all three sites on each of the first four beats, and four from all
 * three sites on every beat of the last minute. Every client works out the same rockets at the same time.
 */
export function newYearBeat(i: number): ShowRocket[] {
  const site = NEW_YEAR_SITES[i % NEW_YEAR_SITES.length]
  const opening = i < OPENING_BEATS
  const finale = i >= FINALE_BEAT
  const n = opening ? 6 : finale ? 4 : i % 16 === 15 ? 5 : 1
  const out: ShowRocket[] = []
  for (let j = 0; j < n; j++) {
    // The opening and the finale fire from all three sites in turn; other beats keep to the beat's own site.
    const from = opening || finale ? NEW_YEAR_SITES[(i + j) % NEW_YEAR_SITES.length] : site
    out.push(showRocket(from, i, j))
  }
  return out
}

export interface FireworkPlace {
  name: string
  /** Where its fireworks may lie: a circle round a point, on the Ramhlun road, along the hill trail, or down the riverside path. */
  at: { x: number; z: number; r: number } | 'ramhlun' | 'trail' | 'river'
}

/** Every place on the map where fireworks lie around during the New Year hour. The arena is left out: it is only open for matches. */
export const NEW_YEAR_PLACES: FireworkPlace[] = [
  { name: 'Fan pit', at: { x: 0, z: 20, r: 14 } },
  { name: 'Festival ground', at: { x: 0, z: 50, r: 7 } },
  { name: 'Market street west', at: { x: -45, z: 22, r: 7 } },
  { name: 'Market street east', at: { x: 45, z: 22, r: 7 } },
  { name: 'Arcade', at: { x: 21, z: 72.5, r: 6 } },
  { name: 'Wishing tree', at: { x: -44, z: 63, r: 6 } },
  { name: 'Photobooth', at: { x: -13.6, z: 68, r: 6 } },
  { name: 'Rewards and recharge', at: { x: 47, z: 62, r: 6 } },
  { name: 'Back yard', at: { x: 0, z: -13.5, r: 4.2 } },
  { name: 'Ngei Ngei Park', at: { x: -80, z: 45, r: 16 } },
  { name: 'Carnival', at: { x: -130, z: 30, r: 16 } },
  { name: 'Ramhlun North', at: 'ramhlun' },
  { name: 'Sakawrhmuituai Tlang', at: 'trail' },
  { name: 'Riverside', at: 'river' },
  { name: 'Aizawl Peak drive-in', at: { x: 108, z: 6, r: 26 } },
]

/** A clear patch with its ground height for a firework to lie in at a place, or null when a roll found no room. */
export function fireworkSpotAt(place: FireworkPlace, rnd: () => number = Math.random): ShowSpot | null {
  for (let i = 0; i < 24; i++) {
    let x: number
    let z: number
    const at = place.at
    if (at === 'ramhlun') {
      x = RN.x0 + 3 + rnd() * (RN.x1 - RN.x0 - 6)
      z = RN_ROAD.z + (rnd() - 0.5) * (RN_ROAD.half * 2 - 1.6)
    } else if (at === 'trail') {
      const p = TRAIL[Math.floor(rnd() * TRAIL.length)]
      x = p.x + (rnd() - 0.5) * 1.2
      z = p.z + (rnd() - 0.5) * 1.2
    } else if (at === 'river') {
      const p = RIVER_PATH[Math.floor(rnd() * RIVER_PATH.length)]
      x = p.x + (rnd() - 0.5) * 1.6
      z = p.z + (rnd() - 0.5) * 1.6
    } else {
      const a = rnd() * Math.PI * 2
      const r = at.r * Math.sqrt(rnd())
      x = at.x + Math.cos(a) * r
      z = at.z + Math.sin(a) * r
    }
    // Round first, then judge the ground there, so the spot that is sent is the one that was checked.
    x = round1(x)
    z = round1(z)
    const y = round2(hill(x, z))
    if (inArena(z) || solidAt(x, y + 0.6, z)) continue
    if (at === 'river' && y < WATER + 0.35) continue
    return { x, y, z }
  }
  return null
}
