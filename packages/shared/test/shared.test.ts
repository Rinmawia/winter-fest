import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BOXES, RAMP, SPAWN, STAGE, STALLS, TREE, censor, cleanText, collide, groundAt, sanitizeLook, streamGain, zoneAt } from '../src/index.ts'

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
  const l = sanitizeLook({ skin: 'url(x)', accessories: ['beanie', 'santaHat', 'wings', 'nope'] })
  assert.match(l.skin, /^#/)
  assert.equal(l.accessories.length, 2)
})
test('you can walk up the ramp but not through the stage', () => {
  const p = { x: 0, y: 0, z: RAMP.z1 + 2 }
  for (let i = 0; i < 400; i++) { p.z -= 0.05; collide(p); p.y = groundAt(p.x, p.z, p.y) }
  assert.equal(p.y, STAGE.h)
  const q = { x: 8, y: 0, z: 10 }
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
  for (const s of [...STALLS, TREE]) assert.ok(streamGain(s.x, s.z) < 0.1)
  assert.equal(zoneAt(SPAWN.x, SPAWN.z), 'plaza')
})
