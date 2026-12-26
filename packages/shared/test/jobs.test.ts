import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pickupOf, KAWNCHEI_GATES, gateFor, BOOTHS, CAFE, JOBS, KITCHEN, PLACES, PLOTS, RN, RN_LAP, TLANG_FOOT, TLANG_PEAK, TRAIL, onTlang, type PlaceId, cleanDishes, dishesCost, fareFor, follow, hill, isLate, isStars, isTip, metresOn, paved, plotFull, nightBonus, nightHours, ratingText, rideTo, routeMetres, solidAt, spotAt, spotName, wayTo } from '../src/index.ts'

test('a fare is a base and a coin for every started stretch', () => {
  assert.equal(fareFor(0), JOBS.base)
  assert.equal(fareFor(1), JOBS.base + 1)
  assert.equal(fareFor(150), 28)
})
test('the late night bonus runs from evening to early morning in India, and is half the fare', () => {
  const at = (h: number, m = 0) => Date.UTC(2026, 11, 24, h, m) - 5.5 * 3_600_000
  assert.deepEqual([at(21, 59), at(22), at(23, 30), at(24), at(28, 59), at(29), at(12)].map(isLate), [false, true, true, true, true, false, false])
  assert.deepEqual([nightBonus(28), nightBonus(11)], [14, 6])
  assert.equal(nightHours(), '10 PM to 5 AM')
})
test('orders only hold what the cafe and the Store sell, in amounts one can carry', () => {
  assert.deepEqual(cleanDishes([{ item: 'thingpui', n: 1 }, { item: 'thingpui', n: 2 }, { item: 'sticks', n: 1 }, { item: 'thleng', n: 1 }, { item: 'bike', n: 1 }, { item: 'apiIce', n: 1 }, { item: 'toString', n: 1 }]), [{ item: 'thingpui', n: 3 }])
  assert.deepEqual(cleanDishes([{ item: 'tent2', n: 2 }, { item: 'hoverboard', n: 3 }, { item: 'popcorn', n: 2 }]), [{ item: 'tent2', n: 2 }, { item: 'hoverboard', n: 1 }, { item: 'popcorn', n: 1 }])
  assert.equal(dishesCost([{ item: 'tent', n: 2 }, { item: 'skates', n: 1 }, { item: 'cocoa', n: 1 }]), 675)
  assert.deepEqual([pickupOf([{ item: 'tent', n: 1 }]).name, pickupOf([{ item: 'tent', n: 1 }, { item: 'chaw', n: 1 }]).name], ['Store', 'Thingpui Dawr'])
  assert.equal(dishesCost([{ item: 'thingpui', n: 3 }]), 15)
  for (const bad of [null, [], [{ item: 'thingpui', n: -1 }], [{ item: 'thingpui', n: 1.5 }], [{ item: 'chaw', n: JOBS.portions + 1 }, { item: 'thingpui', n: 1 }]]) assert.equal(cleanDishes(bad), null)
})
test('the corner row holds four tents, evenly spaced', () => {
  const row = [CAFE, ...BOOTHS.filter((b) => b.id !== 'spin')].sort((a, b) => a.z - b.z)
  assert.equal(row.length, 4)
  assert.ok(row.every((b) => b.x === CAFE.x && b.ry === CAFE.ry))
  const gaps = row.slice(1).map((b, i) => Math.round((b.z - row[i].z) * 100) / 100)
  assert.equal(new Set(gaps).size, 1)
})
test('every place a ride goes to can be reached, and the way never runs through a wall', () => {
  const keys = [...(Object.keys(PLACES) as PlaceId[]).map((id) => `place:${id}`), 'cafe', ...BOOTHS.map((b) => `booth:${b.id}`), 'plot:3', `plot:${PLOTS.length - 1}`]
  for (const k of keys) {
    const at = rideTo(k)!
    const w = wayTo(at.x, at.z)
    const m = metresOn(w, KITCHEN.x, KITCHEN.z)
    // Round the end of the street can be shorter than straight across
    const straight = Math.min(...(at.z < RN.z1 ? [0, RN_LAP] : [0]).map((lap) => Math.hypot(at.x + lap - KITCHEN.x, at.z - KITCHEN.z)))
    assert.ok(Number.isFinite(m) && m >= straight - 3 && m < straight * 2.2 + 40, `${k}: ${m} for ${straight}`)
    for (const p of follow(w, KITCHEN.x, KITCHEN.z).slice(0, -1)) {
      const x = p.x < RN.x0 ? p.x + RN_LAP : p.x > RN.x1 ? p.x - RN_LAP : p.x
      if (k !== 'place:stage') assert.ok(!solidAt(x, hill(x, p.z) + 0.9, p.z) || Math.abs(p.z) > 100, `${k} passes ${x}, ${p.z}`)
    }
  }
  assert.equal(rideTo('plot:3')!.name, plotFull(3))
  for (const bad of ['place:moon', 'plot:999', 'booth:x', 7, undefined]) assert.equal(rideTo(bad), null)
})
test('the way keeps to the paths and roads, and only leaves them for a spot beside them', () => {
  const spots: { x: number; z: number }[] = []
  for (let x = RN.x0 + 3; x < RN.x1; x += 11) for (let z = RN.z0 + 2; z < 80; z += 9) { const p = spotAt(x, z); if (p && paved(p.x, p.z)) spots.push(p) }
  assert.ok(spots.length > 60)
  // The grid is a little coarser than the edge of a path
  const on = (x: number, z: number) => { const a = x < RN.x0 ? x + RN_LAP : x > RN.x1 ? x - RN_LAP : x; return [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([dx, dz]) => paved(a + dx, z + dz)) }
  for (const to of spots.filter((_, i) => i % 4 === 0)) {
    const w = wayTo(to.x, to.z)
    for (const from of spots) {
      let a: { x: number; z: number } = from
      // The first and last metres join the grid, everything between is on the path
      let off = 0
      for (const b of follow(w, from.x, from.z)) {
        const d = Math.hypot(b.x - a.x, b.z - a.z)
        for (let t = 0; t < d; t += 0.25) if (!on(a.x + ((b.x - a.x) * t) / d, a.z + ((b.z - a.z) * t) / d)) off += 0.25
        a = b
      }
      assert.ok(off < 1, `${from.x},${from.z} to ${to.x},${to.z}: ${off} m off the paths`)
    }
  }
})
test('riders get up Sakawrhmuituai Tlang by its trail, all the way to the top', () => {
  assert.equal(rideTo('place:peak')!.name, 'Sakawrhmuituai Tlang peak')
  const end = TRAIL[TRAIL.length - 1]
  for (const to of [TLANG_PEAK, spotAt(end.x, end.z)!]) {
    const w = wayTo(to.x, to.z)
    const s = TRAIL.reduce((a, b) => (Math.hypot(b.x - to.x, b.z - to.z) < Math.hypot(a.x - to.x, a.z - to.z) ? b : a)).s
    const m = metresOn(w, TLANG_FOOT.x, TLANG_FOOT.z)
    assert.ok(m > s * 0.8 && m < s * 1.2 + 5, `${m} m for ${s} of trail`)
    let a: { x: number; z: number } = TLANG_FOOT
    for (const b of follow(w, a.x, a.z)) {
      const d = Math.hypot(b.x - a.x, b.z - a.z)
      for (let t = 0; t < d; t += 0.25) { const [x, z] = [a.x + ((b.x - a.x) * t) / d, a.z + ((b.z - a.z) * t) / d]; assert.ok(z < 83 || onTlang(x, z), `off the trail at ${x}, ${z}`) }
      a = b
    }
  }
  // The woods beside it are nowhere to go
  assert.equal(spotAt(-60, 150), null)
  // From the fest it goes through the park without leaving the paths for long
  assert.ok(routeMetres(KITCHEN, TLANG_PEAK) < 460, `${routeMetres(KITCHEN, TLANG_PEAK)}`)
})
test('a ride can go to any spot on the map that a scooter gets to', () => {
  // Out in the open it is exactly the spot, on a place it is that place
  assert.deepEqual([rideTo('at:30,56')?.x, rideTo('at:30,56')?.z], [30, 56])
  assert.deepEqual(rideTo(`at:${PLACES.stage.x},${PLACES.stage.z}`), rideTo('place:stage'))
  assert.equal(spotName(PLACES.arcade.x, PLACES.arcade.z - 5), `Near ${PLACES.arcade.name}`)
  for (const bad of ['at:0,-90', 'at:900,0', 'at:1', 'at:1,2,3', 'at:NaN,0', 'at:1e2,3', 'at:']) assert.equal(rideTo(bad), null, bad)
  // Anywhere else it ends where one can stand
  for (let x = RN.x0; x < RN.x1; x += 7) for (let z = RN.z0; z < 84; z += 7) {
    const p = spotAt(x, z)
    if (p) assert.ok(p.name && Math.hypot(p.x - x, p.z - z) <= 8 && Number.isFinite(wayTo(p.x, p.z).far.find((d) => d === 0) ?? NaN), `${x}, ${z}`)
  }
})
test('in the No Vehicle Zone people meet their rider at the nearest entrance, which a scooter gets to', () => {
  const [main, east] = KAWNCHEI_GATES
  assert.deepEqual([gateFor({ x: -60, z: -38 }, true), gateFor({ x: 30, z: -38 }, true)], [main, east])
  // Round the end of the street the east one is closer
  assert.equal(gateFor({ x: RN.x0 + 4, z: -38 }, true), east)
  assert.deepEqual([gateFor({ x: -60, z: -38 }, false), gateFor({ x: 0, z: 20 }, true), gateFor(main, true)], [null, null, null])
  for (const g of KAWNCHEI_GATES) assert.ok(paved(g.x, g.z) && !solidAt(g.x, 0.5, g.z) && routeMetres(KITCHEN, g) < 200, g.name)
})
test('the way round the end of Ramhlun North is the short one', () => {
  assert.ok(routeMetres({ x: RN.x0 + 5, z: -36 }, { x: RN.x1 - 5, z: -36 }) < 60)
})
test('stars go from one to five, and a tip is one of the amounts on offer', () => {
  assert.deepEqual([0, 1, 5, 6, 2.5, '5'].map(isStars), [false, true, true, false, false, false])
  assert.deepEqual([0, 10, 7, -5, 1000, undefined].map(isTip), [true, true, false, false, false, false])
  assert.deepEqual([ratingText({ avg: 0, n: 0 }), ratingText({ avg: 5, n: 1 })], ['New', '5.0'])
})
