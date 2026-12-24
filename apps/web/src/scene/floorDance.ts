import { Anim } from '@winter-fest/shared'

const s = Math.sin
/** Four looks to strike, one every half second: both arms, legs, head and which way the body turns. */
const STRIKES = [
  [-2.9, -0.4, 0.2, -1.1, 0, -0.25, 0, 0.45, -0.2, -0.5, 0.15, 0.12, 0], [-1.6, -2.5, 1.15, 0.5, -0.3, 0.1, -0.05, -0.4, 0, 0.6, -0.1, 0.16, 0.05],
  [-0.3, -2.95, 1.2, -0.15, 0.15, -0.2, 0, -0.55, -0.25, 0.4, -0.15, 0.1, -0.08], [-2.4, -2.4, -0.45, 0.45, -0.35, -0.35, -0.12, 0.2, 0.1, 0, 0.2, 0.2, 0.05],
]
/**
 * The moves of the dance floor in the street, as the numbers Avatar.tsx turns into a pose:
 * [armL.x, armR.x, armL.z, armR.z, legL.x, legR.x, body.y, body.yaw, head.x, head.yaw, head.tilt, leg spread, body lean].
 */
export function floorPose(a: number, t: number, p: number[]): number[] {
  switch (a) {
    case Anim.cheraw: {
      // Light hops in and out between the bamboo poles, hands low at the sides, turning a little each way
      const b = s(t * 8)
      const out = s(t * 4) > 0 ? 0.3 : 0.02
      return [-0.3 + b * 0.12, -0.3 - b * 0.12, 0.55 + out * 0.4, -0.55 - out * 0.4, Math.max(0, b) * -0.65, Math.max(0, -b) * -0.65, Math.abs(b) * 0.13, s(t * 2) * 0.55, -0.05, 0, s(t * 4) * 0.08, out, 0.02]
    }
    case Anim.running: {
      const w = s(t * 9)
      return [-1.15 - w * 0.75, -1.15 + w * 0.75, 0.15, -0.15, -0.25 + w * 0.95, -0.25 - w * 0.95, Math.abs(Math.cos(t * 9)) * 0.12, 0, 0.05, 0, 0, 0.03, 0.16]
    }
    case Anim.moonwalk: {
      // Gliding heels, one hand at the hat, looking down
      const w = s(t * 5)
      return [w * 0.35, -2.35, 0.2, 0.55, w * 0.62, -w * 0.62, Math.max(0, s(t * 10)) * 0.03, -0.75, 0.3, 0.35, 0.1, 0, -0.1]
    }
    case Anim.twist: {
      const w = s(t * 7)
      const low = (s(t * 1.4) + 1) / 2
      return [-1.05 + w * 0.35, -1.05 - w * 0.35, 0.45, -0.45, -low * 0.35, -low * 0.35, -low * 0.08, w * 0.75, 0, -w * 0.55, w * 0.06, 0.14, low * 0.12]
    }
    case Anim.armWave:
      // The wave runs in at one hand and out at the other
      return [-0.1, -0.1, 1.5 + s(t * 5) * 0.5, -1.5 + s(t * 5 - 1.7) * 0.5, s(t * 2.5) * 0.12, -s(t * 2.5) * 0.12, Math.abs(s(t * 5)) * 0.04, s(t * 2.5) * 0.18, 0, s(t * 5) * 0.4, s(t * 5 - 0.8) * 0.16, 0.12, 0]
    case Anim.vogue: return STRIKES[Math.floor(t * 2) % STRIKES.length].slice()
    case Anim.bodyRoll: {
      const w = t * 4
      return [-2.6 + s(w) * 0.35, -2.6 + s(w) * 0.35, 0.25 + s(w * 0.5) * 0.25, -0.25 + s(w * 0.5) * 0.25, s(w + 2) * 0.16, s(w + 2) * 0.16, s(w + 1) * 0.04 - 0.02, s(w * 0.5) * 0.35, s(w + 1.2) * 0.35, 0, 0, 0.1, s(w) * 0.24]
    }
    case Anim.kicks: {
      // Down low with folded arms, one leg after the other shooting out
      const w = s(t * 7)
      return [-1.35, -1.35, -0.62, 0.62, w > 0 ? -1.5 : -0.35, w > 0 ? -0.35 : -1.5, -0.3 + Math.abs(w) * 0.12, w * 0.12, -0.1, 0, 0, 0.1, -0.08]
    }
    // Upside down on the head, round and round, legs open
    case Anim.headspin: return [-2.7, -2.7, 0.75, -0.75, s(t * 3) * 0.5, -s(t * 3) * 0.5, 1.72, t * 8, 0, 0, 0, 0.45 + s(t * 4) * 0.12, Math.PI]
    case Anim.dab: {
      const up = s(t * 3.2) > 0
      const nod = Math.abs(s(t * 6.4)) * 0.05
      return up ? [-0.35, -2.05, 2.15, 0.85, 0.1, -0.15, nod, 0.25, 0.42, -0.5, -0.25, 0.14, 0.1] : [-2.05, -0.35, -0.85, -2.15, -0.15, 0.1, nod, -0.25, 0.42, 0.5, 0.25, 0.14, 0.1]
    }
  }
  return p
}
