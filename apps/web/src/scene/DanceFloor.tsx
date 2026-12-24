import { useFrame } from '@react-three/fiber'
import { FLOOR, RN_LAP, RN_RISE, hill, inArena, lapsTo } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { floorMusic } from '../lib/audio.ts'
import { bursts, floorSound } from '../lib/floor.ts'
import { ents, me, serverNow } from '../lib/runtime.ts'
import { get, useStore } from '../lib/store.ts'
import { Bake, Ball, Box, Cyl, fitText, makeCanvas } from './prims.tsx'

/** The lit dance floor in Ramhlun North. Its tiles change on the beat, by the server's clock, so everybody sees the same. */

const COLS = 8
const ROWS = 4
/** Two beats a second, like the music. */
const BEAT = 500
const HUES = ['#ff3d81', '#ffb52e', '#35e0a1', '#3fa9ff', '#a45bff', '#ff6a3d'].map((c) => new THREE.Color(c).convertLinearToSRGB())
const FAR = 75
/** Bits in the air at once, and how long they fly. */
const BITS = 96
const EACH = 12
const FLY_MS = 1500

export function DanceFloor() {
  const quality = useStore((s) => s.quality)
  const root = useRef<THREE.Group>(null!)
  const ball = useRef<THREE.Mesh>(null!)
  const beams = useRef<THREE.InstancedMesh>(null!)
  const bits = useRef<THREE.InstancedMesh>(null!)
  const beat = useRef(-1)
  const tiles = useMemo(() => {
    const t = new THREE.DataTexture(new Uint8Array(COLS * ROWS * 4).fill(255), COLS, ROWS)
    t.colorSpace = THREE.SRGBColorSpace
    t.magFilter = t.minFilter = THREE.NearestFilter
    return t
  }, [])
  /** The little mirrors of the ball: some dark, some catching a lamp. */
  const mirrors = useMemo(() => {
    const [w, h] = [36, 18]
    const d = new Uint8Array(w * h * 4)
    for (let i = 0; i < w * h; i++) {
      const c = HUES[Math.floor(i * 2.618) % HUES.length]
      const k = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1
      const v = 70 + 175 * k * k
      d.set([v * (0.75 + c.r * 0.25), v * (0.75 + c.g * 0.25), v * (0.8 + c.b * 0.2), 255], i * 4)
    }
    const t = new THREE.DataTexture(d, w, h)
    t.colorSpace = THREE.SRGBColorSpace
    t.needsUpdate = true
    return t
  }, [])
  const sign = useMemo(() => {
    const c = makeCanvas(768, 160)
    c.g.fillStyle = '#1a0f2b'
    c.g.fillRect(0, 0, 768, 160)
    c.g.fillStyle = '#ff6fb0'
    fitText(c.g, 'DANCE FLOOR', 384, 62, 700, 90, 84)
    c.g.fillStyle = '#ffe08a'
    fitText(c.g, 'Step on and dance for 30 seconds', 384, 128, 700, 44, 38, 600)
    c.tex.needsUpdate = true
    return c.tex
  }, [])
  // Narrow at the top, open at both ends, with its tip at the lamp
  const cone = useMemo(() => new THREE.CylinderGeometry(0.12, 0.75, 3.3, 14, 1, true).translate(0, 1.65, 0), [])
  useEffect(() => () => { tiles.dispose(); mirrors.dispose(); sign.dispose(); cone.dispose(); floorSound.on = false; floorMusic(false, floorSound.pos, me.pos, 0) }, [tiles, mirrors, sign, cone])
  const tmp = useMemo(() => ({ o: new THREE.Object3D(), c: new THREE.Color() }), [])

  useFrame(({ camera }, dt) => {
    const eye = camera.position
    const y = hill(FLOOR.x)
    const put = (o: THREE.Vector3, to: number) => { const laps = lapsTo(FLOOR.x, to); o.set(FLOOR.x + laps * RN_LAP, y - laps * RN_RISE, FLOOR.z) }
    const now = serverNow()
    put(floorSound.pos, me.pos.x)
    floorSound.on = !inArena(me.pos.z)
    floorMusic(floorSound.on, floorSound.pos, me.pos, now)
    const g = root.current
    put(g.position, eye.x)
    g.visible = !inArena(eye.z) && Math.hypot(g.position.x - eye.x, FLOOR.z - eye.z) < FAR
    if (!g.visible) return
    ball.current.rotation.y += dt * 0.9
    const { floor, myId } = get()
    const b = Math.floor(now / BEAT)
    if (b !== beat.current) {
      beat.current = b
      const d = tiles.image.data as Uint8Array
      // Somebody dancing makes it brighter
      const lit = floor.length ? 1 : 0.62
      for (let i = 0; i < COLS * ROWS; i++) {
        const cx = i % COLS
        const cz = Math.floor(i / COLS)
        const c = HUES[(cx * 5 + cz * 3 + b * (cz % 2 ? 1 : 5)) % HUES.length]
        const k = 255 * lit * ((cx + cz + b) % 2 ? 1 : 0.55)
        d[i * 4] = c.r * k; d[i * 4 + 1] = c.g * k; d[i * 4 + 2] = c.b * k
      }
      tiles.needsUpdate = true
    }
    const { o, c } = tmp
    let n = 0
    for (const t of floor) {
      const p = (t.id === myId ? me : ents.get(t.id))?.pos
      if (!p || n >= FLOOR.most) continue
      o.position.set(p.x - g.position.x, 0.05, p.z - g.position.z)
      o.rotation.set(0, 0, 0)
      o.scale.setScalar(1)
      o.updateMatrix()
      beams.current.setMatrixAt(n, o.matrix)
      beams.current.setColorAt(n++, HUES[(n + b) % HUES.length])
    }
    beams.current.count = n
    beams.current.instanceMatrix.needsUpdate = true
    if (beams.current.instanceColor) beams.current.instanceColor.needsUpdate = true

    let k = 0
    const clock = performance.now()
    for (const u of bursts) {
      const age = (clock - u.at) / FLY_MS
      const p = age < 1 && (u.id === myId ? me : ents.get(u.id))?.pos
      if (!p) continue
      for (let i = 0; i < EACH && k < BITS; i++, k++) {
        const a = i * 2.39996 + u.at
        const out = 0.25 + (0.35 + (i % 4) * 0.16) * Math.sqrt(age) * 1.4
        // Up from the hands and down again
        o.position.set(p.x - g.position.x + Math.cos(a) * out, p.y - g.position.y + 1.5 + (2.6 + (i % 3) * 0.5) * age - 4.2 * age * age, p.z - g.position.z + Math.sin(a) * out)
        o.rotation.set(age * 9 + i, i, age * 7)
        const s = (u.coins ? 1.5 : 1) * Math.min(1, (1 - age) * 4)
        o.scale.set(s, u.coins ? s : s * 0.5, s)
        o.updateMatrix()
        bits.current.setMatrixAt(k, o.matrix)
        bits.current.setColorAt(k, u.coins ? c.set('#ffc93c') : HUES[i % HUES.length])
      }
    }
    bits.current.count = k
    bits.current.visible = k > 0
    bits.current.instanceMatrix.needsUpdate = true
    if (bits.current.instanceColor) bits.current.instanceColor.needsUpdate = true
  }, -1)

  const { w, d } = FLOOR
  return (
    <group ref={root}>
      <mesh position={[0, 0.035, 0]} rotation-x={-Math.PI / 2}><planeGeometry args={[w, d]} /><meshBasicMaterial map={tiles} toneMapped={false} /></mesh>
      <Bake>
        <Box s={[w + 0.2, 0.02, d + 0.2]} at={[0, 0.02, 0]} c="#15101f" />
        {/* The lines between the tiles */}
        {Array.from({ length: COLS + 1 }, (_, i) => <Box key={`x${i}`} s={[0.05, 0.02, d]} at={[(i / COLS - 0.5) * w, 0.034, 0]} c="#15101f" />)}
        {Array.from({ length: ROWS + 1 }, (_, i) => <Box key={`z${i}`} s={[w, 0.02, 0.05]} at={[0, 0.034, (i / ROWS - 0.5) * d]} c="#15101f" />)}
        {/* A frame at the back that carries the sign, the lamps and the ball */}
        {[-1, 1].map((k) => <group key={k}>
          <Cyl s={[0.12, 3.7, 0.12]} at={[(k * w) / 2, 1.85, d / 2 + 0.05]} c="#8b939c" />
          <Box s={[0.12, 0.12, d / 2 + 0.1]} at={[(k * 1.1), 3.62, d / 4]} c="#8b939c" />
          <Box s={[0.62, 1.15, 0.5]} at={[k * (w / 2 - 0.5), 0.6, d / 2 - 0.1]} c="#10161f" />
          <Cyl s={[0.42, 0.04, 0.42]} at={[k * (w / 2 - 0.5), 0.42, d / 2 - 0.37]} rotation-x={Math.PI / 2} c="#ff3d81" glow={0.7} />
        </group>)}
        <Box s={[w + 0.2, 0.14, 0.14]} at={[0, 3.62, d / 2 + 0.05]} c="#8b939c" />
        <Box s={[2.4, 0.1, 0.1]} at={[0, 3.62, 0]} c="#8b939c" />
        <Cyl s={[0.03, 0.4, 0.03]} at={[0, 3.42, 0]} c="#c9d0d6" />
        {[-3, -1.8, 1.8, 3].map((x, i) => <Ball key={x} s={[0.24, 0.24, 0.24]} at={[x, 3.46, d / 2 - 0.05]} c={['#ff3d81', '#ffb52e', '#35e0a1', '#3fa9ff'][i]} glow={1} />)}
        <Box s={[3.9, 0.86, 0.06]} at={[0, 4.12, d / 2 + 0.06]} c="#ff3d81" glow={0.6} />
      </Bake>
      <mesh position={[0, 4.12, d / 2 + 0.02]} rotation-y={Math.PI}><planeGeometry args={[3.76, 0.76]} /><meshBasicMaterial map={sign} toneMapped={false} /></mesh>
      <mesh ref={ball} position={[0, 3.0, 0]}><sphereGeometry args={[0.36, 18, 12]} /><meshBasicMaterial map={mirrors} /></mesh>
      <instancedMesh ref={beams} args={[cone, undefined, FLOOR.most]} frustumCulled={false} raycast={() => null}>
        <meshBasicMaterial transparent opacity={quality === 'low' ? 0.12 : 0.17} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} forceSinglePass />
      </instancedMesh>
      <instancedMesh ref={bits} args={[undefined, undefined, BITS]} frustumCulled={false} raycast={() => null}>
        <cylinderGeometry args={[0.06, 0.06, 0.02, 10]} /><meshBasicMaterial />
      </instancedMesh>
    </group>
  )
}
