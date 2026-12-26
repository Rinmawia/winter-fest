import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { sky } from '../lib/sky.ts'
import { wild } from '../lib/wild.ts'
import { useLook } from './Areas.tsx'
import { FAR_AWAY, TO_SCREEN, noiseTex } from './Sky.tsx'

/**
 * A panorama of Aizawl all around the fest: ridge after ridge of houses stacked down steep slopes,
 * churches on the crests, and in the morning a sea of cloud in the valleys between, which people here call
 * romei. Two pictures of the same hills are painted once: the hills by day, and only the lights: windows,
 * the roads that zigzag down and the Christmas stars outside homes. The graphics card mixes them by the time
 * of day, see lib/sky.ts. The band sits on the horizon and never gets closer.
 */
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

/** The crests from far to near: the far hills, the city and the near hillside. */
const far = ridge(HORIZON - 38, 26, 7)
const city = ridge(HORIZON - 64, 46, 31)
const near = ridge(HORIZON + 6, 34, 77)

const canvas = () => {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  return [c, c.getContext('2d')!] as const
}
const fill = (g: CanvasRenderingContext2D, top: (x: number) => number, color: string) => {
  g.fillStyle = color
  g.beginPath()
  g.moveTo(0, H)
  for (let x = 0; x <= W; x += 4) g.lineTo(x, top(x))
  g.lineTo(W, H)
  g.fill()
}
/** Blocks and churches on the city's crest, the same in both pictures. */
const crest = (() => {
  const r = rng(1987)
  return {
    blocks: Array.from({ length: 140 }, () => { const x = r() * W; const w = 6 + r() * 16; return { x, w, h: 6 + r() * 20, t: city(x + w / 2), c: r() } }),
    churches: Array.from({ length: 9 }, (_, i) => { const x = (i + r() * 0.6) * (W / 9); return { x, t: city(x) } }),
  }
})()
function outline(g: CanvasRenderingContext2D, block: (c: number) => string, church: string) {
  for (const b of crest.blocks) { g.fillStyle = block(b.c); g.fillRect(b.x, b.t - b.h + 4, b.w, b.h) }
  for (const { x, t } of crest.churches) {
    g.fillStyle = church
    g.fillRect(x - 5, t - 14, 10, 18)
    g.beginPath(); g.moveTo(x - 6, t - 14); g.lineTo(x, t - 30); g.lineTo(x + 6, t - 14); g.fill()
  }
}

/** Only what shines, on black. */
function paintLights(): HTMLCanvasElement {
  const [c, g] = canvas()
  const r = rng(1988)
  g.fillStyle = '#000'
  g.fillRect(0, 0, W, H)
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

  town(far, 60, 2200, 1, 0.45, 4)
  // Every nearer hill covers what is behind it
  fill(g, city, '#000')
  g.save()
  g.globalCompositeOperation = 'lighter'
  for (let x = 0; x < W; x += 6) glow(x, city(x) + 22, 34, 'rgba(255,170,90,A)', 0.05)
  g.restore()
  outline(g, () => '#000', '#000')
  for (const { x, w, h, t } of crest.blocks) {
    for (let wy = t - h + 6; wy < t + 2; wy += 3) for (let wx = x + 1; wx < x + w - 1; wx += 3) if (r() < 0.45) { g.fillStyle = WARM[Math.floor(r() * WARM.length)]; g.globalAlpha = 0.5 + r() * 0.5; g.fillRect(wx, wy, 1.4, 1.4) }
    g.globalAlpha = 1
  }
  // A lit cross on every steeple
  for (const { x, t } of crest.churches) {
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
  // The near hillside, its houses a little bigger
  fill(g, near, '#000')
  town(near, 140, 4200, 2, 0.85, 8)
  for (let i = 0; i < 26; i++) { const x = r() * W; star(x, near(x) + 8 + r() * 60, 2.4 + r() * 2.4, ['rgba(255,255,255,A)', 'rgba(255,90,110,A)', 'rgba(255,215,120,A)'][Math.floor(r() * 3)]) }
  return c
}

/** The hills in daylight, with nothing above them. */
function paintDay(): HTMLCanvasElement {
  const [c, g] = canvas()
  const r = rng(2026)
  const WALLS = ['#f1ece2', '#e4e6e6', '#f3dcc0', '#cfe0ea', '#f0c9bd', '#d8e6cf', '#f6efc9', '#c9d2dc']
  const ROOFS = ['#a8503c', '#7f8c94', '#4f7f9c', '#5e8a6c', '#b9b2a6', '#8c4a40']
  /** Trees in soft patches of green. */
  const woods = (top: (x: number) => number, depth: number, count: number, size: number, greens: string[]) => {
    for (let i = 0; i < count; i++) {
      const x = r() * W
      g.globalAlpha = 0.35 + r() * 0.4
      g.fillStyle = greens[Math.floor(r() * greens.length)]
      g.beginPath()
      g.ellipse(x, top(x) + size * 0.6 + r() * depth, size * (0.7 + r()), size * (0.4 + r() * 0.4), 0, 0, Math.PI * 2)
      g.fill()
    }
    g.globalAlpha = 1
  }
  /** Houses on their slope, each a bright wall under a roof. */
  const houses = (top: (x: number) => number, depth: number, count: number, size: number) => {
    const all = Array.from({ length: count }, () => { const x = r() * W; return { x, y: top(x) + 2 + Math.pow(r(), 1.5) * depth } }).sort((a, b) => a.y - b.y)
    for (const { x, y } of all) {
      const w = size * (0.8 + r() * 1.3), h = size * (0.7 + r() * 1.1)
      g.fillStyle = '#2f4a3a'
      g.fillRect(x - 0.5, y + h * 0.5, w + 1, h * 0.8)
      g.fillStyle = WALLS[Math.floor(r() * WALLS.length)]
      g.fillRect(x, y, w, h)
      g.fillStyle = ROOFS[Math.floor(r() * ROOFS.length)]
      g.fillRect(x - 0.4, y - size * 0.3, w + 0.8, size * 0.42)
      if (size > 2.5) { g.fillStyle = '#5b6b76'; g.fillRect(x + w * 0.2, y + h * 0.35, w * 0.18, h * 0.3); g.fillRect(x + w * 0.6, y + h * 0.35, w * 0.18, h * 0.3) }
    }
  }
  fill(g, far, '#4d7263')
  woods(far, 90, 900, 7, ['#456a5b', '#567c69', '#3f6354'])
  houses(far, 40, 500, 1.2)
  fill(g, city, '#476b4d')
  woods(city, 220, 2600, 8, ['#3a5e42', '#557a50', '#2f5239', '#658657'])
  outline(g, (k) => WALLS[Math.floor(k * WALLS.length)], '#f4f1ea')
  for (const { x, w, h, t } of crest.blocks) { g.fillStyle = '#6f7f8a'; for (let y = t - h + 6; y < t + 2; y += 3.2) g.fillRect(x + 1, y, w - 2, 1.1) }
  for (const { x, t } of crest.churches) { g.fillStyle = '#8a3a34'; g.beginPath(); g.moveTo(x - 6, t - 14); g.lineTo(x, t - 30); g.lineTo(x + 6, t - 14); g.fill(); g.fillStyle = '#f4f1ea'; g.fillRect(x - 0.6, t - 38, 1.4, 8); g.fillRect(x - 2.6, t - 35.5, 5.4, 1.4) }
  houses(city, 170, 5200, 2.6)
  fill(g, near, '#3b5f3f')
  woods(near, 160, 1800, 12, ['#2f5135', '#476e45', '#274830', '#587c4c'])
  houses(near, 120, 900, 4.6)
  return c
}

export function Skyline() {
  const mesh = useMemo(() => {
    const tex = (c: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(c)
      // Mixed as painted, like the sky behind it
      t.colorSpace = THREE.NoColorSpace
      t.wrapS = THREE.RepeatWrapping
      t.anisotropy = 4
      return t
    }
    // Where each crest runs, so that mist can lie in the valley behind it
    const lines = new Float32Array(W * 4)
    for (let x = 0; x < W; x++) lines.set([far(x), city(x), near(x), 0].map((y) => y / H), x * 4)
    const half = Uint16Array.from(lines, THREE.DataUtils.toHalfFloat)
    const crests = new THREE.DataTexture(half, W, 1, THREE.RGBAFormat, THREE.HalfFloatType)
    crests.wrapS = THREE.RepeatWrapping
    crests.minFilter = crests.magFilter = THREE.LinearFilter
    crests.needsUpdate = true
    const geo = new THREE.CylinderGeometry(1, 1, TOP - BOTTOM, 96, 1, true).translate(0, (TOP + BOTTOM) / 2, 0)
    const c = sky.color
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, toneMapped: false,
      uniforms: {
        tDay: { value: tex(paintDay()) }, tLights: { value: tex(paintLights()) }, tCrests: { value: crests }, tNoise: { value: noiseTex() },
        low: { value: c.low }, mid: { value: c.mid }, glow: { value: c.glow }, fog: { value: c.fog }, lit: { value: c.cloudLit }, sun: { value: sky.sun },
        day: { value: 0 }, dark: { value: 1 }, sunny: { value: 0 }, mist: { value: 0 }, valley: { value: 0 }, rain: { value: 0 }, alt: { value: 0 }, t: { value: 0 }, k: { value: 1 },
      },
      vertexShader: `varying vec2 at; varying vec3 way;\n${FAR_AWAY}void main() { at = uv; way = position; gl_Position = farAway(position); }`,
      fragmentShader: `
        varying vec2 at; varying vec3 way;
        uniform sampler2D tDay, tLights, tCrests, tNoise; uniform vec3 low, mid, glow, fog, lit, sun; uniform float day, dark, sunny, mist, valley, rain, alt, t, k;
        void main() {
          // Two turns of the same panorama make the band
          vec2 uv = vec2(at.x * 2., at.y);
          vec4 hill = texture2D(tDay, uv);
          if (hill.a < .01) discard;
          float y = 1. - at.y;
          vec3 crest = texture2D(tCrests, vec2(uv.x, .5)).rgb;
          float isNear = step(crest.b, y);
          // What stands on the city's crest reaches above it, but never above the far hills' haze
          float isCity = (1. - isNear) * max(step(crest.g, y), 1. - step(crest.r, y));
          float isFar = 1. - isNear - isCity;
          float near = dot(normalize(way.xz), normalize(sun.xz + 1e-5)) * .5 + .5;
          float dusk = smoothstep(-13., -3., alt) * (1. - smoothstep(6., 18., alt));

          // By day in full light, at dusk dark shapes, at night only just there
          vec3 c = hill.rgb / hill.a * mix(vec3(.10, .13, .2), mix(vec3(.62, .68, .76), vec3(1.02, 1., .94), sunny), day * day);
          // Hills turn into the color of the air with distance
          vec3 air = mix(mix(low, mid, .45), glow, near * near * near * dusk * .6);
          float haze = (isFar * .66 + isCity * .3 + isNear * .1) * (.55 + .45 * day) + rain * .3;
          c = mix(c, air, clamp(haze, 0., .92));

          // A sea of cloud in the valleys
          float n = texture2D(tNoise, vec2(uv.x * 3. + t * .0016, y * 2.2)).r * .6 + texture2D(tNoise, vec2(uv.x * 9. - t * .0011, y * 5.)).r * .4;
          float depth = isFar * (y - crest.r - .012) + isCity * (y - crest.g - .058) + isNear * (y - crest.b - .07);
          float sea = smoothstep(0., .045, depth + (n - .5) * .07 - (1. - valley) * .07) * smoothstep(0., .3, valley);
          c = mix(c, mix(mix(fog, vec3(1.), .35 * day), lit, .45 * day) * (.84 + .16 * n), sea * .94);

          c += texture2D(tLights, uv).rgb * .55 * dark * (1. - .8 * sea) * (1. - .6 * mist);
          c = mix(c, fog, max(mist * (.55 + .35 * isFar), smoothstep(${((HORIZON + 20) / H).toFixed(4)}, 1., y)));
          gl_FragColor = vec4(c, hill.a * k);
          ${TO_SCREEN}
        }`,
    })
    const o = new THREE.Mesh(geo, mat)
    o.frustumCulled = false
    o.renderOrder = -10
    return o
  }, [])
  useFrame(({ clock }) => {
    const u = mesh.material.uniforms
    for (const k of ['day', 'dark', 'sunny', 'mist', 'valley', 'rain', 'alt'] as const) u[k].value = sky[k]
    u.t.value = clock.elapsedTime
  })
  // On Sakawrhmuituai Tlang the wide land of Ranges.tsx takes its place
  useLook((eye) => { const k = 1 - wild(eye); mesh.visible = k > 0; mesh.material.uniforms.k.value = k })
  return <primitive object={mesh} />
}
