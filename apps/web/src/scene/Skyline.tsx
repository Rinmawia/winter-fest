import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

/**
 * A night panorama of Aizawl all around the fest: ridge after ridge of houses stacked down steep
 * slopes, their lights running along the roads that zigzag down, churches on the crests, Christmas
 * stars hung outside homes, and mist in the valleys between. Painted once onto a band that travels
 * with the camera, so it always sits on the horizon and never gets closer.
 */
const R = 240
/** The band covers from a little below the horizon to about twenty degrees above it. */
const BOTTOM = -0.1
const TOP = 0.36
const W = 2048
const H = 640
const HORIZON = Math.round(H * (TOP / (TOP - BOTTOM)))

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** A ridge line that wraps around seamlessly: a sum of sines whose periods divide the width. */
function ridge(base: number, amp: number, seed: number) {
  const r = rng(seed)
  const waves = [1, 2, 3, 5, 8, 13, 21].map((k) => ({ k, a: amp / Math.sqrt(k) * (0.5 + r()), p: r() * Math.PI * 2 }))
  return (x: number) => base - waves.reduce((y, w) => y + Math.sin((x / W) * Math.PI * 2 * w.k + w.p) * w.a, 0) - amp * 0.3
}

function paint(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = W * 2
  c.height = H
  const g = c.getContext('2d')!
  const r = rng(1987)
  // Sky: clear at the top, warming towards the horizon where the city lights the haze
  const sky = g.createLinearGradient(0, 0, 0, HORIZON)
  sky.addColorStop(0, 'rgba(8,26,28,0)')
  sky.addColorStop(0.45, 'rgba(14,26,48,.55)')
  sky.addColorStop(0.85, 'rgba(58,44,78,.85)')
  sky.addColorStop(1, 'rgba(96,64,72,.95)')
  g.fillStyle = sky
  g.fillRect(0, 0, W, HORIZON)
  for (let i = 0; i < 260; i++) {
    const y = r() * HORIZON * 0.6
    g.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.5 * (1 - y / HORIZON)})`
    g.fillRect(r() * W, y, r() < 0.1 ? 2 : 1, r() < 0.1 ? 2 : 1)
  }
  const fill = (top: (x: number) => number, color: string) => {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0, H)
    for (let x = 0; x <= W; x += 4) g.lineTo(x, top(x))
    g.lineTo(W, H)
    g.fill()
  }
  const mist = (y: number, h: number, a: number) => {
    const m = g.createLinearGradient(0, y - h, 0, y + h)
    m.addColorStop(0, 'rgba(120,110,150,0)')
    m.addColorStop(0.5, `rgba(150,130,160,${a})`)
    m.addColorStop(1, 'rgba(120,110,150,0)')
    g.fillStyle = m
    g.fillRect(0, y - h, W, h * 2)
  }
  const WARM = ['#ffd58a', '#ffe7b8', '#ffc46b', '#fff3da', '#ffb35c', '#f7f1ff']
  /** Houses down a slope: dots that crowd near the crest and along the roads. */
  const town = (top: (x: number) => number, depth: number, count: number, size: number, dim: number, roads: number) => {
    const rd = Array.from({ length: roads }, () => ({ x: r() * W, k: 0.8 + r() * 1.6, w: 30 + r() * 70 }))
    for (let i = 0; i < count; i++) {
      const x = r() * W
      const t = top(x)
      // Closer to the crest is more crowded
      const d = Math.pow(r(), 1.7) * depth
      let y = t + 3 + d
      // Pull some lights onto the switchback roads
      if (r() < 0.35) {
        const road = rd[Math.floor(r() * rd.length)]
        const dd = r() * depth
        const rx = road.x + Math.sin(dd * 0.08 * road.k) * road.w
        const xx = ((rx % W) + W) % W
        y = top(xx) + 3 + dd
        g.globalAlpha = (0.55 + r() * 0.45) * dim
        g.fillStyle = r() < 0.5 ? '#ffb24a' : '#ffe0a0'
        g.fillRect(xx, y, size, size)
        continue
      }
      if (y > H) continue
      g.globalAlpha = (0.35 + r() * 0.65) * dim * (1 - (d / depth) * 0.45)
      g.fillStyle = r() < 0.04 ? ['#ff5d6c', '#6fd0ff', '#7cffb0', '#ff9be0'][Math.floor(r() * 4)] : WARM[Math.floor(r() * WARM.length)]
      const wide = r() < 0.3 ? size * 2 : size
      g.fillRect(x, y, wide, size)
    }
    g.globalAlpha = 1
  }
  const glow = (x: number, y: number, rad: number, color: string, a: number) => {
    const k = g.createRadialGradient(x, y, 0, x, y, rad)
    k.addColorStop(0, color.replace('A', String(a)))
    k.addColorStop(1, color.replace('A', '0'))
    g.fillStyle = k
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }
  const star = (x: number, y: number, s: number, color: string) => {
    g.save()
    g.globalCompositeOperation = 'lighter'
    glow(x, y, s * 3.2, color, 0.5)
    g.fillStyle = '#fff'
    g.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2
      const k = i % 2 ? s * 0.42 : s
      g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k)
    }
    g.fill()
    g.restore()
  }

  // Far ridges, faint, with only a scatter of lights
  const far = ridge(HORIZON - 38, 26, 7)
  fill(far, '#121a36')
  town(far, 60, 2200, 1, 0.45, 4)
  mist(HORIZON - 10, 22, 0.28)
  // The city ridge: the crest crowded with lights, buildings and churches along it
  const city = ridge(HORIZON - 64, 46, 31)
  fill(city, '#0b1124')
  g.save()
  g.globalCompositeOperation = 'lighter'
  for (let x = 0; x < W; x += 6) glow(x, city(x) + 22, 34, 'rgba(255,170,90,A)', 0.05)
  g.restore()
  // Blocks on the crest, with windows
  for (let i = 0; i < 140; i++) {
    const x = r() * W
    const w = 6 + r() * 16
    const h = 6 + r() * 20
    const t = city(x + w / 2)
    g.fillStyle = '#0a0f1f'
    g.fillRect(x, t - h + 4, w, h)
    for (let wy = t - h + 6; wy < t + 2; wy += 3) for (let wx = x + 1; wx < x + w - 1; wx += 3) if (r() < 0.45) { g.fillStyle = WARM[Math.floor(r() * WARM.length)]; g.globalAlpha = 0.5 + r() * 0.5; g.fillRect(wx, wy, 1.4, 1.4) }
    g.globalAlpha = 1
  }
  // Churches: a steeple on the skyline with a lit cross
  for (let i = 0; i < 9; i++) {
    const x = (i + r() * 0.6) * (W / 9)
    const t = city(x)
    g.fillStyle = '#0a0f1f'
    g.fillRect(x - 5, t - 14, 10, 18)
    g.beginPath(); g.moveTo(x - 6, t - 14); g.lineTo(x, t - 30); g.lineTo(x + 6, t - 14); g.fill()
    g.fillStyle = '#fff6d8'
    g.fillRect(x - 0.6, t - 38, 1.4, 8); g.fillRect(x - 2.6, t - 35.5, 5.4, 1.4)
    g.save(); g.globalCompositeOperation = 'lighter'; glow(x, t - 34, 10, 'rgba(255,240,200,A)', 0.35); g.restore()
    for (let k = 0; k < 4; k++) { g.fillStyle = '#ffdca0'; g.fillRect(x - 3 + k * 2, t - 8, 1, 3) }
  }
  town(city, 190, 16000, 1.4, 1, 14)
  // Christmas stars outside homes, a Mizo December
  for (let i = 0; i < 70; i++) {
    const x = r() * W
    const y = city(x) + 6 + Math.pow(r(), 1.5) * 120
    star(x, y, 1.6 + r() * 2.2, ['rgba(255,255,255,A)', 'rgba(255,90,110,A)', 'rgba(110,200,255,A)', 'rgba(255,215,120,A)'][Math.floor(r() * 4)])
  }
  // A road of sodium lamps along the crest
  g.fillStyle = '#ffb54d'
  for (let x = 0; x < W; x += 5 + r() * 4) { g.globalAlpha = 0.7; g.fillRect(x, city(x) + 2, 1.4, 1.4) }
  g.globalAlpha = 1
  mist(HORIZON + 12, 26, 0.22)
  // The near hillside, darker, its houses a little bigger
  const near = ridge(HORIZON + 6, 34, 77)
  fill(near, '#081120')
  town(near, 140, 4200, 2, 0.85, 8)
  for (let i = 0; i < 26; i++) { const x = r() * W; star(x, near(x) + 8 + r() * 60, 2.4 + r() * 2.4, ['rgba(255,255,255,A)', 'rgba(255,90,110,A)', 'rgba(255,215,120,A)'][Math.floor(r() * 3)]) }
  // Into the fog at the very bottom, so the band meets the ground
  const base = g.createLinearGradient(0, HORIZON + 30, 0, H)
  base.addColorStop(0, 'rgba(8,26,28,0)')
  base.addColorStop(1, 'rgba(8,26,28,1)')
  g.fillStyle = base
  g.fillRect(0, HORIZON + 30, W, H - HORIZON - 30)
  // Two turns of the same panorama make the band
  g.drawImage(c, 0, 0, W, H, W, 0, W, H)
  return c
}

export function Skyline() {
  const band = useRef<THREE.Mesh>(null!)
  const { geo, mat } = useMemo(() => {
    const tex = new THREE.CanvasTexture(paint())
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = THREE.RepeatWrapping
    tex.anisotropy = 4
    const h = (TOP - BOTTOM) * R
    const geo = new THREE.CylinderGeometry(R, R, h, 96, 1, true)
    geo.translate(0, (TOP + BOTTOM) * R / 2, 0)
    // Dimmed and a little hazy, so the hills and city lights stay a backdrop and do not pull the eye from the fest
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#6f7686', opacity: 0.72, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, toneMapped: false })
    return { geo, mat }
  }, [])
  useFrame(({ camera }) => band.current.position.set(camera.position.x, camera.position.y, camera.position.z), -1)
  return <mesh ref={band} geometry={geo} material={mat} renderOrder={-10} frustumCulled={false} />
}
