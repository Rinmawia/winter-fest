import { dice } from '@winter-fest/shared'
import { serverNow } from './runtime.ts'

/** The stars over the fest. They are the same for everyone, so somebody can point at one. */
export const STARS = 700
/** The way to star `i`, as a unit vector. */
export function starWay(i: number): [number, number, number] {
  const y = 0.06 + 0.94 * dice(i, 80)
  const a = dice(i, 81) * Math.PI * 2
  const r = Math.sqrt(1 - y * y)
  return [Math.cos(a) * r, y, Math.sin(a) * r]
}
/** How bright it is, 0 to 1. */
export const starGlow = (i: number) => dice(i, 82) ** 5

/** The brightest ones high enough to point at from the ground. */
const SHOWN = Array.from({ length: STARS }, (_, i) => i).filter((i) => starWay(i)[1] > 0.75).sort((a, b) => starGlow(b) - starGlow(a)).slice(0, 8).map(starWay)
const SHOW_MS = 9000
/** The star to point at now. After a while it is another one, and a pair points at the same. */
export const starNow = () => SHOWN[Math.floor(serverNow() / SHOW_MS) % SHOWN.length]
