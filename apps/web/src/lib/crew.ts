import type { ServerMsg } from '@winter-fest/shared'

/** Ten times a second news of a Frost Invaders run goes straight to the game on screen, not through the store. */
export const crewNews: { hear: ((m: Extract<ServerMsg, { t: 'inv' }>) => void) | null } = { hear: null }
