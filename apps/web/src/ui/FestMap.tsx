import { ABOVE, ARM, BRIDGE, FALLS, FISH_STAND, JETTY, RIVER_PATH, SHORE, STREAM, GLADE, RUAI_COUNTER, RUAI_TABLE, RUAI_TABLES, ARCADE, BACKYARD, BOOTHS, CAFE, CARNIVAL, CATWALK, CLEARINGS, COASTER, COSMOS, FERRIS, GAME_BOOTHS, GROUND, KIDS, PARK, PATHS, PATH_W, PHOTO, PIT, RAMP, RESTROOMS, RN, RN_LANES, RN_LAP, RN_ROAD, RN_STORES, SHOPS, STAGE, STALLS, STREETS, TREE, TREE_WALK, ZIP, inArena, TLANG, TLANG_GATE, TLANG_PEAK, TRAIL, RIDGE_Z, toTrail } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { jobPins, wayLine } from '../lib/jobs.ts'
import { ents, me } from '../lib/runtime.ts'
import { get, hueOf, isContact, toast } from '../lib/store.ts'
import { rectOf } from '../lib/rect.ts'
import { Icon } from './Icon.tsx'

/** What the map covers: the whole ground, the back yard behind the stage, Ramhlun North behind that, and Sakawrhmuituai Tlang in the south. */
const MAP = { ...GROUND, z0: RN.z0, z1: TLANG.z1 }
/** Map labels, in world metres, with how far you must zoom in before the small ones show (pixels per metre). */
const LABELS: { t: string; x: number; z: number; big?: boolean; min?: number }[] = [
  { t: 'Stage', x: 0, z: -2.6, big: true }, { t: 'Fan pit', x: 0, z: 30, big: true }, { t: 'Wishing tree', x: TREE.x, z: 76.5 }, { t: 'Photobooth', x: -13.6, z: 69 },
  { t: 'Arcade', x: 21, z: 74 }, { t: 'Store', x: 39, z: 65.5 }, { t: 'Entrance', x: 0, z: 56 }, { t: 'Ngei Ngei Park', x: (PARK.x0 + PARK.x1) / 2, z: 26, big: true },
  { t: 'Open gym', x: -82, z: 41, min: 2.2 }, { t: 'Carnival games', x: -130, z: 4 }, { t: 'Shops', x: (SHOPS.x0 + SHOPS.x1) / 2, z: (SHOPS.z0 + SHOPS.z1) / 2, min: 2.2 },
  { t: 'Ferris wheel', x: FERRIS.x, z: FERRIS.z + 14 }, { t: 'Kids', x: (KIDS.x0 + KIDS.x1) / 2, z: (KIDS.z0 + KIDS.z1) / 2, min: 2.2 }, { t: 'Roller coaster', x: -130, z: 68 },
  { t: 'Station', x: COASTER.station.x, z: COASTER.station.z - 3, min: 3 }, { t: 'Restrooms', x: (RESTROOMS.x0 + RESTROOMS.x1) / 2, z: (RESTROOMS.z0 + RESTROOMS.z1) / 2, min: 2.2 },
  { t: 'Sakawrhmuituai Tlang', x: TLANG_PEAK.x, z: TLANG_PEAK.z - 13, big: true }, { t: 'Hill gate', x: TLANG_GATE.x, z: TLANG_GATE.z + 5, min: 2.2 },
  { t: 'Riverside', x: -34, z: 166, big: true }, { t: 'Waterfall', x: FALLS.x, z: FALLS.z + 8 }, { t: 'Boats', x: JETTY.x0 + 2, z: JETTY.z - 5, min: 2.2 }, { t: 'Sell fish', x: FISH_STAND.x, z: FISH_STAND.z - 4, min: 2.2 }, { t: 'Bridge', x: BRIDGE.bx + 5, z: BRIDGE.bz - 4, min: 2.2 },
  { t: 'Cosmos garden', x: -19, z: -14 }, { t: 'Ramhlun North', x: -2, z: RN_ROAD.z, big: true }, { t: 'Zip line', x: ZIP.x, z: ZIP.z - 5 },
]
export interface Spot { name: string; x: number; z: number }
/**
 * The whole fest on the phone's full screen. Drag to look around, pinch, scroll or use the buttons to
 * zoom (it glides to the new zoom), and tap a spot to pick it. `find` turns a tap into a spot, or null where
 * there is none, and `children` is what to show for the one picked. `near` starts the map close to you.
 */
export function FestMap({ label, hint, find, near, pins, children }: { label: string; hint: string; find: (x: number, z: number) => Spot | null; near?: boolean; pins?: Spot[]; children: (pick: Spot, clear: () => void) => React.ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const ctl = useRef<{ zoom: (f: number) => void; fit: () => void; findMe: () => void } | null>(null)
  const [pick, setPick] = useState<Spot | null>(null)
  const now = useRef({ pick, find, pins, near })
  now.current = { pick, find, pins, near }
  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    // The view: the world point at the middle of the screen, and pixels per metre. `to` is where it glides.
    const v = { cx: (MAP.x0 + MAP.x1) / 2, cz: (MAP.z0 + MAP.z1) / 2, s: 1 }
    const to = { ...v }
    let W = 1
    let H = 1
    const fitScale = () => Math.min(W / (MAP.x1 - MAP.x0), H / (MAP.z1 - MAP.z0)) * 0.96
    const clampView = (o: typeof v) => {
      o.s = Math.max(fitScale() * 0.8, Math.min(14, o.s))
      o.cx = Math.max(MAP.x0, Math.min(MAP.x1, o.cx))
      o.cz = Math.max(MAP.z0, Math.min(MAP.z1, o.cz))
    }
    const size = () => {
      const r = rectOf(c)
      const first = W === 1
      W = Math.max(1, r.width)
      H = Math.max(1, r.height)
      c.width = Math.round(W * devicePixelRatio)
      c.height = Math.round(H * devicePixelRatio)
      if (first) {
        v.s = to.s = fitScale()
        if (now.current.near) { to.s = Math.max(to.s, 3.2); to.cx = me.pos.x; to.cz = me.pos.z; clampView(to) }
      }
    }
    size()
    const ro = new ResizeObserver(size)
    ro.observe(c)
    const SX = (x: number) => (x - v.cx) * v.s + W / 2
    const SZ = (z: number) => (z - v.cz) * v.s + H / 2
    const worldAt = (px: number, py: number) => ({ x: (px - W / 2) / v.s + v.cx, z: (py - H / 2) / v.s + v.cz })
    const box = (x0: number, z0: number, x1: number, z1: number, f: string, r = 1.3) => { g.fillStyle = f; g.beginPath(); g.roundRect(SX(x0), SZ(z0), (x1 - x0) * v.s, (z1 - z0) * v.s, Math.min(r * v.s, 40)); g.fill() }
    const disc = (x: number, z: number, r: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc(SX(x), SZ(z), r, 0, 7); g.fill() }
    const line = (l: number[][], c: string, wide: number) => { g.strokeStyle = c; g.lineWidth = Math.max(1.5, wide * v.s); g.beginPath(); l.forEach(([x, z], i) => (i ? g.lineTo(SX(x), SZ(z)) : g.moveTo(SX(x), SZ(z)))); g.stroke() }
    const draw = () => {
      g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
      g.fillStyle = '#0c2a23'
      g.fillRect(0, 0, W, H)
      box(GROUND.x0, GROUND.z0, GROUND.x1, GROUND.z1, '#17463b', 6)
      // The hill: woods, then the ridge with its cliff in the west, and the trail
      g.lineCap = g.lineJoin = 'round'
      for (const [wide, c] of [[13, '#2c5a35'], [8, '#46793c']] as const) for (const p of TRAIL) if (p.z > TLANG.z0 + 4) disc(p.x + 3, p.z, (p.half + wide) * v.s, c)
      for (const p of TRAIL) { const t = toTrail(p.x + 0.906 * (p.half + 1), p.z - 0.424 * (p.half + 1)); const w = p.z > 180 ? Math.max(0, -t.out) : 0; if (w > 2) disc(p.x + 0.906 * (p.half + w / 2), p.z - 0.424 * (p.half + w / 2), (w / 2 + 1) * v.s, '#b59a55') }
      for (const p of GLADE) disc(p.x, p.z, p.half * v.s, '#7f9f4c')
      g.strokeStyle = '#c9b48a'; g.lineWidth = Math.max(1.5, 0.8 * v.s)
      g.beginPath(); TRAIL.filter((p) => p.z > RIDGE_Z).forEach((p, i) => (i ? g.lineTo(SX(p.x - p.half - 1), SZ(p.z)) : g.moveTo(SX(p.x - p.half - 1), SZ(p.z)))); g.stroke()
      // The valley beside it: grass and gravel, the river with its island, and the waterfall at its source
      g.fillStyle = '#5c7a48'; g.strokeStyle = '#2c5a35'; g.lineWidth = 9 * v.s
      g.beginPath(); SHORE.forEach(([x, z], i) => (i ? g.lineTo(SX(x), SZ(z)) : g.moveTo(SX(x), SZ(z)))); g.closePath(); g.stroke(); g.fill()
      const river = (l: readonly { x: number; z: number; half: number }[], more: number, c: string) => { for (const p of l) disc(p.x, p.z, (p.half + more) * v.s, c) }
      river(STREAM, 2.2, '#a39d83'); river(ARM, 1.6, '#a39d83'); river(STREAM, 0, '#2f93a0'); river(ARM, 0, '#2f93a0')
      line([[ABOVE.x, ABOVE.z], [FALLS.x, FALLS.z]], '#2f93a0', FALLS.half * 1.6)
      line([[FALLS.x, FALLS.z + 1], [FALLS.x, FALLS.z - 4]], '#eef8f8', FALLS.half * 1.6)
      line(RIVER_PATH.map((p) => [p.x, p.z]), '#a8794f', PATH_W * 0.7)
      line([[BRIDGE.ax, BRIDGE.az], [BRIDGE.bx, BRIDGE.bz]], '#8a6a48', 2.6)
      line([[JETTY.x0, JETTY.z], [JETTY.x1, JETTY.z]], '#8a6a48', 2.6)
      g.strokeStyle = '#a8794f'; g.lineWidth = PATH_W * v.s
      g.beginPath(); TRAIL.forEach((p, i) => (i ? g.lineTo(SX(p.x), SZ(p.z)) : g.moveTo(SX(p.x), SZ(p.z)))); g.stroke()
      disc(TLANG_PEAK.x, TLANG_PEAK.z, 5 * v.s, '#a8794f')
      box(BACKYARD.x0, BACKYARD.z0, BACKYARD.x1, BACKYARD.z1 + 1, '#1d4a3c', 2)
      box(RN.x0, RN.z0, RN.x1, RN.z1, '#1d4a3c', 0)
      box(RN.x0, RN_ROAD.z - RN_ROAD.half, RN.x1, RN_ROAD.z + RN_ROAD.half, '#5a606b', 0)
      for (const l of RN_LANES) box(l.x0, RN_ROAD.z, l.x1, BACKYARD.z0, '#5a606b', 0)
      for (const st of RN_STORES) box(st.x - st.w / 2 + 0.2, st.z - 3.9, st.x + st.w / 2 - 0.2, st.z + 3.9, '#d8a08a', 0.6)
      box(RESTROOMS.x0, RESTROOMS.z0, RESTROOMS.x1, RESTROOMS.z1, '#3f6fd8')
      for (const r of STREETS) box(r.x0, r.z0, r.x1, r.z1, '#5a606b', 0)
      for (const f of COSMOS) box(f.x0, f.z0, f.x1, f.z1, '#c86f9c')
      box(PIT.x0, PIT.z0, PIT.x1, PIT.z1, '#23604f', 2)
      if (get().ruai) {
        for (const t of RUAI_TABLES) box(t.x - 1.4, t.z - RUAI_TABLE.l / 2, t.x + 1.4, t.z + RUAI_TABLE.l / 2, '#f05a5a', 0.4)
        for (const k of [-1, 1]) box(k * RUAI_COUNTER.x - 1.1, RUAI_COUNTER.z0, k * RUAI_COUNTER.x + 1.1, RUAI_COUNTER.z1, '#c65cf5', 0.4)
      }
      box(-STAGE.x, STAGE.back, STAGE.x, STAGE.front, '#c83313')
      box(-CATWALK.x, STAGE.front, CATWALK.x, RAMP.z1, '#c83313', 0.6)
      box(PHOTO.x0, PHOTO.z0, PHOTO.x1, PHOTO.z1, '#2f7a66')
      box(ARCADE.x0, ARCADE.z0, ARCADE.x1, ARCADE.z1, '#4a3a8a')
      for (const st of STALLS) box(st.x - 2.6, st.z - 2.6, st.x + 2.6, st.z + 2.6, '#f6ead2')
      for (const b of BOOTHS) box(b.x - 2, b.z - 2, b.x + 2, b.z + 2, '#f2bf2f')
      box(CAFE.x - 2.6, CAFE.z - 2.6, CAFE.x + 2.6, CAFE.z + 2.6, '#c9772f')
      disc(TREE.x, TREE.z, TREE.ring * v.s, '#2c6a55')
      g.strokeStyle = '#5a606b'; g.lineWidth = PATH_W * v.s; g.lineCap = 'butt'
      g.beginPath(); g.moveTo(SX(TREE_WALK.x0), SZ(TREE_WALK.z0)); g.lineTo(SX(TREE_WALK.x1), SZ(TREE_WALK.z1)); g.stroke()
      disc(TREE.x, TREE.z, 5.7 * v.s, '#4fc06a')
      box(PARK.x0, PARK.z0, PARK.x1, PARK.z1, '#0f3a30', 0)
      g.strokeStyle = '#a8a294'; g.lineWidth = PATH_W * v.s; g.lineCap = 'round'
      for (const line of PATHS) { g.beginPath(); line.forEach(([x, z], i) => (i ? g.lineTo(SX(x), SZ(z)) : g.moveTo(SX(x), SZ(z)))); g.stroke() }
      for (const cl of CLEARINGS) disc(cl.x, cl.z, cl.r * v.s, '#2c6a55')
      box(CARNIVAL.x0, CARNIVAL.z0, CARNIVAL.x1, CARNIVAL.z1, '#3a2a4a', 0)
      for (const b of GAME_BOOTHS) box(b.x - 3.6, b.z - 2.6, b.x + 3.6, b.z + 2.6, '#ff5d8f')
      box(SHOPS.x0, SHOPS.z0, SHOPS.x1, SHOPS.z1, '#c8417a')
      box(KIDS.x0, KIDS.z0, KIDS.x1, KIDS.z1, '#2f8f5f')
      g.strokeStyle = '#8a3b6b'; g.lineWidth = Math.max(2, 1.7 * v.s)
      g.beginPath(); g.moveTo(SX(FERRIS.x), SZ(FERRIS.z - FERRIS.r)); g.lineTo(SX(FERRIS.x), SZ(FERRIS.z + FERRIS.r)); g.stroke()
      box(-153.5, 58.4, -106, 79.5, '#2c4f7a')
      g.strokeStyle = '#c98bff'; g.lineWidth = 2; g.setLineDash([6, 5])
      for (const l of ZIP.lines) { g.beginPath(); g.moveTo(SX(ZIP.x), SZ(ZIP.z)); g.lineTo(SX(l.x), SZ(l.z)); g.stroke() }
      g.setLineDash([])
      // Labels stay the same size whatever the zoom; the small ones wait until you zoom in
      g.textAlign = 'center'; g.textBaseline = 'middle'
      for (const l of LABELS) {
        if (l.min && v.s < l.min) continue
        g.font = `${l.big ? 700 : 600} ${l.big ? 13 : 11}px "Inter Variable", sans-serif`
        g.lineWidth = 3; g.strokeStyle = '#0b211bcc'; g.strokeText(l.t, SX(l.x), SZ(l.z)); g.fillStyle = '#f6f5f5'; g.fillText(l.t, SX(l.x), SZ(l.z))
      }
      const s = get()
      for (const e of ents.values()) {
        if (inArena(e.pos.z)) continue
        const tag = s.players[e.id]?.tag
        disc(e.pos.x, e.pos.z, 2.6, tag && isContact(s, tag) ? hueOf(tag) : '#bfe6d8')
      }
      const way = wayLine(performance.now())
      if (way.length > 1) {
        // Past an end of Ramhlun North the way goes on at the other one
        g.save()
        g.beginPath(); g.rect(SX(MAP.x0), SZ(MAP.z0), (MAP.x1 - MAP.x0) * v.s, (MAP.z1 - MAP.z0) * v.s); g.clip()
        g.lineCap = g.lineJoin = 'round'
        g.beginPath()
        for (const lap of [-1, 0, 1]) if (!lap || way.some((p) => p.x < MAP.x0 || p.x > MAP.x1)) way.forEach((p, i) => (i ? g.lineTo(SX(p.x + lap * RN_LAP), SZ(p.z)) : g.moveTo(SX(p.x + lap * RN_LAP), SZ(p.z))))
        g.strokeStyle = '#0b211b'; g.lineWidth = 7; g.stroke()
        g.strokeStyle = '#ffc400'; g.lineWidth = 4; g.stroke()
        g.restore()
      }
      for (const j of jobPins(s)) {
        disc(j.x, j.z, 10, `${j.c}55`); disc(j.x, j.z, 5.5, j.c)
        g.font = '700 12px "Inter Variable", sans-serif'
        g.lineWidth = 3; g.strokeStyle = '#0b211bcc'; g.strokeText(j.t, SX(j.x), SZ(j.z) - 15); g.fillStyle = j.c; g.fillText(j.t, SX(j.x), SZ(j.z) - 15)
      }
      for (const f of now.current.pins ?? []) {
        disc(f.x, f.z, 7, '#0b211b'); disc(f.x, f.z, 5, '#fff6bd')
        if (v.s > 2) { g.font = '600 11px "Inter Variable", sans-serif'; g.lineWidth = 3; g.strokeStyle = '#0b211bcc'; g.strokeText(f.name, SX(f.x), SZ(f.z) - 13); g.fillStyle = '#fff6bd'; g.fillText(f.name, SX(f.x), SZ(f.z) - 13) }
      }
      const p = now.current.pick
      if (p) { disc(p.x, p.z, 9, '#f2bf2f55'); disc(p.x, p.z, 4.5, '#f2bf2f') }
      disc(me.pos.x, me.pos.z, 7, '#ffffff')
      disc(me.pos.x, me.pos.z, 4.5, '#c83313')
    }
    let raf = 0
    const loop = () => {
      // Glide towards the target view, so zooming is smooth
      const k = 0.22
      v.s += (to.s - v.s) * k; v.cx += (to.cx - v.cx) * k; v.cz += (to.cz - v.cz) * k
      draw()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    /** Zoom by `f` around a screen point, keeping the world under it in place. */
    const zoomAt = (px: number, py: number, f: number, now = false) => {
      const w = { x: (px - W / 2) / to.s + to.cx, z: (py - H / 2) / to.s + to.cz }
      to.s *= f
      clampView(to)
      to.cx = w.x - (px - W / 2) / to.s
      to.cz = w.z - (py - H / 2) / to.s
      clampView(to)
      if (now) Object.assign(v, to)
    }
    ctl.current = {
      zoom: (f) => zoomAt(W / 2, H / 2, f),
      fit: () => { to.s = fitScale(); to.cx = (MAP.x0 + MAP.x1) / 2; to.cz = (MAP.z0 + MAP.z1) / 2 },
      findMe: () => { to.cx = me.pos.x; to.cz = me.pos.z; to.s = Math.max(to.s, 4); clampView(to) },
    }
    const at = (e: { clientX: number; clientY: number }) => { const r = rectOf(c); return { px: e.clientX - r.left, py: e.clientY - r.top } }
    const wheel = (e: WheelEvent) => { e.preventDefault(); const { px, py } = at(e); zoomAt(px, py, Math.exp(-e.deltaY * 0.0022)) }
    c.addEventListener('wheel', wheel, { passive: false })
    const pointers = new Map<number, { px: number; py: number }>()
    let moved = 0
    let pinch = 0
    const downAt = (e: PointerEvent) => {
      c.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, at(e))
      if (pointers.size === 1) moved = 0
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.px - b.px, a.py - b.py) }
    }
    const moveAt = (e: PointerEvent) => {
      const last = pointers.get(e.pointerId)
      if (!last) return
      const cur = at(e)
      pointers.set(e.pointerId, cur)
      if (pointers.size === 1) {
        // Dragging moves the map right away, no glide
        to.cx -= (cur.px - last.px) / to.s; to.cz -= (cur.py - last.py) / to.s
        clampView(to)
        v.cx = to.cx; v.cz = to.cz
        moved += Math.hypot(cur.px - last.px, cur.py - last.py)
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const d = Math.hypot(a.px - b.px, a.py - b.py)
        if (pinch) zoomAt((a.px + b.px) / 2, (a.py + b.py) / 2, d / pinch, true)
        pinch = d
        moved = 99
      }
    }
    const upAt = (e: PointerEvent) => {
      const was = pointers.size
      pointers.delete(e.pointerId)
      if (pointers.size < 2) pinch = 0
      if (was !== 1 || moved > 6) return
      const { px, py } = at(e)
      const w = worldAt(px, py)
      const spot = now.current.find(w.x, w.z)
      setPick(spot)
      if (!spot) toast('You cannot go there. Tap somewhere inside the fest.')
    }
    c.addEventListener('pointerdown', downAt)
    c.addEventListener('pointermove', moveAt)
    c.addEventListener('pointerup', upAt)
    c.addEventListener('pointercancel', upAt)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      ctl.current = null
      c.removeEventListener('wheel', wheel)
      c.removeEventListener('pointerdown', downAt)
      c.removeEventListener('pointermove', moveAt)
      c.removeEventListener('pointerup', upAt)
      c.removeEventListener('pointercancel', upAt)
    }
  }, [])
  return (
    <div className="map-wrap">
      <canvas ref={ref} className="map" aria-label={label} />
      <div className="map-tools" role="group" aria-label="Map controls">
        <button className="map-btn" aria-label="Zoom in" onClick={() => ctl.current?.zoom(1.6)}>+</button>
        <button className="map-btn" aria-label="Zoom out" onClick={() => ctl.current?.zoom(1 / 1.6)}>−</button>
        <button className="map-btn" aria-label="Show where I am" onClick={() => ctl.current?.findMe()}><Icon n="user" size={18} /></button>
        <button className="map-btn" aria-label="Show the whole fest" onClick={() => ctl.current?.fit()}><Icon n="map" size={18} /></button>
      </div>
      {pick ? children(pick, () => setPick(null)) : <p className="map-hint">{hint}</p>}
    </div>
  )
}
