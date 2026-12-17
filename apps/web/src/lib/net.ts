import { type ClientMsg, PARTY, type Pos, ROOM, type ServerMsg } from '@winter-fest/shared'
import PartySocket from 'partysocket'
import * as THREE from 'three'
import { blip } from './audio.ts'
import { getToken } from './cookies.ts'
import { balls, ents, makeEnt, me, syncClock } from './runtime.ts'
import { buyFailed, gotCoins, openCheckout } from './shop.ts'
import { addLine, get, set, toast } from './store.ts'

let ws: PartySocket | null = null
let lastSent = ''
let lastAt = 0

export function send(m: ClientMsg) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m))
}
const r2 = (n: number) => Math.round(n * 100) / 100
const myPos = (): Pos => [r2(me.pos.x), r2(me.pos.y), r2(me.pos.z), r2(me.ry), me.anim]

/** Called every frame; sends at most 12 times a second, and only when something changed. */
export function sendMove(now: number) {
  if (now - lastAt < 80) return
  const p = myPos()
  const k = p.join()
  if (k === lastSent) return
  lastAt = now
  lastSent = k
  send({ t: 'm', p })
}

export function connect() {
  if (ws) return
  ws = new PartySocket({ host: import.meta.env.VITE_PARTY_HOST || location.host, party: PARTY, room: ROOM, maxEnqueuedMessages: 0 })
  ws.addEventListener('open', () => {
    const who = get().me!
    ws!.send(JSON.stringify({ t: 'hello', token: getToken(), name: who.name, look: who.look, p: myPos() } satisfies ClientMsg))
  })
  ws.addEventListener('close', () => {
    if (get().conn !== 'full') set((s) => ({ conn: 'offline', links: [], asks: [], buying: s.buying === 'opening' ? null : s.buying }))
  })
  ws.addEventListener('message', (e) => handle(JSON.parse(e.data as string) as ServerMsg))
}

function handle(m: ServerMsg) {
  const s = get()
  switch (m.t) {
    case 'welcome': {
      syncClock(m.now)
      ents.clear()
      me.id = m.id
      const players = Object.fromEntries(m.players.map(({ p: _p, ...info }) => [info.id, info]))
      for (const p of m.players) if (p.id !== m.id) ents.set(p.id, makeEnt(p.id, p.p))
      lastSent = ''
      // The server may have censored the name. Show what others see.
      const mine = players[m.id]
      set({
        conn: 'online', myId: m.id, players, links: m.links, wishes: m.wishes, scores: m.scores, snaps: m.snaps, supers: m.supers, stream: m.stream, coins: m.coins, wallet: m.wallet, shop: m.shop,
        me: { name: mine.name, look: mine.look },
      })
      if (s.hold) send({ t: 'hold', item: s.hold })
      return
    }
    case 'full':
      set({ conn: 'full' })
      ws?.close()
      return
    case 'join': {
      const { p, ...info } = m.player
      ents.set(info.id, makeEnt(info.id, p))
      set({ players: { ...s.players, [info.id]: info } })
      addLine({ id: '', name: '', text: `${info.name} joined the fest`, system: true })
      return
    }
    case 'leave': {
      const { [m.id]: gone, ...players } = s.players
      ents.delete(m.id)
      set({
        players, asks: s.asks.filter((a) => a.from !== m.id), following: s.following === m.id ? null : s.following, chatTo: s.chatTo === m.id ? null : s.chatTo,
        modal: s.modal?.k === 'player' && s.modal.id === m.id ? null : s.modal,
      })
      if (gone) addLine({ id: '', name: '', text: `${gone.name} left`, system: true })
      return
    }
    case 'look':
      if (s.players[m.id]) set({ players: { ...s.players, [m.id]: { ...s.players[m.id], name: m.name, look: m.look } } })
      if (m.id === s.myId) set({ me: { name: m.name, look: m.look } })
      return
    case 's':
      for (const [id, ...p] of m.p) {
        const e = ents.get(id)
        if (e) e.to = p
      }
      return
    case 'hold':
      if (s.players[m.id]) set({ players: { ...s.players, [m.id]: { ...s.players[m.id], hold: m.item } } })
      return
    case 'throw':
      if (!s.blocked.includes(m.id)) balls.push({ p: new THREE.Vector3(...m.p), v: new THREE.Vector3(...m.v), born: performance.now(), mine: false })
      return
    case 'chat': {
      if (s.blocked.includes(m.id)) return
      const { t: _t, ...line } = m
      addLine(line)
      if (!m.to) set((x) => ({ bubbles: { ...x.bubbles, [m.id]: { text: m.text, until: Date.now() + 6500 } } }))
      else if (m.id !== s.myId) {
        blip('ping')
        if (s.phone !== 'messages') set({ unreadDm: s.unreadDm + 1 })
        if (!s.chatOpen) toast(`${m.name} whispered to you`)
      }
      return
    }
    case 'ask':
      if (s.blocked.includes(m.from)) return send({ t: 'answer', from: m.from, ok: false })
      blip('ping')
      set({ asks: [...s.asks.filter((a) => a.from !== m.from), { from: m.from, kind: m.kind, until: Date.now() + 18000 }].slice(-3) })
      return
    case 'link':
      set({ links: [...s.links, m.link], asks: s.asks.filter((a) => a.from !== m.link.leader), following: m.link.follower === s.myId ? null : s.following })
      return
    case 'unlink':
      set({ links: s.links.filter((l) => l.follower !== m.follower) })
      return
    case 'wish':
      set({ wishes: [...s.wishes, m.wish].slice(-150) })
      return
    case 'unwish':
      set({ wishes: s.wishes.filter((w) => w.id !== m.id) })
      return
    case 'scores':
      set({ scores: { ...s.scores, [m.game]: m.top } })
      return
    case 'snap':
      set({ snaps: [...s.snaps, m.snap].slice(-60) })
      if (m.snap.from !== s.me?.name) {
        blip('ping')
        toast(m.snap.everyone ? `${m.snap.from} posted a snap` : `${m.snap.from} sent you a snap`)
      }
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
    case 'order':
      return void openCheckout(m)
    case 'buyFailed':
      return buyFailed()
    case 'stream':
      set({ stream: m.id, streamState: 'loading' })
      return
    case 'notice':
      toast(m.text)
      return
  }
}
