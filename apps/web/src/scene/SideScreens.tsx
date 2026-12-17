import { useFrame } from '@react-three/fiber'
import { AD_CONTACT, AD_HEADLINE, SIDE_SCREEN, SUPER_TIERS } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { serverNow } from '../lib/runtime.ts'
import { get } from '../lib/store.ts'
import { currentShot, feed } from './feed.ts'
import { FONT, fitText, makeCanvas } from './prims.tsx'

type Slot = 'cam' | 'super' | 'ad'
const SLOT_MS = 14000
const LEFT: Slot[] = ['ad', 'cam', 'super']
const RIGHT: Slot[] = ['cam', 'super', 'cam', 'ad']
const W = 896
const H = 504

export function SideScreens() {
  return <><SideScreen side={-1} list={LEFT} /><SideScreen side={1} list={RIGHT} /></>
}
const live: Record<string, boolean> = {}
const inView: Record<string, boolean> = {}
const look = new THREE.Vector3()
const to = new THREE.Vector3()
/** Rough on purpose: near the edge of the view it still counts as seen. */
const facing = (c: THREE.Camera, p: THREE.Vector3) => c.getWorldDirection(look).dot(to.copy(p).sub(c.position).normalize()) > 0.35

function SideScreen({ side, list }: { side: 1 | -1; list: Slot[] }) {
  const group = useRef<THREE.Group>(null!)
  const cv = useMemo(() => makeCanvas(W, H), [])
  const card = useRef<THREE.Mesh>(null!)
  const cam = useRef<THREE.Mesh>(null!)
  const drawn = useRef('')
  useEffect(() => {
    const g = group.current
    feed.hide.add(g)
    return () => void feed.hide.delete(g)
  }, [])
  useFrame(({ camera }) => {
    const n = Math.floor(serverNow() / SLOT_MS)
    const slot = list[n % list.length]
    live[side] = slot === 'cam'
    feed.on = Boolean(live[1] || live[-1])
    inView[side] = slot === 'cam' && facing(camera, group.current.position)
    feed.seen = Boolean(inView[1] || inView[-1])
    cam.current.visible = slot === 'cam'
    // The card is redrawn only when its content changes
    const supers = get().supers
    const now = serverNow()
    // The one in the sky right now goes first, then the latest four take turns
    const flying = supers.find((x) => now >= x.startAt && now < x.startAt + x.seconds * 1000)
    const sc = flying ?? (supers.length ? supers[supers.length - 1 - (n % Math.min(4, supers.length))] : null)
    const who = slot === 'cam' ? currentShot().name : ''
    const k = slot === 'cam' ? `cam${who}` : slot === 'super' ? `super${sc?.id ?? 0}` : 'ad'
    if (k === drawn.current) return
    drawn.current = k
    draw(cv.g, slot, who, sc)
    cv.tex.needsUpdate = true
  })
  return (
    <group ref={group} position={[side * SIDE_SCREEN.x, SIDE_SCREEN.y, SIDE_SCREEN.z]} rotation-y={-side * SIDE_SCREEN.tilt}>
      <mesh ref={card} scale={[SIDE_SCREEN.w, SIDE_SCREEN.h, 1]}>
        <planeGeometry />
        <meshBasicMaterial map={cv.tex} toneMapped={false} fog={false} />
      </mesh>
      {/* The feed covers everything but the caption strip at the bottom */}
      <mesh ref={cam} position={[0, SIDE_SCREEN.h * 0.075, 0.02]} scale={[SIDE_SCREEN.w, SIDE_SCREEN.h * 0.85, 1]}>
        <planeGeometry />
        <meshBasicMaterial map={feed.target.texture} toneMapped={false} fog={false} />
      </mesh>
    </group>
  )
}

function draw(g: CanvasRenderingContext2D, slot: Slot, who: string, sc: ReturnType<typeof get>['supers'][number] | null) {
  const bg = (c: string) => { g.fillStyle = c; g.fillRect(0, 0, W, H) }
  if (slot === 'cam') {
    bg('#e5383b')
    g.fillStyle = '#ffffff'
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.font = `800 42px ${FONT}`
    g.fillText('Random cam', 28, H - 36)
    g.textAlign = 'right'
    g.font = `600 42px ${FONT}`
    g.fillText(who, W - 28, H - 36, W / 2)
  } else if (slot === 'super') {
    const color = SUPER_TIERS.find((t) => t.id === sc?.tier)?.color ?? '#ffb84d'
    bg(color)
    g.fillStyle = '#0f1d2b'
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.font = `800 46px ${FONT}`
    g.fillText(sc ? sc.name : 'Super chat', 40, 60, W - 80)
    g.fillRect(40, 100, W - 80, 6)
    fitText(g, sc ? sc.text : 'Put your words in the sky', W / 2, 300, W - 90, 330, 130, 900)
  } else {
    bg('#0f1d2b')
    g.strokeStyle = '#ffb84d'
    g.lineWidth = 10
    g.setLineDash([34, 22])
    g.strokeRect(22, 22, W - 44, H - 44)
    g.setLineDash([])
    g.fillStyle = '#ffb84d'
    fitText(g, AD_HEADLINE, W / 2, 200, W - 130, 250, 120, 900)
    g.fillStyle = '#eef4f7'
    fitText(g, AD_CONTACT, W / 2, 400, W - 130, 80, 56, 600)
  }
}
