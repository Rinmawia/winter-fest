import { type Connection, Server, type WSMessage, getServerByName, routePartykitRequest } from 'partyserver'
import {
  type DroneAt, DRONE_LOST_MS, DRONE_SEE_M, RN, RN_LAP, Anim, FLOWER, FLOWERS, type FlowerItem, type Wilts, isFlower, CLOVER, type Fetch, fetchOk, fetchTimes, KITE, KITE_KINDS, PhoneBit, poseBits, poseOf, kiteOk, snapAfter, atCafe, type RiderSort, WORK_ITEM, LIFT_UP, MOLE_MS, POWERS, bowRing, collide, groundAt, SPELL, SPELL_SPEED, type SpellId, isSpell, ANIM_MAX, type Pinned, BOOTH_FRAMES, BUBBLE_M, BOOTH_MAX, BOOTH_PRINTS, type BoothPod, type Close, boothLength, RICH_MAX, LINK_KINDS, CAPTION_MAX, CHAT_MAX, type ClientMsg, GAMES, LIVE_SCORES, type Entry, type GameId, type Link, NAME_MAX, AFK_MS, NEAR_M, PARTY, POS_BYTES, REPLY_MAX, type Shot, SMALL_CROWD, type SnapReply, type PlayerInfo, type Pos, SNAP_IMG_MAX, SNAP_TTL_MS, WALL_IMG_MAX, WALL_MAX, WALL_TTL_MS, type WallPhoto,
  SPAWN, STATUS_MAX, SUPER_IMG_MAX, SUPER_MAX, type Donation, type SponsorEdit, SUPER_TIERS, type Score, type Scores, type WarTop, type BlastWinner, type ServerMsg, type SnapMeta, type SuperChat, TICK_MS, WISH_MAX, byCliff, inWorld, TLANG, hill, type Wish,
  type Stage, BOT_MODES, type BotMode, MAX_BOTS, PLOTS, slotText, stallOk, type StallInfo, type StallOwner, randomLook, priceOf, legendOf, saidOf, wearable, PILE, type PileThing, dealPile, pileFar,
  packFrame, packLook, packPos, readFrame, toEntry, unpackPos,
  CLOTH_COLORS, COIN_PACKS, ITEMS, type ItemId, ROOM, type ShopMode, cleanAndCensor, isItem, paiseFor, sanitizeLook,
  API, type BucketItem, type FishId, type AnnounceKind, type CamSpot, type CoinKind, ITEM_PRICE, isDisabledItem, type PayTo, REWARDS, STARTER_ITEMS, type TopUp, UPI, indiaDay, inMug, isPot, isRiceBeer, BLAST, FEST, MELEE, FIREWORK, BEER, STOCK, STOCK_ITEMS, isStock, isFood, isCounted, PLANTED, type StockItem, KIT, type FireworkSpot, solidAt, inArena, WAR, noWar, teamOf, BLASTERS, POD_SIZES, POD_NAMES, SIDE_NAMES, seatOf, lobbyCrew, lobbyReady, noLobby, roundWinner, mvpOf, ARENA_MAPS, pickMap,
  CARNIVAL_GAMES, type CarnivalGame, type Contact, CONTACTS_MAX, type Outfit, OUTFIT_SLOTS, PET_MAX, type PetId, PRIZE_ITEMS, PRIZE_PETS, SPIN_MS, SPIN_PRIZES, isPet, petKey, petOf, PET_IDS, PETS, SLOTS, piecesOf, pieceKey,
  PROJECTOR, SPEAKER, MUSIC, type MusicState, youtubeId, notASong, type BizAction, SHOWS, type Show, showNow, showsNext, showClash,
  VISIT_RANGES, FESTIVE_COINS, FESTIVE_LATE_MS, type FestiveCard, festiveOn,
  RUAI_PLATE, type RuaiPhase, atRuaiCounter, isRuaiPlate, nextBite, ruaiPhase, setRuaiTables,
  PICK_MAX_MIN, type SkyPick, isWeather, pickOn,
  storeShut, atFishStand, THLENG, type MyThleng, type ThlengState, setThlengTables, thlengGift, thlengPhase, thlengYear, isTent,
  NEW_YEAR_PLACES, fireworkSpotAt, newYearShow,
} from '@winter-fest/shared'
import { BOT_LINES, BOT_NAMES, type Bot, newBot, rnd, stepBot } from './bots.ts'
import { type Login, isAdmin, isSession, whoIs } from './accounts.ts'
import { loadStalls, owners, testStall } from './stalls.ts'
import { type ShopEnv, forReview, handleShop, review, shopPicture } from './shop.ts'
import { Biz, WALLET_LEN, walletId } from './biz.ts'
import { type YoutubeEnv, loadStage, playlistInfo, videoInfo } from './youtube.ts'
import { type WeatherEnv, WeatherDesk } from './weather.ts'
import { type Shard, note, open } from './shard.ts'
import { Jobs } from './jobs.ts'
import { Camps } from './camps.ts'
import { River } from './river.ts'
import { Floor } from './floor.ts'
import { Speakers } from './speakers.ts'
import { Crews } from './crews.ts'
import { Dms } from './dms.ts'
import { Feed } from './feed.ts'
import { Visits } from './visits.ts'
import { Moments } from './moments.ts'
import { type Studio, studioOf } from './studio.ts'
import { type Payment, Razorpay, type RazorpayEnv, type Refund } from './razorpay.ts'
import { type TelegramAction, type TelegramEnv, telegram, telegramAdmin, telegramApi, telegramApprovalsOn, telegramOn } from './notify.ts'

export interface Env extends RazorpayEnv, ShopEnv, YoutubeEnv, WeatherEnv, TelegramEnv {
  Festival: DurableObjectNamespace<Festival>
  Shard: DurableObjectNamespace<Shard>
  Studio: DurableObjectNamespace<Studio>
  /** Cloudflare's own Chromium, for the nightly reel. */
  BROWSER?: Fetcher
  /** Where that browser finds the page. Only tests set it. */
  SITE?: string
  /** How many shards there are and how many players each one takes. Set in wrangler.jsonc. */
  SHARD_COUNT?: string
  SHARD_SIZE?: string
  /** Where new shards start, such as apac or weur. They stay there. */
  SHARD_REGION?: DurableObjectLocationHint
  ADMIN_TOKEN?: string
  /** Overrides UPI.id, for tests. */
  UPI_ID?: string
  /** The moment the festive cards go by, such as 2026-12-25T10:00+05:30. Only tests set it. */
  FESTIVE_AT?: string
  /** "true" gives out free coins while there are no Razorpay keys. Only `npm run dev` sets it. */
  COINS_DEMO?: string
}

export interface ScoreRow { name: string; score: number; ts: number }
export interface Player extends PlayerInfo {
  /** Stable across visits and secret-derived; never sent to other players. */
  uid: string
  p: Pos
  /** Rice beer glasses in a row, and when the last went down. */
  beers?: { n: number; at: number }
  /** Hash of the browser's token: one browser can collect each social reward for one ID only. */
  device?: string
  /** Passed out from rice beer until then (ms). */
  outUntil?: number
  /** Lalruanga's magic: when they last cast something, and what they were turned into, until when. */
  castAt?: number
  spell?: { as: SpellId; until: number }
  /** Until when no power may hold them again, and Khuavang's silence round them while it lasts. */
  freeAt?: number
  hush?: { p: Pos; until: number }
  /** A bot caught by a power: where it goes, what it does there, which way it looks, how fast. */
  act?: { x: number; z: number; face: number; anim: number; speed: number; until: number }
  /** Signed in with a confirmed email. */
  account: string | null
  /** The page they play on, see `pages`. */
  page?: string
  /** The shard that holds their connection. Bots have none. */
  at?: Connection
  budget: Map<string, { n: number; at: number }>
  asks: Map<string, { kind: Link['kind']; at: number }>
  /** Who asked them for a kiss or a hug, and when. */
  kissAsks?: Map<string, { at: number; how: Close }>
  /** Who asked them into the photobooth pod, and when. */
  podInvites?: Map<string, number>
  /** Who asked them into a Frost Invaders crew, and when. */
  invAsks?: Map<string, number>
  offers: Map<string, { item: ItemId; at: number }>
  /** Owned things someone wants to hand over, by who it is from. */
  gifts: Map<string, { key: string; at: number; wrap: boolean; buy: boolean }>
  game?: { id: GameId; at: number }
  carnival?: { id: CarnivalGame; at: number }
  /** In a match: health left, when they are back in, and how much gel they may still land. */
  fight?: { health: number; until: number; gel: number; at: number }
  /** When their melee weapon last swung. */
  swingAt?: number
  /** While their kite is up: when its string snaps, mostly never. */
  snapAt?: number
  /** Checked as an admin, so their phone shows new top-ups and stall requests. */
  admin?: boolean
  /** Their drone while it flies. `at`: when it was last heard of. */
  drone?: { x: number; z: number; at: number }
  muted: boolean
  /** When they last moved or did anything, for sending out people who walked away. */
  active: number
  afkWarned?: boolean
  /** Set for test players, who have no connection. */
  bot?: Bot
}

/** Page ids are long and random, and only the server and that browser ever see them. */
const isPageId = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{32}$/.test(x)
const festiveRef = (uid: string, card: FestiveCard) => `${uid}:${card.id}:${card.year}`

/** [burst, refill seconds per action] */
const LIMITS = {
  app: [20, 0.4],
  dm: [6, 0.8], dmGet: [10, 0.5], dmImg: [60, 0.1], dmRead: [20, 0.3], dmReact: [8, 0.5], dmType: [4, 1.5], dmUnsend: [8, 0.5], dmChat: [8, 1],
  feedPost: [3, 10], feedSay: [5, 3], feedTap: [20, 0.4], feedGet: [40, 0.2],
  jobAsk: [5, 4], jobTake: [6, 1], jobSign: [3, 4],
  chat: [1, 0.95], typing: [6, 1], drone: [12, 0.15], power: [4, 1], world: [3, 4], wish: [2, 15], snap: [3, 8], snapGet: [40, 0.2], hang: [2, 30], wallGet: [60, 0.1], snapReply: [4, 4], unsnap: [10, 1], super: [3, 5], music: [2, 10], buy: [4, 10], paid: [4, 5], ask: [4, 4], kiss: [3, 4], kissEnd: [4, 1], lean: [4, 1], pod: [6, 1], podSet: [8, 0.5], podInvite: [6, 2], podJoin: [4, 2], give: [5, 3], gift: [5, 3], takeGift: [6, 2], look: [4, 3], status: [3, 5], moments: [4, 5], topup: [5, 10], unlock: [4, 2], pile: [4, 2], pileBuy: [4, 2], floor: [8, 1], floorGive: [6, 0.6], speaker: [10, 0.5], speakerAdd: [4, 4], pitch: [4, 2], camp: [10, 0.5], feed: [12, 0.4], tentAsk: [3, 5], tentLet: [6, 1], tentOut: [6, 1], potAsk: [3, 5], potLet: [6, 1], potOut: [6, 1], potPour: [6, 0.5], potFill: [3, 2], coffeeSet: [8, 0.5], coffee: [8, 0.5], coffeePour: [6, 0.5], gear: [6, 1], gearUp: [6, 1], twig: [8, 0.5], cut: [8, 0.5], shelter: [4, 2], build: [8, 0.5], daily: [3, 5], festive: [3, 5], thleng: [4, 2], ruai: [6, 1], bag: [6, 2], war: [5, 2], warVote: [6, 2], warGo: [3, 5], warWait: [3, 4], warInvite: [8, 3], warHit: [60, 0.02], swing: [12, 0.25], kit: [6, 2], firework: [4, 0.8], fetch: [4, 2], fetchEnd: [4, 2], buyStock: [8, 0.5], plant: [4, 1.5], reload: [6, 0.5], spell: [4, 1], pickFirework: [10, 0.3], contact: [10, 1], outfit: [6, 2], unoutfit: [6, 2], pets: [6, 1], spin: [3, 5], carnival: [6, 3], carnivalWin: [3, 10], biz: [6, 2], bizPing: [20, 0.5], score: [8, 0.25], inv: [40, 0.05], invNew: [4, 2], invAsk: [8, 2], invJoin: [4, 2], invLeave: [6, 1], invGo: [4, 2], other: [20, 0.25],
} as const
/** Messages to everyone, from all players together: burst, and how many a second after that. */
const WORLD_CHAT = [12, 5] as const
/** On a ride, a swing or a gym bar, or in the river. */
const RIDING: ReadonlySet<number> = new Set([Anim.seat, Anim.swing, Anim.slide, Anim.pullup, Anim.lift, Anim.pushup, Anim.paddle, Anim.swim])
/** How long an arcade run waits for somebody who lost their connection. */
const RUN_KEEP_MS = 10 * 60_000
const FEST_PROMO_MS = 15 * 60_000
/** Every 15 minutes the next one goes out. Ones with a `cam` send the stage cam there while they are up. */
const FEST_PROMOS: { text: string; kind: AnnounceKind; cam?: CamSpot }[] = [
  { kind: 'ride', cam: 'zip', text: 'Fly the zip line in Ngei Ngei Park! Take the glass elevator up the tower and ride the cable all the way to the stage.' },
  { kind: 'fest', text: 'Take a break and explore the carnival. Play a game and win rewards!' },
  { kind: 'ride', cam: 'coaster', text: 'The roller coaster is running at the carnival. Grab a seat at the station and hold on tight!' },
  { kind: 'game', text: 'Try a game around the fest for a chance to win rewards. Block Blast has a new hourly challenge!' },
  { kind: 'ride', cam: 'ferris', text: 'The ferris wheel is turning at the carnival. Ride it for the best view of the whole fest!' },
  { kind: 'fest', text: 'Visit Spin the Wheel at the carnival and try your luck at winning a prize!' },
  { kind: 'game', cam: 'carnival', text: 'Carnival games are open: Ring Toss, Duck Shoot, Balloon Pop and High Striker. Win prizes to take home!' },
  { kind: 'fest', text: 'Stop by the Store area to claim free items, then visit the rewards tent for daily coins and more ways to earn!' },
  { kind: 'charity', cam: 'charity', text: 'Enjoying the fest? Every donation keeps tlangmi.co running. Find the support booth in the photobooth.' },
  { kind: 'fest', cam: 'photobooth', text: 'Get your official Winter Fest photo at the photobooth! Bring your friends, strike a pose and add your picture to the photo wall.' },
  { kind: 'ride', cam: 'carousel', text: 'Hop on the carousel at the carnival for a gentle spin.' },
  { kind: 'fest', text: 'Take a stroll through Market Street and visit the stalls to see what is on offer.' },
]
/** Rin, 2026-12-20: invite players to the Discord, with a Join button. Every 4th promo slot (once an hour), when an admin has set the link. */
const DISCORD_PROMO = { kind: 'invite' as const, discord: true, text: 'Join the Winter Fest Discord! Chat with everyone, hear about events first and find friends to play with.' }
const DISCORD_EVERY = 4
/** What turns up around the fest the rest of the year, rolled from the odds in STOCK. */
function stockItem(): StockItem {
  let roll = Math.random()
  return STOCK_ITEMS.find((i) => (roll -= STOCK[i].odds) < 0) ?? 'firework'
}
/** On the New Year hour mostly fireworks, so there is always one to pick up and light (a few fountains and bombs for colour). */
function nyeFireworkItem(): StockItem {
  const roll = Math.random()
  return roll < 0.7 ? 'firework' : roll < 0.85 ? 'fountain' : 'bomb'
}

/** A place kept for someone who was sent to a shard and has not said hello yet. */
const HELD_MS = 10_000
/** Up on the hill nothing is sold, only brought (Rin, 2026-12-26). */
const SHUT = 'The Store is closed up on the hill. Order it in Taxi & food, and a rider brings it.'
const ASK_TTL = 20_000
const ASK_RANGE = 8
/** How often stalls are read again while people are here. Admins can do it at once. */
const STALLS_MS = 60_000
/** How often the player list's coin counts are worked out again. */
const RICH_MS = 5000
const ADMIN_MS = 60_000
/** How often we look whether the YouTube channel went live, while people are here. */
const STAGE_MS = 60_000
/**
 * While a stream is on, or dropped out in the last few minutes, we look much more often, so a
 * stream that hiccups is back on the screens within seconds rather than a minute.
 */
const STAGE_LIVE_MS = 15_000
const STAGE_WATCH_MS = 10 * 60_000
/** How long YouTube may say the stream is off before the screens believe it. */
const STAGE_GRACE_MS = 45_000
/** How long a live stream stays up when YouTube stops telling us about it. */
const STAGE_KEEP_MS = 5 * 60_000
/** How often YouTube is asked whether a live show an admin put on is still going, and how soon it is asked again before that is believed. */
const LIVE_CHECK_MS = 60_000
const LIVE_SURE_MS = 15_000
/** How long after checkout opened we still look for a payment we were not told about. */
const ORDER_CHECK_MS = 3 * 24 * 60 * 60 * 1000

/** How long a guest's name and avatar are kept after their last visit. */
const FORGET_MS = 90 * 24 * 60 * 60 * 1000
/** How many top-ups one wallet can have waiting. */
const TOPUPS_OPEN = 3

const hash = async (s: string) => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * The hub: one object that owns the rules and everything worth keeping, in its SQLite. Players are
 * connected to shards (shard.ts), which pass on what players say and get back one merged frame of
 * everybody's movement per tick. It stays in memory (no hibernation) while people are here.
 */
export class Festival extends Server<Env & Cloudflare.Env> {
  players = new Map<string, Player>()
  links: Link[] = []
  /** The photobooth pod, while anyone is in it. */
  pod: BoothPod | null = null
  podTimer: ReturnType<typeof setTimeout> | null = null
  /** Connected shards. An id is the shard's number, a dot and something random. */
  shards = new Map<string, Connection>()
  /** Connections that said hello and have not left, so nobody appears after leaving. */
  here = new Set<string>()
  /** The connection each open page has, by page id. */
  pages = new Map<string, { id: string; at: Connection }>()
  held: { shard: number; at: number }[] = []
  byNumber: (Player | undefined)[] = []
  spare: number[] = []
  moved = new Map<number, ArrayBuffer>()
  shots: Shot[] = []
  worldChat = { n: WORLD_CHAT[0] as number, at: 0 }
  timer: ReturnType<typeof setInterval> | null = null
  botMode: BotMode = 'wander'
  /** From the database; test stalls fill in around them. */
  booked: StallInfo[] = []
  stallsAt = 0
  /** The player list's coin counts, as last sent, and when they were worked out. */
  rich = { json: '[]', at: 0 }
  shownStalls = '[]'
  shownOwners = '{}'
  /** What the YouTube channel has on. Kept in kv, so the first visitor after a restart has a picture too. */
  stage: Stage | null = null
  /** Videos an admin scheduled, soonest first. */
  shows: Show[] = []
  stageAt = 0
  liveSeen = 0
  adminOk = new Map<string, number>()
  logins = new Map<string, { who: Login; until: number }>()
  war = noWar()
  promoAt = 0
  promoIndex = 0
  /** Names the match in the ledger, so its tickets are charged once. */
  warId = ''
  warNews = 0
  /** Stall requests, ads, decorations, the stats board and the charity booth: biz.ts. */
  biz = new Biz(this)
  /** Riders, food orders and scooter rides: jobs.ts. */
  jobs = new Jobs(this)
  /** The dance floor in Ramhlun North: floor.ts. */
  floor = new Floor(this)
  /** Planted Bluetooth speakers and projectors, and their queues: speakers.ts. */
  speakers = new Speakers(this)
  video = (id: string) => videoInfo(this.env, id)
  playlist = (id: string, most: number) => playlistInfo(this.env, id, most)
  camps = new Camps(this)
  river = new River(this)
  speakerOn = (me: Player, craft: number, at: { x: number; z: number; ry: number }) => this.speakers.dock(me, craft, at)
  speakerOff = (craft: number, at: { x: number; z: number }, uid?: string) => this.speakers.undock(craft, at, uid)
  fishOf = (uid: string) => this.river.bucket(uid)
  /** Another one of these would be a second tent of the same size. */
  tentTwice = (uid: string, item: unknown) => isTent(item) && this.camps.hasTent(uid, item)
  takeFish = (uid: string, id: unknown) => this.river.take(uid, id)
  fishBack = (uid: string, f: { fish: FishId; kg: number }) => this.river.putBack(uid, f)
  bucketsOut = (uid: string, kind: BucketItem) => this.camps.buckets(uid, kind)
  fishMoved = (uid: string) => this.camps.showFish(uid)
  /** Private chats: dms.ts. */
  dms = new Dms(this)
  /** Posts, profiles and followers in the Snap app: feed.ts. */
  feed = new Feed(this)
  pics() { return this.env.PICS }
  later(work: Promise<unknown>) { this.ctx.waitUntil(work) }
  /** Who came, for how long and what they did, for the admin page: visits.ts. */
  visits = new Visits(this)
  /** A few seconds of the fest every 5 to 10 minutes, to film later: moments.ts. */
  moments = new Moments(this)

  onStart() {
    const sql = this.ctx.storage.sql
    sql.exec(`CREATE TABLE IF NOT EXISTS music (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, name TEXT NOT NULL, vid TEXT NOT NULL, title TEXT NOT NULL, secs INTEGER NOT NULL, status TEXT NOT NULL, at INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS wishes (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT, name TEXT, text TEXT, color TEXT, ts INTEGER)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS scores (game TEXT, uid TEXT, name TEXT, score INTEGER, ts INTEGER, PRIMARY KEY (game, uid))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS stock (uid TEXT, item TEXT, n INTEGER, PRIMARY KEY (uid, item))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS blast_hour (hour INTEGER, uid TEXT, name TEXT, score INTEGER, acct INTEGER, ts INTEGER, PRIMARY KEY (hour, uid))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS blast_winners (hour INTEGER PRIMARY KEY, uid TEXT, name TEXT, score INTEGER)`)
    if (!sql.exec(`PRAGMA table_info(blast_winners)`).toArray().some((c) => c.name === 'streak')) sql.exec(`ALTER TABLE blast_winners ADD COLUMN streak INTEGER NOT NULL DEFAULT 1`)
    sql.exec(`CREATE TABLE IF NOT EXISTS blast_announcements (hour INTEGER, kind TEXT, PRIMARY KEY (hour, kind))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS war_top (uid TEXT PRIMARY KEY, name TEXT, splats INTEGER, wins INTEGER, mvps INTEGER, ts INTEGER)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS snaps (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT, name TEXT, caption TEXT, img TEXT, aud TEXT, ts INTEGER)`)
    if (!sql.exec(`PRAGMA table_info(snaps)`).toArray().some((c) => c.name === 'names')) sql.exec(`ALTER TABLE snaps ADD COLUMN names TEXT`)
    sql.exec(`CREATE TABLE IF NOT EXISTS wall (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT, name TEXT, img TEXT, ts INTEGER)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS snap_views (snap INTEGER, uid TEXT, PRIMARY KEY (snap, uid))`)
    for (const col of ['name TEXT', 'ts INTEGER']) if (!sql.exec(`PRAGMA table_info(snap_views)`).toArray().some((c) => c.name === col.split(' ')[0])) sql.exec(`ALTER TABLE snap_views ADD COLUMN ${col}`)
    sql.exec(`CREATE TABLE IF NOT EXISTS snap_likes (snap INTEGER, uid TEXT, name TEXT, ts INTEGER, PRIMARY KEY (snap, uid))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS snap_replies (id INTEGER PRIMARY KEY AUTOINCREMENT, snap INTEGER, uid TEXT, name TEXT, text TEXT, ts INTEGER)`)
    sql.exec(`CREATE INDEX IF NOT EXISTS snap_replies_snap ON snap_replies (snap)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS supers (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT, name TEXT, text TEXT, tier TEXT, status TEXT, start_at INTEGER, ts INTEGER)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, uid TEXT, coins INTEGER, paise INTEGER, payment TEXT, ts INTEGER)`)
    // A balance is the sum of its ledger rows. (kind, ref) is unique, so nothing is ever credited or charged twice.
    sql.exec(`CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, delta INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, ts INTEGER NOT NULL, UNIQUE (kind, ref))`)
    sql.exec(`CREATE INDEX IF NOT EXISTS ledger_uid ON ledger (uid)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS bans (uid TEXT, kind TEXT, name TEXT, ts INTEGER, PRIMARY KEY (uid, kind))`)
    // An account is a login (auth.ts) tied to one wallet. People are everyone who has been here, with what they last wore and carried.
    sql.exec(`CREATE TABLE IF NOT EXISTS accounts (sub TEXT PRIMARY KEY, uid TEXT NOT NULL UNIQUE, email TEXT NOT NULL, ts INTEGER NOT NULL)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS people (uid TEXT PRIMARY KEY, name TEXT, look TEXT, items TEXT, seen INTEGER)`)
    sql.exec(`CREATE INDEX IF NOT EXISTS people_seen ON people (seen)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS owned (uid TEXT, item TEXT, ts INTEGER, PRIMARY KEY (uid, item))`)
    // How many kites each player lost to the wind. The first ones were sold for good, they are counted now like the rest
    sql.exec(`CREATE TABLE IF NOT EXISTS kites_lost (uid TEXT PRIMARY KEY, n INTEGER)`)
    sql.exec(`INSERT INTO stock (uid, item, n) SELECT uid, item, 1 FROM owned WHERE item = 'kite' ON CONFLICT (uid, item) DO UPDATE SET n = n + 1`)
    sql.exec(`DELETE FROM owned WHERE item = 'kite'`)
    // Flowers one by one, as each wilts at its own time. How many there are is in `stock`, like everything else
    sql.exec(`CREATE TABLE IF NOT EXISTS blooms (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, item TEXT NOT NULL, wilts INTEGER NOT NULL)`)
    sql.exec(`CREATE INDEX IF NOT EXISTS blooms_uid ON blooms (uid, item)`)
    sql.exec(`CREATE INDEX IF NOT EXISTS blooms_wilts ON blooms (wilts)`)
    // Every gift that went through, so support can see where a bought thing went
    sql.exec(`CREATE TABLE IF NOT EXISTS gifts (from_uid TEXT, to_uid TEXT, item TEXT, ts INTEGER)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS topups (id TEXT PRIMARY KEY, uid TEXT NOT NULL, coins INTEGER NOT NULL, paise INTEGER NOT NULL, status TEXT NOT NULL, ts INTEGER NOT NULL)`)
    sql.exec(`CREATE INDEX IF NOT EXISTS topups_uid ON topups (uid)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS contacts (uid TEXT NOT NULL, tag TEXT NOT NULL, name TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (uid, tag))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS outfits (uid TEXT NOT NULL, slot INTEGER NOT NULL, name TEXT NOT NULL, look TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (uid, slot))`)
    sql.exec(`CREATE TABLE IF NOT EXISTS piles (uid TEXT PRIMARY KEY, things TEXT NOT NULL, at INTEGER NOT NULL)`)
    sql.exec(`CREATE TABLE IF NOT EXISTS spins (uid TEXT PRIMARY KEY, at INTEGER NOT NULL)`)
    // Plates put down for Dawhthlak Zan. `gift` is empty until its owner opens it
    sql.exec(`CREATE TABLE IF NOT EXISTS plates (uid TEXT NOT NULL, year INTEGER NOT NULL, side INTEGER NOT NULL, ts INTEGER NOT NULL, gift TEXT, PRIMARY KEY (uid, year))`)
    this.readThleng()
    this.ruai = ruaiPhase(this.festiveNow())
    setRuaiTables(this.ruai !== null)
    Biz.tables(sql)
    Jobs.tables(sql)
    Camps.tables(sql)
    River.tables(sql)
    Speakers.tables(sql)
    Dms.tables(sql)
    Feed.tables(sql)
    Visits.tables(sql)
    Moments.tables(sql)
    this.visits.start()
    this.moments.start()
    // Sets its clock for the nightly reel, the first time
    this.ctx.waitUntil(studioOf(this.env).wake().catch((e) => console.error('studio', e)))
    this.ctx.waitUntil(this.tagPeople())
    this.jobs.zone = this.kv('noVehicles') === 'true'
    this.jobs.start()
    this.camps.start()
    this.speakers.start()
    this.river.start()
    if (!sql.exec(`PRAGMA table_info(people)`).toArray().some((c) => c.name === 'pets')) sql.exec(`ALTER TABLE people ADD COLUMN pets TEXT`)
    if (!sql.exec(`PRAGMA table_info(people)`).toArray().some((c) => c.name === 'status')) sql.exec(`ALTER TABLE people ADD COLUMN status TEXT`)
    // Guests who never had coins are forgotten after a while
    sql.exec(`DELETE FROM people WHERE seen < ? AND uid NOT IN (SELECT uid FROM accounts) AND uid NOT IN (SELECT uid FROM ledger)`, Date.now() - FORGET_MS)
    this.feed.start()
    this.shownStalls = JSON.stringify(this.stalls())
    this.shownOwners = JSON.stringify(this.stallOwners())
    this.stage = JSON.parse(this.kv('stage') ?? 'null') as Stage | null
    this.shows = JSON.parse(this.kv('shows') ?? '[]') as Show[]
    this.promoAt = Number(this.kv('festPromoAt')) || Date.now()
    this.promoIndex = Number(this.kv('festPromoIndex')) || 0
  }

  sendTo(id: string, m: ServerMsg) {
    this.players.get(id)?.at?.send(note('p', id, JSON.stringify(m)))
  }
  all(m: ServerMsg, without = '') {
    this.moments.heard(m)
    const s = note('a', without, JSON.stringify(m))
    for (const c of this.shards.values()) c.send(s)
  }
  near(p: Player, m: ServerMsg, reach: number = NEAR_M) {
    this.moments.heard(m)
    const s = note('n', `${p.id},${p.p[0]},${p.p[2]},${reach}`, JSON.stringify(m))
    for (const c of this.shards.values()) c.send(s)
  }

  /** Tells the people round a drone where it is. It can be far from its pilot, so this goes by where the drone is. */
  private droneAt(me: Player, p: unknown) {
    const was = me.drone
    if (p === null) {
      if (!was) return
      me.drone = undefined
      return this.roundDrone(me, was, null)
    }
    if (!Array.isArray(p) || p.length !== 6 || !p.every(Number.isFinite) || !this.allow(me, 'drone')) return
    const [x, y, z, yaw, pitch, rec] = p as number[]
    // Further out or higher than any drone flies
    if (Math.abs(x) > 600 || Math.abs(z) > 600 || y < -5 || y > 300) return
    const r = (n: number) => Math.round(n * 100) / 100
    me.drone = { x, z, at: Date.now() }
    this.roundDrone(me, me.drone, [r(x), r(y), r(z), r(Math.atan2(Math.sin(yaw), Math.cos(yaw))), r(Math.max(-1.6, Math.min(1.6, pitch))), rec ? 1 : 0])
  }
  private roundDrone(me: Player, d: { x: number; z: number }, p: DroneAt | null) {
    const json = JSON.stringify({ t: 'drone', id: me.id, p } satisfies ServerMsg)
    const laps = [0]
    // Ramhlun North goes round, so both its ends are next to each other
    if (d.z < RN.z1) laps.push(d.x < (RN.x0 + RN.x1) / 2 ? RN_LAP : -RN_LAP)
    for (const lap of laps) {
      const s = note('n', `,${d.x + lap},${d.z},${DRONE_SEE_M}`, json)
      for (const c of this.shards.values()) c.send(s)
    }
    // Other pilots look from their own drones
    const now = Date.now()
    for (const o of this.players.values()) {
      if (!o.drone || o === me || now - o.drone.at > DRONE_LOST_MS) continue
      if (Math.hypot(o.drone.x - d.x, o.drone.z - d.z) <= DRONE_SEE_M && laps.every((lap) => Math.hypot(o.p[0] - d.x - lap, o.p[2] - d.z) > DRONE_SEE_M)) o.at?.send(note('p', o.id, json))
    }
  }

  /** Called by the worker for /api/open: a browser tab opened the page. */
  pageOpened(from: unknown) { this.visits.opened(from) }
  /** Called by the worker for /api/sponsor. */
  sponsorLogo(v: number): string | null { return this.biz.sponsorLogo(v) }
  private desk = new WeatherDesk(this.env)
  /** Called by the worker for /api/weather. */
  async weather(): Promise<string | null> { const w = await this.desk.get(); return w && JSON.stringify(w) }
  /** The weather an admin put over the fest, while it lasts. */
  skyPick(): SkyPick | null { return pickOn(JSON.parse(this.kv('skyPick') ?? 'null') as SkyPick | null, Date.now()) }

  get shardCount() {
    return Math.max(1, Math.floor(Number(this.env.SHARD_COUNT)) || 10)
  }
  get shardSize() {
    return Math.max(1, Math.floor(Number(this.env.SHARD_SIZE)) || 100)
  }
  /** The cap on players: an admin's number while the limit is on, else all shards together. */
  limit(): number {
    const l = JSON.parse(this.kv('limit') ?? 'null') as { on: boolean; n: number } | null
    return l?.on && l.n > 0 ? Math.floor(l.n) : this.shardCount * this.shardSize
  }
  /** What is still open for admins: top-ups waiting for money, and paid stall requests not yet decided. */
  waiting() {
    return {
      topups: this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM topups WHERE status = 'waiting'`[0].n,
      stalls: this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM stall_requests WHERE status = 'paid'`[0].n,
      charity: this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM donations WHERE status = 'waiting'`[0].n,
    }
  }
  /**
   * Phones the admin through Telegram when set up, and tells admins who are playing on their in-game
   * phone. An empty text only updates the counts, after something was settled.
   */
  notify(text: string, action?: TelegramAction) {
    if (text && action?.kind === 'topup' && telegramApprovalsOn(this.env)) {
      this.ctx.waitUntil(telegram(this.env, text, [[
        { text: '✅ Approve', callback_data: `wf:topup:approve:${action.id}` },
        { text: '❌ Refuse', callback_data: `wf:topup:refuse:${action.id}` },
      ]]))
    } else if (text && action?.kind === 'charity' && telegramApprovalsOn(this.env)) {
      this.ctx.waitUntil(telegram(this.env, text, [[
        { text: '✅ Money arrived', callback_data: `wf:charity:approve:${action.id}` },
        { text: '❌ Not found', callback_data: `wf:charity:refuse:${action.id}` },
      ]]))
    } else if (text && action?.kind === 'topup') this.ctx.waitUntil(telegram(this.env, text))
    else if (text && action?.kind === 'stall' && telegramApprovalsOn(this.env)) {
      this.ctx.waitUntil(this.telegramStall(text, action.owner, action.slot, action.biz))
    } else if (text) this.ctx.waitUntil(telegram(this.env, text))
    const counts = this.waiting()
    const short = text.split('\n')[0]
    for (const p of this.players.values()) if (p.admin) this.sendTo(p.id, { t: 'adminAlert', ...(short && { text: short }), ...counts })
  }
  /** Adds business-review buttons to a stall request whose profile is pending. */
  async telegramStall(text: string, owner: string, requestedSlot: number, biz?: string) {
    const info = await forReview(this.env, owner, biz).catch((e) => { console.error('Telegram stall lookup failed', e); return null })
    if (info?.business.status !== 'pending') {
      await telegram(this.env, `${text}\nNo pending business profile was found. Review the shop in Admin → Shops.`)
      return
    }
    const { business, free: slots } = info
    // The one they paid for comes first, as there are more plots than fit on a phone
    slots.sort((a, b) => Number(b === requestedSlot) - Number(a === requestedSlot))
    const rows: { text: string; callback_data: string }[][] = []
    for (let i = 0; i < slots.length; i += 3) rows.push(slots.slice(i, i + 3).map((n) => ({ text: `Approve ${n === requestedSlot ? '★ ' : ''}${slotText(n).replace(' in Ramhlun North', ', Ramhlun N')}`, callback_data: `wf:business:approve:${business.id}:${n}` })))
    rows.push([{ text: 'Reject & refund fee', callback_data: `wf:business:reject:${business.id}` }])
    await telegram(this.env, `${text}\nBusiness: ${business.name} (${business.status}). Choose an available stall to approve, or reject and refund.`, rows)
  }
  /** Telegram's protected webhook. Only configured admins can settle requests from the alert chat. */
  async telegramWebhook(req: Request): Promise<Response> {
    const secret = this.env.TELEGRAM_WEBHOOK_SECRET?.trim()
    if (!secret || req.headers.get('x-telegram-bot-api-secret-token') !== secret) return new Response('Unauthorized', { status: 401 })
    const update = await req.json().catch(() => null) as {
      callback_query?: { id?: string; data?: string; from?: { id?: number }; message?: { chat?: { id?: number }; message_id?: number; text?: string } }
      message?: { from?: { id?: number }; chat?: { id?: number }; message_id?: number; text?: string }
    } | null
    const incoming = update?.message
    const command = incoming?.text?.match(/^\/announce(?:@[A-Za-z0-9_]+)?(?:\s+([\s\S]*))?$/i)
    if (command && incoming?.chat?.id !== undefined && incoming.from?.id !== undefined) {
      const chat = incoming.chat.id
      if (!telegramAdmin(this.env, chat, incoming.from.id)) return Response.json({ ok: true })
      const text = cleanAndCensor(command[1] ?? '', CHAT_MAX)
      const reply = (replyText: string) => telegramApi(this.env, 'sendMessage', {
        chat_id: chat, reply_to_message_id: incoming.message_id, text: replyText,
      })
      if (!text) {
        await reply('Usage: /announce <message>')
        return Response.json({ ok: true })
      }
      this.all({ t: 'announce', text, kind: 'admin' })
      await reply('Announcement sent to everyone in the fest.')
      return Response.json({ ok: true })
    }
    const q = update?.callback_query
    if (!q?.id || !q.data) return Response.json({ ok: true })
    const chat = q.message?.chat?.id
    const user = q.from?.id
    const answer = (text: string, show_alert = false) => telegramApi(this.env, 'answerCallbackQuery', { callback_query_id: q.id, text, show_alert })
    if (chat === undefined || user === undefined || !telegramAdmin(this.env, chat, user)) {
      await answer('This button is for an authorized admin.', true)
      return Response.json({ ok: true })
    }
    const topup = q.data.match(/^wf:topup:(approve|refuse):(WF[A-Z0-9]{6})$/)
    const charity = q.data.match(/^wf:charity:(approve|refuse):(DN[A-Z0-9]{10})$/)
    const business = q.data.match(/^wf:business:(approve|reject):([0-9a-f-]{36})(?::([0-9]{1,2}))?$/i)
    let message = ''
    let clearButtons = true
    if (topup) {
      const approved = topup[1] === 'approve'
      if (!this.closeTopup(topup[2], approved)) message = 'This top-up was already settled.'
      else {
        this.notify('')
        message = approved ? 'Top-up approved. Coins were added.' : 'Top-up refused.'
      }
    } else if (charity) {
      const approved = charity[1] === 'approve'
      const res = this.biz.admin({ action: 'donate', id: charity[2], on: approved })
      const out = res ? await res.json().catch(() => null) as { ok?: boolean } | null : null
      message = !out?.ok ? 'This gift was already settled.' : approved ? 'Gift approved. It is announced and the coins were added.' : 'Gift refused.'
    } else if (business) {
      const approved = business[1] === 'approve'
      const slot = approved ? Number(business[3]) : null
      const record = await review(this.env, business[2].toLowerCase(), approved ? 'approved' : 'rejected', slot, 'Reviewed via Telegram', user).catch((e) => { console.error('Telegram business review failed', e); return 'Could not review this shop. Please try again.' })
      if (typeof record === 'string') {
        message = record
        clearButtons = !/taken|could not/i.test(message)
      } else {
        const feeResponse = this.biz.admin({ action: 'stallFee', id: record.id, owner: record.owner, on: approved })
        const feeResult = feeResponse ? await feeResponse.json().catch(() => null) as { ok?: boolean; error?: string } | null : null
        if (!feeResult?.ok) {
          clearButtons = false
          message = `The shop profile changed, but its stall fee needs attention${feeResult?.error ? `: ${feeResult.error}` : '.'}`
        }
        else {
          if (approved) await this.refreshStalls()
          this.notify('')
          message = approved ? `${record.name} approved for ${slotText(slot!)}.` : `${record.name} rejected and fee refunded.`
        }
      }
    } else message = 'This approval button is no longer valid.'
    await answer(message, message.startsWith('Could not') || message.startsWith('The shop profile changed'))
    const msg = q.message
    if (msg?.message_id !== undefined && clearButtons) {
      await telegramApi(this.env, 'editMessageText', {
        chat_id: chat, message_id: msg.message_id,
        text: `${msg.text ?? ''}\n\n${message}`,
        reply_markup: { inline_keyboard: [] },
      })
    }
    return Response.json({ ok: true })
  }
  /** Called by the worker for /api/me: how an account looked when it was last here. Null when it never was. */
  profile(sub: string): string | null {
    const row = this.sql<{ uid: string; name: string; look: string }>`SELECT p.uid, p.name, p.look FROM accounts a JOIN people p ON p.uid = a.uid WHERE a.sub = ${sub}`[0]
    if (!row) return null
    const owned = this.owned(row.uid)
    return JSON.stringify({ name: row.name, look: wearable(sanitizeLook(JSON.parse(row.look)), owned), owned })
  }
  /** The avatar each booked stall's owner keeps, when they have a game account. */
  stallOwners(): Record<number, StallOwner> {
    const out: Record<number, StallOwner> = {}
    for (const [n, sub] of owners) {
      const uid = this.sql<{ uid: string }>`SELECT uid FROM accounts WHERE sub = ${sub}`[0]?.uid
      const row = uid && this.sql<{ name: string; look: string }>`SELECT name, look FROM people WHERE uid = ${uid}`[0]
      if (row) out[n] = { name: row.name, look: sanitizeLook(JSON.parse(row.look)) }
    }
    return out
  }
  /**
   * Which shard the next player goes to, or -1 when the ground is full. Shards cost money while they
   * run, so a new one opens once the others are three quarters full; until then, least full first.
   */
  place(): number {
    const now = Date.now()
    this.held = this.held.filter((h) => now - h.at < HELD_MS)
    const load = Array.from({ length: this.shardCount }, () => 0)
    for (const p of this.players.values()) if (p.at) load[shardOf(p.at)]++
    for (const h of this.held) load[h.shard]++
    const least = (list: number[]) => list.reduce((a, b) => (load[b] < load[a] ? b : a), list[0] ?? -1)
    const all = [...load.keys()]
    const open = all.filter((i) => load[i] > 0)
    let shard = least(open)
    if (shard < 0 || load[shard] >= this.shardSize * 0.75) shard = least(all)
    if (load[shard] >= this.shardSize) return -1
    this.held.push({ shard, at: now })
    return shard
  }

  onConnect(c: Connection) {
    // A shard that restarted comes back before its old connection is seen to close
    for (const old of [...this.shards.values()]) if (shardOf(old) === shardOf(c)) this.lose(old)
    this.shards.set(c.id, c)
    c.send(note('r', '', JSON.stringify([...this.players.values()].map(toEntry) satisfies Entry[])))
  }
  onClose(c: Connection) {
    this.lose(c)
  }
  onError(c: Connection) {
    this.lose(c)
  }
  lose(c: Connection) {
    if (!this.shards.delete(c.id)) return
    for (const p of [...this.players.values()]) if (p.at === c) this.drop(p.id)
    try { c.close(1000) } catch { /* already closed */ }
  }
  enter(p: Omit<Player, 'n'>): Player {
    // Numbers rest for a while before they are used again, so late positions cannot move the wrong person
    const n = this.spare.length > 200 ? this.spare.shift()! : this.byNumber.length
    const me: Player = { ...p, n }
    this.byNumber[n] = me
    this.players.set(me.id, me)
    this.all({ t: 'join', p: toEntry(me) })
    return me
  }
  drop(id: string) {
    this.here.delete(id)
    const p = this.players.get(id)
    if (!p) return
    if (p.page && this.pages.get(p.page)?.id === id) this.pages.delete(p.page)
    this.players.delete(id)
    this.keepRun(p)
    this.podLeave(id)
    this.crews.leave(id)
    this.byNumber[p.n] = undefined
    this.spare.push(p.n)
    this.moved.delete(p.n)
    this.shots = this.shots.filter((shot) => shot.n !== p.n)
    p.asks.clear()
    p.offers.clear()
    p.gifts.clear()
    for (const other of this.players.values()) {
      other.asks.delete(id)
      other.offers.delete(id)
      other.gifts.delete(id)
    }
    this.unlink(id)
    if (!p.bot) { this.jobs.leave(p); this.visits.left(p); this.camps.left(p); this.river.left(p) }
    this.floor.leave(id)
    this.speakers.left(p.uid)
    if (this.fetching()?.id === id) { this.thrown = null; this.all({ t: 'fetch', f: null }) }
    this.all({ t: 'leave', id })
    this.quitWar(id)
    if (!this.humans && this.timer) {
      clearInterval(this.timer)
      this.timer = null
      const kept = this.moments.finish()
      if (kept) this.ctx.waitUntil(kept)
    }
  }

  /** Real players. Bots take no one's place. */
  get humans() {
    let n = 0
    for (const p of this.players.values()) if (!p.bot) n++
    return n
  }

  tick() {
    this.stepBots()
    this.stepWar()
    this.stepBlast()
    this.stepFireworks()
    this.stepKites()
    this.stepFlowers()
    this.stepFestPromo()
    this.stepFestive()
    this.stepThleng()
    this.stepRuai()
    this.stepNewYear()
    this.stepShows()
    this.stepMusic()
    this.crews.tick()
    this.biz.tick()
    this.jobs.tick()
    this.floor.tick()
    this.speakers.tick()
    this.camps.tick()
    this.river.tick()
    this.visits.tick()
    this.checkAway()
    if (Date.now() - this.stallsAt > STALLS_MS) void this.refreshStalls()
    if (Date.now() - this.rich.at > RICH_MS) this.sendRich()
    const watching = this.stage?.live || Date.now() - this.liveSeen < STAGE_WATCH_MS
    // The API's free 10,000 units a day last all day at 2 units every 30 s
    const often = this.env.YOUTUBE_KEY ? STAGE_LIVE_MS * 2 : STAGE_LIVE_MS
    if (Date.now() - this.stageAt > (watching ? often : STAGE_MS)) void this.refreshStage()
    this.moments.tick(this.moved, this.shots)
    // Sent even when nothing moved: shards talk to their players when it arrives
    const frame = packFrame(this.shots, [...this.moved].map(([n, b]) => ({ n, v: new DataView(b), at: 0 })))
    this.moved.clear()
    this.shots = []
    for (const c of this.shards.values()) c.send(frame)
  }

  showsAt = 0
  /** Keeps the schedule and tells everyone. */
  setShows(list: Show[]) {
    this.shows = list.sort((a, b) => a.at - b.at)
    this.put('shows', JSON.stringify(this.shows))
    this.all({ t: 'shows', shows: this.shows })
  }
  /** Once a second: says when a scheduled video starts, and forgets the ones that are over. Players switch by the clock. */
  stepShows() {
    const now = Date.now()
    if (now - this.showsAt < 1000) return
    this.showsAt = now
    if (this.shows.some((s) => s.until <= now)) this.setShows(this.shows.filter((s) => s.until > now))
    void this.checkLive(now)
    const on = showNow(this.shows, now)
    if (!on || this.kv('showTold') === String(on.id)) return
    this.put('showTold', String(on.id))
    this.all({ t: 'announce', kind: 'fest', text: `Now on the big screen: ${on.title || 'a special video'}. Song requests are back when it ends.` })
  }
  liveAskedAt = 0
  /** Set once YouTube said the live show is over, until it is asked a second time. */
  liveOver = 0
  /** A live show without a set end goes on until YouTube says twice in a row that it is over. No answer keeps it on. */
  async checkLive(now: number) {
    const show = this.shows.find((s) => s.open)
    if (!show || now - this.liveAskedAt < (this.liveOver === show.id ? LIVE_SURE_MS : LIVE_CHECK_MS)) return
    this.liveAskedAt = now
    const info = await videoInfo(this.env, show.vid)
    if (!info || !this.shows.includes(show)) return
    if (info !== 'missing' && info.state !== 'none') {
      // Without the API there is no way to tell, so an admin has to stop it
      if (info.state) this.liveOver = 0
      return
    }
    if (this.liveOver !== show.id) { this.liveOver = show.id; return }
    this.setShows(this.shows.filter((s) => s !== show))
    this.all({ t: 'announce', kind: 'fest', text: 'The live show is over. Song requests are open again.' })
  }
  /** An admin puts any public live stream on now, until it ends. Returns why not, or null once it is on. */
  async addLive(url: string): Promise<string | null> {
    const vid = youtubeId(url)
    if (!vid) return 'That does not look like a YouTube link. Open the live video itself and copy the link from its Share button.'
    const info = await videoInfo(this.env, vid)
    if (info === 'missing') return 'YouTube has no public video at that link.'
    if (!info) return 'Could not check that video with YouTube just now. Try again in a minute.'
    if (!info.embeddable) return 'The owner of that video does not let it play outside YouTube.'
    if (info.adult) return 'YouTube does not play age-restricted videos on other sites.'
    if (info.state === 'upcoming') return 'That live has not started yet. Put it on once it is live, or give it a time under Schedule.'
    if (info.state === 'none') return 'That video is not live right now. For a recorded video, use Schedule or Play another YouTube link.'
    const now = Date.now()
    const id = (Number(this.kv('showId')) || 0) + 1
    this.put('showId', String(id))
    this.liveAskedAt = now
    // It takes the place of whatever scheduled or live video is on
    this.setShows([...this.shows.filter((s) => !s.open && s.at - SHOWS.leadMs > now), { id, vid, title: cleanAndCensor(info.title, 80), at: now + SHOWS.leadMs, until: now + SHOWS.openMs, live: true, open: true, ...(info.began && { began: info.began }) }])
    return null
  }
  /** An admin gives a video a time. Returns why not, or null once it is in. */
  async addShow(url: string, at: number, mins: number): Promise<string | null> {
    const vid = youtubeId(url)
    if (!vid) return 'That does not look like a YouTube link. Copy it from the Share button on YouTube.'
    if (!Number.isFinite(at) || at < Date.now() - 2 * 60_000) return 'Pick a time that has not passed yet.'
    if (at > Date.now() + SHOWS.aheadMs) return 'Pick a time in the next 60 days.'
    if (mins && !(mins >= 1 && mins <= SHOWS.maxMins)) return `The length must be between 1 and ${SHOWS.maxMins} minutes.`
    const info = await videoInfo(this.env, vid)
    if (info === 'missing') return 'YouTube has no public video at that link.'
    if (!info) return 'Could not check that video with YouTube just now. Try again in a minute.'
    if (!info.embeddable) return 'The owner of that video does not let it play outside YouTube.'
    if (info.adult) return 'YouTube does not play age-restricted videos on other sites.'
    // A set length cuts a video short; it never runs past its own end
    const set = Math.round(mins * 60)
    const secs = info.live || !info.secs ? set : Math.min(info.secs, set || Infinity)
    if (!secs) return info.live ? 'That is a live stream, so say how many minutes it should stay on.' : 'YouTube did not say how long that video is, so fill in how many minutes it should play.'
    const from = Math.max(at, Date.now() + SHOWS.leadMs)
    const until = from + secs * 1000
    if (this.shows.length >= SHOWS.max) return `There are already ${SHOWS.max} videos scheduled.`
    const clash = showClash(this.shows, from, until)
    if (clash) return `That overlaps with "${clash.title || clash.vid}". Pick another time, or a shorter length.`
    const id = (Number(this.kv('showId')) || 0) + 1
    this.put('showId', String(id))
    this.setShows([...this.shows, { id, vid, title: cleanAndCensor(info.title, 80), at: from, until, live: info.live, ...(info.began && info.live && { began: info.began }) }])
    return null
  }

  musicAt = 0
  /** The request playing now, if any, and the ones waiting, oldest first. */
  musicState(): MusicState {
    const rows = this.sql<{ vid: string; title: string; name: string; secs: number; status: string; at: number }>`SELECT vid, title, name, secs, status, at FROM music WHERE status IN ('playing', 'queued') ORDER BY (status = 'playing') DESC, id LIMIT ${MUSIC.queue + 1}`
    const track = (r: (typeof rows)[number]) => ({ vid: r.vid, title: r.title, name: r.name, secs: r.secs })
    const on = rows.find((r) => r.status === 'playing')
    return { now: on ? { ...track(on), at: on.at, until: on.at + on.secs * 1000 } : null, queue: rows.filter((r) => r.status === 'queued').map(track) }
  }
  /**
   * Once a second: a request that has run its length ends, and the next one starts. An admin's pick
   * or a live show keeps the screen, so requests wait for them.
   */
  stepMusic(force = false) {
    const now = Date.now()
    if (!force && now - this.musicAt < 1000) return
    this.musicAt = now
    const on = this.sql<{ id: number; at: number; secs: number }>`SELECT id, at, secs FROM music WHERE status = 'playing' LIMIT 1`[0]
    const show = showNow(this.shows, now)
    if (on && show && now < on.at + on.secs * 1000) {
      // Cut off by a scheduled video: it was paid for, so it plays again from the top afterwards
      this.sql`UPDATE music SET status = 'queued', at = 0 WHERE id = ${on.id}`
      return this.all({ t: 'music', ...this.musicState() })
    }
    if (on && now < on.at + on.secs * 1000) {
      if (force) this.all({ t: 'music', ...this.musicState() })
      return
    }
    if (on) this.sql`UPDATE music SET status = 'done' WHERE id = ${on.id}`
    const first = this.kv('stream') || this.stage?.live || show ? undefined : this.sql<{ id: number; name: string; title: string; secs: number }>`SELECT id, name, title, secs FROM music WHERE status = 'queued' ORDER BY id LIMIT 1`[0]
    // One that would run into a scheduled video waits until after it
    const next = first && now + MUSIC.leadMs + first.secs * 1000 <= (showsNext(this.shows, now)[0]?.at ?? Infinity) ? first : undefined
    if (next) {
      this.sql`UPDATE music SET status = 'playing', at = ${now + MUSIC.leadMs} WHERE id = ${next.id}`
      this.all({ t: 'announce', kind: 'music', text: `Now on the big screen: ${next.title || 'a music request'}, requested by ${next.name}.` })
    }
    if (on || next || force) this.all({ t: 'music', ...this.musicState() })
  }
  /** A player pays for a YouTube video on the main screen. Checked with YouTube before any coins move. */
  async requestMusic(me: Player, url: string) {
    const tell = (text: string) => this.sendTo(me.id, { t: 'notice', text })
    const vid = youtubeId(url)
    // Rin's call: no requests while the channel is live on the stage
    if (this.stage?.live) return tell('Requests are closed while the stage is live. Try again after the show.')
    // Rin's call: none while a scheduled video plays either
    const closed = () => showNow(this.shows, Date.now()) !== null
    const shut = showNow(this.shows, Date.now())?.live ? 'Song requests are off while a live show is on. Try again when it ends.' : 'Song requests are off while a scheduled video is playing. Try again when it ends.'
    if (closed()) return tell(shut)
    if (!vid) return tell('That does not look like a YouTube link. Copy it from the Share button on YouTube and paste it here.')
    if (this.coins(me.uid) < MUSIC.price) return tell(`A request is ${MUSIC.price.toLocaleString('en-IN')} coins. Top up first.`)
    const count = (rows: { n: number }[]) => rows[0]?.n ?? 0
    if (count(this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM music WHERE status = 'queued'`) >= MUSIC.queue) return tell('The request list is full. Try again in a few minutes.')
    if (count(this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM music WHERE status IN ('queued', 'playing') AND uid = ${me.uid}`) >= MUSIC.each) return tell(`You already have ${MUSIC.each} requests waiting. Ask again once one has played.`)
    const info = await videoInfo(this.env, vid)
    if (info === 'missing') return tell('YouTube has no video at that link.')
    if (info && !info.embeddable) return tell('The owner of that video does not let it play outside YouTube. Try another one.')
    if (info?.live) return tell('Live streams cannot be requested. Pick a video.')
    if (info && info.secs > MUSIC.maxSecs) return tell(`Pick something under ${MUSIC.maxSecs / 60} minutes long.`)
    // Rin's call: songs only. Without a title we cannot tell, so nothing is charged and they try again.
    if (!info) return tell('Could not check that video with YouTube just now. Try again in a minute.')
    const why = notASong({ id: vid, ...info })
    if (why) return tell(why)
    // One may have started while YouTube was answering
    if (closed()) return tell(shut)
    const title = cleanAndCensor(info.title, 80)
    const row = this.sql<{ id: number }>`INSERT INTO music (uid, name, vid, title, secs, status, ts) VALUES (${me.uid}, ${me.name}, ${vid}, ${title}, ${info.secs || MUSIC.guessSecs}, 'queued', ${Date.now()}) RETURNING id`[0]
    if (!this.book(me.uid, -MUSIC.price, 'music', `music:${row.id}`)) {
      this.sql`DELETE FROM music WHERE id = ${row.id}`
      return tell(`A request is ${MUSIC.price.toLocaleString('en-IN')} coins. Top up first.`)
    }
    const ahead = count(this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM music WHERE status IN ('queued', 'playing') AND id < ${row.id}`)
    tell(ahead ? `Requested! ${ahead} ${ahead === 1 ? 'song is' : 'songs are'} ahead of yours.` : 'Requested! It is up next on the big screen.')
    this.all({ t: 'announce', kind: 'music', text: `${me.name} requested song ${title || 'a song'}` })
    this.stepMusic(true)
  }

  /** A local dev server follows the `?now=` of a screen that says hello: the seasonal clock is moved by this many ms. */
  devShift = 0
  festiveNow = () => (this.env.FESTIVE_AT ? Date.parse(this.env.FESTIVE_AT) : Date.now() + this.devShift)
  /** Today's card, if this wallet has not had its coins yet. */
  festiveFor(uid: string): FestiveCard | null {
    const card = festiveOn(this.festiveNow())
    return card && !this.sql`SELECT 1 AS x FROM ledger WHERE kind = 'festive' AND ref = ${festiveRef(uid, card)}`.length ? card : null
  }
  /** Undefined until the first tick, as everyone who joins hears about the card in the welcome. */
  festiveDay?: number
  /** People who are here when the day begins get their card too. */
  stepFestive() {
    const day = indiaDay(this.festiveNow())
    if (day === this.festiveDay) return
    const woke = this.festiveDay === undefined
    this.festiveDay = day
    if (woke || !festiveOn(this.festiveNow())) return
    for (const p of this.players.values()) if (!p.bot) this.sendTo(p.id, { t: 'festive', card: this.festiveFor(p.uid) })
  }

  thleng: ThlengState = { phase: null, left: [0, 0] }
  /** The tables changed, and when everyone last heard. A busy evening is told in steps. */
  thlengNews = false
  thlengAt = 0
  readThleng() {
    const now = this.festiveNow()
    const phase = thlengPhase(now)
    const rows = phase ? this.sql<{ side: number; n: number }>`SELECT side, COUNT(*) AS n FROM plates WHERE year = ${thlengYear(now)} AND gift IS NULL GROUP BY side` : []
    const on = (side: number) => rows.find((r) => r.side === side)?.n ?? 0
    this.thleng = { phase, left: [on(0), on(1)] }
    setThlengTables(phase !== null)
  }
  myThleng(uid: string): MyThleng {
    const now = this.festiveNow()
    const row = thlengPhase(now) && this.sql<{ side: number; gift: string | null }>`SELECT side, gift FROM plates WHERE uid = ${uid} AND year = ${thlengYear(now)}`[0]
    return row ? { side: row.side === 1 ? 1 : 0, ...(row.gift && { gift: JSON.parse(row.gift) }) } : null
  }
  stepThleng() {
    const turned = thlengPhase(this.festiveNow()) !== this.thleng.phase
    if (!turned && !(this.thlengNews && Date.now() - this.thlengAt > 2000)) return
    this.thlengNews = false
    this.thlengAt = Date.now()
    this.readThleng()
    this.all({ t: 'thleng', state: this.thleng })
  }
  placeThleng(me: Player) {
    const say = (text: string) => this.sendTo(me.id, { t: 'notice', text })
    const now = this.festiveNow()
    if (thlengPhase(now) !== 'place') return say('Plates can only be put down on 24 December.')
    if (this.myThleng(me.uid)) return say('Your plate is already on the table.')
    if (!this.owned(me.uid).includes(THLENG)) return say('Get a Thleng from the Store first.')
    this.sql`DELETE FROM owned WHERE uid = ${me.uid} AND item = ${THLENG}`
    this.sql`INSERT INTO plates (uid, year, side, ts) VALUES (${me.uid}, ${thlengYear(now)}, ${me.p[0] < 0 ? 0 : 1}, ${Date.now()})`
    this.thlengNews = true
    this.sendAll(me.uid, { t: 'owned', items: this.owned(me.uid) })
    this.sendAll(me.uid, { t: 'myThleng', mine: this.myThleng(me.uid) })
  }
  /** The plate comes back to its owner, with what was on it. */
  openThleng(me: Player) {
    const now = this.festiveNow()
    const mine = this.myThleng(me.uid)
    if (thlengPhase(now) !== 'open' || !mine || mine.gift) return this.sendTo(me.id, { t: 'myThleng', mine })
    const gift = thlengGift(this.owned(me.uid))
    // No await in here, so two tabs cannot open the same plate
    this.sql`UPDATE plates SET gift = ${JSON.stringify(gift)} WHERE uid = ${me.uid} AND year = ${thlengYear(now)}`
    this.thlengNews = true
    if (gift.coins) this.book(me.uid, gift.coins, 'thleng', `${me.uid}:${thlengYear(now)}`)
    if (gift.key) this.give(me.uid, gift.key)
    this.give(me.uid, THLENG)
    this.sendAll(me.uid, { t: 'myThleng', mine: { ...mine, gift } })
    this.sendTo(me.id, { t: 'myThleng', mine: { ...mine, gift }, gift })
  }

  ruai: RuaiPhase = null
  /** What is left on each wallet's plate. Only kept while the server runs: a new plate is free. */
  ruaiPlates = new Map<string, number>()
  stepRuai() {
    const phase = ruaiPhase(this.festiveNow())
    if (phase === this.ruai) return
    this.ruai = phase
    setRuaiTables(phase !== null)
    this.all({ t: 'ruai', phase })
  }
  plateNow(me: Player, plate: number) {
    if (plate) this.ruaiPlates.set(me.uid, plate)
    else this.ruaiPlates.delete(me.uid)
    for (const p of this.players.values()) if (p.uid === me.uid) { p.plate = plate; this.all({ t: 'plate', id: p.id, plate }) }
  }
  takePlate(me: Player, plate: unknown) {
    const say = (text: string) => this.sendTo(me.id, { t: 'notice', text })
    if (ruaiPhase(this.festiveNow()) !== 'open') return say('The Krismas Ruai counters are open on 26 December, from 4 PM until midnight.')
    if (!atRuaiCounter(me.p[0], me.p[2], 6)) return say('Come to a Krismas Ruai counter first.')
    if (isRuaiPlate(plate)) this.plateNow(me, plate)
  }

  /** Once when the New Year hour begins, and once when it is over. The show itself is worked out on every screen from the clock (newyear.ts). */
  nyOn = false
  stepNewYear() {
    const on = newYearShow(this.festiveNow())
    if (on === this.nyOn) return
    this.nyOn = on
    this.all({ t: 'announce', kind: 'fest', text: on ? 'Happy New Year! Fireworks all hour: look up behind the stage, between the park and the carnival, and around the Tlang peak. Fireworks also lie around every place to pick up.' : 'The New Year fireworks are over. Happy New Year!' })
  }

  stepFestPromo() {
    const now = Date.now()
    if (now - this.promoAt < FEST_PROMO_MS) return
    this.promoAt = now
    this.put('festPromoAt', String(this.promoAt))
    if (this.biz.discord() && Math.floor(now / FEST_PROMO_MS) % DISCORD_EVERY === 0) return this.all({ t: 'announce', ...DISCORD_PROMO })
    const promo = FEST_PROMOS[this.promoIndex % FEST_PROMOS.length]
    this.all({ t: 'announce', ...promo })
    this.promoIndex = (this.promoIndex + 1) % FEST_PROMOS.length
    this.put('festPromoIndex', String(this.promoIndex))
  }

  allow(p: Player, key: keyof typeof LIMITS): boolean {
    const [burst, refill] = LIMITS[key]
    const now = Date.now()
    const b = p.budget.get(key) ?? { n: burst, at: now }
    b.n = Math.min(burst, b.n + (now - b.at) / 1000 / refill)
    b.at = now
    p.budget.set(key, b)
    if (b.n < 1) return false
    b.n -= 1
    return true
  }

  async onMessage(c: Connection, raw: WSMessage) {
    if (!this.shards.has(c.id)) return
    if (typeof raw !== 'string') {
      return readFrame(raw as ArrayBuffer, (s) => void this.shots.push(s), (n, v, at) => {
        const p = this.byNumber[n]
        if (p?.at !== c) return
        const was = p.p
        p.p = unpackPos(v, at)
        // Standing still still sends frames, so only a real change counts as being here
        // On a floaty the river does the moving
        if (p.p.some((x, i) => x !== was[i]) && !this.river.adrift(p.id)) { p.active = Date.now(); p.afkWarned = false }
        this.moved.set(n, v.buffer.slice(at, at + POS_BYTES) as ArrayBuffer)
      })
    }
    const [kind, id, json] = open(raw)
    if (kind === 'b') return this.drop(id)
    let m: ClientMsg
    try {
      m = JSON.parse(json)
    } catch {
      return
    }
    if (!m || typeof m !== 'object') return
    if (kind === 'h') {
      const [who, geo = ''] = id.split(',')
      return m.t === 'hello' ? this.hello(c, who, m, geo) : undefined
    }
    const me = this.players.get(id)
    if (!me || me.at !== c) return
    // A drone reports by itself, so it is no sign that its pilot is still there
    if (m.t === 'drone') return this.droneAt(me, m.p)
    // Stall visits, likes and product views come with ordinary browsing, so they have their own allowance and are dropped quietly
    if (m.t === 'biz' && (m.do === 'visit' || m.do === 'view' || m.do === 'like')) { if (!this.allow(me, 'bizPing')) return }
    // A burst after a hiccup is nothing to scold about: the hits are sent again
    else if (m.t === 'inv') { if (!this.allow(me, 'inv')) return }
    // Reading and typing go by themselves, so they are dropped quietly too
    else if (m.t === 'typing' || m.t === 'dmType' || m.t === 'dmRead' || m.t === 'dmImg' || m.t === 'app') { if (!this.allow(me, m.t)) return }
    else if (m.t === 'dm' && !this.allow(me, 'dm')) {
      this.sendTo(me.id, { t: 'dmNo', k: String(m.k ?? '') })
      return this.sendTo(me.id, { t: 'notice', text: 'Slow down a little.' })
    }
    else if (m.t === 'social' && !this.allow(me, m.do === 'post' ? 'feedPost' : m.do === 'comment' || m.do === 'bio' ? 'feedSay' : m.do === 'like' || m.do === 'follow' || m.do === 'unpost' || m.do === 'uncomment' ? 'feedTap' : 'feedGet')) {
      if ('k' in m) this.sendTo(me.id, { t: 'social', is: 'done', k: String(m.k ?? ''), ok: false })
      return this.sendTo(me.id, { t: 'notice', text: 'Slow down a little.' })
    }
    else if (m.t !== 'dm' && m.t !== 'social' && !this.allow(me, m.t in LIMITS ? (m.t as keyof typeof LIMITS) : 'other')) return this.sendTo(me.id, { t: 'notice', text: 'Slow down a little.' })
    me.active = Date.now()
    me.afkWarned = false
    this.visits.did(me, m)
    switch (m.t) {
      case 'look':
        if (!me.muted) me.name = cleanAndCensor(m.name, NAME_MAX) || me.name
        me.look = wearable(sanitizeLook(m.look), this.owned(me.uid))
        this.remember(me)
        return this.all({ t: 'look', id: me.id, name: me.name, look: packLook(me.look) })
      // Hearing from them at all is what counts
      case 'here':
        return
      case 'status':
        if (me.muted) return
        me.status = cleanAndCensor(m.text, STATUS_MAX)
        this.sql`UPDATE people SET status = ${me.status} WHERE uid = ${me.uid}`
        return this.all({ t: 'status', id: me.id, status: me.status })
      case 'moments': {
        const changed = this.moments.want(me, m.on !== false)
        if (changed.length) this.ctx.waitUntil(studioOf(this.env).forget(changed).catch((e) => console.error('studio', e)))
        return this.sendAll(me.uid, { t: 'moments', on: !this.moments.isOut(me) })
      }
      case 'hold':
        me.hold = isItem(m.item) && !isDisabledItem(m.item) && this.has(me.uid, m.item) && (m.item !== WORK_ITEM || this.jobs.signed(me.uid)) && (m.item !== RUAI_PLATE || !!me.plate) && (!(m.item === KITE || isFlower(m.item)) || this.stockOf(me.uid, m.item) > 0) ? m.item : null
        me.phone = Number.isInteger(m.phone) && m.phone >= 0 ? m.phone % PhoneBit.kiteNo : 0
        const posed = Number.isInteger(m.phone) && m.phone >= 0 ? poseBits(poseOf(m.phone)) : 0
        // A kite needs the wind on the peak. A little leeway, as they may be a step further than was last heard
        if (me.phone & PhoneBit.kite && (me.hold !== KITE || !kiteOk(me.p[0], me.p[2], 2))) me.phone -= PhoneBit.kite
        if (!(me.phone & PhoneBit.kite)) { me.phone %= PhoneBit.kite; me.snapAt = undefined }
        else me.snapAt ??= Date.now() + snapAfter()
        if (me.hold === KITE) me.phone += this.kiteNo(me.uid) * PhoneBit.kiteNo
        // Poses are for a selfie, from the hand or from the kite
        if ((me.phone & 3) === PhoneBit.selfie || me.phone & PhoneBit.kite) me.phone += posed
        return this.all({ t: 'hold', id: me.id, item: me.hold, phone: me.phone }, me.id)
      // Items are free toys that live in each player's browser, so the server only makes sure that
      // both people are here and that the other one said yes. Coins can never be given.
      case 'give': {
        const to = this.players.get(String(m.to))
        if (!to || to.id === me.id || !isItem(m.item)) return
        if (m.item === WORK_ITEM) return
        if (m.item === RUAI_PLATE) return this.sendTo(me.id, { t: 'notice', text: 'Everyone gets their own plate at the counter.' })
        if (ITEM_PRICE[m.item]) return this.sendTo(me.id, { t: 'notice', text: 'Bought items stay with you.' })
        // Food and camping things are counts on the server: you need one to hand over
        if (isCounted(m.item) && this.stockOf(me.uid, m.item) < 1) return this.sendTo(me.id, { t: 'stock', item: m.item, n: 0 })
        if (Math.hypot(to.p[0] - me.p[0], to.p[2] - me.p[2]) > ASK_RANGE) return this.sendTo(me.id, { t: 'notice', text: `Get closer to ${to.name} first.` })
        if (this.tentTwice(to.uid, m.item)) return this.sendTo(me.id, { t: 'notice', text: `${to.name} already has a ${ITEMS[m.item].name.toLowerCase()}. Each player can have one of each size.` })
        to.offers.set(me.id, { item: m.item, at: Date.now() })
        if (to.bot) {
          setTimeout(() => {
            if (this.players.get(to.id) !== to || this.players.get(me.id) !== me) return
            this.take(to, me.id, true)
            to.hold = m.item
            to.phone = 0
            this.all({ t: 'hold', id: to.id, item: to.hold, phone: 0 })
          }, 900)
          return
        }
        return this.sendTo(to.id, { t: 'offer', from: me.id, item: m.item })
      }
      case 'take':
        return this.take(me, String(m.from), m.ok === true, m.has === true)
      // Bought and won things are kept by the server, so a gift moves the row from one owner to the other
      case 'gift': {
        const to = this.players.get(String(m.to))
        const key = String(m.key)
        if (!to || to.id === me.id || to.bot || to.uid === me.uid) return
        const buy = m.buy === true
        if (buy) {
          // A new skin for somebody else. Nothing is paid before they accept, see takeGift
          if (!legendOf(key)) return
          if (storeShut(me.p[0], me.p[2])) return this.sendTo(me.id, { t: 'notice', text: SHUT })
          if (this.coins(me.uid) < priceOf(key)!) return this.sendTo(me.id, { t: 'notice', text: 'You need more coins for that.' })
        } else if (!this.owned(me.uid).includes(key)) return this.sendTo(me.id, { t: 'notice', text: 'That is not yours to give.' })
        if (this.owned(to.uid).includes(key)) return this.sendTo(me.id, { t: 'notice', text: `${to.name} already has a ${saidOf(key)}.` })
        const wrap = m.wrap === true
        to.gifts.set(me.id, { key, at: Date.now(), wrap, buy })
        // A wrapped gift keeps its secret until it is opened
        return this.sendTo(to.id, wrap ? { t: 'gift', from: me.id, key: '', wrap } : { t: 'gift', from: me.id, key, ...(buy && { buy }) })
      }
      case 'takeGift':
        return this.takeGift(me, String(m.from), m.ok === true)
      case 'pin':
        if (me.admin) this.setPin(m.text === null ? null : String(m.text ?? ''), typeof m.name === 'string' ? m.name : '')
        return
      case 'chat': {
        const text = cleanAndCensor(m.text, CHAT_MAX)
        if (!text || this.hushed(me)) return
        if (!this.kv('chatOff')) this.breakHush(me)
        if (this.kv('chatOff')) return this.sendTo(me.id, { t: 'notice', text: 'Public chat is paused right now.' })
        // One global chat. When the whole ground is talking at once, a line only reaches people nearby.
        const near: ServerMsg = { t: 'chat', id: me.id, name: me.name, text, near: true }
        if (this.players.size <= SMALL_CROWD) return this.all({ t: 'chat', id: me.id, name: me.name, text })
        const now = Date.now()
        const w = this.worldChat
        w.n = Math.min(WORLD_CHAT[0], w.n + ((now - w.at) / 1000) * WORLD_CHAT[1])
        w.at = now
        if (w.n < 1 || !this.allow(me, 'world')) return this.near(me, near)
        w.n--
        return this.all({ t: 'chat', id: me.id, name: me.name, text })
      }
      case 'typing':
        // Quietly: no dots for words nobody would get to see
        if (me.muted || this.kv('chatOff')) return
        return this.near(me, { t: 'typing', id: me.id, on: m.on === true }, BUBBLE_M)
      case 'dm':
      case 'dmGet':
      case 'dmImg':
      case 'dmRead':
      case 'dmReact':
      case 'dmUnsend':
      case 'dmType':
      case 'dmChat': {
        const other = m.t === 'dmChat' && m.do === 'block' ? this.dms.find(me, m.tag) : null
        this.dms.onMessage(me, m)
        if (other) this.feed.part(me.uid, other.uid)
        return
      }
      case 'social':
        return this.feed.onMessage(me, m)
      case 'ask': {
        const to = this.players.get(String(m.to))
        if (!to || to.id === me.id || !LINK_KINDS.includes(m.kind)) return
        if (Math.hypot(to.p[0] - me.p[0], to.p[2] - me.p[2]) > ASK_RANGE) return this.sendTo(me.id, { t: 'notice', text: `Get closer to ${to.name} first.` })
        if (this.linked(me.id) || this.linked(to.id)) return this.sendTo(me.id, { t: 'notice', text: 'One of you is already holding on to someone.' })
        to.asks.set(me.id, { kind: m.kind, at: Date.now() })
        if (to.bot) return void setTimeout(() => this.answer(to, me.id, true), 900)
        return this.sendTo(to.id, { t: 'ask', from: me.id, kind: m.kind })
      }
      case 'answer':
        return this.answer(me, String(m.from), m.ok === true)
      case 'kiss': {
        const to = this.players.get(String(m.to))
        if (!to || !this.holding(me.id, to.id)) return this.sendTo(me.id, { t: 'notice', text: 'Hold hands first.' })
        ;(to.kissAsks ??= new Map()).set(me.id, { at: Date.now(), how: m.how === 'hug' ? 'hug' : 'kiss' })
        if (to.bot) return void setTimeout(() => this.kissAnswer(to, me.id, true), 900)
        return this.sendTo(to.id, { t: 'kissAsk', from: me.id, how: m.how === 'hug' ? 'hug' : 'kiss' })
      }
      case 'rideWith': {
        const to = this.players.get(String(m.to))
        if (!to || !this.together(me.id, to.id) || !['ferris', 'coaster', 'carousel', 'bench'].includes(m.ride)) return
        const n = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : undefined)
        const pad = n(m.pad, 16) ?? 0
        const spot = n(m.spot, 1) ?? 0
        const at = typeof m.at === 'number' && Number.isFinite(m.at) ? m.at : Date.now()
        return this.sendTo(to.id, { t: 'rideWith', from: me.id, ride: m.ride, pad, spot, cabin: n(m.cabin, 64), horse: n(m.horse, 64), at })
      }
      case 'kissAnswer':
        return this.kissAnswer(me, String(m.from), m.ok === true)
      case 'kissEnd': {
        const l = this.links.find((l) => l.kind === 'hands' && (l.leader === me.id || l.follower === me.id))
        return l && this.all({ t: 'kissing', a: l.leader, b: l.follower, how: 'kiss', end: true })
      }
      case 'lean': {
        const l = this.links.find((l) => l.kind === 'hands' && (l.leader === me.id || l.follower === me.id))
        if (!l) return this.sendTo(me.id, { t: 'notice', text: 'Hold hands first.' })
        l.lean = m.on === true ? me.id : undefined
        return this.all({ t: 'lean', leader: l.leader, follower: l.follower, lean: l.lean })
      }
      case 'fetch': {
        const now = Date.now()
        const xz = (v: unknown): [number, number] => (Array.isArray(v) ? [Number(v[0]), Number(v[1])] : [NaN, NaN])
        const f: Fetch = { id: me.id, from: xz(m.from), to: xz(m.to), dog: xz(m.dog), at: now }
        if (!fetchOk(f, [me.p[0], me.p[2]])) return
        // One stick at a time. Once Clover has brought it back, anybody may throw the next one
        const on = this.fetching()
        if (on && now < on.at + fetchTimes(on).back - 300) {
          this.sendTo(me.id, { t: 'fetch', f: on })
          return this.sendTo(me.id, { t: 'notice', text: `Clover is still after ${on.id === me.id ? 'your' : `${this.players.get(on.id)?.name ?? 'somebody'}'s`} stick.` })
        }
        this.thrown = f
        return this.all({ t: 'fetch', f })
      }
      case 'fetchEnd':
        if (this.fetching()?.id !== me.id) return
        this.thrown = null
        return this.all({ t: 'fetch', f: null })
      case 'pod':
        if (m.do === 'enter') return this.podEnter(me)
        if (m.do === 'leave') return this.podLeave(me.id)
        if (m.do === 'start') return this.podStart(me)
        return
      case 'podSet': {
        const pod = this.pod
        if (!pod || pod.state !== 'waiting' || !pod.members.includes(me.id)) return
        if (BOOTH_PRINTS.includes(m.print)) pod.print = m.print
        if ((BOOTH_FRAMES as readonly string[]).includes(m.frame)) pod.frame = m.frame
        return this.podNews()
      }
      case 'podInvite': {
        const to = this.players.get(String(m.to))
        if (!to || to.id === me.id || !this.pod?.members.includes(me.id)) return
        if (this.pod.members.includes(to.id)) return
        ;(to.podInvites ??= new Map()).set(me.id, Date.now())
        if (to.bot) return void setTimeout(() => this.podJoin(to, me.id), 900)
        this.sendTo(to.id, { t: 'podInvite', from: me.id })
        return this.sendTo(me.id, { t: 'notice', text: `Invited ${to.name} to the photobooth` })
      }
      case 'podJoin':
        return this.podJoin(me, String(m.from))
      case 'unlink':
        // Hopping off a rider's scooter, or a rider letting a passenger go, ends the trip as well
        if (this.links.some((l) => l.kind === 'ride' && (l.leader === me.id || l.follower === me.id))) return this.jobs.off(me)
        return this.unlink(me.id)
      case 'jobSign': return this.jobs.sign(me, m.on === true)
      case 'jobDuty': return this.jobs.duty(me, m.on === true)
      case 'jobAsk': return this.jobs.ask(me, m)
      case 'jobTake': return this.jobs.take(me, m.id)
      case 'jobOff': return this.jobs.off(me)
      case 'jobRate': return this.jobs.rate(me, m)
      case 'wish': {
        const text = cleanAndCensor(m.text, WISH_MAX)
        if (!text || this.hushed(me)) return
        const color = (CLOTH_COLORS as readonly string[]).includes(m.color) ? m.color : CLOTH_COLORS[0]
        const row = this.sql<{ id: number }>`INSERT INTO wishes (uid, name, text, color, ts) VALUES (${me.uid}, ${me.name}, ${text}, ${color}, ${Date.now()}) RETURNING id`[0]
        return this.all({ t: 'wish', wish: { id: row.id, name: me.name, text, color } })
      }
      case 'gameStart':
        // A crew's run is scored by crews.ts, for all of them together
        if (GAMES.some((g) => g.id === m.game) && !(m.game === 'invaders' && this.crews.of.has(me.id))) {
          me.game = { id: m.game, at: Date.now() }
          if (m.game === BLAST.game && !me.account) this.sendTo(me.id, { t: 'notice', text: `Sign in to win the ${BLAST.prize}-coin hourly prize.` })
        }
        return
      case 'invNew':
        return this.crews.open(me)
      case 'invAsk':
        return this.crews.ask(me, String(m.to))
      case 'invJoin':
        return this.crews.join(me, String(m.from))
      case 'invLeave':
        return this.crews.leave(me.id)
      case 'invGo':
        return this.crews.go(me)
      case 'inv':
        return this.crews.heard(me, m)
      case 'score':
        return this.score(me, m.game, m.score, m.final === true)
      case 'snap':
        return this.hushed(me) ? undefined : this.snap(me, m)
      case 'snapGet': {
        const row = this.sql<{ img: string; aud: string; uid: string }>`SELECT img, aud, uid FROM snaps WHERE id = ${Number(m.id) || 0} AND ts > ${Date.now() - SNAP_TTL_MS}`[0]
        // A snap sent to people directly opens once for each of them. Its sender can always look
        const spent = row && row.aud !== 'all' && row.uid !== me.uid && this.sql`SELECT 1 AS x FROM snap_views WHERE snap = ${Number(m.id)} AND uid = ${me.uid}`.length > 0
        const ok = row && !spent && canSee(row, me.uid)
        this.sendTo(me.id, { t: 'snapImg', id: Number(m.id) || 0, img: ok ? row.img : null })
        if (ok && row.uid !== me.uid) this.viewed(Number(m.id), row.uid, me)
        return
      }
      case 'snapLike': {
        const id = Number(m.id) || 0
        const row = this.sql<{ aud: string; uid: string }>`SELECT aud, uid FROM snaps WHERE id = ${id} AND ts > ${Date.now() - SNAP_TTL_MS}`[0]
        if (!row || row.uid === me.uid || !canSee(row, me.uid)) return
        const had = this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM snap_likes WHERE snap = ${id} AND uid = ${me.uid}`[0].n > 0
        if (m.on) this.sql`INSERT INTO snap_likes (snap, uid, name, ts) VALUES (${id}, ${me.uid}, ${me.name}, ${Date.now()}) ON CONFLICT DO NOTHING`
        else this.sql`DELETE FROM snap_likes WHERE snap = ${id} AND uid = ${me.uid}`
        const likes = this.likes(id)
        // The owner hears who it was, once per new heart
        const by = m.on && !had ? me.name : undefined
        for (const p of this.players.values()) {
          if (p.uid === row.uid) this.sendTo(p.id, { t: 'snapLikes', id, likes, ...(by && { by }) })
          else if (p.uid === me.uid) this.sendTo(p.id, { t: 'snapLikes', id, likes, liked: !!m.on })
        }
        return
      }
      case 'app': return this.visits.using(me, m.app)
      case 'wellbeing': return this.sendTo(me.id, { t: 'wellbeing', well: this.visits.mine(me.uid) })
      case 'snapWho': {
        const id = Number(m.id) || 0
        if (!this.sql`SELECT id FROM snaps WHERE id = ${id} AND uid = ${me.uid}`.length) return
        const views = this.sql<{ name: string | null }>`SELECT name FROM snap_views WHERE snap = ${id} ORDER BY ts DESC LIMIT 200`.map((r) => r.name ?? 'Someone')
        const likes = this.sql<{ name: string }>`SELECT name FROM snap_likes WHERE snap = ${id} ORDER BY ts DESC LIMIT 200`.map((r) => r.name)
        return this.sendTo(me.id, { t: 'snapWho', id, views, likes })
      }
      case 'unsnap': {
        const id = Number(m.id) || 0
        // Keep ownership in the delete itself so a player can never remove another player's snap.
        if (!this.sql<{ id: number }>`DELETE FROM snaps WHERE id = ${id} AND uid = ${me.uid} RETURNING id`.length) return
        this.sql`DELETE FROM snap_views WHERE snap = ${id}`
        this.sql`DELETE FROM snap_likes WHERE snap = ${id}`
        this.sql`DELETE FROM snap_replies WHERE snap = ${id}`
        return this.all({ t: 'unsnap', id })
      }
      case 'snapReply':
        return this.reply(me, Number(m.id) || 0, m.text)
      case 'hang': {
        if (this.hushed(me) || typeof m.img !== 'string' || !m.img.startsWith('data:image/jpeg;base64,') || m.img.length > WALL_IMG_MAX) return
        const now = Date.now()
        this.sql`INSERT INTO wall (uid, name, img, ts) VALUES (${me.uid}, ${me.name}, ${m.img}, ${now})`
        this.sql`DELETE FROM wall WHERE ts < ${now - WALL_TTL_MS} OR id <= (SELECT COALESCE(MAX(id), 0) - ${WALL_MAX} FROM wall)`
        this.all({ t: 'wall', items: this.wall() })
        return this.sendTo(me.id, { t: 'notice', text: 'Your photo is up on the photobooth wall.' })
      }
      case 'wallGet':
        return this.sendTo(me.id, { t: 'wallImg', id: Number(m.id) || 0, img: this.sql<{ img: string }>`SELECT img FROM wall WHERE id = ${Number(m.id) || 0}`[0]?.img ?? null })
      case 'music':
        return this.requestMusic(me, String(m.url ?? '').slice(0, 300))
      case 'speaker':
        // Each song is a question to YouTube, which has a daily limit
        if (m.do === 'add' && !this.allow(me, 'speakerAdd')) return this.sendTo(me.id, { t: 'notice', text: 'Slow down a little.' })
        return this.speakers.onMessage(me, m)
      case 'super': {
        const text = cleanAndCensor(m.text, SUPER_MAX)
        const tier = SUPER_TIERS.find((t) => t.id === m.tier)
        if (!text || !tier || this.hushed(me)) return
        // A picture only on the tiers that carry one: a small JPEG, which the drones draw with their lights
        const img = tier.img && typeof m.img === 'string' && m.img.length <= SUPER_IMG_MAX && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.img) ? m.img : null
        if (tier.needImg && !img) return this.sendTo(me.id, { t: 'notice', text: 'Pick a picture for this super chat.' })
        if (this.coins(me.uid) < tier.coins) return this.sendTo(me.id, { t: 'notice', text: 'You need more coins for that.' })
        // No await between the balance check and the charge, so two messages cannot spend the same coins
        const { id } = this.sql<{ id: number }>`INSERT INTO supers (uid, name, text, tier, status, start_at, ts, img) VALUES (${me.uid}, ${me.name}, ${text}, ${tier.id}, ${'pending'}, ${0}, ${Date.now()}, ${img}) RETURNING id`[0]
        this.book(me.uid, -tier.coins, 'super', String(id))
        this.approve(id)
        return
      }
      case 'biz':
        if (m.do === 'admin') {
          if (typeof m.token !== 'string' || m.token.length > 4000 || !(await this.adminToken(m.token))) return
          me.admin = true
          this.visits.isAdmin(me.uid)
          return this.sendTo(me.id, { t: 'adminAlert', ...this.waiting() })
        }
        if (m.do === 'tune') return this.checkTune(me, m)
        return this.biz.onMessage(me, m)
      case 'bag': {
        const items = bagOf(m.items)
        this.sql`UPDATE people SET items = ${JSON.stringify(items)} WHERE uid = ${me.uid}`
        return
      }
      case 'daily':
        if (!me.account) return this.sendTo(me.id, { t: 'notice', text: 'Sign up to get free coins every day.' })
        if (!this.book(me.uid, REWARDS.daily, 'daily', `${me.uid}:${indiaDay(Date.now())}`)) this.sendTo(me.id, { t: 'notice', text: 'You already have today\'s coins. Come back tomorrow.' })
        return this.sendTopups(me.uid)
      case 'festive': {
        const now = this.festiveNow()
        const card = festiveOn(now) ?? festiveOn(now - FESTIVE_LATE_MS)
        if (!card || !this.book(me.uid, FESTIVE_COINS, 'festive', festiveRef(me.uid, card))) this.sendTo(me.id, { t: 'festive', card: null })
        return
      }
      case 'thleng':
        return m.do === 'place' ? this.placeThleng(me) : this.openThleng(me)
      case 'ruai': {
        if (m.do === 'take') return this.takePlate(me, m.plate)
        const bite = nextBite(me.plate ?? 0)
        return bite < 0 ? undefined : this.plateNow(me, me.plate! & ~(1 << bite))
      }
      case 'unlock': {
        const key = String(m.item)
        const price = priceOf(key)
        if (!price || isDisabledItem(key) || this.owned(me.uid).includes(key)) return
        if (storeShut(me.p[0], me.p[2])) return this.sendTo(me.id, { t: 'notice', text: SHUT })
        if (key === THLENG) {
          if (thlengPhase(this.festiveNow()) !== 'place') return this.sendTo(me.id, { t: 'notice', text: 'The Thleng is only sold on 24 December.' })
          if (this.myThleng(me.uid)) return this.sendTo(me.id, { t: 'notice', text: 'Your plate is already on the table.' })
          // Its ref in the ledger is the same every time, so nobody buys a second one after giving theirs away
          if (this.sql`SELECT 1 AS x FROM ledger WHERE kind = 'item' AND ref = ${`${me.uid}:${key}`}`.length) return this.sendTo(me.id, { t: 'notice', text: 'One Thleng for each player, and you had yours.' })
        }
        if (this.coins(me.uid) < price) return this.sendTo(me.id, { t: 'notice', text: 'You need more coins for that.' })
        // No await from the balance check on, so the same coins cannot be spent twice. Every purchase has a ref of
        // its own: something given away and bought again is paid for again
        if (!this.book(me.uid, -price, 'item', `${me.uid}:${key}${key === THLENG ? '' : `:${crypto.randomUUID()}`}`)) return
        this.sql`INSERT INTO owned (uid, item, ts) VALUES (${me.uid}, ${key}, ${Date.now()})`
        for (const p of this.players.values()) if (p.uid === me.uid) this.sendTo(p.id, { t: 'owned', items: this.owned(me.uid) })
        return
      }
      case 'pile':
        return this.pile(me)
      case 'floor':
        return m.on === true ? this.floor.step(me, this.jobs.zone) : this.floor.leave(me.id)
      case 'pitch':
        return this.camps.pitch(me, m)
      case 'camp':
        return this.camps.act(me, m)
      case 'campDeco':
        return this.camps.deco(me, m)
      case 'campMove':
        return this.camps.move(me, m)
      case 'pour':
        return this.camps.pour(me, m)
      case 'tentAsk':
        return this.camps.ask(me, m.id)
      case 'tentLet':
        return this.camps.answer(me, m.from, m.ok === true)
      case 'tentOut':
        return this.camps.out(me, m)
      case 'potAsk':
        return this.camps.potAsk(me, m.id)
      case 'potLet':
        return this.camps.potLet(me, m)
      case 'potOut':
        return this.camps.potOut(me, m)
      case 'potPour':
        return this.camps.potPour(me, m)
      case 'potFill':
        return this.camps.potFill(me, m.id)
      case 'coffeeSet':
        return this.camps.coffeeSet(me, m)
      case 'coffee':
        return this.camps.coffee(me, m)
      case 'coffeePour':
        return this.camps.coffeePour(me, m)
      case 'gear':
        return this.camps.put(me, m)
      case 'gearUp':
        return this.camps.pick(me, m.id)
      case 'gearMove':
        return this.camps.shift(me, m)
      case 'feed':
        return this.camps.feed(me, m.id, m.n)
      case 'cast':
        return this.river.cast(me, m)
      case 'reel':
        return this.river.reel(me, m.at)
      case 'scoop':
        return this.river.scoop(me, m)
      case 'castOff':
        return this.river.castOff(me)
      case 'rodStand':
        return this.river.stand(me, m.on)
      case 'fishFree':
        return this.river.free(me, m.id)
      case 'fishSell':
        if (storeShut(me.p[0], me.p[2]) && !atFishStand(me.p[0], me.p[2])) return this.sendTo(me.id, { t: 'notice', text: 'The Store is closed up here. Sell your fish at the counter beside the dock, or down at the fest.' })
        return this.river.sell(me, m.ids)
      case 'craft':
        return this.river.act(me, m)
      case 'dive':
        return this.river.dive(me, m.kit)
      case 'twig':
        return this.camps.twig(me, m.i)
      case 'cut':
        return this.camps.cut(me, m.i)
      case 'shelter':
        return this.camps.markOut(me, m)
      case 'build':
        return this.camps.build(me, m.id)
      case 'floorGive':
        return this.floor.give(me, String(m.to), m.coins)
      case 'pileBuy':
        return this.pileBuy(me, String(m.item))
      case 'contact': {
        const tag = String(m.tag)
        if (!/^[0-9a-f]{12}$/.test(tag) || tag === me.tag) return
        if (m.on !== true) this.sql`DELETE FROM contacts WHERE uid = ${me.uid} AND tag = ${tag}`
        else {
          if (this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM contacts WHERE uid = ${me.uid}`[0].n >= CONTACTS_MAX) return this.sendTo(me.id, { t: 'notice', text: 'Your contacts are full. Remove someone first.' })
          const name = [...this.players.values()].find((p) => p.tag === tag)?.name ?? this.sql<{ name: string }>`SELECT name FROM contacts WHERE tag = ${tag} LIMIT 1`[0]?.name
          if (!name) return
          this.sql`INSERT INTO contacts (uid, tag, name, ts) VALUES (${me.uid}, ${tag}, ${name}, ${Date.now()}) ON CONFLICT DO NOTHING`
        }
        return this.sendAll(me.uid, { t: 'contacts', contacts: this.contacts(me.uid) })
      }
      case 'outfit': {
        if (!me.account) return this.sendTo(me.id, { t: 'notice', text: 'Sign in to save outfits.' })
        const slot = Number(m.slot)
        if (!Number.isInteger(slot) || slot < 0 || slot >= OUTFIT_SLOTS) return
        const name = cleanAndCensor(m.name, 24) || `Outfit ${slot + 1}`
        this.sql`INSERT INTO outfits (uid, slot, name, look, ts) VALUES (${me.uid}, ${slot}, ${name}, ${JSON.stringify(sanitizeLook(m.look))}, ${Date.now()})
          ON CONFLICT (uid, slot) DO UPDATE SET name = excluded.name, look = excluded.look, ts = excluded.ts`
        return this.sendAll(me.uid, { t: 'outfits', outfits: this.outfits(me.uid) })
      }
      case 'unoutfit':
        this.sql`DELETE FROM outfits WHERE uid = ${me.uid} AND slot = ${Number(m.slot) || 0}`
        return this.sendAll(me.uid, { t: 'outfits', outfits: this.outfits(me.uid) })
      case 'pets': {
        const mine = this.owned(me.uid)
        me.pets = (Array.isArray(m.pets) ? [...new Set(m.pets)] : []).filter((p): p is PetId => isPet(p) && mine.includes(petKey(p))).slice(0, PET_MAX)
        this.sql`UPDATE people SET pets = ${JSON.stringify(me.pets)} WHERE uid = ${me.uid}`
        return this.all({ t: 'pets', id: me.id, pets: me.pets })
      }
      case 'spin':
        return this.spin(me)
      case 'carnival':
        if (CARNIVAL_GAMES.some((g) => g.id === m.game)) me.carnival = { id: m.game, at: Date.now() }
        return
      case 'carnivalWin':
        return this.prize(me, m.game)
      case 'topup':
        return this.topup(me, m.pack)
      case 'war':
        { const t = m.on === true ? this.jobs.of(me.uid) : undefined; if (t && (t.rider?.uid === me.uid || t.stage === 'drop')) return this.sendTo(me.id, { t: 'notice', text: 'Finish your trip first.' }) }
        return m.on === true ? this.joinWar(me, Number(m.pod), Number(m.side)) : this.quitWar(me.id)
      case 'warVote':
        return this.voteWar(me, Number(m.map))
      case 'warGo':
        return this.goWar(me)
      case 'warWait':
        return this.waitWar(me)
      case 'warInvite': {
        const at = seatOf(this.war, me.id)
        const to = this.players.get(String(m.to))
        if (!at || !to || to.bot || to.id === me.id) return
        if (seatOf(this.war, to.id) || teamOf(this.war, to.id) >= 0) return this.sendTo(me.id, { t: 'notice', text: `${to.name} is already playing.` })
        this.sendTo(to.id, { t: 'warInvite', from: me.id, pod: at.pod })
        return this.sendTo(me.id, { t: 'notice', text: `Invited ${to.name} to your ${POD_NAMES[at.pod]} match.` })
      }
      case 'warHit':
        return this.warHit(me, String(m.to))
      case 'swing':
        return this.swing(me, typeof m.to === 'string' ? m.to : null)
      case 'kit': {
        const owned = this.owned(me.uid)
        const kit = (m.kit & KIT.laser && owned.includes('att.laser') ? KIT.laser : 0) | (m.kit & KIT.suppressor && owned.includes('att.suppressor') ? KIT.suppressor : 0)
        if (kit === (me.kit ?? 0)) return
        me.kit = kit
        return this.all({ t: 'kit', id: me.id, kit })
      }
      case 'buyStock': {
        if (!isStock(m.item) || !STOCK[m.item].price) return
        const item = m.item
        const name = ITEMS[item].name.toLowerCase()
        // Food is sold at the counter; anywhere else a rider brings it (Rin, 2026-12-24)
        if (isFood(item) && item !== API.item && !atCafe(me.p[0], me.p[2])) return this.sendTo(me.id, { t: 'notice', text: 'Order food in Taxi & food, or buy it at a Thingpui Dawr counter: the tent, or the grill in Ramhlun North.' })
        if (storeShut(me.p[0], me.p[2])) return this.sendTo(me.id, { t: 'notice', text: SHUT })
        if (this.stockOf(me.uid, item) >= FIREWORK.most) return this.sendTo(me.id, { t: 'notice', text: `You can carry ${FIREWORK.most} of those at most.` })
        if (this.tentTwice(me.uid, item)) return this.sendTo(me.id, { t: 'notice', text: `You already have a ${name}. Each player can have one of each size.` })
        if (this.coins(me.uid) < STOCK[item].price) return this.sendTo(me.id, { t: 'notice', text: 'You need more coins for that.' })
        this.addStock(me.uid, item, 1)
        // The first tank comes with it
        if (item === 'divingGear') this.addStock(me.uid, 'gasTank', 1)
        // Api's sales are booked under their own kind, so the admin page can add up what is hers
        const hers = item === API.item
        this.book(me.uid, -STOCK[item].price, hers ? 'api' : 'item', `${me.uid}:${item}:${crypto.randomUUID()}`)
        if (hers) this.all({ t: 'biz', ...this.biz.apiTotals() })
        if (hers) return this.sendTo(me.id, { t: 'notice', text: `Enjoy your ${ITEMS[item].name}! Your ${STOCK[item].price} coins go to Api. It is in your bag.` })
        return this.sendTo(me.id, { t: 'notice', text: `Got a ${name}.` })
      }
      case 'eat': {
        if (!isFood(m.item) || this.stockOf(me.uid, m.item) < 1) return
        this.addStock(me.uid, m.item, -1)
        // Drunk up, the mug can be filled again
        if (inMug(m.item)) this.addStock(me.uid, 'mug', 1)
        if (!isRiceBeer(m.item)) return
        const now = Date.now()
        const n = me.beers && now - me.beers.at < BEER.rowMs ? me.beers.n + 1 : 1
        me.beers = { n, at: now }
        if (n <= BEER.max) return this.all({ t: 'drunk', id: me.id }, me.id)
        // One too many: flat on the ground for a minute, unless a friend helps them up
        me.beers = undefined
        me.outUntil = now + BEER.outMs
        return this.all({ t: 'passOut', id: me.id, ms: BEER.outMs })
      }
      case 'spell': return this.cast(me, m)
      case 'power': return this.power(me)
      case 'revive': {
        const o = this.players.get(String(m.id))
        if (!o || o === me || !o.outUntil || o.outUntil < Date.now() || Math.hypot(o.p[0] - me.p[0], o.p[2] - me.p[2]) > BEER.reach + 2) return
        o.outUntil = 0
        return this.all({ t: 'passOut', id: o.id, ms: 0, by: me.name })
      }
      case 'pickFirework': {
        const spot = this.fwSpots.find((s) => s.id === m.id)
        if (!spot || Math.hypot(me.p[0] - spot.x, me.p[2] - spot.z) > 4 || Math.abs(me.p[1] - (spot.y ?? 0)) > 3) return
        const item = spot.item ?? 'firework'
        this.fwSpots = this.fwSpots.filter((s) => s !== spot)
        this.all({ t: 'fireworkSpots', spots: this.fwSpots })
        if (this.stockOf(me.uid, item) >= FIREWORK.most) return this.sendTo(me.id, { t: 'notice', text: `You can carry ${FIREWORK.most} of those at most.` })
        this.addStock(me.uid, item, 1)
        return this.sendTo(me.id, { t: 'notice', text: `You found a ${ITEMS[item].name.toLowerCase()}!` })
      }
      case 'plant': {
        const p = m.p
        const ok = Array.isArray(p) && p.length === 3 && p.every((x) => typeof x === 'number' && Number.isFinite(x))
        if (!isStock(m.item) || !PLANTED.includes(m.item) || !ok || Math.hypot(p[0] - me.p[0], p[2] - me.p[2]) > 4 || Math.abs(p[1] - me.p[1]) > 3) return
        if (inArena(p[2])) return this.sendTo(me.id, { t: 'notice', text: 'Not in the arena.' })
        if (this.stockOf(me.uid, m.item) < 1) return this.sendTo(me.id, { t: 'stock', item: m.item, n: 0 })
        this.addStock(me.uid, m.item, -1)
        const r = (x: number) => Math.round(x * 100) / 100
        return this.all({ t: 'planted', id: me.id, item: m.item, p: [r(p[0]), r(p[1]), r(p[2])], hue: Math.floor(Math.random() * 360), fuse: STOCK[m.item].fuse })
      }
      case 'reload': {
        const ms = Math.max(300, Math.min(4000, Math.round(Number(m.ms) || 0)))
        return this.all({ t: 'reload', id: me.id, ms }, me.id)
      }
      case 'firework': {
        const p = m.p
        const v = m.v
        const ok = (a: unknown): a is [number, number, number] => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x))
        if (!ok(p) || !ok(v) || Math.hypot(p[0] - me.p[0], p[2] - me.p[2]) > 5 || Math.hypot(...v) > FIREWORK.speed * 1.2) return
        if (this.stockOf(me.uid, 'firework') < 1) return this.sendTo(me.id, { t: 'stock', item: 'firework', n: 0 })
        this.addStock(me.uid, 'firework', -1)
        const r = (x: number) => Math.round(x * 100) / 100
        return this.all({ t: 'firework', id: me.id, p: [r(p[0]), r(p[1]), r(p[2])], v: [r(v[0]), r(v[1]), r(v[2])], hue: Math.floor(Math.random() * 360), style: Math.floor(Math.random() * 4) })
      }
      case 'buy':
        return this.buy(me, m.pack)
      case 'paid': {
        const order = String(m.order)
        if (!this.rzp || !(await this.rzp.checkoutOk(order, String(m.payment), String(m.sig)))) return
        await this.settle(order)
        return
      }
    }
  }

  answer(me: Player, fromId: string, ok: boolean) {
    const from = this.players.get(fromId)
    const ask = me.asks.get(fromId)
    me.asks.delete(fromId)
    // Consent is checked here: no link without a live request that this player accepted.
    if (!from || !ask || !this.players.has(me.id) || Date.now() - ask.at > ASK_TTL) return
    if (!ok) return this.sendTo(from.id, { t: 'notice', text: `${me.name} said no thanks.` })
    if (this.linked(me.id) || this.linked(from.id)) return
    const link: Link = { kind: ask.kind, leader: from.id, follower: me.id }
    this.links.push(link)
    this.all({ t: 'link', link })
  }
  takeGift(me: Player, fromId: string, ok: boolean) {
    const from = this.players.get(fromId)
    const gift = me.gifts.get(fromId)
    me.gifts.delete(fromId)
    if (!from || !gift || Date.now() - gift.at > ASK_TTL) return
    const { key, wrap, buy } = gift
    if (!ok) return this.sendTo(from.id, { t: 'notice', text: `${me.name} said no thanks to the ${wrap ? 'wrapped gift' : saidOf(key)}.${buy ? ' You were not charged.' : ''}` })
    if (buy) return this.buyFor(from, me, key, wrap)
    // Checked again now: either side may have bought, given or worn it since the offer
    if (!this.owned(from.uid).includes(key) || this.owned(me.uid).includes(key)) return this.sendTo(me.id, { t: 'notice', text: 'That gift is no longer available.' })
    this.sql`DELETE FROM owned WHERE uid = ${from.uid} AND item = ${key}`
    this.sql`INSERT INTO owned (uid, item, ts) VALUES (${me.uid}, ${key}, ${Date.now()}) ON CONFLICT DO NOTHING`
    this.sql`INSERT INTO gifts (from_uid, to_uid, item, ts) VALUES (${from.uid}, ${me.uid}, ${key}, ${Date.now()})`
    const left = this.owned(from.uid)
    if (key === SPEAKER.item || key === PROJECTOR.item) this.speakers.off(from.uid, key)
    // Whatever the giver had on or out goes back to what they still own, on every tab they have open
    for (const p of this.players.values()) {
      if (p.uid !== from.uid) continue
      const look = wearable(p.look, left)
      if (packLook(look) !== packLook(p.look)) { p.look = look; this.remember(p); this.all({ t: 'look', id: p.id, name: p.name, look: packLook(look) }) }
      if (p.pets.some((x) => !left.includes(petKey(x)))) {
        p.pets = p.pets.filter((x) => left.includes(petKey(x)))
        this.sql`UPDATE people SET pets = ${JSON.stringify(p.pets)} WHERE uid = ${p.uid}`
        this.all({ t: 'pets', id: p.id, pets: p.pets })
      }
      if (p.hold === key) { p.hold = null; this.all({ t: 'hold', id: p.id, item: null, phone: p.phone }) }
    }
    this.sendAll(from.uid, { t: 'owned', items: left })
    this.sendAll(me.uid, { t: 'owned', items: this.owned(me.uid) })
    this.sendTo(from.id, { t: 'gifted', to: me.id, key })
    if (wrap) this.sendTo(me.id, { t: 'unwrap', from: from.name, key })
  }
  /** A skin bought as a gift, once `to` said yes. The buyer keeps whatever they own themselves. */
  buyFor(from: Player, to: Player, key: string, wrap: boolean) {
    const price = priceOf(key)!
    const no = (mine: string, theirs: string) => { this.sendTo(from.id, { t: 'notice', text: mine }); this.sendTo(to.id, { t: 'notice', text: theirs }) }
    // Checked again now: they may have got it, or the coins may be spent, since the offer
    if (this.owned(to.uid).includes(key)) return no(`${to.name} already has a ${saidOf(key)}. You were not charged.`, 'You already have that one.')
    // No await from the balance check on, so the same coins cannot be spent twice
    if (this.coins(from.uid) < price) return no(`You no longer have enough coins for ${to.name}'s gift.`, 'That gift is no longer available.')
    if (!this.book(from.uid, -price, 'item', `${from.uid}:${key}:${crypto.randomUUID()}`)) return
    this.give(to.uid, key)
    this.sql`INSERT INTO gifts (from_uid, to_uid, item, ts) VALUES (${from.uid}, ${to.uid}, ${key}, ${Date.now()})`
    this.sendTo(from.id, { t: 'gifted', to: to.id, key, paid: price })
    if (wrap) this.sendTo(to.id, { t: 'unwrap', from: from.name, key })
  }
  take(me: Player, fromId: string, ok: boolean, has = false) {
    const from = this.players.get(fromId)
    const offer = me.offers.get(fromId)
    me.offers.delete(fromId)
    if (!from || !offer || Date.now() - offer.at > ASK_TTL) return
    if (ok && isCounted(offer.item)) {
      // One moves from their stock to yours
      if (this.stockOf(from.uid, offer.item) < 1) return this.sendTo(me.id, { t: 'notice', text: `${from.name} has none left to give.` })
      if (this.tentTwice(me.uid, offer.item)) {
        this.sendTo(me.id, { t: 'notice', text: `You already have a ${ITEMS[offer.item].name.toLowerCase()}. Each player can have one of each size.` })
        return this.sendTo(from.id, { t: 'notice', text: `${me.name} already has a ${ITEMS[offer.item].name.toLowerCase()}.` })
      }
      // A flower does not get fresher by being given away
      const wilts = isFlower(offer.item) ? this.freshest(from.uid, offer.item) : undefined
      // Nor does a pot of Zupui fill up again
      const cups = isPot(offer.item) ? this.camps.unpackPot(from.uid, offer.item) : undefined
      this.addStock(from.uid, offer.item, -1)
      this.addStock(me.uid, offer.item, 1, wilts)
      if (isPot(offer.item) && cups !== undefined) this.camps.packPot(me.uid, offer.item, cups)
    }
    if (ok) return this.sendTo(from.id, { t: 'gave', to: me.id, item: offer.item })
    this.sendTo(from.id, { t: 'notice', text: has ? `${me.name} already has a ${ITEMS[offer.item].name.toLowerCase()}.` : `${me.name} said no thanks.` })
  }
  /** True, with a notice, when a moderator has muted this player. */
  hushed(me: Pick<Player, 'id'> & { muted?: boolean }) {
    if (me.muted) this.sendTo(me.id, { t: 'notice', text: 'A moderator has muted you, so others cannot see what you post.' })
    return me.muted === true
  }
  /** The admin's pinned chat message, kept until an admin takes it down. */
  pinned(): Pinned | null {
    try { return JSON.parse(this.kv('pin') ?? 'null') as Pinned | null } catch { return null }
  }
  /** Pins a message for everyone, or takes it down with null. False when there is nothing to pin. */
  setPin(text: string | null, name = ''): boolean {
    const clean = text === null ? null : cleanAndCensor(String(text), CHAT_MAX)
    if (text !== null && !clean) return false
    const pin: Pinned | null = clean ? { text: clean, name: String(name).slice(0, NAME_MAX).trim(), ts: Date.now() } : null
    this.put('pin', pin && JSON.stringify(pin))
    this.all({ t: 'pin', pin })
    return true
  }
  kv = (k: string) => this.sql<{ v: string }>`SELECT v FROM kv WHERE k = ${k}`[0]?.v ?? null
  put(k: string, v: string | null) {
    if (v === null) this.sql`DELETE FROM kv WHERE k = ${k}`
    else this.sql`INSERT INTO kv (k, v) VALUES (${k}, ${v}) ON CONFLICT (k) DO UPDATE SET v = excluded.v`
  }

  addBots(n: number) {
    const have = this.players.size - this.humans
    for (let i = have; i < Math.min(MAX_BOTS, have + n); i++) {
      const { bot, p } = newBot(i)
      const fight = this.botMode === 'fight'
      this.enter({
        id: `bot${crypto.randomUUID().slice(0, 8)}`, uid: 'bot', tag: '', pets: i % 4 === 0 ? [(['kitten', 'puppy', 'bunny', 'corgi', 'penguin'] as const)[i % 5]] : [], name: BOT_NAMES[i % BOT_NAMES.length] + (i >= BOT_NAMES.length ? ` ${Math.floor(i / BOT_NAMES.length) + 1}` : ''), look: randomLook(),
        hold: fight ? 'gelBlaster' : bot.kit.item, phone: fight ? 0 : bot.kit.phone, p, account: null, hasId: false, status: '', budget: new Map(), asks: new Map(), offers: new Map(), gifts: new Map(), muted: false, active: Date.now(), bot,
      })
    }
  }
  setBotMode(mode: BotMode) {
    this.botMode = mode
    for (const p of this.players.values()) {
      if (!p.bot) continue
      p.bot.route = []
      p.bot.goal = { x: p.p[0], z: p.p[2] }
      p.bot.pause = 0
      p.bot.dwell = mode === 'wander'
      p.hold = mode === 'fight' ? 'gelBlaster' : p.bot.kit.item
      p.phone = mode === 'fight' ? 0 : p.bot.kit.phone
      this.all({ t: 'hold', id: p.id, item: p.hold, phone: p.phone })
    }
  }
  /** Lalruanga's magic. The server keeps the time between spells and who may be turned into what, so nobody is hit twice in a row. */
  cast(me: Player, m: Extract<ClientMsg, { t: 'spell' }>) {
    if (!isSpell(m.as) || me.look.legend !== 'lalruanga') return
    const now = Date.now()
    const no = (text = '', wait = 0) => {
      this.sendTo(me.id, { t: 'spellNo', wait })
      if (text) this.sendTo(me.id, { t: 'notice', text })
    }
    const wait = (me.castAt ?? 0) + SPELL.every - now
    if (wait > 0) return no('', wait)
    const busy = (p: Player) => this.outOfReach(p, now)
    if (busy(me) || (me.spell?.until ?? 0) > now) return no('No magic here.')
    if (m.as === 'bloom') {
      const p = m.p
      if (!Array.isArray(p) || p.length !== 3 || !p.every((n) => Number.isFinite(n)) || !inWorld(p[0], p[2]) || inArena(p[2]) || Math.abs(p[1] - me.p[1]) > 8 || Math.hypot(p[0] - me.p[0], p[2] - me.p[2]) > SPELL.reach + 2) return no()
      me.castAt = now
      return this.all({ t: 'spell', as: m.as, by: me.id, p: [r2(p[0]), r2(p[1]), r2(p[2])], ms: SPELL.bloomMs })
    }
    const to = this.players.get(String(m.to))
    if (!to || to === me) return no()
    if (Math.hypot(to.p[0] - me.p[0], to.p[2] - me.p[2]) > SPELL.reach + 2) return no(`${to.name} is too far away.`)
    if (busy(to) || this.links.some((l) => l.kind === 'carry' && l.leader === to.id)) return no(`${to.name} is busy. Try someone else.`)
    if ((to.spell && now < to.spell.until + SPELL.safe) || (to.act?.until ?? 0) > now) return no(`${to.name} was enchanted a moment ago. Try someone else.`)
    me.castAt = now
    to.spell = { as: m.as, until: now + SPELL.ms }
    this.all({ t: 'spell', as: m.as, by: me.id, id: to.id, ms: SPELL.ms })
  }

  /** Matches, rides, the photobooth and the ground floor of a rice beer too many are out of bounds for spells and powers. */
  outOfReach = (p: Player, now: number) => teamOf(this.war, p.id) >= 0 || !!seatOf(this.war, p.id) || inArena(p.p[2]) || RIDING.has(p.p[4]) || (p.outUntil ?? 0) > now || !!this.pod?.members.includes(p.id)

  /** The one power of the other legends. The server picks who is caught and keeps the wait; each player's own page then moves them. */
  power(me: Player) {
    const as = me.look.legend
    const w = as && POWERS[as]
    if (!w) return
    const now = Date.now()
    const wait = (me.castAt ?? 0) + w.every - now
    if (wait > 0) return this.sendTo(me.id, { t: 'spellNo', wait })
    if (this.outOfReach(me, now) || (me.spell?.until ?? 0) > now || this.links.some((l) => l.follower === me.id)) {
      this.sendTo(me.id, { t: 'spellNo', wait: 0 })
      return this.sendTo(me.id, { t: 'notice', text: 'You can\'t do that here.' })
    }
    me.castAt = now
    const [x, y, z] = me.p
    const angle = (p: Player) => Math.atan2(p.p[0] - x, p.p[2] - z)
    const caught = !w.catches ? [] : [...this.players.values()].filter((p) =>
      p !== me && Math.hypot(p.p[0] - x, p.p[2] - z) <= w.reach && Math.abs(p.p[1] - y) < 2.5 && !this.outOfReach(p, now) && (p.spell?.until ?? 0) <= now
      && !(w.hold && (p.freeAt ?? 0) > now) && !this.links.some((l) => l.follower === p.id || (l.kind === 'carry' && l.leader === p.id)))
      .sort((a, b) => Math.hypot(a.p[0] - x, a.p[2] - z) - Math.hypot(b.p[0] - x, b.p[2] - z)).slice(0, 24).sort((a, b) => angle(a) - angle(b))
    const turn = caught.length ? r2(angle(caught[0])) : 0
    if (as === 'khuavang') me.hush = { p: [...me.p], until: now + w.ms }
    caught.forEach((p, i) => {
      if (w.hold) p.freeAt = now + w.hold + w.safe
      if (!p.bot) return
      const a = as === 'lal' ? turn + (i / caught.length) * Math.PI * 2 : angle(p)
      const far = as === 'lal' ? bowRing(caught.length) : as === 'vanapa' ? w.reach + 0.5 : Math.hypot(p.p[0] - x, p.p[2] - z)
      p.act = { x: x + Math.sin(a) * far, z: z + Math.cos(a) * far, face: as === 'lal' || as === 'vanapa' ? a + Math.PI : a, anim: as === 'lal' ? Anim.bow : as === 'phung' ? Anim.cower : Anim.idle, speed: as === 'vanapa' ? 13 : 6, until: now + (w.hold || w.ms) }
    })
    this.all({ t: 'power', as, by: me.id, p: [r2(x), r2(y), r2(z)], ids: caught.map((p) => p.id), turn, ms: w.ms })
  }
  /** Khuavang's silence: the first to say something out loud in it gets the mark, and it is over. */
  breakHush(p: Player) {
    const now = Date.now()
    for (const k of this.players.values()) {
      if (!k.hush || k.hush.until < now) { k.hush = undefined; continue }
      if (k === p || Math.hypot(p.p[0] - k.hush.p[0], p.p[2] - k.hush.p[2]) > POWERS.khuavang!.reach) continue
      k.hush = undefined
      this.all({ t: 'mole', id: p.id, ms: MOLE_MS })
      return
    }
  }

  stepBots() {
    const now = Date.now()
    const people = [...this.players.values()].filter((p) => !p.bot)
    for (const b of this.players.values()) {
      if (!b.bot) continue
      const link = this.links.find((l) => l.follower === b.id)
      const leader = link && this.players.get(link.leader)
      if (leader) {
        // Carried or led: stay with them, so being let go does not jump back
        b.p = [leader.p[0], leader.p[1], leader.p[2], leader.p[3], 0]
        b.bot.goal = { x: b.p[0], z: b.p[2] }
        this.carry(b)
        continue
      }
      // Lifted by a spell: up it goes, and down again when that is over
      const up = b.spell?.as === 'lift' && b.spell.until > now
      const floor = up || b.p[4] === Anim.lifted ? groundAt(b.p[0], b.p[2], 0) : 0
      if (up || (b.p[4] === Anim.lifted && b.p[1] > floor + 0.05)) {
        b.p = [b.p[0], up ? b.p[1] + (floor + LIFT_UP - b.p[1]) * 0.3 : Math.max(floor, b.p[1] - 0.6), b.p[2], b.p[3], Anim.lifted]
        this.carry(b)
        continue
      }
      // Caught by a power: go where it sends them, then stand, bow or cower
      if (b.act && b.act.until <= now) b.act = undefined
      if (b.act) {
        const [dx, dz] = [b.act.x - b.p[0], b.act.z - b.p[2]]
        const d = Math.hypot(dx, dz)
        const step = Math.min(d, (b.act.speed * TICK_MS) / 1000)
        const at = { x: b.p[0] + (d ? (dx / d) * step : 0), y: b.p[1], z: b.p[2] + (d ? (dz / d) * step : 0) }
        collide(at)
        // Stuck behind something counts as there
        const there = d < 0.15 || Math.hypot(at.x - b.p[0], at.z - b.p[2]) < 0.02
        b.p = [at.x, groundAt(at.x, at.z, b.p[1]), at.z, there || b.act.speed > 10 ? b.act.face : Math.atan2(dx, dz), there ? b.act.anim : b.act.speed > 10 ? Anim.jump : Anim.run]
        this.carry(b)
        continue
      }
      // A rock or a tree does not wander off
      if (b.spell && b.spell.until > now && !SPELL_SPEED[b.spell.as]) continue
      let foe: Player | null = null
      let best = 45
      if (this.botMode === 'fight')
        for (const p of people) {
          const d = Math.hypot(p.p[0] - b.p[0], p.p[2] - b.p[2])
          if (d < best) { best = d; foe = p }
        }
      const v = stepBot(b.bot, b, this.botMode, foe?.p ?? null, TICK_MS / 1000)
      this.carry(b)
      if (v && Math.hypot(...v) < 40) {
        const [x, y, z, r] = b.p
        this.shots.push({ n: b.n, p: [x + Math.sin(r) - Math.cos(r) * 0.3, y + 1.45, z + Math.cos(r) + Math.sin(r) * 0.3], v, gel: 'gelBlaster' })
      }
      if (now > b.bot.talkAt) {
        b.bot.talkAt = now + rnd(40, 120) * 1000
        if (!this.kv('chatOff')) this.breakHush(b)
        if (!this.kv('chatOff')) this.near(b, { t: 'chat', id: b.id, name: b.name, text: BOT_LINES[Math.floor(rnd(0, BOT_LINES.length))], near: true })
      }
    }
  }

  /** Puts a bot's position in the next frame. */
  carry(b: Player) {
    const buf = new ArrayBuffer(POS_BYTES)
    packPos(new DataView(buf), 0, b.p)
    this.moved.set(b.n, buf)
  }

  testStalls = (): number[] => JSON.parse(this.kv('testStalls') ?? '[]') as number[]
  /** Booked stalls, with test ones in the places nobody has. */
  stalls(): StallInfo[] {
    const taken = new Set(this.booked.map((s) => s.n))
    return [...this.booked, ...this.testStalls().filter((n) => !taken.has(n)).map(testStall)].sort((a, b) => a.n - b.n)
  }
  showStalls() {
    const s = JSON.stringify(this.stalls())
    const o = JSON.stringify(this.stallOwners())
    if (s === this.shownStalls && o === this.shownOwners) return
    this.shownStalls = s
    this.shownOwners = o
    this.all({ t: 'stalls', stalls: this.stalls(), stallOwners: this.stallOwners() })
  }
  async refreshStalls(): Promise<boolean> {
    this.stallsAt = Date.now()
    const list = await loadStalls(this.env)
    if (list) this.booked = list
    this.showStalls()
    this.biz.stallsChanged()
    return list !== null
  }

  async refreshStage() {
    this.stageAt = Date.now()
    const got = await loadStage(this.env)
    if (!got) return console.error('YouTube did not answer')
    const { stage, sure } = got
    if (stage.live) this.liveSeen = Date.now()
    // A stream that blips off for a moment keeps its place, so screens do not flip to old videos and back
    else if (this.stage?.live && Date.now() - this.liveSeen < (sure ? STAGE_GRACE_MS : STAGE_KEEP_MS)) stage.live = this.stage.live
    // The stream's start time stays from the first time we saw it, not every scrape's guess
    if (stage.live && this.stage?.live && stage.live.id === this.stage.live.id) stage.live.at = this.stage.live.at
    // A failed feed is no reason to forget the videos we know
    if (!stage.videos.length && this.stage) stage.videos = this.stage.videos
    const s = JSON.stringify(stage)
    if (s === JSON.stringify(this.stage)) return
    this.stage = stage
    this.put('stage', s)
    this.all({ t: 'stage', stage })
  }

  /** A page that came back, or that its browser says is closed: whoever is still here from it goes, as their connection died without a word. */
  clearPage(page: string) {
    const old = this.pages.get(page)
    if (!old) return
    this.pages.delete(page)
    this.drop(old.id)
    if (this.shards.has(old.at.id)) old.at.send(note('x', old.id))
  }

  async hello(c: Connection, id: string, m: Extract<ClientMsg, { t: 'hello' }>, geo = '') {
    if (this.here.has(id)) return
    this.here.add(id)
    // On a local dev server the clock follows the `?now=` of the screen that said hello, so the New Year hour can be tried before it comes.
    // `FESTIVE_AT` still wins when it is set, and production (`COINS_DEMO` unset) never listens to a screen.
    if (this.env.COINS_DEMO === 'true' && typeof m.now === 'number' && Number.isFinite(m.now)) this.devShift = m.now - Date.now()
    const page = isPageId(m.page) ? m.page : undefined
    // Before anything is awaited, so the last of several tries is the one that stays
    for (const gone of [page, ...(Array.isArray(m.gone) ? m.gone.slice(0, 10) : [])]) if (isPageId(gone)) this.clearPage(gone)
    if (page) this.pages.set(page, { id, at: c })
    const i = this.held.findIndex((h) => h.shard === shardOf(c))
    if (i >= 0) this.held.splice(i, 1)
    const token = typeof m.token === 'string' && m.token.length >= 16 && m.token.length <= 64 ? m.token : crypto.randomUUID()
    const device = await hash(token)
    const login = typeof m.auth === 'string' && m.auth.length < 4000 ? await this.login(m.auth) : null
    // They may have left, or their shard gone down, in the meantime
    if (!this.here.has(id) || !this.shards.has(c.id)) return void this.here.delete(id)
    const who = login && login !== 'down' && login.verified ? login : null
    const uid = who ? this.walletFor(who, device) : device
    const no = (why: ServerMsg) => {
      this.here.delete(id)
      c.send(note('p', id, JSON.stringify(why)))
      c.send(note('x', id))
    }
    if (this.sql`SELECT 1 AS x FROM bans WHERE uid = ${uid} AND kind = 'ban'`.length) return no({ t: 'removed', banned: true })
    if (this.humans >= this.limit()) return no({ t: 'full' })
    // Someone who signs in on a new device gets the avatar, name and items they left with
    const saved = who && uid !== device && m.known !== who.id ? this.sql<{ name: string; look: string; items: string }>`SELECT name, look, items FROM people WHERE uid = ${uid}`[0] : undefined
    // Unless the homepage already showed them: then what it sends is that, with any changes made there
    const kept = saved && m.shown !== who!.id ? saved : undefined
    const items = bagOf(saved ? JSON.parse(saved.items) : m.items)
    const tag = (await hash(`tag:${uid}`)).slice(0, 12)
    if (!this.here.has(id) || !this.shards.has(c.id)) return void this.here.delete(id)
    const owned = this.owned(uid)
    const firstJoin = !this.sql`SELECT 1 AS x FROM people WHERE uid = ${uid}`.length
    const row = this.sql<{ pets: string | null; status: string | null }>`SELECT pets, status FROM people WHERE uid = ${uid}`[0]
    const pets = (JSON.parse(row?.pets ?? '[]') as unknown[]).filter((p): p is PetId => isPet(p) && owned.includes(petKey(p))).slice(0, PET_MAX)
    const me = this.enter({
      id, uid, device, page, tag, pets, account: who?.id ?? null, name: cleanAndCensor(kept?.name ?? m.name, NAME_MAX) || 'Guest', look: wearable(sanitizeLook(kept ? JSON.parse(kept.look) : m.look), owned), hold: null, phone: 0, plate: this.ruaiPlates.get(uid) ?? 0,
      hasId: who !== null,
      // Theirs until they change it, on every visit and signed in or not
      status: cleanAndCensor(row?.status ?? '', STATUS_MAX),
      p: cleanPos(m.p) ?? [SPAWN.x, 0, SPAWN.z, Math.PI, 0], at: c, active: Date.now(), budget: new Map(), asks: new Map(), offers: new Map(), gifts: new Map(),
      muted: this.sql`SELECT 1 AS x FROM bans WHERE uid = ${uid} AND kind = 'mute'`.length > 0,
    })
    this.backToRun(me)
    this.jobs.enter(me)
    this.remember(me, items)
    if (firstJoin) this.book(uid, REWARDS.join, 'join', uid)
    this.visits.came(me, firstJoin, m.from, geo)
    this.timer ??= setInterval(() => this.tick(), TICK_MS)
    const now = Date.now()
    this.stepFlowers(true)
    this.sql`DELETE FROM snaps WHERE ts < ${now - SNAP_TTL_MS}`
    this.sql`DELETE FROM snap_views WHERE snap NOT IN (SELECT id FROM snaps)`
    this.sql`DELETE FROM snap_likes WHERE snap NOT IN (SELECT id FROM snaps)`
    this.sql`DELETE FROM snap_replies WHERE snap NOT IN (SELECT id FROM snaps)`
    // The shard adds the list of players
    const welcome: Omit<Extract<ServerMsg, { t: 'welcome' }>, 't' | 'players'> = {
      id: me.id, now,
      links: this.links,
      wishes: this.sql<Wish & Record<string, string | number>>`SELECT id, name, text, color FROM wishes ORDER BY id DESC LIMIT 150`.reverse(),
      scores: Object.fromEntries(GAMES.map((g) => [g.id, this.top(g.id)])) as unknown as Scores,
      warTop: this.warTop(),
      blastWinners: this.blastWinners(),
      stock: Object.fromEntries(STOCK_ITEMS.map((i) => [i, this.stockOf(uid, i)])), wilts: this.allWilts(uid), kiteNo: this.kiteNo(uid), ...this.river.welcome(uid), fetch: this.fetching(), fireworkSpots: this.fwSpots,
      snaps: this.sql<{ id: number; uid: string; name: string; caption: string; aud: string; names: string | null; ts: number; views: number; likes: number; liked: number; opened: number }>`SELECT id, uid, name, caption, aud, names, ts, (SELECT COUNT(*) FROM snap_views WHERE snap = snaps.id) AS views, (SELECT COUNT(*) FROM snap_likes WHERE snap = snaps.id) AS likes, (SELECT COUNT(*) FROM snap_likes WHERE snap = snaps.id AND uid = ${uid}) AS liked, (SELECT COUNT(*) FROM snap_views WHERE snap = snaps.id AND uid = ${uid}) AS opened FROM snaps WHERE ts > ${now - SNAP_TTL_MS} AND (aud = 'all' OR uid = ${uid} OR instr(aud, ${uid}) > 0) ORDER BY id DESC LIMIT 60`
        .reverse().map((s): SnapMeta => ({ id: s.id, from: s.name, caption: s.caption, everyone: s.aud === 'all', ts: s.ts, likes: s.likes, liked: s.liked > 0, ...(s.aud !== 'all' && s.opened > 0 && { opened: true }), ...(s.uid === uid && { mine: { views: s.views, to: s.names ?? '', replies: this.replies(s.id) } }) })),
      supers: this.sql<{ id: number; name: string; text: string; tier: string; start_at: number; img: string | null }>`SELECT id, name, text, tier, start_at, img FROM supers WHERE status = 'approved' ORDER BY start_at DESC LIMIT 12`
        .reverse().map(toSuper),
      stalls: this.stalls(), stream: this.kv('stream') || null, stage: this.stage, otbPaused: this.kv('otbPaused') === 'true', noVehicles: this.jobs.zone, skyPick: this.skyPick(), floor: this.floor.list(), nap: this.camps.napOf(uid), camps: this.camps.list(), bare: this.camps.bare(), cut: this.camps.cuts(), gear: this.camps.gear(),
      coins: this.coins(uid), wallet: walletId(uid), shop: this.shop,
      account: who && { id: who.id, email: who.email }, claim: uid, items, owned, daily: this.dailyDue(me), festive: this.festiveFor(uid), thleng: this.thleng, myThleng: this.myThleng(uid), ruai: this.ruai, topups: this.topups(uid), payTo: this.payTo, war: this.war,
      contacts: this.contacts(uid), outfits: who ? this.outfits(uid) : [], pets, spinAt: this.spinAt(uid), wall: this.wall(), pod: this.pod,
      biz: this.biz.welcome(uid, who?.id ?? null), stallOwners: this.stallOwners(), music: this.musicState(), speakers: this.speakers.list(), speakerRooms: this.speakers.rooms(uid), shows: this.shows, pin: this.pinned(),
      rider: this.jobs.card(uid), riders: this.jobs.riders(), job: this.jobs.mine(uid), jobs: this.jobs.card(uid).duty ? this.jobs.open(me) : [], rate: this.jobs.unrated(uid),
      dms: this.dms.chats(uid), feedNews: this.feed.unread(uid), noMoments: this.moments.isOut(me),
    }
    c.send(note('w', me.id, JSON.stringify(welcome)))
    this.jobs.came(uid)
    this.speakers.came(uid)
    this.camps.news(me)
    this.sendTo(me.id, { t: 'rich', list: JSON.parse(this.rich.json) as [string, number][] })
    // Show the newcomer in everyone's list soon
    this.rich.at = Math.min(this.rich.at, Date.now() - RICH_MS + 1000)
    if (m.auth && !who) this.sendTo(me.id, { t: 'notice', text: login === 'down' ? 'Your account could not be reached, so you are here as a guest. Reload to try again.' : login ? 'Confirm your email first, then sign in.' : 'You were signed out. Sign in again to see your coins.' })
    // Paying in a UPI app can drop the connection before the result reaches us, so look for it on the way back in
    if (this.rzp)
      for (const o of this.sql<{ id: string }>`SELECT id FROM orders WHERE uid = ${uid} AND payment IS NULL AND ts > ${now - ORDER_CHECK_MS} ORDER BY ts DESC LIMIT 5`) await this.settle(o.id)
  }

  /** How the fest looks now, for a moment to keep. Pictures sent to the sky are left out: they are big, and players' own. */
  momentWorld() {
    const now = Date.now()
    return {
      supers: this.sql<{ id: number; name: string; text: string; tier: string; start_at: number }>`SELECT id, name, text, tier, start_at FROM supers WHERE status = 'approved' AND uid NOT IN (SELECT uid FROM no_moments) ORDER BY start_at DESC LIMIT 5`.map(toSuper).filter((x) => now < x.startAt + x.seconds * 1000),
      stream: this.kv('stream') || null, stage: this.stage, otbPaused: this.kv('otbPaused') === 'true', noVehicles: this.jobs.zone, skyPick: this.skyPick(), floor: this.floor.list(), camps: this.camps.list(), bare: this.camps.bare(), cut: this.camps.cuts(), gear: this.camps.gear(),
      thleng: this.thleng, ruai: this.ruai, war: this.war, music: this.musicState(), shows: this.shows, weather: this.desk.now(), ...this.river.look(),
    }
  }
  momentDoing(p: { id: string; uid: string; p: Pos }) {
    const [x, , z] = p.p
    const trip = this.jobs.of(p.uid)
    return {
      under: this.river.under(p.id), line: this.river.casts(p.id), aboard: this.river.list().some((c) => c.crew.includes(p.id)),
      trip: trip?.rider?.uid === p.uid || this.links.some((l) => l.kind === 'ride' && (l.leader === p.id || l.follower === p.id)),
      camp: this.camps.list().some((c) => Math.hypot(c.x - x, c.z - z) < 6),
    }
  }
  /** For the studio, which asks for them itself. */
  momentList() { return this.moments.list() }
  async momentFilm(id: number) { return JSON.stringify(await this.moments.film(id)) }
  momentDrop(id: number) { this.moments.drop(id) }
  momentFest() {
    return { stalls: this.stalls(), stallOwners: this.stallOwners(), biz: this.biz.welcome('', null) }
  }

  /** Coins of everyone here, in one query, for the player list. Sent only when something changed. */
  sendRich() {
    this.rich.at = Date.now()
    const uids = [...new Set([...this.players.values()].map((p) => p.uid))]
    const by = new Map(this.sql<{ uid: string; n: number }>`SELECT uid, COALESCE(SUM(delta), 0) AS n FROM ledger WHERE uid IN (SELECT value FROM json_each(${JSON.stringify(uids)})) GROUP BY uid`.map((r) => [r.uid, r.n]))
    const list = [...this.players.values()].map((p): [string, number] => [p.id, by.get(p.uid) ?? 0]).sort((a, b) => b[1] - a[1]).slice(0, RICH_MAX)
    const json = JSON.stringify(list)
    if (json === this.rich.json) return
    this.rich.json = json
    this.all({ t: 'rich', list })
  }

  /** Wallet id as shown to the player, or a Razorpay payment id. Wallets are known once they have connected with or held coins. */
  findWallet(q: string): string | undefined {
    if (/^pay_\w+$/.test(q)) return this.sql<{ uid: string }>`SELECT uid FROM orders WHERE payment = ${q}`[0]?.uid
    const hex = q.toLowerCase().replace(/[^0-9a-f]/g, '')
    if (hex.length !== WALLET_LEN) return
    const here = [...this.players.values()].find((p) => p.uid.startsWith(hex))
    return here?.uid ?? this.sql<{ uid: string }>`SELECT uid FROM people WHERE substr(uid, 1, ${WALLET_LEN}) = ${hex} UNION SELECT uid FROM ledger WHERE substr(uid, 1, ${WALLET_LEN}) = ${hex} LIMIT 1`[0]?.uid
  }

  // Gel Blaster War, see war.ts in shared
  /** Sits down on a side of a pod. Moving to another seat keeps nothing from the old one. */
  joinWar(me: Player, pod: number, side: number) {
    const w = this.war
    if (teamOf(w, me.id) >= 0) return
    if (!Number.isInteger(pod) || pod < 0 || pod >= POD_SIZES.length || (side !== 0 && side !== 1)) return
    const l = w.lobbies[pod]
    if (l.sides[side].includes(me.id)) return
    if (l.sides[side].length >= POD_SIZES[pod]) return this.sendTo(me.id, { t: 'notice', text: `${SIDE_NAMES[side]} on the ${POD_NAMES[pod]} pod is full. Try the other side.` })
    // One seat for each wallet, however many tabs it has open
    if (w.lobbies.some((x) => lobbyCrew(x).some((id) => id !== me.id && this.players.get(id)?.uid === me.uid))) return this.sendTo(me.id, { t: 'notice', text: 'You are already on a pod in another tab.' })
    const was = seatOf(w, me.id)
    // Switching sides on the same pod keeps you as its host
    if (was?.pod === pod) l.sides[was.side] = l.sides[was.side].filter((x) => x !== me.id)
    else this.leaveSeat(me.id, false)
    l.sides[side].push(me.id)
    if (!lobbyReady(l)) l.startAt = 0
    if (!l.host) {
      l.host = me.id
      this.all({ t: 'announce', kind: 'invite', pod, text: `${me.name} is hosting a ${POD_NAMES[pod]} Gel Blaster match. Join from here, or pick a side at the pods by the arcade.` })
      this.sendTo(me.id, { t: 'notice', text: 'You are hosting. Wait for others to join, or invite others.' })
    }
    // Once each team has a player the countdown runs by itself; a full pod goes sooner
    const now = Date.now()
    if (!l.startAt && lobbyReady(l)) l.startAt = now + WAR.autoMs
    if (l.startAt && l.sides.every((s) => s.length >= POD_SIZES[pod])) l.startAt = Math.min(l.startAt, now + WAR.fullMs)
    this.tellWar()
  }
  /** Takes somebody off the pods. If they hosted a pod that had not started, they forfeit it. */
  leaveSeat(id: string, tell = true) {
    const w = this.war
    const at = seatOf(w, id)
    if (!at) return
    const l = w.lobbies[at.pod]
    l.sides[at.side] = l.sides[at.side].filter((x) => x !== id)
    delete l.votes[id]
    if (l.host === id) {
      const name = this.players.get(id)?.name ?? 'The host'
      const next = lobbyCrew(l)[0] ?? ''
      this.all({ t: 'announce', kind: 'game', text: `${name} forfeited the ${POD_NAMES[at.pod]} Gel Blaster match before it started.${next ? ` ${this.players.get(next)?.name ?? 'Someone'} hosts it now.` : ''}` })
      l.host = next
      l.startAt = 0
    }
    if (!lobbyReady(l)) l.startAt = 0
    if (!lobbyCrew(l).length) w.lobbies[at.pod] = noLobby()
    if (tell) this.tellWar()
  }
  quitWar(id: string) {
    const w = this.war
    const t = teamOf(w, id)
    this.leaveSeat(id, false)
    if (t >= 0) {
      w.teams = w.teams.map((x) => x.filter((y) => y !== id)) as typeof w.teams
      w.out = w.out.filter((x) => x !== id)
      const p = this.players.get(id)
      if (p) p.fight = undefined
      // Everyone on one side left: the other side wins
      if (w.phase === 'play' && w.teams.some((x) => !x.length)) this.endWar(w.teams[0].length ? 0 : 1, true)
      else if (w.phase === 'play' && w.stage === 'fight') this.checkRound()
    }
    this.tellWar()
  }
  warCount = 0
  voteWar(me: Player, map: number) {
    const at = seatOf(this.war, me.id)
    if (!at || !Number.isInteger(map) || map < 0 || map >= ARENA_MAPS.length) return
    this.war.lobbies[at.pod].votes[me.id] = map
    this.tellWar()
  }
  /** The host starts once both sides have somebody. */
  goWar(me: Player) {
    const at = seatOf(this.war, me.id)
    if (!at) return
    const l = this.war.lobbies[at.pod]
    if (l.host !== me.id) return
    if (!lobbyReady(l)) return this.sendTo(me.id, { t: 'notice', text: 'Both teams need at least one player.' })
    const soon = Date.now() + WAR.startMs
    if (l.startAt && l.startAt <= soon) return
    l.startAt = soon
    this.tellWar()
  }
  /** Anyone on a pod that is counting down can ask for more time, so others can still join. */
  waitWar(me: Player) {
    const at = seatOf(this.war, me.id)
    if (!at) return
    const l = this.war.lobbies[at.pod]
    const now = Date.now()
    if (!l.startAt || l.startAt <= now) return
    if (l.sides.every((s) => s.length >= POD_SIZES[at.pod])) return this.sendTo(me.id, { t: 'notice', text: 'The pod is full, so it starts now.' })
    const to = Math.min(l.startAt + WAR.waitMs, now + WAR.waitMax)
    if (to <= l.startAt) return this.sendTo(me.id, { t: 'notice', text: 'That is as long as the countdown can wait.' })
    l.startAt = to
    for (const id of lobbyCrew(l)) if (id !== me.id) this.sendTo(id, { t: 'notice', text: `${me.name} asked to wait a little longer for others.` })
    this.tellWar()
  }
  /** Scores change all the time, so most of the ground hears of them every few seconds only. */
  tellWar(playing = false) {
    if (!playing) return this.all({ t: 'war', war: this.war })
    for (const id of this.war.teams.flat()) this.sendTo(id, { t: 'war', war: this.war })
    this.warNews ||= Date.now()
  }
  /** A new round: everybody back to full health and at their base. */
  newRound(now: number) {
    const w = this.war
    w.round++
    w.out = []
    w.roundWin = -1
    w.stage = 'ready'
    w.at = now + WAR.readyMs
    for (const id of w.teams.flat()) {
      const p = this.players.get(id)
      if (p) p.fight = { health: WAR.health, until: w.at, gel: 12, at: now }
    }
  }
  /** Ends the round if one side is out, or the clock ran out. */
  checkRound(timeUp = false) {
    const w = this.war
    if (w.phase !== 'play' || w.stage !== 'fight') return
    const health = Object.fromEntries(w.teams.flat().map((id) => [id, this.players.get(id)?.fight?.health ?? 0]))
    const win = roundWinner(w, timeUp, health)
    if (win === -1) return
    w.roundWin = win === -2 ? -1 : win
    if (win >= 0) w.score[win as 0 | 1]++
    w.stage = 'end'
    w.at = Date.now() + WAR.endMs
    this.tellWar()
  }
  stepWar() {
    const w = this.war
    const now = Date.now()
    if (this.warNews && now - this.warNews > 4000) {
      this.warNews = 0
      this.tellWar()
    }
    if (w.phase === 'play' && now >= w.at) {
      if (w.stage === 'ready') { w.stage = 'fight'; w.at = now + WAR.roundMs; return this.tellWar() }
      if (w.stage === 'fight') return this.checkRound(true)
      // The round's result has been shown: the match is won, or on to the next round
      const done = w.score.findIndex((n) => n >= WAR.rounds)
      if (done >= 0) return this.endWar(done, false), this.tellWar()
      this.newRound(now)
      return this.tellWar()
    }
    if (w.phase === 'over' && now >= w.at) {
      // Back to an empty arena: no teams, score, rounds or splats from the last match. The pods stay as they are
      Object.assign(w, { ...noWar(), n: w.n, lobbies: w.lobbies })
      this.tellWar()
      return
    }
    if (w.phase !== 'idle') return
    // The arena is free: the pod whose countdown ended first plays
    const next = w.lobbies.map((l, pod) => ({ l, pod })).filter((x) => x.l.startAt && now >= x.l.startAt).sort((a, b) => a.l.startAt - b.l.startAt)[0]
    if (!next) return
    const { l, pod } = next
    const teams = l.sides.map((s) => s.filter((id) => this.players.has(id))) as [string[], string[]]
    w.lobbies[pod] = noLobby()
    if (!teams[0].length || !teams[1].length) {
      for (const id of teams.flat()) this.sendTo(id, { t: 'notice', text: 'A team emptied out, so the match was called off.' })
      return this.tellWar()
    }
    this.warId = crypto.randomUUID().slice(0, 8)
    const map = pickMap(l.votes, ARENA_MAPS.length)
    Object.assign(w, { phase: 'play', n: ++this.warCount, pod, host: l.host, map, teams, score: [0, 0], round: 0, tally: Object.fromEntries(teams.flat().map((id) => [id, 0])) })
    for (const id of teams.flat()) this.unlink(id)
    this.newRound(now)
    this.all({ t: 'announce', kind: 'game', text: `Gel Blaster match ${w.n} (${POD_NAMES[pod]}) is on, on ${ARENA_MAPS[map].name}. First team to ${WAR.rounds} rounds wins.` })
    this.tellWar()
  }
  /** The match is over: coins, and the winner and MVP in the chat. */
  endWar(win: number, forfeit: boolean) {
    const w = this.war
    // Coins only for a match that was played out, with both sides still there at the end
    if (!forfeit) this.rewardWar(win)
    for (const id of w.teams.flat()) { const p = this.players.get(id); if (p) p.fight = undefined }
    const mvp = mvpOf(w)
    this.keepWarTop(win, mvp)
    const mvpLine = mvp ? ` MVP: ${this.players.get(mvp)?.name ?? 'a player who left'} with ${w.tally[mvp]} splat${w.tally[mvp] === 1 ? '' : 's'}.` : ''
    const [a, b] = w.score
    this.all({ t: 'announce', kind: 'game', text: forfeit ? `${SIDE_NAMES[win]} won Gel Blaster match ${w.n}: the other team left.${mvpLine}` : `${SIDE_NAMES[win]} won Gel Blaster match ${w.n} (${POD_NAMES[w.pod]}), ${Math.max(a, b)} rounds to ${Math.min(a, b)} on ${ARENA_MAPS[w.map].name}.${mvpLine}` })
    Object.assign(w, { phase: 'over', at: Date.now() + WAR.overMs, roundWin: win })
  }
  /** The top scorers of Gel Blaster War: most splats all time, then most wins. */
  warTop = () => this.sql<WarTop & Record<string, string | number>>`SELECT name, splats, wins, mvps FROM war_top ORDER BY splats DESC, wins DESC, ts ASC LIMIT 10`
  /** Adds a finished match to everyone's all-time totals, and tells the fest. Bots do not count. */
  keepWarTop(win: number, mvp: string | null) {
    const w = this.war
    const now = Date.now()
    w.teams.forEach((team, i) => {
      for (const id of team) {
        const p = this.players.get(id)
        if (!p || p.bot) continue
        const splats = w.tally[id] ?? 0
        const won = i === win ? 1 : 0
        const best = mvp === id ? 1 : 0
        this.sql`INSERT INTO war_top (uid, name, splats, wins, mvps, ts) VALUES (${p.uid}, ${p.name}, ${splats}, ${won}, ${best}, ${now})
          ON CONFLICT (uid) DO UPDATE SET name = excluded.name, splats = splats + excluded.splats, wins = wins + excluded.wins, mvps = mvps + excluded.mvps, ts = excluded.ts`
      }
    })
    this.all({ t: 'warTop', top: this.warTop() })
  }
  /** Shots are worked out by whoever fired. This keeps the pace and the sides honest. */
  stockOf = (uid: string, item: StockItem) => this.sql<{ n: number }>`SELECT n FROM stock WHERE uid = ${uid} AND item = ${item}`[0]?.n ?? 0
  /** `wilts` is for a flower that was somebody else's: it keeps the time it has left. */
  addStock(uid: string, item: StockItem, d: number, wilts = Date.now() + FLOWER.freshMs) {
    if (isFlower(item)) return this.addFlowers(uid, item, d, wilts)
    this.sql`INSERT INTO stock (uid, item, n) VALUES (${uid}, ${item}, ${Math.max(0, d)}) ON CONFLICT (uid, item) DO UPDATE SET n = MAX(0, MIN(${FIREWORK.most}, stock.n + ${d}))`
    this.sendAll(uid, { t: 'stock', item, n: this.stockOf(uid, item) })
  }
  /** When each of somebody's flowers of a kind wilts, soonest first. */
  wiltsOf = (uid: string, item: FlowerItem) => this.sql<{ wilts: number }>`SELECT wilts FROM blooms WHERE uid = ${uid} AND item = ${item} ORDER BY wilts`.map((b) => b.wilts)
  /** The one that is given away: the freshest. */
  freshest = (uid: string, item: FlowerItem) => this.wiltsOf(uid, item).at(-1)
  allWilts = (uid: string): Wilts => Object.fromEntries(FLOWERS.map((i) => [i, this.wiltsOf(uid, i)] as const).filter(([, w]) => w.length))
  private addFlowers(uid: string, item: FlowerItem, d: number, wilts: number) {
    for (let room = FIREWORK.most - this.stockOf(uid, item), i = 0; i < Math.min(d, room); i++) this.sql`INSERT INTO blooms (uid, item, wilts) VALUES (${uid}, ${item}, ${wilts})`
    if (d < 0) this.sql`DELETE FROM blooms WHERE id IN (SELECT id FROM blooms WHERE uid = ${uid} AND item = ${item} ORDER BY wilts DESC LIMIT ${-d})`
    this.countFlowers(uid, item)
  }
  private countFlowers(uid: string, item: FlowerItem) {
    const wilts = this.wiltsOf(uid, item)
    this.sql`INSERT INTO stock (uid, item, n) VALUES (${uid}, ${item}, ${wilts.length}) ON CONFLICT (uid, item) DO UPDATE SET n = excluded.n`
    this.sendAll(uid, { t: 'stock', item, n: wilts.length, wilts })
    return wilts.length
  }
  wiltAt = 0
  /** Once a minute, and whenever somebody comes in: flowers whose week is over are gone. */
  stepFlowers(force = false) {
    const now = Date.now()
    if (!force && now < this.wiltAt) return
    this.wiltAt = now + 60_000
    const gone = this.sql<{ uid: string; item: FlowerItem; n: number }>`SELECT uid, item, COUNT(*) AS n FROM blooms WHERE wilts <= ${now} GROUP BY uid, item`
    if (!gone.length) return
    this.sql`DELETE FROM blooms WHERE wilts <= ${now}`
    for (const { uid, item, n } of gone) {
      const left = this.countFlowers(uid, item)
      this.sendAll(uid, { t: 'notice', text: `${n > 1 ? `${n} of your flowers` : 'One of your flowers'} wilted: ${ITEMS[item].name.toLowerCase()}. They last ${FLOWER.days} days.` })
      if (!left) for (const p of this.players.values()) if (p.uid === uid && p.hold === item) { p.hold = null; this.all({ t: 'hold', id: p.id, item: null, phone: p.phone }) }
    }
  }
  fwSpots: FireworkSpot[] = []
  fwId = 0
  fwAt = 0
  /** Whether the last spawn was in the New Year hour, so a change of mode does not wait out the old timer. */
  fwNye = false
  /** The place that gets the next New Year firework, in turn (NEW_YEAR_PLACES). */
  nyPlace = 0
  /**
   * Now and then a firework, fountain, bomb or rice beer turns up somewhere around the fest, never more than a
   * few at once. On the New Year hour fireworks lie all over the map instead: one place after another, more of
   * them and sooner, mostly fireworks so every player can pick one up and light it (see newyear.ts).
   */
  stepFireworks() {
    const now = Date.now()
    const nye = newYearShow(this.festiveNow())
    // When the New Year hour begins or ends, don't wait out the old timer: the next one comes at once.
    if (nye !== this.fwNye) {
      this.fwNye = nye
      this.fwAt = 0
    }
    if (now < this.fwAt || !this.humans) return
    if (this.fwSpots.length >= (nye ? FIREWORK.nyeSpawns : FIREWORK.spawns)) return
    this.fwAt = now + (nye ? FIREWORK.nyeEveryMs : FIREWORK.everyMs) * (0.5 + Math.random())
    const at = nye ? this.nyeFireworkSpot() : this.festFireworkSpot()
    if (!at) return
    const item = nye ? nyeFireworkItem() : stockItem()
    this.fwSpots.push({ id: ++this.fwId, ...at, item })
    this.all({ t: 'fireworkSpots', spots: this.fwSpots })
  }
  /** A clear patch on the flat fest ground, where the usual one turns up. */
  festFireworkSpot(): { x: number; z: number } | null {
    for (let i = 0; i < 20; i++) {
      const x = FEST.x0 + 4 + Math.random() * (FEST.x1 - FEST.x0 - 8)
      const z = 6 + Math.random() * (FEST.z1 - 10)
      if (inArena(z) || solidAt(x, 0.4, z) || solidAt(x, 1.2, z)) continue
      return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }
    }
    return null
  }
  /** The New Year hour: the next place in turn, all over the map, clear of things and of the fireworks already lying there. */
  nyeFireworkSpot(): { x: number; y: number; z: number } | null {
    for (let i = 0; i < NEW_YEAR_PLACES.length; i++) {
      const place = NEW_YEAR_PLACES[this.nyPlace++ % NEW_YEAR_PLACES.length]
      const at = fireworkSpotAt(place, Math.random)
      if (at && !this.fwSpots.some((s) => Math.hypot(s.x - at.x, s.z - at.z) < 2.5 && Math.abs((s.y ?? 0) - at.y) < 3)) return at
    }
    return null
  }

  /** The last stick thrown for Clover, until the wait for the next one is over. */
  thrown: Fetch | null = null
  fetching() {
    const f = this.thrown
    if (f && Date.now() > f.at + fetchTimes(f).back + CLOVER.waitMs) this.thrown = null
    return this.thrown
  }
  /** Which of their kites a player is on: it counts up with each one that flew away. */
  kiteNo = (uid: string) => (this.sql<{ n: number }>`SELECT n FROM kites_lost WHERE uid = ${uid}`[0]?.n ?? 0) % KITE_KINDS
  /** The wind takes the few kites whose string snaps now, see KITE_SNAP. */
  stepKites() {
    const now = Date.now()
    for (const p of this.players.values()) if (p.snapAt && now >= p.snapAt) this.loseKite(p)
  }
  /** The string snaps, and that kite is gone. */
  loseKite(p: Player) {
    if (!p.snapAt) return
    p.snapAt = undefined
    this.sql`INSERT INTO kites_lost (uid, n) VALUES (${p.uid}, 1) ON CONFLICT (uid) DO UPDATE SET n = n + 1`
    const left = Math.max(0, this.stockOf(p.uid, KITE) - 1)
    const no = this.kiteNo(p.uid)
    this.all({ t: 'kiteOff', id: p.id, no, left })
    this.addStock(p.uid, KITE, -1)
    p.hold = left ? KITE : null
    p.phone = (p.phone % PhoneBit.kite) + (left ? no * PhoneBit.kiteNo : 0)
    this.all({ t: 'hold', id: p.id, item: p.hold, phone: p.phone }, p.id)
  }

  /** A melee swing. Everyone sees it; in a match a foe in reach takes the hit. */
  swing(me: Player, to: string | null) {
    const melee = me.hold && MELEE[me.hold]
    const now = Date.now()
    if (!melee || now - (me.swingAt ?? 0) < melee.every * 0.8) return
    me.swingAt = now
    this.all({ t: 'swing', id: me.id }, me.id)
    if (!to) return
    const w = this.war
    const it = this.players.get(to)
    const a = teamOf(w, me.id)
    const b = teamOf(w, to)
    if (w.phase !== 'play' || w.stage !== 'fight' || !me.fight || !it?.fight || a < 0 || b < 0 || a === b || w.out.includes(me.id) || w.out.includes(to)) return
    // Some slack for the time positions take to arrive
    if (Math.hypot(me.p[0] - it.p[0], me.p[2] - it.p[2]) > melee.range + 1.6) return
    this.hurt(me, it, melee.power)
  }

  warHit(me: Player, to: string) {
    const w = this.war
    const gun = me.hold && BLASTERS[me.hold]
    const a = teamOf(w, me.id)
    const b = teamOf(w, to)
    const it = this.players.get(to)
    const now = Date.now()
    if (w.phase !== 'play' || w.stage !== 'fight' || !gun || !me.fight || !it?.fight || a < 0 || b < 0 || a === b || w.out.includes(me.id) || w.out.includes(to)) return
    const f = me.fight
    f.gel = Math.min(12, f.gel + ((now - f.at) / 1000) * 9)
    f.at = now
    if (f.gel < gun.cost / gun.balls) return
    f.gel -= gun.cost / gun.balls
    this.hurt(me, it, gun.power)
  }
  hurt(me: Player, it: Player, power: number) {
    const w = this.war
    const to = it.id
    if (!it.fight) return
    it.fight.health -= power
    const left = Math.max(0, it.fight.health)
    for (const id of [me.id, to]) this.sendTo(id, { t: 'warHit', to, by: me.id, left: left < 0.05 ? 0 : left })
    if (left < 0.05) {
      // Out until the next round
      it.fight.health = 0
      w.out.push(to)
      w.tally[me.id] = (w.tally[me.id] ?? 0) + 1
      for (const id of w.teams.flat()) this.sendTo(id, { t: 'notice', text: `${me.name} splatted ${it.name}` })
      this.tellWar(true)
      this.checkRound()
    }
  }

  linked = (id: string) => this.links.some((l) => l.leader === id || l.follower === id)
  unlink(id: string) {
    for (const l of this.links.filter((l) => l.leader === id || l.follower === id)) this.all({ t: 'unlink', follower: l.follower })
    this.links = this.links.filter((l) => l.leader !== id && l.follower !== id)
  }

  top = (game: GameId) => game === BLAST.game
    ? this.sql<Score & Record<string, string | number>>`SELECT name, score FROM blast_hour WHERE hour = ${BLAST.hourOf(Date.now())} ORDER BY score DESC, ts ASC LIMIT 8`
    : this.sql<Score & Record<string, string | number>>`SELECT name, score FROM scores WHERE game = ${game} ORDER BY score DESC, ts ASC LIMIT 8`

  blastWinners = () => this.sql<BlastWinner & Record<string, string | number>>`SELECT hour, name, score, streak FROM blast_winners ORDER BY hour DESC LIMIT ${BLAST.keep}`
  blastHour = 0
  /** Each new hour, the best signed-in Block Blast player of the hour before wins the prize, and the board starts over. */
  stepBlast() {
    const hour = BLAST.hourOf(Date.now())
    if (hour !== this.blastHour) {
      // Waking up is not a new hour: boards only go out when an hour really turned over or was settled
      const woke = this.blastHour === 0
      this.blastHour = hour
      const old = this.sql<{ hour: number }>`SELECT DISTINCT hour FROM blast_hour WHERE hour < ${hour} ORDER BY hour`
      for (const { hour: h } of old) {
        const best = this.sql<{ uid: string; name: string; score: number }>`SELECT uid, name, score FROM blast_hour WHERE hour = ${h} AND acct = 1 ORDER BY score DESC, ts ASC LIMIT 1`[0]
        if (best && !this.sql`SELECT 1 AS x FROM blast_winners WHERE hour = ${h}`.length) {
          const previous = this.sql<{ hour: number; uid: string }>`SELECT hour, uid FROM blast_winners WHERE hour < ${h} ORDER BY hour DESC LIMIT ${BLAST.keep}`
          let streak = 1
          let expected = h - 1
          for (const win of previous) {
            if (win.hour !== expected || win.uid !== best.uid) break
            streak++
            expected--
          }
          this.sql`INSERT INTO blast_winners (hour, uid, name, score, streak) VALUES (${h}, ${best.uid}, ${best.name}, ${best.score}, ${streak})`
          this.book(best.uid, BLAST.prize, 'blast', `blast:${h}`)
          this.all({ t: 'announce', kind: 'game', text: `${best.name} won the Block Blast hourly challenge with ${best.score} points and received ${BLAST.prize} coins.${streak > 1 ? ` That is ${streak} hours in a row!` : ''}` })
        }
        this.sql`DELETE FROM blast_hour WHERE hour = ${h}`
      }
      this.sql`DELETE FROM blast_announcements WHERE hour < ${hour - 100}`
      this.sql`DELETE FROM blast_winners WHERE hour NOT IN (SELECT hour FROM blast_winners ORDER BY hour DESC LIMIT 100)`
      this.announceBlast(hour, 'start', `A new Block Blast hourly challenge has started! The top score this hour wins ${BLAST.prize} coins.`)
      if (!woke || old.length) {
        this.all({ t: 'scores', game: BLAST.game, top: this.top(BLAST.game) })
        this.all({ t: 'blastWinners', winners: this.blastWinners() })
      }
    }
    const left = BLAST.endOf(hour) - Date.now()
    const minutes = Math.ceil(left / 60_000)
    if (minutes > 0 && minutes <= 10) this.announceBlast(hour, '10min', `${minutes} minute${minutes === 1 ? '' : 's'} remain in this Block Blast challenge! The top score wins ${BLAST.prize} coins.`)
    // The board every 15 minutes, at a quarter, half and three quarters past
    const into = 60 - minutes
    const quarter = into >= 45 ? 45 : into >= 30 ? 30 : into >= 15 ? 15 : 0
    if (quarter && minutes > 0 && !this.sql`SELECT 1 AS x FROM blast_announcements WHERE hour = ${hour} AND kind = ${`q${quarter}`}`.length) {
      const top = this.sql<{ name: string; score: number }>`SELECT name, score FROM blast_hour WHERE hour = ${hour} ORDER BY score DESC, ts ASC LIMIT 3`
      this.announceBlast(hour, `q${quarter}`, top.length
        ? `Block Blast leaderboard with ${minutes} minutes to go: ${top.map((t, i) => `${i + 1}. ${t.name} ${t.score}`).join(', ')}. The top score this hour wins ${BLAST.prize} coins!`
        : `Nobody has played Block Blast this hour yet. Set the first score at the arcade and win ${BLAST.prize} coins!`)
    }
  }
  announceBlast(hour: number, kind: string, text: string) {
    if (this.sql`INSERT INTO blast_announcements (hour, kind) VALUES (${hour}, ${kind}) ON CONFLICT DO NOTHING RETURNING hour`.length) {
      this.all({ t: 'announce', text, kind: 'game' })
    }
  }
  /** Arcade runs of people whose connection dropped, by uid, so the score still counts when they are back. */
  runs = new Map<string, { id: GameId; at: number; left: number }>()
  keepRun(p: Player) {
    if (p.bot || !p.game) return
    const now = Date.now()
    for (const [uid, r] of this.runs) if (now - r.left > RUN_KEEP_MS) this.runs.delete(uid)
    this.runs.set(p.uid, { ...p.game, left: now })
  }
  backToRun(me: Player) {
    const kept = this.runs.get(me.uid)
    this.runs.delete(me.uid)
    // The old connection may not have been seen to close yet
    const run = kept && Date.now() - kept.left < RUN_KEEP_MS ? kept : [...this.players.values()].find((p) => p !== me && p.uid === me.uid && p.game)?.game
    if (run) me.game = { id: run.id, at: run.at }
  }
  score(me: Player, game: GameId, score: number, final = false) {
    const g = GAMES.find((x) => x.id === game)
    const run = me.game
    if (!g || !run || run.id !== game) return
    if (final || !LIVE_SCORES.includes(game)) me.game = undefined
    if (!Number.isInteger(score) || score <= 0) return
    // The games run in the browser, so this is a sanity check on pace, not real anti-cheat.
    if (score > ((Date.now() - run.at) / 1000 + 2) * g.maxPerSec) return
    if (game === BLAST.game) {
      this.stepBlast()
      const hour = BLAST.hourOf(Date.now())
      const personal = this.sql<{ score: number }>`SELECT score FROM blast_hour WHERE hour = ${hour} AND uid = ${me.uid}`[0]
      if (personal && score <= personal.score) return
      const previousLeader = this.sql<{ uid: string; name: string }>`SELECT uid, name FROM blast_hour WHERE hour = ${hour} ORDER BY score DESC, ts ASC LIMIT 1`[0]
      this.sql`INSERT INTO blast_hour (hour, uid, name, score, acct, ts) VALUES (${hour}, ${me.uid}, ${me.name}, ${score}, ${me.account ? 1 : 0}, ${Date.now()})
        ON CONFLICT (hour, uid) DO UPDATE SET score = excluded.score, name = excluded.name, acct = excluded.acct, ts = excluded.ts WHERE excluded.score > blast_hour.score`
      this.all({ t: 'scores', game, top: this.top(game) })
      const newLeader = this.sql<{ uid: string; name: string }>`SELECT uid, name FROM blast_hour WHERE hour = ${hour} ORDER BY score DESC, ts ASC LIMIT 1`[0]
      if (newLeader?.uid === me.uid && previousLeader && previousLeader.uid !== me.uid) {
        const now = Date.now()
        const last = Number(this.kv('blastLeadAt')) || 0
        if (now - last >= 90_000) {
          this.put('blastLeadAt', String(now))
          this.all({ t: 'announce', kind: 'game', text: `${me.name} just overtook ${previousLeader.name} in Block Blast with ${score} points!` })
        }
      }
      return
    }
    if (this.putScore(game, me.uid, me.name, score)) this.recordCoins(me, game)
  }
  scoreRow(game: GameId, uid: string): ScoreRow | null {
    return this.sql<{ name: string; score: number; ts: number }>`SELECT name, score, ts FROM scores WHERE game = ${game} AND uid = ${uid}`[0] ?? null
  }
  /** Puts a personal best on the board. `uid` is one player, or a crew's own key (see crews.ts). True when it beats everyone. */
  putScore(game: GameId, uid: string, name: string, score: number): boolean {
    const mine = this.scoreRow(game, uid)
    if (mine && score <= mine.score) return false
    const old = this.top(game)
    const record = score > (old[0]?.score ?? 0)
    this.sql`INSERT INTO scores (game, uid, name, score, ts) VALUES (${game}, ${uid}, ${name}, ${score}, ${Date.now()})
      ON CONFLICT (game, uid) DO UPDATE SET score = excluded.score, name = excluded.name, ts = excluded.ts WHERE excluded.score > scores.score`
    const top = this.top(game)
    // Scores sent along the way mostly change nothing on the board
    if (JSON.stringify(top) !== JSON.stringify(old)) this.all({ t: 'scores', game, top })
    return record
  }
  /** Puts a row back as it was. */
  resetScore(game: GameId, uid: string, was: ScoreRow | null) {
    const old = this.top(game)
    if (was) this.sql`UPDATE scores SET name = ${was.name}, score = ${was.score}, ts = ${was.ts} WHERE game = ${game} AND uid = ${uid}`
    else this.sql`DELETE FROM scores WHERE game = ${game} AND uid = ${uid}`
    const top = this.top(game)
    if (JSON.stringify(top) !== JSON.stringify(old)) this.all({ t: 'scores', game, top })
  }
  recordCoins(me: Player, game: GameId) {
    // Once a day for each game, so inching up the board pays only once
    if (me.account) this.book(me.uid, REWARDS.record, 'record', `${me.uid}:${game}:${indiaDay(Date.now())}`)
  }

  snap(me: Player, m: Extract<ClientMsg, { t: 'snap' }>) {
    if (typeof m.img !== 'string' || m.img.length > SNAP_IMG_MAX || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.img)) return
    const now = Date.now()
    const everyone = m.to === 'all'
    const to = Array.isArray(m.to) ? [...new Set(m.to)].map((id) => this.players.get(String(id))).filter((p) => p !== undefined) : []
    if (!everyone && !to.length) return this.sendTo(me.id, { t: 'notice', text: 'Those players have left.' })
    const caption = cleanAndCensor(m.caption, CAPTION_MAX)
    this.sql`DELETE FROM snaps WHERE ts < ${now - SNAP_TTL_MS} OR id <= (SELECT COALESCE(MAX(id), 0) - 400 FROM snaps)`
    const names = everyone ? 'Everyone' : to.map((p) => p.name).join(', ').slice(0, 200)
    const aud = everyone ? 'all' : JSON.stringify(to.map((p) => p.uid))
    const { id } = this.sql<{ id: number }>`INSERT INTO snaps (uid, name, caption, img, aud, names, ts) VALUES (${me.uid}, ${me.name}, ${caption}, ${m.img}, ${aud}, ${names}, ${now}) RETURNING id`[0]
    const out: ServerMsg = { t: 'snap', snap: { id, from: me.name, caption, everyone, ts: now } }
    if (everyone) this.all(out, me.id)
    else for (const p of to) if (p.id !== me.id) this.sendTo(p.id, out)
    this.sendTo(me.id, { t: 'snap', snap: { ...out.snap, mine: { views: 0, to: names, replies: [] } } })
    if (!everyone) this.sendTo(me.id, { t: 'notice', text: `Snap sent to ${to.length === 1 ? to[0].name : `${to.length} players`}.` })
  }

  /** A private answer to a snap. It lives as long as the snap does. */
  reply(me: Player, id: number, raw: string) {
    const text = cleanAndCensor(raw, REPLY_MAX)
    if (!text || this.hushed(me)) return
    const row = this.sql<{ uid: string; aud: string }>`SELECT uid, aud FROM snaps WHERE id = ${id} AND ts > ${Date.now() - SNAP_TTL_MS}`[0]
    if (!row || row.uid === me.uid || !canSee(row, me.uid)) return this.sendTo(me.id, { t: 'notice', text: 'This snap is gone.' })
    const ts = Date.now()
    const r = this.sql<{ id: number }>`INSERT INTO snap_replies (snap, uid, name, text, ts) VALUES (${id}, ${me.uid}, ${me.name}, ${text}, ${ts}) RETURNING id`[0]
    for (const p of this.players.values()) if (p.uid === row.uid) this.sendTo(p.id, { t: 'snapReply', id, reply: { id: r.id, from: me.name, text, ts, pid: me.id } })
    this.sendTo(me.id, { t: 'notice', text: 'Reply sent.' })
  }
  replies(snap: number): SnapReply[] {
    return this.sql<{ id: number; uid: string; name: string; text: string; ts: number }>`SELECT id, uid, name, text, ts FROM snap_replies WHERE snap = ${snap} ORDER BY id DESC LIMIT 50`
      .reverse().map(({ uid, name, ...r }) => ({ ...r, from: name, pid: [...this.players.values()].find((p) => p.uid === uid)?.id }))
  }

  likes(id: number) {
    return this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM snap_likes WHERE snap = ${id}`[0].n
  }

  crews = new Crews(this)

  podNews() {
    this.all({ t: 'pod', pod: this.pod })
  }
  podEnter(me: Player) {
    const pod = (this.pod ??= { members: [], state: 'waiting', print: 'polaroid', frame: 'lights', seed: 0, at: 0 })
    if (pod.members.includes(me.id)) return this.podNews()
    if (pod.state === 'shooting') return this.sendTo(me.id, { t: 'notice', text: 'A photo is being taken. Step in when it is done.' })
    if (pod.members.length >= BOOTH_MAX) return this.sendTo(me.id, { t: 'notice', text: 'The photobooth is full.' })
    // Holding hands or carrying, you step in together or not at all, so the photo never pulls you apart
    const l = this.links.find((l) => l.kind !== 'dance' && (l.leader === me.id || l.follower === me.id))
    const mate = l && this.players.get(l.leader === me.id ? l.follower : l.leader)
    const both = mate && !pod.members.includes(mate.id) && Math.hypot(mate.p[0] - me.p[0], mate.p[2] - me.p[2]) < 8
    if (both && pod.members.length + 2 > BOOTH_MAX) return this.sendTo(me.id, { t: 'notice', text: 'The photobooth only has room for one more, and there are two of you.' })
    pod.members.push(me.id)
    if (both) pod.members.push(mate.id)
    this.podNews()
  }
  podLeave(id: string) {
    const pod = this.pod
    if (!pod?.members.includes(id)) return
    pod.members = pod.members.filter((m) => m !== id)
    if (!pod.members.length) {
      this.pod = null
      if (this.podTimer) clearTimeout(this.podTimer)
      this.podTimer = null
    }
    this.podNews()
  }
  podStart(me: Player) {
    const pod = this.pod
    if (!pod || pod.state !== 'waiting' || !pod.members.includes(me.id)) return
    pod.state = 'shooting'
    pod.seed = Math.floor(Math.random() * 2 ** 31)
    pod.at = Date.now()
    this.podNews()
    if (this.podTimer) clearTimeout(this.podTimer)
    this.podTimer = setTimeout(() => {
      this.podTimer = null
      if (this.pod?.state !== 'shooting') return
      this.pod.state = 'waiting'
      this.podNews()
    }, boothLength(pod.print))
  }
  /** Saying yes to an invite from someone in the pod, within a minute. */
  podJoin(me: Player, from: string) {
    const at = me.podInvites?.get(from)
    me.podInvites?.delete(from)
    if (!at || Date.now() - at > 60_000) return this.sendTo(me.id, { t: 'notice', text: 'That invite ran out.' })
    if (!this.pod?.members.includes(from)) return this.sendTo(me.id, { t: 'notice', text: 'They have left the photobooth.' })
    this.podEnter(me)
  }

  /** Holding hands or carrying: the two go on rides and into the booth together. */
  together(a: string, b: string) {
    return this.links.some((l) => l.kind !== 'dance' && l.kind !== 'ride' && ((l.leader === a && l.follower === b) || (l.leader === b && l.follower === a)))
  }
  /** Whether these two hold hands now. */
  holding(a: string, b: string) {
    return this.links.some((l) => l.kind === 'hands' && ((l.leader === a && l.follower === b) || (l.leader === b && l.follower === a)))
  }

  /** A kiss or a hug asked for in the last 20 seconds, between two people still holding hands. */
  kissAnswer(me: Player, from: string, ok: boolean) {
    const asked = me.kissAsks?.get(from)
    me.kissAsks?.delete(from)
    const them = this.players.get(from)
    if (!asked || !them || Date.now() - asked.at > 20_000) return
    const { how } = asked
    if (!ok) return this.sendTo(them.id, { t: 'notice', text: `${me.name} said not now.` })
    if (!this.holding(me.id, from)) return
    this.all({ t: 'kissing', a: from, b: me.id, how })
    for (const p of [me, them]) if (!p.bot) this.sendTo(p.id, { t: 'kiss', with: p === me ? from : me.id, how })
  }

  /** Counts each person once and tells the sender. */
  viewed(id: number, owner: string, who: { uid: string; name: string }) {
    if (!this.sql`INSERT INTO snap_views (snap, uid, name, ts) VALUES (${id}, ${who.uid}, ${who.name}, ${Date.now()}) ON CONFLICT DO NOTHING RETURNING snap`.length) return
    const { n } = this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM snap_views WHERE snap = ${id}`[0]
    for (const p of this.players.values()) if (p.uid === owner) this.sendTo(p.id, { t: 'snapViews', id, views: n })
  }

  get rzp() {
    return Razorpay.from(this.env)
  }
  get shop(): ShopMode {
    return this.rzp?.mode ?? (this.payTo ? 'upi' : this.env.COINS_DEMO === 'true' ? 'demo' : 'off')
  }
  get payTo(): PayTo | null {
    const id = this.env.UPI_ID || UPI.id
    return id !== 'off' && !this.rzp ? { ...UPI, id } : null
  }

  async login(token: string): Promise<Login | null | 'down'> {
    const key = await hash(token)
    const now = Date.now()
    const old = this.logins.get(key)
    if (old && old.until > now) return old.who
    const who = await whoIs(this.env, token)
    if (who === 'down') return who
    for (const [k, v] of this.logins) if (v.until <= now) this.logins.delete(k)
    // Someone who just confirmed their email should not have to wait
    if (who?.verified) this.logins.set(key, { who, until: now + ADMIN_MS })
    return who
  }
  /** The wallet of an account. A new account takes over the one it signed up with, coins and all. */
  walletFor(who: Login, device: string): string {
    const row = this.sql<{ uid: string; email: string }>`SELECT uid, email FROM accounts WHERE sub = ${who.id}`[0]
    if (row) {
      if (row.email !== who.email) this.sql`UPDATE accounts SET email = ${who.email} WHERE sub = ${who.id}`
      return row.uid
    }
    const free = (uid: string) => /^[0-9a-f]{24}$/.test(uid) && !this.sql`SELECT 1 AS x FROM accounts WHERE uid = ${uid}`.length
    const uid = [who.claim, device].find(free) ?? [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('')
    this.sql`INSERT INTO accounts (sub, uid, email, ts) VALUES (${who.id}, ${uid}, ${who.email}, ${Date.now()})`
    this.book(uid, REWARDS.signup, 'signup', who.id)
    return uid
  }
  remember(p: Player, items?: ItemId[]) {
    const now = Date.now()
    this.sql`INSERT INTO people (uid, name, look, items, seen) VALUES (${p.uid}, ${p.name}, ${JSON.stringify(p.look)}, ${JSON.stringify(items ?? STARTER_ITEMS)}, ${now})
      ON CONFLICT (uid) DO UPDATE SET name = excluded.name, look = excluded.look, seen = excluded.seen`
    if (items) this.sql`UPDATE people SET items = ${JSON.stringify(items)} WHERE uid = ${p.uid}`
    this.sql`UPDATE people SET tag = ${p.tag} WHERE uid = ${p.uid}`
  }
  /** People from before tags were kept get theirs, so a contact who is away can be written to. */
  async tagPeople() {
    for (;;) {
      const some = this.sql<{ uid: string }>`SELECT uid FROM people WHERE tag IS NULL LIMIT 200`
      if (!some.length) return
      for (const { uid } of some) {
        const tag = (await hash(`tag:${uid}`)).slice(0, 12)
        this.sql`UPDATE people SET tag = ${tag} WHERE uid = ${uid}`
      }
    }
  }
  owned = (uid: string) => this.sql<{ item: string }>`SELECT item FROM owned WHERE uid = ${uid}`.map((r) => r.item).filter((k) => priceOf(k) !== undefined || petOf(k) !== undefined)
  has = (uid: string, item: ItemId) => !ITEM_PRICE[item] || this.owned(uid).includes(item)
  dailyDue = (p: Player) => p.account !== null && !this.sql`SELECT 1 AS x FROM ledger WHERE kind = 'daily' AND ref = ${`${p.uid}:${indiaDay(Date.now())}`}`.length

  topups = (uid: string) => this.sql<{ id: string; coins: number; paise: number; ts: number; status: string }>`SELECT id, coins, paise, ts, status FROM topups WHERE uid = ${uid} ORDER BY ts DESC LIMIT 10` as unknown as TopUp[]
  /** Stall music: songs only, like song requests (Rin), and it has to be able to play outside YouTube. */
  async checkTune(me: Player, m: Extract<BizAction, { do: 'tune' }>) {
    const tell = (text: string) => this.sendTo(me.id, { t: 'notice', text })
    if (!me.account) return
    const raw = String(m.url ?? '').trim()
    if (!raw) return this.biz.onMessage(me, m, '')
    const vid = youtubeId(raw.slice(0, 300))
    if (!vid) return tell('That does not look like a YouTube link. Copy it from the Share button on YouTube and paste it here.')
    const info = await videoInfo(this.env, vid)
    if (info === 'missing') return tell('YouTube has no video at that link.')
    if (!info) return tell('Could not check that video with YouTube just now. Try again in a minute.')
    if (!info.embeddable) return tell('The owner of that video does not let it play outside YouTube. Try another one.')
    if (info.live) return tell('Live streams cannot play at a stall. Pick a video.')
    const why = notASong({ id: vid, ...info })
    if (why) return tell(why.replace('on the big screen', 'at a stall').replace('the big screen', 'a stall'))
    return this.biz.onMessage(me, m, vid)
  }
  /** To every tab of one wallet. */
  sendAll(uid: string, m: ServerMsg) {
    for (const p of this.players.values()) if (p.uid === uid) this.sendTo(p.id, m)
  }
  contacts = (uid: string): Contact[] => {
    const here = new Map([...this.players.values()].map((p) => [p.tag, p.name]))
    return this.sql<{ tag: string; name: string; ts: number }>`SELECT tag, name, ts FROM contacts WHERE uid = ${uid} ORDER BY ts DESC LIMIT ${CONTACTS_MAX}`.map((c) => ({ tag: c.tag, name: here.get(c.tag) ?? c.name, ts: c.ts }))
  }
  outfits = (uid: string): Outfit[] => this.sql<{ slot: number; name: string; look: string }>`SELECT slot, name, look FROM outfits WHERE uid = ${uid} ORDER BY slot`.map((o) => ({ slot: o.slot, name: o.name, look: sanitizeLook(JSON.parse(o.look)) }))
  wall = (): WallPhoto[] => this.sql<WallPhoto & Record<string, number | string>>`SELECT id, name, ts FROM wall WHERE ts > ${Date.now() - WALL_TTL_MS} ORDER BY id DESC LIMIT ${WALL_MAX}`.map((w) => ({ id: w.id, name: w.name, ts: w.ts }))
  spinAt = (uid: string) => (this.sql<{ at: number }>`SELECT at FROM spins WHERE uid = ${uid}`[0]?.at ?? 0) + SPIN_MS
  /** The free wheel. The prize is picked here, never in the browser. */
  pileOf(uid: string) {
    const row = this.sql<{ things: string; at: number }>`SELECT things, at FROM piles WHERE uid = ${uid}`[0]
    return row && Date.now() < row.at + PILE.everyMs ? { things: JSON.parse(row.things) as PileThing[], at: row.at } : null
  }
  /** Digging in the secondhand pile. The same pile until its time is up, so coming back does not bring other finds. */
  pile(me: Player) {
    if (!this.jobs.zone) return this.sendTo(me.id, { t: 'notice', text: 'The secondhand sale is over for now.' })
    if (pileFar(me.p[0], me.p[2]) > PILE.reach + 4) return this.sendTo(me.id, { t: 'notice', text: 'Walk up to the secondhand pile first.' })
    let mine = this.pileOf(me.uid)
    if (!mine) {
      mine = { things: dealPile(this.owned(me.uid)), at: Date.now() }
      this.sql`INSERT INTO piles (uid, things, at) VALUES (${me.uid}, ${JSON.stringify(mine.things)}, ${mine.at}) ON CONFLICT (uid) DO UPDATE SET things = excluded.things, at = excluded.at`
    }
    return this.sendTo(me.id, { t: 'pile', ...mine, next: mine.at + PILE.everyMs })
  }
  pileBuy(me: Player, key: string) {
    const mine = this.pileOf(me.uid)
    const price = mine?.things.find((x) => x.key === key)?.price
    if (!mine || !price) return this.sendTo(me.id, { t: 'notice', text: 'That one is gone. Dig through the fresh pile.' })
    if (this.owned(me.uid).includes(key)) return
    if (this.coins(me.uid) < price) return this.sendTo(me.id, { t: 'notice', text: 'You need more coins for that.' })
    // Paid first: each find is sold once, also when it was given away since
    if (!this.book(me.uid, -price, 'item', `${me.uid}:${key}:pile${mine.at}`)) return this.sendTo(me.id, { t: 'notice', text: 'You already bought that one.' })
    this.give(me.uid, key)
  }
  spin(me: Player) {
    if (!me.account) return this.sendTo(me.id, { t: 'notice', text: 'Sign in to spin the wheel.' })
    const now = Date.now()
    const next = this.spinAt(me.uid)
    if (now < next) return this.sendTo(me.id, { t: 'spun', prize: -1, next })
    this.sql`INSERT INTO spins (uid, at) VALUES (${me.uid}, ${now}) ON CONFLICT (uid) DO UPDATE SET at = excluded.at`
    let r = Math.random() * SPIN_PRIZES.reduce((a, p) => a + p.weight, 0)
    const prize = Math.max(0, SPIN_PRIZES.findIndex((p) => (r -= p.weight) < 0))
    const p = SPIN_PRIZES[prize]
    const out: Extract<ServerMsg, { t: 'spun' }> = { t: 'spun', prize, next: now + SPIN_MS }
    if (p.kind === 'coins') {
      this.book(me.uid, p.coins, 'spin', `${me.uid}:${now}`)
      out.coins = p.coins
    } else if (p.kind === 'pet') {
      const mine = this.owned(me.uid)
      const pet = PRIZE_PETS.find((x) => !mine.includes(petKey(x)))
      if (pet) { this.give(me.uid, petKey(pet)); out.pet = pet }
      else { this.book(me.uid, 50, 'spin', `${me.uid}:${now}`); out.coins = 50 }
    } else if (p.kind === 'rarePet') {
      const mine = this.owned(me.uid)
      const left = PET_IDS.filter((x) => (PETS[x] as { price?: number }).price && !mine.includes(petKey(x)))
      const pet = left[Math.floor(Math.random() * left.length)]
      if (pet) { this.give(me.uid, petKey(pet)); out.pet = pet }
      else { this.book(me.uid, 150, 'spin', `${me.uid}:${now}`); out.coins = 150 }
    } else if (p.kind === 'piece') {
      // A paid piece of clothing or an accessory they do not have yet
      const mine = this.owned(me.uid)
      const left = SLOTS.flatMap((slot) => Object.entries(piecesOf(slot)).filter(([id, x]) => x.price && !mine.includes(pieceKey(slot, id))).map(([id]) => pieceKey(slot, id)))
      const key = left[Math.floor(Math.random() * left.length)]
      if (key) { this.give(me.uid, key); out.piece = key }
      else { this.book(me.uid, 100, 'spin', `${me.uid}:${now}`); out.coins = 100 }
    } else out.item = PRIZE_ITEMS[Math.floor(Math.random() * PRIZE_ITEMS.length)]
    this.sendTo(me.id, out)
  }
  /** Something owned for good: a prize pet. */
  give(uid: string, key: string) {
    this.sql`INSERT INTO owned (uid, item, ts) VALUES (${uid}, ${key}, ${Date.now()}) ON CONFLICT DO NOTHING`
    this.sendAll(uid, { t: 'owned', items: this.owned(uid) })
  }
  /**
   * A carnival game was won. The games run in the browser, so a win needs a game that was started a
   * little while ago, and wins are spaced out by the rate limit. Prizes are toys and pets, never coins.
   */
  prize(me: Player, game: CarnivalGame) {
    const run = me.carnival
    me.carnival = undefined
    if (!run || run.id !== game || Date.now() - run.at < 4000) return
    const mine = this.owned(me.uid)
    const pets = PRIZE_PETS.filter((x) => !mine.includes(petKey(x)))
    // A pet one time in four, the duck shoot's duckling more often
    const pet = game === 'ducks' && !mine.includes(petKey('duckling')) && Math.random() < 0.5 ? 'duckling' : Math.random() < 0.25 ? pets[Math.floor(Math.random() * pets.length)] : undefined
    if (pet) {
      this.give(me.uid, petKey(pet))
      return this.sendTo(me.id, { t: 'prize', game, pet })
    }
    this.sendTo(me.id, { t: 'prize', game, item: PRIZE_ITEMS[Math.floor(Math.random() * PRIZE_ITEMS.length)] })
  }
  /** Coins for everybody who played a whole match with an account, a few matches a day. */
  rewardWar(win: number) {
    const w = this.war
    const mvp = mvpOf(w)
    const day = indiaDay(Date.now())
    w.teams.forEach((team, i) => {
      for (const id of team) {
        const p = this.players.get(id)
        if (!p || p.bot) continue
        if (!p.account) { this.sendTo(id, { t: 'notice', text: 'Sign in to earn coins in Gel Blaster War.' }); continue }
        const done = this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM ledger WHERE uid = ${p.uid} AND kind = 'war' AND ref LIKE ${`${day}:%`}`[0].n
        if (done >= WAR.perDay) { this.sendTo(id, { t: 'notice', text: `That was a great match. You already earned coins from ${WAR.perDay} matches today.` }); continue }
        const coins = (win < 0 ? WAR.draw : i === win ? WAR.win : WAR.lose) + (mvp === id ? WAR.best : 0)
        this.book(p.uid, coins, 'war', `${day}:${this.warId}:${p.uid}`)
      }
    })
  }
  sendTopups(uid: string) {
    for (const p of this.players.values()) if (p.uid === uid) this.sendTo(p.id, { t: 'topups', topups: this.topups(uid), daily: this.dailyDue(p) })
  }
  /** Notes down that someone is about to pay by UPI. Coins come when an admin has seen the money. */
  topup(me: Player, packId: string) {
    const pack = COIN_PACKS.find((p) => p.id === packId)
    const tell = (text: string) => this.sendTo(me.id, { t: 'notice', text })
    if (!pack || !this.payTo) return tell('Top-ups are closed right now.')
    if (!me.account) return tell('Sign up first, so your coins are safe.')
    const open = this.sql<{ coins: number }>`SELECT coins FROM topups WHERE uid = ${me.uid} AND status = 'waiting'`
    // Tapping Pay twice is still one payment, and a second code for it could be approved, and credited, as well
    if (open.some((t) => t.coins === pack.coins)) {
      tell('You already have this top-up waiting. Pay it with the same code. Once it is approved you can buy another.')
      return this.sendTopups(me.uid)
    }
    if (open.length >= TOPUPS_OPEN) return tell('You already have top-ups waiting. Send the screenshots for those first.')
    const id = `WF${[...crypto.getRandomValues(new Uint8Array(6))].map((b) => CODE[b % CODE.length]).join('')}`
    this.sql`INSERT INTO topups (id, uid, coins, paise, status, ts) VALUES (${id}, ${me.uid}, ${pack.coins}, ${paiseFor(pack.coins)}, 'waiting', ${Date.now()})`
    this.sendTopups(me.uid)
    this.notify(`Top-up request ${id}\n${me.name} wants ${pack.coins} coins for ₹${(paiseFor(pack.coins) / 100).toLocaleString('en-IN')}. Check the bank app before approving.`, { kind: 'topup', id })
  }
  closeTopup(id: string, good: boolean): boolean {
    const t = this.sql<{ uid: string; coins: number }>`UPDATE topups SET status = ${good ? 'done' : 'refused'} WHERE id = ${id} AND status = 'waiting' RETURNING uid, coins`[0]
    if (!t) return false
    if (good) this.book(t.uid, t.coins, 'buy', id)
    this.sendTopups(t.uid)
    return true
  }
  /** Wallets by email, name, wallet id or payment id, whether or not their owner is here. */
  search(q: string) {
    const exact = this.findWallet(q)
    const like = `%${q.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`
    const uids = exact ? [exact] : this.sql<{ uid: string }>`SELECT p.uid FROM people p LEFT JOIN accounts a ON a.uid = p.uid WHERE lower(p.name) LIKE ${like} ESCAPE '\\' OR a.email LIKE ${like} ESCAPE '\\' ORDER BY p.seen DESC LIMIT 30`.map((r) => r.uid)
    const here = new Set([...this.players.values()].map((p) => p.uid))
    return uids.map((uid) => {
      const r = this.sql<{ name: string | null; seen: number | null; email: string | null }>`SELECT (SELECT name FROM people WHERE uid = ${uid}) AS name, (SELECT seen FROM people WHERE uid = ${uid}) AS seen, (SELECT email FROM accounts WHERE uid = ${uid}) AS email`[0]
      return { wallet: walletId(uid), name: r.name ?? 'Unknown', email: r.email, seen: r.seen, here: here.has(uid), coins: this.coins(uid) }
    })
  }
  coins = (uid: string) => this.sql<{ n: number }>`SELECT COALESCE(SUM(delta), 0) AS n FROM ledger WHERE uid = ${uid}`[0].n
  /** Adds one ledger row and tells the player. False if this (kind, ref) was already booked. */
  book(uid: string, delta: number, kind: CoinKind, ref: string, payment?: string): boolean {
    const done = this.sql`INSERT INTO ledger (uid, delta, kind, ref, ts) VALUES (${uid}, ${delta}, ${kind}, ${ref}, ${Date.now()}) ON CONFLICT DO NOTHING RETURNING id`.length > 0
    if (done) for (const p of this.players.values()) if (p.uid === uid) this.sendTo(p.id, { t: 'coins', coins: this.coins(uid), why: kind, ...(delta > 0 && { added: delta, payment }) })
    return done
  }

  async buy(me: Player, packId: string) {
    const pack = COIN_PACKS.find((p) => p.id === packId)
    const fail = () => { this.sendTo(me.id, { t: 'buyFailed' }) }
    if (!pack || this.shop === 'off' || this.shop === 'upi') return fail()
    if (this.rzp && !me.account) {
      this.sendTo(me.id, { t: 'notice', text: 'Sign up first, so your coins are safe.' })
      return fail()
    }
    if (!this.rzp) return void this.book(me.uid, pack.coins, 'buy', `demo_${crypto.randomUUID()}`)
    const paise = paiseFor(pack.coins)
    try {
      const id = await this.rzp.createOrder(paise, { coins: String(pack.coins), wallet: walletId(me.uid) })
      this.sql`INSERT INTO orders (id, uid, coins, paise, ts) VALUES (${id}, ${me.uid}, ${pack.coins}, ${paise}, ${Date.now()})`
      this.sendTo(me.id, { t: 'order', order: id, key: this.rzp.key, paise, coins: pack.coins })
    } catch (e) {
      console.error('razorpay order failed', e)
      fail()
    }
  }

  /** The only way bought coins are credited: ask Razorpay what was really paid for one of our orders. */
  async settle(orderId: string): Promise<boolean> {
    const order = this.sql<{ uid: string; coins: number; paise: number; payment: string | null }>`SELECT uid, coins, paise, payment FROM orders WHERE id = ${orderId}`[0]
    if (!order || !this.rzp) return false
    if (order.payment) return true
    try {
      const good = (p: Payment) => p.order_id === orderId && p.amount === order.paise && p.currency === 'INR'
      const list = (await this.rzp.payments(orderId)).filter(good)
      if (list.some((p) => p.status === 'refunded')) return true
      // Razorpay refunds payments that stay authorized, so capture here in case auto-capture is off
      let paid = list.find((p) => p.status === 'captured')
      const held = list.find((p) => p.status === 'authorized')
      if (!paid && held) paid = await this.rzp.capture(held)
      if (!paid || !good(paid) || paid.status !== 'captured') return false
      this.sql`UPDATE orders SET payment = ${paid.id} WHERE id = ${orderId}`
      this.book(order.uid, order.coins, 'buy', orderId, paid.id)
      return true
    } catch (e) {
      console.error('razorpay settle failed', orderId, e)
      return false
    }
  }

  /** Takes back the coins a refund paid for, as far as they are still unspent. */
  refunded(r: Refund) {
    const order = this.sql<{ uid: string; coins: number; paise: number }>`SELECT uid, coins, paise FROM orders WHERE payment = ${r.payment_id}`[0]
    if (!order) return
    const back = Math.max(0, Math.min(this.coins(order.uid), Math.round(r.amount * order.coins / order.paise)))
    this.book(order.uid, -back, 'refund', r.id)
  }

  async webhook(req: Request): Promise<Response> {
    const raw = await req.text()
    if (!(await Razorpay.webhookOk(this.env, raw, req.headers.get('x-razorpay-signature')))) return new Response('Bad signature', { status: 401 })
    const { event, payload } = JSON.parse(raw) as { event: string; payload: { payment?: { entity: Payment }; refund?: { entity: Refund } } }
    if (event === 'refund.processed' && payload.refund) this.refunded(payload.refund.entity)
    const order = payload.payment?.entity.order_id
    const ours = order && this.sql`SELECT id FROM orders WHERE id = ${order}`.length > 0
    // Razorpay sends the event again later when it gets an error back
    if ((event === 'payment.captured' || event === 'order.paid') && ours && !(await this.settle(order))) return new Response('Try again', { status: 503 })
    return Response.json({ ok: true })
  }

  /** Takes a super chat out of the sky and returns its coins. */
  removeSuper(id: number): boolean {
    const row = this.sql<{ uid: string }>`UPDATE supers SET status = 'rejected' WHERE id = ${id} AND status != 'rejected' RETURNING uid`[0]
    if (!row) return false
    const paid = this.sql<{ delta: number }>`SELECT delta FROM ledger WHERE kind = 'super' AND ref = ${String(id)}`[0]
    if (paid) this.book(row.uid, -paid.delta, 'superBack', String(id))
    this.all({ t: 'unsuper', id })
    return true
  }

  /** Puts a paid super chat at the end of the drone queue. */
  approve(id: number): boolean {
    const row = this.sql<{ id: number; name: string; text: string; tier: string; img: string | null }>`SELECT id, name, text, tier, img FROM supers WHERE id = ${id} AND status = 'pending'`[0]
    if (!row) return false
    const last = this.sql<{ tier: string; start_at: number }>`SELECT tier, start_at FROM supers WHERE status = 'approved' ORDER BY start_at DESC LIMIT 1`[0]
    const free = last ? last.start_at + toSuper({ ...row, ...last }).seconds * 1000 + 1500 : 0
    const start_at = Math.max(Date.now() + 1500, free)
    this.sql`UPDATE supers SET status = 'approved', start_at = ${start_at} WHERE id = ${id}`
    this.all({ t: 'super', sc: toSuper({ ...row, start_at }) })
    return true
  }

  /** The ADMIN_TOKEN secret, or the session of an account in the admins table. */
  async admin(req: Request): Promise<boolean> {
    const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
    return token ? this.adminToken(token) : false
  }
  async adminToken(token: string): Promise<boolean> {
    if (this.env.ADMIN_TOKEN && token === this.env.ADMIN_TOKEN) return true
    if (!isSession(token)) return false
    const key = await hash(token)
    if ((this.adminOk.get(key) ?? 0) > Date.now()) return true
    if (!(await isAdmin(this.env, token))) return false
    this.adminOk.clear()
    this.adminOk.set(key, Date.now() + ADMIN_MS)
    return true
  }
  awayAt = 0
  /** Sends out whoever has been away for AFK_MS, with a warning a minute before. Kicked, never banned. */
  checkAway() {
    const now = Date.now()
    if (now - this.awayAt < 5000) return
    this.awayAt = now
    for (const p of [...this.players.values()]) {
      // Admins can stand still for long, flying the drone camera or watching the admin page
      if (p.bot || p.admin) continue
      const idle = now - p.active
      if (idle >= AFK_MS) {
        this.sendTo(p.id, { t: 'removed', banned: false, afk: true })
        p.at?.send(note('x', p.id))
        this.drop(p.id)
      } else if (idle >= AFK_MS - 60_000 && !p.afkWarned) {
        p.afkWarned = true
        this.sendTo(p.id, { t: 'notice', text: 'Still here? Move or tap something in the next minute, or you will be sent out for being away.' })
      }
    }
  }
  /** Sends every tab of one browser out, and keeps it out if banned. */
  remove(uid: string, name: string, banned: boolean) {
    this.speakers.off(uid, 'speaker')
    this.speakers.off(uid, 'projector')
    if (banned) this.sql`INSERT INTO bans (uid, kind, name, ts) VALUES (${uid}, 'ban', ${name}, ${Date.now()}) ON CONFLICT DO NOTHING`
    for (const p of [...this.players.values()]) {
      if (p.uid !== uid) continue
      this.sendTo(p.id, { t: 'removed', banned })
      p.at?.send(note('x', p.id))
      this.drop(p.id)
    }
  }
  /** `q` narrows the list of players to names that contain it. */
  overview(q = '') {
    const want = q.toLowerCase()
    const people = [...this.players.values()].filter((p) => !p.bot)
    const found = people.filter((p) => p.name.toLowerCase().includes(want))
    return {
      found: found.length, places: this.shardCount * this.shardSize, limit: this.limit(), limitOn: Boolean((JSON.parse(this.kv('limit') ?? 'null') as { on?: boolean } | null)?.on), telegram: telegramOn(this.env), telegramApprovals: telegramApprovalsOn(this.env), otbPaused: this.kv('otbPaused') === 'true', noVehicles: this.jobs.zone, skyPick: this.skyPick(), weather: this.desk.now()?.kind ?? null,
      shards: new Set(people.map((p) => p.at)).size,
      online: this.humans, shop: this.shop, stream: this.kv('stream') || null, music: this.musicState(), shows: this.shows, live: this.stage?.live != null, chatOff: this.kv('chatOff') !== null, pin: this.pinned(),
      bots: this.players.size - this.humans, botMode: this.botMode, testStalls: this.testStalls(), stalls: this.stalls().map(({ n, name, test, products }) => ({ n, name, test: test === true, products: products.length })),
      players: found.slice(0, 100).map((p) => ({ id: p.id, name: p.name, muted: p.muted, wallet: walletId(p.uid), coins: this.coins(p.uid) })),
      bans: this.sql<{ uid: string; kind: string; name: string; ts: number }>`SELECT uid, kind, name, ts FROM bans ORDER BY ts DESC LIMIT 200`.map(({ uid, ...b }) => ({ ...b, wallet: walletId(uid) })),
      wishes: this.sql`SELECT id, name, text, ts FROM wishes ORDER BY id DESC LIMIT 60`,
      snaps: this.sql`SELECT id, name, caption, ts FROM snaps WHERE aud = 'all' AND ts > ${Date.now() - SNAP_TTL_MS} ORDER BY id DESC LIMIT 40`,
      wall: this.wall(),
      feed: this.feed.overview(),
      supers: this.sql`SELECT id, name, text, tier, status, ts FROM supers ORDER BY id DESC LIMIT 50`,
      biz: this.biz.overview(),
      // `twin`: the same player's top-up of the same size, approved while this one was waiting, so most likely the same payment
      topups: this.sql<{ id: string; uid: string; coins: number; paise: number; ts: number; name: string | null; email: string | null; twin: string | null }>`SELECT t.id, t.uid, t.coins, t.paise, t.ts, p.name, a.email, (SELECT d.id FROM topups d JOIN ledger l ON l.kind = 'buy' AND l.ref = d.id WHERE d.uid = t.uid AND d.coins = t.coins AND l.ts > t.ts ORDER BY l.ts DESC LIMIT 1) AS twin FROM topups t LEFT JOIN people p ON p.uid = t.uid LEFT JOIN accounts a ON a.uid = t.uid WHERE t.status = 'waiting' ORDER BY t.ts LIMIT 100`.map(({ uid, ...t }) => ({ ...t, wallet: walletId(uid) })),
    }
  }

  /**
   * Razorpay's webhook, and the admin API (see README). GET lists recent super chats, or with
   * ?find=<wallet or payment id> one wallet; POST takes {action, id, amount, text, on}.
   */
  async onRequest(req: Request): Promise<Response> {
    const url = new URL(req.url)
    if (req.method === 'POST' && url.pathname.endsWith('/telegram')) return this.telegramWebhook(req)
    if (req.method === 'POST' && url.pathname.endsWith('/razorpay')) return this.webhook(req)
    if (!(await this.admin(req))) return new Response('Unauthorized', { status: 401 })
    if (req.method === 'GET') {
      const find = url.searchParams.get('find')
      const snap = url.searchParams.get('snap')
      const people = url.searchParams.get('people')?.trim()
      if (people) return Response.json({ people: this.search(people) })
      const riders = url.searchParams.get('riders')
      if (riders !== null) return Response.json(this.jobs.report(riders.trim(), Math.max(1, Math.min(60, Math.floor(Number(url.searchParams.get('days'))) || 7)), (url.searchParams.get('sort') ?? 'trips') as RiderSort))
      const visits = url.searchParams.get('visits')
      if (visits === 'log') return Response.json(this.visits.log(url.searchParams.get('q')?.trim() ?? '', Number(url.searchParams.get('before')) || 0))
      if (visits !== null) return Response.json(this.visits.report(VISIT_RANGES.find((d) => d === Number(visits)) ?? 7))
      if (url.searchParams.has('studioKey')) return Response.json({ key: await studioOf(this.env).mint() })
      if (url.searchParams.has('moments')) return Response.json(this.moments.list())
      const moment = url.searchParams.get('moment')
      if (moment !== null) {
        const film = await this.moments.film(Number(moment) || 0)
        return film ? Response.json(film) : Response.json({ ok: false, error: 'that moment is gone' }, { status: 404 })
      }
      const rider = url.searchParams.get('rider')
      if (rider !== null) return Response.json({ trips: this.jobs.tripsOf(this.jobs.find(rider) ?? '') })
      // Private snaps stay private, from admins too
      if (snap) return Response.json({ img: this.sql<{ img: string }>`SELECT img FROM snaps WHERE id = ${Number(snap) || 0} AND aud = 'all'`[0]?.img ?? null })
      const hung = url.searchParams.get('wall')
      if (hung) return Response.json({ img: this.sql<{ img: string }>`SELECT img FROM wall WHERE id = ${Number(hung) || 0}`[0]?.img ?? null })
      if (!find) return Response.json(this.overview(url.searchParams.get('q') ?? ''))
      const uid = this.findWallet(find)
      if (!uid) return Response.json({ ok: false, error: 'no wallet found' }, { status: 404 })
      return Response.json({
        wallet: walletId(uid), coins: this.coins(uid),
        orders: this.sql`SELECT id, payment, coins, paise, ts FROM orders WHERE uid = ${uid} ORDER BY ts DESC LIMIT 50`,
        ledger: this.sql`SELECT delta, kind, ref, ts FROM ledger WHERE uid = ${uid} ORDER BY id DESC LIMIT 50`,
      })
    }
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
    const body = (await req.json().catch(() => ({}))) as { action?: string; id?: string | number; amount?: number; /** For flowers, see ageFlowers. */ days?: number; text?: string; on?: boolean; mins?: number; donation?: Partial<Donation>; sponsor?: SponsorEdit | null }
    const mine = this.biz.admin(body)
    if (mine) return mine
    const id = Number(body.id)
    const target = this.players.get(String(body.id))
    const done = Response.json({ ok: true })
    const no = (error: string) => Response.json({ ok: false, error }, { status: 400 })
    switch (body.action) {
      case 'approve':
        return Response.json({ ok: this.approve(id) })
      case 'removeSuper':
        return Response.json({ ok: this.removeSuper(id) })
      case 'coins': {
        const uid = this.findWallet(String(body.id ?? ''))
        const n = Number(body.amount)
        if (!uid || !Number.isInteger(n) || !n || this.coins(uid) + n < 0) return Response.json({ ok: false, error: 'needs a known wallet and an amount it can cover' }, { status: 400 })
        this.book(uid, n, 'admin', crypto.randomUUID())
        return Response.json({ ok: true, coins: this.coins(uid) })
      }
      // Snaps the string of whoever plays with that wallet, without waiting for the wind
      case 'kiteOff': {
        const uid = this.findWallet(String(body.id ?? ''))
        for (const p of this.players.values()) if (p.uid === uid) this.loseKite(p)
        return done
      }
      // Ages the flowers of a wallet by some days, to see them wilt
      case 'ageFlowers': {
        this.sql`UPDATE blooms SET wilts = wilts - ${Math.round(Number(body.days) * 86_400_000) || 0} WHERE uid = ${this.findWallet(String(body.id ?? '')) ?? ''}`
        this.stepFlowers(true)
        return done
      }
      case 'momentNow':
        return this.moments.now() ? done : no('nobody is at the fest right now')
      case 'momentDrop':
        this.moments.drop(id)
        return done
      case 'moments':
        this.moments.turn(body.on === true)
        return done
      case 'riderBar': {
        const uid = this.jobs.find(String(body.id ?? ''))
        return uid && this.jobs.bar(uid, body.on === true) ? done : no('that is not a rider')
      }
      case 'jobCancel':
        return this.jobs.cancel(id) ? done : no('that trip is already over')
      case 'unrate':
        return this.jobs.unrate(id) ? done : no('that trip has no stars')
      case 'topup':
        // on: true once the money has arrived
        if (!this.closeTopup(String(body.id ?? ''), body.on === true)) return no('that top-up is already settled')
        this.notify('')
        return done
      case 'limit': {
        // The cap on players: off means all shards together, on means this many
        const n = Math.floor(Number(body.amount))
        const on = body.on === true
        if (on && (!Number.isInteger(n) || n < 1 || n > 100_000)) return no('limit must be between 1 and 100000')
        this.put('limit', JSON.stringify(on ? { on, n } : null))
        return Response.json({ ok: true, limit: this.limit() })
      }
      case 'removeWish':
        this.sql`DELETE FROM wishes WHERE id = ${id}`
        this.all({ t: 'unwish', id })
        return Response.json({ ok: true })
      case 'removeWall':
        this.sql`DELETE FROM wall WHERE id = ${id}`
        this.all({ t: 'wall', items: this.wall() })
        return Response.json({ ok: true })
      case 'removePost':
        this.feed.remove(id)
        return done
      case 'removeComment':
        this.feed.removeComment(id)
        return done
      case 'removeSnap':
        this.sql`DELETE FROM snaps WHERE id = ${id}`
        this.all({ t: 'unsnap', id })
        return Response.json({ ok: true })
      case 'stream': {
        // Without an id the stage goes back to the channel
        // A full YouTube link works as well as the bare id
        const raw = String(body.id ?? '').trim()
        const v = raw ? (youtubeId(raw) ?? '') : ''
        if (raw && !v) return Response.json({ ok: false, error: 'use a YouTube link or an 11 character video id' }, { status: 400 })
        // Picking something to play now ends the scheduled or live video that is on
        const soon = Date.now() + SHOWS.leadMs
        if (v && this.shows.some((s) => s.at <= soon)) this.setShows(this.shows.filter((s) => s.at > soon))
        this.put('stream', v)
        this.all({ t: 'stream', id: v || null })
        return done
      }
      case 'otb': {
        const paused = body.on === true
        this.put('otbPaused', JSON.stringify(paused))
        this.all({ t: 'otb', paused })
        return done
      }
      case 'noVehicles': {
        const on = body.on === true
        if (on === this.jobs.zone) return done
        this.put('noVehicles', JSON.stringify(on))
        this.all({ t: 'noVehicles', on })
        this.jobs.setZone(on)
        if (!on) this.floor.close()
        return done
      }
      case 'weather': {
        // id is the kind of weather, or empty for the real one; mins how long, or 0 for until it is changed
        if (body.id && !isWeather(body.id)) return no('unknown weather')
        const mins = Number(body.mins) || 0
        if (mins < 0 || mins > PICK_MAX_MIN) return no('use up to 24 hours')
        const pick: SkyPick | null = isWeather(body.id) ? { kind: body.id, until: mins ? Date.now() + mins * 60_000 : null } : null
        this.put('skyPick', pick && JSON.stringify(pick))
        this.all({ t: 'skyPick', pick })
        return done
      }
      case 'showAdd': {
        // id is a YouTube link, amount the start in ms, mins how long (needed for live streams)
        const why = await this.addShow(String(body.id ?? '').slice(0, 300), Number(body.amount), Number(body.mins) || 0)
        return why ? no(why) : done
      }
      case 'liveAdd': {
        // id is the link of any public live stream
        const why = await this.addLive(String(body.id ?? '').slice(0, 300))
        return why ? no(why) : done
      }
      case 'showRemove':
        // Also stops the one that is on
        if (!this.shows.some((s) => s.id === id)) return no('that video is no longer on the schedule')
        this.setShows(this.shows.filter((s) => s.id !== id))
        return done
      case 'musicSkip':
        // Ends the request on the screen now. The coins are not given back.
        this.sql`UPDATE music SET status = 'skipped' WHERE status = 'playing'`
        this.stepMusic(true)
        return done
      case 'bots':
        this.addBots(Math.max(0, Math.min(MAX_BOTS, Math.floor(Number(body.amount)) || 0)))
        return done
      case 'clearBots':
        for (const p of [...this.players.values()]) if (p.bot) this.drop(p.id)
        return done
      case 'botMode':
        if (!BOT_MODES.includes(body.id as BotMode)) return no('unknown bot mode')
        this.setBotMode(body.id as BotMode)
        return done
      case 'testStall': {
        // id is a stall number from 1, or "all"
        const list = body.id === 'all' ? PLOTS.flatMap((p, n) => (p ? [n] : [])) : [id - 1]
        if (!list.every((n) => stallOk(n + 1))) return no('there is no such stall')
        const now = this.testStalls()
        this.put('testStalls', JSON.stringify(body.on === false ? now.filter((n) => !list.includes(n)) : [...new Set([...now, ...list])]))
        this.showStalls()
        return done
      }
      case 'refreshStalls':
        return (await this.refreshStalls()) ? done : Response.json({ ok: false, error: 'The stalls could not be read' }, { status: 502 })
      case 'testSuper': {
        const text = cleanAndCensor(String(body.text ?? ''), SUPER_MAX)
        if (!text) return no('write a message first')
        const row = this.sql<{ id: number }>`INSERT INTO supers (uid, name, text, tier, status, start_at, ts) VALUES ('admin', 'Winter Fest', ${text}, ${SUPER_TIERS[0].id}, 'pending', 0, ${Date.now()}) RETURNING id`[0]
        return Response.json({ ok: this.approve(row.id) })
      }
      case 'announce': {
        const text = cleanAndCensor(String(body.text ?? ''), CHAT_MAX)
        if (!text) return no('write a message first')
        this.all({ t: 'announce', text, kind: 'admin' })
        return done
      }
      case 'pin':
        if (!this.setPin(body.on === false ? null : String(body.text ?? ''))) return no('write a message first')
        return done
      case 'chat':
        this.put('chatOff', body.on === false ? '1' : null)
        this.all({ t: 'announce', kind: 'admin', text: body.on === false ? 'Public chat is paused.' : 'Public chat is back.' })
        return done
      case 'kick':
      case 'ban':
        if (!target) return no('that player has left')
        if (target.bot) this.drop(target.id)
        else this.remove(target.uid, target.name, body.action === 'ban')
        return done
      case 'mute':
        if (!target || target.bot) return no('that player has left')
        if (body.on === false) this.sql`DELETE FROM bans WHERE uid = ${target.uid} AND kind = 'mute'`
        else this.sql`INSERT INTO bans (uid, kind, name, ts) VALUES (${target.uid}, 'mute', ${target.name}, ${Date.now()}) ON CONFLICT DO NOTHING`
        for (const p of this.players.values()) if (p.uid === target.uid) p.muted = body.on !== false
        return done
      case 'unban': {
        // id is the wallet id shown in the list; this lifts a ban and a mute
        const hex = String(body.id ?? '').toLowerCase().replace(/[^0-9a-f]/g, '')
        if (hex.length !== WALLET_LEN) return no('unknown player')
        this.sql`DELETE FROM bans WHERE substr(uid, 1, ${WALLET_LEN}) = ${hex}`
        for (const p of this.players.values()) if (p.uid.startsWith(hex)) p.muted = false
        return done
      }
    }
    return Response.json({ ok: false, error: 'unknown action' }, { status: 400 })
  }
}

/** Without letters and digits that look alike, since people read these out. */
const CODE = 'ACDEFHJKMNPRTUVWXY3479'
/** What can be carried around: found items only. Bought ones are in `owned`. */
const bagOf = (items: unknown): ItemId[] => {
  const list = Array.isArray(items) ? [...new Set(items.slice(0, 100))].filter((i): i is ItemId => isItem(i) && !ITEM_PRICE[i] && i !== WORK_ITEM && i !== RUAI_PLATE) : []
  return list.length ? list : STARTER_ITEMS
}
const shardOf = (c: Connection) => parseInt(c.id, 10)
const canSee = (snap: { uid: string; aud: string }, uid: string) => snap.aud === 'all' || snap.uid === uid || (JSON.parse(snap.aud) as string[]).includes(uid)
const toSuper = (r: { id: number; name: string; text: string; tier: string; start_at: number; img?: string | null }): SuperChat => {
  const tier = SUPER_TIERS.find((t) => t.id === r.tier) ?? SUPER_TIERS[0]
  // Pictures stay out of the welcome once they have flown
  const img = r.img && r.start_at + tier.seconds * 1000 > Date.now() ? r.img : undefined
  return { id: r.id, name: r.name, text: r.text, tier: tier.id, startAt: r.start_at, seconds: tier.seconds, ...(img && { img }) }
}
const r2 = (n: number) => Math.round(n * 100) / 100
function cleanPos(p: unknown): Pos | null {
  if (!Array.isArray(p) || p.length !== 5 || !p.every((n) => Number.isFinite(n))) return null
  const [x, y, z, r, a] = p as Pos
  const up = z > TLANG.z0 + 1 ? y - hill(x, z) : y
  if ((!inWorld(x, z) && !byCliff(x, z, 0.3)) || up < -1 || up > 30) return null
  return [r2(x), r2(y), r2(z), r2(r), a >= 0 && a <= ANIM_MAX ? Math.floor(a) : 0]
}

/** Sends a player to a shard. Nobody outside can reach the hub's own socket, since every upgrade ends up here. */
/** YouTube's thumbnails for a video, newest live frame first. */
const STILLS = ['maxresdefault_live', 'hq720_live', 'hqdefault_live', 'maxresdefault', 'hq720', 'hqdefault']
/**
 * The newest frame YouTube publishes of a stream, from our own origin so the page may draw it into
 * photos. A browser never lets a page read pixels out of the YouTube player itself.
 */
async function still(url: URL): Promise<Response> {
  const id = url.searchParams.get('v') ?? ''
  if (!/^[\w-]{11}$/.test(id)) return new Response('Bad id', { status: 400 })
  // A fresh query every 10 seconds gets past YouTube's own cache of the live picture
  const fresh = Math.floor(Date.now() / 10_000)
  for (const name of STILLS) {
    const r = await fetch(`https://i.ytimg.com/vi/${id}/${name}.jpg?t=${fresh}`, { cf: { cacheTtl: 10, cacheEverything: true } }).catch(() => null)
    if (!r?.ok || !r.headers.get('content-type')?.startsWith('image/')) continue
    return new Response(r.body, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=10', 'access-control-allow-origin': '*', 'x-still': name } })
  }
  return new Response('No picture', { status: 404 })
}

/** Country, region and town from the visitor's address, which Cloudflare works out. The address itself is not kept. */
const placeOf = ({ cf }: Request) => [cf?.country, cf?.region, cf?.city].map((x) => encodeURIComponent(typeof x === 'string' ? x : '').replace(/,/g, '%2C')).join('/')

/** Your own name and avatar, for the homepage. Only for whoever holds the session. */
async function mine(request: Request, env: Env): Promise<Response> {
  const say = (v: string, status = 200) => new Response(v, { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1] ?? ''
  const who = isSession(token) ? await whoIs(env, token) : null
  if (who === 'down') return say('null', 503)
  if (!who?.verified) return say('null', 401)
  const hub = await getServerByName(env.Festival as never, ROOM) as unknown as DurableObjectStub<Festival>
  return say((await hub.profile(who.id)) ?? 'null')
}

/** A browser tab opened the page. Says nothing about who. */
async function pageOpened(request: Request, env: Env): Promise<Response> {
  const text = request.method === 'POST' && request.headers.get('origin') === new URL(request.url).origin ? await request.text() : ''
  if (text && text.length < 500 && !/bot|crawl|spider|preview/i.test(request.headers.get('user-agent') ?? '')) {
    const hub = await getServerByName(env.Festival as never, ROOM) as unknown as DurableObjectStub<Festival>
    let from: unknown = null
    try { from = JSON.parse(text) } catch { /* counted as nothing */ }
    if (from) await hub.pageOpened(from)
  }
  return new Response(null, { status: 204 })
}

/** The main sponsor's logo. Its address changes with every new logo, so browsers may keep it for good. */
async function sponsorLogo(url: URL, env: Env): Promise<Response> {
  const hub = await getServerByName(env.Festival as never, ROOM) as unknown as DurableObjectStub<Festival>
  const img = await hub.sponsorLogo(Number(url.searchParams.get('v')) || 0)
  const [, type, data] = img?.match(/^data:(image\/\w+);base64,(.+)$/) ?? []
  if (!data) return new Response('No picture', { status: 404 })
  return new Response(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), { headers: { 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } })
}

/** The weather in Mizoram, the same for everyone. */
async function weather(env: Env): Promise<Response> {
  const hub = await getServerByName(env.Festival as never, ROOM) as unknown as DurableObjectStub<Festival>
  const w = await hub.weather()
  return w ? new Response(w, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' } }) : new Response('No weather now', { status: 503, headers: { 'cache-control': 'no-store' } })
}

async function join(request: Request, env: Env): Promise<Response> {
  const hub = await getServerByName(env.Festival as never, ROOM) as unknown as DurableObjectStub<Festival>
  const shard = await hub.place()
  if (shard < 0) {
    const { 0: theirs, 1: ws } = new WebSocketPair()
    ws.accept()
    ws.send(JSON.stringify({ t: 'full' } satisfies ServerMsg))
    ws.close(4001, 'full')
    return new Response(null, { status: 101, webSocket: theirs })
  }
  const stub = env.Shard.get(env.Shard.idFromName(`shard-${shard}`), { locationHint: env.SHARD_REGION || undefined })
  const headers = new Headers(request.headers)
  headers.set('x-shard', String(shard))
  headers.set('x-geo', placeOf(request))
  return stub.fetch(new Request(request, { headers }))
}

export { Shard } from './shard.ts'
export { Studio } from './studio.ts'
export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)
    // Better Auth is big and only needed here, so the rest of the worker starts without it
    if (pathname.startsWith('/api/auth/')) return (await import('./auth.ts')).handleAuth(request, env)
    if (pathname.startsWith('/api/shop/')) return handleShop(request, env)
    if (pathname.startsWith('/api/pic/')) return shopPicture(request, env, ctx)
    if (pathname === '/api/razorpay') {
      const room = await getServerByName(env.Festival as never, ROOM) as unknown as DurableObjectStub
      return room.fetch(new Request(new URL(`/parties/festival/${ROOM}/razorpay`, request.url), request))
    }
    if (pathname.startsWith('/api/studio/')) return studioOf(env).fetch(request)
    if (pathname === '/api/me') return mine(request, env)
    if (pathname === '/api/open') return pageOpened(request, env)
    if (pathname === '/api/still') return still(new URL(request.url))
    if (pathname === '/api/sponsor') return sponsorLogo(new URL(request.url), env)
    if (pathname === '/api/weather') return weather(env)
    if (pathname === '/api/keep') {
      // Safari drops cookies written by scripts after a week. Sent back by the server, the one holding the coins lasts a year.
      const token = request.headers.get('cookie')?.match(/(?:^|; )wf_token=([0-9a-f]{32})(?:;|$)/)?.[1]
      const secure = request.url.startsWith('https:') ? '; Secure' : ''
      return new Response(null, { status: 204, headers: token ? { 'set-cookie': `wf_token=${token}; Max-Age=31536000; Path=/; SameSite=Lax${secure}` } : {} })
    }
    if (request.headers.get('upgrade')?.toLowerCase() === 'websocket') return pathname === `/parties/${PARTY}/${ROOM}` ? join(request, env) : new Response('Not found', { status: 404 })
    if (pathname === '/api/telegram') {
      const room = await getServerByName(env.Festival as never, ROOM) as unknown as DurableObjectStub
      return room.fetch(new Request(new URL(`/parties/${PARTY}/${ROOM}/telegram`, request.url), request))
    }
    // The admin API and the webhook. Shards are not for anyone to call.
    if (pathname !== `/parties/${PARTY}/${ROOM}` && pathname !== `/parties/${PARTY}/${ROOM}/razorpay` && pathname !== `/parties/${PARTY}/${ROOM}/telegram`) return new Response('Not found', { status: 404 })
    return (await routePartykitRequest(request, env as never)) ?? new Response('Not found', { status: 404 })
  },
} satisfies ExportedHandler<Env>
