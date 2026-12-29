import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  FISH_STAND, atFishStand, holderAt, fromCraft, slotAt, SCHOOL, SCHOOL_LAP_MS, castInto, inSchool, schoolAt, ARM, SCOOP_IDS, deckAt, luckyScoop, railed, scoopSpot, BOULDERS, BRIDGE, CAFE_ITEMS, CRAFTS, DOCKS, FISH, FISH_IDS, GHOST, HAUNTED_BANKS, JETTY, POS_BYTES, RIVER, RIVER_FOOT, RIVER_PATH, STICKS, STREAM, WADE, WATER, ashore, campSpot, castSpot, collide, craftAt, craftSeat, dockExit,
  fishPrice, inZone, needleAt, pullOf, fishWorth, bucketRoom, BUCKETS_FULL, fishy, ghostly, groundAt, haunts, hill, homeward, inValley, inWorld, keepAfloat, launchSpot, luckyFish, onRiverside, onTlang, packPos, wayTo, metresOn, solidAt, storeShut, toStream, unpackPos, zoneAt, type Pos, type RodItem,
} from '../src/index.ts'

function walk(p: { x: number; y: number; z: number }, to: { x: number; z: number }) {
  for (let i = 0; i < 2500; i++) {
    const d = Math.hypot(to.x - p.x, to.z - p.z)
    if (d < 0.35) return true
    p.x += ((to.x - p.x) / d) * 0.1
    p.z += ((to.z - p.z) / d) * 0.1
    collide(p, 0.3)
    p.y = groundAt(p.x, p.z, p.y)
  }
  return false
}

test('a path leads down from the hill road to the river, which lies lower than the fest', () => {
  const p = { x: RIVER_PATH[0].x, y: RIVER_PATH[0].y, z: RIVER_PATH[0].z }
  assert.ok(onTlang(p.x, p.z), 'begins on the hill road')
  for (const q of [...RIVER_PATH, RIVER_FOOT]) assert.ok(walk(p, q), `stuck at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`)
  assert.equal(zoneAt(p.x, p.z), 'river')
  assert.ok(storeShut(p.x, p.z) && inWorld(p.x, p.z) && p.y < -4, `${p.y}`)
  // Out on the jetty, back, and over the bridge without getting wet
  assert.ok(walk(p, { x: JETTY.x1 - 0.5, z: JETTY.z }) && p.y === JETTY.y)
  assert.ok(walk(p, RIVER_FOOT))
  for (const [x, z] of [[-61, 192], [-50, 210], [-36, 220], [-24, 229], [BRIDGE.ax, BRIDGE.az]]) assert.ok(walk(p, { x, z }), `stuck at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`)
  let low = 9
  for (let t = 0; t <= 1; t += 0.05) { assert.ok(walk(p, { x: BRIDGE.ax + (BRIDGE.bx - BRIDGE.ax) * t, z: BRIDGE.az + (BRIDGE.bz - BRIDGE.az) * t })); low = Math.min(low, p.y) }
  assert.ok(low > WATER + 0.7, `${low}`)
})
test('nobody gets out of the valley but by the path, and its ground has no steps', () => {
  for (const [x, z] of [[-14, 145], [20, 236], [-28, 224], [-68, 178]]) for (let a = 0; a < 6.28; a += 1.05) {
    const p = { x, y: hill(x, z), z }
    walk(p, { x: x + Math.sin(a) * 150, z: z + Math.cos(a) * 150 })
    assert.ok(onRiverside(p.x, p.z, 0.1) || onTlang(p.x, p.z, 0.1), `${p.x} ${p.z}`)
  }
  for (let x = RIVER.x0; x < RIVER.x1; x += 0.5) for (let z = RIVER.z0; z < RIVER.z1; z += 0.5) for (const [a, b] of [[0.25, 0], [0, 0.25]])
    if (onRiverside(x, z, -0.2) && onRiverside(x + a, z + b, -0.2)) // Under water, where nobody walks, the bed may be steeper
    assert.ok(Math.abs(hill(x, z) - hill(x + a, z + b)) < (Math.max(hill(x, z), hill(x + a, z + b)) < WATER - WADE ? 0.45 : 0.3), `${x} ${z}`)
})
test('places in the water and on the bridge survive the trip', () => {
  const v = new DataView(new ArrayBuffer(POS_BYTES))
  for (const s of STREAM) for (const y of [WATER - 1, WATER + 3]) {
    packPos(v, 0, [s.x, y, s.z, 1, 63] as Pos)
    const q = unpackPos(v, 0)
    assert.ok(Math.hypot(s.x - q[0], s.z - q[2]) < 0.04 && Math.abs(y - q[1]) < 0.12 && q[4] === 63, `${q}`)
  }
})
test('there is room to camp by the river, and firewood on dry ground', () => {
  for (const [x, z] of [[-66, 180], [-15, 190], [-14, 145], [20, 236]]) assert.ok(campSpot(2, x, z, 0, []), `${x} ${z}`)
  const s = campSpot(4, -66, 180, 1, [])
  assert.ok(s && hill(s.x, s.z) > WATER)
  const mine = STICKS.filter((q) => inValley(q.x, q.z))
  assert.ok(mine.length > 25 && mine.every((q) => hill(q.x, q.z) > WATER), `${mine.length}`)
  assert.ok(STICKS.length < 256)
})
test('better rods bring rarer fish, and every kind can be caught', () => {
  const share = (rod: RodItem) => {
    const seen = new Map<string, number>()
    for (let i = 0; i < 20000; i++) { const { fish, kg } = luckyFish(rod, (i + 0.5) / 20000, (i * 0.618) % 1); seen.set(fish, (seen.get(fish) ?? 0) + 1); assert.ok(kg >= FISH[fish].kg[0] - 0.01 && kg <= FISH[fish].kg[1]) }
    assert.equal(seen.size, FISH_IDS.length - SCOOP_IDS.length)
    return FISH_IDS.filter((f) => FISH[f].rare >= 2).reduce((n, f) => n + seen.get(f)!, 0) / 20000
  }
  const [a, b, c] = [share('rod'), share('rod2'), share('rod3')]
  assert.ok(a > 0.03 && a < b && b < c && c < 0.4, `${a} ${b} ${c}`)
})
test('the needle after a bite goes through the green middle, which is wider with a better rod and tighter for a rare fish', () => {
  const green = (rod: RodItem, fish: keyof typeof FISH) => { const p = pullOf(rod, fish); let n = 0; for (let t = 0; t < p.ms; t++) n += +inZone(p, t); return n / 2 }
  for (const fish of ['garra', 'labeo', 'goonch', 'goldenMahseer'] as const) assert.ok(green('rod', fish) < green('rod2', fish) && green('rod2', fish) < green('rod3', fish))
  // Milliseconds in the green on each way through: hard, but there is time for it
  const all = (['garra', 'labeo', 'goonch', 'goldenMahseer'] as const).map((f) => green('rod', f))
  assert.ok(all.every((n, i) => !i || n < all[i - 1]) && all[0] < 140 && all[3] > 45, `${all}`)
  const p = pullOf('rod', 'garra')
  assert.deepEqual([needleAt(p, 0), inZone(p, 0), inZone(p, p.ms / 4)], [-1, false, true])
})
test('a school of fish goes round the river, can be reached from the bank at every stop, and brings rarer fish', () => {
  let was = schoolAt(0)
  for (let t = 100; t <= SCHOOL_LAP_MS; t += 100) {
    const p = schoolAt(t)
    assert.ok(Math.hypot(p.x - was.x, p.z - was.z) < 0.2 && (fishy(p.x, p.z) || deckAt(p.x, p.z) !== null), `${t} ${p.x} ${p.z}`)
    was = p
  }
  assert.ok(Math.hypot(was.x - schoolAt(0).x, was.z - schoolAt(0).z) < 0.01)
  for (let i = 0; i < SCHOOL.stops; i++) {
    const t = i * (SCHOOL.restMs + SCHOOL.swimMs) + 1000
    const s = schoolAt(t)
    let n = 0
    for (let x = s.x - 12; x < s.x + 12; x++) for (let z = s.z - 12; z < s.z + 12; z++) {
      if (!inValley(x, z) || hill(x, z) < WATER) continue
      const c = castInto(x, z, Math.atan2(s.x - x, s.z - z), t)
      if (c?.school) { n++; assert.ok(fishy(c.x, c.z) && inSchool(c.x, c.z, t) && Math.hypot(c.x - x, c.z - z) <= 9) }
    }
    assert.ok(n > 8, `stop ${i}: ${n}`)
  }
  const rare = (rod: RodItem, school: boolean) => { let n = 0; for (let i = 0; i < 5000; i++) n += +(FISH[luckyFish(rod, (i + 0.5) / 5000, 0.5, school).fish].rare >= 2); return n / 5000 }
  for (const rod of ['rod', 'rod2', 'rod3'] as const) assert.ok(rare(rod, true) > rare(rod, false) * 1.8 && rare(rod, true) < 0.6)
})
test('a float lands in the water, from the bank, the jetty and the bridge, and nowhere else', () => {
  for (const [x, z, ry] of [[-62, 186, Math.PI / 2], [JETTY.x1 - 0.6, JETTY.z, Math.PI / 2], [-9.3, 222, 0.8]]) { const f = castSpot(x, z, ry); assert.ok(f && fishy(f.x, f.z), `${x} ${z}`) }
  assert.equal(castSpot(-14, 145, 1), null)
  assert.equal(castSpot(0, 20, 0), null)
})
test('boats lie in the water beside the jetty, stay in the river and find their way back within a minute', () => {
  for (const d of DOCKS) {
    const p = { ...d }
    keepAfloat(p, 'boat')
    assert.ok(Math.hypot(p.x - d.x, p.z - d.z) < 0.3, `${p.x - d.x} ${p.z - d.z}`)
    for (const from of [STREAM[0], STREAM[STREAM.length - 1]]) {
      const q = { x: from.x, z: from.z }
      let t = 0
      for (; t < 60; t += 0.1) { const h = homeward(q.x, q.z, d); if (h.far < 4) break; q.x += Math.sin(h.ry) * CRAFTS.boat.speed * 0.1; q.z += Math.cos(h.ry) * CRAFTS.boat.speed * 0.1; keepAfloat(q, 'boat'); assert.ok(toStream(q.x, q.z).out < -0.9) }
      assert.ok(t < 30, `${t}`)
    }
  }
  for (let i = 0; i < 4; i++) assert.equal(groundAt(dockExit(i).x, dockExit(i).z, WATER + 1), JETTY.y)
  // Under the bridge there is room for a head
  assert.ok(BRIDGE.mid - WATER - CRAFTS.boat.h > 1.6)
  const c = craftAt('kayak2', 3, 4, 1)
  const s = craftSeat('kayak2', c.x, c.z, 1, 0)
  assert.ok(Math.hypot(s.x - 3, s.z - 4) < 1e-9)
})
test('a kayak goes in from the bank, and one gets out where one can stand', () => {
  assert.equal(launchSpot('kayak', -14, 145), null)
  const k = launchSpot('kayak', -60, 187)
  assert.ok(k && toStream(k.x, k.z).out < -0.8)
  for (const s of STREAM) { const a = ashore(s.x, s.z); assert.ok(WATER - hill(a.x, a.z) < WADE && inValley(a.x, a.z), `${s.x} ${s.z}`) }
  assert.ok(BOULDERS.length > 25)
})
test('the river has a fifth more ghosts than the hill, and four tenths more again for somebody alone', () => {
  let [some, lone] = [0, 0]
  const N = 6000
  for (let i = 0; i < N; i++) for (const h of haunts(1.8e12 + i * GHOST.everyMs)) if (h.id.includes('.r')) { if (h.alone) lone++; else some++; assert.equal(zoneAt(h.x, h.z), 'river'); assert.ok(!solidAt(h.x, hill(h.x, h.z) + 1, h.z)) }
  const each = N * HAUNTED_BANKS
  assert.ok(Math.abs(some / each - GHOST.chance * 1.2) < 0.02, `${some / each}`)
  assert.ok(Math.abs((some + lone) / each - GHOST.chance * 1.2 * 1.4) < 0.02, `${(some + lone) / each}`)
  assert.equal(ghostly(false, true), 1)
})
test('riders and directions find the way to the river', () => {
  const far = metresOn(wayTo(RIVER_FOOT.x, RIVER_FOOT.z), 40, 60)
  assert.ok(far > 200 && far < 600, `${far}`)
})

test('three small buckets and a big one keep fish', () => {
  const room = (bucket: number, bigBucket: number) => bucketRoom((b) => ({ bucket, bigBucket })[b])
  assert.deepEqual([room(0, 0), room(1, 0), room(0, 1), room(2, 1), room(5, 2)], [0, 10, 30, 50, 60])
  assert.equal(BUCKETS_FULL, 60)
})
test('the Store pays more for rare and heavy fish, for as many as one brings', () => {
  const [small, big] = [0, 1].map((k) => (['garra', 'labeo', 'goonch', 'goldenMahseer'] as const).map((fish) => fishPrice({ fish, kg: FISH[fish].kg[k] })))
  assert.deepEqual([small, big], [[1, 2, 4, 6], [3, 5, 10, 15]])
  assert.equal(fishWorth(Array.from({ length: BUCKETS_FULL }, () => ({ fish: 'goldenMahseer' as const, kg: FISH.goldenMahseer.kg[1] }))), 900)
  // Even a full bucket of the heaviest legendaries stays under 1,000 coins
  assert.ok(fishWorth(Array.from({ length: BUCKETS_FULL }, () => ({ fish: 'goldenMahseer' as const, kg: FISH.goldenMahseer.kg[1] }))) <= 1000)
  let all = 0
  for (let i = 0; i < 20000; i++) all += fishPrice(luckyFish('rod', (i + 0.5) / 20000, (i * 0.618) % 1))
  assert.ok(all / 20000 > 1 && all / 20000 < 4, `${all / 20000} coins a fish`)
  assert.ok(!(CAFE_ITEMS as string[]).includes('roastFish'))
})
test('nobody falls off the bridge: walking, running, jumping, or let go beside it', () => {
  const [vx, vz] = [BRIDGE.bx - BRIDGE.ax, BRIDGE.bz - BRIDGE.az]
  const l = Math.hypot(vx, vz)
  const at = (t: number, side: number) => ({ x: BRIDGE.ax + vx * t + (vz / l) * side, z: BRIDGE.az + vz * t - (vx / l) * side })
  const side = (p: { x: number; z: number }) => ((p.x - BRIDGE.ax) * vz - (p.z - BRIDGE.az) * vx) / l
  for (let t = 0.02; t < 0.99; t += 0.04) for (const way of [-1, 1]) for (const speed of [0.05, 0.3, 0.8]) for (const jump of [0, 1.4]) {
    const from = at(t, 0)
    const p = { ...from, y: groundAt(from.x, from.z, WATER + 3.1) + jump }
    for (let i = 0; i < 40; i++) {
      const was = { x: p.x, z: p.z }
      p.x += (vz / l) * way * speed
      p.z -= (vx / l) * way * speed
      railed(p, was)
    }
    assert.ok(Math.abs(side(p)) < BRIDGE.half && deckAt(p.x, p.z) !== null, `${t} ${side(p)}`)
  }
  // Whose hand was held beside the leader stands outside for a moment
  const out = { ...at(0.5, BRIDGE.half + 0.6), y: BRIDGE.mid }
  railed(out)
  assert.ok(deckAt(out.x, out.z) !== null)
  // Swimmers and boats go under it, and both ends are open
  const low = { ...at(0.5, 1.3), y: WATER - 0.8 }
  const same = { ...low }
  railed(low)
  assert.deepEqual(low, same)
  const p = { ...at(0.5, 0), y: BRIDGE.mid }
  for (const t of [1.12, -0.12]) {
    const to = at(t, 0)
    for (let i = 0; i < 400; i++) { const was = { x: p.x, z: p.z }; const d = Math.hypot(to.x - p.x, to.z - p.z); if (d < 0.2) break; p.x += ((to.x - p.x) / d) * 0.1; p.z += ((to.z - p.z) / d) * 0.1; railed(p, was); p.y = groundAt(p.x, p.z, p.y) }
    assert.ok(Math.hypot(to.x - p.x, to.z - p.z) < 0.3, `end ${t}`)
  }
})
test('the net scoop works in shallow water only, and brings all of the small ones', () => {
  const shallow = ARM[10]
  assert.ok(scoopSpot(shallow.x, hill(shallow.x, shallow.z), shallow.z, 0))
  const deep = STREAM[30]
  assert.equal(scoopSpot(deep.x, WATER - 0.9, deep.z, 0), null)
  assert.equal(scoopSpot(-9.3, BRIDGE.mid, 222, 0), null)
  assert.equal(scoopSpot(20, 0, 48, 0), null)
  const seen = new Set(Array.from({ length: 5000 }, (_, i) => { const c = luckyScoop((i + 0.5) / 5000, (i * 0.618) % 1); assert.ok(c.kg > 0 && fishPrice(c) <= 13); return c.fish }))
  assert.deepEqual([...seen].sort(), [...SCOOP_IDS].sort())
})

test('a rod that stands on a craft has its holder on board, and its float keeps its place beside it', () => {
  for (const kind of ['kayak', 'kayak2', 'floaty', 'floaty2', 'floaty4'] as const) CRAFTS[kind].seats.forEach((_, i) => {
    const h = holderAt({ kind }, i)!
    assert.ok(Math.abs(h[0]) < CRAFTS[kind].wide / 2 && Math.abs(h[2]) < CRAFTS[kind].long / 2, `${kind} ${i}`)
  })
  assert.equal(holderAt({ kind: 'boat' }, 0), null)
  const q = { x: 3, z: 7, ry: 1.1 }
  const [left, ahead] = fromCraft(q, 5, 2)
  const back = slotAt(q, [left, 0, ahead])
  assert.ok(Math.hypot(back.x - 5, back.z - 2) < 1e-9)
})

test('one can walk to the front of the fish counter, and not through it', () => {
  const [sx, cz] = [Math.sin(FISH_STAND.ry), Math.cos(FISH_STAND.ry)]
  const front = { x: FISH_STAND.x + sx * 1.3, z: FISH_STAND.z + cz * 1.3 }
  const p = { x: RIVER_FOOT.x, y: groundAt(RIVER_FOOT.x, RIVER_FOOT.z, 0), z: RIVER_FOOT.z }
  assert.ok(walk(p, front) && atFishStand(p.x, p.z))
  assert.ok(!walk(p, { x: FISH_STAND.x, z: FISH_STAND.z }), 'walked into the counter')
  for (const b of BOULDERS) assert.ok(Math.hypot(b.x - FISH_STAND.x, b.z - FISH_STAND.z) > b.r + 2)
})
