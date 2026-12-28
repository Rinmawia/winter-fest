import type { ThreeElements } from '@react-three/fiber'
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GFX } from '../lib/gfx.ts'
import { useStore } from '../lib/store.ts'
import { fit } from './texSize.ts'
import { STUFF_LOOK, creep, stuffOf } from './realShade.ts'

/** Blocking kit: every primitive shares one geometry and materials are cached by look. */
export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cone: new THREE.ConeGeometry(0.5, 1, 10),
  ball: new THREE.SphereGeometry(0.5, 12, 8),
  plane: new THREE.PlaneGeometry(1, 1),
}
/** The same shapes with far fewer corners, for the Low setting. `dot` stands in for balls of a hand's width or less. */
const LITE = {
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cone: new THREE.ConeGeometry(0.5, 1, 6),
  ball: new THREE.SphereGeometry(0.5, 7, 5),
  dot: new THREE.OctahedronGeometry(0.5),
  /** Up to half a metre. */
  lump: new THREE.IcosahedronGeometry(0.5),
  /** Branches, stems and thin poles: no ends, as nobody sees those. */
  twig: new THREE.CylinderGeometry(0.5, 0.5, 1, 4, 1, true),
}
/** A round bulb a few centimetres wide, at every setting: nobody can count its corners. */
const BULB = new THREE.SphereGeometry(0.5, 6, 4)
const SMALL = 0.22
/** Wider than this and six corners would show. */
const WIDE = 1.4
export const useLite = () => useStore((s) => GFX[s.quality].lite)
/** Rounder ones for Realistic, where shadows and reflections show every corner of an outline. */
const FINE = new Map<THREE.BufferGeometry, THREE.BufferGeometry>([
  [GEO.cyl, new THREE.CylinderGeometry(0.5, 0.5, 1, 28)], [GEO.cone, new THREE.ConeGeometry(0.5, 1, 26)], [GEO.ball, new THREE.SphereGeometry(0.5, 26, 18)],
])
/** Wide enough for its corners to show. */
const ROUND = 0.3
export const useFine = () => useStore((s) => GFX[s.quality].real)
/** The shape to draw for something this big. */
function shapeFor(geo: THREE.BufferGeometry, lite: boolean, width: number, long = false, fine = false): THREE.BufferGeometry {
  if (fine && width > ROUND) return FINE.get(geo) ?? geo
  if (geo === GEO.ball && width <= SMALL) return lite ? LITE.dot : BULB
  if (!lite || width > WIDE) return geo
  if (geo === GEO.ball && width <= 0.52) return LITE.lump
  if (geo === GEO.cyl && width <= SMALL && long) return LITE.twig
  return geo === GEO.ball ? LITE.ball : geo === GEO.cyl ? LITE.cyl : geo === GEO.cone ? LITE.cone : geo
}
const mats = new Map<string, THREE.Material>()
/**
 * `use` keeps single things, many copies and many tinted copies apart: each needs its own program, and one
 * material going back and forth between them has it looked up again for every draw.
 */
export function mat(color: string, glow = 0, use: 'one' | 'many' | 'tinted' = 'one'): THREE.Material {
  const k = `${color}|${glow}|${use}`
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
/** True inside a <Bake> whose primitives are already part of its merged mesh. */
export const Baked = createContext(false)
/** A primitive of any shape, which a <Bake> folds into its mesh like the built-in ones. */
export const primOf = (geometry: THREE.BufferGeometry) =>
  function Prim({ s, at, c, glow, ...rest }: PrimProps) {
    if (useContext(Baked)) return null
    return <mesh userData={{ c, glow: glow ?? 0 }} geometry={geometry} material={mat(c, glow)} scale={s} position={at} {...rest} />
  }
const prim = (geo: keyof typeof GEO) => primOf(GEO[geo])
export const Box = prim('box')
export const Cyl = prim('cyl')
export const Cone = prim('cone')
export const Ball = prim('ball')

/** For Realistic: moon and lamps leave a highlight on everything. */
const SHEEN = `
#ifdef REAL
{
  vec3 eye = normalize(vViewPosition), shine = vec3(0.);
  #if NUM_DIR_LIGHTS > 0
    shine += directionalLights[0].color * pow(max(dot(normal, normalize(directionalLights[0].direction + eye)), 0.), 40.) * .14;
  #endif
  #if NUM_POINT_LIGHTS > 0
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      vec3 to = pointLights[i].position + vViewPosition;
      float far = length(to);
      shine += pointLights[i].color * getDistanceAttenuation(far, pointLights[i].distance, pointLights[i].decay) * pow(max(dot(normal, normalize(to / far + eye)), 0.), 40.) * .14;
    }
  #endif
  reflectedLight.directDiffuse += min(shine, vec3(.3)) * (.25 + .75 * vColor.rgb) * (1. - vGlow);
}
#endif`
/** Color and glow travel with the vertices. */
const bakedLook = (s: THREE.WebGLProgramParametersWithUniforms) => {
  s.uniforms.creep = creep
  s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float glow;\nvarying float vGlow;\nvoid main() {\nvGlow = glow;')
  s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vGlow;\nuniform float creep;\nvoid main() {')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${STUFF_LOOK}`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vGlow;\nif (vGlow > .99) diffuseColor.rgb = vec3(0.);')
    // A soft edge of light, so round shapes read as round
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#ifndef LITE\nfloat rim = 1. - abs(dot(normalize(vViewPosition), normal));\nreflectedLight.indirectDiffuse += (vColor.rgb * .5 + .06) * rim * rim * rim * (1. - vGlow) * .7;\n#endif' + SHEEN)
}
/** One material for everything baked. */
export const bakedMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
bakedMat.onBeforeCompile = bakedLook
/** The same for figures whose parts move, see jointed.tsx. Every corner hangs on one joint, where three.js would mix four. */
export const jointMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
jointMat.onBeforeCompile = (s) => {
  bakedLook(s)
  s.vertexShader = s.vertexShader
    .replace('#include <skinbase_vertex>', 'mat4 joint = bindMatrixInverse * getBoneMatrix(skinIndex.x) * bindMatrix;')
    // Divided by the squared scale, so light falls right on a limb that is stretched one way
    .replace('#include <skinnormal_vertex>', 'mat3 turn = mat3(joint);\nobjectNormal = turn * (objectNormal / vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2])));')
    .replace('#include <skinning_vertex>', 'transformed = (joint * vec4(transformed, 1.)).xyz;')
}
/** The shadow of a jointed figure, whose corners hang on one joint each. */
export const jointDepth = new THREE.MeshDepthMaterial()
jointDepth.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader
    .replace('#include <skinbase_vertex>', 'mat4 joint = bindMatrixInverse * getBoneMatrix(skinIndex.x) * bindMatrix;')
    .replace('#include <skinning_vertex>', 'transformed = (joint * vec4(transformed, 1.)).xyz;')
}
/** Leaves the soft edge out of the baked materials, which cover most of the screen, or adds highlights to them. */
export function setLook(lite: boolean, real: boolean) {
  for (const m of blobs) m.visible = !real
  for (const m of [bakedMat, jointMat]) {
    if (!!m.defines?.LITE === lite && !!m.defines?.REAL === real) continue
    m.defines = { ...(lite && { LITE: 1 }), ...(real && { REAL: 1 }) }
    m.needsUpdate = true
  }
}

/** One primitive as a shape of its own, moved by `to`, with its color and glow in the corners. */
export function cast(o: THREE.Mesh, to: THREE.Matrix4, lite: boolean, fine = false): THREE.BufferGeometry {
  const e = to.elements
  const width = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[8], e[9], e[10]))
  const g = shapeFor(o.geometry as THREE.BufferGeometry, lite, width, Math.hypot(e[4], e[5], e[6]) > width * 2, fine).clone().applyMatrix4(to)
  const n = g.attributes.position.count
  const c = new THREE.Color(o.userData.c as string)
  // Four sixteen-bit numbers, as in clay.ts and wardrobe.ts: the baked materials have another program for three
  const col = new Uint16Array(n * 4)
  const rgb = [c.r, c.g, c.b, stuffOf(o.userData.c as string)].map((v) => Math.round(v * 65535))
  for (let i = 0; i < n; i++) col.set(rgb, i * 4)
  g.deleteAttribute('uv')
  // Merging needs all of them to be of one kind
  if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i))
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true))
  g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n).fill(o.userData.glow as number), 1))
  return g
}

/**
 * Merges every primitive inside into a single mesh, so a whole avatar limb or a row of stalls costs
 * one draw call. Things that move on their own go in a <Live> or a nested <Bake>. Change `k` when the
 * contents change.
 */
export function Bake({ k: name = '', children }: { k?: string; children: React.ReactNode }) {
  const lite = useLite()
  const fine = useFine()
  const k = lite ? `${name}~` : fine ? `${name}+` : name
  const root = useRef<THREE.Group>(null!)
  const [done, setDone] = useState<{ k: string; geo: THREE.BufferGeometry } | null>(null)
  const ready = done?.k === k
  useLayoutEffect(() => {
    if (ready) return
    root.current.updateWorldMatrix(true, true)
    const inv = root.current.matrixWorld.clone().invert()
    const parts: THREE.BufferGeometry[] = []
    const visit = (o: THREE.Object3D) => {
      if (o !== root.current && o.userData.live) return
      if (o instanceof THREE.Mesh && 'c' in o.userData) {
        const g = cast(o, o.matrixWorld.clone().premultiply(inv), lite, fine)
        parts.push(g)
      }
      o.children.forEach(visit)
    }
    visit(root.current)
    const geo = parts.length ? mergeGeometries(parts) : new THREE.BufferGeometry()
    parts.forEach((p) => p.dispose())
    setDone({ k, geo })
  }, [k, ready, lite, fine])
  useEffect(() => () => done?.geo.dispose(), [done])
  return (
    <group ref={root} userData={{ live: true }}>
      {ready && done.geo.attributes.position && <mesh geometry={done.geo} material={bakedMat} />}
      <Baked.Provider value={ready}>{children}</Baked.Provider>
    </group>
  )
}
export function Live({ children }: { children: React.ReactNode }) {
  return <group userData={{ live: true }}><Baked.Provider value={false}>{children}</Baked.Provider></group>
}

/** `rx` tilts about x before `ry` turns it, so a stick can lean out from a trunk. */
export interface Placed { at: V3; s: V3; ry?: number; rx?: number; c?: string }
/** Many copies of one primitive in a single draw call. On Low only every `thin`th one is drawn. `few` uses the simple shapes at every setting, for small things there are thousands of. */
export function Many({ kind, items: all, c, glow = 0, thin = 1, few = false }: { kind: keyof typeof GEO; items: Placed[]; c: string; glow?: number; thin?: number; few?: boolean }) {
  const lite = useLite()
  const fine = useFine()
  const mesh = useMemo(() => {
    const items = lite && thin > 1 ? all.filter((_, i) => i % thin === 0) : all
    const width = items.reduce((w, i) => Math.max(w, i.s[0], i.s[2], kind === 'ball' ? i.s[1] : 0), 0)
    const tinted = items.some((i) => i.c)
    const m = new THREE.InstancedMesh(shapeFor(GEO[kind], lite || few, kind === 'ball' ? width : Math.min(width, WIDE), items.every((i) => i.s[1] > i.s[0] * 2), fine && !few && items.length < 400), tinted ? mat('#ffffff', glow, 'tinted') : mat(c, glow, 'many'), items.length)
    const o = new THREE.Object3D()
    const col = new THREE.Color()
    items.forEach((it, i) => {
      o.position.set(...it.at)
      o.scale.set(...it.s)
      o.rotation.set(it.rx ?? 0, it.ry ?? 0, 0, 'YXZ')
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      if (tinted) m.setColorAt(i, col.set(it.c ?? c))
    })
    m.computeBoundingSphere()
    return m
  }, [kind, all, c, glow, lite, thin, few, fine])
  useEffect(() => () => void mesh.dispose(), [mesh])
  return <primitive object={mesh} />
}

/** A straight bar from one point to another, so thick. */
export type Bar = [V3, V3, number]
export function Bars({ items, c }: { items: Bar[]; c: string }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(GEO.box, mat(c, 0, 'many'), items.length)
    const o = new THREE.Object3D()
    const to = new THREE.Vector3()
    items.forEach(([a, b, t], i) => {
      o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
      o.lookAt(to.set(...b))
      o.scale.set(t, t, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.computeBoundingSphere()
    return m
  }, [items, c])
  useEffect(() => () => void mesh.dispose(), [mesh])
  return <primitive object={mesh} />
}

const pictures = new Map<string, THREE.Texture>()
/** A picture with a clear background, such as a logo. `halo` is a soft glow behind it. */
export function Picture({ url, w, h, at, ry = 0, halo }: { url: string; w: number; h: number; at: V3; ry?: number; halo?: string }) {
  const [tex, setTex] = useState(pictures.get(url) ?? null)
  useEffect(() => {
    if (tex) return
    let live = true
    const img = new Image()
    img.onload = () => {
      if (!live) return
      const ph = Math.round((1024 * h) / w)
      const { g, tex: t } = makeCanvas(1024, ph)
      g.drawImage(img, 0, 0, 1024, ph)
      t.anisotropy = 4
      pictures.set(url, t)
      setTex(t)
    }
    img.src = url
    return () => { live = false }
  }, [url, tex, w, h])
  return (
    <group position={at} rotation-y={ry}>
      {halo && <sprite scale={[w * 1.7, h * 1.6, 1]} position-z={-0.4} raycast={() => null}><spriteMaterial map={glowDot} color={halo} transparent opacity={0.5} depthWrite={false} fog={false} /></sprite>}
      {tex && <mesh geometry={GEO.plane} scale={[w, h, 1]}><meshBasicMaterial map={tex} transparent depthWrite={false} side={halo ? THREE.DoubleSide : THREE.FrontSide} forceSinglePass /></mesh>}
    </group>
  )
}

export const FONT = '"Inter Variable", Inter, system-ui, sans-serif'
/** `full` keeps its size at every graphics level: for reading pixels back, and for names and photos seen up close. */
export function makeCanvas(w: number, h: number, read = false, full = read) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d', read ? { willReadFrequently: true } : undefined)!
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  // The little ones weigh nothing
  if (!full && w > 256) fit({ canvas, g, tex, w, h })
  return { canvas, g, tex }
}
/** The soft spot under everybody's feet. */
export const shadowTex = (() => {
  const { g, tex } = makeCanvas(64, 64)
  const r = g.createRadialGradient(32, 32, 4, 32, 32, 31)
  r.addColorStop(0, 'rgba(0,0,0,.6)')
  r.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return tex
})()
/** Everything that draws such a spot. Realistic has real shadows instead. */
export const blobs = new Set<THREE.Material>()
export const blobMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
blobs.add(blobMat)
export const glowDot = (() => {
  const { g, tex } = makeCanvas(64, 64)
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.4, 'rgba(255,255,255,.35)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return tex
})()
/** Whole characters, so an emoji made of several parts is never cut in half. */
const chars = (word: string) => (typeof Intl.Segmenter === 'function' ? Array.from(new Intl.Segmenter().segment(word), (s) => s.segment) : [...word])
/** A word too long for one line, cut into pieces that each fit. */
function pieces(g: CanvasRenderingContext2D, word: string, max: number): string[] {
  if (g.measureText(word).width <= max) return [word]
  const out: string[] = []
  let part = ''
  for (const c of chars(word)) {
    if (part && g.measureText(part + c).width > max) {
      out.push(part)
      part = c
    } else part += c
  }
  return [...out, part]
}
/** Word-wrap for the current font. `split` also breaks words longer than a line, like "hahahahaha…"; without it they run past `max`. */
export function wrap(g: CanvasRenderingContext2D, text: string, max: number, split = false): string[] {
  const lines: string[] = []
  let line = ''
  const words = text.split(' ')
  for (const word of split ? words.flatMap((w) => pieces(g, w, max)) : words) {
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

const signs = new Map<string, THREE.Texture>()
export function Sign({ text, w, h, bg = '#0f1d2b', fg = '#ffb84d', at, ry = 0, sub, ink = '#eef4f7' }: { text: string; sub?: string; /** The color of the small line. */ ink?: string; w: number; h: number; bg?: string; fg?: string; at: V3; ry?: number }) {
  // Ten stalls carry the same sign, so they share one picture
  const tex = useMemo(() => {
    const key = [text, sub, w, h, bg, fg, ink].join('|')
    const old = signs.get(key)
    if (old) return old
    const px = 512
    const ph = Math.round((px * h) / w)
    const { g, tex } = makeCanvas(px, ph)
    g.fillStyle = bg
    g.fillRect(0, 0, px, ph)
    g.fillStyle = fg
    fitText(g, text, px / 2, sub ? ph * 0.38 : ph / 2, px * 0.9, ph * (sub ? 0.6 : 0.86), ph * 0.7)
    if (sub) {
      g.fillStyle = ink
      fitText(g, sub, px / 2, ph * 0.82, px * 0.9, ph * 0.26, ph * 0.2, 600)
    }
    signs.set(key, tex)
    return tex
  }, [text, sub, w, h, bg, fg, ink])
  return (
    <mesh geometry={GEO.plane} position={at} rotation-y={ry} scale={[w, h, 1]}>
      <meshBasicMaterial map={tex} />
    </mesh>
  )
}
