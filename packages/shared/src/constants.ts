/** PartyServer routes /parties/<party>/<room>; the party is the kebab-cased Durable Object binding. */
export const PARTY = 'festival'
export const ROOM = 'main'

/** How often everyone gets one message with whoever moved. */
export const TICK_MS = 100
/** How often a moving player sends where they are. */
export const MOVE_MS = 200
/** How far you can hear someone who talks to people nearby, in metres. */
export const NEAR_M = 20
/** With this many people or fewer, talking to people nearby reaches the whole ground. */
export const SMALL_CROWD = 40

export const NAME_MAX = 16
export const CHAT_MAX = 160
export const WISH_MAX = 90
export const SUPER_MAX = 48
export const CAPTION_MAX = 60
export const REPLY_MAX = 120
/** Data-URL length, not bytes. A 360x640 JPEG at q0.7 is roughly 40-70k. */
export const SNAP_IMG_MAX = 200_000
/** Photos hung on the photobooth wall: how many stay up, how big each small print can be, and for how long. */
export const WALL_MAX = 24
export const WALL_IMG_MAX = 60_000
export const WALL_TTL_MS = 3 * 24 * 60 * 60 * 1000
export const SNAP_TTL_MS = 24 * 60 * 60 * 1000

/** Replace these placeholders before launch. */
export const CONTACT = 'XXXXXXXXXX'
export const AD_HEADLINE = 'Want to advertise here?'
export const AD_CONTACT = `Contact ${CONTACT}`

/** Suggested prices, in coins. */
export const SUPER_TIERS = [
  { id: 'spark', label: 'Spark', seconds: 10, coins: 100, color: '#7fd6ff' },
  { id: 'blaze', label: 'Blaze', seconds: 20, coins: 200, color: '#ffb84d' },
  { id: 'aurora', label: 'Aurora', seconds: 30, coins: 300, color: '#5ff0b0' },
] as const
export type TierId = (typeof SUPER_TIERS)[number]['id']

/** What the drones fly when no super chat is booked. Everyone sees the same frame, driven by server time. */
export type DroneFrame = { kind: 'text'; text: string; color: string } | { kind: 'shape'; shape: 'church' | 'tree' | 'snowflake' | 'hills' | 'guitar'; color: string }
export const DRONE_SEQUENCE: DroneFrame[] = [
  { kind: 'text', text: AD_HEADLINE, color: '#fff6bd' },
  { kind: 'text', text: AD_CONTACT, color: '#ffffff' },
  { kind: 'shape', shape: 'church', color: '#4f8dff' },
  { kind: 'shape', shape: 'snowflake', color: '#7fb8ff' },
  { kind: 'shape', shape: 'tree', color: '#4fe3a0' },
  { kind: 'shape', shape: 'guitar', color: '#ff7a5a' },
  { kind: 'shape', shape: 'hills', color: '#8a7bff' },
]
export const DRONE_FRAME_MS = 9000

export const GAMES = [
  { id: 'gifts', name: 'Gift Grab', blurb: 'Catch the presents, dodge the coal.', maxPerSec: 12, color: '#e5383b' },
  { id: 'sled', name: 'Sled Dash', blurb: 'Swerve down the hill. One crash ends it.', maxPerSec: 12, color: '#38a3ff' },
  { id: 'stack', name: 'Snow Stack', blurb: 'Drop each block square on the last.', maxPerSec: 8, color: '#5ff0b0' },
] as const
export type GameId = (typeof GAMES)[number]['id']
