/**
 * Gel Blaster War: a timed match between two teams, entered with a ticket. The ticket is the price of
 * a game, like at an arcade. There is no prize in coins, so it never becomes a bet.
 */
export const WAR = { ticket: 20, min: 2, max: 16, waitMs: 20_000, playMs: 180_000, overMs: 12_000, health: 10, backMs: 2500 } as const
/** idle: nobody is waiting, or too few. wait: starts at `at`. play: ends at `at`. over: the result, until `at`. */
export interface War {
  phase: 'idle' | 'wait' | 'play' | 'over'
  at: number
  /** Player ids. Before the match they are only in line, in `queue`. */
  queue: string[]
  teams: [string[], string[]]
  score: [number, number]
  /** Splats per player. */
  tally: Record<string, number>
}
export const noWar = (): War => ({ phase: 'idle', at: 0, queue: [], teams: [[], []], score: [0, 0], tally: {} })
/** 0 or 1, or -1 for somebody who is not playing. */
export const teamOf = (w: War, id: string): number => (w.phase === 'idle' || w.phase === 'wait' ? -1 : w.teams[0].includes(id) ? 0 : w.teams[1].includes(id) ? 1 : -1)
