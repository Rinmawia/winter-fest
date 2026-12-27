import { useFrame } from '@react-three/fiber'
import {
  BENCHES, PLOTS, RN, RN_ARCHES, RN_ENDS, RN_LAP, RN_RISE, RN_LANES, RN_POLES, RN_RAILS, RN_ROAD, RN_SCOOTERS, RN_SPOTS, RN_STEP, RN_STORES, RN_TAXIS, STALL_HALF, type StallInfo,
  before, hill, isStore, lapsTo, paiseFor, plotName, rupees, stallFee, PILE, FLOOR, floorFar,
} from '@winter-fest/shared'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { farSight } from '../lib/farSight.ts'
import { useBiz } from '../lib/biz.ts'
import { seat, sitBench } from '../lib/fun.ts'
import { PILE_Y, openPile } from '../lib/pile.ts'
import { get, set, useStore } from '../lib/store.ts'
import { wild } from '../lib/wild.ts'
import { STREET_END, lapped, show, streetHidden, useLook } from './Areas.tsx'
import { Decor, ProductDisplay, drawLogo, loadLogo, shade } from './BizScene.tsx'
import { Footpath, OUTSIDE } from './Kawnchei.tsx'
import { Frame, Kit, Quads } from './kit.ts'
import type { Offer } from './Park.tsx'
import { bakedMat, fitText, glowDot, makeCanvas, useLite } from './prims.tsx'
import { Keeper } from './Zones.tsx'

/**
 * Ramhlun North at Christmas, from Rin's photos and videos of December 2026: the shooting stars on every
 * lamp pole, neon angels and ribbons, blue light curtains down the buildings, bamboo torches on garland
 * rails, the photo spots, the lit shepherds under the starry sky, and the two gates of light. Positions
 * and what is solid are in shared/ramhlun.ts.
 */
type V3 = [number, number, number]
const S = RN_SPOTS
const NORTH = RN_ROAD.z - RN_ROAD.half - RN_ROAD.walk
const SOUTH = RN_ROAD.z + RN_ROAD.half + RN_ROAD.walk
const WHITE = '#f4f8ff'
const GOLD = '#ffcf6b'
const WARM = '#ffe2ae'
const BLUE = '#3f5cff'
const LEAF = ['#1f5a38', '#2a6d43', '#17482d']
/** Every plot's index in PLOTS for a store here. */
const FIRST = PLOTS.length - RN_STORES.length

/** The same every time, so everybody's street looks alike. */
function rng(seed: number) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

/** What the builders below work with: solid pieces, light curtains and pictures, all moved together. */
interface Ctx { f: Frame; kit: Kit; led: Quads; art: Quads; r: () => number; /** Only what shows from the fest, see build. */ rough: boolean }
const context = (seed: number, rough = false): Ctx => { const f = new Frame(); return { f, kit: new Kit(f), led: new Quads(f), art: new Quads(f), r: rng(seed), rough } }
/** A curtain of little lamps on strings. The pattern repeats every 1.2 m. */
const curtain = (c: Ctx, w: number, h: number, at: V3, color = BLUE, ry = 0) => c.led.put(w, h, at, [0, 0, w / 1.2, h / 1.2], color, ry)

// ---- Pictures: one sheet for everything written or painted along the street ----

const SHEET = { w: 1024, h: 1024 }
/** Where each picture sits on the sheet, in pixels from the top left. */
const ART = {
  sky: [0, 0, 1024, 430], hall: [0, 436, 1024, 110], welcome: [0, 552, 640, 130], goodbye: [0, 688, 640, 110],
  n: [652, 552, 90, 124], o: [746, 552, 90, 124], e: [840, 552, 90, 124], l: [934, 552, 90, 124],
  taxi: [652, 688, 300, 64], peng: [652, 758, 160, 100],
  exit: [0, 864, 560, 150], exitUp: [566, 864, 222, 74], exitLeft: [794, 864, 222, 74], exitRight: [566, 942, 222, 74],
} as const
type Art = keyof typeof ART
function put(c: Ctx, art: Art, w: number, h: number, at: V3, ry = 0) {
  const [x, y, pw, ph] = ART[art]
  c.art.put(w, h, at, [x / SHEET.w, 1 - (y + ph) / SHEET.h, (x + pw) / SHEET.w, 1 - y / SHEET.h], '#ffffff', ry)
}
function paintSheet(): THREE.Texture {
  const { g, tex } = makeCanvas(SHEET.w, SHEET.h)
  const r = rng(77)
  // The night over the shepherds' fields
  const sky = g.createLinearGradient(0, 0, 0, 430)
  sky.addColorStop(0, '#0a0c1f'); sky.addColorStop(0.5, '#231b3d'); sky.addColorStop(0.72, '#5b3140'); sky.addColorStop(0.82, '#c9783a'); sky.addColorStop(0.84, '#1c1826'); sky.addColorStop(1, '#0c0b12')
  g.fillStyle = sky
  g.fillRect(0, 0, 1024, 430)
  // Star dust in a slanting band, and single stars everywhere
  for (let i = 0; i < 900; i++) {
    const band = i < 480
    const t = r()
    const x = band ? 420 + t * 420 + (r() - 0.5) * 150 : r() * 1024
    const y = band ? t * 300 + (r() - 0.5) * 60 : r() * 310
    g.fillStyle = `rgba(${band ? '200,205,255' : '255,255,255'},${0.15 + r() * 0.6})`
    g.fillRect(x, y, r() < 0.08 ? 3 : 1.5, r() < 0.08 ? 3 : 1.5)
  }
  for (const [y, a, color] of [[352, 16, '#2a1f2c'], [376, 12, '#17131d']] as const) {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0, 430)
    for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y - Math.sin(x / 90 + y) * a - Math.sin(x / 37) * a * 0.4)
    g.lineTo(1024, 430)
    g.fill()
  }
  // Luke 2, as the backdrop has it
  const serif = 'Georgia, "Times New Roman", serif'
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  g.fillStyle = '#f4eee2'
  const line: [string, string, boolean][] = [['KHAWVÊL CHHANDAMTU', `700 33px ${serif}`, false], ['LAL KRISTA', `700 38px ${serif}`, true], ['CHU CHIBAI I BÛK VE ANG U.', `700 30px ${serif}`, false]]
  const widths = line.map(([t, font]) => { g.font = font; return g.measureText(t).width })
  const k = Math.min(1, 940 / (widths[0] + widths[1] + widths[2] + 60))
  g.save()
  g.translate(512, 62)
  g.scale(k, k)
  let x = -(widths[0] + widths[1] + widths[2] + 60) / 2
  line.forEach(([t, font, boxed], i) => {
    if (boxed) { g.fillStyle = '#f4eee2'; g.beginPath(); g.roundRect(x - 10, -25, widths[i] + 20, 50, 8); g.fill() }
    g.font = font
    g.fillStyle = boxed ? '#a3202b' : '#f4eee2'
    g.fillText(t, x, 2)
    x += widths[i] + 30
  })
  g.font = `700 26px ${serif}`
  g.textAlign = 'right'
  g.fillStyle = '#f4eee2'
  g.fillText('LK 2:15', 465, 50)
  g.restore()
  const board = (a: Art, bg: string, fg: string, text: string, size: number) => {
    const [bx, by, w, h] = ART[a]
    g.fillStyle = bg
    g.fillRect(bx, by, w, h)
    g.fillStyle = fg
    fitText(g, text, bx + w / 2, by + h / 2 + 2, w * 0.92, h * 0.9, size)
  }
  board('hall', '#8f1d26', '#ffffff', 'RAMHLUN NORTH', 104)
  board('welcome', '#f1ece6', '#8a4a3a', 'RAMHLUN NORTH KAWTTHLER CHEIAH KAN LO LAWM A CHE', 52)
  board('goodbye', '#f1ece6', '#8a4a3a', 'LO LENG LEH RAWH AW', 56)
  board('taxi', '#2b3038', '#ffd98a', 'TAXI STAND', 46)
  board('peng', '#1597cf', '#ffffff', 'INDUSTRY PENG', 44)
  // The way back: white on the green of every exit sign
  const exit = (a: Art, turn: number | null) => {
    const [bx, by, w, h] = ART[a]
    g.fillStyle = '#0b7a4b'
    g.fillRect(bx, by, w, h)
    g.strokeStyle = '#ffffff'
    g.lineWidth = h * 0.035
    g.strokeRect(bx + h * 0.06, by + h * 0.06, w - h * 0.12, h * 0.88)
    g.fillStyle = '#ffffff'
    if (turn === null) {
      fitText(g, 'EXIT', bx + w / 2, by + h * 0.37, w * 0.8, h * 0.6, 84)
      fitText(g, 'Back to Winter Fest', bx + w / 2, by + h * 0.77, w * 0.86, h * 0.34, 42)
      return
    }
    const left = a === 'exitLeft'
    fitText(g, 'EXIT', bx + w * (left ? 0.64 : 0.36), by + h * 0.54, w * 0.52, h * 0.8, 54)
    g.save()
    g.translate(bx + w * (left ? 0.2 : 0.8), by + h / 2)
    g.rotate(turn)
    g.scale(h / 74, h / 74)
    g.beginPath()
    for (const [x, y] of [[0, -25], [23, 0], [8, 0], [8, 25], [-8, 25], [-8, 0], [-23, 0]]) g.lineTo(x, y)
    g.fill()
    g.restore()
  }
  exit('exit', null); exit('exitUp', 0); exit('exitLeft', -Math.PI / 2); exit('exitRight', Math.PI / 2)
  // The four red pennants, cut to a point at the bottom
  for (const a of ['n', 'o', 'e', 'l'] as const) {
    const [bx, by, w, h] = ART[a]
    const cut = (m: number) => { g.beginPath(); g.moveTo(bx + m, by + m); g.lineTo(bx + w - m, by + m); g.lineTo(bx + w - m, by + h - 28 - m); g.lineTo(bx + w / 2, by + h - m * 1.4); g.lineTo(bx + m, by + h - 28 - m); g.closePath() }
    g.fillStyle = '#b11f2f'
    cut(0)
    g.fill()
    g.strokeStyle = '#e3b04b'
    g.lineWidth = 3
    cut(6)
    g.stroke()
    g.fillStyle = '#f0c766'
    g.font = `700 68px ${serif}`
    g.textAlign = 'center'
    g.fillText(a.toUpperCase(), bx + w / 2, by + 52)
  }
  tex.anisotropy = 4
  return tex
}
/** Lamps on strings: one small tile, repeated over every curtain. */
function paintLeds(): THREE.Texture {
  const { g, tex } = makeCanvas(128, 128)
  for (const [x, off] of [[32, 8], [96, 24]]) for (let y = off; y < 128; y += 32) {
    const d = g.createRadialGradient(x, y, 0, x, y, 15)
    d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.22, 'rgba(255,255,255,.95)'); d.addColorStop(0.36, 'rgba(255,255,255,.35)'); d.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = d
    g.fillRect(x - 15, y - 15, 30, 30)
  }
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}
/** Old cut stone with moss, for the retaining wall. */
function paintStone(): THREE.Texture {
  const { g, tex } = makeCanvas(256, 256)
  const r = rng(5)
  g.fillStyle = '#4a443b'
  g.fillRect(0, 0, 256, 256)
  for (let y = 0; y < 8; y++) for (let x = -1; x < 6; x++) {
    const l = 40 + r() * 16
    g.fillStyle = `hsl(${32 + r() * 14} ${10 + r() * 10}% ${l}%)`
    g.beginPath()
    g.roundRect(x * 48 + (y % 2) * 24 + 2 + r() * 3, y * 32 + 2, 43 - r() * 4, 27 - r() * 3, 5)
    g.fill()
  }
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(64,92,48,${0.12 + r() * 0.25})`; g.beginPath(); g.arc(r() * 256, r() * r() * 200, 8 + r() * 20, 0, 7); g.fill() }
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

// ---- Things that stand in many places: one shape, drawn as copies ----

/** An eight-pointed star of neon, taller than wide. */
const starPoints = (x: number, y: number, k: number): V3[] => Array.from({ length: 16 }, (_, i) => {
  const a = (i * Math.PI) / 8
  const r = (i % 2 ? 0.24 : i % 8 === 0 ? 0.62 : i % 8 === 4 ? 1 : 0.5) * k
  return [x + Math.cos(a) * r, y + Math.sin(a) * r, 0]
})
const STAR_AT = { out: 5.3, y: 7.35 }
/** A lamp pole in red and green ribbon with the shooting star it carries. +x reaches over the road. */
function poleShape() {
  const k = new Kit()
  k.put('cyl', [0.18, 7.2, 0.18], [0, 3.6, 0], '#5d646e')
  const turns = 34
  for (let i = 0; i < turns; i++) k.put('ring', [0.23, 0.1, 0.23], [0, 0.15 + i * 0.13, 0], i % 3 === 0 ? '#c22a34' : '#1f5c39', 0.1, { rz: 0.22 })
  k.box([0.34, 0.24, 0.4], [-0.22, 5.4, 0], '#8b9098')
  for (let s = 0; s < 5; s++) {
    const y0 = 6.95 - s * 0.27
    k.line(Array.from({ length: 7 }, (_, i): V3 => { const t = i / 6; return [0.1 + t * (STAR_AT.out - 0.45), y0 + (STAR_AT.y - y0) * (1 - (1 - t) ** 1.7) * 0.98 + Math.sin(t * Math.PI) * 0.12, 0] }), 0.045, WHITE)
  }
  k.line(starPoints(STAR_AT.out, STAR_AT.y, 0.95), 0.055, WHITE, 1, true)
  return k.done()
}
/** The trumpeting angel, traced from the photo. Points are in its pixels: across, then down. */
const ANGEL: [number, number][][] = [
  [[120, 138], [118, 100], [135, 65], [158, 40], [160, 72], [145, 120], [152, 170], [156, 236]],
  [[120, 138], [108, 160], [115, 190], [108, 215], [112, 240], [102, 270], [112, 290], [100, 330], [112, 365], [130, 330], [145, 285], [150, 245]],
  [[120, 138], [135, 165], [150, 200], [157, 236]],
  [[173, 155], [182, 148], [200, 148], [212, 156], [203, 163], [184, 163], [173, 155]],
  [[165, 185], [175, 168], [195, 164], [212, 176], [214, 200], [205, 216], [190, 226], [178, 225], [166, 210], [165, 185]], [[172, 206], [190, 199], [214, 196]],
  [[155, 240], [185, 232], [200, 246], [205, 270], [190, 300], [165, 302], [148, 290], [145, 262], [155, 240]],
  [[186, 234], [200, 290], [225, 308], [241, 270], [232, 232]], [[225, 308], [268, 252]],
  [[205, 214], [245, 225], [285, 208], [281, 262], [245, 245], [206, 236]],
  [[155, 302], [140, 350], [110, 410], [90, 480], [92, 578]], [[190, 300], [205, 350], [215, 410], [216, 490], [210, 540], [160, 548], [125, 560], [92, 578]],
  [[161, 304], [155, 360], [125, 430], [100, 500], [92, 578]], [[170, 304], [165, 370], [140, 440], [112, 524]], [[178, 304], [185, 370], [165, 440], [155, 500], [165, 546]], [[185, 302], [198, 380], [180, 450], [171, 500], [190, 542]],
]
function angelShape() {
  const k = new Kit()
  for (const l of ANGEL) k.line(l.map(([x, y]): V3 => [0.12 + (x - 88) * 0.0062, 2.35 + (580 - y) * 0.0062, 0]), 0.04, '#ffdc8c')
  return k.done()
}
/** The gold and blue ribbon of light with a small star over it, also from the photos. */
function ribbonShape() {
  const k = new Kit()
  const at = ([x, y]: number[]): V3 => [0.16 + (1600 - x) * 0.0082, 2.3 + (575 - y) * 0.0082, 0]
  const left = [[1572, 162], [1535, 215], [1500, 280], [1498, 320], [1525, 380], [1560, 430], [1575, 490], [1551, 574]].map(at)
  const mid = [[1573, 164], [1552, 215], [1522, 272], [1522, 312], [1550, 370], [1580, 420], [1595, 482], [1553, 575]].map(at)
  const right = [[1575, 166], [1579, 205], [1551, 260], [1555, 300], [1580, 340], [1596, 390], [1581, 422], [1581, 423]].map(at)
  k.band(left, mid, '#e8941f', 0.75)
  k.band(mid.slice(0, 7).concat([mid[5]]), right, '#2740e0', 0.8)
  for (const e of [left, mid, right.slice(0, 7)]) k.line(e, 0.032, '#fff0cc')
  k.line(starPoints(0.36, 6.1, 0.4), 0.032, '#ffd9a0', 1, true)
  return k.done()
}
function scooterShape() {
  const k = new Kit()
  for (const z of [-0.6, 0.62]) { k.put('cyl', [0.46, 0.12, 0.46], [0, 0.23, z], '#15171b', 0, { rz: Math.PI / 2 }); k.put('cyl', [0.24, 0.13, 0.24], [0, 0.23, z], '#9aa2ad', 0, { rz: Math.PI / 2 }) }
  k.box([0.34, 0.12, 0.7], [0, 0.34, 0.05], '#2a2e36')
  k.box([0.36, 0.42, 0.62], [0, 0.56, -0.48], '#e9edf2')
  k.box([0.3, 0.12, 0.72], [0, 0.82, -0.42], '#1a1c21')
  k.box([0.38, 0.72, 0.12], [0, 0.66, 0.44], '#e9edf2', 0, { rx: -0.22 })
  k.bar([0, 0.3, 0.6], [0, 1.08, 0.36], 0.07, '#4b515c')
  k.bar([-0.34, 1.06, 0.34], [0.34, 1.06, 0.34], 0.05, '#1a1c21')
  k.put('ball', [0.18, 0.16, 0.1], [0, 0.98, 0.45], '#fff6d8', 0.6)
  k.box([0.24, 0.07, 0.04], [0, 0.66, -0.81], '#ff3b30', 0.8)
  return k.done()
}
/** Copies of one shape. Only those in the parts of the street that are there now are drawn, each on its part's lap. */
interface Spot { x: number; y: number; z: number; ry: number }
function useCopies(make: () => [THREE.BufferGeometry, THREE.Material], at: Spot[]) {
  const mesh = useMemo(() => new THREE.InstancedMesh(...make(), at.length), [make, at])
  useEffect(() => {
    const o = new THREE.Object3D()
    const place = () => {
      let n = 0
      for (const p of at) {
        const laps = there[partAt(p.x)]
        if (laps === null) continue
        o.position.set(p.x + laps * RN_LAP, p.y - laps * RN_RISE, p.z)
        o.rotation.y = p.ry
        o.updateMatrix()
        mesh.setMatrixAt(n++, o.matrix)
      }
      mesh.count = n
      mesh.visible = n > 0
      mesh.instanceMatrix.needsUpdate = true
      if (n) mesh.computeBoundingSphere()
    }
    place()
    placers.add(place)
    return () => { placers.delete(place); mesh.geometry.dispose(); mesh.dispose() }
  }, [mesh, at])
  return mesh
}
const Copies = ({ shape, at }: { shape: () => THREE.BufferGeometry; at: Spot[] }) => <primitive object={useCopies(useCallback(() => [shape(), bakedMat], [shape]), at)} />

// ---- The buildings ----

const WALLS = ['#cfc8ba', '#aab7c4', '#c4573c', '#8297ad', '#dcd4c2', '#93a08a', '#b18a6a', '#76849a', '#d3b49c', '#a7a0ad']
const ROOFS = ['#7d2f2a', '#2f5d4a', '#35506e', '#5b6069']
/** Everything of a building but its shop front, which changes when somebody rents it. The front is +z. */
function building(c: Ctx, i: number, w: number, floors: number, shop: boolean) {
  const { kit: k, rough } = c
  // Its own dice, so both versions of the street have the same windows lit
  const r = rng(101 + i * 37)
  const wall = WALLS[(i * 7 + 2) % WALLS.length]
  const trim = shade(wall, 0.62)
  const H = STALL_HALF
  const top = 6 + floors * 3
  const pier = w / 2 - H
  if (shop) {
    if (!rough) { for (const s of [-1, 1]) k.box([pier, 5.4, 2 * H], [s * (H + pier / 2), 1.7, 0], trim); k.box([w, 0.16, 1], [0, 4.32, H + 0.42], '#8d9096') }
    k.box([w, 5.4, rough ? 2 * H : 0.12], [0, 1.7, rough ? -0.08 : -H - 0.02], trim)
    // The back door, a kitchen window and the drain, for those who only see it from the yard
    const door = w * 0.2 * (i % 2 ? 1 : -1)
    k.box([1.15, 2.25, 0.08], [door, 1.12, -H - 0.1], ['#7a4a2f', '#35506e', '#2f5d4a'][i % 3])
    k.box([1.9, 0.1, 0.8], [door, 2.6, -H - 0.42], '#8d9096')
    k.put('ball', [0.2, 0.2, 0.2], [door, 2.44, -H - 0.3], WARM, 1)
    k.box([1.3, 1, 0.08], [-door * 1.3, 1.9, -H - 0.1], i % 3 ? '#ffcf8c' : '#1d2a40', i % 3 ? 0.8 : 0)
    k.put('ring', [0.14, top, 0.14], [w * 0.44, top / 2, -H - 0.12], '#a5a39c')
  } else k.box([w, 5.4, 2 * H], [0, 1.7, 0], trim)
  k.box([w - 0.04, top - 4.4, 2 * H], [0, (top + 4.4) / 2, 0], wall)
  // Behind the sign
  if (shop) k.box([w - 0.4, 1.5, 0.12], [0, 5.15, H + 0.06], shade(wall, 0.4))
  const n = w > 9.7 ? 4 : w > 7 ? 3 : 2
  for (let f = 0; f < floors; f++) {
    const y = 6 + f * 3
    k.box([w + 0.06, 0.14, 0.12], [0, y + 0.02, H + 0.04], trim)
    const balcony = (f + i) % 2 === 0
    for (let j = 0; j < n; j++) {
      const x = ((j + 0.5) / n - 0.5) * (w - 0.8)
      const lit = r() < 0.42
      const door = balcony && j === 1
      const h = door ? 2.1 : 1.35
      const cy = door ? y + 1.2 : y + 1.65
      if (!rough) k.box([1.34, h + 0.16, 0.08], [x, cy, H + 0.03], '#e8e6df')
      k.box([1.14, h, 0.08], [x, cy, H + 0.06], lit ? (r() < 0.3 ? '#cfe0ff' : '#ffd394') : '#1d2a40', lit ? 0.85 : 0)
      if (!rough) k.box([0.06, h, 0.1], [x, cy, H + 0.07], '#e8e6df')
    }
    if (balcony && !rough) {
      k.box([w - 0.5, 0.14, 1.05], [0, y + 0.08, H + 0.5], '#a5a39c')
      for (const ry of [1.05, 0.62]) k.box([w - 0.5, 0.06, 0.05], [0, y + ry, H + 1], '#39404b')
      for (let x = -w / 2 + 0.3; x <= w / 2 - 0.25; x += (w - 0.6) / 10) k.box([0.04, 0.95, 0.04], [x, y + 0.6, H + 1], '#39404b')
    }
    // The backs look over the back yard
    for (const s of [-1, 1]) { const lit = r() < 0.4; k.box([1.2, 1.2, 0.08], [s * w * 0.24, y + 1.6, -H - 0.03], lit ? '#ffcf8c' : '#1d2a40', lit ? 0.8 : 0) }
    if (r() < 0.4 && !rough) k.box([0.8, 0.55, 0.35], [w * 0.36 * (r() < 0.5 ? 1 : -1), y + 0.55, H + 0.2], '#d6dade')
  }
  if (i % 3 === 1) {
    // A pitched tin roof
    const roof = ROOFS[i % ROOFS.length]
    const rise = 1.5
    const run = H + 0.6
    for (const s of [-1, 1]) k.box([w + 0.3, 0.1, Math.hypot(run, rise)], [0, top + rise / 2, (s * run) / 2], roof, 0, { rx: s * Math.atan2(rise, run) })
    k.box([w - 0.1, rise * 0.55, 3.2], [0, top + rise * 0.26, 0], wall)
  } else {
    for (const s of [-1, 1]) { k.box([w, 0.7, 0.14], [0, top + 0.35, s * (H - 0.07)], trim); k.box([0.14, 0.7, 2 * H], [s * (w / 2 - 0.07), top + 0.35, 0], trim) }
    // The black water tank no roof in Aizawl is without
    const tx = w * 0.25 * (i % 2 ? 1 : -1)
    k.box([1.5, 0.5, 1.5], [tx, top + 0.25, -1.4], '#8d9096')
    k.put('cyl', [1.25, 1.25, 1.25], [tx, top + 1.1, -1.4], '#14161a')
    k.put('cyl', [0.6, 0.2, 0.6], [tx, top + 1.8, -1.4], '#14161a')
  }
  // Dressed for Christmas: blue curtains on most, gold on a few, and a line of light round some roofs
  const gold = i % 6 === 4
  const from = i % 4 === 3 ? w * 0.5 : w - 0.3
  curtain(c, from, top - 6.2, [i % 4 === 3 ? w * 0.22 : 0, (top + 6.1) / 2, H + (gold || i % 2 ? 1.14 : 0.18)], gold ? '#ffb347' : BLUE)
  if (i % 2 === 0) k.line([[-w / 2, top + 0.72, H], [w / 2, top + 0.72, H]], 0.06, gold ? GOLD : '#7d95ff')
  if (gold) for (let f = 1; f <= floors; f++) k.line([[-w / 2, 6 + f * 3, H + 0.1], [w / 2, 6 + f * 3, H + 0.1]], 0.05, GOLD)
}

/** The shop fronts: a rolled-down shutter while a store is free, an open and lit shop once it is taken. */
function fronts(booked: StallInfo[]) {
  const parts = PARTS.map((_, i) => context(3 + i))
  const H = STALL_HALF
  RN_STORES.forEach((s, i) => {
    const b = booked.find((x) => x.n === FIRST + i)
    const c = parts[partAt(s.x)]
    const k = c.kit
    c.f.place(s.x, hill(s.x), s.z, s.ry, () => {
      if (!b) {
        const color = ['#8f979f', '#5f7f9c', '#9c8f7a', '#7d8a80'][i % 4]
        k.box([2 * H, 4.2, 0.08], [0, 2.1, H - 0.35], shade(color, 0.55))
        for (let y = 0.2; y < 4.1; y += 0.26) k.box([2 * H, 0.17, 0.08], [0, y, H - 0.31], color)
        for (const x of [-1, 1]) k.box([0.12, 4.2, 0.2], [x * (H - 0.06), 2.1, H - 0.28], '#4b515c')
        // A lamp over the door, so the empty ones do not look dead
        k.box([1.6, 0.08, 0.16], [0, 4.18, H + 0.3], WARM, 1)
        return
      }
      k.box([2 * H, 0.12, 2 * H], [0, 0.02, 0], '#7a6a58')
      k.box([2 * H, 4.2, 0.1], [0, 2.1, -H + 0.05], '#efe6d6', 0.25)
      for (const x of [-1, 1]) k.box([0.08, 4.2, 2 * H], [x * (H - 0.02), 2.1, 0], '#efe6d6', 0.2)
      k.box([2 * H, 0.1, 2 * H], [0, 4.2, 0], '#fff4df', 0.3)
      for (const z of [-1.8, 1.4]) k.box([4.6, 0.06, 0.22], [0, 4.1, z], '#fff3d6', 1)
      // Shelves along the back, stocked in the shop's own color
      for (const y of [1.1, 1.9, 2.7]) {
        k.box([6.6, 0.07, 0.5], [0, y, -H + 0.36], '#7d5c45')
        for (let x = -3; x <= 3; x += 0.55) k.box([0.34, 0.3 + ((i + Math.round(x * 7)) & 3) * 0.06, 0.28], [x, y + 0.2, -H + 0.36], (Math.round(x * 9) + i) % 3 ? shade(b.color, 1.2) : '#f3ead9')
      }
      k.box([2 * H - 0.5, 1.1, 0.7], [0, 0.55, H - 0.5], '#7d5c45')
      k.box([2 * H - 0.3, 0.1, 0.9], [0, 1.14, H - 0.48], b.color)
      k.box([2 * H - 0.5, 0.95, 0.04], [0, 0.55, H - 0.13], b.color)
    })
  })
  return parts.map((c) => c.kit.done())
}

/** The signs over all the stores, on one sheet: the name and logo of a business, or the rent of a free store. */
const CELL = { w: 512, h: 128, cols: 4, rows: Math.ceil(RN_STORES.length / 4) }
function useSigns(booked: StallInfo[]) {
  const { cv, signs, mat } = useMemo(() => {
    const cv = makeCanvas(CELL.w * CELL.cols, CELL.h * CELL.rows)
    cv.tex.anisotropy = 4
    const q = PARTS.map(() => new Quads())
    RN_STORES.forEach((s, i) => {
      const u = (i % CELL.cols) / CELL.cols
      const v = 1 - Math.floor(i / CELL.cols) / CELL.rows
      const p = q[partAt(s.x)]
      p.frame.place(s.x, hill(s.x), s.z, s.ry, () => p.put(5.6, 1.4, [0, 5.15, STALL_HALF + 0.3], [u, v - 1 / CELL.rows, u + 1 / CELL.cols, v]))
    })
    return { cv, signs: q.map((p) => p.done()), mat: new THREE.MeshBasicMaterial({ map: cv.tex }) }
  }, [])
  useEffect(() => {
    let live = true
    const { g } = cv
    const paint = (i: number, logo: HTMLImageElement | null) => {
      const b = booked.find((x) => x.n === FIRST + i)
      const x0 = (i % CELL.cols) * CELL.w
      const y0 = Math.floor(i / CELL.cols) * CELL.h
      const { w, h } = CELL
      g.fillStyle = b ? shade(b.color, 0.55) : '#0f372e'
      g.fillRect(x0, y0, w, h)
      g.strokeStyle = b ? '#ffffffcc' : '#fff6bd'
      g.lineWidth = 4
      g.strokeRect(x0 + 6, y0 + 6, w - 12, h - 12)
      if (logo) drawLogo(g, logo, x0 + 14, y0 + 14, 100)
      const left = logo ? 122 : 16
      const mid = x0 + left + (w - left - 16) / 2
      const room = w - left - 24
      const sub = b ? b.tagline : `${rupees(paiseFor(stallFee(FIRST + i + 1)))} or ${stallFee(FIRST + i + 1).toLocaleString('en-IN')} coins`
      g.fillStyle = b ? '#ffffff' : '#fff6bd'
      fitText(g, b ? b.name : `${plotName(FIRST + i)} for rent`, mid, y0 + (sub ? 48 : 66), room, sub ? 64 : 100, 62)
      if (sub) { g.fillStyle = b ? '#fff6bd' : '#ffffff'; fitText(g, sub, mid, y0 + 97, room, 30, 27, 600) }
    }
    RN_STORES.forEach((_, i) => {
      paint(i, null)
      const url = booked.find((x) => x.n === FIRST + i)?.logo
      if (url) void loadLogo(url).then((img) => { if (live && img) { paint(i, img); cv.tex.needsUpdate = true } })
    })
    cv.tex.needsUpdate = true
    return () => { live = false }
  }, [cv, booked])
  useEffect(() => () => { cv.tex.dispose(); signs.forEach((g) => g.dispose()); mat.dispose() }, [cv, signs, mat])
  return { signs, mat }
}

// ---- What is put up for Christmas ----

/** A string of tinsel, with a lamp now and then. */
function garland(c: Ctx, a: V3, b: V3, size = 0.34, lamps = BLUE) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const n = Math.max(2, Math.round(len / (size * 0.72)))
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const at: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
    c.kit.put('lump', [size * (0.9 + c.r() * 0.35), size * (0.8 + c.r() * 0.3), size * (0.9 + c.r() * 0.35)], at, LEAF[i % 3], 0, { rx: c.r() * 3, ry: c.r() * 3 })
    if (i % 2) c.kit.put('dot', [0.07, 0.07, 0.07], [at[0] + (c.r() - 0.5) * size, at[1] + size * 0.45, at[2] + (c.r() - 0.5) * size], lamps, 1)
  }
}
/** Icing that drips from the edge of a roof, along x. */
function icing(c: Ctx, x0: number, x1: number, y: number, z: number, glow = 0.45) {
  c.kit.box([x1 - x0, 0.14, 0.14], [(x0 + x1) / 2, y, z], '#fdf6e6', glow)
  const n = Math.round((x1 - x0) / 0.27)
  for (let i = 0; i < n; i++) c.kit.put('ball', [0.2, 0.3 + ((i * 5) % 4) * 0.09, 0.1], [x0 + 0.14 + i * ((x1 - x0) / n), y - 0.12, z], '#fdf6e6', glow)
}
function torch(c: Ctx, x: number, y: number, z: number) {
  const k = c.kit
  k.put('cyl', [0.12, 1.5, 0.12], [x, y + 0.75, z], '#b08a4e')
  for (const h of [0.5, 1.05]) k.put('cyl', [0.15, 0.16, 0.15], [x, y + h, z], '#6b4a2a')
  k.put('cyl', [0.17, 0.34, 0.17], [x, y + 1.68, z], '#ffb52e', 1)
  k.put('cyl', [0.26, 0.09, 0.26], [x, y + 1.88, z], '#7a5630')
}
function rails(part: (x: number) => Ctx) {
  for (const [x0, z0, x1, z1] of RN_RAILS) {
    const len = Math.hypot(x1 - x0, z1 - z0)
    const n = Math.max(2, Math.round(len / 2.6))
    const at = (t: number, y: number): V3 => { const x = x0 + (x1 - x0) * t; return [x, hill(x) + y, z0 + (z1 - z0) * t] }
    for (let i = 0; i <= n; i++) {
      const [x, y, z] = at(i / n, 0)
      const c = part(x)
      c.kit.box([0.12, 1.1, 0.12], [x, y + 0.55, z], '#c9b458')
      if (i % 2 === 0) torch(c, x + (z0 === z1 ? 0.14 : 0), y, z + (z0 === z1 ? 0 : 0.14))
      if (!i) continue
      for (const h of [0.45, 0.78]) c.kit.bar(at((i - 1) / n, h), at(i / n, h), 0.06, '#b9c0c8')
      garland(c, at((i - 1) / n, 1.1), at(i / n, 1.1))
    }
  }
}
/** A gate of light: two trusses and a beam, a present at each foot. +z welcomes, the back says come again. */
function arch(c: Ctx, w: number) {
  const k = c.kit
  const frame = (x0: number, x1: number, y0: number, y1: number) => { for (const z of [-0.22, 0.22]) k.line([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], 0.05, WHITE, 1, true) }
  for (const s of [-1, 1]) {
    const x = (s * w) / 2
    frame(x - 0.24, x + 0.24, 0, 5.7)
    for (let y = 1.6; y < 5.6; y += 0.8) k.bar([x - 0.24, y, 0], [x + 0.24, y + 0.8, 0], 0.03, '#7c8492')
    for (const z of [-0.24, 0.24]) { curtain(c, 0.48, 4, [x, 3.6, z], '#7f97ff'); curtain(c, 0.48, 0.8, [x, 3, z], '#ffae3b') }
    // The gold present round the foot
    k.box([0.76, 1.1, 0.76], [x, 0.62, 0], '#c98516', 0.45)
    for (const y of [0.08, 1.16]) k.line([[x - 0.4, y, -0.4], [x + 0.4, y, -0.4], [x + 0.4, y, 0.4], [x - 0.4, y, 0.4]], 0.05, GOLD, 1, true)
    for (const q of [0.4, -0.4]) { k.bar([x, 0.08, q], [x, 1.16, q], 0.09, WHITE, 1); k.bar([x - 0.4, 0.62, q], [x + 0.4, 0.62, q], 0.09, WHITE, 1); k.bar([x + q, 0.08, 0], [x + q, 1.16, 0], 0.09, WHITE, 1) }
  }
  frame(-w / 2 - 0.24, w / 2 + 0.24, 5.3, 5.7)
  for (const z of [-0.24, 0.24]) curtain(c, w, 0.4, [0, 5.5, z], '#7f97ff')
  for (let i = 0; i < 9; i++) for (const z of [-0.26, 0.26]) k.put('dot', [0.2, 0.26, 0.1], [(i - 4) * 0.16, 5.32 - Math.cos((i - 4) / 2.9) * 0.24, z], '#ffb52e', 1)
  k.box([4.7, 1.06, 0.2], [0, 6.3, 0], '#d8d2ca')
  put(c, 'welcome', 4.5, 0.92, [0, 6.3, 0.12])
  put(c, 'goodbye', 4.5, 0.78, [0, 6.3, -0.12], Math.PI)
}

/** The exit signs: a big one over each way out, one on the corner beside it, and small ones on some lamp poles. Whichever way you walk, the next exit is ahead. */
function exits(at: (x: number) => Ctx) {
  // A small sign across the pavement, read by those walking west and, on its back, by those walking east
  const blade = (x: number, z: number, west: Art, east: Art) => {
    const c = at(x)
    c.f.place(x, hill(x), z, Math.PI / 2, () => {
      c.kit.box([1.76, 0.62, 0.1], [0, 3.6, 0], '#dfe9e4', 0.6)
      for (const s of [-0.6, 0.6]) c.kit.box([0.04, 0.42, 0.04], [s, 4.1, 0], '#4b515c')
      put(c, west, 1.68, 0.56, [0, 3.6, 0.06]); put(c, east, 1.68, 0.56, [0, 3.6, -0.06], Math.PI)
    })
  }
  const big = (x: number, z: number, w: number, y: number, span: number, posts: boolean) => {
    const c = at(x)
    const h = (w * 150) / 560
    c.f.place(x, hill(x), z, Math.PI, () => {
      c.kit.box([w + 0.16, h + 0.16, 0.14], [0, y, 0], '#dfe9e4', 0.6)
      put(c, 'exit', w, h, [0, y, 0.08])
      c.kit.box([span, 0.14, 0.14], [0, y + h / 2 + 0.2, 0], '#5d646e')
      if (posts) for (const s of [-1, 1]) c.kit.box([0.14, y + h / 2 + 0.2, 0.14], [(s * span) / 2, (y + h / 2 + 0.2) / 2, 0], '#5d646e')
    })
  }
  const [main, east] = RN_LANES
  big((main.x0 + main.x1) / 2, SOUTH + 0.2, 5.2, 5.5, main.x1 - main.x0, false)
  // Its posts stand on the ends of the rails there
  big((east.x0 + east.x1) / 2, -21, 3.8, 3.9, 4.4, true)
  for (const x of [main.x0 - 0.5, main.x1 + 0.5, 46]) blade(x, SOUTH - 0.95, 'exitLeft', 'exitRight')
  RN_POLES.forEach((p, i) => { if (i % 3 === 1 && Math.abs(p.x + 45) > 14 && p.x < 40) blade(p.x, p.z + (p.north ? -1 : 1) * 1.05, 'exitUp', 'exitUp') })
}

/** The photo spot with the moon and the ring, in front of hung white cloth. The front is +z here and below. */
function moon(c: Ctx) {
  const k = c.kit
  const w = S.moon.x1 - S.moon.x0
  const mid = (S.moon.x0 + S.moon.x1) / 2
  k.box([w - 0.8, RN_STEP, 2.7], [0, RN_STEP / 2, -1.55], '#a3202b')
  for (let i = 0; i < 26; i++) k.put('cyl', [w / 25, 4.2, 0.34], [((i + 0.5) / 26 - 0.5) * (w - 0.6), 2.2, -2.78], i % 2 ? '#efe7d6' : '#d9cfba', 0.22)
  // A crescent: one circle with a smaller one taken out
  const mx = S.moon.moon - mid
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): V3[] => Array.from({ length: n }, (_, i) => { const a = a0 + ((a1 - a0) * i) / (n - 1); return [mx + cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0] })
  const outer = arc(0, 2.35, 2.3, 2.1, 6.05, 26)
  const inner = arc(0.5, 2.75, 1.93, 2.28, 5.88, 26)
  for (const z of [-1.95, -1.35]) c.f.place(0, 0, z, 0, () => { k.band(outer, inner, '#9c1f2d', 0.12); k.line(outer, 0.06, WHITE); k.line(inner, 0.06, WHITE) })
  const back = (p: V3[], z: number): V3[] => p.map(([x, y]) => [x, y, z])
  k.band(back(outer, -1.95), back(outer, -1.35), '#7f1723', 0.1)
  k.band(back(inner, -1.95), back(inner, -1.35), '#b32a38', 0.12)
  for (const i of [2, 4, 6, 21, 23]) k.put('lump', [0.5, 0.5, 0.4], [inner[i][0] - 0.05, inner[i][1], -1.3], LEAF[i % 3])
  // The ring with its bow, lamps hanging inside and flowers up one side
  const rx = S.moon.ring - mid
  const ring = (r: number, z: number): V3[] => Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return [rx + Math.cos(a) * r, 2.35 + Math.sin(a) * r, z] })
  k.band(ring(2.1, -2), ring(2.1, -1.3), '#b3202c', 0.14)
  k.band(ring(2.28, -2), ring(2.28, -1.3), '#a01b27', 0.1)
  k.band(ring(2.1, -1.3), ring(2.28, -1.3), '#c93440', 0.16)
  for (const s of [-1, 1]) { k.put('cone', [0.7, 0.95, 0.3], [rx - 0.9 + s * 0.45, 4.45, -1.2], '#8f1521', 0.05, { rz: s * 1.45 }); k.box([0.26, 1.2, 0.07], [rx - 0.9 + s * 0.24, 3.85, -1.18], '#7a121d', 0.03, { rz: s * 0.24 }) }
  k.put('ball', [0.34, 0.34, 0.3], [rx - 0.9, 4.45, -1.12], '#a01b27')
  for (let i = 0; i < 11; i++) {
    const x = -1.5 + i * 0.3
    const len = 0.6 + ((i * 7) % 5) * 0.28
    const y = 2.35 + Math.sqrt(2.1 ** 2 - x * x)
    k.bar([rx + x, y, -1.8], [rx + x, y - len, -1.8], 0.012, '#8a7a55')
    k.put('dot', [0.14, 0.17, 0.14], [rx + x, y - len, -1.8], '#ffd27a', 1)
  }
  for (let i = 0; i < 15; i++) { const a = 2.2 + i * 0.19; const p = ring(2.2, -1.2); const q = p[Math.round((a / (Math.PI * 2)) * 32) % 32]; k.put('lump', [0.5, 0.45, 0.4], [q[0] - 0.1, q[1], -1.2], LEAF[i % 3]); if (i % 3 === 0) k.put('ball', [0.2, 0.2, 0.16], [q[0], q[1] + 0.12, -0.98], '#d5303d', 0.15) }
  for (const [x, col] of [[-w / 2 + 1.1, '#2f74b5'], [0.35, '#e9a9b4'], [0.95, '#d9694a'], [w / 2 - 1, '#3f8f5f']] as const) { k.box([0.6, 0.5, 0.5], [x, RN_STEP + 0.25, -0.8], col); k.box([0.1, 0.52, 0.52], [x, RN_STEP + 0.25, -0.8], '#fff0c9', 0.2) }
}

/** The wall of paper flowers taller than a person, with a bench to sit under them. */
function flowers(c: Ctx) {
  const k = c.kit
  const w = S.flowers.x1 - S.flowers.x0
  k.box([w - 0.6, RN_STEP, 2.7], [0, RN_STEP / 2, -1.55], '#8d1c28')
  k.box([w - 0.4, 4.6, 0.1], [0, 2.4, -2.8], '#191c2c')
  const bloom = (x: number, y: number, s: number, col: string, n: number, turn: number) => {
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2
      k.put('ball', [0.62 * s, 1.15 * s, 0.16], [x + Math.cos(a) * 0.55 * s, y + Math.sin(a) * 0.55 * s, -2.45 + (i % 2) * 0.07], i % 2 ? col : shade(col, 1.18), 0.16, { rz: a - Math.PI / 2 })
    }
    k.put('ball', [0.3 * s, 0.3 * s, 0.24], [x, y, -2.3], '#ffd35c', 0.8)
    k.put('dot', [0.13, 0.13, 0.13], [x + 0.5 * s, y + 0.4 * s, -2.2], '#5f7dff', 1)
  }
  for (let i = 0; i < 8; i++) { const a = Math.PI * (0.06 + (i / 7) * 0.88); bloom(Math.cos(a) * 3.5, 1.75 + Math.sin(a) * 2.25, 0.86, '#d8507e', 5, i * 0.7) }
  for (const [x, y, s] of [[-2.2, 2.3, 0.72], [-1.1, 3, 0.66], [0.2, 2.75, 0.8], [1.4, 3, 0.66], [2.3, 2.2, 0.74], [-0.7, 1.85, 0.6], [1.1, 1.8, 0.62]]) bloom(x, y, s, '#a01c2c', 6, x)
  for (let i = 0; i < 9; i++) k.bar([-3.2 + i * 0.8, 0.3, -2.6], [-2.8 + i * 0.7, 2.6, -2.6], 0.05, '#2d6a45')
  // Seat, potted palms and a white picket fence
  k.box([2, 0.12, 0.55], [0, RN_STEP + 0.4, -1.75], '#9c1f2d')
  for (const x of [-0.85, 0.85]) k.box([0.12, 0.36, 0.45], [x, RN_STEP + 0.18, -1.75], '#5a1119')
  for (const s of [-1, 1]) {
    k.put('cyl', [0.55, 0.5, 0.55], [s * 3.4, RN_STEP + 0.25, -1.1], '#e9e6df')
    for (let i = 0; i < 9; i++) { const a = i * 0.7; k.bar([s * 3.4, RN_STEP + 0.5, -1.1], [s * 3.4 + Math.cos(a) * 0.95, RN_STEP + 1.5 + (i % 3) * 0.35, -1.1 + Math.sin(a) * 0.7], 0.05, i % 2 ? '#3f8a4b' : '#2f7440') }
    for (let i = 0; i < 8; i++) k.box([0.14, 0.85, 0.05], [s * (w / 2 - 0.4 - i * 0.26), RN_STEP + 0.4, -0.35], '#f2f2ee')
    k.box([2.1, 0.08, 0.05], [s * (w / 2 - 1.3), RN_STEP + 0.5, -0.38], '#f2f2ee')
  }
}

/** Where the band stands: a red awning over shutters, garlands, a keyboard, guitars and the speakers. */
function band(c: Ctx) {
  const k = c.kit
  const w = S.band.x1 - S.band.x0
  k.box([w - 0.4, RN_STEP, 3.2], [0, RN_STEP / 2, -1.8], '#a8483a')
  k.box([w - 0.6, 0.02, 2.4], [0, RN_STEP + 0.01, -1.8], '#a3202b')
  for (const x of [-2.5, 2.2]) { k.box([4, 3.1, 0.08], [x, 1.85, -3.3], '#c9c6bd', 0.12); for (let y = 0.5; y < 3.3; y += 0.24) k.box([4, 0.05, 0.05], [x, y, -3.24], '#8b8982') }
  k.box([w, 0.1, 3.4], [0, 3.62, -1.65], '#d8d3c6', 0.2)
  for (let i = 0; i < 24; i++) k.put('cyl', [w / 24, 0.7, 0.4], [((i + 0.5) / 24 - 0.5) * w, 3.6, 0], i % 2 ? '#a02530' : '#7f1a24', 0.06, { rx: 0.3 })
  k.box([w - 0.6, 0.05, 0.08], [0, 3.5, -0.4], WARM, 1)
  for (const s of [-1, 1]) garland(c, [s * (w / 2 - 0.25), 0.3, -0.3], [s * (w / 2 - 0.25), 3.4, -0.3], 0.3, '#ff5a4d')
  for (let i = 0; i < 12; i++) k.put('ball', [0.14, 0.14, 0.14], [-w / 2 + 0.8 + i * 0.7, 3.05 + (i % 3) * 0.12, -0.35], '#d62f3a', 0.3)
  k.bar([-2.2, 0.35, -1.2], [-1.3, 1.1, -1.2], 0.05, '#20232a'); k.bar([-1.3, 0.35, -1.2], [-2.2, 1.1, -1.2], 0.05, '#20232a')
  k.box([1.7, 0.12, 0.42], [-1.75, 1.18, -1.2], '#17191f'); k.box([1.5, 0.03, 0.2], [-1.75, 1.25, -1.1], '#f2f2ee', 0.15)
  for (const x of [-3.6, 3.7]) { k.box([0.62, 1.15, 0.55], [x, RN_STEP + 0.58, -0.8], '#15171c'); for (const y of [0.35, 0.8]) k.put('cyl', [0.42, 0.06, 0.42], [x, RN_STEP + y, -0.51], '#3a3f4a', 0, { rx: Math.PI / 2 }) }
  for (const [x, col] of [[0.7, '#b5652a'], [1.9, '#20232a']] as const) { k.put('ball', [0.46, 0.56, 0.12], [x, RN_STEP + 0.4, -2.4], col, 0, { rx: -0.2 }); k.put('ball', [0.34, 0.4, 0.12], [x, RN_STEP + 0.76, -2.46], col, 0, { rx: -0.2 }); k.bar([x, RN_STEP + 0.9, -2.5], [x, RN_STEP + 1.55, -2.64], 0.07, '#3a2618') }
  for (const x of [0.1, 2.7]) { k.put('cyl', [0.36, 0.04, 0.36], [x, RN_STEP + 0.02, -1.1], '#20232a'); k.bar([x, RN_STEP, -1.1], [x, RN_STEP + 1.4, -1.1], 0.035, '#8b9098'); k.put('ball', [0.11, 0.15, 0.11], [x, RN_STEP + 1.46, -1.06], '#20232a') }
}

/** The white canopy it snows from, with a bow, a star and the clock sign of Industry Peng. */
function canopy(c: Ctx) {
  const k = c.kit
  k.put('cyl', [0.18, 5.4, 0.18], [0, 2.7, 0], '#cfd6dd')
  garland(c, [0, 0.4, 0], [0, 3, 0], 0.36, '#ffd27a')
  k.put('cone', [3.4, 0.95, 3.4], [0, 3.85, 0], '#f3f1ea', 0.42)
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; k.put('ball', [0.3, 0.5 + ((i * 3) % 4) * 0.13, 0.12], [Math.sin(a) * 1.66, 3.3, Math.cos(a) * 1.66], '#ffffff', 0.55, { ry: a }) }
  for (const s of [-1, 1]) { k.put('cone', [0.62, 0.85, 0.22], [s * 0.42, 3.42, 1.78], '#6a0f1a', 0.06, { rz: s * 1.5 }); k.box([0.2, 0.9, 0.05], [s * 0.18, 2.95, 1.78], '#6a0f1a', 0.05, { rz: s * 0.2 }) }
  k.put('ball', [0.28, 0.28, 0.2], [0, 3.42, 1.84], '#7d1420', 0.06)
  k.line(starPoints(0, 4.95, 0.55), 0.045, WHITE, 1, true)
  k.box([0.94, 0.62, 0.16], [0, 5.85, 0], '#20242c')
  put(c, 'peng', 0.84, 0.52, [0, 5.85, 0.09]); put(c, 'peng', 0.84, 0.52, [0, 5.85, -0.09], Math.PI)
}

/** The taxi stand's shelter, iced like a gingerbread house, against the stone wall. */
function taxiStand(c: Ctx) {
  const k = c.kit
  k.box([3.6, 1.1, 0.1], [0, 0.75, -0.3], '#d8a721'); k.box([3.6, 1.2, 0.1], [0, 1.9, -0.3], '#efe3c4', 0.15)
  k.box([3.2, 0.1, 0.5], [0, 0.42, 0.3], '#caa233'); for (const x of [-1.4, 1.4]) k.box([0.12, 0.4, 0.4], [x, 0.2, 0.3], '#9c7b22')
  for (const s of [-1, 1]) {
    k.put('cyl', [0.11, 2.6, 0.11], [s * 1.75, 1.3, 1.1], '#7d2430')
    for (let i = 0; i < 12; i++) k.put('dot', [0.09, 0.09, 0.09], [s * 1.75 + Math.sin(i * 1.4) * 0.09, 0.3 + i * 0.19, 1.1 + Math.cos(i * 1.4) * 0.09], i % 3 ? WHITE : '#6f8bff', 1)
    k.box([2.3, 0.1, 1.9], [s * 1.02, 2.95, 0.35], '#b84a50', 0.05, { rz: -s * 0.36 })
    k.line([[0, 3.32, 1.32], [s * 2.1, 2.55, 1.32]], 0.05, WARM)
    for (let i = 0; i < 8; i++) k.put('ball', [0.2, 0.34 + (i % 3) * 0.08, 0.1], [s * (0.14 + i * 0.27), 3.2 - i * 0.1, 1.32], '#fdf6e6', 0.4)
    garland(c, [s * 0.7, 2.4, -0.2], [s * 0.45, 1.5, -0.2], 0.26, '#ff5a4d')
  }
  put(c, 'taxi', 1.7, 0.36, [0, 2.5, 1.44])
  k.box([0.5, 0.95, 0.5], [-2.5, 0.47, 0.6], '#1f4fa8'); k.put('cyl', [0.56, 0.12, 0.56], [-2.5, 1, 0.6], '#17408c')
}

/** The tin-roofed hall and its big lit sign. The front is +z. */
function hall(c: Ctx) {
  const k = c.kit
  const w = S.hall.x1 - S.hall.x0
  k.box([w - 0.4, 4.2, 6.6], [0, 1.9, -3.9], '#5b4634')
  k.box([w + 0.4, 0.1, 4.4], [0, 4.55, -1.9], '#4d545e', 0, { rx: 0.3 }); k.box([w + 0.4, 0.1, 4.4], [0, 4.55, -6], '#454c56', 0, { rx: -0.3 })
  if (c.rough) return
  for (let i = 0; i < 24; i++) k.box([0.03, 3.1, 0.04], [((i + 0.5) / 24 - 0.5) * (w - 0.5), 1.55, -0.58], '#3b2c20')
  for (const x of [-3.6, 0.4, 4]) { k.box([1.8, 2.3, 0.08], [x, 1.15, -0.55], '#6d5541'); k.bar([x - 0.8, 0.2, -0.5], [x + 0.8, 2.1, -0.5], 0.08, '#4b392a'); k.box([0.05, 2.3, 0.1], [x, 1.15, -0.52], '#3b2c20') }
  icing(c, -w / 2, w / 2, 3.35, 0.15, 0.75)
  k.box([9.7, 1.2, 0.12], [0, 4.15, 0.16], '#6d141c')
  put(c, 'hall', 9.4, 1.01, [0, 4.15, 0.24])
  k.line([[-4.8, 3.6, 0.26], [4.8, 3.6, 0.26], [4.8, 4.7, 0.26], [-4.8, 4.7, 0.26]], 0.07, '#fff4e0', 1, true)
}

/** Lanterns in the shape of people and sheep: thin white cloth lit from inside. */
function nativity(c: Ctx) {
  const k = c.kit
  const w = S.nativity.x1 - S.nativity.x0
  const LIT = '#fff4dd'
  const G = 0.72
  const deck = 0.95
  k.box([w, 6.8, 0.3], [0, 3.4, -3.7], '#14141c')
  // From the back yard: planks and a string of lamps instead of a black board
  for (let i = 0; i < 15; i++) k.box([w / 15 - 0.06, 6.6, 0.06], [((i + 0.5) / 15 - 0.5) * w, 3.4, -3.88], i % 2 ? '#5b4634' : '#665040')
  k.line(Array.from({ length: 13 }, (_, i): V3 => [(i / 12 - 0.5) * w, 6.2 - (i % 2) * 0.5, -3.95]), 0.06, WARM)
  if (c.rough) return
  k.box([w - 0.2, deck, 3.4], [0, deck / 2, -1.7], '#5c1620')
  k.box([w - 0.2, 0.06, 3.4], [0, deck, -1.7], '#1f5a38')
  put(c, 'sky', w - 0.4, 6.2, [0, 3.95, -3.52])
  for (let i = 0; i < 44; i++) k.box([0.15, 0.8, 0.05], [((i + 0.5) / 44 - 0.5) * w, 0.55, 0.1], '#e9e7e0', 0.05)
  for (const y of [0.35, 0.75]) k.box([w, 0.07, 0.05], [0, y, 0.06], '#e9e7e0')
  const person = (x: number, z: number, gift: boolean, s = 1) => {
    k.put('cone', [0.95 * s, 2.1 * s, 0.85 * s], [x, deck + 1.05 * s, z], LIT, G)
    k.put('cyl', [0.6 * s, 0.75 * s, 0.5 * s], [x, deck + 1.4 * s, z], LIT, G)
    k.put('ball', [0.42 * s, 0.48 * s, 0.42 * s], [x, deck + 1.98 * s, z], '#fff8ea', G)
    k.put('cone', [0.62 * s, 0.7 * s, 0.6 * s], [x, deck + 2.12 * s, z - 0.06], '#f3e3bf', G)
    for (const q of [-1, 1]) k.bar([x + q * 0.3 * s, deck + 1.65 * s, z], [x + q * 0.12, deck + 1.3 * s, z + 0.42 * s], 0.17 * s, LIT, G)
    if (gift) k.box([0.42, 0.28, 0.32], [x, deck + 1.36 * s, z + 0.5 * s], '#e8c98a', 0.55)
  }
  // The shepherd with his crook, and another kneeling by the manger
  person(-4.7, -1.8, false, 1.08)
  k.bar([-4.1, deck, -1.35], [-4.1, deck + 1.9, -1.35], 0.06, '#8a6a45'); k.line([[-4.1, deck + 1.9, -1.35], [-4, deck + 2.15, -1.35], [-3.8, deck + 2.12, -1.35], [-3.78, deck + 1.92, -1.35]], 0.06, '#8a6a45', 0)
  k.put('cone', [1.15, 1.15, 0.95], [-2.5, deck + 0.57, -1.7], LIT, G); k.put('ball', [0.6, 0.85, 0.55], [-2.3, deck + 1.05, -1.6], LIT, G, { rz: -0.6 }); k.put('ball', [0.4, 0.44, 0.4], [-1.95, deck + 1.45, -1.55], '#fff8ea', G); k.put('cone', [0.6, 0.62, 0.55], [-2, deck + 1.58, -1.58], '#f3e3bf', G, { rz: -0.4 })
  k.box([0.9, 0.28, 0.5], [-1, deck + 0.42, -1.4], '#a77f4a', 0.2); for (const s of [-1, 1]) k.bar([-1 + s * 0.35, deck, -1.4], [-1 - s * 0.2, deck + 0.6, -1.4], 0.06, '#7c5c33')
  for (let i = 0; i < 9; i++) k.bar([-1, deck + 0.55, -1.4], [-1 + Math.cos(i * 0.7) * 0.6, deck + 0.72 + (i % 2) * 0.12, -1.4 + Math.sin(i * 0.7) * 0.32], 0.035, '#ffe3a0', 0.6)
  k.put('ball', [0.36, 0.2, 0.22], [-1, deck + 0.62, -1.36], '#fffbef', 0.9)
  for (const x of [3.3, 4.7, 6]) person(x, -1.7, true)
  for (const [x, z] of [[-6.6, -1], [-5.7, -0.7], [0.3, -0.9], [1.1, -1.5], [1.8, -0.8], [-3.6, -0.7], [2.5, -1.9]]) {
    k.put('lump', [0.82, 0.52, 0.5], [x, deck + 0.4, z], '#fffaf0', G); k.put('ball', [0.28, 0.3, 0.26], [x + 0.45, deck + 0.52, z + 0.03], '#f6e8cf', 0.6)
    for (const q of [-0.2, 0.2]) k.box([0.1, 0.2, 0.26], [x + q, deck + 0.1, z], '#e9d9b8', 0.4)
  }
}

/** The white rest house with its striped seat, wreath and garlands. */
function pavilion(c: Ctx) {
  const k = c.kit
  const w = S.pavilion.x1 - S.pavilion.x0
  const y = RN_STEP
  k.box([w, 1.6, 3.5], [0, y - 0.8, -1.7], '#b9b4a8')
  k.box([w, 3.1, 0.24], [0, y + 1.55, -3.4], '#efe8da', 0.2)
  for (const s of [-1, 1]) k.box([0.22, 3.1, 1.2], [s * (w / 2 - 0.11), y + 1.55, -2.9], '#efe8da', 0.15)
  k.box([w + 0.5, 0.2, 3.9], [0, y + 3.2, -1.75], '#f4eee0', 0.4)
  if (c.rough) return
  for (const s of [-1, 1]) k.put('cyl', [0.14, 3.1, 0.14], [s * (w / 2 - 0.2), y + 1.55, 0], '#e9e2d2')
  garland(c, [-w / 2 - 0.2, y + 3.42, 0.15], [w / 2 + 0.2, y + 3.42, 0.15], 0.42, '#ff5a4d')
  for (let i = 0; i < 20; i++) k.put('ball', [0.15, 0.15, 0.15], [((i + 0.5) / 20 - 0.5) * w, y + 3.42 + ((i * 7) % 5) * 0.05, 0.36], ['#d62f3a', '#ffd35c', '#e9edf2'][i % 3], 0.3)
  k.line([[-w / 2 + 0.24, y + 0.85, -3.24], [-w / 2 + 0.24, y + 3.05, -3.24], [w / 2 - 0.24, y + 3.05, -3.24], [w / 2 - 0.24, y + 0.85, -3.24]], 0.06, WARM)
  k.line([[-w / 2 - 0.2, y + 3.08, 0.2], [w / 2 + 0.2, y + 3.08, 0.2]], 0.06, WARM)
  // The seat runs along the back in red and white
  for (let i = 0; i < 16; i++) k.box([(w - 0.6) / 16, 0.42, 0.55], [((i + 0.5) / 16 - 0.5) * (w - 0.6), y + 0.21, -2.7], i % 2 ? '#c4313c' : '#f2ede2', 0.05)
  // Wreath with blue lamps, and gold frames either side with poinsettias
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const p: V3 = [Math.cos(a) * 0.42, y + 2.35 + Math.sin(a) * 0.42, -3.2]; k.put('lump', [0.26, 0.26, 0.16], p, LEAF[i % 3]); k.put('dot', [0.08, 0.08, 0.08], [p[0] * 1.2, y + 2.35 + Math.sin(a) * 0.52, -3.1], '#5f7dff', 1) }
  for (const s of [-1, 1]) for (let j = 0; j < 3; j++) {
    const x = s * (1.25 + j * 0.62)
    const cy = y + 2.35 - (j % 3) * 0.42
    k.line([[x - 0.26, cy - 0.26, -3.2], [x + 0.26, cy - 0.26, -3.2], [x + 0.26, cy + 0.26, -3.2], [x - 0.26, cy + 0.26, -3.2]], 0.045, '#c79a45', 0.3, true)
    k.put('lump', [0.34, 0.3, 0.16], [x, cy, -3.18], LEAF[j]); k.put('ball', [0.17, 0.17, 0.12], [x + 0.06, cy + 0.05, -3.08], '#d62f3a', 0.25)
  }
}

/** Four pennants that spell NOEL in a frame of light. */
function noel(c: Ctx) {
  const k = c.kit
  const w = S.noel.x1 - S.noel.x0
  k.box([w, 1.9, 0.1], [0, 0.15, -0.05], '#a3202b'); k.box([w, 1.9, 2.6], [0, 0.1, -1.4], '#6b1520')
  k.box([w, 3.6, 0.1], [0, 2.75, -2.7], '#10131c')
  curtain(c, w - 0.4, 2.8, [0, 2.5, -2.55], '#dfe7ff')
  for (const s of [-1, 1]) k.box([0.12, 4.6, 0.12], [s * (w / 2 - 0.06), 2.3, -0.05], '#7c5c33')
  k.box([w, 0.75, 0.1], [0, 4.15, -0.08], '#2a7a3f', 0.12); k.box([w, 0.1, 2.7], [0, 4.55, -1.4], '#23673a', 0.05)
  k.line([[-w / 2, 1.12, 0.06], [w / 2, 1.12, 0.06], [w / 2, 4.56, 0.06], [-w / 2, 4.56, 0.06]], 0.08, '#fff0c4', 1, true)
  ;(['n', 'o', 'e', 'l'] as const).forEach((a, i) => put(c, a, 1.45, 2, [(i - 1.5) * 1.95, 2.95, 0.02]))
  k.box([0.36, 0.2, 0.36], [0, 3.95, 0.1], '#ffd99a', 1)
}

function booth(c: Ctx) {
  const k = c.kit
  k.box([2.1, 2.2, 1.7], [0, 0.7, 0], '#b3202c', 0.08)
  for (const x of [-0.95, 0.95]) for (const z of [-0.75, 0.75]) {
    k.put('cyl', [0.1, 3, 0.1], [x, 1.5, z], '#d8dde3')
    for (let i = 0; i < 12; i++) k.put('dot', [0.1, 0.1, 0.1], [x + Math.sin(i * 1.3) * 0.08, 0.3 + i * 0.23, z + Math.cos(i * 1.3) * 0.08], i % 4 ? '#e8d9ff' : '#ff9bc4', 1)
  }
  k.box([2.4, 0.18, 2], [0, 3.1, 0], '#b3202c'); k.box([2.5, 0.12, 2.1], [0, 3.24, 0], '#f7f4ec', 0.2)
  icing(c, -1.22, 1.22, 3.12, 1.04, 0.4)
  // The candy postbox beside it
  for (let i = 0; i < 6; i++) k.put('cyl', [0.62, 0.32, 0.62], [-2, 0.45 + i * 0.32, 0.1], i % 3 === 1 ? '#2f8a45' : '#b3202c', 0.05)
  k.put('cyl', [0.12, 0.5, 0.12], [-2, 0.1, 0.1], '#7d2430'); k.put('cone', [0.95, 0.42, 0.95], [-2, 2.5, 0.1], '#f7f4ec', 0.25)
}
/** The old tree: a trunk of many stems and a wide dark crown. Its falling lights are drawn on their own, see Falling. */
function oldTree(c: Ctx) {
  const k = c.kit
  for (let i = 0; i < 7; i++) { const a = i * 0.9; k.bar([Math.cos(a) * 0.55, -0.4, Math.sin(a) * 0.5], [Math.cos(a) * 0.3, 3.4, Math.sin(a) * 0.3], 0.42, i % 2 ? '#4f3f30' : '#42342a', 0, true) }
  for (let i = 0; i < 7; i++) { const a = i * 0.9; k.bar([Math.cos(a) * 0.2, 3, Math.sin(a) * 0.2], [Math.cos(a) * 2.6, 5.4 + (i % 3) * 0.5, Math.sin(a) * 2.2], 0.26, '#4a3a2c', 0, true) }
  for (let i = 0; i < 46; i++) { const a = i * 2.4; const d = Math.sqrt((i + 0.5) / 46) * 4.2; const s = 1.5 + c.r() * 1.1; k.put('lump', [s * 1.3, s, s * 1.3], [Math.cos(a) * d, 7.6 - d * 0.42 + c.r() * 1.1, Math.sin(a) * d * 0.85], ['#22502f', '#2f6a3a', '#1b4227', '#3a7a44'][i % 4], 0, { rx: c.r() * 3, ry: c.r() * 3 }) }
}
function coneLight(c: Ctx) {
  for (const [x, z] of [[-0.75, -0.75], [0.75, -0.75], [0.75, 0.75], [-0.75, 0.75]]) c.kit.bar([x, 0, z], [0, 5, 0], 0.07, '#fff0c4', 1)
  for (const y of [0.05, 1.7]) { const r = 0.75 * (1 - y / 5); c.kit.line([[-r, y, -r], [r, y, -r], [r, y, r], [-r, y, r]], 0.06, '#fff0c4', 1, true) }
  for (const y of [1.2, 2.4, 3.5]) { const r = 0.7 * (1 - y / 5); garland(c, [-r, y, r], [r, y, r], 0.22, '#7fe06a'); garland(c, [r, y, -r], [-r, y, -r], 0.22, '#7fe06a') }
}
function xmasTree(c: Ctx) {
  const k = c.kit
  k.put('cyl', [0.5, 1.2, 0.5], [0, 0.6, 0], '#4a2c1a')
  for (let i = 0; i < 5; i++) k.put('cone', [4 - i * 0.68, 2.1, 4 - i * 0.68], [0, 1.9 + i * 1.12, 0], i % 2 ? '#1c5b38' : '#174c30')
  for (let i = 0; i < 90; i++) { const t = i / 90; const y = 1 + t * 6; const r = Math.max(0.1, 1.95 * (1 - t) + 0.08); const a = i * 0.62; k.put('dot', [0.15, 0.15, 0.15], [Math.cos(a) * r, y, Math.sin(a) * r], ['#ffd27a', '#ff5a4d', '#6f8bff', '#ffffff'][i % 4], 1) }
  k.line(starPoints(0, 7.9, 0.7), 0.08, GOLD, 1, true)
  for (const [a, col] of [[0.6, '#c4313c'], [1.5, '#2f74b5'], [2.6, '#e0a83a'], [3.9, '#3f8f5f'], [5.2, '#a8487a']] as const) { const x = Math.cos(a) * 1.45; const z = Math.sin(a) * 1.45; k.box([0.6, 0.5, 0.6], [x, 0.25, z], col); k.box([0.12, 0.52, 0.62], [x, 0.25, z], '#fff0c9', 0.2) }
}
function taxi(c: Ctx) {
  const k = c.kit
  k.box([1.55, 0.55, 3.6], [0, 0.6, 0], '#f1f2f0'); k.box([1.4, 0.55, 1.9], [0, 1.12, -0.2], '#f1f2f0'); k.box([1.43, 0.4, 1.7], [0, 1.12, -0.2], '#1a222e')
  k.box([1.24, 0.42, 1.92], [0, 1.12, -0.2], '#1a222e'); k.box([1.58, 0.14, 3.4], [0, 0.66, 0], '#f0a51e'); k.box([1.38, 0.1, 1.4], [0, 1.42, -0.2], '#f1f2f0')
  k.box([0.5, 0.17, 0.2], [0, 1.55, -0.1], '#ffc83d', 0.9)
  for (const x of [-0.72, 0.72]) for (const z of [-1.15, 1.15]) { k.put('cyl', [0.58, 0.2, 0.58], [x, 0.29, z], '#15171b', 0, { rz: Math.PI / 2 }); k.put('cyl', [0.3, 0.22, 0.3], [x, 0.29, z], '#aab1bb', 0, { rz: Math.PI / 2 }) }
  for (const x of [-0.55, 0.55]) { k.box([0.3, 0.16, 0.05], [x, 0.72, 1.8], '#fff6d8', 0.7); k.box([0.26, 0.14, 0.05], [x, 0.72, -1.8], '#ff3b30', 0.7) }
}

/** Road, pavements, kerbs and markings, from `x0` to `x1`. */
function street(k: Kit, x0: number, x1: number, rough: boolean) {
  const { z, half } = RN_ROAD
  const paint = '#d9dcd8'
  const mine = (x: number) => x >= x0 && x < x1
  k.ground(x0, x1, z - half, z + half, 0.03, '#454a53')
  k.ground(x0, x1, NORTH, z - half, 0.05, '#85837d')
  k.ground(x0, x1, z + half, SOUTH, 0.05, '#85837d')
  for (const l of RN_LANES) if (mine(l.x0)) k.ground(l.x0, l.x1, SOUTH, -19.2, 0.04, '#565b64')
  if (mine(46.5)) k.ground(46.5, RN.x1, SOUTH, -19.6, 0.035, '#76777a')
  if (rough) return
  for (let x = RN.x0 + 1; x < RN.x1 - 3; x += 6) if (mine(x) && (x < -52 || x > -44)) k.ground(x, x + 2.6, z - 0.08, z + 0.08, 0.045, paint)
  // A crossing in front of the main lane
  if (mine(-46)) for (let q = z - half + 0.6; q < z + half - 0.4; q += 1.1) k.ground(-47.5, -44.5, q, q + 0.55, 0.045, paint)
  for (let x = RN.x0; x < RN.x1; x += 2) for (const s of [-1, 1]) {
    // Kerbs in yellow and black, open at the lanes
    if (!mine(x) || (s > 0 && RN_LANES.some((l) => x + 1 > l.x0 && x + 1 < l.x1))) continue
    const y = (hill(x) + hill(x + 2)) / 2
    k.box([2, 0.1, 0.18], [x + 1, y + 0.05, z + s * (half + 0.06)], Math.round((x - RN.x0) / 2) % 2 ? '#33363c' : '#c2a647', 0, { rz: Math.atan2(hill(x + 2) - hill(x), 2) })
  }
}
const CROSS = { x: -84 }
/** Houses up the hillsides that close the view: above the stone wall, under the cross, and south of the pavement. */
function hillside(at: (x: number) => Ctx) {
  const r = rng(9)
  const house = (x: number, y: number, z: number, w: number, h: number, ry: number, back = false) => at(x).f.place(x, y, z, ry, () => {
    const k = at(x).kit
    const wall = WALLS[Math.floor(r() * WALLS.length)]
    k.box([w, h + 3, w * 0.8], [0, h / 2 - 1.5, 0], shade(wall, 0.72))
    for (const s of [-1, 1]) k.box([w + 0.4, 0.1, w * 0.52], [0, h + 0.4, s * w * 0.22], ROOFS[Math.floor(r() * 4)], 0, { rx: s * 0.42 })
    for (let f = 0; f * 2.6 + 2 < h; f++) for (const s of [-1, 0, 1]) { const lit = r() < 0.6; k.box([0.8, 0.9, 0.06], [s * w * 0.3, 1.5 + f * 2.6, w * 0.4 + 0.02], lit ? '#ffcf8c' : '#1d2a40', lit ? 0.9 : 0) ; if (back) k.box([0.8, 0.9, 0.06], [-s * w * 0.3, 1.5 + f * 2.6, -w * 0.4 - 0.02], lit ? '#1d2a40' : '#ffcf8c', lit ? 0 : 0.9) }
    if (r() < 0.4) k.line([[-w / 2 - 0.1, h + 0.05, w * 0.43], [w / 2 + 0.1, h + 0.05, w * 0.43]], 0.06, r() < 0.5 ? GOLD : '#7d95ff')
  })
  for (let i = 0; i < 7; i++) { const x = -66 - i * 5.4; house(x, hill(x) + 5.8, -51.6 - (i % 2) * 1.5, 4.2, 3.2 + (i % 3) * 1.6, 0) }
  // Side by side where the street is open to the park, and further apart behind the stores
  for (let i = 0; i < 8; i++) { const x = -62.6 - i * 5.3; house(x, hill(x), -13.4 - (i % 2) * 1.6, 5.1, 5 + ((i * 3) % 4) * 1.5, Math.PI, true) }
  for (let i = 0; i < 4; i++) { const x = -109 - i * 11; house(x, hill(x), -15 - (i % 2) * 1.6, 5, 3 + (i % 3) * 1.8, Math.PI, true) }
  for (let i = 0; i < 6; i++) { const x = -68.5 - i * 5.6; house(x, hill(x) + 10.6 + (i % 2) * 0.8, -57 - (i % 2), 4.4, 3 + ((i * 2) % 3) * 1.3, 0) }
  // The lit cross that stands over the town
  { const k = at(CROSS.x).kit; k.box([0.5, 6, 0.5], [CROSS.x, 24, -58], WHITE, 1); k.box([3.4, 0.5, 0.5], [CROSS.x, 25.2, -58], WHITE, 1); k.box([2.4, 7, 2], [CROSS.x, 17.6, -58], '#5b6069') }
  for (let i = 0; i < 34; i++) { const x = -60 - ((i * 29) % 92); const z = -21.5 + ((i * 7) % 11); const h = 3 + (i % 4); for (let t = 0; t < 3; t++) at(x).kit.put('cone', [h * (0.56 - t * 0.13), h * 0.46, h * (0.56 - t * 0.13)], [x, hill(x) + h * (0.3 + t * 0.26), z], ['#143f33', '#1a4d3e', '#23604b'][t]) }
}
/** Power and phone lines from pole to pole, as over any street in Aizawl, and on over the end to the first pole again. */
function wires(at: (x: number) => Ctx) {
  for (const north of [true, false]) {
    const row = RN_POLES.filter((p) => p.north === north).map((p) => ({ x: p.x, y: hill(p.x), z: p.z }))
    row.push({ x: row[0].x - RN_LAP, y: row[0].y + RN_RISE, z: row[0].z })
    row.slice(1).forEach((b, i) => {
      const a = row[i]
      for (const [y, out] of [[6.5, -0.1], [5.6, -0.2]]) for (let j = 0; j < 6; j++) {
        // What hangs past the west end belongs to the east end
        const over = a.x + ((b.x - a.x) * (j + 0.5)) / 6 < RN.x0 ? 1 : 0
        const p = (t: number): V3 => [a.x + (b.x - a.x) * t + over * RN_LAP, a.y + (b.y - a.y) * t + y - Math.sin(t * Math.PI) * 0.7 - over * RN_RISE, a.z + (north ? out : -out)]
        at(p((j + 0.5) / 6)[0]).kit.bar(p(j / 6), p((j + 1) / 6), 0.025, '#0d1013')
      }
    })
  }
}

/** A door, a lamp and a garland for the narrow houses where the two ends of the street meet. */
function doorway(c: Ctx, w: number) {
  if (c.rough) return
  const z = STALL_HALF
  c.kit.box([1.3, 2.3, 0.1], [-w * 0.2, 1.15, z + 0.03], '#35506e'); c.kit.box([1.1, 1.1, 0.1], [w * 0.22, 1.8, z + 0.03], '#ffcf8c', 0.8)
  c.kit.box([w - 0.4, 0.12, 0.8], [0, 2.75, z + 0.4], '#8d9096'); c.kit.put('ball', [0.2, 0.2, 0.2], [-w * 0.2, 2.6, z + 0.3], WARM, 1)
  garland(c, [-w / 2 + 0.2, 3.1, z + 0.2], [w / 2 - 0.2, 3.1, z + 0.2], 0.34, GOLD)
}

/** Where the street is cut into parts, between two houses wherever it can be. Short enough that the far end of each is always in the fog when it moves on by a lap. */
const CUTS = [RN.x1, 28.1, 4.45, -14.9, -41, -61, -80, -102, -121.6, -141.6, RN.x0]
const PARTS = CUTS.slice(1).map((x0, i) => ({ x0, x1: CUTS[i], x: (x0 + CUTS[i]) / 2, half: (CUTS[i] - x0) / 2 }))
/** Which parts are drawn in full now, and on which lap. Null is not drawn. */
const there: (number | null)[] = PARTS.map(() => null)
const placers = new Set<() => void>()
const partAt = (x: number) => Math.max(0, PARTS.findIndex((p) => x >= p.x0))
/**
 * Everything that never moves or changes, each part of the street in a few meshes. Built once in full, and
 * once `rough`: only what can be seen from the fest, over and between the houses, for when you are there.
 */
function build(rough: boolean) {
  const parts = PARTS.map((_, i) => context(11 + i * 13, rough))
  const at = (x: number) => parts[partAt(x)]
  const north = (x: number, fn: (c: Ctx) => void, z = NORTH) => { const c = at(x); c.f.place(x, hill(x), z, 0, () => fn(c)) }
  const south = (x: number, fn: (c: Ctx) => void, z = SOUTH) => { const c = at(x); c.f.place(x, hill(x), z, Math.PI, () => fn(c)) }
  const mid = (s: { x0: number; x1: number }) => (s.x0 + s.x1) / 2
  RN_STORES.forEach((s, i) => { const c = at(s.x); c.f.place(s.x, hill(s.x), s.z, s.ry, () => building(c, i, s.w, s.floors, true)) })
  RN_ENDS.forEach((s, i) => { const c = at(s.x); c.f.place(s.x, hill(s.x), s.z, s.ry, () => { building(c, 51 + i, s.w, 2 + i, false); doorway(c, s.w) }) })
  // The buildings behind the photo spots stand further back, and their ground floors are covered
  ;[S.moon, S.flowers, S.band].forEach((s, i) => north(mid(s), (c) => building(c, 40 + i, s.x1 - s.x0, 1 + (i % 2), false), NORTH - 2.95 - STALL_HALF))
  south(mid(S.hall), hall); south(mid(S.nativity), nativity)
  { const c = at(mid(S.pavilion)); c.f.place(mid(S.pavilion), 0, SOUTH, Math.PI, () => pavilion(c)) }
  south(mid(S.noel), noel); south(S.tree.x, oldTree, S.tree.z); south(S.xmas.x, xmasTree, S.xmas.z)
  hillside(at)
  PARTS.forEach((p, i) => street(parts[i].kit, p.x0, p.x1, rough))
  if (!rough) {
    north(mid(S.moon), moon); north(mid(S.flowers), flowers); north(mid(S.band), band)
    north(S.canopy.x, canopy, S.canopy.z)
    north(S.taxi.x, taxiStand)
    south(S.booth.x, booth, S.booth.z); south(S.cone.x, coneLight, S.cone.z)
    for (const a of RN_ARCHES) { const c = at(a.x); c.f.place(a.x, 0, a.z, a.ry, () => arch(c, a.w)) }
    for (const t of RN_TAXIS) { const c = at(t.x); c.f.place(t.x, hill(t.x), t.z, t.ry, () => taxi(c)) }
    rails(at); wires(at); exits(at)
  }
  const wall = PARTS.map(() => new Quads())
  const n = 8
  const w = (S.wall.x1 - S.wall.x0) / n
  // The retaining wall, stepped with the slope
  for (let i = 0; i < n; i++) { const x = S.wall.x0 + (i + 0.5) * w; const y = hill(x); wall[partAt(x)].put(w, 7.2, [x, y + 2.4, S.wall.z], [i * (w / 3), (y - 1.2) / 3, (i + 1) * (w / 3), (y + 6) / 3]) }
  const filled = (q: Quads) => { const g = q.done(); if (!g.index!.count) return null; g.computeVertexNormals(); return g }
  return parts.map((c, i) => ({ kit: c.kit.done(), led: filled(c.led), art: filled(c.art), wall: filled(wall[i]) }))
}
type Built = ReturnType<typeof build>[number]

const DROPS = 30
/** The lights that run down through the old tree, slowly changing from blue to green. */
function Falling() {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1, 0.06), new THREE.MeshBasicMaterial({ color: '#3f8bff' }), DROPS)
    m.frustumCulled = false
    return m
  }, [])
  const o = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    if (there[partAt(S.tree.x)] === null) return
    const y = hill(S.tree.x)
    const t = clock.elapsedTime
    mesh.material.color.setHSL(0.5 - Math.cos(t * 0.25) * 0.11, 1, 0.6)
    for (let i = 0; i < DROPS; i++) {
      const a = i * 2.4
      const d = Math.sqrt((i + 0.5) / DROPS) * 4
      const k = (t * 0.45 + i * 0.37) % 1
      o.position.set(S.tree.x + Math.cos(a) * d, y + 6.2 - k * 1.9 - (i % 4) * 0.3, S.tree.z + Math.sin(a) * d * 0.85)
      o.scale.set(1, 0.4 + Math.sin(k * Math.PI) * 0.9, 1)
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose() }, [mesh])
  return <primitive object={mesh} />
}
/** Snow blown from the canopy at Industry Peng. */
function Blower() {
  const pts = useMemo(() => {
    const n = 220
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).map(() => Math.random()), 3))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 1), 6)
    const p = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: 0 } },
      vertexShader: `uniform float t; varying float k; void main(){
        float a = position.x * 6.283; float life = fract(position.y + t * (.16 + position.z * .1)); float r = .5 + life * 3.6 * (.4 + position.z * .6);
        vec4 mv = modelViewMatrix * vec4(sin(a) * r + sin(t + a) * .2, 4.6 * (1. - life * life), cos(a) * r, 1.);
        gl_Position = projectionMatrix * mv; gl_PointSize = clamp(50. / -mv.z, 1.5, 8.); k = min(1., (1. - life) * 4.) * smoothstep(45., 25., -mv.z);
      }`,
      fragmentShader: 'varying float k; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(1., 1., 1., smoothstep(1., .3, d) * k * .9); }',
    }))
    p.position.set(S.canopy.x, 0, S.canopy.z)
    return p
  }, [])
  useFrame(({ clock }) => { (pts.material as THREE.ShaderMaterial).uniforms.t.value = clock.elapsedTime })
  useEffect(() => () => { pts.geometry.dispose(); (pts.material as THREE.Material).dispose() }, [pts])
  return <primitive object={pts} />
}
/** A soft light round every shooting star, seen from along the road. */
const halo = (): [THREE.BufferGeometry, THREE.Material] => [
  new THREE.PlaneGeometry(4.2, 4.2).rotateY(Math.PI / 2),
  new THREE.MeshBasicMaterial({ map: glowDot, color: '#9fb8ff', transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true }),
]
const Halos = ({ at }: { at: Spot[] }) => <primitive object={useCopies(halo, at)} />

/** The owner, their goods and their decorations, for the rented stores near you only: that is where the photos load. `part` is the part of the street they are in. */
const INSIDE = 45
function Shops({ booked: all, part }: { booked: StallInfo[]; part: number }) {
  const booked = useMemo(() => all.filter((b) => partAt(PLOTS[b.n]!.x) === part), [all, part])
  const decor = useBiz((s) => s.decor)
  // With no vehicles about, the owners step out and put their goods on the footpath
  const out = useStore((s) => s.noVehicles)
  const [near, setNear] = useState('')
  const acc = useRef(1)
  useFrame(({ camera }, dt) => {
    acc.current += dt
    if (acc.current < 0.5) return
    acc.current = 0
    const p = camera.position
    const list = booked.filter((b) => { const s = PLOTS[b.n]!; const d = Math.hypot(s.x + lapsTo(s.x, p.x) * RN_LAP - p.x, s.z - p.z); return d < INSIDE + (near.split(',').includes(String(b.n)) ? 6 : 0) }).map((b) => b.n).join(',')
    if (list !== near) setNear(list)
  })
  const on = new Set(near.split(',').filter(Boolean).map(Number))
  return (
    <>
      {booked.filter((b) => on.has(b.n)).map((b) => {
        const s = PLOTS[b.n]!
        const mine = b.test ? [] : decor[b.n] ?? []
        return (
          <group key={b.n} position={[s.x, hill(s.x), s.z]} rotation-y={s.ry}>
            <ProductDisplay s={b} front={!out} />
            {out && <Footpath s={b} />}
            <Keeper n={b.n} at={out ? OUTSIDE : undefined} />
            {mine.length > 0 && <Decor items={mine} c={b.color} store out={out} />}
          </group>
        )
      })}
    </>
  )
}

/** How near the houses you must be, at the fest, for the full street. Before that the rough one looks the same. */
const NEAR = 34
/** Straight out from a lane you look into the street from much further off. */
const AHEAD = 95
/** The rough parts stand where they are, and near the ends a few more on the next lap. */
const ROUGH = [...PARTS.map((_, part) => ({ part, laps: 0 })), { part: 0, laps: -1 }, { part: 1, laps: -1 }, { part: PARTS.length - 1, laps: 1 }, { part: PARTS.length - 2, laps: 1 }]

export function Ramhlun() {
  const lite = useLite()
  const all = useStore((s) => s.stalls)
  const booked = useMemo(() => all.filter((b) => isStore(b.n) && PLOTS[b.n]), [all])
  const [full, rough] = useMemo(() => [build(false), build(true)], [])
  const front = useMemo(() => fronts(booked), [booked])
  const { signs, mat } = useSigns(booked)
  const mats = useMemo(() => ({
    led: new THREE.MeshBasicMaterial({ map: paintLeds(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true }),
    art: new THREE.MeshBasicMaterial({ map: paintSheet(), vertexColors: true, alphaTest: 0.5 }),
    wall: ((map) => new THREE.MeshLambertMaterial({ map, emissive: '#ffb060', emissiveMap: map, emissiveIntensity: 0.12 }))(paintStone()),
  }), [])
  const poles = useMemo(() => RN_POLES.map((p) => ({ x: p.x, y: hill(p.x), z: p.z, ry: p.north ? -Math.PI / 2 : Math.PI / 2, angel: p.angel })), [])
  const angels = useMemo(() => poles.filter((p) => p.angel), [poles])
  const ribbons = useMemo(() => poles.filter((p) => !p.angel), [poles])
  const stars = useMemo(() => RN_POLES.map((p) => ({ x: p.x, y: hill(p.x) + STAR_AT.y, z: p.z + (p.north ? 1 : -1) * STAR_AT.out, ry: 0 })), [])
  const bikes = useMemo(() => RN_SCOOTERS.map((s) => ({ ...s, y: hill(s.x) })), [])
  useEffect(() => () => front.forEach((g) => g.dispose()), [front])
  useEffect(() => () => { for (const p of [...full, ...rough]) { p.kit.dispose(); p.led?.dispose(); p.art?.dispose(); p.wall?.dispose() } }, [full, rough])
  useEffect(() => () => { for (const m of Object.values(mats)) { m.map!.dispose(); m.dispose() } }, [mats])

  const near = useRef<(THREE.Group | null)[]>([])
  const far = useRef<(THREE.Group | null)[]>([])
  useLook((eye, street) => {
    // Nobody in the arena sees it, on Low it goes while the stage or the stalls hide nearly all of it,
    // and up on the hill the town gives way to mountains
    const wide = farSight()
    const none = streetHidden(eye) || (!wide && wild(eye) > 0.6) || (lite && eye.z > 18 && eye.y < 12 && Math.abs(eye.x) < 36)
    const out = Math.max(0, eye.z - RN.z1)
    let moved = false
    PARTS.forEach((p, i) => {
      const laps = lapsTo(p.x, eye.x)
      const along = Math.max(0, Math.abs(eye.x - p.x - laps * RN_LAP) - p.half)
      const d = Math.hypot(along, out)
      const ahead = () => RN_LANES.some((l) => partAt((l.x0 + l.x1) / 2) === i && eye.x > l.x0 - 6 && eye.x < l.x1 + 6)
      const on = !none && (street > 0 ? along < STREET_END : d < NEAR || (d < AHEAD && (ahead() || eye.y > 14)) || (wide && laps === 0))
      const now = on ? laps : null
      if (there[i] === now) return
      there[i] = now
      moved = true
      const g = near.current[i]
      if (!g) return
      show(g, on)
      if (on) lapped(g, laps)
    })
    if (moved) placers.forEach((f) => f())
    ROUGH.forEach((r, i) => { const g = far.current[i]; if (g) g.visible = !none && street < 1 && there[r.part] !== r.laps })
  })
  const meshes = (p: Built) => (
    <>
      <mesh geometry={p.kit} material={bakedMat} />
      {p.led && <mesh geometry={p.led} material={mats.led} renderOrder={2} />}
      {p.art && <mesh geometry={p.art} material={mats.art} />}
      {p.wall && <mesh geometry={p.wall} material={mats.wall} />}
    </>
  )
  return (
    <group>
      {ROUGH.map((r, i) => (
        <group key={i} ref={(g) => { far.current[i] = g; if (g) lapped(g, r.laps) }}>{meshes(rough[r.part])}</group>
      ))}
      {full.map((p, i) => (
        <group key={i} ref={(g) => { near.current[i] = g; if (g) { show(g, there[i] !== null); lapped(g, there[i] ?? 0) } }}>
          {meshes(p)}
          <mesh geometry={front[i]} material={bakedMat} />
          <mesh geometry={signs[i]} material={mat} />
          <Shops booked={booked} part={i} />
          {i === partAt(S.tree.x) && <Falling />}
          {!lite && i === partAt(S.canopy.x) && <Blower />}
        </group>
      ))}
      <Copies shape={poleShape} at={poles} />
      <Copies shape={angelShape} at={angels} />
      <Copies shape={ribbonShape} at={ribbons} />
      <Copies shape={scooterShape} at={bikes} />
      {!lite && <Halos at={stars} />}
    </group>
  )
}

/** Stores to visit or rent, and the seats at the photo spots. */
export function ramhlunOffers(offer: Offer, x: number, z: number, names: Map<number, string>) {
  if (z > RN.z1 + 4 || seat.on) return
  RN_STORES.forEach((s, i) => {
    const n = FIRST + i
    if (Math.abs(s.x - x) > 9) return
    const f = before(s, STALL_HALF)
    offer(f.x, f.z, 3.6, `stall${n}`, names.get(n) ?? `Rent ${plotName(n).toLowerCase()}`, () => set({ modal: { k: 'stall', n } }), hill(s.x) + 3.2)
  })
  { const s = get(); if (s.noVehicles && s.floor.some((t) => t.id !== s.myId) && !s.floor.some((t) => t.id === s.myId) && floorFar(x, z) < 6) offer(FLOOR.x, FLOOR.z, FLOOR.w / 2 + 6, 'floor', 'Give coins to a dancer', () => set({ modal: { k: 'floor' } }), hill(FLOOR.x) + 2.4) }
  if (get().noVehicles) offer(PILE.x, PILE.z, PILE.reach, 'pile', 'Dig through the clothes', openPile, PILE_Y + 1.7)
  BENCHES.forEach((b, i) => { if (b.rn) offer(b.x, b.z, 2, `bench${i}`, b.x === S.moon.moon ? 'Sit on the moon' : 'Sit down', () => sitBench(i)) })
}
