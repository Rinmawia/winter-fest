import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_LOOK, priceOf, unpaid, wearable, ARENA, BOOTHS, BOXES, CABINETS, GROUND, TICKETS, before, inWorld, spot, RAMP, SPAWN, STAGE, STALLS, type Pos, type Shot, TREE, censor, cleanText, collide, groundAt, packFrame, packLook, packPos, randomLook, readFrame, sanitizeLook, streamGain, unpackLook, unpackPos, zoneAt } from '../src/index.ts'

test('censor masks disguised words', () => {
  for (const w of ['fuck', 'FUCK', 'fuuuuck', 'sh1t', '$hit', 'f*ck', 'f u c k', 'f.u.c.k', 'fucking', 'a55', 'bitches', 'shit!']) assert.doesNotMatch(censor(w), /[a-z0-9]{2}/i, w)
  assert.equal(censor('what the fuck man'), 'what the **** man')
})
test('censor leaves ordinary words alone', () => {
  for (const s of ['class assistant pass', 'Scunthorpe', 'as good as it gets', 'shiitake', 'I am a DJ', 'hi!!! see you at 8', '2 * 3 * 4', 'good night', 'cocktail', 'Dickens', 'grape', '*waves*', 'a b c d', 'shoes'])
    assert.equal(censor(s), s)
})
test('cleanText flattens and caps', () => {
  assert.equal(cleanText('  a\n‮b  ', 10), 'a b')
  assert.equal(cleanText('x'.repeat(50), 5), 'xxxxx')
  assert.equal(cleanText({}, 5), '')
})
test('looks from outside are sanitized', () => {
  const l = sanitizeLook({ skin: 'url(x)', hat: 'constructor', outer: 'fur', top: 'knit', colors: { top: 'red' } })
  assert.match(l.skin, /^#/)
  assert.match(l.colors.top!, /^#/)
  assert.deepEqual([l.hat, l.outer, l.top], ['none', 'fur', 'knit'])
  assert.deepEqual(sanitizeLook(null), DEFAULT_LOOK)
})
test('pieces that were not paid for come off', () => {
  const l = sanitizeLook({ ...DEFAULT_LOOK, outer: 'fur', back: 'aurora', hat: 'cap' })
  assert.deepEqual(unpaid(l, []), ['outer.fur', 'back.aurora'])
  const w = wearable(l, ['outer.fur'])
  assert.deepEqual([w.outer, w.back, w.hat], ['fur', 'none', 'cap'])
  assert.equal(priceOf('outer.fur'), 750)
  assert.equal(priceOf('gelComet'), 900)
  for (const k of ['outer.zip', 'outer.nope', 'toString.x', 'outer.constructor', 'cocoa', '']) assert.equal(priceOf(k), undefined, k)
  for (let i = 0; i < 100; i++) assert.deepEqual(unpaid(randomLook(), []), [])
})
test('you can walk up the ramp but not through the stage', () => {
  const p = { x: 0, y: 0, z: RAMP.z1 + 2 }
  for (let i = 0; i < 400; i++) { p.z -= 0.05; collide(p); p.y = groundAt(p.x, p.z, p.y) }
  assert.equal(p.y, STAGE.h)
  const q = { x: 10, y: 0, z: 10 }
  for (let i = 0; i < 400; i++) { q.z -= 0.05; collide(q); q.y = groundAt(q.x, q.z, q.y) }
  assert.equal(q.y, 0)
  assert.ok(q.z >= STAGE.front)
})
test('nobody ends up inside a box', () => {
  for (const b of BOXES) {
    const p = { x: (b.x0 + b.x1) / 2, y: 0, z: (b.z0 + b.z1) / 2 }
    for (let i = 0; i < 5; i++) collide(p)
    assert.ok(p.x <= b.x0 || p.x >= b.x1 || p.z <= b.z0 || p.z >= b.z1)
  }
})
test('stream is full volume in the pit and faint elsewhere', () => {
  assert.equal(streamGain(0, 22), 1)
  for (const s of [...STALLS.filter((s) => Math.abs(s.x) > 50), ...CABINETS, TREE]) assert.ok(streamGain(s.x, s.z) < 0.1)
  assert.equal(zoneAt(SPAWN.x, SPAWN.z), 'plaza')
})
test('every stall, booth and game can be reached, and nothing sticks out of the ground', () => {
  for (const s of [...STALLS, ...BOOTHS, ...CABINETS, TICKETS]) {
    const p = { ...before(s), y: 0 }
    const q = { ...p }
    collide(q)
    assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.5, JSON.stringify(s))
  }
  for (const b of BOXES) for (const [x, z] of [[b.x0, b.z0], [b.x1, b.z1]]) assert.ok(inWorld(x, z), JSON.stringify(b))
  for (let i = 0; i < 500; i++) { const s = spot(Math.random); assert.ok(inWorld(s.x, s.z)) }
  // The park and carnival stretch west, as far as positions can be packed
  for (const r of [GROUND, ARENA]) assert.ok(r.x0 >= -160 && r.z0 > -80 && r.x1 < 61 && r.z1 < 83, JSON.stringify(r))
})
test('positions, throws and looks survive the trip', () => {
  const v = new DataView(new ArrayBuffer(20))
  for (const p of [[0, 0, 0, 0, 0], [-70.5, 0, 70.5, 3.1, 8], [12.34, 5.5, -48.2, -1.57, 3], [1, 29, 2, 9.42, 1], [-150.2, 2, 40, 0, 0]] as Pos[]) {
    packPos(v, 3, p)
    const q = unpackPos(v, 3)
    assert.ok(Math.abs(p[0] - q[0]) <= 0.011 && Math.abs(p[1] - q[1]) <= 0.02 && Math.abs(p[2] - q[2]) <= 0.011, `${p} ${q}`)
    assert.ok(Math.abs(Math.sin((p[3] - q[3]) / 2)) < 0.01)
    assert.equal(q[4], p[4])
  }
  packPos(v, 0, [5, 0, 6, 1, 2])
  const shot = { n: 700, p: [1.25, 1.5, -3], v: [-39.5, 4, 0.25], gel: 'gelComet' } as Shot
  const shots: Shot[] = []
  const moves: [number, Pos][] = []
  const frame = packFrame([shot], [{ n: 999, v, at: 0 }])
  assert.equal(frame.byteLength, 1 + 15 + 8)
  readFrame(frame, (s) => shots.push(s), (n, w, at) => moves.push([n, unpackPos(w, at)]))
  assert.deepEqual(shots, [shot])
  assert.deepEqual([moves[0][0], moves[0][1][0], moves[0][1][2], moves[0][1][4]], [999, 5, 6, 2])
  for (let i = 0; i < 200; i++) {
    const l = randomLook()
    assert.deepEqual(unpackLook(packLook(l)), l)
  }
})
