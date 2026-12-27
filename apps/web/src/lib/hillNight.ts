import { FALLS, WATER, onRiverside, toStream, TLANG, TLANG_GATE, burning, fireOf, hill } from '@winter-fest/shared'
import type * as THREE from 'three'
import { bed, burstAt, keepSound, playAt, soundOut } from './audio.ts'
import type { Made } from './hillVoice.worker.ts'
import { serverNow } from './runtime.ts'
import { sky } from './sky.ts'
import { get } from './store.ts'

/** The night on Sakawrhmuituai Tlang for the ear (Rin, 2026-12-26): crickets and air in the trees, owls, and whoever else is awake in the woods. */
let asked = false
/** Has the sounds made, once, when somebody first comes near the hill. */
export function wakeHill() {
  if (asked || !soundOut()) return
  asked = true
  const w = new Worker(new URL('./hillVoice.worker.ts', import.meta.url), { type: 'module' })
  w.onmessage = ({ data }: MessageEvent<Made | null>) => {
    if (data) keepSound(data.name, data.data, data.rate)
    else w.terminate()
  }
  w.postMessage(0)
}

const between = (a: number, b: number) => a + Math.random() * (b - a)
/** Who calls: how often (seconds), how far off (metres), how loud, and how much of it the hills give back. */
const CALLS = [
  { name: 'hoot', every: [11, 26], far: [14, 34], vol: 0.6, hills: 0.4, up: 6 },
  { name: 'nightjar', every: [24, 60], far: [16, 36], vol: 0.45, hills: 0, up: 0.5 },
  { name: 'gecko', every: [40, 90], far: [14, 30], vol: 0.4, hills: 0, up: 4 },
  { name: 'deer', every: [55, 130], far: [45, 80], vol: 0.8, hills: 0.8, up: -12 },
  { name: 'twig', every: [22, 60], far: [7, 14], vol: 0.35, hills: 0, up: 0 },
] as const
const due = new Map<string, number>()
/** An owl that heard another and answers it. */
let answer: { at: number; x: number; y: number; z: number } | null = null
const STEP_MS = 200
let last = 0

/** How much of a night it is at a place on the hill, 0 to 1: nothing by day or down at the fest. */
export function nightAt(p: { x: number; z: number }) {
  // The hill begins at its gate, and is only south of the park
  if (p.z < TLANG_GATE.z || (p.x > TLANG.x1 + 25 && !onRiverside(p.x, p.z, 25)) || p.x < TLANG.x0 - 60) return 0
  return Math.min(1, (p.z - TLANG_GATE.z) / 22) * Math.max(0, Math.min(1, (sky.dark - 0.35) / 0.5))
}

/** Every frame, from where the camera is. */
export function stepNight(eye: THREE.Vector3) {
  const now = performance.now()
  if (now - last < STEP_MS) return
  last = now
  const night = nightAt(eye)
  if (night > 0 || (eye.z > TLANG_GATE.z - 25 && Math.abs(eye.x - TLANG_GATE.x) < 40) || onRiverside(eye.x, eye.z, 10)) wakeHill()
  water(eye)
  // They keep quiet in the rain
  const calm = night * (1 - 0.85 * sky.rain)
  const high = Math.min(1, Math.max(0, (eye.y - 10) / 28))
  bed('crickets', 0.085 * calm * (1 - 0.35 * high))
  bed('wind', night * (0.05 + 0.11 * high) * Math.min(1.8, 0.7 + sky.wind / 15))
  crackle(eye)
  if (calm < 0.3) { due.clear(); answer = null; return }
  if (answer && now > answer.at) {
    playAt('hoot2', answer.x, answer.y, answer.z, { vol: 0.5 * calm, ref: 9, pace: 1.14, hills: 0.4 })
    answer = null
  }
  for (const c of CALLS) {
    const at = due.get(c.name)
    // The first owl calls soon after one arrives
    if (at === undefined) { due.set(c.name, now + between(c.name === 'hoot' ? 3 : c.every[0] / 2, c.name === 'hoot' ? 7 : c.every[1]) * 1000); continue }
    if (now < at) continue
    due.set(c.name, now + between(c.every[0], c.every[1]) * 1000)
    if (document.hidden) continue
    const spot = () => {
      const [a, r] = [between(0, Math.PI * 2), between(c.far[0], c.far[1])]
      const [x, z] = [eye.x + Math.sin(a) * r, eye.z + Math.cos(a) * r]
      return { x, y: Math.max(hill(x, z), eye.y - 25) + c.up, z }
    }
    const p = spot()
    playAt(c.name, p.x, p.y, p.z, { vol: c.vol * calm, ref: 9, pace: between(0.95, 1.05), hills: c.hills })
    if (c.name === 'hoot' && Math.random() < 0.55) answer = { ...spot(), at: now + between(3200, 5200) }
  }
}

/** The river and its waterfall, day and night, louder the nearer they are. */
function water(eye: THREE.Vector3) {
  const by = onRiverside(eye.x, eye.z, 12) || onRiverside(eye.x, eye.z, 40) && eye.y < 25
  const up = Math.max(0, eye.y - WATER - 2)
  bed('river', by ? 0.16 / (1 + (Math.hypot(Math.max(0, toStream(eye.x, eye.z).out), up) / 7) ** 2) : 0)
  const far = Math.hypot(eye.x - FALLS.x, eye.z - FALLS.z, up)
  bed('falls', far < 130 ? 0.4 / (1 + (far / 13) ** 2) : 0)
}

/** Camp fires close by pop and crackle, by day as well. */
function crackle(eye: THREE.Vector3) {
  for (const c of get().camps) {
    const f = fireOf(c)
    if (Math.hypot(f.x - eye.x, f.z - eye.z) > 16 || !burning(c, serverNow()) || Math.random() > 0.45) continue
    burstAt(f.x, hill(f.x, f.z) + 0.3, f.z, between(0.02, 0.06), between(1400, 4200), between(0.05, 0.3))
  }
}
