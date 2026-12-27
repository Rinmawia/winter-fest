import { useFrame } from '@react-three/fiber'
import { type Speaker, plantedId, plantedKind, soundOf } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { reach } from '../lib/farSight.ts'
import { craftNow, myFloaty } from '../lib/river.ts'
import { get } from '../lib/store.ts'
import { serverNow } from '../lib/runtime.ts'
import { speakerAt, useSpeakers } from '../lib/speakers.ts'
import { Label } from './Players.tsx'
import { Bake } from './prims.tsx'
import { SpeakerBody } from './SpeakerBody.tsx'

/** Drawn this close, and its label only this close. */
const FAR = 70
const READ = 22
/** Two beats a second. Nobody knows the real beat of a YouTube video. */
const BEAT = 500
const ring = new THREE.RingGeometry(0.93, 1, 40).rotateX(-Math.PI / 2)

/** One planted speaker: it thumps while it plays, with rings of light running out over the ground. */
function One({ s: own, film }: { s: Speaker; film?: Speaker }) {
  // With a projector on beside it, it plays that sound
  const s = film ? { ...own, song: film.song, at: film.at, held: undefined } : own
  const root = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const rings = useRef<THREE.Group>(null!)
  const label = useRef<THREE.Group>(null!)
  const mats = useMemo(() => [0, 1].map(() => new THREE.MeshBasicMaterial({ color: '#ffb084', transparent: true, depthWrite: false, toneMapped: false })), [])
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  useFrame(({ camera }) => {
    const [x, y, z] = speakerAt(s, camera.position.x)
    const g = root.current
    g.position.set(x, y, z)
    const craft = s.on === undefined ? null : get().crafts.find((c) => c.id === s.on)
    g.rotation.y = craft ? craftNow(craft).ry : 0
    // A small one, or there is no room left for the feet
    g.scale.setScalar(craft ? 0.62 : 1)
    const d = g.position.distanceTo(camera.position)
    g.visible = d < reach(FAR)
    if (!g.visible) return
    // Its projector's label says it already
    label.current.visible = d < READ && !film && !(craft && craft.id === myFloaty()?.id)
    const now = serverNow()
    const on = s.song !== null && s.held === undefined && s.vol > 0 && now >= s.at
    const t = on ? ((now - s.at) % BEAT) / BEAT : 1
    const k = 1 + 0.09 * (1 - t) ** 3
    body.current.scale.set(k, 2 - k, k)
    rings.current.visible = on && d < 40
    if (rings.current.visible) mats.forEach((m, i) => {
      const u = ((now - s.at) / (BEAT * 4) + i / 2) % 1
      rings.current.children[i].scale.setScalar(0.5 + u * (1 + s.vol / 40))
      m.opacity = 0.55 * (1 - u)
    })
  })
  return (
    <group ref={root}>
      <group ref={body} rotation-y={s.ry}><Bake><SpeakerBody /></Bake></group>
      <group ref={rings} position-y={0.06}>{mats.map((m, i) => <mesh key={i} geometry={ring} material={m} />)}</group>
      <group ref={label}><Label text={s.song ? `♪ ${s.song.title.slice(0, 34)}${s.song.title.length > 34 ? '…' : ''}` : `${s.name}'s speaker`} subtitle={s.song ? `${s.name}'s speaker${s.held !== undefined ? ', paused' : ''}` : undefined} y={0.95} /></group>
    </group>
  )
}
export function Speakers() {
  const list = useSpeakers((s) => s.list)
  return list.filter((s) => plantedKind(s.id) === 'speaker').map((s) => {
    const p = list.find((x) => x.id === plantedId('projector', s.id))
    return <One key={s.id} s={s} film={p?.song && p.held === undefined && soundOf(p, [s]) ? p : undefined} />
  })
}
