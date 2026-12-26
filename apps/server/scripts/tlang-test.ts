/** Sakawrhmuituai Tlang from the server's side: who may be up there, and closing time. Needs `npm run dev` running.
 * It checks what the hour allows. To watch the closing itself, set TLANG_HOURS.close a minute or two ahead (20.5 is half past eight). */
import assert from 'node:assert/strict'
import { type Pos, TLANG, TLANG_FOOT, TLANG_PEAK, hill, tlangLeft, tlangOpen } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const ok = (s: string) => console.log(`ok ${++n} ${s}`)
const PEAK: Pos = [TLANG_PEAK.x, Math.round(hill(TLANG_PEAK.x, TLANG_PEAK.z) * 100) / 100, TLANG_PEAK.z, 0, 0]
const FOOT: Pos = [TLANG_FOOT.x, hill(TLANG_FOOT.x, TLANG_FOOT.z), TLANG_FOOT.z, 0, 0]
const join = async (name: string, p: Pos) => { const t = new TestPlayer(name, p); await t.ready; return t }
const near = (a: Pos | undefined, b: Pos) => !!a && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.3

const friend = await join('Friend', FOOT)
const climber = await join('Climber', FOOT)
await wait(300)
climber.move(PEAK)
await wait(700)

if (!tlangOpen(Date.now())) {
  assert.ok(near(friend.at.get(climber.n), FOOT), `${friend.at.get(climber.n)}`)
  ok('nobody gets up while it is closed')
  const late = await join('Late', PEAK)
  await wait(400)
  assert.ok(late.at.get(late.n)![2] < TLANG.z0)
  ok('and nobody arrives up there')
  process.exit(0)
}
assert.ok(near(friend.at.get(climber.n), PEAK), `${friend.at.get(climber.n)}`)
ok('others see you on the top, at the right height')
climber.move([PEAK[0] - 25, PEAK[1], PEAK[2], 0, 0])
await wait(500)
assert.ok(near(friend.at.get(climber.n), PEAK))
ok('nobody floats beyond the cliff')
const sleeper = await join('Sleeper', PEAK)
await wait(400)
assert.ok(near(friend.at.get(sleeper.n), PEAK))
ok('one can arrive up there')

const left = tlangLeft(Date.now())
if (left < 150_000) {
  console.log(`   closes in ${Math.round(left / 1000)} s`)
  await wait(left + 12_000)
  for (const p of [climber, sleeper]) {
    const at = friend.at.get(p.n)!
    assert.ok(at[2] < TLANG.z0 && Math.hypot(at[0] - TLANG_FOOT.x, at[2] - TLANG_FOOT.z) < 4, `${at}`)
  }
  ok('at closing time whoever is left is down at the gate, asleep or not')
  climber.move(PEAK)
  await wait(700)
  assert.ok(friend.at.get(climber.n)![2] < TLANG.z0)
  ok('and cannot go back up')
}
process.exit(0)
