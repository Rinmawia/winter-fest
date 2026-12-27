import { FEED, type FeedComment, type FeedPost, type FeedShow, type FeedWho, POST_SHAPE, type PeopleOf } from '@winter-fest/shared'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type React from 'react'
import { lookOf, openDm } from '../lib/dm.ts'
import {
  type FeedPage, closePage, deleteComment, deletePost, followTag, likePost, loadComments, loadFeed, loadNews, loadPeople, loadPost, loadProfile, myTag, newKey, newsText, openPage, openProfile, peopleKey, publish, saveBio, useFeed, writeComment,
} from '../lib/feed.ts'
import { savePhoto, sharePhoto } from '../lib/photo.ts'
import { set, toast, useStore } from '../lib/store.ts'
import { Face } from './Face.tsx'
import { Icon } from './Icon.tsx'
import { Sure, Tray } from './Messages.tsx'

const src = (pic: string) => `/api/pic/${pic}`
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`
/** How long ago, as short as it gets. */
function since(ts: number) {
  const m = Math.floor((Date.now() - ts) / 60_000)
  if (m < 1) return 'now'
  if (m < 60) return `${m}m`
  if (m < 1440) return `${Math.floor(m / 60)}h`
  return m < 10_080 ? `${Math.floor(m / 1440)}d` : `${Math.floor(m / 10_080)}w`
}
const useWho = (tag: string): FeedWho => useFeed((s) => s.who[tag]) ?? { tag, name: 'Someone', look: null }
const useOnline = () => useStore((s) => s.conn === 'online')
const Who = ({ w, size }: { w: FeedWho; size: number }) => <Face name={w.name} look={lookOf(w.look)} size={size} />

/** Asks for the next page when it scrolls into view. `at` changes with every page that came. */
function More({ at, load }: { at: number; load: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const run = useRef(load)
  run.current = load
  useEffect(() => {
    const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) run.current() }, { rootMargin: '300px' })
    o.observe(ref.current!)
    return () => o.disconnect()
  }, [at])
  return <div ref={ref} className="feed-more" role="status">Loading…</div>
}

function Follow({ w, back }: { w: FeedWho; back?: boolean }) {
  if (!w.tag || w.tag === myTag()) return null
  return <button className={w.on ? 'feed-follow on' : 'feed-follow'} aria-pressed={!!w.on} aria-label={w.on ? `Stop following ${w.name}` : `Follow ${w.name}`} onClick={() => followTag(w.tag, !w.on)}>{w.on ? 'Following' : back ? 'Follow back' : 'Follow'}</button>
}

/** The Feed tab: everybody's posts, or those of the people you follow. */
export function FeedTab() {
  const show = useFeed((s) => s.show)
  const list = useFeed((s) => s.lists[s.show])
  const fresh = useFeed((s) => s.fresh[s.show])
  const online = useOnline()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (online) loadFeed(show) }, [show, online])
  const pick = (to: FeedShow) => { useFeed.setState({ show: to }); box.current?.scrollTo(0, 0) }
  return (
    <>
      <div className="dm-filters feed-show" role="group" aria-label="Whose posts">
        {(['all', 'following'] as const).map((k) => <button key={k} aria-pressed={show === k} onClick={() => pick(k)}>{k === 'all' ? 'Everyone' : 'Following'}</button>)}
        <button className="feed-new" onClick={() => set({ phone: 'camera', chatTo: null })}><Icon n="plus" size={16} />Post</button>
      </div>
      <div className="feed" ref={box}>
        {fresh && <button className="feed-fresh" onClick={() => { loadFeed(show); box.current?.scrollTo({ top: 0, behavior: 'smooth' }) }}>New posts</button>}
        {!list && <p className="feed-note">Loading…</p>}
        {list && !list.ids.length && <p className="feed-note">{show === 'all' ? 'No posts yet. Take a photo and post the first one.' : 'Posts from people you follow show up here. Tap a name under Everyone to open a profile.'}</p>}
        {list?.ids.map((id) => <Post key={id} id={id} />)}
        {list?.more && <More at={list.ids.length} load={() => loadFeed(show, list.ids.at(-1))} />}
      </div>
    </>
  )
}

function Post({ id }: { id: number }) {
  const p = useFeed((s) => s.posts[id])
  return p ? <PostCard p={p} /> : null
}

const TWICE_MS = 320
function PostCard({ p, onDelete }: { p: FeedPost; onDelete?: () => void }) {
  const w = useWho(p.by)
  const [menu, setMenu] = useState(false)
  const [comments, setComments] = useState(false)
  /** Where the heart bursts, in percent. A new `n` plays it again. */
  const [burst, setBurst] = useState<{ x: number; y: number; n: number } | null>(null)
  const last = useRef(0)
  const tap = (e: React.MouseEvent) => {
    const twice = e.timeStamp - last.current < TWICE_MS
    last.current = twice ? 0 : e.timeStamp
    if (!twice) return
    const r = e.currentTarget.getBoundingClientRect()
    setBurst((b) => ({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100, n: (b?.n ?? 0) + 1 }))
    // Twice only ever gives a heart, as on Instagram
    likePost(p.id, true)
  }
  return (
    <article className="post">
      <header>
        <button className="post-by" onClick={() => openProfile(p.by)}><Who w={w} size={36} /><b>{w.name}</b></button>
        {!p.mine && !w.on && <Follow w={w} />}
        <button className="post-dots" aria-label={`More for this post by ${w.name}`} onClick={() => setMenu(true)}><Icon n="more" size={20} /></button>
      </header>
      <div className="post-pic" style={{ aspectRatio: p.ratio }} onClick={tap}>
        <img src={src(p.pic)} alt={p.caption || `Post by ${w.name}`} loading="lazy" draggable={false} />
        {burst && <i key={burst.n} style={{ left: `${burst.x}%`, top: `${burst.y}%` }}><Icon n="heart" size={92} /></i>}
      </div>
      <div className="post-acts">
        <button className={p.liked ? 'liked' : ''} aria-label={p.liked ? 'Unlike' : 'Like'} aria-pressed={p.liked} onClick={() => likePost(p.id, !p.liked)}><Icon n="heart" size={25} /></button>
        <button aria-label="Comments" onClick={() => setComments(true)}><Icon n="chat" size={24} /></button>
        <button aria-label="Share photo" onClick={() => void sharePhoto(src(p.pic), p.caption || `Post by ${w.name}`)}><Icon n="share" size={22} /></button>
      </div>
      <div className="post-words">
        {p.likes > 0 && <button className="post-likes" onClick={() => openPage({ k: 'people', of: 'likes', key: String(p.id) })}>{count(p.likes, 'like')}</button>}
        {p.caption && <p><b>{w.name}</b> {p.caption}</p>}
        {p.comments > 0 && <button className="post-talk" onClick={() => setComments(true)}>{p.comments === 1 ? 'View 1 comment' : `View all ${p.comments.toLocaleString('en-IN')} comments`}</button>}
        <time>{since(p.ts) === 'now' ? 'Just now' : `${since(p.ts)} ago`}</time>
      </div>
      {menu && (
        <Tray label="Post" onClose={() => setMenu(false)}>
          <button onClick={() => { setMenu(false); void savePhoto(src(p.pic)) }}><Icon n="save" size={20} />Save photo</button>
          {!p.mine && <button onClick={() => { setMenu(false); openProfile(p.by) }}><Icon n="user" size={20} />View profile</button>}
          {p.mine && <Sure ask="Delete it for everyone?" run={() => { setMenu(false); deletePost(p.id); onDelete?.() }}>Delete post</Sure>}
        </Tray>
      )}
      {comments && <Comments p={p} onClose={() => setComments(false)} />}
    </article>
  )
}

/** The comments under a post, with the answers to each under it. */
function Comments({ p, onClose }: { p: FeedPost; onClose: () => void }) {
  const talk = useFeed((s) => s.comments[p.id])
  const online = useOnline()
  const [text, setText] = useState('')
  const [re, setRe] = useState<FeedComment | null>(null)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  const key = useRef(newKey())
  useEffect(() => { if (online) loadComments(p.id) }, [p.id, online])
  const { heads, under } = useMemo(() => {
    const under = new Map<number, FeedComment[]>()
    for (const c of [...(talk?.list ?? [])].sort((a, b) => a.id - b.id)) if (c.re) under.set(c.re, [...(under.get(c.re) ?? []), c])
    return { heads: (talk?.list ?? []).filter((c) => !c.re).sort((a, b) => b.id - a.id), under }
  }, [talk])
  const answer = useCallback((c: FeedComment) => { setRe(c); box.current?.focus() }, [])
  const post = async () => {
    if (busy || !text.trim()) return
    setBusy(true)
    const ok = await writeComment(key.current, p.id, text, re?.id)
    setBusy(false)
    if (!ok) return
    key.current = newKey()
    setText('')
    setRe(null)
  }
  return (
    <section className="talk" role="dialog" aria-label="Comments">
      <header><h3>Comments</h3><button aria-label="Close comments" onClick={onClose}><Icon n="close" size={20} /></button></header>
      <ul>
        {!talk && <li className="feed-note">Loading…</li>}
        {talk && !heads.length && <li className="feed-note">No comments yet. Say something nice.</li>}
        {heads.map((c) => <li key={c.id}><Said c={c} onAnswer={answer} />{under.get(c.id)?.map((r) => <Said key={r.id} c={r} onAnswer={answer} small />)}</li>)}
        {talk?.more && <li><More at={heads.length} load={() => loadComments(p.id, heads.at(-1)?.id)} /></li>}
      </ul>
      {re && <ReplyBar c={re} onClose={() => setRe(null)} />}
      <form onSubmit={(e) => { e.preventDefault(); void post() }}>
        <input ref={box} value={text} maxLength={FEED.comment} autoComplete="off" enterKeyHint="send" placeholder={re ? 'Write a reply' : 'Add a comment'} aria-label={re ? 'Your reply' : 'Your comment'} onChange={(e) => setText(e.target.value)} />
        <button aria-label="Post comment" disabled={busy || !text.trim()}><Icon n="send" size={18} /></button>
      </form>
    </section>
  )
}
function ReplyBar({ c, onClose }: { c: FeedComment; onClose: () => void }) {
  const w = useWho(c.by)
  return <p className="talk-re">Replying to {w.name}<button aria-label="Do not reply" onClick={onClose}><Icon n="close" size={16} /></button></p>
}
function Said({ c, onAnswer, small }: { c: FeedComment; onAnswer: (c: FeedComment) => void; small?: boolean }) {
  const w = useWho(c.by)
  const to = useWho(c.to ?? '')
  const [sure, setSure] = useState(false)
  return (
    <div className={small ? 'said small' : 'said'}>
      <button aria-label={`Profile of ${w.name}`} onClick={() => openProfile(c.by)}><Who w={w} size={small ? 26 : 34} /></button>
      <div>
        <p><b>{w.name}</b> {small && c.to && c.to !== c.by && <span className="at">@{to.name} </span>}{c.text}</p>
        <small><time>{since(c.ts)}</time><button onClick={() => onAnswer(c)}>Reply</button>{c.del && <button className={sure ? 'del' : ''} onClick={() => (sure ? deleteComment(c.id) : setSure(true))}>{sure ? 'Tap to delete' : 'Delete'}</button>}</small>
      </div>
    </div>
  )
}

/** A page over the tabs. */
export function FeedPages() {
  const stack = useFeed((s) => s.stack)
  return <>{stack.map((p, i) => <section key={`${i}${p.k}${'tag' in p ? p.tag : 'id' in p ? p.id : 'key' in p ? p.of + p.key : ''}`} className="feed-page" hidden={i < stack.length - 1}><Page p={p} /></section>)}</>
}
function Page({ p }: { p: FeedPage }) {
  switch (p.k) {
    case 'profile': return <Profile tag={p.tag} />
    case 'news': return <News />
    case 'post': return <OnePost id={p.id} />
    case 'people': return <People of={p.of} id={p.key} />
  }
}
const Top = ({ title, children }: { title: string; children?: React.ReactNode }) => <header className="phone-bar"><button aria-label="Back" onClick={closePage}><Icon n="back" /></button><h2>{title}</h2>{children}</header>

function OnePost({ id }: { id: number }) {
  const p = useFeed((s) => s.posts[id])
  const online = useOnline()
  useEffect(() => { if (online) loadPost(id) }, [id, online])
  return <><Top title="Post" /><div className="feed">{p ? <PostCard p={p} onDelete={closePage} /> : <p className="feed-note">{p === null ? 'This post is gone.' : 'Loading…'}</p>}</div></>
}

function Profile({ tag }: { tag: string }) {
  const f = useFeed((s) => s.profiles[tag])
  const posts = useFeed((s) => s.posts)
  const known = useFeed((s) => s.who[tag])
  const here = useStore((s) => Object.values(s.players).find((p) => p.tag === tag))
  const online = useOnline()
  const [bio, setBio] = useState<string | null>(null)
  useEffect(() => { if (online) loadProfile(tag) }, [tag, online])
  const w: FeedWho = known ?? { tag, name: here?.name ?? 'Profile', look: null }
  if (f === null) return <><Top title="Profile" /><p className="feed-note">This profile cannot be opened.</p></>
  const list = (f?.ids ?? []).map((id) => posts[id]).filter((p) => !!p)
  const people = (of: PeopleOf) => () => openPage({ k: 'people', of, key: tag })
  return (
    <>
      <Top title={w.name} />
      <div className="feed profile">
        <div className="profile-top">
          <Face name={w.name} look={here?.look ?? lookOf(w.look)} size={78} />
          <p><b>{(f?.posts ?? 0).toLocaleString('en-IN')}</b><small>{f?.posts === 1 ? 'post' : 'posts'}</small></p>
          <button onClick={people('followers')}><b>{(f?.followers ?? 0).toLocaleString('en-IN')}</b><small>{f?.followers === 1 ? 'follower' : 'followers'}</small></button>
          <button onClick={people('following')}><b>{(f?.following ?? 0).toLocaleString('en-IN')}</b><small>following</small></button>
        </div>
        {bio === null ? f?.bio && <p className="profile-bio">{f.bio}</p> : (
          <form className="profile-edit" onSubmit={(e) => { e.preventDefault(); saveBio(bio); setBio(null) }}>
            <textarea autoFocus rows={3} value={bio} maxLength={FEED.bio} aria-label="Your bio" placeholder="A few words about you" onChange={(e) => setBio(e.target.value)} />
            <div><small>{bio.length}/{FEED.bio}</small><button type="button" className="btn" onClick={() => setBio(null)}>Cancel</button><button className="btn primary">Save</button></div>
          </form>
        )}
        {f && bio === null && (
          <div className="profile-acts">
            {f.mine ? <button className="feed-follow on" onClick={() => setBio(f.bio)}>{f.bio ? 'Edit bio' : 'Add a bio'}</button> : <><Follow w={w} back={f.back} /><button className="feed-follow on" onClick={() => openDm(tag)}>Message</button></>}
          </div>
        )}
        {!f && <p className="feed-note">Loading…</p>}
        {f?.ids && !list.length && !f.more && <p className="feed-note">{f.mine ? 'Your posts show up here. Take a photo and tap Post.' : 'No posts yet.'}</p>}
        <ul className="profile-grid">{list.map((p) => <li key={p.id}><button aria-label={p.caption || 'Open post'} onClick={() => openPage({ k: 'post', id: p.id })}><img src={src(p.pic)} alt="" loading="lazy" /></button></li>)}</ul>
        {f?.more && f.ids && <More at={f.ids.length} load={() => loadProfile(tag, f.ids!.at(-1))} />}
      </div>
    </>
  )
}

const TITLES = { followers: 'Followers', following: 'Following', likes: 'Likes' } as const
function People({ of, id }: { of: PeopleOf; id: string }) {
  const tags = useFeed((s) => s.people[peopleKey(of, id)])
  const online = useOnline()
  useEffect(() => { if (online) loadPeople(of, id) }, [of, id, online])
  return (
    <>
      <Top title={TITLES[of]} />
      <ul className="feed feed-people">
        {!tags && <li className="feed-note">Loading…</li>}
        {tags && !tags.length && <li className="feed-note">{of === 'likes' ? 'No likes yet.' : of === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}</li>}
        {tags?.map((t) => <Person key={t} tag={t} />)}
      </ul>
    </>
  )
}
function Person({ tag }: { tag: string }) {
  const w = useWho(tag)
  return <li><button className="post-by" onClick={() => openProfile(tag)}><Who w={w} size={42} /><b>{w.name}</b></button><Follow w={w} /></li>
}

/** Who followed you, liked your posts, or wrote under them. */
function News() {
  const news = useFeed((s) => s.news)
  const who = useFeed((s) => s.who)
  const online = useOnline()
  useEffect(() => { if (online) loadNews() }, [online])
  return (
    <>
      <Top title="Notifications" />
      <ul className="feed feed-people news">
        {!news && <li className="feed-note">Loading…</li>}
        {news && !news.list.length && <li className="feed-note">Follows, likes, comments and replies show up here.</li>}
        {news?.list.map((n) => {
          const w = who[n.by] ?? { tag: n.by, name: 'Someone', look: null }
          return (
            <li key={n.id} className={n.fresh ? 'fresh' : ''}>
              <button className="news-face" aria-label={`Profile of ${w.name}`} onClick={() => openProfile(n.by)}><Who w={w} size={42} /></button>
              <button className="news-text" onClick={() => (n.post ? openPage({ k: 'post', id: n.post }) : openProfile(n.by))}>
                <span><b>{w.name}</b> {newsText(n)}{n.text && <>: {n.text}</>} <time>{since(n.ts)}</time></span>
                {n.pic && <img src={src(n.pic)} alt="" loading="lazy" />}
              </button>
              {n.kind === 'follow' && <Follow w={w} back />}
            </li>
          )
        })}
        {news?.more && <li><More at={news.list.length} load={() => loadNews(news.list.at(-1)?.id)} /></li>}
      </ul>
    </>
  )
}

/** The part of a photo that a post shows, small enough to send. `at` is 0 for its top and 1 for its bottom. */
function cut(c: HTMLCanvasElement, ratio: number, at: number): string {
  const w = Math.min(c.width, c.height * ratio)
  const h = Math.min(c.height, c.width / ratio)
  const s = document.createElement('canvas')
  s.width = Math.round(Math.min(1080, w))
  s.height = Math.round(s.width / ratio)
  const g = s.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(c, (c.width - w) / 2, (c.height - h) * at, w, h, 0, 0, s.width, s.height)
  for (let q = 0.88; q > 0.2; q -= 0.08) {
    const url = s.toDataURL('image/jpeg', q)
    if (url.length < FEED.img) return url
  }
  return s.toDataURL('image/jpeg', 0.2)
}

/** The page a photo goes through on its way to the feed: which part of it, and a caption. */
export function Compose({ full, img, words, onBack }: { full: HTMLCanvasElement; img: string; words: string; onBack: () => void }) {
  const shape = full.width / full.height
  const tall = shape < POST_SHAPE.usual - 0.01
  const [whole, setWhole] = useState(!tall)
  // Low enough to keep the name and logos at the bottom of a snap
  const [at, setAt] = useState(0.72)
  const [caption, setCaption] = useState(words)
  const [busy, setBusy] = useState(false)
  const key = useRef(newKey()).current
  const drag = useRef<{ y: number; at: number } | null>(null)
  const ratio = whole ? Math.min(POST_SHAPE.most, Math.max(POST_SHAPE.least, shape)) : POST_SHAPE.usual
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || whole) return
    const r = e.currentTarget.getBoundingClientRect()
    setAt(Math.min(1, Math.max(0, d.at - (e.clientY - d.y) / (r.width / shape - r.height))))
  }
  const go = async () => {
    if (busy) return
    setBusy(true)
    const ok = await publish(key, cut(full, ratio, at), ratio, caption)
    setBusy(false)
    if (!ok) return
    toast('Posted to the feed')
    useFeed.setState({ tab: 'feed', show: 'all', stack: [] })
    set({ phone: 'snaps', chatTo: null })
  }
  return (
    <section className="compose" aria-label="New post">
      <header><button aria-label="Back to photo" disabled={busy} onClick={onBack}><Icon n="back" /></button><h2>New post</h2></header>
      <div className="compose-pic">
        <div style={{ aspectRatio: ratio }} className={whole ? '' : 'slides'}
          onPointerDown={(e) => { if (whole) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, at } }}
          onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
          <img src={img} alt="Your post" draggable={false} style={{ objectPosition: `50% ${at * 100}%` }} />
        </div>
      </div>
      {tall && <div className="compose-shape"><span>{whole ? 'The whole photo is posted' : 'Drag the photo to move it'}</span><button className="feed-follow on" aria-pressed={whole} onClick={() => setWhole(!whole)}>{whole ? 'Crop it' : 'Whole photo'}</button></div>}
      <label className="compose-words"><textarea rows={3} value={caption} maxLength={FEED.caption} placeholder="Write a caption" aria-label="Caption" onChange={(e) => setCaption(e.target.value)} /><small>{caption.length}/{FEED.caption}</small></label>
      <button className="pill go wide" disabled={busy} onClick={() => void go()}>{busy ? 'Posting…' : 'Post'}</button>
    </section>
  )
}
