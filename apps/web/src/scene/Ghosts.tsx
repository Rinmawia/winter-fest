import { useFrame } from '@react-three/fiber'
import { GHOST, type GhostKind, type Haunt, type Met, TENTS, haunts, ghostly, hill, mayMeet, onRiverside, tonight } from '@winter-fest/shared'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { inMatch } from '../lib/actions.ts'
import { playAt } from '../lib/audio.ts'
import { loadLocal, saveLocal } from '../lib/cookies.ts'
import { drone } from '../lib/drone.ts'
import { seat } from '../lib/fun.ts'
import { nightAt, stepNight } from '../lib/hillNight.ts'
import { lonely } from '../lib/river.ts'
import { me, quake, serverNow } from '../lib/runtime.ts'
import { get, uiBusy } from '../lib/store.ts'

/**
 * The ghosts that wait on Sakawrhmuituai Tlang after dark (Rin, 2026-12-26). Where, is in shared/ghosts.ts. One stands
 * there all at once, screams or laughs, and comes at you. Run, and it follows for a while and its voice stays in the hills.
 * `?ghost` in the address puts one on every stretch, for trying it out, and `?ghost=laugh` only that kind.
 */
const ask = new URLSearchParams(location.search).get('ghost')

/** What a corner of the ghost does: hang there, blow like cloth, open with the mouth, or reach. */
const PART = { still: 0, cloth: 1, mouth: 2, arm: 3 }
const MOUTH_Y = 1.66
function shape(kind: GhostKind): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const add = (geo: THREE.BufferGeometry, color: string, part: number, alpha: (y: number) => number = () => 1) => {
    const g = geo.index ? geo.toNonIndexed() : geo
    const n = g.attributes.position.count
    // As it is on screen, like the sky's colors
    const v = parseInt(color.slice(1), 16)
    const c = [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]
    g.setAttribute('tone', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => c).flat(), 3))
    g.setAttribute('info', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [part, alpha(g.attributes.position.getY(i))]).flat(), 2))
    g.deleteAttribute('uv')
    parts.push(g)
    if (g !== geo) geo.dispose()
  }
  const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, y, z)
  /** A limb from one place to another. */
  const limb = (a: [number, number, number], b: [number, number, number], r0: number, r1: number) => {
    const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]
    const way = to.clone().sub(from)
    return new THREE.CylinderGeometry(r1, r0, way.length(), 7, 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
  }
  const [skin, cloth, hair, dark] = ['#c3ccc6', '#aab4b6', '#0b0c10', '#040305']
  // The gown, torn at its hem, which is not quite there
  const gown = new THREE.LatheGeometry([[0.07, 1.6], [0.2, 1.52], [0.24, 1.36], [0.2, 1.1], [0.27, 0.8], [0.35, 0.5], [0.42, 0.2], [0.46, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 22)
  const p = gown.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const a = Math.atan2(z, x)
    // Folds, deeper further down, and longer in some places than in others
    const k = 1 + 0.16 * (1 - y / 1.6) * Math.sin(a * 9)
    p.setXYZ(i, x * k, y - (y < 0.1 ? 0.18 * Math.sin(a * 5) + 0.1 * Math.sin(a * 11) : 0), z * k * 0.8)
  }
  gown.computeVertexNormals()
  add(gown, cloth, PART.cloth, (y) => Math.max(0, Math.min(1, (y + 0.05) / 0.75)))
  // A long face with holes for eyes
  add(limb([0, 1.5, 0], [0, 1.68, 0.02], 0.06, 0.055), skin, PART.still)
  add(ball(0.17, 0, 1.79, 0.03, 0.88, 1.22, 0.95), skin, PART.still)
  for (const s of [-1, 1]) {
    add(ball(0.05, s * 0.063, 1.835, 0.158, 1.02, 1.3, 0.62), dark, PART.still)
    add(ball(0.011, s * 0.063, 1.83, 0.192), '#ffffff', PART.still)
  }
  if (kind === 'scream') add(ball(0.05, 0, MOUTH_Y, 0.15, 0.95, 1, 0.7), dark, PART.mouth)
  else {
    // From ear to ear, with teeth
    add(new THREE.TorusGeometry(0.088, 0.024, 6, 14, Math.PI * 0.86).rotateZ(Math.PI * 1.07).scale(1, 0.9, 1).rotateX(-0.12).translate(0, 1.742, 0.145), dark, PART.still)
    for (let i = -4; i <= 4; i++) { const a = -Math.PI / 2 + i * 0.27; add(new THREE.BoxGeometry(0.013, 0.02, 0.01).rotateZ(a + Math.PI / 2).translate(Math.cos(a) * 0.088, 1.742 + Math.sin(a) * 0.079, 0.17 - Math.abs(i) * 0.005), '#d8d6c4', PART.still) }
  }
  // Hair over the back of the head and down to the waist, some of it across the face
  add(new THREE.SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(1, 1.24, 1.1).rotateX(-0.42).translate(0, 1.815, -0.005), hair, PART.still)
  for (let i = 0; i < 17; i++) {
    const a = Math.PI * (0.02 + (i / 16) * 0.96)
    const [x, z] = [Math.cos(a) * 0.185, -Math.sin(a) * 0.17 + 0.06]
    const long = 0.75 + 0.22 * Math.sin(i * 2.4)
    add(limb([x * 0.95, 1.86, z], [x * 1.25, 1.86 - long, z * 1.25 + 0.03], 0.05, 0.008), hair, PART.cloth)
  }
  for (const [x, l] of [[-0.12, 0.5], [0.125, 0.62], [0.03, 0.2]]) add(limb([x * 0.7, 1.97, 0.12], [x * 1.12, 1.94 - l, 0.19], 0.02, 0.005), hair, PART.cloth)
  // Arms that are too long, and what it has for fingers
  for (const s of [-1, 1]) {
    const [elbow, hand]: [number, number, number][] = [[s * 0.33, 1.33, 0.3], [s * 0.2, 1.42, 0.74]]
    add(limb([s * 0.17, 1.47, 0], elbow, 0.075, 0.085), cloth, PART.arm)
    add(limb(elbow, [s * 0.255, 1.385, 0.55], 0.085, 0.12), cloth, PART.arm)
    add(limb(elbow, hand, 0.032, 0.024), skin, PART.arm)
    for (let i = 0; i < 5; i++) {
      const out = (i - 2) * 0.034
      const knuckle: [number, number, number] = [hand[0] + out, hand[1] + 0.035 - Math.abs(i - 2) * 0.008, hand[2] + 0.1]
      add(limb(hand, knuckle, 0.015, 0.011), skin, PART.arm)
      add(limb(knuckle, [knuckle[0] + out * 0.5, knuckle[1] - 0.07, knuckle[2] + 0.1], 0.011, 0.002), i % 2 ? '#8a8f86' : '#6f746c', PART.arm)
    }
  }
  const all = mergeGeometries(parts)
  for (const g of parts) g.dispose()
  all.computeBoundingSphere()
  return all
}
const ghostMat = () => new THREE.ShaderMaterial({
  transparent: true,
  uniforms: { t: { value: 0 }, k: { value: 0 }, wide: { value: 1 } },
  vertexShader: `
    uniform float t, wide; attribute vec3 tone; attribute vec2 info; varying vec3 c, n, e; varying float a;
    void main(){
      vec3 p = position;
      float low = clamp((1.7 - p.y) / 1.7, 0., 1.);
      if (info.x == 1.) { p.x += sin(t * 3.1 + p.y * 5. + p.z * 4.) * .07 * low; p.z += (sin(t * 2.3 + p.y * 4. + p.x * 5.) * .06 - .16 * low) * low; }
      if (info.x == 2.) p.y = ${MOUTH_Y} + (p.y - ${MOUTH_Y}) * wide - (wide - 1.) * .03;
      if (info.x == 3.) p.y += sin(t * 9. + p.x * 6.) * .05 * p.z;
      c = tone; a = info.y; n = normalMatrix * normal;
      vec4 v = modelViewMatrix * vec4(p, 1.); e = -v.xyz;
      gl_Position = projectionMatrix * v;
    }`,
  // Lit from above by the moon, with a cold edge, so that it stands out from the night by itself
  fragmentShader: `
    uniform float k; varying vec3 c, n, e; varying float a;
    void main(){
      vec3 m = normalize(n); float side = 1. - abs(dot(m, normalize(e)));
      gl_FragColor = vec4(c * (.5 + .4 * m.y + .28 * m.z) + vec3(.35, .5, .62) * pow(side, 3.) * .55 * step(.2, c.r), a * k);
    }`,
})

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const WAIT_MS = 320
/** How long it stays when you do not run, and how long it follows when you do. */
const STAY_MS = 3600
const CHASE_MS = 6500
const LEAVE_MS = 420
const spot = new THREE.Vector3()
const ahead = new THREE.Vector3()
interface Seen { h: Haunt; at: number; from: { x: number; z: number }; fled: number; leaving: number; side: number; pos: THREE.Vector3 }

export function Ghosts() {
  const figures = useMemo(() => {
    const m = ghostMat()
    return Object.fromEntries((['scream', 'laugh'] as const).map((k) => {
      const f = new THREE.Mesh(shape(k), m)
      f.visible = false
      f.renderOrder = 2
      return [k, f]
    })) as Record<GhostKind, THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>
  }, [])
  useEffect(() => () => { for (const f of Object.values(figures)) { f.geometry.dispose(); f.material.dispose() } }, [figures])
  const s = useMemo(() => ({ seen: null as Seen | null, rest: 0, met: loadLocal<Met | null>('ghosts', null), walked: 0, was: new THREE.Vector3(), echo: null as { kind: GhostKind; from: number; next: number } | null }), [])

  useFrame(({ camera }, dt) => {
    const now = performance.now()
    stepNight(camera.position)
    const { pos } = me
    // Only whoever wanders about: a few steps in the last moments, on foot or on wheels
    const step = Math.hypot(pos.x - s.was.x, pos.z - s.was.z)
    s.was.copy(pos)
    s.walked = step > 3 ? 0 : Math.min(8, s.walked * Math.exp(-dt / 2) + step)

    // Its voice in the hills, from another side each time, further away and duller
    const e = s.echo
    if (e && now > e.next) {
      const k = (now - e.from) / GHOST.echoMs
      if (k >= 1 || pos.z < 84) s.echo = null
      else {
        const a = Math.random() * Math.PI * 2
        const r = 12 + 22 * k
        playAt(Math.random() < 0.75 ? e.kind : 'laugh', pos.x + Math.sin(a) * r, pos.y + 4, pos.z + Math.cos(a) * r, { vol: 0.6 * (1 - k) ** 1.3 + 0.05, ref: 10, pace: 0.95 - 0.25 * k - Math.random() * 0.08, dull: 2600 - 1900 * k, hills: 1 })
        e.next = now + 2300 + Math.random() * 1500 + k * 1200
      }
    }

    if (!s.seen) {
      if (now < s.rest || s.walked < 2.5 || nightAt(pos) < 0.5 || uiBusy() || get().phone || drone.on || seat.on || inMatch(get())) return
      // Down at the river there are more of them, and more still for whoever walks there alone
      const river = onRiverside(pos.x, pos.z, 1)
      const alone = river && lonely(GHOST.lone)
      if (ask === null) {
        const met = tonight(s.met, serverNow(), Math.random())
        // Kept at once, or a night without ghosts would be drawn again when the page is opened again
        if (met !== s.met) saveLocal('ghosts', (s.met = met))
        if (!mayMeet(met, serverNow(), ghostly(river, alone))) return
      }
      camera.getWorldDirection(ahead)
      const { camps } = get()
      const there = haunts(serverNow(), ask !== null).find((h) => {
        if (h.alone && !alone) return false
        // Not halfway through somebody's tent
        if (camps.some((c) => Math.hypot(c.x - h.x, c.z - h.z) < TENTS[c.size].r + 0.8)) return false
        const [dx, dz] = [h.x - pos.x, h.z - pos.z]
        const d = Math.hypot(dx, dz)
        if (d < GHOST.touch) return true
        return d < GHOST.near && (dx * ahead.x + dz * ahead.z) / d / (Math.hypot(ahead.x, ahead.z) || 1) > 0.8
      })
      if (!there) return
      const h = ask === 'laugh' || ask === 'scream' ? { ...there, kind: ask as GhostKind } : there
      s.seen = { h, at: now, from: { x: pos.x, z: pos.z }, fled: 0, leaving: 0, side: 0, pos: new THREE.Vector3(h.x, hill(h.x, h.z), h.z) }
      if (ask !== null) s.rest = now + 15_000
      else {
        s.met = { ...s.met!, count: s.met!.count + 1, at: serverNow() }
        saveLocal('ghosts', s.met)
      }
      s.echo = null
      playAt(h.kind, h.x, s.seen.pos.y + 1.7, h.z, { vol: 0.8, ref: 9, hills: 0.55 })
      quake.k = Math.max(quake.k, 0.9)
    }

    const g = s.seen
    const f = figures[g.h.kind]
    const age = now - g.at
    // It comes at your shoulder, on the side it is on: straight ahead your own head would hide it from the camera
    camera.getWorldDirection(ahead)
    const flat = Math.hypot(ahead.x, ahead.z) || 1
    const [rx, rz] = [-ahead.z / flat, ahead.x / flat]
    g.side ||= (g.pos.x - pos.x) * rx + (g.pos.z - pos.z) * rz < 0 ? -1 : 1
    const [dx, dz] = [pos.x + rx * g.side * 1.15 - g.pos.x, pos.z + rz * g.side * 1.15 - g.pos.z]
    const d = Math.hypot(dx, dz) || 1
    if (!g.fled && !g.leaving && age > 500 && Math.hypot(pos.x - g.from.x, pos.z - g.from.z) > GHOST.fled) {
      g.fled = now
      s.echo = { kind: g.h.kind, from: now, next: now + 1500 }
    }
    // Slower than whoever runs, and never closer than an arm's length
    const pace = age < WAIT_MS ? 0 : g.fled ? 4.6 : 13
    const go = Math.min(pace * dt, Math.max(0, d - 0.9))
    g.pos.x += (dx / d) * go
    g.pos.z += (dz / d) * go
    g.pos.y = hill(g.pos.x, g.pos.z)
    const tooFar = Math.hypot(pos.x - g.pos.x, pos.z - g.pos.z) > 24
    if (!g.leaving && (tooFar || age > 25_000 || (g.fled ? now - g.fled > CHASE_MS : age > STAY_MS))) {
      g.leaving = now
      if (!g.fled) playAt('laugh', g.pos.x, g.pos.y + 2, g.pos.z, { vol: 0.35, pace: 0.72, dull: 1500, hills: 1 })
    }
    const gone = g.leaving ? (now - g.leaving) / LEAVE_MS : 0
    if (gone >= 1) {
      f.visible = false
      s.seen = null
      return
    }
    const t = now / 1000
    spot.copy(g.pos)
    spot.y += 0.16 + 0.05 * Math.sin(t * 2.6)
    // Who stood their ground gets it in the face, unless they asked for less motion
    if (g.leaving && !g.fled && !calm.matches) spot.lerp(ahead.copy(camera.position).setY(camera.position.y - 2.05), gone * gone * 0.86)
    f.visible = true
    f.position.copy(spot)
    const w = g.leaving && !g.fled ? 1 : 0.25
    f.rotation.set(0, Math.atan2(camera.position.x * w + pos.x * (1 - w) - spot.x, camera.position.z * w + pos.z * (1 - w) - spot.z), 0)
    // Its head and body jerk, which no living thing does
    const jerk = Math.floor(now / 70)
    f.rotation.z = 0.09 * Math.sin(jerk * 12.9) * (age < 1600 ? 1 : 0.35)
    f.rotation.x = age < WAIT_MS ? 0 : 0.16
    f.scale.setScalar(1.2)
    if (import.meta.env.DEV) (window as unknown as { __ghost: unknown }).__ghost = () => s.seen && { age: Math.round(performance.now() - g.at), d: +d.toFixed(1), fled: !!g.fled, leaving: !!g.leaving }
    const u = f.material.uniforms
    u.t.value = t % 1000
    u.wide.value = 1.25 + 1.1 * Math.max(0, 1 - age / 2600) + 0.12 * Math.sin(t * 38)
    u.k.value = Math.min(1, age / 60) * (0.93 + 0.07 * Math.sin(jerk * 7.1)) * (g.fled ? 1 - gone : 1 - gone ** 8)
  })
  return <>{Object.entries(figures).map(([k, f]) => <primitive key={k} object={f} />)}</>
}
