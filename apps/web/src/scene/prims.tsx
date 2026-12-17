import type { ThreeElements } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

/** Blocking kit: every primitive shares one geometry and materials are cached by look. */
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cone: new THREE.ConeGeometry(0.5, 1, 10),
  ball: new THREE.SphereGeometry(0.5, 12, 8),
  plane: new THREE.PlaneGeometry(1, 1),
}
const mats = new Map<string, THREE.Material>()
export function mat(color: string, glow = 0): THREE.Material {
  const k = `${color}|${glow}`
  let m = mats.get(k)
  if (!m) {
    m = glow >= 1 ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow })
    mats.set(k, m)
  }
  return m
}

type V3 = [number, number, number]
export interface PrimProps extends Omit<ThreeElements['mesh'], 'scale' | 'args'> {
  /** Size in metres. */
  s: V3
  at?: V3
  c: string
  /** 0 is lit by the scene, 1 ignores light entirely. */
  glow?: number
}
const prim = (geo: keyof typeof GEO) =>
  function Prim({ s, at, c, glow, ...rest }: PrimProps) {
    return <mesh geometry={GEO[geo]} material={mat(c, glow)} scale={s} position={at} {...rest} />
  }
export const Box = prim('box')
export const Cyl = prim('cyl')
export const Cone = prim('cone')
export const Ball = prim('ball')

export interface Placed { at: V3; s: V3; ry?: number; c?: string }
/** Many copies of one primitive in a single draw call. */
export function Many({ kind, items, c, glow = 0 }: { kind: keyof typeof GEO; items: Placed[]; c: string; glow?: number }) {
  const mesh = useMemo(() => {
    const tinted = items.some((i) => i.c)
    const m = new THREE.InstancedMesh(GEO[kind], tinted ? mat('#ffffff', glow) : mat(c, glow), items.length)
    const o = new THREE.Object3D()
    const col = new THREE.Color()
    items.forEach((it, i) => {
      o.position.set(...it.at)
      o.scale.set(...it.s)
      o.rotation.set(0, it.ry ?? 0, 0)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      if (tinted) m.setColorAt(i, col.set(it.c ?? c))
    })
    m.computeBoundingSphere()
    return m
  }, [kind, items, c, glow])
  useEffect(() => () => void mesh.dispose(), [mesh])
  return <primitive object={mesh} />
}

export const FONT = '"Rubik Variable", Rubik, system-ui, sans-serif'
export function makeCanvas(w: number, h: number, read = false) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d', read ? { willReadFrequently: true } : undefined)!
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return { canvas, g, tex }
}
/** Word-wrap for the current font. */
export function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (line && g.measureText(next).width > max) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}
/** Biggest font that fits the text into w x h, drawn centred on x, y. */
export function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, start: number, weight = 800) {
  let size = start
  let lines: string[] = []
  for (; size > 10; size -= 2) {
    g.font = `${weight} ${size}px ${FONT}`
    lines = wrap(g, text, w)
    if (lines.length * size * 1.15 <= h && lines.every((l) => g.measureText(l).width <= w)) break
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * 1.15))
}

export function Sign({ text, w, h, bg = '#0f1d2b', fg = '#ffb84d', at, ry = 0, sub }: { text: string; sub?: string; w: number; h: number; bg?: string; fg?: string; at: V3; ry?: number }) {
  const tex = useMemo(() => {
    const px = 512
    const ph = Math.round((px * h) / w)
    const { g, tex } = makeCanvas(px, ph)
    g.fillStyle = bg
    g.fillRect(0, 0, px, ph)
    g.fillStyle = fg
    fitText(g, text, px / 2, sub ? ph * 0.38 : ph / 2, px * 0.9, ph * (sub ? 0.6 : 0.86), ph * 0.7)
    if (sub) {
      g.fillStyle = '#eef4f7'
      fitText(g, sub, px / 2, ph * 0.82, px * 0.9, ph * 0.26, ph * 0.2, 600)
    }
    return tex
  }, [text, sub, w, h, bg, fg])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh geometry={GEO.plane} position={at} rotation-y={ry} scale={[w, h, 1]}>
      <meshBasicMaterial map={tex} />
    </mesh>
  )
}
