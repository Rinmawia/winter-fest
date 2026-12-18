import { useFrame } from '@react-three/fiber'
import { POD_NAMES, WAR, podCrew } from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { aiming } from '../lib/actions.ts'
import { PODS, POD_REACH, joinPod, podDist, podSeat } from '../lib/pods.ts'
import { cam, serverNow } from '../lib/runtime.ts'
import { get, toast, uiBusy, useStore } from '../lib/store.ts'
import { Bake, Cyl, FONT, fitText, makeCanvas } from './prims.tsx'

const OPEN = '#4fe3c1'
const HOSTED = '#ff9a3d'
const FULL = '#ff5d6c'

/** What a pod's board says now. Also what the lobby panel says about your pod. */
export function podStatus(i: number) {
  const { war, players } = get()
  const p = PODS[i]
  const crew = podCrew(war, i)
  const free = p.n - crew.length
  const left = Math.max(0, Math.ceil((war.at - serverNow()) / 1000))
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  const seats = (n: number) => `${n} seat${n === 1 ? '' : 's'}`
  const main = !crew.length ? (p.n === 1 ? 'Tap to join' : 'Tap to host') : free ? `${seats(free)} left` : 'Pod full'
  const host = crew.length ? `Hosted by ${players[crew[0]]?.name ?? 'a player'}` : p.n === 1 ? 'Play solo' : `${seats(p.n)}, one team`
  const need = WAR.min - war.queue.length
  const when = war.phase === 'wait' ? (need > 0 ? `Needs ${need} more · ${left}s` : `Starts in ${left}s`) : war.phase === 'play' ? `Match on · next in ${clock}` : war.phase === 'over' ? 'Next match soon' : 'Free to play'
  const color = !crew.length ? OPEN : free ? HOSTED : FULL
  return { crew, free, main, host, when, color, hot: war.phase === 'wait' }
}

/** A floating board over each pod: its name, the seats left, who hosts it and the countdown. */
function PodBoard({ i }: { i: number }) {
  const p = PODS[i]
  const cv = useMemo(() => makeCanvas(512, 340), [])
  const drawn = useRef('')
  const acc = useRef(1)
  useFrame((_, dt) => {
    acc.current += dt
    if (acc.current < 0.25) return
    acc.current = 0
    const s = podStatus(i)
    const key = [s.main, s.host, s.when, s.color, s.crew.length].join('|')
    if (drawn.current === key) return
    drawn.current = key
    const { g, tex } = cv
    g.clearRect(0, 0, 512, 340)
    // Glass card with a colored edge
    g.fillStyle = '#0a1d19e6'
    g.strokeStyle = s.color
    g.lineWidth = 6
    g.beginPath()
    g.roundRect(6, 6, 500, 328, 34)
    g.fill()
    g.stroke()
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.font = `700 34px ${FONT}`
    g.fillStyle = OPEN
    g.fillText(POD_NAMES[i].toUpperCase(), 34, 52)
    // One dot a seat, filled when taken
    for (let k = 0; k < p.n; k++) {
      g.beginPath()
      g.arc(478 - (p.n - 1 - k) * 30, 52, 10, 0, Math.PI * 2)
      g.fillStyle = k < s.crew.length ? s.color : '#ffffff30'
      g.fill()
    }
    g.fillStyle = '#ffffff'
    fitText(g, s.main, 256, 136, 450, 84, 76)
    g.fillStyle = '#b3c9c1'
    fitText(g, s.host, 256, 206, 450, 40, 34, 600)
    // The countdown as a pill
    g.fillStyle = s.hot ? '#ff9a3d33' : '#ffffff14'
    g.beginPath()
    g.roundRect(46, 250, 420, 62, 31)
    g.fill()
    g.fillStyle = s.hot ? '#ffc58a' : '#dcebe5'
    fitText(g, s.when, 256, 282, 380, 44, 36, 700)
    tex.needsUpdate = true
  })
  return (
    <sprite position={[p.x, 3.05, p.z]} scale={[2.1, 1.4, 1]} renderOrder={4} raycast={() => null}>
      <spriteMaterial map={cv.tex} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  )
}

/** The sign-up pods by the arcade. Tap one to step on; everybody on a pod plays on the same team. */
export function Pods() {
  const party = useStore((s) => s.war.party)
  const queue = useStore((s) => s.war.queue)
  const t = useRef(0)
  const rings = useRef<THREE.Group>(null!)
  useFrame((_, dt) => {
    t.current += dt
    rings.current?.children.forEach((g, i) => { g.rotation.y = PODS[i].n === 1 ? 0 : t.current * 0.15 })
  })
  return (
    <group>
      <Bake k="pods2">
        {PODS.map((p, i) => (
          <group key={i} position={[p.x, 0, p.z]}>
            <Cyl s={[p.r * 2 + 0.3, 0.12, p.r * 2 + 0.3]} at={[0, 0.06, 0]} c="#1b2533" />
            <Cyl s={[p.r * 2, 0.06, p.r * 2]} at={[0, 0.14, 0]} c="#24405a" glow={0.15} />
          </group>
        ))}
      </Bake>
      <group ref={rings}>
        {PODS.map((p, i) => {
          const crew = queue.filter((id) => party[id] === `pod${i}`).length
          const color = !crew ? OPEN : crew < p.n ? HOSTED : FULL
          return (
            <group key={i} position={[p.x, 0.19, p.z]}>
              {Array.from({ length: p.n }, (_, k) => {
                const at = podSeat(i, k)
                return <mesh key={k} position={[at.x - p.x, 0, at.z - p.z]} rotation-x={-Math.PI / 2}><circleGeometry args={[0.17, 20]} /><meshBasicMaterial color={k < crew ? color : '#2f6f66'} toneMapped={false} /></mesh>
              })}
              <mesh rotation-x={-Math.PI / 2}><ringGeometry args={[p.r - 0.07, p.r, 48]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
            </group>
          )
        })}
      </group>
      {PODS.map((p, i) => (
        <group key={i}>
          <PodBoard i={i} />
          {/* Tap or click the pod itself to step on */}
          <mesh
            position={[p.x, 1, p.z]}
            visible={false}
            onClick={(e) => {
              if (e.delta > 8 || uiBusy() || cam.photo || aiming()) return
              e.stopPropagation()
              if (podDist(i) > POD_REACH) return toast(`Walk up to the ${POD_NAMES[i].toLowerCase()} to step on`)
              joinPod(i)
            }}
          >
            <cylinderGeometry args={[p.r + 0.15, p.r + 0.15, 2, 20]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
