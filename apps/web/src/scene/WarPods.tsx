import { POD_NAMES, SIDE_NAMES, TEAMS, lobbyReady } from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import { drone } from '../lib/drone.ts'
import { aiming } from '../lib/actions.ts'
import { PODS, POD_REACH, joinPod, podDist, podSeat } from '../lib/pods.ts'
import { cam, serverNow } from '../lib/runtime.ts'
import { get, toast, uiBusy, useStore } from '../lib/store.ts'
import { Bake, Box, fitText, makeCanvas } from './prims.tsx'
import { useFestFrame } from './Areas.tsx'

const SIDE = [TEAMS[0].color, TEAMS[1].color] as const

/** What a pod's board says now. The lobby panel says the same about your own pod. */
export function podStatus(i: number) {
  const { war, players } = get()
  const l = war.lobbies[i]
  const n = PODS[i].n
  const counts = l.sides.map((s) => s.length)
  const left = Math.max(0, Math.ceil((l.startAt - serverNow()) / 1000))
  const busy = war.phase !== 'idle'
  const host = l.host ? `Hosted by ${players[l.host]?.name ?? 'a player'}` : 'Tap a side to host'
  const when = l.startAt
    ? left > 0 ? `Starts in ${left}s` : busy ? 'Next up, after this match' : 'Starting'
    : !l.host ? 'Free to play' : !lobbyReady(l) ? `Needs a player on ${counts[0] ? SIDE_NAMES[1] : SIDE_NAMES[0]}` : 'Waiting for the host to start'
  return { counts, n, host, when, hot: l.startAt > 0, full: counts.every((c) => c >= n) }
}

/** A floating board over each pod: the match size, both sides' seats, who hosts and the countdown. */
function PodBoard({ i }: { i: number }) {
  const p = PODS[i]
  const cv = useMemo(() => makeCanvas(640, 360), [])
  const drawn = useRef('')
  const acc = useRef(1)
  useFestFrame((_, dt) => {
    acc.current += dt
    if (acc.current < 0.25) return
    acc.current = 0
    const s = podStatus(i)
    const key = [s.counts.join(','), s.host, s.when].join('|')
    if (drawn.current === key) return
    drawn.current = key
    const { g, tex } = cv
    g.clearRect(0, 0, 640, 360)
    g.fillStyle = '#0a1d19e8'
    g.strokeStyle = s.hot ? '#ffc58a' : '#ffffff55'
    g.lineWidth = 5
    g.beginPath(); g.roundRect(6, 6, 628, 348, 34); g.fill(); g.stroke()
    g.fillStyle = '#ffffff'
    fitText(g, `${POD_NAMES[i]} Gel Blaster`, 320, 50, 560, 56, 46)
    // Each side and its seats
    for (const side of [0, 1]) {
      const x0 = side ? 330 : 30
      g.fillStyle = `${SIDE[side]}26`
      g.beginPath(); g.roundRect(x0, 92, 280, 128, 22); g.fill()
      g.fillStyle = SIDE[side]
      fitText(g, SIDE_NAMES[side], x0 + 140, 122, 250, 40, 34)
      g.fillStyle = '#ffffff'
      fitText(g, `${s.counts[side]} / ${s.n}`, x0 + 140, 180, 250, 60, 52)
    }
    g.fillStyle = '#b3c9c1'
    fitText(g, s.host, 320, 252, 580, 36, 30, 600)
    g.fillStyle = s.hot ? '#ff9a3d33' : '#ffffff14'
    g.beginPath(); g.roundRect(60, 282, 520, 58, 29); g.fill()
    g.fillStyle = s.hot ? '#ffc58a' : '#dcebe5'
    fitText(g, s.when, 320, 312, 480, 40, 32, 700)
    tex.needsUpdate = true
  })
  return (
    <sprite position={[p.x, 3.3, p.z]} scale={[2.6, 1.46, 1]} renderOrder={4} raycast={() => null}>
      <spriteMaterial map={cv.tex} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  )
}

/** The three pods by the arcade. Tap a side to sit on it; that side is your team. */
export function Pods() {
  const lobbies = useStore((s) => s.war.lobbies)
  return (
    <group>
      <Bake k="pods3">
        {PODS.map((p, i) => (
          <group key={i}>
            <Box s={[p.sideW * 2 + 0.8, 0.12, p.depth + 0.4]} at={[p.x, 0.06, p.z]} c="#1b2533" />
            {p.sides.map((x, side) => <Box key={side} s={[p.sideW, 0.06, p.depth]} at={[x, 0.14, p.z]} c={side ? '#4a2c22' : '#1f4a44'} glow={0.15} />)}
            <Box s={[0.12, 0.1, p.depth + 0.2]} at={[p.x, 0.2, p.z]} c="#e8eef2" glow={0.4} />
          </group>
        ))}
      </Bake>
      {PODS.map((p, i) => (
        <group key={i}>
          {p.sides.map((_, side) => Array.from({ length: p.n }, (_, k) => {
            const at = podSeat(i, side, k)
            const taken = k < lobbies[i].sides[side].length
            return <mesh key={`${side}${k}`} position={[at.x, 0.19, at.z]} rotation-x={-Math.PI / 2}><circleGeometry args={[0.2, 20]} /><meshBasicMaterial color={taken ? SIDE[side] : '#33504b'} toneMapped={false} /></mesh>
          }))}
          <PodBoard i={i} />
          {/* Tap or click a side of the pod to sit on it */}
          {p.sides.map((x, side) => (
            <mesh
              key={side}
              position={[x, 1, p.z]}
              visible={false}
              onClick={(e) => {
                if (e.delta > 8 || uiBusy() || drone.on || cam.photo || aiming()) return
                e.stopPropagation()
                if (podDist(i, side) > POD_REACH) return toast(`Walk up to the ${POD_NAMES[i]} pod to pick a side`)
                joinPod(i, side)
              }}
            >
              <boxGeometry args={[p.sideW, 2, p.depth]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}
