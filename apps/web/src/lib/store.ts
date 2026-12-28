// First, as it reads what an email link brought before the address bar is tidied below
import './login.ts'
import type { Close } from '@winter-fest/shared'
import type { Saving } from './save.ts'
import {
  type Dive, type FishId, type Pull, type DiveKit, type Caught, type Craft, type Stood, Anim, REEL_START, teamOf, type Camp, type Gear, type GearKind, type FloorTurn, type JobKind, type JobOffer, type MyJob, NO_CARD, type RiderCard, type ToRate,
  type AnnounceKind, type MusicState, type Show, type Pinned, type BoothPod, type InvCrew, type CarnivalGame, type Contact, type Outfit, type PetId, type GameId, type ItemId, type Link, type LinkKind, type PlayerInfo, type SpellId, STARTER_ITEMS, type Wilts, type Scores, type WarTop, type BlastWinner, type ShopMode, type SnapMeta, type StallInfo, type StallOwner, type SuperChat, type Wish, type WallPhoto, type Zone, isItem, type Stage, type Account, type PayTo, type TopUp, type War, noWar, type SocialKind, type Gender, defaultLook, type Loadout, DEFAULT_LOADOUT, type FireworkSpot, type StockItem, STOCK_ITEMS,
  type FestiveCard, type MyThleng, type ThlengState, type RuaiPhase,
  type SkyPick, type Weather, type Wellbeing,
} from '@winter-fest/shared'
import { create } from 'zustand'
import { type Character, loadCharacter, loadLocal, saveLocal } from './cookies.ts'
import { autoLevel } from './crash.ts'
import type { MyPile } from './pile.ts'
import { GFX, type Quality, type Level } from './gfx.ts'
import { type SceneLook, savedScene } from './scene.ts'

export interface ChatLine { key: number; id: string; name: string; text: string; near?: boolean; system?: boolean; tone?: AnnounceKind }
export type Modal =
  | { k: 'player'; id: string }
  | { k: 'stall'; n: number }
  | { k: 'wish' }
  | { k: 'super' }
  | { k: 'coins' }
  /** Hand something over: one of the two is known, the other gets picked. */
  | { k: 'give'; to?: string; item?: ItemId }
  /** Gift something bought or won, by its key in `owned`, to anyone here. */
  /** With `buy` it is a new skin, paid by you. `to` is set when the person was picked first. */
  | { k: 'gift'; key: string; buy?: boolean; to?: string }
  /** Pick a skin to buy for this player. */
  | { k: 'skinFor'; id: string }
  | { k: 'warInvite' }
  | { k: 'arcade'; game: GameId }
  /** Create an ID or sign in. `why` is a line about what it is needed for. */
  | { k: 'account'; why?: string }
  | { k: 'daily' }
  | { k: 'store'; tab: StoreTab }
  | { k: 'war' }
  | { k: 'spin' }
  | { k: 'keys' }
  | { k: 'carnival'; game: CarnivalGame }
  /** The pet shop and the couple store at the carnival. */
  | { k: 'counter'; shop: 'pets' | 'couple' }
  /** Business and admin tools, in a big window instead of the phone. `slot` is a stall picked by walking up to it. */
  | { k: 'biz'; slot?: number }
  | { k: 'admin' }
  /** The Discord and share banners, the stats board and the charity booth. */
  | { k: 'social'; kind: SocialKind }
  | { k: 'stats' }
  | { k: 'donate' }
  /** Thingpui Dawr, the Mizo cafe. */
  | { k: 'cafe' }
  /** Hnaruak: sign up as a rider, or stop. */
  | { k: 'jobs' }
  /** The secondhand pile in Ramhlun North. */
  | { k: 'pile' }
  /** Coins for the people on the dance floor there. */
  | { k: 'floor' }
  /** Api and her ice cream, by the entrance. */
  | { k: 'api' }
  /** The tables of Dawhthlak Zan. */
  | { k: 'thleng' }
  /** A food and plate counter of Krismas Ruai. */
  | { k: 'ruai' }
  /** Someone's outfit, with prices, and a button to copy it. */
  | { k: 'outfit'; id: string }
  /** Everyone's photos on the photobooth wall, big enough to look at. */
  | { k: 'wall' }
  /** One of the fest's cats: pat it, feed it, or take a selfie holding it. */
  | { k: 'cat'; i: number }
  /** Clover the bulldog on the hill: the same, and playing fetch. */
  | { k: 'clover' }
  /** Camping on the hill: your own tent, and anybody's bonfire. */
  | { k: 'tent'; id: number }
  /** How to build a shelter by hand, before you have one. */
  | { k: 'shelter' }
  | { k: 'bonfire'; id: number }
  /** The fish in your buckets, or in the one of somebody else that stands there. */
  | { k: 'bucket'; id?: number }
  /** The counter beside the dock. */
  | { k: 'fishStand' }
  /** What lies on the floaty you are on. */
  | { k: 'floaty' }
  /** A pot of Zupui, yours or somebody else's. */
  | { k: 'pot'; id: number }
  /** A coffee table, yours or somebody else's. */
  | { k: 'coffee'; id: number }
export type StoreTab = 'free' | 'flowers' | 'clothes' | 'items' | 'weapons' | 'fun' | 'camping' | 'river' | 'emotes' | 'pets' | 'skins'
export type SettingsPage = 'you' | 'privacy' | 'sound' | 'graphics' | 'scene' | 'controls' | 'alerts' | 'wellbeing'
export type PhoneApp = 'home' | 'bag' | 'poses' | 'shop' | 'admin' | 'snaps' | 'camera' | 'edit' | 'messages' | 'map' | 'settings' | 'contacts' | 'pets' | 'booth' | 'gallery' | 'arms' | 'music' | 'taxi' | 'work' | 'drone' | 'weather' | 'speaker' | 'projector'
export const UI_SIZES = { xsmall: 0.74, small: 0.86, medium: 1, large: 1.16 } as const
export type UiSize = keyof typeof UI_SIZES

/** What pressing E (or the action button) would do right now. */
/** `at` is where its label floats in the world. */
export interface Prompt { label: string; run: () => void; key: string; at?: [number, number, number] }

export interface State {
  phase: 'create' | 'play'
  /** The loading screen is up, from the tap on Enter until the fest is ready (ui/Loading.tsx). */
  loading: boolean
  /** The avatar editor is open, over the homepage or over the fest. */
  editing: boolean
  /** Flying the drone (lib/drone.ts). */
  drone: boolean
  /** It is up by itself, in a small window, while you play. */
  droneMini: boolean
  droneRec: boolean
  /** The drone films in full HD, and not in 720p. */
  droneHd: boolean
  /** What the drone tracks and how, for its buttons. */
  droneTrack: { name: string; mode: 'aim' | 'follow' | 'orbit'; dir: 1 | -1 } | null
  /** The list of players and places to track is open. */
  droneList: boolean
  conn: 'connecting' | 'online' | 'offline' | 'full' | 'newer' | 'older' | 'removed' | 'away' | 'banned'
  me: Character | null
  /** What the homepage and the avatar editor are working on. */
  draft: Character
  /** Picked on the homepage. A first visit starts from this one's default avatar. */
  gender: Gender
  /** Email of whoever is signed in on this browser. */
  login: string | null
  myId: string
  players: Record<string, PlayerInfo>
  /** How many people are here, you included. */
  online: number
  /** Who is drawn with a full avatar, a name and speech bubbles. */
  near: string[]
  links: Link[]
  /** Your papers as a rider, how many riders are on duty, and the job you are in, on either side. */
  rider: RiderCard
  riders: number
  job: MyJob | null
  /** Where your own directions lead, picked on the map, and the drop-off picked there for a ride. */
  goal: { name: string; x: number; z: number } | null
  dropOff: { name: string; x: number; z: number } | null
  /** Open requests, for a rider on duty, and the ones on screen until then. */
  jobs: JobOffer[]
  jobAsks: { id: number; until: number }[]
  /** Places you saved for rides, and both ends of your last rides. Kept in this browser. */
  places: { name: string; x: number; z: number }[]
  recent: { name: string; x: number; z: number }[]
  /** The last trip you have not rated, for its card in the app. */
  rate: ToRate | null
  /** The trip that just ended, for its card. */
  jobDone: { id: number; kind: JobKind; role: MyJob['role']; name: string; fare: number; bonus?: number; helped?: boolean; until: number; key: number } | null
  /** What you are putting together to be delivered, how many of each, and where you are in Taxi & food. */
  cart: Record<string, number>
  taxiTab: 'food' | 'store' | 'ride'
  aisle: StoreTab
  lines: ChatLine[]
  bubbles: Record<string, { text: string; until: number }>
  /** Players nearby who are writing in the global chat, for the dots over their heads. */
  typers: Record<string, true>
  /** Players who drank rice beer just now, for their DRUNK tag. */
  drunk: Record<string, true>
  /** Turned into something by Lalruanga, for a few seconds. */
  spelled: Record<string, SpellId>
  /** Your own spell: when it wears off (performance time). */
  spelledUntil: number
  /** Wearing Lalruanga: in the air, the row of spells open, and when the next one can be cast (performance time). */
  fly: boolean
  spells: boolean
  spellAt: number
  /** The spell in hand, waiting for a tap on the player it is for. */
  wand: SpellId | null
  /** Khuavang's silence, while it lasts: where, until when (performance time), and whether you are in it. */
  hush: { x: number; z: number; until: number } | null
  inHush: boolean
  /** Wearing the glowing mole Khuavang leaves on whoever speaks first. */
  moles: Record<string, true>
  /** Players lying passed out, who can be saved. */
  passedOut: Record<string, true>
  unreadDm: number
  /** Whom Messages should open with, by their tag. See openDm in dm.ts. */
  dmWith: string | null
  chatOpen: boolean
  /** Whether floating chat lines are visible on phones and tablets. */
  chatOverlay: boolean
  /** Who a snap goes to when the camera opens from their card. */
  chatTo: string | null
  /** The emote picker. */
  emotes: boolean
  /** The player list at the top right (Tab on desktop), and everyone's coins for it, richest first. */
  roster: boolean
  rich: [string, number][]
  offers: { from: string; item: ItemId; until: number }[]
  /** Someone wants to hand over something they bought or won. `key` is as in `owned`. */
  gifts: { from: string; key: string; wrap?: boolean; buy?: boolean; until: number }[]
  /** Prizes and gifts waiting to be shown big, first one on screen. */
  reveals: Reveal[]
  /** A photo or video on its way to the device, with the sheet that helps when a phone blocks it. */
  saving: Saving | null
  /** The drone's newest photo or video, until it is decided where it goes. `img` is a small picture of it. */
  droneShot: { img: string; file: File } | null
  asks: { from: string; kind: LinkKind | Close | 'booth' | 'tent' | 'pot'; /** Which pot of Zupui they want to drink from. */ pot?: number; until: number }[]
  /** The photobooth pod, as the server keeps it. */
  pod: BoothPod | null
  /** Your Frost Invaders crew, as the server keeps it, and asks to join someone's. */
  invCrew: InvCrew | null
  invAsks: { from: string; until: number }[]
  /** Invites to Gel Blaster matches. */
  warInvites: { from: string; pod: number; until: number }[]
  wishes: Wish[]
  scores: Scores
  /** Gel Blaster War's top scorers, all time. */
  warTop: WarTop[]
  blastWinners: BlastWinner[]
  snaps: SnapMeta[]
  seenSnaps: number[]
  /** Your snaps with answers you have not read. */
  freshReplies: number[]
  /** Who opened and who hearted one of your snaps, as the server last said. */
  /** My own screen time, asked for when Settings, Wellbeing opens. */
  well: Wellbeing | null
  snapWho: { id: number; views: string[]; likes: string[] } | null
  snapImgs: Record<number, string | null>
  /** Photos on the photobooth wall, newest first, and the pictures fetched so far. */
  wall: WallPhoto[]
  wallImgs: Record<number, string | null>
  supers: SuperChat[]
  stalls: StallInfo[]
  /** The avatar each stall's owner keeps, by stall index, when they have a game account. */
  stallOwners: Record<number, StallOwner>
  /** A message from the organisers. */
  announce: { key: number; text: string; kind?: AnnounceKind; pod?: number; discord?: boolean } | null
  coins: number
  /** Short id support can look a wallet up by. */
  wallet: string
  shop: ShopMode
  account: Account | null
  /** Goes with a sign-up, see Account. */
  claim: string
  /** Paid toys and pieces. */
  owned: string[]
  /** Today's free coins are waiting. */
  daily: boolean
  /** Today's card with coins, until they are taken, and the card that is on screen (ui/Festive.tsx). */
  festive: FestiveCard | null
  card: FestiveCard | null
  /** Dawhthlak Zan: the tables by the stage, and your own plate. */
  thleng: ThlengState
  ruai: RuaiPhase
  myThleng: MyThleng
  /** The first-time tour is showing. */
  touring: boolean
  topups: TopUp[]
  payTo: PayTo | null
  war: War
  /** My health in a match, and until when I am out of it. */
  health: number
  outUntil: number
  buying: 'opening' | 'confirming' | null
  receipt: { coins: number; payment?: string } | null
  /** A video an admin picked. Without one the stage follows the YouTube channel. */
  stream: string | null
  /** The message an admin pinned at the top of the chat. */
  pin: Pinned | null
  stage: Stage | null
  /** In Mizoram, from the server. Null until it is known. */
  weather: Weather | null
  /** Weather an admin put over the fest instead. It may have run out: ask pickOn(). */
  skyPick: SkyPick | null
  /** You may be in the daily moments. */
  moments: boolean
  otbPaused: boolean
  /** Ramhlun North is a No Vehicle Zone right now: no riding there, a crowd on foot, and store owners outside. */
  noVehicles: boolean
  /** What is in my secondhand pile, once I dug in it. */
  pile: MyPile | null
  /** Whose turn it is on the dance floor, and the dance I picked last. */
  floor: FloorTurn[]
  /** Tents on the hill, and the places in STICKS where nothing lies right now. */
  camps: Camp[]
  /** Camping chairs, lanterns, fish buckets and pots of Zupui that stand there. */
  gear: Gear[]
  bare: number[]
  /** The places in GROWS that were cut. */
  cut: number[]
  /** Boats and kayaks on the river, who waits for a boat, whose floats are out and when something bit (performance time), and the fish in your buckets, see lib/river.ts. */
  crafts: Craft[]
  boatLine: string[]
  floats: Record<string, { at: [x: number, z: number]; bite: number }>
  /** The needle to stop after a bite: since when it moves (performance time), and where you stopped it, in ms after that. */
  hook: { pull: Pull; since: number; stop?: number } | null
  /** What you just caught, on its card. `room` is for how many fish you have buckets, and `small` came out of the net scoop. */
  landed: { key: number; fish: FishId; kg: number; kept: boolean; best: boolean; room: number; small: boolean; /** By your rod that stands. */ alone: boolean } | null
  /** Rods that stand and fish by themselves, by player. */
  stood: Record<string, Stood>
  bucket: Caught[]
  /** When the Store buys fish from you again (server time). */
  fishSellAt: number
  /** Who is under water, and the seconds left in the gas tank you opened, see lib/dive.ts. `diveWith` is what you picked to dive with, null for the best you have. */
  dives: Record<string, Dive>
  tank: number
  diveWith: DiveKit | null
  /** What of your camp you are putting somewhere else right now, see lib/camp.ts. `turn` counts eighths of a circle. */
  moving: { kind: 'tent' | GearKind; id: number; turn: number } | null
  /** Things you have but leave out of your bag, see lib/bag.ts. */
  left: ItemId[]
  /** What should go into the full bag, while you choose what comes out for it. */
  swap: ItemId | null
  floorMove: number
  /** Music requests on the big screen. */
  music: MusicState
  /** Videos an admin scheduled for the big screen. */
  shows: Show[]
  streamState: 'loading' | 'playing' | 'error'
  needsTap: boolean
  modal: Modal | null
  phone: PhoneApp | null
  selfie: boolean
  /** The selfie pose you hold, as its code in Anim, until you pick another or the camera closes. */
  pose: number | null
  /** Your kite is up, and the camera looks down from it. See kite.ts. */
  kite: boolean
  kiteCam: boolean
  /** Which of REELS is out, and which of your kites you are on. */
  reel: number
  kiteNo: number
  /** Playing fetch with Clover: about to throw, Clover off after your stick, or back with it. See clover.ts. */
  fetch: 'aim' | 'run' | 'wait' | null
  /** Phone flash. */
  light: boolean
  /** 'pack' while you choose what to carry. */
  bag: boolean | 'pack'
  items: ItemId[]
  hold: ItemId | null
  /** Looking through the blaster's scope instead of over the shoulder. */
  scope: boolean
  /** Arm mode: the hands hold a weapon from the loadout, not something from the bag. */
  armed: boolean
  slot: 'primary' | 'secondary'
  loadout: Loadout
  /** Shots left in each gun's magazine; missing means full. */
  ammo: Partial<Record<ItemId, number>>
  reload: { item: ItemId; at: number; until: number } | null
  /** One-time things left: fireworks, fountain crackers, bombs. */
  stock: Record<StockItem, number>
  /** When each of your flowers wilts, on the server's clock, soonest first. */
  wilts: Wilts
  fwSpots: FireworkSpot[]
  /** Phone app to open once inside, from a link such as /business or a sign-up email. */
  wants: PhoneApp | null
  following: string | null
  prompt: Prompt | null
  zone: Zone
  toasts: { key: number; text: string; quiet?: boolean }[]
  /** Gel on your own screen. */
  splats: { key: number; x: number; y: number; size: number; color: string }[]
  volume: number
  /** The stage on its own: the stream and the shows, on top of the main volume. */
  stageVolume: number
  /** The buttons are put away and only the chat is left. Never remembered, so coming back in brings them back. See isBare. */
  hideUi: boolean
  /** First person: the world through your avatar's eyes, see firstPerson.ts. */
  fpv: boolean
  /** On a computer: the view follows the mouse. Off, only a drag turns it. */
  mouseLook: boolean
  /** How fast the mouse turns the view, in percent. A match's captured mouse uses it too. */
  mouseSpeed: number
  /** What was picked in settings. `quality` is what is drawn. */
  level: Level
  quality: Quality
  scene: SceneLook
  /** The open page of the Settings app, or null for its list. */
  settings: SettingsPage | null
  ui: UiSize
  touch: boolean
  blocked: string[]
  contacts: Contact[]
  outfits: Outfit[]
  /** When the wheel can be spun again. */
  spinAt: number
  /** Names over heads, and whether contacts get colored names. */
  names: boolean
  colorContacts: boolean
  /** Pop-up notifications: announcement banners and toasts about things others did. Off keeps them in chat only. */
  popups: boolean
  /** The chat bar at the bottom of a phone screen. */
  typing: boolean
  /** Pets out with me. */
  pets: PetId[]
  /** The last spin of the wheel, for the wheel to stop on. */
  spun: { prize: number; coins?: number; item?: ItemId; pet?: PetId; piece?: string; key: number } | null
  /** What the last carnival game won. */
  won: { item?: ItemId; pet?: PetId; key: number } | null
}

const touch = matchMedia('(pointer: coarse)').matches
const items = loadLocal<unknown[]>('items', STARTER_ITEMS).filter(isItem)

function linked(): PhoneApp | null {
  const open = new URLSearchParams(location.search).get('open')
  const to = open === 'admin' ? 'admin' : open === 'shop' ? 'shop' : null
  // main.tsx still has to move a www link over, with this in it
  if (open && !location.hostname.startsWith('www.')) history.replaceState(null, '', location.pathname + location.hash)
  return to
}

const saved = loadLocal<Level>('level', 'auto')
const gender: Gender = loadLocal<Gender>('gender', 'female') === 'male' ? 'male' : 'female'
const level: Level = saved in GFX ? saved : 'auto'

export const useStore = create<State>(() => ({
  phase: 'create', loading: false, editing: false, conn: 'connecting', me: null, draft: loadCharacter() ?? { name: '', look: defaultLook(gender) }, gender, login: null, myId: '', players: {}, online: 0, near: [], links: [], rider: NO_CARD, riders: 0, job: null, goal: null, dropOff: null, jobs: [], jobAsks: [], places: loadLocal('places', []), recent: loadLocal('recentPlaces', []), rate: null, jobDone: null, cart: {}, taxiTab: 'food', aisle: 'camping', lines: [], bubbles: {}, typers: {}, drunk: {}, passedOut: {}, spelled: {}, spelledUntil: 0, fly: false, spells: false, spellAt: 0, wand: null, hush: null, inHush: false, moles: {}, unreadDm: 0, dmWith: null, chatOpen: false, chatOverlay: true, chatTo: null, emotes: false, roster: false, rich: [], asks: [], pod: null, invCrew: null, invAsks: [], warInvites: [], offers: [], gifts: [], reveals: [],
  wishes: [], warTop: [], blastWinners: [], scores: { invaders: [], sled: [], stack: [], blocks: [] }, snaps: [], seenSnaps: loadLocal('seen', []), freshReplies: [], well: null, snapWho: null, snapImgs: {}, wall: [], wallImgs: {}, supers: [], stalls: [], stallOwners: {}, announce: null, coins: 0, wallet: '', shop: 'off', account: null, claim: '', owned: loadLocal<string[]>('owned', []), daily: false, festive: null, card: null, thleng: { phase: null, left: [0, 0] }, myThleng: null, ruai: null, touring: false, topups: [], payTo: null, war: noWar(), health: 0, outUntil: 0, buying: null, receipt: null, stream: null, pin: null, music: { now: null, queue: [] }, shows: [], stage: null, weather: null, skyPick: null, moments: true, otbPaused: false, noVehicles: false, streamState: 'loading', needsTap: false,
  pile: null, floor: [], camps: [], bare: [], cut: [], gear: [], crafts: [], boatLine: [], floats: {}, stood: {}, hook: null, landed: null, bucket: [], fishSellAt: 0, dives: {}, tank: 0, diveWith: null, moving: null, left: loadLocal('left', []), swap: null, floorMove: Anim.cheraw, modal: null, phone: null, saving: null, droneShot: null, drone: false, droneMini: false, droneRec: false, droneHd: loadLocal('droneHd', true), droneTrack: null, droneList: false, selfie: false, pose: null, kite: false, kiteCam: false, reel: REEL_START, kiteNo: 0, fetch: null, light: false, bag: false, items: items.length ? items : STARTER_ITEMS, hold: null, scope: false, armed: false, slot: 'primary', loadout: loadLocal('loadout', DEFAULT_LOADOUT), ammo: {}, reload: null, stock: Object.fromEntries(STOCK_ITEMS.map((i) => [i, 0])) as Record<StockItem, number>, wilts: {}, fwSpots: [], wants: linked(), following: null, prompt: null, zone: 'plaza', toasts: [], splats: [],
  volume: loadLocal('volume', 80), stageVolume: loadLocal('stageVolume', 100), hideUi: false, fpv: loadLocal('fpv', false), mouseLook: loadLocal('mouseLook', true), mouseSpeed: loadLocal('mouseSpeed', 100), level, quality: level === 'auto' ? autoLevel() : level, scene: savedScene(), settings: null, ui: loadLocal<UiSize>('ui2', 'small') in UI_SIZES ? loadLocal<UiSize>('ui2', 'small') : 'small', touch, blocked: [],
  contacts: [], outfits: [], spinAt: 0, names: loadLocal('names', true), colorContacts: loadLocal('colorContacts', true), popups: loadLocal('popups', true), typing: false, pets: [], spun: null, won: null,
}))
/** Is this player saved to my contacts? */
/** A board with no scores yet. Old saved data or an older server can leave a game out. */
export const NO_SCORES: Scores[GameId] = []
export const isContact = (s: { contacts: Contact[] }, tag: string | undefined) => tag !== undefined && tag !== '' && s.contacts.some((c) => c.tag === tag)
/** A color of its own for each contact, the same on every visit. */
export const NAME_HUES = ['#ff8f8f', '#ffc27a', '#ffe08a', '#8ff0c4', '#8fd6ff', '#b7b0ff', '#ff9fd6', '#9ff08f']
export const hueOf = (tag: string) => NAME_HUES[[...tag].reduce((a, c) => a + c.charCodeAt(0), 0) % NAME_HUES.length]

export const get = useStore.getState
export const set = useStore.setState

let looks: { of: unknown; by: Map<string, PlayerInfo> } = { of: null, by: new Map() }
/** Somebody here with this name. The list is built once for each change of players. */
export function named(name: string): PlayerInfo | undefined {
  const { players } = get()
  if (looks.of !== players) looks = { of: players, by: new Map(Object.values(players).map((p) => [p.name, p])) }
  return looks.by.get(name)
}

let key = 0
/** A big moment on screen: a wrapped gift to open, or a prize from the wheel or a booth. `key` is anything ThingIcon knows. */
export interface Reveal { id: number; kind: 'gift' | 'spin' | 'booth'; key?: string; coins?: number; title: string; sub?: string; rare?: boolean }
export const reveal = (r: Omit<Reveal, 'id'>) => set({ reveals: [...get().reveals, { ...r, id: nextKey() }].slice(-4) })
export const nextKey = () => ++key

export function toast(text: string, quiet = false) {
  const k = nextKey()
  set((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text), { key: k, text, quiet }].slice(-3) }))
  setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.key !== k) })), quiet ? 2400 : 4200)
}
/** A toast about something someone else did, skipped while pop-ups are off. */
/** Not looked at yet. A direct snap opens once, and the server remembers that on every device. */
export const newSnap = (x: SnapMeta, seen: number[]) => !x.mine && (x.everyone ? !seen.includes(x.id) : !x.opened)
export function notify(text: string) {
  if (get().popups) toast(text)
}
/** Mouse look on or off: U, or the mouse button at the top. */
export function toggleMouseLook() {
  const on = !get().mouseLook
  set({ mouseLook: on })
  saveLocal('mouseLook', on)
  toast(on ? 'Mouse look on' : 'Mouse look off. Drag to look around.')
}
/** Nothing but the chat on screen. Opening something with a key, or a match starting, brings the rest back for as long as it lasts. */
export const isBare = (s = get()) => s.hideUi && !s.phone && !s.bag && !s.emotes && !s.roster && !s.typing && !(s.war.phase === 'play' && teamOf(s.war, s.myId) >= 0)
let chatWasOpen = false
export const bareHint = () => (get().touch ? 'Double tap the screen to bring the buttons back' : 'Press I or double click to bring the buttons back')
/** First person on or off: the ` key, or the eye at the top. */
export function toggleFpv() {
  const on = !get().fpv
  set({ fpv: on })
  saveLocal('fpv', on)
  toast(on ? 'FPV mode on. You see through your own eyes.' : 'FPV mode off')
}
/** All buttons away or back: I, or the menu of the eye at the top. A double tap on the world also brings them back. */
export function setBare(on: boolean) {
  if (on === get().hideUi) return
  if (on) chatWasOpen = get().chatOpen
  set({ hideUi: on, chatOpen: on ? false : chatWasOpen || get().chatOpen, ...(on && { bag: false, roster: false, emotes: false }) })
  if (on) toast(bareHint())
}
export function setPopups(on: boolean) {
  set({ popups: on, ...(!on && { announce: null }) })
  saveLocal('popups', on)
  toast(on ? 'Pop-up notifications on' : 'Pop-ups off. Announcements still show in chat.')
}
export function announce(text: string, kind?: AnnounceKind, pod?: number, discord?: boolean) {
  if (!get().popups) return
  const k = nextKey()
  set({ announce: { key: k, text, kind, pod, discord } })
  // One with a Join button stays up a little longer, so there is time to tap it
  setTimeout(() => set((s) => (s.announce?.key === k ? { announce: null } : {})), discord ? 30_000 : pod === undefined ? 12_000 : 20_000)
}
/** Near the edges, so you can still see who is shooting. */
export function splat(color: string) {
  const k = nextKey()
  const a = Math.random() * Math.PI * 2
  set((s) => ({ splats: [...s.splats, { key: k, x: 50 + Math.cos(a) * 44, y: 50 + Math.sin(a) * 42, size: 90 + Math.random() * 110, color }].slice(-7) }))
  setTimeout(() => set((s) => ({ splats: s.splats.filter((x) => x.key !== k) })), 1800)
}
export function addLine(l: Omit<ChatLine, 'key'>) {
  set((s) => ({ lines: [...s.lines, { ...l, key: nextKey() }].slice(-150) }))
}
export function collect(item: ItemId): boolean {
  if (get().items.includes(item)) return false
  set((s) => ({ items: [...s.items, item] }))
  saveLocal('items', get().items)
  return true
}
export function dropItem(item: ItemId) {
  set((s) => ({ items: s.items.filter((i) => i !== item), hold: s.hold === item ? null : s.hold }))
  saveLocal('items', get().items)
}
/** True while the keyboard and joystick should not move the avatar. You can walk with the phone out. */
export const uiBusy = () => {
  const s = get()
  return s.modal !== null || s.card !== null || s.editing || s.phase !== 'play' || s.loading || s.phone === 'edit'
}
