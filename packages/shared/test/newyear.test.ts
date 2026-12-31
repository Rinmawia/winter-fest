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

test('every show site stands clear, all round the map', () => {
  assert.deepEqual(NEW_YEAR_SITES.map((s) => s.id), ['stage', 'divide', 'peak', 'park', 'carnival', 'ramhlun', 'river', 'drive', 'corners'])
  for (const site of NEW_YEAR_SITES) {
    assert.ok(site.spots.length >= 5, site.id)
    for (const s of site.spots) assert.equal(solidAt(s.x, s.y, s.z), false, `${site.id} ${s.x},${s.y},${s.z}`)
  }
  const by = (id: string) => NEW_YEAR_SITES.find((s) => s.id === id)!.spots
  assert.ok(by('stage').every((s) => s.z < -11 && Math.abs(s.x) <= 16 && s.y < 1), 'stage spots are behind the stage')
  assert.ok(by('divide').every((s) => Math.abs(s.x + 104) < 0.01 && s.z > -8.5 && s.z < 81 && s.y > 5 && s.y < 7), 'divide spots are over the park-carnival hedge')
  assert.ok(by('peak').every((s) => Math.hypot(s.x - TLANG_PEAK.x, s.z - TLANG_PEAK.z) <= 4.01 && s.y > 40), 'peak spots ring the peak')
  // Every corner of the world: drive-in east, carnival and Ramhlun west, Ramhlun north, river and peak south, fest corners
  assert.ok(by('drive').some((s) => s.x > 100), 'east')
  assert.ok(by('carnival').some((s) => s.x < -140) && by('ramhlun').some((s) => s.x < -140), 'west')
  assert.ok(by('ramhlun').every((s) => s.z < -30), 'north')
  assert.ok(by('river').some((s) => s.z > 200), 'south')
  assert.ok(by('corners').some((s) => s.x < -40 && s.z > 60) && by('corners').some((s) => s.x > 40 && s.z < 10), 'fest corners')
})

test('the beats are the same for everybody, fire all round the map, and go high', () => {
  const last = Math.floor((NEW_YEAR_SHOW.ms - 1) / NEW_YEAR_SHOW.beatMs)
  assert.deepEqual(newYearBeat(1234), newYearBeat(1234))
  assert.equal(newYearBeat(0).length, 10) // opening salvo from all sites
  assert.equal(newYearBeat(7).length, 7) // a volley across the map on every 8th beat
  assert.equal(newYearBeat(6).length, 2)
  assert.equal(newYearBeat(last).length, 6) // the finale, every beat of the last minute
  const area = (x: number, y: number, z: number) =>
    y > 40 ? 'peak'
      : z < -19 ? 'ramhlun'
        : Math.abs(x + 104) < 0.8 && y > 5 && y < 8 ? 'divide'
          : x <= -104 ? 'carnival'
            : x > 60 ? 'drive'
              : z > 130 ? 'river'
                : Math.abs(x) < 16 && z < -10 ? 'stage'
                  : x > -104 && x < -58 ? 'park'
                    : 'corners'
  const count: Record<string, number> = {}
  let total = 0
  for (let i = 0; i <= last; i++) {
    for (const r of newYearBeat(i)) {
      const [x, y, z] = r.p
      const [vx, vy, vz] = r.v
      assert.ok(vy > 28 && vy < 38, `up speed ${vy}`)
      assert.ok(Math.hypot(vx, vy, vz) < 40, `speed ${Math.hypot(vx, vy, vz)}`)
      assert.ok(r.fuse >= 1.3 && r.fuse <= 1.8, `fuse ${r.fuse}`)
      const burst = vy * r.fuse - 1.25 * r.fuse * r.fuse
      assert.ok(burst > 32, `bursts at ${burst.toFixed(1)} m is not high enough`)
      assert.ok(Number.isInteger(r.hue) && r.hue >= 0 && r.hue < 360, `hue ${r.hue}`)
      assert.ok(Number.isInteger(r.style) && r.style >= 0 && r.style < 4, `style ${r.style}`)
      assert.equal(solidAt(x, y, z), false, `solid at ${x},${y},${z}`)
      const where = area(x, y, z)
      count[where] = (count[where] ?? 0) + 1
      total++
    }
  }
  for (const where of ['stage', 'divide', 'peak', 'park', 'carnival', 'ramhlun', 'river', 'drive', 'corners'])
    assert.ok((count[where] ?? 0) > 500, `${where} only got ${count[where] ?? 0} shells`)
  assert.ok(total > 12000 && total < 30000, `total ${total}`)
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
