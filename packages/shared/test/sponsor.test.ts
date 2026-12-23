import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BENCHES, BOXES, BOOTHS, DISCS, PATH_W, SPONSOR_STANDS, STALLS, STAND_W, before, collide, hill, inWorld, toPath } from '../src/index.ts'

test('sponsor banners stand clear of paths, seats, trees and each other, and are solid', () => {
  for (const s of SPONSOR_STANDS) {
    const half = (s.tall ? STAND_W.tall : STAND_W.wide) / 2 + 0.1
    for (const k of [-half, -half / 2, 0, half / 2, half]) {
      const x = s.x + Math.cos(s.ry) * k
      const z = s.z - Math.sin(s.ry) * k
      const at = JSON.stringify({ ...s, k })
      assert.ok(inWorld(x, z), at)
      assert.ok(toPath(x, z) > PATH_W / 2 + 0.2, `on a path ${at}`)
      for (const b of BENCHES) assert.ok(Math.hypot(b.x - x, b.z - z) > 1.7, `on a bench ${at}`)
      for (const b of BOXES) assert.ok(x < b.x0 - 0.2 || x > b.x1 + 0.2 || z < b.z0 - 0.2 || z > b.z1 + 0.2 || (b.bottom ?? 0) > hill(x) + 4, `in a box ${at} ${JSON.stringify(b)}`)
      for (const d of DISCS) if (d.r !== 0.2 || Math.hypot(d.x - s.x, d.z - s.z) > half) assert.ok(Math.hypot(d.x - x, d.z - z) > d.r + 0.4, `in a tree or post ${at} ${JSON.stringify(d)}`)
      for (const p of [...STALLS, ...BOOTHS]) { const f = before(p); assert.ok(Math.hypot(f.x - x, f.z - z) > 1, `before a tent ${at}`) }
    }
    const p = { x: s.x + Math.sin(s.ry) * 0.05, y: hill(s.x), z: s.z + Math.cos(s.ry) * 0.05 }
    collide(p)
    assert.ok(Math.hypot(p.x - s.x, p.z - s.z) > 0.3, 'walked through a banner')
  }
})
