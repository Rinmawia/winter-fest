/** The feed in the Snap app, end to end. Needs `npm run dev` running. */
import assert from 'node:assert/strict'
import type { FeedClientMsg, FeedServerMsg } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300_000, 7)]).toString('base64')
const img = `data:image/jpeg;base64,${jpeg}`
type Is = FeedServerMsg['is']
type Got<K extends Is> = Extract<FeedServerMsg, { is: K }>
const join = async (name: string, token: string = crypto.randomUUID()) => { const p = new TestPlayer(name, [0, 0, 40, 0, 0], token); await p.ready; return p }
const hear = <K extends Is>(p: TestPlayer, is: K, fits: (m: Got<K>) => boolean = () => true) => p.wait('social', (m) => m.is === is && fits(m as Got<K>)) as unknown as Promise<Got<K>>
const say = (p: TestPlayer, m: FeedClientMsg extends infer M ? (M extends FeedClientMsg ? Omit<M, 't'> : never) : never) => p.send({ t: 'social', ...m } as FeedClientMsg)
const quiet = (p: TestPlayer, is: Is) => assert.ok(!p.log.some((m) => m.t === 'social' && m.is === is), `${p.name} heard ${is}`)
const clear = (...all: TestPlayer[]) => { for (const p of all) p.log.length = 0 }

const [ta, tb] = [crypto.randomUUID(), crypto.randomUUID()]
const a = await join('Ada', ta)
let b = await join('Bo', tb)
const c = await join('Cy')
assert.equal(a.welcome.feedNews, 0)

say(a, { do: 'post', k: 'p1', img, ratio: 0.8, caption: 'first  fuck' })
assert.equal((await hear(a, 'done')).ok, true)
const id = (await hear(b, 'new', (m) => m.by === a.tag)).id
say(a, { do: 'post', k: 'p1', img, ratio: 0.8, caption: 'first' })
assert.equal((await hear(a, 'done')).ok, true)
say(b, { do: 'page', show: 'all' })
const page = await hear(b, 'page')
const post = page.posts.find((p) => p.id === id)!
assert.deepEqual([post.by, post.caption, post.ratio, post.likes, post.liked, post.comments, post.mine], [a.tag, 'first ****', 0.8, 0, false, 0, false])
assert.equal(page.posts.filter((p) => p.by === a.tag).length, 1)
assert.equal(page.who.find((w) => w.tag === a.tag)!.name, 'Ada')
const pic = await fetch(`http://${HOST}/api/pic/${post.pic}`)
assert.deepEqual([pic.status, pic.headers.get('content-type'), (await pic.arrayBuffer()).byteLength], [200, 'image/jpeg', 300_004])
ok('a post arrives once, censored, with its picture')

say(c, { do: 'post', k: 'x', img: 'data:text/html;base64,AAAA', ratio: 1, caption: '' })
assert.equal((await hear(c, 'done')).ok, false)
say(c, { do: 'post', k: 'y', img: `data:image/jpeg;base64,${Buffer.from('<script>').toString('base64')}`, ratio: 1, caption: '' })
assert.equal((await hear(c, 'done')).ok, false)
ok('only photos can be posted')

say(b, { do: 'page', show: 'following' })
assert.deepEqual((await hear(b, 'page')).posts, [])
say(b, { do: 'follow', tag: a.tag, on: true })
const theirs = (await hear(b, 'profile', (m) => m.tag === a.tag)).profile!
assert.deepEqual([theirs.followers, theirs.following, theirs.mine, theirs.back], [1, 0, false, false])
assert.equal((await hear(b, 'profile', (m) => m.tag === b.tag)).profile!.following, 1)
const told = await hear(a, 'unread')
assert.deepEqual([told.n, told.news!.kind, told.news!.by, told.who![0].name], [1, 'follow', b.tag, 'Bo'])
say(b, { do: 'follow', tag: b.tag, on: true })
say(b, { do: 'page', show: 'following' })
assert.deepEqual((await hear(b, 'page')).posts.map((p) => p.id), [id])
say(a, { do: 'bio', text: 'hello  there' })
assert.equal((await hear(a, 'profile')).profile!.bio, 'hello there')
say(b, { do: 'profile', tag: a.tag })
const prof = await hear(b, 'profile', (m) => !!m.posts)
assert.deepEqual([prof.profile!.bio, prof.profile!.posts, prof.posts!.length, prof.who[0].on], ['hello there', 1, 1, true])
say(a, { do: 'profile', tag: b.tag })
assert.equal((await hear(a, 'profile', (m) => m.tag === b.tag)).profile!.back, true)
say(c, { do: 'people', of: 'followers', key: a.tag })
assert.deepEqual((await hear(c, 'people')).who.map((w) => [w.tag, w.on]), [[b.tag, undefined]])
ok('following, counts, bio and who follows')

clear(a, b, c)
say(b, { do: 'like', id, on: true })
assert.deepEqual([(await hear(b, 'likes')).liked, (await hear(a, 'likes')).likes], [true, 1])
assert.equal((await hear(a, 'unread')).news!.kind, 'like')
say(b, { do: 'like', id, on: true })
assert.equal((await hear(b, 'likes')).likes, 1)
say(b, { do: 'like', id, on: false })
assert.equal((await hear(b, 'likes')).likes, 0)
assert.equal((await hear(a, 'unread')).n, 1)
say(b, { do: 'like', id, on: true })
const again = await hear(a, 'unread')
assert.deepEqual([again.n, again.news], [2, undefined])
say(a, { do: 'people', of: 'likes', key: String(id) })
assert.deepEqual((await hear(a, 'people')).who.map((w) => w.name), ['Bo'])
ok('likes count once, and pop up once')

clear(a, b, c)
say(b, { do: 'comment', k: 'c1', id, text: 'nice' })
const first = await hear(a, 'comment')
assert.deepEqual([first.c.text, first.c.del, first.comments], ['nice', true, 1])
assert.equal((await hear(a, 'unread')).news!.kind, 'comment')
say(c, { do: 'comment', k: 'c2', id, text: 'agreed', re: first.c.id })
const answer = (await hear(b, 'comment', (m) => m.c.text === 'agreed')).c
assert.deepEqual([answer.re, answer.to, answer.del], [first.c.id, b.tag, false])
assert.equal((await hear(b, 'unread')).news!.kind, 'reply')
assert.equal((await hear(a, 'unread', (m) => m.news?.text === 'agreed')).news!.kind, 'comment')
// An answer to an answer stands under the same comment, and only its writer hears it as a reply
say(a, { do: 'comment', k: 'c3', id, text: 'thanks', re: answer.id })
assert.equal((await hear(c, 'comment', (m) => m.c.text === 'thanks')).c.re, first.c.id)
assert.equal((await hear(c, 'unread')).news!.kind, 'reply')
say(a, { do: 'comment', k: 'c3', id, text: 'thanks', re: answer.id })
await hear(a, 'done', (m) => m.k === 'c3')
await hear(a, 'done', (m) => m.k === 'c3')
say(c, { do: 'comments', id })
assert.deepEqual((await hear(c, 'comments')).list.map((x) => [x.text, x.del]), [['nice', false], ['agreed', true], ['thanks', false]])
ok('comments and answers')

b.close()
await a.wait('leave')
await wait(1200)
b = await join('Bo', tb)
assert.equal(b.welcome.feedNews, 1)
say(b, { do: 'news' })
const news = await hear(b, 'news')
assert.deepEqual(news.list.map((x) => [x.kind, x.fresh, x.text, x.post, x.pic]), [['reply', true, 'agreed', id, post.pic]])
assert.equal((await hear(b, 'unread')).n, 0)
say(b, { do: 'news' })
assert.equal((await hear(b, 'news')).list[0].fresh, false)
ok('notifications wait for whoever is away, and are seen once opened')

// Only the writer or the owner of the post may delete
clear(a, b, c)
say(b, { do: 'uncomment', id: answer.id })
await wait(300)
quiet(a, 'uncomment')
say(c, { do: 'uncomment', id: answer.id })
assert.deepEqual([(await hear(b, 'uncomment')).ids, (await hear(a, 'uncomment')).comments], [[answer.id], 2])
say(b, { do: 'news' })
assert.deepEqual((await hear(b, 'news')).list, [])
say(b, { do: 'uncomment', id: first.c.id })
const both = await hear(a, 'uncomment')
assert.deepEqual([both.ids.length, both.comments], [2, 0])
say(b, { do: 'comment', k: 'c4', id, text: 'once more' })
const last = (await hear(a, 'comment', (m) => m.c.text === 'once more')).c
say(a, { do: 'uncomment', id: last.id })
assert.deepEqual((await hear(b, 'uncomment', (m) => m.ids.includes(last.id))).comments, 0)
ok('deleting comments and replies, with the notifications about them')

clear(a, b, c)
a.send({ t: 'dmChat', tag: b.tag, do: 'block' })
await a.wait('dmChats')
say(b, { do: 'profile', tag: a.tag })
assert.equal((await hear(b, 'profile')).profile, null)
say(b, { do: 'page', show: 'all' })
assert.ok(!(await hear(b, 'page')).posts.some((p) => p.id === id))
say(b, { do: 'like', id, on: true })
await hear(b, 'gone')
say(b, { do: 'comment', k: 'c5', id, text: 'hey' })
assert.equal((await hear(b, 'done')).ok, false)
say(a, { do: 'profile', tag: a.tag })
assert.equal((await hear(a, 'profile', (m) => !!m.posts)).profile!.followers, 0)
a.send({ t: 'dmChat', tag: b.tag, do: 'unblock' })
await a.wait('dmChats')
ok('a block works both ways and ends the following')

clear(a, b, c)
say(b, { do: 'unpost', id })
await wait(300)
quiet(a, 'gone')
say(a, { do: 'unpost', id })
await hear(c, 'gone')
say(c, { do: 'one', id })
assert.equal((await hear(c, 'one')).post, null)
say(a, { do: 'news' })
assert.ok(!(await hear(a, 'news')).list.some((x) => x.post === id))
ok('only the owner deletes a post, for everyone')

const many = await join('Dee')
clear(c)
for (let i = 0; i < 3; i++) { say(many, { do: 'post', k: `m${i}`, img, ratio: 9, caption: `${i}` }); await hear(many, 'done') }
say(many, { do: 'post', k: 'm3', img, ratio: 1, caption: '' })
assert.equal((await hear(many, 'done')).ok, false)
const key = { authorization: 'Bearer dev' }
const api = `http://${HOST}/parties/festival/main`
const o = await (await fetch(api, { headers: key })).json() as { feed: { posts: { id: number; name: string; caption: string }[] } }
const [top] = o.feed.posts
assert.deepEqual([top.name, top.caption], ['Dee', '2'])
say(c, { do: 'page', show: 'all', before: top.id })
const older = await hear(c, 'page')
assert.deepEqual([older.before, older.posts[0].caption, older.posts[0].ratio], [top.id, '1', 1.91])
await fetch(api, { method: 'POST', headers: { ...key, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'removePost', id: top.id }) })
assert.equal((await hear(c, 'gone')).id, top.id)
ok('posting has a pace, older pages load, and admins can take a post down')
for (const p of [a, b, c, many]) p.close()
process.exit(0)
