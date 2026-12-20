/**
 * Gel Blaster War: a first-person team shooter played in rounds. Each round everyone has one life;
 * a team wins the round by splatting the whole other side, or by having more players standing when
 * the round clock runs out. The first team to win WAR.rounds rounds wins the match. It is free to
 * enter, and everybody who plays a whole match with an account earns a few coins: more for the
 * winners and the MVP. A few rewarded matches a day keeps farming away.
 *
 * Players sign up at three pods by the arcade, one for each size of match: 2v2, 5v5 and 8v8. Every
 * pod has two sides, team A and team B, and a player taps the side they want. The first player on
 * a pod hosts it, and the host can start once each side has at least one player. A full pod starts
 * by itself. One match is played in the arena at a time; a pod that is ready while the arena is busy
 * goes next.
 */
export const WAR = {
  /** Rounds a team needs to win the match. */
  rounds: 3, readyMs: 3500, roundMs: 75_000, endMs: 4000, overMs: 6000,
  /**
   * Countdowns: `autoMs` starts by itself once each team has a player, `startMs` when the host starts now,
   * `fullMs` once a pod is full. Anyone on the pod can ask to wait: `waitMs` more each time, never more than
   * `waitMax` left on the clock.
   */
  startMs: 5000, fullMs: 10_000, autoMs: 30_000, waitMs: 15_000, waitMax: 90_000,
  health: 10, win: 30, draw: 15, lose: 10, best: 10, perDay: 5,
} as const
/** The three pods, by how many play on each side. */
export const POD_SIZES = [2, 5, 8] as const
export const POD_NAMES = ['2v2', '5v5', '8v8'] as const
export const SIDE_NAMES = ['Team A', 'Team B'] as const

/** One pod: who sits on each side, the map votes, and when it starts if it has been started. */
export interface Lobby {
  host: string
  sides: [string[], string[]]
  votes: Record<string, number>
  /** 0 until started. Then when the countdown ends; if the arena is busy, the pod goes next. */
  startAt: number
}
/**
 * The arena and the pods. idle: no match. play: a match, in rounds. over: the result, until `at`.
 * In play, `stage` says where the round is: ready (everyone at their base), fight, or end (the round's
 * result). `at` is when the stage ends.
 */
export interface War {
  phase: 'idle' | 'play' | 'over'
  stage: 'ready' | 'fight' | 'end'
  at: number
  /** Counts up with every match since the server started. */
  n: number
  /** Which pod the match came from, so how big it is. */
  pod: number
  host: string
  map: number
  teams: [string[], string[]]
  /** Rounds won. */
  score: [number, number]
  round: number
  /** Who won the round that just ended, or -1 for a draw. */
  roundWin: number
  /** Splatted this round, out until the next one. */
  out: string[]
  /** Splats per player, over the whole match. */
  tally: Record<string, number>
  lobbies: Lobby[]
}
export const noLobby = (): Lobby => ({ host: '', sides: [[], []], votes: {}, startAt: 0 })
export const noWar = (): War => ({ phase: 'idle', stage: 'ready', at: 0, n: 0, pod: 0, host: '', map: 0, teams: [[], []], score: [0, 0], round: 0, roundWin: -1, out: [], tally: {}, lobbies: POD_SIZES.map(noLobby) })
/** 0 or 1, or -1 for somebody who is not playing. */
export const teamOf = (w: War, id: string): number => (w.phase === 'idle' ? -1 : w.teams[0].includes(id) ? 0 : w.teams[1].includes(id) ? 1 : -1)
/** Where somebody sits on the pods: which pod and side, or null. */
export function seatOf(w: { lobbies: Lobby[] }, id: string): { pod: number; side: number } | null {
  for (let pod = 0; pod < w.lobbies.length; pod++) for (let side = 0; side < 2; side++) if (w.lobbies[pod].sides[side].includes(id)) return { pod, side }
  return null
}
/** Everybody on a pod, both sides. */
export const lobbyCrew = (l: Lobby) => [...l.sides[0], ...l.sides[1]]
/** The host can start once both sides have somebody. */
export const lobbyReady = (l: Lobby) => l.sides[0].length > 0 && l.sides[1].length > 0
/**
 * Who has won the round so far: the team whose rivals are all out, or -1 while both still stand.
 * When the clock runs out, pass `timeUp` and the team with more players standing wins, then the one
 * with more health left (`health` per player); an even round is a draw, -2.
 */
export function roundWinner(w: Pick<War, 'teams' | 'out'>, timeUp = false, health: Record<string, number> = {}): number {
  const up = w.teams.map((t) => t.filter((id) => !w.out.includes(id)))
  if (!up[0].length && !up[1].length) return -2
  if (!up[1].length) return 0
  if (!up[0].length) return 1
  if (!timeUp) return -1
  if (up[0].length !== up[1].length) return up[0].length > up[1].length ? 0 : 1
  const hp = up.map((t) => t.reduce((n, id) => n + (health[id] ?? 0), 0))
  return hp[0] === hp[1] ? -2 : hp[0] > hp[1] ? 0 : 1
}
/** The player with the most splats, if anybody splatted anyone. */
export function mvpOf(w: War): string | null {
  const best = Object.entries(w.tally).sort((x, y) => y[1] - x[1])[0]
  return best && best[1] > 0 ? best[0] : null
}

/** The map with the most votes. A tie, or no votes at all, is settled by chance. */
export function pickMap(votes: Record<string, number>, maps: number, rnd: () => number = Math.random): number {
  const count = Array.from({ length: maps }, (_, i) => Object.values(votes).filter((v) => v === i).length)
  const top = Math.max(...count)
  const best = count.map((c, i) => (c === top ? i : -1)).filter((i) => i >= 0)
  return best[Math.floor(rnd() * best.length)]
}
