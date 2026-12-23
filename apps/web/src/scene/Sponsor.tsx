import { BANNER_TALL, BANNER_WIDE, type Banner, SPONSOR_CONTACT, SPONSOR_FREE, SPONSOR_STANDS, SPONSOR_WALLS, STAND_W, type Sponsor, hill, sponsorLogo } from '@winter-fest/shared'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { useBiz } from '../lib/biz.ts'
import { loadLogo } from './BizScene.tsx'
import { Bake, Ball, Box, Cyl, FONT, GEO, fitText, makeCanvas } from './prims.tsx'

const high = (b: Banner) => (b.tall ? b.w / BANNER_TALL : b.w * (1 / BANNER_WIDE))
/** How far a board's face stands off its middle. */
const FACE = 0.05
const stands: Banner[] = SPONSOR_STANDS.map((s) => {
  const w = s.tall ? STAND_W.tall : STAND_W.wide
  return { ...s, w, y: hill(s.x) + (s.tall ? 2.35 : 2.15) }
})
const FACES: Banner[] = [
  ...SPONSOR_WALLS,
  ...stands.flatMap((b) => [b.ry, b.ry + Math.PI].map((ry) => ({ ...b, ry, x: b.x + Math.sin(ry) * FACE, z: b.z + Math.cos(ry) * FACE }))),
]
/** Every face of one shape in a single mesh, so all the banners together cost two draw calls. */
function merged(tall: boolean) {
  const o = new THREE.Object3D()
  return mergeGeometries(FACES.filter((b) => !!b.tall === tall).map((b) => {
    o.position.set(b.x, b.y, b.z)
    o.rotation.y = b.ry
    o.scale.set(b.w, high(b), 1)
    o.updateMatrix()
    return GEO.plane.clone().applyMatrix4(o.matrix)
  }))
}

const GOLD = '#ffd166'
/** The Instagram camera and the fest's name there, centred on x, y. */
function contact(g: CanvasRenderingContext2D, x: number, y: number, size: number) {
  g.font = `700 ${size}px ${FONT}`
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  const gap = size * 0.3
  const left = x - (size + gap + g.measureText(SPONSOR_CONTACT).width) / 2
  g.fillText(SPONSOR_CONTACT, left + size + gap, y)
  const mid = left + size / 2
  const t = size * 0.1
  g.strokeStyle = g.fillStyle
  g.lineWidth = t
  g.beginPath()
  g.roundRect(left + t / 2, y - size / 2 + t / 2, size - t, size - t, size * 0.26)
  g.stroke()
  g.beginPath()
  g.arc(mid, y, size * 0.21, 0, Math.PI * 2)
  g.stroke()
  g.beginPath()
  g.arc(mid + size * 0.24, y - size * 0.24, size * 0.065, 0, Math.PI * 2)
  g.fill()
}
function paint(g: CanvasRenderingContext2D, W: number, H: number, s: Sponsor | null, logo: HTMLImageElement | null) {
  const tall = H > W
  const bg = !s ? '#0f372e' : s.dark ? '#10141f' : '#ffffff'
  const ink = s && !s.dark ? '#1d2230' : '#ffffff'
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  g.strokeStyle = GOLD
  g.lineWidth = 10
  g.strokeRect(5, 5, W - 10, H - 10)
  const x = W / 2
  if (!s) {
    g.fillStyle = '#fff6bd'
    fitText(g, SPONSOR_FREE, x, tall ? H * 0.38 : H * 0.36, W * 0.88, tall ? H * 0.5 : H * 0.44, tall ? 130 : 150, 900)
    g.fillStyle = '#ffffff'
    fitText(g, 'Your logo here', x, tall ? H * 0.74 : H * 0.68, W * 0.88, tall ? 120 : 64, tall ? 60 : 56, 700)
    contact(g, x, tall ? H * 0.85 : H * 0.85, tall ? 52 : 60)
    return
  }
  g.fillStyle = ink
  fitText(g, 'Sponsored by', x, tall ? H * 0.11 : H * 0.15, W * 0.86, tall ? 90 : 64, tall ? 68 : 54, 700)
  // Everything under the words is the sponsor's
  const top = tall ? H * 0.19 : H * 0.27
  const w = W * 0.86
  const h = H - top - (tall ? H * 0.08 : H * 0.09)
  if (logo) {
    const k = Math.min(w / logo.width, h / logo.height)
    const lh = logo.height * k
    // A wide logo would leave most of a tall banner empty, so it comes back up to three times
    const n = Math.max(1, Math.min(3, Math.floor(h / (lh * 1.5))))
    g.imageSmoothingQuality = 'high'
    for (let i = 0; i < n; i++) g.drawImage(logo, x - (logo.width * k) / 2, top + (h * (i + 0.5)) / n - lh / 2, logo.width * k, lh)
  } else fitText(g, s.name, x, top + h / 2, w, h, tall ? 150 : 190, 900)
}

function Faces({ tall }: { tall: boolean }) {
  const s = useBiz((b) => b.sponsor)
  const W = tall ? 512 : 1024
  const H = Math.round(tall ? W / BANNER_TALL : W / BANNER_WIDE)
  const geo = useMemo(() => merged(tall), [tall])
  const cv = useMemo(() => { const c = makeCanvas(W, H); c.tex.anisotropy = 4; return c }, [W, H])
  useEffect(() => {
    let live = true
    const draw = (logo: HTMLImageElement | null) => {
      if (!live) return
      paint(cv.g, W, H, s, logo)
      cv.tex.needsUpdate = true
    }
    const url = sponsorLogo(s)
    draw(null)
    if (url) void loadLogo(url).then(draw)
    return () => { live = false }
  }, [cv, s, W, H])
  useEffect(() => () => { cv.tex.dispose(); geo.dispose() }, [cv, geo])
  return <mesh geometry={geo}>{/* A little under full white, so a white board does not outshine the stage */}<meshBasicMaterial map={cv.tex} color="#e4e4e4" toneMapped={false} /></mesh>
}

/** The main sponsor's banners, all from the same two pictures. Where they hang is in shared/sponsor.ts. */
export function SponsorBanners() {
  return (
    <>
      <Faces tall={false} />
      <Faces tall />
      <Bake k="sponsor">
        {SPONSOR_WALLS.map((b, i) => (
          <group key={i} position={[b.x, b.y, b.z]} rotation-y={b.ry}>
            <Box s={[b.w + 0.14, high(b) + 0.14, 0.05]} at={[0, 0, -0.035]} c="#2b2f36" />
          </group>
        ))}
        {stands.map((b, i) => {
          const h = high(b)
          const foot = b.y - hill(b.x)
          return (
            <group key={`s${i}`} position={[b.x, b.y, b.z]} rotation-y={b.ry}>
              <Box s={[b.w + 0.12, h + 0.12, FACE * 2 - 0.02]} c="#2b2f36" />
              {[-1, 1].map((k) => (
                <group key={k}>
                  <Cyl s={[0.1, foot + h / 2 + 0.1, 0.1]} at={[k * (b.w / 2 + 0.08), (h / 2 + 0.1 - foot) / 2, 0]} c="#2b2f36" />
                  <Ball s={[0.18, 0.18, 0.18]} at={[k * (b.w / 2 + 0.08), h / 2 + 0.18, 0]} c="#ffe2a6" glow={1} />
                </group>
              ))}
            </group>
          )
        })}
      </Bake>
    </>
  )
}
