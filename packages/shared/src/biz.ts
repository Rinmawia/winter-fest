/**
 * Business stalls, paid ads, stall decorations, social rewards, the stats board and the charity
 * booth. Coins for all of these go through the game server's ledger, like everything else.
 */
import { COIN_PAISE, UPI } from './coins.ts'
import type { Sponsor } from './sponsor.ts'
import { RN_FEES } from './ramhlun.ts'
import { BOXES, PLOTS, SPAWN, STALLS, before, isStore } from './world.ts'

/**
 * What a business pays, in coins, when it asks for a stall, given back if the request is turned down.
 * Stalls near where players arrive cost the most and the farthest the least, in steps of 250.
 */
export const STALL_FEE_MAX = 20000
export const STALL_FEE_MIN = 5000
/** By stall index: straight-line distance from the arrival point to the front of each tent, mapped onto the range. */
export const STALL_FEES: number[] = (() => {
  const d = STALLS.map((p) => { const f = before(p); return Math.hypot(f.x - SPAWN.x, f.z - SPAWN.z) })
  const lo = Math.min(...d)
  const hi = Math.max(...d)
  return d.map((x) => Math.round((STALL_FEE_MAX - ((STALL_FEE_MAX - STALL_FEE_MIN) * (x - lo)) / (hi - lo)) / 250) * 250)
})()
/** The fee for a stall or a Ramhlun North store by its number in PLOTS, counting from 1. */
export const stallFee = (slot: number) => (isStore(slot - 1) ? RN_FEES[slot - 2 - STALLS.length] : STALL_FEES[slot - 1]) ?? STALL_FEE_MAX

/** Daily ads. Basic runs on the two small screens beside the stage; pro adds the drone show. ₹250 and ₹500 (Rin, 2026-12-20). */
export const AD_TIERS = [
  { id: 'basic', label: 'Basic', coins: 2500, where: 'Small screens beside the stage', drones: false },
  { id: 'pro', label: 'Pro', coins: 5000, where: 'Small screens and the drone show', drones: true },
] as const
export type AdTier = (typeof AD_TIERS)[number]['id']
/** How long one ad runs. A second one of the same kind starts when the first ends. */
export const AD_MS = 24 * 60 * 60 * 1000
export const AD_TEXT_MAX = 60
/** How long an ad stays on a side screen each time it comes round. */
export const AD_SLOT_MS = 12_000
/** `n` is the stall, which brings the name, logo and color. `shows` counts how often it came on. */
export interface Ad { id: number; n: number; tier: AdTier; text: string; from: number; until: number; shows?: number }
/** The drone show puts a pro ad up after every this many of its own frames. */
export const DRONE_AD_EVERY = 3
/**
 * What the drones show now, from the shared clock: one of the show's own `show` frames, or one of the
 * `ads` running pro ads. The game and the server both work it out, so the owner hears when it is on.
 */
export function droneSlot(now: number, frameMs: number, show: number, ads: number): { show: number } | { ad: number } {
  const i = Math.floor(now / frameMs)
  if (!ads) return { show: i % show }
  const g = Math.floor(i / (DRONE_AD_EVERY + 1))
  const k = i % (DRONE_AD_EVERY + 1)
  return k === DRONE_AD_EVERY ? { ad: g % ads } : { show: (g * DRONE_AD_EVERY + k) % show }
}
/** The ad screen gives every running ad a turn, with the house card in between. */
export const screenAd = (now: number, ads: number): number | null => { const i = Math.floor(now / AD_SLOT_MS) % (ads + 1); return i < ads ? i : null }
/** The camera screen hands over to an ad for ten seconds of every minute. */
export const camAd = (now: number, ads: number): number | null => (ads && now % 60_000 < 10_000 ? Math.floor(now / 60_000) % ads : null)

/** Things a business can buy for its tent. Each is bought once and can be switched off. */
export const DECOR = {
  lights: { name: 'Fairy lights', coins: 200, hint: 'Colored bulbs along the roof' },
  bunting: { name: 'Bunting', coins: 150, hint: 'Flags across the front' },
  lanterns: { name: 'Paper lanterns', coins: 300, hint: 'Three glowing lanterns' },
  plants: { name: 'Potted pines', coins: 150, hint: 'Two little trees at the front' },
  snowman: { name: 'Snowman', coins: 250, hint: 'A friendly snowman by the counter' },
  balloons: { name: 'Balloons', coins: 200, hint: 'A bunch of balloons on the corner' },
  neon: { name: 'Neon frame', coins: 400, hint: 'A glowing frame around your banner' },
} as const
export type DecorId = keyof typeof DECOR
export const DECOR_IDS = Object.keys(DECOR) as DecorId[]
export const isDecor = (x: unknown): x is DecorId => typeof x === 'string' && x in DECOR

/** Coins for joining the Discord server, sharing the fest or following on Instagram, once each per ID. */
export const SOCIAL_REWARD = 100
export const SOCIAL_KINDS = ['discord', 'share', 'instagram'] as const
export type SocialKind = (typeof SOCIAL_KINDS)[number]
export const isSocial = (x: unknown): x is SocialKind => SOCIAL_KINDS.includes(x as SocialKind)
export const INSTAGRAM_URL = 'https://instagram.com/tlangmi.co'
export const SHARE_URL = 'https://tlangmi.co'
export const SHARE_TEXT = 'Come to Winter Fest with me, a live 3D festival in the browser.'

/** Three banners in the open corner behind the Store tent, by the back fence, turned toward the fest. */
export const SOCIAL_SPOTS: { id: SocialKind; x: number; z: number; ry: number }[] = [
  { id: 'discord', x: 47.4, z: 76.4, ry: -2.7 },
  { id: 'share', x: 51.4, z: 76.4, ry: -2.8 },
  { id: 'instagram', x: 55.4, z: 76.4, ry: -2.9 },
]
/** The stats board, on top of the gate into the pit (see Gate in Zones.tsx), facing the walk by the entrance. */
export const STATS_BOARD = { x: 0, z: 51.9, ry: 0, w: 9.6, h: 5.4, y: 9.1 }
/** A lectern-sized stand across the walk from the gate, facing it, where players open the stats up close. */
export const STATS_KIOSK = { x: 6.2, z: 58.6, ry: Math.PI }
/** The charity booth, inside the photobooth against the aurora wall (its west wall), between the gold spot and the open front. */
export const DONATION_BOOTH = { x: -27.4, z: 64.3, ry: Math.PI / 2 }
/** A small board by the wishing tree with its own numbers, facing the fest. */
export const TREE_STATS = { x: -35.8, z: 68.6, ry: 0.6 * Math.PI }

/**
 * Api and her ice cream, right beside the left pillar of the gate into the pit and clear of the stall next to it, facing the walk where players arrive
 * (Rin, 2026-12-22). Money sent to her UPI goes straight to her. Ice cream sold for coins is booked as
 * 'api' in the ledger, so an admin can see what to pass on to her.
 */
export const API = { x: -4.1, z: 52.8, ry: 0.1, item: 'apiIce', upi: 'lalrinawmiawmtei8@okaxis', payee: 'Lalrinawmi' } as const
/** Written the way her own Google Pay code is, with a plain @. */
export const apiLink = `upi://pay?pa=${API.upi}&pn=${encodeURIComponent(API.payee)}&cu=INR`
/** Gel and snowballs never reach Api or her things (Rin, 2026-12-23): anything thrown at her is gone before it lands. */
export const shieldsApi = (x: number, y: number, z: number) => y < 2.3 && x > API.x - 1.55 && x < API.x + 1.05 && z > API.z - 0.65 && z < API.z + 1.45
/** What her ice cream has brought in, for the admin page. */
export interface ApiSales {
  sold: number; coins: number; soldToday: number; coinsToday: number
  /** One line per buyer, biggest first, and the newest purchases. */
  buyers: { wallet: string; name: string | null; sold: number; coins: number; ts: number }[]
  recent: { id: number; name: string | null; coins: number; ts: number }[]
}

// Their posts and counters are solid. Added here so world.ts does not need to know about them.
const post = (x: number, z: number, hx: number, hz: number, top: number) => BOXES.push({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, top })
// The banners face north here, so they are wide in x
for (const s of SOCIAL_SPOTS) post(s.x, s.z, 1.4, 0.3, 3.4)
// The board itself is solid only up where it hangs, so people walk under it
BOXES.push({ x0: STATS_BOARD.x - STATS_BOARD.w / 2, x1: STATS_BOARD.x + STATS_BOARD.w / 2, z0: STATS_BOARD.z - 0.3, z1: STATS_BOARD.z + 0.3, top: STATS_BOARD.y + STATS_BOARD.h / 2, bottom: STATS_BOARD.y - STATS_BOARD.h / 2 - 0.2 })
post(STATS_KIOSK.x, STATS_KIOSK.z, 0.35, 0.3, 1.3)
post(DONATION_BOOTH.x - 0.3, DONATION_BOOTH.z, 0.75, 1.65, 1.15)
post(TREE_STATS.x, TREE_STATS.z, 0.25, 1.2, 2.6)
// Api on her chair, with her buckets and bags in front
post(API.x + 0.1, API.z + 0.4, 0.8, 0.9, 1.5)

/** What the stats board shows. Wish colors are counted by hex. */
export interface FestStats {
  online: number
  peak: number
  today: number
  visitors: number
  accounts: number
  wishes: number
  wishesToday: number
  wishColors: [string, number][]
  lastWish: string
  snapsToday: number
  supersToday: number
  stalls: number
}
/** The charity booth. `raised` and `goal` are in rupees and set by an admin. */
export interface Donation { cause: string; about: string; raised: number; goal: number; donors: number; upi: string; payee: string }
export const DONATION_DEFAULT: Donation = { cause: 'Keep tlangmi.co running', about: 'Big or small, your donation keeps tlangmi.co online. Running a live, real-time world is expensive, so every rupee matters.', raised: 0, goal: 50000, donors: 0, upi: UPI.id, payee: UPI.payee }
/** What the booth said when it was a charity drive (before 2026-12-20). A saved copy of these gives way to the new words. */
export const OLD_DONATION_WORDS = { cause: 'Winter Fest charity drive', about: 'Every rupee goes to the cause. Scan with any UPI app.' }
export const donateLink = (d: Pick<Donation, 'upi' | 'payee' | 'cause'>) => `upi://pay?${[['pa', d.upi], ['pn', d.payee], ['cu', 'INR'], ['tn', d.cause.slice(0, 40)]].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`

/**
 * Someone says they gave to the charity booth. An admin checks the bank app and approves it: the
 * total goes up, everyone hears about it, and the donor gets coins at the same rate as a top-up.
 */
export interface DonationClaim { id: string; rupees: number; ref: string; status: 'waiting' | 'done' | 'refused'; ts: number; anon?: boolean }
export const DONATE_MIN = 10
export const DONATE_MAX = 100_000
/** How many claims one person can have waiting at once. */
export const DONATE_OPEN = 3
export const donationCoins = (rupees: number) => Math.floor((rupees * 100) / COIN_PAISE)

/** Where a business stands with its stall request, for the owner. */
export interface StallRequest { slot: number; paid: number; status: 'paid' | 'used' | 'refunded'; ts: number }

/** Everything in this file that the server keeps and sends. Any part can come alone. */
export interface BizState {
  ads: Ad[]
  /** Switched-on decorations of each booked stall, by stall index. */
  decor: Record<number, DecorId[]>
  /** The YouTube video each booked stall plays for passers-by, by stall index. */
  tunes?: Record<number, string>
  stats: FestStats | null
  donation: Donation
  /** Ice creams Api has sold, for everyone to see. */
  apiSold: number
  /** Coins paid for them, all of it hers. */
  apiRaised: number
  /** Whose name is on the banners, see sponsor.ts. */
  sponsor: Sponsor | null
  discord: string
  /** The rest is about you. */
  claimed: SocialKind[]
  /** Your own donation claims, newest first. */
  donations: DonationClaim[]
  /** About one of your businesses, `biz` (its id): an account can run several stalls. */
  mine: { biz: string | null; stall: number | null; request: StallRequest | null; decor: Record<string, boolean>; insights?: StallInsights | null
    /** The YouTube video this business plays at its stall, if any. */
    tune?: string
    /** Ads that ran their time, newest first (one per tier and line), so the owner can run one again. */
    pastAds?: { id: number; tier: AdTier; text: string; until: number; shows: number }[] } | null
  /** Likes on the stall you have open (counting from 0), and whether one of them is yours. */
  liked: { n: number; count: number; mine: boolean } | null
}
/**
 * What a stall owner sees about their stall (Rin, 2026-12-21). Visitors are people who opened the stall,
 * each counted once a day; product views are people who opened a product, also once a day each.
 */
export interface StallInsights {
  visitors: { today: number; week: number; total: number }
  /** Visitors on each of the last 7 days, India time, oldest first. */
  days: number[]
  likes: number
  likesWeek: number
  /** Product id to views: all time, and the last 7 days. */
  views: Record<string, { total: number; week: number }>
  /** Times any of this stall's ads came on. */
  adShows: number
}
export type BizMsg = { t: 'biz' } & Partial<BizState>

export type BizAction =
  /** Pay the stall fee, or change the stall asked for after paying. `slot` counts from 1. */
  | { do: 'request'; slot: number; biz?: string }
  | { do: 'ad'; tier: AdTier; text: string; biz?: string }
  | { do: 'decor'; id: DecorId; on?: boolean; biz?: string }
  /** Music for the stall: a YouTube link, or '' for none. The server checks it is a song. */
  | { do: 'tune'; url: string; biz?: string }
  | { do: 'social'; kind: SocialKind }
  /** What the My stall app needs to know. */
  | { do: 'mine'; biz?: string }
  /** After paying the charity by UPI: how much, and the UPI reference so an admin can find it. */
  | { do: 'donate'; rupees: number; ref: string; anon?: boolean }
  /** An admin playing the game, to be told about new top-ups and stall requests. `token` is their admin key or Supabase token. */
  | { do: 'admin'; token: string }
  /** A player opened stall `n` (counting from 0), liked it, or opened one of its products. Counted for the owner's insights. */
  | { do: 'visit'; n: number }
  | { do: 'like'; n: number; on: boolean }
  | { do: 'view'; n: number; product: string }
export type BizClientMsg = { t: 'biz' } & BizAction

export const stallOk = (slot: unknown): slot is number => Number.isInteger(slot) && !!PLOTS[(slot as number) - 1]
/** Discord invites only, so the link on the banner can never point anywhere else. */
export const discordOk = (url: string) => /^https:\/\/(discord\.gg|discord\.com\/invite)\/[A-Za-z0-9-]{2,40}$/.test(url)
