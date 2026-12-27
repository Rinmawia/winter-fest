import type { FeedClientMsg, FeedComment, FeedNews, FeedPost, FeedProfile, FeedServerMsg, FeedShow, FeedWho, PeopleOf } from '@winter-fest/shared'
import { create } from 'zustand'
import { blip } from './audio.ts'
import { blockedTag } from './dm.ts'
import { send } from './net.ts'
import { get, notify, set, toast } from './store.ts'

/** The feed as this phone knows it. The server keeps it, see feed.ts there. */
export type FeedPage = { k: 'profile'; tag: string } | { k: 'news' } | { k: 'post'; id: number } | { k: 'people'; of: PeopleOf; key: string }
interface Listing { ids: number[]; more: boolean }
interface State {
  tab: 'snaps' | 'feed'
  show: FeedShow
  /** Pages opened over the two tabs, the last one on top. */
  stack: FeedPage[]
  lists: Partial<Record<FeedShow, Listing>>
  /** Somebody posted since that list was fetched. */
  fresh: Partial<Record<FeedShow, boolean>>
  /** Null means it is gone. */
  posts: Record<number, FeedPost | null>
  who: Record<string, FeedWho>
  /** Null means there is no such person, for you. */
  profiles: Record<string, (FeedProfile & Partial<Listing>) | null>
  comments: Record<number, { list: FeedComment[]; more: boolean }>
  /** Followers and the like, by peopleKey. */
  people: Record<string, string[]>
  news: { list: FeedNews[]; more: boolean } | null
  unread: number
}
const EMPTY = { stack: [], lists: {}, fresh: {}, posts: {}, who: {}, profiles: {}, comments: {}, people: {}, news: null, unread: 0 } satisfies Partial<State>
export const useFeed = create<State>(() => ({ tab: 'snaps', show: 'all', ...EMPTY }))
const feed = useFeed.getState
const put = useFeed.setState

type Bare<M> = M extends FeedClientMsg ? Omit<M, 't'> : never
const say = (m: Bare<FeedClientMsg>) => send({ t: 'social', ...m } as FeedClientMsg)
export const peopleKey = (of: PeopleOf, key: string) => `${of}:${key}`

/** Opens a page over the tabs, also from outside the Snap app. */
export function openPage(p: FeedPage) {
  put((s) => ({ stack: [...(get().phone === 'snaps' ? s.stack : []), p].slice(-8) }))
  if (get().phone !== 'snaps') set({ phone: 'snaps', modal: null })
}
export const openProfile = (tag: string) => { if (tag) openPage({ k: 'profile', tag }) }
export const closePage = () => put((s) => ({ stack: s.stack.slice(0, -1) }))
export const myTag = () => get().players[get().myId]?.tag ?? ''

/** What was asked with a key, until the server says it is through. */
const waiting = new Map<string, (ok: boolean) => void>()
export const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
function ask(m: Extract<Bare<FeedClientMsg>, { k: string }>, ms: number): Promise<boolean> {
  return new Promise((done) => {
    const end = (ok: boolean) => { clearTimeout(late); waiting.delete(m.k); done(ok) }
    const late = setTimeout(() => { toast('No answer from the fest. Check your connection and try again.'); end(false) }, ms)
    waiting.set(m.k, end)
    say(m)
  })
}
/** With the same `k` a second try never posts twice. */
export const publish = (k: string, img: string, ratio: number, caption: string) => ask({ do: 'post', k, img, ratio, caption }, 25_000)
export const writeComment = (k: string, id: number, text: string, re?: number) => ask({ do: 'comment', k, id, text, ...(re && { re }) }, 12_000)

export const loadFeed = (show: FeedShow, before?: number) => say({ do: 'page', show, ...(before && { before }) })
export const loadProfile = (tag: string, before?: number) => say({ do: 'profile', tag, ...(before && { before }) })
export const loadPost = (id: number) => say({ do: 'one', id })
export const loadComments = (id: number, before?: number) => say({ do: 'comments', id, ...(before && { before }) })
export const loadPeople = (of: PeopleOf, key: string) => say({ do: 'people', of, key })
export const loadNews = (before?: number) => say({ do: 'news', ...(before && { before }) })
export const saveBio = (text: string) => say({ do: 'bio', text })
export const deletePost = (id: number) => say({ do: 'unpost', id })
export const deleteComment = (id: number) => say({ do: 'uncomment', id })

export function likePost(id: number, on: boolean) {
  const p = feed().posts[id]
  if (!p || p.liked === on) return
  edit(id, { liked: on, likes: Math.max(0, p.likes + (on ? 1 : -1)) })
  say({ do: 'like', id, on })
  if (on) blip('ping')
}
export function followTag(tag: string, on: boolean) {
  put((s) => (s.who[tag] ? { who: { ...s.who, [tag]: { ...s.who[tag], on } } } : s))
  say({ do: 'follow', tag, on })
  blip('tap')
}

function edit(id: number, change: Partial<FeedPost>) {
  put((s) => { const p = s.posts[id]; return p ? { posts: { ...s.posts, [id]: { ...p, ...change } } } : s })
}
const meet = (s: State, who: FeedWho[] = []) => (who.length ? { ...s.who, ...Object.fromEntries(who.map((w) => [w.tag, w])) } : s.who)
const add = (s: State, posts: FeedPost[]) => ({ ...s.posts, ...Object.fromEntries(posts.map((p) => [p.id, p])) })
const join = (old: number[] | undefined, posts: FeedPost[], before?: number) => [...(before ? (old ?? []).filter((id) => id >= before) : []), ...posts.map((p) => p.id)]

let wallet = ''
/** Back in, maybe as someone else. */
export function feedWelcome(unread: number, mine: string) {
  if (wallet && wallet !== mine) put({ ...EMPTY })
  wallet = mine
  put({ unread })
}

const NEWS = { follow: 'started following you', like: 'liked your post', comment: 'commented on your post', reply: 'replied to your comment' } as const
export const newsText = (n: FeedNews) => NEWS[n.kind]

export function gotFeed(m: FeedServerMsg) {
  switch (m.is) {
    case 'page':
      return put((s) => ({ who: meet(s, m.who), posts: add(s, m.posts), lists: { ...s.lists, [m.show]: { ids: join(s.lists[m.show]?.ids, m.posts, m.before), more: m.more } }, ...(!m.before && { fresh: { ...s.fresh, [m.show]: false } }) }))
    case 'one':
      return put((s) => ({ who: meet(s, m.who), posts: { ...s.posts, [m.id]: m.post } }))
    case 'profile':
      return put((s) => {
        const was = s.profiles[m.tag]
        const { profile, posts } = m
        return {
          who: meet(s, m.who), posts: posts ? add(s, posts) : s.posts,
          profiles: { ...s.profiles, [m.tag]: profile && { ...profile, ...(posts ? { ids: join(was?.ids, posts, m.before), more: m.more ?? false } : was?.ids && { ids: was.ids, more: was.more }) } },
        }
      })
    case 'new': {
      const mine = m.by === myTag()
      if (mine) { loadFeed('all'); loadFeed('following'); return loadProfile(m.by) }
      if (blockedTag(m.by)) return
      return put((s) => ({ fresh: { ...s.fresh, all: true, ...(s.who[m.by]?.on && { following: true }) } }))
    }
    case 'gone':
      return put((s) => {
        const p = s.posts[m.id]
        const owner = p ? s.profiles[p.by] : null
        return { posts: { ...s.posts, [m.id]: null }, ...(p && owner && { profiles: { ...s.profiles, [p.by]: { ...owner, posts: Math.max(0, owner.posts - 1) } } }), ...(s.news && { news: { ...s.news, list: s.news.list.filter((n) => n.post !== m.id) } }) }
      })
    case 'likes': return edit(m.id, { likes: m.likes, ...(m.liked !== undefined && { liked: m.liked }) })
    case 'comments':
      return put((s) => ({ who: meet(s, m.who), comments: { ...s.comments, [m.id]: { list: [...(m.before ? (s.comments[m.id]?.list ?? []) : []), ...m.list], more: m.more } } }))
    case 'comment':
      edit(m.id, { comments: m.comments })
      return put((s) => {
        const was = s.comments[m.id]
        return { who: meet(s, m.who), ...(was && !was.list.some((c) => c.id === m.c.id) && { comments: { ...s.comments, [m.id]: { ...was, list: [...was.list, m.c] } } }) }
      })
    case 'uncomment':
      edit(m.id, { comments: m.comments })
      return put((s) => {
        const was = s.comments[m.id]
        return { ...(was && { comments: { ...s.comments, [m.id]: { ...was, list: was.list.filter((c) => !m.ids.includes(c.id)) } } }), ...(s.news && { news: { ...s.news, list: s.news.list.filter((n) => !n.comment || !m.ids.includes(n.comment)) } }) }
      })
    case 'people': return put((s) => ({ who: meet(s, m.who), people: { ...s.people, [peopleKey(m.of, m.key)]: m.who.map((w) => w.tag) } }))
    case 'news':
      return put((s) => ({ who: meet(s, m.who), news: { list: [...(m.before ? (s.news?.list ?? []) : []), ...m.list], more: m.more } }))
    case 'unread': {
      put((s) => ({ who: meet(s, m.who), unread: m.n }))
      if (!m.news) return
      blip('ping')
      // The page of notifications shows it by itself
      const { stack } = feed()
      if (get().phone === 'snaps' && stack.at(-1)?.k === 'news') return loadNews()
      return notify(`${m.who?.[0]?.name ?? 'Someone'} ${newsText(m.news)}`)
    }
    case 'done': return waiting.get(m.k)?.(m.ok)
  }
}
