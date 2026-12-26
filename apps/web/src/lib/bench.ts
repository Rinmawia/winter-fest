import { Anim, BENCHES, type Link, PhoneBit, hill, sizeOf, tallOf } from '@winter-fest/shared'
import { ents } from './runtime.ts'
import { get } from './store.ts'

/** Your hand-holding or carrying, if any, whichever end of it you are. */
export const held = () => { const s = get(); return s.links.find((l) => l.kind !== 'dance' && (l.leader === s.myId || l.follower === s.myId)) }

const size = (id: string) => sizeOf(tallOf(get().players[id]?.look))
/** How far apart two people holding hands stand or sit, in metres. */
export const handGap = (l: Link) => (0.74 * (size(l.leader) + size(l.follower))) / 2
/** 1 with the follower on the leader's left, or -1 when only the follower takes a selfie, so their right hand is free. */
export function handSwap(l: Link) {
  const selfie = (id: string) => ((get().players[id]?.phone ?? 0) & 3) === PhoneBit.selfie
  return selfie(l.follower) && !selfie(l.leader) ? -1 : 1
}

/** Who sits on each half of a bench, leaving out you and whoever you hold on to. */
export function benchHalves(b: (typeof BENCHES)[number]): [string | null, string | null] {
  const l = held()
  const at: [string | null, string | null] = [null, null]
  for (const e of ents.values()) {
    if (e.anim !== Anim.sit || e.id === l?.leader || e.id === l?.follower || Math.abs(e.pos.y - hill(b.x, b.z) - (b.y ?? 0) - 0.42) > 0.25) continue
    const dx = e.pos.x - b.x
    const dz = e.pos.z - b.z
    const along = dx * Math.cos(b.ry) - dz * Math.sin(b.ry)
    if (Math.abs(along) < 1.1 && Math.abs(dx * Math.sin(b.ry) + dz * Math.cos(b.ry)) < 0.35) at[along > 0 ? 1 : 0] ??= e.id
  }
  return at
}
/** Who keeps the seat when two want it: the lower one. Someone alone goes before a pair, and a pair counts as one. */
export function benchRank(id: string) {
  const l = get().links.find((l) => l.kind === 'hands' && (l.leader === id || l.follower === id))
  return l ? `1${l.leader}` : `0${id}`
}
