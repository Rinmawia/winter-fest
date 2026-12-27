import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PEAK_PLANE, airplane, flock, hillStar, istHour, moonPhase, morningMist, peakPlane, pickOn, shootingStar, sunAt, sunTimes, starAt } from '../src/index.ts'

const at = (s: string) => Date.parse(`${s}+05:30`)
const near = (ms: number, s: string, minutes = 2) => assert.ok(Math.abs(ms - at(s)) < minutes * 60_000, `${new Date(ms + 19_800_000).toISOString()} is not ${s}`)

test('the sun rises and sets when it does in Aizawl', () => {
  // From sunrise-sunset.org
  const t = sunTimes(at('2026-12-26T12:00:00'))
  near(t.rise, '2026-12-26T05:59:13')
  near(t.set, '2026-12-26T16:39:56')
  near(sunTimes(at('2027-07-03T00:10:00')).set, '2027-07-03T18:10:00')
  near(sunTimes(at('2027-06-08T23:50:00')).rise, '2027-06-08T04:31:00')
})
test('it comes up in the east, stands in the south at noon and goes down in the west', () => {
  const az = (s: string) => sunAt(at(s)).az
  assert.ok(az('2026-12-26T06:10:00') > 90 && az('2026-12-26T06:10:00') < 130)
  assert.ok(Math.abs(az('2026-12-26T11:20:00') - 180) < 5)
  assert.ok(az('2026-12-26T16:30:00') > 230 && az('2026-12-26T16:30:00') < 270)
  assert.ok(sunAt(at('2026-12-26T00:00:00')).alt < -70)
})
test('the moon: full on 24 December 2026, new on 7 January 2027', () => {
  assert.ok(moonPhase(at('2026-12-24T07:00:00')).lit > 0.98)
  assert.ok(moonPhase(at('2027-01-08T02:00:00')).lit < 0.02)
  assert.equal(moonPhase(at('2026-12-18T20:00:00')).growing, true)
  assert.equal(moonPhase(at('2026-12-29T20:00:00')).growing, false)
})
test('mist comes before dawn and is gone by half past ten', () => {
  const mist = (s: string) => morningMist(at(`2026-12-26T${s}:00`))
  assert.equal(mist('02:00'), 0)
  assert.ok(mist('07:00') > 0.5)
  assert.ok(mist('09:30') < mist('07:00'))
  for (const s of ['10:30', '14:00', '20:00']) assert.equal(mist(s), 0)
  assert.equal(istHour(at('2026-12-26T06:30:00')), 6.5)
})
test('shooting stars, airplanes and birds come by now and then', () => {
  const from = at('2026-12-26T00:00:00')
  const share = (f: typeof flock, step: number) => { let n = 0; for (let i = 0; i < 20_000; i++) if (f(from + i * step)) n++; return n / 20_000 }
  assert.ok(Math.abs(share(airplane, 5000) - 0.2125) < 0.05)
  assert.ok(Math.abs(share(flock, 5000) - 0.446) < 0.06)
  assert.ok(Math.abs(share(shootingStar, 300) - 0.00715) < 0.005)
  // Up on the hill there are many more
  assert.ok(share(hillStar, 300) > 8 * share(shootingStar, 300))
})

test('the pole star stands still in the north, as high as Aizawl lies north', () => {
  for (const h of [0, 6, 12, 18]) {
    const p = starAt(Date.UTC(2026, 11, 26, h), 37.95, 89.26)
    assert.ok(Math.abs(p.alt - 23.73) < 0.8, `${p.alt}`)
    assert.ok(p.az < 1 || p.az > 359, `${p.az}`)
  }
})

test('an airplane comes over the peak at every quarter of an hour, day and night', () => {
  for (let q = 0; q < 96; q++) {
    const from = at('2026-12-27T00:00:00') + q * 15 * 60_000
    assert.equal(peakPlane(from - 1), null)
    assert.equal(peakPlane(from)?.age, 0)
    assert.equal(peakPlane(from + PEAK_PLANE.takes)?.seed, peakPlane(from)?.seed)
  }
})
test('picked weather lasts until its time, or until it is changed', () => {
  assert.equal(pickOn(null, 5), null)
  assert.equal(pickOn({ kind: 'rain', until: null }, 1e15)?.kind, 'rain')
  assert.equal(pickOn({ kind: 'rain', until: 10 }, 9)?.kind, 'rain')
  assert.equal(pickOn({ kind: 'rain', until: 10 }, 10), null)
})
