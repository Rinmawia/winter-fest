import { useFrame } from '@react-three/fiber'
import {
  AD_CONTACT, AD_HEADLINE, CABINETS, GAMES, ITEMS, type ItemId, PIT_R, STALLS, STALL_R, TREE, WISH_BOARD, WORLD_R, zoneAt,
} from '@winter-fest/shared'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { blip } from '../lib/audio.ts'
import { cam, ents, me } from '../lib/runtime.ts'
import { type Modal, type Prompt, collect, get, set, toast, uiBusy, useStore } from '../lib/store.ts'
import { HeldItem } from './Avatar.tsx'
import { BRAZIERS } from './Effects.tsx'
import { Bake, Ball, Box, Cone, Cyl, FONT, Live, Many, type Placed, Sign, fitText, makeCanvas, wrap } from './prims.tsx'

type V3 = [number, number, number]

export function Ground() {
  const { pines, trunks, posts, bulbs } = useMemo(() => {
    const pines: Placed[] = []
    const trunks: Placed[] = []
    const posts: Placed[] = []
    const bulbs: Placed[] = []
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2
      const r = WORLD_R + 3 + ((i * 37) % 13)
      const h = 6 + ((i * 53) % 7)
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      trunks.push({ at: [x, 0.6, z], s: [0.7, 1.4, 0.7] })
      for (let k = 0; k < 3; k++) pines.push({ at: [x, 1.2 + h * (0.22 + k * 0.26), z], s: [h * (0.62 - k * 0.15), h * 0.5, h * (0.62 - k * 0.15)], c: ['#15463a', '#1b5645', '#2a6b58'][k] })
    }
    // String lights around the pit
    const COLORS = ['#ffb84d', '#ff5d5d', '#5ff0b0', '#7fd6ff']
    const N = 18
    const at = (i: number) => [Math.cos((i / N) * Math.PI * 2) * (PIT_R + 2), Math.sin((i / N) * Math.PI * 2) * (PIT_R + 2)]
    for (let i = 0; i < N; i++) {
      const [x, z] = at(i)
      const [nx, nz] = at(i + 1)
      posts.push({ at: [x, 2.1, z], s: [0.14, 4.2, 0.14] })
      for (let k = 0; k < 8; k++) {
        const t = k / 8
        bulbs.push({ at: [x + (nx - x) * t, 4.1 - Math.sin(t * Math.PI) * 0.9, z + (nz - z) * t], s: [0.2, 0.2, 0.2], c: COLORS[(i + k) % 4] })
      }
    }
    return { pines, trunks, posts, bulbs }
  }, [])
  return (
    <group>
      <Disc r={WORLD_R + 40} y={-0.02} c="#b9cbe0" />
      <Disc r={PIT_R} y={0.01} c="#3a4a66" />
      <mesh rotation-x={-Math.PI / 2} position-y={0.015}><ringGeometry args={[PIT_R - 0.25, PIT_R, 64]} /><meshBasicMaterial color="#ffb84d" /></mesh>
      {/* Trodden paths: entrance, market, arcade, tree */}
      <Path x={0} z={44} w={6} d={32} />
      <Path x={-37} z={0} w={20} d={6} />
      <Path x={36} z={0} w={18} d={6} />
      <Path x={0} z={-35} w={6} d={16} />
      <Many kind="cyl" items={trunks} c="#4a2c1a" />
      <Many kind="cone" items={pines} c="#1b5645" />
      <Posts at={posts} />
      <Many kind="ball" items={bulbs} c="#ffb84d" glow={1} />
      <Bake>
      <Gate />
      {BRAZIERS.map((p, i) => <Cyl key={i} s={[0.9, 1, 0.9]} at={[p[0], 0.5, p[2]]} c="#2a313c" />)}
      </Bake>
    </group>
  )
}
/** Light poles. One that would stand between the camera and the player steps aside. */
function Posts({ at }: { at: Placed[] }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 4.2, 8), new THREE.MeshLambertMaterial({ color: '#3a475a' }), at.length)
    m.frustumCulled = false
    return m
  }, [at])
  const o = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ camera }) => {
    const c = camera.position
    const dx = me.pos.x - c.x
    const dz = me.pos.z - c.z
    const len = dx * dx + dz * dz || 1
    at.forEach(({ at: [x, y, z] }, i) => {
      const t = THREE.MathUtils.clamp(((x - c.x) * dx + (z - c.z) * dz) / len, 0, 1)
      o.position.set(x, y, z)
      o.scale.setScalar(Math.hypot(c.x + dx * t - x, c.z + dz * t - z) > 0.9 ? 1 : 0)
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} />
}
function Disc({ r, y, c }: { r: number; y: number; c: string }) {
  return <mesh rotation-x={-Math.PI / 2} position-y={y}><circleGeometry args={[r, 64]} /><meshLambertMaterial color={c} /></mesh>
}
function Path({ x, z, w, d }: { x: number; z: number; w: number; d: number }) {
  return <mesh rotation-x={-Math.PI / 2} position={[x, 0.005, z]}><planeGeometry args={[w, d]} /><meshLambertMaterial color="#8fa5bf" /></mesh>
}
function Gate() {
  return (
    <group position={[0, 0, 62]}>
      {[-5, 5].map((x) => <Box key={x} s={[0.8, 6, 0.8]} at={[x, 3, 0]} c="#c2272f" />)}
      <Box s={[11.6, 1.9, 0.6]} at={[0, 6.2, 0]} c="#c2272f" />
      <Sign text="Winter Fest" w={10.4} h={1.6} bg="#c2272f" fg="#ffffff" at={[0, 6.2, -0.31]} ry={Math.PI} />
      <Sign text="Winter Fest" w={10.4} h={1.6} bg="#c2272f" fg="#ffffff" at={[0, 6.2, 0.31]} />
    </group>
  )
}

const ROOFS = ['#e5383b', '#1f7a5c', '#2f6fed', '#ff8f3d', '#7b4bd6']
/** A business's logo beside its name. Stays out of the merged mesh, and is simply absent if it fails to load. */
function Logo({ url }: { url: string }) {
  const [tex, setTex] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    let live = true
    new THREE.TextureLoader().load(url, (t) => {
      t.colorSpace = THREE.SRGBColorSpace
      if (live) setTex(t)
      else t.dispose()
    })
    return () => { live = false }
  }, [url])
  useEffect(() => () => tex?.dispose(), [tex])
  return tex && <mesh position={[-1.25, 2, -1.08]}><planeGeometry args={[1.1, 1.1]} /><meshBasicMaterial map={tex} /></mesh>
}

export function Stalls() {
  const booked = useStore((s) => s.stalls)
  return (
    <group>
      <Bake k={booked.map((b) => [b.n, b.color, b.name, b.tagline, b.logo].join()).join('|')}>
      {STALLS.map((s, i) => {
        const b = booked.find((x) => x.n === i)
        return (
        <group key={i} position={[s.x, 0, s.z]} rotation-y={s.ry}>
          <Box s={[4.2, 0.2, 2.6]} at={[0, 0.1, 0]} c="#5b4636" />
          <Box s={[4.2, 2.8, 0.15]} at={[0, 1.5, -1.2]} c="#6e5644" />
          <Box s={[4, 1, 0.7]} at={[0, 0.7, 0.8]} c="#7a604c" />
          {[-2, 2].map((x) => <Box key={x} s={[0.15, 3, 0.15]} at={[x, 1.6, 1.2]} c="#5b4636" />)}
          <Box s={[4.7, 0.18, 1.8]} at={[0, 3.3, 0.75]} rotation-x={0.3} c={b?.color ?? ROOFS[i % ROOFS.length]} />
          <Box s={[4.7, 0.18, 1.8]} at={[0, 3.3, -0.85]} rotation-x={-0.3} c="#eef4f7" />
          <Box s={[4, 0.06, 0.06]} at={[0, 2.9, 1.5]} c="#ffcf7a" glow={1} />
          {b ? <Sign text={b.name} sub={b.tagline || `Stall ${i + 1}`} fg="#ffffff" w={b.logo ? 2.5 : 3.8} h={1.5} at={[b.logo ? 0.65 : 0, 2, -1.11]} /> : <Sign text={AD_HEADLINE} sub={AD_CONTACT} w={3.8} h={1.5} at={[0, 2, -1.11]} />}
          {b?.logo && <Live><Logo url={b.logo} /></Live>}
          <Sign text={`Stall ${i + 1}`} w={1.5} h={0.5} bg="#eef4f7" fg="#0f1d2b" at={[0, 0.75, 1.16]} />
        </group>
        )
      })}
      </Bake>
      <pointLight position={[-STALL_R + 7, 5, 0]} color="#ffc27a" intensity={240} distance={40} />
    </group>
  )
}

export function Arcade() {
  return (
    <group>
      <Bake>
      <mesh rotation-x={-Math.PI / 2} position={[46.5, 0.02, 0]}><planeGeometry args={[13, 27]} /><meshLambertMaterial color="#3d2f63" /></mesh>
      {[[40.5, -13], [40.5, 13], [52.4, -13], [52.4, 13]].map(([x, z]) => <Box key={`${x}${z}`} s={[0.4, 6.4, 0.4]} at={[x, 3.2, z]} c="#7b4bd6" glow={0.3} />)}
      <Box s={[13, 0.3, 27]} at={[46.5, 6.5, 0]} c="#2a2046" />
      <Box s={[0.2, 0.12, 27]} at={[40, 6.5, 0]} c="#ff5dc8" glow={1} />
      <Sign text="Arcade" w={9} h={2} bg="#2a2046" fg="#ff8fdb" at={[39.95, 7.7, 0]} ry={-Math.PI / 2} />
      <Box s={[0.5, 5.4, 24]} at={[51.3, 2.7, 0]} c="#1d1633" />
      {GAMES.map((g, i) => {
        const c = CABINETS[i]
        return (
          <group key={g.id}>
            <group position={[c.x, 0, c.z]} rotation-y={c.ry}>
              <Box s={[1.5, 1, 1.2]} at={[0, 0.5, 0]} c={g.color} />
              <Box s={[1.5, 0.12, 0.6]} at={[0, 1.05, 0.5]} c="#10161f" />
              <Box s={[1.5, 1.4, 0.8]} at={[0, 1.7, -0.2]} c={g.color} />
              <Sign text={g.name} w={1.3} h={0.95} bg="#0a1420" fg={g.color} at={[0, 1.65, 0.21]} />
              <Box s={[1.5, 0.35, 0.95]} at={[0, 2.5, -0.1]} c="#ffffff" glow={1} />
              <Ball s={[0.14, 0.14, 0.14]} at={[-0.35, 1.2, 0.55]} c="#e5383b" glow={0.5} />
              <Ball s={[0.12, 0.08, 0.12]} at={[0.3, 1.13, 0.55]} c="#ffd166" glow={0.7} />
            </group>
            <Board game={i} at={[51, 3, c.z]} />
          </group>
        )
      })}
      </Bake>
      <pointLight position={[45, 5, 0]} color="#c48bff" intensity={170} distance={30} />
    </group>
  )
}
function Board({ game, at }: { game: number; at: V3 }) {
  const g = GAMES[game]
  const top = useStore((s) => s.scores[g.id])
  const tex = useMemo(() => {
    const { g: c, tex } = makeCanvas(640, 420)
    c.fillStyle = '#0a1420'
    c.fillRect(0, 0, 640, 420)
    c.fillStyle = g.color
    c.fillRect(0, 0, 640, 76)
    c.fillStyle = '#ffffff'
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    c.font = `800 44px ${FONT}`
    c.fillText(`${g.name} high scores`, 320, 40)
    c.font = `600 38px ${FONT}`
    if (!top.length) c.fillText('Nobody yet. Be first!', 320, 240)
    top.slice(0, 6).forEach((s, i) => {
      const y = 112 + i * 53
      c.textAlign = 'left'
      c.fillStyle = i ? '#eef4f7' : '#ffd166'
      c.fillText(`${i + 1}. ${s.name}`, 36, y, 420)
      c.textAlign = 'right'
      c.fillText(String(s.score), 604, y)
    })
    return tex
  }, [top, g])
  return <mesh position={at} rotation-y={-Math.PI / 2}><planeGeometry args={[6.4, 4.2]} /><meshBasicMaterial map={tex} /></mesh>
}

export function Christmas() {
  const wishes = useStore((s) => s.wishes)
  const spiral = (i: number, n: number): V3 => {
    const t = i / n
    const r = (1 - t) * 5.4 + 0.5
    const a = i * 2.39996
    return [TREE.x + Math.cos(a) * r, 2.6 + t * 12, TREE.z + Math.sin(a) * r]
  }
  const lights = useMemo(() => Array.from({ length: 170 }, (_, i): Placed => ({ at: spiral(i, 170), s: [0.16, 0.16, 0.16], c: ['#ffe9a8', '#ff5d5d', '#7fd6ff', '#5ff0b0'][i % 4] })), [])
  // Every wish hangs on the tree as a bauble
  const baubles = useMemo(() => wishes.map((w, i): Placed => ({ at: spiral(i + 0.5, Math.max(40, wishes.length)), s: [0.5, 0.5, 0.5], c: w.color })), [wishes])
  const star = useRef<THREE.Group>(null!)
  useFrame((_, dt) => { star.current.rotation.y += dt * 0.6 })
  const gifts: [V3, V3, string, string][] = [
    [[-4.4, 0.5, -44.6], [1, 1, 1], '#e5383b', '#ffd166'], [[-3, 0.35, -43.6], [0.9, 0.7, 0.8], '#2f6fed', '#eef4f7'], [[3, 0.45, -43.9], [1.1, 0.9, 1], '#1f7a5c', '#e5383b'],
    [[4.6, 0.6, -45], [1, 1.2, 1], '#7b4bd6', '#ffd166'], [[-5.6, 0.4, -47], [0.9, 0.8, 0.9], '#ff8f3d', '#eef4f7'], [[5.8, 0.4, -47.6], [0.8, 0.8, 0.8], '#e5383b', '#eef4f7'],
  ]
  return (
    <group>
      <Bake>
      <Cyl s={[1.6, 2.4, 1.6]} at={[TREE.x, 1.2, TREE.z]} c="#4a2c1a" />
      {[[3.6, 11, 5], [6.4, 9, 4.4], [9.2, 6.8, 4], [11.8, 4.6, 3.6], [14, 2.6, 3]].map(([y, w, h]) => <Cone key={y} s={[w, h, w]} at={[TREE.x, y, TREE.z]} c="#1f6b50" glow={0.08} />)}
      <Many kind="ball" items={lights} c="#ffe9a8" glow={1} />
      {baubles.length > 0 && <Many kind="ball" items={baubles} c="#ffffff" glow={0.35} />}
      <Live>
        <group ref={star} position={[TREE.x, 16.1, TREE.z]}>
          <Box s={[1.1, 1.1, 0.3]} c="#ffd166" glow={1} />
          <Box s={[1.1, 1.1, 0.3]} rotation-z={Math.PI / 4} c="#ffd166" glow={1} />
        </group>
      </Live>
      {gifts.map(([at, s, c, r], i) => (
        <group key={i} position={at} rotation-y={i}>
          <Box s={s} c={c} />
          <Box s={[s[0] * 0.2, s[1] + 0.03, s[2] + 0.03]} c={r} />
          <Box s={[s[0] + 0.03, s[1] + 0.03, s[2] * 0.2]} c={r} />
        </group>
      ))}
      {/* Snowman */}
      <group position={[-8, 0, -41]} rotation-y={0.4}>
        <Ball s={[1.7, 1.5, 1.7]} at={[0, 0.7, 0]} c="#f4fbff" /><Ball s={[1.2, 1.1, 1.2]} at={[0, 1.75, 0]} c="#f4fbff" /><Ball s={[0.8, 0.8, 0.8]} at={[0, 2.55, 0]} c="#f4fbff" />
        <Cone s={[0.14, 0.5, 0.14]} at={[0, 2.55, 0.6]} rotation-x={Math.PI / 2} c="#ff8f3d" />
        <Box s={[0.9, 0.08, 0.9]} at={[0, 2.92, 0]} c="#17130f" /><Box s={[0.55, 0.5, 0.55]} at={[0, 3.2, 0]} c="#17130f" />
        {[0.14, -0.14].map((x) => <Ball key={x} s={[0.09, 0.09, 0.09]} at={[x, 2.68, 0.36]} c="#17130f" />)}
      </group>
      {[-3.6, 3.6].map((x) => (
        <group key={x} position={[x, 0, -33]}>
          {Array.from({ length: 7 }, (_, i) => <Cyl key={i} s={[0.3, 0.5, 0.3]} at={[0, 0.25 + i * 0.5, 0]} c={i % 2 ? '#f2f5f7' : '#e5383b'} glow={0.25} />)}
          <Box s={[1, 0.3, 0.3]} at={[-Math.sign(x) * 0.36, 3.6, 0]} c="#e5383b" glow={0.25} />
        </group>
      ))}
      </Bake>
      <WishBoard />
      <pointLight position={[TREE.x, 6, TREE.z + 9]} color="#ffd9a0" intensity={260} distance={34} />
    </group>
  )
}

/** Cycles through the wishes, four at a time. */
function WishBoard() {
  const cv = useMemo(() => makeCanvas(720, 520), [])
  const drawn = useRef('')
  useFrame(({ clock }) => {
    const w = get().wishes
    const pages = Math.max(1, Math.ceil(w.length / 4))
    const page = Math.floor(clock.elapsedTime / 6) % pages
    const list = [...w].reverse().slice(page * 4, page * 4 + 4)
    const k = list.map((x) => x.id).join() || 'none'
    if (k === drawn.current) return
    drawn.current = k
    const { g } = cv
    g.fillStyle = '#eef4f7'
    g.fillRect(0, 0, 720, 520)
    g.fillStyle = '#1f7a5c'
    g.fillRect(0, 0, 720, 84)
    g.fillStyle = '#ffffff'
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.font = `800 46px ${FONT}`
    g.fillText('Christmas wishes', 28, 44)
    if (!list.length) {
      g.fillStyle = '#0f1d2b'
      fitText(g, 'Hang the first wish', 360, 300, 600, 200, 64)
    }
    list.forEach((x, i) => {
      const y = 112 + i * 102
      g.fillStyle = x.color === '#f2f5f7' ? '#9aa6b2' : x.color
      g.beginPath()
      g.arc(46, y + 34, 18, 0, 7)
      g.fill()
      g.fillStyle = '#0f1d2b'
      g.font = `600 30px ${FONT}`
      wrap(g, x.text, 600).slice(0, 2).forEach((l, n) => g.fillText(l, 84, y + 10 + n * 32, 610))
      g.fillStyle = '#5a6b7d'
      g.font = `500 24px ${FONT}`
      g.fillText(x.name, 84, y + 74, 400)
    })
    cv.tex.needsUpdate = true
  })
  return (
    <group position={[WISH_BOARD.x, 0, WISH_BOARD.z]}>
      {[-1.5, 1.5].map((x) => <Box key={x} s={[0.16, 2.2, 0.16]} at={[x, 1, -0.06]} c="#5b4636" />)}
      <Box s={[3.8, 2.8, 0.14]} at={[0, 2.1, -0.02]} c="#5b4636" />
      <mesh position={[0, 2.1, 0.06]}><planeGeometry args={[3.6, 2.6]} /><meshBasicMaterial map={cv.tex} /></mesh>
    </group>
  )
}

const PICKUPS: { item: ItemId; at: V3 }[] = [
  { item: 'sparkler', at: [-22, 0, 8] }, { item: 'foamHand', at: [22, 0, 8] }, { item: 'candyCane', at: [-5, 0, -38] }, { item: 'gift', at: [4, 0, -40] }, { item: 'guitar', at: [42.5, 0, 12] },
  { item: 'skateboard', at: [-6, 0, 46] }, { item: 'scooter', at: [6, 0, 46] }, { item: 'gelBlaster', at: [0, 0, 40] },
]
export function Pickups() {
  const items = useStore((s) => s.items)
  const root = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    root.current.children.forEach((c, i) => {
      c.children[0].rotation.y = clock.elapsedTime * 1.4
      c.children[0].position.y = 0.9 + Math.sin(clock.elapsedTime * 2 + i) * 0.12
    })
  })
  return (
    <group ref={root}>
      {PICKUPS.filter((p) => !items.includes(p.item)).map((p) => (
        <group key={p.item} position={p.at}>
          <group scale={1.3}><HeldItem item={p.item} /></group>
          <mesh rotation-x={-Math.PI / 2} position-y={0.04}><ringGeometry args={[0.6, 0.75, 24]} /><meshBasicMaterial color="#ffd166" /></mesh>
        </group>
      ))}
    </group>
  )
}

const open = (modal: Modal) => () => set({ modal })
/** Works out what is within reach, a few times a second. */
export function Proximity() {
  const acc = useRef(0)
  useFrame((_, dt) => {
    acc.current += dt
    if (acc.current < 0.12) return
    acc.current = 0
    const s = get()
    const { x, y, z } = me.pos
    const zone = zoneAt(x, z)
    if (zone !== s.zone) set({ zone })
    for (const p of PICKUPS) {
      if (y < 1 && Math.hypot(p.at[0] - x, p.at[2] - z) < 1.3 && collect(p.item)) {
        blip('good')
        toast(`${ITEMS[p.item].name} added to your bag`)
      }
    }
    let best: Prompt | null = null
    let d = Infinity
    const offer = (px: number, pz: number, reach: number, key: string, label: string, run: () => void) => {
      const k = Math.hypot(px - x, pz - z)
      if (k < reach && k < d) {
        d = k
        best = { key, label, run }
      }
    }
    if (!uiBusy() && !cam.photo) {
      const link = s.links.find((l) => l.leader === s.myId || l.follower === s.myId)
      if (!link) {
        const names = new Map(s.stalls.map((x) => [x.n, `Visit ${x.name}`]))
        STALLS.forEach((p, n) => offer(p.x, p.z, 4.6, `stall${n}`, names.get(n) ?? 'Advertise here', open({ k: 'stall', n })))
        CABINETS.forEach((p, n) => offer(p.x, p.z, 2.8, `game${n}`, `Play ${GAMES[n].name}`, open({ k: 'arcade', game: GAMES[n].id })))
        offer(WISH_BOARD.x, WISH_BOARD.z, 4, 'wish', 'Make a wish', open({ k: 'wish' }))
        offer(TREE.x, TREE.z, 8.5, 'wish', 'Make a wish', open({ k: 'wish' }))
        for (const e of ents.values()) if (!s.blocked.includes(e.id)) offer(e.pos.x, e.pos.z, 2.6, e.id, `Interact with ${s.players[e.id]?.name ?? 'player'}`, open({ k: 'player', id: e.id }))
      }
    }
    const b = best as Prompt | null
    if (b?.key !== s.prompt?.key || b?.label !== s.prompt?.label) set({ prompt: b })
  })
  return null
}
