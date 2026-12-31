import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DRONE_FRAME_MS, NEW_YEAR_DRONE_FRAMES, NEW_YEAR_PLACES, NEW_YEAR_SHOW, NEW_YEAR_SITES, TLANG_PEAK, fireworkSpotAt, hill, inArena, newYearBeat, newYearDroneFrame, newYearShow, solidAt, zoneAt,
} from '../src/index.ts'

test('the New Year show runs midnight to 1 AM in India on 1 January 2027', () => {
  const at = Date.parse('2027-01-01T00:00:00+05:30')
  assert.equal(NEW_YEAR_SHOW.at, at)
  assert.equal(NEW_YEAR_SHOW.ms, 3_600_000)
  assert.equal(newYearShow(at - 1), false)
  assert.equal(newYearShow(at), true)
  assert.equal(newYearShow(Date.parse('2027-01-01T00:59:59.999+05:30')), true)
  assert.equal(newYearShow(Date.parse('2027-01-01T01:00:00+05:30')), false)
  assert.equal(newYearShow(Date.parse('2026-12-31T23:59:59+05:30')), false)
  assert.equal(newYearShow(Date.parse('2028-01-01T00:30:00+05:30')), false)
})

test('during the New Year hour the drones fly only the greetings, one after another', () => {
  assert.deepEqual(NEW_YEAR_DRONE_FRAMES.map((f) => (f.kind === 'text' ? f.text : '')), ['Happy New Year', '2027', 'Thank you for playing tlangmi.co'])
  const at = NEW_YEAR_SHOW.at
  assert.equal(newYearDroneFrame(at), 0)
  assert.equal(newYearDroneFrame(at + DRONE_FRAME_MS), 1)
  assert.equal(newYearDroneFrame(at + 2 * DRONE_FRAME_MS), 2)
  assert.equal(newYearDroneFrame(at + 3 * DRONE_FRAME_MS), 0)
})

test('every show site stands clear, all round the map', () => {
  assert.deepEqual(NEW_YEAR_SITES.map((s) => s.id), ['stage', 'divide', 'drones', 'peak', 'west', 'cliff', 'hill', 'ring', 'park', 'carnival', 'ramhlun', 'river', 'drive', 'corners'])
  for (const site of NEW_YEAR_SITES) {
    assert.ok(site.spots.length >= 5, site.id)
    for (const s of site.spots) assert.equal(solidAt(s.x, s.y, s.z), false, `${site.id} ${s.x},${s.y},${s.z}`)
  }
  const by = (id: string) => NEW_YEAR_SITES.find((s) => s.id === id)!.spots
  assert.ok(by('stage').every((s) => s.z < -11 && Math.abs(s.x) <= 16 && s.y < 1), 'stage spots are behind the stage')
  assert.ok(by('divide').every((s) => Math.abs(s.x + 104) < 0.01 && s.z > -8.5 && s.z < 81 && s.y > 5 && s.y < 7), 'divide spots are over the park-carnival hedge')
  // The drone-side spots ring the drone show at (-46, 24), so bursts break beside and above its words
  assert.ok(by('drones').every((s) => { const d = Math.hypot(s.x + 46, s.z - 24); return d >= 14 && d <= 28 }), 'drone-side spots ring the drone show')
  assert.ok(by('peak').every((s) => Math.hypot(s.x - TLANG_PEAK.x, s.z - TLANG_PEAK.z) <= 4.01 && s.y > 40), 'peak spots ring the peak')
  // The west side of the peak: a fan from the ridge just west of it down its west face
  assert.ok(by('west').every((s) => s.x >= -108 && s.x <= -95 && s.z > 180 && s.z < 212), 'west spots are west of the peak')
  assert.ok(by('west').some((s) => s.y > 35) && by('west').some((s) => s.y < 15), 'west spots run from the top down the west face')
  // The west cliff runs down the west side of the ridge, and the hillside follows the trail below the crest
  assert.ok(by('cliff').every((s) => s.z > 145 && s.z < 275 && s.x < -70), 'cliff spots are west of the ridge')
  assert.ok(by('cliff').some((s) => s.y < 12) && by('cliff').some((s) => s.y > 20), 'cliff spots run from the cliff top down the face')
  assert.ok(by('hill').every((s) => s.z > 95 && s.z < 165 && s.y > 3 && s.y < 30), 'hill spots are on the way up')
  // The ring covers the hill station's corners: north-west above the gate, east of the crest and camp, and the south end
  assert.ok(by('ring').every((s) => s.z > 85 && s.z < 295 && s.x > -125 && s.x < -25), 'ring spots ring the hill station')
  assert.ok(by('ring').some((s) => s.z < 110) && by('ring').some((s) => s.z > 275), 'ring spread north to south')
  assert.ok(by('ring').some((s) => s.x > -35) && by('ring').some((s) => s.x < -112), 'ring spread east to west')
  // Every corner of the world: drive-in east, carnival and Ramhlun west, Ramhlun north, river and peak south, fest corners
  assert.ok(by('drive').some((s) => s.x > 100), 'east')
  assert.ok(by('carnival').some((s) => s.x < -140) && by('ramhlun').some((s) => s.x < -140), 'west')
  assert.ok(by('ramhlun').every((s) => s.z < -30), 'north')
  assert.ok(by('river').some((s) => s.z > 200), 'south')
  assert.ok(by('corners').some((s) => s.x < -40 && s.z > 60) && by('corners').some((s) => s.x > 40 && s.z < 10), 'fest corners')
})

test('the beats are the same for everybody, fire all round the map and mostly at the hill station, and go high', () => {
  const last = Math.floor((NEW_YEAR_SHOW.ms - 1) / NEW_YEAR_SHOW.beatMs)
  assert.deepEqual(newYearBeat(1234), newYearBeat(1234))
  assert.equal(newYearBeat(0).length, 19) // opening salvo from all sites, the hill quad and 3 beside the drone show
  assert.equal(newYearBeat(7).length, 15) // a volley across the map on every 8th beat, the hill quad and 2 beside the drones
  assert.equal(newYearBeat(6).length, 8) // 3 from the beat's site, 4 at the hill station and 1 beside the drone show
  assert.equal(newYearBeat(last).length, 15) // the finale, every beat of the last minute
  // Which site a shell came from: the nearest of the sites' launch spots (the scatter is only a few metres)
  const siteOf = (x: number, z: number) => {
    let best = ''
    let bd = Infinity
    for (const s of NEW_YEAR_SITES) {
      for (const p of s.spots) {
        const d = Math.hypot(p.x - x, p.z - z)
        if (d < bd) { bd = d; best = s.id }
      }
    }
    return best
  }
  const count: Record<string, number> = {}
  let total = 0
  let minBurst = Infinity
  let maxBurst = 0
  for (let i = 0; i <= last; i++) {
    for (const r of newYearBeat(i)) {
      const [x, y, z] = r.p
      const [vx, vy, vz] = r.v
      assert.ok(vy > 28 && vy < 38, `up speed ${vy}`)
      assert.ok(Math.hypot(vx, vy, vz) < 40, `speed ${Math.hypot(vx, vy, vz)}`)
      assert.ok(r.fuse >= 0.8 && r.fuse <= 2.0, `fuse ${r.fuse}`)
      const burst = vy * r.fuse - 1.25 * r.fuse * r.fuse
      assert.ok(burst > 25 && burst < 70, `bursts at ${burst.toFixed(1)} m`)
      minBurst = Math.min(minBurst, burst)
      maxBurst = Math.max(maxBurst, burst)
      assert.ok(Number.isInteger(r.hue) && r.hue >= 0 && r.hue < 360, `hue ${r.hue}`)
      assert.ok(Number.isInteger(r.style) && r.style >= 0 && r.style < 6, `style ${r.style}`)
      assert.equal(solidAt(x, y, z), false, `solid at ${x},${y},${z}`)
      const where = siteOf(x, z)
      count[where] = (count[where] ?? 0) + 1
      total++
    }
  }
  assert.ok(maxBurst - minBurst > 25, `burst heights only vary from ${minBurst.toFixed(1)} to ${maxBurst.toFixed(1)}`)
  for (const site of NEW_YEAR_SITES) assert.ok((count[site.id] ?? 0) > 800, `${site.id} only got ${count[site.id] ?? 0} shells`)
  for (const id of ['peak', 'west', 'cliff', 'hill', 'ring']) assert.ok((count[id] ?? 0) > 4000, `hill station ${id} only got ${count[id] ?? 0} shells`)
  const hill = (count.peak ?? 0) + (count.west ?? 0) + (count.cliff ?? 0) + (count.hill ?? 0) + (count.ring ?? 0)
  assert.ok(hill > total * 0.4, `the hill station is only ${Math.round((100 * hill) / total)}% of the show`)
  assert.ok(total > 55000 && total < 80000, `total ${total}`)
})

function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

test('during the New Year hour fireworks lie on clear ground at every place on the map', () => {
  const zones = new Set<string>()
  for (const place of NEW_YEAR_PLACES) {
    const rnd = seeded(place.name.length * 1009 + 7)
    let got = 0
    for (let i = 0; i < 60; i++) {
      const s = fireworkSpotAt(place, rnd)
      if (!s) continue
      got++
      assert.equal(inArena(s.z), false, place.name)
      assert.ok(Math.abs(s.y - hill(s.x, s.z)) < 0.02, `${place.name} height at ${s.x},${s.z}`)
      assert.equal(solidAt(s.x, s.y + 0.6, s.z), false, `${place.name} solid at ${s.x},${s.z}`)
      zones.add(zoneAt(s.x, s.z))
    }
    assert.ok(got >= 55, `${place.name}: only ${got} of 60 rolls found room`)
  }
  // Every zone anyone walks in gets fireworks (the arena only opens for matches, so it is left out)
  for (const z of ['pit', 'plaza', 'stalls', 'arcade', 'christmas', 'photo', 'rewards', 'backyard', 'park', 'carnival', 'ramhlun', 'tlang', 'river', 'drive'])
    assert.ok(zones.has(z), 'no firework spot in the ' + z + ' zone')
})
