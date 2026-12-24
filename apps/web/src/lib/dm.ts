import { type AvatarLook, type DmChat, type DmMsg, type DmQuote, type DmServerMsg, type PlayerInfo, unpackLook } from '@winter-fest/shared'
import { create } from 'zustand'
import { blip } from './audio.ts'
import { send } from './net.ts'
import { get, notify, set, toast } from './store.ts'

/** Private chats as this phone knows them. The server keeps them, see dms.ts there. */
interface Thread { msgs: DmMsg[]; more: boolean }
/** On its way: shown at once, and taken out when the server's own copy arrives. */
export interface Sending { k: string; tag: string; text: string; ts: number; img?: string; ratio?: number; re?: DmQuote; failed?: boolean }
interface State {
  chats: DmChat[]
  threads: Record<string, Thread>
  /** Who is writing to you right now. */
  typing: Record<string, true>
  /** Photos fetched so far. Null means it is gone. */
  imgs: Record<number, string | null>
  sending: Sending[]
  /** The chat on screen. */
  open: string | null
}
export const useDm = create<State>(() => ({ chats: [], threads: {}, typing: {}, imgs: {}, sending: [], open: null }))
const dm = useDm.getState
const put = useDm.setState

/** Gone to the camera from a chat: what was being answered there, and the photo once it is taken. */
interface Trip { tag: string; reply: DmQuote | null; photo?: { img: string; ratio: number }; back?: boolean }
let trip: Trip | null = null
export function toCamera(tag: string, reply: DmQuote | null) {
  trip = { tag, reply }
  set({ phone: 'camera', chatTo: null })
}
/** Whether the camera was opened from a chat. */
export const forChat = () => !!trip && !trip.back
/** Back to that chat, with a photo or without. */
export function fromCamera(photo?: Trip['photo']) {
  if (!trip) return
  Object.assign(trip, { photo, back: true })
  openDm(trip.tag)
}
/** The camera was put away some other way. */
export const cameraClosed = () => { if (!trip?.back) trip = null }
export function takeTrip(tag: string): Trip | null {
  const t = trip?.back && trip.tag === tag ? trip : null
  if (trip?.back) trip = null
  return t
}

/** Bots have no tag, and go by their id. */
export const tagOf = (p: Pick<PlayerInfo, 'id' | 'tag'>) => p.tag || p.id
/** Opens the private chat with somebody, by their tag. */
export const openDm = (tag: string) => set({ dmWith: tag, phone: 'messages', modal: null })
/** The same for a player who is here. */
export function openDmWith(id: string | undefined) {
  const p = id ? get().players[id] : undefined
  if (p) openDm(tagOf(p))
}

const looks = new Map<string, AvatarLook>()
/** A packed look, unpacked once, so a face is not drawn again each time the list changes. */
export function lookOf(packed: string | null | undefined): AvatarLook | undefined {
  if (!packed) return
  let l = looks.get(packed)
  if (!l) looks.set(packed, (l = unpackLook(packed)))
  return l
}

/** The badge on the phone, and people blocked on an earlier visit. */
function setChats(chats: DmChat[]) {
  put({ chats })
  const unreadDm = chats.reduce((n, c) => n + (c.blocked ? 0 : c.unread), 0)
  if (get().unreadDm !== unreadDm) set({ unreadDm })
}
const edit = (tag: string, change: Partial<DmChat>) => setChats(dm().chats.map((c) => (c.tag === tag ? { ...c, ...change } : c)))

export function gotChats(chats: DmChat[]) {
  setChats(chats)
  const tags = new Set(chats.filter((c) => c.blocked).map((c) => c.tag))
  if (tags.size) {
    const { players, blocked } = get()
    const more = Object.values(players).filter((p) => tags.has(p.tag) && !blocked.includes(p.id)).map((p) => p.id)
    if (more.length) set({ blocked: [...blocked, ...more] })
  }
  // Deleted here or in another tab: nothing of it stays
  const live = new Set(chats.filter((c) => c.last).map((c) => c.tag))
  put((s) => ({ threads: Object.fromEntries(Object.entries(s.threads).filter(([t]) => live.has(t))) }))
}
export const blockedTag = (tag: string) => tag !== '' && dm().chats.some((c) => c.blocked && c.tag === tag)

let wallet = ''
/** Back in, maybe as someone else, maybe after a while. */
export function dmWelcome(chats: DmChat[], who: string) {
  if (wallet && wallet !== who) put({ threads: {}, imgs: {}, sending: [], typing: {} })
  wallet = who
  gotChats(chats)
  const { open, sending } = dm()
  put((s) => ({ threads: open && s.threads[open] ? { [open]: s.threads[open] } : {} }))
  if (open) send({ t: 'dmGet', tag: open })
  // The server knows a message it already has by its key
  for (const m of sending) if (!m.failed) post(m)
}

/** The person has this chat in front of them. */
const looking = (tag: string) => get().phone === 'messages' && dm().open === tag && document.visibilityState === 'visible'
export function markRead(tag: string) {
  const c = dm().chats.find((x) => x.tag === tag)
  if (!c?.unread || !c.last || !looking(tag)) return
  send({ t: 'dmRead', tag, id: c.last.id })
  edit(tag, { unread: 0 })
}
document.addEventListener('visibilitychange', () => { const { open } = dm(); if (open) markRead(open) })

function post(m: Sending) {
  send({ t: 'dm', to: m.tag, text: m.text, k: m.k, ...(m.img && { img: m.img, ratio: m.ratio }), ...(m.re && { re: m.re.id }) })
  setTimeout(() => fail(m.k, m.ts), 12_000)
}
function fail(k: string, ts?: number) {
  if (dm().sending.some((m) => m.k === k && !m.failed && (ts === undefined || m.ts === ts))) put((s) => ({ sending: s.sending.map((m) => (m.k === k ? { ...m, failed: true } : m)) }))
}
export function say(tag: string, m: Pick<Sending, 'text' | 'img' | 'ratio' | 're'>) {
  const out: Sending = { ...m, tag, k: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, ts: Date.now() }
  put((s) => ({ sending: [...s.sending, out] }))
  post(out)
  typedAt = 0
}
export function sayAgain(m: Sending) {
  const out = { ...m, failed: false, ts: Date.now() }
  put((s) => ({ sending: [...s.sending.filter((x) => x.k !== m.k), out] }))
  post(out)
}
export const forget = (k: string) => put((s) => ({ sending: s.sending.filter((m) => m.k !== k) }))

let typedAt = 0
/** Tells them you are writing, now and then while you do. */
export function noteTyping(tag: string) {
  const now = Date.now()
  if (now - typedAt < 2500) return
  typedAt = now
  send({ t: 'dmType', tag })
}
const quiet = new Map<string, ReturnType<typeof setTimeout>>()
function typing(tag: string, on: boolean) {
  clearTimeout(quiet.get(tag))
  if (on) quiet.set(tag, setTimeout(() => typing(tag, false), 4500))
  if (on === !!dm().typing[tag]) return
  const { [tag]: _, ...rest } = dm().typing
  put({ typing: on ? { ...rest, [tag]: true } : rest })
}

const asked = new Map<number, number>()
/** Photos stay in memory while they are few, so a long chat does not weigh a phone down. */
const PHOTOS = 24
export function wantPhoto(id: number) {
  const now = Date.now()
  if (dm().imgs[id] !== undefined || now - (asked.get(id) ?? 0) < 4000) return
  asked.set(id, now)
  send({ t: 'dmImg', id })
}

export const older = (tag: string) => { const first = dm().threads[tag]?.msgs[0]; if (first) send({ t: 'dmGet', tag, before: first.id }) }
export function react(tag: string, m: DmMsg, emoji: string) {
  const my = m.my === emoji ? undefined : emoji
  change(tag, { ...m, my })
  send({ t: 'dmReact', id: m.id, emoji: my ?? null })
  blip('tap')
}
function change(tag: string, msg: DmMsg) {
  const t = dm().threads[tag]
  // An answer to it shows the change too
  if (t) put((s) => ({ threads: { ...s.threads, [tag]: { ...t, msgs: t.msgs.map((m) => (m.id === msg.id ? msg : msg.gone && m.re?.id === msg.id ? { ...m, re: { ...m.re, text: '', img: false, gone: true } } : m)) } } }))
  const c = dm().chats.find((x) => x.tag === tag)
  if (c?.last?.id === msg.id) edit(tag, { last: msg })
}

/** Blocks somebody for good, in the fest and in Messages, or lets them back. */
export function block(tag: string, on: boolean, name: string) {
  const id = Object.values(get().players).find((p) => tagOf(p) === tag)?.id
  if (id) set((s) => ({ blocked: on ? [...s.blocked.filter((b) => b !== id), id] : s.blocked.filter((b) => b !== id) }))
  send({ t: 'dmChat', tag, do: on ? 'block' : 'unblock' })
  toast(on ? `${name} is blocked. Undo it in Messages or in phone settings.` : `${name} can reach you again.`)
}

const told = new Map<number, number>()
/** What a new message is, for the pop-up. */
const news = (name: string, m: DmMsg) => (m.re?.mine ? `${name} replied to your message${m.img ? ' with a photo' : ''}` : m.img ? `${name} sent you a photo` : `New message from ${name}`)

export function gotDm(m: DmServerMsg) {
  switch (m.t) {
    case 'dmChats': return gotChats(m.chats)
    case 'dmType': return blockedTag(m.tag) ? undefined : typing(m.tag, true)
    case 'dmNo': return fail(m.k)
    case 'dmMsg': {
      change(m.tag, m.msg)
      if (!m.reacted || looking(m.tag) || blockedTag(m.tag)) return
      // Someone trying out one emoji after another is told once
      const now = Date.now()
      if (now - (told.get(m.msg.id) ?? 0) < 60_000) return
      told.set(m.msg.id, now)
      blip('ping')
      return notify(`${dm().chats.find((c) => c.tag === m.tag)?.name ?? 'Someone'} reacted ${m.msg.their} to your message`)
    }
    case 'dmRead': {
      const c = dm().chats.find((x) => x.tag === m.tag)
      if (!m.mine) return edit(m.tag, { read: m.id })
      if (c?.last && m.id >= c.last.id && c.unread) edit(m.tag, { unread: 0 })
      return
    }
    case 'dmImg': {
      const imgs = { ...dm().imgs, [m.id]: m.img }
      const keys = [...asked.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id).filter((id) => typeof imgs[id] === 'string')
      for (const id of keys.slice(0, Math.max(0, keys.length - PHOTOS))) { delete imgs[id]; asked.delete(id) }
      return put({ imgs })
    }
    case 'dmPage': {
      const was = dm().threads[m.tag]
      const msgs = m.before ? [...m.msgs, ...(was?.msgs ?? []).filter((x) => x.id >= m.before!)] : m.msgs
      return put((s) => ({ threads: { ...s.threads, [m.tag]: { msgs, more: m.more } } }))
    }
    case 'dm': {
      const { chat, k } = m
      const last = chat.last
      setChats([chat, ...dm().chats.filter((c) => c.tag !== chat.tag)])
      const t = dm().threads[chat.tag]
      if (t && last && !t.msgs.some((x) => x.id === last.id)) put((s) => ({ threads: { ...s.threads, [chat.tag]: { ...t, msgs: [...t.msgs, last] } } }))
      if (k) {
        const mine = dm().sending.find((x) => x.k === k)
        // Your own photo is here already
        if (mine?.img && last) { asked.set(last.id, Date.now()); put((s) => ({ imgs: { ...s.imgs, [last.id]: mine.img! } })) }
        forget(k)
      }
      if (!last || last.mine) return
      typing(chat.tag, false)
      if (looking(chat.tag)) return markRead(chat.tag)
      blip('ping')
      // The list of chats shows it by itself
      if (get().phone !== 'messages' || dm().open) notify(news(chat.name, last))
    }
  }
}
