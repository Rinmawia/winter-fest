import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TLANG_FOOT, TLANG_PEAK, BENCHES, PLOTS, RN, RN_BENCHES, RN_FEES, RN_LANES, RN_LAP, RN_POLES, RN_RISE, RN_STORES, lapsTo, solidAt, isStore, plotName, stallFee, stallOk, COLORS, READY_MADE, WARDROBE, dressIn, LEGEND_IDS, legendKey, worn, ZIP, zipAt, spawnAt, hill, HILL, DEFAULT_LOOK, OTB_SKINS, PLAYER_H, nameOf, priceOf, unpaid, wearable, ARENA, BOOTHS, BOXES, CABINETS, GROUND, TICKETS, before, inWorld, spot, RAMP, SPAWN, STAGE, STALLS, type Pos, type Shot, TREE, censor, cleanText, collide, groundAt, packFrame, packLook, packPos, randomLook, readFrame, sanitizeLook, streamGain, unpackLook, unpackPos, zoneAt, emojiCount, isReaction, festiveOn, isFood, SIDE_SCREEN, THLENG_SPARE, setThlengTables, thlengGift, thlengPhase } from '../src/index.ts'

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
  assert.equal(priceOf('outer.fur'), 1150)
  assert.equal(priceOf('gelComet'), 1350)
  for (const k of ['outer.zip', 'outer.nope', 'toString.x', 'outer.constructor', 'cocoa', '']) assert.equal(priceOf(k), undefined, k)
  for (let i = 0; i < 100; i++) assert.deepEqual(unpaid(randomLook(), []), [])
})
test('OTB skins cover the five band members and use complete, wearable looks', () => {
  assert.deepEqual(OTB_SKINS.map((s) => s.name), ['.KARMA', '.AYEDEN', '.LEON', "JAY'S", '.TONY'])
  for (const skin of OTB_SKINS) {
    assert.deepEqual(unpaid(skin.look, []), [])
    assert.equal(packLook(sanitizeLook(skin.look)), packLook(skin.look))
  }
})
test('ready-made outfits use real pieces and colors, keep your own face and body, and travel whole', () => {
  const mine = sanitizeLook({ ...DEFAULT_LOOK, skin: '#7f4c2e', hair: 'afro', tall: 3, back: 'angel', legend: 'lal' })
  for (const r of READY_MADE) {
    for (const [s, id] of Object.entries(r.wear)) assert.ok(id in WARDROBE[s as keyof typeof WARDROBE], `${r.name}: ${s}.${id}`)
    for (const [s, i] of Object.entries(r.c)) assert.ok(COLORS[s as keyof typeof COLORS]?.[i as number], `${r.name}: color of ${s}`)
    const l = dressIn(mine, r)
    assert.deepEqual([l.skin, l.hair, l.tall, l.legend, l.back], [mine.skin, 'afro', 3, undefined, r.wear.back ?? 'none'])
    assert.deepEqual(unpackLook(packLook(l)), l)
  }
})
test('every piece in the wardrobe survives the trip, also past the 36th in a slot', () => {
  for (const s of Object.keys(WARDROBE) as (keyof typeof WARDROBE)[]) {
    assert.ok(Object.keys(WARDROBE[s]).length <= 62, s)
    for (const id of Object.keys(WARDROBE[s])) {
      const l = sanitizeLook({ ...DEFAULT_LOOK, [s]: id })
      assert.equal(l[s], id)
      assert.deepEqual(unpackLook(packLook(l)), l)
    }
  }
  // Empty hands add nothing, and looks from before there was a hands slot have none
  assert.ok(!packLook(DEFAULT_LOOK).includes('~'))
  assert.equal(sanitizeLook({ ...DEFAULT_LOOK, hands: undefined }).hands, 'none')
})
test('a legend skin covers the look, travels with it, and comes off when it is not owned', () => {
  for (const id of LEGEND_IDS) {
    const l = sanitizeLook({ ...DEFAULT_LOOK, legend: id })
    assert.equal(l.legend, id)
    assert.deepEqual(unpackLook(packLook(l)), l)
    // With colors of your own at the end as well
    const own = sanitizeLook({ ...l, skin: '#123456', colors: { ...l.colors, top: '#abcdef' } })
    assert.deepEqual(unpackLook(packLook(own)), own)
    assert.deepEqual(unpaid(l, []), [legendKey(id)])
    assert.deepEqual(wearable(l, []), DEFAULT_LOOK)
    assert.equal(wearable(l, [legendKey(id)]), l)
    assert.ok(priceOf(legendKey(id))! >= 300 && priceOf(legendKey(id))! <= 1000)
    assert.equal(worn(l), worn(l))
    assert.equal(worn(l).outer, 'none')
  }
  assert.equal(worn(DEFAULT_LOOK), DEFAULT_LOOK)
  assert.equal(sanitizeLook({ ...DEFAULT_LOOK, legend: 'constructor' }).legend, undefined)
  assert.equal(Math.max(...LEGEND_IDS.map((id) => priceOf(legendKey(id))!)), priceOf('legend.lalruanga'))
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
    const ground = hill((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)
    // Low decks are there to step onto, and raised things like the high stats board have room to walk under
    if (b.top - ground <= 0.35 || (b.bottom ?? 0) > ground + PLAYER_H) continue
    const p = { x: (b.x0 + b.x1) / 2, y: ground, z: (b.z0 + b.z1) / 2 }
    for (let i = 0; i < 5; i++) collide(p)
    assert.ok(p.x <= b.x0 || p.x >= b.x1 || p.z <= b.z0 || p.z >= b.z1)
  }
})
test('stream is full volume in the pit and faint elsewhere', () => {
  assert.equal(streamGain(0, 22), 1)
  // The park still hears a little of it, the hill nothing
  assert.ok(streamGain(TLANG_FOOT.x, TLANG_FOOT.z) > 0.05)
  assert.equal(streamGain(TLANG_PEAK.x, TLANG_PEAK.z), 0)
  for (const s of [...STALLS.filter((s) => Math.abs(s.x) > 50), ...CABINETS, TREE]) assert.ok(streamGain(s.x, s.z) < 0.1)
  assert.equal(zoneAt(SPAWN.x, SPAWN.z), 'plaza')
})
test('the photobooth keeps hand holders side by side and riders up, with nobody in the same place', async () => {
  const { boothPlaces, BOOTH_SPOT } = await import('../src/index.ts')
  const all = ['a', 'b', 'c', 'd', 'e', 'f']
  const L = (kind: 'hands' | 'carry' | 'dance', leader: string, follower: string) => ({ kind, leader, follower })
  const sets = [[], [L('hands', 'a', 'b')], [L('carry', 'b', 'a')], [L('hands', 'a', 'd'), L('hands', 'c', 'b')], [L('hands', 'a', 'b'), L('hands', 'c', 'd'), L('hands', 'e', 'f')], [L('hands', 'f', 'a'), L('carry', 'c', 'd')], [L('dance', 'a', 'b')]]
  for (const links of sets) for (let n = 1; n <= 6; n++) for (const seed of [undefined, 1, 2, 3, 99]) for (let shot = 0; shot < 4; shot++) {
    const members = all.slice(0, n)
    const at = boothPlaces(members, links, seed, shot)
    const stand = [...at.values()].map((p) => ({ x: p.x, z: p.z }))
    for (const l of links) {
      if (l.kind === 'dance' || !members.includes(l.leader) || !members.includes(l.follower)) continue
      assert.ok(!at.has(l.follower))
      const p = at.get(l.leader)!
      if (l.kind === 'hands') stand.push({ x: p.x + Math.cos(p.ry) * 0.74, z: p.z - Math.sin(p.ry) * 0.74 })
    }
    for (const id of members) assert.ok(at.has(id) || links.some((l) => l.follower === id && at.has(l.leader)))
    stand.forEach((p, i) => {
      assert.ok(Math.hypot(p.x - BOOTH_SPOT.x, p.z - BOOTH_SPOT.z) < BOOTH_SPOT.r)
      for (const q of stand.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 0.55, JSON.stringify([links, n, seed, shot]))
    })
  }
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
  // Newcomers appear at the entrance, the carnival, the zip line tower or the photobooth, all four in use
  const seen = new Set<string>()
  for (let i = 0; i < 400; i++) {
    const s = spawnAt()
    const z = zoneAt(s.x, s.z)
    assert.ok(['plaza', 'carnival', 'park', 'photo'].includes(z), z)
    seen.add(z)
  }
  assert.equal(seen.size, 4)
  // The park and carnival stretch west, as far as positions can be packed
  for (const r of [GROUND, ARENA, RN]) assert.ok(r.x0 >= -160 && r.z0 > -106 && r.x1 < 61 && r.z1 < 83, JSON.stringify(r))
})
test('positions, throws and looks survive the trip', () => {
  const v = new DataView(new ArrayBuffer(20))
  for (const p of [[0, 0, 0, 0, 0], [-70.5, 0, 70.5, 3.1, 8], [12.34, 5.5, -48.2, -1.57, 3], [1, 29, 2, 9.42, 1], [20, 0, -101.5, 0, 1], [-150.2, 2, 40, 0, 0], [3, 0.5, 3, -2.2, 23], [4, 10.9, 4, 0.5, 63], [5, 18.3, 5, 0.5, 40]] as Pos[]) {
    packPos(v, 3, p)
    const q = unpackPos(v, 3)
    assert.ok(Math.abs(p[0] - q[0]) <= 0.011 && Math.abs(p[1] - q[1]) <= (p[1] < 11 ? 0.02 : 0.09) && Math.abs(p[2] - q[2]) <= 0.028, `${p} ${q}`)
    // 128 headings round the circle
    assert.ok(Math.abs(Math.sin((p[3] - q[3]) / 2)) < 0.013)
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
  // Colors of your own, on every slot that has colors and the skin
  const own = sanitizeLook({ ...DEFAULT_LOOK, skin: '#12AB9f', colors: Object.fromEntries(Object.keys(DEFAULT_LOOK.colors).map((s, i) => [s, `#0${i.toString(16)}fe0${i.toString(16)}`])) })
  assert.equal(own.skin, '#12ab9f')
  assert.equal(own.colors.hair, '#02fe02')
  assert.deepEqual(unpackLook(packLook(own)), own)
  assert.deepEqual(unpackLook(packLook({ ...DEFAULT_LOOK, colors: { ...DEFAULT_LOOK.colors, top: '#ab12cd' } })).colors, { ...DEFAULT_LOOK.colors, top: '#ab12cd' })
  assert.equal(packLook(DEFAULT_LOOK).length, packLook(own).length - 7 * (Object.keys(DEFAULT_LOOK.colors).length + 1))
  for (const bad of ['#12345', '#1234567', 'red', '#12345g', 'url(x)', 7]) assert.deepEqual(sanitizeLook({ ...DEFAULT_LOOK, skin: bad, colors: { ...DEFAULT_LOOK.colors, top: bad } }), DEFAULT_LOOK)
})

test('war seats players on pod sides, settles rounds, picks the most voted map, and every map can be walked', async () => {
  const { pickMap, ARENA_MAPS, setArenaMap, TEAMS, PLAYER_R, noWar, seatOf, lobbyReady, roundWinner, mvpOf } = await import('../src/index.ts')
  const w = noWar()
  w.lobbies[1].sides = [['a', 'b'], ['c']]
  assert.deepEqual(seatOf(w, 'c'), { pod: 1, side: 1 })
  assert.equal(seatOf(w, 'z'), null)
  assert.ok(lobbyReady(w.lobbies[1]))
  assert.ok(!lobbyReady(w.lobbies[0]))
  const r = { teams: [['a', 'b'], ['c', 'd']] as [string[], string[]], out: ['c'] }
  assert.equal(roundWinner(r), -1)
  assert.equal(roundWinner({ ...r, out: ['c', 'd'] }), 0)
  assert.equal(roundWinner(r, true), 0)
  assert.equal(roundWinner({ ...r, out: [] }, true, { a: 5, b: 5, c: 9, d: 2 }), 1)
  assert.equal(roundWinner({ ...r, out: [] }, true, { a: 5, b: 5, c: 8, d: 2 }), -2)
  w.tally = { a: 2, c: 4 }
  assert.equal(mvpOf(w), 'c')
  assert.equal(pickMap({ a: 1, b: 1, c: 2 }, 3), 1)
  assert.ok([0, 1, 2].includes(pickMap({}, 3)))
  for (let m = 0; m < ARENA_MAPS.length; m++) {
    setArenaMap(m)
    // Both team bases are open ground, and every step can be climbed from the one below
    for (const t of TEAMS) for (let z = ARENA.z0 + 5; z <= ARENA.z1 - 5; z += 1) {
      const p = { x: t.x, y: 0, z }
      collide(p, PLAYER_R)
      assert.ok(Math.abs(p.x - t.x) < 1e-6 && Math.abs(p.z - z) < 1e-6, `${ARENA_MAPS[m].name} base at z ${z}`)
    }
    const steps = ARENA_MAPS[m].covers.filter((c) => c.kind === 'step')
    for (const s of steps) {
      const below = Math.round((s.top - 0.3) * 100) / 100
      assert.ok(below < 0.01 || ARENA_MAPS[m].covers.some((c) => Math.abs(c.top - below) < 0.01 && (c.kind === 'step')), `${ARENA_MAPS[m].name} step at ${s.top}`)
    }
  }
  setArenaMap(0)
})

test('the park climbs gently to the carnival, and you can walk up it', () => {
  assert.equal(hill(0), 0)
  assert.equal(hill(-130), HILL)
  const p = { x: -96, y: hill(-96), z: 50.5 }
  for (let i = 0; i < 400 && p.x > -110; i++) {
    p.x -= 0.15
    collide(p)
    const g = groundAt(p.x, p.z, p.y)
    assert.ok(g - p.y < 0.35, `step at x ${p.x}`)
    p.y = g
  }
  assert.ok(p.x < -105 && Math.abs(p.y - HILL) < 0.01)
})
test('the zip line stays in the world and lands in the back yard', () => {
  for (let line = 0; line < ZIP.lines.length; line++) {
    let last = null as ReturnType<typeof zipAt>
    for (let t = 0; t < 60; t += 0.05) {
      const p = zipAt(line, t)
      if (!p) break
      assert.ok(inWorld(p.x, p.z) && p.y <= 29.6 && p.y >= -0.01, JSON.stringify(p))
      last = p
    }
    assert.ok(last && zipAt(line, 60) === null)
    assert.ok(Math.hypot(last!.x - ZIP.lines[line].x, last!.z - ZIP.lines[line].z) < 0.01)
    const exit = { ...ZIP.lines[line].exit, y: 0 }
    const q = { ...exit }
    collide(q)
    assert.ok(Math.hypot(q.x - exit.x, q.z - exit.z) < 0.01 && zoneAt(q.x, q.z) === 'backyard')
  }
  // Behind the stage is open, and a fence closes off the park's north side
  const a = { x: 0, y: 0, z: -15 }
  collide(a)
  assert.equal(a.z, -15)
  const b = { x: -80, y: hill(-80), z: -5 }
  for (let i = 0; i < 200; i++) { b.z -= 0.1; collide(b) }
  assert.ok(b.z >= GROUND.z0)
})

test('Ramhlun North has no end', () => {
  assert.equal(hill(RN.x0), hill(RN.x1) + RN_RISE)
  for (const from of [RN.x0 + 3, RN.x1 - 3]) for (let z = -45.4; z < -32; z += 0.5) {
    const p = { x: from, y: hill(from), z }
    const out = from < 0 ? RN.x0 - 1 : RN.x1 + 1
    if (RN_POLES.some((q) => Math.abs(q.z - z) < 0.6)) continue
    while (from < 0 ? p.x > out : p.x < out) { const was = p.x; p.x += from < 0 ? -0.25 : 0.25; collide(p, undefined, true); assert.ok(Math.abs(p.x - was) > 0.2, `stuck at ${p.x} ${z}`) }
    // The same step for anybody who is not brought round stays on the map
    collide(p)
    assert.ok(p.x > RN.x0 && p.x < RN.x1)
  }
  assert.equal(lapsTo(-150, 50), 1)
  assert.equal(lapsTo(50, -150), -1)
  assert.equal(lapsTo(-40, 10), 0)
  // A camera past the end stands in the same street
  for (const [x, y, z] of [[56.5, 3, -48], [-153, 7, -29], [50, 2, -39]]) assert.equal(solidAt(x, y, z), solidAt(x + (x > 0 ? -RN_LAP : RN_LAP), y + (x > 0 ? RN_RISE : -RN_RISE), z))
})

test('Ramhlun North is entered from the back yard only, and every store there can be reached and rented', () => {
  // Floods the ground in half metre steps, the way feet move, from a spot in front of the stage
  const flood = (shut: boolean) => {
    const seen = new Set<string>()
    const todo = [{ x: 0, y: 0, z: 30 }]
    while (todo.length) {
      const a = todo.pop()!
      for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
        const p = { x: a.x + dx, y: a.y, z: a.z + dz }
        if (shut && RN_LANES.some((l) => p.z < -18 && p.z > -20 && p.x > l.x0 - 1 && p.x < l.x1 + 1)) continue
        const k = `${p.x},${p.z}`
        if (seen.has(k)) continue
        const q = { ...p }
        collide(q)
        if (Math.hypot(q.x - p.x, q.z - p.z) > 0.01) continue
        p.y = groundAt(p.x, p.z, a.y)
        if (p.y > a.y + 0.36) continue
        seen.add(k)
        todo.push(p)
      }
    }
    return seen
  }
  const open = flood(false)
  const near = (seen: Set<string>, x: number, z: number, r: number) => [...seen].some((k) => { const [a, b] = k.split(',').map(Number); return Math.hypot(a - x, b - z) < r })
  for (const s of RN_STORES) { const f = before(s); assert.ok(near(open, f.x, f.z, 0.8), JSON.stringify(s)); assert.equal(zoneAt(f.x, f.z), 'ramhlun') }
  for (const b of RN_BENCHES) assert.ok(near(open, b.x, b.z, 2.2), JSON.stringify(b))
  const shut = flood(true)
  assert.ok(![...shut].some((k) => Number(k.split(',')[1]) < -20.5), 'there is another way in')
  // Rent runs from 5,000 to 10,000 coins, dearer toward the main lane
  assert.deepEqual([Math.min(...RN_FEES), Math.max(...RN_FEES)], [5000, 10000])
  const mid = (RN_LANES[0].x0 + RN_LANES[0].x1) / 2
  const by = RN_STORES.map((s, i) => ({ d: Math.abs(s.x - mid), fee: RN_FEES[i] })).sort((a, b) => a.d - b.d)
  by.forEach((s, i) => assert.ok(!i || s.fee <= by[i - 1].fee))
  // Numbers that are already saved keep their meaning, and 30, once a tent, cannot be rented
  assert.equal(PLOTS.length, 30 + RN_STORES.length)
  assert.deepEqual([stallOk(29), stallOk(30), stallOk(31), stallOk(PLOTS.length), stallOk(PLOTS.length + 1)], [true, false, true, true, false])
  assert.deepEqual([plotName(28), plotName(30), isStore(28), isStore(30)], ['Stall 29', 'Store 1', false, true])
  assert.equal(stallFee(31), RN_FEES[0])
  assert.equal(BENCHES.filter((b) => !b.rn && !b.ruai && !b.tlang).length, 9)
})
test('loadouts only keep what the wallet owns', async () => {
  const { cleanLoadout, magOf, BLASTERS, DEFAULT_LOADOUT, kitOf } = await import('../src/index.ts')
  assert.deepEqual(cleanLoadout({ primary: 'gelFrost', secondary: 'sword', laser: true, suppressor: true, mag: 3 }, []), DEFAULT_LOADOUT)
  const l = cleanLoadout({ primary: 'gelFrost', secondary: 'sword', laser: true, mag: 3 }, ['gelFrost', 'sword', 'att.laser', 'att.mag1'])
  assert.equal(l.primary, 'gelFrost')
  assert.equal(l.secondary, 'sword')
  assert.equal(l.mag, 1)
  assert.equal(kitOf(l), 1)
  assert.equal(magOf(BLASTERS.gelBlaster!, 3), 60)
  assert.ok(BLASTERS.gelFrost!.speed * 1.1 < 327, 'shot speeds must fit the int16 packing')
})

test('scheduled videos take their own time and never share it', async () => {
  const { showClash, showNow, showsNext } = await import('../src/index.ts')
  const show = (id: number, at: number, until: number) => ({ id, vid: 'x0000000000', title: '', at, until, live: false })
  const list = [show(2, 5000, 6000), show(1, 1000, 2000)]
  assert.equal(showNow(list, 999), null)
  assert.equal(showNow(list, 999, 100)?.id, 1)
  assert.equal(showNow(list, 1000)?.id, 1)
  assert.equal(showNow(list, 2000), null)
  assert.deepEqual(showsNext(list, 500).map((s) => s.id), [1, 2])
  assert.deepEqual(showsNext(list, 1500).map((s) => s.id), [2])
  assert.equal(showClash(list, 2000, 5000), null)
  assert.equal(showClash(list, 1999, 3000)?.id, 1)
  assert.equal(showClash(list, 500, 9000)?.id, 2)
  // A live show without a set end makes room for one with a time, and comes back after it
  const open = [{ ...show(3, 100, 1e12), live: true, open: true }, ...list]
  assert.deepEqual([500, 1500, 2500].map((t) => showNow(open, t)?.id), [3, 1, 3])
  assert.equal(showClash(open, 2000, 5000), null)
})
test('messages of only emoji are counted, everything else is text', () => {
  for (const [s, n] of [['❤️', 1], ['👍🏽', 1], ['👩‍❤️‍👨', 1], ['🇮🇳', 1], ['1️⃣', 1], ['😂 😂', 2], ['🎄🎅🏻⛄', 3], ['hi 😂', 0], ['12', 0], ['', 0], [' ', 0], ['*', 0]] as const) assert.equal(emojiCount(s), n, s)
  assert.ok(isReaction('🙏') && !isReaction('🙏🙏') && !isReaction('ok') && !isReaction(null))
})

test('festive cards go by the date in India', () => {
  const at = (s: string) => festiveOn(Date.parse(s))
  assert.equal(at('2026-12-24T23:59:59+05:30'), null)
  assert.deepEqual(at('2026-12-25T00:00:00+05:30'), { id: 'christmas', year: 2026 })
  assert.deepEqual(at('2026-12-25T23:59:59+05:30'), { id: 'christmas', year: 2026 })
  assert.equal(at('2026-12-26T00:00:00+05:30'), null)
  assert.equal(at('2026-12-31T23:59:59+05:30'), null)
  assert.deepEqual(at('2027-01-01T00:00:00+05:30'), { id: 'newYear', year: 2027 })
  assert.equal(at('2027-01-02T00:00:00+05:30'), null)
})

test('Dawhthlak Zan: plates on the 24th, gifts on the 25th, in India', () => {
  const at = (s: string) => thlengPhase(Date.parse(s))
  assert.equal(at('2026-12-23T23:59:59+05:30'), null)
  assert.equal(at('2026-12-24T00:00:00+05:30'), 'place')
  assert.equal(at('2026-12-24T23:59:59+05:30'), 'place')
  assert.equal(at('2026-12-25T00:00:00+05:30'), 'open')
  assert.equal(at('2026-12-25T23:59:59+05:30'), 'open')
  assert.equal(at('2026-12-26T00:00:00+05:30'), null)
  assert.equal(at('2026-11-24T12:00:00+05:30'), null)
})
test('the professional camera is 500 coins in the store', () => {
  assert.equal(priceOf('proCamera'), 500)
  assert.equal(nameOf('proCamera'), 'Professional camera')
})
test('a plate holds coins or something new from the store', () => {
  let things = 0
  for (let i = 0; i < 4000; i++) {
    const g = thlengGift(['pet.fox'])
    if (g.coins) { assert.ok(g.coins >= 100 && g.coins <= 1000 && !g.key); continue }
    things++
    assert.ok(priceOf(g.key!)! <= 1200 && g.key !== 'thleng' && g.key !== 'pet.fox' && !isFood(g.key), g.key)
  }
  assert.ok(things > 1300 && things < 1900, `${things}`)
  const all = new Set<string>()
  for (let i = 0; i < 60000 && all.size < 1000; i++) { const g = thlengGift([...all], Math.random); if (g.key) all.add(g.key) }
  assert.deepEqual(thlengGift([...all], () => 0.999), { coins: THLENG_SPARE })
})
test('the plate tables are only solid while they stand there', () => {
  const p = { x: SIDE_SCREEN.x, y: 0, z: 3.8 }
  setThlengTables(false); collide(p); assert.equal(p.z, 3.8)
  setThlengTables(true); collide(p); assert.ok(p.z > 4)
  setThlengTables(false)
})
