import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { me } from '../lib/runtime.ts'
import { get } from '../lib/store.ts'
import { stepStallMusic } from '../lib/stallMusic.ts'

const v = new THREE.Vector3()
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

/**
 * Pins the interaction label to the thing it is about. Every frame the label's anchor in the world is
 * projected to the screen, and the label floats there with a little tail pointing down at it, a bit
 * smaller further away. When the anchor is behind you or off screen, the label docks at the bottom.
 */
export function PromptPin() {
  useFrame(({ camera, size }) => {
    const el = document.getElementById('prompt3d')
    const p = get().prompt
    if (!el || !p) return
    const [x, y, z] = p.at ?? [me.pos.x, me.pos.y + 2.4, me.pos.z]
    v.set(x, y, z)
    const dist = v.distanceTo(camera.position)
    v.project(camera)
    if (v.z > 1 || Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.02) {
      if (!el.classList.contains('docked')) { el.classList.add('docked'); el.style.transform = '' }
      return
    }
    el.classList.remove('docked')
    const sx = clamp(((v.x + 1) / 2) * size.width, 90, size.width - 90)
    const sy = clamp(((1 - v.y) / 2) * size.height, 120, size.height - 150)
    const k = clamp(8 / Math.max(0.5, dist), 0.72, 1.1)
    el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%) scale(${k.toFixed(3)})`
  }, 1)
  return null
}

/** Stall music follows you around the market, a few times a second. */
export function StallTunes() {
  let acc = 0
  useFrame((_, dt) => {
    acc += dt
    if (acc < 0.25) return
    acc = 0
    stepStallMusic()
  })
  return null
}
