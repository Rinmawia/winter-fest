import { PRO_CAMERA } from '@winter-fest/shared'
import { cam } from './runtime.ts'
import { get } from './store.ts'

/** How far the phone camera zooms, out and in. `tele` is with the telephoto lens of the professional camera. */
export const LENS = { min: 0.8, max: 2, tele: 10, /** From a kite: closer to whoever holds its string. */ kite: 5 } as const
/** The telephoto lens is on the back camera only: at arm's length it would show nothing but a nose. */
export const longest = () => (cam.kite ? LENS.kite : !cam.selfie && get().owned.includes(PRO_CAMERA) ? LENS.tele : LENS.max)
export const setLens = (k: number) => (cam.lens = Math.max(LENS.min, Math.min(longest(), k)))
