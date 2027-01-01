import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BENCHES, BOXES, DISCS, PIT, PLAYER_R, RUAI_ALL, RUAI_COUNTER, RUAI_FIRST, RUAI_MENU, RUAI_SEATS, RUAI_TABLE, RUAI_TABLES, atRuaiCounter, atRuaiTable, collide, fromEntry, isRuaiPlate, nextBite, onPlate, routeMetres, ruaiPhase, setRuaiTables, toEntry, DEFAULT_LOOK } from '../src/index.ts'

test('Kumthar Ruai is on 2 January, with food from 4 PM to midnight in India', () => {
  const at = (s: string) => ruaiPhase(Date.parse(s))
  assert.equal(at('2027-01-01T23:59:59+05:30'), null)
  assert.equal(at('2027-01-02T00:00:00+05:30'), 'set')
  assert.equal(at('2027-01-02T15:59:59+05:30'), 'set')
  assert.equal(at('2027-01-02T16:00:00+05:30'), 'open')
  assert.equal(at('2027-01-02T23:59:59+05:30'), 'open')
  assert.equal(at('2027-01-03T00:00:00+05:30'), null)
  assert.equal(at('2026-12-26T18:00:00+05:30'), null)
  assert.equal(at('2027-12-02T18:00:00+05:30'), null)
  assert.equal(at('2028-01-02T16:00:00+05:30'), 'open')
})
test('the layout: twelve tables with eight benches each, in the pit and clear of everything', () => {
  assert.deepEqual([RUAI_TABLES.length, RUAI_SEATS.length], [12, 96])
  assert.equal(BENCHES[RUAI_FIRST], RUAI_SEATS[0])
  const free = { x: RUAI_TABLES[0].x, y: 0, z: RUAI_TABLES[0].z }
  collide(free)
  assert.equal(free.x, RUAI_TABLES[0].x, 'nothing is solid on other days')
  const ours = BOXES.slice(-(2 + 12 + 96))
  const others = BOXES.slice(0, -ours.length)
  const before = routeMetres({ x: -28.7, z: 42 }, { x: -28.7, z: 14 })
  setRuaiTables(true)
  for (const b of ours) {
    assert.ok(b.x0 > PIT.x0 && b.x1 < PIT.x1 && b.z0 > PIT.z0 && b.z1 < PIT.z1)
    for (const o of others) if (o.top > 0 && (o.bottom ?? 0) < 1) assert.ok(b.x1 <= o.x0 || b.x0 >= o.x1 || b.z1 <= o.z0 || b.z0 >= o.z1, JSON.stringify([b, o]))
    for (const d of DISCS) assert.ok(Math.hypot(Math.max(b.x0 - d.x, 0, d.x - b.x1), Math.max(b.z0 - d.z, 0, d.z - b.z1)) > d.r + PLAYER_R * 2, JSON.stringify([b, d]))
  }
  // Getting up puts you on open ground
  for (const b of RUAI_SEATS) {
    const p = { x: b.x - Math.sin(b.ry) * 0.85, y: 0, z: b.z }
    const q = { ...p }
    collide(q)
    assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.01, JSON.stringify(b))
    assert.ok(atRuaiTable(b.x, b.z + 0.45))
  }
  const p = { x: RUAI_TABLES[0].x + 0.1, y: 0, z: RUAI_TABLES[0].z }
  collide(p)
  assert.ok(Math.abs(p.x - RUAI_TABLES[0].x) > RUAI_TABLE.w / 2)
  assert.ok(routeMetres({ x: -28.7, z: 42 }, { x: -28.7, z: 14 }) >= before)
  setRuaiTables(false)
  assert.ok(!atRuaiTable(RUAI_SEATS[0].x, RUAI_SEATS[0].z))
})
test('plates: what is on one, and eating it to the end', () => {
  assert.equal(RUAI_MENU.length, 11)
  for (const bad of [0, -1, 1.5, RUAI_ALL + 1, '3', null]) assert.ok(!isRuaiPlate(bad))
  let plate = RUAI_ALL
  const eaten: number[] = []
  while (nextBite(plate) >= 0) { eaten.push(nextBite(plate)); plate &= ~(1 << nextBite(plate)) }
  assert.deepEqual([...eaten].sort((a, b) => a - b), onPlate(RUAI_ALL))
  assert.equal(eaten.at(-1), 10)
  assert.ok(atRuaiCounter(RUAI_COUNTER.x - 3, 8) && atRuaiCounter(-RUAI_COUNTER.x + 3, 8) && !atRuaiCounter(0, 8))
  const info = { n: 1, id: 'a', tag: 't', name: 'A', look: DEFAULT_LOOK, hold: null, phone: 0, pets: [], hasId: false, status: '', kit: 2, plate: 77 }
  const back = fromEntry(toEntry({ ...info, p: [1, 2, 3, 4, 5] }))
  assert.deepEqual([back.info.kit, back.info.plate, back.p], [2, 77, [1, 2, 3, 4, 5]])
})
