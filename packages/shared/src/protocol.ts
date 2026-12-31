import type { AppId, CameFrom, Wellbeing } from './visits.ts'
import type { AvatarLook } from './avatar.ts'
import type { Entry } from './crowd.ts'
import type { FestiveId, PackId, ShopMode, TopUp } from './coins.ts'
import type { GameId, TierId } from './constants.ts'
import type { LegendId, SpellId } from './legends.ts'
import type { FlowerItem } from './flowers.ts'
import type { ItemId, StockItem } from './items.ts'
import type { RuaiPhase } from './ruai.ts'
import type { MyThleng, ThlengGift, ThlengState } from './thleng.ts'
import type { StallInfo } from './stalls.ts'
import type { Show, Stage } from './stage.ts'
import type { War } from './war.ts'
import type { BizClientMsg, BizMsg, BizState } from './biz.ts'
import type { CarnivalGame } from './park.ts'
import type { PetId } from './pets.ts'
import type { BoothFrame, BoothPod, BoothPrint } from './booth.ts'
import type { MusicState } from './music.ts'
import type { Dish, JobKind, JobOffer, JobPoint, MyJob, RiderCard, RideTo, ToRate } from './jobs.ts'
import type { InvCrew, InvShip } from './invaders.ts'
import type { DmChat, DmClientMsg, DmServerMsg } from './dm.ts'
import type { FeedClientMsg, FeedServerMsg } from './feed.ts'
import type { PileThing } from './pile.ts'
import type { SkyPick } from './sky.ts'
import type { FloorTurn } from './floor.ts'
import type { Fetch } from './clover.ts'
import type { Speaker, SpeakerDo, SpeakerMsg, SpeakerRoom } from './speaker.ts'
import type { Pull, Caught, FishId } from './fishing.ts'
import type { Stood } from './stand.ts'
import type { Craft, CraftDo, CraftMsg } from './crafts.ts'
import type { Dive, DiveKit } from './dive.ts'
import type { Cup } from './zupui.ts'
import type { CoffeeGear, Method } from './coffee.ts'
import type { Camp, Gear, GearKind, Sleepers, TentThing } from './camp.ts'

/** Sent with every position. Emotes travel as an animation, so late joiners see them too. */
export const Anim = { idle: 0, walk: 1, jump: 2, wave: 3, dance: 4, cheer: 5, sit: 6, ride: 7, sip: 8, pullup: 9, lift: 10, swing: 11, seat: 12, slide: 13, run: 14, pushup: 15,
  /** Dance emotes, then the moves for dancing with a partner. `duet` is the slow sway two partners do together. */
  shuffle: 16, robot: 17, disco: 18, bounce: 19, twirl: 20, dip: 21, duet: 22, salsa: 23,
  /** Using a held item: strum the guitar on its strap, hug the teddy, hold a gift out. */
  strum: 24, hug: 25, offer: 26,
  /** Selfie poses with the free hand: a big heart held up, a finger heart, a Korean V by the cheek, a hand in the hair. */
  heart: 27, fingerHeart: 28, kpeace: 29, hairTouch: 30,
  /** The OTB boy band's dance, from motion capture. Their stage show, and an emote you can buy. */
  otb: 31,
  /** More emotes from the store. Codes go up to 63. */
  floss: 32, pony: 33, airGuitar: 34,
  /** Two people holding hands turn to each other for a kiss in a selfie, eyes closed. Both must agree. */
  kiss: 35,
  /** Kneeling with the hands together, begging forgiveness ("Ka tih palh", "Min ngaidam rawh"). */
  sorry: 36,
  /** Lalruanga's, see legends.ts: flying, his three emotes (floating cross-legged, conjuring, blowing the horn) and casting a spell. */
  fly: 37, float: 38, conjure: 39, horn: 40, cast: 41,
  /** The other legends' powers: bowing to a chief, cowering from a roar, the roar, the chief's or the pasaltha's call, and hanging in the air under Lalruanga's spell. */
  bow: 42, cower: 43, roar: 44, call: 45, lifted: 46,
  /** The dance floor's own moves, see floor.ts. */
  cheraw: 47, running: 48, moonwalk: 49, twist: 50, armWave: 51, vogue: 52, bodyRoll: 53, kicks: 54, headspin: 55, dab: 56,
  /** Flat on the back in a tent, see camp.ts, and out in the open, looking at the sky. `doze` is really asleep in a tent. */
  sleep: 57, lie: 58, doze: 60,
  /** Lying as in `lie`, with one arm up at a star. */
  point: 59,
  /** At the river: swimming in a life jacket, paddling or rowing, and holding a rod out over the water. The last codes there are. */
  swim: 61, paddle: 62, fish: 63 } as const
export type AnimCode = (typeof Anim)[keyof typeof Anim]

/** Last code a client may send; keep in step with Anim. */
export const ANIM_MAX = Anim.fish
/** In a tent, awake or asleep. */
export const IN_TENT: ReadonlySet<number> = new Set([Anim.sleep, Anim.doze])
/** Flat on the back. */
export const LYING: ReadonlySet<number> = new Set([...IN_TENT, Anim.lie, Anim.point])
/** Sitting or lying: a kiss goes on top of these, and does not change them. */
export const RESTING: ReadonlySet<number> = new Set([Anim.sit, Anim.seat, Anim.swing, ...LYING])
/** Both hands are on a bar or on the ground. */
export const WORKOUT: ReadonlySet<number> = new Set([Anim.pullup, Anim.lift, Anim.pushup])
/** The longest a kiss or a hug lasts. Either of the two can end it sooner. */
export const KISS_MS = 30_000
/** Emotes that keep going until you walk. */
/** The selfie pose buttons, in order. */
export const POSES: readonly { code: number; name: string }[] = [
  { code: Anim.heart, name: 'Heart' }, { code: Anim.fingerHeart, name: 'Finger heart' }, { code: Anim.kpeace, name: 'Korean V' }, { code: Anim.hairTouch, name: 'Hair touch' },
]
export const DANCES: readonly number[] = [Anim.dance, Anim.shuffle, Anim.robot, Anim.disco, Anim.bounce, Anim.salsa, Anim.duet, Anim.otb, Anim.floss, Anim.pony, Anim.airGuitar,
  Anim.cheraw, Anim.running, Anim.moonwalk, Anim.twist, Anim.armWave, Anim.vogue, Anim.bodyRoll, Anim.kicks, Anim.headspin, Anim.dab]

/** What the avatar does with its phone, as one number: a hand position (0 to 3) plus 4 while the flash is on, plus 8 while their kite is up, plus how much of its string is out times `reel`, plus which of their kites it is times `kiteNo`, see kite.ts, plus their selfie pose (its place in POSES, from 1) times `pose`. */
export const PhoneBit = { away: 0, look: 1, shoot: 2, selfie: 3, light: 4, kite: 8, reel: 16, kiteNo: 128, pose: 4096 } as const
/** The pose they strike for a selfie, as its code in Anim, or 0. It goes on top of what the body does, so it also works walking, sitting, lying down and on rides. */
export const poseOf = (phone: number): number => POSES[(Math.floor(phone / PhoneBit.pose) % (POSES.length + 1)) - 1]?.code ?? 0
/** The part of the phone's number that says so. */
export const poseBits = (code: number | null) => (POSES.findIndex((p) => p.code === code) + 1) * PhoneBit.pose

/** x, y, z, heading, animation */
export type Pos = [number, number, number, number, number]
/** `n` is the player's number while they are here. Positions and throws use it in place of the id. */
export interface PlayerInfo { n: number; id: string; name: string; look: AvatarLook; hold: ItemId | null; phone: number
  /** The same on every visit, so a contact can be found again. Not the wallet: it cannot be looked up. */
  tag: string
  /** Out with them, at most PET_MAX. */
  pets: PetId[]
  /** Set when they are signed in with an ID, so their name tag gets the star. */
  hasId: boolean
  /** Their status line, shown under the name tag. */
  status: string
  /** What others can see on their gun, see KIT. */
  kit?: number
  /** What is left on their Krismas Ruai plate, see RUAI_MENU. 0 without one. */
  plate?: number
}
/** The avatar a stall owner keeps, shown in their tent. */
export interface StallOwner { name: string; look: AvatarLook }
/** Someone saved to your phone. `name` is how they were called when saved, kept up to date while they are here. */
export interface Contact { tag: string; name: string; ts: number }
/** A whole look, kept with the account under a name. */
export interface Outfit { slot: number; name: string; look: AvatarLook }
/** Most outfits one account keeps. */
export const OUTFIT_SLOTS = 8
export const CONTACTS_MAX = 200
/** A thrown snowball, or a gel ball and the blaster it came from. */
export interface Shot { n: number; p: [number, number, number]; v: [number, number, number]; gel: ItemId | null }
/** `ride` is a passenger on the back of a rider's scooter. Only the server makes those, see jobs.ts. */
export type LinkKind = 'carry' | 'hands' | 'dance' | 'ride'
/** What one player can ask another for. */
export const LINK_KINDS: readonly LinkKind[] = ['carry', 'hands', 'dance']
/** The follower's position is derived from the leader's on every client. */
export interface Link { kind: LinkKind; leader: string; follower: string; /** Hand in hand: who of the two rests their head on the other. */ lean?: string }
/** A kiss or a hug: both have to agree, and moving ends it. */
export type Close = 'kiss' | 'hug'

export interface Wish { id: number; name: string; text: string; color: string }
export interface Score { name: string; score: number }
/** The winner of one hour of the Block Blast challenge. `hour` is BLAST.hourOf the time it was played. */
/** A firework lying around to pick up. `y` is the ground it lies on; missing on the flat fest ground. */
export interface FireworkSpot { id: number; x: number; z: number; y?: number; item?: StockItem }
export interface BlastWinner { hour: number; name: string; score: number; streak: number }
/** One line of the Gel Blaster War top scorers: splats, matches won and MVPs, all time. */
export interface WarTop { name: string; splats: number; wins: number; mvps: number }
export type Scores = Record<GameId, Score[]>
export interface SnapMeta { id: number; from: string; caption: string; everyone: boolean; ts: number
  /** Hearts on it, and whether one is yours. Missing from older servers. */
  likes?: number
  liked?: boolean
  /** Sent to you directly, and you have had your one look at it. */
  opened?: boolean
  /** Only on your own snaps: how many people opened it, and who it went to. */
  mine?: { views: number; to: string; replies: SnapReply[] }
}
/** A photo on the photobooth wall. The picture itself is fetched with wallGet. */
export interface WallPhoto { id: number; name: string; ts: number }
/** An answer to a snap, seen only by the person who posted it. `pid` is who wrote it, while they are here. */
export interface SnapReply { id: number; from: string; text: string; ts: number; pid?: string }
export interface SuperChat { id: number; name: string; text: string; tier: TierId; startAt: number; seconds: number
  /** A small JPEG data URL, on the picture and voice tiers. Left out once it has flown. */
  img?: string
}

/** When flowers wilt, for each kind that somebody has. */
export type Wilts = Partial<Record<FlowerItem, number[]>>

/** A drone's camera: x, y, z, which way it looks (radians, a positive pitch is down), and 1 while it records. */
export type DroneAt = [x: number, y: number, z: number, yaw: number, pitch: number, rec: 0 | 1]

/** Most players the player list shows with their coins. */
export const RICH_MAX = 200
/** Goes up when older pages can no longer talk to the server. They reload. */
export const PROTOCOL = 45

/** What a server announcement is about, so chat and the banner can colour it. */
export type AnnounceKind = 'fest' | 'game' | 'charity' | 'invite' | 'ride' | 'admin' | 'music'
/** Places the stage cam cuts to while an announcement about them is up. */
export type CamSpot = 'zip' | 'coaster' | 'ferris' | 'carnival' | 'carousel' | 'charity' | 'photobooth'
export type CoinKind = 'buy' | 'super' | 'superBack' | 'refund' | 'admin' | 'join' | 'signup' | 'daily' | 'record' | 'blast' | 'item' | 'war' | 'spin' | 'stall' | 'stallBack' | 'ad' | 'adBack' | 'decor' | 'social' | 'charity' | 'music' | 'api' | 'job' | 'jobBack' | 'fare' | 'late' | 'tip' | 'tipPay' | 'cheer' | 'cheerPay' | 'festive' | 'thleng' | 'fish'
/** `claim` in the welcome is this wallet's private name. A sign-up carries it, so the email can be opened on another device. */
export interface Account { id: string; email: string }
export interface FestiveCard { id: FestiveId; year: number }
export interface PayTo { id: string; payee: string; phone: string }

/** Positions and throws are not in here: they are binary, see crowd.ts. */
/** A message an admin pinned at the top of everyone's chat. `name` is who wrote it, when it was a chat line. */
export interface Pinned { text: string; name: string; ts: number }

/**
 * Boarding together while holding hands. `pad`/`spot` are the coaster car or ferris pad and the half
 * the first one took; `cabin` is the ferris cabin and `horse` the carousel horse; `at` is the server
 * time they boarded, so both rides end together. For a bench, `pad` is which one.
 */
export interface RideWith { ride: 'ferris' | 'coaster' | 'carousel' | 'bench'; pad: number; spot: number; cabin?: number; horse?: number; at: number }

export type ClientMsg =
  /** `auth` is the access token of a signed-in player. `known` is the account this browser already took its avatar from. */
  | { t: 'hello'; v: number; token: string; name: string; look: AvatarLook; p: Pos; items?: ItemId[]; auth?: string; known?: string; /** The account whose saved name and avatar the homepage showed, so what was changed there counts. */ shown?: string; /** For the visit numbers, see visits.ts. */ from?: CameFrom; /** This page, the same each time it connects, and pages of this browser that are closed. Whoever they still have here goes. */ page?: string; gone?: string[]; /** Local dev servers only: the moment this screen thinks it is (`?now=` in the link), so a dev server can follow it and try the New Year hour before it comes. */ now?: number }
  /** What is in the bag, so it is there on another device too. */
  | { t: 'bag'; items: ItemId[] }
  | { t: 'daily' }
  /** The coins that came with today's card, see festiveOn. */
  | { t: 'festive' }
  /** Dawhthlak Zan: puts your plate on the table, or takes it back with the gift on it. */
  | { t: 'thleng'; do: 'place' | 'open' }
  /** Krismas Ruai: fill a plate at a counter, `plate` as in RUAI_MENU, or eat the next thing on it. */
  | { t: 'ruai'; do: 'take'; plate: number }
  | { t: 'ruai'; do: 'eat' }
  /** A toy, or a piece to wear as slot.piece. */
  | { t: 'unlock'; item: string }
  /** Digging in the secondhand pile, and buying something found in it for the price the server set. See pile.ts. */
  | { t: 'pile' }
  | { t: 'pileBuy'; item: string }
  /** Stepping onto the dance floor and off it, and giving coins to somebody who dances there. See floor.ts. */
  | { t: 'floor'; on: boolean }
  | { t: 'floorGive'; to: string; coins: number }
  /** Camping on the hill, see camp.ts: set the tent up where one stands and looks, or take it down again. */
  | { t: 'pitch'; size: Sleepers; x: number; z: number; ry: number }
  | { t: 'camp'; id: number; do: 'pack' | 'light' | 'out' | 'stack' | 'unstack' | 'cook' | 'serve' | 'shut' | 'open' | 'brew' | 'kettleOff'; /** With `cook`: which fish out of your bucket, instead of a chicken. */ fish?: number }
  /** A sleeping bag or a decoration out of your bag into your tent, or back. */
  | { t: 'campDeco'; id: number; item: TentThing; on: boolean }
  /** Your tent somewhere else, with its fire, firewood and all that is cooking. */
  | { t: 'campMove'; x: number; z: number; ry: number }
  /** Tea out of the kettle at a fire, into your mug or a disposable cup. */
  | { t: 'pour'; id: number; into: 'mug' | 'paperCup' }
  /** Ask to come into somebody's tent, the owner's answer to that, and the owner taking a yes back. */
  | { t: 'tentAsk'; id: number }
  | { t: 'tentLet'; from: string; ok: boolean }
  | { t: 'tentOut'; id: number; tag: string }
  /** Set a camping chair or a lantern down on the hill, and take it back. */
  | { t: 'gear'; kind: GearKind; x: number; z: number; ry: number }
  | { t: 'gearUp'; id: number }
  | { t: 'gearMove'; id: number; x: number; z: number; ry: number }
  /** A pot of Zupui: ask to drink from it, the owner's answer to that, and the owner taking a yes back. See zupui.ts. */
  | { t: 'potAsk'; id: number }
  | { t: 'potLet'; id: number; from: string; ok: boolean }
  | { t: 'potOut'; id: number; tag: string }
  /** Fill a mug or a cup from it, and fill the pot up again for coins. */
  | { t: 'potPour'; id: number; into: Cup }
  | { t: 'potFill'; id: number }
  /** At your coffee table, see coffee.ts: gear onto it or back into the bag, a new coffee, its next step, let go at `at`, or pouring it away. */
  | { t: 'coffeeSet'; id: number; item: CoffeeGear; on: boolean }
  | { t: 'coffee'; id: number; do: 'start'; how: Method }
  | { t: 'coffee'; id: number; do: 'step'; step: number; at: number }
  | { t: 'coffee'; id: number; do: 'toss' }
  /** A mug or a cup of it, for anybody. */
  | { t: 'coffeePour'; id: number; into: Cup }
  /** Feed so many sticks to a fire. */
  | { t: 'feed'; id: number; n: number }
  /** Pick up the twigs at this place in STICKS. */
  | { t: 'twig'; i: number }
  /** A shelter of your own, see shelter.ts: cut what grows at this place in GROWS, mark out where it goes, and add what you carry to anybody's. */
  | { t: 'cut'; i: number }
  | { t: 'shelter'; x: number; z: number; ry: number }
  | { t: 'build'; id: number }
  | { t: 'topup'; pack: PackId }
  | { t: 'look'; name: string; look: AvatarLook }
  /** A short status line shown under the name tag. */
  | { t: 'status'; text: string }
  /** Whether you may be in the daily moments that are filmed, see moments.ts. */
  | { t: 'moments'; on: boolean }
  /** Still here, though the avatar stands still: flying the drone. */
  | { t: 'here' }
  | { t: 'hold'; item: ItemId | null; phone: number }
  | { t: 'give'; to: string; item: ItemId }
  /** Hand over something owned for good: a bought or won toy, piece or pet, by its key in `owned`. */
  /** `wrap` hides what it is until they open it. With `buy` it is a new skin for them, paid with your coins once they accept. */
  | { t: 'gift'; to: string; key: string; wrap?: boolean; buy?: boolean }
  | { t: 'takeGift'; from: string; ok: boolean }
  /** Answer to an offer. `has` means it was turned down only because they own one. */
  | { t: 'take'; from: string; ok: boolean; has?: boolean }
  /** To the global chat. With a big crowd it may only reach people nearby. Private chats are in dm.ts. */
  | { t: 'chat'; text: string }
  /** Writing something for the global chat, said again now and then while they do. Off when they stop without sending. */
  | { t: 'typing'; on: boolean }
  /** Where your drone is, now and then while it flies, and null once it has landed. */
  | { t: 'drone'; p: DroneAt | null }
  | DmClientMsg
  | FeedClientMsg
  | { t: 'contact'; tag: string; on: boolean }
  | { t: 'outfit'; slot: number; name: string; look: AvatarLook }
  | { t: 'unoutfit'; slot: number }
  | { t: 'pets'; pets: PetId[] }
  | { t: 'spin' }
  /** Starting a carnival game, then how it went. A win is worth a prize. */
  | { t: 'carnival'; game: CarnivalGame }
  | { t: 'carnivalWin'; game: CarnivalGame }
  | { t: 'ask'; kind: LinkKind; to: string }
  /** Ask the person whose hand you hold for a kiss or a hug, and answer such a request. */
  | { t: 'kiss'; to: string; how: Close }
  /** You just boarded a ride: the person whose hand you hold boards beside you. See RideWith. */
  | ({ t: 'rideWith'; to: string } & RideWith)
  /** The photobooth pod: step in or out, start the shoot, pick the print and frame for everyone inside. */
  | { t: 'pod'; do: 'enter' | 'leave' | 'start' }
  | { t: 'podSet'; print: BoothPrint; frame: BoothFrame }
  /** Ask someone into the pod, and say yes to such an ask. */
  | { t: 'podInvite'; to: string }
  | { t: 'podJoin'; from: string }
  | { t: 'kissAnswer'; from: string; ok: boolean }
  /** Enough kissing or hugging, for both. */
  | { t: 'kissEnd' }
  /** Rest your head on the one whose hand you hold, or nobody rests on anybody any more. */
  | { t: 'lean'; on: boolean }
  /** A stick thrown for Clover, see clover.ts, and enough of it for now. */
  /** Fishing at the river, see fishing.ts: throw the line out, pull it in, and let a fish out of the bucket go. */
  | { t: 'cast'; x: number; z: number }
  | { t: 'reel'; /** How long after the bite the needle was stopped, in ms. */ at?: number }
  | { t: 'castOff' }
  /** The line that is out goes on by itself from a rod that stands, see stand.ts, or that rod is taken up again. */
  | { t: 'rodStand'; on: boolean }
  /** One sweep with the net scoop, there. */
  | { t: 'scoop'; x: number; z: number }
  | { t: 'fishFree'; id: number }
  /** Sells these to the Store. */
  | { t: 'fishSell'; ids: number[] }
  /** Go under water with this, or say that you are up again. See dive.ts. */
  | { t: 'dive'; kit: DiveKit | null }
  /** Kayaks and boats, see crafts.ts. */
  | ({ t: 'craft' } & CraftDo)
  | ({ t: 'fetch' } & Pick<Fetch, 'from' | 'to' | 'dog'>)
  | { t: 'fetchEnd' }
  | { t: 'answer'; from: string; ok: boolean }
  | { t: 'unlink' }
  /** Sit on a side of a pod, or leave the pods or the match. See POD_SIZES and war.ts. */
  | { t: 'war'; on: boolean; pod?: number; side?: number }
  /** The map I want for the next match. */
  | { t: 'warVote'; map: number }
  /** The host starts the countdown's last few seconds now. */
  | { t: 'warGo' }
  /** On a pod that is counting down: more time, for others to join. */
  | { t: 'warWait' }
  /** From a pod: ask someone to come and play. */
  | { t: 'warInvite'; to: string }
  /** My gel landed on this player in a match. */
  | { t: 'warHit'; to: string }
  /** A melee swing; `to` is a foe it reached in a match. */
  | { t: 'swing'; to?: string }
  /** Laser and suppressor on the primary gun, see KIT. */
  | { t: 'kit'; kit: number }
  /** Light one firework from your stock: where it leaves and how fast. */
  | { t: 'firework'; p: [number, number, number]; v: [number, number, number] }
  | { t: 'buyStock'; item: StockItem }
  /** Eat or drink one Thingpui Dawr food from your stock. */
  | { t: 'eat'; item: StockItem }
  /** Lalruanga turns the player `to` into something for a moment, or makes the ground bloom at `p`. See SPELL. */
  | { t: 'spell'; as: SpellId; to?: string; p?: [number, number, number] }
  /** The power of the legend skin you wear, see POWERS. */
  | { t: 'power' }
  /** Wake up a player who passed out from rice beer. */
  | { t: 'revive'; id: string }
  /** Set a fountain or a bomb down where you stand. */
  | { t: 'plant'; item: StockItem; p: [number, number, number] }
  /** Reloading, so others see the gun come down. */
  | { t: 'reload'; ms: number }
  | { t: 'pickFirework'; id: number }
  | { t: 'wish'; text: string; color: string }
  | { t: 'gameStart'; game: GameId }
  /** Frost Invaders with others, see invaders.ts: open a crew, ask someone in, say yes to that, leave, or (the host) start. */
  | { t: 'invNew' }
  | { t: 'invAsk'; to: string }
  | { t: 'invJoin'; from: string }
  | { t: 'invLeave' }
  | { t: 'invGo' }
  /** Ten times a second in a crew's run: the wave I am in, my ship, and what I hit since the last one as [invader, damage]. */
  | { t: 'inv'; w: number; x: number; y: number; p: number; l: number; s: number; h?: [number, number][] }
  | { t: 'score'; game: GameId; score: number; final?: boolean }
  | { t: 'snap'; img: string; caption: string; to: 'all' | string[] }
  | { t: 'snapGet'; id: number }
  /** Take down your own snap, for everyone. */
  | { t: 'unsnap'; id: number }
  /** Heart someone's snap, or take the heart back. */
  | { t: 'snapLike'; id: number; on: boolean }
  /** My own screen time and what I did, for Settings, Wellbeing. */
  | { t: 'wellbeing' }
  /** The app I have open on my phone now, or none. */
  | { t: 'app'; app: AppId | null }
  /** Who opened and who hearted your own snap. */
  | { t: 'snapWho'; id: number }
  /** Hang a booth photo on the photobooth wall, and fetch one that is up there. */
  | { t: 'hang'; img: string }
  | { t: 'wallGet'; id: number }
  | { t: 'snapReply'; id: number; text: string }
  | { t: 'super'; text: string; tier: TierId; img?: string }
  /** Pay for a YouTube video on the main screen: a link or a bare id. */
  | { t: 'music'; url: string }
  /** Your Bluetooth speaker or projector, or one you were invited to. */
  | ({ t: 'speaker' } & SpeakerDo)
  /** Admins only: pin a line at the top of everyone's chat, or null to take it down. */
  | { t: 'pin'; text: string | null; name?: string }
  /** Sign up as a rider at Hnaruak, or stop. Then whether requests may come in now. */
  | { t: 'jobSign'; on: boolean }
  | { t: 'jobDuty'; on: boolean }
  /** Order food to where you are, or a ride from there. */
  | { t: 'jobAsk'; kind: JobKind; dishes?: Dish[]; to?: RideTo }
  /** Take an open request. The first rider gets it. */
  | { t: 'jobTake'; id: number }
  /** Call off the job you are in, as either side. */
  | { t: 'jobOff' }
  /** Stars for the rider after a trip, once, with a tip from JOBS.tips or 0. */
  | { t: 'jobRate'; id: number; stars: number; tip: number }
  | BizClientMsg
  | { t: 'buy'; pack: PackId }
  | { t: 'paid'; order: string; payment: string; sig: string }

export type ServerMsg =
  | { t: 'welcome'; id: string; now: number; kiteNo?: number; /** What is on the river, who waits for a boat, whose floats are out, and the fish in your buckets. */ crafts?: Craft[]; boatLine?: string[]; lines?: { id: string; at: [x: number, z: number] }[]; /** Rods that stand, by whose they are. */ stood?: Record<string, Stood>; bucket?: Caught[]; /** When the Store buys fish from you again. */ sellAt?: number; /** Who is under water, and the seconds left in the gas tank you opened. */ dives?: Record<string, Dive>; tank?: number; /** The game of fetch going on. */ fetch?: Fetch | null; players: Entry[]; links: Link[]; wishes: Wish[]; scores: Scores; warTop: WarTop[]; blastWinners: BlastWinner[]; stock?: Partial<Record<StockItem, number>>; /** When each of your flowers wilts, soonest first. */ wilts?: Wilts; fireworkSpots?: FireworkSpot[]; snaps: SnapMeta[]; supers: SuperChat[]; stalls: StallInfo[]; stream: string | null; stage: Stage | null; otbPaused?: boolean; /** Ramhlun North is closed to everything on wheels. */ noVehicles?: boolean; /** Weather an admin picked. */ skyPick?: SkyPick | null; floor: FloorTurn[]; /** The tent and the mat they were asleep on when they left. */ nap?: { id: number; bed: number }; camps?: Camp[]; gear?: Gear[]; /** Places in STICKS where nothing lies right now. */ bare?: number[]; /** Places in GROWS that were cut. */ cut?: number[]; coins: number; wallet: string; shop: ShopMode
      account: Account | null; claim: string; items: ItemId[]; owned: string[]; daily: boolean; /** Today's card, until its coins are taken. */ festive?: FestiveCard | null; /** Dawhthlak Zan. */ thleng?: ThlengState; myThleng?: MyThleng; /** Krismas Ruai. */ ruai?: RuaiPhase; topups: TopUp[]; payTo: PayTo | null; war: War
      contacts: Contact[]; outfits: Outfit[]; pets: PetId[]; spinAt: number; wall?: WallPhoto[]; pod?: BoothPod | null; biz?: Partial<BizState>; stallOwners?: Record<number, StallOwner>; music?: MusicState; /** Every planted speaker, and the queues of those you own or were invited to. */ speakers?: Speaker[]; speakerRooms?: SpeakerRoom[]; shows?: Show[]; pin?: Pinned | null; rider?: RiderCard; riders?: number; job?: MyJob | null; jobs?: JobOffer[]; rate?: ToRate | null; dms?: DmChat[]; /** Notifications from the feed you have not seen. */ feedNews?: number; /** You asked to stay out of the daily moments. */ noMoments?: boolean }
  /** v is set when the real reason is a page and server from different updates. */
  | { t: 'full'; v?: number }
  /** The pinned chat message changed, or null when an admin took it down. */
  | { t: 'pin'; pin: Pinned | null }
  /** For admins in the game: something waits for them. Counts are what is still open. */
  | { t: 'adminAlert'; text?: string; topups: number; stalls: number; charity?: number }
  /** Everything that happened for everyone since the last one. */
  | { t: 'b'; m: ServerMsg[] }
  | { t: 'join'; p: Entry }
  /** `look` is packed, see packLook. */
  | { t: 'look'; id: string; name: string; look: string }
  | { t: 'status'; id: string; status: string }
  | { t: 'leave'; id: string }
  | { t: 'hold'; id: string; item: ItemId | null; phone: number }
  /** What is on somebody's Krismas Ruai plate now, and the feast itself starting, opening or ending. */
  | { t: 'plate'; id: string; plate: number }
  | { t: 'ruai'; phase: RuaiPhase }
  | { t: 'offer'; from: string; item: ItemId }
  | { t: 'gave'; to: string; item: ItemId }
  /** Someone wants to give you something they own, see ClientMsg gift. */
  | { t: 'gift'; from: string; key: string; wrap?: boolean; buy?: boolean }
  /** A wrapped gift you accepted is yours now: time to open it. */
  | { t: 'unwrap'; from: string; key: string }
  /** Your gift went through. `paid` is what a skin bought for them cost you. */
  | { t: 'gifted'; to: string; key: string; paid?: number }
  | { t: 'chat'; id: string; name: string; text: string; near?: boolean }
  /** Only to people close enough to see the dots over their head. */
  | { t: 'typing'; id: string; on: boolean }
  /** Somebody's drone close by. */
  | { t: 'drone'; id: string; p: DroneAt | null }
  | DmServerMsg
  | FeedServerMsg
  | { t: 'contacts'; contacts: Contact[] }
  | { t: 'moments'; on: boolean }
  | { t: 'outfits'; outfits: Outfit[] }
  | { t: 'pets'; id: string; pets: PetId[] }
  /** Where the wheel stopped, and when it can be spun again. `item` or `pet` is set when that was the prize. */
  | { t: 'spun'; prize: number; coins?: number; item?: ItemId; pet?: PetId; piece?: string; next: number }
  | { t: 'prize'; game: CarnivalGame; item?: ItemId; pet?: PetId }
  | { t: 'ask'; from: string; kind: LinkKind }
  | { t: 'kissAsk'; from: string; how: Close }
  /** The photobooth pod as it is now, to everyone. Null when it is empty. */
  | { t: 'pod'; pod: BoothPod | null }
  /** To its members: your Frost Invaders crew. Sent when someone comes or goes and for every wave. Null when you are out of it. */
  | { t: 'invCrew'; crew: InvCrew | null }
  | { t: 'invAsk'; from: string }
  /** The crew's ships, and invaders whose health changed as [invader, left]. `all` is everyone's health, now and then. `now` is the server's clock. */
  | { t: 'inv'; now: number; w: number; ships: InvShip[]; hp?: [number, number][]; all?: number[] }
  | { t: 'podInvite'; from: string }
  /** Sent to both: they kiss or hug now. */
  | { t: 'kiss'; with: string; how: Close }
  /** Sent to everyone: these two kiss or hug now, whatever they sit, lie or ride on. */
  | { t: 'kissing'; a: string; b: string; how: Close; /** It is over, before its time. */ end?: true }
  /** `lean` of these two rests their head on the other, or nobody does. */
  | { t: 'lean'; leader: string; follower: string; lean?: string }
  /** The person whose hand you hold boarded a ride: board beside them. */
  | ({ t: 'rideWith'; from: string } & RideWith)
  | { t: 'link'; link: Link }
  | { t: 'unlink'; follower: string }
  | { t: 'wish'; wish: Wish }
  | { t: 'unwish'; id: number }
  | { t: 'scores'; game: GameId; top: Score[] }
  | { t: 'warTop'; top: WarTop[] }
  | { t: 'blastWinners'; winners: BlastWinner[] }
  | { t: 'snap'; snap: SnapMeta }
  | { t: 'unsnap'; id: number }
  | { t: 'snapViews'; id: number; views: number }
  | { t: 'snapLikes'; id: number; likes: number; liked?: boolean; /** To the owner: who just liked it. */ by?: string }
  | { t: 'wellbeing'; well: Wellbeing }
  /** Newest first. Hearted ones are in both lists. */
  | { t: 'snapWho'; id: number; views: string[]; likes: string[] }
  | { t: 'wall'; items: WallPhoto[] }
  | { t: 'wallImg'; id: number; img: string | null }
  /** Someone answered your snap. */
  | { t: 'snapReply'; id: number; reply: SnapReply }
  | { t: 'snapImg'; id: number; img: string | null }
  | { t: 'super'; sc: SuperChat }
  | { t: 'unsuper'; id: number }
  /** New balance. `added` is set when a purchase lands, `payment` is its Razorpay id. */
  | { t: 'coins'; coins: number; added?: number; payment?: string; why?: CoinKind }
  | { t: 'owned'; items: string[] }
  /** A card with coins is waiting, for players who are here when the day begins. Null when there is none, or it was opened already. */
  | { t: 'festive'; card: FestiveCard | null }
  /** The tables of Dawhthlak Zan changed, or your own plate did. `gift` is set once, as you open it. */
  | { t: 'thleng'; state: ThlengState }
  | { t: 'myThleng'; mine: MyThleng; gift?: ThlengGift }
  | { t: 'topups'; topups: TopUp[]; daily: boolean }
  | { t: 'order'; order: string; key: string; paise: number; coins: number }
  | { t: 'buyFailed' }
  /** A video an admin picked, or null to go back to the channel. */
  | { t: 'stream'; id: string | null }
  | { t: 'otb'; paused: boolean }
  /** The No Vehicle Zone in Ramhlun North was turned on or off. */
  | { t: 'noVehicles'; on: boolean }
  /** Weather an admin put over the fest, or null when the real one is back. */
  | { t: 'skyPick'; pick: SkyPick | null }
  /** What is in your secondhand pile, the top one first, when it was made, and when there is a fresh one. */
  | { t: 'pile'; things: PileThing[]; at: number; next: number }
  /** Everybody whose turn it is on the dance floor. */
  | { t: 'floor'; on: FloorTurn[] }
  /** Your turn is over, or cannot begin yet. `got` coins were given in it, and from `again` on you can go back. */
  /** Somebody's float is on the water, something pulls at it, or it is gone. */
  | { t: 'line'; id: string; at: [x: number, z: number] | null; bite?: true; /** How the needle moves for whoever has to stop it. */ pull?: Pull }
  /** Somebody landed a fish. `kept` is false without room in a bucket. `lost` is only told to the one it got away from. */
  | { t: 'landed'; id: string; fish: FishId; kg: number; kept: boolean; best?: true; /** By a rod that stands. */ alone?: true }
  | { t: 'stood'; id: string; s: Stood | null }
  /** Somebody went under water, or their dive is over. `tank` is only told to the diver: the seconds left in the tank they opened. */
  | { t: 'dive'; id: string; dive: Dive | null; tank?: number }
  /** Somebody dips their net scoop in. `got` is what is in it when it comes up again. */
  | { t: 'scooped'; id: string; at: [number, number]; got: { fish: FishId; kg: number; kept: boolean; best?: true } | null }
  | { t: 'lost'; why: 'early' | 'late' | 'slip' }
  /** `paid` is what the Store has paid you for fish on that day in India. */
  | { t: 'bucket'; fish: Caught[]; sellAt?: number }
  | CraftMsg
  /** A camp is new or has changed, or is gone. */
  | { t: 'camp'; camp: Camp }
  | { t: 'campGone'; id: number }
  /** Somebody asks to come into your tent. `tentIn` is the answer, or later a no to somebody who lies there without a yes. */
  | { t: 'tentAsk'; from: string }
  | { t: 'tentIn'; id: number; ok: boolean }
  /** A chair or a lantern stands on the hill, or is gone. */
  /** Somebody asks to drink from your pot, and the owner's answer to you. */
  | { t: 'potAsk'; from: string; id: number }
  | { t: 'potIn'; id: number; ok: boolean }
  | { t: 'gear'; gear: Gear }
  | { t: 'gearGone'; ids: number[] }
  /** Twigs were picked up, or lie there again. */
  | { t: 'twig'; i: number; up: boolean }
  /** The same for a place in GROWS. */
  | { t: 'cut'; i: number; up: boolean }
  | { t: 'floorOver'; got: number; again: number; text: string }
  | { t: 'floorGift'; to: string; from: string; name: string; coins: number; got: number }
  /** The music requests: what plays now and what waits. */
  | ({ t: 'music' } & MusicState)
  | SpeakerMsg
  | { t: 'stage'; stage: Stage }
  /** Videos an admin scheduled for the main screen, the one on now included. */
  | { t: 'shows'; shows: Show[] }
  | { t: 'stalls'; stalls: StallInfo[]; stallOwners?: Record<number, StallOwner> }
  /** A moderator sent you out. */
  | { t: 'removed'; banned: boolean; afk?: boolean }
  /** `kind` colours it in chat and on the banner; `cam` sends the stage cam to that spot while it is up. */
  /** `pod` is set when a Gel Blaster pod is looking for players, so the banner can offer a Join button. */
  /** An admin asked everyone to join the Discord: the Join Discord pop-up opens. */
  | { t: 'discordPop' }
  | { t: 'announce'; text: string; kind?: AnnounceKind; cam?: CamSpot; pod?: number; /** Shows a Join button that opens the fest's Discord invite. */ discord?: boolean }
  | { t: 'war'; war: War }
  /** Someone on a pod wants you in their match. You pick the side when you say yes. */
  | { t: 'warInvite'; from: string; pod: number }
  /** Sent to the two people it is about. `left` is the health of `to`. */
  | { t: 'warHit'; to: string; by: string; left: number }
  | { t: 'swing'; id: string }
  | { t: 'kit'; id: string; kit: number }
  /** Somebody lit a firework. `hue` and `style` pick its burst. */
  | { t: 'firework'; id: string; p: [number, number, number]; v: [number, number, number]; hue: number; style: number }
  /** How many of a one-time thing you have left. */
  | { t: 'stock'; item: StockItem; n: number; /** Only for flowers: when each one wilts, soonest first. */ wilts?: number[] }
  /** A fountain or bomb set down; it goes off `fuse` ms after this arrives. */
  /** Somebody threw a stick for Clover, or, when null, they stopped playing. */
  | { t: 'fetch'; f: Fetch | null }
  /** The string of somebody's kite snapped. `no` is the number of the next one they fly, `left` how many they have. */
  | { t: 'kiteOff'; id: string; no: number; left: number }
  | { t: 'planted'; id: string; item: StockItem; p: [number, number, number]; hue: number; fuse: number }
  | { t: 'reload'; id: string; ms: number }
  /** Somebody drank rice beer: they wear a DRUNK tag and spinning eyes for a while. */
  | { t: 'drunk'; id: string }
  /** A spell was cast by player `by`: on player `id`, or on the ground at `p`, for `ms`. */
  | { t: 'spell'; as: SpellId; by: string; id?: string; p?: [number, number, number]; ms: number }
  /** Player `by` used the power of legend `as` at `p`. `ids` are those caught by it; for a chief's call, in their order round the ring, the first at angle `turn`. */
  | { t: 'power'; as: LegendId; by: string; p: [number, number, number]; ids: string[]; turn: number; ms: number }
  /** Someone broke Khuavang's silence and wears its mark now. */
  | { t: 'mole'; id: string; ms: number }
  /** Your own spell or power did not land, so it can be cast again after `wait` ms. */
  | { t: 'spellNo'; wait: number }
  /** Somebody passed out for `ms` (lying flat), or was saved or woke up (`ms` 0, `by` the saver). */
  | { t: 'passOut'; id: string; ms: number; by?: string }
  /** Fireworks lying around the fest, to pick up. */
  | { t: 'fireworkSpots'; spots: FireworkSpot[] }
  /** `quiet`: a small, short note, for things that happen often (like your ad coming on). */
  | { t: 'notice'; text: string; quiet?: boolean }
  /** The richest players here, [player id, coins], richest first, at most RICH_MAX. For the player list. */
  | { t: 'rich'; list: [string, number][] }
  /** Your papers as a rider changed. */
  | { t: 'rider'; card: RiderCard }
  /** How many riders are on duty, to everyone. */
  | { t: 'riders'; n: number }
  /** To riders on duty: every request that waits. */
  | { t: 'jobs'; jobs: JobOffer[] }
  /** The job you are in, or null once it is over. */
  | { t: 'job'; job: MyJob | null }
  /** Where the other one is now and how far it still is, every second or so. See MyJob. */
  | { t: 'jobAt'; x: number; z: number; left: number; meet?: JobPoint | null }
  /** Something worth hearing about your job: a rider was found, the food was picked up, they are close by. */
  | { t: 'jobNews'; text: string; good?: boolean }
  /** Your rating of a trip arrived, or it can no longer be rated. */
  | { t: 'jobRated'; id: number }
  /** A trip is over. For the rider with the pay, for the customer with whom to thank. */
  | { t: 'jobDone'; id: number; kind: JobKind; role: 'customer' | 'rider'; name: string; fare: number; /** The rider's late night bonus, on top of the fare. */ bonus?: number; /** Free things that came with it, for the bag. */ free?: ItemId[]; /** No rider was free, so the Store sent somebody of its own. */ helped?: boolean }
  | BizMsg
