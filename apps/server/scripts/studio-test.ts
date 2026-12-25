/** Filmed clips and reels: how they are kept and given out. Run against `npm run dev`. */
import assert from 'node:assert/strict'
import { Anim, MOMENTS, PIECE, type StudioState } from '@winter-fest/shared'
import { HOST, TestPlayer } from './client.ts'

const API = `http://${HOST}/api/studio`
const hub = `http://${HOST}/parties/festival/main`
let n = 0
const ok = (what: string) => console.log(`ok ${++n} ${what}`)

assert.equal((await fetch(`${hub}?studioKey`)).status, 401)
assert.equal((await fetch(`${API}/state`)).status, 401)
assert.equal((await fetch(`${API}/state`, { headers: { 'x-key': crypto.randomUUID() } })).status, 401)
const { key } = await (await fetch(`${hub}?studioKey`, { headers: { authorization: 'Bearer dev' } })).json() as { key: string }
const headers = { 'x-key': key }
const state = async () => await (await fetch(`${API}/state`, { headers })).json() as StudioState
const post = (what: string, body: object) => fetch(`${API}/${what}`, { method: 'POST', headers, body: JSON.stringify(body) })
const before = (await state()).filmed.length
ok('only admins get a key, and nothing opens without one')

const video = crypto.getRandomValues(new Uint8Array(60_000)).reduce((all, b, i) => { all[i] = b; return all }, new Uint8Array(PIECE * 2 + 1234))
video[PIECE] = 77
const still = new Uint8Array(500).fill(5)
const [v, s] = [crypto.randomUUID(), crypto.randomUUID()]
const piece = (f: string, k: number, body: Uint8Array<ArrayBuffer>) => fetch(`${API}/piece/${f}?n=${k}`, { method: 'POST', headers, body })
for (let k = 0; k < 2; k++) assert.equal((await piece(v, k, video.slice(k * PIECE, (k + 1) * PIECE))).status, 200)
assert.equal((await piece(s, 0, still)).status, 200)
const about = { kind: 'reel', secs: 30, clips: 6, video: v, still: s, bytes: video.length + still.length }
assert.equal((await post('filmed', about)).status, 400)
assert.equal((await piece(v, 2, video.slice(2 * PIECE))).status, 200)
assert.equal((await piece('nonsense', 0, still)).status, 400)
assert.equal((await post('filmed', about)).status, 200)
assert.equal((await piece(v, 0, still)).status, 400)
const reel = (await state()).filmed.find((f) => f.video.includes(v))!
assert.equal(reel.kind, 'reel')
assert.equal((await state()).filmed.length, before + 1)
ok('a video counts once all of it arrived, and cannot be changed after that')

const at = `http://${HOST}${reel.video}`
const all = await fetch(at)
assert.equal(all.headers.get('content-type'), 'video/mp4')
assert.deepEqual(new Uint8Array(await all.arrayBuffer()), video)
const part = await fetch(at, { headers: { range: `bytes=${PIECE - 2}-${PIECE + 3}` } })
assert.equal(part.status, 206)
assert.equal(part.headers.get('content-range'), `bytes ${PIECE - 2}-${PIECE + 3}/${video.length}`)
assert.deepEqual(new Uint8Array(await part.arrayBuffer()), video.slice(PIECE - 2, PIECE + 4))
assert.deepEqual(new Uint8Array(await (await fetch(at, { headers: { range: 'bytes=-10' } })).arrayBuffer()), video.slice(-10))
assert.equal((await fetch(at, { headers: { range: 'bytes=99999999-' } })).status, 416)
assert.equal((await fetch(`${API}/file/${crypto.randomUUID()}.mp4`)).status, 404)
ok('it comes back whole or in parts, as video players ask')

assert.equal((await post('job', { ids: [1, 2], reel: true })).status, 400)
await post('beat', { part: 0.5, note: 'not mine' })
assert.notEqual((await state()).job?.note, 'not mine')
await post('drop', { id: reel.id })
assert.equal((await fetch(at)).status, 404)
await post('night', { on: false })
assert.equal((await state()).night, false)
await post('night', { on: true })
assert.equal((await state()).night, true)
ok('too few clips make no reel, deleting is for good, and the nightly one can be turned off')
// Somebody is filmed, and then wants out
const who = new TestPlayer('Dancer', [0, 0, 20, 0, Anim.dance])
await who.ready
await new Promise((r) => setTimeout(r, 500))
await fetch(hub, { method: 'POST', headers: { authorization: 'Bearer dev' }, body: JSON.stringify({ action: 'momentNow' }) })
await new Promise((r) => setTimeout(r, MOMENTS.ms + 1000))
const [moment] = (await state()).moments
const upload = async (more: object) => {
  const [v, s] = [crypto.randomUUID(), crypto.randomUUID()]
  await piece(v, 0, still)
  await piece(s, 0, still)
  assert.equal((await post('filmed', { secs: 7, video: v, still: s, bytes: 2 * still.length, ...more })).status, 200)
  return v
}
const clip = await upload({ kind: 'clip', style: 'orbit', moment })
const other = await upload({ kind: 'clip', style: 'orbit', moment: { ...moment, id: 999_999 } })
who.send({ t: 'moments', on: false })
await who.wait('moments')
await new Promise((r) => setTimeout(r, 500))
const left = (await state()).filmed.map((f) => f.video).join()
assert.ok(!left.includes(clip) && left.includes(other))
await post('drop', { id: (await state()).filmed.find((f) => f.video.includes(other))!.id })
ok('clips of somebody who wants out are deleted, and others stay')
process.exit(0)
