import { PILE, PLAYER_R, type PileThing, RN_LAP, hill, inKawnchei, lapsTo } from '@winter-fest/shared'
import { loadLocal, saveLocal } from './cookies.ts'
import { send } from './net.ts'
import { get, set } from './store.ts'

/** The secondhand pile on the road in Ramhlun North, there while it is a No Vehicle Zone. See pile.ts in shared for what is in it. */
export interface MyPile { things: PileThing[]; at: number; next: number }

export function openPile() {
  send({ t: 'pile' })
  set({ modal: { k: 'pile' } })
}

/** What was swiped away already, so closing the pop-up or the page does not heap it all up again. */
export const goneFrom = (at: number): number[] => {
  const was = loadLocal<{ at: number; gone: number[] }>('pile', { at: 0, gone: [] })
  return was.at === at ? was.gone : []
}
export const keepGone = (at: number, gone: number[]) => saveLocal('pile', { at, gone })

/** The heap and its seller are solid, in metres from the middle of the space. They face north. */
export const HEAP = { x: 0.9, z: 0, r: 1.75 }
export const SELLER = { x: -2.5, z: -0.5 }
const SOLID = [HEAP, { ...SELLER, r: 0.3 }]
/** Keeps you from walking through them. */
export function roundPile(p: { x: number; z: number }) {
  if (!get().noVehicles || !inKawnchei(p.z)) return
  const px = PILE.x + lapsTo(PILE.x, p.x) * RN_LAP
  for (const s of SOLID) {
    const dx = p.x - px - s.x
    const dz = p.z - PILE.z - s.z
    const d = Math.hypot(dx, dz)
    const out = s.r + PLAYER_R
    if (d >= out || d < 0.001) continue
    p.x += (dx / d) * (out - d)
    p.z += (dz / d) * (out - d)
  }
}
export const PILE_Y = hill(PILE.x)
