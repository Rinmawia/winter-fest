import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  NEW_YEAR_PLACES, NEW_YEAR_SHOW, NEW_YEAR_SITES, TLANG_PEAK, fireworkSpotAt, hill, inArena, newYearBeat, newYearShow, solidAt, zoneAt,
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

test('the three show sites stand clear and in their places', () => {
  assert.deepEqual(NEW_YEAR_SITES.map((s) => s.id), ['stage', 'divide', 'peak'])
  for (const site of NEW_YEAR_SITES) {
    assert.ok(site.spots.length >= 7, site.id)
    for (const s of site.spots) assert.equal(solidAt(s.x, s.y, s.z), false, `${site.id} ${s.x},${s.y},${s.z}`)
  }
  const [stage, divide, peak] = NEW_YEAR_SITES
  assert.ok(stage.spots.every((s) => s.z < -11 && Math.abs(s.x) <= 16 && s.y < 1), 'stage spots are behind the stage')
  assert.ok(divide.spots.every((s) => Math.abs(s.x + 104) < 0.01 && s.z > -8.5 && s.z < 81 && s.y > 5 && s.y < 7), 'divide spots are over the park-carnival hedge')
  assert.ok(peak.spots.every((s) => Math.hypot(s.x - TLANG_PEAK.x, s.z - TLANG_PEAK.z) <= 4.01 && s.y > 40), 'peak spots ring the peak')
})

test('the beats are the same for everybody, and the hour fires from all three sites', () => {
  const last = Math.floor((NEW_YEAR_SHOW.ms - 1) / NEW_YEAR_SHOW.beatMs)
  assert.deepEqual(newYearBeat(1234), newYearBeat(1234))
  assert.equal(newYearBeat(0).length, 6) // opening salvo from all three sites
  assert.equal(newYearBeat(15).length, 5) // a volley on every 16th beat
  assert.equal(newYearBeat(5).length, 1)
  assert.equal(newYearBeat(last).length, 4) // the finale, every beat of the last minute
  const count = { stage: 0, divide: 0, peak: 0 }
  let total = 0
  for (let i = 0; i <= last; i++) {
    for (const r of newYearBeat(i)) {
      const [x, y, z] = r.p
      const [vx, vy, vz] = r.v
      assert.ok(vy > 20 && vy < 30, `up speed ${vy}`)
      assert.ok(Math.hypot(vx, vy, vz) < 30, `speed ${Math.hypot(vx, vy, vz)}`)
      assert.ok(Number.isInteger(r.hue) && r.hue >= 0 && r.hue < 360, `hue ${r.hue}`)
      assert.ok(Number.isInteger(r.style) && r.style >= 0 && r.style < 4, `style ${r.style}`)
      assert.equal(solidAt(x, y, z), false, `solid at ${x},${y},${z}`)
      if (y > 40) count.peak++
      else if (y > 5) count.divide++
      else {
        count.stage++
        assert.ok(z < -10, `stage shell not behind the stage: z=${z}`)
      }
      total++
    }
  }
  assert.ok(count.stage > 500 && count.divide > 500 && count.peak > 500, JSON.stringify(count))
  assert.ok(total > 3000 && total < 9000, `total ${total}`)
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
