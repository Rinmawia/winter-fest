import { type MomentFilm, type MomentKind, type Pos, STAGE, hill, readFrame, sizeOf, solidAt, tallOf, unpackLook, unpackPos } from '@winter-fest/shared'

export type V3 = [number, number, number]
/** Where the camera is, what it looks at, and its angle of view from top to bottom in degrees. */
export interface View { eye: V3; at: V3; fov: number }
export type Style = 'regular' | 'portrait'
export interface Shot { name: string; style: Style; view: (t: number) => View }
export interface Plan { style: Style; focus: string; /** Seconds into the moment. */ from: number; secs: number; /** Best first. Which one is really free of walls only shows in the scene. */ video: Shot[]; stillAt: number; still: Shot[] }

const VIDEO_S = 7
const RUN_UP_S = 1
/** Width of the picture for each metre of its height. */
const SLIM = 9 / 16
const STEP = 0.1
const FOV = 50
/** A longer lens, from further off: a flatter face and a softer background. */
const FOV_PORTRAIT = 24

const mix = (a: number, b: number, k: number) => a + (b - a) * k
/** Gentle at both ends, but already moving when the shot begins. */
const ease = (u: number) => 0.4 * u * u * (3 - 2 * u) + 0.6 * u
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer

interface Track { id: string; tall: number; at: (t: number) => Pos }
/** Where everybody is at any time, from the frames the server kept. */
function tracksOf(m: MomentFilm): Map<string, Track> {
  const steps = new Map<number, [number, Pos][]>()
  for (const e of m.players) steps.set(e[0], [[0, e.slice(12) as Pos]])
  for (const [ms, f] of m.frames) readFrame(b64(f), () => {}, (n, v, at) => void steps.get(n)?.push([ms / 1000, unpackPos(v, at)]))
  const all = new Map<string, Track>()
  for (const e of m.players) {
    const s = steps.get(e[0])!
    const at = (t: number): Pos => {
      let i = 0
      while (i < s.length - 1 && s[i + 1][0] <= t) i++
      const [t0, a] = s[i]
      const next = s[i + 1]
      if (!next) return a
      const [t1, b] = next
      // Standing still sends nothing, so the way to the next place takes a moment at most
      const k = Math.max(0, Math.min(1, (t - Math.max(t0, t1 - 0.25)) / Math.max(0.01, t1 - Math.max(t0, t1 - 0.25))))
      if (Math.hypot(b[0] - a[0], b[2] - a[2]) > 14) return a
      return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k), a[3], a[4]]
    }
    all.set(e[1], { id: e[1], tall: sizeOf(tallOf(unpackLook(e[4]))), at })
  }
  // Whoever is carried, led or danced with is placed by their partner, as in Players.tsx
  for (const l of m.links) {
    const a = all.get(l.leader)
    const b = all.get(l.follower)
    if (!a || !b) continue
    const { at } = a
    const [aside, ahead] = l.kind === 'hands' ? [0.8, 0] : l.kind === 'dance' ? [0, 0.62] : [0, 0]
    b.at = (t) => { const [x, y, z, r, anim] = at(t); const s = Math.sin(r), c = Math.cos(r); return [x + c * aside + s * ahead, y, z - s * aside + c * ahead, l.kind === 'dance' ? r + Math.PI : r, anim] }
  }
  return all
}

/** Places worth having behind somebody, by how much. */
const SIGHTS: [x: number, z: number, worth: number][] = [[0, STAGE.front, 1], [-144, 27, 0.8], [-130, 30, 0.5], [-45.6, 68.6, 0.6], [-80, 45, 0.3]]
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

interface Move { name: string; /** Turn round them, nearness and height over the shot (u from 0 to 1). */ turn: (u: number) => number; near: (u: number) => number; up: (u: number) => number; /** Keeps up with them instead of watching them pass. */ along?: boolean }
const MOVES: Record<string, Move> = {
  orbit: { name: 'orbit', turn: (u) => (ease(u) - 0.5) * 1.05, near: (u) => mix(1.1, 0.95, u), up: (u) => mix(0.35, 0.8, ease(u)) },
  push: { name: 'push', turn: (u) => (ease(u) - 0.5) * 0.25, near: (u) => mix(1.5, 0.82, ease(u)), up: (u) => mix(1.3, 0.35, ease(u)) },
  rise: { name: 'rise', turn: (u) => (ease(u) - 0.5) * 0.5, near: (u) => mix(0.85, 1.7, ease(u)), up: (u) => mix(0.2, 2.8, ease(u)) },
  follow: { name: 'follow', along: true, turn: (u) => (ease(u) - 0.5) * 0.6, near: () => 1.05, up: () => 0.6 },
  drift: { name: 'drift', turn: (u) => (ease(u) - 0.5) * 0.4, near: (u) => mix(1.06, 0.96, u), up: () => 0.12 },
  hold: { name: 'still', turn: () => 0, near: () => 1, up: () => 0.15 },
}
const FOR: Record<MomentKind, (keyof typeof MOVES)[]> = {
  dance: ['orbit', 'push', 'rise'], pair: ['orbit', 'push'], ride: ['orbit', 'follow'], war: ['rise', 'orbit'], magic: ['rise', 'orbit', 'push'],
  pose: ['push', 'orbit'], group: ['orbit', 'rise', 'push'], walk: ['follow', 'rise'], calm: ['push', 'rise', 'orbit'],
}

/** Everything about how a moment is filmed. The same moment always comes out the same. */
export function planOf(m: MomentFilm, want?: Style): Plan | null {
  const { who, kind, id } = m.info
  const tracks = tracksOf(m)
  const star = tracks.get(who)
  if (!star) return null
  const from = Math.min(RUN_UP_S, m.info.ms / 1000 - 5)
  const secs = Math.min(VIDEO_S, m.info.ms / 1000 - from - 0.5)
  const stillAt = Math.min(m.info.ms / 1000 - 0.3, from + secs)
  const times = Array.from({ length: Math.floor(m.info.ms / 1000 / STEP) + 1 }, (_, i) => i * STEP)
  const [a, z] = [star.at(from), star.at(from + secs)]
  const travel = Math.hypot(z[0] - a[0], z[2] - a[2])
  const high = times.some((t) => { const p = star.at(t); return p[1] - Math.max(0, hill(p[0], p[2])) > 3 })
  // Every third one is a portrait, unless there is too much going on for a long lens
  const calm = travel < 4 && !high && kind !== 'war' && kind !== 'magic' && kind !== 'ride'
  const style: Style = want ?? (id % 3 === 0 && calm ? 'portrait' : 'regular')

  // Who else belongs in the picture: a few, close by
  const pals = m.info.with.map((p) => tracks.get(p)).filter((p): p is Track => {
    if (!p) return false
    const d = Math.hypot(p.at(from)[0] - a[0], p.at(from)[2] - a[2])
    return d < (style === 'portrait' ? 1.4 : 2.2) && Math.hypot(p.at(stillAt)[0] - star.at(stillAt)[0], p.at(stillAt)[2] - star.at(stillAt)[2]) < 4
  }).slice(0, style === 'portrait' ? 1 : 3)
  const group = [star, ...pals]
  /** The middle of them, evened out over a second so that the camera does not shake with every step. */
  const middle = (t: number): V3 => {
    const out: V3 = [0, 0, 0]
    let n = 0
    for (let k = -5; k <= 5; k++) for (const p of group) { const q = p.at(Math.max(0, Math.min(m.info.ms / 1000, t + k * STEP))); const w = p === star ? 2 : 1; out[0] += q[0] * w; out[1] += q[1] * w; out[2] += q[2] * w; n += w }
    return [out[0] / n, out[1] / n, out[2] / n]
  }
  const mids = times.map(middle)
  const mid = (t: number): V3 => {
    const f = Math.max(0, Math.min(times.length - 1.001, t / STEP))
    const i = Math.floor(f)
    return [0, 1, 2].map((k) => mix(mids[i][k], mids[Math.min(i + 1, mids.length - 1)][k], f - i)) as V3
  }
  const c0 = mid(from + secs / 2)
  const wide = Math.max(0.5, ...group.map((p) => { const q = p.at(from + secs / 2); return Math.hypot(q[0] - c0[0], q[2] - c0[2]) }))
  /** The way they look around then, most of all the one it is about. */
  const facingAt = (t: number) => { let x = 0, y = 0; for (const p of group) { const r = p.at(t)[3], w = p === star ? 2 : 1; x += Math.sin(r) * w; y += Math.cos(r) * w } return Math.atan2(x, y) }

  /** A camera on side `side` of them, for this move. */
  const shot = (move: Move, side: number, near: number, look: Style, begin: number, len: number): Shot => {
    const fov = look === 'portrait' ? FOV_PORTRAIT : FOV
    const tan = Math.tan((fov * Math.PI) / 360)
    // Portraits show head to hips, the rest people from head to toe with the fest above them
    const tall = look === 'portrait' ? 1.5 * star.tall : 3 * star.tall + (high ? 3 : 0)
    const dist = near * Math.max(tall / 2 / tan, ((pals.length ? wide * 2 : 0) + (look === 'portrait' ? 0.85 : 1.2) * star.tall) / 2 / (tan * SLIM))
    const height = look === 'portrait' ? 1.38 * star.tall : 1.2 * star.tall
    // Looking a little over their heads puts them in the lower half, with the fest above and less bare ground
    const over = look === 'portrait' ? 0.02 : 0.42 * star.tall * near
    return {
      name: move.name, style: look,
      view: (t) => {
        const u = Math.max(0, Math.min(1, (t - begin) / len))
        const p = mid(t)
        const h = move.along || high || travel > 2.5 ? p : c0
        const a = side + move.turn(u)
        const d = dist * move.near(u)
        const eye: V3 = [h[0] + Math.sin(a) * d, h[1] + height + move.up(u) * (look === 'portrait' ? 1 : star.tall), h[2] + Math.cos(a) * d]
        eye[1] = Math.max(eye[1], hill(eye[0], eye[2]) + 0.5)
        return { eye, at: [p[0], p[1] + height + over, p[2]], fov }
      },
    }
  }
  /** Less is better: walls between, people in the way, backs of heads, nothing to see behind them. */
  const faults = (s: Shot, side: number, begin: number, len: number) => {
    let bad = 0
    const N = 7
    const facing = facingAt(begin + len / 2)
    for (let i = 0; i < N; i++) {
      const t = begin + (len * i) / (N - 1)
      const { eye, at } = s.view(t)
      const d = Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2])
      const k = Math.ceil(d / 0.4)
      for (let j = 0; j < k - 2; j++) {
        const f = j / k
        if (solidAt(mix(eye[0], at[0], f), mix(eye[1], at[1], f), mix(eye[2], at[2], f))) { bad += j === 0 ? 8 : 3; break }
      }
      for (const p of tracks.values()) {
        if (group.includes(p)) continue
        const q = p.at(t)
        // Right beside the lens they would fill the edge of the picture
        if (Math.hypot(q[0] - eye[0], q[2] - eye[2]) < 1.7 && Math.abs(q[1] - eye[1]) < 3) bad += 1.5
        // How far along the line of sight they stand, and how far off it
        const f = ((q[0] - eye[0]) * (at[0] - eye[0]) + (q[2] - eye[2]) * (at[2] - eye[2])) / Math.max(0.01, (at[0] - eye[0]) ** 2 + (at[2] - eye[2]) ** 2)
        if (f < -0.05 || f > 0.92) continue
        const off = Math.hypot(q[0] - mix(eye[0], at[0], f), q[2] - mix(eye[2], at[2], f))
        const line = mix(eye[1], at[1], Math.max(0, f))
        if (off < 0.35 + 0.35 * (1 - f) && line < q[1] + 2.1 * p.tall && line > q[1]) bad += 1.2 * (1 - f * 0.5)
      }
    }
    const front = Math.cos(angle(side - facing))
    bad -= front * (s.style === 'portrait' ? 5.5 : 3.6)
    const back = side + Math.PI
    // A bare wall right behind them is dull
    for (let d = 1; d < 9; d++) if (solidAt(c0[0] + Math.sin(back) * d, c0[1] + 1.4, c0[2] + Math.cos(back) * d)) { bad += 3 * (1 - d / 9); break }
    for (const [x, zz, worth] of SIGHTS) {
      const dx = x - c0[0], dz = zz - c0[2]
      if (Math.hypot(dx, dz) < 75) bad -= worth * 2.2 * Math.max(0, Math.cos(angle(Math.atan2(dx, dz) - back)) - 0.6) / 0.4
    }
    return bad
  }
  /** The best sides to film from, nearer if there is no room. */
  const best = (moves: Move[], look: Style, begin: number, len: number): Shot[] => {
    const all: { s: Shot; f: number }[] = []
    const facing = facingAt(begin + len / 2)
    moves.forEach((move, rank) => {
      for (const near of [1, 0.75]) for (let i = 0; i < 20; i++) {
        const side = facing + (i / 20) * Math.PI * 2
        const s = shot(move, side, near, look, begin, len)
        all.push({ s, f: faults(s, side, begin, len) + rank * 0.8 + (near < 1 ? 1.5 : 0) })
      }
    })
    return all.sort((a, b) => a.f - b.f).slice(0, 24).map((x) => x.s)
  }
  const list = FOR[kind].filter((n) => (n === 'follow' ? travel > 3 : true))
  const turn = id % list.length
  const moves = style === 'portrait' ? [MOVES.drift] : [...list.slice(turn), ...list.slice(0, turn)].map((n) => MOVES[n])
  return { style, focus: who, from, secs, video: best(moves, style, from, secs), stillAt, still: best([MOVES.hold], style, stillAt - 0.4, 0.4) }
}
