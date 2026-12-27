import { useFrame } from '@react-three/fiber'
import { PROJECTOR, type Speaker, plantedKind, soundOf } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { reach } from '../lib/farSight.ts'
import { speakerAt, useSpeakers } from '../lib/speakers.ts'
import { picture, stills } from './MainScreen.tsx'
import { Label } from './Players.tsx'
import { Bake, FONT, makeCanvas } from './prims.tsx'
import { failed, hangVideo, keyOf, screenOf, shown, stepProjector } from './projectorPlayer.ts'
import { ProjectorBody } from './SpeakerBody.tsx'

const FAR = 80
const READ = 22
const { w: W, h: H } = PROJECTOR
/** Where the light leaves the projector, from its feet. */
const LENS = 0.26
const plane = new THREE.PlaneGeometry(W, H)
const VERT = 'varying vec2 at; void main(){ at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'
/** Lets part of the world through and adds light: `rgb` is added, and alpha is how much of what is behind goes away. */
const light = { transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const

/**
 * The picture. With the video on it takes the world away instead of painting over it, so the video behind the canvas
 * shows through, a little see-through and fading out at its edges. Without one it paints a still.
 */
const screenMat = (map: THREE.Texture) => new THREE.ShaderMaterial({
  ...light, uniforms: { map: { value: map }, video: { value: false }, size: { value: 1 }, t: { value: 0 } }, vertexShader: VERT,
  fragmentShader: `uniform sampler2D map; uniform bool video; uniform float t, size; varying vec2 at;
    void main() {
      vec2 e = min(at, 1. - at) * vec2(${W.toFixed(2)}, ${H.toFixed(2)}) * size;
      float edge = min(e.x, e.y), k = smoothstep(0., .22, edge) * (.9 + .02 * sin(t * 31.));
      float lines = .5 + .5 * sin(at.y * size * 560.), sweep = smoothstep(.06, 0., abs(fract(at.y + t * .07) - .5));
      vec3 glow = vec3(.3, .85, 1.) * k * (.035 * lines + .05 * sweep);
      gl_FragColor = vec4(glow + (video ? vec3(0.) : texture2D(map, at).rgb * k * .88), k);
    }`,
})
/** The light on its way from the lens to the picture's corners. */
const beamMat = new THREE.ShaderMaterial({
  ...light, blendDstAlpha: THREE.OneFactor, uniforms: {}, vertexShader: VERT,
  fragmentShader: 'varying vec2 at; void main() { gl_FragColor = vec4(vec3(.35, .85, 1.) * .16 * at.x * at.x, 0.); }',
})
function beam() {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3))
  // How close to the lens each corner is
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), 2))
  return g
}
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]]

/** What hangs there while there is no video: the video's own picture, or a few words. */
function useCard(p: Speaker) {
  const cv = useMemo(() => {
    const c = makeCanvas(640, 360, false, true)
    // The shader writes screen colors, so they are left as they are
    c.tex.colorSpace = THREE.NoColorSpace
    return c
  }, [])
  useEffect(() => () => cv.tex.dispose(), [cv])
  const vid = p.song?.vid
  useEffect(() => {
    let gone = false
    const { g, tex } = cv
    g.fillStyle = '#0c2a3d'
    g.fillRect(0, 0, 640, 360)
    g.fillStyle = '#bff3ff'
    g.textAlign = 'center'
    g.font = `700 44px ${FONT}`
    g.fillText(vid ? 'Starting…' : `${p.name}'s projector`, 320, 175, 580)
    if (!vid) { g.font = `500 28px ${FONT}`; g.fillText('No video yet', 320, 225, 580) }
    tex.needsUpdate = true
    if (vid) void (async () => {
      const img = (await picture(`https://i.ytimg.com/vi/${vid}/hq720.jpg`)) ?? (await picture(`https://i.ytimg.com/vi/${vid}/mqdefault.jpg`))
      if (!img || gone) return
      const k = Math.max(640 / img.naturalWidth, 360 / img.naturalHeight)
      g.drawImage(img, 320 - (img.naturalWidth * k) / 2, 180 - (img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k)
      tex.needsUpdate = true
    })()
    return () => { gone = true }
  }, [cv, vid, p.name])
  return cv.tex
}

const look = new THREE.Vector3()
function One({ p, sound }: { p: Speaker; sound: boolean }) {
  const body = useRef<THREE.Group>(null!)
  const label = useRef<THREE.Group>(null!)
  const screen = useRef<THREE.Mesh>(null!)
  const rays = useRef<THREE.Mesh>(null!)
  const card = useCard(p)
  const mat = useMemo(() => screenMat(card), [card])
  const cone = useMemo(beam, [])
  /** Where the light was last drawn to, as the corners move only with the projector. */
  const drawn = useRef('')
  useEffect(() => () => mat.dispose(), [mat])
  useEffect(() => () => cone.dispose(), [cone])
  const video = (on: boolean) => {
    mat.uniforms.video.value = on
    // A still covers the layer behind the canvas, the video is that layer
    mat.blendSrcAlpha = on ? THREE.ZeroFactor : THREE.OneFactor
  }
  useEffect(() => {
    let was = false
    const swap = (on: boolean) => { if (on) { was = mat.uniforms.video.value; video(false) } else video(was) }
    stills.add(swap)
    return () => { stills.delete(swap) }
  }, [mat])
  useEffect(() => () => { if (shown.id === p.id) hangVideo(null) }, [p.id])
  useFrame(({ camera, clock }) => {
    const [x, y, z] = speakerAt(p, camera.position.x)
    body.current.position.set(x, y, z)
    const s = screen.current
    screenOf(p, camera.position.x, s.position)
    const d = s.position.distanceTo(camera.position)
    const near = d < reach(FAR)
    body.current.visible = s.visible = rays.current.visible = near
    label.current.visible = d < READ
    const on = near && shown.id === p.id && shown.ok
    if (shown.id === p.id) hangVideo(on ? s : null)
    if (!near) return
    // It turns to whichever side you are on, so words are never back to front
    look.copy(camera.position).sub(s.position)
    const front = look.x * Math.sin(p.ry) + look.z * Math.cos(p.ry) < 0
    s.rotation.y = front ? p.ry + Math.PI : p.ry
    video(on)
    const size = p.size ?? 1
    s.scale.setScalar(size)
    mat.uniforms.size.value = size
    mat.uniforms.t.value = clock.elapsedTime % 1000
    const key = `${x} ${y} ${z} ${s.position.y} ${p.ry} ${size}`
    if (key === drawn.current) return
    drawn.current = key
    const a = cone.getAttribute('position') as THREE.BufferAttribute
    const c = Math.cos(p.ry)
    const n = Math.sin(p.ry)
    const corner = (i: number, [u, v]: number[]) => a.setXYZ(i, s.position.x - x + (u * W * size * c) / 2, s.position.y - y + (v * H * size) / 2, s.position.z - z - (u * W * size * n) / 2)
    CORNERS.forEach((q, i) => { a.setXYZ(i * 3, 0.27 * n, LENS, 0.27 * c); corner(i * 3 + 1, q); corner(i * 3 + 2, CORNERS[(i + 1) % 4]) })
    a.needsUpdate = true
    cone.computeBoundingSphere()
  })
  const title = p.song && `${p.song.title.slice(0, 34)}${p.song.title.length > 34 ? '…' : ''}`
  const state = failed.has(keyOf(p)) ? ', cannot play here' : p.held !== undefined ? ', paused' : sound ? '' : ', no sound'
  return (
    <>
      <group ref={body}>
        <group rotation-y={p.ry}><Bake><ProjectorBody /></Bake></group>
        <mesh ref={rays} geometry={cone} material={beamMat} />
        <group ref={label}><Label text={title ? `▶ ${title}` : `${p.name}'s projector`} subtitle={title ? `${p.name}'s projector${state}` : undefined} y={0.75} /></group>
      </group>
      <mesh ref={screen} geometry={plane} material={mat} />
    </>
  )
}

export function Projectors() {
  const list = useSpeakers((s) => s.list)
  const acc = useRef(0)
  useFrame((_, dt) => {
    acc.current += dt
    if (acc.current < 0.2) return
    acc.current = 0
    stepProjector()
  })
  return list.filter((p) => plantedKind(p.id) === 'projector').map((p) => <One key={p.id} p={p} sound={soundOf(p, list) !== null} />)
}
