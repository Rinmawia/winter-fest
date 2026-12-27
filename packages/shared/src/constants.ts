/** PartyServer routes /parties/<party>/<room>; the party is the kebab-cased Durable Object binding. */
export const PARTY = 'festival'
export const ROOM = 'main'

/** How often everyone gets one message with whoever moved. */
export const TICK_MS = 100
/** How often a moving player sends where they are. */
export const MOVE_MS = 200
/** How far you can hear someone who talks to people nearby, in metres. */
export const NEAR_M = 20
/** How far off speech bubbles, and the dots of someone typing, can be seen, in metres. */
export const BUBBLE_M = 45
/** How near a player's drone people are told where it is. */
export const DRONE_SEE_M = 100
/** A flying drone says where it is this often while it moves, and at least every second when it hovers. */
export const DRONE_MS = 200
export const DRONE_STILL_MS = 1000
/** Not heard of for this long, it is gone: its pilot closed the page or lost the connection. */
export const DRONE_LOST_MS = 5000
/** With this many people or fewer, talking to people nearby reaches the whole ground. */
export const SMALL_CROWD = 40

export const NAME_MAX = 16
/** Someone who neither moves nor does anything for this long is sent out, after a warning a minute before. */
export const AFK_MS = 20 * 60_000
export const CHAT_MAX = 160
export const WISH_MAX = 90
export const SUPER_MAX = 48
export const CAPTION_MAX = 60
export const REPLY_MAX = 120
/** Data-URL length, not bytes. A 360x640 JPEG at q0.7 is roughly 40-70k. */
export const SNAP_IMG_MAX = 200_000
/** Photos hung on the photobooth wall: how many stay up, how big each small print can be, and for how long. */
export const WALL_MAX = 24
export const WALL_IMG_MAX = 110_000
export const WALL_TTL_MS = 3 * 24 * 60 * 60 * 1000
export const SNAP_TTL_MS = 24 * 60 * 60 * 1000

export const AD_HEADLINE = 'Want to advertise here?'
export const AD_CONTACT = 'Rent this stall from the My stall app'
/** How long a player's status line under their name tag can be. */
export const STATUS_MAX = 40

/**
 * Super chats, in coins. Text only; a picture with the text; or a picture, the text and a voice that
 * reads it out to everyone. The drones draw the picture with their lights.
 */
export const SUPER_TIERS = [
  { id: 'spark', label: 'Text', seconds: 10, coins: 100, color: '#7fd6ff', img: false, needImg: false, voice: false, blurb: 'Your words in the sky' },
  { id: 'blaze', label: 'Picture', seconds: 20, coins: 300, color: '#ffb84d', img: true, needImg: true, voice: false, blurb: 'A picture and your words' },
  { id: 'aurora', label: 'Voice', seconds: 30, coins: 600, color: '#5ff0b0', img: true, needImg: false, voice: true, blurb: 'Read out loud, picture if you like' },
] as const
/** A super chat picture is a small square JPEG as a data URL. The drones only need a few dozen dots across. */
export const SUPER_IMG_PX = 96
export const SUPER_IMG_MAX = 16_000
export type TierId = (typeof SUPER_TIERS)[number]['id']

/** What the drones fly when no super chat is booked. Everyone sees the same frame, driven by server time. */
export type DroneFrame = { kind: 'text'; text: string; color: string } | { kind: 'sponsor'; color: string } | { kind: 'shape'; shape: 'church' | 'tree' | 'snowflake' | 'hills' | 'guitar'; color: string }
export const DRONE_SEQUENCE: DroneFrame[] = [
  // The main sponsor, or how to become it (Rin, 2026-12-23, instead of the stall rental lines)
  { kind: 'sponsor', color: '#ffd166' },
  { kind: 'shape', shape: 'church', color: '#4f8dff' },
  { kind: 'shape', shape: 'snowflake', color: '#7fb8ff' },
  { kind: 'sponsor', color: '#ffd166' },
  { kind: 'shape', shape: 'tree', color: '#4fe3a0' },
  { kind: 'shape', shape: 'guitar', color: '#ff7a5a' },
  { kind: 'shape', shape: 'hills', color: '#8a7bff' },
]
export const DRONE_FRAME_MS = 9000

export const GAMES = [
  { id: 'invaders', name: 'Frost Invaders', blurb: 'Furry invaders from space. Fight them off alone or with friends.', maxPerSec: 120, color: '#e5383b' },
  { id: 'sled', name: 'Sled Dash', blurb: 'Swerve down the hill. One crash ends it.', maxPerSec: 12, color: '#38a3ff' },
  { id: 'stack', name: 'Snow Stack', blurb: 'Drop each block square on the last.', maxPerSec: 8, color: '#5ff0b0' },
  { id: 'blocks', name: 'Block Blast', blurb: 'Drag blocks onto the grid. Fill a row or column to clear it. Combos score big.', maxPerSec: 150, color: '#ffb84d' },
] as const
/** Games that send their score while they run, so the board moves with you and a lost connection costs little. */
export const LIVE_SCORES: readonly GameId[] = ['blocks', 'invaders']
export type GameId = (typeof GAMES)[number]['id']
