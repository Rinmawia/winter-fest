import { get } from './store.ts'

/** How far the first picture of the fest has come. The scene writes it, the loading screen reads it. */
export const arrival = {
  /** Everything is in the scene, nothing drawn yet. */
  built: false,
  /** When the first picture was drawn, 0 before that. */
  drawnAt: 0,
  last: 0,
  /** Pictures in a row that came quickly. The first ones are slow, as the graphics card gets everything. */
  smooth: 0,
}

/** Called after every picture. */
export function drewFrame(now: number) {
  arrival.drawnAt ||= now
  arrival.smooth = now - arrival.last < 120 ? arrival.smooth + 1 : 0
  arrival.last = now
}

const SMOOTH = 8
/** A slow phone may never be quick enough, so after this long the picture counts as good. */
const SETTLE_MS = 3000
/** Without a connection the fest still opens, and its own notice says what is wrong. */
const OFFLINE_MS = 12_000
/** Whatever happens, nobody is kept out longer than this. */
const LIMIT_MS = 30_000

export interface Progress { done: number; text: string; ready: boolean }

/** `since` is when the loading screen came up. */
export function progress(now: number, since: number): Progress {
  const { conn } = get()
  const online = conn === 'online'
  const drawn = arrival.drawnAt > 0
  const settled = drawn && (arrival.smooth >= SMOOTH || now - arrival.drawnAt > SETTLE_MS)
  // Full, banned, an old page: the fest has a dialog for each, so make way for it
  const refused = !['connecting', 'online', 'offline'].includes(conn)
  return {
    done: 0.1 + (arrival.built ? 0.3 : 0) + (drawn ? 0.25 : 0) + (online ? 0.2 : 0) + (settled ? 0.15 : 0),
    text: !arrival.built ? 'Setting up the fest grounds…'
      : !drawn ? 'Turning on the lights…'
      : conn === 'offline' ? 'Connection lost. Reconnecting…'
      : !online ? 'Joining the fest…'
      : 'Almost there…',
    ready: refused || (settled && (online || now - since > OFFLINE_MS)) || now - since > LIMIT_MS,
  }
}
