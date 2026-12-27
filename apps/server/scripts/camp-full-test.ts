/** A hill full of tents leaves the riverside open, and the other way round. Needs `npm run dev` on a fresh state, with ADMIN_TOKEN=dev. */
import assert from 'node:assert/strict'
import { CAMP, type Camp, CREST, type Pos, RIVER, TRAIL, campArea, campFits, dice, hill } from '@winter-fest/shared'
import { TestPlayer } from './client.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const at = (x: number, z: number): Pos => [x, Math.round(hill(x, z) * 100) / 100, z, 0, 0]
type Spot = Pick<Camp, 'size' | 'x' | 'z' | 'ry'>
/** Room for one more than a place takes, so that the last one is only refused for the number. */
const spots = (area: string, some: (i: number) => { x: number; z: number }) => {
  const list: Spot[] = []
  for (let i = 0; i < 200_000 && list.length <= CAMP.most; i++) {
    const s = { size: 1 as const, ...some(i), ry: dice(i, 3) * 6.2 }
    if (campArea(s) === area && campFits(s, list)) list.push(s)
  }
  assert.equal(list.length, CAMP.most + 1, area)
  return list
}
const crest = TRAIL.filter((p) => p.z > CREST.z0)
const up = spots('hill', (i) => { const p = crest[i % crest.length]; return { x: p.x + (dice(i, 1) * 2 - 1) * (p.half + 13), z: p.z } })
const down = spots('river', (i) => ({ x: RIVER.x0 + dice(i, 1) * (RIVER.x1 - RIVER.x0), z: RIVER.z0 + dice(i, 2) * (RIVER.z1 - RIVER.z0) }))
const camper = async (name: string, s: Spot) => {
  const p = new TestPlayer(name, [20, 0, 48, 0, 0])
  await p.ready
  p.send({ t: 'buyStock', item: 'tent' })
  await p.wait('stock', (m) => m.item === 'tent' && m.n === 1)
  p.move(at(s.x, s.z))
  await wait(250)
  p.send({ t: 'pitch', ...s })
  return p
}
const mine = (p: TestPlayer) => p.wait('camp', (m) => m.camp.by === p.tag)
const fill = async (list: Spot[], name: string) => {
  let last: TestPlayer | undefined
  for (let i = 0; i < list.length; i += 8) for (const [p] of await Promise.all(list.slice(i, i + 8).map(async (s, k) => { const p = await camper(`${name}${i + k}`, s); await mine(p); return [p] }))) { last?.close(); last = p }
}
await fill(up.slice(0, CAMP.most), 'Hill')
const late = await camper('Late', up[CAMP.most])
await late.wait('notice', (m) => /^The hill is full of tents/.test(m.text))
console.log(`ok 1 the hill takes ${CAMP.most} tents and no more`)
late.move(at(down[0].x, down[0].z))
await wait(300)
late.send({ t: 'pitch', ...down[0] })
await mine(late)
console.log('ok 2 the same tent goes up by the river while the hill is full')
late.move(at(up[CAMP.most].x, up[CAMP.most].z))
await wait(300)
late.send({ t: 'campMove', x: up[CAMP.most].x, z: up[CAMP.most].z, ry: up[CAMP.most].ry })
await late.wait('notice', (m) => /^The hill is full of tents/.test(m.text))
console.log('ok 3 it cannot be carried up to the full hill either')
await fill(down.slice(1, CAMP.most), 'River')
const wet = await camper('Wet', down[CAMP.most])
await wet.wait('notice', (m) => /^The riverside is full of tents/.test(m.text))
console.log(`ok 4 the riverside takes ${CAMP.most} of its own`)
process.exit(0)
