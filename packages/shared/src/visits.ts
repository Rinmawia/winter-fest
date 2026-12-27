/**
 * Visits, for the admin page (Rin, 2026-12-24): who came, for how long, from where, on what, which
 * parts of the fest they spent time in and what they did there. The game server counts them, see its visits.ts.
 */
import { indiaDay, indiaDayStart } from './coins.ts'
import type { CoinKind } from './protocol.ts'
import { floorFar } from './floor.ts'
import { CARNIVAL, CAROUSEL, FERRIS, GAME_BOOTHS, GYM, KIDS, SHOPS, ZIP } from './park.ts'
import { RN } from './ramhlun.ts'
import { TLANG } from './tlang.ts'
import { CAFE, FEST, RESTROOMS, SPAWN, ZONE_NAMES, inArena, inside, zoneAt } from './world.ts'

/** Coming back within this long carries the same visit on, so a dropped connection is not a second one. */
export const VISIT_GAP_MS = 10 * 60_000
/** Visits older than this are deleted. The privacy policy says so. */
export const VISIT_KEEP_DAYS = 180
export const VISIT_RANGES = [1, 7, 30, 90] as const
/** Upper ends of the visit lengths, in minutes. One more group is for longer ones. */
export const VISIT_LENGTHS = [1, 5, 15, 30, 60] as const

/** Parts of the fest: the zones, with the bigger places in them told apart. */
export const AREAS = {
  ...ZONE_NAMES,
  entrance: 'Entrance', cafe: 'Thingpui Dawr', zip: 'Zip line', gym: 'Open gym', ferris: 'Ferris wheel', carousel: 'Carousel', coaster: 'Roller coaster',
  kids: 'Kids area', shops: 'Pet and couple shops', games: 'Carnival games', restrooms: 'Restrooms', floor: 'Dance floor',
} as const
export type Area = keyof typeof AREAS
const near = (p: { x: number; z: number }, x: number, z: number, r: number) => Math.hypot(x - p.x, z - p.z) < r
export function areaAt(x: number, y: number, z: number): Area {
  if (inArena(z)) return 'arena'
  if (z > TLANG.z0 + 1) return zoneAt(x, z)
  // Only zip line riders are this high outside the carnival
  if (x > CARNIVAL.x1 && (y > 5 && z > RN.z1 || near(ZIP, x, z, 5))) return 'zip'
  const zone = zoneAt(x, z)
  if (zone === 'carnival') {
    if (Math.abs(x - FERRIS.x) < 7 && Math.abs(z - FERRIS.z) < FERRIS.r + 2) return 'ferris'
    if (near(CAROUSEL, x, z, CAROUSEL.r + 2)) return 'carousel'
    if (inside(KIDS, x, z)) return 'kids'
    if (inside(SHOPS, x, z, 3)) return 'shops'
    if (z < GAME_BOOTHS[0].z + 7) return 'games'
    if (y > 1.5 || z > 49 && z < 58) return 'coaster'
  }
  if (zone === 'park' && GYM.some((g) => near(g, x, z, 4))) return 'gym'
  if (zone === 'ramhlun' && floorFar(x, z) < 4) return 'floor'
  if (zone === 'backyard' && inside(RESTROOMS, x, z, 1)) return 'restrooms'
  if (near(CAFE, x, z, 6)) return 'cafe'
  if (zone === 'plaza' && near(SPAWN, x, z, 9)) return 'entrance'
  return zone
}

/** The map of where people spend time: squares this wide over everything but the war arena. */
export const HEAT = { size: 6, x0: CARNIVAL.x0, z0: RN.z0, cols: Math.ceil((FEST.x1 - CARNIVAL.x0) / 6), rows: Math.ceil((TLANG.z1 - RN.z0) / 6) } as const
/** The square somebody stands in, or -1 outside the map. */
export function heatCell(x: number, z: number): number {
  const c = Math.floor((x - HEAT.x0) / HEAT.size)
  const r = Math.floor((z - HEAT.z0) / HEAT.size)
  return c < 0 || r < 0 || c >= HEAT.cols || r >= HEAT.rows ? -1 : r * HEAT.cols + c
}

/** What people do on a visit. */
export const DEEDS = {
  chat: 'Wrote in public chat', dm: 'Wrote in a private chat', snap: 'Sent a snap', post: 'Posted in the feed', booth: 'Used the photobooth', stall: 'Opened a stall', product: 'Looked at a product',
  arcade: 'Played an arcade game', war: 'Joined Gel Blaster War', carnival: 'Played a carnival game', wheel: 'Spun the wheel', dance: 'Got on the dance floor', pile: 'Dug in the secondhand pile',
  buy: 'Got an item or outfit', food: 'Ate or drank', firework: 'Lit fireworks', order: 'Ordered food or a ride', job: 'Took a rider job', wish: 'Hung a wish', super: 'Sent a super chat', music: 'Requested a song',
  hands: 'Asked to hold hands, carry or dance', contact: 'Saved a contact', look: 'Changed their avatar', topup: 'Started a top-up',
} as const
export type Deed = keyof typeof DEEDS

export const DEVICES = ['phone', 'tablet', 'computer'] as const
export type Device = (typeof DEVICES)[number]
const SYSTEMS = ['Android', 'iOS', 'Windows', 'macOS', 'ChromeOS', 'Linux'] as const
const BROWSERS = ['Instagram', 'Facebook', 'Samsung Internet', 'Edge', 'Opera', 'Firefox', 'Chrome', 'Safari'] as const
/** How somebody got here, worked out in their browser. */
export interface CameFrom {
  /** A name from sourceName: 'Direct', 'Instagram' or a site. */
  src: string
  dev: Device
  os: string
  br: string
  /** Opened from the home screen, as an app. */
  app?: boolean
  /** The first time inside from this tab. */
  first?: boolean
}
const KNOWN: [RegExp, string][] = [
  [/(^|\.)instagram\.com$|^(ig|instagram)$/, 'Instagram'], [/(^|\.)(facebook\.com|fb\.com|fb\.me)$|^(fb|facebook)$/, 'Facebook'], [/(^|\.)(whatsapp\.com|wa\.me)$|^(com\.)?whatsapp$/, 'WhatsApp'],
  [/(^|\.)(youtube\.com|youtu\.be)$|^youtube$/, 'YouTube'], [/(^|\.)google\.[a-z.]+$|^(google|com\.google\.android\.googlequicksearchbox)$/, 'Google'], [/(^|\.)bing\.com$/, 'Bing'], [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo'],
  [/^t\.co$|(^|\.)(twitter|x)\.com$|^twitter$/, 'X'], [/(^|\.)(telegram\.org|t\.me)$|^telegram$|^org\.telegram\./, 'Telegram'], [/(^|\.)(discord\.com|discord\.gg)$|^discord$/, 'Discord'], [/(^|\.)tlangmi\.co$/, 'Direct'],
]
/** A tidy name for a referring site or a utm_source. */
export function sourceName(v: unknown): string {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : ''
  if (!s || s === 'direct' || !/^[a-z0-9][a-z0-9._-]{0,39}$/.test(s)) return 'Direct'
  return KNOWN.find(([r]) => r.test(s))?.[1] ?? s.replace(/^www\./, '')
}
/** Reads the browser's own description. `touch` tells an iPad, which says it is a Mac. */
export function readAgent(ua: string, touch: boolean): Pick<CameFrom, 'dev' | 'os' | 'br'> {
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touch)
  const os = ipad || /iPhone|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /CrOS/.test(ua) ? 'ChromeOS' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Other'
  const br = /Instagram/.test(ua) ? 'Instagram' : /FBAN|FBAV|FB_IAB/.test(ua) ? 'Facebook' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Edg/.test(ua) ? 'Edge' : /OPR|OPT\//.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Other'
  return { os, br, dev: ipad || (os === 'Android' && !/Mobile/.test(ua)) ? 'tablet' : os === 'iOS' || os === 'Android' ? 'phone' : 'computer' }
}
/** What a browser sent, with anything unknown taken out. */
export function cleanFrom(v: unknown): CameFrom | null {
  if (!v || typeof v !== 'object') return null
  const f = v as Partial<CameFrom>
  return {
    src: sourceName(f.src), dev: DEVICES.find((d) => d === f.dev) ?? 'computer', os: SYSTEMS.find((d) => d === f.os) ?? 'Other', br: BROWSERS.find((d) => d === f.br) ?? 'Other',
    app: f.app === true, first: f.first === true,
  }
}

export interface VisitSum {
  visits: number
  people: number
  /** People whose first visit ever was in these days. */
  fresh: number
  /** People who were signed in. */
  ids: number
  /** All time spent inside, in ms, and what a visit in the middle lasted. */
  ms: number
  middle: number
  /** Visits under a minute. */
  short: number
  /** Most people at once. */
  peak: number
  /** Browser tabs that opened the page, and those that then went inside. */
  opens: number
  went: number
}
export interface VisitDay { day: number; people: number; fresh: number; visits: number; ms: number; peak: number; opens: number; went: number }
export interface Named { name: string; people: number }
export interface VisitReport {
  days: number
  /** When counting began. */
  since: number
  /** Where people are right now. */
  now: { people: number; areas: { id: Area; people: number }[] }
  sum: VisitSum
  /** The same number of days before these, once there are enough of them. */
  was: VisitSum | null
  /** Oldest first. */
  daily: VisitDay[]
  /** Today: most people at once in each hour, India time. */
  today: number[]
  /** Average number of people inside, by weekday from Sunday and hour. -1 where nothing was counted yet. */
  week: number[][]
  /** Visits by length, see VISIT_LENGTHS. */
  lengths: number[]
  /** People by how many days they came: 1, 2, 3 or 4, 5 or more. */
  often: number[]
  areas: { id: Area; ms: number; people: number }[]
  heat: [cell: number, ms: number][]
  stalls: Named[]
  deeds: { id: Deed; people: number; times: number }[]
  sources: { name: string; opens: number; went: number; people: number }[]
  devices: Named[]; systems: Named[]; browsers: Named[]; countries: Named[]; towns: Named[]
  /** People who opened the fest from their home screen. */
  app: number
  coins: { kind: CoinKind; got: number; used: number }[]
  /** Everyone's first day, from the coins everybody gets then, so also from before visits were counted. */
  joins: { day: number; people: number }[]
  /** Of the people who first came on a day, how many came again the next day and within 7 days. */
  back: { day: number; fresh: number; next: number; week: number }[]
}
export interface VisitRow {
  id: number; name: string; wallet: string; email: string | null; here: boolean; first: boolean
  start: number; end: number; ms: number; src: string; dev: string; os: string; br: string; app: boolean
  /** Longest first, and most often first. */
  areas: [Area, number][]
  deeds: [Deed, number][]
}
/** Apps on the in-game phone, by the names on its home screen. Time in them is counted for Settings, Wellbeing. */
export const APPS = {
  home: 'Home screen', map: 'Map', super: 'Super chat', coins: 'Coins', avatar: 'Avatar', taxi: 'Taxi & food', work: 'Hnaruak', store: 'Store', contacts: 'Contacts', pets: 'Pets', arms: 'Weapons', account: 'Account', settings: 'Settings', bag: 'Inventory',
  gallery: 'Gallery', drone: 'Drone', weather: 'Weather', music: 'Music', speaker: 'Speaker', projector: 'Projector', poses: 'Poses', shop: 'My stall', admin: 'Admin', camera: 'Camera', snaps: 'Snaps', messages: 'Messages',
} as const
export type AppId = keyof typeof APPS

/** How many days back the Wellbeing page in Settings goes, today included. */
export const WELL_DAYS = 30
/** One day of one player's own time inside, for Settings, Wellbeing. Longest and most often first. */
export interface WellDay { day: number; ms: number; visits: number; areas: [Area, number][]; deeds: [Deed, number][]; apps: [AppId, number][] }
/** Oldest day first and always WELL_DAYS of them. `since` is when counting began, and `appsSince` when time in apps was added. */
export interface Wellbeing { since: number; appsSince: number; days: WellDay[] }
/** Shares a visit out over the days in India it went on for, so a night past twelve is not all put on the evening before. Shares add up to 1. */
export function dayShares(start: number, end: number): { day: number; share: number }[] {
  const a = indiaDay(start)
  const b = Math.max(a, indiaDay(end))
  if (a === b) return [{ day: a, share: 1 }]
  return Array.from({ length: b - a + 1 }, (_, i) => {
    const from = indiaDayStart(a + i)
    return { day: a + i, share: (Math.min(end, from + 86_400_000) - Math.max(start, from)) / (end - start) }
  })
}
export interface VisitLog { rows: VisitRow[]; more: boolean }
