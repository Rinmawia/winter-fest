import { crewNews } from './crew.ts'
import { BUBBLE_M, type ClientMsg, GAMES, INV_ASK_MS, type ItemId, ITEMS, ITEM_PRICE, MOVE_MS, PARTY, POS_BYTES, PROTOCOL, type PlayerInfo, type Pos, ROOM, type Scores, SHOT_BYTES, SMALL_CROWD, type ServerMsg, type Shot, fromEntry, isItem, nameOf, saidOf, packLook, keepsCopy, packPos, packShot, readFrame, unpackLook, unpackPos } from '@winter-fest/shared'
import { NO_CARD, HIKE_BAG, carryOf, STOCK_ITEMS, type StockItem, kitOf, isCounted, isMaterial, materialCarry } from '@winter-fest/shared'
import { blockedTag, dmWelcome, gotDm } from './dm.ts'
import { feedWelcome, gotFeed } from './feed.ts'
import { kiteOff } from './kite.ts'
import { gotFetch } from './clover.ts'
import { gotDrone } from './flyers.ts'
import { filming } from './filming.ts'
import { gotSpeaker, speakerWelcome } from './speakers.ts'
import { gotDive } from './dive.ts'
import { craftGone, gotCraft, gotLanded, gotLine, gotLost, gotScooped, gotStood, riverWelcome, wireAnim } from './river.ts'
import { campGone, gotCut, myShelter, gearGone, gotDrink, gotCamp, gotGear, gotIn, gotTwig, wakeIn } from './camp.ts'
import { freshFloor, gotFloor, gotFloorGift, gotFloorOver } from './floor.ts'
import { gotJob, gotJobAt, gotJobDone, gotJobNews, gotOffers, gotRated, gotRider, gotZone } from './jobs.ts'
import { launch, planted } from './fireworks.ts'
import PartySocket from 'partysocket'
import * as THREE from 'three'
import { backInside, fought, hopOff, inMatch, kiss, kissing, kissOver, myLoadout, syncHands, warNews } from './actions.ts'
import { blip, burstAt } from './audio.ts'
import { DRUNK_MS, passOut } from './tipsy.ts'
import { reloadWhenNew } from './update.ts'

const sober = new Map<string, ReturnType<typeof setTimeout>>()
import { authToken, shownFor } from './account.ts'
import { cameFrom, wentIn } from './visit.ts'
import { forgetPages, gonePages, pageId } from './pages.ts'
import { tellApp, watchApps } from './apps.ts'
import { getToken, loadLocal, saveCharacter, saveLocal } from './cookies.ts'
import { addEnt, balls, byNumber, camFocus, devClock, dropEnt, ents, heard, me, serverNow, syncClock } from './runtime.ts'
import { buyFailed, gotCoins, openCheckout } from './shop.ts'
import { gotThleng, setThleng } from './thleng.ts'
import { gotPlate, setRuai } from './ruai.ts'
import { leaveSeat, rideWith, spun, won } from './fun.ts'
import { gotMole, gotPower, gotSpell } from './magic.ts'
import { adminHello, gotAdminAlert, gotBiz, useBiz } from './biz.ts'
import { addLine, announce, dropItem, get, notify, reveal, set, toast, useStore } from './store.ts'

let ws: PartySocket | null = null
let lastSent = ''
let lastAt = 0

export function send(m: ClientMsg) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m))
}
const r2 = (n: number) => Math.round(n * 100) / 100
/** Gel and snowballs go out as binary, like positions. */
export function sendShot(p: THREE.Vector3, v: THREE.Vector3, gel: ItemId | null) {
  if (ws?.readyState !== WebSocket.OPEN) return
  const out = new DataView(new ArrayBuffer(SHOT_BYTES))
  packShot(out, 0, { p: [p.x, p.y, p.z], v: [v.x, v.y, v.z], gel })
  ws.send(out.buffer)
}
const myPos = (): Pos => [r2(me.pos.x), r2(me.pos.y), r2(me.pos.z), r2(me.ry), wireAnim()]

/** Called every frame; sends at most five times a second, and only when something changed. */
export function sendMove(now: number) {
  if (now - lastAt < MOVE_MS || ws?.readyState !== WebSocket.OPEN) return
  const p = myPos()
  const k = p.join()
  if (k === lastSent) return
  lastAt = now
  lastSent = k
  const out = new DataView(new ArrayBuffer(POS_BYTES))
  packPos(out, 0, p)
  ws.send(out.buffer)
}

/** The login changed: come back in as the new person. */
export const reconnect = () => ws?.reconnect()
/**
 * After an update the page can be out minutes before the game server. Keep asking until it has caught up;
 * its welcome then clears the notice. Spread out, so a waiting crowd does not come back all at once.
 */
let again: ReturnType<typeof setTimeout> | undefined
function askAgain() {
  clearTimeout(again)
  again = setTimeout(() => { if (get().conn === 'older') ws?.reconnect() }, 4000 + Math.random() * 3000)
}
let opens = 0
/** The closed pages in the last hello. */
let told: string[] = []
export function connect() {
  if (ws) return
  watchApps()
  useStore.subscribe((s, was) => { if (s.hold !== was.hold || s.phone !== was.phone || s.selfie !== was.selfie || s.pose !== was.pose || s.light !== was.light || s.kite !== was.kite || s.reel !== was.reel || s.kiteNo !== was.kiteNo || s.kiteCam !== was.kiteCam) syncHands() })
  ws = new PartySocket({ host: import.meta.env.VITE_PARTY_HOST || location.host, party: PARTY, room: ROOM, maxEnqueuedMessages: 0 })
  ws.binaryType = 'arraybuffer'
  // Someone who stands still has nothing to say, and silent connections are closed
  setInterval(() => { if (ws?.readyState === WebSocket.OPEN) ws.send(new Uint8Array(1)) }, 25_000)
  useStore.subscribe((s, was) => { if (s.items !== was.items && s.conn === 'online') send({ t: 'bag', items: s.items.filter((i) => !ITEM_PRICE[i]) }) })
  ws.addEventListener('open', async () => {
    const on = ws!
    const opened = ++opens
    const [auth, gone] = await Promise.all([authToken(), gonePages()])
    if (opened !== opens || on.readyState !== WebSocket.OPEN) return
    const { me: who, items } = get()
    on.send(JSON.stringify({ t: 'hello', v: PROTOCOL, token: getToken(), name: who!.name, look: who!.look, p: myPos(), items: items.filter((i) => !ITEM_PRICE[i]), auth, known: loadLocal('known', ''), shown: shownFor(), from: cameFrom(), page: pageId, gone, ...(devClock && { now: serverNow() }) } satisfies ClientMsg))
    told = gone
  })
  ws.addEventListener('close', () => {
    if (!['full', 'newer', 'older', 'removed', 'away', 'banned'].includes(get().conn)) set((s) => ({ conn: 'offline', links: [], asks: [], offers: [], buying: s.buying === 'opening' ? null : s.buying }))
  })
  ws.addEventListener('message', (e) => {
    if (typeof e.data !== 'string') return moved(e.data as ArrayBuffer)
    const m = JSON.parse(e.data) as ServerMsg
    for (const x of m.t === 'b' ? m.m : [m]) handle(x)
    // People come, go and change hands all the time in a crowd, so the list is updated once per message
    if (people) {
      // What is in our own hands is decided here, and may have changed while reading
      const { myId, players } = get()
      const mine = players[myId]
      if (mine && people[myId]) people[myId] = { ...people[myId], hold: mine.hold, phone: mine.phone }
      set({ players: people, online: Object.keys(people).length })
    }
    people = null
  })
}

/** For the film page, which plays back what the server kept: the same as if it came in now. */
export const replayFrame = (buf: ArrayBuffer) => moved(buf)
export function replayNews(m: ServerMsg) {
  handle(m)
  if (people) set({ players: people })
  people = null
}

function moved(buf: ArrayBuffer) {
  const now = performance.now()
  readFrame(buf, thrown, (n, v, at) => {
    const e = byNumber[n]
    if (e) heard(e, unpackPos(v, at), now)
  })
}
function thrown({ n, p, v, gel }: Shot) {
  const e = byNumber[n]
  const s = get()
  if (!e || s.blocked.includes(e.id)) return
  balls.push({ p: new THREE.Vector3(...p), v: new THREE.Vector3(...v), born: performance.now(), mine: false, gel, by: s.players[e.id]?.name ?? 'Someone', from: e.id })
  if (gel) {
    e.pose.shot = performance.now()
    // Their view angle is not sent, but the shot shows it
    e.pose.aim = Math.atan2(v[1], Math.hypot(v[0], v[2]))
  } else e.pose.kick = performance.now()
}

/** The changed list of players while a message is being read. */
let people: Record<string, PlayerInfo> | null = null
const edit = () => (people ??= { ...get().players })
/** Speech bubbles are only drawn close by, so others are not kept. */
function bubble(id: string, text: string) {
  const e = id === me.id ? me : ents.get(id)
  if (!e || Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) > BUBBLE_M) return
  const now = Date.now()
  set((s) => ({ bubbles: { ...Object.fromEntries(Object.entries(s.bubbles).filter(([, b]) => b.until > now)), [id]: { text, until: now + 6500 } } }))
}

let typedAt = 0
/** Tells people nearby that you are writing in the global chat, now and then while you do, and once when you stop. */
export function noteChatTyping(on: boolean) {
  const now = Date.now()
  if (on ? now - typedAt < 2500 : !typedAt) return
  typedAt = on ? now : 0
  send({ t: 'typing', on })
}
/** The line itself takes the dots away. */
export const chatSent = () => { typedAt = 0 }
const quiet = new Map<string, ReturnType<typeof setTimeout>>()
/** The dots over somebody's head. They go by themselves when nothing more is heard. */
function typer(id: string, on: boolean) {
  clearTimeout(quiet.get(id))
  // A film takes much longer to make than what is in it, and hears of the end by itself
  if (on && !filming.on) quiet.set(id, setTimeout(() => typer(id, false), 4500))
  else quiet.delete(id)
  const { [id]: had, ...rest } = get().typers
  if (on !== !!had) set({ typers: on ? { ...rest, [id]: true } : rest })
}

function handle(m: ServerMsg) {
  const s = get()
  switch (m.t) {
    case 'welcome': {
      wentIn()
      forgetPages(told)
      freshFloor()
      syncClock(m.now)
      ents.clear()
      byNumber.length = 0
      me.id = m.id
      const players: Record<string, PlayerInfo> = {}
      for (const { info, p } of m.players.map(fromEntry)) {
        players[info.id] = info
        if (info.id !== m.id) addEnt(info.id, info.n, p)
        else me.n = info.n
      }
      lastSent = ''
      // The server may have censored the name. Show what others see.
      const mine = players[m.id]
      set({
        floor: m.floor, conn: 'online', myId: m.id, players, online: m.players.length, near: [], freshReplies: [], links: m.links, wishes: m.wishes, scores: Object.fromEntries(GAMES.map((g) => [g.id, m.scores?.[g.id] ?? []])) as Scores, warTop: m.warTop ?? [], blastWinners: m.blastWinners ?? [], snaps: m.snaps, supers: m.supers, stalls: m.stalls, stallOwners: m.stallOwners ?? {}, stream: m.stream, pin: m.pin ?? null, music: m.music ?? { now: null, queue: [] }, shows: m.shows ?? [], stage: m.stage, otbPaused: m.otbPaused ?? false, noVehicles: m.noVehicles ?? false, skyPick: m.skyPick ?? null, coins: m.coins, wallet: m.wallet, shop: m.shop,
        me: { name: mine.name, look: mine.look }, draft: { name: mine.name, look: mine.look },
        account: m.account, claim: m.claim, owned: m.owned, items: [...new Set([...m.items, ...m.owned.filter(isItem)])], daily: m.daily, festive: m.festive ?? null, myThleng: m.myThleng ?? null, topups: m.topups, payTo: m.payTo, war: m.war,
        camps: m.camps ?? [], bare: m.bare ?? [], cut: m.cut ?? [], gear: m.gear ?? [], moments: !m.noMoments, contacts: m.contacts, outfits: m.outfits, pets: m.pets, spinAt: m.spinAt, wall: m.wall ?? [], pod: m.pod ?? null, invCrew: null, invAsks: [], stock: Object.fromEntries(STOCK_ITEMS.map((i) => [i, m.stock?.[i] ?? 0])) as Record<StockItem, number>, wilts: m.wilts ?? {}, fwSpots: m.fireworkSpots ?? [], kiteNo: m.kiteNo ?? 0, fetch: null,
      })
      riverWelcome(m)
      gotFetch(m.fetch ?? null, true)
      tellApp(true)
      setThleng(m.thleng ?? { phase: null, left: [0, 0] })
      setRuai(m.ruai ?? null)
      gotPlate(m.id, mine.plate ?? 0)
      for (const i of STOCK_ITEMS) haveStock(i, get().stock[i])
      if (kitOf(myLoadout()) || mine.kit) send({ t: 'kit', kit: kitOf(myLoadout()) })
      // An older server knows nothing of riders
      gotRider(m.rider ?? NO_CARD)
      set({ riders: m.riders ?? 0, jobs: m.jobs ?? [], jobAsks: [], rate: m.rate ?? null })
      gotJob(m.job ?? null)
      gotBiz(m.biz)
      dmWelcome(m.dms ?? [], m.wallet)
      feedWelcome(m.feedNews ?? 0, m.wallet)
      speakerWelcome(m.speakers ?? [], m.speakerRooms ?? [])
      saveLocal('known', m.account?.id ?? '')
      saveLocal('owned', m.owned)
      saveLocal('items', get().items)
      // Guests without the pieces they tried on, and people who came from another device, look different now
      if (packLook(mine.look) !== packLook(s.me!.look) || mine.name !== s.me!.name) saveCharacter(get().me!)
      if (m.nap) wakeIn(m.nap)
      backInside()
      syncHands()
      void adminHello()
      return
    }
    case 'full':
      if (typeof m.v === 'number' && m.v !== PROTOCOL) {
        // A newer server means a newer page is out too, or about to be
        const newer = m.v > PROTOCOL
        set({ conn: newer ? 'newer' : 'older' })
        ws?.close()
        if (newer) void reloadWhenNew()
        else askAgain()
        return
      }
      set({ conn: 'full' })
      ws?.close()
      return
    case 'removed':
      ents.clear()
      byNumber.length = 0
      set({ conn: m.banned ? 'banned' : m.afk ? 'away' : 'removed', players: {}, near: [], links: [], asks: [], offers: [], modal: null, phone: null })
      ws?.close()
      return
    case 'stalls':
      set({ stalls: m.stalls, stallOwners: m.stallOwners ?? {} })
      return
    case 'discordPop': {
      // Pushed by an admin. Busy players (a match, another window open, pop-ups off) get the banner and the chat line instead.
      const text = 'Join the Winter Fest Discord! Chat with everyone, hear about events first and find friends to play with.'
      addLine({ id: '', name: '', text, system: true, tone: 'invite' })
      if (!useBiz.getState().discord) return
      if (s.popups && !s.hideUi && !s.modal && !s.phone && s.phase === 'play' && !inMatch()) { blip('ping'); return set({ modal: { k: 'social', kind: 'discord' } }) }
      return announce(text, 'invite', undefined, true)
    }
    case 'announce':
      if (s.popups) blip('ping')
      announce(m.text, m.kind, m.pod, m.discord)
      addLine({ id: '', name: '', text: m.text, system: true, tone: m.kind ?? 'fest' })
      if (m.cam) Object.assign(camFocus, { spot: m.cam, until: serverNow() + 21_000 })
      return
    case 'join': {
      const { info, p } = fromEntry(m.p)
      addEnt(info.id, info.n, p)
      edit()[info.id] = info
      if (blockedTag(info.tag)) set({ blocked: [...s.blocked, info.id] })
      // With many people here this would be all the chat says
      if (s.online <= SMALL_CROWD) addLine({ id: '', name: '', text: `${info.name} joined the fest`, system: true })
      return
    }
    case 'leave': {
      const all = edit()
      const gone = all[m.id]
      delete all[m.id]
      dropEnt(m.id)
      if (s.near.includes(m.id)) set({ near: s.near.filter((id) => id !== m.id) })
      if (s.asks.length || s.offers.length || [s.following, s.chatTo, s.modal?.k === 'player' && s.modal.id].includes(m.id)) set({
        asks: s.asks.filter((a) => a.from !== m.id), offers: s.offers.filter((a) => a.from !== m.id), following: s.following === m.id ? null : s.following, chatTo: s.chatTo === m.id ? null : s.chatTo,
        modal: s.modal?.k === 'player' && s.modal.id === m.id ? null : s.modal,
      })
      if (gone && s.online <= SMALL_CROWD) addLine({ id: '', name: '', text: `${gone.name} left`, system: true })
      return
    }
    case 'look':
      if (edit()[m.id]) edit()[m.id] = { ...edit()[m.id], name: m.name, look: unpackLook(m.look) }
      if (m.id === s.myId) set({ me: { name: m.name, look: unpackLook(m.look) }, ...(!s.editing && { draft: { name: m.name, look: unpackLook(m.look) } }) })
      return
    case 'status':
      if (edit()[m.id]) edit()[m.id] = { ...edit()[m.id], status: m.status }
      return
    case 'hold':
      if (edit()[m.id]) edit()[m.id] = { ...edit()[m.id], hold: m.item, phone: m.phone }
      return
    case 'kit':
      if (edit()[m.id]) edit()[m.id] = { ...edit()[m.id], kit: m.kit }
      return
    case 'swing': {
      const e = ents.get(m.id)
      if (!e) return
      e.pose.kick = performance.now()
      burstAt(e.pos.x, e.pos.y + 1.3, e.pos.z, 0.12, 1100, 0.3)
      return
    }
    case 'firework':
      return launch(m)
    case 'stock':
      if (m.item === 'sticks' && m.n > s.stock.sticks) { blip('tap'); toast(`Firewood: ${m.n} of ${carryOf(s.owned)}`, true) }
      if (isMaterial(m.item) && m.n > s.stock[m.item]) { blip('rustle'); toast(`${ITEMS[m.item].name}: ${m.n} of ${materialCarry(s.owned, m.item)}${myShelter() ? '' : '. Use it from your bag to build a shelter.'}`, true) }
      set({ stock: { ...s.stock, [m.item]: m.n }, ...(m.wilts && { wilts: { ...s.wilts, [m.item]: m.wilts } }) })
      haveStock(m.item, m.n)
      // Freshly poured tea, coffee or Zupui goes right into the hand
      if (['mugTea', 'cupTea', 'mugCoffee', 'cupCoffee', 'mugZupui', 'cupZupui'].includes(m.item) && m.n > s.stock[m.item] && (!s.hold || ['mug', 'paperCup', 'kettle', 'teaLeaves'].includes(s.hold))) set({ hold: m.item })
      return
    case 'kiteOff':
      return kiteOff(m.id, m.no, m.left)
    case 'fetch':
      return gotFetch(m.f)
    case 'planted':
      return planted(m)
    case 'spell': return gotSpell(m)
    case 'power': return gotPower(m)
    case 'mole': return gotMole(m)
    // It did not land, so the wait goes back to what the server says
    case 'spellNo': return set({ spellAt: performance.now() + m.wait })
    case 'passOut': {
      const mine = m.id === get().myId
      const e = mine ? me : ents.get(m.id)
      const until = m.ms ? performance.now() + m.ms : 0
      if (e) e.pose.outUntil = until
      clearTimeout(sober.get('out' + m.id))
      const { [m.id]: _, ...rest } = get().passedOut
      set({ passedOut: m.ms ? { ...rest, [m.id]: true } : rest })
      if (m.ms) sober.set('out' + m.id, setTimeout(() => { const { [m.id]: _, ...r } = get().passedOut; set({ passedOut: r }); if (e) e.pose.outUntil = 0 }, m.ms))
      if (mine) { set({ outUntil: until }); passOut(m.ms); if (!m.ms && m.by) toast(`${m.by} helped you up!`) }
      else if (!m.ms && m.by) toast(`${m.by} helped ${get().players[m.id]?.name ?? 'someone'} up`)
      return
    }
    case 'drunk': {
      const e = ents.get(m.id)
      if (e) e.pose.drunkUntil = performance.now() + DRUNK_MS
      set({ drunk: { ...get().drunk, [m.id]: true } })
      clearTimeout(sober.get(m.id))
      sober.set(m.id, setTimeout(() => { sober.delete(m.id); const { [m.id]: _, ...rest } = get().drunk; set({ drunk: rest }) }, DRUNK_MS))
      return
    }
    case 'reload': {
      const e = ents.get(m.id)
      if (!e) return
      e.pose.reloadAt = performance.now()
      e.pose.reloadUntil = e.pose.reloadAt + m.ms
      return
    }
    case 'fireworkSpots':
      set({ fwSpots: m.spots })
      return
    case 'pets':
      if (edit()[m.id]) edit()[m.id] = { ...edit()[m.id], pets: m.pets }
      if (m.id === s.myId) set({ pets: m.pets })
      return
    case 'contacts':
      set({ contacts: m.contacts })
      return
    case 'moments':
      set({ moments: m.on })
      return
    case 'outfits':
      set({ outfits: m.outfits })
      return
    case 'spun':
      return spun(m)
    case 'prize':
      return won(m)
    case 'offer':
      if (s.blocked.includes(m.from)) return send({ t: 'take', from: m.from, ok: false })
      if (s.items.includes(m.item) && !isCounted(m.item)) return send({ t: 'take', from: m.from, ok: false, has: true })
      blip('ping')
      set({ offers: [...s.offers.filter((a) => a.from !== m.from), { from: m.from, item: m.item, until: Date.now() + 18000 }].slice(-3) })
      return
    case 'gift':
      if (s.blocked.includes(m.from)) return send({ t: 'takeGift', from: m.from, ok: false })
      blip('ping')
      set({ gifts: [...s.gifts.filter((a) => a.from !== m.from), { from: m.from, key: m.key, wrap: m.wrap, buy: m.buy, until: Date.now() + 18000 }].slice(-3) })
      return
    case 'unwrap':
      reveal({ kind: 'gift', key: m.key, title: nameOf(m.key), sub: `A gift from ${m.from}` })
      return
    case 'rich':
      set({ rich: m.list })
      return
    case 'gifted':
      blip('good')
      toast(m.paid ? `${s.players[m.to]?.name ?? 'They'} accepted your gift, the ${saidOf(m.key)}. You paid ${m.paid.toLocaleString('en-IN')} coins.` : `${s.players[m.to]?.name ?? 'They'} took your ${saidOf(m.key)}. It is theirs now.`)
      return
    case 'gave':
      blip('good')
      toast(`${s.players[m.to]?.name ?? 'They'} took your ${ITEMS[m.item].name.toLowerCase()}`)
      // Counts come from the server, which already took one off
      if (!keepsCopy(m.item) && !isCounted(m.item)) {
        if (s.hold === m.item) hopOff()
        dropItem(m.item)
      }
      return
    case 'chat': {
      if (s.blocked.includes(m.id)) return
      const { t: _t, ...line } = m
      addLine(line)
      typer(m.id, false)
      bubble(m.id, m.text)
      return
    }
    case 'drone':
      if (m.id !== me.id) gotDrone(m.id, m.p)
      return
    case 'typing':
      if (!s.blocked.includes(m.id)) typer(m.id, m.on)
      return
    case 'dm':
    case 'dmNo':
    case 'dmPage':
    case 'dmMsg':
    case 'dmImg':
    case 'dmRead':
    case 'dmChats':
    case 'dmType':
      return gotDm(m)
    case 'social':
      return gotFeed(m)
    case 'ask':
      if (s.blocked.includes(m.from)) return send({ t: 'answer', from: m.from, ok: false })
      blip('ping')
      set({ asks: [...s.asks.filter((a) => a.from !== m.from), { from: m.from, kind: m.kind, until: Date.now() + 18000 }].slice(-3) })
      return
    case 'pod':
      set({ pod: m.pod })
      return
    case 'invCrew': {
      const had = s.invCrew
      set({ invCrew: m.crew })
      // Just joined: the game opens, over whatever was on screen
      if (m.crew && !had && !(s.modal?.k === 'arcade' && s.modal.game === 'invaders')) set({ modal: { k: 'arcade', game: 'invaders' }, phone: null, bag: false, emotes: false, typing: false })
      return
    }
    case 'inv':
      crewNews.hear?.(m)
      return
    case 'invAsk':
      if (s.blocked.includes(m.from)) return
      blip('ping')
      set({ invAsks: [...s.invAsks.filter((a) => a.from !== m.from), { from: m.from, until: Date.now() + INV_ASK_MS }].slice(-3) })
      return
    case 'tentAsk':
      if (s.blocked.includes(m.from)) return send({ t: 'tentLet', from: m.from, ok: false })
      blip('ping')
      set({ asks: [...s.asks.filter((a) => a.from !== m.from), { from: m.from, kind: 'tent' as const, until: Date.now() + 40000 }].slice(-3) })
      return
    case 'potAsk':
      if (s.blocked.includes(m.from)) return send({ t: 'potLet', id: m.id, from: m.from, ok: false })
      blip('ping')
      set({ asks: [...s.asks.filter((a) => a.from !== m.from), { from: m.from, kind: 'pot' as const, pot: m.id, until: Date.now() + 40000 }].slice(-3) })
      return
    case 'podInvite':
      if (s.blocked.includes(m.from)) return
      blip('ping')
      set({ asks: [...s.asks.filter((a) => a.from !== m.from), { from: m.from, kind: 'booth' as const, until: Date.now() + 30000 }].slice(-3) })
      return
    case 'kissAsk':
      if (s.blocked.includes(m.from)) return send({ t: 'kissAnswer', from: m.from, ok: false })
      blip('ping')
      set({ asks: [...s.asks.filter((a) => a.from !== m.from), { from: m.from, kind: m.how, until: Date.now() + 18000 }].slice(-3) })
      return
    case 'kiss':
      // Both turn to each other at the same moment
      kissing(s.myId, m.with, m.how)
      kiss(m.how)
      if (m.how === 'kiss' && s.phone === 'camera' && s.selfie) toast('Kiss! Take the photo now.')
      return
    case 'kissing':
      return m.end ? kissOver(m.a, m.b) : kissing(m.a, m.b, m.how)
    case 'lean':
      return set({ links: s.links.map((l) => (l.leader === m.leader && l.follower === m.follower ? { ...l, lean: m.lean } : l)) })
    case 'rideWith':
      return rideWith(m)
    case 'link':
      if (m.link.follower === s.myId) { hopOff(); if (m.link.kind === 'ride') { leaveSeat(true); set({ fly: false, phone: s.phone === 'map' ? null : s.phone }) } }
      set({ links: [...s.links, m.link], asks: s.asks.filter((a) => a.from !== m.link.leader), following: m.link.follower === s.myId ? null : s.following })
      return
    case 'unlink':
      for (const l of s.links) if (l.follower === m.follower) kissOver(l.leader, l.follower)
      set({ links: s.links.filter((l) => l.follower !== m.follower) })
      return
    case 'wish':
      set({ wishes: [...s.wishes, m.wish].slice(-150) })
      return
    case 'unwish':
      set({ wishes: s.wishes.filter((w) => w.id !== m.id) })
      return
    case 'scores':
      set({ scores: { ...s.scores, [m.game]: m.top ?? [] } })
      return
    case 'blastWinners':
      set({ blastWinners: m.winners ?? [] })
      break
    case 'warInvite':
      if (s.blocked.includes(m.from)) return
      blip('ping')
      set({ warInvites: [...s.warInvites.filter((a) => a.from !== m.from), { from: m.from, pod: m.pod, until: Date.now() + 30000 }].slice(-3) })
      return
    case 'warTop':
      set({ warTop: m.top ?? [] })
      return
    case 'snap':
      set({ snaps: [...s.snaps, m.snap].slice(-60) })
      if (!m.snap.mine) {
        blip('ping')
        notify(m.snap.everyone ? `${m.snap.from} posted a snap` : `${m.snap.from} sent you a snap`)
      }
      return
    case 'unsnap':
      set({ snaps: s.snaps.filter((x) => x.id !== m.id) })
      return
    case 'snapLikes':
      set({ snaps: s.snaps.map((x) => (x.id === m.id ? { ...x, likes: m.likes, ...(m.liked !== undefined && { liked: m.liked }) } : x)) })
      if (m.by) { notify(`❤ ${m.by} liked your snap`); blip('ping') }
      return
    case 'wellbeing':
      set({ well: m.well })
      return
    case 'snapWho':
      set({ snapWho: { id: m.id, views: m.views, likes: m.likes } })
      return
    case 'snapViews':
      set({ snaps: s.snaps.map((x) => (x.id === m.id && x.mine ? { ...x, mine: { ...x.mine, views: m.views } } : x)) })
      return
    case 'snapReply':
      blip('ping')
      notify(`${m.reply.from} replied to your snap`)
      set({ snaps: s.snaps.map((x) => (x.id === m.id && x.mine ? { ...x, mine: { ...x.mine, replies: [...x.mine.replies, m.reply].slice(-50) } } : x)), freshReplies: [...new Set([...s.freshReplies, m.id])] })
      return
    case 'wall':
      set({ wall: m.items })
      return
    case 'wallImg':
      set({ wallImgs: { ...s.wallImgs, [m.id]: m.img } })
      return
    case 'snapImg':
      set({ snapImgs: { ...s.snapImgs, [m.id]: m.img } })
      return
    case 'super':
      set({ supers: [...s.supers, m.sc].slice(-12) })
      addLine({ id: '', name: '', text: `${m.sc.name} sent a super chat: ${m.sc.text}`, system: true })
      return
    case 'unsuper':
      set({ supers: s.supers.filter((x) => x.id !== m.id) })
      return
    case 'coins':
      return gotCoins(m)
    case 'festive':
      return set({ festive: m.card })
    case 'ruai':
      return setRuai(m.phase)
    case 'plate':
      if (edit()[m.id]) edit()[m.id] = { ...edit()[m.id], plate: m.plate }
      return gotPlate(m.id, m.plate)
    case 'thleng':
      return setThleng(m.state)
    case 'myThleng':
      return gotThleng(m)
    case 'owned': {
      const fresh = m.items.filter((k) => !s.owned.includes(k))
      // A bought toy that was given away leaves the bag, and the hand
      const kept = s.items.filter((i) => !ITEM_PRICE[i] || m.items.includes(i))
      if (s.hold && !kept.includes(s.hold)) { hopOff(); set({ hold: null }) }
      set({ owned: m.items, items: [...kept, ...fresh.filter((k) => isItem(k) && !kept.includes(k)) as ItemId[]] })
      saveLocal('owned', m.items)
      saveLocal('items', get().items)
      if (fresh.includes(HIKE_BAG) && s.me) {
        // Onto your back, unless you wear another bag already
        const look = { ...s.me.look, bag: 'hiking' as const }
        if (s.me.look.bag === 'none' && !s.me.look.legend) send({ t: 'look', name: s.me.name, look })
        toast('Your hiking bag has room for 20 things, and for 30 sticks of firewood.')
      }
      return
    }
    case 'topups':
      for (const t of m.topups) {
        const was = s.topups.find((x) => x.id === t.id)
        if (was?.status === 'waiting' && t.status === 'refused') toast(`Top-up ${t.id} was not approved. Message us if that is wrong.`)
      }
      set({ topups: m.topups, daily: m.daily })
      return
    case 'war':
      return warNews(m.war)
    case 'warHit':
      return fought(m)
    case 'order':
      return void openCheckout(m)
    case 'buyFailed':
      return buyFailed()
    case 'stream':
      set({ stream: m.id })
      return
    case 'pin':
      set({ pin: m.pin })
      return
    case 'music':
      set({ music: { now: m.now, queue: m.queue } })
      return
    case 'otb':
      set({ otbPaused: m.paused })
      return
    case 'noVehicles':
      gotZone(m.on)
      return
    case 'skyPick':
      set({ skyPick: m.pick })
      return
    case 'floor': return gotFloor(m.on)
    case 'speaker':
    case 'speakerGone':
    case 'speakerRoom':
    case 'speakerOut':
    case 'speakerAsk': return gotSpeaker(m)
    case 'floorOver': return gotFloorOver(m)
    case 'floorGift': return gotFloorGift(m)
    case 'line': return gotLine(m)
    case 'landed': return gotLanded(m)
    case 'stood': return gotStood(m)
    case 'lost': return gotLost(m.why)
    case 'scooped': return gotScooped(m)
    case 'dive': return gotDive(m)
    case 'bucket': return set({ bucket: m.fish, ...(m.sellAt !== undefined && { fishSellAt: m.sellAt }) })
    case 'craft': return gotCraft(m.c)
    case 'craftGone': return craftGone(m.id)
    case 'boatLine': return set({ boatLine: m.ids })
    case 'camp': return gotCamp(m.camp)
    case 'tentIn': return gotIn(m.id, m.ok)
    case 'potIn': return gotDrink(m.id, m.ok)
    case 'gear': return gotGear(m.gear)
    case 'gearGone': return gearGone(m.ids)
    case 'campGone': return campGone(m.id)
    case 'twig': return gotTwig(m.i, m.up)
    case 'cut': return gotCut(m.i, m.up)
    case 'pile':
      set({ pile: { things: m.things, at: m.at, next: m.next } })
      return
    case 'shows':
      set({ shows: m.shows })
      return
    case 'stage':
      set({ stage: m.stage })
      return
    case 'notice':
      toast(m.text, m.quiet)
      return
    case 'rider': return gotRider(m.card)
    case 'riders': return set({ riders: m.n })
    case 'jobs': return gotOffers(m.jobs)
    case 'job': return gotJob(m.job)
    case 'jobAt': return gotJobAt(m)
    case 'jobNews': return gotJobNews(m)
    case 'jobRated': return gotRated(m.id)
    case 'jobDone': return gotJobDone(m)
    case 'biz':
      return gotBiz(m)
    case 'adminAlert':
      return gotAdminAlert(m)
  }
}

/** The count of a one-time thing decides whether it sits in the bag, and in the hand. */
function haveStock(item: StockItem, n: number) {
  const s = get()
  if (n > 0 && !s.items.includes(item)) set({ items: [...s.items, item] })
  if (n <= 0 && s.items.includes(item)) {
    const drop = () => { const t = get(); if ((t.stock[item] ?? 0) > 0) return; set({ items: t.items.filter((i) => i !== item), hold: t.hold === item ? null : t.hold }) }
    // The last zozial stays in the hand until the drag and the exhale are over
    if (item === 'zozial' && s.hold === item) setTimeout(drop, 3700)
    else drop()
  }
}
