/**
 * New Year fireworks (Rin, 2026-12-30): for the first hour of 1 January 2027 a show goes up across the whole map,
 * from behind the stage, the hedge between the park and the carnival, the crest around the peak of Sakawrhmuituai
 * Tlang, Ngei Ngei Park, the carnival, Ramhlun North, the riverside, the Aizawl Peak drive-in and the corners of
 * the fest ground. Everybody works the show out from the server's clock, like the drones and the rides, so all
 * see the same one. Fireworks lie around every place on the map to pick up as well. All by the clock in India.
 */
import { DRONE_FRAME_MS, type DroneFrame } from './constants.ts'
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
  /** A beat is one step of the show: two shells from one site, a volley all round the map every 8th beat, and six on every beat of the last minute. */
  beatMs: 500,
  /** The last minute goes out with a volley on every beat. */
  finaleMs: 60_000,
} as const

export const newYearShow = (now: number) => now >= NEW_YEAR_SHOW.at && now < NEW_YEAR_SHOW.at + NEW_YEAR_SHOW.ms

export interface ShowSpot {
  x: number
  y: number
  z: number
}

/** What the drones fly during the New Year hour, in place of the usual show, the sponsor, super chats and ads. */
export const NEW_YEAR_DRONE_FRAMES: DroneFrame[] = [
  { kind: 'text', text: 'Happy New Year', color: '#ffd166' },
  { kind: 'text', text: '2027', color: '#7fd6ff' },
  { kind: 'text', text: 'Thank you for playing tlangmi.co', color: '#5ff0b0' },
]
/** Which of the New Year frames the drones fly at `now`, one every DRONE_FRAME_MS. */
export const newYearDroneFrame = (now: number) => Math.floor((now - NEW_YEAR_SHOW.at) / DRONE_FRAME_MS) % NEW_YEAR_DRONE_FRAMES.length

/** How long the shells of a site climb before they burst, in seconds: 28 to 65 m up at the usual speeds. */
const SHELL_FUSE: [number, number] = [1.05, 1.95]

export interface ShowSite {
  id: 'stage' | 'divide' | 'drones' | 'peak' | 'west' | 'cliff' | 'hill' | 'ring' | 'park' | 'carnival' | 'ramhlun' | 'river' | 'drive' | 'corners'
  name: string
  spots: ShowSpot[]
  /** Upward speed of the shells, m/s. With the fuse below the shell bursts about 28 to 65 m above its launch. */
  up: [number, number]
  /** How far a shell may lean to the side, m/s. */
  lean: number
  /** How long these shells climb before bursting, in seconds. Usual: 1.05 to 1.95 (see SHELL_FUSE). */
  fuse?: [number, number]
}

const round2 = (x: number) => Math.round(x * 100) / 100
const round1 = (x: number) => Math.round(x * 10) / 10
/** Spots on the ground at each x, z, half a metre up. */
const spotsOn = (pts: [number, number][], lift = 0.5): ShowSpot[] =>
  pts.map(([x, z]) => ({ x, z, y: round2(hill(x, z) + lift) }))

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

/** The west side of the peak: a fan from the ridge just west of it down the west face, from about 41 m high to 7 m. */
const WEST_PEAK_SPOTS = spotsOn([
  [-96, 188], [-96, 194], [-96, 200], [-96, 206], [-98, 184], [-98, 196], [-98, 204],
  [-100, 190], [-100, 198], [-100, 204], [-102, 184], [-102, 192], [-102, 200], [-102, 206],
  [-104, 190], [-104, 196], [-106, 186], [-106, 194],
])

/** The west cliff of the hill station: along the ridge where the land drops away west of the trail, from the top edge down the face. */
const CLIFF_SPOTS = spotsOn([
  [-104.6, 154.8], [-106.4, 155.6], [-103.5, 169.8], [-105.3, 170.7], [-106.2, 177.8], [-103.7, 194.2],
  [-105.5, 195], [-94.7, 210.9], [-84.4, 227], [-76.2, 254.7], [-71.8, 264.7], [-73.6, 265.5],
])

/** The lower hill and the way up: along the trail and the roadside camp below the crest. */
const HILL_SPOTS = spotsOn([
  [-66.5, 101], [-72, 107.5], [-79.5, 112], [-75, 119], [-74, 125.5], [-82, 130.5], [-91, 135], [-95.5, 142], [-96.5, 151], [-96.6, 159],
])

/** Beside the drone show (it stands at x -46, z 24, 26 m up): a ring on the ground all round it, so fireworks break beside and above the words. */
const DRONE_SIDE_SPOTS = spotsOn([
  [-22, 24], [-26.7, 29.2], [-31.9, 38.1], [-46, 48], [-60.1, 38.1], [-66, 24],
  [-63.3, 14], [-60.1, 9.9], [-46, 4], [-34, 3.2], [-25.2, 12], [-29, 7],
])

/** Round the hill station from its corners: the north-west above the gate, the west flank, the east side of the crest and camp, and the south end. */
const RING_SPOTS = spotsOn([
  [-112, 91], [-106, 98], [-113, 105], [-106, 112], [-100, 100], [-110, 120], [-120, 130],
  [-60, 210], [-60, 220], [-50, 230], [-60, 240], [-40, 240], [-50, 250], [-40, 250], [-30, 250],
  [-46, 264], [-60, 278], [-53, 285], [-45, 288], [-30, 285],
])

/** Ngei Ngei Park, spread over its clearings and paths. */
const PARK_SPOTS = spotsOn([[-80, 45], [-74, 40], [-86, 50], [-90, 30], [-78, 60], [-70, 30], [-92, 60], [-88, 72]])

/** The carnival, between the rides and the open walks. */
const CARNIVAL_SPOTS = spotsOn([[-130, 30], [-136, 40], [-148, 15], [-150, 45], [-110, 40], [-152, 30], [-120, 45]])

/** Ramhlun North: along the middle of the road, clear of the houses and the rails. */
const RAMHLUN_SPOTS = spotsOn([[-148, -38.9], [-130, -38.9], [-110, -38.9], [-75, -38.9], [-35, -38.9], [5, -38.9], [45, -38.9], [54, -38.9]])

/** Riverside: down the valley, along the path and the banks. */
const RIVER_SPOTS = spotsOn([[-67, 140], [-70, 160], [-55, 145], [-60, 185], [-40, 205], [-25, 215], [-10, 225], [10, 250]])

/** The Aizawl Peak drive-in: the open east side of the map. */
const DRIVE_SPOTS = spotsOn([[80, 0], [90, 15], [100, -10], [110, 5], [120, 20], [125, 35], [95, 30], [70, 0]])

/** The corners of the festival ground: market ends, the entrance plaza and the photo corner. */
const CORNER_SPOTS = spotsOn([[-48, 4], [48, 4], [-48, 76], [-20, 6], [20, 6]])

export const NEW_YEAR_SITES: ShowSite[] = [
  { id: 'stage', name: 'Behind the stage', spots: STAGE_SPOTS, up: [31, 35], lean: 3.5 },
  { id: 'divide', name: 'Between the park and the carnival', spots: DIVIDE_SPOTS, up: [30, 34], lean: 4 },
  // Lower bursts (around 25 to 43 m) so they break beside the drone show, which flies at 15 to 37 m
  { id: 'drones', name: 'Beside the drone show', spots: DRONE_SIDE_SPOTS, up: [31, 36], lean: 5, fuse: [0.85, 1.25] },
  { id: 'peak', name: 'Around the Tlang peak', spots: PEAK_SPOTS, up: [31, 36], lean: 3 },
  { id: 'west', name: 'The west side of the peak', spots: WEST_PEAK_SPOTS, up: [31, 36], lean: 3.5 },
  { id: 'cliff', name: 'The west cliff of Tlang', spots: CLIFF_SPOTS, up: [31, 36], lean: 3.5 },
  { id: 'hill', name: 'The Tlang hillside', spots: HILL_SPOTS, up: [30, 35], lean: 4 },
  { id: 'ring', name: 'Around the hill station', spots: RING_SPOTS, up: [30, 35], lean: 4 },
  { id: 'park', name: 'Ngei Ngei Park', spots: PARK_SPOTS, up: [30, 34.5], lean: 4 },
  { id: 'carnival', name: 'The carnival', spots: CARNIVAL_SPOTS, up: [30, 35], lean: 4 },
  { id: 'ramhlun', name: 'Ramhlun North', spots: RAMHLUN_SPOTS, up: [30, 34], lean: 4.5 },
  { id: 'river', name: 'Riverside', spots: RIVER_SPOTS, up: [31, 35], lean: 3.5 },
  { id: 'drive', name: 'Aizawl Peak drive-in', spots: DRIVE_SPOTS, up: [30, 35], lean: 4 },
  { id: 'corners', name: 'Corners of the fest', spots: CORNER_SPOTS, up: [31, 35], lean: 4 },
]

/** The hill station's five sites: the peak, the west side of the peak, the west cliff, the hillside below and the ring round its corners. They fire extra on every beat. */
export const NEW_YEAR_HILL_SITES: ShowSite[] = NEW_YEAR_SITES.filter((s) => s.id === 'peak' || s.id === 'west' || s.id === 'cliff' || s.id === 'hill' || s.id === 'ring')
/** The site beside the drone show, which fires on every beat while the drones fly the New Year greeting. */
const DRONE_SITE = NEW_YEAR_SITES.find((s) => s.id === 'drones')!

export interface ShowRocket {
  /** Where the shell leaves from, and how fast it goes (m/s), as the firework message carries them. */
  p: [number, number, number]
  v: [number, number, number]
  hue: number
  style: number
  /** How long it climbs before it bursts, in seconds. */
  fuse: number
}

function showRocket(site: ShowSite, beat: number, j: number): ShowRocket {
  const r = (salt: number) => dice(beat * 31 + j, salt)
  const spot = site.spots[Math.min(site.spots.length - 1, Math.floor(r(1) * site.spots.length))]
  // Scatter a few metres round the spot so no two shells leave from the same place; it leaves from the spot itself when the scatter lands in something solid, in a drop or on a slope
  let p: [number, number, number] = [spot.x, spot.y, spot.z]
  const jx = round2(spot.x + (r(5) - 0.5) * 6)
  const jz = round2(spot.z + (r(6) - 0.5) * 6)
  const ground = hill(jx, jz)
  const jy = round2(Math.max(spot.y, ground + 0.5))
  if (ground > spot.y - 3 && !solidAt(jx, jy, jz)) p = [jx, jy, jz]
  const up = site.up[0] + r(2) * (site.up[1] - site.up[0])
  const a = r(3) * Math.PI * 2
  const lean = site.lean * r(4)
  const [f0, f1] = site.fuse ?? SHELL_FUSE
  return {
    p,
    v: [round2(Math.cos(a) * lean), round2(up), round2(Math.sin(a) * lean)],
    hue: Math.floor(r(7) * 360),
    style: Math.floor(r(8) * 6),
    // Every shell climbs a different time, so they burst at different heights above where they left
    fuse: round2(f0 + r(9) * (f1 - f0)),
  }
}

const FINALE_BEAT = Math.ceil((NEW_YEAR_SHOW.ms - NEW_YEAR_SHOW.finaleMs) / NEW_YEAR_SHOW.beatMs)
const OPENING_BEATS = 6
const VOLLEY_EVERY = 8

/**
 * The rockets of beat `i` of the show, 0 being the first beat at midnight: three shells from the beat's site,
 * nine from site after site all round the map on every 8th beat, twelve on each of the first six beats, and
 * eight from all over on every beat of the last minute. On every beat four more go up from the hill station
 * (its peak, the west side of the peak, the west cliff, the hillside and the ring round it in turn), and one
 * or more beside the drone show, whose shells burst lower so they break beside the words. Every client works
 * out the same rockets at the same time.
 */
export function newYearBeat(i: number): ShowRocket[] {
  const site = NEW_YEAR_SITES[i % NEW_YEAR_SITES.length]
  const opening = i < OPENING_BEATS
  const finale = i >= FINALE_BEAT
  const volley = i % VOLLEY_EVERY === VOLLEY_EVERY - 1
  const n = opening ? 12 : finale ? 8 : volley ? 9 : 3
  const out: ShowRocket[] = []
  // Volleys, opening and finale walk round all the sites from one volley to the next
  const round = Math.floor(i / VOLLEY_EVERY)
  for (let j = 0; j < n; j++) {
    // Opening, volleys and the finale fire from site after site all round the map; other beats keep to the beat's own site.
    const from = opening || finale || volley ? NEW_YEAR_SITES[(round * 5 + i * 3 + j) % NEW_YEAR_SITES.length] : site
    out.push(showRocket(from, i, j))
  }
  // The hill station always gets its own four on top: peak, west side of the peak, west cliff, hillside and ring take turns.
  for (let j = 0; j < 4; j++) out.push(showRocket(NEW_YEAR_HILL_SITES[(i + j) % NEW_YEAR_HILL_SITES.length], i, n + j))
  // Beside the drone show there is always at least one going up, and more in the opening, on volleys and in the finale.
  const side = opening || finale ? 3 : volley ? 2 : 1
  for (let j = 0; j < side; j++) out.push(showRocket(DRONE_SITE, i, n + 4 + j))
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
