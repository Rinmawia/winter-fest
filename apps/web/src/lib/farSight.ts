import { drone } from './drone.ts'
import { filming } from './filming.ts'
import { get } from './store.ts'

/**
 * Flying the drone with Realistic on, or in a film from up high, everything is drawn as far as one can see (Rin, 2026-12-28): nothing goes
 * for being small or far away. Mist, haze, rain and snow stay as they are for everybody (Rin, same day). Everybody else keeps the short distances, which are what
 * keeps the game quick.
 */
export const farSight = () => (drone.on || filming.far) && get().quality === 'ultra'
/** How far off something is still drawn: `usual` metres, or `far` with far sight. */
export const reach = (usual: number, far = Infinity) => (farSight() ? far : usual)
