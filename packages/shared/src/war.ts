/**
 * Gel Blaster War: a timed match between two teams. It is free to enter, and everybody who plays a
 * whole match with an account earns a few coins: more for the winners and the best shot. Nothing is
 * paid to get in, so nothing is staked. A few rewarded matches a day keeps farming away.
 *
 * The first player to join is the host. Their join starts the countdown, and everyone at the fest
 * hears that a match is about to start. Players in line vote for one of the three maps, and friends
 * who join from the same pod by the arcade always end up on the same team.
 *
 * A pod holds as many players as it has seats. The first one on it hosts the pod, and the pod shows
 * how many seats are left and how long until the match starts. Players step on a pod by tapping it,
 * and stay on it until they leave or the match takes them to the arena.
 */
export const WAR = { min: 2, max: 16, waitMs: 45_000, quickMs: 6_000, retries: 2, playMs: 180_000, overMs: 12_000, health: 10, backMs: 2500, win: 30, draw: 15, lose: 10, best: 10, perDay: 5 } as const
/** The sign-up pods by the arcade: one place for a single player up to five for a group of friends. */
export const POD_SIZES = [1, 2, 3, 4, 5] as const
export const POD_NAMES = ['Single pod', 'Dual pod', 'Triple pod', 'Quad pod', 'Pent pod'] as const
/** The party of everyone on pod `i`. */
export const podKey = (i: number) => `pod${i}`
/** Which pod a player stands on, or -1. */
export const podOf = (w: { party: Record<string, string> }, id: string): number => {
  const k = w.party[id]
  return k?.startsWith('pod') ? Number(k.slice(3)) : -1
}
/** Who is on pod `i`, in the order they got on. The first of them hosts the pod. */
export const podCrew = (w: { queue: string[]; party: Record<string, string> }, i: number): string[] => w.queue.filter((id) => w.party[id] === podKey(i))
/** idle: nobody is waiting. wait: starts at `at`. play: ends at `at`. over: the result, until `at`. */
export interface War {
  phase: 'idle' | 'wait' | 'play' | 'over'
  at: number
  /** Counts up with every match since the server started. */
  n: number
  /** Who started the countdown. They can start early once enough are in line. */
  host: string
  /** Player ids. Before the match they are only in line, in `queue`. */
  queue: string[]
  /** Players who joined together from a pod share a party, and a party is never split. */
  party: Record<string, string>
  /** Which map each player in line wants. */
  votes: Record<string, number>
  /** The map being played, or picked for the next match. */
  map: number
  teams: [string[], string[]]
  score: [number, number]
  /** Splats per player. */
  tally: Record<string, number>
}
export const noWar = (): War => ({ phase: 'idle', at: 0, n: 0, host: '', queue: [], party: {}, votes: {}, map: 0, teams: [[], []], score: [0, 0], tally: {} })
/** 0 or 1, or -1 for somebody who is not playing. */
export const teamOf = (w: War, id: string): number => (w.phase === 'idle' || w.phase === 'wait' ? -1 : w.teams[0].includes(id) ? 0 : w.teams[1].includes(id) ? 1 : -1)

/** Splits players into two teams, keeping parties whole and the sides as even as they can be. */
export function splitTeams(ids: string[], party: Record<string, string>, rnd: () => number = Math.random): [string[], string[]] {
  const groups = new Map<string, string[]>()
  for (const id of ids) {
    const k = party[id] ?? `solo:${id}`
    groups.set(k, [...(groups.get(k) ?? []), id])
  }
  const list = [...groups.values()].map((g) => ({ g, k: rnd() })).sort((a, b) => b.g.length - a.g.length || a.k - b.k).map((x) => x.g)
  const teams: [string[], string[]] = [[], []]
  for (const g of list) teams[teams[0].length <= teams[1].length ? 0 : 1].push(...g)
  // Nobody should play alone against a crowd: when parties made it uneven, a solo player switches sides
  if (Math.abs(teams[0].length - teams[1].length) > 1) {
    const big = teams[0].length > teams[1].length ? 0 : 1
    const solo = teams[big].filter((id) => !party[id])
    while (teams[big].length - teams[1 - big].length > 1 && solo.length) {
      const id = solo.pop()!
      teams[big] = teams[big].filter((x) => x !== id)
      teams[1 - big].push(id)
    }
  }
  return teams
}

/** The map with the most votes. A tie, or no votes at all, is settled by chance. */
export function pickMap(votes: Record<string, number>, maps: number, rnd: () => number = Math.random): number {
  const count = Array.from({ length: maps }, (_, i) => Object.values(votes).filter((v) => v === i).length)
  const top = Math.max(...count)
  const best = count.map((c, i) => (c === top ? i : -1)).filter((i) => i >= 0)
  return best[Math.floor(rnd() * best.length)]
}
